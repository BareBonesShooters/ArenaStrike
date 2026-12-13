"use strict";
// A monster breaking the ground (spawnFx in js/02-render-audio.js) shows a ring at once and a second one 260 ms later. That second ring is a timer, so it
// must belong to the world it was started in: when the title reel ends or a map is rebuilt inside those 260 ms (the faster the page starts, the likelier
// that is), a ring from the old world would pop up in the new one, and tools/perf.mjs counted it as two extra draw calls on lv:forge (Low and Potato).
// The test loads just that function with stubs and a fake timer, so no browser is needed.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const SRC = fs.readFileSync(path.join(__dirname, "..", "js", "02-render-audio.js"), "utf8");

function load() {
  const a = SRC.indexOf("function spawnFx("), b = SRC.indexOf("\nlet roarT", a);
  assert.ok(a >= 0 && b > a, "js/02-render-audio.js holds spawnFx");
  const rings = [], timers = [];
  const ctx = {
    Gfx: { crack() {}, ring: (...args) => rings.push(args), column() {}, flare() {}, bolt() {} }, Fx: { burst() {} },
    WORLD: { group: { name: "world A" } }, P: { x: 0, z: 0 }, rnd: () => 1, snd() {}, clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), Math,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC.slice(a, b) + "\n;this.spawnFx=spawnFx;", ctx);
  return { ctx, rings, timers };
}

test("spawnFx shows its first ring at once and schedules the second one 260 ms later", () => {
  const { ctx, rings, timers } = load();
  ctx.spawnFx(3, 4, false);
  assert.equal(rings.length, 1);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 260);
  timers[0].fn();
  assert.equal(rings.length, 2, "the world did not change, so the second ring appears");
});

test("the second ring is dropped when the world was rebuilt in between", () => {
  const { ctx, rings, timers } = load();
  ctx.spawnFx(3, 4, false);
  ctx.WORLD.group = null; // disposeWorld()
  ctx.WORLD.group = { name: "world B" }; // buildWorld()
  timers[0].fn();
  assert.equal(rings.length, 1, "no ring from the old world in the new one");
});

test("the second ring is dropped when the world is gone (group cleared) as well", () => {
  const { ctx, rings, timers } = load();
  ctx.spawnFx(3, 4, true);
  ctx.WORLD.group = null;
  timers[0].fn();
  assert.equal(rings.length, 1);
});
