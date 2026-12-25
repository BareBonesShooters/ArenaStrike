// Pure helpers and wiring of the map review tools (tools/lib/maps-budget.mjs, finish.mjs, README).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const load = () => import(path.join(ROOT, "tools/lib/maps-budget.mjs"));
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/maps-budget.json"), "utf8"));

test("shotName builds the file name", async () => {
  const { shotName } = await load();
  assert.equal(shotName("lv:hollow", "centre", 2), "lv-hollow_centre_medium.png");
  assert.equal(shotName("meadow", "boss", 0), "meadow_boss_ultra.png");
});

test("parseShotArgs defaults and overrides", async () => {
  const { parseShotArgs } = await load();
  const d = parseShotArgs([]);
  assert.equal(d.label, "after");
  assert.equal(d.maps.length, 16);
  assert.deepEqual(d.tiers, [0, 2, 3]);
  assert.equal(d.spots.length, 3);
  const o = parseShotArgs(["--label", "before", "--maps", "meadow,lv:forge", "--tiers", "3"]);
  assert.equal(o.label, "before");
  assert.deepEqual(o.maps, ["meadow", "lv:forge"]);
  assert.deepEqual(o.tiers, [3]);
});

test("budgetFailures: Low and Potato allow nothing", async () => {
  const { budgetFailures } = await load();
  const base = { calls: 25, tris: 18502 };
  assert.equal(budgetFailures({ tier: 3, map: "meadow", base, cur: { calls: 26, tris: 18502 }, budget }).length, 1);
  assert.equal(budgetFailures({ tier: 4, map: "meadow", base, cur: { calls: 25, tris: 18503 }, budget }).length, 1);
  assert.deepEqual(budgetFailures({ tier: 3, map: "meadow", base, cur: base, budget }), []);
  assert.deepEqual(budgetFailures({ tier: 4, map: "meadow", base, cur: { calls: 20, tris: 100 }, budget }), []);
});

test("budgetFailures: Medium allows +6 calls and +12 percent", async () => {
  const { budgetFailures } = await load();
  const base = { calls: 30, tris: 100000 };
  const f = cur => budgetFailures({ tier: 2, map: "meadow", base, cur, budget });
  assert.deepEqual(f({ calls: 36, tris: 100000 }), []);
  assert.equal(f({ calls: 37, tris: 100000 }).length, 1);
  assert.deepEqual(f({ calls: 30, tris: 112000 }), []);
  assert.equal(f({ calls: 30, tris: 113000 }).length, 1);
});

test("budgetFailures: terrain maps are capped to Meadow", async () => {
  const { budgetFailures } = await load();
  const b = { ...budget, terrainMaps: ["sunset"] };
  const meadow = { calls: 34, tris: 124327 };
  const base = { calls: 20, tris: 50000 };
  const f = (map, cur, tier = 2) => budgetFailures({ tier, map, base, cur, budget: b, meadow });
  assert.deepEqual(f("sunset", { calls: 34, tris: 124327 }), []);
  assert.equal(f("sunset", { calls: 35, tris: 124327 }).length, 1);
  assert.equal(f("sunset", { calls: 34, tris: 124328 }).length, 1);
  // a map that is not listed ignores meadow and uses its own baseline
  assert.equal(f("frost", { calls: 34, tris: 50000 }).length, 1);
  // Low is not a terrain tier: the baseline rule applies
  assert.deepEqual(f("sunset", { calls: 20, tris: 50000 }, 3), []);
});

test("budgetFailures: a terrain map fails when Meadow is missing from the run", async () => {
  const { budgetFailures } = await load();
  const b = { ...budget, terrainMaps: ["sunset"] };
  const base = { calls: 20, tris: 50000 };
  const f = (tier, map, meadow) => budgetFailures({ tier, map, base, cur: { calls: 10, tris: 100 }, budget: b, meadow });
  for (const tier of [0, 1, 2]) {
    const out = f(tier, "sunset", undefined);
    assert.equal(out.length, 1, "tier " + tier);
    assert.match(out[0], /needs Meadow/);
  }
  // Low and Potato do not use Meadow, so a missing Meadow there is fine; an unlisted map never needs it
  assert.deepEqual(f(3, "sunset", undefined), []);
  assert.deepEqual(f(2, "frost", undefined), []);
});

