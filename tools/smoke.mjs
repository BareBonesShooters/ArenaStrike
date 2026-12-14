#!/usr/bin/env node
// npm run smoke: plays every offline mode for a few seconds in headless Chromium and checks that nothing breaks.
//  per mode: starts and reaches "play", loop runs with no errors, player/camera/enemy numbers stay finite,
//            pause -> resume works, quit cleans up overlays.
//  Monster Rush extra: power-up picker opens, Escape pauses over it, resume keeps it open, picking closes it,
//            nextWave advances the wave.
// npm run smoke -- --modes waves,duel   only some modes.   --secs 4   seconds of play per mode (default 2.5)
// npm run smoke -- --dir _site   play a built site (node tools/build-site.mjs --out _site --sha <commit> [--minify]) served at /ArenaStrike/ like GitHub Pages,
//   instead of the source tree. The deploy workflow runs this on the minified build and publishes only if it passes.
// npm run smoke -- --throttle 6   slow the browser's CPU 6 times (CDP) to rehearse a slow CI runner; the default is 1 (no slowdown).
// npm run smoke -- --real-lock   model the real browser's mouse lock (granted and released a moment after the request). The CI Chromium has it; the system Chrome stub does not.
// npm run smoke -- --min-fps 2   the frame-rate floor of each mode (default 10; tools/lib/smoke-fps.mjs). The CI runner draws WebGL in software, so the workflow lowers it.
import fs from "node:fs";
import path from "node:path";
import { openGame, sleep } from "./lib/browser.mjs";
import { parseMinFps, fpsProblem, phoneFramesNeeded } from "./lib/smoke-fps.mjs";

const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf("--" + k); return i < 0 ? null : argv[i + 1]; };
const MODES = (opt("modes") || "duel,gg,waves,range,tut,parkour,duel1").split(",");
const SECS = +(opt("secs") || 2.5);
const DIR = opt("dir") || null;
let MIN_FPS;
try { MIN_FPS = parseMinFps(argv); } catch (e) { console.error(e.message); process.exit(2); }
if (argv.includes("--dir") && (!DIR || !fs.existsSync(path.join(DIR, "index.html")))) { console.error(`smoke: --dir needs a built site folder with an index.html (node tools/build-site.mjs --out <folder> --sha <commit>), got ${DIR ? path.resolve(DIR) : "nothing"}`); process.exit(2); }
const REALLOCK = argv.includes("--real-lock");
const THROTTLE = +(opt("throttle") || 1);
if (!(THROTTLE >= 1)) { console.error("smoke: --throttle needs a number of 1 or more (how many times to slow the browser's CPU), got " + opt("throttle")); process.exit(2); }
const t0 = Date.now();
const g = await openGame({ tier: 2, dir: DIR, throttle: THROTTLE, realLock: REALLOCK });
const { page } = g;
const results = [];

const health = () => page.evaluate(() => {
  const bad = [];
  const fin = (v, n) => { if (!Number.isFinite(v)) bad.push(n + "=" + v); };
  fin(P.x, "P.x"); fin(P.y, "P.y"); fin(P.z, "P.z"); fin(P.hp, "P.hp"); fin(P.yaw, "P.yaw");
  fin(cam.position.x, "cam.x"); fin(cam.position.y, "cam.y"); fin(cam.position.z, "cam.z"); fin(cam.fov, "cam.fov");
  if (P.y < -40 || P.y > 400) bad.push("P.y out of range " + P.y.toFixed(1));
  if (P.hp > P.max + 1e-6) bad.push(`P.hp ${P.hp} > max ${P.max}`);
  for (const e of E) { const p = e.g && e.g.position; if (p && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) bad.push("enemy position NaN"); if (e.hp != null && !Number.isFinite(e.hp)) bad.push("enemy hp NaN"); }
  return { bad, loopErr: typeof loopErr === "string" ? loopErr : "", state, fr, enemies: E.length, wave };
});

// poll a condition inside the page until it holds (and keeps holding for `still` ms), up to `timeout` ms. A condition that never comes true throws,
// so the step fails with what it was waiting for; { soft: true } returns false instead and leaves the caller's own check to fail with its own message.
async function until(what, fn, { timeout = 20000, still = 0, soft = false } = {}) {
  const t = Date.now(); let since = 0;
  while (Date.now() - t < timeout) {
    const ok = await page.evaluate(fn);
    if (!ok) since = 0; else if (!since) since = Date.now();
    if (ok && Date.now() - since >= still) return true;
    await sleep(50);
  }
  if (soft) return false;
  const now = await page.evaluate(() => ({ state, mode, menuOpen, dead: P.dead, lock: !!document.pointerLockElement, puov: !!document.getElementById("puov") })).catch(() => ({}));
  throw new Error(`timed out after ${timeout} ms waiting for ${what} ${JSON.stringify(now)}`);
}

