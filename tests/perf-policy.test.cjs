"use strict";
// js/00c-perf-policy.js: the pure rules behind the frame-rate limit, the auto-quality scale floor and the shadow-map cadence.
// It is a classic script that assigns a global (`const PerfPolicy = ...`), so it is loaded here the way the page loads it: into one vm context.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const SRC = fs.readFileSync(path.join(__dirname, "..", "js", "00c-perf-policy.js"), "utf8");
const P = vm.runInNewContext(SRC + "\n;PerfPolicy", {});

test("fpsCap: a phone with no saved choice gets 60 (half the GPU work on a 120 Hz screen); Potato gets 30", () => {
  assert.equal(P.fpsCap({ opt: {}, touch: true, tierName: "Medium" }), 60);
  assert.equal(P.fpsCap({ opt: {}, touch: true, tierName: "Ultra High" }), 60);
  assert.equal(P.fpsCap({ opt: {}, touch: true, tierName: "Low" }), 60);
  assert.equal(P.fpsCap({ opt: {}, touch: true, tierName: "Potato" }), 30);
});

test("fpsCap: a computer with no saved choice is not limited (today's behaviour)", () => {
  assert.equal(P.fpsCap({ opt: {}, touch: false }), 0);
  assert.equal(P.fpsCap({ opt: {}, touch: false, tierName: "Potato" }), 0);
  assert.equal(P.fpsCap({}), 0);
  assert.equal(P.fpsCap(), 0);
  assert.equal(P.fpsCap({ opt: null, touch: false }), 0);
});

test("fpsCap: an explicit choice beats the device default", () => {
  assert.equal(P.fpsCap({ opt: { fps: "none" }, touch: true }), 0);
  assert.equal(P.fpsCap({ opt: { fps: "none" }, touch: true, tierName: "Potato" }), 0);
  assert.equal(P.fpsCap({ opt: { fps: 30 } }), 30);
  assert.equal(P.fpsCap({ opt: { fps: 30 }, touch: true }), 30);
  assert.equal(P.fpsCap({ opt: { fps: 60 }, touch: false }), 60);
  assert.equal(P.fpsCap({ opt: { fps: "60" } }), 60, "a numeric string from an older save");
});

test("fpsCap: legacy or odd saved values mean Default, not a cap", () => {
  for (const fps of [0, "", "0", null, undefined, NaN, false, "abc", -5, {}, [], Infinity]) {
    assert.equal(P.fpsCap({ opt: { fps }, touch: false }), 0, "desktop " + String(fps));
    assert.equal(P.fpsCap({ opt: { fps }, touch: true, tierName: "Medium" }), 60, "phone " + String(fps));
  }
});

test("fpsCap: the battery saver forces 30, 'off' never does", () => {
  assert.equal(P.fpsCap({ opt: { bsave: "on" } }), 30);
  assert.equal(P.fpsCap({ opt: { bsave: "on", fps: "none" }, touch: false }), 30, "beats an explicit No limit");
  assert.equal(P.fpsCap({ opt: { bsave: "on", fps: 60 } }), 30);
  assert.equal(P.fpsCap({ opt: {}, battLow: true }), 30);
  assert.equal(P.fpsCap({ opt: { bsave: "auto" }, battLow: true }), 30);
  assert.equal(P.fpsCap({ battLow: true }), 30);
  assert.equal(P.fpsCap({ opt: { bsave: "auto" }, battLow: false }), 0);
  assert.equal(P.fpsCap({ opt: { bsave: "off" }, battLow: true }), 0, "off means off, even on a low battery");
  assert.equal(P.fpsCap({ opt: { bsave: "off" }, battLow: true, touch: true, tierName: "Medium" }), 60);
});

test("scaleFloor: half resolution on a phone, 0.7 on a computer", () => {
  assert.equal(P.scaleFloor({ touch: true }), 0.5);
  assert.equal(P.scaleFloor({ touch: false }), 0.7);
  assert.equal(P.scaleFloor({}), 0.7);
  assert.equal(P.scaleFloor(), 0.7);
});

