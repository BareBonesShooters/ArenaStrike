# Lobby Backdrop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The 3D world behind the lobby follows the selected mode and Monster Rush level, drifts to other maps when left alone, and every change is a crossfade on every quality tier.

**Architecture:** One new script, `js/10g-backdrop.js`, holds three pieces: `BackdropPlan` (pure decisions: which map, debounce, drift, no DOM, time passed in), `BackdropPic` (a three-layer picture crossfade in `#bk`, between the canvas and the lobby, with a slow CSS drift on Low and Potato) and `Backdrop` (the driver: owns timers, calls `buildWorld` behind the picture, starts and stops with the lobby). Hooks: `mcHead()` reports the wanted picture id, `backdrop()` enters, `show("")` and `Title.begin()` leave. `MapFx.quiet(true)` wraps the lobby build so signature effects and lightning never exist in the lobby.

**Tech Stack:** Plain browser JS (classic scripts, no modules), three.js 0.187, CSS, `node --test` with `vm` (pattern: `tests/mapfx.test.cjs`), Playwright probes through `tools/lib/browser.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-16-lobby-backdrop-design.md` (research, read-only: `Arena Strike 3D UI/.superpowers/ui-rebuild/lobby-bg-research.md`).

## Global Constraints

- Debounce: the live rebuild starts 600 ms after the last change; a change during a build or warm-up cancels and restarts it. The picture fade-in (420 ms) must finish inside that 600 ms.
- Idle drift: first move after 45 s with the lobby showing and no page or dialog open, then every 60 s; on Low and Potato (pictures only) every 40 s after the first. Stops when the tab is hidden, a page or dialog opens, or a match starts.
- Rebuild limit: any map whose `buildWorld` takes longer than 250 ms on the mid profile (`openGame({tier:2, throttle:4})`) uses its picture on every tier (Task 1 decides the list).
- Tiers: Low and Potato (`body.lite`) show pictures only and never rebuild; Medium, High and Ultra use the picture-masked live rebuild (picture fades in, `buildWorld` runs underneath, picture fades out to the live world).
- Meadow stays the default and what loads first. No `assets/maps/` request before the lobby is entered. First-load request count: today's 81 plus exactly the one new script, and load time (`npm run load`, `ttPlayableMs`) within +1% of main a485b6f measured back to back.
- Low and Potato add zero draw calls and zero triangles (`npm run perf`, `probe-maps`, `tools/maps-budget.json` unchanged). Medium and above stay inside the existing budgets.
- Assets: reuse the 16 existing `assets/maps/*.webp` (8 `lv-*` and 8 outdoor); no new large assets. No gameplay, collision, spawn or match-start change; starting a match always rebuilds.
- Readability: the Glass deck text must keep 4.5:1 over every one of the 16 maps, picture and live world.
- Reduced motion (`prefers-reduced-motion: reduce` or `body.reduce-motion`): swaps are instant, no drift, no picture motion.
- Lightning never runs in the lobby on any tier. Horizon ridges and terrain scenery stay; rain, snow, ash, fireflies, sand, mirage, bubbles, footprints, vines, shafts and lightning are off in the lobby build (the liquid floor of Forge and Swamp stays).
- Picture drift (Low and Potato, and any map shown as a held picture): CSS `transform` only (scale 1.00 to 1.06, shift at most 2%, always within the scale overscan), no `filter`, no blur, one `animation` on the single visible picture layer in steady state, 40 to 60 s per cycle, `ease-in-out`, `alternate`, `animation-play-state: paused` under `body.pg-open` or a hidden tab, none under reduced motion. No JS per frame. The transient picture that masks a live rebuild on Medium and above does not drift.

## Review Focus

