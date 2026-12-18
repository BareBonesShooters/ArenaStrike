"use strict";
// js/10g-backdrop.js, Backdrop: the picture-masked live rebuild on Medium and up. The script loads the way the page loads it (one vm context, the file plus an export line); the page's
// buildWorld, clearEnts, Fx, Warm, MapFx and document are fakes that write an event log, and time, timers and animation frames are stepped by hand, so nothing here waits for real time.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const SRC = fs.readFileSync(process.env.BACKDROP_SRC || path.join(ROOT, "js", "10g-backdrop.js"), "utf8");

function fakeEl() {
  const cls = new Set(), e = {
    attrs: {}, style: {}, complete: false, naturalWidth: 0, offsetWidth: 1, onload: null, onerror: null,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c), toggle(c, f) { if (f === undefined ? !cls.has(c) : f) cls.add(c); else cls.delete(c); } },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    set src(v) { this.attrs.src = String(v); this.complete = false; this.naturalWidth = 0; }, get src() { return this.attrs.src || ""; },
    load() { this.complete = true; this.naturalWidth = 800; if (this.onload) this.onload(); },
  };
  return e;
}
function setup(o = {}) {
  const ev = [], layers = [fakeEl(), fakeEl(), fakeEl()], root = fakeEl(); root.querySelectorAll = () => layers;
  let t = 1000, seq = 0, timers = [], rafs = [], rafSeq = 0; const listeners = {}, builds = [], errors = [];
  const body = fakeEl(); if (o.lite) body.classList.add("lite"); if (o.reduceMotion) body.classList.add("reduce-motion");
  const document = { body, hidden: false, getElementById: id => (id === "bk" ? root : null), addEventListener: (k, f) => { (listeners[k] = listeners[k] || []).push(f); } };
  const S = { warm: false, frame: 0, modal: false }; // Warm.busy, the renderer's drawn-frame counter, and whether a dialog is open (MenuNav.modalOpen)
  const imgs = [], observers = [];
  const ctx = vm.createContext({
    document, matchMedia: () => ({ matches: false }), performance: { now: () => t }, console: { warn() {}, error: (...a) => errors.push(a.map(String).join(" ")) },
    setTimeout: (f, ms) => { const id = ++seq; timers.push({ id, at: t + ms, f }); return id; }, clearTimeout: id => { timers = timers.filter(x => x.id !== id); },
    requestAnimationFrame: f => { const id = ++rafSeq; rafs.push({ id, f }); return id; }, cancelAnimationFrame: id => { rafs = rafs.filter(x => x.id !== id); },
    Image: class { set src(v) { this.s = String(v); imgs.push(this); } get src() { return this.s; } },
    MutationObserver: class { constructor(f) { observers.push(f); } observe() {} },
    MenuNav: { modalOpen: () => S.modal }, Tune: { n: (k, d) => (k === "backdrop.idleScale" && o.scale ? o.scale : d) },
    view: "lobby", state: "lobby", Warm: { get busy() { return S.warm; } }, rd: { info: { render: { get frame() { return S.frame; } } } },
    clearEnts: () => ev.push("clearEnts"), Fx: { clear: () => ev.push("Fx.clear") },
    MapFx: { quiet: on => ev.push("quiet:" + (on ? "on" : "off")) },
    buildWorld: (key, seed, opt) => { ev.push("build:" + key); builds.push({ key, seed, opt }); if (o.buildMs) t += o.buildMs; if (o.throws) throw new Error("boom"); },
  });
  vm.runInContext(SRC + ";globalThis.Backdrop=Backdrop;globalThis.BackdropPlan=BackdropPlan;", ctx, { filename: "10g-backdrop.js" });
  const B = ctx.Backdrop;
  const api = {
    B, ev, layers, root, body, document, builds, errors, S, ctx, imgs,
    // a body class changed (the page opened or closed, quality or reduced motion switched): the MutationObserver in the page fires after the change
    mutate() { observers.forEach(f => f()); },
    timers: () => timers.length,
    // time moves; timers due on the way run in order
    advance(ms) { const end = t + ms; for (;;) { const nx = timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!nx) break; timers = timers.filter(x => x !== nx); t = nx.at; nx.f(); } t = end; },
    // one animation frame: every queued callback runs; the renderer drew unless told otherwise
    frame(drew = true) { t += 16; if (drew) S.frame++; const q = rafs; rafs = []; q.forEach(x => x.f(t)); },
    // every picture that was asked for has arrived
    loadPics() { layers.forEach(l => { if (l.getAttribute("src") && !l.complete) l.load(); }); },
    fire(k) { (listeners[k] || []).forEach(f => f({})); },
    rootPic: () => root.classList.contains("pic"),
  };
  return api;
}
// the lobby is entered with the Meadow built, then the player picks `id`; the picture fades in and the debounce runs
function pick(h, id) { h.B.enter(); h.loadPics(); h.B.want(id); h.loadPics(); }

