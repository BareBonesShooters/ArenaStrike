# Research digest, 2026-12-10

Condensed from 5 code surveys of this repo and 7 web research reports (all done by subagents). Web claims carry a source link. **[F]** = fact from a source, **[O]** = opinion or judgement, **[U]** = unverified. Numbers marked [O] are starting points that need on-device testing.

## 0. One correction to earlier notes

GitHub Pages already gzips text: `js/01-core.js` is 175 KB raw but 76 KB on the wire, `three.core.js` is 1.47 MB raw but 298 KB. Brotli is not offered. So the "3.6 MB" figure is raw size; the wire size is roughly 1 MB. The real load problems are the **serial chain** (three module chain, then addons, then 24 game scripts in order, then shader warm-up up to 1.5 s, then sound baking), **`cache-control: max-age=600`** (each return visit after 10 minutes revalidates ~40 files), a service worker that precaches nothing, and **three outside hosts** on the first-paint path (Google Fonts, cdnjs for Howler, later PeerJS). Measured 2026-12-10 with `curl -I` against the live site.

## 1. What the code surveys found (this repo)

- **Maps:** only Meadow has real terrain, forest and grass (`js/03b-terrain.js`, gated by `HILLS` in `js/03-world.js`). All 8 Monster Rush levels, 6 other stages and the battle landscapes are a flat disk plus a ring of icosahedron "mountains". Missing everywhere: water, ground decals, ambient wildlife, day/night, vegetation off-Meadow. Ruin is the sparsest.
- **Graphics:** Lambert world materials with baked vertex shading, procedural canvas textures, custom sky/fog shaders, bloom/GTAO/SMAA on top tiers. `renderer.toneMapping` is set to NoToneMapping on every tier even though the tier table carries `tm` values and a comment says filmic (`js/11-main-loop.js` ~line 47-48) [verify]. No `webglcontextlost` handler (only `restored`). Unpooled per-call allocations in several effects (`crack`, `column`, `bolt`, `slash`, `ringFx`, `flashScreen`). Grass instanced mesh has culling off. Ultra renders at 2x DPR with 4096 shadows redrawn every frame.
- **Audio:** everything synthesized (WebAudio, baked to 32 kHz mono via OfflineAudioContext, played through Howler). Gaps: no ambience beds, no bullet-impact sounds, one footstep sample (surface variants `stepw`/`steps` exist but are never called), spatial audio on only 3 sound types with fake occlusion (volume x0.5, rate x0.9), per-map echo only (no reverb), music is flat loops, no master limiter, no SFX/UI sliders, silent voice cap at 40 baked voices, thousands of nodes built on the main thread by `songMix`, baking of every gun and knife 3.5 s after the menu opens, no explicit iOS first-tap unlock.
- **UI:** 13-button left rail, `:root` redeclared in at least 9 places, ~500 colour literals, ~129 font sizes, 38 radii, 50 `backdrop-filter` uses, `.b` button defined in 4 files with different hover/focus, dead `css/scrapyard.css` and `css/entry.css`, unwired `js/10b-entry.js`, no focus trap in dialogs, no arrow-key menu navigation, no text-scale setting, no loading/empty states for shop, leaderboard, servers.
- **Performance and mobile:** phones default to Low/Potato by score; frame cap defaults to unlimited (120 Hz phones run flat out); Potato still draws ~35k terrain triangles vs 39k on Low; shader-warm-up hold up to 1.5 s; service worker is network-first with no precache. Touch UI, gyro, gamepad and layout editor already exist.
- **Restricted networks:** outside hosts used: Google Fonts, `cdnjs.cloudflare.com` (Howler, PeerJS), the Supabase project host, `0.peerjs.com` broker. A Supabase proxy fallback, `connect.html` and `UNBLOCK-REQUESTS.md` already exist.

## 2. Loading and heat (web research)

