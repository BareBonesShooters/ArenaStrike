# UI rebuild, Phase B: pause, mobile lobby fixes, the other pages, the HUD

Status: **draft for owner review 2026-12-13**. Branch `ui-rebuild` (Phase A done, last commit `54b4335`). Builds on `2026-12-12-ui-phase-a-design.md` (tokens, top bar, key-hint bar, MenuNav, blur budget). Evidence: `.superpowers/ui-rebuild/feature-inventory.md` (sections 3.x, 7), the three boards in `.superpowers/ui-rebuild/targets/` (`Glass-deck-v6-lobby`, `-shop`, `-hud`), `docs/ui-phase-a/README.md`, `docs/ui-phase-a/style-compare/`. Code facts below were read from the tree at `54b4335` (line numbers drift; builders grep).

## Style authority: the owner's own words (binding)

These are quoted, not paraphrased. Every task and every review is judged against them.

- "Console deck UX structure with the Refined glass look".
- Translucent olive-khaki liquid glass with rim light; "more transparent, slight army feel"; "sleek, not blocky or basic"; small refined icons; orange accent (`#FF7A1A`).
- "include elements of the actual app instead of just throwing the whole app away (specifically the features it has not styling or ux)".
- "include animations when building it".
- HUD: "i liked the cleaner hud of v4 but i want a bit more info v5 gives with the still gameified feel"; "use console deck layout and gameify the hud a tiny bit with the shots or damage"; accurate radar like the real game; keep the real game's HUD layout.
- Rejected looks: Living world, Arena poster, anything blocky.

## Intent

Phase A restyled the two screens a session starts in. Phase B finishes the product: the screen every player meets mid-match (pause), the phone problems the owner reported, every remaining page, and the in-match HUD. When Phase B ends no screen of the game looks like the old navy build, and nothing the game could do before is gone.

## Anti-goals

- No gameplay, balance, map, bot or save-rule change. The only game-code edits allowed are the ones named in a task (pause and resume logic in `js/05-player-input.js`, HUD data plumbing in `js/07-actions-update-hud.js`); each is listed under that task's Files.
- No new fonts, no outside hosts, no new dependency. No change to what the game loop draws in the 3D world (so `tools/perf.mjs` stays at 0 over budget by construction; HUD cost is guarded by its own probe, see Performance).
- No rename of any id, `data-a`, `PG` key, `data-account-*` attribute or save key. New ones are additive and listed in `tools/lib/ui-contract.json` in the same commit.
- No blocky panels, no ornament, no full-screen blur, no always-on animation.
- No invented numbers: every figure on screen comes from game data (Phase A lesson, risk 10).

## Constraints (inherited, restated)

Text over glass 4.5:1 (large text, 24 px or 18.66 px bold and up, 3:1, the WCAG rule); touch targets 44 px; visible focus ring (`2px #FF7A1A`, offset 3); `prefers-reduced-motion` and `prefers-reduced-transparency` respected; Low and Potato (`body.lite`) cheap; animations `transform` and `opacity` only, 150 to 300 ms, interruptible, never block input; glass budget at most 2 blurred panels per screen, solid fallback under `@supports not`, reduced transparency, `body.lite` and phones; `body.pg-open` and the opaque-`#pg` rule untouched; no new outside hosts.

## Approaches considered

| # | Approach | Verdict |
|---|---|---|
| A | One big restyle commit per phase, all pages and HUD together | Rejected. Unreviewable; one regression blocks everything; the HUD and the pause menu have opposite risk profiles (live frame time versus focus handling). |
| B | Per-page bespoke CSS, copied from the shop | Rejected. Eleven pages would each own their primitives and drift; the Phase A style-fidelity pass showed how easily one stray old rule ("nothing matches style") undoes a page. |
| C (**chosen**) | Shared page primitives once (`css/ui-v6-pages.css`: sheet header, section card, row, chip, segmented control, state block), then pages in groups, pause first, HUD last, each task independently shippable, one pause behaviour task before the restyle so the logic is reviewed on its own | Matches the owner's order, keeps each review small, and the HUD (the only per-frame surface) lands when every other surface is stable. |

## Per-screen decisions

