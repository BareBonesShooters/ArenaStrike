#!/usr/bin/env node
// node tools/probe-build-time.mjs [--tiers 2,0] [--runs 5] [--check]
// How long buildWorld takes for each of the 16 map pictures (8 outdoor, 8 Monster Rush levels), per quality tier (0 Ultra .. 4 Potato), with the CPU
// slowed 4x (the "mid profile": openGame({tier:2, throttle:4})). Per map: one discarded warm-up build, then --runs builds (default 5), median.
// warmMs: from the end of a build until Warm.busy is false (the shader compile Warm.kick() starts; polled every 10 ms, capped at 3 s), median of the same runs.
// Prints one line per map and tier, and the "slow" list: maps whose median ms is above 250 on tier 2. Those use their picture on every tier in the lobby.
// Writes docs/lobby-backdrop/build-times.json with the tier 2 numbers (only when tier 2 is in --tiers):
//   { profile: "tier2 throttle4", limitMs: 250, maps: { "<picId>": { ms, warmMs } }, slow: [picId...] }
// --check does not open a browser: it exits 1 when "slow" in that file differs from BackdropPlan.SLOW in js/10g-backdrop.js (exists from Task 2 on).
import fs from "node:fs";
import path from "node:path";
import { openGame, freezeLoop, ROOT } from "./lib/browser.mjs";
import { MAPS, TIER_NAMES } from "./lib/scene.mjs";

const argv = process.argv.slice(2);
const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = path.join(ROOT, "docs", "lobby-backdrop", "build-times.json");
const LIMIT_MS = 250, SEED = 918273;
// the 16 picture ids in assets/maps: outdoor ids as they are, "lv:hollow" -> "lv-hollow"
const PICS = [...MAPS.outdoor, ...MAPS.levels.map(m => m.replace(":", "-"))];

if (argv.includes("--check")) {
  const file = path.join(ROOT, "js", "10g-backdrop.js");
  if (!fs.existsSync(OUT)) { console.error("FAIL build-times.json missing: run node tools/probe-build-time.mjs first"); process.exit(1); }
  if (!fs.existsSync(file)) { console.error("FAIL js/10g-backdrop.js does not exist yet (BackdropPlan comes in Task 2)"); process.exit(1); }
  const m = /SLOW\s*[:=]\s*(?:new Set\()?\[([^\]]*)\]/.exec(fs.readFileSync(file, "utf8"));
  if (!m) { console.error("FAIL BackdropPlan.SLOW not found in js/10g-backdrop.js"); process.exit(1); }
  const code = [...m[1].matchAll(/["']([^"']+)["']/g)].map(x => x[1]).sort();
  const json = [...JSON.parse(fs.readFileSync(OUT, "utf8")).slow].sort();
  const same = code.length === json.length && code.every((v, i) => v === json[i]);
  console.log(`${same ? "PASS" : "FAIL"} slow list: build-times.json [${json.join(",")}] vs BackdropPlan.SLOW [${code.join(",")}]`);
  process.exit(same ? 0 : 1);
}

const tiers = val("--tiers") ? val("--tiers").split(",").filter(Boolean).map(Number) : [2, 0];
const runs = Math.max(1, Number(val("--runs") || 5));
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const r1 = v => Math.round(v * 10) / 10;

// in page: build one picture id `runs` + 1 times (first discarded); returns [{ms, warm}] for the kept ones
const measure = ({ id, runs, seed }) => (async () => {
  const lv = id.startsWith("lv-") ? id.slice(3) : null, key = lv ? "lv_" + lv : id, opt = lv ? { waves: true, level: lv } : {};
  const idle = async () => { const t = performance.now(); while (Warm.busy && performance.now() - t < 3000) await new Promise(r => setTimeout(r, 10)); };
  state = "lobby";
  try { Title.end(); } catch (e) {}
  try { Backdrop.leave(); } catch (e) {} // Title.end() enters the lobby; on Medium its backdrop would rebuild a map 600 ms later, between this probe's own builds
  try { clearEnts(); } catch (e) {}
  const out = [];
  for (let i = 0; i <= runs; i++) {
    await idle(); // the previous build's shader compile must not run inside this timing
    window.__reseed(seed);
    const t0 = performance.now();
    buildWorld(key, seed, opt);
    const ms = performance.now() - t0, t1 = performance.now();
    const t = performance.now(); // poll every 10 ms, cap 3 s
    while (Warm.busy && performance.now() - t < 3000) await new Promise(r => setTimeout(r, 10));
    const warm = performance.now() - t1;
    if (i > 0) out.push({ ms, warm });
  }
  return { out, theme: WORLD.theme, gfx: S.gfx };
})();

let failed = 0;
const result = {};
for (const tier of tiers) {
  const g = await openGame({ tier, throttle: 4 });
  try {
    await freezeLoop(g.page);
    // openGame's saved gfx does not survive the game's save migration (S.gfx comes up shifted by two), so set the tier the way tools/lib/scene.mjs renderView does
    await g.page.evaluate(t => { if (S.gfx !== t) Q.set(t); }, tier);
    result[tier] = {};
    for (const id of PICS) {
      const r = await g.page.evaluate(measure, { id, runs, seed: SEED });
      const key = id.startsWith("lv-") ? "lv_" + id.slice(3) : id;
      if (r.theme !== key) { console.log(`FAIL ${TIER_NAMES[tier]} ${id}: built theme "${r.theme}", expected "${key}"`); failed++; }
      if (r.gfx !== tier) { console.log(`FAIL ${TIER_NAMES[tier]} ${id}: S.gfx is ${r.gfx}, expected ${tier}`); failed++; }
      const ms = r1(median(r.out.map(x => x.ms))), warmMs = Math.round(median(r.out.map(x => x.warm)));
      result[tier][id] = { ms, warmMs };
      const all = r.out.map(x => r1(x.ms)).join(" ");
      console.log(`${TIER_NAMES[tier].padEnd(6)} ${id.padEnd(11)} build ${String(ms).padStart(7)} ms  warm ${String(warmMs).padStart(5)} ms   runs: ${all}`);
    }
  } finally { await g.close(); }
  if (g.errors.length) { console.log(`FAIL ${TIER_NAMES[tier]}: page errors:\n  ` + g.errors.slice(0, 8).join("\n  ")); failed++; }
  const slow = PICS.filter(id => result[tier][id].ms > LIMIT_MS);
  console.log(`${TIER_NAMES[tier]} (tier ${tier}, throttle 4): above ${LIMIT_MS} ms: ${slow.length ? slow.join(", ") : "none"}`);
}

if (result[2]) {
  const maps = {}; for (const id of PICS) maps[id] = result[2][id];
  const slow = PICS.filter(id => maps[id].ms > LIMIT_MS);
  console.log(`slow (tier 2, limit ${LIMIT_MS} ms): [${slow.join(", ")}]`);
  if (failed) console.log("not writing build-times.json: there were failures");
  else {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ profile: "tier2 throttle4", limitMs: LIMIT_MS, maps, slow }, null, 2) + "\n");
    console.log("wrote " + path.relative(ROOT, OUT));
  }
}
process.exit(failed ? 1 : 0);