async function step(name, fn) {
  try { const r = await fn(); return r; } catch (e) { throw new Error(`${name}: ${e.message.split("\n")[0]}`); }
}

for (const m of MODES) {
  const errBefore = g.errors.length;
  const fails = [];
  try {
    await step("start", () => page.evaluate(m => {
      if (state !== "lobby" && state !== "title") { try { quit(); } catch (e) {} }
      if (typeof Title === "object" && state === "title") { try { Title.end && Title.end(); } catch (e) {} state = "lobby"; }
      if (m === "parkour") pkPicked = true;
      startGame0(m);
    }, m));
    await sleep(300);
    let h = await health();
    if (h.state !== "play") fails.push(`did not reach play (state=${h.state})`);
    const fr0 = h.fr;
    await page.keyboard.down("KeyW"); await sleep(SECS * 500); await page.keyboard.up("KeyW");
    await page.keyboard.down("KeyD"); await sleep(SECS * 500); await page.keyboard.up("KeyD");
    h = await health();
    const fps = (h.fr - fr0) / SECS;
    const slow = fpsProblem(fps, MIN_FPS);
    if (slow) fails.push(slow);
    if (h.loopErr) fails.push("main loop error: " + h.loopErr);
    fails.push(...h.bad);

    // pause, let the browser finish releasing the mouse lock (the game pauses when the lock is lost while playing, so a resume in the same
    // instant is paused again a moment later: nobody can click Resume that fast), then resume and wait until play has settled
    const a = await page.evaluate(() => { pauseGame(); return state; });
    await until("the mouse lock to be released after pause", () => !document.pointerLockElement);
    const b = await page.evaluate(() => { resume(); return state; });
    if (a !== "pause" || b !== "play") fails.push(`pause/resume went ${a} -> ${b}`);
    await until("play to settle after resume", () => state === "play" && !menuOpen && !(P.dead > 0), { still: 400 });

    if (m === "waves") {
      const w0 = h.wave;
      // offerPU() does nothing unless the game is in play, so open it only once the match is playing, the player is alive and no menu is up
      // (a slow runner can be mid-pause, mid-countdown or mid-death-animation at this point); a picker that still fails to open is then a real failure
      await until("the match to be in play with the player alive", () => state === "play" && mode === "waves" && !menuOpen && !(P.dead > 0) && !document.getElementById("puov"), { still: 300 });
      const r = await page.evaluate(() => { offerPU(); return { ov: !!document.getElementById("puov"), menuOpen, state }; });
      if (!r.ov || !r.menuOpen) fails.push("power-up picker did not open " + JSON.stringify(r));
      await page.keyboard.press("Escape");
      await until("Escape to pause over the picker", () => state === "pause", { soft: true });
      const r2 = await page.evaluate(() => ({ state, ov: !!document.getElementById("puov") }));
      if (r2.state !== "pause") fails.push(`Escape over picker gave state=${r2.state}, expected pause`);
      const r3 = await page.evaluate(() => { resume(); return { state, menuOpen, ov: !!document.getElementById("puov") }; });
      if (r3.state !== "play" || !r3.menuOpen || !r3.ov) fails.push(`resume over picker: ${JSON.stringify(r3)}`);
      const r4 = await page.evaluate(() => { const b = document.querySelector("#puov .puc"); if (b) b.click(); return { ov: !!document.getElementById("puov"), menuOpen }; });
      if (r4.ov || r4.menuOpen) fails.push("picking a power-up did not close the picker");
      const w1 = await page.evaluate(() => { nextWave(); return wave; });
      if (!(w1 > w0)) fails.push(`nextWave did not advance (wave ${w0} -> ${w1})`);
      await sleep(600);
      const h2 = await health(); fails.push(...h2.bad); if (h2.loopErr) fails.push("main loop error after wave: " + h2.loopErr);
    }

    const q = await page.evaluate(() => { quit(); return { state, ov: !!document.getElementById("puov"), playing: document.body.classList.contains("playing") }; });
    if (q.state === "play") fails.push("quit left state=play");
    if (q.ov) fails.push("quit left the power-up picker on screen");
    if (q.playing) fails.push("quit left body.playing");
    results.push({ m, fps, enemies: h.enemies });
  } catch (e) { fails.push(e.message); }
  fails.push(...g.errors.slice(errBefore));
  results[results.length - 1] && results[results.length - 1].m === m ? results[results.length - 1].fails = fails : results.push({ m, fails });
  await sleep(200);
}
await g.close();

