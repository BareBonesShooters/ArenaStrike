"use strict";
// Pure helpers of js/10e-menu-nav.js (keyboard and gamepad menu navigation), run in a sandbox with no document: fake nodes stand in for the DOM.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "10e-menu-nav.js"), "utf8");
function load() { const ctx = { Math, Number, Object, Array, String, module: { exports: {} } }; vm.createContext(ctx); vm.runInContext(src, ctx, { filename: "10e-menu-nav.js" }); return ctx.module.exports; }
const N = load();

// a fake node: the few members focusOrder reads. up is the list of classes and attributes on its ancestors-or-self that closest() should match.
const node = (id, o = {}) => ({ id, disabled: !!o.disabled, hidden: !!o.hidden, tab: o.tab, gone: o.gone || [], closest(sel) { return sel.split(",").some(s => this.gone.includes(s.trim())) ? this : null; }, getAttribute(n) { return n === "tabindex" ? (this.tab == null ? null : String(this.tab)) : null; } });
const root = list => ({ querySelectorAll: () => list });
const ids = a => [...a].map(x => x.id);
const GONE = N.GONE_SEL.split(",").map(s => s.trim());

test("focusOrder keeps document order: top bar first, then the content", () => {
  const out = N.focusOrder(root([node("logo"), node("tab-play"), node("tab-shop"), node("mode-1"), node("go")]));
  assert.deepEqual(ids(out), ["logo", "tab-play", "tab-shop", "mode-1", "go"]);
});
test("focusOrder skips disabled, hidden, tabindex -1 and nodes under .hid, [hidden] or [inert]", () => {
  const list = [node("ok"), node("dis", { disabled: true }), node("hid", { hidden: true }), node("neg", { tab: -1 }), node("under-hid", { gone: [".hid"] }), node("under-hidden", { gone: ["[hidden]"] }), node("under-inert", { gone: ["[inert]"] }), node("ok2", { tab: 0 })];
  assert.deepEqual(ids(N.focusOrder(root(list))), ["ok", "ok2"]);
  assert.ok(GONE.includes(".hid") && GONE.includes("[hidden]") && GONE.includes("[inert]"));
});
test("focusOrder lists the More menu items only while the menu is open (it is inert while closed)", () => {
  const closed = [node("more"), node("mi-servers", { gone: ["[inert]"] }), node("go")], open = [node("more"), node("mi-servers"), node("go")];
  assert.deepEqual(ids(N.focusOrder(root(closed))), ["more", "go"]);
  assert.deepEqual(ids(N.focusOrder(root(open))), ["more", "mi-servers", "go"]);
});
test("focusOrder asks the optional visibility test (layout) last", () => {
  const list = [node("a"), node("b"), node("c")];
  assert.deepEqual(ids(N.focusOrder(root(list), n => n.id !== "b")), ["a", "c"]);
});

test("keyAction maps Q and E to tab steps, arrows to directions, Enter to activate; other keys to nothing", () => {
  assert.deepEqual({ ...N.keyAction("KeyQ") }, { tab: -1 });
  assert.deepEqual({ ...N.keyAction("KeyE") }, { tab: 1 });
  assert.deepEqual({ ...N.keyAction("ArrowUp") }, { dir: "up" });
  assert.deepEqual({ ...N.keyAction("ArrowDown") }, { dir: "down" });
  assert.deepEqual({ ...N.keyAction("ArrowLeft") }, { dir: "left" });
  assert.deepEqual({ ...N.keyAction("ArrowRight") }, { dir: "right" });
  assert.deepEqual({ ...N.keyAction("Enter") }, { act: true });
  assert.equal(N.keyAction("KeyW"), null); assert.equal(N.keyAction("Space"), null); assert.equal(N.keyAction("Escape"), null);
});
test("stickDir has a 0.4 dead zone and picks the stronger axis", () => {
  assert.equal(N.STICK_DZ, .4);
  assert.equal(N.stickDir(.39, 0), null); assert.equal(N.stickDir(0, -.39), null); assert.equal(N.stickDir(.3, .3), null);
  assert.equal(N.stickDir(.9, .2), "right"); assert.equal(N.stickDir(-.9, .2), "left");
  assert.equal(N.stickDir(.2, -.9), "up"); assert.equal(N.stickDir(.2, .9), "down");
  assert.equal(N.stickDir(.6, .55), "right", "the stronger axis wins");
  assert.equal(N.stickDir(NaN, undefined), null);
});
test("padAction maps the standard-mapping buttons: A, B, LB, RB and the d-pad", () => {
  assert.deepEqual({ ...N.padAction(0) }, { act: true });
  assert.deepEqual({ ...N.padAction(1) }, { back: true });
  assert.deepEqual({ ...N.padAction(4) }, { tab: -1 });
  assert.deepEqual({ ...N.padAction(5) }, { tab: 1 });
  assert.deepEqual({ ...N.padAction(12) }, { dir: "up" }); assert.deepEqual({ ...N.padAction(13) }, { dir: "down" });
  assert.deepEqual({ ...N.padAction(14) }, { dir: "left" }); assert.deepEqual({ ...N.padAction(15) }, { dir: "right" });
  assert.equal(N.padAction(2), null); assert.equal(N.padAction(7), null, "RT (fire in a match) does nothing in menus"); assert.equal(N.padAction(9), null, "Start (pause in a match) does nothing in menus");
});

