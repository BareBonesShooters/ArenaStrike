# Foundation results

Measured on 12 December 2026, on the `foundation-upgrade` branch at commit `2c54d1f`. The "before" numbers are the ones saved in `tools/load-baseline.json`, measured on the commit just before Foundation began (`db74542`). Nothing here is an estimate: every number was either measured in this run or read from that file.

## Summary

Foundation made the game start faster, need only one web address instead of four, and keep working with no connection after the first visit. On a normal computer the game is playable in 83 ms (it was 1052 ms). On the simulated slow phone ("mid") it went from 8456 ms to 5952 ms, and on the simulated very slow phone ("low") from 15675 ms to 11795 ms, using the minified build that is actually deployed. A second visit asks the server for 1 file instead of 73, and the game also loads with the network switched off. Every automated gate passed, with one flaky check noted below. Everything measured here ran on this Mac with simulated phone speeds, so a few things still need a real phone or the real internet (listed below).

## Before and after

How the numbers are made: the load probe (`tools/loadprobe.mjs`) opens the game fresh (empty cache, first-time visitor) three times per profile and takes the middle result. Phone speeds are simulated: "mid" is 4x slower CPU and a 1.6 Mbps connection, "low" is 6x slower CPU and 0.8 Mbps. "Playable" means the game is drawing and the lobby takes input. Negative percentages mean faster or smaller. "Minified" is the compact build that the deploy publishes.

Time until playable (milliseconds):

| Profile | Before | After, source files | After, minified | Change (minified vs before) |
|---|---|---|---|---|
| Desktop (no throttle) | 1052 | 83 | 83 | -92% |
| Mid phone | 8456 | 6290 | 5952 | -30% |
| Low phone | 15675 | 12579 | 11795 | -25% |

Time until the title screen is live (milliseconds):

| Profile | Before | After, source files | After, minified | Change (minified vs before) |
|---|---|---|---|---|
| Desktop | 782 | 80 | 81 | -90% |
| Mid phone | 7950 | 6284 | 5946 | -25% |
| Low phone | 15058 | 12569 | 11785 | -22% |

Data downloaded up to the playable moment (KB, 1 KB = 1024 bytes) and number of requests:

| Profile | Before | After, source files | After, minified | Change in KB (minified vs before) |
|---|---|---|---|---|
| Desktop | 1188 KB, 73 requests | 1146 KB, 72 requests | 1079 KB, 72 requests | -9% |
| Mid phone | 1211 KB, 73 requests | 1146 KB, 72 requests | 1079 KB, 72 requests | -11% |
| Low phone | 1211 KB, 73 requests | 1060 KB, 72 requests | 993 KB, 72 requests | -18% |