test("a build effect calls buildWorld with specFor(id) and MapFx.quiet(true) around it, then quiet(false)", () => {
  const h = setup(); pick(h, "frost"); h.advance(599); assert.deepEqual(h.builds, [], "not before the 600 ms debounce");
  h.advance(2);
  assert.equal(h.builds.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(h.builds[0])), { key: "frost", seed: 918273, opt: {} });
  assert.deepEqual(h.ev, ["clearEnts", "Fx.clear", "quiet:on", "build:frost", "quiet:off"]);
  h.frame(); h.frame(); h.B.want("lv-forge"); h.loadPics(); h.advance(700);
  assert.deepEqual(JSON.parse(JSON.stringify(h.builds[1])), { key: "lv_forge", seed: 918273, opt: { waves: true, level: "forge" } });
  assert.deepEqual(h.ev.slice(-3), ["quiet:on", "build:lv_forge", "quiet:off"]);
  assert.equal(h.errors.length, 0);
});

test("quiet is false again when buildWorld throws and the picture stays", () => {
  const h = setup({ throws: true }); pick(h, "frost"); h.advance(700);
  assert.deepEqual(h.ev.slice(-3), ["quiet:on", "build:frost", "quiet:off"], "quiet is restored by the finally");
  assert.equal(h.errors.length, 1); assert.match(h.errors[0], /build failed/);
  for (let i = 0; i < 6; i++) h.frame();
  assert.equal(h.B.state().top, "frost", "no fade to a broken world: the picture of that map stays");
  assert.ok(h.rootPic());
  assert.equal(h.B.state().warm, false, "the planner is not left warming"); assert.equal(h.B.state().liveId, null, "and does not count the half-built scene as that map's world");
  // the next change still works: it shows its picture and builds (and fails) the same way
  h.B.want("neon"); h.loadPics(); h.advance(700);
  assert.equal(h.builds.length, 2); assert.equal(h.builds[1].key, "neon"); assert.equal(h.ev.filter(e => e === "quiet:off").length, 2);
  // a drift back to the same map after a failure rebuilds it too, because the planner forgot the live world
  h.B.want("frost"); h.loadPics(); h.advance(700); assert.equal(h.builds.length, 3);
});

test("the picture fades out only after Warm.busy is false and two frames", () => {
  const h = setup(); pick(h, "frost"); h.S.warm = true; h.advance(700);
  assert.equal(h.builds.length, 1); assert.equal(h.B.state().warm, true);
  for (let i = 0; i < 8; i++) h.frame();
  assert.ok(h.rootPic(), "still covered while Warm.busy"); assert.equal(h.B.state().top, "frost");
  h.S.warm = false;
  h.frame(false); h.frame(false); h.frame(false); assert.ok(h.rootPic(), "frames the renderer did not draw do not count (the lobby draws every second frame)");
  h.frame(true); assert.ok(h.rootPic(), "one drawn frame is not enough");
  h.frame(false); h.frame(true);
  assert.ok(!h.rootPic(), "two drawn frames: the picture fades out to the live world");
  assert.equal(h.B.state().warm, false); assert.equal(h.B.state().liveId, "frost");
  // Warm.busy coming back on (a second compile) restarts the count
  const g = setup(); pick(g, "neon"); g.S.warm = true; g.advance(700); g.S.warm = false; g.frame(); g.S.warm = true; g.frame(); g.S.warm = false; g.frame();
  assert.ok(g.rootPic(), "one drawn frame since busy last cleared"); g.frame(); assert.ok(!g.rootPic());
});

