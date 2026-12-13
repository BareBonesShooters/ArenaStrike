"use strict";
// The boot watchdog (the last inline script in index.html): 15 s after load, if the game did not come up it shows "The game didn't finish loading" and a Reload button.
// "Came up" means the engine (window.THREE, set by js/00b-boot.js) AND the last game script (js/11-main-loop.js, which declares the global function loop): a partial cache that
// lost only a game script while three.js is cached would otherwise leave the title hung with no message.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const src = (html.match(/<script>(setTimeout\(function\(\)\{if\([\s\S]*?nogl[\s\S]*?)<\/script>/) || [])[1];
assert.ok(src, "found the boot watchdog script in index.html");

function run({ three = false, loop = false, shown = false } = {}) {
  const timers = [], body = [], intervals = [], cleared = [];
  const el = () => ({ attrs: {}, style: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() { body.splice(body.indexOf(this), 1); } });
  const ctx = vm.createContext({
    setTimeout: (f, ms) => timers.push([f, ms]),
    setInterval: (f, ms) => { intervals.push([f, ms]); return intervals.length; },
    clearInterval: n => { cleared.push(n); },
    document: { getElementById: id => (shown && id === "nogl" ? {} : body.find(e => e.id === id) || null), createElement: el, body: { appendChild: e => body.push(e) } },
  });
  ctx.window = ctx;
  if (three) ctx.THREE = {};
  if (loop) vm.runInContext("function loop(){}", ctx); // what js/11-main-loop.js declares at the top level of a classic script
  vm.runInContext(src, ctx);
  assert.equal(timers.length, 1);
  return { delay: timers[0][1], intervals, cleared, body, ctx, fire: () => { timers[0][0](); return body[0]; } };
}

test("the watchdog still waits 15 s, and still says the same thing", () => {
  const r = run();
  assert.equal(r.delay, 15000);
  const d = r.fire();
  assert.equal(d.id, "nogl");
  assert.equal(d.attrs.role, "alert");
  assert.match(d.innerHTML, /The game didn't finish loading/);
  assert.match(d.innerHTML, /Check your connection and try again\./);
  assert.match(d.innerHTML, /location\.reload\(\)/);
});

test("no engine: the message shows (the old rule)", () => {
  assert.ok(run({ three: false, loop: false }).fire());
  assert.ok(run({ three: false, loop: true }).fire());
});

test("the engine loaded but the last game script did not: the message shows", () => {
  assert.ok(run({ three: true, loop: false }).fire(), "a partial cache missing a game script must not leave the title hung in silence");
});

test("the engine and the last game script are both there: nothing shows", () => {
  assert.equal(run({ three: true, loop: true }).fire(), undefined);
});

test("the message is never shown twice", () => {
  assert.equal(run({ three: false, shown: true }).fire(), undefined);
});

test("a slow connection: the message removes itself once the engine and the last game script arrive, and the check stops", () => {
  const r = run({ three: false, loop: false });
  assert.ok(r.fire(), "the message shows at 15 s");
  assert.equal(r.intervals.length, 1);
  r.intervals[0][0]();
  assert.equal(r.body.length, 1, "still missing: the message stays");
  r.ctx.THREE = {};
  r.intervals[0][0]();
  assert.equal(r.body.length, 1, "the engine alone is not enough");
  vm.runInContext("function loop(){}", r.ctx);
  r.intervals[0][0]();
  assert.equal(r.body.length, 0, "both arrived: the message goes away");
  assert.equal(r.cleared.length, 1, "and the check stops");
});

test("no message, no repeating check", () => {
  const r = run({ three: true, loop: true });
  r.fire();
  assert.equal(r.intervals.length, 0);
});
