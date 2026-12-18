"use strict";
// js/10g-backdrop.js, BackdropPic: the picture layers behind the lobby (opacity crossfade, a held picture drifts in CSS), and the css/ui-v6.css rules that draw them.
// The script loads the way the page loads it: one vm context, the file appended with an export line. Elements are fakes with a class set, attributes and manual onload/onerror;
// time is a manual clock passed in, so every fade is stepped, never waited for.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const SRC = fs.readFileSync(path.join(ROOT, "js", "10g-backdrop.js"), "utf8");
const ctx = vm.createContext({});
vm.runInContext(SRC + ";globalThis.BackdropPic=BackdropPic;globalThis.BackdropPlan=BackdropPlan;", ctx, { filename: "10g-backdrop.js" });
const BP = ctx.BackdropPic, FADE = ctx.BackdropPlan.FADE_MS;

function fakeEl() {
  const cls = new Set(), e = {
    attrs: {}, style: {}, srcSets: 0, complete: false, naturalWidth: 0, offsetWidth: 1, onload: null, onerror: null,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c), toggle(c, f) { if (f === undefined ? !cls.has(c) : f) cls.add(c); else cls.delete(c); }, list: () => [...cls].sort().join(" ") },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    set src(v) { this.attrs.src = String(v); this.srcSets++; this.complete = false; this.naturalWidth = 0; }, get src() { return this.attrs.src || ""; },
    load() { this.complete = true; this.naturalWidth = 800; if (this.onload) this.onload(); }, fail() { this.complete = true; this.naturalWidth = 0; if (this.onerror) this.onerror(); },
  };
  return e;
}
function setup(o = {}) {
  const layers = [fakeEl(), fakeEl(), fakeEl()], root = fakeEl(); root.querySelectorAll = () => layers;
  let t = 0, seq = 0, timers = []; const imgs = [];
  const clock = {
    now: () => t, setTimeout: (f, ms) => { const id = ++seq; timers.push({ id, at: t + ms, f }); return id; }, clearTimeout: id => { timers = timers.filter(x => x.id !== id); },
    advance(ms) { const end = t + ms; for (;;) { const nx = timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!nx) break; timers = timers.filter(x => x !== nx); t = nx.at; nx.f(); } t = end; },
  };
  let reduced = !!o.reduced; const fails = [];
  class FakeImage { constructor() { imgs.push(this); } set src(v) { this._s = v; } get src() { return this._s; } }
  const p = BP.create(root, { reduced: () => reduced, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, Image: FakeImage });
  p.onfail = id => fails.push(id);
  return { p, layers, root, clock, imgs, fails, setReduced: v => { reduced = v; } };
}
const byId = (layers, id) => layers.find(l => l.getAttribute("src") === "assets/maps/" + id + ".webp");
const U = id => "assets/maps/" + id + ".webp";

test("show sets the src only when called, never at create", () => {
  const { p, layers, imgs } = setup();
  assert.deepEqual(layers.map(l => l.srcSets), [0, 0, 0]); assert.equal(imgs.length, 0); assert.equal(p.top(), null);
  p.show("meadow", {});
  assert.equal(layers.filter(l => l.srcSets).length, 1); assert.equal(byId(layers, "meadow").srcSets, 1);
  assert.equal(p.top(), null, "not on screen until it has loaded");
  const l = byId(layers, "meadow"); l.load();
  assert.equal(p.top(), "meadow"); assert.ok(l.classList.contains("on") && l.classList.contains("top"));
});

test("a second show crossfades on a free layer and the first is hidden once covered", () => {
  const { p, layers, root, clock } = setup();
  p.show("meadow", {}); byId(layers, "meadow").load(); clock.advance(FADE + 50);
  const a = byId(layers, "meadow");
  p.show("ruin", {}); const b = byId(layers, "ruin");
  assert.notEqual(a, b); assert.ok(a.classList.contains("top"), "meadow stays on top until ruin has loaded");
  b.load();
  assert.equal(p.top(), "ruin"); assert.ok(b.classList.contains("on") && b.classList.contains("top")); assert.ok(a.classList.contains("on") && !a.classList.contains("top"), "the old one keeps showing under the fade");
  assert.ok(root.classList.contains("pic"));
  clock.advance(FADE + 50);
  assert.equal(a.classList.list(), "", "hidden once covered"); assert.equal(b.classList.list(), "on top");
  assert.equal(a.style.opacity, undefined, "opacity is the class's job, never inline"); assert.equal(b.style.opacity, undefined);
});

