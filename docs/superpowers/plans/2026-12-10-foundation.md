# Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Arena Strike load fast, run cool, play offline, and need only its own host to become playable, without changing how any map looks.

**Architecture:** Plain scripts stay plain. A new `tools/build-site.mjs` (used only by the deploy workflow and the probe) copies the site to `_site`, stamps versions, writes a precache manifest and optionally minifies. A local server that mimics GitHub Pages gives honest before/after numbers. Small policy functions move into one new classic script so they can be unit-tested.

**Tech Stack:** Three.js 0.187 (vendored), classic global-scope scripts, Node 26 with `node:test`, `playwright-core` 1.65, esbuild (dev dependency, deploy only), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-10-foundation-design.md` (approved 2026-12-10). Evidence: `docs/research/2026-12-10-research-digest.md`.

## Global Constraints

- WebGL 2 required; no bundler in development; classic scripts keep their load order in `index.html`.
- Ultra and High must not look worse: `npm run shots` shows no difference on any map at Ultra and Potato.
- Low and Potato get only changes that cost no GPU time.
- Hosting is GitHub Pages: gzip yes, Brotli no, `cache-control: max-age=600`, site path `/ArenaStrike/`.
- Keep a change only if time-to-playable on the 6x profile improves by at least 5 percent or 150 ms; otherwise revert it or leave it optional.
- Every task ends with `npm run finish -- --quick` passing and one local commit ending `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Never push; never touch `Old Game Versions/`.
- No proxies, mirrors or filter-evasion code.
- Contact shown on public pages: `https://github.com/BareBonesShooters/ArenaStrike/issues`. Crawler hygiene is in-page meta tags and JSON-LD only.

## Review Focus

1. A returning player holding the old service worker gets stuck on an old build after a deploy.
2. An interrupted or partial precache leaves a returning offline player with a blank page instead of the game or a clear message.
3. A signed-in player whose Supabase host is blocked: the game must reach play with no unhandled error.
4. A phone player who explicitly chose "No limit" must keep it; one who never chose gets 60.
5. The minified build renames or drops a global that another script reads by name.

## File Structure

- Create `tools/lib/pagesserver.mjs` (local Pages-like server), `tools/loadprobe.mjs` (probe), `tools/build-site.mjs` (build/manifest/minify), `js/00c-perf-policy.js` (pure policies), `js/10c-connection-check.js`, `about.html`, `privacy.html`, `contact.html`, `site.config.json`, `tests/*.test.cjs` as named below.
- Modify `index.html`, `sw.js`, `js/09-party-online.js`, `js/02-render-audio.js`, `js/11-main-loop.js`, `js/10-ui-pages.js`, `connect.html`, `tools/check.mjs`, `tools/smoke.mjs`, `package.json`, `.github/workflows/deploy-pages.yml`, README, SETUP-CODES.

### Task 1: Load probe and honest baseline (F0)

**Files:** Create `tools/lib/pagesserver.mjs`, `tools/loadprobe.mjs`, `tests/pagesserver.test.cjs`. Modify `js/11-main-loop.js` (marks), `package.json` (`"load": "node tools/loadprobe.mjs"`).

**Interfaces:**
- Produces: `startPagesServer({dir, base="/ArenaStrike/"}) -> Promise<{url, close()}>` serving gzip for text types, `cache-control: max-age=600`, 404 outside `base`. Produces `performance.mark("as3d-title")` (title visible) and `performance.mark("as3d-playable")` (after the warm-up hold ends and the lobby accepts input). Produces `tools/load-baseline.json`: `{profile: {ttTitleMs, ttPlayableMs, bytes, requests, hosts[]}}` for profiles `desktop` (no throttle), `mid` (4x CPU, 1.6 Mbps, 150 ms RTT), `low` (6x CPU, 0.8 Mbps, 300 ms RTT).

- [ ] **Step 1: Write `tests/pagesserver.test.cjs`** asserting: a `.js` response has `content-encoding: gzip` and `cache-control: max-age=600`; `/ArenaStrike/index.html` is 200; `/index.html` and `/other/` are 404.
- [ ] **Step 2: Run** `node --test tests/pagesserver.test.cjs`; expect FAIL (module missing).
- [ ] **Step 3: Implement `startPagesServer`** with `node:http` and `zlib.gzipSync`; text types: html, js, css, json, svg, mjs.
- [ ] **Step 4: Run the test; expect PASS.**
- [ ] **Step 5: Add the two `performance.mark` calls** in `js/11-main-loop.js` (title: where the title screen is first shown; playable: where the warm-up hold releases).
- [ ] **Step 6: Implement `tools/loadprobe.mjs`** using `tools/lib/browser.mjs` `launch()`, CDP `Emulation.setCPUThrottlingRate` and `Network.emulateNetworkConditions`, 3 runs per profile, median; also records hosts from `page.on("request")`; `--out` writes JSON; `--dir` picks the folder (default repo root); an `--offline-second-visit` flag loads twice, the second with the network off, and reports whether the title appeared.
- [ ] **Step 7: Run** `npm run load -- --out tools/load-baseline.json`; commit the baseline numbers. Expected: three profiles, hosts include `fonts.googleapis.com`, `cdnjs.cloudflare.com`.
- [ ] **Step 8: Commit** `Add load probe with a Pages-like local server and record the baseline`.