test("a want during warm-up keeps the picture and restarts the 600 ms", () => {
  const h = setup(); pick(h, "frost"); h.S.warm = true; h.advance(700); assert.equal(h.builds.length, 1);
  h.advance(100); h.B.want("neon"); h.loadPics();
  assert.equal(h.B.state().top, "neon", "the new choice's picture is up at once");
  h.advance(2000); assert.equal(h.builds.length, 1, "no rebuild while the world is still warming, however late");
  h.frame(); assert.equal(h.B.state().top, "neon");
  h.S.warm = false; h.frame(); h.frame(); h.advance(1);
  assert.ok(h.rootPic(), "the settled world is Frost, the backdrop wants Neon: the picture stays");
  assert.equal(h.B.state().top, "neon");
  assert.equal(h.builds.length, 2, "the rebuild that was due runs at the settle, not 600 ms later"); assert.equal(h.builds[1].key, "neon");
  // and when the new want is still inside its 600 ms at the settle, the build waits for the rest of it
  const g = setup(); pick(g, "frost"); g.S.warm = true; g.advance(700);
  g.advance(100); g.B.want("neon"); g.loadPics(); g.S.warm = false; g.frame(); g.frame(); g.advance(1);
  assert.equal(g.builds.length, 1); g.advance(400); assert.equal(g.builds.length, 1); g.advance(200); assert.equal(g.builds.length, 2);
});

test("leave cancels a pending rebuild and a later timer does nothing", () => {
  const h = setup(); pick(h, "frost"); h.advance(300); h.B.leave();
  h.advance(10000); for (let i = 0; i < 5; i++) h.frame();
  assert.deepEqual(h.builds, []); assert.equal(h.timers(), 0, "no timer left armed"); assert.ok(!h.rootPic());
  // leaving while the world warms: the settle chain stops and nothing is applied
  const g = setup(); pick(g, "frost"); g.S.warm = true; g.advance(700); g.B.leave(); g.S.warm = false; for (let i = 0; i < 5; i++) g.frame();
  assert.equal(g.builds.length, 1); assert.equal(g.B.state().entered, false); assert.equal(g.B.state().liveId, null);
  g.advance(60000); assert.equal(g.builds.length, 1, "the drift does not wake up either");
});

test("a hidden tab defers the build until visible", () => {
  const h = setup(); pick(h, "frost"); h.advance(500); h.document.hidden = true; h.fire("visibilitychange");
  assert.equal(h.timers(), 0, "no timer is armed on the planner's stale deadline (it would spin at 0 ms)");
  h.advance(60000); assert.deepEqual(h.builds, []);
  h.document.hidden = false; h.fire("visibilitychange"); h.advance(400);
  assert.equal(h.builds.length, 1); assert.equal(h.builds[0].key, "frost");
  // hidden while the world warms: the chain parks and the picture stays until the tab is back and frames draw
  const g = setup(); pick(g, "neon"); g.S.warm = true; g.advance(700); g.S.warm = false; g.document.hidden = true; g.frame(); g.frame(); g.frame();
  assert.ok(g.rootPic(), "no fade while hidden"); g.document.hidden = false; g.fire("visibilitychange"); g.advance(400); g.frame(); g.frame(); g.frame();
  assert.ok(!g.rootPic(), "the chain was restarted");
});

test("Low never calls buildWorld", () => {
  for (const cls of [{ lite: true }]) {
    const h = setup(cls); pick(h, "frost"); h.advance(120000); for (let i = 0; i < 4; i++) h.frame();
    assert.deepEqual(h.builds, []); assert.deepEqual(h.ev, []); assert.equal(h.B.state().top !== null, true, "the picture is the backdrop");
  }
});

test("lastBuildMs is recorded", () => {
  const h = setup({ buildMs: 42 }); assert.equal(h.B.lastBuildMs, 0); pick(h, "frost"); h.advance(700);
  assert.equal(h.B.lastBuildMs, 42);
});

test("reduced motion: the swap is instant (no fade state) and still waits for the warm-up", () => {
  const h = setup({ reduceMotion: true }); pick(h, "frost"); h.S.warm = true; h.advance(700);
  assert.ok(h.rootPic()); h.S.warm = false; h.frame(); h.frame(); assert.ok(!h.rootPic());
  assert.ok(h.layers.every(l => !l.classList.contains("on") && !l.classList.contains("out")), "no fade classes were used");
});

test("an unrelated click while a rebuild is due during warm-up does not build", () => {
  // the warm gate in tickNow: activity() and resync() tick the planner, and a due rebuild must still wait for the settle
  const h = setup(); pick(h, "frost"); h.S.warm = true; h.advance(700); assert.equal(h.builds.length, 1);
  h.advance(100); h.B.want("neon"); h.loadPics(); h.advance(1000);
  h.fire("pointerdown"); h.advance(400);
  assert.equal(h.builds.length, 1, "no build on top of a warming world");
  assert.equal(h.B.state().top, "neon", "the picture of the new choice stays up");
});

