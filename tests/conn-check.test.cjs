"use strict";
// ConnCheck (js/10c-connection-check.js): the Help page's "Check my connection". It runs only when a player presses the button, probes four kinds of host with a plain
// no-cors fetch, and builds a text report that carries no personal data. The script is run here in a bare vm with a pretend browser.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const SRC = fs.readFileSync(path.join(ROOT, "js", "10c-connection-check.js"), "utf8");
const CFG = { url: "https://abcd1234.supabase.co", publishableKey: "pk", fallbackUrls: [] };

// blocked: hosts whose fetch rejects; stall: hosts that never answer (until aborted)
function load({ config = CFG, blocked = [], stall = [], online = true, withAccount = false, loaded = true } = {}) {
  const calls = [];
  const sandbox = { calls, URL, Promise, setTimeout, clearTimeout, Date, Math, JSON, String, Array, Object, Error };
  sandbox.window = sandbox;
  sandbox.performance = { now: () => Date.now() };
  sandbox.navigator = { onLine: online, clipboard: { writeText: async t => { sandbox.copied = t; } } };
  sandbox.location = { host: "game.example", href: "https://game.example/ArenaStrike/", origin: "https://game.example" };
  sandbox.document = { currentScript: { src: "https://game.example/ArenaStrike/js/10c-connection-check.js?v=abc1234" }, getElementById: () => null };
  sandbox.AbortController = AbortController;
  sandbox.fetch = (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const host = new URL(url).host;
    if (stall.includes(host)) return new Promise((_, rej) => opts.signal && opts.signal.addEventListener("abort", () => rej(new Error("aborted"))));
    return blocked.includes(host) ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ type: "opaque", status: 0 });
  };
  if (loaded) sandbox.ARENA_CLOUD_CONFIG = config;
  if (withAccount) sandbox.ArenaAccount = { loadAccountsBackend: async () => { sandbox.ARENA_CLOUD_CONFIG = config; sandbox.loadedBackend = true; } };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: "10c-connection-check.js" });
  return sandbox;
}

test("loading the script contacts nobody: the check runs only when asked", () => {
  const w = load();
  assert.ok(w.ConnCheck && typeof w.ConnCheck.run === "function" && typeof w.ConnCheck.report === "function");
  assert.equal(w.calls.length, 0);
});

test("run() probes the game host, the account host and the PeerJS broker root with a no-cors, no-store fetch, and nothing else", async () => {
  const w = load(), rows = await w.ConnCheck.run();
  assert.deepEqual(rows.map(r => r.id), ["game", "supabase", "broker"]);
  assert.deepEqual(rows.map(r => r.host), ["game.example", "abcd1234.supabase.co", "0.peerjs.com"]);
  assert.ok(rows.every(r => r.ok === true && Number.isFinite(r.ms) && r.ms >= 0 && typeof r.advice === "string"));
  assert.equal(w.calls.length, 3);
  const urls = w.calls.map(c => c.url);
  assert.ok(/^https:\/\/game\.example\/ArenaStrike\/precache\.json\?cc=\d+$/.test(urls[0]), "the game host is probed at a file the service worker never answers from its cache: " + urls[0]);
  assert.equal(w.ConnCheck.probeUrl().replace(/\d+$/, ""), "https://game.example/ArenaStrike/precache.json?cc=");
  assert.equal(urls[1], "https://abcd1234.supabase.co/");
  assert.equal(urls[2], "https://0.peerjs.com/", "the broker is asked at its root, never the endpoint that makes ids");
  for (const c of w.calls) {
    assert.equal(c.opts.mode, "no-cors");
    assert.equal(c.opts.cache, "no-store");
    assert.ok(!c.opts.body && !c.opts.headers && c.opts.credentials === "omit", "no body, no headers, no cookies");
    assert.ok(!/key|token|email|apikey|\?/.test(c.url.replace(/precache\.json\?[a-z]+=\d+$/, "")), "no account data in " + c.url);
  }
});

