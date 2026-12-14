# UI Phase A pictures (lobby and shop restyle)

Before = the game at commit `9390968` (the app code of `f22627f`, before Phase A). After = branch `ui-rebuild` with Task 5. Both sets are rendered by the same scene list (`tools/lib/ui-scenes.mjs`) through `npm run shots -- --ui`, then scaled to 760 px wide (phone sizes keep their size) and cut to 48 colours so each set stays near 2 MB. The full-size pictures are written to `shots/current/` by `npm run shots`.

The after pictures were re-made after the style fidelity pass (below). Re-make them: `npm run shots -- --ui` (all scenes), `npm run shots -- --ui --scenes page-,wishlist` (some), `npm run shots` (world pictures and the UI scenes; `--quick` keeps only the lobby and shop at 1440x900).


## Lobby

| Scene | Before | After | What changed |
|---|---|---|---|
| Monster Rush, 1440x900<br>`lobby_1440x900` | ![before](before/lobby_1440x900.png) | ![after](after/lobby_1440x900.png) | The left rail and profile card are gone. A top bar (tabs, coins, profile, settings) sits above a mode list, one selected-mode card (level header, Solo/Party, difficulty, level, stat tiles, PLAY) and the Daily quests and Battle pass cards; a key-hint bar runs along the bottom. |
| Laptop window 1366x657<br>`lobby_1366x657` | (none: the old lobby had no card to cut) | ![after](after/lobby_1366x657.png) | PLAY is a sticky bar at the bottom of the card, so it is on screen on short windows (it sat below the fold before the final fix). The Report a problem button now lives in the hint bar. |
| Party Mode, 1440x900<br>`lobby-party_1440x900` | ![before](before/lobby-party_1440x900.png) | ![after](after/lobby-party_1440x900.png) | Same shell with the Party options (party game, bots, room) inside the card. |
| Party Mode, 1366x657<br>`lobby-party_1366x657` | (none) | ![after](after/lobby-party_1366x657.png) | The tallest card: PLAY stays pinned over the options while they scroll. |
| Parkour, 1440x900<br>`lobby-parkour_1440x900` | ![before](before/lobby-parkour_1440x900.png) | ![after](after/lobby-parkour_1440x900.png) | Same shell with the parkour options (knife style, ghost race) inside the card. |
| Lobby on Low tier<br>`lobby-low_1440x900` | ![before](before/lobby-low_1440x900.png) | ![after](after/lobby-low_1440x900.png) | Solid panels, no blur, no entry stagger or hover lift; the layout is unchanged. |
| Lobby with reduced transparency<br>`lobby-solid_1440x900` | ![before](before/lobby-solid_1440x900.png) | ![after](after/lobby-solid_1440x900.png) | Same solid fallback, driven by the operating system setting. |
| Tablet 1024x768<br>`lobby_1024x768` | ![before](before/lobby_1024x768.png) | ![after](after/lobby_1024x768.png) | List plus card; the PLAY bar sticks to the bottom of the card; the quest and pass cards move under the card. |
| Tablet, end of the lobby scroll<br>`lobby-cards_1024x768` | ![before](before/lobby-cards_1024x768.png) | ![after](after/lobby-cards_1024x768.png) | The two-column Daily quests and Battle pass row sits a clear 16 px under the mode card with 44 px buttons (the gap was 0 before this task's fix). |
| Phone on its side, 844x390<br>`lobby_844x390` | ![before](before/lobby_844x390.png) | ![after](after/lobby_844x390.png) | List on the left, card on the right, both scroll; PLAY stays in view; no hint bar on touch. |
| Phone upright, 390x844<br>`lobby_390x844` | ![before](before/lobby_390x844.png) | ![after](after/lobby_390x844.png) | The mode list is a row of chips; difficulty pills sit two by two; PLAY sticks to the bottom with Host as a globe button. |

## Shop

| Scene | Before | After | What changed |
|---|---|---|---|
| Cases tab, 1440x900<br>`shop-cases_1440x900` | ![before](before/shop-cases_1440x900.png) | ![after](after/shop-cases_1440x900.png) | State-strip cards, a collection bar, a 340 px side panel; the Skip animation and Auto open toggles, the quantity row and the Open button sit in a fixed foot so they are never cut. |
| Cases tab, 1366x657<br>`shop-cases_1366x657` | (none) | ![after](after/shop-cases_1366x657.png) | Short window: the side panel drops its big preview and keeps the name, both toggles, the quantity row and the Open button fully in view. |
| Items tab, 1440x900<br>`shop-items_1440x900` | ![before](before/shop-items_1440x900.png) | ![after](after/shop-items_1440x900.png) | Category chips with owned counts, filter chips, a card grid with a state strip (Owned, Equipped, price, Need N more, Case only) and a stat panel for the selected item. |
| Items tab, an item picked<br>`shop-items-picked_1440x900` | ![before](before/shop-items-picked_1440x900.png) | ![after](after/shop-items-picked_1440x900.png) | The picked card gets the accent ring and the panel shows its real stats and a live Buy button with the Enter tag. |
| Finishers tab, 1440x900<br>`shop-finishers_1440x900` | ![before](before/shop-finishers_1440x900.png) | ![after](after/shop-finishers_1440x900.png) | Finisher cards with the same strips; the Finisher Case is a chip; Buy and equip in one button. |
| Wishlist, 1440x900<br>`shop-wishlist_1440x900` | (none: new in Phase A) | ![after](after/shop-wishlist_1440x900.png) | New: a heart on the selected item, a Wishlist N filter (save key S.wish). Nothing like it existed before. |
| Shop on Low tier<br>`shop-low_1440x900` | ![before](before/shop-low_1440x900.png) | ![after](after/shop-low_1440x900.png) | Opaque page, no world behind it (the main loop skips the world), solid panels. |
| Shop with reduced transparency<br>`shop-solid_1440x900` | ![before](before/shop-solid_1440x900.png) | ![after](after/shop-solid_1440x900.png) | Solid panels from the operating system setting. |
| Tablet 1024x768<br>`shop-items_1024x768` | ![before](before/shop-items_1024x768.png) | ![after](after/shop-items_1024x768.png) | Desktop layout with the side panel kept; chip rows wrap instead of running into each other. |
| Narrow desktop window, 901x700<br>`shop-items_901x700` | ![before](before/shop-items_901x700.png) | ![after](after/shop-items_901x700.png) | Chips wrap onto a second row (Backgrounds 1/43 no longer runs out of its chip); the Buy label fits. |
| Phone on its side<br>`shop-items_844x390` | ![before](before/shop-items_844x390.png) | ![after](after/shop-items_844x390.png) | Header, tabs and chip rows take most of the height; the card grid scrolls under them and the picked item is a bottom bar with Buy (or Owned) and Details, which opens a sheet. 44 px targets. Still cramped here (see the report). |
| Phone upright<br>`shop-items_390x844` | ![before](before/shop-items_390x844.png) | ![after](after/shop-items_390x844.png) | Two-column cards; the chip rows scroll sideways; the picked item is a bottom bar with Buy and Details, which opens a sheet. Buy is always on screen. |
| Wishlist on a phone<br>`shop-wishlist_390x844` | (none: new in Phase A) | ![after](after/shop-wishlist_390x844.png) | New: the wishlist filter and hearts at phone size. |

## Other pages (Task 3 made #pg opaque on Low tier, reduced transparency and phones, so every page was checked)

| Scene | Before | After | What changed |
|---|---|---|---|
| Loadout, 1440x900<br>`page-loadout_1440x900` | ![before](before/page-loadout_1440x900.png) | ![after](after/page-loadout_1440x900.png) | The top bar replaces the rail; the page keeps its content and layout and sits on the rounded sheet. The floating Report a problem button no longer covers page content (it is a More menu item now). |
| Index<br>`page-index_1440x900` | ![before](before/page-index_1440x900.png) | ![after](after/page-index_1440x900.png) | Same content; the coin chip moved from the page header into the top bar. |
| Battle pass<br>`page-battlepass_1440x900` | ![before](before/page-battlepass_1440x900.png) | ![after](after/page-battlepass_1440x900.png) | Same. |
| Quests<br>`page-quests_1440x900` | ![before](before/page-quests_1440x900.png) | ![after](after/page-quests_1440x900.png) | Same. |
| Settings<br>`page-settings_1440x900` | ![before](before/page-settings_1440x900.png) | ![after](after/page-settings_1440x900.png) | Same. |
| Help, connection check<br>`page-help-check_1440x900` | ![before](before/page-help-check_1440x900.png) | ![after](after/page-help-check_1440x900.png) | Scrolled to Check my connection (the markup and ids are unchanged). |
| Servers<br>`page-servers_1440x900` | ![before](before/page-servers_1440x900.png) | ![after](after/page-servers_1440x900.png) | Same. |
| Redeem codes<br>`page-codes_1440x900` | ![before](before/page-codes_1440x900.png) | ![after](after/page-codes_1440x900.png) | Same. |
| Leaderboard<br>`page-leaderboard_1440x900` | ![before](before/page-leaderboard_1440x900.png) | ![after](after/page-leaderboard_1440x900.png) | Same. |
| Account<br>`page-account_1440x900` | ![before](before/page-account_1440x900.png) | ![after](after/page-account_1440x900.png) | Same. |
| Loadout, phone<br>`page-loadout_390x844` | ![before](before/page-loadout_390x844.png) | ![after](after/page-loadout_390x844.png) | The top bar is two rows (logo, coins, profile, then the tabs, which scroll sideways); the sheet fills the width. |
| Settings, phone<br>`page-settings_390x844` | ![before](before/page-settings_390x844.png) | ![after](after/page-settings_390x844.png) | Same. |
| Help, connection check, phone<br>`page-help-check_390x844` | ![before](before/page-help-check_390x844.png) | ![after](after/page-help-check_390x844.png) | Same. |
| Quests, phone<br>`page-quests_390x844` | ![before](before/page-quests_390x844.png) | ![after](after/page-quests_390x844.png) | Same. |
| Help on Low tier<br>`page-help-low_1440x900` | ![before](before/page-help-low_1440x900.png) | ![after](after/page-help-low_1440x900.png) | Opaque page; the demo clips stay empty on Low (as before). |
| Settings on Low tier<br>`page-settings-low_1440x900` | ![before](before/page-settings-low_1440x900.png) | ![after](after/page-settings-low_1440x900.png) | Opaque page, solid panels, readable. |
| Help with reduced transparency<br>`page-help-solid_1440x900` | ![before](before/page-help-solid_1440x900.png) | ![after](after/page-help-solid_1440x900.png) | Solid panels. |

## Style fidelity pass: built versus the Glass deck v6 mock

The owner said "nothing matches style" about the first build. The cause was not one token: the shop sheet was still painted by the old navy `glass.css`, both screens sat on the old navy `.ov` scrim, Phase A had darkened the glass and the bars, the v6 ink and accent were not scoped onto the right cards, hint bar and shop header, and the caps face and icons differed. All of it is closed in `css/ui-v6.css`, `css/fonts.css`, `index.html` (icon symbols) and the coin icon call sites in `js/10-ui-pages.js`. No id, `data-a` or behaviour changed.

Side by side, mock on the left and built on the right (the built copy has a populated save, 12,480 coins and the name Rook, so strips and pills show what the mock shows; the mock has no Cases tab and no Party card, so those two are compared with the nearest mock board):

| Scene | Picture |
|---|---|
| Lobby, Monster Rush | ![lobby](style-compare/lobby-default.jpg) |
| Lobby, Party | ![party](style-compare/lobby-party.jpg) |
| Shop, Cases | ![cases](style-compare/shop-cases.jpg) |
| Shop, Items | ![items](style-compare/shop-items.jpg) |

### Token deltas versus the mock (what is still not the mock's value)

| Token | v6 mock | Built now | Why |
|---|---|---|---|
| `--glass-fill` | `rgba(28,30,22,.58)` | `rgba(28,30,22,.60)` | Contrast is bought with brighter text, not a darker panel: at .58 the probe's worst block behind the card (177,181,159, with the scrim) needs ink at .84; .60 keeps 4.74:1. Was .74 in Phase A. |
| `.glass` backdrop filter | `blur(18px) saturate(1.4)` | same | `brightness(.8)` removed (was a Phase A addition). |
| `--ink-2` / `--ink-3` | spec `.75` / `.60`, text in the boards uses .65 to .78 | `.86` / `.84` | The mock's own small text fails 4.5:1 in places (see below); these are the lowest values that pass over the brightest world block, so the glass itself can stay as clear as the mock. |
| Lobby scrim | `90deg, .7, .3 at 55%, .05` olive | the same | Replaces the old navy `.ov` radial on the desktop lobby; tablets get a flat `.4`. |
| Shop page dim | flat `rgba(21,19,15,.55)` | the same | Replaces the navy radial; opaque on Low, reduced transparency and phones as before. |
| Shop sheet | `.glass` olive, rim `.12`, `blur(18px) saturate(1.4)` | the same recipe (blur through `--g-blur`, so the blur budget stays at one panel) | Was navy `rgba(10,18,40,.52)`, rim `.3`, brightness .82. |
| Top bar | `.84` to `.5` | `.84` to `.5` | Back to the mock (Phase A had `.92` to `.72`); the rendered audit passes. |
| Key-hint bar | `.5` to `.9` | `.7` to `.92` | Kept: `tests/ui-scenes.test.cjs` holds its text to 4.5:1 over a white sky, which the mock's `.5` fails. |
| Caps face | Barlow Condensed 700, `.16em` | the same (new file `css/fonts/barlow-condensed-700-latin.woff2`, 22 KB, same OFL project as `css/Barlow-LICENSE.txt`) | Phase A had to use the ExtraBold file at 800 and `.12em`. |
| Icon stroke | 1.5 | 1.5 (was 1.75) | The seven top bar glyphs and the coin ring now use the mock's paths. |
| Shop title | Bungee 38 | Bungee 38 (was 30) | |
| Shop preview height | 120 px | 104 px | Kept so the Cases panel (toggles, quantity row, Open) stays in view at 1366x657. |

### Remaining visible differences (honest list)

- **Level banner.** A picture of the level, like the mock (see Map pictures below). The pictures are the game's own renders from one fixed camera each, with a warmer daytime sky and light pulled in by the picture tool, so Haunted Hollow reads as the mock's bright warm village; the scrim is darker than the mock's to keep the name at 4.5:1 over the snow level.
- **More on screen than the mock**, all kept features: the mode list has nine rows (the mock six, and it clips Parkour at 1440x900), a Join with code row, Custom gamemodes and help links under it; the mode card has a second option group (Monster Rush level) and, for Party, the party game grid and Host; the shop has Back, a third tab (Finishers), count suffixes, the All/Owned/Locked row, a Strengths and weaknesses chip, the pager and a footnote; the hint bar carries a Report a problem button. The mock was drawn with fewer rows and one state.
- **Hint bar** shows the keyboard glyphs or the pad glyphs, never both side by side as the mock does, and has no `Free · No ads · Beta 2.0` tag. Its fill is more opaque than the mock (above).
- **Sandbox** is not a row in the list (Custom gamemodes holds it); the mode order follows the game's, not the mock's.
- **Rarity colours** on the shop cards (green Uncommon, grey Common) where the mock shows one grey; the strips say "Need N more" instead of a price while a card is unaffordable.
- **Selected-mode kicker** is the accent orange on glass: 3.0:1 (the mock's is 3.05:1). It repeats the heading under it, so it was left as drawn.
- The mock's text fails 4.5:1 in places (hint `/` separators at `.45`, chip counts at `.65`, right-card captions at `.7`); the built text does not (a rendered audit that composites each text colour over the pixels behind it).
- Not compared: Low tier, reduced transparency and phones, which the mock does not draw (they are solid by design).

## Map pictures

The level banner at the top of the mode card shows a picture of the map. Monster Rush and Co-op follow the level arrows; every other mode shows the outdoor map that fits it (Duel: desert, Gun Game: neon, Party: toxic, 1v1: frost, Range: autumn, Parkour: sunset, Tutorial, Battle Simulator and Sandbox: meadow; those modes pick their map at random or from a list, so the picture is the best match, not a promise). The mapping is `MPIC` and `mapPic()` in `js/10-ui-pages.js`, tested in `tests/map-pics.test.cjs`.

- **Files:** `assets/maps/<id>.webp`, 800x186, 15 to 24 KB each, about 343 KB for all 16 (8 levels as `lv-<level>`, 8 outdoor maps; `ruin` is the fallback for a mode the table does not know). Made by `node tools/make-map-thumbs.mjs` (`--only lv-hollow,meadow`, `--sheet contact.png`, `--cam` to try a camera, `--plain` for the game's own sky and light): headless Chromium, Ultra tier, fixed seed, one banner camera per map. Each map's sky, fog, ambient and sun are pulled toward a warm daytime look by a per-map amount (`DAY` in the tool: Hollow fully, the already-bright maps barely, the dark-identity maps half) with the map's own geometry and props; Ruin (an indoor hall) is only brightened. Reruns draw the same scene, but the pixels differ by a grey level or two between runs (GPU noise), so the files are expected not to be byte for byte the same: regenerate only when the look should change.
- **Loading:** three `<img loading="lazy" decoding="async" alt="">` layers in `#mchead`, no `src` in the HTML, no preload. Nothing is fetched while the title is up or on Low and Potato; opening the lobby on Monster Rush fetches level 1 and both neighbours (next, and previous, which wraps from 1 to 8), so an arrow shows its picture in the same task as its title. Measured with `npm run load` on the minified build: 76 requests and about 1100 KB before and after.
- **Offline:** the 16 files are in `precache.json` (`assets` joined css, js, vendor and icons), so the service worker downloads them after the game is playable, 4 at a time at low priority, like every other file; a second visit and an offline visit show them. Cache on first use was the alternative; it needs a change to the worker's fetch rule.
- **Motion:** the new picture loads on a free layer, then fades in over the ones showing (opacity only, 220 ms, ease-out). The first picture of a visit fades in from the tint, and the tint and the picture scrim cross-fade (opacity on `::before` and `::after`), so no gradient pops. A second click inside a fade starts its own fade on top while the first finishes where it is (nothing jumps; only three changes inside one fade finish the middle one at once). Reduced motion swaps with no fade.
- **Failure:** if a picture does not load, every layer hides, the tint scrim stays (the level name measures 4.85:1 or better on it), and the next lobby redraw asks again.
- **Quality switch:** the banner follows Low/Potato on and off while the lobby is open (a class observer on `body`).
- **Low and Potato:** no picture and no request, the tint stays. The picture would add an image decode and about 0.6 MB of decoded image per layer behind a blurred card on the tiers that already turn the blur off, for a banner that is 124 px tall.
- **Contrast:** the scrim is the mock's, measured from the bottom edge in pixels (`.84` at the foot, `.68` at 68 px, `.28` at 98 px, `.05` at the top), and the "Levels change as waves go on" note sits on a dark chip. `tools/probe-lobby.mjs` hides the text, finds the brightest pixel behind each text box on all 16 pictures at 1440x900, 844x390 and 390x844, and requires 4.5:1: worst case about 5.0:1 (the caption over Frozen Pass, the whitest picture).
- **Pictures that changed:** `after/` lobby_1440x900, lobby_1366x657, lobby_1024x768, lobby_844x390, lobby_390x844, lobby-party_1440x900, lobby-party_1366x657, lobby-parkour_1440x900, lobby-solid_1440x900; `style-compare/` lobby-default and lobby-party (the built half only). Low and the scrolled tablet end (`lobby-low`, `lobby-cards`) are unchanged.

## Not tested on real hardware

Everything here ran in headless Chromium (Playwright) on a Mac. These are untested on the real thing:

- **Real gamepad.** Menu navigation (D-pad and left stick move focus, A presses, B goes back, LB and RB switch tabs, 0.4 dead zone) was driven by a faked Gamepad API object. Button numbering on a real Xbox, PlayStation or Switch pad, stick drift and hot-plugging are unchecked.
- **Real touch.** Phone and tablet layouts ran under Playwright's touch emulation (mobile user agent, coarse pointer). Real thumbs, the on-screen keyboard pushing the sheet, iOS safe-area insets (`env(safe-area-inset-*)`, the home bar) and overscroll feel are unchecked.
- **Real Safari and Firefox.** Only Chromium was used. At risk there: `backdrop-filter` with `saturate()` and `brightness()`, `:has()` (the difficulty hint), `mask-image` on the chip rows, `100dvh`, `prefers-reduced-transparency` (Chromium only; Safari and Firefox ignore it, so they get the blur unless on Low or a phone), `scrollbar-width`, and the Outfit, Bungee and Barlow font rendering.
- **Real low-end phones.** The Low and Potato tiers were forced from the settings, not measured on a weak GPU, and the frame-time budget (`node tools/perf.mjs`) is from a desktop GPU.
- **Screen readers.** Roles, labels and focus order were checked through the accessibility tree and key walks, not with VoiceOver, TalkBack or NVDA.
- **Windows and Linux.** The Mac renders every picture; font hinting and scrollbars differ there.

## Load time

`npm run load` (source files, this branch) against the Foundation numbers in `docs/foundation-results.md`: time to playable desktop 90 ms (was 83, +8 percent, 7 ms), mid phone 6435 ms (was 6290, +2.3 percent), low phone 12720 ms (was 12579, +1.1 percent); first load 1173 KB in 76 requests (was 1146 KB in 72, +27 KB and +4 requests: two stylesheets, two scripts). Desktop is the only figure over 5 percent and it is 7 ms; the phone profiles are within 3 percent. One host (the game's own) in every run.


## About the pictures

The before and after pictures this page lists (about 80 MB of PNGs) are kept on the maintainer's computer and are not in git, so the repository stays small. Regenerate them with `npm run shots` (see `tools/README.md`).
