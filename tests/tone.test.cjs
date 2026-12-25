"use strict";
// ACES tone mapping belongs to the effect chain (js/02b-post.js): on only while the chain exists, per-map exposure from grade.aces.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8");
const NONE = 0, ACES = 4;
const OUTPUT_SHADER = fs.readFileSync(path.join(__dirname, "..", "vendor/three-0.187.0/addons/shaders/OutputShader.js"), "utf8");

// the real script against just enough of Three.js and the game to build and dispose the chain
function load({ hdr = true } = {}) {
  class V { set() { return this; } }
  class Pass { dispose() {} setSize() {} }
  class Composer { constructor() { this.passes = []; this.renderTarget1 = this.renderTarget2 = { dispose() {} }; } addPass(p) { this.passes.push(p); } setPixelRatio() {} setSize() {} render() {} }
  class ShaderPass extends Pass { constructor(s) { super(); this.uniforms = s.uniforms; this.material = { uniforms: { resolution: { value: new V() } } }; } }
  class Bloom extends Pass { constructor() { super(); this.highPassUniforms = { smoothWidth: {} }; } }
  class Output extends Pass { constructor() { super(); this.material = { uniforms: {}, fragmentShader: OUTPUT_SHADER }; } }
  const rd = { toneMapping: NONE, toneMappingExposure: 1, getPixelRatio: () => 1, extensions: { has: () => hdr }, domElement: { style: {} } };
  const ctx = vm.createContext({
    T: { Color: V, Vector2: V, Vector3: V, Matrix3: V, Pass, ShaderPass, RenderPass: Pass, OutputPass: Output, SMAAPass: Pass, UnrealBloomPass: Bloom, EffectComposer: Composer, WebGLRenderTarget: class { texture = {}; }, FXAAShader: { uniforms: {} }, ACESFilmicToneMapping: ACES, NoToneMapping: NONE, LinearFilter: 1, RGBAFormat: 1, HalfFloatType: 1, UnsignedByteType: 2, SRGBColorSpace: "srgb" },
    rd, sc: {}, cam: {}, VM: {}, SOFT: false, S: { opt: {} }, Tune: { n: (k, d) => d }, THEMES: { plain: {}, hot: { grade: { aces: 1.37 } } }, WORLD: { theme: "plain" },
    innerWidth: 800, innerHeight: 600, addEventListener() {}, document: { body: { classList: { add() {}, remove() {} } } }, console,
  });
  vm.runInContext(read("02b-post.js") + "\nthis.Post=Post;", ctx);
  return { Post: ctx.Post, rd, WORLD: ctx.WORLD };
}

test("no tone mapping until the chain is built", () => {
  const { rd, Post } = load();
  assert.equal(rd.toneMapping, NONE);
  Post.set(0);
  assert.equal(rd.toneMapping, NONE);
});

for (const hdr of [true, false]) test(`every post level uses ACES, and level 0 restores the direct-to-screen settings (hdr ${hdr})`, () => {
  const { rd, Post, WORLD } = load({ hdr });
  for (const level of [1, 2, 3, 1]) {
    Post.set(level); Post.render(false);
    assert.equal(rd.toneMapping, ACES, "level " + level);
    assert.ok(rd.toneMappingExposure > 0 && rd.toneMappingExposure < 3, "exposure " + rd.toneMappingExposure);
  }
  WORLD.theme = "hot"; Post.render(false);
  assert.equal(rd.toneMappingExposure, 1.37);
  Post.set(0);
  assert.equal(rd.toneMapping, NONE);
  assert.equal(rd.toneMappingExposure, 1);
});

test("the exposure comes back after Low and after a theme change", () => {
  const { rd, Post, WORLD } = load();
  WORLD.theme = "hot"; Post.set(2); Post.render(false);
  Post.set(0); Post.set(2); Post.render(false);
  assert.equal(rd.toneMappingExposure, 1.37);
  WORLD.theme = "plain"; Post.render(false);
  assert.notEqual(rd.toneMappingExposure, 1.37);
});

test("without an HDR buffer the grade lifts clipped whites back up", () => {
  // the 8-bit buffer stops at 1.0, which ACES maps below white; with HDR, ACES does its own roll-off
  const hi = (hdr, level) => { const { Post } = load({ hdr }); Post.set(level); Post.render(false); return Post.grade.uniforms.uHi.value; };
  assert.equal(hi(true, 2), 1);
  for (const h of [hi(false, 2), hi(true, 1)]) assert.ok(h > 1.02 && h < 1.3, "uHi " + h);
});

test("the shadow offset and the glow colour path land in the vendored output shader", () => {
  // ACES alone crushes shadows and turns bright saturated light white; the chain patches around three's ACES call
  const { Post } = load(); Post.set(2);
  const src = Post.passes.find(p => p.material && p.material.uniforms.uToe).material.fragmentShader;
  assert.match(src, /uniform float uToe;void main/);
  assert.match(src, /x\+=uToe/);
  assert.match(src, /mix\(ACESFilmicToneMapping\(x\)/);
  assert.ok(!src.includes("gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );"), "the plain ACES call is still there");
});

test("only the post chain sets the renderer's tone mapping", () => {
  // a reset in the quality switch would undo the chain's setting when the post level does not change
  assert.doesNotMatch(read("11-main-loop.js"), /rd\.toneMapping(Exposure)?\s*=/);
});
