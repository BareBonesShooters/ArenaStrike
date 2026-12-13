"use strict";
// The page's half of the service worker (SWPage in js/11-main-loop.js): after the playable frame it tells the worker to start filling its cache,
// and it shows one non-blocking toast when a newer build is waiting. Run here against a fake navigator.serviceWorker; the real thing is npm run load -- --update-flow.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "11-main-loop.js"), "utf8");
const block = src.slice(src.indexOf("const SWPage="), src.indexOf("\nlet playMarked"));
assert.ok(block.startsWith("const SWPage=") && block.includes("Update ready, reload to apply"), "found the SWPage block");

const worker = () => ({ posted: [], postMessage(m) { this.posted.push(JSON.parse(JSON.stringify(m))); }, listeners: {}, addEventListener(t, f) { this.listeners[t] = f; } });
function page({ controller = true, active = worker(), waiting = null, installing = null, noWorker = false, blocked = false, idleApi = true, stamp = "abc1234" } = {}) {
  const env = { toasts: [], idle: [], timers: [], updates: 0, active, waiting, installing, listeners: {} };
  const reg = {
    get active() { return env.active; }, get waiting() { return env.waiting; }, get installing() { return env.installing; },
    update() { env.updates++; return Promise.resolve(); }, addEventListener(t, f) { env.listeners[t] = f; },
  };
  const sw = { controller: controller ? {} : null, ready: Promise.resolve(reg), listeners: {}, addEventListener(t, f) { sw.listeners[t] = f; } };
  const ctx = vm.createContext({
    navigator: blocked ? { get serviceWorker() { throw new Error("SecurityError: Failed to read the 'serviceWorker' property from 'Navigator': Access is denied for this document."); } } : noWorker ? {} : { serviceWorker: sw }, window: idleApi ? { requestIdleCallback: true } : {}, performance: { now: () => 0 },
    document: { querySelector: sel => (stamp && /00b-boot/.test(sel) ? { getAttribute: () => "js/00b-boot.js?v=" + stamp } : null) }, // the page's own build stamp: the ?v= on its boot script
    toast: (t, ms) => env.toasts.push([t, ms]), requestIdleCallback: f => env.idle.push(f), setTimeout: (f, ms) => env.timers.push([f, ms]), Promise,
  });
  vm.runInContext(block + "\nthis.SWPage=SWPage;", ctx);
  env.page = ctx.SWPage; env.sw = sw; env.reg = reg;
  env.flush = async () => { while (env.idle.length) env.idle.shift()(); for (let i = 0; i < 5; i++) await Promise.resolve(); };
  return env;
}

test("no service worker support: ready() does nothing and does not throw", () => {
  const p = page({ noWorker: true });
  p.page.ready();
  assert.deepEqual(p.idle, []);
  assert.deepEqual(p.toasts, []);
});

test("a blocked service worker (Chrome throws SecurityError on the read when site data is blocked or in a sandboxed frame): the script still loads, ready() does nothing", () => {
  let p;
  assert.doesNotThrow(() => { p = page({ blocked: true }); }, "reading navigator.serviceWorker must not abort the last game script, or the loop never starts");
  assert.doesNotThrow(() => p.page.ready());
  assert.deepEqual(p.idle, []);
  assert.deepEqual(p.timers, []);
  assert.deepEqual(p.toasts, []);
});

test("ready() waits for an idle moment, then posts {type:'ready'} to the active worker once", async () => {
  const p = page();
  p.page.ready();
  assert.deepEqual(p.active.posted, [], "nothing is posted before the browser is idle");
  assert.equal(p.idle.length, 1, "it asks for an idle callback");
  await p.flush();
  assert.deepEqual(p.active.posted, [{ type: "ready" }]);
  assert.deepEqual(p.toasts, [], "no update, no toast");
});

test("a {type:'update'} message from the worker shows one toast, however many times it arrives", () => {
  const p = page();
  p.sw.listeners.message({ data: { type: "update" } });
  p.sw.listeners.message({ data: { type: "update" } });
  p.sw.listeners.message({ data: { type: "something else" } });
  assert.equal(p.toasts.length, 1);
  assert.equal(p.toasts[0][0], "Update ready, reload to apply");
  assert.ok(p.toasts[0][1] >= 5000, "it stays long enough to read, and does not block the game (toast is the game's own non-modal helper)");
});

