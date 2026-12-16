#!/usr/bin/env node
// node tools/probe-maps.mjs [--maps a,b] [--tiers 0,2,3] [--only-collision] [--approve] [--ruin [--record]]
// Map checks per quality tier (0 Ultra .. 4 Potato), each printed as one PASS/FAIL line; exit 1 on any failure.
//   budget        draw calls and triangles of the 16 maps (centre view) against tools/maps-baseline.json and tools/maps-budget.json; the terrain maps
//                 (budget.terrainMaps, tiers 0 to 2) are capped to Meadow's numbers of the same run and, at Medium, to Meadow's ms x1.15 + 0.05
//                 (median of 5 x 20 draws), so Meadow must be in --maps whenever one of them is
//   collision     FNV hash of boxes, spawns, floorAt and blocked on a grid, built with seed 777, against the baseline; two builds must agree
//   all-keys      every THEMES key builds with the option sets {}, {waves,level}, {parkour}, {empty,custom}: no console error, spawns exist
//   rebuild-leak  lv:swamp, then meadow, then lv:swamp again: geometries, textures, scene children and MapFx.active() equal the first reading
//   fx-removed    build lv:* maps then meadow: no object named fx:* and MapFx.active() empty (self-test plants one fx:t object in the first round)
//   fx-presence   effect names in EXPECT are in MapFx.active() per map and tier
//   stage-fx      the Frostbite stage has one "snowfall" on Ultra, High and Medium and none on Low and Potato; no other outdoor stage has it
//   battle        BattleVisuals.create for the 3 landscapes x {campaign, custom, free placement}: no console error, the ridge triangles are at most the old
//                 20-piece ring (400) on Low and Potato (in the caller's batch, no horizon mesh), one "horizon" mesh from Medium up
//   reduced-motion  MapFx.U.motion.value is 0 under emulated reduced motion and on Low and Potato, 1 on tiers 0..2 without it
//   --ruin        (Ruin only, instead of the checks above) the Richer Ruin collision rule against tools/maps-ruin-base.json (the Ruin boxes and spawns
//                 before the dressing): old boxes are a subset of the new ones, spawns are equal, new boxes are low, outside the central 10 m disc,
//                 4 m from every spawn, 1.5 m off every spawn-to-centre lane, at most 24 and not inside an old box, and floorAt/blocked differ from
//                 the old boxes only inside a new box. --ruin --record writes that file from the world as it builds now (run it BEFORE adding cover); it refuses when the file exists unless --force, and
//                 even with --force when a tier would store more boxes than the file holds (a dressed world).
// --approve rewrites tools/maps-baseline.json for the chosen maps and tiers and prints what changed (do it only when a change is intended).
// It runs the two-builds comparison and the page-error check first and refuses to write anything when either fails.
// Defaults to all 16 maps and all 5 tiers; --maps and --tiers narrow every check that loops over them.
import fs from "node:fs";
import path from "node:path";
import { openGame, freezeLoop, ROOT } from "./lib/browser.mjs";
import { SPOTS, TIER_NAMES, renderView } from "./lib/scene.mjs";
import { ALL_MAPS, budgetFailures, ruinRecordProblems } from "./lib/maps-budget.mjs";

const argv = process.argv.slice(2);
const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const maps = argv.includes("--ruin") ? ["ruin"] : val("--maps") ? val("--maps").split(",").filter(Boolean) : ALL_MAPS;
const tiers = val("--tiers") ? val("--tiers").split(",").filter(Boolean).map(Number) : [0, 1, 2, 3, 4];
const approve = argv.includes("--approve"), onlyCollision = argv.includes("--only-collision");
const BASE_FILE = path.join(ROOT, "tools", "maps-baseline.json");
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "maps-budget.json"), "utf8"));
const baseline = fs.existsSync(BASE_FILE) ? JSON.parse(fs.readFileSync(BASE_FILE, "utf8")) : { data: {} };

