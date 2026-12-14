"use strict";
// Pure helpers of js/10d-ui-chrome.js (the top bar), run in a sandbox with stand-ins for the game globals.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "10d-ui-chrome.js"), "utf8");
// the real pass curve and tier lookup, cut out of js/01-core.js, so a change there shows up here
const core = fs.readFileSync(path.join(__dirname, "..", "js", "01-core.js"), "utf8");
const curve = core.match(/^const BP_TIERS=.*$/m)[0], tierFn = core.match(/^function bpTier\(\)\{.*\}\s*$/m)[0];
const BP_XP = vm.runInContext(curve + "\n;BP_XP", vm.createContext({ Math }));
function load(xp) {
  const S = { bpXP: xp };
  const ctx = { Math, Number, Object, Array, String, S, module: { exports: {} } };
  vm.createContext(ctx); vm.runInContext(curve + "\n" + tierFn, ctx); vm.runInContext(src, ctx, { filename: "10d-ui-chrome.js" });
  return ctx.module.exports;
}
test("levelInfo at the start of tier 0 is level 0 with an empty bar", () => {
  assert.deepEqual({ ...load(0).levelInfo() }, { lv: 0, seg: 0, segs: 6 });
});
test("levelInfo at the start of tier 1 is level 1 with an empty bar", () => {
  assert.deepEqual({ ...load(BP_XP[1]).levelInfo() }, { lv: 1, seg: 0, segs: 6 });
});
test("levelInfo fills segments in proportion to progress inside the tier", () => {
  const a = BP_XP[74], b = BP_XP[75], half = Math.floor((a + b) / 2);
  const r = load(half).levelInfo();
  assert.equal(r.lv, 74); assert.equal(r.segs, 6); assert.ok(r.seg >= 2 && r.seg <= 4, "about half: " + r.seg);
  assert.equal(load(b - 1).levelInfo().seg, 5, "one XP short of the next tier shows five of six");
});
test("levelInfo at the last tier shows a full bar and does not divide by zero", () => {
  const r = load(BP_XP[150]).levelInfo();
  assert.deepEqual({ ...r }, { lv: 150, seg: 6, segs: 6 });
  assert.deepEqual({ ...load(BP_XP[150] + 99999).levelInfo() }, { lv: 150, seg: 6, segs: 6 });
});
test("levelInfo copes with a missing or odd save value", () => {
  for (const v of [undefined, null, NaN, -50, "12"]) { const r = load(v).levelInfo(); assert.ok(r.lv >= 0 && r.seg >= 0 && r.seg <= 6, String(v)); }
});
test("tabFade right is true while tabs are cut", () => {
  const { tabFade } = load(0);
  assert.deepEqual({ ...tabFade(0, 390, 520) }, { left: false, right: true });
  assert.deepEqual({ ...tabFade(130, 390, 520) }, { left: true, right: false }); // 130 + 390 === 520: the end
  assert.deepEqual({ ...tabFade(0, 520, 520) }, { left: false, right: false }); // everything fits
  assert.deepEqual({ ...tabFade(60, 390, 520) }, { left: true, right: true });  // in the middle
  assert.deepEqual({ ...tabFade(0.6, 390, 390.8) }, { left: false, right: false }, "sub-pixel slack is not a cut");
});
