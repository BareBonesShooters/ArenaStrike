# UI Phase B pictures and notes (pause, mobile lobby, pages, HUD)

Before = the game at the end of Phase A (branch `ui-rebuild`, base `03b6f7d`). After = the same branch with the task named in each section. Both sets are rendered by the scene list `tools/lib/ui-scenes.mjs` through `npm run shots -- --ui` (`--scenes=pause` for the pause pictures). The full-size pictures are written to `shots/current/`; the ones here are copies. Spec: `docs/superpowers/specs/2026-12-13-ui-phase-b-design.md`. Plan: `docs/superpowers/plans/2026-12-13-ui-phase-b.md`.

## Task 1: pause behaviour (audit first)

The audit is in [pause-audit.md](pause-audit.md): spec findings P1 to P9 checked against the code, sixteen new findings (N1 to N16) and the decisions this task implements. Task 1 is behaviour only; the deck layout, tokens and motion are Task 2, so the pictures differ only where the behaviour needs a visible hook (the settings tab row, the run line, the resume countdown).

| Scene | Before | After | What changed |
|---|---|---|---|
| Pause, 1440x900<br>`pause_1440x900` | ![before](before/pause_1440x900.png) | ![after](after/pause_1440x900.png) | Settings are one tab at a time (Controls, Audio, Display) under a tab row; a run line sits under the title; the caption is shorter. |
| Pause in parkour, 1440x900<br>`pause-parkour_1440x900` | ![before](before/pause-parkour_1440x900.png) | ![after](after/pause-parkour_1440x900.png) | Restart run is present and asks twice (same as Leave match). |
| Pause on Low, 1440x900<br>`pause-low_1440x900` | ![before](before/pause-low_1440x900.png) | ![after](after/pause-low_1440x900.png) | Solid card, same changes. |
| Pause on a phone on its side, 844x390<br>`pause_844x390` | ![before](before/pause_844x390.png) | ![after](after/pause_844x390.png) | One tab panel at a time instead of all three groups. |
| Pause on a phone upright, 390x844<br>`pause_390x844` | ![before](before/pause_390x844.png) | ![after](after/pause_390x844.png) | Same. |

The countdown, the armed Leave match and Restart run buttons and the map focus have no still picture here; `node tools/probe-pause.mjs` drives them (43 checks per viewport and mode).

### Token deltas

No design token changed. New selectors in `css/ui-v6-pause.css`, all behaviour hooks that Task 2 restyles:

| Selector | Value | Why |
|---|---|---|
| `#ps .pset>[hidden]` | `display:none!important` | The inactive settings panels hide (the `hidden` attribute loses to `.pgrp{display:grid}` otherwise). |
| `#ps .prun` | 0.9 rem, centred, `--ink-2` | The run line; empty means hidden. |
| `#prestart` armed state | same rose as `.pleave.arm`, 3 s drain bar (`parm`) | Restart run now asks twice; static full bar under reduced motion. |
| `#ps-cd` | fixed, centred, z-index 45, numeral `min(26vmin,8rem)`, `cdpop` 500 ms (opacity and `scale(1.15)` to 1) | The resume countdown; pointer events off; animation only when motion is allowed. |
| `html.pad #ps :focus` | `2px solid #FF7A1A`, offset 3 | A pad has no `:focus-visible` heuristic; ring whatever it focuses in the menu. |

### Not tested on real hardware

- Gamepad: the real Start button number (the code assumes the standard mapping, button 9) and a real stick; the probe fakes the Gamepad API.
- VoiceOver and other screen readers: the live line (`#ps-live`), the tab pattern and the dialog trap are checked by DOM state only.
- Touch: the phone viewports run with touch emulation, not a finger on a device.

## Task 2: pause restyle in Glass deck v6

The pause screen now follows the lobby and shop: one olive-khaki glass deck (920 wide, radius 26) over the frozen world, a darkening scrim behind it, the daily quests as a solid card underneath. Left column: "Paused" label, Bungee title, run line, map pills, then the actions (Resume is the one orange pill with its `Esc` tag, Map `M`, Restart run in parkour only, a hairline, Leave match as a quiet row). Right column: Controls, Audio, Display tabs and one panel at a time. A key-hint line runs along the bottom (keyboard glyphs, pad glyphs under `html.pad`). The behaviour of Task 1 is untouched; every id and `data-a` stays.

Phones: a phone upright (`html.mobile-ui`, 700 px or narrower) is one column with Resume pinned at the bottom above the safe area and the page padded so nothing hides under it; a phone on its side (under 500 px tall) keeps two columns, tightened (the map pills and the caption are hidden there), so the actions and one settings panel fit without scrolling. On every phone the deck is solid (no blur). The quest card starts collapsed under 760 px of window height.

Before pictures: the five scenes of Task 1 keep the Phase A pictures in `before/`; the four new scenes (audio, armed, solid, 375x667) show the Task 1 state, captured at the start of this task.

| Scene | Before | After | What changed |
|---|---|---|---|
| Pause, 1440x900<br>`pause_1440x900` | ![before](before/pause_1440x900.png) | ![after](after/pause_1440x900.png) | The deck, the action list with key tags, tab row, hint line, quest card. |
| Audio tab<br>`pause-audio_1440x900` | ![before](before/pause-audio_1440x900.png) | ![after](after/pause-audio_1440x900.png) | The second tab panel. |
| Leave match armed<br>`pause-armed_1440x900` | ![before](before/pause-armed_1440x900.png) | ![after](after/pause-armed_1440x900.png) | Rose wash, never a red fill; the 3 s drain bar is frozen part-way for the picture. |
| Reduced transparency<br>`pause-solid_1440x900` | ![before](before/pause-solid_1440x900.png) | ![after](after/pause-solid_1440x900.png) | Solid deck, the world still shows through the scrim. |
| Parkour<br>`pause-parkour_1440x900` | ![before](before/pause-parkour_1440x900.png) | ![after](after/pause-parkour_1440x900.png) | Restart run between Map and the hairline. |
| Low<br>`pause-low_1440x900` | ![before](before/pause-low_1440x900.png) | ![after](after/pause-low_1440x900.png) | Solid deck, no entry animation. |
| Phone on its side, 844x390<br>`pause_844x390` | ![before](before/pause_844x390.png) | ![after](after/pause_844x390.png) | Two columns, nothing to scroll for the actions and one panel. |
| Parkour on its side, 844x390<br>`pause-parkour_844x390` | (new in fix round 1) | ![after](after/pause-parkour_844x390.png) | All four actions fit without scrolling; the caption and pills stay. |
| Phone upright, 390x844<br>`pause_390x844` | ![before](before/pause_390x844.png) | ![after](after/pause_390x844.png) | Resume pinned at the bottom. |
| Small phone, 375x667<br>`pause_375x667` | ![before](before/pause_375x667.png) | ![after](after/pause_375x667.png) | Same, the settings scroll above the pinned Resume. |

### Token deltas (Task 2)

| Token or value | Value | Why |
|---|---|---|
| `--p-w` (new, `css/ui-v6-pause.css` `:root`) | `920px` | Deck width from the spec. |
| `--p-drain` (new) | `3s` | The armed button's drain bar; matches `PauseUI` WINDOW (3000 ms). |
| Deck blur | `blur(18px) saturate(1.4)` over `--glass-fill` and `--glass-sheen` | The lobby and shop recipe exactly (fix round 1 removed the extra `brightness(.8)`, which made the deck read brown). |
| Scrim | `#ps::before`, radial olive `rgba(30,32,18,.2)` to `rgba(20,22,12,.5)`, flat `rgba(6,5,3,.78)` under reduced transparency; the probe holds every text at 4.5:1 or better over the brightest world pixel (5.2:1 worst) | Replaces the old blur on `#ps` itself; it is its own layer so no ancestor opacity ever fades the deck's backdrop. |
| Key tags (`kbd`) | `rgba(21,19,15,.5)` chip, `rgba(255,255,255,.2)` ring | A light chip on the lighter glass fell to 4.48:1; a dark chip is 6:1 or better. |
| Deck columns | `400px` left, rest right (was 340); title 28 px | The title fits on one line at 1440; settings rows are roomier so the right pane fills the card. |
| Overlay gap | `24px` between the deck and the quest card; the quest list shows two whole rows (`90px` rows, `188px`) | The quest card no longer crowds the deck or cuts a row. |
| Phone upright open | `pdeck-fade` (opacity only) instead of `pdeck-in` | The pinned Resume is `position:fixed` inside the deck; a transform on the deck would make the deck its containing block for the length of the animation. |
| Landscape phones | caption and map pills kept (one line, 12 px) | The countdown note is a UX requirement. |
| Wave banner | `body:has(#ps:not(.hid)) #msg{visibility:hidden}` | The in-world banner sat behind the panels and ghosted through them. |
| Resume's key tag | `rgba(27,14,2,.86)` with `#FFE9D6` text, 13 px | Was 3.76:1 at 12 px (audit N12). |
| Caption `.pcap` | 13 px, `--ink-2` | Was 9.5 px (audit N12). |
| Open animation | `pdeck-in` 180 ms (`translateY(8px) scale(.985)` to rest), `pdeck-fade` 120 ms for a keyboard open | Replaces `psin`/`psfade`/`psup` (the old staggered rise and the pulsing dot are gone). Close stays instant. |
| Drain bar | `pdrain` 3 s linear, `scaleX(1)` to `0`; static full bar plus the text " · 3 s" under reduced motion | Audit N15: the old bar vanished under reduced motion. |
| Retired | `#ps` blur, `.pc`/`.card2` pause cards, `.pset`/`.pgrp`/`.psh` rules, `parm`, `pdot`, `psfade`, `psin`, `psup`, `html.mobile-ui #ps` rules (style.css, glass.css, mobile.css, branding.css) | Replaced by `css/ui-v6-pause.css`. |