// ---------- idle drift (Task 5) ----------
// a settled Medium world: the player chose `id`, its picture came, the rebuild ran and the warm-up finished
function chosen(h, id) { pick(h, id); h.advance(601); h.frame(); h.frame(); }
const topOf = h => h.B.state().top;

test("after 45 s idle the driver shows the next tour map and rebuilds on Medium; the selection stays", () => {
  const h = setup(); chosen(h, "frost"); const t0 = h.builds.length; assert.equal(t0, 1); assert.equal(h.B.state().drifted, 0);
  h.advance(44000); h.loadPics(); assert.equal(h.builds.length, t0, "nothing moves before 45 s"); assert.equal(h.B.state().want, "frost");
  h.advance(400); h.loadPics(); // 45 s since the choice (601 ms were spent in chosen())
  assert.equal(h.B.state().drifted, 1); assert.equal(h.B.state().want, "lv-corrupt", "frost is followed by the Monster Rush Corrupt level in the tour");
  assert.equal(topOf(h), "lv-corrupt"); assert.equal(h.B.state().sel, "frost", "the selected mode is not touched");
  h.advance(700); assert.equal(h.builds.length, t0 + 1, "Medium rebuilds behind the picture"); assert.equal(h.builds[t0].key, "lv_corrupt");
  h.frame(); h.frame(); assert.equal(h.B.state().liveId, "lv-corrupt"); assert.ok(!h.rootPic(), "the picture fades out to the live world");
  // something unrelated re-runs lobbyUI(): the same selection is reported again, the backdrop does not snap back
  h.B.want("frost"); h.loadPics(); h.advance(2000);
  assert.equal(h.B.state().want, "lv-corrupt"); assert.equal(h.builds.length, t0 + 1);
  // then the next move is 60 s after the first, to the next stop in the tour
  h.advance(57000); assert.equal(h.B.state().drifted, 1); h.advance(1000); h.loadPics();
  assert.equal(h.B.state().drifted, 2); assert.equal(h.B.state().want, "neon");
});

test("on lite the move is a picture only, then every 40 s", () => {
  const h = setup({ lite: true }); pick(h, "frost"); const t = () => { h.loadPics(); return topOf(h); };
  h.advance(44999); assert.equal(t(), "frost"); h.advance(2); assert.equal(t(), "lv-corrupt");
  h.advance(39990); assert.equal(t(), "lv-corrupt"); h.advance(20); assert.equal(t(), "neon");
  h.advance(40000); assert.equal(t(), "lv-spire"); assert.equal(h.B.state().drifted, 3);
  h.advance(5000); assert.deepEqual(h.builds, []); assert.deepEqual(h.ev, [], "no buildWorld, no clearEnts, no quiet: pictures only");
  assert.equal(h.B.state().sel, "frost");
});

test("the prefetch fires 5 s before the move and fetches one image", () => {
  const h = setup(); chosen(h, "frost"); const n0 = h.imgs.length;
  h.advance(39000); assert.equal(h.imgs.length, n0, "not before 5 s ahead"); h.advance(1000);
  assert.equal(h.imgs.length, n0 + 1); assert.match(h.imgs[n0].src, /assets\/maps\/lv-corrupt\.webp$/);
  h.advance(4000); assert.equal(h.imgs.length, n0 + 1, "one image, and the move itself asks for the same picture (a layer, not a second Image)");
});

test("a page opening resets the clock, a dialog stops it, a click starts it again", () => {
  const h = setup(); chosen(h, "frost");
  h.advance(30000); h.body.classList.add("pg-open"); h.mutate(); h.advance(200);
  assert.equal(h.timers(), 0, "no timer while a page is open");
  h.advance(120000); h.loadPics(); assert.equal(h.B.state().drifted, 0);
  h.body.classList.remove("pg-open"); h.mutate(); h.advance(150);
  h.advance(44800); assert.equal(h.B.state().drifted, 0, "the clock restarted when the page closed: 45 s from there, not from before");
  h.advance(300); assert.equal(h.B.state().drifted, 1);
  // a dialog (no body class): the move is skipped while it is open, and the click that closes it restarts the clock
  const g = setup(); chosen(g, "frost"); g.advance(30000); g.S.modal = true; g.advance(20000);
  assert.equal(g.B.state().drifted, 0); assert.equal(g.timers(), 0, "nothing armed while the dialog is open");
  g.S.modal = false; g.fire("pointerdown"); g.advance(200); g.advance(44000); assert.equal(g.B.state().drifted, 0); g.advance(1000); assert.equal(g.B.state().drifted, 1);
});

