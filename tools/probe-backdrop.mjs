#!/usr/bin/env node
// node tools/probe-backdrop.mjs [--only pic-boot,pic-low,drift-low] [--shots <folder>]   the lobby backdrop in a real browser (js/10g-backdrop.js BackdropPic, css/ui-v6.css #bk)
//  - pic-boot   a fresh game fetches nothing under assets/maps while the title shows; entering the lobby is what asks for the first picture
//  - pic-low    on Low, choosing a mode shows that mode's picture on #bk; only the current and the next picture are fetched; no request fails; the mode-card banner keeps no picture
//  - pic-fail   a picture that cannot be fetched leaves no layer showing (the live world shows), never another map's picture; asking again later works
//  - live-follow  Medium: for Monster Rush levels 1 to 8 and every other mode, once the debounce and the settle are done WORLD.theme is the picture's map and #bk shows no picture
//  - live-effects  Medium: after each lobby build MapFx.active() holds nothing but "liquid" (no weather, no lightning on Spire), and a match build afterwards has its effects again (quiet is off)
//  - live-cancel  Medium: 20 arrow presses inside a second give one buildWorld call, for the last level; the picture is never cleared before then
//  - live-match   Medium: starting a match after a lobby build rebuilds as a fresh match does, and Backdrop is no longer entered
//  - drift-low  the one held picture drifts: one animation over #bk, transform only, no filter anywhere; paused under body.pg-open and in a hidden tab; none under reduced motion, where a
//               change swaps with no fade; the backdrop adds no requestAnimationFrame callbacks while idle
//               then (idle drift) with the intervals scaled by Tune backdrop.idleScale = 0.05: the picture follows the tour on its own and never calls buildWorld, a page open stops it, a choice restarts it
//  - drift-live  Medium, intervals scaled the same way: after the first idle move WORLD.theme is the next stop of the tour and the selected mode is unchanged; lobbyUI() afterwards does not snap
//               it back; a page open stops the moves and closing it starts them again; a choice made mid-drift is followed and the drift goes on from there
//  - leak-20    Medium: 20 swaps through the tour, each settled, then back to the first map: geometries, textures, scene children and MapFx.active() equal the first reading, and every revisit reads as its first visit
//  - contrast   Glass deck text (every text box in #lobby, #topbar and the hint bar) against the brightest or darkest pixel behind it (glyphs hidden), 4.5:1, over all 16 maps on Low (picture, drift phase 0 and the 50 s extreme)
//               and Medium (live world), at 1440x900, 390x844 portrait and 2560x1080 ultrawide. --maps a,b  --tiers low|medium  --css "<rules>" narrow or tune it; --out <file> writes every number as json
//  - zero-draw  Low and Potato with a picture shown: no buildWorld call from the backdrop, scene unchanged, Meadow overview draw calls and triangles equal main's
//  - build-limit  node tools/probe-build-time.mjs --check (the picture-only list in build-times.json is BackdropPlan.SLOW)
//  - live-pending  Medium: a match starts while a lobby change is waiting out its debounce (A) or its world is warming up behind the picture (B): the match is the same as one with no lobby build, nothing fires after the start
// Probes that open a game at a tier call Q.set(tier) after loading: openGame({tier}) writes the save, and the save's gfx is shifted by two when the game reads it back.
// --shots <folder> (pic-low): also writes Low screenshots (1280x720 and a 390x844 phone) of a bright and a dark map there, for docs/lobby-backdrop/README.md.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { openGame, ROOT } from "./lib/browser.mjs";

const args = process.argv.slice(2), opt = n => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const only = opt("--only") ? new Set(opt("--only").split(",")) : null, shots = opt("--shots");
const want = n => !only || only.has(n);
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(12)} ${detail}`); };
const NOISE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/;
const MAPS = "/assets/maps/";
// the developer hook the driver reads (Tune.n is a plain default outside ?tune): the drift intervals run at 5% of production, so a move comes after 2.25 s, then every 3 s (2 s on Low)
const fast = p => p.evaluate(() => { const n = Tune.n; Tune.n = function (k, d, a, b, c) { return k === "backdrop.idleScale" ? 0.05 : n.call(Tune, k, d, a, b, c); }; });

// the lobby the way the other probes open it, with the mode chosen first so the backdrop's first picture is that mode's (not the default's)
async function openLobby(p, mode, level = 0) {
  await p.evaluate(({ mode, level }) => { sel = mode; lvPreview = level; try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} document.body.classList.remove("entry-open"); state = "lobby"; goLobby(); }, { mode, level });
}
const fetched = p => p.evaluate(P => [...new Set(performance.getEntriesByType("resource").map(e => e.name).filter(n => n.includes(P)).map(n => n.split("/").pop().replace(".webp", "")))].sort(), MAPS);
const topPic = p => p.evaluate(() => { const t = document.querySelector("#bk .bk-pic.top"); return t ? t.getAttribute("src").split("/").pop().replace(".webp", "") : null; });
const watchRequests = p => { const bad = []; p.on("requestfailed", r => { if (r.url().includes(MAPS)) bad.push(r.url() + " " + (r.failure() && r.failure().errorText)); }); p.on("response", r => { if (r.url().includes(MAPS) && r.status() >= 400) bad.push(r.url() + " " + r.status()); }); return bad; };

if (want("pic-boot")) {
  const g = await openGame({ tier: 1, width: 1440, height: 900 });
  try {
    const p = g.page, boot = await fetched(p);
    await p.waitForTimeout(1500);
    const idle = await fetched(p), bk = await p.evaluate(() => { const b = document.getElementById("bk"); return { on: b.classList.contains("on"), display: getComputedStyle(b).display, srcs: [...b.querySelectorAll("img")].map(i => i.getAttribute("src")) }; });
    await openLobby(p, "duel"); await p.waitForTimeout(900);
    const after = await fetched(p);
    report("pic-boot", boot.length === 0 && idle.length === 0 && bk.display === "none" && bk.srcs.every(s => s === null) && after.join() === "desert", `at boot ${JSON.stringify(boot)}, title showing ${JSON.stringify(idle)}, #bk hidden=${bk.display === "none"} with no src; after the lobby is entered ${JSON.stringify(after)}`);
    report("errors boot", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}

