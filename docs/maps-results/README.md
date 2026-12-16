# Maps and terrain: results

Branch `maps-upgrade` (19 commits after the UI branch commit b59e276 before the final fix wave, including the design and plan, plus the fix commits of that wave; none pushed). Written 16 December 2026 on the review Mac (GPU frame times and load times are from this machine only).

## What changed, in plain words

1. **Review tools** (`tools/map-shots.mjs`, `tools/probe-maps.mjs`, `tools/maps-budget.json`, `tools/maps-baseline.json`): before any change, draw calls, triangles and a collision fingerprint were recorded for all 16 maps on all 5 tiers. Every later task is checked against them.
2. **Horizon** (`js/03c-horizon.js`): the ring of 20 grey mountain blobs is replaced by layered hazy ridges tuned per theme. On Low and Potato the ridges sit inside the existing batch (no extra draw call, fewer triangles than the old ring); Medium and up add one ridge mesh and a haze band. Custom battle landscapes get the same ridges.
3. **Effect helpers** (`js/03d-mapfx.js`): one animated liquid shader, one weather helper, a private random stream (so effects never disturb spawns or collision), tier and reduced-motion gating.
4. **Monster Rush signatures**: Hollow fireflies, Dunes sand streaks and mirage, Corrupted Realm ash and vertex jitter, Iron Spire rain and lightning, Frozen Pass snow and footprints, Toxic Bog slime and bubbles, Molten Forge lava and embers, Overgrown Temple vines and light shafts.
5. **Richer Ruin**: cable runs, pipes, hanging lamps, crate clusters, stains and far-wall detail; new cover is low, away from spawns and lanes, and collision outside the new boxes is identical (checked point by point).
6. **Terrain** (last task, scenery only): the six other outdoor maps (Sunset, Frostbite, Neon, Desert, Autumn, Toxic) get rolling hills and woods outside the walls, Medium and up. Gameplay, `boxes`, `floorAt`, `blocked` and spawns are untouched (collision fingerprint equal on all 16 maps and 5 tiers).
7. **Tool hygiene** (this task): `--ruin --record` refuses to overwrite the pre-dressing fixture; `npm run perf` now also measures Frostbite and Desert on Medium and Low; a `pool` picture spot; `tools/README.md` rows.

## Draw calls and triangles per map

Centre view (arena middle looking out over the walls), seed 777, measured now against the Task 1 baseline (commit 1b8bfdf, before any change). Allowance (`tools/maps-budget.json`): Low and Potato 0 calls and 0 percent triangles; Medium +6 calls, +12 percent; High +8, +12; Ultra +10, +12. The six terrain stages are instead capped to Meadow's calls and triangles on Medium and up, and to 1.15 x Meadow's GPU time per draw (+0.05 ms, only when over 0.15 ms).

| Map | Ultra calls | Ultra tris | Medium calls | Medium tris | Low calls | Low tris |
|---|---|---|---|---|---|---|
| meadow | 57 (was 56) | 233902 (was 233806) +0.0% | 29 (was 28) | 124255 (was 124159) +0.1% | 11 | 38696 (was 38846) -0.4% |
| sunset | 56 (was 54) | 175994 (was 142086) +23.9% | 28 (was 25) | 96267 (was 79563) +21.0% | 11 | 38835 (was 38999) -0.4% |
| frost | 57 (was 54) | 161418 (was 142864) +13.0% | 28 (was 25) | 88700 (was 77980) +13.7% | 11 | 38496 (was 38996) -1.3% |
| neon | 52 | 164066 (was 154686) +6.1% | 24 (was 23) | 92740 (was 87536) +5.9% | 11 | 44419 (was 44419) |
| desert | 55 (was 54) | 161686 (was 142052) +13.8% | 27 (was 25) | 89152 (was 79400) +12.3% | 11 | 38804 (was 38806) -0.0% |
| autumn | 56 (was 54) | 193664 (was 142092) +36.3% | 28 (was 25) | 104183 (was 79131) +31.7% | 11 | 38994 (was 39032) -0.1% |
| toxic | 53 (was 52) | 156592 (was 141908) +10.3% | 25 (was 23) | 86698 (was 79256) +9.4% | 11 | 38804 (was 38806) -0.0% |
| ruin | 101 (was 98) | 53162 (was 48692) +9.2% | 29 (was 27) | 24767 (was 22675) +9.2% | 34 | 13430 (was 13430) |
| lv:hollow | 52 (was 49) | 112742 (was 112490) +0.2% | 22 (was 20) | 61675 (was 61699) -0.0% | 20 | 18472 (was 18492) -0.1% |
| lv:dunes | 46 (was 41) | 113860 (was 112360) +1.3% | 18 (was 15) | 57805 (was 57733) +0.1% | 9 | 21198 (was 21218) -0.1% |
| lv:corrupt | 46 (was 42) | 55378 (was 55126) +0.5% | 18 (was 15) | 23039 (was 23063) -0.1% | 10 | 12720 (was 12740) -0.2% |
| lv:spire | 44 (was 40) | 57510 (was 57258) +0.4% | 17 (was 14) | 27163 (was 27187) -0.1% | 9 | 12266 (was 12286) -0.2% |
| lv:frost | 47 (was 42) | 121060 (was 122820) -1.4% | 19 (was 16) | 62331 (was 63123) -1.3% | 11 | 20920 (was 21260) -1.6% |
| lv:swamp | 47 (was 44) | 142938 (was 139706) +2.3% | 20 (was 17) | 74183 (was 70887) +4.6% | 13 | 24234 (was 24254) -0.1% |
| lv:forge | 45 (was 42) | 105184 (was 104020) +1.1% | 18 (was 16) | 61979 (was 60419) +2.6% | 8 | 11066 (was 11086) -0.2% |
| lv:temple | 49 (was 43) | 101430 (was 104350) -2.8% | 20 (was 17) | 45527 (was 47005) -3.1% | 11 | 21490 (was 21510) -0.1% |