test("input activity restarts the 45 s", () => {
  const h = setup(); chosen(h, "frost");
  h.advance(30000); h.fire("pointerdown"); h.advance(30000); assert.equal(h.B.state().drifted, 0, "45 s after the click, not after the choice");
  h.fire("keydown"); h.advance(44000); assert.equal(h.B.state().drifted, 0); h.advance(1500); assert.equal(h.B.state().drifted, 1);
  // choosing a mode restarts it too, and the new choice is what the drift continues from
  const g = setup(); chosen(g, "frost"); g.advance(40000); g.B.want("neon"); g.loadPics(); g.advance(700); g.frame(); g.frame(); g.advance(43000); assert.equal(g.B.state().drifted, 0); assert.equal(g.B.state().sel, "neon");
  g.advance(1500); assert.equal(g.B.state().drifted, 1); assert.equal(g.B.state().want, "lv-spire", "neon is followed by Spire");
});

test("the tab hidden stops the clock; coming back starts a fresh 45 s", () => {
  const h = setup(); chosen(h, "frost"); h.advance(30000);
  h.document.hidden = true; h.fire("visibilitychange"); assert.equal(h.timers(), 0, "no timer while hidden");
  h.advance(600000); assert.equal(h.B.state().drifted, 0);
  h.document.hidden = false; h.fire("visibilitychange"); h.advance(150); h.advance(30000);
  assert.equal(h.B.state().drifted, 0, "no move the moment the player comes back"); h.advance(15000); assert.equal(h.B.state().drifted, 1);
});

test("reduced motion has no drift, and turning it on stops a running clock", () => {
  const h = setup({ reduceMotion: true }); chosen(h, "frost");
  h.advance(300000); assert.equal(h.B.state().drifted, 0); assert.equal(h.timers(), 0, "no timer is left armed");
  const g = setup(); chosen(g, "frost"); g.advance(30000); g.body.classList.add("reduce-motion"); g.mutate(); g.advance(200);
  assert.equal(g.timers(), 0); g.advance(100000); assert.equal(g.B.state().drifted, 0);
  g.body.classList.remove("reduce-motion"); g.mutate(); g.advance(150); g.advance(44000); assert.equal(g.B.state().drifted, 0); g.advance(1000); assert.equal(g.B.state().drifted, 1);
});

test("no timer is armed while not entered, and none survives leave", () => {
  const h = setup(); assert.equal(h.timers(), 0);
  h.B.want("frost"); h.fire("pointerdown"); h.fire("keydown"); h.fire("visibilitychange"); h.mutate(); h.advance(200);
  assert.equal(h.timers(), 0); h.advance(300000); assert.equal(h.B.state().drifted, 0); assert.deepEqual(h.builds, []); assert.equal(h.imgs.length, 0);
  h.B.enter(); assert.ok(h.timers() > 0, "entered: the idle clock runs"); h.B.leave(); assert.equal(h.timers(), 0);
  h.advance(300000); assert.equal(h.B.state().drifted, 0); assert.deepEqual(h.builds, []);
});

test("no drift while a rebuild or warm-up is running; it waits and then goes", () => {
  const h = setup(); pick(h, "frost"); h.S.warm = true; h.advance(700); assert.equal(h.builds.length, 1);
  h.advance(120000); assert.equal(h.timers(), 0, "no timer while the world warms"); assert.equal(h.B.state().drifted, 0);
  h.S.warm = false; h.frame(); h.frame(); h.advance(6000); assert.equal(h.B.state().drifted, 1, "after the settle the overdue move runs");
});

test("Tune backdrop.idleScale shortens every drift interval (the probe uses it; production is 1)", () => {
  const h = setup({ scale: 0.1 }); chosen(h, "frost");
  h.advance(3800); assert.equal(h.imgs.length, 1, "the prefetch lead is scaled too"); h.advance(800); assert.equal(h.B.state().drifted, 1);
  h.loadPics(); h.advance(700); h.frame(); h.frame(); h.advance(4000); assert.equal(h.B.state().drifted, 1); h.advance(1000); assert.equal(h.B.state().drifted, 2, "the next move 6 s (60 s x 0.1) after the first");
});
