# Maps and terrain: design (project 3 of the mega-upgrade)

Status: **for owner approval**, written 2026-12-15. Roadmap: `2026-12-10-mega-upgrade-roadmap.md`. Research: `docs/research/2026-12-10-research-digest.md` (section 5). Branch: `maps-upgrade` (worktree `Arena Strike 3D Maps`), local commits only.

## Intent

The owner wants much better maps and terrain. Today only Meadow has real rolling hills, forest and grass. Every other map is a flat disc ringed by a few low-poly "mountains", and none has moving liquid, weather, wildlife or a memorable signature. This project makes every map read as a place: a deep, hazy horizon, one signature feature per Monster Rush level, and a richer Ruin. It must not cost frames on weak devices.

## Chosen scope (owner's pick, 2026-12-15): "Horizon + signatures"

1. **Horizon on every map:** layered distant ridges with aerial haze, so the edge of the world fades into the sky instead of ending in a ring.
2. **A signature feature on each of the 8 Monster Rush levels** (list below).
3. **Richer Ruin:** more props and dressing on the sparsest map.

**Non-goals:** real rolling terrain on maps other than Meadow (the owner chose not to; may return as a later add-on after the pictures are reviewed); any gameplay, collision, spawn or balance change; new levels; new game modes; graphics-engine work (tone mapping, post, decals belong to project 4); sound (project 5).

**Anti-goals (would make this a failure even if it works):** a Low/Potato device getting slower or hotter; a map becoming harder to read in a fight (effects hiding monsters, bullets or the crosshair); a map losing the identity it has today; the 3D lobby backdrop or the map pictures regressing.

## How maps work today (what the builder must know)

- A map is a **theme** in `THEMES` (`js/03-world.js`): sky colours, fog, ground palette, mountain colours, lamps, flowers, `night`, `snow`. Outdoor stages: meadow, sunset, frost, neon, desert, autumn, toxic. Indoor: ruin. The 8 Monster Rush levels (`LV_ORDER`: hollow, dunes, corrupt, spire, frost, swamp, forge, temple) each register a theme plus `paint` (ground texture), `props` (buildings and dressing) and `special` (boss moves) in `js/06h-lv-*.js`, via `LV.reg`.
- `buildWorld(key, seed, opt)` builds the ground disc, the ring of icosahedron mountains (`js/03-world.js` around line 280, skipped for Meadow hills, Ruin and `noMount`), props and lights. `worldFrame(dt, t)` runs per frame and drives `WORLD.lvAnim` (per-level animation callbacks), flames, dust motes and the sky. `mkMotes` makes floating motes. An existing `Atmos` pass (Medium and up, daytime outdoor maps) adds drifting cloud shadows and light shafts.
- **Meadow** only (Medium and up, not in levels or parkour or custom): `Terrain.hills` and `Terrain.forest` (`js/03b-terrain.js`) generate the rolling hills and trees. This is the reference for how a heavier feature is gated.
- **Quality tiers** `S.gfx`: 0 Ultra, 1 High, 2 Medium, 3 Low, 4 Potato. `LOD` carries `props`, `cloud`, `fx`, `tex`. Rule from the roadmap: Low and Potato only get changes that cost no GPU time.
- Map pictures for the lobby banner are rendered by `tools/make-map-thumbs.mjs` into `assets/maps/` (16 webp). They must be re-rendered at the end so the lobby shows the new maps.
- Gameplay collision is boxes plus `floorAt` (`js/03-world.js`); horizon ridges and effects must stay out of it.

## The work

