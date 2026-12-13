#!/usr/bin/env node
// node tools/probe-lobby-pause.mjs   the lobby behind an open page (shop, loadout, settings...): when is the world drawn, and does drawing resume cleanly?
//  class      body.pg-open is on while a page shows and off when the lobby, a match or anything else is up
//  real       with the page's real style (a thin dark gradient and a blurred glass sheet: the world shows through) the world is still drawn, at half the lobby's reduced rate (about 450 of 600 loop
//             frames skipped over 10 s at High, against 300 of 600 with no page open)
//  opaque     with the page forced opaque (a test style, not shipped) nothing is drawn at all while it is open; closing it draws again within a moment
//  resume     after closing it, no frame step the world sees is longer than two 60 Hz frames (0.034 s; the loop clamps a step to 0.05, so a stale last-frame time would show) and the game clock kept
//             pace with real time (no catch-up jump from the skipped frames)
//  reopen     a page that is see-through again draws again (the opaque check is made on every opening)
import { openGame, sleep } from "./lib/browser.mjs";

const g = await openGame({ tier: 1 });
const { page, errors } = g;
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(7)} ${detail}`); };
const WINDOW = 4000;

await page.evaluate(() => {
  window.__w = 0; window.__dts = [];
  const w = worldFrame; worldFrame = function (dt) { window.__w++; if (window.__dts.length < 5000) window.__dts.push(dt); return w.apply(this, arguments); };
  try { Title.end(); } catch (e) {}
  state = "lobby"; show("lobby"); Q.pick(1);
});
await sleep(1200);
const open = () => page.evaluate(() => { openPage("settings"); });
const close = () => page.evaluate(() => { goLobby(); });
const count = ms => page.evaluate(async ms => { const w0 = window.__w, f0 = fr; await new Promise(r => setTimeout(r, ms)); return { iterations: fr - f0, drew: window.__w - w0, skipped: fr - f0 - (window.__w - w0) }; }, ms);
const flags = () => page.evaluate(() => ({ open: document.body.classList.contains("pg-open"), view }));

// class
const c0 = await flags();
await open(); const c1 = await flags();
await close(); const c2 = await flags();
await open(); await page.evaluate(() => show("lobby")); const c3 = await flags();
await open(); await page.evaluate(() => { state = "lobby"; startGame0("waves"); }); await sleep(600); const c4 = await flags();
await page.evaluate(() => { quit(); }); await sleep(800);
report("class", !c0.open && c1.open && c1.view === "pg" && !c2.open && !c3.open && !c4.open, `lobby ${c0.open}, page open ${c1.open} (view ${c1.view}), goLobby ${c2.open}, show(lobby) ${c3.open}, match started ${c4.open}`);

// real style
await page.evaluate(() => { state = "lobby"; show("lobby"); });
await sleep(500);
const lobby = await count(WINDOW);
await open(); await sleep(800);
const real = await count(WINDOW);
const bg = await page.evaluate(() => { const c = getComputedStyle(document.getElementById("pg")); return `${c.backgroundColor} over ${c.backgroundImage.slice(0, 40)}...`; });
const per600 = c => Math.round(c.skipped * 600 / c.iterations);
report("real", real.drew > 0 && Math.abs(real.drew * 2 - lobby.drew) <= lobby.drew * 0.15 + 2, `no page: ${lobby.drew} drawn, ${lobby.skipped} skipped of ${lobby.iterations} in ${WINDOW / 1000} s (${per600(lobby)}/600); page open: ${real.drew} drawn, ${real.skipped} skipped of ${real.iterations} (${per600(real)}/600), about half the drawing (page background ${bg})`);
await close();

// opaque
await page.addStyleTag({ content: "#pg{background:#122e29!important}", });
await open(); await sleep(800);
const opaque = await count(WINDOW);
await page.evaluate(() => { window.__dts = []; window.__c0 = clock; window.__t0 = performance.now(); });
await close();
await sleep(1500);
const res = await page.evaluate(() => { const d = window.__dts.slice().sort((a, b) => a - b); return { n: d.length, maxDt: d[d.length - 1] || 0, medDt: d[d.length >> 1] || 0, clock: clock - window.__c0, wall: (performance.now() - window.__t0) / 1000, err: loopErr, view }; });
const drawing = await count(1500);
report("opaque", opaque.drew === 0 && opaque.skipped === opaque.iterations && opaque.iterations > 0 && drawing.drew > 0, `page open and opaque: ${opaque.drew} drawn, ${opaque.skipped} skipped of ${opaque.iterations} in ${WINDOW / 1000} s; after closing ${drawing.drew} drawn in 1.5 s`);
report("resume", res.n > 10 && res.maxDt <= 0.034 && Math.abs(res.clock - res.wall) < 0.4 && res.err === "" && res.view === "lobby", `${res.n} frames after closing: median step ${res.medDt.toFixed(3)} s, biggest ${res.maxDt.toFixed(3)} s (limit 0.034); clock moved ${res.clock.toFixed(2)} s while the wall clock moved ${res.wall.toFixed(2)} s; loop error "${res.err}"; view ${res.view}`);

// reopen see-through
await page.evaluate(() => { for (const s of document.querySelectorAll("style")) if (/#pg\{background:#122e29/.test(s.textContent)) s.remove(); });
await open(); await sleep(800);
const again = await count(2000);
report("reopen", again.drew > 0 && errors.length === 0, `page open and see-through again: ${again.drew} drawn, ${again.skipped} skipped of ${again.iterations} in 2 s; errors ${errors.length}${errors.length ? " " + JSON.stringify(errors.slice(0, 3)) : ""}`);

await g.close();
console.log(fail ? `\n${fail} check(s) failed` : "\nall checks passed");
process.exit(fail ? 1 : 0);
