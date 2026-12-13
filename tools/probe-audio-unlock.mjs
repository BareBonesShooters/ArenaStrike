#!/usr/bin/env node
// node tools/probe-audio-unlock.mjs   audio is locked until a gesture, like it is for a player: headless Chrome starts every AudioContext running, so the page is
// given contexts that start suspended and refuse resume() until a real (trusted) pointer, touch, click or key event has been dispatched.
//  desktop   before any click both audio contexts are locked; one real mouse click leaves the live synth's context and Howler's running, and plays a sound
//  touch     a touch phone: a tap (touchstart, touchend, then click) unlocks both the same way
//  return    the tab is suspended again (as iOS does in the background) and coming back to the front resumes it without another gesture
//  baking    nothing was baked before the playable mark, and the first sounds are baked soon after it
import { serve, launch } from "./lib/browser.mjs";

const { srv, url } = await serve();
const browser = await launch({ headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(8)} ${detail}`); };
const states = page => page.evaluate(() => ({ live: typeof AC === "object" && AC ? AC.state : String(AC), howler: window.Howler && Howler.ctx ? Howler.ctx.state : "none" }));

async function open(opts = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...opts });
  const errors = [];
  page.on("pageerror", e => errors.push(String(e.message || e)));
  // count what has been baked at the very moment the playable mark is made (the same frame, just before baking is released)
  await page.addInitScript(() => {
    window.__HARNESS = true; window.__bakedAtPlayable = null; window.__gesture = false;
    for (const t of ["pointerdown", "touchend", "click", "keydown"]) window.addEventListener(t, e => { if (e.isTrusted) window.__gesture = true; }, true); // registered first, so it runs before the game's own listeners
    const Real = window.AudioContext, resume = Real.prototype.resume;
    window.AudioContext = class extends Real { constructor(...a) { super(...a); this.suspend(); } };
    Real.prototype.resume = function () { return window.__gesture ? resume.call(this) : Promise.resolve(); };
    const mark = performance.mark.bind(performance);
    performance.mark = function (n) { if (n === "as3d-playable") window.__bakedAtPlayable = typeof SB === "object" ? Object.keys(SB.h).length : -1; return mark.apply(performance, arguments); };
  });
  await page.goto(url + "index.html" + (opts.hasTouch ? "?touch=1" : ""), { waitUntil: "commit" });
  await page.waitForFunction(() => performance.getEntriesByName("as3d-playable").length > 0, null, { timeout: 60000, polling: 50 });
  return { page, errors };
}

try {
  {
    const { page, errors } = await open();
    const before = await states(page);
    const baked0 = await page.evaluate(() => window.__bakedAtPlayable);
    await page.waitForFunction(() => Object.keys(SB.h).length >= 5, null, { timeout: 30000 });
    const baked1 = await page.evaluate(() => ({ n: Object.keys(SB.h).length, first: Object.keys(SB.h).slice(0, 4), hold: SB.hold }));
    report("baking", baked0 === 0 && baked1.n >= 5 && baked1.hold === false, `at the playable mark ${baked0} voices baked, a moment later ${baked1.n} (first ${baked1.first.join(", ")}), hold released ${!baked1.hold}`);
    await page.mouse.click(640, 360);
    await page.waitForFunction(() => typeof AC === "object" && AC && AC.state === "running" && Howler.ctx.state === "running", null, { timeout: 5000 }).catch(() => {});
    const after = await states(page);
    const played = await page.evaluate(async () => { snd("ui"); sndLive("coin"); await new Promise(r => setTimeout(r, 300)); return { t: AC.currentTime, h: Howler.ctx.currentTime }; });
    report("desktop", after.live === "running" && after.howler === "running" && played.t > 0 && errors.length === 0, `before click ${JSON.stringify(before)}, after ${JSON.stringify(after)}, clocks running ${played.t.toFixed(2)} s / ${played.h.toFixed(2)} s, page errors ${errors.length}`);
    // back from the background
    await page.evaluate(async () => { await AC.suspend(); await Howler.ctx.suspend(); });
    const sus = await states(page);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForFunction(() => AC.state === "running" && Howler.ctx.state === "running", null, { timeout: 5000 }).catch(() => {});
    const back = await states(page);
    report("return", sus.live === "suspended" && back.live === "running" && back.howler === "running", `suspended ${JSON.stringify(sus)}, after the tab came back ${JSON.stringify(back)}`);
    await page.close();
  }
  {
    const { page, errors } = await open({ isMobile: true, hasTouch: true });
    const before = await states(page);
    await page.touchscreen.tap(200, 300);
    await page.waitForFunction(() => typeof AC === "object" && AC && AC.state === "running" && Howler.ctx.state === "running", null, { timeout: 5000 }).catch(() => {});
    const after = await states(page);
    report("touch", after.live === "running" && after.howler === "running" && errors.length === 0, `before tap ${JSON.stringify(before)}, after ${JSON.stringify(after)}, page errors ${errors.length}`);
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
process.exit(fail ? 1 : 0);