High tier (not in the table): Ruin 36 calls and 27910 triangles against 34 and 25350 (+10.1 percent triangles, 12 percent allowed); Meadow 42 calls, 155459 triangles against 41 and 155363. Potato shows the same numbers as Low or lower (0 allowed, passes).

Terrain tier decision: **Medium and up stays** (`S.gfx <= 2`); the fallback to High and Ultra only was not needed. Medium GPU time per draw on this Mac: Meadow 0.08 ms, Sunset 0.07, Frostbite 0.07, Neon 0.05, Desert 0.06, Autumn 0.06, Toxic 0.05 (all within the Meadow rule). Autumn is the heaviest stage: 104183 triangles at Medium against Meadow's 124255. Low and Potato get no terrain (triangles equal or lower than before, 0 extra calls).

## Effects by tier (what appears where; from `EXPECT` in `tools/probe-maps.mjs`)

| Level | Ultra and High | Medium | Low and Potato |
|---|---|---|---|
| Haunted Hollow | fireflies | fireflies | nothing new (green fog tint stays) |
| Scorched Dunes | sand streaks, mirage band | sand streaks | nothing new |
| Corrupted Realm | ash | ash | nothing new (vertex jitter stays) |
| Iron Spire | rain, lightning | rain, lightning | lightning only (light and sky colour, no geometry) |
| Frozen Pass | two snow layers, footprints | two snow layers | nothing new |
| Toxic Bog | slime liquid, bubbles | slime liquid, bubbles | static pools as before |
| Molten Forge | lava, embers | lava, embers | static lava as before |
| Overgrown Temple | vines, light shafts | vines | nothing new |
| Frostbite stage | light snowfall | light snowfall | none |

Horizon ridges are on every map at every tier (inside the existing batch on Low and Potato); the Medium and up ridge mesh and haze band are one extra draw call. Reduced motion freezes all animation and the frame stays visible.

## Pictures (local only, not committed)

Folders `docs/maps-results/before` (captured before the project, 144 pictures) and `docs/maps-results/after` (final, 144 pictures plus the pool spot). Naming: `<map>_<spot>_<tier>.png`, spots `centre`, `spawn`, `boss`, tiers `ultra`, `medium`, `low` (map `lv:hollow` is written `lv-hollow`). `node tools/map-shots.mjs --report` writes a side-by-side page at `shots/maps/report.html`. Pool close-ups (`after` only, new spot, no before): `lv-swamp_pool_{ultra,medium}.png`, `lv-forge_pool_{ultra,medium}.png`; made with `--spots pool`, they look down at the first liquid patch from about 3 m away.