### 1. Pause screen (`#ps`): audit, then fix (Tasks 1 and 2)

**Audit first** (Task 1, Step 1, saved as `docs/ui-phase-b/pause-audit.md`, lenses design-critique, interaction-design, accessibility-audit). Findings already known from reading the code, which the audit confirms and extends:

| # | Finding | Evidence | Fix |
|---|---|---|---|
| P1 | **A gamepad can open the pause menu (Start, button 9) but cannot do anything in it.** In-match pad code returns early when `state!=="play"`, and `MenuNav.isActive` allows only `lobby` and `pg`. | `js/05-player-input.js` pad `frame`, `js/10e-menu-nav.js` `isActive` | `MenuNav` becomes active for `view==="ps"` while `state==="pause"`; A presses, B and Start resume, d-pad and stick move focus. |
| P2 | **Restart run (parkour) is one click, no confirm.** Leave match already arms for 3 s and says "Press again to leave" (`leaveMatch`, `disarmLeave`), so the two destructive buttons behave differently. | `js/05-player-input.js` | One shared confirm helper: first press arms (label changes, drain bar, `aria-live` line), second press after 400 ms confirms, 3 s or any other action disarms. The 400 ms guard means a double-click never confirms. |
| P3 | **No focus trap.** `#ps` is `role="dialog" aria-modal`, but Tab walks out into `#hud` and the touch controls; focus does not move into the dialog on open. | `index.html` `#ps`, `pauseGame()` | Focus Resume on open (ring only after a keyboard or pad press), Tab and Shift+Tab cycle inside the dialog (and inside `#mapov` while the map is open). |
| P4 | **Settings are one long scroll** (three groups, nine controls) next to a second card. On 844x390 the whole screen scrolls. | `index.html` `.pset` | Tabs Controls, Audio, Display (roving tabindex, arrows, `aria-selected`); every input stays in the DOM so ids, `data-i` and `syncSliders()` keep working. |
| P5 | **The 3-second resume countdown is a 1.6 rem flash of "3", "2", "1" at 22% height**, no word, easy to miss on a phone, and the "A 3 second countdown..." caption is read before pressing Resume, not during. | `resume()` calls `flash("3",500)`; `hudFrame` calls `flash(c,500)` | Large centred numeral with a ring and the word "Resuming" (transform and opacity only), announced once through the existing `#msg`/status region; caption shortened. |
| P6 | **The screen says almost nothing about the run.** `#pmeta` shows map pills only. | `pauseMeta()` | A run line from real counters (mode, wave or score, kills, time) shown only for fields the mode really has. |
| P7 | **Esc resumes at once, then freezes the player for 3 s**: a stray Esc during a fight costs 3 s of being a target. | `resume()` sets `P.fz` | Kept as is (gameplay rule, out of scope); the audit records it and the countdown (P5) makes it legible. Listed under "not changed". |
| P8 | Leaving a party or online match as host ends it for everyone (`exitMatch` broadcasts `back`), but the label says only "Leave match". | `js/09-party-online.js` `exitMatch` | When the player is host in a party, the armed label reads that it ends the match for all (copy via ux-writing; builder confirms the condition from `Net`). |
| P9 | `Quit` has no button in `#ps`: the owner's "Quit" is `Leave match` (`#pleave`, `data-a="pleave"`); `ACT.quit` is used by the end screen and custom battles. | `index.html`, `ACT` | Keep both names; the label stays "Leave match" (it says what happens). |

**Layout (1440x900 reference).** One blurred deck (`#ps > .glass.pdeck`, 920 wide, radius 26) over the frozen world: left column 340 px with eyebrow "Paused", Bungee title, run line and `#pmeta` pills, then the action list; right column the settings tabs. `#pq` (daily quests) stays a separate element but becomes a solid pill card under the deck (collapsed by default under 760 px window height). Blurred panels: 1. The action list, top to bottom: **Resume** (primary pill, orange gradient, `Esc` key tag), **Map** (`M`), **Restart run** (parkour only, confirm), then a quiet divider and **Leave match** (confirm, rose text, never red-filled). Phone 844x390: one column, actions in a row, tabs under it, 44 px targets, safe-area padding; 390x844: stacked, Resume sticky at the bottom above the safe area.