test("a blocked account host is reported as failed with a plain one-sentence advice; the others stay reachable", async () => {
  const w = load({ blocked: ["abcd1234.supabase.co"] }), rows = await w.ConnCheck.run();
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  assert.equal(by.supabase.ok, false);
  assert.equal(by.game.ok, true);
  assert.equal(by.broker.ok, true);
  for (const r of rows) {
    assert.ok(r.advice.length > 30 && r.advice.length < 260 && !/\n/.test(r.advice), r.id + " advice is one short line");
    assert.equal((r.advice.match(/[.!?](\s|$)/g) || []).length, 1, r.id + " advice is one sentence");
  }
  assert.match(by.supabase.advice, /guest/i, "says a guest can still play");
  assert.match(by.broker.advice, /guest|solo|bots/i);
});

test("a host that never answers is failed after the timeout, and the aborted fetch is not left running", async () => {
  const w = load({ stall: ["0.peerjs.com"] }), t0 = Date.now(), rows = await w.ConnCheck.run({ timeoutMs: 40 });
  assert.equal(rows.find(r => r.id === "broker").ok, false);
  assert.ok(rows.find(r => r.id === "broker").ms >= 30);
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(w.ConnCheck.TIMEOUT_MS, 6000, "the default timeout is 6 s");
});

test("a configured fallback host gets its own row; none configured, no row", async () => {
  const w = load({ config: { ...CFG, fallbackUrls: ["https://proxy.example.net/"] }, blocked: ["proxy.example.net"] }), rows = await w.ConnCheck.run();
  assert.deepEqual(rows.map(r => r.id), ["game", "supabase", "fallback", "broker"]);
  assert.equal(rows[2].host, "proxy.example.net");
  assert.equal(rows[2].ok, false);
  assert.equal(w.calls.length, 4);
});

test("the account host comes from the account backend's own config; if that is not loaded yet it is loaded the way the game loads it", async () => {
  const w = load({ loaded: false, withAccount: true }), rows = await w.ConnCheck.run();
  assert.equal(w.loadedBackend, true);
  assert.equal(rows.find(r => r.id === "supabase").host, "abcd1234.supabase.co");
  const none = load({ loaded: false }), r2 = await none.ConnCheck.run();
  assert.deepEqual(r2.map(r => r.id), ["game", "broker"], "no account config, no account row");
});

test("offline: the game row is not called reachable just because a cached copy answered", async () => {
  const w = load({ online: false }), rows = await w.ConnCheck.run();
  assert.equal(rows.find(r => r.id === "game").ok, false);
});

test("report() is plain text: one line per host with the result and ms, plus the build, and nothing personal", async () => {
  const w = load({ blocked: ["abcd1234.supabase.co"] }), rows = await w.ConnCheck.run(), out = w.ConnCheck.report(rows);
  const lines = out.split("\n").filter(Boolean);
  assert.match(lines[0], /^Arena Strike connection check/);
  assert.ok(lines.some(l => l === "Build: abc1234"));
  const host = lines.filter(l => /^[a-z0-9.-]+: (Reachable|Blocked or slow) \(\d+ ms\)$/.test(l));
  assert.equal(host.length, 3);
  assert.ok(host.some(l => l.startsWith("abcd1234.supabase.co: Blocked or slow")));
  assert.ok(host.some(l => l.startsWith("game.example: Reachable")));
  assert.ok(!/@|token|email|password|session/i.test(out));
  assert.equal(w.ConnCheck.report([]).split("\n").filter(Boolean).length, 2, "an empty result still names the build");
});

test("the panel shows a text word as well as a colour for every host, a Copy button and the two links", async () => {
  const w = load({ blocked: ["abcd1234.supabase.co"] });
  assert.match(w.ConnCheck.section(), /data-a="cccheck"/);
  const rows = await w.ConnCheck.run();
  const html = w.ConnCheck.list(rows);
  assert.equal((html.match(/Reachable/g) || []).length, 2);
  assert.equal((html.match(/Blocked or slow/g) || []).length, 1);
  assert.ok(html.includes(rows.find(r => r.id === "supabase").advice), "the advice is shown for a failed host");
  const section = w.ConnCheck.section(rows);
  assert.match(section, /data-a="cccopy"/);
  assert.ok(section.includes('href="connect.html"') && section.includes("https://github.com/BareBonesShooters/ArenaStrike/issues"));
  assert.ok(!/\.(supabase)\.co/.test(section.replace(/abcd1234\.supabase\.co/g, "")), "only the probed hosts are named");
});
