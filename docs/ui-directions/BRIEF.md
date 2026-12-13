# UI direction mockups: brief for each subagent

Design-only round. **No product code changes.** Each direction is a self-contained mockup the owner can open in a browser and compare. Date: 2026-12-10. Research: `docs/research/2026-12-10-research-digest.md` sections 3 and 4.

## Product truth (instead of a PRODUCT.md)

Arena Strike 3D is a free, ad-free browser 3D arena shooter with a low-poly world. Modes: Monster Rush (wave survival, bosses, 8 themed levels), duels vs bots, gun game, parkour, shooting range, sandbox battles. Meta layer: shop, loadout, index, battle pass, quests, leaderboard, settings, account. Players use phones (landscape), Chromebooks, old laptops and desktops, often on weak GPUs. The logo (`arena-logo.svg`, an orange hexagon with a white A) and the name "Arena Strike" stay. Today's lobby: frosted glass, orange accent (#ff7a29 family), Bungee and Barlow Condensed display type, a 13-button left rail, a name card in the middle, a mode panel on the right.

## What each direction must contain (4 screens)

1. **Lobby**, 1440x900: Monster Rush selected with difficulty, the single primary Play action, 5-7 top-level destinations at most, profile/level/coins, a notification dot on Quests, a "Continue" or last-played affordance. The 3D world stays visible as the stage (use a picture from `../../shots/baseline/`, for example `autumn_eye_ultra.png` or `desert_overview_ultra.png`).
2. **Desktop in-match HUD**, 1440x900: Monster Rush wave 7 of 10, boss health bar, health with damage ghost, ammo and weapon, radar, kill feed, crosshair, one power-up pick toast, low-health state variant.
3. **Phone landscape HUD**, 844x390 with notch safe areas: movement stick, look area, fire, ADS, jump, reload, weapon swap, a collapsed menu, same readouts. Targets 44 px or more, nothing under the notch or home indicator.
4. **One full-screen page**: Shop (case grid, one featured item, coins) or Battle Pass (tier track), the same pattern the rest of the meta pages would reuse.

## Rules every direction obeys

- One primary action per screen; at most 7 top-level destinations; one accent colour doing the work.
- Text at least 14 px on desktop, 12 px on touch HUD; contrast at least 4.5:1 for text, 3:1 for large elements; never colour alone for state.
- Motion in the mockup (hover, press, page-enter) 100-400 ms, springs or ease-out, and a `prefers-reduced-motion` path. Visible `:focus-visible` states.
- Performance: at most two `backdrop-filter` panels on screen, and only if the direction's concept needs it; no animated blur; animate transform and opacity only.
- No network requests of any kind: inline CSS/JS/SVG, fonts only from `../../css/` (Bungee-Regular.ttf, Barlow-*.ttf, BarlowCondensed-ExtraBold.ttf) or system fonts. Do not download fonts, images or libraries. If a direction would want another typeface, name it in its README and mock with a system fallback.
- Show loading, empty and error treatments for at least one component.

## The six directions

| # | Slug | Kind | Idea |
|---|---|---|---|
| 1 | `refined-glass` | evolve current | Keep the frosted-glass identity, but at most two glass panels, sharper rim light, calmer hierarchy, charcoal #15130F, orange #FF7A1A, bone #F2EBDD. Bungee plus Barlow Condensed. |
| 2 | `console-deck` | evolve current | Same brand colours, glass replaced by solid layered panels with edge highlights and faint noise. The cheapest look for weak GPUs; a console-menu feel with a bottom button-hint bar for gamepad and keyboard. |
| 3 | `field-manual` | new identity | Matte olive-grey #2B3024, safety orange #FF6A13, off-white #E8E4D4; hard-edged tabs, stencil-style labels, mission-briefing layout. Condensed type. |
| 4 | `arena-poster` | new identity | Bold flat colour blocks, diagonal cuts, huge numerals; ink #101418, hot orange #FF5E1F, cyan #22D3EE. Sports-poster energy. |
| 5 | `toybox` | new identity | Chunky rounded panels with outlines that match the low-poly world, playful springs; deep plum #1E1B2E, orange #FF9F1C, mint #2EC4B6. |
| 6 | `living-world` | Claude's own idea | The lobby is the world: almost no chrome, a floating bottom dock instead of a left rail, a contextual radial or card menu, the camera moves per selected mode, warm daylight palette, Apple-style fluid motion. |

## Skills to load first (Skill tool)

`ui-ux-pro-max`, `design-excellence:design-excellence`, `apple-design`, `emil-design-eng`, `animate`; direction 1 also `liquid-glass-web:liquid-glass-web`; directions 3-5 also `frontend-design`. From `impeccable` use only its craft floor and finish checks; do not run its init or ask for PRODUCT.md, the product truth is in this brief.

## Deliverables (write only inside your own folder)

`docs/ui-directions/<number>-<slug>/`:
- `index.html`: the four screens as sections with a small switcher, plus an interactive hover/press/focus demo.
- `lobby.png`, `hud.png`, `phone.png`, `page.png`: screenshots taken with `playwright-core` from the game folder's `node_modules` (see `tools/shots.mjs` for how Chromium is launched here). Look at your own screenshots before reporting and fix what looks wrong.
- `README.md`, 8 lines: idea, palette tokens, type, motion rules, cost to render on weak hardware, risks, what would change on mobile.

Do not edit any game file, `index.html` at the repo root, or other directions' folders. Report in under 150 words: what you built, anything you could not verify.