// effect names that must be in MapFx.active() per map and tier; Tasks 4, 5 and 7 fill this in, e.g. hollow: { 2: ["fireflies"] }
const EXPECT = {
  hollow: { 2: ["fireflies"], 1: ["fireflies"], 0: ["fireflies"], 3: [], 4: [] },
  dunes: { 2: ["sandstreaks"], 1: ["sandstreaks", "mirage"], 0: ["sandstreaks", "mirage"], 3: [], 4: [] },
  corrupt: { 2: ["ash"], 1: ["ash"], 0: ["ash"], 3: [], 4: [] },
  spire: { 2: ["rain", "lightning"], 1: ["rain", "lightning"], 0: ["rain", "lightning"], 3: ["lightning"], 4: ["lightning"] },
  frost: { 2: ["snow-near", "snow-far"], 1: ["snow-near", "snow-far", "footprints"], 0: ["snow-near", "snow-far", "footprints"], 3: [], 4: [] },
  swamp: { 2: ["liquid", "bubbles"], 1: ["liquid", "bubbles"], 0: ["liquid", "bubbles"], 3: [], 4: [] },
  forge: { 2: ["liquid", "embers"], 1: ["liquid", "embers"], 0: ["liquid", "embers"], 3: [], 4: [] },
  temple: { 2: ["vines"], 1: ["vines", "shafts"], 0: ["vines", "shafts"], 3: [], 4: [] },
};
// effect names that must NOT be there (Low and Potato show only the free parts)
const LOW = ["fireflies", "sandstreaks", "mirage", "ash", "rain", "snow-near", "snow-far", "footprints", "liquid", "bubbles", "embers", "vines", "shafts"];
const FORBID = { 3: LOW, 4: LOW, 2: ["mirage", "footprints", "shafts"] };

