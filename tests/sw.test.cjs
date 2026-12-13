"use strict";
// sw.js (the service worker) run inside a fake worker scope: no browser, a fake cache store and a fake network.
// The real thing (offline second visit, update toast, partial precache) is exercised by npm run load -- --offline-second-visit / --update-flow / --partial-precache.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const SOURCE = fs.readFileSync(process.env.SW_SOURCE || path.join(ROOT, "sw.js"), "utf8"); // SW_SOURCE: point the suite at another file (used to see it fail against the old worker)
const SCOPE = "https://example.test/ArenaStrike/";
const ABS = p => SCOPE + p;

function basic(body, status = 200) { const r = new Response(body, { status }); Object.defineProperty(r, "type", { value: "basic" }); return r; }
const plain = x => JSON.parse(JSON.stringify(x)); // values made inside the worker's realm compare by content only after this
const quotaError = () => Object.assign(new Error("full"), { name: "QuotaExceededError" });

// a worker scope with a fake Cache Storage, a fake network and fake clients; version "dev" is the unstamped file
function boot({ version = "abc1234", active = false, waiting = null, net = {}, stores = {}, putFails = null } = {}) {
  const env = { handlers: {}, fetched: [], timers: [], skipped: 0, claimed: 0, posted: [], store: new Map(), net, putFails };
  for (const [n, files] of Object.entries(stores)) env.store.set(n, new Map(Object.entries(files).map(([k, v]) => [ABS(k), basic(v)])));
  const strip = u => u.replace(/\?.*$/, "");
  const cacheOf = name => ({
    put: async (req, res) => { if (env.putFails && env.putFails(req)) throw quotaError(); env.store.get(name).set(typeof req === "string" ? req : req.url, res); },
    keys: async () => [...env.store.get(name).keys()].map(url => ({ url })),
    match: async (req, o = {}) => lookup(name, req, o),
  });
  const lookup = (name, req, o) => {
    const m = env.store.get(name); if (!m) return undefined;
    const want = typeof req === "string" ? req : req.url;
    for (const [k, v] of m) if (o.ignoreSearch ? strip(k) === strip(want) : k === want) return v.clone();
    return undefined;
  };
  const caches = {
    keys: async () => [...env.store.keys()],
    has: async n => env.store.has(n),
    delete: async n => env.store.delete(n),
    open: async n => { if (!env.store.has(n)) env.store.set(n, new Map()); return cacheOf(n); },
    match: async (req, o = {}) => { for (const n of o.cacheName ? [o.cacheName] : env.store.keys()) { const hit = lookup(n, req, o); if (hit) return hit; } return undefined; },
  };
  const fetch = async req => {
    const url = typeof req === "string" ? req : req.url;
    env.fetched.push({ url, cache: req.cache });
    const rel = strip(url).replace(SCOPE, ""), route = env.net[rel === "" ? "index.html" : rel]; // the host serves index.html for the folder URL
    if (route === undefined) return basic("not found", 404);
    if (route instanceof Error) throw route;
    if (typeof route === "function") return route(url);
    return basic(route);
  };
  const clients = [{ postMessage: m => env.posted.push(m) }, { postMessage: m => env.posted.push(m) }];
  const self = {
    addEventListener: (t, f) => { env.handlers[t] = f; },
    registration: { scope: SCOPE, active: active ? {} : null, waiting },
    clients: { matchAll: async () => clients, claim: async () => { env.claimed++; } },
    skipWaiting: () => { env.skipped++; },
    location: new URL(SCOPE),
  };
  self.self = self;
  const setTimeout = (f, ms) => { if (ms >= 1000) env.timers.push(f); else setImmediate(f); return 0; };
  const ctx = vm.createContext({ self, caches, fetch, Request, Response, URL, setTimeout, Promise, Map, Set, Array, Object, Error });
  new vm.Script(SOURCE.replace(/(const VERSION = ")[^"]*(";\s*\/\/ @build-version)/, `$1${version}$2`)).runInContext(ctx);
  env.self = self;
  // dispatch an event the way the browser does: handlers may call waitUntil/respondWith; resolves when every waitUntil promise has
  env.fire = async (type, init = {}) => {
    const waits = [], ev = { ...init, waitUntil: p => waits.push(Promise.resolve(p)), respondWith: p => { ev.responded = Promise.resolve(p); } };
    env.handlers[type] && env.handlers[type](ev);
    await Promise.all(waits);
    return ev;
  };
  env.request = (url, o = {}) => ({ method: "GET", mode: "cors", ...o, url: url.startsWith("http") ? url : ABS(url), headers: new Headers(o.headers || {}) });
  env.cached = name => [...(env.store.get(name) || new Map()).keys()].map(u => u.replace(SCOPE, "")).sort();
  return env;
}
const SITE = { "precache.json": JSON.stringify({ version: "abc1234", urls: ["css/a.css", "js/a.js", "js/b.js", "connect.html"] }), "index.html": "<html>net</html>", "arena-logo.svg": "<svg/>", "css/a.css": "a", "js/a.js": "a", "js/b.js": "b", "connect.html": "<html>c</html>" };

test("unstamped (a plain checkout), the worker leaves every request and every cache alone", async () => {
  const env = boot({ version: "dev", net: SITE, stores: { "as3d-old": { "x.js": "x" } } });
  await env.fire("install"); await env.fire("activate"); await env.fire("message", { data: { type: "ready" } });
  const ev = await env.fire("fetch", { request: env.request("js/a.js") });
  assert.equal(ev.responded, undefined, "no respondWith: the browser goes to the network by itself");
  assert.deepEqual(env.fetched, []);
  assert.deepEqual([...env.store.keys()], ["as3d-old"], "nothing deleted, nothing created");
});

test("nothing is downloaded until the page says ready; then precache.json, the shell and every listed file are cached under as3d-<version>", async () => {
  const env = boot({ net: SITE });
  await env.fire("install"); await env.fire("activate");
  assert.deepEqual(env.fetched, [], "install and activate download nothing");
  await env.fire("message", { data: { type: "ready" } });
  assert.equal(env.fetched[0].url, ABS("precache.json"), "the list comes first");
  assert.deepEqual(env.cached("as3d-abc1234"), ["arena-logo.svg", "connect.html", "css/a.css", "index.html", "js/a.js", "js/b.js"]);
  assert.ok(env.fetched.slice(1).every(f => f.cache === "no-cache"), "each file is revalidated, so an older build's copy in the browser's HTTP cache cannot be stored as this build's");
  assert.deepEqual([...env.store.keys()], ["as3d-abc1234"]);
});

test("a failed request is skipped without stopping the rest, and a second ready only fetches what is missing", async () => {
  const env = boot({ net: { ...SITE, "js/a.js": new TypeError("Failed to fetch"), "css/a.css": () => basic("gone", 503) } });
  await env.fire("message", { data: { type: "ready" } });
  assert.deepEqual(env.cached("as3d-abc1234"), ["arena-logo.svg", "connect.html", "index.html", "js/b.js"]);
  env.net["js/a.js"] = "a"; env.net["css/a.css"] = "a";
  env.fetched.length = 0;
  await env.fire("message", { data: { type: "ready" } });
  assert.deepEqual(env.fetched.map(f => f.url.replace(SCOPE, "")).sort(), ["css/a.css", "js/a.js", "precache.json"], "only the two that were missing, plus the list");
  assert.equal(env.cached("as3d-abc1234").length, 6);
});

test("a full disk stops the fill quietly (the message handler does not reject)", async () => {
  const env = boot({ net: SITE, putFails: req => /js\/a\.js$/.test(typeof req === "string" ? req : req.url) });
  await assert.doesNotReject(env.fire("message", { data: { type: "ready" } }));
  assert.ok(!env.cached("as3d-abc1234").includes("js/b.js"), "it stopped at the quota error instead of trying on");
});

test("a precache.json from another build is ignored and no cache is created", async () => {
  const env = boot({ net: { ...SITE, "precache.json": JSON.stringify({ version: "zzzzzzz", urls: ["js/a.js"] }) } });
  await env.fire("message", { data: { type: "ready" } });
  assert.deepEqual([...env.store.keys()], []);
  const none = boot({ net: {} }); // 404
  await assert.doesNotReject(none.fire("message", { data: { type: "ready" } }));
  assert.deepEqual([...none.store.keys()], []);
});

test("two ready messages at once share one fill", async () => {
  const env = boot({ net: SITE });
  await Promise.all([env.fire("message", { data: { type: "ready" } }), env.fire("message", { data: { type: "ready" } })]);
  assert.equal(env.fetched.filter(f => f.url === ABS("precache.json")).length, 1);
});

test("first install just installs; an update install waits and tells the pages; the old v2 worker is replaced at once; skipWaiting is never automatic otherwise", async () => {
  const first = boot({ active: false });
  await first.fire("install");
  assert.equal(first.skipped, 0); assert.deepEqual(plain(first.posted), []);
  const update = boot({ active: true, stores: { "as3d-0000000": { "js/a.js": "old" } } });
  await update.fire("install");
  assert.equal(update.skipped, 0, "the waiting worker does not take over by itself");
  assert.deepEqual(plain(update.posted), [{ type: "update" }, { type: "update" }], "both open pages are told");
  const legacy = boot({ active: true, stores: { "as3d-v2": { "index.html": "x" } } });
  await legacy.fire("install");
  assert.equal(legacy.skipped, 1, "v2 had no precache, so v3 takes over at once");
  assert.deepEqual(plain(legacy.posted), [], "and there is no update toast for that");
});

test("the page's skip message (sent by the serving worker when the player reloads) calls skipWaiting", async () => {
  const env = boot({ active: true });
  await env.fire("message", { data: { type: "nonsense" } }); await env.fire("message", {});
  assert.equal(env.skipped, 0);
  await env.fire("message", { data: { type: "skip" } });
  assert.equal(env.skipped, 1);
});

test("activate deletes this app's other caches (as3d- prefix), keeps foreign caches and the current one, then claims the pages", async () => {
  const env = boot({ stores: { "as3d-v2": { a: "1" }, "as3d-0000000": { a: "1" }, "as3d-abc1234": { a: "1" }, "workbox-precache-v2": { a: "1" }, "other-app": { a: "1" }, "as3d": { a: "1" } } });
  await env.fire("activate");
  assert.deepEqual([...env.store.keys()].sort(), ["as3d", "as3d-abc1234", "other-app", "workbox-precache-v2"]);
  assert.equal(env.claimed, 1);
});

test("files come from the cache first (the ?v= query ignored); a file that is not cached comes from the network, and a missing one with no network is a rejection, not a hang", async () => {
  const env = boot({ net: { ...SITE, "js/new.js": "from network" }, stores: { "as3d-abc1234": { "js/a.js": "cached a" } } });
  let ev = await env.fire("fetch", { request: env.request("js/a.js?v=abc1234") });
  assert.equal(await (await ev.responded).text(), "cached a");
  assert.deepEqual(env.fetched, [], "no network for a cached file");
  ev = await env.fire("fetch", { request: env.request("js/new.js?v=abc1234") });
  assert.equal(await (await ev.responded).text(), "from network");
  env.net["js/off.js"] = new TypeError("offline");
  ev = await env.fire("fetch", { request: env.request("js/off.js") });
  await assert.rejects(ev.responded);
  const fresh = boot({ net: { ...SITE, "precache.json": "{}" } });
  ev = await fresh.fire("fetch", { request: env.request("precache.json") });
  assert.equal(await (await ev.responded).text(), "{}", "precache.json always comes from the network, it is never in the cache list");
});

test("a URL stamped for another build goes to the network, so a newer page never gets this worker's older script; other queries are ignored", async () => {
  const env = boot({ net: SITE, stores: { "as3d-abc1234": { "js/a.js": "cached a", "icons/i.png": "icon" } } });
  let ev = await env.fire("fetch", { request: env.request("js/a.js?v=def5678") });
  assert.equal(ev.responded, undefined, "not intercepted: the browser fetches it from the network");
  ev = await env.fire("fetch", { request: env.request("js/a.js?v=abc1234") });
  assert.equal(await (await ev.responded).text(), "cached a", "this build's own stamp is served from the cache");
  ev = await env.fire("fetch", { request: env.request("icons/i.png?v=5") });
  assert.equal(await (await ev.responded).text(), "icon", "a static ?v=5 is not a build stamp");
  ev = await env.fire("fetch", { request: env.request("js/a.js") });
  assert.equal(await (await ev.responded).text(), "cached a");
});

test("only same-origin GET requests inside the site are handled", async () => {
  const env = boot({ net: SITE });
  for (const request of [env.request("js/a.js", { method: "POST" }), env.request("https://elsewhere.test/ArenaStrike/js/a.js"), env.request("https://example.test/other/js/a.js"), env.request("js/a.js", { headers: { range: "bytes=0-9" } })]) {
    const ev = await env.fire("fetch", { request });
    assert.equal(ev.responded, undefined, request.url);
  }
});

test("index.html and connect.html: network first and the fresh copy is stored; the site root counts as index.html", async () => {
  const env = boot({ net: SITE, stores: { "as3d-abc1234": { "index.html": "<html>cached</html>" } } });
  const ev = await env.fire("fetch", { request: env.request("", { mode: "navigate" }) });
  assert.equal(await (await ev.responded).text(), "<html>net</html>");
  assert.equal(await env.store.get("as3d-abc1234").get(ABS("index.html")).clone().text(), "<html>net</html>", "the cache now holds the fresh index.html");
  const ev2 = await env.fire("fetch", { request: env.request("connect.html?x=1", { mode: "navigate" }) });
  assert.equal(await (await ev2.responded).text(), "<html>c</html>");
  assert.ok(env.cached("as3d-abc1234").includes("connect.html"));
});

test("pages fall back to the cached copy when the network fails, or has not answered in 3 seconds; with no copy the failure shows", async () => {
  const env = boot({ net: { ...SITE, "index.html": new TypeError("offline") }, stores: { "as3d-abc1234": { "index.html": "<html>cached</html>" } } });
  let ev = await env.fire("fetch", { request: env.request("index.html?touch=1", { mode: "navigate" }) });
  assert.equal(await (await ev.responded).text(), "<html>cached</html>", "offline");
  // a network that never answers in time: the one timer waiting is the 3 s wait
  let release; const slow = new Promise(r => { release = r; });
  const env2 = boot({ net: { ...SITE, "index.html": () => slow }, stores: { "as3d-abc1234": { "index.html": "<html>cached</html>" } } });
  const waits = [], slowEv = { request: env2.request("index.html", { mode: "navigate" }), waitUntil: p => waits.push(Promise.resolve(p)), respondWith: p => { slowEv.responded = Promise.resolve(p); } };
  env2.handlers.fetch(slowEv);
  assert.equal(env2.timers.length, 1, "one 3 s timer is waiting");
  env2.timers[0]();
  assert.equal(await (await slowEv.responded).text(), "<html>cached</html>", "the cached copy answered once the wait was over");
  release(basic("<html>late net</html>"));
  await Promise.all(waits);
  assert.equal(await env2.store.get("as3d-abc1234").get(ABS("index.html")).clone().text(), "<html>late net</html>", "and the late network copy still lands in the cache");
  const bare = boot({ net: { ...SITE, "index.html": new TypeError("offline") } });
  ev = await bare.fire("fetch", { request: bare.request("index.html", { mode: "navigate" }) });
  await assert.rejects(ev.responded);
});

test("a page navigation while a newer worker waits tells that worker to skip; other requests do not", async () => {
  const sent = [], waiting = { postMessage: m => sent.push(m) };
  const env = boot({ net: SITE, active: true, waiting });
  await env.fire("fetch", { request: env.request("js/a.js") });
  assert.deepEqual(sent, []);
  await env.fire("fetch", { request: env.request("index.html", { mode: "cors" }) });
  assert.deepEqual(sent, [], "only a navigation counts as the player coming back");
  const ev = await env.fire("fetch", { request: env.request("index.html", { mode: "navigate" }) });
  await ev.responded;
  assert.deepEqual(plain(sent), [{ type: "skip" }]);
  const none = boot({ net: SITE, active: true, waiting: null });
  await assert.doesNotReject(none.fire("fetch", { request: none.request("index.html", { mode: "navigate" }) }));
});
