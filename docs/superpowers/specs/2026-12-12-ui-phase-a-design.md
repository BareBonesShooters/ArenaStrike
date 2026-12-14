# UI rebuild, Phase A: lobby and shop

Status: **draft for owner review 2026-12-12**. Branch `ui-rebuild` (from `foundation-upgrade` f22627f). Part of `2026-12-10-mega-upgrade-roadmap.md`. HUD, loadout, quests, battle pass, settings and the other pages are later phases.
Evidence: `.superpowers/ui-rebuild/feature-inventory.md` (every feature and id; line numbers below refer to it and to the worktree as of f22627f). Visual targets: `.superpowers/ui-rebuild/targets/Glass-deck-v6-lobby.dc.html` and `...-shop.dc.html` (1440x900 mock-ups; sizes, colours and copy in this doc come from them).

## Intent

The owner picked a hybrid: the **look** of "Glass deck v6" (refined glass: translucent olive-tinted panels, hairline rim lights, big radii, orange `#FF7A1A` accent) with the **structure** of the "Console deck" (top bar, game-mode list, one big mode card, bottom key-hint bar). Phase A rebuilds the two screens every session starts in: the lobby (Play) and the Shop. It must keep every feature the game has today; only the look and layout change.

## Goals

1. A persistent top bar replaces the left rail on the lobby and on every page: logo, tabs Play / Loadout / Shop / Index / Battle pass / Quests (new-dot) / More, coins chip, profile chip (level + segmented XP), settings gear.
2. Lobby body: Game mode list (name + one line), a mode card (header with level arrows, Solo/Party switch, difficulty with what it changes, three stat tiles, PLAY with ENTER key, secondary options), Daily quests and Battle pass cards, bottom key-hint bar.
3. Shop with the same top bar (Shop active), breadcrumb, section tabs, category chips, item cards with a full-width state strip, a segmented collection bar with page arrows, a selected-item panel with 10-pip stat bars, rarity tag, Buy with ENTER key.
4. Motion that feels right and costs nothing: transform and opacity only, 150 to 300 ms, interruptible, honours reduced motion and the quality tiers.
5. Same or lower GPU cost than today: at most 2 blurred panels in the lobby, 1 in the shop, solid fallbacks, `body.pg-open` behaviour intact.
6. Phones keep working at 844x390 and 390x844.

## Non-goals

Gameplay, HUD, in-match pause menu, end screen, and the page bodies of Loadout, Index, Battle Pass, Quests, Settings, Servers, Account, Help, Codes, Updates, Leaderboard, Reports, Developer (they get the top bar and the new tokens, no re-layout). No new fonts or outside hosts. No rename of any `data-a`, `PG` key, id the code reads, or save key.

## Decisions already made by the owner

Look = Glass deck v6; UX = Console deck; Living world and Arena poster rejected. Orange `#FF7A1A` accent. Fonts Outfit (UI), Barlow Condensed (caps labels), Bungee (display numbers and headings), all served from the game's own folder.

## Open decisions for the owner (defaults used in the plan)

| # | Question | Default in plan |
|---|---|---|
| D1 | The mock shows a **Wishlist**. The game has none. Build it (heart on the selected item, "Wishlist N" filter, new additive save key `S.wish`)? | Yes, small, in Task 3 |
| D2 | The mock's level header ("Level 1 of 8", prev/next) and the **Best wave / Runs / Avg coins** tiles and **Continue** need data the game does not have: levels rotate by wave (`LV.cycle`, not chosen), and no per-mode stats or resumable run are saved. | Arrows browse a read-only level preview (no gameplay change). Tiles read a new additive `S.ms[mode]={runs,best,coins}` written once when a match ends (Task 2, the only game-logic touch). **Continue is left out.** |
| D3 | The mock's "Lv 24 / level lock" strip on shop items. No item has a level requirement today (Battle Pass items are excluded from the shop). | Strip variants are Owned, Equipped, price, "need N more", Case only. No level lock. |
| D4 | Difficulty labels: mock says Rookie / Soldier / Elite / Nightmare, game says Easy / Medium / Hard / Nightmare. | Keep the game's labels and values (`easy`..`impossible`). |
| D5 | Menu gamepad navigation does not exist (only in-match). The key-hint bar shows pad buttons (A, B, LB, stick). | Build a small menu navigator (Task 4); hints show pad glyphs only when a pad was used. |

