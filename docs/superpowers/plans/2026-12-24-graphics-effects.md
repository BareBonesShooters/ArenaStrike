# Graphics effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps are tracked in the SDD ledger.

**Goal:** Add ACES tone mapping, ground noise and normals, foliage/flag backlight and a bog sheen.
**Architecture:** Small additions to the existing materials and post chain; no new dependency, no new render pass, no extra scene draw.
**Tech Stack:** classic global scripts js/*.js, Three.js r187 as global T, node --test, Playwright probes in tools/.
**Spec:** docs/superpowers/specs/2026-12-24-graphics-effects-design.md

## Global Constraints
- Quality index S.gfx: 0 Ultra, 1 High, 2 Medium, 3 Low, 4 Potato. Post level (js/02b-post.js): Medium 1, High 2, Ultra 3, Low/Potato 0.
- Low and Potato: identical pixels, draw calls and triangles to before.
- Never take extra numbers from the shared world `rng` in buildWorld: it drives collision and online seed matching. Use a separate seeded generator.
- `npm run perf` must pass without --approve (draw calls and triangles within +10%).
- No console.log in js/, no outside hosts, no new dependency. New js/*.js files are avoided: edit existing ones.
- Animation stops under reduced motion (`U.motion` / `reducedMotion.matches`, as the nearby code does).
- `npm run check` passes before every commit. Commit message ends with: Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
- After code changes run `graphify update .` if graphify is on PATH. Never push.

## Review Focus
- Switching quality mid-match (Ultra to Low and back): tone mapping and exposure must reset, no washed-out direct-to-screen frame.
- A device without HDR buffers (canHDR false) and Medium: whites must not turn grey.
- Same seed on two quality levels still gives identical boxes and spawns.
- Night and neon maps must not get darker or lose their glow.
- World rebuilds (lobby backdrop, map changes) must not leak textures or materials.

---

### Task 1: ACES filmic tone mapping with per-map exposure

**Files:** Modify `js/02b-post.js`. Create `tools/probe-tone.mjs`. Test `tests/tone.test.cjs`.
**Interfaces:** Produces `tools/probe-tone.mjs` (`node tools/probe-tone.mjs` exits 1 on a brightness miss); themes may set `grade.aces` (exposure number).

- [ ] Step 1: Before changing anything, write the probe: using openGame and renderView (tools/lib), render the `eye` view of every map in MAPS (tools/lib/scene.mjs) plus frost and desert on tiers 0 and 2, save PNGs to docs/graphics/before/ and record each mean luminance into docs/graphics/tone-before.json.
- [ ] Step 2: Failing test in tests/tone.test.cjs: js/02b-post.js sets ACESFilmicToneMapping only when the chain is built, and `dispose` restores NoToneMapping and exposure 1.
- [ ] Step 3: Implement: rd.toneMapping = T.ACESFilmicToneMapping when the chain exists (OutputPass applies it), restored on dispose/level 0; `look()` sets rd.toneMappingExposure from `g.aces` with a shared default; turn the grade's highlight shoulder off when ACES is on (no divide by zero in `shoulder`).
- [ ] Step 4: Tune exposure until every map's mean luminance is within 10% of tone-before.json on tiers 0 and 2; save after PNGs to docs/graphics/after/; look at them and fix grey whites or crushed darks.
- [ ] Step 5: Run `npm run check`, `npm run perf`, commit code, probe, test and tone-before.json (not the PNGs).

### Task 2: Ground noise detail and ground normal map

**Files:** Modify `js/03-world.js` (beside `grassDetail` and the ground material). Test `tests/ground-detail.test.cjs`.
**Interfaces:** Produces `groundDetail(kind)` returning `{map, normalMap}` cached per kind (like `GDET`), textures 256x256, RepeatWrapping, NoColorSpace.

- [ ] Step 1: Failing tests: the height function is deterministic for a kind, tiles seamlessly (edge samples match), and takes no value from the world rng.
- [ ] Step 2: Implement tileable value noise per ground kind (sand ripples, snow grain, stone/concrete speckle, basalt); multiply detail on Medium and up for maps that do not already use grass detail; add the normal map (normalScale small, about 0.4) on High and Ultra only. Neon grid stays clean. Disposing the world must not dispose the cached textures, and must not leak per-build clones.
- [ ] Step 3: Pictures on tiers 0, 1, 2 of at least frost, desert, forge and ruin; look for visible tiling at eye and overview views and fix it.
- [ ] Step 4: `npm run check`, `npm run perf`, commit.

### Task 3: Backlight on foliage and flags, waving gate flags, bog sheen

**Files:** Modify `js/02b-post.js` (helper beside `rim`), `js/03b-terrain.js` (grass), `js/03d-mapfx.js` (vines, liquid), `js/03a-art-direction.js` (gate flags, around the "Two-tone gate caps and flags" comment), `js/06h-lv-swamp.js`. Test `tests/mapfx.test.cjs`.
**Interfaces:** Produces `Post.backlight(material, strength)` (chains any earlier onBeforeCompile and customProgramCacheKey, like `rim`); `MapFx.liquid` option `sheen` (0..1, default 0).

- [ ] Step 1: Failing tests: backlight keeps a previous onBeforeCompile and gives a distinct program cache key; liquid without `sheen` builds the same shader source as before.
- [ ] Step 2: Implement the backlight term (view direction against Sky.u.sunDir, tinted by Sky.u.sunCol and the surface colour) on grass, vines and flags, Medium and up.
- [ ] Step 3: Replace each gate flag box with a segmented cloth that waves (pole edge fixed, still under reduced motion), visual only, same place and colours; Low/Potato keep the box.
- [ ] Step 4: Bog sheen (Fresnel toward the sky colour plus a small sun glint) on the swamp liquid only; lava unchanged.
- [ ] Step 5: Pictures looking into the sun and away, `npm run check`, `npm run perf`, commit.

### Task 4: Gates, pictures and results note

**Files:** Modify `tools/finish.mjs` (run probe-tone after probe-maps). Create `docs/graphics/README.md`.

- [ ] Step 1: Wire probe-tone into finish; run `npm run finish` once; fix real failures (say which were load flakes).
- [ ] Step 2: Confirm Low and Potato draw calls and triangles equal the baseline exactly.
- [ ] Step 3: README: what was added per quality level, what was skipped and why, perf before/after numbers, what was not checked (real phones, Safari/Firefox). Commit.