The quest card toggle (`pqtoggle`) is now shown on every screen (it was phones only), because the card starts collapsed under 760 px of window height.

### Checks added

`tools/probe-pause.mjs` (now 4 viewports and the modes default, motion, lite, transparency): one blurred panel on a desktop and none on Low, reduced transparency and phones; the quest card is solid and its toggle works; open to the first frame under 120 ms; reduced motion leaves no running animation after 400 ms and the armed bar is static with "3 s" in the label; only opacity and transform ever run; Resume, Map and Leave whole inside the viewport and 44 px tall on touch; all three tab panels reachable with no control cut by the scroll edge or hidden under the pinned Resume; the orange focus ring on Resume, each tab, each slider, the select and Leave; text contrast over the brightest world pixel; focus returns to the power-up picker's first card and to the custom battle panel after Resume. `tests/ui-motion.test.cjs` and `tests/ui-contract.test.cjs` gained the pause CSS and `#ps` markup tests.

## Task 3: lobby mobile fixes

The owner's three phone reports and the two parked desktop ones (spec section 2). One rule, one probe check each (`node tools/probe-ui.mjs`, function `lobbyView`): at scroll 0 no control of the mode card is partly under the sticky PLAY bar and every control scrolls clear of it; on 390x844 and 375x667 Solo/Party, the four difficulty pills and PLAY are on screen without scrolling; on 844x390 the mode name and PLAY share one header row; the top tab row fades (and shows a chevron) on every side that still hides tabs; the active tab follows Q/E, a click and a page change; on desktop no text scrolls under the hint bar. The new probe viewport 375x667 runs the whole probe.

Before pictures are the Phase A ones (`docs/ui-phase-a/after`), except the two new scenes, captured at the start of the task.

| Scene | Before | After | What changed |
|---|---|---|---|
| Phone upright, 390x844<br>`lobby_390x844` | ![before](before/lobby_390x844.png) | ![after](after/lobby_390x844.png) | Mode chips first, then the card; Solo/Party, all four pills and PLAY are above the 64 px bar. Join with code, Custom gamemodes and the help links moved into their own panel under the card. |
| Small phone, 375x667<br>`lobby_375x667` | ![before](before/lobby_375x667.png) | ![after](after/lobby_375x667.png) | The same, with a one-line description. |
| Tab row at its end, 390x844<br>`lobby-tabs-end_390x844` | ![before](before/lobby-tabs-end_390x844.png) | ![after](after/lobby-tabs-end_390x844.png) | The right fade and chevron are gone, the left ones show. |
| Phone on its side, 844x390<br>`lobby_844x390` | ![before](before/lobby_844x390.png) | ![after](after/lobby_844x390.png) | Header row: mode name left, PLAY and a globe button right; the difficulty pills sit right under it. |
| Laptop, 1366x657<br>`lobby_1366x657` | ![before](before/lobby_1366x657.png) | ![after](after/lobby_1366x657.png) | Shorter banner, 64 px bar, one-line description, pills clear of the bar; nothing scrolls under the hint bar. |
| Desktop, 1440x900<br>`lobby_1440x900` | ![before](before/lobby_1440x900.png) | ![after](after/lobby_1440x900.png) | Unchanged banner (124 px); the lobby now ends at the hint bar. |
| Tablet, 1024x768<br>`lobby_1024x768` | ![before](before/lobby_1024x768.png) | ![after](after/lobby_1024x768.png) | Banner 107 px (was 124). |

### Token deltas (Task 3)

| Token or value | Value | Why |
|---|---|---|
| `.mc-head` height | `clamp(72px,14dvh,124px)` (was 124) | The banner gives way on short windows: 92 px at 657, 124 from 886 px up. |
| `.mc-head` height, phone upright | `clamp(72px,14dvh,96px)` (was 96) | Spec said one clamp for all; 14dvh of an 844 phone is 118 px, which pushes the pills back under the bar, so phones cap at 96. |
| `--bar` (sticky PLAY bar) | 84 px; 64 px under 760 px tall, 760 px wide | One variable feeds `scroll-padding-bottom`; PLAY is 48 px high inside it (44 px target kept). |
| `--lpb`, `--sab` | 12 px; safe-area inset on touch | Replaces the 76 px hint-bar allowance: on desktop `#lobby` now ends at the hint bar (`bottom:52px`, `pointer:fine`). |
| `.mc-act` bottom | `calc(-1*(var(--lpb) + var(--sab)))` | The sticky bar sits flush with the bottom of the scroller, so no control peeks out under it. |
| Tab row (<=560 wide) | `scroll-snap-align:start`, `scroll-padding-inline:16px`, classes `fade-l` and `fade-r` on `.tb-nav` | The static mask is replaced by an edge fade that shows only while tabs are hidden; `.tb-fade` draws a 8 px chevron per side (opacity only, 150 ms). |
| Description under 760 px tall | one line, ellipsis | Spec. Screen readers still read all of it. |
| 844x390 card | grid, `minmax(0,1fr) auto`; description visually hidden; Enter tag hidden unless `html.pad` | Header row with PLAY. |

### Notes

- Tab reveal uses `scrollIntoView({inline:"start"})`, not `"nearest"`: `nearest` put the tab 16 px in, the proximity snap pulled the row back to the start, and the tab would also sit under the edge fade. The Q/E handler's own `scrollIntoView` in `js/10e-menu-nav.js` was removed because it cancelled `UIChrome.sync()`'s smooth scroll.
- At scroll 0 the strict "not partly covered" rule is checked for every mode in the list at 390x844, 375x667, 844x390, 1366x657 and 1440x900. Party alone is lenient (six game tiles, a perk line, Bots and Bot level are taller than any first screen, so some tile always sits on the bar line); its controls must still scroll clear.
- Fix round 1: the tab-row fade is painted synchronously at the end of `UIChrome.sync()` (the 375x667 picture had been taken before the rAF ran), `orientationchange` re-syncs, and the probe checks that the cue is there at first paint. The 1366x768 desktop keeps its Phase A card (compact rules only under 760 px tall; its banner is the spec clamp, 107 px).
- The mode-chip row on a phone scrolls sideways too, without an edge fade (the panel itself is the scroller, so a mask would fade its border).

## Task 4: shared page primitives, Loadout and Index

`css/ui-v6-pages.css` (new, linked after `ui-v6-pause.css`) holds the primitives every later page uses and the Loadout and Index layouts. Spec sections 3 and 4. It is scoped on `#pg[data-pg]` and leaves the shop alone (`:not([data-pg="shop"])`; the shop keeps its own header and sheet rules in `ui-v6.css`). `index.html`'s page header gains `#pgk` (breadcrumb) inside a `.pg-hl` wrapper with the title. `js/10-ui-pages.js` gains `PGK`, `pgCrumb`, `pgState`, `foundShort`, `pipRow`, `pgStrip`; `pLoad`, `pIndex`, `detailHTML` and `discPanel` are re-marked-up (ids, `data-a`, storage keys and `LoadoutPreview` hooks are unchanged).

Before pictures are the Phase A result, captured at the start of the task (`before/`). The three scenes the plan names are there, plus the tablet and landscape sizes.

