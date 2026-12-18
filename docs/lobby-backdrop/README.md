# Lobby backdrop: build facts

Measured and traced for Task 1 of the lobby backdrop plan (`docs/superpowers/plans/2026-12-17-lobby-backdrop.md`). Nothing in the game changed. The numbers come from `node tools/probe-build-time.mjs` and are stored in `docs/lobby-backdrop/build-times.json`.

## How a level builds a lobby world

A Monster Rush level is an ordinary `buildWorld` call with two extra options. The lobby can do the same thing a match does.

1. **Key and options.** `LV.reg(d)` (js/06g-levels.js) puts the level's theme into `THEMES["lv_" + id]` when the level script loads (js/06h-lv-<id>.js), and the level itself into `LV_REG[id]`. So the lobby calls `buildWorld("lv_<id>", seed, {waves:true, level:"<id>"})`, the same call `newRound` and `stageChange` (js/06-game-modes.js) and `tools/lib/scene.mjs` make. A picture id maps to the key by `lv-hollow` -> `lv_hollow`; an outdoor id (`meadow`, `ruin`, ...) is its own key with `{}`.
2. **Shared prologue (js/03-world.js `buildWorld`).** `disposeWorld()` first (removes the old group, disposes geometry, materials and maps, calls `MapFx.clear()`, empties `WORLD.lights`, `dust`, `flames`, `zone`, `course`, `lvAnim`, `halos`, `spawns` and sets `boxes=[]`). Then the theme is applied: `sc.background` and `sc.fog`, `hemi`, `sun`, `Sky.set(th)`, `Light.world(th)`.
3. **`arenaPack`.** With `opt.waves` set, and unless the level has `pack:-1`, `arenaPack(LVD.pack ?? ((seed>>>0)>>3)%4, LVD)` lays the shared multi-level arena (decks, stairs, bridges, bunkers, lanes) and fills `boxes` through `reg`. The deck dressing (planks, courses, rivets, snow caps, icicles, cracks) is only added when `S.gfx<=2` (Medium and up); colours are free on every tier.
4. **`LVD.props(c)`.** When the level exists in `LV_REG`, the level builds all of its own scenery through a context object `c` (`blk`, `reg`, `P`, `glow`, `solid`, `grp`, `rng`, `crng`, `place`, `pc`, `fx: MapFx`, `light`, `halo`, `add`, `anim`, ...). The plain-map scenery branch (plaza, towers, houses, trees) is skipped for levels. `props` is wrapped in `try/catch` (`console.warn("level props", ...)`), so a throwing level still returns a world.
5. **Light caps.** `c.light(...)` makes at most 4 point lights (`nl>=4` returns null), plus up to 4 more "extra" lights only when `LOD.post>=2` (High and Ultra); it returns null when `SOFT`. Measured at Medium: forge 3 lights, temple 1, spire 0.
6. **Effects.** Levels create their weather and liquids through `c.fx` (`MapFx.weather`, `liquid`, `bubbles`, ...), each gated by `MapFx.tierOk`. Measured at Medium: forge `liquid, embers`; spire `rain, lightning`; temple `vines`. The effects live in `MapFx`'s `live` list, which `disposeWorld()` clears on the next build, so they never leak between builds (checked below).
7. **Epilogue.** The group is added to `sc`, then `WORLD.theme=key`, `WORLD.seed=seed`, and `Echo.set(opt.level ? "lv_"+opt.level : key)` runs on every build (it only retunes the audio echo; it is a no-op until the Howler graph exists, but `Echo.key` always changes). The globals `boxes` (a new array) and `WORLD.group` are replaced, `bakeGround` paints the ground texture (with the baked shadows when there is no shadow map, Low and Potato), spawn points are sampled, `YardArt.world` runs, and the last line is `Warm.kick()`.
8. **`Warm.kick()`** (js/11-main-loop.js). Starts `rd.compileAsync` for the scene and the viewmodel scene, sets `busy`, and bumps `Warm.gen`. `busy` clears when the compile promises settle, or after `warm.maxMs` (1500 ms default). `loop()` returns without drawing while `Warm.busy`. `Warm.gen` counts builds (the shadow cadence redraws the shadow map on the first frame of a new world).