- **[F]** `modulepreload` fetches, parses and compiles modules in parallel and is supported in all major browsers since Sept 2023: https://developer.mozilla.org/docs/Web/HTML/Link_types/modulepreload and https://web.dev/articles/modulepreload (prefer a flat preload list for deep trees).
- **[U]** No source confirmed that preload helps classic scripts. Plan: `<link rel=preload as=script>` for every game file, keep execution order, **measure before trusting**.
- **[F]** Tree-shaking three.js gives modest, dated gains (e.g. 773 kB to 590 kB minified): https://discourse.threejs.org/t/bundle-size-reduction/38602. **[O]** Not worth a bundler here.
- **[F]** `KHR_parallel_shader_compile` lets you poll `COMPLETION_STATUS_KHR` instead of blocking (Chrome/Edge yes, Firefox no): https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile and https://caniuse.com/wf-khr-parallel-shader-compile.
- **[F]** Service worker precache: serve HTML network-first, hashed assets cache-first, precache less: https://developer.chrome.com/docs/workbox/precaching-dos-and-donts.
- **[F]** Dynamic resolution pattern (rolling window, raise when stable, HUD stays native): https://docs.unity3d.com/Manual/DynamicResolution-control.html. **[O]** window of 60 frames, hysteresis, floor around 0.5.
- **[O]** Largest cheap heat win: cap at 60 fps by default (30 on Potato/battery saver) so 120 Hz phones stop running flat out.
- **[F]** Compute Pressure API is Chromium-desktop only, not Safari/iOS/Firefox: https://developer.mozilla.org/docs/Web/API/Compute_Pressure_API. Treat as a bonus signal only.
- **[F]** iOS Safari: no fixed memory limit, canvas memory has its own cap, handle `webglcontextlost`/`restored`: https://developer.apple.com/forums/thread/687866 and https://developer.mozilla.org/en-US/docs/WebGL/WebGL_best_practices.
- **[F]** Long Animation Frames API (Chrome 123+) for measuring hitches: https://developer.chrome.com/docs/web-platform/long-animation-frames.
- **[O]** `antialias:false` and `powerPreference` "low-power" on phones; shadows update every 2nd to 4th frame on phones; keep draw calls low via instancing (BatchedMesh for mixed geometry: https://threejs.org/docs/pages/BatchedMesh.html).

## 3. Touch HUD and controls

- **[F]** Targets: Apple 44x44 pt for frequent controls, 28 pt for secondary; Material 48 dp with 8 dp spacing; keep controls off the home indicator: https://developer.apple.com/design/human-interface-guidelines/game-controls.md and https://support.google.com/accessibility/android/answer/7101858.
- **[F]** Fortnite mobile guidance: primary actions in bottom corners, limit simultaneous touches: https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite.
- **[F]** `viewport-fit=cover` is needed for `env(safe-area-inset-*)` to be non-zero; re-measure on rotation: https://developer.mozilla.org/en-US/docs/Web/CSS/env.
- **[F]** `navigator.vibrate` is unsupported on iOS Safari, so pair haptics with a visual cue: https://caniuse.com/vibration.
- **[F]** Contrast targets 4.5:1 text, 3:1 large elements, offer a 7:1 high-contrast mode; never rely on colour alone: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102.
- **[O]** Ranked: auto-hide idle controls plus HUD opacity slider; enforce target sizes; floating stick; safe-area `max()` fallbacks; pointer-down press states; speed-based look curve; colour-free damage cues and high-contrast palette; reduced-motion; update HUD values only on change using transform/opacity; per-orientation saved layouts with a scale slider.

## 4. Menus and UI

- **[F]** Valorant patch 5.10 restored one-click jumps to Home, Battlepass, Agents, Career, Collection, Store after a rework added steps: https://esports.gg/news/valorant/valorant-5-10-menu. Fortnite's 26.30 home redesign made Battle Pass/Quests harder to reach: secondary source.
- **[F]** Classic rules: "Continue" first, merge redundant settings screens: https://kotaku.com/the-ten-commandments-of-video-game-menus-5955855.
- **[F]** Motion should be brief, cancellable, never the only signal: https://developer.apple.com/design/human-interface-guidelines/motion.md. **[F, practitioner]** 100-200 ms press/hover, 200-400 ms panel/page transitions.
- **[F]** `backdrop-filter` is slow without a GPU: https://bugzilla.mozilla.org/show_bug.cgi?id=1988728. **[O]** Glass on at most 2 static panels; elsewhere solid dark panels with a 1 px rim, a subtle gradient and faint noise; blur off on touch and weak hardware.
- **[F]** Menu focus: linear menus one axis, grids no wrap, visible focus always: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/113.
- **[O]** 5-7 top-level destinations, Play in one fixed spot, one accent colour, every screen has loading/empty/error states, 3D hero stage with a camera per mode and the render loop paused when a full-screen page covers it.
- **Six candidate directions** from the report (names, palettes, type are proposals, font licences unchecked): Refined Glass; Field Manual; Arena Poster; Neon Night; Clean Bento; Chunky Pixel/Toybox. These seed the mockup round.

## 5. Graphics, terrain and weather

- **[F]** Three.js tone mappers: NoToneMapping, Linear, Reinhard, Cineon, ACESFilmic, AgX, Neutral: https://threejs.org/docs/#api/en/constants/Renderer. **[F, forum]** AgX is less saturated than ACES: https://discourse.threejs.org/t/is-agx-tonemapping-implemented-correctly/60609. **[O]** Try Neutral at exposure 0.9-1.1 first for a stylised vertex-colour palette; compare with the picture review tool; add a cheap per-level colour grade.
- **[O]** For flat-disk arenas skip real terrain: 6-10 low-poly horizon ridges at fog distance with a distance-haze term (free).
- **[F]** Stylised water: depth-fade foam is standard, but edge effects break unless the depth buffer is handled: https://tympanus.net/codrops/2025/03/04/creating-stylized-water-effects-with-react-three-fiber/. **[O]** Cheap variant: a flat disc with a vertex-animated shader and a radial foam ring, no depth pass; reuse for lava, slime and ice by changing palette and speed.
- **[F]** Mobile games mostly use blob or decal shadows rather than dynamic shadows: https://polycount.com/discussion/comment/2522798. **[O]** Blob shadows everywhere, one shadow map around the player on the top tier only.
- **[F]** Large CPU-updated particle buffers are the bottleneck; animate weather in the vertex shader from time and a per-particle seed: https://discourse.threejs.org/t/particles-running-terrible-on-chrome/42971. **[O]** 5k-20k points per layer on mid tiers [U].
- **[F]** Decal rebuilds are slow on big meshes; pool with a fixed cap and recycle the oldest: https://discourse.threejs.org/t/moving-decal-performance-issue/72467. **[O]** Pool 32-64, stamp persistent scorch into a shared texture.
- **[O]** Post: keep bloom, drop GTAO on mid tiers, SMAA on top tiers only; measure first.
- **[O] Signature ideas per level** (technique, cost): Haunted Hollow fireflies as additive points plus a moon fog ramp (cheap); Scorched Dunes half-resolution heat shimmer plus sand streaks (cheap-medium); Corrupted Realm vertex-snapped props plus rising ash (free); Iron Spire timed emissive lightning plus point-rain (cheap); Frozen Pass two-layer shader snow plus footprint decals (cheap); Toxic Bog liquid disc with bubble instances (cheap); Molten Forge animated emissive lava, 2-3 real lights, ember points (cheap); Overgrown Temple wind-swayed vines reusing the grass shader plus additive light shafts (cheap-medium).

## 6. Audio

- **[F]** Layered gunshots (transient, body, mechanics, tail), keep the dry shot separate from the tail so the environment can add reverb: https://www.liortega.com/post/first-person-shooter-gun-sound-design and https://splice.com/blog/?p=16617.
- **[F]** HRTF panners are costly; equal-power is the cheap default: https://lists.w3.org/Archives/Public/public-audio/2014JulSep/0033.html and https://developer.mozilla.org/docs/Web/API/PannerNode/panningModel. **[O]** equal-power PannerNode for 3D, StereoPanner for flat, never HRTF on phones.
- **[F]** ConvolverNode cost grows with impulse length; decaying-noise IRs are standard; feedback delay networks are a cheap alternative: https://ccrma.stanford.edu/~jos/waveguide/History_FDNs_Artificial_Reverberation.html. **[O]** 2-3 short stereo IRs (0.6-1.5 s) generated once per map.
- **[F]** `DynamicsCompressorNode` has no sidechain input, so ducking means automating gain: https://developer.mozilla.org/docs/Web/API/DynamicsCompressorNode. **[O]** buses (Music, SFX, UI, Ambience, Master) plus a master limiter; duck music ~6 dB for ~200 ms on big shots.
- **[F]** Adaptive music: vertical layering, horizontal re-sequencing, stingers: https://www.gamedeveloper.com/audio/horizontal-resequencing-and-dynamic-transitions-for-game-music-composers.
- **[F]** iOS: create/resume the AudioContext synchronously in a tap handler and also on `touchend`; recent WebKit bugs show silence after backgrounding, so retry `resume()` on `visibilitychange`: https://developer.apple.com/forums/thread/23499 and https://bugs.webkit.org/show_bug.cgi?id=291892.
- **[O]** Occlusion: raycast at 5-10 Hz, lowpass ~900 Hz, gain ~0.6, 80 ms ramp. Voice caps per type with stealing. Per-shot pitch jitter ~3 percent and 3-4 variants per gun family.
- Full 40-item checklist with synthesis recipes lives in the Sound project spec when that project starts.

## 7. Gameplay

- **[F]** Left 4 Dead's Director cycles BUILD_UP, SUSTAIN_PEAK, RELAX: https://developer.valvesoftware.com/wiki/Left_4_Dead_2/Scripting/Director_Scripts.
- **[F]** Doom Eternal ties each resource to a kill type: https://www.gamedeveloper.com/design/the-aggressive-resource-management-of-i-doom-eternal-i-. Doom 2016 "push forward": pickups live inside the fight: https://www.gamedeveloper.com/game-platforms/pushing-push-forward-combat-with-gameplay.
- **[F]** Vampire Survivors level-up offers 3-4 random choices, with a Banish mechanic against pool bloat: https://gmdq.substack.com/p/vampire-survivors-banish-mechanic. Risk of Rain 2 needs a rising difficulty clock when builds snowball: https://riskofrain2.wiki.gg/wiki/Difficulty.
- **[F]** Telegraph attacks with big gestures, colour and sound: https://gamedeveloper.com/design/enemy-attacks-and-telegraphing. Hit-stop about 60-120 ms feels right, longer reads as lag: https://dev.to/saltmire/godot-4-screen-shake-and-hit-stop-in-one-script-11eh.
- **[O] Roster:** 12 monster types (swarmer, charger, spitter, tank, exploder, flanker, summoner, sniper, shielded, elite, healer, burrower) and 8 bosses, one per level, each with one signature mechanic: Banshee Matron (lights-out phase), Sand Colossus (burrow and surface), Void Weaver (teleport and mirror), Gearwarden (armour plates break to weak points), Frost Wyrm (ice-pillar cover), Bloat King (spore sacs), Forge Titan (rotating vents and overheat window), Idol Shaman (root walls and summons).
- **[O] Player mechanics, feel per effort:** tune hit-stop, shake and hit markers together; a colour, sound and visual tell for every enemy attack; per-gun recoil pattern; damage numbers with crit tiers; dash with i-frames and a cooldown ring; slide into mantle; stagger-to-execution window; kill-type resource loop; clear boss vulnerability windows; bot cover and peek with readable tells.
- **[O] Mode ideas:** daily gauntlet (fixed seed plus one modifier, leaderboard), endless horde tiers, defend-the-objective, timed evacuation, boss rush, 2-4 player co-op extraction.

## 8. Web filters and own domain

- **[F]** Newly-registered-domain windows: Palo Alto about 32 days, Fortinet 10 days, Cloudflare 30 days, DNSFilter 30 days (see https://docs.paloaltonetworks.com/content/techdocs/en_US/pan-os/10-0/pan-os-admin/url-filtering/url-categories/url-risk-categories.html, https://community.fortinet.com/fortigate-3/troubleshooting-tip-newly-registered-domain-and-newly-observed-domain-and-webfilter-category-processing-logic-132212, https://developers.cloudflare.com/cloudflare-one/policies/gateway/domain-categories, https://www.dnsfilter.com/blog/risks-and-dangers-of-new-domains). Many admins block "Uncategorized".
- **[F]** Review paths: Cisco Talos support ticket (https://support.talosintelligence.com/docs/submit-ticket/), FortiGuard "Request a Review" (https://community.fortinet.com/fortigate-3/submitting-a-request-to-review-the-category-of-an-url-97269), Securly admin category change (https://support.securly.com/hc/en-us/articles/16528279303703-Filter-How-to-request-a-live-category-update-from-PageScan). Lightspeed and GoGuardian routes were not confirmed; Fortinet turnaround is not reliable.
- **[F]** GitHub Pages custom domain: apex A records 185.199.108.153 / .109.153 / .110.153 / .111.153, `www` CNAME to `<user>.github.io`, HTTPS enforcement can take up to 24 h: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site.
- **[U]** Registrar prices, TLD reputation in filters, whether github.io redirects to a custom domain: not confirmed. Details and the draft requests are in `docs/DOMAIN-AND-FILTERS.md`.
- **Out of scope by decision:** no proxies, mirrors, VPN-style tricks or domain rotation.

## 9. Open verification items before building on any of this

1. Does `preload as=script` shorten the boot chain here? Measure.
2. Is tone mapping really off (`js/11-main-loop.js`), and do `QL.tm` values get used anywhere?
3. esbuild options that keep top-level names intact in classic scripts: test against `npm run smoke`.
4. Real phone behaviour of the 60 fps default and lobby render pause (headless tests cannot show heat).
5. Font licences for any new UI font before it is shipped.
