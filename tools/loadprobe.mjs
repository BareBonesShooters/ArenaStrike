#!/usr/bin/env node
// npm run load: how fast, how heavy and how outward-looking the game's first load is.
// Opens the game cold (a fresh browser context, so an empty cache) from a local stand-in for GitHub Pages (tools/lib/pagesserver.mjs:
// gzip, max-age=600, the /ArenaStrike/ path) under three profiles, 3 runs each, and reports the median of:
//   ttTitleMs     from navigation start to the as3d-title mark (js/11-main-loop.js Title.begin(): the title screen is live and takes input)
//   ttPlayableMs  from navigation start to the as3d-playable mark (first frame after the shader warm-up hold: the game draws, the lobby takes input)
//   bytes         bytes on the wire (CDP Network events, so gzip counts as its compressed size) from navigation start up to the playable mark
//   requests      http(s) requests started up to the playable mark
//   hosts         distinct hostnames those requests went to ("127.0.0.1" is the game's own host)
// Profiles: desktop = no throttle; mid = 4x CPU, 1.6 Mbps, 150 ms RTT; low = 6x CPU, 0.8 Mbps, 300 ms RTT. Everything else is the same:
// a 1280x720 window, no saved game (a first-time visitor), Math.random seeded so every run plays the same title reel,
// and one unmeasured warm-up load first (the first load after Chrome starts is several seconds slower than every later one).
// A run that never reaches the playable mark within --timeout gives null for ttPlayableMs on that profile (it is not retried).
// What loads in the few seconds after playable (deferred libraries, caching) is printed for information, not counted in the numbers above.
//
//   npm run load                                     print the table
//   npm run load -- --out tools/load-baseline.json   also write {profile: {ttTitleMs, ttPlayableMs, bytes, requests, hosts}}
//   --dir <folder>               site root to serve under /ArenaStrike/ (default: the repo root; point it at a build output to measure that)
//   --profiles desktop,mid,low   only some profiles       --runs 3   runs per profile       --timeout 150000   ms to wait for the playable mark
//   --settle 3000                ms watched after playable for the "after playable" line
//   --offline-second-visit       per profile, also: visit, wait for the service worker to fill its cache (sw.js, after the playable mark), visit again online
//                                (counting the requests that really reached the server up to playable, against the baseline's), then switch the network off and
//                                load once more. PASS = the title and the playable mark appear offline and the second visit needs at most a quarter of the baseline's requests.
//   --update-flow                pass/fail check, runs alone on the first --profiles entry: builds two copies of the site (different shas, build B's js/00a-tune.js carries a marker),
//                                serves A and visits (that tab stays open), serves B and visits again in a second tab, then reloads that tab. PASS = the cache holds only A at first;
//                                the old tab (build A's page) shows the toast "Update ready, reload to apply" and the new tab (build B's page, already the newest) does not;
//                                the new tab gets B's scripts, not A's; after the reload only B's cache is left and B's copy is served.
//   --partial-precache           pass/fail check, runs alone on the first --profiles entry: after the service worker starts filling its cache the server cuts off every second
//                                request (scripts, styles, fonts, images; never the pages, precache.json or sw.js), then the network goes off and the game loads: PASS = the game
//                                or the boot watchdog message shows (never a blank page); then back online a file that is not in the cache comes from the network and the game plays.
// The three SW flags serve a fresh build of the site (tools/build-site.mjs, in a temp folder) unless --dir names one. Each prints one verdict line per check
// ("<flag> [profile]: PASS|FAIL ...") and the exit code is 1 when any check fails.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { launch, ROOT } from "./lib/browser.mjs";
import { startPagesServer } from "./lib/pagesserver.mjs";
import { buildSite } from "./build-site.mjs";

const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf("--" + k); return i < 0 || argv[i + 1] === undefined ? d : argv[i + 1]; };
const has = k => argv.includes("--" + k);