test("a newer worker already waiting when the page looks: toast, and it is told to fill its own cache too", async () => {
  const waiting = worker(), p = page({ waiting });
  p.page.ready(); await p.flush();
  assert.deepEqual(waiting.posted, [{ type: "ready" }]);
  assert.equal(p.toasts.length, 1);
});

test("a waiting worker on an uncontrolled page (the first visit) shows no toast", async () => {
  const p = page({ controller: false, waiting: worker() });
  p.page.ready(); await p.flush();
  assert.deepEqual(p.toasts, []);
});

test("a worker that finishes installing after the page looked (installing, then installed) shows the toast and is told to fill its cache", async () => {
  const n = worker(), p = page({ installing: n });
  p.page.ready(); await p.flush();
  assert.deepEqual(p.toasts, []);
  n.state = "installed"; p.waiting = n; p.installing = null; // what the registration shows when the statechange event fires
  n.listeners.statechange();
  assert.equal(p.toasts.length, 1);
  assert.deepEqual(n.posted, [{ type: "ready" }]);
});

test("the page asks for a newer sw.js itself, and watches a worker that update() finds", async () => {
  const p = page();
  p.page.ready(); await p.flush();
  assert.equal(p.updates, 1, "reg.update() once");
  const n = worker(); n.state = "installing"; p.installing = n;
  p.listeners.updatefound();
  n.state = "installed"; n.listeners.statechange();
  assert.equal(p.toasts.length, 1);
});

test("without requestIdleCallback the post still happens, from a timer", async () => {
  const p = page({ idleApi: false });
  p.page.ready();
  assert.deepEqual(p.idle, []);
  assert.equal(p.timers.length, 1);
  p.timers[0][0](); for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.deepEqual(p.active.posted, [{ type: "ready" }]);
});

// a returning player's page is already the newest build: the worker installs after that page loaded, but there is nothing to reload for, so no toast.
// The worker names the build it is in its {type:"update"} message (its full sha; the page's stamp is the first 7 characters).
const FULL = "abc1234def5678abc1234def5678abc1234def56", OTHER = "9999999def5678abc1234def5678abc1234def56";

test("an update message for the build this page already is shows no toast (the stamp is the first 7 characters of the worker's version)", () => {
  const p = page({ stamp: "abc1234" });
  p.sw.listeners.message({ data: { type: "update", version: FULL } });
  p.sw.listeners.message({ data: { type: "update", version: "abc1234" } });
  assert.deepEqual(p.toasts, []);
});

test("an update message for another build, or one with no version (an older worker), still shows the toast once", () => {
  const p = page({ stamp: "abc1234" });
  p.sw.listeners.message({ data: { type: "update", version: OTHER } });
  p.sw.listeners.message({ data: { type: "update" } });
  assert.equal(p.toasts.length, 1);
  const q = page({ stamp: "abc1234" });
  q.sw.listeners.message({ data: { type: "update" } });
  assert.equal(q.toasts.length, 1, "no version: the toast, as before");
});

test("a page with no stamp of its own (a plain checkout) never matches a version", () => {
  const p = page({ stamp: "" });
  p.sw.listeners.message({ data: { type: "update", version: FULL } });
  assert.equal(p.toasts.length, 1);
});

test("the worker's own statechange and waiting signals do not toast on a page that was just told it already is that build", async () => {
  const n = worker(), p = page({ installing: n, stamp: "abc1234" });
  p.sw.listeners.message({ data: { type: "update", version: FULL } }); // sent while the worker installs, before the page looks
  p.page.ready(); await p.flush();
  n.state = "installed"; p.waiting = n; p.installing = null;
  n.listeners.statechange();
  assert.deepEqual(p.toasts, [], "installing then installed");
  const w = worker(), q = page({ waiting: w, stamp: "abc1234" });
  q.sw.listeners.message({ data: { type: "update", version: FULL } });
  q.page.ready(); await q.flush();
  assert.deepEqual(q.toasts, [], "already waiting when the page looks");
  assert.deepEqual(w.posted, [{ type: "ready" }], "it is still told to fill its cache");
});

test("a later deploy while the page stays open still toasts", () => {
  const p = page({ stamp: "abc1234" });
  p.sw.listeners.message({ data: { type: "update", version: FULL } });
  p.sw.listeners.message({ data: { type: "update", version: OTHER } });
  assert.equal(p.toasts.length, 1);
});
