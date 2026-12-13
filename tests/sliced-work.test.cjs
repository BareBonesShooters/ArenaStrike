"use strict";
// Sound baking must never hold the main thread for long: js/02-render-audio.js drives long jobs (a song's note graph) as a generator in slices of at most
// 8 ms of work and gives the event loop back between slices. The helper sits between the <sliced-work> markers in that file; this test loads just that block
// with a fake clock, so no browser is needed.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const SRC = fs.readFileSync(path.join(ROOT, "js", "02-render-audio.js"), "utf8");

function block() {
  const a = SRC.indexOf("// <sliced-work>"), b = SRC.indexOf("// </sliced-work>");
  assert.ok(a >= 0 && b > a, "js/02-render-audio.js holds a <sliced-work> block");
  return SRC.slice(a, b);
}
// a fake clock the generators advance themselves: each step "costs" some ms
function sandbox(extra = {}) {
  const clock = { t: 0 };
  const ctx = { performance: { now: () => clock.t }, setTimeout: (fn, ms) => { ctx.__timeouts.push(ms); Promise.resolve().then(fn); return 0; }, __timeouts: [], Promise, ...extra };
  vm.createContext(ctx);
  vm.runInContext(block() + "\n;this.SLICE_MS=SLICE_MS;this.slicedRun=slicedRun;this.yieldNow=yieldNow;this.chunked=chunked;", ctx);
  return { ctx, clock };
}
const steps = (n, cost, clock, log) => (function* () { for (let i = 0; i < n; i++) { clock.t += cost; log && log.push(i); yield i; } })();

test("the slice budget is 8 ms", () => {
  assert.equal(sandbox().ctx.SLICE_MS, 8);
});

test("a long job runs in slices: it yields once the budget is used, never mid-slice, and every step runs once", async () => {
  const { ctx, clock } = sandbox();
  const sliceWork = [], log = [];
  let pauses = 0, sliceStart = 0;
  await ctx.slicedRun(steps(20, 3, clock, log), {
    enter: () => { sliceStart = clock.t; },
    leave: () => { sliceWork.push(clock.t - sliceStart); },
    yieldFn: async () => { pauses++; clock.t += 1; }, // the rest of the page gets 1 ms
  });
  assert.deepEqual(log, [...Array(20).keys()], "all 20 steps ran, in order");
  assert.equal(pauses, sliceWork.length - 1, "one pause between slices, none after the last");
  assert.ok(sliceWork.length >= 6, "20 steps of 3 ms cannot fit in fewer than 7 slices of at most 8 ms: " + sliceWork.length);
  // a slice stops as soon as it has used the budget, so it can overshoot by at most the one step that crossed the line
  for (const w of sliceWork) assert.ok(w < 8 + 3, "slice of " + w + " ms is within budget plus one step");
});

test("a step as long as the budget gets a slice of its own", async () => {
  const { ctx, clock } = sandbox();
  const work = []; let s = 0;
  await ctx.slicedRun(steps(4, 9, clock), { enter: () => { s = clock.t; }, leave: () => work.push(clock.t - s), yieldFn: async () => {} });
  assert.deepEqual(work, [9, 9, 9, 9, 0], "one step per slice, then the slice in which the generator turns out to be finished");
});

test("the budget can be changed per call", async () => {
  const { ctx, clock } = sandbox();
  const work = []; let s = 0;
  await ctx.slicedRun(steps(12, 2, clock), { budget: 4, enter: () => { s = clock.t; }, leave: () => work.push(clock.t - s), yieldFn: async () => {} });
  assert.deepEqual(work, [4, 4, 4, 4, 4, 4, 0]);
});

test("enter and leave bracket every slice, also when a step throws, and the error reaches the caller", async () => {
  const { ctx, clock } = sandbox();
  let entered = 0, left = 0;
  const g = (function* () { clock.t += 5; yield 1; clock.t += 5; yield 2; throw new Error("bad note"); })();
  await assert.rejects(ctx.slicedRun(g, { enter: () => { entered++; }, leave: () => { left++; }, yieldFn: async () => {} }), /bad note/);
  assert.ok(entered >= 1 && entered === left, `entered ${entered}, left ${left}`);
});

test("an empty job finishes without a pause", async () => {
  const { ctx } = sandbox();
  let pauses = 0, entered = 0;
  await ctx.slicedRun((function* () {})(), { enter: () => entered++, yieldFn: async () => { pauses++; } });
  assert.equal(pauses, 0);
  assert.equal(entered, 1);
});