1. Idle drift moves the backdrop away from the selected mode, then something unrelated re-runs `lobbyUI()` (coins, name, claim): the backdrop must not snap back. Pinned in Task 2 (selection dedupe test).
2. Mashing the level arrows 20 times in a second, or flipping modes during a build or the shader warm-up: one build for the last choice, the picture always ends on the last choice. Pinned in Tasks 2 and 4.
3. The picture fails to load (offline, cache miss): no blank frame and no wrong map's picture; the live world shows. Pinned in Task 3.
4. Starting a match, opening a page, or hiding the tab with a build or timer pending: nothing fires into the match, `MapFx.quiet` is never left on even if `buildWorld` throws. Pinned in Tasks 2 and 4.
5. Switching quality (Low to Medium) or toggling reduced motion while the lobby is open: the next change follows the new rules, drift stops at once. Pinned in Tasks 2 and 3.

## Findings that shape the tasks (read first)

- Request count: any new `js/*.js` is one more first-load request (script plus preload link), so the code goes in one new file, not two, and the probe expects 82, not 81.
- `goLobby()` calls `lobbyUI()` (which reaches `mcHead()`) before `backdrop()`, and `lobbyUI()` already runs at boot behind the title. So `want()` must only record until `enter()` is called by `backdrop()`; this is also what keeps `assets/maps/` out of first load.
- `mcPic()` returns early on `body.lite` and `tools/probe-lobby.mjs` asserts nothing under `assets/maps` is fetched on Low. The backdrop layer is separate and does fetch on Low after a change; that probe line is updated in Task 3, the mode-card banner keeps no picture on Low.
- A Monster Rush level builds through `buildWorld("lv_<id>", seed, {waves:true, level:"<id>"})` (js/06-game-modes.js `newRound` and `stageChange`, tools/lib/scene.mjs). `LV.reg` puts `THEMES["lv_"+id]` in place at load, so the lobby can do the same; picture id `lv-hollow` maps to key `lv_hollow`.
- The pictures are 800x186 banner crops (4.3:1). As a full-screen `object-fit: cover` backdrop they are about 3.9x upscaled and show roughly 41% of their width on 16:9; they will look soft. It sits behind blurred glass; Task 3 looks at it and records the result. New 16:9 pictures would be new assets, so that is an owner decision, not part of this plan.
- Lightning (`MapFx.lightning`) runs on every tier (no geometry), so "off in the lobby" needs a switch, not just the Low rule. `MapFx` has none today (Task 4).
- `loop()` returns while `Warm.busy`; after `buildWorld` the picture may fade out only once `Warm.busy` is false and two frames have drawn.

## File Structure

- Create `js/10g-backdrop.js`: `BackdropPlan`, `BackdropPic`, `Backdrop`.
- Modify `index.html` (markup `#bk`, data-src and preload for 10g), `css/ui-v6.css` (`#bk` rules and drift), `js/10-ui-pages.js` (`mcHead` hook, `show`/`goLobby` leave and enter), `js/11-main-loop.js` (`backdrop()` and `begin()` hooks), `js/03d-mapfx.js` (`quiet`).
- Create `tools/probe-build-time.mjs`, `tools/probe-backdrop.mjs`, `docs/lobby-backdrop/README.md`, `docs/lobby-backdrop/build-times.json`.
- Tests: create `tests/backdrop-plan.test.cjs`, `tests/backdrop-pic.test.cjs`, `tests/backdrop-live.test.cjs`; modify `tests/mapfx.test.cjs`.
- Modify `tools/probe-lobby.mjs` (Low assertion), `tools/finish.mjs` (add probe-backdrop), `tools/load-baseline.json` (82 requests).

## Testing rule for every task