const PROFILES = {
  desktop: { cpu: 1, kbps: 0, rtt: 0 },
  mid: { cpu: 4, kbps: 1600, rtt: 150 },
  low: { cpu: 6, kbps: 800, rtt: 300 },
};
const NAMES = (opt("profiles") || "desktop,mid,low").split(",").map(s => s.trim()).filter(Boolean);
for (const n of NAMES) if (!PROFILES[n]) { console.error(`load: unknown profile "${n}" (have ${Object.keys(PROFILES).join(", ")})`); process.exit(2); }
const RUNS = Math.max(1, +opt("runs", 3) | 0);
const TIMEOUT = +opt("timeout", 150000);
const SETTLE = +opt("settle", 3000);
const OUT = opt("out");
const SW_CHECKS = ["offline-second-visit", "update-flow", "partial-precache"].filter(has);
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
const BASELINE = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "load-baseline.json"), "utf8")); } catch (e) { return {}; } })();
const temp = []; // build folders made for this run, removed at the end
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = () => crypto.randomBytes(20).toString("hex");
function buildTo(id) { const out = fs.mkdtempSync(path.join(os.tmpdir(), "as3d-site-")); temp.push(out); buildSite({ src: ROOT, out, sha: id }); return out; }
const DIR = opt("dir") ? path.resolve(opt("dir")) : SW_CHECKS.length ? buildTo(sha()) : ROOT;
let failed = false;
const verdict = (check, profile, ok, text) => { console.log(`${check} [${profile}]: ${ok ? "PASS" : "FAIL"} ${text}`); if (!ok) failed = true; };

const median = a => { const s = a.filter(v => v != null).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length & 1 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const kb = n => (n / 1024).toFixed(0) + " KB";

// opens a fresh, empty-cache context with the profile's throttling applied before anything loads
async function openPage(browser, profile) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  if (profile.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  if (profile.kbps) { const bps = profile.kbps * 1000 / 8; await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: profile.rtt, downloadThroughput: bps, uploadThroughput: bps }); }
  // the same title reel every run (the reel picks its first scene with Math.random)
  await page.addInitScript(() => { let s = 1234; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const net = { requests: [], hosts: new Set(), got: new Map(), fin: new Map(), host: new Map(), failed: [], errors: [] };
  page.on("request", r => { const u = r.url(); if (!/^https?:/.test(u)) return; net.requests.push(u); net.hosts.add(new URL(u).hostname); });
  page.on("requestfailed", r => net.failed.push(r.url()));
  page.on("pageerror", e => net.errors.push(String(e.message || e)));
  cdp.on("Network.requestWillBeSent", e => { try { net.host.set(e.requestId, new URL(e.request.url).hostname); } catch (err) {} });
  cdp.on("Network.dataReceived", e => net.got.set(e.requestId, (net.got.get(e.requestId) || 0) + e.encodedDataLength));
  cdp.on("Network.loadingFinished", e => net.fin.set(e.requestId, e.encodedDataLength)); // includes headers: the figure DevTools calls "transferred"
  // a snapshot of everything so far: finished requests by their final size, ones still arriving by what has come in
  net.snap = () => { let bytes = 0; const byHost = {}; for (const id of new Set([...net.got.keys(), ...net.fin.keys()])) { const n = net.fin.has(id) ? net.fin.get(id) : net.got.get(id); bytes += n; const h = net.host.get(id) || "?"; byHost[h] = (byHost[h] || 0) + n; } return { bytes, byHost, requests: net.requests.length, hosts: new Set(net.hosts) }; };
  return { context, page, cdp, net };
}

const marks = page => page.evaluate(() => {
  const m = n => { const e = performance.getEntriesByName(n)[0]; return e ? Math.round(e.startTime) : null; };
  const fcp = performance.getEntriesByName("first-contentful-paint")[0];
  return { title: m("as3d-title"), playable: m("as3d-playable"), fcp: fcp ? Math.round(fcp.startTime) : null };
});

async function waitMark(page, name, timeout) {
  try { await page.waitForFunction(n => performance.getEntriesByName(n).length > 0, name, { timeout, polling: 25 }); return true; } catch (e) { return false; }
}

// one cold load; resolves with its numbers (ttPlayableMs null when the playable mark never came)
async function coldRun(browser, gameUrl, profile) {
  const { context, page, net } = await openPage(browser, profile);
  try {
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    const reached = await waitMark(page, "as3d-playable", TIMEOUT);
    const at = net.snap(); // taken the moment the probe sees the mark (polling is 25 ms)
    const m = await marks(page).catch(() => ({ title: null, playable: null, fcp: null }));
    await new Promise(r => setTimeout(r, SETTLE));
    const end = net.snap();
    const after = { bytes: end.bytes - at.bytes, requests: end.requests - at.requests, hosts: [...end.hosts].filter(h => !at.hosts.has(h)).sort() };
    return { ttTitleMs: m.title, ttPlayableMs: reached ? m.playable : null, fcpMs: m.fcp, bytes: at.bytes, byHost: at.byHost, requests: at.requests, hosts: [...at.hosts].sort(), after, errors: net.errors, failed: net.failed.length };
  } finally { await context.close(); }
}

// ---- service worker checks (sw.js). They need a built site: precache.json and a stamped sw.js (tools/build-site.mjs) ----
const readList = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, "precache.json"), "utf8")); } catch (e) { return null; } };
// the caches this app made, and for each how many of `urls` (plus index.html) it holds; { "as3d-<sha>": { have, missing: [...] } }
const cacheState = (page, urls) => page.evaluate(async urls => {
  const out = {};
  for (const k of await caches.keys()) {
    if (!k.startsWith("as3d-")) continue;
    const c = await caches.open(k), missing = [];
    for (const u of [...urls, "index.html"]) if (!(await c.match(new URL(u, document.baseURI).href))) missing.push(u);
    out[k] = { have: urls.length + 1 - missing.length, missing };
  }
  return out;
}, urls).catch(() => ({}));
async function waitFilled(page, name, urls, timeout) {
  const t0 = Date.now();
  for (;;) {
    const st = await cacheState(page, urls);
    if (st[name] && !st[name].missing.length) return { done: true, st };
    if (Date.now() - t0 > timeout) return { done: false, st };
    await sleep(250);
  }
}
const names = st => Object.keys(st).sort();

