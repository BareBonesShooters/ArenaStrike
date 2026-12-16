// Pure helpers for tools/map-shots.mjs and tools/probe-maps.mjs (no browser, so tests/map-tools.test.cjs can run them).
import { MAPS, TIER_NAMES } from "./scene.mjs";

export const ALL_MAPS = [...MAPS.outdoor, ...MAPS.levels];
export const ALL_SPOTS = ["centre", "spawn", "boss"];

// ("lv:hollow", "centre", 2) -> "lv-hollow_centre_medium.png"
export function shotName(map, spot, tier) {
  return `${map.replace(/:/g, "-")}_${spot}_${TIER_NAMES[tier]}.png`;
}

// --label NAME --maps a,b --tiers 0,2,3 --spots centre,boss --report
export function parseShotArgs(argv) {
  const out = { label: "after", maps: [...ALL_MAPS], tiers: [0, 2, 3], spots: [...ALL_SPOTS] };
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  if (val("--label")) out.label = val("--label");
  if (val("--maps")) out.maps = val("--maps").split(",").filter(Boolean);
  if (val("--tiers")) out.tiers = val("--tiers").split(",").filter(Boolean).map(Number);
  if (val("--spots")) out.spots = val("--spots").split(",").filter(Boolean);
  return out;
}

// base, cur: {calls, tris[, ms]}. budget: tools/maps-budget.json. meadow: this run's Meadow {calls, tris[, ms]} (terrain maps at tiers 0 to 2 may not exceed it,
// and when both sides carry ms, cur.ms may be at most Meadow's x1.15 + 0.05, and a slower map only fails above 0.15 ms absolute). A terrain map at tiers 0 to 2 whose Meadow reference is missing from the run FAILS
// (it used to fall back to the baseline rule and pass silently), and so does a map with no baseline row: a check that cannot run must not look like a pass.
const MS_FLOOR = 0.15;
export function budgetFailures({ tier, map, base, cur, budget, meadow }) {
  const name = TIER_NAMES[tier], b = budget[name], out = [];
  if (!b) return out;
  if (!base) return [`${name} ${map}: no baseline row (run node tools/probe-maps.mjs --approve on the unchanged tree)`];
  const terrain = tier <= 2 && (budget.terrainMaps || []).includes(map);
  if (terrain && !meadow) return [`${name} ${map}: terrain map needs Meadow in the same run to compare against (add meadow to --maps)`];
  const maxCalls = terrain ? meadow.calls : base.calls + b.calls;
  const maxTris = terrain ? meadow.tris : base.tris * (1 + b.trisPct / 100);
  const why = terrain ? `Meadow (${meadow.calls} calls, ${meadow.tris} tris)` : `baseline ${base.calls} calls +${b.calls}, ${base.tris} tris +${b.trisPct}%`;
  if (cur.calls > maxCalls) out.push(`${name} ${map}: ${cur.calls} draw calls over ${maxCalls} (${why})`);
  if (cur.tris > maxTris + 1e-9) out.push(`${name} ${map}: ${cur.tris} triangles over ${Math.floor(maxTris)} (${why})`);
  if (terrain && cur.ms != null && meadow.ms != null) {
    const maxMs = meadow.ms * 1.15 + 0.05;
    // draws take 0.05 to 0.2 ms here, so noise alone can exceed Meadow x1.15 + 0.05: it only counts above 0.15 ms absolute as well
    if (cur.ms > maxMs && cur.ms > MS_FLOOR) out.push(`${name} ${map}: ${cur.ms.toFixed(2)} ms per draw over ${Math.max(maxMs, MS_FLOOR).toFixed(2)} (Meadow ${meadow.ms.toFixed(2)} ms x1.15 + 0.05, and above ${MS_FLOOR} ms)`);
  }
  return out;
}

// Guard for `probe-maps.mjs --ruin --record`: tools/maps-ruin-base.json is the Ruin world BEFORE the dressing and must never be overwritten
// with the dressed one (that would make `--ruin` vacuous). exists: the file is there; force: --force was given; stored: {tier name: box count}
// already on disk; counts: {tier name: box count} the world has now. Returns the reasons to refuse (empty = fine to write).
export function ruinRecordProblems({ exists, force, stored = {}, counts = {} }) {
  const f = [];
  if (exists && !force) f.push("tools/maps-ruin-base.json already exists: it is the Ruin world before the dressing and must not be re-recorded (add --force only if you are sure)");
  for (const [t, n] of Object.entries(counts)) if (stored[t] !== undefined && n > stored[t]) f.push(`${t}: the world has ${n} Ruin boxes, the recorded old one ${stored[t]}: this world is dressed, recording it would make --ruin vacuous`);
  return f;
}
