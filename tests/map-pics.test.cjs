"use strict";
// The picture in the lobby mode card banner: mapPic(mode, level) in js/10-ui-pages.js names a file under assets/maps (made by tools/make-map-thumbs.mjs).
// Every lobby mode and every Monster Rush level must name a file that exists, the pictures stay small, and none of them is part of the boot (no preload link, no mention in index.html).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const ui = read("js/10-ui-pages.js");
const LV_ORDER = JSON.parse(read("js/06g-levels.js").match(/^const LV_ORDER=(\[.*?\]);/m)[1]);
const MPIC = ui.match(/^const MPIC=\{.*\};?$/m), MAPPIC = ui.match(/^function mapPic\(.*\)\{.*\}$/m);
assert.ok(MPIC && MAPPIC, "MPIC and mapPic are one-line declarations in js/10-ui-pages.js");
const ctx = { LV_ORDER, out: null }; vm.createContext(ctx);
vm.runInContext(MPIC[0] + "\n" + MAPPIC[0] + "\nout={MPIC,mapPic}", ctx);
const { MPIC: table, mapPic } = ctx.out;
// every mode the lobby lists: the MD table in js/01-core.js plus the rows js/10-ui-pages.js splices into it
const MODES = [...read("js/01-core.js").match(/^const MD=\[.*$/m)[0].matchAll(/\["([a-z_0-9]+)","[^"]+","/g), ...ui.match(/MD\.splice\([\s\S]*?\]\);/)[0].matchAll(/\["([a-z_0-9]+)","[^"]+","/g)].map(m => m[1]);
const files = fs.readdirSync(path.join(ROOT, "assets", "maps")).sort();
const exists = id => fs.existsSync(path.join(ROOT, "assets", "maps", id + ".webp"));

test("the lobby lists the eleven modes", () => { assert.equal(MODES.length, 11, MODES.join()); });
test("every lobby mode maps to a picture that exists", () => {
  for (const m of MODES) for (const i of [0, 3, 7]) { const id = mapPic(m, i); assert.match(id, /^[a-z-]+$/, m); assert.ok(exists(id), `${m} -> ${id}.webp`); }
});
test("Monster Rush and Co-op follow the level arrows: level n shows lv-<level id>, and the arrows wrap both ways", () => {
  for (const m of ["waves", "coop"]) {
    LV_ORDER.forEach((lv, i) => { assert.equal(mapPic(m, i), "lv-" + lv); assert.ok(exists("lv-" + lv), lv); });
    assert.equal(mapPic(m, -1), "lv-" + LV_ORDER[LV_ORDER.length - 1]); assert.equal(mapPic(m, LV_ORDER.length), "lv-" + LV_ORDER[0]);
  }
  assert.equal(new Set(LV_ORDER.map(lv => mapPic("waves", LV_ORDER.indexOf(lv)))).size, LV_ORDER.length, "eight levels, eight different pictures");
});
test("the other modes show one picture whatever the level arrows say, and an unknown mode falls back to an existing file", () => {
  for (const m of MODES.filter(m => m !== "waves" && m !== "coop")) { assert.ok(table[m], m + " has its own entry"); assert.equal(mapPic(m, 0), mapPic(m, 5)); }
  assert.ok(exists(mapPic("some_future_mode", 0)));
});
test("assets/maps holds the 8 levels and the 8 outdoor maps, each under 40 KB, 450 KB in all", async () => {
  const { MAPS } = await import(require("node:url").pathToFileURL(path.join(ROOT, "tools/lib/scene.mjs")).href);
  const want = [...MAPS.levels, ...MAPS.outdoor].map(m => m.replace(":", "-") + ".webp").sort();
  assert.deepEqual(files, want);
  let total = 0;
  for (const f of files) { const b = fs.readFileSync(path.join(ROOT, "assets", "maps", f)); total += b.length; assert.ok(b.length < 40 * 1024, f + " " + b.length); assert.equal(b.subarray(0, 4).toString(), "RIFF"); assert.equal(b.subarray(8, 12).toString(), "WEBP"); }
  assert.ok(total < 450 * 1024, "total " + total);
});
test("the pictures are not part of the boot: index.html names none and does not preload them", () => {
  const html = read("index.html");
  assert.ok(!/assets\/maps/.test(html), "no link, preload or src names assets/maps");
  assert.equal((html.match(/<img class="mc-pic"/g) || []).length, 3, "three layers");
  assert.match(html, /<img class="mc-pic" id="mcpa" alt="" loading="lazy" decoding="async"/);
  assert.ok(!/<img class="mc-pic"[^>]* src=/.test(html), "the banner imgs have no src until the lobby sets one");
});