### Task 2: One host to play (F1)

**Files:** Create `css/fonts.css`, `css/fonts/outfit-latin.woff2` (+ licence file), `js/vendor/howler-2.2.4.min.js`, `js/vendor/peerjs-1.5.4.min.js`, `tools/lib/allowed-hosts.json` (the allowlist, also used by Task 7's test), `tests/no-outside-hosts.test.cjs`. Modify `index.html`, `js/09-party-online.js` (the `needPeer` SRC line), `connect.html` and any css that names an outside host, `tools/check.mjs`.

**Interfaces:** Produces a check that fails when `index.html`, `css/*.css` or `js/*.js` (excluding `js/vendor/`) contain an `https://` host outside `barebonesshooters.github.io`, `github.com`, `www.w3.org`, and the Supabase and PeerJS hosts listed in an allowlist constant inside the test.

- [ ] **Step 1: Write `tests/no-outside-hosts.test.cjs`** reading `tools/lib/allowed-hosts.json` (the allowlist above); run; expect FAIL listing `fonts.googleapis.com`, `fonts.gstatic.com`, `cdnjs.cloudflare.com`.
- [ ] **Step 2: Download** Howler 2.2.4 and PeerJS 1.5.4 from the exact URLs the site uses today and verify them against the SRI hashes already in `index.html` and `js/09-party-online.js`; download Outfit (weights 400-800, latin subset) from Google Fonts as WOFF2 with its OFL licence. Report the three sources and sizes in the commit message.
- [ ] **Step 3: Rewire** `index.html` (remove Google Fonts links and `preconnect`s, load Howler from `js/vendor/`), add `css/fonts.css` with `@font-face ... font-display:swap`, point `needPeer` at the local file.
- [ ] **Step 4: Run the test; expect PASS.** Run `npm run load` (profile `desktop`); expect `hosts` to contain only the local host.
- [ ] **Step 5: Run** `npm run finish -- --quick`; **Commit** `Self-host fonts, Howler and PeerJS so the game needs one host`.

### Task 3: Parallel start and no startup stalls (F2)

**Files:** Modify `index.html` (preload links), `js/02-render-audio.js` (`primeSnd`, `songMix`, audio unlock), `js/11-main-loop.js` (warm-up), `tools/check.mjs`.

**Interfaces:** Produces `unlockAudio(): void` (called from the first `pointerdown`/`touchend`, retried on `visibilitychange`). Check rule: every `data-src` script in `index.html` has a matching `<link rel="preload" as="script">`.

- [ ] **Step 1: Add preload links** for every `data-src` script and `modulepreload` for `three.module.js`, `three.core.js` and the addons imported by `js/00b-boot.js`; extend `tools/check.mjs` with the matching-preload rule (test it by deleting one link: expect failure).
- [ ] **Step 2: Run `npm run load` on `mid` and `low`; keep the links only if the Global Constraints threshold is met.**
- [ ] **Step 3: Make baking lazy and sliced:** `primeSnd` queues only the equipped gun and knife, the current mode's sounds and UI sounds first; each remaining bake job yields to the event loop after 8 ms of work; `songMix` builds in slices of at most 8 ms.
- [ ] **Step 4: Implement `unlockAudio`** (create or resume the context synchronously in the handler; also on `touchend`; retry `resume()` on `visibilitychange`).
- [ ] **Step 5: Use `KHR_parallel_shader_compile`** in the warm-up when `renderer.getContext().getExtension(...)` exists: poll completion instead of blocking, keeping the 1500 ms cap; no change when absent.
- [ ] **Step 6: Defer the account backend (spec call 10).** Remove `js/supabase-config.js` and `js/vendor/supabase-2.118.0.js` from the ordered `data-src` chain. Add `loadAccountsBackend(): Promise<void>` in `js/10a-accounts.js`, called on `requestIdleCallback` after the `as3d-playable` mark; it injects both scripts, then builds the client, session refresh and the 60 s poll. Until it resolves the account button shows a "Connecting..." state; if it never resolves the game is unaffected. Verify with the probe: guests contact no outside host before play, and with the Supabase host blocked (Playwright `route.abort()`) the game reaches play with no unhandled error.
- [ ] **Step 7: Run** `npm run smoke` and `npm run load` (all profiles); record numbers in the commit message; **Commit** `Faster start: preload, sliced sound baking, audio unlock, parallel shader compile, deferred account backend`.

### Task 4: Precache, offline play and safe updates (F3)

**Files:** Create `tools/build-site.mjs`, `site.config.json`, `tests/build-site.test.cjs`. Modify `tools/loadprobe.mjs` (new flags), `sw.js`, `.github/workflows/deploy-pages.yml`, `js/11-main-loop.js` (update toast), `index.html` (service-worker registration).

**Interfaces:** Produces `buildSite({src, out, sha, minify=false}) -> {files:string[], version:string}` writing `out/precache.json` = `{version, urls:string[]}` (relative URLs, every `css/`, `js/`, `vendor/`, `icons/` file plus `connect.html` and `site.webmanifest`; never `index.html` or `precache.json`). `sw.js` v3 consumes `precache.json`.

- [ ] **Step 1: Write `tests/build-site.test.cjs`:** manifest lists all css/js/vendor files, excludes `index.html`, version equals the sha, the stamped `index.html` contains `?v=<sha>` on every local css/js URL.
- [ ] **Step 2: Run; expect FAIL; implement `buildSite`** reproducing exactly what the workflow's inline `cp` and `sed` do today; run; expect PASS.
- [ ] **Step 3: Rewrite `sw.js`:** `index.html` and `connect.html` network-first with a 3 s timeout then cache; manifest assets cache-first; same-origin GET only; precache starts after the page posts `{type:"ready"}`; the cache name includes `version`; on activate delete other caches; on update post `{type:"update"}` to clients and the page shows a toast "Update ready, reload to apply"; install failure (quota) is swallowed.
- [ ] **Step 4: Switch the workflow** to `node tools/build-site.mjs --out _site --sha $GITHUB_SHA`.
- [ ] **Step 5: Verify with the probe:** `--offline-second-visit` reports the title appears offline; second online visit shows far fewer requests than the baseline. Add `--update-flow` (serve build A, visit, swap the served folder for build B, visit again): expect the update toast and only build B's cache left. Add `--partial-precache` (abort half the precache requests, go offline): expect the game or the boot watchdog message, never a blank page, and a missing asset falls back to the network instead of failing.
- [ ] **Step 6: `npm run finish -- --quick`; Commit** `Service worker precache, offline play and update toast`.

### Task 5: Deploy-time minify and gated deploy (F4)

**Files:** Modify `tools/build-site.mjs` (top-level `js/*.js` and css only, never `js/vendor/`), `package.json` (devDependency `esbuild`), `tools/smoke.mjs` (`--dir`), `.github/workflows/deploy-pages.yml`, `tests/build-site.test.cjs`.

**Interfaces:** `buildSite({..., minify:true})` minifies each `js/*.js` with esbuild `transform({minifyWhitespace:true, minifySyntax:true, minifyIdentifiers:false})` and each css file with `loader:"css", minify:true`; `smoke --dir <folder>` runs against a built folder.

- [ ] **Step 1: Extend the test:** every minified js file passes `new vm.Script(code)`, is smaller than its source, and still contains each top-level `function`/`const`/`let` name the source declares (extract names with a regex over line-start declarations).
- [ ] **Step 2: Run; FAIL; implement; run; PASS.**
- [ ] **Step 3: Run** `node tools/build-site.mjs --out /tmp/site --minify` then `node tools/smoke.mjs --dir /tmp/site`; expect all modes reach play with no errors.
- [ ] **Step 4: Workflow:** add `actions/setup-node`, `npm ci`, `npx playwright-core install chromium`, build with `--minify`, `npm run check`, smoke on `_site`; deploy only if all pass.
- [ ] **Step 5: Commit** `Minify at deploy time and gate the deploy on the smoke run`.

### Task 6: Cooler, smoother frames (F5)

**Files:** Create `js/00c-perf-policy.js`, `tests/perf-policy.test.cjs`. Modify `index.html` (script tag after `00b`, plus its own preload link), `js/11-main-loop.js` (`fpsCap`, render scale, shadow cadence, loop skip, context loss), `js/10-ui-pages.js` (settings select near line 751 and handler near 1071), `js/10-ui-pages.js` `goPage`/`goLobby` (toggle `body.pg-open`).

**Interfaces:** Produces `PerfPolicy.fpsCap({opt, battLow, touch, tierName}) -> number` (0 means no cap), `PerfPolicy.scaleFloor({touch}) -> number`, `PerfPolicy.shadowEvery({tierName, touch}) -> number`.

- [ ] **Step 1: Write `tests/perf-policy.test.cjs`** (load the file with `vm`) asserting: `fpsCap({opt:{}, touch:true, tierName:"Medium"}) === 60`; `{opt:{fps:"none"}, touch:true} === 0`; `{opt:{fps:30}} === 30`; `{opt:{}, touch:false} === 0`; battery saver or `battLow` gives 30; `{opt:{}, touch:true, tierName:"Potato"} === 30`; `scaleFloor({touch:true}) === 0.5`, desktop `0.7`; `shadowEvery` is 1 on desktop Ultra/High, 2 on Medium, 3 on touch.
- [ ] **Step 2: Run; FAIL; implement `00c-perf-policy.js`; run; PASS.**
- [ ] **Step 3: Wire it in:** `fpsCap()` delegates to `PerfPolicy.fpsCap`; the settings list gains "Default" (value `""`), "No limit" (`"none"`), 60, 30; the handler stores `"none"`, a number, or deletes the key; auto-quality uses `scaleFloor` and a 3 s hysteresis window; the shadow-map update (the every-frame vs every-other-frame test near `js/11-main-loop.js:122`) uses `shadowEvery`.
- [ ] **Step 4: Skip `renderer.render` while `body.pg-open`,** resume cleanly with no catch-up spike; add `webglcontextlost` (`preventDefault()` then wait for `restored`).
- [ ] **Step 5: Run** `npm run smoke`, `npm run perf`, `npm run shots -- --quick`; expect no picture change; **Commit** `Frame caps, scale floor, lobby pause and context-loss handling`.

### Task 7: Connection check, school-IT page and crawler hygiene (F6)

**Files:** Create `js/10c-connection-check.js`, `about.html`, `privacy.html`, `contact.html`, `tests/site-pages.test.cjs`. Modify `connect.html`, `index.html` (JSON-LD, meta, the preload link for `js/10c-connection-check.js`), `tools/build-site.mjs` (substitute `{{SITE_URL}}`, `{{ISSUES_URL}}`; copy the new pages only when `site.config.json.publicPages` is true), `js/10-ui-pages.js` (Help button).

**Interfaces:** Produces `ConnCheck.run(): Promise<Array<{id:string, host:string, ok:boolean, ms:number, advice:string}>>` testing the game host, the Supabase host, the fallback host if configured and the PeerJS broker with `fetch(url,{mode:"no-cors",cache:"no-store"})` and a 6 s timeout; and `ConnCheck.report(rows): string` for the copy button.

- [ ] **Step 1: Write `tests/site-pages.test.cjs`:** after a build no `{{` placeholder remains; canonical, `og:url` and `twitter:url` equal `site.config.json.url`; `connect.html` mentions every host the no-outside-hosts allowlist contains; privacy page text mentions account email, saves, leaderboard names and bug reports.
- [ ] **Step 2: Run; FAIL; implement pages and `ConnCheck`; run; PASS.** Privacy text is drafted from what the code stores; age and child-privacy wording stays as visible `[owner to confirm]` markers, and `publicPages` stays `false` until the owner confirms.
- [ ] **Step 3: Test `ConnCheck` in the probe** with the Supabase host blocked (Playwright `route.abort()`): the game still reaches play and the check reports that host as failed with plain advice.
- [ ] **Step 4: `npm run finish -- --quick`; Commit** `Connection check, clearer IT page and crawler-friendly metadata`.

### Task 8: Dead-file sweep and docs (F7)

**Files:** Trash (after the owner confirms the list in chat) `css/scrapyard.css`, `css/entry.css`, `js/10b-entry.js`. Modify `tools/check.mjs` (remove the UNWIRED entry), `README.md`, `SETUP-CODES.md`, `HANDOFF.md` (outdated URLs and steps). `js/reward-codes.js` stays: `index.html` still loads it.

- [ ] **Step 1: Re-verify each file is unreferenced** (`grep` across `index.html`, `css/`, `js/`, `tools/`); post the list to the owner and wait for a yes.
- [ ] **Step 2: Move the files with `/usr/bin/trash`,** run `npm run check` and `npm run smoke`; expect pass.
- [ ] **Step 3: Update the docs** to current behaviour (README test command, Three.js version, accounts, new tools: `npm run load`).
- [ ] **Step 4: Final `npm run finish`; run the probe against the minified build; write `docs/foundation-results.md`** with before/after tables and a list of what was only tested headless and still needs a phone; **Commit** `Remove dead files, update docs, record Foundation results`.