test("budgetFailures: a missing baseline row fails instead of passing silently", async () => {
  const { budgetFailures } = await load();
  const out = budgetFailures({ tier: 2, map: "sunset", base: undefined, cur: { calls: 1, tris: 1 }, budget });
  assert.equal(out.length, 1);
  assert.match(out[0], /no baseline row/);
  assert.equal(budgetFailures({ tier: 3, map: "meadow", base: undefined, cur: { calls: 1, tris: 1 }, budget }).length, 1);
});

test("budgetFailures: terrain maps at Medium fail above Meadow x1.15 + 0.05 ms AND above 0.15 ms", async () => {
  const { budgetFailures } = await load();
  const b = { ...budget, terrainMaps: ["sunset"] };
  const run = (meadowMs, ms) => budgetFailures({ tier: 2, map: "sunset", base: { calls: 20, tris: 50000 }, cur: { calls: 30, tris: 90000, ms }, budget: b, meadow: { calls: 34, tris: 124327, ms: meadowMs } });
  // Meadow 4 ms: limit 4.65, well above the 0.15 floor, so the relative rule decides
  assert.deepEqual(run(4, 4.64), []);
  assert.equal(run(4, 4.66).length, 1);
  assert.match(run(4, 4.66)[0], /ms per draw/);
  // fast Meadow: the 0.15 ms floor keeps noise from failing a map
  assert.deepEqual(run(0.09, 0.14), []);
  assert.deepEqual(run(0.05, 0.14), [], "0.14 is over 0.11 relative but under the 0.15 floor");
  assert.equal(run(0.05, 0.16).length, 1);
  assert.deepEqual(run(0.05, undefined), []);
});

test("finish.mjs runs probe-maps after perf", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools/finish.mjs"), "utf8");
  const i = src.indexOf('["perf"'), j = src.indexOf('["probe-maps"'), k = src.indexOf('["probe-ui"');
  assert.ok(i >= 0 && j > i && k > j, "steps order perf, probe-maps, probe-ui");
});

test("finish.mjs runs probe-tone right after probe-maps", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools/finish.mjs"), "utf8");
  assert.match(src, /\["probe-maps", \["tools\/probe-maps\.mjs"\]\], \["probe-tone", \["tools\/probe-tone\.mjs"\]\]/);
  assert.ok(!src.includes("--before"), "finish must never re-record the tone baseline");
});

test("README documents both tools", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools/README.md"), "utf8");
  assert.ok(src.includes("node tools/map-shots.mjs"));
  assert.ok(src.includes("node tools/probe-maps.mjs"));
});

test("ruinRecordProblems: --record never overwrites the pre-dressing Ruin fixture", async () => {
  const { ruinRecordProblems } = await load();
  assert.deepEqual(ruinRecordProblems({ exists: false, force: false, counts: { ultra: 90 } }), []);
  const stored = { ultra: 90, medium: 80 };
  const refused = ruinRecordProblems({ exists: true, force: false, stored, counts: { ultra: 90, medium: 80 } });
  assert.equal(refused.length, 1);
  assert.match(refused[0], /already exists/);
  assert.deepEqual(ruinRecordProblems({ exists: true, force: true, stored, counts: { ultra: 90, medium: 79 } }), []);
  const dressed = ruinRecordProblems({ exists: true, force: true, stored, counts: { ultra: 100, medium: 80 } });
  assert.equal(dressed.length, 1);
  assert.match(dressed[0], /ultra.*dressed/);
  assert.equal(ruinRecordProblems({ exists: true, force: false, stored, counts: { ultra: 100 } }).length, 2);
});

test("probe-maps.mjs wires the record guard and the README warns about the fixture", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools/probe-maps.mjs"), "utf8");
  assert.ok(src.includes("ruinRecordProblems") && src.includes('"--force"'));
  const doc = fs.readFileSync(path.join(ROOT, "tools/README.md"), "utf8");
  assert.ok(doc.includes("maps-ruin-base.json") && doc.includes("--ruin"));
});
