// Shared headless-browser harness for shots, smoke and perf.
// Serves the repo on a free localhost port (or, with openGame({ dir }), a built site folder under the /ArenaStrike/ path, the way GitHub Pages serves it),
// opens the game in headless Chromium with a seeded Math.random, and collects console errors so every script can fail on them.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { startPagesServer } from "./pagesserver.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff2": "font/woff2" };

export function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(f).pipe(rsp);
    });
    srv.listen(0, "127.0.0.1", () => res({ srv, url: `http://127.0.0.1:${srv.address().port}/` }));
  });
}

// The Chromium flags every run launches with. A Mac has a GPU, drawn through ANGLE on Metal. Anywhere else (the GitHub Actions ubuntu runner has no GPU and no display)
// WebGL2 must come from SwiftShader, Chromium's software renderer: --use-gl=angle --use-angle=swiftshader pick it, and --enable-unsafe-swiftshader opts in to it, which
// current Chromium requires before it will use SwiftShader for WebGL (Playwright passes that flag by default too). --ignore-gpu-blocklist stops Chromium refusing WebGL
// on a machine it does not recognise. Software drawing is much slower than a GPU: it is for checking the game runs, not for timing it.
export function launchArgs(platform = process.platform) {
  const gpu = platform === "darwin" ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
  return [...gpu, "--autoplay-policy=no-user-gesture-required"];
}

// Playwright's own headless browser when it is installed; otherwise the Google Chrome already on this computer (no download)
export async function launch(opts = {}) {
  try { return await chromium.launch(opts); }
  catch (e) { if (!/Executable doesn't exist/.test(e.message)) throw e; const b = await chromium.launch({ ...opts, channel: "chrome" }); b.__systemChrome = true; return b; }
}

// settings written into the save before the game loads: no tutorial prompt, fixed tier, Auto off
// mobile: true opens a touch phone (coarse pointer, touch events, ?touch=1), so the touch controls and phone layout are built
// throttle: slow the page's CPU this many times (Chrome DevTools Protocol), to stand in for a slow CI runner
// realLock: model the real browser's mouse lock, which is granted and released a few ms AFTER the request (the system-Chrome stub below never grants one).
//   The GitHub Actions Chromium does grant it, so a pause during play is followed by a late "lock lost" event; this reproduces that on a Mac.
// dir: a folder made by tools/build-site.mjs (what the deploy publishes) is served at /ArenaStrike/ instead of the source tree
export async function openGame({ tier = 1, width = 1280, height = 720, seed = 1234, extra = {}, mobile = false, dir = null, throttle = 1, realLock = false } = {}) {
  let url, stop;
  if (dir) {
    if (!fs.existsSync(path.join(dir, "index.html"))) throw new Error(`openGame: ${path.resolve(dir)} has no index.html (build one with: node tools/build-site.mjs --out <folder> --sha <commit>)`);
    const site = await startPagesServer({ dir, base: JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8")).base });
    url = site.gameUrl; stop = () => site.close();
  } else { const s = await serve(); url = s.url; stop = () => s.srv.close(); }
  const browser = await launch({ headless: true, args: launchArgs() });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
  if (throttle > 1) { page.__cpuThrottle = await page.context().newCDPSession(page); await page.__cpuThrottle.send("Emulation.setCPUThrottlingRate", { rate: throttle }); } // the session is kept on the page so it is not collected
  const errors = [];
  // regular Chrome refuses mouse lock without a real click, and the game pauses when a lock fails; pretend it worked
  if (browser.__systemChrome) await page.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.resolve(); }; });
  if (realLock) await page.addInitScript(() => {
    let el = null; const fire = () => document.dispatchEvent(new Event("pointerlockchange"));
    Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => el, configurable: true });
    Element.prototype.requestPointerLock = function () { setTimeout(() => { if (el !== this) { el = this; fire(); } }, 4); return Promise.resolve(); };
    Document.prototype.exitPointerLock = function () { setTimeout(() => { if (el) { el = null; fire(); } }, 4); };
  });
  page.on("pageerror", e => errors.push("pageerror: " + (e.stack || e.message || e)));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.addInitScript(({ tier, seed, extra }) => {
    let s = seed >>> 0;
    Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__reseed = v => { s = v >>> 0; };
    try {
      const cur = JSON.parse(localStorage.getItem("arena3dv2") || "{}");
      localStorage.setItem("arena3dv2", JSON.stringify(Object.assign(cur, { gfx: tier, auto: 0, tut: 1, name: "Tester" }, extra)));
    } catch (e) {}
    window.__HARNESS = true;
  }, { tier, seed, extra });
  await page.goto(url + "index.html" + (mobile ? "?touch=1" : ""));
  await page.waitForFunction(() => typeof startGame0 === "function" && typeof Q === "object" && typeof rd === "object", null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const close = async () => { await browser.close(); await stop(); };
  return { page, errors, close, url };
}

// stop the game's own animation loop so frames are rendered only when a script asks (deterministic pictures)
export async function freezeLoop(page) {
  await page.evaluate(() => { window.__rafReal = window.__rafReal || window.requestAnimationFrame; window.requestAnimationFrame = () => 0; });
  await page.waitForTimeout(60);
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
