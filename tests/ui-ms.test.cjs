"use strict";
// S.ms: per-mode run record behind the lobby tiles (Best, Runs, Avg coins). msRecord/msGet are cut out of js/10-ui-pages.js and run in a sandbox.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "10-ui-pages.js"), "utf8");
const grab = n => { const m = src.match(new RegExp("^function " + n + "\\(.*\\)\\{.*\\}\\s*$", "m")); assert.ok(m, n + " exists as a one-line function"); return m[0]; };
function load(S) {
  const ctx = { Math, Number, Object, isFinite, S, out: null };
  vm.createContext(ctx); vm.runInContext(grab("msRecord") + "\n" + grab("msGet") + "\nout={msRecord,msGet}", ctx);
  return { ...ctx.out, S };
}
test("msRecord twice for the same mode: runs 2, best 9, average coins 180", () => {
  const { msRecord, msGet } = load({});
  msRecord("waves", 9, 180); msRecord("waves", 7, 180);
  assert.deepEqual({ ...msGet("waves") }, { runs: 2, best: 9, coins: 360, avg: 180 });
});
test("a better run raises best, a worse one does not lower it", () => {
  const { msRecord, msGet } = load({});
  msRecord("range", 40, 3); msRecord("range", 90, 5); msRecord("range", 10, 0);
  assert.equal(msGet("range").best, 90); assert.equal(msGet("range").runs, 3);
});
test("a save with no S.ms returns zeros and does not throw", () => {
  const { msGet, S } = load({ coins: 5 });
  assert.deepEqual({ ...msGet("waves") }, { runs: 0, best: 0, coins: 0, avg: 0 });
  assert.equal(S.ms, undefined, "reading does not create the key");
  for (const bad of [null, 7, "x", []]) { const l = load({ ms: bad }); assert.equal(l.msGet("duel").runs, 0); l.msRecord("duel", 3, 4); assert.equal(l.msGet("duel").runs, 1); }
});
test("NaN, Infinity and a missing mode are ignored", () => {
  const { msRecord, msGet, S } = load({});
  msRecord("waves", NaN, 10); msRecord("waves", 5, NaN); msRecord("waves", Infinity, 1); msRecord("", 5, 5); msRecord(undefined, 5, 5);
  assert.equal(msGet("waves").runs, 0); assert.equal(S.ms, undefined);
});
test("negative or fractional input is clamped and rounded", () => {
  const { msRecord, msGet } = load({});
  msRecord("gg", -4, -9); msRecord("gg", 2.6, 10.4);
  assert.deepEqual({ ...msGet("gg") }, { runs: 2, best: 3, coins: 10, avg: 5 });
});
test("other keys and other modes in S.ms survive a record", () => {
  const { msRecord, S } = load({ ms: { duel: { runs: 1, best: 4, coins: 30 }, future: { x: 1 } } });
  msRecord("waves", 3, 1);
  assert.deepEqual({ ...S.ms.duel }, { runs: 1, best: 4, coins: 30 }); assert.deepEqual({ ...S.ms.future }, { x: 1 });
});
test("endGame records one run per finished solo match, before the end card", () => {
  const g = fs.readFileSync(path.join(__dirname, "..", "js", "06-game-modes.js"), "utf8");
  const i = g.indexOf("function endGame"), j = g.indexOf("endCard({", i);
  assert.ok(i > 0 && j > i);
  const body = g.slice(i, j);
  assert.equal((body.match(/msRecord\(/g) || []).length, 1);
  assert.match(body, /!PT\.on/); assert.match(body, /!grind/);
});
test("only modes that run solo through endGame show tiles: MSREC has no party-type mode (party, duel1, coop run with PT.on and are never recorded)", () => {
  const core = fs.readFileSync(path.join(__dirname, "..", "js", "01-core.js"), "utf8");
  const pms = [...core.match(/const PMS=s=>(.*?);?\r?\n/)[1].matchAll(/"([a-z0-9_]+)"/g)].map(m => m[1]);
  const rec = [...src.match(/const MSREC=new Set\(\[(.*?)\]\)/)[1].matchAll(/"([a-z0-9_]+)"/g)].map(m => m[1]);
  assert.ok(pms.includes("duel1") && rec.length >= 5);
  assert.deepEqual(rec.filter(m => pms.includes(m)), []);
});
test("diffNote reads the real tables: waves, duel, gun game and parkour notes change with the difficulty and match the tables", () => {
  const rd = f => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8");
  const g = rd("06-game-modes.js"), lv = rd("06g-levels.js"), core = rd("01-core.js"), pk = rd("08-parkour-radar.js");
  const code = [core.match(/^const DF=\{.*\};?\s*$/m)[0], lv.match(/^const LV_DIFF=\{.*?\};/m)[0], g.match(/const MONDIF=\{.*?\}\}(?=,mdf)/)[0] + ";", g.match(/^const REACT=\{.*?\};/m)[0], pk.match(/^const PKD=\{[\s\S]*?\}\};/m)[0],
    src.match(/^function diffNote\(m,d\)\{[\s\S]*?\n return""\}|^function diffNote\(m,d\)\{[\s\S]*?\nreturn""\}/m)[0], "out={DF,LV_DIFF,MONDIF,REACT,PKD,diffNote}"].join("\n");
  const ctx = { Math, String, out: null }; vm.createContext(ctx); vm.runInContext(code, ctx);
  const { DF, LV_DIFF, MONDIF, REACT, PKD, diffNote } = ctx.out;
  for (const d of ["easy", "medium", "hard", "impossible"]) {
    const w = diffNote("waves", d);
    assert.ok(w.includes("×" + MONDIF[d].hp + " health") && w.includes("×" + MONDIF[d].dm + " damage") && w.includes("×" + LV_DIFF[d]), "waves " + d + ": " + w);
    const du = diffNote("duel", d);
    assert.ok(du.includes(DF[d].hp + " health") && du.includes(String(REACT[d])) && du.includes(DF[d].coins + " coins"), "duel " + d + ": " + du);
    assert.ok(diffNote("gg", d).includes(DF[d].n) && !/coins/.test(diffNote("gg", d)));
    assert.ok(diffNote("parkour", d).includes(PKD[d].sz[0] + " to " + PKD[d].sz[1]), "parkour " + d);
  }
  assert.notEqual(diffNote("waves", "easy"), diffNote("waves", "impossible"));
  assert.equal(diffNote("range", "easy"), ""); assert.equal(diffNote("party", "easy"), "");
});
