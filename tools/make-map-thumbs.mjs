#!/usr/bin/env node
// node tools/make-map-thumbs.mjs                 render every map the lobby can show (8 Monster Rush levels, 8 outdoor maps) at Ultra and save assets/maps/<id>.webp
// node tools/make-map-thumbs.mjs --only lv-hollow,meadow   render just those
// node tools/make-map-thumbs.mjs --only ruin --cam "cam.position.set(..);cam.lookAt(..)"   try a camera (then copy it into BANNER)
// node tools/make-map-thumbs.mjs --plain                  the game's own sky and light, no daytime pull (DAY below)
// node tools/make-map-thumbs.mjs --sheet out.png           also write a contact sheet of what was rendered (for looking at them all at once)
// Each picture is one fixed banner camera (BANNER below) over a world built from a fixed seed, so a rerun gives the same scene from the same place. The pixels still differ
// by a grey level or two from run to run (the GPU's own noise: mean difference 0.6 to 2.4 of 255, no visible change), so the files are not byte for byte the same; commit them only when the look changes.
// The page is 1720x400 (4.3:1; the banner box is 3.7:1 on a phone and 5.2:1 on a wide card and shows the picture with object-fit cover), drawn down to 800x186 and written as WebP at the
// highest quality that keeps the file under TARGET bytes. The lobby shows them in the banner of the mode card (js/10-ui-pages.js mapPic, css/ui-v6.css .mc-pic).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openGame, freezeLoop, ROOT } from "./lib/browser.mjs";
import { MAPS, renderView } from "./lib/scene.mjs";

const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf("--" + k); return i < 0 ? null : argv[i + 1]; };
const W = 800, H = 186, VIEW_W = 1720, VIEW_H = 400, TARGET = 25000, TIER = 0, SEED = 777;
const OUT = path.join(ROOT, "assets", "maps");

// asset id -> MAPS entry ("lv:hollow" is the level, "meadow" the outdoor map); a level's file is lv-<id>
export const ids = [...MAPS.levels, ...MAPS.outdoor].map(m => ({ id: m.replace(":", "-"), map: m }));