test("three changes inside one fade finish the middle one", () => {
  const { p, layers, clock } = setup();
  p.show("meadow", {}); byId(layers, "meadow").load(); clock.advance(FADE + 50);
  for (const id of ["ruin", "frost"]) { p.show(id, {}); byId(layers, id).load(); clock.advance(60); }
  const ruin = byId(layers, "ruin"), frost = byId(layers, "frost"), meadow = byId(layers, "meadow");
  assert.ok(meadow && ruin && frost && ruin.classList.contains("on"));
  p.show("neon", {});
  const neon = byId(layers, "neon");
  assert.equal(neon, meadow, "the bottom layer is reused");
  assert.ok(ruin.classList.contains("now") && !ruin.classList.contains("on"), "the middle one is finished at once");
  assert.ok(frost.classList.contains("top"));
  neon.load(); assert.equal(p.top(), "neon");
  clock.advance(FADE + 50);
  assert.equal(layers.filter(l => l.classList.contains("top")).length, 1);
  assert.equal(layers.filter(l => l.classList.list() !== "").length, 1, "only the top one is left");
});

test("a failed picture clears every layer and calls onfail with that id, never leaving another map's picture", () => {
  const { p, layers, root, fails, clock } = setup();
  p.show("meadow", {}); byId(layers, "meadow").load(); clock.advance(FADE + 50);
  p.show("ruin", {});
  byId(layers, "ruin").fail();
  assert.deepEqual(fails, ["ruin"]);
  for (const l of layers) assert.equal(l.classList.list(), "", "no layer is left showing");
  assert.equal(p.top(), null); assert.ok(!root.classList.contains("pic"));
  // a stale failure (the player moved on) is ignored
  p.show("frost", {}); const stale = byId(layers, "frost").onerror; p.show("neon", {});
  stale(); assert.deepEqual(fails, ["ruin"]);
  byId(layers, "neon").load(); assert.equal(p.top(), "neon");
  // and the same picture can be asked for again after a failure
  p.show("ruin", {}); assert.ok(byId(layers, "ruin"));
});

test("reduced motion and instant:true swap with no fade class", () => {
  const a = setup(); a.p.show("meadow", { instant: true }); const l = byId(a.layers, "meadow"); l.load();
  assert.ok(l.classList.contains("now") && !l.classList.contains("on"));
  a.p.show("ruin", { instant: true }); byId(a.layers, "ruin").load();
  assert.equal(a.layers.filter(x => x.classList.list() !== "").length, 1, "the old one is gone in the same step"); assert.equal(a.p.top(), "ruin");
  const b = setup({ reduced: true }); b.p.show("meadow", {}); byId(b.layers, "meadow").load();
  assert.ok(byId(b.layers, "meadow").classList.contains("now") && !byId(b.layers, "meadow").classList.contains("on"));
  b.p.clear({}); assert.equal(b.layers.filter(x => x.classList.list() !== "").length, 0, "reduced motion clears at once too");
});