Confirmed with one evaluate (Medium, 4x CPU throttle, loop frozen): `buildWorld("lv_forge", 918273, {waves:true, level:"forge"})` gives `WORLD.theme==="lv_forge"`, `MapFx.active()` = `[liquid, embers]`, 96 boxes, `Echo.key==="lv_forge"`. Then `buildWorld("meadow", 918273, {})` gives `WORLD.theme==="meadow"`, `MapFx.active()` = `[]`, 241 boxes, a new `boxes` array and a new `WORLD.group`, `Echo.key==="meadow"`, no page error. A chain forge, meadow, spire, temple also ran with no page error and the right effect list each time (spire `rain, lightning`, temple `vines`).

## Build times

Profile: `openGame({tier:2, throttle:4})` (Medium, CPU slowed 4x). Per map one discarded warm-up build, then 5 builds, median. A check at throttle 1 and 4 on Meadow gave 31 ms and 123 ms, so the throttle is in effect. `ms` is the `buildWorld` call; `warmMs` is the time from the end of the call until `Warm.busy` is false (polled every 10 ms, capped at 3 s).

| Picture id | ms | warmMs |
|---|---:|---:|
| meadow | 129.5 | 13 |
| sunset | 112.1 | 13 |
| frost | 114.1 | 29 |
| neon | 84.0 | 19 |
| desert | 97.6 | 12 |
| autumn | 114.2 | 12 |
| toxic | 91.5 | 13 |
| ruin | 33.3 | 12 |
| lv-hollow | 39.1 | 12 |
| lv-dunes | 36.4 | 12 |
| lv-corrupt | 30.9 | 12 |
| lv-spire | 30.0 | 11 |
| lv-frost | 41.2 | 13 |
| lv-swamp | 54.3 | 17 |
| lv-forge | 39.2 | 12 |
| lv-temple | 34.2 | 12 |

- Slowest three: Meadow 129.5 ms, Autumn 114.2 ms, Frost 114.1 ms (Sunset 112.1 is within noise of the last two). Outdoor maps cost 2.5 to 4 times a level (terrain, scatter, grass); levels are 30 to 54 ms.
- Rule: a map above 250 ms is picture-only on every tier. **Picture-only list: none.** The slowest map is about half the limit, so `slow` is `[]` in `build-times.json` and Task 2 sets `BackdropPlan.SLOW = []`.
- Ultra (tier 0, 4x throttle), for information: Meadow 161 ms, Sunset 132, Frost 134, Autumn 125, Neon 96, Desert 102, Toxic 99, levels 28 to 49 ms, Ruin 34 ms. Also under 250 ms.
- Run to run the spread on one map is about +-10% (Frost ran 93 to 145 ms), which is why the number is a median of 5. Nothing is near enough to the limit for the noise to change the list.
- `warmMs` is small here because headless Chromium resolves `compileAsync` fast and the programs are cached after the discarded warm-up build. It says nothing about a first visit on a real GPU, where the first compile of a theme can take much longer. The in-game cap is 1500 ms (`warm.maxMs`), and Task 4 must wait for `Warm.busy` to be false (plus two drawn frames) before the picture fades out.
- Quirk of the shared harness: `openGame({tier})` writes `gfx` into the save before the game's own save migration runs (`S.gv!==2` adds one), so `S.gfx` comes up shifted (tier 2 opens as 4, tier 0 as 2). The probe calls `Q.set(tier)` after opening, like `renderView` in `tools/lib/scene.mjs`, and fails if `S.gfx` is not the tier.

## What the code contradicts in the spec

Findings that shape the later tasks:

- **Request count.** Any new `js/*.js` is one more first-load request (script plus preload link), so the code goes in one new file, not two. `tools/load-baseline.json` says 81 requests today; the probe expects 82.
- **Order in `goLobby()`.** It calls `lobbyUI()` (which reaches `mcHead()`) before `backdrop()`, and `lobbyUI()` already runs at boot behind the title. So `want()` must only record until `enter()` is called by `backdrop()`. This is also what keeps `assets/maps/` out of first load.
- **`mcPic()` and Low.** `mcPic()` returns early on `body.lite`, and `tools/probe-lobby.mjs` asserts that nothing under `assets/maps` is fetched on Low. The backdrop layer is separate and does fetch on Low after a change, so that probe line is updated in Task 3. The mode-card banner keeps no picture on Low.
- **Levels in the lobby.** A Monster Rush level builds through `buildWorld("lv_<id>", seed, {waves:true, level:"<id>"})`, and `LV.reg` has put `THEMES["lv_"+id]` in place at load, so the lobby can do exactly the same. Picture id `lv-hollow` maps to key `lv_hollow`. (This is the trace above.)
- **Picture size.** The pictures are 800x186 banner crops (4.3:1). As a full-screen `object-fit: cover` backdrop they are about 3.9 times upscaled and show roughly 41% of their width on 16:9, so they will look soft behind the blurred glass. Task 3 looks at it and records the result. New 16:9 pictures would be new assets: an owner decision, not part of this plan.
- **Lightning.** `MapFx.lightning` runs on every tier (no geometry), so "off in the lobby" needs a switch, not just the Low rule. `MapFx` has no switch today (`typeof MapFx.quiet` is `undefined`, checked in the trace); Task 4 adds one.
- **Picture fade-out after a build.** `loop()` returns while `Warm.busy`, so after `buildWorld` the picture may fade out only once `Warm.busy` is false and two frames have drawn.

## The picture layer on Low: how it looks (Task 3)