// visit, let the service worker fill its cache, visit again online (how many requests reach the server?), then offline: does the game come up?
async function offlineSecondVisit(browser, gameUrl, profile, label) {
  const list = readList(DIR);
  if (!list) return verdict("offline-second-visit", label, false, `${DIR} has no precache.json (serve a build: run without --dir, or --dir <tools/build-site.mjs output>)`);
  const { context, page, cdp, net } = await openPage(browser, profile);
  try {
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    const first = await waitMark(page, "as3d-playable", TIMEOUT);
    const filled = await waitFilled(page, "as3d-" + list.version, list.urls, TIMEOUT);
    // second visit, online: only the requests that reached the server count (the service worker answers the rest from its cache).
    // The browser's own HTTP cache is emptied first (the Cache API the service worker uses is not touched): max-age=600 would otherwise answer everything for ten minutes
    // with or without a service worker, and an offline load would pass on the strength of it.
    await cdp.send("Network.clearBrowserCache");
    server.resetHits(); const before = net.requests.length;
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    const second = await waitMark(page, "as3d-playable", TIMEOUT);
    const serverRequests = server.hits.length, pageRequests = net.requests.length - before;
    const base = BASELINE[label]?.requests ?? 81, limit = Math.floor(base / 4);
    await sleep(SETTLE);
    // offline
    await cdp.send("Network.clearBrowserCache");
    await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    const failedBefore = net.failed.length;
    let navError = null;
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: 30000 }).catch(e => { navError = String(e.message || e).split("\n")[0]; });
    const title = navError ? false : await waitMark(page, "as3d-title", 30000);
    const playable = title ? await waitMark(page, "as3d-playable", 30000) : false;
    console.log(`  ${label} offline second visit: cache ${filled.done ? "full" : "INCOMPLETE (" + JSON.stringify(Object.fromEntries(Object.entries(filled.st).map(([k, v]) => [k, v.missing.slice(0, 3)]))) + ")"}; online visit 2: ${serverRequests} requests reached the server (${pageRequests} asked by the page) vs ${base} cold; offline: title ${title ? "APPEARED" : "did NOT appear"}, playable ${playable ? "reached" : "not reached"}, ${net.failed.length - failedBefore} requests failed${navError ? ", navigation error: " + navError : ""}`);
    verdict("offline-second-visit", label, first && filled.done && second && title && playable && serverRequests <= limit,
      `title ${title ? "appeared" : "did NOT appear"} offline, playable ${playable ? "reached" : "not reached"}; online second visit ${serverRequests} requests to the server vs ${base} on a cold first visit (limit ${limit})${filled.done ? "" : "; the cache never filled"}`);
    return { titleAppeared: title, playableReached: playable, secondVisitRequests: serverRequests, secondVisitPageRequests: pageRequests, baselineRequests: base, cacheFilled: filled.done };
  } finally { await context.close(); }
}