const R = (x, y, w = 100, h = 40) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
test("pickDir moves to the nearest control in the pressed direction", () => {
  const cur = R(200, 200), c = [{ id: "left", r: R(60, 200) }, { id: "right", r: R(340, 200) }, { id: "up", r: R(200, 140) }, { id: "down", r: R(200, 260) }, { id: "far-down", r: R(200, 420) }];
  const pick = d => (N.pickDir(cur, c.map(x => x.r), d) || {}).i;
  assert.equal(c[pick("left")].id, "left"); assert.equal(c[pick("right")].id, "right"); assert.equal(c[pick("up")].id, "up"); assert.equal(c[pick("down")].id, "down");
});
test("pickDir prefers the one in line over a nearer one off to the side, and returns null at an edge", () => {
  const cur = R(200, 200), cands = [R(420, 205), R(330, 330, 30, 30)]; // one right in the row (far), one diagonal (near)
  assert.equal(N.pickDir(cur, cands, "right").i, 0);
  assert.equal(N.pickDir(cur, [R(60, 200)], "right"), null, "nothing to the right");
  assert.equal(N.pickDir(cur, [], "down"), null);
});
test("pickDir on a card grid steps to the card below, not a diagonal one", () => {
  const grid = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) grid.push(R(20 + c * 180, 100 + r * 220, 170, 200));
  const cur = grid[5]; // row 1, column 1
  const others = grid.filter((_, i) => i !== 5);
  assert.deepEqual({ ...others[N.pickDir(cur, others.map(x => x), "down").i] }, { ...grid[9] });
  assert.deepEqual({ ...others[N.pickDir(cur, others, "up").i] }, { ...grid[1] });
  assert.deepEqual({ ...others[N.pickDir(cur, others, "left").i] }, { ...grid[4] });
});

test("tabStep steps through the tabs, clamps at the ends and starts from either end when nothing is current", () => {
  assert.equal(N.tabStep(5, 2, 1), 3); assert.equal(N.tabStep(5, 2, -1), 1);
  assert.equal(N.tabStep(5, 4, 1), 4); assert.equal(N.tabStep(5, 0, -1), 0);
  assert.equal(N.tabStep(5, -1, 1), 0); assert.equal(N.tabStep(5, -1, -1), 4);
  assert.equal(N.tabStep(0, -1, 1), -1);
});