test("shadowEvery: every frame on a computer's Ultra High and High, every 2nd on Medium, every 3rd on a phone", () => {
  assert.equal(P.shadowEvery({ tierName: "Ultra High", touch: false }), 1);
  assert.equal(P.shadowEvery({ tierName: "High", touch: false }), 1);
  assert.equal(P.shadowEvery({ tierName: "Medium", touch: false }), 2);
  for (const tierName of ["Ultra High", "High", "Medium", "Low", "Potato"]) assert.equal(P.shadowEvery({ tierName, touch: true }), 3, "phone " + tierName);
  // Low and Potato draw no shadows, so the number only has to match what the loop did before (every other frame)
  assert.equal(P.shadowEvery({ tierName: "Low", touch: false }), 2);
  assert.equal(P.shadowEvery({ tierName: "Potato", touch: false }), 2);
  // an unknown tier is treated like the best one: never stale
  assert.equal(P.shadowEvery({ touch: false }), 1);
  assert.equal(P.shadowEvery(), 1);
});

test("fpsOption and fpsFromSelect: the settings list shows the right entry for every stored value and stores 'none', a number or nothing", () => {
  assert.equal(P.fpsOption({}), "");
  assert.equal(P.fpsOption(null), "");
  for (const fps of [0, "", null, undefined, "abc", NaN, 45, 144]) assert.equal(P.fpsOption({ fps }), "", String(fps));
  assert.equal(P.fpsOption({ fps: "none" }), "none");
  assert.equal(P.fpsOption({ fps: 60 }), "60");
  assert.equal(P.fpsOption({ fps: "60" }), "60");
  assert.equal(P.fpsOption({ fps: 30 }), "30");
  assert.equal(P.fpsFromSelect(""), undefined);
  assert.equal(P.fpsFromSelect("none"), "none");
  assert.equal(P.fpsFromSelect("60"), 60);
  assert.equal(P.fpsFromSelect("30"), 30);
  assert.equal(P.fpsFromSelect("0"), undefined, "the old 'No limit' value falls back to Default");
  assert.equal(P.fpsFromSelect("junk"), undefined);
  // what the select stores always reads back as the entry that was picked
  for (const v of ["", "none", "60", "30"]) assert.equal(P.fpsOption({ fps: P.fpsFromSelect(v) }), v);
});

test("coversCanvas: only an opaque, flat page background lets the loop stop drawing the world behind it", () => {
  const cs = (backgroundColor, backgroundImage = "none", opacity = "1") => ({ backgroundColor, backgroundImage, opacity });
  assert.equal(P.coversCanvas(cs("rgb(18, 46, 41)")), true);
  assert.equal(P.coversCanvas(cs("rgba(18, 46, 41, 1)")), true);
  assert.equal(P.coversCanvas(cs("rgba(18, 46, 41, 0.8)")), false, "the page background today (#122e29cc)");
  assert.equal(P.coversCanvas(cs("rgba(0, 0, 0, 0)")), false);
  assert.equal(P.coversCanvas(cs("transparent")), false);
  assert.equal(P.coversCanvas(cs("color(srgb 0.07 0.18 0.16 / 0.8)")), false);
  assert.equal(P.coversCanvas(cs("color(srgb 0.07 0.18 0.16)")), true);
  assert.equal(P.coversCanvas(cs("rgb(18 46 41 / 0.5)")), false);
  assert.equal(P.coversCanvas(cs("rgb(18, 46, 41)", "radial-gradient(red, blue)")), false, "a gradient may be see-through");
  assert.equal(P.coversCanvas(cs("rgb(18, 46, 41)", "none", "0.5")), false, "a faded page shows the world");
  assert.equal(P.coversCanvas(cs("not a colour")), false, "anything unreadable keeps drawing");
  assert.equal(P.coversCanvas(null), false);
  assert.equal(P.coversCanvas(), false);
});

test("scaleStepAllowed: only a reversal waits 3 s; a step the same way as the last one, or the first step, goes at once", () => {
  assert.equal(P.SCALE_GAP_MS, 3000);
  // same direction: a struggling device keeps stepping down at the controller's own pace
  assert.equal(P.scaleStepAllowed(10000, 10000, -1, -1), true);
  assert.equal(P.scaleStepAllowed(10001, 10000, -1, -1), true);
  assert.equal(P.scaleStepAllowed(10000, 9999, 1, 1), true);
  // reversal: a step up right after a step down (and the other way round) is held back for 3000 ms, then allowed
  assert.equal(P.scaleStepAllowed(10000, 10000, -1, 1), false);
  assert.equal(P.scaleStepAllowed(10000, 7001, -1, 1), false);
  assert.equal(P.scaleStepAllowed(10000, 7000, -1, 1), true);
  assert.equal(P.scaleStepAllowed(10000, 9999, 1, -1), false);
  assert.equal(P.scaleStepAllowed(12999, 10000, 1, -1), false);
  assert.equal(P.scaleStepAllowed(13000, 10000, 1, -1), true);
  // the first change ever (no direction yet) is never held back
  assert.equal(P.scaleStepAllowed(500, -1e9, 0, -1), true);
  assert.equal(P.scaleStepAllowed(500, -1e9, 0, 1), true);
  assert.equal(P.scaleStepAllowed(500, 400, 0, 1), true);
  // five steps down in a row, one per ~1.2 s tick, none of them held: 1.0 -> 0.5 in five ticks
  let t = 0, last = -1e9, dir = 0, n = 0;
  for (let i = 0; i < 5; i++) { t += 1200; assert.equal(P.scaleStepAllowed(t, last, dir, -1), true, "tick " + i); last = t; dir = -1; n++; }
  assert.equal(n, 5);
});

