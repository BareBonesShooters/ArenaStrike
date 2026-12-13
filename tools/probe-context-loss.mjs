#!/usr/bin/env node
// node tools/probe-context-loss.mjs   a GPU driver reset takes the WebGL context away (and may give it back); the game must stay quiet and carry on.
//  lobby      the context is lost with WEBGL_lose_context.loseContext(): the game notices (GLCtx.lost), the loop draws nothing and its clock stands still, no page error; one calm toast
//             ("Graphics interrupted. Reconnecting...") appears, and a repeated loss event while already lost adds no second one
//  restore    restoreContext(): drawing starts again, one "Graphics restored" toast, the game clock moves again and no frame step is longer than two 60 Hz frames (0.034 s; the loop clamps a step
//             to 0.05, so a stale last-frame time would show), the lobby is still up, the picture is not blank
//  match      a match starts and draws after the restore
//  in-match   the context is lost and restored in the middle of a match: nothing draws and the match does not run on unseen, then it continues and draws
// Nothing here touches the network beyond the local game server.
import { openGame, sleep } from "./lib/browser.mjs";

const g = await openGame({ tier: 1 });
const { page, errors } = g;
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(9)} ${detail}`); };

// count real draws (rd.render), and record every frame step of the game clock since the last reset
await page.evaluate(() => {
  window.__draws = 0; window.__dts = [];
  const r = rd.render.bind(rd); rd.render = function () { window.__draws++; return r.apply(this, arguments); };
  // every step the game clock takes between two screen refreshes (the loop adds its frame step to it before anything can hold the frame back, so a stale last-frame time shows here)
  let c0 = clock; (function tick() { requestAnimationFrame(tick); const d = clock - c0; c0 = clock; if (d > 0 && window.__dts.length < 5000) window.__dts.push(d); })();
  const ext = rd.getContext().getExtension("WEBGL_lose_context"); // fetched now: a lost context hands out no extensions
  window.__lose = () => ext.loseContext();
  window.__restore = () => ext.restoreContext();
  window.__shot = () => { // a picture drawn right now, read back in the same task: is it more than one flat colour?
    rd.render(sc, cam);
    const c = document.createElement("canvas"); c.width = 64; c.height = 36;
    const x = c.getContext("2d"); x.drawImage(rd.domElement, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data, seen = new Set();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 4) + "," + (d[i + 1] >> 4) + "," + (d[i + 2] >> 4));
    return seen.size;
  };
  try { Title.end(); } catch (e) {}
  state = "lobby"; show("lobby");
});
const probe = ms => page.evaluate(async ms => { const d0 = window.__draws, f0 = fr, c0 = clock; await new Promise(r => setTimeout(r, ms)); return { draws: window.__draws - d0, frames: fr - f0, clock: clock - c0 }; }, ms);
const steps = () => page.evaluate(() => { const d = window.__dts.slice().sort((a, b) => a - b); return { n: d.length, max: d[d.length - 1] || 0, med: d[d.length >> 1] || 0 }; });
const toasts = () => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map(t => t.textContent));
const lost = () => page.evaluate(() => ({ flag: GLCtx.lost, gl: rd.getContext().isContextLost() }));
const waitFor = (fn, ms = 4000) => page.waitForFunction(fn, null, { timeout: ms, polling: 25 }).then(() => true, () => false);

await sleep(1200);
const base = await probe(1000);

// lobby: lose
await page.evaluate(() => window.__lose());
const sawLoss = await waitFor(() => GLCtx.lost === true);
await sleep(200);
const during = await probe(1000), flags = await lost();
await page.evaluate(() => rd.domElement.dispatchEvent(new Event("webglcontextlost", { cancelable: true }))); // a repeated event while already lost
await sleep(200);
const lostToasts = (await toasts()).filter(t => /Graphics interrupted/.test(t));
report("lobby", base.draws > 0 && sawLoss && flags.gl && during.draws === 0 && during.frames === 0 && during.clock === 0 && lostToasts.length === 1 && errors.length === 0,
  `before ${base.draws} draws/s; lost: flag ${flags.flag}, gl ${flags.gl}; during the loss ${during.draws} draws, ${during.frames} loop frames, clock moved ${during.clock.toFixed(3)} s; toast "${lostToasts[0] || ""}" x${lostToasts.length} after a repeated event; errors ${errors.length}`);

// restore
await page.evaluate(() => { window.__dts = []; window.__restore(); });
const back = await waitFor(() => GLCtx.lost === false && !rd.getContext().isContextLost());
await sleep(800);
const after = await probe(1000);
const st1 = await steps(), colours = await page.evaluate(() => window.__shot()), okToasts = (await toasts()).filter(t => /Graphics restored/.test(t));
const st = await page.evaluate(() => ({ state, view, err: loopErr, programs: rd.info.programs.length }));
report("restore", back && after.draws > 0 && after.frames > 0 && after.clock > 0 && st1.n > 10 && st1.max <= 0.034 && okToasts.length === 1 && colours > 3 && st.state === "lobby" && st.err === "" && errors.length === 0,
  `back ${back}; toast "${okToasts[0] || ""}" x${okToasts.length}; after the restore ${after.draws} draws/s, ${after.frames} loop frames, clock moved ${after.clock.toFixed(3)} s, ${st1.n} frame steps: median ${st1.med.toFixed(3)} s, biggest ${st1.max.toFixed(3)} s (limit 0.034); picture has ${colours} distinct colours; state ${st.state}, view ${st.view}, ${st.programs} programs, loop error "${st.err}"; errors ${errors.length}`);

// match
await page.evaluate(() => { state = "lobby"; startGame0("waves"); });
await sleep(2500);
const inPlay = await probe(1000), playState = await page.evaluate(() => ({ state, nan: !Number.isFinite(P.x + P.z + cam.position.y), err: loopErr, colours: window.__shot() }));
report("match", playState.state === "play" && inPlay.draws > 20 && !playState.nan && playState.err === "" && playState.colours > 3 && errors.length === 0,
  `state ${playState.state}; ${inPlay.draws} draws/s, ${inPlay.frames} loop frames; position finite ${!playState.nan}; picture has ${playState.colours} distinct colours; loop error "${playState.err}"; errors ${errors.length}`);

// in the middle of the match
const x0 = await page.evaluate(() => ({ x: P.x, z: P.z, t: typeof wave === "number" ? wave : 0 }));
await page.evaluate(() => window.__lose());
await waitFor(() => GLCtx.lost === true);
await sleep(200);
const mid = await probe(1000), midState = await page.evaluate(() => ({ state, hp: P.hp, x: P.x, z: P.z }));
await page.evaluate(() => { window.__dts = []; window.__restore(); });
const back2 = await waitFor(() => GLCtx.lost === false && !rd.getContext().isContextLost());
await sleep(800);
const resumed = await probe(1000), st2 = await steps(), end = await page.evaluate(() => ({ state, nan: !Number.isFinite(P.x + P.z + cam.position.y), err: loopErr, colours: window.__shot() }));
report("in-match", mid.draws === 0 && mid.frames === 0 && midState.state === "play" && back2 && resumed.draws > 20 && resumed.frames > 20 && end.state === "play" && st2.n > 10 && st2.max <= 0.034 && !end.nan && end.err === "" && end.colours > 3 && errors.length === 0,
  `during the loss ${mid.draws} draws, ${mid.frames} loop frames, still in ${midState.state}; restored ${back2}; after ${resumed.draws} draws/s, ${resumed.frames} loop frames, ${st2.n} frame steps: median ${st2.med.toFixed(3)} s, biggest ${st2.max.toFixed(3)} s (limit 0.034), picture ${end.colours} distinct colours; errors ${errors.length}`);

// back to the lobby
await page.evaluate(() => { try { quit(); } catch (e) {} });
await sleep(1500);
const fin = await page.evaluate(() => ({ state, view }));
report("lobby", fin.state === "lobby" && errors.length === 0, `after quitting the match: state ${fin.state}, view ${fin.view}; errors ${errors.length}${errors.length ? " " + JSON.stringify(errors.slice(0, 3)) : ""}`);

await g.close();
console.log(fail ? `\n${fail} check(s) failed` : "\nall checks passed");
process.exit(fail ? 1 : 0);