test("hold adds the .hold class to the top layer only and removes it from a layer once it is hidden", () => {
  const { p, layers, clock } = setup();
  p.show("meadow", { hold: true }); const a = byId(layers, "meadow"); a.load();
  assert.ok(a.classList.contains("hold") && a.classList.contains("top"));
  clock.advance(FADE + 50);
  p.show("ruin", { hold: true }); const b = byId(layers, "ruin"); b.load();
  assert.ok(a.classList.contains("hold"), "the outgoing layer keeps its animation until hidden, so it does not jump mid-fade");
  assert.ok(b.classList.contains("hold"));
  clock.advance(FADE + 50);
  assert.equal(a.classList.contains("hold"), false); assert.equal(a.classList.list(), "");
  assert.deepEqual(layers.filter(l => l.classList.contains("hold")), [b], "exactly one layer animates in steady state");
  // a picture that masks a rebuild does not drift
  p.show("frost", { hold: false }); const c = byId(layers, "frost"); c.load();
  assert.equal(c.classList.contains("hold"), false);
  clock.advance(FADE + 50);
  assert.equal(layers.filter(l => l.classList.contains("hold")).length, 0);
  // the same picture asked for again with another hold flag updates the top layer in place
  const n = c.srcSets; p.show("frost", { hold: true }); assert.ok(c.classList.contains("hold")); assert.equal(c.srcSets, n, "no second fetch");
  p.show("frost", { hold: false }); assert.equal(c.classList.contains("hold"), false);
});

test("clear fades the picture out (opacity) or removes it at once, and a held layer keeps its motion while fading", () => {
  const { p, layers, root, clock } = setup();
  p.show("meadow", { hold: true }); const a = byId(layers, "meadow"); a.load(); clock.advance(FADE + 50);
  p.clear({});
  assert.ok(a.classList.contains("out") && !a.classList.contains("on") && !a.classList.contains("top") && a.classList.contains("hold"));
  assert.ok(!root.classList.contains("pic"), "the scrim fades with the picture"); assert.equal(p.top(), null);
  clock.advance(FADE + 50); assert.equal(a.classList.list(), "");
  p.show("ruin", {}); byId(layers, "ruin").load(); p.clear({ instant: true });
  assert.equal(layers.filter(l => l.classList.list() !== "").length, 0);
  // a picture still loading when clear() is called must not appear afterwards
  p.show("frost", {}); p.clear({}); byId(layers, "frost").load(); assert.equal(p.top(), null); assert.equal(layers.filter(l => l.classList.list() !== "").length, 0);
});

test("prefetch fetches one image once, and not the picture that is already showing", () => {
  const { p, layers, imgs } = setup();
  p.prefetch("sunset"); p.prefetch("sunset"); assert.equal(imgs.length, 1); assert.equal(imgs[0].src, U("sunset"));
  p.show("meadow", {}); byId(layers, "meadow").load(); p.prefetch("meadow"); assert.equal(imgs.length, 1);
  p.prefetch("frost"); assert.equal(imgs.length, 2);
});

test("pause toggles the paused class on the root", () => {
  const { p, root } = setup();
  p.pause(true); assert.ok(root.classList.contains("paused")); p.pause(false); assert.ok(!root.classList.contains("paused"));
});

