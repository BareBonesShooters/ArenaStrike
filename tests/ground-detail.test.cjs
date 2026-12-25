"use strict";
// Ground detail (js/03-world.js): a tileable height field per kind of ground, its two textures, and the switch that follows the quality level.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "03-world.js"), "utf8");
const block = src.slice(src.indexOf("// <ground-detail>"), src.indexOf("// </ground-detail>"));
const KINDS = ["sand", "snow", "stone", "basalt", "soil"];

// the real block against just enough of Three.js; any use of a random stream throws
function load() {
  const boom = () => { throw new Error("ground detail must not take random numbers"); };
  class DataTexture { constructor(data, w, h) { this.image = { data, width: w, height: h }; this.repeat = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } }; } }
  const ctx = vm.createContext({ T: { DataTexture }, rd: { capabilities: { getMaxAnisotropy: () => 16 } }, SOFT: false, S: { gfx: 0 }, WORLD: {}, mkRng: boom, rnd: boom });
  vm.runInContext("Math.random=()=>{throw new Error('Math.random')};" + block + "\nthis.api={GKIND,groundKind,groundHeight,groundDetail,groundFx,groundLook,groundRelease};", ctx);
  return { ...ctx.api, S: ctx.S, WORLD: ctx.WORLD };
}

test("the block is marked", () => assert.ok(block.length > 100));

test("the height field is the same every time", () => {
  const a = load(), b = load();
  for (const k of KINDS) {
    for (let i = 0; i < 40; i++) { const u = i * .0837 % 1, v = i * .1931 % 1; assert.equal(a.groundHeight(k, u, v), b.groundHeight(k, u, v), k); }
    assert.deepEqual(Array.from(a.groundDetail(k).map.image.data), Array.from(b.groundDetail(k).map.image.data), k);
  }
});

test("the height field tiles: opposite edges are the same sample", () => {
  const { groundHeight } = load();
  for (const k of KINDS) for (let i = 0; i <= 32; i++) {
    const t = i / 32 + .003;
    assert.ok(Math.abs(groundHeight(k, 0, t) - groundHeight(k, 1, t)) < 1e-9, `${k} u edge at ${t}`);
    assert.ok(Math.abs(groundHeight(k, t, 0) - groundHeight(k, t, 1)) < 1e-9, `${k} v edge at ${t}`);
    assert.ok(Math.abs(groundHeight(k, t, .5) - groundHeight(k, t - 1, -.5)) < 1e-9, `${k} period at ${t}`);
  }
});

test("textures are 256 square, repeat, hold no colour, are cached, and leave mean brightness alone", () => {
  const { groundDetail } = load();
  for (const k of KINDS) {
    const d = groundDetail(k);
    assert.equal(groundDetail(k), d, "cached per kind");
    for (const t of [d.map, d.normalMap]) { assert.equal(t.image.width, 256); assert.equal(t.image.height, 256); assert.equal(t.generateMipmaps, true); assert.equal(t.needsUpdate, true); }
    const m = d.map.image.data, n = d.normalMap.image.data;
    let sum = 0, z = 0; for (let i = 0; i < m.length; i += 4) { sum += m[i]; z += n[i + 2]; }
    assert.ok(Math.abs(sum / 65536 - 128) < 2, `${k} multiplier mean ${sum / 65536}`);
    assert.ok(z / 65536 > 235, `${k} normals stay close to up (${z / 65536})`);
  }
});

test("each map gets the right ground, and the neon grid none", () => {
  const { groundKind } = load();
  const want = { desert: "sand", lv_dunes: "sand", frost: "snow", lv_frost: "snow", ruin: "stone", lv_forge: "basalt", meadow: "soil", lv_swamp: "soil", neon: null };
  for (const [k, v] of Object.entries(want)) assert.equal(groundKind(k), v, k);
});

test("the switch follows the quality level, also back and forth, and leaves Low and Potato as they were", () => {
  const { groundFx, groundLook, groundDetail, S, WORLD } = load();
  const mat = { userData: {}, normalMap: null, needsUpdate: false, normalScale: { set(x, y) { this.x = x; this.y = y; } }, onBeforeCompile() {}, customProgramCacheKey: () => "fxg" };
  WORLD.ground = mat;
  groundFx(mat, "sand", 80);
  const compile = () => {
    const sh = { uniforms: {}, fragmentShader: "#include <map_fragment>" };
    mat.onBeforeCompile(sh);
    return sh;
  };
  const at = gfx => { S.gfx = gfx; groundLook(); return compile(); };
  for (const gfx of [0, 4, 1, 3, 2, 0]) {
    const sh = at(gfx), detail = gfx <= 2, normal = gfx <= 1;
    assert.equal(sh.fragmentShader !== "#include <map_fragment>", detail, "shader at " + gfx);
    assert.equal(mat.customProgramCacheKey() !== "fxg", detail, "program key at " + gfx);
    assert.equal(mat.normalMap, normal ? groundDetail("sand").normalMap : null, "normal map at " + gfx);
    // three keeps the uniforms of the last compile when it returns to an earlier program, so every variant must carry them
    assert.equal(Object.keys(sh.uniforms).length, 3, "uniforms at " + gfx);
    if (normal) { assert.ok(mat.normalMap.repeat.x > 5, "the normal map repeats across the ground"); assert.equal(mat.normalScale.x, .4); }
  }
  mat.needsUpdate = false; groundLook(); assert.equal(mat.needsUpdate, false, "no recompile without a change");
});

test("a map with no detail is left untouched", () => {
  const { groundFx, groundLook, WORLD } = load();
  const hook = () => {}, mat = { userData: {}, normalMap: null, onBeforeCompile: hook };
  WORLD.ground = mat; groundFx(mat, null, 80); groundLook();
  assert.equal(mat.onBeforeCompile, hook);
  assert.equal(mat.normalMap, null);
});

test("leaving a world frees the GPU copies of every kind, and the generated textures stay cached", () => {
  const { groundDetail, groundRelease } = load();
  const made = ["soil", "sand"].map(k => ({ k, d: groundDetail(k), n: 0 }));
  for (const m of made) for (const t of [m.d.map, m.d.normalMap]) t.dispose = () => m.n++;
  groundRelease();
  for (const m of made) { assert.equal(m.n, 2, m.k); assert.equal(groundDetail(m.k), m.d, "no rebuild: " + m.k); }
  assert.match(src, /function disposeWorld\(\)\{\s*groundRelease\(\);/, "disposeWorld releases them");
});