While iterating run only the targeted test or probe named in the step (`node --test tests/<file>.test.cjs`, `node tools/probe-backdrop.mjs --only <name>`). Do not run `npm run finish`, `npm run perf` or `npm run smoke` until Task 6. Each task commits with `git add -- <its files> && git commit -m "<msg>" -- <its files>`, message ending with a blank line and `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

---

### Task 1: Measure build time per map and trace how a level builds a lobby world

**Files:**
- Create: `tools/probe-build-time.mjs`, `docs/lobby-backdrop/README.md`, `docs/lobby-backdrop/build-times.json`

**Interfaces:**
- Consumes: `openGame`, `freezeLoop` (`tools/lib/browser.mjs`), `MAPS`, `TIER_NAMES` (`tools/lib/scene.mjs`), page globals `buildWorld`, `Warm`, `Q`.
- Produces: `docs/lobby-backdrop/build-times.json` = `{profile:"tier2 throttle4", limitMs:250, maps:{"<picId>":{ms:number, warmMs:number}}, slow:string[]}` where picture ids are the 16 asset ids (`meadow`, `ruin`, `lv-hollow`, ...); Task 2 copies `slow` into `BackdropPlan.SLOW`. CLI: `node tools/probe-build-time.mjs [--tiers 2,0] [--runs 5] [--check]` (`--check` exits 1 when `slow` differs from `BackdropPlan.SLOW` in `js/10g-backdrop.js`, usable once Task 2 exists).

- [ ] **Step 1: Write the tool.** For each tier in `--tiers` (default `2` then `0`) call `openGame({tier, throttle:4})`, `freezeLoop`, then for each of the 16 picture ids evaluate in the page: `buildWorld(key, 918273, opt)` with key/opt from the id (`lv-x` -> `"lv_x"`, `{waves:true, level:"x"}`; outdoor -> id, `{}`), timing it with `performance.now()`; one discarded warm-up build per map, then `--runs` (default 5), median; then `warmMs` = time until `Warm.busy` is false (poll every 10 ms, cap 3 s). Print one line per map and the `slow` list (median `ms` above 250 on tier 2), write the JSON (tier 2 numbers; also print tier 0 for information).
- [ ] **Step 2: Run it.** `node tools/probe-build-time.mjs`. Expected: 16 rows, no page errors, JSON written. Note the slowest three maps.
- [ ] **Step 3: Trace and write `docs/lobby-backdrop/README.md`** with sections: "How a level builds a lobby world" (key `lv_<id>`, opts `{waves:true, level:id}`, where `arenaPack` and `LVD.props` run, light caps, `Echo.set(...)` is called per build, the globals `boxes`/`WORLD` replaced, `MapFx` effects created through `c.fx`, `Warm.kick()`), "Build times" (table from the JSON, mid profile, and which maps are picture-only), and "What the code contradicts in the spec" (the findings list above). Confirm the trace with one evaluate: after `buildWorld("lv_forge",918273,{waves:true,level:"forge"})` then `buildWorld("meadow",918273,{})`, `WORLD.theme==="meadow"`, `MapFx.active()` is empty, no page error.
- [ ] **Step 4: Commit** (`tools/probe-build-time.mjs docs/lobby-backdrop`).

### Task 2: `BackdropPlan`, the pure planner

**Files:**
- Create: `js/10g-backdrop.js` (planner only for now), `tests/backdrop-plan.test.cjs`
- Modify: `index.html` (data-src after `js/10f-pause-ui.js` and before `js/11-main-loop.js`, plus `<link rel="preload" as="script">` with the same URL beside the 10f one)

**Interfaces:**
- Consumes: Task 1's `slow` list; the picture-id scheme of `mapPic()` (`lv-<id>` or an outdoor id).
- Produces (all pure, no DOM, no timers; time is a `now` number in ms; `env = {lite:boolean, reduced:boolean, hidden:boolean, idle:boolean}`, `idle` = lobby showing with no page or dialog open):
  - Constants on `BackdropPlan`: `SEED=918273`, `DEBOUNCE_MS=600`, `FADE_MS=420`, `IDLE_FIRST_MS=45000`, `IDLE_MS=60000`, `IDLE_LITE_MS=40000`, `PREFETCH_LEAD_MS=5000`, `SLOW:string[]`, `TOUR:string[]` (all 16 ids, outdoor and levels alternating, starting `meadow`).
  - `specFor(id:string) -> {id, key:string, opt:object, seed:number}`; `nextInTour(id:string) -> string` (wraps; an id not in the tour gives `TOUR[0]`).
  - `create({slow?:Iterable<string>}) -> plan` with `enter(now, liveId="meadow") -> Effect[]`, `leave() -> void`, `want(id, now, env) -> Effect[]`, `tick(now, env) -> Effect[]`, `built(now) -> void`, `settled(now, env) -> Effect[]`, `activity(now) -> void`, `nextAt() -> number|null` (earliest of rebuild, prefetch, drift deadline), `state` (`{entered, liveId, shownId, wantId, selId, rebuildAt, idleAt, warm}`).
  - `Effect = {do:"pic", id, instant:boolean, hold:boolean} | {do:"live", instant:boolean} | {do:"build", id} | {do:"prefetch", id}`; `hold` is true when the picture is the backdrop to stay (lite, or a `SLOW` map).

Rules to implement: `want` before `enter` only records `selId` and `wantId` (no effects). `want` with the same `selId` is a no-op (Review Focus 1); otherwise it resets the drift clock and re-targets. Re-target to the live map: `live` effect (or none while `warm`, `settled` will emit it) and clear any pending rebuild; to another map: a `pic` effect, and unless lite or slow `rebuildAt=now+600`. `tick` returns `build` when `rebuildAt` is due and the tab is not hidden, then the driver calls `built`; `built` sets `liveId` to the built id and `warm=true`; `settled` returns `live` only if `wantId===liveId`. Drift: runs only while `env.idle && !env.hidden && !env.reduced`, otherwise the timer is cleared and restarts fresh when conditions return; first move after 45 s, then 60 s (40 s lite); a `prefetch` effect for the next tour id 5 s before; the move is `nextInTour(wantId)`, does not touch `selId`, and is postponed 5 s while a rebuild is pending or `warm`; `activity` and `want` reset it to the first interval. `leave` forgets `liveId` and all timers but keeps `selId`, so the next `enter` re-targets the selection. `reduced` makes `instant:true` on `pic`/`live`.

- [ ] **Step 1: Write the failing tests** in `tests/backdrop-plan.test.cjs`, loading `js/10g-backdrop.js` in a `vm` context and appending `;globalThis.BackdropPlan=BackdropPlan;`. Tests by name (assertions use the constants above):
  - `specFor maps every one of the 16 assets/maps files to a THEMES key that exists`: ids from `fs.readdirSync("assets/maps")`; `lv-forge` -> `{key:"lv_forge", opt:{waves:true, level:"forge"}}`, `meadow` -> `{key:"meadow", opt:{}}`; keys checked against the `THEMES` names in `js/03-world.js` plus `lv_`+`LV_ORDER`.
  - `the tour holds each of the 16 ids once and wraps`.
  - `want before enter records and enter then targets it`; `want records nothing visible during boot` (no effects before `enter`).
  - `a different map shows its picture at once and builds at exactly 600 ms after the last change`; `20 wants inside one second give one build for the last id` (Review Focus 2); `a want during warm-up cancels the settled fade and schedules a new build`.
  - `lite never builds and holds the picture; a SLOW map never builds on any tier`; `back to the live map fades to live and cancels the rebuild`.
  - `same selection again does not move a drifted backdrop` (Review Focus 1); `a quality change between calls follows the new env` (Review Focus 5).
  - `drift: first move at 45 s, next at 60 s, 40 s on lite, never while hidden, not idle, reduced, building or warm; prefetch lands 5 s before; activity and want restart the 45 s`; `nextAt returns the earliest deadline and null when nothing is pending`.
  - `leave clears timers; a tick after leave returns nothing`; `reduced makes pic and live instant and stops drift`.
- [ ] **Step 2: Run** `node --test tests/backdrop-plan.test.cjs`. Expected: FAIL (file missing).
- [ ] **Step 3: Implement** `js/10g-backdrop.js` (planner section, header comment in the project's style) and wire `index.html`; `BackdropPlan.SLOW` copies Task 1's list. Add one assertion to the test that `index.html` loads `10g` after `10f` and before `11-main-loop`, with a matching preload.
- [ ] **Step 4: Run** `node --test tests/backdrop-plan.test.cjs` and `node tools/check.mjs`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 3: The picture layer behind the lobby on every tier, with the Low and Potato drift

**Files:**
- Modify: `js/10g-backdrop.js` (add `BackdropPic` and the driver's picture half of `Backdrop`), `index.html` (markup), `css/ui-v6.css`, `js/10-ui-pages.js` (`mcHead` hook), `js/11-main-loop.js` (`backdrop()` hook), `tools/probe-lobby.mjs`
- Create: `tests/backdrop-pic.test.cjs`, `tools/probe-backdrop.mjs`

**Interfaces:**
- Consumes: `BackdropPlan` from Task 2.
- Produces: `BackdropPic.create(root) -> {show(id,{instant,hold}), clear({instant}), prefetch(id), pause(on:boolean), top():string|null, onfail:null|(id)=>void}`; `Backdrop.want(id)`, `Backdrop.enter()`, `Backdrop.leave()`, `Backdrop.activity()`, `Backdrop.state()` (this task drives pictures only; the `build` effect is ignored until Task 4). Markup: `<div id="bk" aria-hidden="true">` with three `<img class="bk-pic" alt="" decoding="async" draggable="false">` placed in `index.html` after the other fixed layers, no `src`, so nothing is fetched at boot.

- [ ] **Step 1: Write the failing tests** in `tests/backdrop-pic.test.cjs` (fake elements with `classList`, `getAttribute`, `src`, manual `onload`/`onerror`):
  - `show sets the src only when called, never at create`; `a second show crossfades on a free layer and the first is hidden once covered`; `three changes inside one fade finish the middle one`.
  - `a failed picture clears every layer and calls onfail with that id, never leaving another map's picture` (Review Focus 3).
  - `reduced motion and instant:true swap with no fade class`; `hold adds the .hold class to the top layer only and removes it from a layer once it is hidden`; `prefetch fetches one image once`.
  - CSS tests reading `css/ui-v6.css` (comments stripped), for the rules of `.bk-pic`: `the only animated properties are transform and opacity` (parse the `@keyframes bkdrift`: every declaration is `transform`, scale between 1 and 1.06, translate at most 2% and at most half of `scale-1` in percent); `no filter, backdrop-filter, blur or box-shadow` in `#bk` rules; `animation duration 40s to 60s, ease-in-out, alternate, infinite`; `the drift sits inside @media (prefers-reduced-motion: no-preference)` (the existing `tests/ui-motion.test.cjs` requires that for any animation) and `body.reduce-motion` sets `animation:none`; `body.pg-open #bk .bk-pic` and `#bk.paused .bk-pic` set `animation-play-state: paused`; `#bk` is `position:fixed`, `z-index` 0, below `#lobby` (20), and `pointer-events:none`.