// ---- the css ----
const raw = fs.readFileSync(path.join(ROOT, "css", "ui-v6.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
function rules(text, at = []) {
  const out = []; let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i); if (open < 0) break;
    const prelude = text.slice(i, open).trim(); let depth = 1, j = open + 1;
    while (j < text.length && depth) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
    const body = text.slice(open + 1, j - 1);
    if (/^@(media|supports)/.test(prelude)) out.push(...rules(body, [...at, prelude])); else if (/^@keyframes/.test(prelude)) out.push({ at, sel: prelude, body, kf: true }); else out.push({ at, sel: prelude, body });
    i = j;
  }
  return out;
}
const R = rules(raw), BK = R.filter(r => !r.kf && r.sel.split(",").some(s => /#bk\b|\.bk-pic/.test(s)));
const decls = b => b.split(";").map(d => d.trim()).filter(Boolean).map(d => { const k = d.indexOf(":"); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; });
const has = (r, k, re) => decls(r.body).some(([n, v]) => n === k && re.test(v));
const kf = () => { const k = R.find(r => r.kf && /@keyframes\s+bkdrift$/.test(r.sel)); assert.ok(k, "@keyframes bkdrift"); return k; };

test("the only animated properties are transform and opacity: bkdrift is a pure transform drift inside its overscan", () => {
  const k = rules(kf().body); assert.equal(k.length, 2, "from and to");
  const v = {};
  for (const r of k) {
    const d = decls(r.body); assert.deepEqual(d.map(x => x[0]), ["transform"], `${r.sel} sets only transform`);
    const sc = /scale\(\s*([\d.]+)\s*\)/.exec(d[0][1]), tr = /translate3d\(\s*(-?[\d.]+)(?:%|px)?\s*,\s*(-?[\d.]+)(?:%|px)?\s*,\s*0(?:px)?\s*\)/.exec(d[0][1]);
    assert.ok(sc && tr, `${r.sel}: scale() and translate3d(): ${d[0][1]}`); const first = d[0][1].indexOf("translate3d") < d[0][1].indexOf("scale(") ? "translate" : "scale"; // CSS applies the last function first: `translate scale` shifts by the stated percent, `scale translate` shifts by that times the scale
    v[r.sel] = { s: +sc[1], x: +tr[1], y: +tr[2], first }; v[r.sel].ex = Math.abs(v[r.sel].x) * (first === "translate" ? 1 : v[r.sel].s); v[r.sel].ey = Math.abs(v[r.sel].y) * (first === "translate" ? 1 : v[r.sel].s);
  }
  assert.match(decls(k.find(r => r.sel === "to").body)[0][1], /translate3d\([^)]*%/, "the shift is in percent of the layer");
  const f = v.from, t = v.to; assert.ok(f && t);
  assert.equal(f.s, 1); assert.ok(t.s > 1 && t.s <= 1.06, "scale 1 to at most 1.06");
  assert.equal(f.first, t.first, "both keyframes use the same function order (so they interpolate as one transform)");
  // the effective on-screen shift (after the scale is taken into account) is at most 2% of the layer and stays inside the overscan (scale s leaves (s-1)/2 of the layer on each side)
  for (const a of [f, t]) for (const m of [a.ex, a.ey]) { assert.ok(m <= 2 + 1e-9, "effective shift at most 2%: " + m); assert.ok(m <= (a.s - 1) * 50 + 1e-9, "the shifted edge stays inside the scale overscan: " + m); }
  assert.ok(t.ex > 0 && t.ey > 0, "the drift does move");
});

test("no filter, backdrop-filter, blur or box-shadow in the #bk rules", () => {
  assert.ok(BK.length >= 6, "#bk rules " + BK.length);
  for (const r of BK) for (const [k, v] of decls(r.body)) { assert.ok(!/^(filter|backdrop-filter|-webkit-backdrop-filter|box-shadow|text-shadow)$/.test(k), `${r.sel} sets ${k}`); assert.doesNotMatch(v, /blur\(|drop-shadow/, `${r.sel} ${k}`); }
});

test("animation duration 40s to 60s, ease-in-out, alternate, infinite, only on the held layer", () => {
  const r = BK.find(r => /\.bk-pic\.hold/.test(r.sel) && /animation\s*:/.test(r.body)); assert.ok(r, "a .bk-pic.hold animation rule");
  const a = decls(r.body).find(d => d[0] === "animation")[1], dur = /(\d+(?:\.\d+)?)s\b/.exec(a);
  assert.match(a, /\bbkdrift\b/); assert.match(a, /ease-in-out/); assert.match(a, /\balternate\b/); assert.match(a, /\binfinite\b/);
  assert.ok(dur && +dur[1] >= 40 && +dur[1] <= 60, "duration " + (dur && dur[1]));
  assert.ok(!BK.some(x => x !== r && /\.bk-pic(?![\w-])/.test(x.sel) && !/\.hold|\.paused|pg-open/.test(x.sel) && decls(x.body).some(([k, v]) => k === "animation" && v !== "none")), "no other layer rule animates");
});

test("the drift sits inside prefers-reduced-motion: no-preference, and body.reduce-motion sets animation none", () => {
  const r = BK.find(r => /\.bk-pic\.hold/.test(r.sel) && /animation\s*:\s*bkdrift/.test(r.body));
  assert.ok(r.at.some(a => /prefers-reduced-motion:\s*no-preference/.test(a)), "gated");
  const off = BK.find(r => /body\.reduce-motion/.test(r.sel) && /\.bk-pic/.test(r.sel) && has(r, "animation", /^none\b/));
  assert.ok(off, "body.reduce-motion #bk .bk-pic { animation: none }");
  // the off rule must win over the drift rule: more specific, or later with equal weight
  const spec = s => { const ids = (s.match(/#[\w-]+/g) || []).length, cl = (s.match(/\.[\w-]+|:[\w-]+(?:\([^)]*\))?/g) || []).length, el = (s.match(/(?:^|[\s>+~])[a-z][\w-]*/g) || []).length; return ids * 10000 + cl * 100 + el; };
  const best = Math.max(...off.sel.split(",").map(s => spec(s.trim()))), drift = Math.max(...r.sel.split(",").map(s => spec(s.trim())));
  assert.ok(best > drift || /!important/.test(off.body), "the off rule wins");
  assert.ok(R.some(x => x.at.some(a => /prefers-reduced-motion:\s*reduce/.test(a)) && /#bk/.test(x.sel) && /transition\s*:\s*none/.test(x.body)), "fades are instant under the media query");
  assert.ok(R.some(x => /body\.reduce-motion/.test(x.sel) && /#bk/.test(x.sel) && /transition\s*:\s*none/.test(x.body)), "fades are instant under body.reduce-motion");
});

test("body.pg-open and #bk.paused pause the drift", () => {
  assert.ok(BK.some(r => /body\.pg-open\s+#bk\s+\.bk-pic/.test(r.sel) && has(r, "animation-play-state", /^paused$/)), "body.pg-open #bk .bk-pic");
  assert.ok(BK.some(r => /#bk\.paused\s+\.bk-pic/.test(r.sel) && has(r, "animation-play-state", /^paused$/)), "#bk.paused .bk-pic");
});

test("#bk is fixed, z-index 0, below #lobby, ignores the pointer, and its layers fade with opacity only", () => {
  const r = BK.find(r => r.sel.split(",").some(s => s.trim() === "#bk")); assert.ok(r, "#bk rule");
  assert.ok(has(r, "position", /^fixed$/) && has(r, "z-index", /^0$/) && has(r, "pointer-events", /^none$/));
  const style = fs.readFileSync(path.join(ROOT, "css", "style.css"), "utf8"), z = /--z-ov:\s*(\d+)/.exec(style); assert.ok(z && +z[1] > 0, "#lobby sits at z-index --z-ov");
  assert.ok(+z[1] === 20, "--z-ov is 20");
  const pic = BK.find(r => r.sel.split(",").some(s => /^#bk\s+\.bk-pic$|^\.bk-pic$/.test(s.trim())) && has(r, "object-fit", /^cover$/)); assert.ok(pic, ".bk-pic rule with object-fit: cover"); assert.ok(has(pic, "opacity", /^0$/));
  for (const x of BK) for (const [k, v] of decls(x.body)) if (/^transition/.test(k)) for (const p of v.split(/,(?![^(]*\))/).map(s => s.trim().split(/\s+/)[0])) assert.ok(p === "opacity" || p === "none", `${x.sel} transitions ${p}`);
  const wc = BK.filter(x => has(x, "will-change", /./)); assert.ok(wc.length >= 1 && wc.every(x => (/\.hold/.test(x.sel) && has(x, "will-change", /^transform$/)) || (/body\.reduce-motion/.test(x.sel) && has(x, "will-change", /^auto$/))), "will-change: transform only on .hold (and auto under body.reduce-motion)");
  assert.ok(wc.some(x => /\.hold/.test(x.sel)), "the held layer still gets will-change: transform");
  const off = BK.find(x => /body\.reduce-motion\s+#bk\s+\.bk-pic$/.test(x.sel.trim()) && has(x, "animation", /^none\b/)); assert.ok(off && has(off, "will-change", /^auto$/), "body.reduce-motion #bk .bk-pic also resets will-change to auto");
});