**Keys.** Esc, gamepad B and Start: resume (Esc closes the map first if it is open, as today). Enter and A: press the focused control. Arrows, d-pad, stick: move focus; Left and Right on the tab row change tab. Q and E are not used here (they have no meaning in pause). Key-hint bar inside the deck: Esc Resume, M Map, arrows Move, with pad glyphs after a pad press.

**Motion.** Open: deck opacity and `translateY(8px)` to 0 with `scale(.985)`, 180 ms, `--ease-out` (replaces the `psin` keyframes; keyboard opens use the shorter 120 ms fade that exists today). Tab panels cross-fade (opacity, 150 ms). Confirm: a 3 s `scaleX` drain bar on the armed button (`transform-origin:left`, linear); under reduced motion the bar is static and the text states the 3 s window. Countdown numeral: `scale(1.15)` to 1 and opacity, 500 ms per digit, replayed each second. **Close is instant, by design**: Resume must never wait on a fade, and the 3 s freeze plus the countdown is the visible hand-back. This is the one place the owner's "open/close animation" is answered with open plus countdown only; flagged in the plan's report.

### 2. Lobby mobile fixes (Task 3)

Owner-reported: (a) 390x844 sticky PLAY (`.mc-act`) covers the Easy and Medium difficulty pills; (b) the top tab row clips "Index" at the right edge; (c) 844x390 is cramped, PLAY sits under the big title before the difficulty choices. Parked from Phase A: (d) card content shows under the hint bar; (e) sticky PLAY covers pills at 1366x657.

Decisions: one rule for all of them, enforced by one probe check: **at scroll 0 no control of the mode card is partly covered by the sticky bar, and every control can be scrolled to a place the bar does not cover**; at 390x844 and 375x667 (new stress viewport) the difficulty pills, Solo/Party and PLAY are all visible without scrolling.

- (a, e) The banner height becomes `clamp(72px, 14dvh, 124px)`; on viewports under 760 px tall the mode description collapses to one line; the sticky bar is 64 px (was about 84). Difficulty pills sit above the bar, not under it.
- (b) The tab row gets `scroll-snap-type:x proximity`, a right-edge fade (`mask-image`, no blur) shown only while more tabs are off screen, and `UIChrome.sync()` scrolls the active tab into view (`scrollIntoView({inline:"nearest"})`, instant under reduced motion). A tab is never cut without the fade; at the end of the scroll every tab is whole.
- (c) Landscape under 500 px tall: the mode name row and PLAY share one header row (PLAY right-aligned, 44 px), the difficulty pills are directly under it, the description is hidden, the mode list narrows to 200 px. Nothing overlaps (pairwise rectangle test).
- (d) On desktop `#lobby` ends at the top of the hint bar (the scroller is clipped there), so nothing scrolls under it; the hint bar keeps its see-through look over the world only.

### 3. Shared page primitives (inside Task 4)