- [ ] **Step 2: Run** `node --test tests/backdrop-pic.test.cjs tests/ui-motion.test.cjs`. Expected: FAIL.
- [ ] **Step 3: Implement `BackdropPic`** in `js/10g-backdrop.js`, reusing the `mcPic()` three-layer idea (a new, smaller implementation; do not refactor `mcPic`). Fade is opacity only, `--bk-fade: 420ms`. Only the top layer carries `.hold`; an outgoing layer keeps its animation until hidden so it does not jump mid-fade, so exactly one layer animates in steady state.
- [ ] **Step 4: Implement the CSS** in `css/ui-v6.css`: `#bk` rules, `.bk-pic` (`object-fit:cover; object-position:50% 45%; opacity:0`, `will-change: transform` only on `.hold`), a dark scrim `#bk::after` (vertical gradient, strength tuned in Task 6), `@keyframes bkdrift` (`scale(1) translate3d(0,0,0)` to `scale(1.06) translate3d(-2%,-1.5%,0)`), `.bk-pic.hold{animation:bkdrift 50s ease-in-out infinite alternate}` inside the no-preference gate, the pause and reduced-motion rules from the tests. If `tests/ui-contract.test.cjs` complains about the new ids, add `bk` to `tools/lib/ui-contract.json`.
- [ ] **Step 5: Implement the `Backdrop` picture half and hooks.** `Backdrop.want(id)` forwards to the plan with `env` read from the page (`body.lite`, reduced motion via `matchMedia` or `body.reduce-motion`, `document.hidden`, idle = `view==="lobby" && state==="lobby" && !body.pg-open && !MenuNav.modalOpen(document)`), applies `pic`, `live` and `prefetch` effects to `BackdropPic`, and re-arms one `setTimeout` for `plan.nextAt()` (no polling). `visibilitychange` toggles `#bk.paused`. Hooks: `mcHead()` calls `Backdrop.want(mapPic(sel,lvPreview))` once at its end; `backdrop()` ends with `Backdrop.enter()`; `show("")` and `Title.begin()` call `Backdrop.leave()` (also hide `#bk`); `pointerdown` and `keydown` on `document` call `Backdrop.activity()`. `Backdrop.enter()` re-reads `lite` so a quality change is picked up.
- [ ] **Step 6: Probe** `tools/probe-backdrop.mjs` (same style as `probe-lobby.mjs`: `PASS/FAIL` lines, exit 1 on failure; `--only <name>`), checks `pic-boot` (zero `assets/maps/` requests until the lobby is entered), `pic-low` (on Low, selecting a mode shows that mode's picture on `#bk` with at most current and next fetched, no failed request), `drift-low` (the one `.top.hold` layer has computed `animation-name: bkdrift`, `element.getAnimations().length===1` over `#bk`, `getComputedStyle(...).filter==="none"` on `#bk` and its children; animation-play-state paused while `body.pg-open`; paused after a faked `visibilitychange` to hidden; `page.emulateMedia({reducedMotion:"reduce"})` gives `animation-name: none` and a mode change swaps with no fade; no `requestAnimationFrame` callbacks added by the backdrop while idle). Update `tools/probe-lobby.mjs`: the Low assertion "nothing under assets/maps fetched" now means no request at boot and none from the mode-card banner (`#mchead`), while `#bk` fetches are allowed after a change.
- [ ] **Step 7: Look at it.** Run `node tools/probe-backdrop.mjs --only pic-low`, open a Low screenshot at 1280x720 for `lv-forge` and `meadow`, and note in `docs/lobby-backdrop/README.md` how soft the upscaled banner looks (Findings list). Tune only the scrim here.
- [ ] **Step 8: Run** `node --test tests/backdrop-pic.test.cjs tests/ui-motion.test.cjs tests/ui-contract.test.cjs tests/map-pics.test.cjs` and `node tools/probe-backdrop.mjs --only pic-boot,pic-low,drift-low`. Expected: PASS.
- [ ] **Step 9: Commit.**

### Task 4: Picture-masked live rebuild on Medium and above

**Files:**
- Modify: `js/10g-backdrop.js` (driver build half), `js/03d-mapfx.js` (`quiet`), `tests/mapfx.test.cjs`, `tools/probe-backdrop.mjs`
- Create: `tests/backdrop-live.test.cjs`

**Interfaces:**
- Consumes: `BackdropPlan` effects `build`, `live`; page globals `buildWorld`, `clearEnts`, `Fx`, `Warm`, `MapFx`.
- Produces: `MapFx.quiet(on:boolean) -> void`: while on, `weather`, `streaks`, `band`, `bubbles`, `footprints`, `vines`, `shafts` return `null` and `lightning` returns the inert `{frame(){}}` stub, on every tier; `liquid` is unchanged. `Backdrop.lastBuildMs:number`.

- [ ] **Step 1: Write the failing tests.** In `tests/mapfx.test.cjs`: `quiet(true) makes weather and lightning inert on every tier and registers nothing`, `quiet(false) restores them`, `quiet does not change liquid`. In `tests/backdrop-live.test.cjs` (vm, fake `buildWorld`, `clearEnts`, `Fx`, `Warm`, `MapFx`, `document`, `performance`, fake timers driven by hand): `a build effect calls buildWorld with specFor(id) and MapFx.quiet(true) around it, then quiet(false)`; `quiet is false again when buildWorld throws and the picture stays` (Review Focus 4); `the picture fades out only after Warm.busy is false and two frames`; `a want during warm-up keeps the picture and restarts the 600 ms`; `leave cancels a pending rebuild and a later timer does nothing`; `a hidden tab defers the build until visible`; `Low never calls buildWorld`; `lastBuildMs is recorded`.
- [ ] **Step 2: Run** `node --test tests/mapfx.test.cjs tests/backdrop-live.test.cjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `MapFx.quiet` (a module-level flag checked first in each listed function, exported) and the driver's `build` handling in `Backdrop`: `clearEnts(); Fx.clear();` then `buildWorld(spec.key, spec.seed, spec.opt)` inside `try/finally` for `quiet`, `plan.built(now)`, then wait for `Warm` and two `requestAnimationFrame`s, then `plan.settled(now, env)` and apply its effects. Camera and fov are left to the existing lobby loop (fov 58 already set by `backdrop()`).
- [ ] **Step 4: Probe.** Add to `tools/probe-backdrop.mjs` on Medium: `live-follow` (for `waves` levels 1 to 8 and each other mode, after the debounce and settle `WORLD.theme` equals the spec key and `#bk` has no visible layer), `live-effects` (after each lobby build `MapFx.active()` contains no name other than `liquid`, and no lightning on Spire), `live-cancel` (20 arrow presses in 1 s give one `buildWorld` call by wrapping the global), `live-match` (starting a match after a lobby build leaves `MapFx.active()` equal to a fresh match, and `Backdrop.state()` not entered). Run `node tools/probe-backdrop.mjs --only live-follow,live-effects,live-cancel,live-match` and `node tools/probe-maps.mjs --maps lv:spire,meadow --tiers 2 --only-collision`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: Idle drift in the driver

**Files:**
- Modify: `js/10g-backdrop.js` (driver), `tests/backdrop-live.test.cjs`, `tools/probe-backdrop.mjs`

**Interfaces:**
- Consumes: `plan.tick`, `nextAt`, effects `prefetch`, `pic`, `build` from drift.
- Produces: the driver applies drift moves through the same path as a UI change (one code path), and `Backdrop.state().drifted` counts moves.

- [ ] **Step 1: Write the failing tests** (fake clock): `after 45 s idle the driver shows the next tour map and rebuilds on Medium`; `on lite the move is a picture only, then every 40 s`; `a page opening resets the clock; the tab hidden stops it; reduced motion has no drift`; `the prefetch fires 5 s before and fetches one image`; `no timer is armed while not entered`.
- [ ] **Step 2: Run** `node --test tests/backdrop-live.test.cjs`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement** the `env.idle` read and re-arming after each effect batch, and an `Backdrop.state()` read-out for the probe. Add a debug hook `Tune.n("backdrop.idleScale",1,0.001,1)` multiplying the idle intervals so the probe can run a drift in seconds (production value 1).
- [ ] **Step 4: Probe** `drift-live` (scale the intervals, Medium: `WORLD.theme` moves to the next tour map and the selection `sel` is unchanged; `lobbyUI()` afterwards does not snap it back) and `drift-low` extension (Low: pictures change, `buildWorld` never called). Run `node tools/probe-backdrop.mjs --only drift-live,drift-low`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 6: Budgets, readability, load time, results, then the full gate

**Files:**
- Modify: `tools/probe-backdrop.mjs`, `tools/finish.mjs` (X, `tools/load-baseline.json` (requests 82 after measuring), `css/ui-v6.css` (scrim only if contrast needs it), `docs/lobby-backdrop/README.md`

**Interfaces:**
- Consumes: everything above. Produces: the results section in `docs/lobby-backdrop/README.md` and a green `npm run finish`.

- [ ] **Step 1: Leak probe.** Add `leak-20`: on Medium do 20 swaps through the tour, `settled` each; geometries, textures, `sc.children` and `MapFx.active()` after returning to the first map equal the first reading (same method as `rebuild-leak` in `tools/probe-maps.mjs`), and `rd.info.memory` does not grow. Run `node tools/probe-backdrop.mjs --only leak-20`.
- [ ] **Step 2: Contrast probe.** Add `contrast`: for each of the 16 maps, on Low (picture) and Medium (live world, camera as in the lobby), hide the glyphs as `bannerContrast()` does in `tools/probe-lobby.mjs`, sample the brightest pixel behind every visible text box in `#lobby` and `#topbar`, and require 4.5:1 against the ink colour, at 1440x900 and 390x844. If any map fails, raise the `#bk::after` scrim or the existing `#lobby` background gradient in `css/ui-v6.css` and rerun; record the worst ratio per map in the README.
- [ ] **Step 3: Budgets.** Add `zero-draw`: on Low and Potato `rd.info.render.calls` and `.triangles` in the lobby with a picture shown equal the baseline of the same lobby without the backdrop code (read from `tools/perf-baseline.json` `low meadow overview` and `potato meadow overview`), and `Backdrop` made no `buildWorld` call. Add `build-limit`: `node tools/probe-build-time.mjs --check` passes. Run `node tools/probe-backdrop.mjs --only leak-20,contrast,zero-draw,build-limit`.
- [ ] **Step 4: Load time and requests.** Build main and this branch: `git archive a485b6f | tar -x -C <scratch>/base-src`, `node tools/build-site.mjs --src <scratch>/base-src --out <scratch>/base --sha a485b6f` and the same for the working tree into `<scratch>/new`; then `node tools/loadprobe.mjs --dir <scratch>/base --profiles desktop,mid --runs 5` and the same with `--dir <scratch>/new`, alternating. Pass: `requests` is base plus 1, `ttPlayableMs` median within +1% on `desktop` and `mid` (a larger gap on a noisy run is rerun, not waved through), no `assets/maps` in the request list. Update `tools/load-baseline.json` requests to 82 only after this passes.
- [ ] **Step 5: Results README.** Append to `docs/lobby-backdrop/README.md`: what changed in plain words, build-time table, draw calls on Low and Potato, 20-swap leak numbers, contrast table, load numbers, the picture-softness note, and decisions the owner may change (fade 420 ms, tour order, 40 s first drift on lite is 45 s, liquid kept).
- [ ] **Step 6: Run the full gate once.** `npm run finish` (stop at the first failure, fix, rerun). Expected: `finish: all gates passed`. Review `shots/report.html` for lobby or map pictures that changed (none should). Run `graphify update .` if `graphify-out/graph.json` exists.
- [ ] **Step 7: Commit** all touched files, listed explicitly.

---

## Self-review (done before commit)

- Spec coverage: map follows mode and level (T2, T3 hook, T4); idle drift and its stop rules (T2, T5); crossfade on every tier and instant swap under reduced motion (T3); picture-masked rebuild, signature effects and lightning off, cancel on change (T4); Low and Potato pictures only, zero extra draw calls (T3, T6); 250 ms limit measured and applied (T1, T2); load time, first-load requests, leak probe, contrast, 16 reused pictures, no new assets (T6); level build trace left to the builder (T1). Owner addition (slow picture drift on Low and Potato, transform only, paused under pages and hidden tabs, off under reduced motion) is in Global Constraints and tested in T3.
- Names used across tasks: `BackdropPlan`, `BackdropPic`, `Backdrop`, `MapFx.quiet`, `specFor`, `nextInTour`, `create`, `enter`, `leave`, `want`, `tick`, `built`, `settled`, `activity`, `nextAt`, `SLOW`, `TOUR`; effects `pic`, `live`, `build`, `prefetch` identical everywhere.
- Proportion: the plan carries decisions (names, signatures, values, tests), not bodies.