// build A live, visit; build B live, visit again (toast, B's scripts, A's cache kept); reload (only B's cache left, B's scripts)
async function updateFlow(browser, gameUrl, profile, label) {
  const shaA = sha(), shaB = sha(), dirA = buildTo(shaA), dirB = buildTo(shaB), stampB = shaB.slice(0, 7);
  fs.appendFileSync(path.join(dirB, "js", "00a-tune.js"), "\n/* probe marker: build B */\n"); // so "served from build B" can be seen in a script both builds ship
  const urlsB = readList(dirB).urls, urlsA = readList(dirA).urls;
  const why = []; const check = (ok, text) => { if (!ok) why.push(text); return ok; };
  const tuneFromPage = page => page.evaluate(async stamp => (await fetch(`js/00a-tune.js?v=${stamp}`)).text(), stampB).catch(() => "");
  server.setDir(dirA);
  let { context, page, cdp } = await openPage(browser, profile);
  const toastShown = pg => pg.evaluate(() => [...document.querySelectorAll("#toasts .toast")].some(t => /Update ready, reload to apply/.test(t.textContent)));
  try {
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    check(await waitMark(page, "as3d-playable", TIMEOUT), "build A never became playable");
    const a = await waitFilled(page, "as3d-" + shaA, urlsA, TIMEOUT);
    check(a.done && names(a.st).join() === "as3d-" + shaA, "after visit 1 the caches are " + JSON.stringify(names(a.st)) + ", wanted only as3d-" + shaA + " and full");
    const stale = page; page = await context.newPage(); // build A's tab stays open (it is the one that must be told); the visit after the deploy happens in a new tab
    server.setDir(dirB); // the deploy
    // the player opens the game again after the 10 minutes the host lets index.html stay in the browser's HTTP cache (emptied here), by navigating to the address
    // (Playwright's page.reload() does not start the browser's check for a new sw.js; a real visit does)
    await cdp.send("Network.clearBrowserCache");
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    check(await waitMark(page, "as3d-playable", TIMEOUT), "build B never became playable");
    const toast = await stale.waitForFunction(() => [...document.querySelectorAll("#toasts .toast")].some(t => /Update ready, reload to apply/.test(t.textContent)), null, { timeout: 30000, polling: 100 }).then(() => true, () => false);
    check(toast, 'the toast "Update ready, reload to apply" never appeared on the open tab of the old build after the deploy');
    await sleep(SETTLE + 2000); // the new tab's own look at the worker (after its playable frame, up to 4 s idle) has happened by now
    check(!(await toastShown(page)), "the tab that loaded the newest build showed 'Update ready' (it is already the newest: nothing to reload for)");
    const boot = await page.evaluate(() => document.querySelector('script[type="module"][src*="00b-boot"]')?.getAttribute("src") || "");
    check(boot.endsWith("?v=" + stampB), "the page after the deploy is not build B's (boot script " + boot + ")");
    check((await tuneFromPage(page)).includes("build B"), "build A's cached copy of a script was served to build B's page");
    const mid = await cacheState(page, urlsA);
    check(!!mid["as3d-" + shaA], "build A's cache was deleted before the player reloaded");
    await page.reload({ waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    check(await waitMark(page, "as3d-playable", TIMEOUT), "build B never became playable after the reload");
    const t0 = Date.now(); let st;
    for (;;) { st = await cacheState(page, urlsB); if (names(st).join() === "as3d-" + shaB && !st["as3d-" + shaB].missing.length) break; if (Date.now() - t0 > TIMEOUT) break; await sleep(250); }
    check(names(st).join() === "as3d-" + shaB, "after the reload the caches are " + JSON.stringify(names(st)) + ", wanted only as3d-" + shaB);
    check(!!st["as3d-" + shaB] && !st["as3d-" + shaB].missing.length, "build B's cache is not full after the reload: missing " + JSON.stringify((st["as3d-" + shaB] || { missing: ["(no cache)"] }).missing.slice(0, 3)));
    check((await tuneFromPage(page)).includes("build B"), "after the reload build B's script is not the one served");
    await sleep(SETTLE + 2000);
    const again = await toastShown(page);
    check(!again, "the update toast showed again after the update was applied");
    verdict("update-flow", label, !why.length, why.length ? why.join("; ") : `toast shown on the old tab and not on the new one after the deploy, B's scripts served, A's cache kept until the reload, only B's cache after it (as3d-${shaB.slice(0, 7)}...)`);
  } catch (e) { verdict("update-flow", label, false, "check crashed: " + String(e.message || e).split("\n")[0]); }
  finally { server.setDrop(null); await context.close(); }
}

// half of the cache fill is cut off; offline the game or the boot message must show; online an uncached file comes from the network
async function partialPrecache(browser, gameUrl, profile, label) {
  const list = readList(DIR);
  if (!list) return verdict("partial-precache", label, false, `${DIR} has no precache.json (serve a build)`);
  const why = []; const check = (ok, text) => { if (!ok) why.push(text); return ok; };
  const { context, page, cdp } = await openPage(browser, profile);
  const cacheName = "as3d-" + list.version;
  let armed = false;
  const cut = new Set();
  // the service worker asks for precache.json first, so everything after that request is its fill (and the page's own late requests).
  // Half of the files are cut off for good (chosen by their name, so the browser's own retry of a reset connection fails too).
  server.setDrop(p => {
    if (p === "precache.json") { armed = true; return false; }
    if (!armed || /(^|\/)(index\.html|connect\.html|sw\.js|precache\.json)$/.test(p) || p === "") return false;
    if ([...p].reduce((a, c) => a + c.charCodeAt(0), 0) % 2) return false;
    cut.add(p); return true;
  });
  try {
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    check(await waitMark(page, "as3d-playable", TIMEOUT), "never became playable online");
    // the fill is done when the count of cached files stops changing
    let last = -1, same = 0, st = {};
    for (const t0 = Date.now(); Date.now() - t0 < TIMEOUT && same < 12; await sleep(250)) {
      st = await cacheState(page, list.urls);
      const have = st[cacheName]?.have ?? 0;
      same = have === last && armed ? same + 1 : 0; last = have;
    }
    const miss = st[cacheName]?.missing || [], total = list.urls.length + 1;
    check(armed && cut.size > 0, "the cut-off never started (the service worker did not ask for precache.json)");
    check(miss.length > 0 && miss.length < total, `the cache is not partial: ${total - miss.length} of ${total} files cached`);
    const uncached = miss.filter(u => /\.(js|css)$/.test(u));
    // offline: the page comes from the cache, some scripts are not there (the HTTP cache is emptied first, or max-age=600 would supply them)
    await cdp.send("Network.clearBrowserCache");
    await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    let navError = null;
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: 30000 }).catch(e => { navError = String(e.message || e).split("\n")[0]; });
    let outcome = navError ? "browser error page (" + navError + ")" : await page.waitForFunction(() => performance.getEntriesByName("as3d-title").length ? "the game" : document.getElementById("nogl") ? "the boot message" : false, null, { timeout: 45000, polling: 100 }).then(h => h.jsonValue(), () => null);
    if (!outcome) { const words = await page.evaluate(() => (document.body?.innerText || "").trim().length).catch(() => 0); outcome = `neither the game nor a message (${words} characters of text on the page)`; }
    check(outcome === "the game" || outcome === "the boot message", "offline with a partial cache the page showed: " + outcome);
    console.log(`  ${label} partial precache: ${total - miss.length} of ${total} files cached (${cut.size} files cut off); offline the page shows ${outcome}`);
    // back online: a file the cache lacks comes from the network, and the game plays
    server.setDrop(null);
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    server.resetHits();
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    const playable = await waitMark(page, "as3d-playable", TIMEOUT);
    check(playable, "online again with a partial cache the game never became playable");
    const probes = uncached.slice(0, 3), codes = [];
    for (const u of probes) codes.push(await page.evaluate(async u => { try { return (await fetch(u)).status; } catch (e) { return "error"; } }, u));
    check(probes.length > 0 && codes.every(c => c === 200), `uncached files fetched through the service worker answered ${JSON.stringify(Object.fromEntries(probes.map((u, i) => [u, codes[i]])))}, wanted 200 from the network`);
    verdict("partial-precache", label, !why.length, why.length ? why.join("; ") : `${total - miss.length} of ${total} files cached; offline: ${outcome}; online: playable, ${probes.length} uncached files came from the network`);
  } catch (e) { verdict("partial-precache", label, false, "check crashed: " + String(e.message || e).split("\n")[0]); }
  finally { server.setDrop(null); await context.close(); }
}