### A. Horizon ridges (every map, every tier)
Replace the single ring of mountains with 2 to 3 layered rings of low-poly ridges at increasing distance, each lighter and bluer (aerial perspective, from the theme's fog colour). The haze comes from the existing fog shader plus a per-ridge colour ramp, so it costs no extra pass. Triangle budget per tier: Potato and Low keep about today's count or fewer (cheaper ridge meshes, no extra draw calls beyond today's count), Medium and up add the extra layers. Per-theme ridge shapes (rounded dunes, jagged spires, snow peaks, distant ruins, canyon walls) from a small parameter set, not new code per map. Meadow keeps its real hills and gains only the far haze layer.

### B. Signature feature per Monster Rush level
Each is a `WORLD.lvAnim` callback or a shader on a small mesh, off by default on Low and Potato unless marked free:

| Level | Signature | Planned technique | Tiers |
|---|---|---|---|
| Haunted Hollow | Fireflies and a low moon-fog ramp | additive points, fog colour ramp | fog ramp all tiers (free); fireflies Medium+ |
| Scorched Dunes | Heat shimmer and drifting sand streaks | scrolling streak sheet; half-res shimmer on High+ only | streaks Medium+ |
| Corrupted Realm | Rising ash and vertex-snapped props | points shader, prop vertex jitter | ash Medium+; jitter free |
| Iron Spire | Timed lightning and point rain | emissive flash on sky and a light, rain points in the vertex shader | lightning flash all tiers (cheap); rain Medium+ |
| Frozen Pass | Two-layer snow and footprints | snow in the vertex shader, small footprint decal pool | snow Medium+; footprints High+ |
| Toxic Bog | Liquid disc with bubbles | animated vertex shader disc, instanced bubbles | disc all tiers (cheap, no depth pass); bubbles Medium+ |
| Molten Forge | Animated lava, ember points | scrolling emissive lava on the existing lava patches, ember points, 2 to 3 real lights | lava all tiers; embers and lights Medium+ |
| Overgrown Temple | Swaying vines and light shafts | reuse the grass sway shader, additive shafts | vines Medium+; shafts High+ |

The liquid is one shared shader (flat disc, vertex wave, radial foam ring, no depth pass) re-used for bog slime, forge lava and later water, by palette and speed. Weather is particles animated from time and a per-particle seed in the vertex shader, never rewritten on the CPU each frame, 5k to 20k points per layer at most on mid tiers (to be measured).

### C. Richer Ruin
Ruin (indoor warehouse) gets more dressing: cable runs, hanging lamps, crates and barrels in clusters, floor stains and a visible far wall detail. Props only, no new collision beyond what the existing `reg` helper adds for solid objects, spread so the existing sight lines and spawn spots stay clear.

### D. Other outdoor stages (sunset, frost, neon, desert, autumn, toxic) and battle landscapes
Get the horizon ridges from A and a tiny version of the theme's weather where one already exists as a theme field (snow, motes). No new signature features.

### E. Review tooling
Extend the picture tool so every map is rendered per tier at fixed camera spots (arena centre looking out, a spawn, and the boss position for levels) and compare before/after. Re-render the 16 lobby map pictures at the end.

## Constraints (from the roadmap and earlier decisions)

- No bundler in dev; plain scripts stay plain. New files go in `site.config.json` and the precache list automatically via the existing globs.
- Low and Potato get nothing that costs GPU time. Frame-cost budgets (`npm run perf`, 0 views over budget) must hold on every tier; load time (`npm run load`) must not regress beyond noise (Foundation reference 83 / 6290 / 12579 ms; current branch is about +4 to 5 percent on mid and low).
- Effects must not hide enemies, bullets, hit markers or the crosshair: particle layers sit below head height or far from the player, and are semi-transparent. The HUD and lobby probes stay green.
- Reduced motion and the Low tier switch off animated weather and shimmer (state still visible).
- `Old Game Versions/` untouched; local commits only; push only on the owner's explicit yes.

## Approaches considered

1. **Horizon only:** smallest and safest; rejected as too little change for "much better maps".
2. **Horizon + signatures (chosen):** the biggest visible gain for cheap techniques, all gated by tier, no gameplay risk.
3. **Everything incl. real terrain on the other outdoor maps:** biggest wow, but needs terrain height queries wherever gameplay touches the ground, many more review pictures and real frame cost on Medium and High. Kept as a possible later add-on.

Techniques follow the research digest: layered ridges plus distance haze; one cheap shared liquid shader; vertex-shader weather; pooled decals; blob shadows are project 4.

## What is left to the builder

Exact ridge shapes and counts, particle counts (measure on a mid profile), colours per theme (keep each map's current palette and identity), where the signature effects sit, and the exact Ruin props. Each task adds probes or checks (see the plan) and re-renders pictures; a task is done when `npm run check`, the touched probes and the frame-cost budgets pass.

## Verification the owner will see

Before/after pictures per map and per tier (Ultra, Medium, Low) from `tools/shots.mjs`, plus the re-rendered lobby banners. What is checked headless (frame cost, load, probes) and what is not (real phone heat, real device frame rate, motion by eye) is stated plainly in the results doc.

## Open items to verify while building (not decisions for the owner)

1. Meadow's hills: confirm they are outer scenery only and gameplay never reads their height (`floorAt` uses boxes).
2. Per-tier frame cost of each signature effect on the mid profile: measure first, then set particle counts.
3. Whether the existing `Atmos` light shafts and the new Temple shafts should share one instanced mesh.