- **meadow**: horizon ridges (hazy layers) replace the old mountain ring; Meadow keeps its own gentle hills. Pictures: `meadow_{centre,spawn,boss}_{ultra,medium,low}.png`
- **sunset**: ridges, rolling terrain and woods outside the walls (Medium and up). Pictures: `sunset_{centre,spawn,boss}_{ultra,medium,low}.png`
- **frost**: ridges, hills and woods outside the walls, light snowfall on Medium and up. Pictures: `frost_{centre,spawn,boss}_{ultra,medium,low}.png`
- **neon**: ridges and hills outside the walls; NO trees here, and a softer low horizon. Pictures: `neon_{centre,spawn,boss}_{ultra,medium,low}.png`
- **desert**: ridges and flatter scrub hills outside the walls (Medium and up). Pictures: `desert_{centre,spawn,boss}_{ultra,medium,low}.png`
- **autumn**: ridges, hills and woods outside the walls (the costliest terrain stage). Pictures: `autumn_{centre,spawn,boss}_{ultra,medium,low}.png`
- **toxic**: ridges, flatter scrub and trees outside the walls. Pictures: `toxic_{centre,spawn,boss}_{ultra,medium,low}.png`
- **ruin**: horizon ridges plus the richer Ruin: cable runs, pipes, hanging lamps, crate clusters, stains and far-wall detail (up to 24 new low cover boxes at Ultra and High, 19 at Medium, none on Low and Potato; spawns unchanged). Pictures: `ruin_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:hollow**: fireflies replace the old motes (Medium and up), a green fog tint on every tier. Pictures: `lv-hollow_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:dunes**: denser sand streaks (Medium and up), a mirage band (High and up). Pictures: `lv-dunes_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:corrupt**: drifting ash (Medium and up), vertex jitter on every tier. Pictures: `lv-corrupt_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:spire**: rain (Medium and up) and lightning flashes (all tiers, at most 2 pulses per second and one strike per 6 s). Pictures: `lv-spire_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:frost**: two snow layers (Medium and up), footprints (High and up). Pictures: `lv-frost_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:swamp**: animated slime liquid in the pools plus bubbles (Medium and up); Low keeps the old static pools. Pictures: `lv-swamp_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:forge**: animated lava with a yellow-hot core plus rising embers (Medium and up). Pictures: `lv-forge_{centre,spawn,boss}_{ultra,medium,low}.png`
- **lv:temple**: swaying vines (Medium and up), light shafts (High and up). Pictures: `lv-temple_{centre,spawn,boss}_{ultra,medium,low}.png`

`npm run shots` (the lobby, shop and 16-map regression pictures, `shots/report.html`) had no baseline folder in this checkout, so it listed no changed pictures; the 321 new pictures are in `shots/current` and nothing was approved (`--approve` is the owner's call). Every map's horizon picture is expected to differ from before; the effect and terrain maps listed above differ further.

## Load

Measured with `npm run load` (median of 3, same local Pages-like server). References: Foundation 83 / 6290 / 12579 ms (desktop / mid / low); branch baseline (`tools/load-baseline.json`) 91 / 6564 / 13162.

| | desktop | mid | low | requests |
|---|---|---|---|---|
| Foundation reference | 83 | 6290 | 12579 | 72 |
| Branch baseline | 91 | 6564 | 13162 | 81 |
| Now (this branch) | 91 | 6669 | 13262 | 83 |
| Limit (+3 percent over branch) | | 6760 | 13560 | |

Mid is +1.6 percent and low +0.8 percent over the branch baseline, inside the limits. Two requests more than the baseline are the two new scripts (`js/03c-horizon.js`, `js/03d-mapfx.js`). The offline second visit and the partial precache checks pass (the new scripts are in `precache.json`).

Honesty note: while this was being written the Mac was itself 4 percent slower than when the baseline was recorded. Same-day interleaved runs of mid, 5 runs each: branch base commit b59e276 6833 and 6863 ms, 755ad26 (horizon only) 6861 and 6852, HEAD 6993 and 7005 (+2.2 percent over b59e276 on the same day, +1.7 percent over 755ad26). The final `npm run load`, run later when the machine was quicker, gave 6669. Because the relative growth is inside +3 percent, `03c-horizon.js` and `03d-mapfx.js` were not merged into one file (it would save one request and nothing else).

## Checks

- `npm run finish`: check passed (116 files); smoke 9/9 modes passed in 39.4s; perf 48 views, 0 over budget; probe-maps 45 passed, 0 failed, 0 skipped (all 5 tiers: budget, collision, all-keys, rebuild-leak, fx-removed, fx-presence, stage-fx, battle, reduced-motion); probe-ui 4143 of 4149 checks passed and the step stopped there. All 6 failures are the same check ("errors" at 1440x900 default, motion, transparency, lite, potato and 1366x657 default): a console error from the live account server, `blocked by CORS policy ... arena_leaderboard` on the real Supabase host. It is a network answer without CORS headers, not a game or map error. A re-run of probe-ui on the same viewports (1440x900 and 1366x657, default and potato): all 492 checks passed. The shots step, which `finish` runs after probe-ui, was then run on its own: 321 pictures, no error.
- `npm test`: 429 tests, 429 pass, 0 fail. `node tools/check.mjs` passes.
- `npm run load`: desktop 91 ms, mid 6669 ms, low 13262 ms, 83 requests, 0 failed, 0 page errors.
- `npm run load -- --offline-second-visit --partial-precache`: PASS on desktop, mid and low (title appears offline, playable reached; 1 request reached the server on the second visit against 81 cold); partial precache PASS (54 of 121 files cached; offline the boot message shows; online the game is playable).
- `node tools/probe-context-loss.mjs`: all checks passed (new shader materials survive a lost WebGL context).
- `node tools/probe-lobby.mjs`: all checks passed.
- `node tools/probe-hud.mjs --modes=default,potato`: all 54 checks passed (effects do not cover the HUD).
- `node tools/probe-maps.mjs --ruin`: ultra 132 boxes (24 new), high 122 (24), medium 107 (19), low 78 (0), potato 68 (0), all PASS; `--ruin --record` now refuses.

## What is checked headless and what is not

Checked by machine: draw calls and triangles per map and tier, GPU frame time on this Mac, load time and requests, offline start, a lost WebGL context, collision (the fingerprint of boxes, spawns, `floorAt` and `blocked` over a grid is identical to before on every map and tier; Ruin is checked point by point), that every theme key builds without a console error, that rebuilding a map leaks nothing, that effects are gone after a level change, that reduced motion turns animation off (lightning is a no-op); Low keeps lightning, which has no GPU cost, the HUD layout.

Not checked: heat and battery on a real phone, frame rate on a real phone or old laptop, how the motion looks by eye (rain, lava, vines, shimmer were judged from still frames and numbers), colour-blind viewing, and photosensitive viewing of the lightning (limited to 2 pulses per second and one strike per 6 s by a test, not reviewed by a person).

## Known limits

- Neon has no trees and a softer low horizon than the other terrain stages.
- Low and Potato get no new scenery and no Ruin dressing (by design: zero extra GPU cost). On those tiers only the horizon ridges, lightning, the Hollow fog tint and Corrupted Realm's vertex jitter change.
- Ruin at High is +10.1 percent triangles. That figure is probe-maps against the pre-project baseline row (restored in the final fix wave; the dressed numbers had been re-approved as baseline for a while, which made the gate empty), and it sits inside the 12 percent maps budget. The +10 percent rule enforced in `tools/perf.mjs:56` is at about +9.7 percent with roughly 80 triangles of headroom, so Ruin cannot grow.
- Lightning also runs on Low and Potato: it has no geometry, and a test limits it to 2 pulses per second and at least 6 s between strikes. A wave phase or Blackout settles a strike in flight first and no strike starts while one is active.
- Battle landscapes were rendered by hand at Medium and Low (custom free field, extent 174, and campaign, extent 82; vale, frost; with a Toxic or Neon world built before the battle): the ridges show no bands or tints at their feet (ground mist is on or off with no visible difference there, the feet sit below the island), so the ridge keeps the same fog as the other horizons. At extent 174 the free-placement trees (210 to 218 m) stand inside the first ridge layer (210 m) and are hidden by it, and the railway (192 m) sits at the ridge foot without clipping; nothing was moved.
- Molten Forge at Medium has zero draw-call headroom in `npm run perf`: 24 calls against 22 recorded (+9 percent, the limit is +10 percent), so anything added there needs a call removed. (The probe-maps table above counts a different view.)
- The Medium haze band stays on all six terrain stages (it was kept on purpose at Medium).
- Toxic Bog pool pictures from the default spots show only slivers of liquid because the pools are away from the camera; the new `pool` spot is the picture that shows one.
- Footprints (Frozen Pass) and light shafts (Overgrown Temple) are thin or fade with distance and are not visible in stills; judge them in play.
- The `frost` and `desert` rows in `tools/perf-baseline.json` were recorded with terrain already in, so they guard against growth from now on, not against the terrain itself (that is guarded by probe-maps against Meadow).
- The shots report had no baseline folder in this checkout, so the 321 regression pictures were not diffed.