test("the event loop is given back with scheduler.yield when the browser has it, else setTimeout(0)", async () => {
  let a = sandbox();
  await a.ctx.yieldNow();
  assert.deepEqual(a.ctx.__timeouts, [0], "no scheduler: setTimeout 0");
  let yielded = 0;
  const b = sandbox({ scheduler: { yield: () => { yielded++; return Promise.resolve(); } } });
  await b.ctx.yieldNow();
  assert.equal(yielded, 1);
  assert.deepEqual(b.ctx.__timeouts, []);
});

test("chunked covers 0..n once, in order, and gives the event loop back when a slice of work is used up", async () => {
  const { ctx, clock } = sandbox();
  const seen = [];
  await ctx.chunked(100, 10, (a, b) => { clock.t += 3; for (let i = a; i < b; i++) seen.push(i); });
  assert.deepEqual(seen, [...Array(100).keys()]);
  assert.equal(ctx.__timeouts.length, 3, "10 chunks of 3 ms: a pause after the 3rd, 6th and 9th (9 ms >= 8 ms)");
  await ctx.chunked(0, 10, () => assert.fail("nothing to do for an empty range"));
  const last = []; await ctx.chunked(25, 10, (a, b) => last.push([a, b]));
  assert.deepEqual(last, [[0, 10], [10, 20], [20, 25]], "the last chunk is short");
});

// songMix is the one voice that is big enough to need slicing (up to 65 ms at 4x CPU). It must be a generator that yields many times,
// and driving it in slices must build exactly the same graph as running it straight through.
function songSandbox() {
  const a = SRC.indexOf("const SCL="), b = SRC.indexOf("// bake settings per disc");
  assert.ok(a > 0 && b > a, "found songMix and its tables");
  const hashS = SRC.match(/^const hashS=.*$/m)[0];
  const calls = {};
  const count = k => (...x) => { calls[k] = (calls[k] || 0) + 1; return fake(); };
  const fake = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k in t ? t[k] : (t[k] = fake()), set: (t, k, v) => { t[k] = v; return true }, apply: () => fake() });
  const node = name => () => { calls[name] = (calls[name] || 0) + 1; return fake(); };
  const ac = { currentTime: 0, createDelay: node("delay"), createGain: node("gain"), createBiquadFilter: node("filter"), createOscillator: node("osc"), createBufferSource: node("src") };
  const ctx = { Math, Object, Array, Number, String, JSON, calls, clamp: (v, lo, hi) => v < lo ? lo : v > hi ? hi : v, DL: 0, MG: fake(), actx: () => ac,
    tone: count("tone"), note: count("note"), nz: count("nz") };
  vm.createContext(ctx);
  vm.runInContext(hashS + "\n" + SRC.slice(a, b) + "\n;this.songMix=songMix;this.hashS=hashS;", ctx);
  return ctx;
}
const DISC = { n: "Test Disc", st: "synthwave", sc: "min", root: 55, prog: [0, 5, 3, 4], p2: [3, 4, 0, 5], bl: 90, bb: 130 };
const GENRES = ["chill", "chip", "metal", "synthwave", "trap", "funk", "rock", "dnb", "house", "jazz", "ambient", "orient", "march", "techno", "cine", "edm", "orch"];

test("songMix is a generator that yields inside every bar, so a slice can end between sections", () => {
  const ctx = songSandbox();
  for (const bat of [false, true]) {
    const g = ctx.songMix({ ...DISC, st: "rock" }, bat);
    assert.equal(typeof g.next, "function", "songMix returns a generator");
    let n = 0; while (!g.next().done) n++;
    assert.ok(n >= (bat ? 16 : 8) * 4, `a ${bat ? "battle" : "lobby"} song yields at least four times per bar, got ${n}`);
  }
});

test("driving songMix in 8 ms slices builds the same graph as running it straight through", async () => {
  for (const st of GENRES) {
    const d = { ...DISC, st };
    for (const bat of [false, true]) {
      const whole = songSandbox();
      const g1 = whole.songMix(d, bat); while (!g1.next().done);
      const sliced = songSandbox();
      const clock = { t: 0 };
      // a clock that ticks 1 ms per step, so slices of 8 steps
      const g2 = (function* (g) { for (;;) { const r = g.next(); clock.t += 1; if (r.done) return; yield; } })(sliced.songMix(d, bat));
      const sb = sandbox();
      sb.clock.t = 0;
      sb.ctx.performance.now = () => clock.t;
      await sb.ctx.slicedRun(g2, { yieldFn: async () => { clock.t += 1; } });
      assert.deepEqual(sliced.calls, whole.calls, `${st} ${bat ? "battle" : "lobby"}: same nodes and notes`);
      assert.ok(Object.values(whole.calls).reduce((x, y) => x + y, 0) > 50, `${st}: the song actually builds something`);
    }
  }
});