| Scene | Before | After | What changed |
|---|---|---|---|
| Loadout, 1440x900<br>`page-loadout_1440x900` | ![before](before/page-loadout_1440x900.png) | ![after](after/page-loadout_1440x900.png) | Olive glass sheet, caps breadcrumb over a Bungee title, pill Back. Preview panel on the left (solid dark, rim light, ten-pip gun stats). Slot picker as a segmented row with the emote slots beside it, the nine equipped rows as a three-column list, then the item grid in the shop's card look with a state strip. |
| Loadout, slot 3, owned only<br>`page-loadout-slot3_1440x900` | ![before](before/page-loadout-slot3_1440x900.png) | ![after](after/page-loadout-slot3_1440x900.png) | The same with slot 3 picked and Owned only on (the filter pill is orange). |
| Loadout, tablet 1024x768<br>`page-loadout_1024x768` | ![before](before/page-loadout_1024x768.png) | ![after](after/page-loadout_1024x768.png) | 300 px preview column, two-column rows, three-card grid. The preview scrolls with the page on windows under 820 px tall. |
| Loadout, phone 390x844<br>`page-loadout_390x844` | ![before](before/page-loadout_390x844.png) | ![after](after/page-loadout_390x844.png) | One flow: slots (1 to 5), emote slots, preview, stats, then the rows in two columns. |
| Loadout, phone on its side 844x390<br>`page-loadout_844x390` | ![before](before/page-loadout_844x390.png) | ![after](after/page-loadout_844x390.png) | Preview left, picker and rows right; crumb hidden to save height. |
| Index, 1440x900<br>`page-index_1440x900` | ![before](before/page-index_1440x900.png) | ![after](after/page-index_1440x900.png) | Collection bar of 20 segments (`collectionSegs`), filter as a segmented row, category chips, shop-style cards with an Equipped, Owned or "found in" strip, and the 340 px detail panel on the right with ten-pip stats and the full `foundIn()` sentence. |
| Index, missing filter, one item picked<br>`page-index-locked_1440x900` | ![before](before/page-index-locked_1440x900.png) | ![after](after/page-index-locked_1440x900.png) | Locked cards read "Gun Case +1" (the first case that drops it and how many more). |
| Index, tablet 1024x768<br>`page-index_1024x768` | ![before](before/page-index_1024x768.png) | ![after](after/page-index_1024x768.png) | 300 px panel, three cards across. |
| Index, phone 390x844<br>`page-index_390x844` | ![before](before/page-index_390x844.png) | ![after](after/page-index_390x844.png) | The detail panel sits above the grid in a compact two-column form; chips scroll with an edge fade. |
| Index, phone on its side 844x390<br>`page-index_844x390` | ![before](before/page-index_844x390.png) | ![after](after/page-index_844x390.png) | Grid and a 250 px panel side by side. |

The ten other `page-*` pictures change only in the sheet: olive glass instead of the navy panel, and the new header (caps crumb, Bungee title, pill Back). Their content is untouched until Tasks 5 and 6.

### Token deltas (Task 4)

| Token or value | Value | Why |
|---|---|---|
| Page sheet (all pages but the shop) | `var(--glass-sheen),var(--glass-fill)`, 30 radius, `blur(18px) saturate(1.4)`; solid `--glass-solid` on Low, Potato, reduced transparency, `@supports not` and phones | The shop's sheet recipe on every page; still the only blur of a page (`#pg .sheet .gl` is forced to none, so the old `.lkp.gl` is never a second blur). |
| `#pg[data-pg]:not(shop)` background | `rgba(21,19,15,.55)` on desktop and tablets; opaque `#15130F`, no image, on Low/Potato (`ui-v6.css`), under reduced transparency and on phones (overrides in `ui-v6-pages.css` on the same selector, fix round 1: the dim had out-ranked the opaque rules) | The shop's flat olive dim instead of the old navy radial; no gradient or image on `#pg`. |
| Sheet tokens (`--ink`, `--ac`, `--ok`, `--gold`, `--rim`) | set on `#pg[data-pg]:not(shop) .sheet` | The v6 values for the sheet's own header and the `.v6` blocks inside it; old page bodies keep their look until their task. |
| `.sh-b` padding | `20px 28px 26px`, gap 16 (tablet `16px 20px 22px`, phone `12px 12px 20px`) | Shop spacing. |
| Header | `.pg-hl` column: `#pgk` crumb (Barlow Condensed caps 13 px, `--ink-2`) over `h2#pgt` (Bungee 30, phone 22); Back is a 44 px pill (`--pill`, rim) | Spec section 3. The coin pill `#pgc` stays hidden under the top bar. |
| `.pg-sec` | `rgba(21,19,15,.5)`, 20 radius, 1 px inset rim, padding 16/18 | Solid translucent section card. Contrast of `--ink-2` and `--ink-3` over it: 6.2 to 6.5 on the glass, 10 on the solid fill (probe). |
| `.pg-h` | caps 14 px, `--ink-2`, small `--ac` icon | Section heading with an icon. |
| `.pg-row` | min-height 56, hairline `rgba(255,255,255,.08)`; the Loadout rows are bordered cards with an orange `::after` ring (opacity only) | Spec. |
| `.pg-seg`, `.pg-chips .b`, `.pg-chip` | the shop's segmented row and pill chips (38 and 40 px, 44 on touch) | One look for tabs and filters. |
| `.pg-state` | 20 radius card, `role` status or alert, skeleton bars pulse with opacity (no-preference, not on Low) | Spec; used by Loadout and Index empty states now, by Tasks 5 and 6 for loading and error. |
| `.pg-kv` | flex pair, 14 px | Stat pairs (disc tempo). |
| `.pg-side` / `.pgx-side` | 340 px (300 under 1181 px), solid `rgba(21,19,15,.5)`, sticky, inner scroll | Same panel as the shop. Static under 820 px tall (Loadout) and on phones. |
| Pips | `pipRow()` = the shop's `shp-row` markup; `shStats()` now calls it | Loadout, Index and the disc panel share one ten-pip row. `statRow()` stays for the weapon inspector and the strengths sheet. |
| Motion | hover lift 1 px (rows, chips, emote slots) only in no-preference, fine hover; press scale .98 on rows; `pg-sk` opacity pulse | No new transition outside transform and opacity; all off on Low and under reduced motion. |
| New files and ids | `css/ui-v6-pages.css`, `tests/ui-pages.test.cjs`, id `pgk` in `tools/lib/ui-contract.json` | No new `data-a`. |

### Checks added (Task 4)

- `tests/ui-pages.test.cjs` (21 tests): `pgState` roles, retry and empty actions and escaping; the breadcrumb table against the pages' own titles; `foundShort` against `foundIn`; `pipRow`; the inventory's Loadout and Index controls in `ACT` and in the markup; the new CSS (one blur rule, fallbacks, animation properties, gates, focus ring, 44 px on touch).
- `tools/probe-ui.mjs` (`pageChecks`, every size and mode): blurred panels on a page, no horizontal overflow, five slots and nine rows, 44 px targets on touch, preview canvas visible and sized, every Loadout control rendered, `--ink-2` and `--ink-3` contrast on `.pg-sec`, the collection bar equals `collectionSegs`, a locked card's strip equals `foundShort` and agrees with `foundIn`, Esc leaves a page.
- `tools/lib/ui-scenes.mjs`: scenes `page-loadout-slot3_1440x900`, `page-index-locked_1440x900`, and Loadout and Index at 1024x768 and 844x390.

### Notes (Task 4)