// banner cameras (fov is what suits a 3.3:1 frame; x0.86 gives the same sideways view at 4.3:1): from the edge of the map, a little above head height, looking in at the landmark with the sky above. cam is the game's THREE camera
const cam = (px, py, pz, tx, ty, tz, fov = 42) => `cam.fov=${+(fov * 0.86).toFixed(1)};cam.position.set(${px},${py},${pz});cam.lookAt(${tx},${ty},${tz});`;
const DEFAULT = cam(30, 7, 30, -2, 2.6, -4);
// what is still dark after the daytime pull is lifted when the picture is drawn down (canvas brightness), because the banner puts a dark scrim over its lower half.
// DAY: how far each theme's sky and light are pulled toward a warm daytime look (0 = the game's own, 1 = full day) before the world is built, as the approved mock shows the banner:
// bright, warm, hazy. The geometry, props, ground and palette of the map are the game's own; only the sky, fog, ambient and sun colours, the sun's height and the night/stars switch change.
// The maps that are already daylight (or whose whole identity is the dark: corrupt, forge, spire, neon) get a smaller pull.
const DAY = { "lv-hollow": 1, "lv-dunes": 0.25, "lv-corrupt": 0.55, "lv-spire": 0.5, "lv-frost": 0.2, "lv-swamp": 0.6, "lv-forge": 0.5, "lv-temple": 0.3, sunset: 0.35, neon: 0.5, desert: 0.2, autumn: 0.3, toxic: 0.5 };
const dayCode = (themeKey, m) => `{const th=THEMES[${JSON.stringify(themeKey)}],m=${m},lc=(a,b)=>new T.Color(a).lerp(new T.Color(b),m).getHex(),ln=(a,b)=>a+(b-a)*m;
th.sky=th.sky.map((c,i)=>lc(c,[0x5a96e6,0xa8cdf0,0xffe2b8][i]));th.fog=[lc(th.fog[0],0xeadcc0),th.fog[1],th.fog[2]*(1+.4*m)];
th.hemi=[lc(th.hemi[0],0xfff0dc),lc(th.hemi[1],0xa89a6c),th.hemi[2]+.3*m];
th.sun=Object.assign({},th.sun,{c:lc(th.sun.c,0xffe0a8),i:th.sun.i+.25*m,d:th.sun.d.map((v,i)=>ln(v,[.5,.75,.35][i]))});
th.night=(th.night||0)*(1-m);th.stars=(th.stars||0)*(1-m);}`;
const LIFT = { "lv-hollow": 1.3, "lv-swamp": 1.1, "lv-corrupt": 1.2, "lv-spire": 1.1, ruin: 1.35 };
// the rest use DEFAULT; these are moved so the landmark (the shrine, the portal ring, the village roofs) is in the picture and nothing close up blocks the sky
export const BANNER = {
  "lv-hollow": cam(30, 10, 24, -2, 0.8, -4, 44),
  "lv-corrupt": cam(-34, 11, 6, 4, 1.5, -2, 44),
  "lv-temple": cam(0, 6, 36, 0, 3.6, -6, 40),
  ruin: cam(24, 5, 34, -6, 1.2, -12, 50), // an indoor hall: from inside, with the pillars and lamps, not from above the roof
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = opt("only") ? opt("only").split(",") : null;
  const list = ids.filter(m => !only || only.includes(m.id));
  if (only) for (const o of only) if (!ids.some(m => m.id === o)) { console.error(`unknown id ${o}; known: ${ids.map(m => m.id).join(", ")}`); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  const g = await openGame({ tier: TIER, width: VIEW_W, height: VIEW_H });
  await freezeLoop(g.page);
  const done = [];
  let total = 0;
  // --cam "cam.fov=..;..." tries a camera without editing the table; several cameras separated by || go into the sheet only (no files written), to compare angles
  const tries = opt("cam") ? opt("cam").split("||") : null, trying = tries && tries.length > 1;
  const jobs = trying ? tries.map((code, i) => ({ ...list[0], id: list[0].id + "#" + (i + 1), code })) : list.map(m => ({ ...m, code: opt("cam") || BANNER[m.id] || DEFAULT }));
  for (const m of jobs) {
    const code = m.code;
    const day = !argv.includes("--plain") && DAY[m.id.replace(/#.*/, "")];
    const r = await renderView(g.page, { map: m.map, view: "banner", tier: TIER, seed: SEED, code, pre: day ? dayCode(m.map.startsWith("lv:") ? "lv_" + m.map.slice(3) : m.map, day) : "" });
    const out = await g.page.evaluate(async ({ src, W, H, TARGET, lift }) => {
      const img = await new Promise(k => { const i = new Image(); i.onload = () => k(i); i.src = src; });
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; if (lift !== 1) x.filter = `brightness(${lift}) contrast(1.05)`; x.drawImage(img, 0, 0, W, H);
      const enc = q => new Promise(k => c.toBlob(k, "image/webp", q));
      let q = 0.9, b = await enc(q);
      while (b.size > TARGET && q > 0.3) { q = Math.round((q - 0.04) * 100) / 100; b = await enc(q); }
      const buf = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { b64: btoa(s), q, size: buf.length };
    }, { src: r.png, W, H, TARGET, lift: LIFT[m.id.replace(/#.*/, "")] || 1 });
    if (!trying) fs.writeFileSync(path.join(OUT, m.id + ".webp"), Buffer.from(out.b64, "base64"));
    done.push({ ...m, b64: out.b64 }); total += out.size;
    console.log(`${m.id.padEnd(12)} ${(out.size / 1024).toFixed(1)} KB (quality ${out.q})`);
  }
  if (opt("sheet")) {
    const png = await g.page.evaluate(async ({ items, W, H }) => {
      const cols = 4, c = document.createElement("canvas"); c.width = cols * W / 2; c.height = Math.ceil(items.length / cols) * H / 2;
      const x = c.getContext("2d");
      for (const [i, it] of items.entries()) {
        const img = await new Promise(k => { const m = new Image(); m.onload = () => k(m); m.src = "data:image/webp;base64," + it.b64; });
        x.drawImage(img, (i % cols) * W / 2, Math.floor(i / cols) * H / 2, W / 2, H / 2);
        x.fillStyle = "#fff"; x.font = "12px sans-serif"; x.fillText(it.id, (i % cols) * W / 2 + 4, Math.floor(i / cols) * H / 2 + 14);
      }
      return c.toDataURL("image/png");
    }, { items: done.map(d => ({ id: d.id, b64: d.b64 })), W, H });
    fs.writeFileSync(path.resolve(opt("sheet")), Buffer.from(png.split(",")[1], "base64"));
  }
  const errs = g.errors.filter(e => !/favicon/.test(e));
  await g.close();
  console.log(`${jobs.length} pictures, ${(total / 1024).toFixed(0)} KB in total${only ? "" : total > 450 * 1024 ? "  OVER the 450 KB budget" : ""}`);
  for (const e of errs) console.log("ERROR " + e);
  process.exit(errs.length || (!only && total > 450 * 1024) ? 1 : 0);
}
