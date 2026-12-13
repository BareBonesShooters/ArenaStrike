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
//   --offline-second-visit       per profile, also load once, switch the network off, load again, and report whether the title appeared
import fs from "node:fs";
import path from "node:path";
import { launch, ROOT } from "./lib/browser.mjs";
import { startPagesServer } from "./lib/pagesserver.mjs";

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
const DIR = path.resolve(opt("dir") || ROOT);
const OUT = opt("out");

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

// load, go offline, load again: does the title come up from what the first visit left in the browser's cache?
async function secondVisit(browser, gameUrl, profile) {
  const { context, page, cdp, net } = await openPage(browser, profile);
  try {
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: TIMEOUT }).catch(() => {});
    const first = await waitMark(page, "as3d-playable", TIMEOUT);
    await new Promise(r => setTimeout(r, SETTLE)); // let late requests land in the cache before the network goes away
    await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    const failedBefore = net.failed.length;
    let navError = null;
    await page.goto(gameUrl + "index.html", { waitUntil: "commit", timeout: 30000 }).catch(e => { navError = String(e.message || e).split("\n")[0]; });
    const title = navError ? false : await waitMark(page, "as3d-title", 30000);
    const playable = title ? await waitMark(page, "as3d-playable", 30000) : false;
    return { firstVisitPlayable: first, titleAppeared: title, playableReached: playable, failedRequests: net.failed.length - failedBefore, navigationError: navError };
  } finally { await context.close(); }
}

const server = await startPagesServer({ dir: DIR });
const browser = await launch({ headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
const t0 = Date.now();
const out = {};
try {
  console.log(`load: serving ${DIR} at ${server.gameUrl}; ${RUNS} run(s) per profile, ${NAMES.join(", ")}`);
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
    if (has("offline-second-visit")) {
      const s = await secondVisit(browser, server.gameUrl, profile);
      out[name].offlineSecondVisit = { titleAppeared: s.titleAppeared, playableReached: s.playableReached };
      console.log(`  ${name} offline second visit: title ${s.titleAppeared ? "APPEARED" : "did NOT appear"}, playable ${s.playableReached ? "reached" : "not reached"}, ${s.failedRequests} requests failed${s.navigationError ? ", navigation error: " + s.navigationError : ""}`);
    }
  }
} finally { await browser.close(); await server.close(); }

const pad = (s, n) => String(s).padEnd(n);
console.log(`\n${pad("profile", 9)}${pad("title ms", 10)}${pad("playable ms", 13)}${pad("bytes", 12)}${pad("requests", 10)}hosts`);
for (const [n, o] of Object.entries(out)) console.log(`${pad(n, 9)}${pad(o.ttTitleMs ?? "null", 10)}${pad(o.ttPlayableMs ?? "null", 13)}${pad(kb(o.bytes), 12)}${pad(o.requests, 10)}${o.hosts.join(", ")}`);
console.log(`load: done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
if (OUT) { fs.writeFileSync(path.resolve(OUT), JSON.stringify(out, null, 1) + "\n"); console.log("load: wrote " + OUT); }
process.exit(0);
