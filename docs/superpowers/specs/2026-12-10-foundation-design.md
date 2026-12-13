# Foundation: fast, cool, offline-capable, no outside dependencies

Status: **approved by the owner 2026-12-10** (with calls 10-15 below; contact on public pages = the repo's GitHub Issues link; crawler hygiene = in-page tags only, no root repo). Part of `2026-12-10-mega-upgrade-roadmap.md`. Evidence: `docs/research/2026-12-10-research-digest.md`.

## Intent and why

Players on phones, Chromebooks and old laptops hit a slow, serial start, a warm-up stall, flat-out frame rates that heat devices, and, on some networks, a block page or a game that stalls because a font, sound library or account host is blocked. Every later project (UI, maps, graphics, sound, gameplay) adds weight, so the base must be fast and measurable first.

## Goals

1. **Measure first.** A repeatable load probe records time to title, time to playable, bytes on the wire, request count and every host contacted, under three profiles (desktop, mid phone, low phone: CPU throttle 1x/4x/6x with matching network). Numbers are recorded before any change and after each item.
2. **One host to play.** First load contacts only the game's own host. Fonts, Howler and PeerJS are vendored. Supabase is contacted only for sign-in.
3. **Faster start.** Download the three.js chain, addons and all game scripts in parallel while keeping execution order. Spread shader warm-up and sound baking so they do not stall the first seconds.
4. **Instant return visits and offline play.** A versioned precache means a second visit does not revalidate ~40 files, and the game opens with no network after one successful load.
5. **Cooler and smoother.** Default frame cap of 60 on touch devices (Potato 30, battery saver 30, "unlimited" stays available), lower render-scale floor, steadier auto-quality, throttled shadow updates, no 3D rendering behind a full-screen menu page, and context-loss handling.
6. **Restricted-network resilience.** In-game "Connection check" that tests each host and explains results in plain words; a school/IT page that says what the site is, which domains it uses and why; crawler-friendly hygiene (`robots.txt`, `sitemap.xml`, About/Privacy/Contact, structured data). Guest play must always work.
7. **Housekeeping.** Remove unused files (`css/scrapyard.css`, `css/entry.css`, unwired `js/10b-entry.js`) by moving them to the Trash after the owner confirms, fix outdated README/SETUP text.

## Non-goals

No visual or gameplay change. No bundler for development. No WebGPU. No domain purchase (see `docs/DOMAIN-AND-FILTERS.md`; that is the owner's decision). No proxy, mirror or filter-evasion tooling.

## Anti-goals (would count as failure even if it works)

Ultra or High looking worse. `npm run finish` getting weaker or slower to run. A service worker that traps players on an old version. A phone cap that cannot be turned off. Anything that only works on a fast machine.

## Constraints

Static GitHub Pages hosting (no custom headers; gzip yes, Brotli no; `cache-control: max-age=600`). Classic scripts share one global scope and must keep their load order. WebGL 2 required. Tools: Node, `playwright-core` (already in `devDependencies`), `npm run finish/check/smoke/perf/shots`. Headless Chromium cannot show real phone heat, so phone claims need the owner's device check.

## Approaches considered

- **A. Tune in place, no build.** Self-host, preload, service worker, frame caps, hitch fixes. Safe, smaller win on bytes.
- **B. Add a bundler (esbuild or Vite) producing hashed chunks.** Best theoretical load. Breaks the plain-scripts design, the tests and tools, and every later project would pay for it. Rejected.
- **C. A plus deploy-time minify and a generated precache manifest (chosen, my call).** The build step exists only inside the deploy workflow. Local development, tests and tools stay unchanged. If minify misbehaves it can be switched off without touching the code.

## Decisions (my calls, for the owner to check)

1. Approach C. Minify with whitespace and syntax only, no identifier or property mangling, so global names survive; verified by `npm run smoke` on the minified output before it ships.
2. Service worker: HTML network-first with short timeout then cache; versioned local assets and vendor files cache-first from a manifest produced at deploy; same-origin requests only; precache runs after first playable so it never competes with first paint; an "update ready" toast replaces silent skip-waiting.
3. Preload hints for every game script plus `modulepreload` for three.js and addons; the claim that this helps classic scripts is unproven, so it is kept only if the probe shows a gain.
4. Post-processing addons are imported lazily by quality tier only if the probe shows the ~145 KB (raw) matters; otherwise left eager.
5. Phones default to a 60 fps cap. This changes behaviour on 90/120 Hz phones; the setting stays user-changeable.
6. The lobby's 3D backdrop pauses while a full-screen page (`#pg`) covers it and resumes on close.
7. Sound baking becomes lazy per gun (equipped plus current mode) and time-sliced; music generation is time-sliced; the audio context is unlocked on the first tap/`touchend` and retried on `visibilitychange`. Buses, limiter and new sounds belong to the Sound project.
8. Render-scale floor on phones 0.5 (was 0.7) with a 3 s hysteresis window.
9. Connection check tests the game host, the Supabase host, the configured fallback host and the PeerJS broker, shows pass/fail per host with advice, and offers a copyable report. It performs no bypass.

## Work items

F0 load probe and baseline; F1 vendor fonts/Howler/PeerJS; F2 parallel fetch and warm-up/bake slicing; F3 service worker and deploy manifest; F4 deploy-time minify; F5 frame cap, render-scale floor, shadow cadence, lobby pause, context-loss handling; F6 connection check, IT page, crawler hygiene; F7 dead-file sweep and docs. Each item is its own commit group, measured against F0, and passes `npm run finish`.

## Verification

`npm run finish` after every item; probe numbers before/after in a short report; screenshot diff must show no visual change on any map at Ultra and Potato; manual phone and weak-laptop check by the owner; offline test by disabling the network after first load.

## Calls made after the reviewer's questions (mine; the owner can overrule)

10. **"One host to play" means: nothing outside the game's own host is needed to reach a playable game, for everyone.** The 218 KB Supabase library loads after the game is playable (idle), and session refresh and the 60 s account poll start after that. Account failure never blocks play (the local fallback for signed-in players already exists). Guests contact no outside host at all.
11. **Measuring without pushing:** a local server emulates the real host (gzip, `cache-control: max-age=600`, the `/ArenaStrike/` path scope, SHA stamping) for all probe numbers. Real-host numbers come only after the owner says yes to a push. A change is kept if time-to-playable on the 6x profile improves by at least 5 percent or 150 ms; otherwise it is reverted or left optional.
12. **CI:** the deploy workflow gets a Node setup and `esbuild` as a dev dependency; `npm run check` plus a smoke run against the built folder gate the deploy; if CI time becomes a problem, the gate drops to syntax and script-tag checks. The smoke tool gains a way to target a built folder.
13. **Frame cap for existing players:** the 60 fps default applies only when `S.opt.fps` was never set. The settings control gains an explicit "No limit" value so "never chose" and "chose no limit" differ. "Touch device" means the existing `html.mobile-ui` test (coarse primary pointer with touch), so Chromebooks and laptops with a mouse are not capped.
14. **Crawler files:** `robots.txt` and `sitemap.xml` only work at a host root. If the owner cannot edit the root of `barebonesshooters.github.io`, the project falls back to in-page meta tags, JSON-LD and a search-console sitemap submission. All absolute site URLs live in one config constant so a later domain change is a one-line edit.
15. **Public pages (About, Privacy, Contact)** are written from what the code actually stores (account email and password via Supabase, saves, leaderboard names, bug reports). Contact details, age and child-privacy wording come from the owner; until then they ship as clearly marked placeholders and are not published.

## Left to the builder

Cache names and update-toast wording, font subsetting tool, exact throttle numbers, probe output format, the precise list of files in the manifest.