`BackdropPic` (js/10g-backdrop.js) and `#bk` (index.html, css/ui-v6.css) are in. They draw the 16 existing banner pictures full screen behind the lobby, with `object-fit: cover`, `object-position: 50% 45%` and a dark scrim (`#bk::after`, a vertical gradient of the deck's own `rgb(21 19 15)`: 62% at the top, 36% through the middle, 72% at the foot); Task 6 keeps it on over the live world as well and makes it darker from Medium up, see Results below. Nothing was added to `assets/maps/`. Screenshots were taken with `node tools/probe-backdrop.mjs --only pic-low --shots <folder>` (Low, headless Chromium, 1280x720 and a 390x844 touch phone; four maps: Frost as a bright one, Neon and Molten Forge as dark ones, Meadow). They are not committed (they are 9 files of about 100 KB each and the probe makes them again).

**How soft it is.** Soft, and it cannot be fixed with the files we have.

- **1280x720.** `cover` scales the 800x186 banner to 3098x720 and crops the middle 41% of it, so every pixel of the file is drawn about 3.9 times wider. Shapes are recognisable, but edges are gone: Frost reads as pale pine trees, a red roof and a wooden cross in snow, Neon as a street with a blue tiled floor and orange roofs, Molten Forge as rust-orange and steel blocks. It looks like a photo out of focus, which is the right kind of soft for something that sits behind frosted glass, and it is not noticeable as "low resolution" next to the deck. Seen without the deck it would look low resolution.
- **390x844 phone portrait.** This is the worst case. `cover` has to fill the height, so the banner is scaled about 4.5 times and only about 11% of its width (about 85 of 800 px) is on screen. The picture is no longer a scene, it is a smooth colour wash with one or two blurred shapes: Frost is grey-white, Molten Forge a warm brown to pink gradient, Neon blue-violet and teal. It still says what colour the map is, and nothing more. Most of it is hidden behind the deck anyway (the deck is the whole screen on a phone).
- **Meadow is the live world, not a picture.** Meadow is what the lobby builds, so choosing a mode that plays on Meadow (Tutorial, Battle Simulator, Sandbox) fades the picture out to the sharp live 3D world, and `Backdrop` never shows the Meadow picture for the selected mode. On Low the live world is behind the deck whenever Meadow is wanted, so a drift tour that goes Meadow, Hollow, ... goes from a sharp scene to a soft one and back. That is a visible quality change on Low and Potato. It is the cost of the pictures being 4.3:1 banners; 16:9 pictures would be new assets and are an owner decision.
- **Motion.** The 50 s drift (scale 1 to 1.06, shift at most 2% by 1.5% of the screen; Task 6 reordered the transform so the shift is not scaled up) is slight on a soft picture, which is what was asked for. It does not reveal more of the picture, only moves the blur, so nothing "pops" as it moves.

**Is the text readable?** Yes. The text that sits over the picture is almost all inside the Glass deck (cards), the top bar and the hint bar, which have their own fills; on Low the cards use the solid glass fill, so the picture hardly matters there. I measured it the way `tools/probe-lobby.mjs` does for the banner: hide the glyphs, take the brightest pixel behind every visible text box in `#lobby`, `#topbar` and `.kh`, and compare with the ink the text is drawn in (worst case, not average; the accent-orange dot of the "New" chip and text clipped by a scroller are left out). One run per map, every one of the 16 ids shown through `Backdrop.want(id)` and left to fade for 800 ms:

| Run | Lowest ratio over the 16 maps | Where |
|---|---|---|
| Low, 1280x720 | 5.3 (Meadow, the live world), 6.3 to 6.6 on the 15 pictures | quest card caption and the selected "Easy" chip |
| Low, 390x844 phone | 6.1 (Meadow), 6.3 to 6.6 on the pictures | the selected "Easy" chip |
| High, 1280x720, blurred glass, picture still up (see the state below) | 4.87 (Toxic), 5.0 to 5.9 on the others | the selected "Easy" chip |

All are at or over 4.5:1. The margin on High is the thinnest, because the blurred glass is more see-through than the solid Low fill and the brightest pictures (Toxic, Autumn, Frost, Lv-frost, Sunset, Desert) lift the chip to about 5. Task 6 should repeat this on the final scrim and on the live worlds; I did not change the scrim values (the lowest case is 4.87, so there is room but not a lot, and the strength is Task 6's to tune with the live rebuild in place). The measuring script is not in the repo (it is a one-off over the existing `tools/probe-lobby.mjs` method); if Task 6 wants it as a probe it is about 60 lines.

**State of this commit on Medium and above.** Task 3 applies only the picture effects. The planner's `build` effect is ignored until Task 4, so on Medium, High and Ultra a chosen map's picture fades in and stays (no drift, because it is not a held picture, and no fade out to a live world); the planner thinks a build is pending, so the 45 s drift does not move on there. Low and Potato, which are what this task is for, are complete.

## Results (Task 6)

### What changed, in plain words

The lobby now shows the world of the selected mode or Monster Rush level behind the Glass deck, and a change is always a crossfade. On Low and Potato it is one of the 16 existing banner pictures, drifting very slowly (CSS transform only, no JavaScript per frame, no extra draw call). On Medium, High and Ultra the picture fades in, the real world is built underneath (about 600 ms after the last change), and the picture fades out to it. Left alone for 45 s the backdrop starts touring the maps (every 60 s, every 40 s on Low and Potato) without changing the selected mode. Starting a match, opening a page or hiding the tab stops all of it, and a match always builds its own world. The lobby build has no rain, snow, ash, fireflies, sand, mirage, bubbles, footprints, vines or lightning (the liquid floor of Forge and Swamp stays). Meadow is still what loads first, nothing under `assets/maps/` is requested before the lobby is entered, and `assets/maps/` itself did not change.

Task 6 also changed two things you can see: the drift is at most 2% on screen (the transform order was scaling the shift up to 2.12%), and the dark scrim now stays over the live world, darker from Medium up (see readability below).

### Build times (the rebuild limit)

`node tools/probe-build-time.mjs`, Medium, CPU slowed 4x, median of 5 builds after one discarded warm-up (full table and method in "Build times" above). Limit 250 ms; the slowest map is Meadow at 129.5 ms, so the picture-only list is empty (`BackdropPlan.SLOW = []`, `build-limit` in `tools/probe-backdrop.mjs` fails if the two lists ever differ).

| Maps | ms (median) |
|---|---|
| Meadow, Autumn, Frost, Sunset | 129.5, 114.2, 114.1, 112.1 |
| Desert, Toxic, Neon | 97.6, 91.5, 84.0 |
| the 8 Monster Rush levels | 30.0 to 54.3 (Swamp slowest) |
| Ruin | 33.3 |

### Draw calls and triangles on Low and Potato

`node tools/probe-backdrop.mjs --only zero-draw`: with a picture shown after six changes, `Backdrop` made 0 `buildWorld` calls, and scene children, geometries and textures were unchanged. The Meadow overview view (the camera of `npm run perf`) draws:

| Tier | Draw calls | Triangles | Main a485b6f, same call | perf-baseline.json |
|---|---:|---:|---:|---:|
| Low | 17 | 38,864 | 17 / 38,864 | 17 / 39,014 |
| Potato | 17 | 35,099 | 17 / 35,099 | 17 / 35,223 |

Equal to main when measured (reference numbers; the probe checks Meadow against them within 1% and 1 draw call; that half renders through `renderView`, which calls `Backdrop.leave()` and rebuilds Meadow itself, so it is only a check that Meadow still draws what main drew, and a deliberate Meadow change of more than 1% fails it until the reference is updated. The real zero-draw evidence is no `buildWorld` call from `Backdrop` and unchanged scene children, geometries and textures). `tools/perf-baseline.json` is 150 triangles (Low) and 124 (Potato) older than main itself (main draws 38,864 and 35,099 today with no backdrop code; I measured it on a build of a485b6f), still far inside its 10% budget; I did not touch it. `tools/maps-budget.json` is unchanged.

### 20 swaps on Medium (leak check)

`node tools/probe-backdrop.mjs --only leak-20`: 20 swaps through the tour (Meadow, Hollow, Sunset, ... Temple, Meadow, Hollow, Sunset, Dunes, Frost), each one settled, then back to Meadow.

| | Geometries | Textures | Scene children | `MapFx.active()` |
|---|---:|---:|---:|---:|
| First reading (Meadow) | 23 | 9 | 39 | 0 |
| After 20 swaps, back on Meadow | 23 | 9 | 39 | 0 |

Over the whole run geometries stayed between 10 and 23 and textures between 8 and 9. The second visit to each of Meadow, Hollow, Sunset, Dunes and Frost read exactly as its first visit. The compiled shader program count settles at about three above its first-lap value after the first lap and then stays level (Meadow reads 50 on both of its later visits); that is the liquid and effect shaders staying cached, not a per-swap growth. A planted leak (one undisposed mesh per build) fails the probe.

### Readability (the 4.5:1 gate)

Method: `node tools/probe-backdrop.mjs --only contrast`. For each of the 16 maps, hide the glyphs of every text box in `#lobby`, `#topbar` and the hint bar, take a screenshot, and compare the ink with every pixel behind each box (worst pixel, worst box; not an average). Views: Low (picture) at the start of the drift and at its 50 s extreme (scale 1.06, shifted 2%), and Medium (live world), each at 1440x900, 390x844 portrait and 2560x1080 ultrawide. The default Duel lobby is what is measured. Left out on purpose: the tab "Index" on a phone, which the tab strip fades out at its scrolling edge; a text covered by the sticky Play bar or a hidden input placeholder. Meadow on Low is the live world (the lobby builds Meadow), not a picture.

Before this task the dark scrim (`#bk::after`) faded out with the picture, so a live world had none. The weakest text was the orange "Selected mode" caption on the left card: on Medium the glass is a 60% fill over a blur, so a bright world comes through it.

| Map | Low, worst of 6 views | Medium before (no scrim) | Medium, the Task 3 scrim kept on | Medium now |
|---|---:|---:|---:|---:|
| Meadow | 5.88 (live) | 3.66 | 4.37 | 5.25 |
| Hollow | 5.86 | 4.46 | 4.96 | 5.46 |
| Sunset | 5.94 | 3.32 | 4.10 | 5.08 |
| Dunes | 5.86 | 2.92 | 3.77 | 4.95 |
| Frost | 5.87 | 2.87 | 3.73 | 4.90 |
| Corrupt | 5.99 | 5.48 | 5.65 | 5.75 |
| Neon | 5.95 | 4.04 | 4.70 | 5.36 |
| Spire | 5.88 | 3.79 | 4.50 | 5.26 |
| Desert | 5.94 | 2.99 | 3.86 | 5.01 |
| Lv-frost | 5.87 | 2.68 | 3.60 | 4.83 |
| Autumn | 5.94 | 3.32 | 4.12 | 5.10 |
| Swamp | 6.01 | 3.52 | 4.30 | 5.15 |
| Toxic | 5.95 | 3.82 | 4.54 | 5.27 |
| Forge | 6.01 | 3.70 | 4.46 | 5.28 |
| Ruin | 6.09 | 5.68 | 5.70 | 5.75 |
| Temple | 5.95 | 3.37 | 4.19 | 5.16 |

Low pictures did not change (solid glass; 5.86 to 6.09, the same at both ends of the drift to within 0.2). Low is not entirely untouched, though: `#bk.on::after{opacity:1}` also covers the live Meadow that Low shows when Meadow is wanted, so Low Meadow went from 5.3 (Task 3 measurement, no scrim) to 5.88, a visible darkening of the default lobby on Low (no draw cost). That change was not separately approved by the owner. Medium before the fix failed on 14 of 16 maps (lowest 2.68, Lv-frost on ultrawide). Keeping the existing scrim on over the live world was not enough (lowest 3.60), so from Medium up (`body:not(.lite)`) the scrim gradient is darker: 0.90, 0.74, 0.74, 0.90 (was 0.62, 0.36, 0.36, 0.72) at 0, 30, 62 and 100% of the height. It is still one element, opacity only, no blur or filter, and the same on a picture and on the live world so nothing pops when the picture fades out. Medium now: lowest 4.83 (Lv-frost, ultrawide), 4.90 Frost. High and Ultra use the same CSS as Medium; I measured only Medium. Not measured: modes other than Duel (their cards hold different text over the same glass) and a page open over the backdrop.

### Load time and requests

Built `a485b6f` (main) and this branch with `tools/build-site.mjs` and measured them back to back, alternating, with `tools/loadprobe.mjs`.

| | Main | This branch |
|---|---:|---:|
| Requests (desktop and mid) | 83 | 84 (exactly one more: `js/10g-backdrop.js`) |
| Bytes, desktop | 1242 KB | 1251 KB |
| `ttPlayableMs` mid (2 rounds x 5 runs, medians) | 6697, 6699 | 6715, 6732 (+0.3%, +0.5%) |
| `ttPlayableMs` desktop (8 alternating rounds, 5 to 15 runs each, median of the round medians) | 84.5 | 86 |

No request under `assets/maps/` before the lobby is entered (`pic-boot`). The mid profile is inside the +1% limit (+0.3% to +0.5%). **Desktop first load missed the +1% limit:** +1.5 ms pooled (84.5 to 86 ms, +1.8%), at the noise floor of about 1 ms for an 85 ms load (single rounds read from 83 to 90 ms), but a miss against the spec limit, not a pass. A control build with `js/10g-backdrop.js` replaced by an empty file (still one more request) read 86 ms against 85 for main and for the real script in the same rounds, so the cost is the one extra script request, not the script. Left as an owner decision: fold `js/10g-backdrop.js` into an existing script file (no extra request, but a bigger file that loads for everyone), or accept it. `tools/load-baseline.json` said 81 requests and main measures 83 now (the baseline was already two behind main); I set `requests` to 84, the measured number for this branch.

### The picture-softness note

The 16 pictures are 800x186 banners, drawn full screen at about 3.9 to 4.5 times their size. Behind the Glass deck they read as frosted blur, and that is the look. They would look low resolution without the deck, and on a phone only about 11% of the width is on screen, so they are a colour wash there. On Low a tour that goes from Meadow (live, sharp) to any other map (picture, soft) is a visible quality step. Sharper pictures need new 16:9 and portrait assets: an owner decision. Review screenshots of Low and Medium (Frost, Lv-forge, Ruin, Meadow at 1280x720) are in `docs/lobby-backdrop/shots/` on this machine and not in git.

### Decisions you may change

- **Fade length: 420 ms.** Inside the 600 ms debounce. It has to finish inside the 600 ms debounce, so it cannot be much longer.
- **Tour order:** Meadow, Hollow, Sunset, Dunes, Frost, Corrupt, Neon, Spire, Desert, Lv-frost, Autumn, Swamp, Toxic, Forge, Ruin, Temple (alternating outdoor and level). `BackdropPlan.TOUR`.
- **Drift timing:** first move after 45 s on every tier, then every 60 s (Medium and up) or 40 s (Low and Potato). The plan wrote "40 s first drift on lite"; the first move is 45 s everywhere and 40 s is the interval after it.
- **Liquid kept** on Forge and Swamp in the lobby; light shafts (not a `MapFx`) stay too, as Meadow already had them.
- **Scrim strength from Medium up is one value for all maps.** The brightest worlds (Frost, Lv-frost, Desert, Dunes) set it, so dark worlds (Ruin, Corrupt) are dimmer than they need to be. Ruin is nearly black behind the deck on Medium. A strength per map (a CSS variable on the opacity) would keep dark worlds brighter, at the cost of a small table to maintain. The Glass deck itself was not touched.
- **Meadow on Low is the live world,** not a picture, because it is what the lobby builds.

### Known limits

- Re-clicking the already selected mode after a drift is a no-op by design; it restarts the idle clock but does not snap the backdrop back.
- A change of the OS reduced-motion setting is only noticed when the next timer fires; the `body.reduce-motion` class is seen at once.
- After a failed build, re-selecting the same map does nothing until a different choice or a drift step.
- Moving Medium to Low while a world is warming settles on a live world on Low until the next change.
- The drift needs the timer to fire in a hidden tab; browsers throttle that, which is harmless (the clock is cleared when hidden).
- Contrast is measured on the Duel lobby, on Medium for the live worlds, at three screen shapes. A map's brightness can change when its theme changes; `--only contrast` is in `npm run finish` for that reason.
- Anything that builds a world by hand while the lobby is open (the render harness in `tools/lib/scene.mjs` does) must call `Backdrop.leave()` first, as a match start does; otherwise on Medium and up the backdrop rebuilds its own map 600 ms later. `npm run perf` caught this (5 views over budget) and the harness now leaves the backdrop.
- The final gate was run piecemeal: the harness fix in `tools/lib/scene.mjs` landed after the first `npm run finish` stopped at perf, so the remaining gates were run by hand in finish order. A clean single `finish: all gates passed` line is produced by the controller afterwards.
- `npm run shots` had no baseline in this worktree (`shots/` is not in git), so nothing was visually diffed.
- `tools/load-baseline.json` `requests` went 81 to 84 because main already measured 83 (the baseline was stale by 2 before this branch). Its `bytes` and `ttPlayableMs` fields were not refreshed.
