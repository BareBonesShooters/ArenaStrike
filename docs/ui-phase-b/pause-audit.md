# Pause screen audit (UI Phase B, Task 1)

Scope: `#ps` and the code behind it (`pauseGame`, `resume`, `leaveMatch`, `restartMatch`, `ACT.resume`, `ACT.quit`, `MenuNav`). Method: read the code, drive it in a browser (`tools/probe-pause.mjs`), measure contrast on the 1440x900 default tier picture. Lenses: design-critique (Nielsen heuristics H1 to H10, severity 0 to 4), interaction-design (states, keys, modes, excise), accessibility-audit (WCAG 2.2: focus order, trap, names, live regions, contrast, target size). Where a skill's advice meets the spec, the spec wins (for example, the spec keeps Esc meaning Resume and keeps the 3 s freeze).

## Spec findings P1 to P9, checked against the code

| # | Verdict | Sev | Evidence and note |
|---|---|---|---|
| P1 pad opens but cannot act | Confirmed (H7, WCAG 2.1.1) | 4 | `Pad.frame` returns early outside `play`; `MenuNav.isActive` allowed only `lobby` and `pg`. A second blocker the spec did not list: `MenuNav.blocked()` calls `modalOpen`, which matches `[aria-modal="true"]:not(.hid)`, and `#ps` is aria-modal, so even with `isActive` fixed the menu would have stayed dead. |
| P2 Restart run has no confirm | Confirmed (H5) | 3 | `ACT.prestart` called `restartMatch()` directly; Leave match armed for 3 s. Two destructive buttons, two behaviours. |
| P3 no focus trap, focus not moved | Confirmed (WCAG 2.4.3, 2.1.2 inverse) | 3 | Tab left `#ps` into `#hud` and the touch controls; nothing took focus on open. |
| P4 settings are one long scroll | Confirmed (H8, Miller) | 2 | Three groups and nine controls; 844x390 scrolls (page 695 px in a 390 px window). Fixed with tabs. |
| P5 countdown is a small flash | Confirmed (H1) | 2 | `flash("3")` in `#msg`; no word, easy to miss. The caption is read before pressing Resume, not during. |
| P6 no run information | Confirmed (H1) | 1 | `#pmeta` held the mode and map pills only. |
| P7 Esc costs a 3 s freeze | Confirmed, not changed | 1 | Gameplay rule, out of scope. The countdown (P5) makes it legible. |
| P8 host's Leave match ends it for all | Confirmed (H5, H2) | 3 | `Net.exitMatch()` broadcasts `back` when `Net.state === "hosting"`. The label said only "Leave match". |
| P9 no Quit button | Confirmed, no change | 0 | `Leave match` (`#pleave`) is the owner's "Quit"; `ACT.quit` serves the end screen and custom battles. |

## New findings

