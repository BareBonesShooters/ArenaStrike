# Arena Strike 3D mega-upgrade: roadmap

Status: **draft for approval**, written 2026-12-10. Research behind it: `docs/research/2026-12-10-research-digest.md`.

## Intent

The owner wants the game to feel revolutionary in every respect: much better maps, terrain and graphics; richer sound and music; a rebuilt UI, UX and animation layer; smooth and cool on low and medium devices; fast to load; playable on restricted networks; and a rethought set of mechanics for the player, guns, monsters, bosses, levels, modes and progression. The game is already well advanced (Three.js 0.187, post effects, 8 Monster Rush levels, accounts, glass UI, touch, gyro, gamepad), so this is a second-generation pass, not a rebuild.

## Projects, in order

Each project ends with `npm run finish` passing, the before/after picture report reviewed by the owner, a local commit, and **no push until the owner says yes in chat**.

| # | Project | What changes | Needs from the owner |
|---|---|---|---|
| 1 | **Foundation** | Load speed, no outside dependencies, offline cache, frame caps, heat and hitch control, restricted-network resilience. Design: `2026-12-10-foundation-design.md`. | Approve the design; try it on a real phone. |
| 1b | **UI directions** (design only, runs alongside 1) | 6 mockups of lobby, HUD and phone HUD: 2 evolve the current look, 3 new identities, 1 Claude's own idea. No product code. | Pick one (or mix). |
| 2 | **UI rebuild** | One design system (tokens), 5-7 top-level destinations, motion and sound rules, gamepad/keyboard focus, designed loading/empty/error states, touch HUD rework. | Review pictures per page group. |
| 3 | **Maps and terrain** | Horizon ridges and aerial perspective on every level, cheap stylised liquid, weather in the vertex shader, ambient life, per-level signature feature, richer props on the sparse maps. | Review pictures per level. |
| 4 | **Graphics engine** | Tone mapping and colour grade (test Neutral vs AgX on pictures), effect pooling, decal pool, LOD and culling fixes, context-loss handling, Potato triangle budget. | Review pictures. |
| 5 | **Sound and music** | Buses and master limiter, SFX/UI sliders, surface footsteps, bullet impacts, equal-power 3D sound everywhere, lowpass occlusion, per-map reverb, ambience beds, adaptive music stems and stingers, iOS unlock. | Listen on speakers and a phone. |
| 6 | **Gameplay** | Monster roster and bosses, player verbs (dash, slide-mantle, abilities), gun feel, level objectives, modes and progression. Split into sub-projects when it starts. | Play-test and tune with `?tune`. |
| 7 | **Polish** | Cross-device pass, accessibility audit, new trailer from the new look, cleanup (`node_modules`, final docs). | Final review. |

Order is a proposal. Projects 3 to 5 can swap places; 2 waits for the owner's pick in 1b.

## Rules that apply to every project

- Low and Potato only get changes that cost no GPU time. Anything costly is gated by the quality tier.
- No bundler in the development flow. Plain scripts stay plain. Any build step lives only in the deploy workflow.
- Never modify `Old Game Versions/`. Never touch `~/Documents/Sh'elah_app`.
- Commit locally only when asked; push only after an explicit yes in chat. Commit messages end with the attribution line the session gives.
- Honest reporting: say what was verified headless, what was verified by eye, and what still needs a real phone.
- No proxies, mirrors or other tools meant to get around a network filter. Restricted networks are handled by self-hosting, offline play, correct site categorisation requests and a clearer page for network admins.
- Delegation: routine surveys and checks go to Haiku subagents with full context; design-heavy work stays in the main session or a Sonnet subagent; never the Fable model. Long autonomous runs pause at 98% of the 5-hour limit and resume at reset.
- Estimates are in agent time and lean short.

## Out of scope for now

WebGPU renderer (fallback and support still uneven), a bundler, new payments, native app store builds.