Which web addresses the first load talks to: before, four (the game, `cdnjs.cloudflare.com`, `fonts.googleapis.com`, `fonts.gstatic.com`). After, one (the game's own address), in every run.

Things to read honestly in these tables:

- The desktop gain is mostly the removed outside addresses. Before, the desktop load waited on three outside web hosts on the real internet. After, it needs none, so the desktop figure is not a like-for-like test of the same work: it is the same measurement, but the old load included internet round trips that no longer exist.
- Minifying changes little on a fast desktop: 83 ms both ways. It helps the slow profiles by about 5 to 6% (mid 6290 to 5952 ms, low 12579 to 11795 ms) and trims about 6% of the download.
- Part of the download drop on the low profile is work moved to after the playable moment, not work removed. The probe counts only up to playable. After playable, the source tree still fetched another 104 KB on desktop and 189 KB on low in the 3-second window the probe watches (the minified build: 0 KB on desktop and mid, 86 KB on low). These later downloads are not in the table.
- Requests fell by only one (73 to 72). The saving here is in where files come from and when, not in how many.
- The three runs per profile were very close to each other (for example desktop 81, 83, 83 ms minified), so the differences above are not noise.

## What each task delivered

| Task | What it delivered | Measured effect |
|---|---|---|
| 1. Load probe | A repeatable measurement of start-up time, download size and outside addresses, with the "before" numbers saved. | This is the measuring stick for the tables above. |
| 2. Self-hosted host | Fonts, the sound library (Howler) and the multiplayer library (PeerJS) now come from the game's own address. Stopped telling schools to allow cdnjs. | Outside addresses on first load: 4 to 1. The account-deferral probe saw no outside address before playable. |
| 3. Parallel start | Files are preloaded, sound is prepared in small slices after the game is playable, audio unlocks on the first tap, shaders compile in parallel, and the account backend loads only after playable. | The account scripts are asked for after the playable moment (0 account scripts before it). 0 sounds are prepared at the playable moment and 6 a moment later. Audio unlock works for mouse, touch and returning to the tab. The speed gain of this task alone was not measured separately; it is inside the "after" numbers. |
| 4. Offline precache | A service worker (a background helper in the browser) saves the game's files so later visits are almost free and the game works offline. A toast says "Update ready, reload to apply" when a new version is published. | Second visit: 1 request reached the server, against 73 on a first visit, on all three profiles (the limit was 18). Offline: the title and the playable moment appear, 0 requests failed. The update check and the half-filled-cache check both passed. |
| 5. Minified, gated deploy | The deploy compacts the scripts and styles and will not publish unless the smoke test passes. | 51 script and style files shrank from 1309 KB to 1152 KB. Playable time is 5 to 6% better on the slow profiles and equal on desktop (see above). The gate itself has only been tested with a local stand-in, not on GitHub (see below). |
| 6. Frame caps and lobby pause | Frame limits, a floor on the automatic resolution scale, a throttled lobby background behind open pages, and calm handling of a lost graphics context. | Behind an open page the background draws 60 of 240 loop frames in 4 seconds (about 15 a second on High) against 120 of 241 with no page open. With a fully opaque page nothing draws, and drawing resumes smoothly when it closes. When the graphics context is taken away and given back the game shows one toast each way and carries on, in the lobby and in a match. All 9 smoke modes ran at 60 fps. Heat and battery effects were not measured. |
| 7. Connection check and metadata | A "Check my connection" button on the Help page that tells a school or home network which hosts are blocked, plus clearer IT advice and metadata for search engines. | The probe passed both cases: with the account host blocked it reads "Blocked or slow" with advice and the other rows read "Reachable"; with everything reachable all three rows read "Reachable". The check contacted only the checked hosts, with no cookies or keys. |
| 8. Dead file cleanup and docs | Removed the unused scrapyard stylesheet, corrected the host note in the domain doc, updated the docs to match what the game does now, and recorded these results. | No speed effect is claimed. The project check passes on 82 files. |

## Gates run for this report

| Gate | Result | Time |
|---|---|---|
| `npm run finish` (full, not quick) | All gates passed | 72 s in total |
| check (syntax, tests, line endings, script tags, added lines, outside hosts, preload links) | Passed, 83 files | 7.5 s |
| `npm test` | 151 tests, 151 passed, 0 failed | about 1 s |
| smoke (every mode) | 9 of 9 modes passed; 60 fps in every mode | 35.5 s |
| perf (`node tools/perf.mjs`) | 40 views, 0 over budget | 14.3 s |
| shots (picture comparison) | 128 pictures, none reported as changed | 14.0 s |
| Load probe, source tree, 3 profiles | Ran, 0 page errors, 0 failed requests | 90 s |
| Load probe, minified build, 3 profiles | Ran, 0 page errors, 0 failed requests | 87 s |
| `--offline-second-visit` (minified, 3 profiles) | PASS on desktop, mid and low | 124 s |
| `--update-flow` | PASS | 13 s |
| `--partial-precache` | PASS: 44 of 95 files cached, offline shows the start-up message, online plays and fetches the 3 missing files | 21 s |
| probe-account-deferral | PASS (guest, blocked, signed-in, stalled, missing) | about 6 s |
| probe-audio-unlock | PASS (desktop, touch, return, baking) | about 2 s |
| probe-context-loss | One FAIL on the first run (see below), then PASS on 4 reruns out of 4 | about 16 s |
| probe-lobby-pause | PASS (page class, real style, opaque, resume, reopen) | about 24 s |
| probe-conn-check | PASS (blocked and reachable) | about 5 s |

The flaky check: on its first run, `probe-context-loss` failed its "restore" step because one frame step after the graphics context came back was 0.050 s, over the 0.034 s limit (the game caps a step at 0.050 s). The same probe passed on all four reruns straight afterward, with a biggest step of 0.017 s in the match. So it passed 4 times out of 5 on this Mac. A single long frame while the graphics are rebuilt after a loss is plausible on a real device, and it is brief and harmless to play, but the check is not perfectly stable and is worth re-running if it is ever used as a gate.

## What was only tested headless and still needs a phone or the real internet

Everything above ran in a test browser on one Mac, against a local stand-in for GitHub Pages, with simulated phone speeds. These still need a real device or the real internet:

- A real phone at 120 Hz, including heat and battery over a long match, to see whether the frame caps help as intended.
- Safari and Firefox: how and when the service worker update arrives and the "Update ready" toast shows (only Chrome was driven).
- The real GitHub Actions run: the deploy workflow gating on the smoke test, and the Linux software-WebGL smoke run there (the workflow was only checked with local tests).
- A real school web filter: the connection check and the blocked-host behaviour have only been tried with simulated blocks.
- Old Chrome and old Safari: the scripts and styles were lowered to an older target and this has not been run on old versions of those browsers.
- A real GPU context loss on a real device (the probe forces one artificially).
- The first run after the new service worker replaces the old one on a device that already has the old version, since this has only been simulated with two local builds.

## Known limits

- The lobby background behind an open page (shop, loadout, settings and so on) is redrawn only about 15 times a second on High (measured: 60 drawn of 240 loop frames in 4 seconds) and about 10 on Low (the design figure; the probe measured High only). It looks fine behind the glass, but it is lower than the normal lobby.
- The smoke test checks that the game runs and holds its frame rate in every mode. It never checks that the canvas actually drew pixels, so a blank-but-running picture would not be caught by smoke. The shots comparison and the context-loss probe do look at the picture.
- The privacy page and the other public pages are drafts and stay off until the `[owner to confirm]` items in `privacy.html` are answered (they include what GitHub as the web host can see, the minimum age and parent or school rules for an account, and the legal name, address and private contact).
- The `probe-context-loss` restore check is flaky (1 failure in 5 runs), as described above.
- Load numbers are from simulated profiles on one Mac. Treat them as a fair before-and-after comparison, not a promise of exact times on any real phone or connection.

## What is not in Foundation

Foundation was about getting the game to load quickly, work offline and behave well. These are later projects:

- New maps
- A new graphics engine
- Sound work
- Gameplay changes
- The UI rebuild (the five UI directions in `docs/ui-directions` are sketches, not part of this branch)
