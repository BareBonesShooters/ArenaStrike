#!/usr/bin/env node
// Brightness and glow check for colour changes (tone mapping, exposure, grade): renders the eye view of every map on Ultra and Medium,
// and of the two glow maps on High too.
//   node tools/probe-tone.mjs            pictures to docs/graphics/after/, exits 1 if a map's mean luminance is more than 10% off the baseline,
//                                        or a glow sample has lost saturation (a mean cannot see neon turning white)
//   node tools/probe-tone.mjs --before   pictures to docs/graphics/before/, nothing compared; the baseline is left alone
//   node tools/probe-tone.mjs --before --new-baseline   the same, and overwrites the committed baseline docs/graphics/tone-before.json
// The pictures are for looking at and are not committed; the baseline is.
import fs from "node:fs";
import path from "node:path";
import { ROOT, openGame, freezeLoop } from "./lib/browser.mjs";
import { MAPS, TIER_NAMES, renderView } from "./lib/scene.mjs";

const TOLERANCE = 0.1;
// a 5x5 patch on a light source, at [x, y] fractions of the picture; the props differ by tier, so each tier has its own spot
const GLOWS = {
  "neon@ultra": [.93, .52], "neon@high": [.93, .56], "neon@medium": [.93, .52], // cyan edge strips
  "lv:swamp@ultra": [.35, .74], "lv:swamp@high": [.412, .544], "lv:swamp@medium": [.81, .7], // barrel cap, glow ball, toxic pool
};
const GLOW_DROP = 0.08; // most saturation, 0..1, a sample may lose
const before = process.argv.includes("--before"), newBaseline = process.argv.includes("--new-baseline");
if (newBaseline && !before) { console.error("tone: --new-baseline needs --before"); process.exit(2); }
const dir = path.join(ROOT, "docs/graphics", before ? "before" : "after");
const baseFile = path.join(ROOT, "docs/graphics/tone-before.json");
const base = before ? {} : JSON.parse(fs.readFileSync(baseFile, "utf8"));
const maps = [...MAPS.outdoor, ...MAPS.levels];
const got = {}, misses = [];
fs.mkdirSync(dir, { recursive: true });

// Ultra (HDR buffer), High (HDR, the glow maps only) and Medium (8-bit buffer); a fresh page each, so every world is built at its own tier
for (const [tier, list] of [[0, maps], [1, ["neon", "lv:swamp"]], [2, maps]]) {
  const game = await openGame({ tier });
  try {
    await freezeLoop(game.page);
    for (const map of list) {
      const key = `${map}@${TIER_NAMES[tier]}`;
      const { png } = await renderView(game.page, { map, view: "eye", tier });
      // mean Rec. 601 luma of the sRGB picture, 0..255; p05 and p99 are printed to spot crushed darks and grey whites
      const l = await game.page.evaluate(async ({ url, at: spot }) => {
        const img = new Image(); img.src = url; await img.decode();
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
        const x = c.getContext("2d"); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, hist = new Array(256).fill(0);
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) { const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; sum += y; hist[Math.round(y)]++; }
        const n = d.length / 4, at = q => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= q * n) return v; } return 255; };
        let glow = null;
        if (spot) {
          const p = x.getImageData(Math.round(spot[0] * c.width) - 2, Math.round(spot[1] * c.height) - 2, 5, 5).data, rgb = [0, 0, 0];
          for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) rgb[k] += p[i + k] / 25;
          glow = { rgb: rgb.map(Math.round), sat: (Math.max(...rgb) - Math.min(...rgb)) / Math.max(1, ...rgb) };
        }
        return { mean: sum / n, p05: at(.05), p99: at(.99), glow };
      }, { url: png, at: GLOWS[key] });
      fs.writeFileSync(path.join(dir, key.replace(":", "-") + ".png"), Buffer.from(png.split(",")[1], "base64"));
      got[key] = Math.round(l.mean * 100) / 100;
      let line = `${key.padEnd(20)} mean ${l.mean.toFixed(1).padStart(6)}  p05 ${String(l.p05).padStart(3)}  p99 ${String(l.p99).padStart(3)}`;
      if (!before) {
        const was = base[key], off = was ? l.mean / was - 1 : NaN;
        line += `  baseline ${was?.toFixed(1)}  ${(off * 100).toFixed(1)}%`;
        if (!(Math.abs(off) <= TOLERANCE)) { line += "  MISS"; misses.push(key); }
      }
      console.log(line);
      if (l.glow) {
        const sat = Math.round(l.glow.sat * 100) / 100, was = base["glow " + key];
        got["glow " + key] = sat;
        let g = `${("glow " + key).padEnd(20)} rgb ${l.glow.rgb.join(",").padEnd(12)} saturation ${sat.toFixed(2)}`;
        if (!before) {
          g += `  baseline ${was?.toFixed(2)}`;
          if (!(sat >= was - GLOW_DROP)) { g += "  MISS"; misses.push("glow " + key); }
        }
        console.log(g);
      }
    }
    if (game.errors.length) { console.log(game.errors.join("\n")); misses.push("page errors at " + TIER_NAMES[tier]); }
  } finally { await game.close(); }
}
if (newBaseline) fs.writeFileSync(baseFile, JSON.stringify(got, null, 1) + "\n");
console.log(misses.length ? `tone: ${misses.length} failed: ${misses.join(", ")}` : newBaseline ? "tone: baseline written" : before ? "tone: pictures taken, baseline not touched (add --new-baseline to overwrite it)" : "tone: brightness within 10%, glow colour kept");
process.exit(misses.length ? 1 : 0);