if (want("pic-low")) {
  const g = await openGame({ tier: 1, width: 1280, height: 720 });
  try {
    const p = g.page, bad = watchRequests(p);
    await p.evaluate(() => Q.set(3)); // Low
    await openLobby(p, "duel"); await p.waitForTimeout(900);
    const a = await topPic(p), st = await p.evaluate(() => ({ lite: document.body.classList.contains("lite"), on: document.getElementById("bk").classList.contains("on"), pic: document.getElementById("bk").classList.contains("pic"), op: +getComputedStyle(document.querySelector("#bk .bk-pic.top")).opacity, banner: [...document.querySelectorAll("#mchead .mc-pic")].map(i => getComputedStyle(i).display), bannerPic: document.getElementById("mchead").classList.contains("pic") }));
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.screenshot({ path: path.join(shots, "low-desert-1280x720.png") }); }
    await p.evaluate(() => document.querySelector('[data-a="mode"][data-v="gg"]').click()); await p.waitForTimeout(900);
    const b = await topPic(p), got = await fetched(p);
    report("pic-low", st.lite && st.on && st.pic && st.op === 1 && a === "desert" && b === "neon", `Low: Duel shows ${a}, then GG shows ${b}; #bk on=${st.on}, top layer opacity ${st.op}`);
    report("pic-low-fetch", got.join() === "desert,neon" && bad.length === 0, `fetched ${JSON.stringify(got)} (the current one and the next, nothing else), failed requests ${JSON.stringify(bad)}`);
    report("pic-low-card", st.banner.every(d => d === "none") && !st.bannerPic, `the mode-card banner draws no picture on Low (and asked for none: see the fetch list above): display ${JSON.stringify(st.banner)}, .pic ${st.bannerPic}`);
    if (shots) {
      const one = async (mode, level, file) => { await p.evaluate(({ mode, level }) => { sel = mode; lvPreview = level; lobbyUI(); }, { mode, level }); await p.waitForTimeout(900); await p.screenshot({ path: path.join(shots, file) }); };
      const forge = await p.evaluate(() => LV_ORDER.indexOf("forge"));
      await one("duel1", 0, "low-frost-1280x720.png"); await one("gg", 0, "low-neon-1280x720.png"); await one("tut", 0, "low-meadow-1280x720.png"); await one("waves", forge, "low-lv-forge-1280x720.png");
    }
    report("errors low", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
  if (shots) {
    const m = await openGame({ tier: 1, width: 390, height: 844, mobile: true });
    try {
      const p = m.page;
      await p.evaluate(() => Q.set(3));
      await openLobby(p, "duel1"); await p.waitForTimeout(900);
      for (const [mode, level, file] of [["duel1", 0, "low-frost-390x844.png"], ["gg", 0, "low-neon-390x844.png"], ["tut", 0, "low-meadow-390x844.png"], ["waves", 6, "low-lv-forge-390x844.png"]]) {
        await p.evaluate(({ mode, level }) => { sel = mode; lvPreview = level; lobbyUI(); }, { mode, level }); await p.waitForTimeout(900); await p.screenshot({ path: path.join(shots, file) });
      }
    } finally { await m.close(); }
  }
}

if (want("pic-fail")) {
  // the picture of the chosen map cannot be fetched: no layer shows (the live world does), never another map's picture; asking again once it can be fetched shows it
  const g = await openGame({ tier: 1, width: 1280, height: 720 });
  try {
    const p = g.page; let broken = true;
    await p.route("**/assets/maps/neon.webp", r => (broken ? r.fulfill({ status: 404, body: "gone" }) : r.continue()));
    await p.evaluate(() => Q.set(3));
    await openLobby(p, "duel"); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector('[data-a="mode"][data-v="gg"]').click()); await p.waitForTimeout(900);
    const st = await p.evaluate(() => ({ pic: document.getElementById("bk").classList.contains("pic"), vis: [...document.querySelectorAll("#bk .bk-pic")].filter(e => +getComputedStyle(e).opacity > 0).length, srcs: [...document.querySelectorAll("#bk .bk-pic")].map(e => e.getAttribute("src")).filter(Boolean) }));
    report("pic-fail", !st.pic && st.vis === 0 && !st.srcs.some(s => s.endsWith("neon.webp")), JSON.stringify(st));
    broken = false;
    await p.evaluate(() => { document.querySelector('[data-a="mode"][data-v="duel"]').click(); }); await p.waitForTimeout(700);
    await p.evaluate(() => { document.querySelector('[data-a="mode"][data-v="gg"]').click(); }); await p.waitForTimeout(900);
    report("pic-retry", (await topPic(p)) === "neon", `asking for the map again once it loads shows ${await topPic(p)}`);
    report("errors fail", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}

if (want("drift-low")) {
  const g = await openGame({ tier: 1, width: 1280, height: 720 });
  try {
    const p = g.page;
    await p.evaluate(() => Q.set(3));
    await openLobby(p, "duel"); await p.waitForTimeout(1000);
    // exactly one held, visible layer carries the drift: transform only, 50 s, ease-in-out, alternate, infinite; one animation over #bk; no filter on #bk or its children
    const d = await p.evaluate(() => {
      const bk = document.getElementById("bk"), held = [...bk.querySelectorAll(".bk-pic.top.hold")], c = held[0] && getComputedStyle(held[0]);
      const anims = bk.getAnimations({ subtree: true }), kf = anims[0] && anims[0].effect.getKeyframes();
      const filt = [bk, ...bk.children].map(e => getComputedStyle(e).filter + "|" + getComputedStyle(e).backdropFilter);
      return { held: held.length, name: c && c.animationName, dur: c && c.animationDuration, ease: c && c.animationTimingFunction, dir: c && c.animationDirection, iter: c && c.animationIterationCount, state: c && c.animationPlayState, n: anims.length, props: kf ? [...new Set(kf.flatMap(k => Object.keys(k)).filter(k => !["offset", "easing", "composite", "computedOffset"].includes(k)))] : null, filt, others: [...bk.querySelectorAll(".bk-pic")].filter(e => !e.classList.contains("hold")).map(e => getComputedStyle(e).animationName) };
    });
    report("drift-low", d.held === 1 && d.name === "bkdrift" && d.dur === "50s" && d.ease === "ease-in-out" && d.dir === "alternate" && d.iter === "infinite" && d.n === 1 && d.props.join() === "transform" && d.others.every(x => x === "none"), JSON.stringify({ held: d.held, name: d.name, dur: d.dur, ease: d.ease, dir: d.dir, iter: d.iter, animations: d.n, props: d.props }));
    report("drift-nofilter", d.filt.every(f => f === "none|none"), JSON.stringify(d.filt));
    // paused under a page, and in a hidden tab
    const ps = await p.evaluate(() => {
      const t = () => getComputedStyle(document.querySelector("#bk .bk-pic.top")).animationPlayState, out = { running: t() };
      document.body.classList.add("pg-open"); out.page = t(); document.body.classList.remove("pg-open"); out.back = t();
      Object.defineProperty(document, "hidden", { get: () => true, configurable: true }); document.dispatchEvent(new Event("visibilitychange"));
      out.hiddenClass = document.getElementById("bk").classList.contains("paused"); out.hidden = t();
      delete document.hidden; document.dispatchEvent(new Event("visibilitychange"));
      out.shownClass = document.getElementById("bk").classList.contains("paused"); out.shown = t();
      return out;
    });
    report("drift-paused", ps.running === "running" && ps.page === "paused" && ps.back === "running" && ps.hiddenClass && ps.hidden === "paused" && !ps.shownClass && ps.shown === "running", JSON.stringify(ps));
    // no requestAnimationFrame callback comes from the backdrop while idle (the game's own loop keeps going; only callers in 10g-backdrop.js count)
    await p.evaluate(() => { window.__bkRaf = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = function (f) { if (/10g-backdrop/.test(new Error().stack || "")) window.__bkRaf++; return raf.call(window, f); }; });
    await p.waitForTimeout(1500);
    const raf = await p.evaluate(() => window.__bkRaf);
    report("drift-raf", raf === 0, `requestAnimationFrame calls from js/10g-backdrop.js over 1.5 s idle: ${raf}`);
    // reduced motion: no animation on the layer, and a change swaps in the same step with no fade
    await p.emulateMedia({ reducedMotion: "reduce" }); await p.waitForTimeout(100);
    const r0 = await p.evaluate(() => { const t = document.querySelector("#bk .bk-pic.top"); return { name: getComputedStyle(t).animationName, anims: document.getElementById("bk").getAnimations({ subtree: true }).length }; });
    await p.evaluate(() => document.querySelector('[data-a="mode"][data-v="gg"]').click()); await p.waitForTimeout(200);
    const r1 = await p.evaluate(() => { const t = document.querySelector("#bk .bk-pic.top"), c = getComputedStyle(t), vis = [...document.querySelectorAll("#bk .bk-pic")].filter(e => +getComputedStyle(e).opacity > 0).length; return { id: t.getAttribute("src").split("/").pop(), now: t.classList.contains("now"), on: t.classList.contains("on"), op: +c.opacity, dur: c.transitionDuration, name: c.animationName, vis, anims: document.getElementById("bk").getAnimations({ subtree: true }).length }; });
    report("drift-reduced", r0.name === "none" && r0.anims === 0 && r1.id === "neon.webp" && r1.now && !r1.on && r1.op === 1 && parseFloat(r1.dur) < 0.001 && r1.name === "none" && r1.vis === 1 && r1.anims === 0, JSON.stringify({ r0, r1 }));
    await p.emulateMedia({ reducedMotion: "no-preference" });
    // Low to High while the lobby is open: the picture that was held stops drifting at once (a held picture is for Low and Potato); back to Low and the next change holds again
    const q0 = await p.evaluate(() => getComputedStyle(document.querySelector("#bk .bk-pic.top")).animationName);
    await p.evaluate(() => Q.set(1)); await p.waitForTimeout(300);
    const q1 = await p.evaluate(() => ({ hold: document.querySelectorAll("#bk .bk-pic.hold").length, anims: document.getElementById("bk").getAnimations({ subtree: true }).length, top: document.querySelector("#bk .bk-pic.top")?.getAttribute("src") }));
    await p.evaluate(() => Q.set(3)); await p.evaluate(() => document.querySelector('[data-a="mode"][data-v="party"]').click()); await p.waitForTimeout(900);
    const q2 = await p.evaluate(() => ({ hold: document.querySelectorAll("#bk .bk-pic.top.hold").length, name: getComputedStyle(document.querySelector("#bk .bk-pic.top")).animationName, top: document.querySelector("#bk .bk-pic.top")?.getAttribute("src") }));
    report("drift-quality", q0 === "bkdrift" && q1.hold === 0 && q1.anims === 0 && !!q1.top && q2.hold === 1 && q2.name === "bkdrift" && q2.top.endsWith("toxic.webp"), JSON.stringify({ q0, q1, q2 }));
    // idle drift on Low: pictures only. The clock restarts from a click, the picture then follows the tour by itself; buildWorld is never called; a page open stops it
    await fast(p);
    await p.evaluate(() => { window.__bkb = 0; const b = buildWorld; window.buildWorld = function () { window.__bkb++; return b.apply(this, arguments); }; window.__bkSeq = []; setInterval(() => { const t = document.querySelector("#bk .bk-pic.top"), id = t && t.getAttribute("src").split("/").pop().replace(".webp", ""); if (id && window.__bkSeq[window.__bkSeq.length - 1] !== id) window.__bkSeq.push(id); }, 50); });
    await p.evaluate(() => document.querySelector('[data-a="mode"][data-v="duel"]').click());
    const from = await p.evaluate(() => Backdrop.state().want);
    await p.waitForFunction(() => Backdrop.state().drifted >= 2 && window.__bkSeq.length >= 3, null, { timeout: 12000 });
    const lowA = await p.evaluate(() => ({ seq: window.__bkSeq.slice(), builds: window.__bkb, theme: WORLD.theme, sel, st: Backdrop.state() }));
    const tour = (id, n) => { const out = []; for (let i = 0; i < n; i++) { id = nextOf[id]; out.push(id); } return out; };
    const nextOf = await p.evaluate(() => Object.fromEntries(BackdropPlan.TOUR.map(i => [i, BackdropPlan.nextInTour(i)])));
    const want2 = tour(from, 2);
    report("drift-low-move", lowA.builds === 0 && lowA.theme === "meadow" && lowA.sel === "duel" && lowA.seq.slice(-3).join() === [from, ...want2].join(), JSON.stringify({ from, want2, seq: lowA.seq.slice(-4), buildWorld: lowA.builds, theme: lowA.theme, sel: lowA.sel, drifted: lowA.st.drifted }));
    await p.evaluate(() => document.body.classList.add("pg-open")); await p.waitForTimeout(400);
    const d0 = await p.evaluate(() => Backdrop.state().drifted); await p.waitForTimeout(3500);
    const d1 = await p.evaluate(() => Backdrop.state().drifted);
    await p.evaluate(() => document.body.classList.remove("pg-open")); await p.waitForFunction(n => Backdrop.state().drifted > n, d1, { timeout: 8000 });
    report("drift-low-page", d1 === d0, `a page open for 3.9 s (more than a full interval at this scale): drifted ${d0} -> ${d1}; it moves again once the page is closed`);
    report("errors drift", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}

// ---- Medium and up: the picture-masked live rebuild ----
const key = id => (id.startsWith("lv-") ? "lv_" + id.slice(3) : id);
// no picture is visible and the world in the scene is `k`, warm-up done
const settled = (p, k) => p.waitForFunction(k => { const bk = document.getElementById("bk"); return WORLD.theme === k && !Backdrop.state().warm && !bk.classList.contains("pic") && [...bk.querySelectorAll(".bk-pic")].every(e => +getComputedStyle(e).opacity === 0); }, k, { timeout: 8000 });
async function openMedium(w = 1280, h = 720) { const g = await openGame({ tier: 1, width: w, height: h }); await g.page.evaluate(() => Q.set(2)); return g; }
let walkCache = null;
async function liveWalk() {
  if (walkCache) return walkCache;
  const g = await openMedium(), out = { rows: [], err: [], bad: [], g: null };
  try {
    const p = g.page;
    await p.evaluate(() => { window.__builds = []; const b = buildWorld; window.buildWorld = function (k, s, o) { window.__builds.push(k); return b.apply(this, arguments); }; });
    await openLobby(p, "duel"); await settled(p, "desert");
    const steps = [["duel", 0]]; for (let i = 0; i < 8; i++) steps.push(["waves", i]); for (const m of ["gg", "party", "duel1", "range", "parkour", "tut"]) steps.push([m, 0]);
    for (const [mode, level] of steps) {
      const want = await p.evaluate(({ mode, level }) => { sel = mode; lvPreview = level; lobbyUI(); return mapPic(sel, lvPreview); }, { mode, level });
      let ok = true, why = "";
      try { await settled(p, key(want)); } catch (e) { ok = false; why = "never settled: " + JSON.stringify(await p.evaluate(() => ({ theme: WORLD.theme, st: Backdrop.state(), pic: document.getElementById("bk").className }))); }
      const row = await p.evaluate(() => ({ theme: WORLD.theme, fx: MapFx.active(), pic: document.getElementById("bk").classList.contains("pic"), vis: [...document.querySelectorAll("#bk .bk-pic")].filter(e => +getComputedStyle(e).opacity > 0).length, ms: Backdrop.lastBuildMs }));
      out.rows.push({ mode, level, want, ok, why, ...row });
    }
    out.builds = await p.evaluate(() => window.__builds);
    out.errors = g.errors.filter(e => !NOISE.test(e));
    // quiet is off again after a lobby build: the same build a match makes has its effects
    out.match = await p.evaluate(() => { buildWorld("lv_spire", 918273, { waves: true, level: "spire" }); const a = MapFx.active(); buildWorld("lv_forge", 918273, { waves: true, level: "forge" }); return { spire: a, forge: MapFx.active() }; });
  } finally { await g.close(); }
  return (walkCache = out);
}
if (want("live-follow")) {
  const w = await liveWalk(), bad = w.rows.filter(r => !r.ok || r.pic || r.vis);
  const ms = w.rows.map(r => r.ms).filter(Boolean);
  report("live-follow", bad.length === 0 && w.rows.length === 15, `${w.rows.length} choices (Monster Rush levels 1-8, Duel, GG, Party, 1v1, Range, Parkour, Tutorial); ${bad.length ? "FAILED " + JSON.stringify(bad) : "each ended on the picture's map with no picture showing"}; lobby buildWorld calls ${w.builds.length}, last build ms ${ms.map(m => Math.round(m)).join("/")}`);
  report("errors follow", w.errors.length === 0, JSON.stringify(w.errors.slice(0, 3)));
}
if (want("live-effects")) {
  const w = await liveWalk(), bad = w.rows.filter(r => r.fx.some(f => f !== "liquid")), liquid = w.rows.filter(r => /^lv_(forge|swamp)$/.test(r.theme)).map(r => r.theme + ":" + r.fx.join("+"));
  const spire = w.rows.find(r => r.theme === "lv_spire");
  report("live-effects", bad.length === 0 && !!spire && !spire.fx.includes("lightning") && !spire.fx.includes("rain") && liquid.length === 2 && liquid.every(l => l.endsWith(":liquid")), `lobby builds with effects other than liquid: ${JSON.stringify(bad.map(r => r.theme + ":" + r.fx.join("+")))}; Forge and Swamp keep ${liquid.join(" ")}; Spire has ${JSON.stringify(spire && spire.fx)}`);
  report("live-quiet-off", w.match.spire.includes("lightning") && w.match.spire.includes("rain") && w.match.forge.includes("embers"), `a build after the lobby builds is not quiet: Spire ${JSON.stringify(w.match.spire)}, Forge ${JSON.stringify(w.match.forge)}`);
}
if (want("live-cancel")) {
  const g = await openMedium();
  try {
    const p = g.page;
    await openLobby(p, "waves", 0); await settled(p, "lv_hollow");
    await p.evaluate(() => { window.__builds = []; const b = buildWorld; window.buildWorld = function (k) { window.__builds.push(k); return b.apply(this, arguments); }; window.__pics = []; });
    // 20 presses of the arrow in a second: the picture follows every one at once, one build comes for the last choice
    for (let i = 0; i < 20; i++) { await p.evaluate(() => document.querySelector('[data-a="lvnext"]').click()); await p.waitForTimeout(45); }
    const last = await p.evaluate(() => ({ lv: LV_ORDER[lvPreview], top: document.querySelector("#bk .bk-pic.top")?.getAttribute("src"), pic: document.getElementById("bk").classList.contains("pic"), builds: window.__builds.length }));
    await settled(p, "lv_" + last.lv);
    const done = await p.evaluate(() => ({ builds: window.__builds, theme: WORLD.theme }));
    report("live-cancel", done.builds.length === 1 && done.builds[0] === "lv_" + last.lv && last.pic && last.builds === 0 && !!last.top && last.top.endsWith("lv-" + last.lv + ".webp"), `20 arrow presses (1 s): ${last.builds} builds during the presses, then ${JSON.stringify(done.builds)}; the picture on screen at the last press ${last.top}; world ${done.theme}`);
    report("errors cancel", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}
if (want("live-match")) {
  const g = await openMedium();
  try {
    const p = g.page, play = async lvl => { await p.evaluate(lvl => { sel = "waves"; lvPreview = lvl; lobbyUI(); }, lvl); await settled(p, lvl ? "lv_" + (await p.evaluate(() => LV_ORDER[lvPreview])) : "lv_hollow"); };
    // a fresh match: the lobby waits on level 1, the match starts at once
    await openLobby(p, "waves", 0); await play(0);
    const fresh = await p.evaluate(async () => { startGame("waves"); await new Promise(r => setTimeout(r, 1500)); return { theme: WORLD.theme, fx: MapFx.active().sort(), state, entered: Backdrop.state().entered }; });
    // the same match after the lobby has rebuilt Spire behind the picture
    const g2 = await openMedium();
    try {
      const q = g2.page, si = await q.evaluate(() => LV_ORDER.indexOf("spire")); await openLobby(q, "waves", si); await settled(q, "lv_spire");
      const lob = await q.evaluate(() => ({ fx: MapFx.active(), lastBuildMs: Backdrop.lastBuildMs }));
      const after = await q.evaluate(async () => { startGame("waves"); await new Promise(r => setTimeout(r, 1500)); return { theme: WORLD.theme, fx: MapFx.active().sort(), state, entered: Backdrop.state().entered, bk: document.getElementById("bk").classList.contains("on") }; });
      report("live-match", after.theme === fresh.theme && JSON.stringify(after.fx) === JSON.stringify(fresh.fx) && !after.entered && !fresh.entered && !after.bk && after.state === fresh.state, `lobby on Spire had ${JSON.stringify(lob.fx)}; the match then built ${after.theme} with ${JSON.stringify(after.fx)} (a fresh match: ${fresh.theme} ${JSON.stringify(fresh.fx)}); state ${after.state}, Backdrop entered ${after.entered}, #bk on ${after.bk}`);
      report("errors match", !g.errors.concat(g2.errors).some(e => !NOISE.test(e)), JSON.stringify(g.errors.concat(g2.errors).slice(0, 3)));
    } finally { await g2.close(); }
  } finally { await g.close(); }
}
if (want("drift-live")) {
  const g = await openMedium();
  try {
    const p = g.page; await fast(p);
    await p.evaluate(() => { window.__builds = []; const b = buildWorld; window.buildWorld = function (k) { window.__builds.push(k); return b.apply(this, arguments); }; });
    await openLobby(p, "duel"); // Duel is Desert
    const nextOf = await p.evaluate(() => Object.fromEntries(BackdropPlan.TOUR.map(i => [i, BackdropPlan.nextInTour(i)])));
    const k1 = key(nextOf.desert), k2 = key(nextOf[nextOf.desert]);
    await settled(p, k1);
    const a = await p.evaluate(() => ({ theme: WORLD.theme, sel, st: Backdrop.state(), builds: window.__builds.slice() }));
    report("drift-live", a.theme === k1 && a.sel === "duel" && a.st.sel === "desert" && a.st.want === nextOf.desert && a.st.drifted >= 1 && a.builds.includes("desert") && a.builds[a.builds.length - 1] === k1, `Duel (desert) drifted to ${a.theme} on its own; the selected mode is still ${a.sel} (backdrop selection ${a.st.sel}); builds ${JSON.stringify(a.builds)}`);
    // something unrelated re-runs lobbyUI(): the backdrop does not snap back to the selection (the next move may come, but never a build of Desert)
    const n0 = (await p.evaluate(() => window.__builds.length));
    await p.evaluate(() => lobbyUI()); await p.waitForTimeout(250);
    const b = await p.evaluate(() => ({ want: Backdrop.state().want, builds: window.__builds.slice() }));
    report("drift-nosnap", b.want === nextOf.desert && b.builds.length === n0, `after lobbyUI(): backdrop wants ${b.want} (the selection is desert), builds ${JSON.stringify(b.builds)}`);
    // the second move continues the tour
    await settled(p, k2);
    // a page open stops the moves; closing it starts them again
    await p.evaluate(() => document.body.classList.add("pg-open")); await p.waitForTimeout(400);
    const d0 = await p.evaluate(() => Backdrop.state().drifted); await p.waitForTimeout(3500);
    const d1 = await p.evaluate(() => Backdrop.state().drifted);
    await p.evaluate(() => document.body.classList.remove("pg-open")); await p.waitForFunction(n => Backdrop.state().drifted > n, d1, { timeout: 8000 });
    report("drift-live-page", d1 === d0, `a page open for 3.9 s: drifted ${d0} -> ${d1}; moves again after it closes`);
    // a choice made mid-drift is followed (picture, then world), and the drift goes on from the new choice
    await p.evaluate(() => { document.querySelector('[data-a="mode"][data-v="gg"]').click(); }); // GG is Neon
    await settled(p, "neon");
    const e = await p.evaluate(() => ({ sel, st: Backdrop.state() }));
    report("drift-choice", e.sel === "gg" && e.st.sel === "neon", `choosing GG mid-drift: the world follows to neon, selected mode ${e.sel}`);
    await p.waitForFunction(n => Backdrop.state().drifted > n, (await p.evaluate(() => Backdrop.state().drifted)), { timeout: 8000 });
    await settled(p, key(nextOf.neon));
    report("drift-continue", (await p.evaluate(() => WORLD.theme)) === key(nextOf.neon), `then the drift moves on from Neon to ${nextOf.neon}`);
    report("errors drift-live", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}
// ---- Task 6: budgets, readability, leaks, a match starting while a lobby change is pending ----
const outFile = opt("--out"), results = {};
const lumOf = (r, g, b) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };

if (want("leak-20")) {
  // 20 swaps through the tour on Medium, each one settled (picture up, world built, warm-up done, picture gone). Back on the first map, geometries, textures, scene children and
  // MapFx.active() equal the first reading (the method of rebuild-leak in tools/probe-maps.mjs; rd.info.memory is where geometries and textures come from), and every later visit
  // of a map reads as its first visit did.
  const g = await openMedium();
  try {
    const p = g.page;
    await openLobby(p, "tut"); await settled(p, "meadow"); await p.waitForTimeout(300);
    const read = () => p.evaluate(() => ({ geometries: rd.info.memory.geometries, textures: rd.info.memory.textures, children: sc.children.length, fx: MapFx.active().length, programs: rd.info.programs ? rd.info.programs.length : 0 }));
    const first = await read(), tour = await p.evaluate(() => BackdropPlan.TOUR.slice());
    const seq = []; for (let i = 1; i <= 20; i++) seq.push(tour[i % tour.length]);
    seq.push(tour[0]);
    const seen = { [tour[0]]: first }, rows = [{ id: tour[0], ...first }], drift = [];
    for (const id of seq) {
      await p.evaluate(id => Backdrop.want(id), id); await settled(p, key(id)); await p.waitForTimeout(150);
      const r = await read(); rows.push({ id, ...r });
      if (seen[id]) { for (const k of ["geometries", "textures", "children", "fx"]) if (seen[id][k] !== r[k]) drift.push(`${id} ${k}: ${seen[id][k]} then ${r[k]}`); } else seen[id] = r;
    }
    const last = rows[rows.length - 1], diff = ["geometries", "textures", "children", "fx"].filter(k => first[k] !== last[k]).map(k => `${k}: ${first[k]} then ${last[k]}`);
    const maxG = Math.max(...rows.map(r => r.geometries)), maxT = Math.max(...rows.map(r => r.textures)), minG = Math.min(...rows.map(r => r.geometries)), minT = Math.min(...rows.map(r => r.textures));
    results["leak-20"] = { first, last: { geometries: last.geometries, textures: last.textures, children: last.children, fx: last.fx }, swaps: seq.length, maxGeometries: maxG, maxTextures: maxT, minGeometries: minG, minTextures: minT, rows };
    report("leak-20", diff.length === 0 && drift.length === 0 && seq.length === 21, `${seq.length - 1} swaps through the tour and back to ${tour[0]}: first ${JSON.stringify({ g: first.geometries, t: first.textures, c: first.children, fx: first.fx })}, last ${JSON.stringify({ g: last.geometries, t: last.textures, c: last.children, fx: last.fx })}; ${diff.length ? "DIFFERENT " + diff.join(", ") : "equal"}; revisits ${drift.length ? "DRIFTED " + drift.join(", ") : "all read as their first visit"}; over the run geometries ${minG}..${maxG}, textures ${minT}..${maxT}`);
    report("errors leak", !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}

// the text behind which every contrast number is read: hide the glyphs (the fill, not the colour, so currentColor borders stay), take the screenshot, read the pixels behind every
// visible text box in #lobby, #topbar and the hint bar .kh, and compare the ink with each of them. Worst pixel per box, worst box per view. The accent dot of a chip is not text.
async function contrastView(p) {
  const found = await p.evaluate(() => {
    const out = [], masked = [], covered = [], clip = e => { const c = getComputedStyle(e); return c.overflow !== "visible" || c.overflowX !== "visible" || c.overflowY !== "visible"; };
    for (const root of document.querySelectorAll("#lobby,#topbar,.kh")) {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
      while ((n = tw.nextNode())) {
        if (!n.nodeValue.trim()) continue;
        const el = n.parentElement; if (!el || /^(SCRIPT|STYLE)$/.test(el.tagName) || el.closest(".sr")) continue; // .sr is the screen-reader-only text: a 1px clip, never seen
        let op = 1, hidden = false, fades = [];
        for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === "none" || c.visibility === "hidden") { hidden = true; break; } op *= +c.opacity; if ((c.webkitMaskImage || c.maskImage || "none") !== "none") { const nv = e.closest(".tb-nav"), f = e.getBoundingClientRect(); fades.push({ left: nv && !nv.classList.contains("fade-l") ? -1e9 : f.left, right: nv && !nv.classList.contains("fade-r") ? 1e9 : f.right }); } }
        if (hidden || op < .05) continue;
        const cs = getComputedStyle(el), m = (cs.webkitTextFillColor || cs.color).match(/[\d.]+/g).map(Number), a = (m.length > 3 ? m[3] : 1) * op;
        if (a < .05) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const r of rg.getClientRects()) {
          let x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
          for (let e = el; e && e !== document.body; e = e.parentElement) if (clip(e)) { const b = e.getBoundingClientRect(); x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom); }
          if (x1 - x0 < 3 || y1 - y0 < 3 || (x1 - x0) * (y1 - y0) < .3 * r.width * r.height) continue;
          // the tab strip fades out over its first and last 52 px on purpose (#topbar .fade-l / .fade-r): a label in that zone is a scroll hint, it is read after the strip scrolls; the rest of the strip is measured
          if (fades.some(f => x0 < f.left + 52 || x1 > f.right - 52)) { masked.push(n.nodeValue.trim().slice(0, 20)); continue; }
          // something else is on top of it (the sticky action bar of a phone covers the end of the page): not visible text
          const top = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
          if (top && !(el.contains(top) || top.contains(el))) { covered.push(n.nodeValue.trim().slice(0, 20) + " under " + (top.id ? "#" + top.id : "") + (typeof top.className === "string" ? "." + top.className.split(/\s+/)[0] : "")); continue; }
          out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, ink: [m[0], m[1], m[2], a], txt: n.nodeValue.trim().slice(0, 28), at: (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.split(/\s+/)[0] : "") || el.tagName });
        }
      }
    }
    const st = document.createElement("style"); st.id = "cv-hide"; st.textContent = "#lobby,#lobby *,#topbar,#topbar *,.kh,.kh *{-webkit-text-fill-color:transparent!important;text-shadow:none!important}"; document.head.appendChild(st);
    return { out, masked, covered };
  });
  const masked = found.masked, covered = found.covered, boxes = found.out; let shot; try { await p.waitForTimeout(60); shot = await p.screenshot(); } finally { await p.evaluate(() => document.getElementById("cv-hide")?.remove()); }
  return p.evaluate(async ({ b64, boxes }) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
    const k = bmp.width / innerWidth, f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, L = (r, g, b) => .2126 * f(r) + .7152 * f(g) + .0722 * f(b);
    let worst = { r: 99 };
    for (const b of boxes) {
      const px = Math.floor(b.x * k), py = Math.floor(b.y * k), pw = Math.max(1, Math.ceil(b.w * k)), ph = Math.max(1, Math.ceil(b.h * k)), d = x.getImageData(px, py, Math.min(pw, c.width - px), Math.min(ph, c.height - py)).data, [ir, ig, ib, a] = b.ink;
      for (let i = 0; i < d.length; i += 4) {
        const l = L(d[i], d[i + 1], d[i + 2]), t = L(ir * a + d[i] * (1 - a), ig * a + d[i + 1] * (1 - a), ib * a + d[i + 2] * (1 - a)), r = (Math.max(l, t) + .05) / (Math.min(l, t) + .05);
        if (r < worst.r) worst = { r, txt: b.txt, at: b.at, px: [d[i], d[i + 1], d[i + 2]], ink: b.ink.map(v => +v.toFixed(2)) };
      }
    }
    return { ...worst, boxes: boxes.length };
  }, { b64: shot.toString("base64"), boxes }).then(r => ({ ...r, masked, covered }));
}
if (want("contrast")) {
  // all 16 maps x [Low picture at both ends of the drift (phase 0 and the 50 s extreme), Medium live world] x [1440x900, 390x844 portrait, 2560x1080 ultrawide]. Gate: 4.5:1.
  const VIEWS = [["1440x900", 1440, 900, false], ["390x844", 390, 844, true], ["2560x1080", 2560, 1080, false]];
  const ids = []; { const g0 = await openGame({ tier: 1 }); try { ids.push(...await g0.page.evaluate(() => BackdropPlan.TOUR.slice())); } finally { await g0.close(); } }
  // tuning aids: --maps a,b (only those ids), --tiers medium, --css "<rules>" (extra css put on the page, to try a scrim without editing the file)
  if (opt("--maps")) { const keep = new Set(opt("--maps").split(",")); for (let i = ids.length - 1; i >= 0; i--) if (!keep.has(ids[i])) ids.splice(i, 1); }
  const onlyTiers = opt("--tiers") ? opt("--tiers").split(",") : ["low", "medium"], extraCss = opt("--css");
  const table = Object.fromEntries(ids.map(i => [i, {}])), errs = [], shifts = [];
  for (const [name, w, h, mobile] of VIEWS) {
    for (const tier of onlyTiers) {
      const g = await openGame({ tier: 1, width: w, height: h, mobile });
      try {
        const p = g.page; await p.evaluate(t => Q.set(t), tier === "low" ? 3 : 2);
        if (extraCss) await p.evaluate(c => { const st = document.createElement("style"); st.textContent = c; document.head.appendChild(st); }, extraCss);
        await openLobby(p, "duel"); await p.waitForTimeout(1200);
        for (const id of ids) {
          await p.evaluate(id => Backdrop.want(id), id);
          if (tier === "medium") { await settled(p, key(id)); await p.waitForTimeout(250); } else await p.waitForTimeout(1000);
          if (tier === "low") {
            const held = await p.evaluate(() => !!document.querySelector("#bk .bk-pic.top.hold"));
            for (const [ph, t] of [["p0", 0], ["p50", 50000]]) {
              const tf = await p.evaluate(t => { const a = document.getElementById("bk").getAnimations({ subtree: true })[0]; if (!a) return null; a.pause(); a.currentTime = t; return getComputedStyle(document.querySelector("#bk .bk-pic.top")).transform; }, t);
              if (held && ph === "p50") { const m = (tf || "").match(/-?[\d.]+/g); shifts.push({ view: name, id, scale: m ? +m[0] : null, dx: m ? +(Math.abs(+m[4]) / w * 100).toFixed(2) : null, dy: m ? +(Math.abs(+m[5]) / h * 100).toFixed(2) : null }); }
              const r = await contrastView(p); table[id][`low ${name} ${ph}`] = { ...r, held };
            }
          } else { const r = await contrastView(p); table[id][`medium ${name}`] = r; }
        }
        errs.push(...g.errors.filter(e => !NOISE.test(e)));
      } finally { await g.close(); }
    }
  }
  const coveredSeen = [...new Set(Object.values(table).flatMap(r => Object.values(r).flatMap(c => c.covered || [])))];
  const maskedSeen = [...new Set(Object.values(table).flatMap(r => Object.values(r).flatMap(c => c.masked || [])))];
  const cols = [...new Set(Object.values(table).flatMap(r => Object.keys(r)))].filter(c => c !== "worst");
  let min = { r: 99 }; const lines = [];
  for (const id of ids) {
    let wc = { r: 99 }, wk = "";
    for (const k of cols) { const c = table[id][k]; if (c && c.r < wc.r) { wc = c; wk = k; } }
    table[id].worst = { ...wc, view: wk }; if (wc.r < min.r) min = { ...wc, id, view: wk };
    lines.push(`${id.padEnd(11)} worst ${wc.r.toFixed(2)} (${wk}; "${wc.txt}" at ${wc.at})  ` + cols.map(k => (table[id][k] ? table[id][k].r.toFixed(2) : "-")).join(" "));
  }
  console.log("columns: " + cols.join(" | ")); for (const l of lines) console.log("  " + l);
  const sh = shifts.filter(s => s.scale); const maxS = Math.max(...sh.map(s => s.scale)), maxD = Math.max(...sh.map(s => Math.max(s.dx, s.dy)));
  console.log(`left out: fades out on purpose at the edge of the tab strip ${JSON.stringify(maskedSeen)}; covered by another element ${JSON.stringify(coveredSeen)}`);
  results.contrast = { maskedSeen, coveredSeen, cols, table, min, shifts: { n: sh.length, maxScale: maxS, maxShiftPct: maxD } };
  report("contrast", min.r >= 4.5, `${ids.length} maps x ${cols.length} views: lowest ${min.r.toFixed(2)}:1 (${min.id}, ${min.view}, "${min.txt}" at ${min.at}); the Low views are measured at drift phase 0 and at 50 s (scale ${maxS}, shift at most ${maxD}% of the screen over ${sh.length} held views)`);
  if (onlyTiers.includes("low")) report("drift-extreme", sh.length >= 40 && maxS > 1.059 && maxS <= 1.0601 && maxD > 1.4 && maxD <= 2.01, `the 50 s extreme of the drift was reached: scale ${maxS}, on-screen shift at most ${maxD}% (limit 2%)`);
  report("errors contrast", errs.length === 0, JSON.stringify(errs.slice(0, 3)));
}

if (want("zero-draw")) {
  // Low and Potato with a picture shown: the backdrop built nothing (no buildWorld call after the lobby's own, scene children unchanged) and the world draws what the baseline says it draws
  // (tools/perf-baseline.json "<tier> meadow overview", the camera of tools/perf.mjs on the Meadow world of seed 777; same call as npm run perf makes)
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "perf-baseline.json"), "utf8")).data;
  const { renderView } = await import("./lib/scene.mjs");
  // what main (a485b6f, no backdrop code) draws for the same view, measured with this same renderView call on a build of that commit: a reference for a main-equivalence check only.
  // The draw-call and triangle half renders through renderView, which calls Backdrop.leave() and rebuilds Meadow itself, so it says that Meadow still draws what main drew (within 1% and 1 call; a Meadow change that moves
  // triangles by more than 1% fails it and needs MAIN updated). It is not evidence about the backdrop. The real zero-draw evidence is no buildWorld call from Backdrop and an unchanged scene (children, geometries, textures).
  // tools/perf-baseline.json is shown for information only (it is 150 and 124 triangles older than main).
  const MAIN = { low: { calls: 17, tris: 38864 }, potato: { calls: 17, tris: 35099 } };
  for (const [name, tier] of [["low", 3], ["potato", 4]]) {
    const g = await openGame({ tier: 1, width: 1280, height: 720 });
    try {
      const p = g.page; await p.evaluate(t => Q.set(t), tier);
      await openLobby(p, "duel"); await p.waitForTimeout(900);
      await p.evaluate(() => { window.__b = 0; const b = buildWorld; window.buildWorld = function () { window.__b++; return b.apply(this, arguments); }; });
      const before = await p.evaluate(() => ({ children: sc.children.length, theme: WORLD.theme, geometries: rd.info.memory.geometries, textures: rd.info.memory.textures }));
      const tour = await p.evaluate(() => BackdropPlan.TOUR.slice(1, 7));
      const shownPics = [];
      for (const id of tour) { await p.evaluate(id => Backdrop.want(id), id); await p.waitForTimeout(800); shownPics.push(await topPic(p)); }
      const shown = await p.evaluate(() => ({ pic: document.getElementById("bk").classList.contains("pic"), hold: document.querySelectorAll("#bk .bk-pic.hold").length, builds: window.__b, children: sc.children.length, theme: WORLD.theme, geometries: rd.info.memory.geometries, textures: rd.info.memory.textures }));
      const r = await renderView(p, { map: "meadow", view: "overview", tier, png: false, reps: 1 }), b = base[`${name} meadow overview`];
      const same = shown.pic && shown.hold === 1 && shown.builds === 0 && shown.children === before.children && shown.theme === before.theme && shown.geometries === before.geometries && shown.textures === before.textures;
      report("zero-draw " + name, same && Math.abs(r.calls - MAIN[name].calls) <= 1 && Math.abs(r.tris - MAIN[name].tris) <= MAIN[name].tris * .01, `picture shown after ${tour.length} changes (${shownPics.join(", ")}): Backdrop made ${shown.builds} buildWorld calls, scene children ${before.children} -> ${shown.children}, geometries ${before.geometries} -> ${shown.geometries}, textures ${before.textures} -> ${shown.textures}, world ${shown.theme}; Meadow overview ${r.calls} draw calls and ${r.tris} triangles against main ${MAIN[name].calls} and ${MAIN[name].tris} (perf-baseline.json: ${b.calls} and ${b.tris})`);
      results["zero-draw " + name] = { calls: r.calls, tris: r.tris, baseCalls: b.calls, baseTris: b.tris, builds: shown.builds };
      report("errors zero " + name, !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
    } finally { await g.close(); }
  }
}