// phone pass: a landscape and a portrait phone. The touch controls must be built, a match must start and run from touch input
// (a drag on the move pad, a tap on fire), and no menu page may scroll sideways.
if (!opt("modes") || argv.includes("--phone")) for (const [w, h] of [[844, 390], [390, 844]]) {
  const name = `phone ${w}x${h}`, fails = [];
  const pg = await openGame({ tier: 3, width: w, height: h, mobile: true, dir: DIR, throttle: THROTTLE, realLock: REALLOCK });
  try {
    const p = pg.page;
    const ui = await p.evaluate(() => ({ touch: document.body.classList.contains("touch"), tc: !!document.getElementById("tc"), mob: document.documentElement.classList.contains("mobile-ui") }));
    if (!ui.touch || !ui.tc) fails.push("touch controls not built " + JSON.stringify(ui));
    const wide = await p.evaluate(async () => {
      try { Title.end(); } catch (e) {} state = "lobby"; show("lobby");
      const out = []; const wait = ms => new Promise(r => setTimeout(r, ms));
      for (const pgn of ["shop", "settings", "load", "quests"]) { try { openPage(pgn); } catch (e) { out.push(`openPage(${pgn}) threw`); continue; } await wait(250);
        if (view !== "pg" || PAGE !== pgn) out.push(`${pgn} did not open (view ${view}, page ${PAGE})`);
        const sw = document.documentElement.scrollWidth, iw = innerWidth; if (sw > iw + 2) out.push(`${pgn} page is ${sw}px wide on a ${iw}px screen`); }
      try { show("lobby"); } catch (e) {} return out; });
    fails.push(...wide);
    await p.evaluate(() => { state = "lobby"; startGame0("waves"); });
    await sleep(400);
    await p.waitForFunction(() => !(P.fz > 0), null, { timeout: 30000 }).catch(() => {}); // the start countdown freezes the player; it counts game time, so a slow runner takes longer than 3 s
    const fr0 = await p.evaluate(() => fr), x0 = await p.evaluate(() => [P.x, P.z]);
    const pad = await p.evaluate(() => { const r = document.getElementById("tz"); const b = r.getBoundingClientRect(); return { x: b.left + Math.min(90, b.width * .3), y: b.top + b.height * .7 }; });
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    await touch("touchStart", pad.x, pad.y);
    for (let i = 1; i <= 8; i++) { await touch("touchMove", pad.x, pad.y - i * 8); await sleep(60); }
    await sleep(500); await touch("touchEnd");
    const st = await p.evaluate(() => ({ state, fr, x: P.x, z: P.z, err: loopErr, nan: !Number.isFinite(P.x + P.z + cam.position.y) }));
    if (st.state !== "play") fails.push("phone match not in play: " + st.state);
    if (st.fr - fr0 < phoneFramesNeeded(MIN_FPS)) fails.push("loop barely ran on the phone");
    if (st.err) fails.push("main loop error: " + st.err);
    if (st.nan) fails.push("player or camera went NaN");
    if (Math.hypot(st.x - x0[0], st.z - x0[1]) < .3) fails.push("dragging the move pad did not move the player");
    await p.evaluate(() => quit());
  } catch (e) { fails.push(e.message.split("\n")[0]); }
  fails.push(...pg.errors);
  results.push({ m: name, fails });
  await pg.close();
}

const bad = results.filter(r => r.fails.length);
console.log(`smoke${DIR ? ` (${DIR})` : ""}: ${results.length - bad.length}/${results.length} modes passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
for (const r of results) {
  console.log(`  ${r.fails.length ? "FAIL" : "ok  "} ${r.m.padEnd(16)}${r.fps != null ? ` ${r.fps.toFixed(0)} fps, ${r.enemies} enemies` : ""}`);
  for (const f of r.fails) console.log("         " + f.slice(0, 300));
}
process.exit(bad.length ? 1 : 0);
