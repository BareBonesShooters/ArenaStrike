#!/usr/bin/env node
// node tools/map-shots.mjs --label before|after [--maps meadow,lv:hollow] [--tiers 0,2,3] [--spots centre,spawn,boss] [--report]
// Pictures for the maps project: every map from three spots (SPOTS in tools/lib/scene.mjs) at the chosen tiers, written to
// shots/maps/<label>/<map>_<spot>_<tier>.png (git-ignored). --report also writes shots/maps/report.html with before | after side by side.
// Exits 1 on page errors.
import fs from "node:fs";
import path from "node:path";
import { openGame, freezeLoop, ROOT } from "./lib/browser.mjs";
import { SPOTS, renderView } from "./lib/scene.mjs";
import { parseShotArgs, shotName } from "./lib/maps-budget.mjs";

const argv = process.argv.slice(2);
const { label, maps, tiers, spots } = parseShotArgs(argv);
const OUT = path.join(ROOT, "shots", "maps");
const dir = path.join(OUT, label);
fs.mkdirSync(dir, { recursive: true });
let errors = 0, n = 0;
const t0 = Date.now();
for (const tier of tiers) {
  const g = await openGame({ tier });
  await freezeLoop(g.page);
  for (const map of maps) for (const spot of spots) {
    const r = await renderView(g.page, { map, view: spot, tier, code: SPOTS[spot] });
    fs.writeFileSync(path.join(dir, shotName(map, spot, tier)), Buffer.from(r.png.split(",")[1], "base64"));
    n++;
  }
  if (g.errors.length) { errors += g.errors.length; console.log("map-shots: page errors at tier " + tier); g.errors.forEach(e => console.log("  " + e)); }
  await g.close();
}
console.log(`map-shots: ${n} pictures in shots/maps/${label} (${((Date.now() - t0) / 1000).toFixed(0)}s), ${errors} page errors`);

if (argv.includes("--report")) {
  const files = a => fs.existsSync(path.join(OUT, a)) ? fs.readdirSync(path.join(OUT, a)).filter(f => f.endsWith(".png")) : [];
  const names = [...new Set([...files("before"), ...files("after")])].sort();
  const cell = (l, f) => fs.existsSync(path.join(OUT, l, f)) ? `<img loading="lazy" src="${l}/${f}">` : "<em>none</em>";
  const rows = names.map(f => `<section><h3>${f}</h3><div class="p">${cell("before", f)}${cell("after", f)}</div></section>`).join("\n");
  fs.writeFileSync(path.join(OUT, "report.html"), `<!doctype html><meta charset="utf-8"><title>Map pictures: before | after</title><style>body{background:#111;color:#ddd;font:14px sans-serif;margin:12px}.p{display:flex;gap:8px}img{width:50%;image-rendering:auto}h3{margin:14px 0 4px}</style><h1>Before | after (${names.length} pictures)</h1>\n${rows}\n`);
  console.log("map-shots: report at shots/maps/report.html");
}
process.exit(errors ? 1 : 0);