// run a display at `hz` for `secs` seconds against a cap; returns the frames that ran and the longest gap between two of them
function simulate(hz, fcap, secs = 10, jitter = 0) {
  const p = { next: 0 }, ran = [], step = 1000 / hz;
  for (let t = step; t <= secs * 1000; t += step) { const now = t + (jitter ? Math.sin(t) * jitter : 0); if (P.pace(p, now, fcap)) ran.push(now); }
  let gap = 0; for (let i = 1; i < ran.length; i++) gap = Math.max(gap, ran[i] - ran[i - 1]);
  return { fps: ran.length / secs, gap };
}

test("pace: a 60 cap still averages 60 on 90, 120, 144 and 240 Hz screens (the old 'wait 14.7 ms' rule gave 45 and 48)", () => {
  for (const hz of [60, 90, 120, 144, 165, 240]) {
    const r = simulate(hz, 60);
    assert.ok(Math.abs(r.fps - 60) <= 1.5, `${hz} Hz: ${r.fps} fps`);
    assert.ok(r.gap <= 2000 / hz + 1000 / 60 - 1, `${hz} Hz: longest gap ${r.gap.toFixed(1)} ms`);
  }
});

test("pace: a 30 cap averages 30 on 60, 90, 120 and 144 Hz screens, and a jittery 60 Hz screen still gets 60", () => {
  for (const hz of [60, 90, 120, 144]) { const r = simulate(hz, 30); assert.ok(Math.abs(r.fps - 30) <= 1, `${hz} Hz: ${r.fps} fps`); }
  const j = simulate(60, 60, 10, 1.2); assert.ok(Math.abs(j.fps - 60) <= 1.5, `jittery 60 Hz: ${j.fps} fps`);
  const j30 = simulate(60, 30, 10, 1.2); assert.ok(Math.abs(j30.fps - 30) <= 1, `jittery 60 Hz at 30: ${j30.fps} fps`);
});

test("pace: no cap runs every refresh, a screen slower than the cap loses nothing, and a stall does not lead to a burst", () => {
  assert.ok(Math.abs(simulate(144, 0).fps - 144) < 0.2, "no cap: every refresh runs");
  assert.ok(Math.abs(simulate(60, 120).fps - 60) < 0.2, "a 60 Hz screen with a 120 cap runs every refresh");
  const p = { next: 0 };
  assert.equal(P.pace(p, 1000, 60), true);
  for (const t of [1004, 1008, 1012]) assert.equal(P.pace(p, t, 60), false, "right after a frame");
  assert.equal(P.pace(p, 1017, 60), true);
  // 5 s of nothing (a hidden tab), then refreshes at 120 Hz: one frame runs at once and the next waits a whole interval
  assert.equal(P.pace(p, 6000, 60), true);
  assert.equal(P.pace(p, 6008.3, 60), false);
  assert.equal(P.pace(p, 6016.7, 60), true);
  // turning the cap off and on again starts clean
  assert.equal(P.pace(p, 7000, 0), true);
  assert.equal(P.pace(p, 7001, 30), true);
  assert.equal(P.pace(p, 7010, 30), false);
});

test("the Settings frame-rate list says what Default means on each kind of device", () => {
  const ui = fs.readFileSync(path.join(__dirname, "..", "js", "10-ui-pages.js"), "utf8");
  assert.ok(ui.includes('[["","Default (60 on phones, no limit on computers)"],["none","No limit"]'), "first option of the Frame rate limit list");
  assert.equal(P.fpsCap({ opt: {}, touch: true, tierName: "Medium" }), 60, "what the label says: a phone's Default is 60");
  assert.equal(P.fpsCap({ opt: {}, touch: false, tierName: "Medium" }), 0, "and a computer's is no limit (0 = no cap)");
});
