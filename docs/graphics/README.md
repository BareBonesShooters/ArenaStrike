# Graphics effects (branch graphics-upgrade)

A richer look on Medium and up, with Low and Potato left as they were. Design: `docs/superpowers/specs/2026-12-24-graphics-effects-design.md`. Compared against `29556a7` (main before this branch).

## What was added, by quality level

| Effect | Ultra | High | Medium | Low | Potato |
|---|---|---|---|---|---|
| ACES filmic tone mapping with a per-map exposure; glow colours (neon, toxic) keep their hue | yes | yes | yes | no | no |
| Noise detail on the ground (sand, snow, stone, basalt or soil by map; every map but Neon) | yes | yes | yes | no | no |
| Ground normal map from the same noise | yes | yes | no | no | no |
| Sun backlight on grass, vines and gate flags | yes | yes | yes | no | no |
| Gate flags wave (still under reduced motion) | yes | yes | yes | no | no |
| Sky sheen and sun glint on the swamp bog | yes | yes | yes | no | no |

Tone mapping is part of the post chain, so a device drawn in software (no post chain) does not get it. The map pictures behind the lobby (`assets/maps/*.webp`) were redrawn with the new look.

Already in the game and unchanged: soft shadows, character rim light, bloom (High and Ultra), ground contact occlusion (all levels) and GTAO (Ultra), mist, haze and light shafts.

## Skipped, and why

- **Contact occlusion:** the ground already has it on every level (`bakeGround`).
- **Planar reflections:** they draw the scene a second time.
- **Caustics:** no map has clear water.
- **Roughness maps:** they need PBR materials.
- **Volumetric fog:** too heavy for this budget; the current mist and shafts stay.
- **Switching the whole game to PBR:** much heavier on phones, and every map would need re-tuning.

## Screen bug fixes on the same branch

Commits `1522a32` and `ac0bf8e`: the screen shake no longer greys the game, the dark blobs behind the HUD are gone, level and boss overlays stay under the HUD (Corrupted Arena no longer hides the bottom bar), touch screens get touch wording and a working Range weapon picker, several phone and tablet overlaps and cut-off labels are fixed, and pop-ups are no longer pill-shaped, to match the rest of the menus.

## Numbers

`node tools/perf.mjs --all` on the same Mac, main (`29556a7`) then this branch, summed over each level's views:

| Level | Views | Draw calls, before → after | Triangles, before → after | Largest rise in one view (calls / triangles) |
|---|---|---|---|---|
| Ultra | 8 | 630 → 634 | 1,012,788 → 1,013,124 | +2.9% / +0.1% |
| High | 8 | 407 → 411 | 631,036 → 631,420 | +4.2% / +0.1% |
| Medium | 12 | 411 → 423 | 903,232 → 904,384 | +6.1% / +0.2% |
| Low | 12 | 273 → 273 | 319,878 → 319,878 | none |
| Potato | 8 | 180 → 180 | 142,364 → 142,364 | none |

The budget is +10%. Frame times from these runs are too small and noisy to compare, so none are quoted.

Low and Potato were also compared over 16 maps × 4 views each: draw calls and triangles equal main in all 128 views.

Brightness against the pictures from before tone mapping: all maps within 10% (largest 6.9%, Sunset on Medium).

## Known limits

- Bright skies are a bit paler than before, and sunset and autumn ground a bit yellower on Medium.
- The backlight ignores shadows, so grass or vines in shade also warm up when seen toward the sun. It is faint on maps with a high sun.
- The waving flags cast the shadow of a flat flag.
- After switching down to Low during a match, flags stay cloth and the bog keeps its sheen (both frozen) until the next map is built.
- On desktop, pop-up messages can still cover the wave panel for a moment.

## What wasn't checked

- No real phone or tablet, and no Safari or Firefox: everything ran in headless Chrome on a Mac GPU.
- The frame cost of the new ground and foliage shaders on phones is unmeasured. The perf gate counts draw calls and triangles; its frame times come from this Mac.
- The screen fixes were checked with touch emulation, not on real touch hardware or a gamepad.

## Re-checking

`npm run finish` runs all the gates, including `tools/probe-tone.mjs`, which fails if a map's brightness moves more than 10% from `tone-before.json` or a glow loses its colour.
