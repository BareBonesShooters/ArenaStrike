"use strict";
// Pure helpers of js/10f-pause-ui.js (the pause screen's confirm, tabs, focus trap and run line) and the pause-menu rules of js/10e-menu-nav.js,
// each run in a sandbox with no document. tools/probe-pause.mjs checks the same behaviour in a real browser.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const load = f => { const ctx = { Math, Number, Object, Array, String, module: { exports: {} } }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f }); return ctx.module.exports; };
const P = load("10f-pause-ui.js"), N = load("10e-menu-nav.js");

test("confirmGate ignores a second press inside 400 ms", () => {
  assert.equal(P.confirmGate(0, 399), "ignore");
  assert.equal(P.confirmGate(0, 0), "ignore");
  assert.equal(P.confirmGate(0, 400), "confirm");
  assert.equal(P.confirmGate(0, 3000), "confirm");
  assert.equal(P.confirmGate(0, 3001), "expired");
  assert.equal(P.confirmGate(1000, 1500), "confirm", "measured from armedAt, not from zero");
  assert.equal(P.confirmGate(0, 200, { guard: 100 }), "confirm", "options override the defaults");
});
test("nextTab wraps and honours Home End", () => {
  const k = ["controls", "audio", "display"];
  assert.equal(P.nextTab(k, "display", "ArrowRight"), "controls");
  assert.equal(P.nextTab(k, "controls", "ArrowLeft"), "display");
  assert.equal(P.nextTab(k, "controls", "ArrowRight"), "audio");
  assert.equal(P.nextTab(k, "audio", "ArrowLeft"), "controls");
  assert.equal(P.nextTab(k, "audio", "Home"), "controls");
  assert.equal(P.nextTab(k, "audio", "End"), "display");
  assert.equal(P.nextTab(k, "audio", "ArrowDown"), "audio", "an unknown key keeps the tab");
  assert.equal(P.nextTab(k, "audio", "Enter"), "audio");
  assert.equal(P.nextTab([], "audio", "ArrowRight"), "audio", "no tabs: nothing moves");
});
test("trapIndex cycles", () => {
  assert.equal(P.trapIndex(4, 3, false), 0);
  assert.equal(P.trapIndex(4, 0, true), 3);
  assert.equal(P.trapIndex(4, 1, false), 2);
  assert.equal(P.trapIndex(4, 2, true), 1);
  assert.equal(P.trapIndex(4, -1, false), 0, "focus outside the list enters at the first");
  assert.equal(P.trapIndex(4, -1, true), 3, "and with Shift at the last");
  assert.equal(P.trapIndex(4, 9, false), 0);
  assert.equal(P.trapIndex(0, 0, false), -1);
  assert.equal(P.trapIndex(1, 0, false), 0);
});
test("runLine prints only real fields", () => {
  assert.equal(P.runLine({ mode: "Monster Rush", wave: 7, kills: 41, time: 312 }), "Monster Rush · Wave 7 · 41 kills · 5:12");
  assert.equal(P.runLine({}), "");
  assert.equal(P.runLine({ wave: NaN, kills: undefined }), "");
  assert.equal(P.runLine(), "");
  assert.equal(P.runLine({ mode: "Duel vs Bot", score: 3, kills: 1 }), "Duel vs Bot · Score 3 · 1 kill");
  assert.equal(P.runLine({ mode: "Parkour", time: 65.9 }), "Parkour · 1:05");
  assert.equal(P.runLine({ mode: "  ", wave: 0, time: Infinity, kills: -1, score: "7" }), "", "blank, zero, infinite, negative and non-numeric fields are dropped");
  for (const bad of [P.runLine({ wave: NaN, kills: NaN, time: NaN, score: NaN, mode: undefined }), P.runLine({ mode: "A", kills: null })]) assert.doesNotMatch(bad, /NaN|undefined|null/);
});
test("MenuNav is active in the paused state only", () => {
  assert.equal(N.isActive("ps", "pause"), true);
  assert.equal(N.isActive("ps", "play"), false);
  assert.equal(N.isActive("ps", "lobby"), false);
  assert.equal(N.isActive("hud", "pause"), false);
  assert.equal(N.isActive("", "pause"), false);
  assert.equal(N.isActive("pg", "lobby"), true, "pages are unchanged");
  assert.equal(N.isActive("lobby", "lobby"), true);
  assert.equal(N.isActive("lobby", "play"), false);
  assert.deepEqual({ ...N.padAction(9, "ps") }, { back: true }, "Start resumes from the pause menu");
  assert.equal(N.padAction(9, ""), null);
  assert.equal(N.padAction(9), null, "Start does nothing in the other menus");
  assert.equal(N.padAction(9, "pg"), null);
  assert.deepEqual({ ...N.padAction(1, "ps") }, { back: true }, "B resumes too");
});
test("the pause menu is not a blocking modal for the menu keys", () => {
  const doc = sel => ({ body: { classList: { contains: () => false } }, querySelector: s => { window_ = s; return sel(s) ? {} : null; } });
  let window_ = "";
  assert.equal(N.modalOpen(doc(s => /aria-modal/.test(s) && !/:not\(#ps\)/.test(s))), false, "the aria-modal query must skip #ps");
  assert.match(window_, /aria-modal="true"\]:not\(\.hid\):not\(#ps\)/);
});