// in-page: collision signature of the world that is built now
const SIG = () => {
  const r = v => Math.round(v * 1000) / 1000;
  const ser = v => typeof v === "number" ? r(v) : Array.isArray(v) ? v.map(ser) : v && v.constructor === Object ? Object.keys(v).sort().map(k => [k, ser(v[k])]).filter(e => e[1] !== undefined) : (typeof v === "string" || typeof v === "boolean") ? v : undefined;
  let h = 2166136261;
  const eat = s => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); };
  eat(JSON.stringify(boxes.map(ser)));
  eat(JSON.stringify(WORLD.spawns.map(ser)));
  const g = [];
  for (let x = -40; x <= 40; x += 4) for (let z = -40; z <= 40; z += 4) for (const y of [0, 1.5]) g.push(r(floorAt(x, z, y)), blocked(x, z, y, .4) ? 1 : 0);
  eat(g.join(","));
  return (h >>> 0).toString(16).padStart(8, "0");
};
// Richer Ruin: the Ruin boxes and spawns of the world that is built now, plus floorAt/blocked sampled on a 2 m grid with the current boxes
// ("now") and with the recorded old boxes put back in place ("old"), so the two can be compared point by point.
const ruinMode = argv.includes("--ruin"), record = argv.includes("--record");
const RUIN_FILE = path.join(ROOT, "tools", "maps-ruin-base.json");
const ruinBase = ruinMode && !record && fs.existsSync(RUIN_FILE) ? JSON.parse(fs.readFileSync(RUIN_FILE, "utf8")).tiers : {};
const ruinForce = argv.includes("--force");
if (ruinMode && record) {
  const early = ruinRecordProblems({ exists: fs.existsSync(RUIN_FILE), force: ruinForce });
  if (early.length) { console.log("probe-maps: --ruin --record REFUSED:"); early.forEach(e => console.log("  " + e)); process.exit(1); }
}
const LOD_PROPS = [1.2, 1, .8, .6, .4];
const ruinState = (page, oldBoxes) => page.evaluate(old => {
  const r = v => Math.round(v * 1000) / 1000, ser = b => ({ x: r(b.x), z: r(b.z), w: r(b.w), d: r(b.d), h: r(b.h), nc: b.nc ? 1 : 0, rf: b.rf ? 1 : 0 });
  const grid = () => { const g = []; for (let x = -40; x <= 40; x += 2) for (let z = -40; z <= 40; z += 2) for (const y of [0, 1.5]) g.push([x, z, y, r(floorAt(x, z, y)), blocked(x, z, y, .4) ? 1 : 0]); return g; };
  const out = { boxes: boxes.map(ser), spawns: WORLD.spawns.map(s => ({ x: r(s.x), z: r(s.z) })), now: grid() };
  if (old) { const keep = boxes; boxes = old; try { out.old = grid(); } finally { boxes = keep; } }
  return out;
}, oldBoxes);
// pure: the rules above. base {boxes, spawns} (recorded), cur {boxes, spawns, now, old}, props = the tier's LOD.props
function ruinFailures(base, cur, props) {
  const f = [], key = b => [b.x, b.z, b.w, b.d, b.h, b.nc, b.rf].join(",");
  if (!base) return ["no recorded old Ruin boxes for this tier (node tools/probe-maps.mjs --ruin --record, on the world before the dressing)"];
  const have = new Map(); for (const b of cur.boxes) have.set(key(b), (have.get(key(b)) || 0) + 1);
  let missing = 0; for (const b of base.boxes) { const n = have.get(key(b)) || 0; if (n) have.set(key(b), n - 1); else missing++; }
  if (missing) f.push(`${missing} old box(es) are gone from the new list (old boxes must be a subset)`);
  if (JSON.stringify(cur.spawns) !== JSON.stringify(base.spawns)) f.push("WORLD.spawns differ from the recorded ones");
  const old = new Map(); for (const b of base.boxes) old.set(key(b), (old.get(key(b)) || 0) + 1);
  const fresh = []; for (const b of cur.boxes) { const n = old.get(key(b)) || 0; if (n) old.set(key(b), n - 1); else fresh.push(b); }
  const cap = Math.min(24, Math.round(24 * Math.min(1, props)));
  if (fresh.length > cap) f.push(`${fresh.length} new boxes, cap ${cap}`);
  for (const b of fresh) {
    const at = `new box ${b.x},${b.z}`;
    if (b.h > 1.5) f.push(`${at}: h ${b.h} over 1.5`);
    if (Math.hypot(b.x, b.z) < 10) f.push(`${at}: inside the central 10 m disc`);
    for (const s of cur.spawns) {
      if (Math.hypot(b.x - s.x, b.z - s.z) < 4) f.push(`${at}: under 4 m from spawn ${s.x},${s.z}`);
      const dx = -s.x, dz = -s.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((b.x - s.x) * dx + (b.z - s.z) * dz) / l)) : 0;
      if (Math.hypot(b.x - (s.x + t * dx), b.z - (s.z + t * dz)) < 1.5) f.push(`${at}: inside the 3 m lane of spawn ${s.x},${s.z}`);
    }
    for (const o of base.boxes) if (Math.abs(b.x - o.x) < (b.w + o.w) / 2 && Math.abs(b.z - o.z) < (b.d + o.d) / 2) f.push(`${at}: inside old box ${o.x},${o.z}`);
  }
  // floorAt and blocked: any grid point where the old and new answers differ must lie inside a new box (grown by the probe radius)
  let bad = 0, firstBad = "";
  const inFresh = (x, z) => fresh.some(b => Math.abs(x - b.x) <= b.w / 2 + .45 && Math.abs(z - b.z) <= b.d / 2 + .45);
  cur.now.forEach((p, i) => { const q = cur.old[i]; if ((p[3] !== q[3] || p[4] !== q[4]) && !inFresh(p[0], p[1])) { bad++; if (!firstBad) firstBad = `${p[0]},${p[1]},y${p[2]}`; } });
  if (bad) f.push(`${bad} floorAt/blocked sample(s) changed outside any new box (first at ${firstBad})`);
  return f;
}
const rebuild = (page, map, tier) => page.evaluate(() => { window.__built = null; }).then(() => renderView(page, { map, view: "centre", tier, png: false, code: SPOTS.centre }));
const sigNow = page => page.evaluate(SIG);

const results = [];
const out = (tier, name, ok, detail = []) => {
  results.push(ok);
  console.log(`${ok === null ? "SKIP" : ok ? "PASS" : "FAIL"} ${TIER_NAMES[tier].padEnd(6)} ${name}${detail.length && ok !== true ? "" : detail.length ? "  " + detail[0] : ""}`);
  if (!ok && ok !== null) detail.forEach(d => console.log("       " + d));
};
const measured = {}, boxCounts = {}; // boxCounts: Ruin box count per tier, printed by --approve next to the recorded old count
const approveBlockers = []; // --approve refuses to write when a build is not deterministic or the page threw
const t0 = Date.now();