if (want("build-limit")) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "tools", "probe-build-time.mjs"), "--check"], { encoding: "utf8" });
  report("build-limit", r.status === 0, (r.stdout + r.stderr).trim().split("\n").slice(-2).join(" | "));
}

if (want("live-pending")) {
  // a match starts while a lobby change is waiting out its debounce (A) or while a lobby build is warming up behind the picture (B): nothing from the lobby is left in the match
  // (same world and effects as a match started with no lobby build at all, no lobby build after the start, the layer is hidden, quiet is off: the match's Hollow has its fireflies, which the lobby build leaves out; a match plays level 1 whatever the lobby previews)
  const spire = async p => p.evaluate(() => LV_ORDER.indexOf("spire"));
  const play = p => p.evaluate(async () => { window.__after = []; const b = buildWorld; window.buildWorld = function (k) { window.__after.push(k); return b.apply(this, arguments); }; startGame("waves"); await new Promise(r => setTimeout(r, 3000)); return { theme: WORLD.theme, fx: MapFx.active().slice().sort(), builds: window.__after.slice(), state, entered: Backdrop.state().entered, on: document.getElementById("bk").classList.contains("on"), pic: document.getElementById("bk").classList.contains("pic"), vis: [...document.querySelectorAll("#bk .bk-pic")].filter(e => +getComputedStyle(e).opacity > 0).length, warm: Backdrop.state().warm }; });
  const ref = await openMedium();
  let want0;
  try { const p = ref.page, si = await spire(p); await p.evaluate(si => { sel = "waves"; lvPreview = si; }, si); want0 = await play(p); } finally { await ref.close(); }
  for (const [name, hold] of [["A debounce pending", false], ["B warm-up pending", true]]) {
    const g = await openMedium();
    try {
      const p = g.page, si = await spire(p);
      await openLobby(p, "waves", 0); await settled(p, "lv_hollow");
      if (hold) await p.evaluate(() => { const tn = Tune.n; Tune.n = function (k, d, a, b, c) { return k === "warm.maxMs" ? 5000 : tn.call(Tune, k, d, a, b, c); }; rd.compileAsync = () => new Promise(r => setTimeout(r, 2500)); });
      await p.evaluate(si => { sel = "waves"; lvPreview = si; lobbyUI(); }, si);
      if (hold) await p.waitForFunction(() => Backdrop.state().warm, null, { timeout: 8000 }); else await p.waitForTimeout(150);
      const pending = await p.evaluate(() => ({ warm: Backdrop.state().warm, want: Backdrop.state().want, theme: WORLD.theme }));
      const m = await play(p);
      report("live-pending " + name[0], pending.want === "lv-spire" && pending.warm === hold && (!hold || pending.theme === "lv_spire") && m.theme === want0.theme && JSON.stringify(m.fx) === JSON.stringify(want0.fx) && JSON.stringify(m.builds) === JSON.stringify(want0.builds) && m.fx.includes("fireflies") && !m.entered && !m.on && !m.pic && m.vis === 0 && !m.warm && m.state === want0.state, `${name}: before the start ${JSON.stringify(pending)}; match theme ${m.theme}, effects ${JSON.stringify(m.fx)}, builds after the start ${JSON.stringify(m.builds)} (a match with no lobby build: ${JSON.stringify(want0.theme)}, ${JSON.stringify(want0.fx)}, ${JSON.stringify(want0.builds)}); Backdrop entered ${m.entered}, layer on ${m.on}, picture ${m.pic}, visible layers ${m.vis}, warm ${m.warm}`);
      report("errors pending " + name[0], !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.slice(0, 3)));
    } finally { await g.close(); }
  }
}
if (outFile) fs.writeFileSync(outFile, JSON.stringify(results, null, 1));

console.log(fail ? `\n${fail} check(s) failed` : "\nall checks passed");
process.exit(fail ? 1 : 0);