- Phones: the Index grid comes first and the detail panel follows it (compact, two columns); picking a card scrolls the panel into view when it is off screen. A docked bottom sheet like the shop's is a later option.
- The slot picker shows just 1 to 5 under 561 px wide (the page title already says Loadout); the full name stays in each button's `aria-label`.
- Tabs use `role="tab"` with `aria-selected`; there is no arrow-key roving yet (Phase A's top bar has the same shape).
- Index cards show the case name, not the sentence "Found in ..." (the strip is 150 to 200 px wide); the card's `aria-label` and the detail panel carry the full `foundIn()` text.
- Esc on a page returns to the lobby with focus on a top-bar tab (Play), as before; it does not move to the page's own tab.
- `tools/shots.mjs` now reads `--k=value` as well as `--k value` (`--scenes=a,b` used to render every scene).
- Index detail: an equipped item shows a quiet "Equipped" button (same `data-a="ixeq"`, same click behaviour); an unowned item no longer repeats the shop hint under "Found in".
- Tabs (`role=tab`) have no roving tabindex yet; `10e-menu-nav` moves focus spatially with the arrows. Later work.

## Task 5: Battle pass and Quests

Skills used: impeccable, design-excellence, liquid-glass-web, animate, accessibility-audit, interaction-design, ux-writing, design-critique. The pass and the quests keep every id, `data-a`, storage key and page key; the markup gained classes and a state per tier, nothing was renamed.

| Scene | Before | After | What changed |
|---|---|---|---|
| Battle pass, 1440x900<br>`page-battlepass_1440x900` | ![before](before/page-battlepass_1440x900.png) | ![after](after/page-battlepass_1440x900.png) | Header card (tier ring, 10-segment climb, XP, Claim all and Skip tier with its reason), the next exclusive reward as a featured card, chapter tabs as a segmented control, the tier track as solid cards. |
| Battle pass chapter 3, 1440x900<br>`page-battlepass-chapter3_1440x900` | ![before](before/page-battlepass-chapter3_1440x900.png) | ![after](after/page-battlepass-chapter3_1440x900.png) | All four tier states at once: Claimed (green check), Ready (orange ring and a Claim button), Next up (thin ring and a climb bar), Locked. |
| Battle pass, 390x844<br>`page-battlepass_390x844` | ![before](before/page-battlepass_390x844.png) | ![after](after/page-battlepass_390x844.png) | Header stacks, the actions go full width, chapters scroll sideways, two cards a row. |
| Battle pass chapter 3, 390x844<br>`page-battlepass-chapter3_390x844` | ![before](before/page-battlepass-chapter3_390x844.png) | ![after](after/page-battlepass-chapter3_390x844.png) | Same states at phone size. |
| Battle pass, 1024x768<br>`page-battlepass_1024x768` | ![before](before/page-battlepass_1024x768.png) | ![after](after/page-battlepass_1024x768.png) | Next reward drops under the header. |
| Battle pass, 844x390<br>`page-battlepass_844x390` | ![before](before/page-battlepass_844x390.png) | ![after](after/page-battlepass_844x390.png) | Phone on its side: ring, climb and actions in one row. |
| Quests, 1440x900<br>`page-quests_1440x900` | ![before](before/page-quests_1440x900.png) | ![after](after/page-quests_1440x900.png) | Segmented Daily, Weekly, Season; two info cards; quest cards with a tier tick, XP, scaleX progress bar, the real timer, Switch and Skip with costs. |
| Quests weekly, 1440x900<br>`page-quests-weekly_1440x900` | ![before](before/page-quests-weekly_1440x900.png) | ![after](after/page-quests-weekly_1440x900.png) | Weekly cards: Resets in (real timer), coins paid, Paid out when done. |
| Quests, 390x844<br>`page-quests_390x844` | ![before](before/page-quests_390x844.png) | ![after](after/page-quests_390x844.png) | One column, 44 px Switch and Skip. |
| Quests, 1024x768 and 844x390<br>`page-quests_1024x768` | ![before](before/page-quests_1024x768.png) | ![after](after/page-quests_1024x768.png) | Tablet and phone on its side. |
| Track states: loading, empty, error (1440x900)<br>`page-battlepass-loading_1440x900` | none (new picture) | ![after](after/page-battlepass-loading_1440x900.png) | The art skeleton, the empty block and the error block with Retry. Pictures only: the pass is local data. |

More pictures (after only): `page-battlepass-empty_1440x900`, `page-battlepass-error_1440x900`, `page-battlepass-error_390x844`, `page-battlepass-chapter3_1024x768`, `page-battlepass-chapter3_844x390`, `page-battlepass-low_1440x900`, `page-battlepass-solid_1440x900`, `page-quests-low_1440x900`, `page-quests-weekly_390x844`, `page-quests_844x390`.

### Token deltas (Task 5)

| Token or value | Value | Why |
|---|---|---|
| Tier card (`.bpt`) | `rgba(0,0,0,.22)` fill, 18 radius, 1 px inset rim; claimable adds an orange `::after` ring (opacity) and a warm top tint; next tier a 1 px orange ring and a 4 px climb bar (`scaleX`) | Solid translucent cards on the one blurred sheet. The old gradient and glow rules are gone from `style.css` and `glass.css`. |
| Tier states | `bpTierState(tier,cur,claimed)` = claimed, claimable, current, locked; `data-st` on the card; locked and claimed art is dimmed with an opacity scrim (no `filter`) | Spec section 5. Out-of-range tiers (0, 151) are locked or current and never throw. |
| Claim | a real `button.bpcb` (40 px, 44 on touch) only inside a claimable card; its `::after` stretches over the card so the whole card is one target | One tab stop, a visible Claim label, no nested buttons. |
| Claim feedback | `bp-pop` keyframes: opacity .35 to 1 and scale .94 to 1, `--dur-2` (220 ms), no-preference only, not on Low | Spec. `bpclaim` and `bpall` set `BPV.pop` before the repaint; `Cine.reward` is untouched. |
| Climb to the next tier | ten `i` segments, each filled by `transform:scaleX(var(--f))` | Replaces the animated-width bar and the shine animation. |
| Quest progress | `.qb>i` is `width:100%` and `transform:scaleX(var(--p))`, 220 ms; pause rows (`qRow`) use the same (`.qr .qb i` in `style.css`) | Spec: scaleX, not width. |
| Quest card (`.qc`) | `rgba(21,19,15,.5)`, 20 radius, 3 px tier tick on the left, tier dot, XP in `--gold`, orange fill (green when done) | The tier colour is a dot and a tick only, so text contrast does not depend on it. |
| Chapter tabs (`.pg-seg.bpch`) | the Task 4 segmented row with two-line buttons (56 px); sideways scroll on phones | Glide still slides the thumb. |
| Thumbnail loading | `.bpa2 .th[data-th]:empty` is a flat skeleton with the `pg-sk` opacity pulse (replaces the background-position shimmer for the track) | Spec: skeleton while thumbnails decode, opacity only. |
| New classes | `.bptop .bph .bpn .bpseg .bpa .bpwhy .bpnone .bpcb .bps .bpr .bpok .bpxp .qi .qnote .qm2 .qtm .qd` | Additive; no new ids or `data-a`, so `ui-contract.json` is unchanged. |

### Checks added (Task 5)

- `tests/ui-pages.test.cjs` (+8 tests, 33 in all): `bpTierState` (tiers 0, 1, 25, 26, 150, 151, a claimed tier above `cur`, bad input); the eight controls in `ACT` and in the markup; Claim all only behind `claimable.length`; Skip shows its cost and a reason; one Claim button per claimable card; 25 cards a chapter; `pgState` empty and error with their way back; the pop uses `--dur-2` and is gated; progress bars use `--p`/`scaleX` in the page, weekly and pause rows; started wording and real timers kept; the old rules are retired; 44 px on touch.
- `tools/probe-ui.mjs` (`bpQuestChecks`, every size and mode, the flows in default mode): Claim button only on claimable cards; claim one then card claimed and Claim all drops by one, coins and item compared before and after; claim all grants the rest; Skip off with the reason, on and exact cost; six chapters by arrow keys and Enter; four tier states; error and empty blocks and the way back; three quest tabs with counts equal to `S.qb`, `S.wq`, `S.sq`; Switch uses one switch, Skip pays its cost and gives XP; both off when unusable; the All started note; 44 px on touch; contrast 4.5:1 on the new text (rarity, status, timers, buttons); overflow, blur count and reduced motion through `common()`.
- `tools/lib/ui-scenes.mjs`: chapter 3, weekly, loading, empty, error, Low, solid and the other sizes. `tests/ui-scenes.test.cjs` now accepts more than three Low pictures.

### Notes (Task 5)

- The game has one reward track (no free and premium rows), so none were invented.
- Track states: the pass is local data. Loading is real only for the art; empty and error show if the reward table is missing or a chapter has no tiers. `BPV.st` (`error`, `empty`) lets the picture scenes show them; opening the page clears it.
- Page background stays opaque on phones, under reduced transparency and on Low (the Task 4 rule and the every-page probe check); no blur was added outside `.sheet`.
- Copy: "Need N more coins" explains a disabled Skip; "Claim N rewards" matches the lobby card; "started" wording unchanged; timers are `qLeft()` and `wqLeft()`.

## Task 6: Settings, Help, Servers, Codes, Leaderboard, Updates, Account, dialogs and the end screen

Spec section 6. The same shell as Tasks 4 and 5 (`#pg` opaque on phones, reduced transparency and Low; blur on `.sheet` only). The end screen is one blurred card (`.endc`); the entry dialog is its own blurred panel while open (`js/10b-entry.js` is not wired into `index.html` yet, so its picture loads it by hand).

| Picture | Before | After | What changed |
|---|---|---|---|
| end lose, 390x844<br>`end-lose_390x844` | ![before](before/end-lose_390x844.png) | ![after](after/end-lose_390x844.png) | One blurred card, medal tinted by result, Bungee title, pg-kv stats, gold coin pill, Play again orange. |
| end neutral, 844x390<br>`end-neutral_844x390` | ![before](before/end-neutral_844x390.png) | ![after](after/end-neutral_844x390.png) | One blurred card, medal tinted by result, Bungee title, pg-kv stats, gold coin pill, Play again orange. |
| end win low, 1440x900<br>`end-win-low_1440x900` | ![before](before/end-win-low_1440x900.png) | ![after](after/end-win-low_1440x900.png) | One blurred card, medal tinted by result, Bungee title, pg-kv stats, gold coin pill, Play again orange. |
| end win, 1440x900<br>`end-win_1440x900` | ![before](before/end-win_1440x900.png) | ![after](after/end-win_1440x900.png) | One blurred card, medal tinted by result, Bungee title, pg-kv stats, gold coin pill, Play again orange. |
| entry dialog, 390x844<br>`entry-dialog_390x844` | ![before](before/entry-dialog_390x844.png) | ![after](after/entry-dialog_390x844.png) | Olive glass dialog, one blur, solid fallbacks. |
| entry dialog, 1440x900<br>`entry-dialog_1440x900` | ![before](before/entry-dialog_1440x900.png) | ![after](after/entry-dialog_1440x900.png) | Olive glass dialog, one blur, solid fallbacks. |
| page account signedout, 390x844<br>`page-account-signedout_390x844` | ![before](before/page-account-signedout_390x844.png) | ![after](after/page-account-signedout_390x844.png) | Account module restyled from css/accounts.css only. |
| page account solid, 1440x900<br>`page-account-solid_1440x900` | ![before](before/page-account-solid_1440x900.png) | ![after](after/page-account-solid_1440x900.png) | Account module restyled from css/accounts.css only. |
| page account, 390x844<br>`page-account_390x844` | ![before](before/page-account_390x844.png) | ![after](after/page-account_390x844.png) | Account module restyled from css/accounts.css only. |
| page account, 844x390<br>`page-account_844x390` | ![before](before/page-account_844x390.png) | ![after](after/page-account_844x390.png) | Account module restyled from css/accounts.css only. |
| page account, 1024x768<br>`page-account_1024x768` | ![before](before/page-account_1024x768.png) | ![after](after/page-account_1024x768.png) | Account module restyled from css/accounts.css only. |
| page account, 1440x900<br>`page-account_1440x900` | ![before](before/page-account_1440x900.png) | ![after](after/page-account_1440x900.png) | Account module restyled from css/accounts.css only. |
| page codes error, 1440x900<br>`page-codes-error_1440x900` | ![before](before/page-codes-error_1440x900.png) | ![after](after/page-codes-error_1440x900.png) | Two code panels, status colour plus text. |
| page codes low, 1440x900<br>`page-codes-low_1440x900` | ![before](before/page-codes-low_1440x900.png) | ![after](after/page-codes-low_1440x900.png) | Two code panels, status colour plus text. |
| page codes solid, 1440x900<br>`page-codes-solid_1440x900` | ![before](before/page-codes-solid_1440x900.png) | ![after](after/page-codes-solid_1440x900.png) | Two code panels, status colour plus text. |
| page codes, 390x844<br>`page-codes_390x844` | ![before](before/page-codes_390x844.png) | ![after](after/page-codes_390x844.png) | Two code panels, status colour plus text. |
| page codes, 844x390<br>`page-codes_844x390` | ![before](before/page-codes_844x390.png) | ![after](after/page-codes_844x390.png) | Two code panels, status colour plus text. |
| page codes, 1024x768<br>`page-codes_1024x768` | ![before](before/page-codes_1024x768.png) | ![after](after/page-codes_1024x768.png) | Two code panels, status colour plus text. |
| page codes, 1440x900<br>`page-codes_1440x900` | ![before](before/page-codes_1440x900.png) | ![after](after/page-codes_1440x900.png) | Two code panels, status colour plus text. |
| page help check, 390x844<br>`page-help-check_390x844` | ![before](before/page-help-check_390x844.png) | ![after](after/page-help-check_390x844.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help check, 1440x900<br>`page-help-check_1440x900` | ![before](before/page-help-check_1440x900.png) | ![after](after/page-help-check_1440x900.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help low, 1440x900<br>`page-help-low_1440x900` | ![before](before/page-help-low_1440x900.png) | ![after](after/page-help-low_1440x900.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help solid, 1440x900<br>`page-help-solid_1440x900` | ![before](before/page-help-solid_1440x900.png) | ![after](after/page-help-solid_1440x900.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help, 390x844<br>`page-help_390x844` | ![before](before/page-help_390x844.png) | ![after](after/page-help_390x844.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help, 844x390<br>`page-help_844x390` | ![before](before/page-help_844x390.png) | ![after](after/page-help_844x390.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help, 1024x768<br>`page-help_1024x768` | ![before](before/page-help_1024x768.png) | ![after](after/page-help_1024x768.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page help, 1440x900<br>`page-help_1440x900` | ![before](before/page-help_1440x900.png) | ![after](after/page-help_1440x900.png) | Key chips in two columns, olive help clips, the connection check card, Settings embedded without the anchor list. |
| page leaderboard empty, 390x844<br>`page-leaderboard-empty_390x844` | ![before](before/page-leaderboard-empty_390x844.png) | ![after](after/page-leaderboard-empty_390x844.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard empty, 1440x900<br>`page-leaderboard-empty_1440x900` | ![before](before/page-leaderboard-empty_1440x900.png) | ![after](after/page-leaderboard-empty_1440x900.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard low, 1440x900<br>`page-leaderboard-low_1440x900` | ![before](before/page-leaderboard-low_1440x900.png) | ![after](after/page-leaderboard-low_1440x900.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard solid, 1440x900<br>`page-leaderboard-solid_1440x900` | ![before](before/page-leaderboard-solid_1440x900.png) | ![after](after/page-leaderboard-solid_1440x900.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard, 390x844<br>`page-leaderboard_390x844` | ![before](before/page-leaderboard_390x844.png) | ![after](after/page-leaderboard_390x844.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard, 844x390<br>`page-leaderboard_844x390` | ![before](before/page-leaderboard_844x390.png) | ![after](after/page-leaderboard_844x390.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard, 1024x768<br>`page-leaderboard_1024x768` | ![before](before/page-leaderboard_1024x768.png) | ![after](after/page-leaderboard_1024x768.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page leaderboard, 1440x900<br>`page-leaderboard_1440x900` | ![before](before/page-leaderboard_1440x900.png) | ![after](after/page-leaderboard_1440x900.png) | Community table as rows, your row highlighted; empty board is a status block with Pick a mode and play. |
| page servers error, 390x844<br>`page-servers-error_390x844` | ![before](before/page-servers-error_390x844.png) | ![after](after/page-servers-error_390x844.png) | Host and Join cards, orange primaries. |
| page servers error, 1440x900<br>`page-servers-error_1440x900` | ![before](before/page-servers-error_1440x900.png) | ![after](after/page-servers-error_1440x900.png) | Host and Join cards, orange primaries. |
| page servers low, 1440x900<br>`page-servers-low_1440x900` | ![before](before/page-servers-low_1440x900.png) | ![after](after/page-servers-low_1440x900.png) | Host and Join cards, orange primaries. |
| page servers solid, 1440x900<br>`page-servers-solid_1440x900` | ![before](before/page-servers-solid_1440x900.png) | ![after](after/page-servers-solid_1440x900.png) | Host and Join cards, orange primaries. |
| page servers, 390x844<br>`page-servers_390x844` | ![before](before/page-servers_390x844.png) | ![after](after/page-servers_390x844.png) | Host and Join cards, orange primaries. |
| page servers, 844x390<br>`page-servers_844x390` | ![before](before/page-servers_844x390.png) | ![after](after/page-servers_844x390.png) | Host and Join cards, orange primaries. |
| page servers, 1024x768<br>`page-servers_1024x768` | ![before](before/page-servers_1024x768.png) | ![after](after/page-servers_1024x768.png) | Host and Join cards, orange primaries. |
| page servers, 1440x900<br>`page-servers_1440x900` | ![before](before/page-servers_1440x900.png) | ![after](after/page-servers_1440x900.png) | Host and Join cards, orange primaries. |
| page settings low, 1440x900<br>`page-settings-low_1440x900` | ![before](before/page-settings-low_1440x900.png) | ![after](after/page-settings-low_1440x900.png) | Anchor list (scroll-spy) beside group cards; slider value chips; selects with a chevron. |
| page settings solid, 1440x900<br>`page-settings-solid_1440x900` | ![before](before/page-settings-solid_1440x900.png) | ![after](after/page-settings-solid_1440x900.png) | Anchor list (scroll-spy) beside group cards; slider value chips; selects with a chevron. |
| page settings, 390x844<br>`page-settings_390x844` | ![before](before/page-settings_390x844.png) | ![after](after/page-settings_390x844.png) | Anchor list (scroll-spy) beside group cards; slider value chips; selects with a chevron. |
| page settings, 844x390<br>`page-settings_844x390` | ![before](before/page-settings_844x390.png) | ![after](after/page-settings_844x390.png) | Anchor list (scroll-spy) beside group cards; slider value chips; selects with a chevron. |
| page settings, 1024x768<br>`page-settings_1024x768` | ![before](before/page-settings_1024x768.png) | ![after](after/page-settings_1024x768.png) | Anchor list (scroll-spy) beside group cards; slider value chips; selects with a chevron. |
| page settings, 1440x900<br>`page-settings_1440x900` | ![before](before/page-settings_1440x900.png) | ![after](after/page-settings_1440x900.png) | Anchor list (scroll-spy) beside group cards; slider value chips; selects with a chevron. |
| page updates, 390x844<br>`page-updates_390x844` | ![before](before/page-updates_390x844.png) | ![after](after/page-updates_390x844.png) | Version cards with a Latest chip. |
| page updates, 844x390<br>`page-updates_844x390` | ![before](before/page-updates_844x390.png) | ![after](after/page-updates_844x390.png) | Version cards with a Latest chip. |
| page updates, 1024x768<br>`page-updates_1024x768` | ![before](before/page-updates_1024x768.png) | ![after](after/page-updates_1024x768.png) | Version cards with a Latest chip. |
| page updates, 1440x900<br>`page-updates_1440x900` | ![before](before/page-updates_1440x900.png) | ![after](after/page-updates_1440x900.png) | Version cards with a Latest chip. |

### Token deltas (Task 6)

| Token or value | Value | Why |
|---|---|---|
| Page column | 1000 px centred (880 px for Updates); Settings is a 190 px anchor list plus a 780 px column from 761 px wide and 501 px tall | Long forms read better in a column; the anchor list is hidden on phones, where one scroll is shorter than a menu |
| Group card (`.pg-sec`, Settings groups) | the Task 4 card fill, 20 radius, icon plus caps heading (`n-*` line icons) | One card look across the pages; no new fill |
| Row (`.srow.pg-row`) | label left, control right, value chip after the control (`em.sv`, `aria-hidden`) | The chip is repainted by `syncSliders`; the slider keeps its own `aria-label` |
| Fields | inputs `rgba(0,0,0,.28)`, 1 px inset ring, 14 radius, 48 px; select with an SVG chevron; focus ring `2px #FF7A1A` offset 3 | Replaces the navy fills in `css/accounts.css` and the old `.sh-b` field rules |
| Buttons on pages | secondary pill `rgba(255,255,255,.07)` + ring; primary orange gradient `#FF8C3A` to `#F26A0A` with `#15130F` text | The lobby and pause look |
| Account cards | `rgba(21,19,15,.5)` + inset ring, 20 radius (was navy) | `css/accounts.css` is the only place the account module is styled; `js/10a-accounts.js` is untouched |
| Report launcher | no `backdrop-filter`, `rgba(21,19,15,.82)` + ring | It floated over every screen as a second blurred layer |
| Leaderboard rank colours | gold `#F5B73B`, silver `#C9CED6`, bronze `#D08A4E`; your row has an orange ring | Rank is also the number, never colour alone |
| End screen | `#end` scrim `radial-gradient(rgba(30,32,18,.2), rgba(20,22,12,.64))`, no blur; `.endc` 560 px, 28 radius, glass fill, `blur(18px) saturate(1.4)`; `--ea/--eb/--ec` tint per result (gold, red `#C9524A`, teal `#5FA8A0`) | One blurred card, solid on Low, phones and reduced transparency |
| End motion | `end-in` card 300 ms, `end-medal` 360 ms, `end-letter` per letter 50 ms apart, `end-rise` for the rest, `end-ring` 1.1 s once; all transform and opacity, `body:not(.lite)` and `no-preference` only | The old ray, float, glint and wave loops are gone; reduced motion shows the final text at once |
| Entry dialog | `#arena-entry` olive glass 460 px, 28 radius, one blur; `body.entry-open` blurs nothing else; `::backdrop` is a plain dim | Spec: dialogs follow the deck look |
| Cine help clips | palette `#23251a` / `#16170f`, accent `#FF7A1A` | The clips were navy |
| New classes | `.pg-snav .pg-sn .pg-sset .pg-sset-h .pg-keys .pg-cta .pg-two .pg-join .pg-code .pg-act .pg-board .pg-upd .pg-list .pg-note .pg-fine .endc .ekick` | Additive |
| New `data-a` | `sgo` (scroll to a Settings group), added to `tools/lib/ui-contract.json` | Every other id, `data-a`, `data-i` and storage key is unchanged |

### Checks added (Task 6)

- `tests/ui-pages.test.cjs` (+8): `settingsNav`, Settings controls, the Help connection check markup, Servers, Codes, Account and end-screen ids, Leaderboard empty state, no blur or `#pg` translucency in the Task 6 rules, the end-screen CSS (one blur, solid fallbacks, motion gate), the entry dialog CSS.
- `tools/probe-ui.mjs` (`task6Checks`, every size and mode): overflow, blur budget and no animation under reduced motion for all seven pages; 44 px targets on touch; contrast; every Settings control changes `S` and its chip repaints; the anchor list scrolls and focuses; Help connection check present; empty Leaderboard; invalid code keeps its text; Servers host then leave offline; the end screen (one blurred card, ids, Play again focused, numbers at once under reduced motion, solid on Low and phones); the entry dialog (one blurred panel, focus stays inside).
- `tools/lib/ui-scenes.mjs`: 53 pictures for the pages, their empty, error and signed-out states, the Low and solid variants, the end screen and the entry dialog.

### Notes (Task 6)

- The Updates notes carry no dates, so none are shown; the cards are versions.
- `js/10b-entry.js` and `css/entry.css` are still unwired (see UNWIRED in `tools/check.mjs`); the entry dialog is styled and tested but not reachable in the live game.
- The Help clips draw on a canvas with `requestAnimationFrame`, which the picture harness freezes, so the clip tiles are blank in the pictures.
- Play again takes focus when the end screen opens (a keyboard player presses Enter to go again); the lobby button follows in Tab order.

## Task 7: the in-match HUD (desktop)

Spec section HUD. The owner approved the Glass deck v6 HUD board with one note: a slightly more gameified feel that still matches the look. This task builds the v6 HUD for real and adds that layer: hit-marker pop, rising damage numbers (larger and orange on headshots), kill-confirm pill, streak chip, wave and boss banners with a sweep, a low-health pulse with a text label, reload progress and an empty-magazine shake, pickup, coin and XP pulses. Everything moves with transform and opacity only, nothing blurs, values are written only when they change, and reduced motion and Low/Potato show the same states without motion. Radar drawing is untouched. Phones and tablets keep their own HUD until Task 8 (the new nodes are hidden under `body.touch` and `html.mobile-ui`).

| Picture | Before | After | What changed |
|---|---|---|---|
| waves with boss, 1440x900<br>`hud-waves_1440x900` | ![before](before/hud-waves_1440x900.png) | ![after](after/hud-waves_1440x900.png) | Glass deck v6 HUD: slim health bar with armor/regen line, boss bar with BOSS tag, five wave ticks, ammo block with slot chips, XP line, scrims instead of blur |
| hit, kill and streak, 1440x900<br>`hud-hit_1440x900` | ![before](before/hud-hit_1440x900.png) | ![after](after/hud-hit_1440x900.png) | Headshot number (orange, larger, tagged), kill-confirm pill, streak chip, direction arc, hit marker |
| low health, 1440x900<br>`hud-low_1440x900` | ![before](before/hud-low_1440x900.png) | ![after](after/hud-low_1440x900.png) | Orange bar, LOW HEALTH label, red vignette pulse (opacity only), wave-start banner |
| duel on a bright map, 1440x900<br>`hud-duel_1440x900` | ![before](before/hud-duel_1440x900.png) | ![after](after/hud-duel_1440x900.png) | Duel readout and two-row leaderboard; text holds contrast on bright snow through the scrims and halo |
| parkour, 1440x900<br>`hud-parkour_1440x900` | ![before](before/hud-parkour_1440x900.png) | ![after](after/hud-parkour_1440x900.png) | No ammo block, timer readout; same base |
| Low tier, 1440x900<br>`hud-low-tier_1440x900` | ![before](before/hud-low-tier_1440x900.png) | ![after](after/hud-low-tier_1440x900.png) | Same states, still: no pulse, no pop, no sweep |
| boss bar only, 1440x900<br>`hud-boss_1440x900` | new state, no Phase A picture | ![after](after/hud-boss_1440x900.png) | Boss bar with name, hp and percent, stage pips, ghost trail |
| boss banner, 1440x900<br>`hud-banner_1440x900` | new state, no Phase A picture | ![after](after/hud-banner_1440x900.png) | Boss wave title card with rule and glint |
| wave banner, 1440x900<br>`hud-wavebanner_1440x900` | new state, no Phase A picture | ![after](after/hud-wavebanner_1440x900.png) | Wave start title card |
| kill confirm, 1440x900<br>`hud-kill_1440x900` | new state, no Phase A picture | ![after](after/hud-kill_1440x900.png) | Kill-confirm pill with headshot tag, streak chip |
| waves, 1024x768<br>`hud-waves_1024x768` | new size, no Phase A picture | ![after](after/hud-waves_1024x768.png) | Same HUD at 1024x768; nothing overlaps |
| hit, 1024x768<br>`hud-hit_1024x768` | new size, no Phase A picture | ![after](after/hud-hit_1024x768.png) | Same HUD at 1024x768; nothing overlaps |
| low, 1024x768<br>`hud-low_1024x768` | new size, no Phase A picture | ![after](after/hud-low_1024x768.png) | Same HUD at 1024x768; nothing overlaps |
| boss, 1024x768<br>`hud-boss_1024x768` | new size, no Phase A picture | ![after](after/hud-boss_1024x768.png) | Same HUD at 1024x768; nothing overlaps |
| banner, 1024x768<br>`hud-banner_1024x768` | new size, no Phase A picture | ![after](after/hud-banner_1024x768.png) | Same HUD at 1024x768; nothing overlaps |
| wavebanner, 1024x768<br>`hud-wavebanner_1024x768` | new size, no Phase A picture | ![after](after/hud-wavebanner_1024x768.png) | Same HUD at 1024x768; nothing overlaps |
| kill, 1024x768<br>`hud-kill_1024x768` | new size, no Phase A picture | ![after](after/hud-kill_1024x768.png) | Same HUD at 1024x768; nothing overlaps |

### Token deltas (Task 7)

| Token or value | Value | Why |
|---|---|---|
| HUD tokens (scoped to `#hud,#bossbar,.dn,#stb,#kcf,#lhv`) | `--ink #F2EBDD`, `--ink-s rgba(242,235,221,.95)`, `--ac #FF7A1A`, `--ac-soft #fdba74`, `--ok #86efac`, `--gold #F5B73B`, `--bad #ef4444`, `--hud-ease cubic-bezier(.22,1,.36,1)` | Board palette; `--ink-s` raised from .9 to .95 so small text holds 4.5:1 on bright maps |
| Text halo `--hud-sh` | `0 0 2px #000, 0 0 3px rgba(0,0,0,.9), 0 1px 5px rgba(0,0,0,.85), 0 0 12px rgba(0,0,0,.6)` | Plain text has no panel; the halo plus the scrims carry contrast |
| Scrims `#hud::before` (240 px top) and `::after` (250 px bottom right) | radial gradients `rgba(10,8,5,.62 to .72)`, no blur | Static, painted once; keep text readable on Frozen Pass sky and snow. They replace chip backgrounds on the plain-text board |
| Coin colour | `#FFD27A` (was `--gold`) | Gold on snow was 3.2:1 |
| Health | 12 px bar, fill by `transform: translateX(calc(-100% + var(--f)*100%))`, `#hpt` ghost via `--g` | No width writes; ghost-trail observer in `js/11-main-loop.js` reads `--f`, writes `--g` |
| Wave readout | cap `#top` plus five 28x4 ticks (`#wvt`, `data-f` filled, `data-b` boss) | Five ticks per boss cycle (`HudPure.waveTicks`) |
| Armor | `#arm` "Armor -N%" from `PU.arm` | Ruling E2: no shield stat exists, so Shield shows the armor boost only |
| Low health | below 30 hp: bar turns orange, `#lowl` "LOW HEALTH", heart beat, `#lhv` vignette opacity pulse `hud-lhp` | More than colour: label plus motion |
| Hit marker | four ticks, white / orange (`.hd`) / red (`.kl`), pop `hud-hm` and `hud-hmk` | Short scale pop |
| Damage numbers | Bungee, `.big` when damage >= 28% of max hp, `.hs` orange with a "Headshot" tag, `hud-dn-a/b` and `hud-dnh-a/b` | Rise and fade; two identical keyframes swapped so a restart needs no reflow |
| Kill confirm `#kcf` | pill `rgba(190,30,40,.92)` white text, "X down", headshot tag, `hud-kcf-a/b` 1.1 s | New node |
| Streak `#stk` | chip "x3 streak" from 3 kills, pops on change | `HX.reset()` on match start clears it |
| Banners `#stb` | Bungee 30 px, rule `::before`, glint sweep `::after`, `hud-stb-a/b` 1.9 s; kinds `wv` and `bs` | Wave start and boss wave |
| Boss bar | `#bossbar` pill header (`.bh` with `.bn`, `.bx`), fill and ghost by `--f`, stage pips `.bp`, intro `in/in2` | Text "2,245 / 3,621 - 62%" |
| Ammo | 52 px numerals, `.low`, reload progress bar `--p`, empty shake `sh1/sh2`, slot chips `#slots` (1 gun, 2 Knife, G Grenade) | Reload ring `#rlr` keeps its place at the crosshair |
| Pulses | `.pa/.pb` coin, `.tk/.tl` wave tick, `.bo/.bp2` boost change, `#xpbar.xa/.xb` XP | Opacity or transform only |
| Reduced motion and `body.lite` | pulses, pops, sweeps off; banners, kill confirm, damage numbers and the direction arc hold with `hud-fade` / `hud-fade2` (step-timed, no movement) then hide | Every state still shows. Two identical fade keyframes are swapped so a second event restarts the hold |
| Removed | the old HUD block in `css/style.css` (89 lines) and the kill-feed animation lines in `css/glass.css` | Replaced by `css/ui-v6-hud.css` |
| New ids | `wvt stk arm slots lowl kcf` in `tools/lib/ui-contract.json` | Every old HUD id is unchanged |

### Checks added (Task 7)

- `tests/ui-hud.test.cjs` (16 tests): pure helpers (`js/07c-hud-pure.js`), a static scan of every HUD rule (no `backdrop-filter`, `filter`, `will-change`, no layout-property transitions), reduced-motion and `body.lite` coverage, chip fill alpha, ids present, order of old children.
- `tools/probe-hud.mjs` (39 checks in the default run, 43 across all four modes): see `tools/README.md`.
- `tools/lib/ui-scenes.mjs`: 17 HUD pictures (waves, hit, low, boss, banner, wave banner, kill at 1440x900 and 1024x768, plus duel, parkour and Low tier).

### Notes (Task 7)

- No power-up timer chip: the game's `PU` boosts are permanent for the match, so there is no timer to show.
- The scope reticle (`#scopeov`) and the death card (`#dth`) have their own filters and are exempt from the no-filter rule.
- The kill streak used to carry into the next match; `startGame0` now calls `HX.reset()` (a small behaviour fix).
- `hitMark()` lives in `js/02-render-audio.js` (off limits) and still forces a reflow once per hit; the HUD effects code written here uses none.
- On very bright maps the dark scrims read as soft smudges at the top; that is the cost of no blur and no chip backgrounds on the plain-text board.
- Phones and tablets keep their HUD until Task 8 (done, see below).
- Load (one `npm run load`, 3 runs each): desktop 99 ms playable, mid 6611 ms, low 13169 ms, 1212 KB in 81 requests; `tools/load-baseline.json` has 1052 / 8456 / 15675 ms, 1217 KB, 73 requests. Time and bytes did not regress; Task 7 adds two requests (`css/ui-v6-hud.css`, `js/07c-hud-pure.js`).

## Task 8: the phone HUD (touch controls and in-match HUD)

Spec section HUD, phone paragraph. The same v6 HUD as Task 7 (same hit feedback, damage numbers, banners, low-health state, radar, streak chip, tokens, no second implementation) placed for thumbs. Everything is positioned from `--ml --mr --mt --mb` (10 px or the safe-area inset), so nothing sits under a notch or a rounded corner. Phones and tablets share one rule set under `html.mobile-ui`; there is no backdrop blur anywhere in the HUD or the controls.

| Picture | Before | After | What changed |
|---|---|---|---|
| waves with boss, 844x390<br>`hud-waves_844x390` | ![before](before/hud-waves_844x390.png) | ![after](after/hud-waves_844x390.png) | Phone HUD: one-line health row with coins, 118 px radar, boosts column beside it, boss bar between the columns, 40 px ammo with one slot chip and a +2 count, dark touch discs |
| hit, kill and streak, 844x390<br>`hud-hit_844x390` | ![before](before/hud-hit_844x390.png) | ![after](after/hud-hit_844x390.png) | Headshot number, kill-confirm pill, streak chip above the ammo, direction arc scaled to the short side |
| parkour, 844x390<br>`hud-parkour_844x390` | ![before](before/hud-parkour_844x390.png) | ![after](after/hud-parkour_844x390.png) | No radar or ammo; timer readout under the control row |
| waves, 390x844<br>`hud-waves_390x844` | ![before](before/hud-waves_390x844.png) | ![after](after/hud-waves_390x844.png) | Portrait: readout and radar stacked top left, boss bar full width under them, ammo centred above the thumbs |
| notch, 844x390 (44 px side insets)<br>`hud-notch_844x390` | ![before](before/hud-notch_844x390.png) | ![after](after/hud-notch_844x390.png) | Every box and control moves in by the inset; nothing under the notch |
| low health, 844x390<br>`hud-low_844x390` | new state, no Phase A picture | ![after](after/hud-low_844x390.png) | Orange bar, LOW HEALTH label, stronger red vignette (phones have no post-process tint) |
| boss, 844x390<br>`hud-boss_844x390` | new state, no Phase A picture | ![after](after/hud-boss_844x390.png) | Boss bar width capped between the two columns |
| boss banner, 844x390<br>`hud-banner_844x390` | new state, no Phase A picture | ![after](after/hud-banner_844x390.png) | Banner sits under the boss bar and above the crosshair |
| wave banner, 844x390<br>`hud-wavebanner_844x390` | new state, no Phase A picture | ![after](after/hud-wavebanner_844x390.png) | Wave start card |
| kill confirm, 844x390<br>`hud-kill_844x390` | new state, no Phase A picture | ![after](after/hud-kill_844x390.png) | Kill pill and streak chip clear of each other |
| duel, 844x390<br>`hud-duel_844x390` | new state, no Phase A picture | ![after](after/hud-duel_844x390.png) | Duel readout |
| low, 390x844<br>`hud-low_390x844` | new state, no Phase A picture | ![after](after/hud-low_390x844.png) | Portrait low health |
| boss, 390x844<br>`hud-boss_390x844` | new state, no Phase A picture | ![after](after/hud-boss_390x844.png) | Portrait boss bar |
| banner, 390x844<br>`hud-banner_390x844` | new state, no Phase A picture | ![after](after/hud-banner_390x844.png) | Portrait banner |
| wave banner, 390x844<br>`hud-wavebanner_390x844` | new state, no Phase A picture | ![after](after/hud-wavebanner_390x844.png) | Portrait wave banner |
| kill confirm, 390x844<br>`hud-kill_390x844` | new state, no Phase A picture | ![after](after/hud-kill_390x844.png) | Portrait kill pill and streak |
| hit, 390x844<br>`hud-hit_390x844` | new state, no Phase A picture | ![after](after/hud-hit_390x844.png) | Portrait hit feedback |

### Layout (844x390)

- Left column: health row (heart, 10 px bar, number, coins) at the top, radar 118 px under it, then low-health label, regen line and boosts to the right of the radar (the "No boosts yet" hint is hidden on phones). The radar bottom (158 px) sits above the stick zone `#tz` (starts at 164 px), so it never covers the move thumb.
- Top centre: mode readout, wave ticks, kill count; width capped between the left column and the control row.
- Right: control row (pause 44, scoreboard, emote, map, 44 each), then the kill feed (3 lines, oldest hidden, hidden while the emote list is open, hidden in portrait).
- Bottom: ammo between the two thumbs (40 px numerals, one slot chip plus a "+2" count, weapon name hidden because the chip carries it), streak chip above it, 4 px XP line along the edge with its label centred above the home indicator.
- Boss bar: `min(46vw, 400px)` and never wider than the gap between the columns (portrait `min(86vw, 520px)` under the radar).
- Banner, message line, kill confirm and boss bar never cover each other or the crosshair (the message line sits under the crosshair on landscape).

### Token deltas (Task 8)

| Token or value | Value | Why |
|---|---|---|
| Phone column offset `--cl` (scoped to `html.mobile-ui #hud`) | `var(--ml) + 124px` | Text column right of the 118 px radar |
| Radar | 118 x 118 px, no drop shadow, ring `rgba(242,235,221,.34)` | Spec size; shadow costs paint on phones |
| Ammo numerals | 40 px (was 32), reload state 22 px | Spec: 40 px or more |
| Health row | 22 px high, 10 px bar, 16 px number, coins 14 px | One line without truncation |
| Readout | `#top` 17 px, `#sub` 11 px, ticks 20 x 4 px | Fit between the columns |
| Kill feed | 26 px chips, 13 px text, last 3 lines only | Spec: 3 lines |
| Slots | active chip only plus `+2` / `+1` count | Spec: collapse to the active slot and a count |
| Boss bar | `min(46vw,400px, 100% - 2*(--ml + 248px))` landscape, `min(86vw,520px)` portrait | Never touches the columns |
| Direction arc `--hs` | `min(220px, 46vmin)` | Scales to the short side |
| Low-health vignette on phones | `inset 0 0 calc(44px + 70px*--lh) rgba(220,20,30,.9)` | The post-process red tint is not drawn on phones, so the vignette alone has to carry the state |
| Scrims | top: two ellipses behind the health row and the left column (`.8`/`.66`), bottom: one behind the ammo | Static gradients; contrast 4.5:1 on Frozen Pass |
| Touch discs | fill `rgba(21,19,15,.68)`, ring 2 px `rgba(242,235,221,.6)`, 1 px black outline, labels Barlow Condensed 10 px caps; fire discs `rgba(190,60,16,.72)` with `#FFB070` ring; held `rgba(255,122,26,.9)` scale .92 | Legible on snow and on night maps, matches the HUD palette |
| Reload cue | `#trl` gets an orange ring while `#ammo.low` | Static, no animation |
| `--control` | 48 px (unchanged), top buttons 44 px, emote list buttons 44 px (were 38) | 44 px rule |
| Banner and message | `#stb` 24 px at 29% (portrait 32%), `#msg` 17 px under the crosshair (portrait 19 px at 40%) | Four transient pieces never overlap |
| Removed | old phone geometry for the HUD from `css/mobile.css` (28 lines) and `css/style.css` (touch HUD block) | One owner: `css/ui-v6-hud.css` |

### Checks added (Task 8)

- `tools/probe-hud.mjs` mode `phone` (72 checks, 844x390 touch): overlap of every HUD box, control and the stick in waves, low health, Gun Game with kills, duel, parkour, tutorial and range; every control 44 px or more (15 buttons, gun picker, emote list); radar 118 px and clear of `#tz` and `#tj`; kill feed 3 lines; health, wave and kills on one line unclipped; ammo 40 px; no sideways overflow; every box inside the screen; no backdrop-filter, filter or will-change; contrast 4.5:1 on Frozen Pass and Forge; the notch scene (44 px insets: nothing in the inset, nothing overlapping, controls clear of a 21 px home indicator); banner, message, kill confirm and boss bar apart; rotation to 390x844 keeps every id visible or intentionally hidden (kill feed, XP label), no overlap, 44 px.
- `tests/ui-hud.test.cjs` (+7 tests, 23 in all): phone sizes, inset variables, old geometry removed, 44 px rules, no blur or filter in the phone rules, arc and vignette.
- `tools/lib/ui-scenes.mjs`: 17 phone pictures (844x390: waves, hit, low, boss, banner, wave banner, kill, parkour, duel, notch; 390x844: the first seven).

### Notes (Task 8)

- The plan names `#tl` as the left stick area and `#tz` as the fire area. In the code `#tl` is the whole-screen look layer and `#tz` is the left move zone, so the probe checks the radar against `#tz` and the visible stick `#tj`, and the right-hand text against every control rectangle.
- The plan's "12% inset zone" is read as the 44 px inset itself (12% of 844 is 101 px, which the 118 px radar would have to enter to sit beside the left control).
- Portrait hides the kill feed and the XP label on purpose; the stick, fire and reload controls keep their ids, `data-a` and behaviour (no JS touched).
- Visible control labels still say TAB and MAP (desktop key names); changing them means touching the touch builder in `js/11-main-loop.js`, which this task leaves alone. The `aria-label` values are plain words.
- Tablets use the phone rules as before (the HUD is small on a tablet, but nothing overlaps).
- `pause-parkour_844x390` changed only because the HUD shows behind the dimmed pause deck.
- Load (one `npm run load`, 3 runs each, after the whole phase): desktop 91 ms playable, mid 6564 ms, low 13162 ms; 1213 KB desktop and 1128 KB mid and low, 81 requests, hosts 127.0.0.1 only. The old `tools/load-baseline.json` (1052 / 8456 / 15675 ms, 1217 KB, 73 requests, three outside hosts) predates the Foundation self-hosting, so it was re-written with this run (`npm run load -- --out tools/load-baseline.json`). Time and bytes did not regress; requests went from 73 to 81 (+11 percent, over the 5 percent line: the new CSS and JS files of Phase A and B, `ui-v6*.css`, `10d` to `10f`, `07c`).
- `tools/probe-ui.mjs` takes about 28 minutes for the full run (1671 s measured on 13 Dec 2026, 4149 checks); the old figure of about 3 minutes in `tools/README.md` is replaced.
- Gate list (13 Dec 2026): `npm test` 338 pass, `npm run check` pass, `probe-ui` 4149 pass, `probe-conn-check`, `probe-account-deferral`, `probe-topbar`, `probe-lobby`, `probe-shop`, `smoke` pass, `perf` 40 views 0 over budget, `probe-hud` 154 checks in five modes. Two checks failed once and passed on an immediate rerun with no change: `probe-lobby-pause` (frames drawn in a 4 s timing window) and two `probe-hud` checks in motion and Low mode (a boss slam shook the page while the fixed boxes were measured); both are timing-sensitive on a busy machine.
- `npm run shots`: the phone HUD pictures are new or changed on purpose; the desktop HUD, pause and page pictures differ from the previous run by world content only (the worlds behind them are not identical from run to run), with no CSS of theirs touched.

## Load time against Foundation

Reference: the Foundation branch (`docs/foundation-results.md`) measured desktop 83 ms, mid phone 6290 ms, low phone 12579 ms, 72 requests. The UI branch (`tools/load-baseline.json`, 13 Dec 2026) measures desktop 91 ms, mid 6564 ms, low 13162 ms, 81 requests. The UI branch is about 4 to 5 percent slower than Foundation on the mid and low profiles (+4.4 and +4.6 percent) because of the new stylesheets and scripts (`ui-v6*.css`, `10d` to `10f`, `07c`). Both are still far below the original 1052 / 8456 / 15675 ms. The planned recovery is the stylesheet-merge task: `tools/build-site.mjs` concatenates the render-blocking stylesheets into one `css/app.css` at build time, which cuts the request count back down.

## Pictures index, all eight tasks

| Task | Pictures (`docs/ui-phase-b/after/`) | Section |
|---|---|---|
| 1 pause behaviour | `pause-*` | Task 1 |
| 2 pause restyle | `pause_*`, `pause-armed`, `pause-audio`, `pause-low`, `pause-parkour`, `pause-solid` | Task 2 |
| 3 lobby on phones | `lobby*`, `lobby-tabs-end_390x844` | Task 3 |
| 4 Loadout and Index | `page-loadout*`, `page-index*` | Task 4 |
| 5 Battle pass and Quests | `page-battlepass*`, `page-quests*` | Task 5 |
| 6 other pages, dialogs, end screen | `page-settings*`, `page-help*`, `page-servers*`, `page-codes*`, `page-leaderboard*`, `page-updates*`, `page-account*`, `entry-dialog_*`, `end-*` | Task 6 |
| 7 desktop HUD | `hud-*_1440x900`, `hud-*_1024x768` | Task 7 |
| 8 phone HUD | `hud-*_844x390`, `hud-*_390x844` | Task 8 |

## Not tested on real hardware

Everything above was measured in headless Chromium with touch and mobile emulation. Not tested on a device: the notch and rounded corners (the notch scene sets the inset variables by hand, it does not read a real `env(safe-area-inset-*)`), real thumbs on the controls (reach and accidental touches), a gamepad on the pause screen and the HUD, `backdrop-filter` in Safari and Firefox (the HUD uses none; the pause deck and the page sheet do), and VoiceOver or TalkBack on the pause deck and the radar label.

## About the pictures

The before and after pictures this page lists (about 80 MB of PNGs) are kept on the maintainer's computer and are not in git, so the repository stays small. Regenerate them with `npm run shots` (see `tools/README.md`).