| # | Finding | Lens | Sev | Decision |
|---|---|---|---|---|
| N1 | **Esc is swallowed while a slider or the Graphics select has focus.** The window keydown handler returns for INPUT, SELECT and TEXTAREA targets before it reaches the pause rule. With the new focus handling (Tab reaches the sliders) this would make Esc and gamepad B (which dispatches Escape on the focused element) do nothing in the settings. | interaction, a11y | 3 | Fixed: Esc passes through while `state === "pause"`. |
| N2 | **A Start still held when the menu closes pauses again.** `Pad.frame` fires `pauseGame()` on the Start edge; `was[9]` is not tracked while paused, so Start-to-resume would re-pause one frame later. The same applies to B (crouch) and RT (fire). | interaction | 3 | Fixed: `Pad.sync()` marks buttons held at resume as already down. |
| N3 | **`resume()` is not idempotent.** `state === "play"` passes its guard, so a second call restarts the 3 s freeze and the countdown. | interaction | 2 | Fixed: returns when `state === "play"` and no menu is open (the power-up picker path, where `menuOpen` is true, is unchanged). |
| N4 | **A held Enter confirms.** Enter on a button clicks on every key repeat, the first arrives after about 500 ms, past a 400 ms guard. | interaction | 3 | Fixed: repeat keydowns on the armed button are cancelled. |
| N5 | **Map open: no focus move, no trap, no return.** Esc and M already close the map first (correct); Tab walked behind it. | a11y | 2 | Fixed: focus goes to Close map, Tab stays in the map, focus returns to Map when it closes. |
| N6 | **The pad cannot change a slider, the Graphics select or a tab.** D-pad left and right were refused on fields. | a11y, interaction | 3 | Fixed in `MenuNav.next` for the pause menu only: left and right step a range, move a select, press an arrow on a tab. |
| N7 | **Esc during the countdown pauses again** (`isGame()` is true while frozen). | interaction | 1 | Kept, it is the in-match Esc rule. The probe pins that it pauses cleanly and the next Esc resumes once. |
| N8 | **Power-up picker (`#puov`).** Esc pauses over it and Resume returns to it without a countdown. | interaction | 0 | Correct, kept; `resume()` still takes that path. |
| N9 | **Custom battle.** `pauseGame` hides `#custom-battle-ui`; Resume calls `CustomBattle.resume()` (no freeze, no countdown); CSS hides Map and the caption. | interaction | 0 | Correct. Resume now also disarms and clears the live line before delegating. |
| N10 | **Auto-pause.** `blur` pauses in any match including party and online; `visibilitychange` pauses solo only. Alt-tab in a party pauses only the local view. | interaction | 2 | Not changed (gameplay rule). Focus now lands on Resume when the player returns. |
| N11 | **Touch pause button `#tps`** is 44 by 44 px with `aria-label="Pause"`. | a11y | 0 | Fine. `#pqtoggle` is 36 px high (below the 44 px rule): Task 2 or 8. |
| N12 | **Contrast, measured on the Default tier picture (sampled background).** Resume's key tag: 3.76:1 at 12 px (below 4.5:1). Map's key tag 8.5:1. Caption `.pgo small`: 6.7:1 but 9.5 px. Group headings: 10:1 at 10.2 px. | a11y | 2 | Task 2 (ink, size). Not changed here. |
| N13 | **The caption is read before the action, and it was 9.5 px.** Copy shortened to "Play resumes after a 3 second countdown." | ux-writing | 1 | Done (copy); size is Task 2. |
| N14 | **Heading levels.** `h2` then `h4` group titles (no `h3`); the groups are now tab panels labelled by their tab. | a11y | 1 | Left; Task 2 restyle can retire the `h4`s. |
| N15 | **Reduced motion.** `style.css` turns the Leave match drain bar (`parm`) off, which leaves it invisible; the new Restart run bar is a static full bar under reduced motion. The armed label and the live line state the action, but neither states the 3 s window. The countdown numeral does not animate. | a11y | 1 | Static bar on both buttons and a "3 s" window in the text: Task 2 (spec motion section). |
| N16 | **A key-repeat on a focused slider or select, or typing a key,** does not disarm. Clicks, tab changes, slider input and M disarm. | interaction | 1 | Accepted: the arm lapses on its own after 3 s. |

## Decisions this task implements (behaviour only)

1. One shared confirm for Leave match and Restart run (`PauseUI.arm`): first press arms (label, polite live line, 3 s), second press after 400 ms confirms, `confirmGate` ignores a press inside the guard and treats one after 3 s as a fresh arm. Disarm on resume, tab change, any other click, slider input, M, re-open. The T key in a run still restarts at once (it is a shortcut, not a button).
2. Party host: label "Press again to end for everyone", live line says the match ends for everyone; condition `PT.on && Net.ready && Net.state === "hosting"`.
3. Focus: Resume on open (ring only after a keyboard or pad press), Tab trap in `#ps` and in `#mapov`, focus follows the map.
4. Pad: `MenuNav` active for `view === "ps"` and `state === "pause"`; Start and B resume once (`padArmed` seeds a held button as already down, `MenuNav.poke()` starts polling the moment the menu opens); A presses; with nothing focused A and Enter press Resume; d-pad moves focus and, on a tab, slider or select, changes it; Q, E, LB and RB do nothing.
5. Settings tabs (Controls, Audio, Display): tablist pattern, roving tabindex, arrows, Home, End; panels hide with `hidden`, every input stays in the DOM.
6. Countdown in `#ps-cd` ("Resuming" and the numeral) fed from the existing freeze tick; announced once through `#ps-live` ("Resuming in 3 seconds."); no new timer.
7. Run line from real counters only (waves: wave and kills; duel: kills and score; range: score; parkour: time), empty in party and custom battle.

Not changed on purpose: Esc meaning Resume and the 3 s freeze (P7), instant close, the blur auto-pause (N10). Looks, tokens, deck layout and motion belong to Task 2: the CSS added here (`css/ui-v6-pause.css`) only makes the new behaviour visible.