const server = await startPagesServer({ dir: DIR, base: CONFIG.base });
const browser = await launch({ headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const t0 = Date.now();
const out = {};
const measure = !(has("update-flow") || has("partial-precache")) || has("offline-second-visit"); // the two pass/fail checks run alone unless the offline check is asked for too
try {
  console.log(`load: serving ${DIR} at ${server.gameUrl}; ${measure ? `${RUNS} run(s) per profile, ${NAMES.join(", ")}` : "checks: " + SW_CHECKS.join(", ") + " on " + NAMES[0]}`);
  if (measure) {
    // the first load after Chrome starts pays one-off GPU-process start-up (about 8 s extra seen on this Mac), so one unmeasured load goes first
    await coldRun(browser, server.gameUrl, PROFILES.desktop);
    for (const name of NAMES) {
      const profile = PROFILES[name], runs = [];
      for (let i = 0; i < RUNS; i++) {
        const r = await coldRun(browser, server.gameUrl, profile);
        runs.push(r);
        console.log(`  ${name} run ${i + 1}: title ${r.ttTitleMs ?? "never"} ms, playable ${r.ttPlayableMs ?? "never (timed out)"} ms (first paint ${r.fcpMs ?? "?"} ms), ${kb(r.bytes)} in ${r.requests} requests, ${r.failed} failed, ${r.errors.length} page errors; after playable +${kb(r.after.bytes)}, +${r.after.requests} requests${r.after.hosts.length ? ", new hosts " + r.after.hosts.join(", ") : ""}`);
        if (i === 0) console.log("      bytes by host: " + Object.entries(r.byHost).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h} ${kb(n)}`).join(", "));
        if (r.errors.length) r.errors.slice(0, 3).forEach(e => console.log("      page error: " + e));
        if (r.ttPlayableMs == null) { console.log(`  ${name}: the playable mark never came within ${TIMEOUT} ms, so this profile records null and is not repeated`); break; }
      }
      const timedOut = runs.some(r => r.ttPlayableMs == null);
      out[name] = {
        ttTitleMs: median(runs.map(r => r.ttTitleMs)),
        ttPlayableMs: timedOut ? null : median(runs.map(r => r.ttPlayableMs)),
        bytes: median(runs.map(r => r.bytes)),
        requests: median(runs.map(r => r.requests)),
        hosts: [...new Set(runs.flatMap(r => r.hosts))].sort(),
      };
      if (has("offline-second-visit")) out[name].offlineSecondVisit = await offlineSecondVisit(browser, server.gameUrl, profile, name);
    }
  }
  if (has("update-flow")) await updateFlow(browser, server.gameUrl, PROFILES[NAMES[0]], NAMES[0]);
  if (has("partial-precache")) { server.setDir(DIR); await partialPrecache(browser, server.gameUrl, PROFILES[NAMES[0]], NAMES[0]); }
} finally { await browser.close(); await server.close(); for (const d of temp) fs.rmSync(d, { recursive: true, force: true }); }

const pad = (s, n) => String(s).padEnd(n);
if (measure) {
  console.log(`\n${pad("profile", 9)}${pad("title ms", 10)}${pad("playable ms", 13)}${pad("bytes", 12)}${pad("requests", 10)}hosts`);
  for (const [n, o] of Object.entries(out)) console.log(`${pad(n, 9)}${pad(o.ttTitleMs ?? "null", 10)}${pad(o.ttPlayableMs ?? "null", 13)}${pad(kb(o.bytes), 12)}${pad(o.requests, 10)}${o.hosts.join(", ")}`);
}
console.log(`load: done in ${((Date.now() - t0) / 1000).toFixed(0)}s${SW_CHECKS.length ? (failed ? "; a check FAILED" : "; checks passed") : ""}`);
if (OUT) { fs.writeFileSync(path.resolve(OUT), JSON.stringify(out, null, 1) + "\n"); console.log("load: wrote " + OUT); }
process.exit(failed ? 1 : 0);