for (const tier of tiers) {
  const g = await openGame({ tier });
  await freezeLoop(g.page);
  const page = g.page, tn = TIER_NAMES[tier];
  const hasFx = await page.evaluate(() => typeof MapFx !== "undefined");
  await page.evaluate(() => {
    const hash = str => { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
    window.__pb = (key, opt) => { window.__reseed(hash(key)); state = "lobby"; try { Title.end(); } catch (e) {} try { clearEnts(); } catch (e) {} buildWorld(key, 777, opt); window.__built = null; return WORLD.spawns.length; };
  });

  // budget + collision share one build per map (renderView's own build path, seed 777)
  const cur = {};
  for (const map of maps) {
    const r = await renderView(page, { map, view: "centre", tier, png: false, code: SPOTS.centre });
    const sig = await sigNow(page);
    const r2 = await rebuild(page, map, tier), sig2 = await sigNow(page);
    cur[map] = { calls: r.calls, tris: r.tris, collision: sig, again: { calls: r2.calls, tris: r2.tris, collision: sig2 } };
    // Medium: frame time of Meadow and the terrain maps, median of 5 x 20 draws (the rule in tools/lib/maps-budget.mjs compares them with Meadow's)
    if (tier === 2 && !approve && !onlyCollision && (map === "meadow" || (budget.terrainMaps || []).includes(map))) {
      const runs = [];
      for (let k = 0; k < 5; k++) runs.push((await renderView(page, { map, view: "centre", tier, png: false, reps: 20, code: SPOTS.centre })).ms);
      runs.sort((x, y) => x - y); cur[map].ms = runs[2];
    }
    measured[`${tn} ${map}`] = { calls: r.calls, tris: r.tris, collision: sig };
    if (map === "ruin") boxCounts[tn] = await page.evaluate(() => boxes.length);
  }
  if (ruinMode) {
    const rr = await ruinState(page, record ? undefined : ruinBase[tn]?.boxes);
    if (record) { ruinBase[tn] = { boxes: rr.boxes, spawns: rr.spawns }; out(tier, "ruin record", true, [`${rr.boxes.length} boxes, ${rr.spawns.length} spawns`]); }
    else {
      const fails = ruinFailures(ruinBase[tn], rr, LOD_PROPS[tier]);
      out(tier, `ruin collision rule (${rr.boxes.length} boxes, ${rr.boxes.length - (ruinBase[tn]?.boxes.length ?? 0)} new)`, !fails.length, fails);
    }
    if (g.errors.length) { console.log(`page errors at ${tn}:`); g.errors.forEach(e => console.log("  " + e)); results.push(false); }
    await g.close(); continue;
  }
  if (!onlyCollision && !approve) {
    const fails = [];
    const meadow = cur.meadow ? { calls: cur.meadow.calls, tris: cur.meadow.tris, ms: cur.meadow.ms } : undefined;
    for (const map of maps) {
      const b = baseline.data[`${tn} ${map}`];
      if (!b) { fails.push(`${tn} ${map}: no baseline (run node tools/probe-maps.mjs --approve)`); continue; }
      fails.push(...budgetFailures({ tier, map, base: b, cur: cur[map], budget, meadow }));
    }
    out(tier, `budget (${maps.length} maps)`, !fails.length, fails);
    if (tier === 2) for (const map of maps) if (cur[map].ms != null) console.log(`       ${tn} ${map}: ${cur[map].calls} calls, ${cur[map].tris} tris, ${cur[map].ms.toFixed(2)} ms per draw (baseline ${baseline.data[`${tn} ${map}`]?.calls} calls, ${baseline.data[`${tn} ${map}`]?.tris} tris)`);
  }
  {
    // two builds with seed 777 must agree; --approve runs this too and refuses to write a baseline from a flaky build
    const fails = [];
    for (const map of maps) {
      const c = cur[map], a = c.again;
      if (a.collision !== c.collision || a.calls !== c.calls || a.tris !== c.tris) fails.push(`${tn} ${map}: two builds with seed 777 differ (${c.collision}/${c.calls}/${c.tris} then ${a.collision}/${a.calls}/${a.tris})`);
      if (!approve) {
        const b = baseline.data[`${tn} ${map}`];
        if (!b) fails.push(`${tn} ${map}: no baseline`);
        else if (b.collision !== c.collision) fails.push(`${tn} ${map}: collision signature ${c.collision}, baseline ${b.collision}`);
      }
    }
    if (approve) fails.forEach(f => approveBlockers.push(f));
    out(tier, `collision (${maps.length} maps)`, !fails.length, fails);
  }
  if (approve || onlyCollision) {
    if (g.errors.length) { console.log(`page errors at ${tn}:`); g.errors.forEach(e => console.log("  " + e)); if (approve) approveBlockers.push(`${tn}: ${g.errors.length} page error(s)`); }
    await g.close(); continue;
  }

  // all-keys
  {
    const keys = await page.evaluate(() => Object.keys(THEMES));
    const fails = []; let n = 0;
    const tryBuild = async (key, opt) => {
      n++; const e0 = g.errors.length;
      try { const sp = await page.evaluate(([k, o]) => window.__pb(k, o), [key, opt]); if (!(sp > 0)) fails.push(`${key} ${JSON.stringify(opt)}: no spawns`); }
      catch (e) { fails.push(`${key} ${JSON.stringify(opt)}: threw ${String(e.message).split("\n")[0]}`); }
      if (g.errors.length > e0) fails.push(`${key} ${JSON.stringify(opt)}: ${g.errors.slice(e0).map(s => s.split("\n")[0]).join(" | ")}`);
    };
    for (const key of keys) {
      await tryBuild(key, {});
      if (key.startsWith("lv_")) await tryBuild(key, { waves: true, level: key.slice(3) });
      if (key !== "ruin") await tryBuild(key, { parkour: "easy" });
    }
    await tryBuild("meadow", { empty: true, custom: true });
    out(tier, `all-keys (${keys.length} keys, ${n} builds)`, !fails.length, fails);
  }

  // rebuild-leak
  {
    const read = () => page.evaluate(() => ({ geometries: rd.info.memory.geometries, textures: rd.info.memory.textures, children: sc.children.length, fx: typeof MapFx !== "undefined" ? MapFx.active().length : 0 }));
    await rebuild(page, "lv:swamp", tier); const a = await read();
    await rebuild(page, "meadow", tier);
    await rebuild(page, "lv:swamp", tier); const b = await read();
    const diff = Object.keys(a).filter(k => a[k] !== b[k]).map(k => `${k}: ${a[k]} then ${b[k]}`);
    out(tier, "rebuild-leak", !diff.length, diff);
  }

  // MapFx checks (skipped only if the module is missing)
  if (!hasFx) { for (const n of ["fx-removed", "fx-presence", "reduced-motion"]) out(tier, n, null, ["MapFx not defined yet"]); }
  else {
    const names = () => page.evaluate(() => MapFx.active().map(a => typeof a === "string" ? a : a.name));
    {
      const fails = [];
      let planted = false; // self-test: plant one effect in the first world, it must be gone after the next build
      for (const map of ["lv:hollow", "lv:dunes", "lv:swamp", "lv:forge", "lv:temple"]) {
        await rebuild(page, map, tier);
        if (!planted) {
          planted = true;
          const e0 = g.errors.length;
          const p = await page.evaluate(() => {
            const m = MapFx.weather(WORLD.group, { name: "t", n: 2000, box: { x0: -30, x1: 30, z0: -30, z1: 30, y0: .3, y1: 1.6 }, vy: .1, size: .1, col: 0xffffff, alpha: .4, seed: 1 });
            const l = MapFx.liquid(WORLD.group, [{ x: 0, z: -6, w: 8, d: 6, ry: .3 }], { name: "tl", deep: 0x203010, shallow: 0x6a8a30, foam: 0xcce080, seed: 3 });
            let found = 0; sc.traverse(x => { if (x.name === "fx:t") found++; });
            return { made: !!m, liq: !!l, found, active: MapFx.active().join(",") };
          });
          // compile and draw the planted objects once per tier: a GLSL typo shows up as a console error, so it cannot slip through
          if (tier <= 2) {
            await page.evaluate(() => { cam.position.set(0, 1.7, 8); cam.lookAt(0, 0, -6); cam.updateMatrixWorld(true); worldFrame(0.016, 12); Post.frame(); if (Post.on) Post.render(false); else rd.render(sc, cam); Post.frame(); if (Post.on) Post.render(false); else rd.render(sc, cam); rd.getContext().finish(); });
            if (g.errors.length > e0) fails.push(`self-test: planted liquid or weather logged ${g.errors.length - e0} console error(s): ${g.errors.slice(e0).map(x => x.split("\n")[0]).join(" | ")}`);
          }
          if (tier <= 2 && (!p.made || !p.liq || p.found !== 1 || !p.active.endsWith("t,tl"))) fails.push(`self-test: planted weather not found (${JSON.stringify(p)})`);
          if (tier > 2 && (p.made || p.liq)) fails.push("self-test: weather or liquid was built on Low or Potato");
        }
        await rebuild(page, "meadow", tier);
        const left = await page.evaluate(() => { const o = []; sc.traverse(x => { if (/^fx:/.test(x.name || "")) o.push(x.name); }); return { objs: o, active: MapFx.active().length }; });
        if (left.objs.length || left.active) fails.push(`${map} then meadow: ${left.objs.join(",")} active ${left.active}`);
      }
      out(tier, "fx-removed", !fails.length, fails);
    }
    {
      const fails = [];
      for (const [map, byTier] of Object.entries(EXPECT)) {
        const want = byTier[tier]; if (!want || !maps.includes("lv:" + map)) continue;
        await rebuild(page, "lv:" + map, tier);
        const have = await names();
        for (const w of want) if (!have.includes(w)) fails.push(`lv:${map}: ${w} missing (have ${have.join(",") || "none"})`);
        for (const f of FORBID[tier] || []) if (have.includes(f)) fails.push(`lv:${map}: ${f} present on ${tn}`);
      }
      if (maps.includes("lv:hollow")) { // Hollow's fireflies replace the old CPU-updated motes on tiers 0..2 (one draw call less); Low and Potato keep the motes
        await rebuild(page, "lv:hollow", tier);
        const m = await page.evaluate(() => ({ dust: !!WORLD.dust, fireflies: MapFx.active().includes("fireflies") }));
        if (tier <= 2 && (m.dust || !m.fireflies)) fails.push(`lv:hollow: expected fireflies and no motes, got ${JSON.stringify(m)}`);
        if (tier > 2 && (!m.dust || m.fireflies)) fails.push(`lv:hollow: expected motes and no fireflies, got ${JSON.stringify(m)}`);
      }
      out(tier, "fx-presence", !fails.length, fails);
    }
    {
      const fails = [];
      for (const map of maps.filter(m => !m.startsWith("lv:") && m !== "ruin")) {
        await rebuild(page, map, tier);
        const has = (await names()).includes("snowfall"), want = map === "frost" && tier <= 2;
        if (has !== want) fails.push(`${map}: snowfall ${has ? "present" : "missing"} on ${tn}, expected ${want ? "present" : "none"}`);
      }
      out(tier, "stage-fx", !fails.length, fails);
    }
    {
      const fails = [];
      const r = await page.evaluate(() => {
        const res = [];
        for (let mi = 0; mi < 3; mi++) for (const [campaign, free] of [[true, false], [false, false], [false, true]]) {
          const e0 = performance.now(), v = BattleVisuals.create(campaign, mi, free), ext = v.extent;
          const bp = Horizon.battlePlan(mi, ext, S.gfx);
          const hz = v.group.children.filter(o => o.name === "horizon").length;
          let tris = 0; v.group.traverse(o => { if (o.name === "horizon" && o.geometry) tris += o.geometry.attributes.position.count / 3; });
          res.push({ mi, campaign, free, ext, planTris: bp.plan.tris, inBatch: bp.plan.inBatch, hz, tris, r0: bp.r0 });
          v.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
        }
        return res;
      });
      for (const x of r) {
        const at = `landscape ${x.mi} ${x.campaign ? "campaign" : x.free ? "free" : "custom"}`;
        if (tier >= 3 && (x.planTris > 400 || !x.inBatch || x.hz)) fails.push(`${at}: ${x.planTris} ridge tris (cap 400), inBatch ${x.inBatch}, horizon meshes ${x.hz} on ${tn}`);
        if (tier <= 2 && (x.hz !== 1 || x.tris !== x.planTris)) fails.push(`${at}: ${x.hz} horizon mesh(es), ${x.tris} of ${x.planTris} tris on ${tn}`);
      }
      out(tier, "battle", !fails.length, fails);
    }
    {
      // reduced motion switches animation off on every tier; Low and Potato switch it off without it; Ultra..Medium keep it on without it
      const fails = [];
      const motion = () => page.evaluate(() => { for (let i = 0; i < 30; i++) MapFx.frame(.016, 1); return MapFx.U.motion.value; });
      await rebuild(page, "lv:hollow", tier);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const m1 = await motion();
      if (m1 !== 0) fails.push(`MapFx.U.motion.value is ${m1} under reduced motion`);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const m2 = await motion(), want = tier >= 3 ? 0 : 1;
      if (m2 !== want) fails.push(`MapFx.U.motion.value is ${m2} without reduced motion on ${tn}, expected ${want}`);
      out(tier, "reduced-motion", !fails.length, fails);
    }
  }
  if (g.errors.length) { console.log(`page errors at ${tn}:`); g.errors.slice(0, 8).forEach(e => console.log("  " + e.split("\n")[0])); results.push(false); }
  await g.close();
}

if (ruinMode && record) {
  const stored = fs.existsSync(RUIN_FILE) ? Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(RUIN_FILE, "utf8")).tiers || {}).map(([t, v]) => [t, v.boxes.length])) : {};
  const late = ruinRecordProblems({ exists: false, force: true, stored, counts: Object.fromEntries(Object.entries(ruinBase).map(([t, v]) => [t, v.boxes.length])) });
  if (late.length) { console.log("probe-maps: --ruin --record REFUSED, file not written:"); late.forEach(e => console.log("  " + e)); process.exit(1); }
  fs.writeFileSync(RUIN_FILE, JSON.stringify({ note: "Ruin boxes and spawns (seed 777) as built before the Richer Ruin dressing, per tier. Made by node tools/probe-maps.mjs --ruin --record; read by node tools/probe-maps.mjs --ruin.", made: new Date().toISOString().slice(0, 10), tiers: ruinBase }) + "\n");
  console.log("probe-maps: wrote tools/maps-ruin-base.json");
}
if (approve) {
  if (approveBlockers.length) { console.log(`probe-maps: baseline NOT written (${approveBlockers.length} problem(s)):`); approveBlockers.forEach(b => console.log("  " + b)); process.exit(1); }
  const prev = baseline.data || {}, changed = [];
  for (const [k, v] of Object.entries(measured)) {
    const p = prev[k];
    if (!p) changed.push(`  new      ${k}: ${v.calls} calls, ${v.tris} tris, ${v.collision}`);
    else if (p.calls !== v.calls || p.tris !== v.tris || p.collision !== v.collision) changed.push(`  changed  ${k}: calls ${p.calls}->${v.calls}, tris ${p.tris}->${v.tris}, collision ${p.collision}->${v.collision}`);
  }
  const data = Object.assign({}, prev, measured);
  const sorted = Object.fromEntries(Object.keys(data).sort().map(k => [k, data[k]]));
  fs.writeFileSync(BASE_FILE, JSON.stringify({ note: "Made by node tools/probe-maps.mjs --approve: draw calls, triangles (centre view) and collision signature per tier and map, seed 777. Compared by node tools/probe-maps.mjs against tools/maps-budget.json.", made: new Date().toISOString().slice(0, 10), data: sorted }, null, 1) + "\n");
  console.log(`probe-maps: baseline written to tools/maps-baseline.json (${Object.keys(measured).length} entries updated, ${Object.keys(sorted).length} total); ${changed.length ? changed.length + " differ from the previous baseline:" : "no entry differs from the previous baseline"}`);
  changed.forEach(l => console.log(l));
  if (Object.keys(boxCounts).length && fs.existsSync(RUIN_FILE)) { const old = JSON.parse(fs.readFileSync(RUIN_FILE, "utf8")).tiers; for (const [t, n] of Object.entries(boxCounts)) console.log(`  ruin boxes ${t}: ${old[t] ? old[t].boxes.length : "?"} -> ${n}`); }
  process.exit(0);
}
const failed = results.filter(r => r === false).length;
console.log(`probe-maps: ${results.filter(r => r === true).length} passed, ${failed} failed, ${results.filter(r => r === null).length} skipped in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(failed ? 1 : 0);