## Feature mapping (nothing is dropped)

Rail groups go away. Columns: old place, new place, ids and `data-a` kept (all unchanged unless marked NEW).

| Feature (inventory ref) | New place | Kept ids / `data-a` |
|---|---|---|
| Rail Play: Servers, How to play (1.2) | Servers in the **More** menu. How to play: link in the Game mode panel footer ("How to play", "Can't connect?") inside `#lobby`, and in More | `data-a="page" data-v="servers"`, `data-v="help"` |
| Collection: Shop, Loadout, Index (1.3) | Top-bar tabs | `data-v="shop"`, `"load"`, `"index"` |
| Progress: Battle Pass, Quests (1.4) | Top-bar tabs, Quests tab carries the new-dot (`questDot()` retargeted) | `data-v="bp"`, `"quests"`, class `.rdot` |
| Redeem codes (1.4) | More menu | `data-v="codes"` |
| Leaderboard, Updates (1.5) | More menu | `data-v="board"`, `"updates"` |
| Settings (1.6) | Gear button in the top bar | `data-v="settings"` |
| Account / sign in (1.20) | More menu entry and profile popover link; label span kept | `#account-button` + inner `span`, `data-v="account"` |
| Developer panel (1.6) | More menu, `hidden` until unlocked | `#developer-button` |
| Profile card: name, avatar, background, coins, streak (1.7) | Profile chip (avatar `#pfpic`/`#av`, level, XP) opens a small **solid** popover holding name input, win streak, account link. Coins chip in the bar | `#nm`, `#pfpic`, `#pfo`, `#av`, `#sk`, `#cn` |
| Join by code (1.8) | "Join with code" row under the mode list (always visible, as today) | `#jc`, `data-a="join"`, `#ml` |
| Mode picker (1.9) | Game mode list, one row per mode (all 11 modes kept, list scrolls) | `#mds`, `#mi`, `data-a="mode"` |
| Bot difficulty (1.10) | Difficulty row in the mode card + "what it changes" line | `#o-df`, `#sg-df`, `#o-dft`, `data-a="df"`, hidden `#df` |
| Rounds to win (1.11) | Options row in the mode card (Duel only) | `#o-rd`, `#sg-rg`, `data-a="rg"`, hidden `#rg` |
| Parkour knife, Monster Rush ghost level, Ghost race (1.12-1.14) | Options rows in the mode card, same visibility rules | `#o-pkk`, `#o-gl`, `#glinfo`, `#o-ghost`, `#ghinfo`, `data-a="pkknife"`, `"gl"`, `"ghost"` |
| Party setup: mode tiles, bots, bot level (1.15) | Shown when the Solo/Party switch is on Party (and for party-type modes) | `#o-party`, `#pm`, `#perk`, `#sg-pb`, `#sg-pd`, `data-a="pmode"`, `"pbots"`, `"pdiff"` |
| Custom Gamemodes, dev-gated (1.16) | Collapsed section at the bottom of the mode list panel, lock icon until unlocked | `#o-gr`, `#sg-gr`, `#grinfo`, `data-a="custommode"`, `"devaccess"`, `"devlock"` |
| Play button (1.17) | PLAY pill with ENTER key tag | `#go`, `#gotxt`, `data-a="play"` |
| Host a server (1.19) | Secondary button next to PLAY, online modes only | `#hostbtn`, `data-a="host"` |
| Tutorial (1.18) | Its own mode row (with "New" tag) | `data-a="mode" data-v="tut"` |
| Report a problem (1.21) | Footer launcher stays in the lobby; a More menu item on every page | `.report-launcher`, `data-account-action="reports"` |
| Sign-in dialog, toasts, world backdrop (1.22-1.24) | Unchanged | `#arena-entry`, `#toasts`, `backdrop()` |
| Connection check (3.9) | Help page unchanged; reachable from the lobby link above | `#ccsec`, `#cc-out`, `.connrow`, `data-a="cccheck"`, `"cccopy"` |
| Shop tabs Cases / Finishers / Items (2.1) | Segmented tablist in the shop header (three tabs, mock shows two) | `data-a="shtab"`, `.shtabs` |
| Case filter chips (2.2) | Category chip row | `data-a="shcat"` |
| Open-at-once x1..x10, Skip animation, Auto open (2.3-2.5) | Selected-case panel (right column) | `data-a="cq"`, `"skipc"`, `"autoc"` |
| Case cards, odds bar, collected % (2.6-2.7) | Cards with state strip (price or "need N more"); odds in the right panel | `data-a="case"`, `.odb`, `.odl` |
| Case reel, reveal, refund, case stats, Cine (2.8-2.10, 2.20) | `#reelbox` stays the first element of the main column (zero height when idle) | `#reelbox`, `.won`, `#cine` |
| Item category chips with owned/total (2.12) | Chip row, owned/total on every chip | `data-a="shic"`, `"shif"` |
| Item cards: buy, Owned, Case only (2.13) | Cards with state strip; Buy button in the right panel with ENTER key | `data-a="itembuy"`, `.fno` |
| Finishers: equip, buy and equip (2.14) | Same cards, strip shows Equipped / Equip / price | `data-a="fin"`, `"finbuy"`, `"shff"` |
| Thumbnails, strengths and weaknesses sheet (2.16, 2.18) | Right panel preview and "Strengths and weaknesses" button | `[data-th]`, `data-a="wsh"`, `"wshx"`, `#wsh` |
| Coin counter tween (2.19) | `paintCoins()` extended to the new chip and to level/XP | `#cn`, `#pgn` (kept, hidden under the bar) |
| Wishlist (2.15, not in code) | NEW, D1 | `data-a="wish"` NEW, `S.wish` NEW |
| Pause menu, end screen (3.14-3.15) | Untouched; top bar hidden in match | `#ps`, `#end` |