test("the navigator is inert unless a menu view is open and no match is running", () => {
  assert.equal(N.isActive("lobby", "lobby"), true);
  assert.equal(N.isActive("pg", "lobby"), true);
  assert.equal(N.isActive("hud", "play"), false, "in a match");
  assert.equal(N.isActive("hud", "lobby"), false);
  assert.equal(N.isActive("lobby", "play"), false, "state play wins");
  assert.equal(N.isActive("pg", "play"), false);
  for (const v of ["", "ps", "end", undefined, null]) assert.equal(N.isActive(v, "lobby"), false, String(v));
});
test("Enter never double-activates: a native button, link or field keeps its own Enter", () => {
  for (const t of ["BUTTON", "A", "SUMMARY", "INPUT", "SELECT", "TEXTAREA"]) assert.equal(N.ownsEnter({ tagName: t }), true, t);
  assert.equal(N.ownsEnter({ tagName: "BODY" }), false); assert.equal(N.ownsEnter({ tagName: "DIV" }), false); assert.equal(N.ownsEnter(null), false);
});
test("fields keep their keys: typing and sliders are never hijacked", () => {
  for (const t of ["INPUT", "TEXTAREA", "SELECT"]) assert.equal(N.isField({ tagName: t }), true, t);
  assert.equal(N.isField({ tagName: "BUTTON" }), false); assert.equal(N.isField({ tagName: "DIV", isContentEditable: true }), true); assert.equal(N.isField(null), false);
});
test("the file does not touch the in-match gamepad code or add an Escape handler", () => {
  assert.ok(!/Pad\.frame|AN\.pad|Aim\.|pauseGame\(/.test(src), "no in-match calls");
  assert.ok(!/addEventListener\(\s*["']keydown["'][^)]*\)[^;]*code===["']Escape/.test(src), "Escape stays in js/10-ui-pages.js");
});

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
test("index.html loads the navigator after the top bar script and the small-screen sheet after the main one", () => {
  const at = s => html.indexOf(s);
  assert.ok(at('data-src="js/10d-ui-chrome.js"') > 0 && at('data-src="js/10e-menu-nav.js"') > at('data-src="js/10d-ui-chrome.js"'));
  assert.ok(at('<link rel="preload" as="script" href="js/10e-menu-nav.js">') > 0);
  assert.ok(at('href="css/ui-v6-small.css"') > at('href="css/ui-v6.css"'));
});
test("the lobby hint bar names only keys that are wired: Enter, arrows, Q/E (no Esc); the difficulty hint is tagged so it can hide", () => {
  const bar = html.match(/<nav class="kh v6" id="keyhints"[\s\S]*?<\/nav>/)[0];
  assert.match(bar, /<kbd>Enter<\/kbd>/); assert.match(bar, /<kbd>Q<\/kbd><kbd>E<\/kbd>/); assert.match(bar, /data-h="df"/);
  assert.doesNotMatch(bar, /Esc|Back/);
});
test("the shop Enter tag is back, and the navigator ignores synthetic keys so the pad's Back cannot flip the glyphs", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "ui-v6.css"), "utf8");
  assert.doesNotMatch(css, /\.shp-key\{display:none \/\*/);
  assert.match(src, /function onKey\(e\)\{\s*if\(!e\.isTrusted\)return;[^\n]*\n\s*setIn\("key"\)/);
});
test("one rule for Enter and pad A: the picked row goes, the selected shop card moves focus to Buy (a second press buys), the rest activate as themselves", () => {
  assert.match(src, /function resolve\(cur\)/);
  assert.match(src, /classList\.contains\("lm"\)&&cur\.classList\.contains\("on"\)/);
  assert.match(src, /return\{focus:b\}/);
  assert.match(src, /const r=resolve\(/); // onKey and activate both go through resolve
  assert.equal((src.match(/resolve\(/g) || []).length >= 3, true);
});
test("the phone sheet animation is opacity and translateY only, and is off under reduced motion and on body.lite", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "ui-v6-small.css"), "utf8");
  const kf = css.match(/@keyframes shsheet\{([^}]*\}[^}]*)\}/)[1];
  assert.match(kf, /opacity:0;transform:translateY\(16px\)/); assert.doesNotMatch(kf, /width|height|filter|shadow/);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{\s*body:not\(\.lite\) \.shp-side\.pop/);
});

test("a modal blocks the menu keys: the entry dialog (<dialog>, body.entry-open) and aria-modal sheets", () => {
  const doc = (cls, sel) => ({ body: { classList: { contains: c => cls.includes(c) } }, querySelector: s => sel.some(x => s.includes(x)) ? {} : null });
  assert.equal(N.modalOpen(doc([], [])), false);
  assert.equal(N.modalOpen(doc(["entry-open"], [])), true);
  assert.equal(N.modalOpen(doc([], ["dialog[open]"])), true);
  assert.equal(N.modalOpen(doc([], ['aria-modal="true"'])), true);
});