`css/ui-v6-pages.css`, scoped on `#pg[data-pg]` so the shop keeps its own rules. The page sheet becomes the one blurred panel of every page (same recipe as the shop sheet, same solid fallbacks). Header: caps breadcrumb ("Collection" / "Progress" / "Settings" / "Help"), Bungee 30 title, Back button, page actions on the right; the old coin pill `#pgc` stays hidden under the top bar as in Phase A. Primitives: `.pg-sec` (solid translucent section card, 20 radius, caps heading with a small icon), `.pg-row` (label left, control right, 56 px, hairline separator), `.pg-chip` and `.pg-seg` (the shop's chip and segmented look), `.pg-state` (loading skeleton, empty, error with a Retry button; used only where a page can really be in that state), `.pg-kv` (stat pairs). The old `.sec`, `.srow`, `.seg`, `.tabs`, `.b` classes stay in the markup (code and tests find them); the new CSS restyles them under `#pg[data-pg]`, so no page markup needs rewriting just to look right.

### 4. Loadout and Index (Task 4)

**Loadout** (`PG.load`): five slot tabs (`data-a="ld"`) as a segmented row; the nine equipped rows (`lkcat`) as `.pg-row` list with small icons and the equipped item name; the preview panel (`.lkp`, `LoadoutPreview`) solid dark with rim light; gun stats become 10-pip bars through the Phase A helper `statPips` (damage, fire rate, magazine, reload; real values, same sources as `wshHTML`); strengths and weaknesses unchanged. All of `lkpick`, `lkown`, `lkplay`, `lkreplay`, `lkms`, `eqp`, `em`, `dskeq`, `dskprev` keep behaviour. `LoadoutPreview.stop()` still runs on every `renderPage`.
**Index** (`PG.index`): collection bar reuses the 20-segment `collectionSegs`; category tabs (`icat`), filter (`ifilt`), item grid in the shop's card look with a state strip (Owned, Locked, "Found in <case>" from `foundIn()`), detail panel on the right (340 px, same as the shop panel) with `detailHTML()` content, `ixeq` equip button.

### 5. Battle pass and Quests (Task 5)

**Battle pass** (`PG.bp`, 150 tiers in 6 chapters of 25): a progress header (tier ring kept, "Tier N of 150", 10-segment bar to next tier, XP), chapter tabs (`bpch`), then the tier track as rows or cards with the real states: **claimed**, **claimable** (accent ring, Claim button `bpclaim`), **current** (marker), **locked**, plus the existing missing-item art fallback (`bpArt`). `bpall` (claim all) and `bpskip` (skip with its coin cost) stay. A pure `bpTierState(tier, cur, claimed) -> "claimed"|"claimable"|"current"|"locked"` is tested for tiers 0, 1, 25, 26, 150 and for a claimed tier above `cur` (never happens, must not throw). The "loading, empty, error" track states the owner asked for: the pass is local data, so the game has none of those; the shared `.pg-state` primitive is built, is exercised by a test, and the BP track shows skeleton cards only while thumbnails decode (opacity fade, no layout shift). Nothing is invented.
**Quests** (`PG.quests`): tabs daily, weekly, season (`qtab`), quest cards with progress bar and the real timer (`qLeft`, `wqLeft`), Swap (`qswap`) and Skip (`qskip`, with cost), "started" count wording kept (Phase A deviation 3). The pause-menu quest card (`pauseQuests`) uses the same card look from Task 2.

### 6. Settings, Help, Servers, Codes, Leaderboard, Updates, Account, dialogs, end screen (Task 6)

All use the Task 4 primitives; CSS first, markup only where a state needs it.
- **Settings** (`settingsAll` wins over `pSettings`, both kept): the real groups (Aim, Sound, Performance, Comfort, Accessibility, Touch, Keys) get an anchor list on the left on desktop (scroll-spy, no tabs, so a search with Ctrl+F still finds everything) and stay one scroll on phones; every `data-i` control, `rebind`, `keyreset`, `tclay`, `devaccess`, `devlock` unchanged; sliders get the accent fill and a value chip.
- **Help**: controls table as two-column key chips; the **connection check section keeps `#ccsec`, `#cc-out`, `.connrow`, `.conndot`, `.connword`, `.connadv`, `data-a="cccheck"`, `"cccopy"` and the text format asserted by `tests/conn-check.test.cjs`**; only colours and spacing change. Tutorial button `data-a="tut"` stays.
- **Servers**: host, join (`#jc2`), room card with roster, team swap, kick, start, copy, leave; `.pg-state` for connecting and `Net.err`.
- **Codes**: `#redeem-form`, `#reward-code`, `#redeem-status` (`.success` / `.error`), `#developer-password` unchanged.
- **Leaderboard**: table as rows, empty state through `.pg-state` with the existing "Pick a mode" `data-a="back"` button; Rankings title from A10 kept.
- **Updates**: patch notes list as dated cards.
- **Account** (`PG.account`) and the **entry dialog `#arena-entry`**: forms keep `data-account-form`, `data-account-load`, `data-account-action`; dialog is the one blurred panel; pending, ready, unconfigured states restyled.
- **End screen `#end`**: same deck look as the pause screen (one blurred card, medal, stats as `.pg-kv`, reward line, Play again primary `again`, Back to lobby `lobby`); the letter-by-letter title and the 900 ms coin count stay; reduced motion shows the final text at once.
- **Reports, Support, Developer** pages get the shell and primitives only.

### 7. In-match HUD (Task 7) and phone HUD (Task 8)

**Keep the real layout**: health top-left (`#hpw`, 310 px), mode readout top-centre (`#topc`), kill count under it (`#kc`), leaderboard top-right (`#lbd`), kill feed under that (`#kfeed`), radar bottom-left 168 px heading-up (`#radar`, canvas content unchanged, range 34 m), ammo and weapon bottom-right (`#ammo`), crosshair, boss bar, XP bar. These ids and the order of `#hud` children stay.

**Cleaner v4 base** (the board): no heavy panels. `.hudp` navy boxes go; the health bar is a 12 px bar with a text-shadowed number; secondary lines are plain text with shadow; text-bearing chips (feed lines, power-up chip, streak) use the solid `--pill` fill at `.62` or more (not blur) so they hold 4.5:1 over the brightest sampled world pixel; large numerals (ammo 52 px, health 17 px bold, wave number) rely on shadow and are held to 3:1. **Selected v5 info**, each only where the data truly exists:

| Info | Where it comes from | Shown when |
|---|---|---|
| Health ghost (damage trail) | existing `#hpt` trail | always (already built) |
| Regen line | existing `#regen` logic (`P.sinceHit`, 3 s then 10 s) | Monster Rush, below max health |
| Armor line ("Armor -N%") | `PU.arm` | only when `PU.arm !== 1`. The game has **no shield stat**; the board's "Shield 35" is not built (owner decision below). |
| Wave progress ticks | `wave` position inside its boss cycle (a boss comes every fifth wave, `(wave+1)%5===0`): 5 ticks, filled up to the current wave, plus "N left" from the live monster count | Monster Rush |
| Boss HP with ghost | existing `#bossbar` (`.bf` fill, `.bl` white ghost lag) restyled; adds "hp / max · %" text | boss alive |
| Power-up timer | `PU` timed effects if any have a timer; otherwise the chip is not built | only when a timed effect is active (builder greps; if none exists the row is omitted, not faked) |
| Weapon slots | `slot`, loadout slots (1, 2, 3, G for grenades) as small chips, active one orange | always in play modes with slots |
| XP line | existing `#xpbar` as a 4 px line along the bottom edge | Monster Rush |
| Streak | `HX.streak` (`ks`) and `HX.banner` | from 3 kills (existing thresholds) |

**Gamified hit feedback** (small, matching "a tiny bit with the shots or damage"): hit marker (`#hm`, exists) crisp X, white normal, orange headshot, red kill; floating damage numbers (`.dn`, exists, pool of 10) get the Bungee numeral, orange on headshot with a small "Headshot" caps tag; a streak chip ("x3 streak") bottom-right above the ammo; the damage-direction arc (`#hdir`, exists) becomes a thin 8 px arc with rounded caps on a 200 px circle (the board), red, 0.9 s fade; low-health edge vignette (`#dmg`, exists) plus a "LOW HEALTH" pulse. All opacity and transform; reduced motion shows static states, no pulse.

**Phone HUD (844x390)**: health, kills and wave condensed on one line each side of the notch (insets from `--ml --mr --mt --mb`), radar 118 px, ammo 40 px numerals, every tappable control (`#tc` buttons, `rgun`, pause) 44 px or more and clear of the notch and the rounded corners (`env(safe-area-inset-*)`), no fixed element behind the thumbs' resting zones (left stick area `#tl`, fire area `#tz`) is covered by a new HUD element.

## Performance

- **HUD must not cost frame time.** `#hud` and every descendant, `#bossbar`, `.dn`, `#stb`: `backdrop-filter:none`, no `filter`, no `box-shadow` animation, no `will-change` outside an active animation, transform and opacity only. Static `box-shadow` and `text-shadow` stay. No new rAF loop and no new `setInterval`; HUD text is written only when the value changes (compare before `textContent`, as `txt()` does). DOM node count in `#hud` during a 10 s scripted fight stays within +10 of idle (probe).
- `tools/perf.mjs` measures 3D draw cost only; it must still print `0 over budget` (nothing in Phase B touches the scene) and is run once per task as the Foundation guard. The HUD guard is `tools/probe-hud.mjs` (static CSS test plus a browser check of computed styles and `getAnimations()`).
- Blur budget: pause 1 (the deck), pages 1 (the sheet), entry dialog 1, end screen 1, HUD 0; none of them on Low, Potato, reduced transparency or phones.
- Foundation: `npm run load` once at the end of Task 8 against `tools/load-baseline.json` (about two new CSS files and one new JS file, expected negligible); `npm run check` outside-host scan and the `sw.js` precache walk pick new files up automatically (Phase A experience; the builder still confirms `precache.json` lists them).

## Accessibility

Pause: `role="dialog" aria-modal="true"`, labelled by `#pst`, focus moves to Resume on open and a trap keeps Tab inside; tablist pattern for settings tabs (`role="tablist"`, `tab`, `tabpanel`, arrows, Home, End); armed confirm announces through one polite live region; the countdown is announced once ("Resuming in 3") not every digit. Pages: headings in order, `aria-current` on tabs, lists as lists, state blocks use `role="status"` (loading, empty) or `role="alert"` (error). HUD: the radar `aria-label` states range and contact count, refreshed at most once a second; floating numbers are `aria-hidden`; health, ammo and wave have text equivalents in the existing nodes. Reduced motion removes pulses, drain bars, stagger and pops; the HUD still shows every state, just still.

## Owner decisions (truly the owner's)

| # | Question | Default used |
|---|---|---|
| E1 | Phase A token changes (spec deviation 2: lobby glass fill, ink levels, top bar and hint bar alphas) still need sign-off; Phase B builds on the **current** values (`--glass-fill .60`, `--ink-2 .86`, `--ink-3 .84`). | Keep current values. |
| E2 | The HUD board shows a **Shield** line, the game has no shield. Adding one is a gameplay change (damage model), so it is out of scope. | Show "Armor -N%" from the real armor boost only; no shield. A real shield stat can be a later gameplay task. |

Smaller defaults taken (changeable without redoing a task): confirm style is press-again with a 3 s window and a 400 ms guard (not hold-to-confirm, which fails keyboard and pad users); pause close is instant; Esc keeps meaning Resume.

## Acceptance

Per task: the task's own tests and probe checks green, then the single end-of-task gate list from the plan (all of it once), pictures refreshed with only the intended ones changing, one local commit. Whole phase: every id and `data-a` in `tools/lib/ui-contract.json` present, `docs/ui-phase-b/README.md` has before and after pictures and token deltas for every task, no push.

## Phase B results

All eight tasks are built on branch `ui-rebuild` (local, not pushed). Checks run on 13 Dec 2026 at the end of Task 8: `npm test` 338 pass, `npm run check` pass, `tools/probe-ui.mjs` 4149 checks pass (27.9 minutes), the conn-check, account-deferral, topbar, lobby, lobby-pause, shop, pause and HUD probes pass (`probe-hud` 154 checks over default, motion, lite, potato and phone), `tools/smoke.mjs` ok, `tools/perf.mjs` 40 views, 0 over budget. Blur budget as built: pause 1, pages 1, entry dialog 1, end screen 1, HUD 0, and none on Low, Potato, reduced transparency or phones (probes assert it). Load, one run of three each: desktop 91 ms to playable, mid 6564 ms, low 13162 ms, 1213 / 1128 KB, 81 requests (the old baseline listed 73 requests and three outside hosts; `tools/load-baseline.json` was re-written on this run). Decisions as built: E1 Phase A token values are used as they stand (`--glass-fill .60`, current ink levels), still awaiting the owner's sign-off; E2 the HUD shows "Armor -N%" from the real armor boost and no Shield line, since the game has no shield stat. Phone notes: the HUD is one rule set for phones and tablets; portrait hides the kill feed and the XP label; the visible touch labels TAB and MAP still use desktop key names (the touch builder in `js/11-main-loop.js` was left alone). Not tested on real hardware: notch, real thumbs, gamepad, Safari and Firefox `backdrop-filter`, screen readers (see `docs/ui-phase-b/README.md`).

