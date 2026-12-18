# Dynamic lobby backdrop: design

Project 2b of the mega-upgrade (after Foundation, UI, Maps). Research: `.superpowers/ui-rebuild/lobby-bg-research.md` in the `Arena Strike 3D UI` worktree (read-only, not committed).

## Intent
The 3D world behind the lobby is always the Meadow map. The owner wants it to follow what they pick (mode, and the level arrows in Monster Rush and Co-op), and when nothing fits, to drift slowly through other maps by itself. The lobby should feel like a window into the game you are about to play.

## Goals
- Selecting a mode or level changes the backdrop to that mode's map.
- Left alone in the lobby, the backdrop slowly moves on to a different map.
- Every change is a crossfade. No visible hitch, pop or black frame, on any quality tier.
- First load time, heat and the Foundation budgets do not get worse.

## Non-goals / anti-goals
- No new maps and no gameplay change. Collision, spawns and match start are untouched.
- No always-on extra rendering: the backdrop only does work when it changes.
- Not a video. No new large assets: the 16 existing `assets/maps/*.webp` pictures are reused.
- Must not hurt readability of the Glass deck UI over any map (bright Frost, dark Forge).

## Approaches considered
1. **Pictures only.** Crossfade the 16 map pictures behind the lobby. Zero 3D cost, safe on every device, but the backdrop is a still, so the live-world feel is lost.
2. **Live 3D only.** Rebuild the real map on every change. Most alive, but the build is synchronous (frame hitch on every arrow press) and unmeasured, so it risks Low and mid devices.
3. **Hybrid, picture-masked (recommended).** The target map's picture fades in at once. On Medium and above the real map is then rebuilt underneath, hidden by the picture, and the picture fades out to the live world. On Low and Potato the picture is the backdrop. The hitch is never seen, and weak devices cost nothing.

## Decisions (mine, for the owner to change)
- **Which map:** reuse the existing mapping (`MPIC` / `mapPic` in `js/10-ui-pages.js`): modes pick their map, Monster Rush and Co-op follow the level arrows. Meadow stays the default and what loads first, so first paint and load time are unchanged. Pictures load lazily (current and next only).
- **Tiers:** Low and Potato (`lite`): pictures only, with a very slow drift (owner's addition, 2026-12-17): a gentle zoom and pan, scale 1.00 to about 1.06, one CSS animation of 40 to 60 s on the visible picture, transform only, paused when a page covers the canvas or the tab is hidden, off under reduced motion. Medium and above: picture-masked live rebuild (the owner chose approach 3). Ultra and High get the same behaviour as Medium.
- **Debounce:** the live rebuild starts 600 ms after the last change, so clicking through arrows builds once. A change during a build cancels and restarts it.
- **Idle drift:** after 45 s with the lobby showing and no page or dialog open, the backdrop moves to the next map in a fixed tour, then every 60 s. Pictures only on Low and Potato (every 40 s). Stops when the tab is hidden, a page opens, a match starts, or reduced motion is on (then changes are instant swaps and there is no drift).
- **Effects in the lobby:** horizon ridges and terrain scenery stay; the Maps signature effects (rain, snow, ash, fireflies, lightning) are off in the lobby backdrop. Lightning in particular never flashes behind menu text.
- **Safety:** every rebuild goes through the existing `buildWorld`, which already disposes the old world. Starting a match always rebuilds, so lobby state cannot leak into play. A probe repeats 20 swaps and checks nothing leaks.

## Open question settled by measuring first
Build time of `buildWorld` per map on the mid-range profile is unmeasured. Task 1 measures it. If any map takes longer than 250 ms there, that map uses its picture on every tier.

## Checks
- Unit tests: map picking per mode and level, debounce and cancel, idle-drift rules, reduced-motion and hidden-tab stops.
- Probe: 20 swaps with no leak, no extra requests on first load, contrast of the lobby text over each of the 16 pictures and worlds.
- Budgets: load time within +1% of today, lobby frame cost per map under the existing frame budget, Low and Potato add zero draw calls.

## Left to the builder
The exact way a Monster Rush level is built as a lobby world (levels are built through the level code, not `buildWorld` by key), found in Task 1. Until traced, levels use their pictures on all tiers.