## Layout

**Top bar** (`#topbar`, `position:fixed`, outside `#lobby` and `#pg`, shown when `body.ui-bar`, set by `show()` for views lobby and pg). 64 px tall, padding 0 40, background `linear-gradient(180deg,rgba(21,19,15,.84),rgba(21,19,15,.5))`, 1 px bottom rim `rgba(255,255,255,.1)`, no blur. Tabs 64 px tall, 16 px Outfit 500/600, 18 px line icon, 3 px orange underline on the active tab (one moving element, see Motion). Coins chip and profile chip are 42 px pills (`rgba(21,19,15,.62)`, 1 px `rgba(255,255,255,.1)`). Profile chip: 30 px avatar disc, name, `Lv N`, six 9x6 px XP segments. `N` = `bpTier()` (150 tiers), segments = progress inside the current tier.

**Lobby** (1440x900 reference, content between bar and hint bar): Game mode panel left (x 40, y 96, w 330, radius 24, glass), mode card centre (x 410, w 640, radius 26, glass), Daily quests and Battle pass cards right (x right-40, w 310, radius 20, solid pill, y 96 and 256), key-hint bar bottom (52 px). Rows 64 px, icon tile 40 px, selected row `rgba(255,122,26,.16)` with a 3 px accent bar. Mode card: 124 px header image (the mode's backdrop, gradient to ink) with title, Bungee 24; prev/next 44 px pills; below, Solo/Party switch, caps label, Bungee 56 mode name, 18 px description, difficulty pills (40 px), effect line, three 64 px stat tiles, PLAY 300x64 pill (Bungee 24, gradient `#FF8C3A` to `#F26A0A`, ENTER tag). Quests card: "N of M done" with segmented bar, line "Next: <quest> a/b" (quests auto-complete in this game, so there is no claim button; `ACT.claim` is dead code). Battle pass card: "Tier N of 150", 10-segment bar to next tier, "x / y XP", "Claim N rewards" (`data-a="bpall"`) shown only when claimable, otherwise "Open battle pass".

**Shop** (`#pg` with the shop sheet, 1280 wide on desktop, radius 30, one glass panel): header row with breadcrumb caps "Shop · Items", Bungee 30 title (the owner-approved mock's size; 38 was this spec's first guess), segmented tabs, Wishlist pill; chip row; main column (836 px: grid of cards, then collection bar with page arrows); right panel 340 px (the approved v6 mock's width; 836 + 24 + 340 fits the 1280 sheet, and the first draft of this spec said 380) (selected item: preview 120 px, rarity tag, name, wishlist heart, description, 10-pip stat rows, strengths button, Buy with ENTER tag). Cases tab: cards are cases, right panel shows odds, quantity, skip and auto toggles, case stats, Open button.

**Item card**: preview, name, rarity tag, and a full-width state strip at the bottom: Owned (check, green-tinted ink), Equipped, price with coin icon, "Need 340 more" (muted), "Case only" (lock). Selected card gets a 2 px accent ring.

**Collection bar**: 20 segments, filled count = `round(owned/total*20)`, label "5 / 14 owned", prev/next page arrows with "Page 1 of 2". Page size 8 on desktop; on phones no paging (grid scrolls).

## Tokens (`css/ui-v6.css` `:root`)

Colour: `--ink #F2EBDD`, `--ink-2 rgba(242,235,221,.75)`, `--ink-3 rgba(242,235,221,.7)` (changed from .6 in Task 4 so it reaches 4.5:1 on the brightest sampled backdrop; the mock's .5 values are decorative only), `--bg #15130F`, `--ac #FF7A1A`, `--ac-hi #FF8C3A`, `--ac-lo #F26A0A`, `--gold #F5B73B`, `--ok #86efac`, `--glass-fill rgba(28,30,22,.74)` (changed from .58 in Task 4), `--glass-solid rgba(32,34,26,.94)`, `--pill rgba(21,19,15,.62)`, `--rim rgba(255,255,255,.12)`, `--rim-top rgba(255,255,255,.18)`, `--pip-off rgba(255,255,255,.16)`.
Radius: `--r-chip 14px`, `--r-card 20px`, `--r-panel 24px`, `--r-big 30px`, pills fully round.
Type: `--f-ui Outfit`, `--f-cap "Barlow Condensed"` (700, caps, tracking .16em; the repo ships only the ExtraBold file as "Arena Display", so caps use "Arena Display" 800 with .12em until a 700 file is added; a visual difference of weight only), `--f-display Bungee` (`css/Bungee-Regular.ttf` exists but has no `@font-face`; Task 1 adds it, `font-display:swap`). Sizes 13/14/16/18/24/38/56 px; fixed pixel sizes scale with `clamp()` on small screens.
Motion: `--dur-1 150ms`, `--dur-2 220ms`, `--dur-3 300ms`, `--ease-out cubic-bezier(.23,1,.32,1)` (already in style.css), `--ease-in-out cubic-bezier(.32,.72,0,1)`.
Glass recipe: `linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02)), var(--glass-fill)`, `backdrop-filter:blur(18px) saturate(1.4) brightness(.8)` (brightness(.8) added in Task 4), 1 px `--rim`, `inset 0 1px 0 --rim-top`, `0 24px 60px rgba(0,0,0,.35)`.

## Animation spec

Rules for every animation in this phase: only `transform` and `opacity` change; duration 150 to 300 ms; never animate `backdrop-filter`, `filter`, `box-shadow`, `width`, `height` or layout; use CSS transitions (interruptible) for state changes and one-shot keyframes only for entry; `will-change` only on the moving ink elements while moving.

| Motion | Spec |
|---|---|
| Entry stagger | When a view opens (the existing `.enter` gate, `enterEl()`, 520 ms): cards fade and rise 10 px, 220 ms, `animation-delay: min(var(--i)*30ms, 240ms)`, `backwards` fill. Never replayed by tab, filter or selection re-renders (existing rule) |
| Tab underline slide | One `.tb-ink` element: `transform: translateX(x) scaleX(w)`, `transform-origin:left`, 220 ms `--ease-in-out`. JS measures the active tab once on open and on resize. Same trick for the mode-list accent bar (`translateY`) |
| Press feedback | `:active` `scale(.97)`, 90 ms in, 150 ms out; primary PLAY `scale(.98)` |
| Hover (pointer:fine only) | Buttons `translateY(-1px)`; shop cards `translateY(-2px)` plus an `::after` rim ring that fades with opacity |
| Select | Shop card ring `::after` opacity 0 to 1, 150 ms, plus `scale(1.01)` on the card; mode card content cross-fades (opacity 150 ms, 6 px rise) when the mode changes |
| Count-up | Coins, Lv, XP, quest and pass numbers: extend `paintCoins()` (rAF tween, retargets from the current displayed value so it is interruptible); `font-variant-numeric:tabular-nums`; write `textContent` only |
| Collection bar | Segments change colour with a `scaleY` pop (150 ms) only on the segment that changed |
| More menu | Panel opacity and `translateY(-4px)` 150 ms; closes on Escape, outside click, tab change |
| Existing | Case reel, Cine, Glide, LoadoutPreview untouched |

Gates: `@media (prefers-reduced-motion:reduce)` sets stagger, hover lift, slides, pops and the cross-fade to none (state changes are instant; count-up jumps). Quality tiers: `body.lite` (Low and Potato) removes stagger, hover lift and cross-fade and keeps only colour/opacity state changes at 120 ms. A global rule at `style.css:291` already zeroes durations under reduce; the new CSS also sets them explicitly so it does not rely on it.

## Performance

- **Blur budget.** Lobby: exactly two `backdrop-filter` elements (Game mode panel, mode card). Shop: exactly one (the shop sheet). Top bar, quest and pass cards, pills, item cards, right panels, hint bar, popover, More menu: no blur (solid translucent). Enforced by a static test that counts `backdrop-filter` declarations in `ui-v6.css` per view scope, plus a browser probe that counts elements whose computed `backdrop-filter` is not `none`.
- **Solid fallback.** `.glass` becomes `--glass-solid` with `backdrop-filter:none` under `@supports not (backdrop-filter:blur(1px))`, `prefers-reduced-transparency:reduce`, `body.lite` (Low, Potato, and auto-quality drops, which set `body.lite`), and `html.mobile-ui` on screens under 700 px short side. Mock lines 19 to 21 are the model.
- **`body.pg-open` and opaque `#pg`.** `show()` keeps `document.body.classList.toggle("pg-open", v==="pg")` (UI:20). `pgCovers()` (LOOP:133-141) reads `#pg` computed style once per opening and skips the world only if `backgroundImage==="none"` and the colour is opaque. Today `#pg` is a thin gradient so the world draws at half rate behind the sheet; the shop keeps that (the mock shows the dimmed arena). New rule: on `body.lite`, `prefers-reduced-transparency` and phones, `#pg{background:#15130F;background-image:none;opacity:1}` so the loop skips the world entirely. The top bar and key-hint bar live outside `#pg`, so they never change that check. Known limit: the check is per opening, so a tier change while a page is open applies at the next opening (same as today).
- **Frame budget.** No new rAF loops except the existing coin tween and the menu navigator, which polls `getGamepads()` only while a pad is connected and a menu view is open. `node tools/perf.mjs` must report 0 over budget; lobby and shop use no new per-frame work.
- **Weight.** Two new CSS files (about 20 KB) and two small JS files, picked up automatically by the precache walk; no fonts beyond the existing `Bungee-Regular.ttf`.

## Accessibility

Top bar is `<nav aria-label="Main">`, tabs are buttons with `aria-current="page"` on the active one; the Quests tab label includes "(new)" via `aria-label` when the dot shows. More is a `aria-haspopup="menu"` button with `aria-expanded`, items `role="menuitem"`, arrow keys move, Escape closes and returns focus. Mode list rows keep `aria-pressed`; difficulty and Solo/Party are `role="group"` with `aria-pressed` buttons; stat pips are `role="img"` with "Damage 4 of 10". Focus ring `2px solid #FF7A1A` offset 3 px on every control (never removed). Targets at least 44x44 px on touch. Text contrast at least 4.5:1 on the solid fallback and on glass over the brightest map backdrop (checked in Task 4). Hint bar is `<nav aria-label="Key hints">`; it only repeats actions that already have buttons, so it is never the only way to do something. Focus order: top bar left to right, then main content top-left to bottom-right, then hint bar is not focusable. Keys in menus: Enter activates (Buy/Play when no other control has focus), Arrow keys move, Q/E switch tabs, Esc/B goes back (existing UI:1104), gamepad A/B/LB/RB/stick/d-pad mirror these. The key-hint bar shows keyboard glyphs by default and swaps to pad glyphs after the last input was a pad.

## Phone and tablet behaviour

- Detection reuses `html.mobile-ui` (js/00-mobile.js) and `pointer:coarse`. Hint bar is hidden on touch.
- **844x390 (landscape phone):** top bar 48 px; tabs become icons with the active label only; More holds Index, Battle pass overflow if needed; coins and profile chips shrink (name hidden). Lobby is two columns: mode list (240 px, scrolls) and mode card (scrolls, header image 80 px, PLAY sticky at the bottom of the card). Quest and pass cards fold into one row under the mode card, or live behind the Quests and Battle pass tabs if height is under 360. Shop: right panel becomes a bottom sheet toggled by selecting a card; grid scrolls, 3 columns.
- **390x844 (portrait phone):** top bar 52 px with logo, coins chip, avatar chip, gear; tabs move to a second row, horizontally scrollable with scroll-snap and edge fade; mode list becomes a horizontal chip row above the mode card; PLAY is a full-width sticky button above the safe-area inset; quest and pass cards stack below. Shop grid 2 columns, selected-item panel opens as a bottom sheet, category chips scroll horizontally.
- Tablet (768 to 1180 px): mode list 280 px, mode card flexible, right cards drop under the mode card in a two-column row.
- `env(safe-area-inset-*)` respected on all four sides; no horizontal page scroll at any size (asserted by the probe).

## Risks

1. **Connection check breakage.** `tools/probe-conn-check.mjs` finds Help with `#lobby:not(.hid) [data-a="page"][data-v="help"]`; the top bar is outside `#lobby`. Mitigation: the Game mode panel footer link inside `#lobby` (see mapping). `data-a="cccheck"`, `"cccopy"`, `#ccsec`, `#cc-out`, `.connrow` untouched; `tests/conn-check.test.cjs` must stay green with no edits.
2. **`questDot()`** (01-core.js:580) queries `.rail .b[data-v="quests"]`. It must target the new tab (`#topbar [data-v="quests"]`) in Task 1 or the new-dot silently disappears.
3. **Coin double target.** `paintCoins()` writes `#cn` and `#pgn`. Both ids stay in the DOM (`#pgn` hidden under the bar) so the tween and `.bump` keep working.
4. **`#pg` opacity.** Adding a background image or blur to `#pg` itself flips `pgCovers()` and costs the half-rate world. Keep the blur on `.sheet` only (as today).
5. **Unknown `data-a`** does nothing silently (UI:1066). New buttons use only existing names, plus NEW `tabplay` and `wish`, added to `ACT` in the same commit as the markup.
6. **Save shape.** `S.wish` and `S.ms` are additive; older builds ignore them. Task 3 and 2 each add a test that a save without them loads and that unknown keys round-trip through `sv()`/ArenaStorage. Never rename `arena3dv2_device`, `arena_guest_v1`, existing `S` keys.
7. **Lobby re-render cost.** `lobbyUI()` rebuilds markup on every pick; the new card must update only the changed nodes (existing `mds._h` guard pattern) so stagger and focus survive.
8. **Gamepad double handling.** The in-match gamepad code (05-player-input.js:150) must not run in menus; the navigator is active only for views lobby and pg.
9. **Smoke gap.** `tools/smoke.mjs:111` opens `"loadout"`, a key that does not exist, so Loadout was never smoke-tested. Fixed in Task 1 (`"load"`).
10. **Mock copy vs game truth.** Numbers in the mock (Tier 18 of 50, 8 levels, wave 7) are placeholders; every figure must come from game data.

## Acceptance

`npm test`, `npm run check`, `node tools/perf.mjs` (0 over budget), `npm run finish -- --quick` pass after every task; the new probe passes at 1440x900, 844x390, 390x844 in default, reduced-motion, reduced-transparency and Low tier; before/after pictures committed; every inventory id in `tools/lib/ui-contract.json` still present.

## UI Phase A results

Written at the end of Task 5 (branch `ui-rebuild`). Pictures: `docs/ui-phase-a/README.md`. Checks run on the final tree: `npm test` 243 of 243, `npm run check`, `node tools/probe-ui.mjs` (lobby and shop at six sizes in five modes plus the tablet layout checks), the conn-check, lobby-pause, account-deferral, topbar, lobby and shop probes, `node tools/smoke.mjs`, `node tools/perf.mjs` (0 over budget), `npm run shots` (128 world pictures unchanged), `npm run finish -- --quick`.

### Owner decisions D1 to D5 as built

| # | Decision | What was built |
|---|---|---|
| D1 | Wishlist | Built. A heart on the selected item, a "Wishlist N" filter, new additive save key `S.wish` (an object of item ids). A save without it loads; unknown keys round-trip. Buying an item removes it from the wishlist. |
| D2 | Level header, stat tiles, Continue | Level arrows are a **read-only preview** (they change what the card shows, never the level the game plays; levels still rotate by wave). **Best wave, Runs and Avg coins** come from the new additive record `S.ms[mode] = {runs, best, coins}`, written once when a match ends (the only game-logic touch of Phase A). **Continue is left out** (no resumable run exists). |
| D3 | Level lock on shop cards | **None.** No item has a level requirement. Card strips are Owned, Equipped, price, "Need N more", Case only. |
| D4 | Difficulty labels | The game's own labels and values kept (Easy, Medium, Hard, Nightmare). |
| D5 | Menu gamepad navigation | **Built**, together with keyboard navigation (`js/10e-menu-nav.js`): arrows or D-pad or left stick move focus, Enter or A press, Esc or B go back, Q/E or LB/RB switch top-bar tabs, never during a match, never twice on one press. Pad glyphs show only after a pad was used. |

### Deviations from the spec and the mock

1. **Shop right panel is 340 px with a 30 px title** (spec first said 380 px and a 38 px title). The owner-approved v6 shop mock uses 340 px; this spec is now updated to match.
2. **Darker lobby glass and stronger secondary ink**, needed so both ink levels reach 4.5:1 contrast on the brightest sampled backdrop and on solid glass. **Owner approval needed.** Exact token changes (all in `css/ui-v6.css`):
   - `--glass-fill`: `rgba(28,30,22,.58)` to `rgba(28,30,22,.74)` (Task 4 first tried .72, then settled on .74)
   - `.glass` backdrop filter: `blur(18px) saturate(1.4)` to `blur(18px) saturate(1.4) brightness(.8)`
   - `--ink-3`: `rgba(242,235,221,.60)` to `rgba(242,235,221,.70)` (first try .66)
   - Task 5 added one more: the top bar background `linear-gradient(180deg, rgba(21,19,15,.84), rgba(21,19,15,.5))` to `linear-gradient(180deg, rgba(21,19,15,.92), rgba(21,19,15,.72))`, because scrolled lobby text showed through under the tab labels at 901 px wide. Also needs approval.
   - Key-hint bar background: mock `linear-gradient(180deg, rgba(21,19,15,.5), rgba(21,19,15,.9))`; Task 4 used `.93/.97` (near solid, never listed); the final fix wave moved it to `.7/.92`, the most see-through that keeps its text at 4.5:1 over a white backdrop (a test pins this). Needs approval.
   - Shop preview height 120 px to 104 px, so the Cases and Items panels show every control at first view on a 900 px window.
3. **Quest card says "N of M started"**, not "N of M done": the game swaps a completed quest for a new one and saves no done count, so "started" is the only true figure.
4. **Best score tile for modes that are not wave or parkour shows "-"** until a win or score counter exists (Best wave and Best gems are real; the rest have no counter to read). Adding one would be a game-logic change, so it is left.
5. **Level arrows, stat tiles, Continue, level lock**: see D2 and D3 above.
6. **Hint bar** shows Enter, arrows and Q/E only; the Esc/Back item was dropped because Esc does nothing in the lobby.
7. **Host a server** is an icon-only globe button on portrait phones (name in `aria-label` and `title`) so PLAY keeps its row.
8. **"Report a problem"** is an item in the More menu (`#report-button`, same `data-account-action="reports"` handler), and the floating launcher is hidden on every page (it covered the shop sheet corner and page content) and kept only in the lobby, inside the key-hint bar. It has no blur of its own on pages with the top bar so the blur budget holds. On phones the lobby launcher stays hidden as before, so the More menu (and Settings) is the way in.

### Found and fixed in Task 5 (tablet and page checks)

- **Quest and pass cards on tablets** (1024x768, 901x700, 1180x820) touched the mode card (no row gap) and, on a window without touch (901x700), the last cards sat under the key-hint bar at the end of the scroll. Cause: `#lobby` is a row flex that stretched `.lb` to the window height, so the bottom padding never counted. Fix: `.lb{align-self:flex-start}` and a 16 px row gap on tablets.
- **Shop chips at 901 px**: the Items category chips were squeezed until `Backgrounds 1/43` ran out of its chip. Fix: chips do not shrink and the rows wrap. The long Buy label (`Buy and equip · 400` and the Enter tag) overran its button by 7 px; between 761 and 1100 px it now has a 16 px font and 12 px padding.
- Every page (Loadout, Index, Battle pass, Quests, Settings, Help with the connection check, Servers, Codes, Leaderboard, Account) was rendered at 1440x900 and 390x844, three on Low tier and three with reduced transparency, and read in the pictures. Nothing was unreadable, so no page CSS changed.

### Measured

- Blur budget: lobby 2 blurred panels, shop 1; none under reduced transparency, Low, Potato and phones (probe-ui, every viewport and mode).
- Load (source files): desktop playable 90 ms (Foundation 83), mid phone 6435 ms (6290), low phone 12720 ms (12579); 1173 KB in 76 requests (Foundation 1146 KB in 72). Details in `docs/ui-phase-a/README.md`.

### Final fix wave (review of the whole branch)

- **PLAY is always on screen on desktop.** The sticky PLAY bar used on tablets and phones now also applies above 1180 px (css/ui-v6-small.css), so PLAY is visible and above the hint bar at 1366x657, 1366x768, 1440x900 and in every mode including Party. probe-ui asserts it for Monster Rush, Party, Parkour and Duel.
- **Shop Cases panel**: the Skip animation and Auto open toggles moved into the fixed foot above the quantity row, the preview is 104 px (and hidden under 780 px window height, with tighter controls and no "Open at once" caption, so the name and every control still fit at 1366x657); probe-ui asserts no control of the side panel is cut by the scroll box edge at first view (Cases, Items, Finishers).
- **Report a problem** moved (deviation 8). **Gear label** no longer names a language setting. **MenuNav** is blocked while a `<dialog>` or `body.entry-open` modal is open (the sign-in dialog), with a test. Toasts sit under the top bar. `graphify-out/` is git-ignored.
- Not changed: `.superpowers/.../task-4-report.md` is still in the history of commits before this fix (history is not rewritten here; squash it before any push).

### Still open

- Owner sign-off on the token changes in deviation 2.
- Untested on a real gamepad, real touch hardware, Safari and Firefox (list in `docs/ui-phase-a/README.md`).
- Phone on its side (844x390): the shop shows about one row of cards above the bottom bar; usable and reachable, but cramped.
- Enter on an already-selected finisher chip moves focus to Buy instead of toggling the chip (parked minor from Task 4).
