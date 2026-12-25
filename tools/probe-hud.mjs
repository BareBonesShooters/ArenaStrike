#!/usr/bin/env node
// node tools/probe-hud.mjs [--modes=default,motion,lite,potato,phone,fixes]
// The in-match HUD in a real browser (UI Phase B, Task 7), 1440x900:
//  cost:    no element of #hud, #bossbar, .dn or #stb has a computed backdrop-filter or filter (the scope reticle and the death card are their own surfaces);
//           every animation that runs during a scripted 10 s fight uses only transform and opacity; the node count of #hud after the fight is within +10 of idle;
//           no DOM write repeats an unchanged value over 3 s idle (MutationObserver: attribute, text and child writes that leave the same value)
//  contract: every old HUD id is present; the crosshair anchor stays at the centre
//  layout:  health top left, radar 168 px bottom left, ammo bottom right, wave readout top centre, kill feed under the leaderboard, nothing overlaps (pairwise rects)
//           in waves with a boss, duel, gun game and parkour
//  contrast: every HUD text holds 4.5:1 (large 3:1) against the 90th-percentile pixel behind it, taken with the HUD's own scrims, chips and halos but the text itself
//           hidden, on a bright map (Frozen Pass) and a dark one (Forge)
//  feedback: the hit marker, a damage number, the kill confirm, the direction arc each appear on a scripted hit and are gone within 1.2 s; the streak chip appears at three
//  phone (Task 8, mode "phone"; 844x390 touch, then the notch, then rotated to 390x844): every tappable control (#tc buttons, #rgun buttons, the emote list) is 44 px or more; nothing
//           in the HUD or the controls sits in the 44 px side insets of the notch scene; the radar is 118 px and clear of the stick (#tj, the zone #tz) and of every button; kill feed, wave readout,
//           boss bar, boosts, ammo and streak overlap no control and each other; health, wave and kills sit on one line without clipping; ammo numerals 40 px; no sideways scroll; no
//           backdrop-filter or filter in the HUD or the controls; rotating keeps every HUD id visible or intentionally hidden (kill feed and XP label in portrait)
//  motion:  reduced motion leaves no running animation except the step-timed hold-and-hide (hud-fade); Low and Potato run no pulse or pop; Ultra runs the low-health pulse
//  fixes:   regressions that shipped once: the keycap class .kb must not style <html> or #ps (body filled the window no more, so a screen shake greyed the screen); no screen-wide
//           shade in #hud::before/::after; the Corrupted Arena overlay stays under the HUD and the touch controls; every range and touch button is the top element at its own
//           centre; the portrait Loadout does not swipe sideways
import { openGame } from "./lib/browser.mjs";

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1];
const MODES = (arg("modes") || "default,motion,lite,potato,phone,fixes").split(",");
let fail = 0, total = 0;
const ck = (name, ok, detail = "") => { total++; if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(64)} ${ok && detail.length > 150 ? detail.slice(0, 150) + "..." : detail}`); };
const OLD_IDS = "hpw hp hpn coins boosts xpbar xpfill xptxt topc top sub kc kcn kct kcs lbd kfeed rgun ammo gn am amx msg respawn dth regen tut dmg hdir scopeov radar sbd cross hm".split(" ");
const NEW_IDS = ["wvt", "stk", "arm", "slots", "lowl", "kcf"];
const NOISE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/;

const start = (p, m, theme) => p.evaluate(({ m, theme }) => {
  try { Title.end(); } catch (e) {}
  document.getElementById("arena-entry")?.remove();
  if (state !== "lobby") { try { quit(); } catch (e) {} }
  state = "lobby"; if (m === "parkour") pkPicked = true; startGame0(m);
  P.fz = 0; P.prot = 1e6; wn = 1e9; document.getElementById("toasts")?.replaceChildren();
  if (theme) { clearEnts(); buildWorld(theme, 3, theme.startsWith("lv_") ? { waves: true, level: theme.slice(3) } : {}); const s = freeSpot(0, H - 8); placePlayer(s, Math.atan2(s.x, s.z), 0); P.prot = 1e6; }
}, { m, theme }).then(() => p.waitForTimeout(m === "parkour" ? 900 : 600));

// the same state the pictures use: everything the HUD can show at once
const RICH = `S.coins = 1240; P.hp = 72; A.mag = 9; PU.on = 1; PU.dmg = 1.15; PU.arm = .8; PU.regen = 2; P.sinceHit = 5; wave = 7;
  if (!E.find(x => x.boss)) { spawnBoss(false, false); } { const b = E.find(x => x.boss); if (b) { b.hp = Math.round(b.hpMax * .62); bossHud(); } }
  xp = Math.round(xpNeed * .42); killFeed("You", "Spitter", cg().n, true, true); killFeed("Mira", "Crawler", "Rifle", false, false);
  for (let i = 0; i < 3; i++) HX.kill({ t: "mon", name: "Spitter", k: 0 }, i === 2);`;

const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

// a boss slam adds body.shk (css/style.css, a 280 ms to 900 ms shake) which moves every fixed box while it plays: wait for the class to clear before measuring
const calm = p => p.waitForFunction(() => !document.body.classList.contains("shk"), null, { timeout: 3000 }).catch(() => {});
const noShake = async p => { await p.addStyleTag({ content: "body.shk{animation:none!important}" }); await calm(p); };
async function layout(p, mode, tag) {
  await start(p, mode); await noShake(p);
  if (mode === "waves") await p.evaluate(RICH);
  if (mode === "gg") await p.evaluate(() => { myS = 4; });
  await p.evaluate(() => { try { killFeed("You", "Rival", "Rifle", false, true); } catch (e) {} hudT = 0; hudFrame(0.2); }); await p.waitForTimeout(250);
  const r = await p.evaluate(() => {
    const ids = ["hpw", "arm", "lowl", "regen", "boosts", "topc", "kc", "lbd", "kfeed", "stk", "ammo", "radar", "tut", "rgun", "bossbar"];
    const out = {};
    for (const id of ids) { const e = document.getElementById(id); if (!e) continue; const c = getComputedStyle(e); if (c.display === "none" || c.visibility === "hidden") continue; const b = e.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue; out[id] = [b.left, b.top, b.right, b.bottom].map(Math.round); }
    return { r: out, w: innerWidth, h: innerHeight, mode: state };
  });
  const R = r.r, names = Object.keys(R), bad = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = R[names[i]], b = R[names[j]]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) bad.push(names[i] + "x" + names[j]); }
  ck(`layout ${mode}: nothing overlaps ${tag}`, !bad.length, bad.join(",") || names.join(" "));
  const hp = R.hpw, rd = R.radar, am = R.ammo, tc = R.topc, lb = R.lbd, kf = R.kfeed;
  ck(`layout ${mode}: health top left ${tag}`, hp && hp[0] <= 20 && hp[1] <= 24 && hp[2] - hp[0] === 310, JSON.stringify(hp));
  if (mode !== "parkour") ck(`layout ${mode}: radar bottom left, 168 px ${tag}`, rd && rd[0] <= 20 && rd[3] >= r.h - 20 && rd[2] - rd[0] === 168, JSON.stringify(rd));
  if (mode !== "parkour") ck(`layout ${mode}: ammo bottom right ${tag}`, am && am[2] >= r.w - 30 && am[3] >= r.h - 30, JSON.stringify(am));
  ck(`layout ${mode}: readout top centre ${tag}`, tc && Math.abs((tc[0] + tc[2]) / 2 - r.w / 2) <= 2 && tc[1] <= 24, JSON.stringify(tc));
  ck(`layout ${mode}: kill feed under the leaderboard ${tag}`, lb && kf && kf[1] >= lb[3] && kf[2] >= r.w - 20, JSON.stringify({ lb, kf }));
}

async function contrast(p, theme, tag, m = "waves", min) {
  await start(p, m, theme); await noShake(p);
  if (m === "waves") await p.evaluate(RICH);
  await p.evaluate(() => { hudT = 0; hudFrame(.2); });
  await p.waitForTimeout(300);
  await p.addStyleTag({ content: "*{animation:none!important;transition:none!important}#hud *,#bossbar *,#stb{-webkit-text-fill-color:transparent!important}#toasts{display:none!important}" });
  const png = (await p.screenshot()).toString("base64");
  const items = await p.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const sx = img.width / innerWidth, sy = img.height / innerHeight, out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const t = walker.currentNode, el = t.parentElement;
      if (!t.nodeValue.trim() || seen.has(el) || !el.closest("#hud,#bossbar") || el.closest("#scopeov,#dth,#msg,#respawn,#sbd")) continue;
      const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
      let hidden = false; for (let n = el; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === "none" || +s.opacity === 0) hidden = true; } if (hidden) continue;
      seen.add(el);
      const rg = document.createRange(); rg.selectNodeContents(t); const r = rg.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      const X = Math.max(0, Math.floor(r.left)), Y = Math.max(0, Math.floor(r.top)), W = Math.min(innerWidth - X, Math.ceil(r.width)), H_ = Math.min(innerHeight - Y, Math.ceil(r.height)); if (W < 1 || H_ < 1) continue;
      const d = x.getImageData(X * sx, Y * sy, W * sx, H_ * sy).data, px = [];
      for (let i = 0; i < d.length; i += 4) { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; px.push([.2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2]), d[i], d[i + 1], d[i + 2]]); }
      px.sort((a, b) => a[0] - b[0]); const q = px[Math.min(px.length - 1, Math.floor(px.length * .9))];
      const m = cs.color.match(/[\d.]+/g).map(Number), fs = parseFloat(cs.fontSize), fw = +cs.fontWeight;
      out.push({ text: t.nodeValue.trim().slice(0, 24), id: el.id || el.className || el.tagName, color: m.slice(0, 3), a: m.length > 3 ? m[3] : 1, bg: [q[1], q[2], q[3]], large: fs >= 24 || (fs >= 18.66 && fw >= 700), fs });
    }
    return out;
  }, png);
  const bad = [];
  for (const it of items) { const fg = it.color.map((c, i) => c * it.a + it.bg[i] * (1 - it.a)), r = ratio(fg, it.bg); if (r < (it.large ? 3 : 4.5)) bad.push(`${it.id}:"${it.text}" ${r.toFixed(2)}${it.large ? " (large)" : ""} fg ${it.color.map(Math.round)} bg ${it.bg.map(Math.round)}`); }
  ck(`contrast on ${theme}, ${m} (${items.length} texts) ${tag}`, items.length >= (min ?? (m === "waves" ? 20 : 8)) && !bad.length, bad.slice(0, 6).join(" | ") || "min ok");
  await p.evaluate(() => [...document.querySelectorAll("style")].pop().remove());
}

async function run(mode) {
  const tier = mode === "lite" ? 3 : mode === "potato" ? 4 : 1, tag = `[${mode}]`;
  const g = await openGame({ tier, width: 1440, height: 900 }), p = g.page;
  try {
    if (mode === "motion") await p.emulateMedia({ reducedMotion: "reduce" });
    // ---- layout and contrast first (full-quality run only; a boss slam shakes the page, which moves fixed boxes while it plays) ----
    if (mode === "default") {
      for (const m of ["waves", "duel", "gg", "parkour"]) await layout(p, m, tag);
      await contrast(p, "frost", tag); await contrast(p, "lv_forge", tag); await contrast(p, "frost", tag, "tut"); await contrast(p, null, tag, "parkour", 3);
    }
    await start(p, "waves");
    // ---- contract ----
    const miss = await p.evaluate(ids => ids.filter(id => !document.getElementById(id)), [...OLD_IDS, ...NEW_IDS]);
    ck(`all old HUD ids and the new nodes are present ${tag}`, !miss.length, miss.join(","));
    await calm(p);
    const cross0 = await p.evaluate(() => { const b = document.getElementById("cross").getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), innerWidth / 2, innerHeight / 2]; });
    ck(`crosshair anchor at the centre ${tag}`, Math.abs(cross0[0] - cross0[2]) <= 1 && Math.abs(cross0[1] - cross0[3]) <= 1, JSON.stringify(cross0));
    // ---- idle: no write repeats a value ----
    await p.evaluate(() => { clearEnts(); P.hp = P.max; P.sinceHit = 0; wq = 0; wn = 1e9; wPend.clear(); });
    await p.waitForTimeout(1600);
    const idleNodes = await p.evaluate(() => [...document.querySelectorAll("#hud *")].filter(n => !n.closest("#kfeed")).length);
    await p.evaluate(() => {
      window.__mu = { total: 0, noop: 0, ex: [] };
      const same = m => {
        if (m.type === "attributes") return m.oldValue === m.target.getAttribute(m.attributeName);
        if (m.type === "characterData") return m.oldValue === m.target.data;
        const a = [...m.addedNodes].map(n => n.textContent).join(""), r = [...m.removedNodes].map(n => n.textContent).join("");
        return m.addedNodes.length && m.removedNodes.length && a === r;
      };
      window.__mo = new MutationObserver(list => { for (const m of list) { if (m.target.closest && m.target.closest("#msg")) continue; __mu.total++; if (same(m)) { __mu.noop++; if (__mu.ex.length < 4) __mu.ex.push(m.type + ":" + (m.target.id || m.target.className || m.target.nodeName) + ":" + (m.attributeName || "")); } } });
      window.__mo.observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, characterData: true, characterDataOldValue: true, childList: true });
    });
    await p.waitForTimeout(3000);
    const mu = await p.evaluate(() => { window.__mo.disconnect(); return window.__mu; });
    ck(`no DOM write repeats an unchanged value over 3 s idle ${tag}`, mu.noop === 0, `${mu.total} writes, ${mu.noop} repeats ${mu.ex.join(" ")}`);
    // ---- the scripted 10 s fight, with a sampler of every running animation ----
    await p.evaluate(() => {
      window.__an = { names: {}, bad: [], hud: 0, max: 0 };
      const OK = new Set(["transform", "opacity"]);
      window.__sam = setInterval(() => {
        const list = document.getAnimations(); __an.max = Math.max(__an.max, list.length);
        for (const a of list) {
          const tg = a.effect && a.effect.target; if (tg && tg.closest && tg.closest("#scopeov,#dth")) continue;
          if (matchMedia("(prefers-reduced-motion: reduce)").matches && a.effect.getTiming().duration <= 1) continue; // reduced motion cuts every animation and transition to 0.01 ms (css/style.css): sampled in that instant they still list, but nothing visible runs; a real one (a rise, sweep, pulse, shake) keeps its long duration and is still counted
          const nm = a.animationName || ("transition:" + a.transitionProperty); __an.names[nm] = (__an.names[nm] || 0) + 1;
          const props = new Set(); if (a.transitionProperty) props.add(a.transitionProperty); else for (const kf of a.effect.getKeyframes()) for (const k of Object.keys(kf)) if (!["offset", "easing", "composite", "computedOffset"].includes(k)) props.add(k);
          const who = tg ? (tg.id ? "#" + tg.id : "." + String(tg.className).split(" ")[0]) : "?";
          if (!tg || !tg.closest("#hud,#bossbar,#stb,.dn,#lhv,#kcf")) continue;
          for (const k of props) if (!OK.has(k) && !(tg.closest("#cross") && /color/.test(k))) __an.bad.push(nm + " on " + who + " animates " + k);
        }
      }, 100);
    });
    const t0 = Date.now();
    const lowSeen = { on: false };
    for (let i = 0; i < 40; i++) {
      await p.evaluate(i => {
        const pt = k => cam.localToWorld(new T.Vector3(((k % 7) - 3) * .6, .4, -8));
        if (i % 2 === 0) { hitMark(i % 4 === 0, false); HX.num(null, pt(i), 20 + i, i % 4 === 0); }
        if (i % 5 === 0) { HX.kill({ t: "mon", name: "Spitter", k: 0, hpMax: 100 }, i % 10 === 0); killFeed("You", "Spitter", cg().n, i % 10 === 0, true); }
        if (i % 6 === 0) { P.hp = Math.max(35, P.hp - 14); dmgFlash(); hurtDir({ x: P.x + 5, z: P.z + 3 }); }
        if (i === 3) { wave = 4; nextWave(); } // the wave banner (wave 5 is the boss wave: banner and boss bar)
        if (i === 6) { const b = E.find(x => x.boss); if (b) b.hp = b.hpMax * .7; }
        if (i === 9) { PU.on = 1; PU.dmg = 1.15; PU.arm = .8; } // a power-up: the boost list pulses, the armor line appears
        if (i === 12) { S.coins += 50; xp += 5; }
        if (i === 14) { P.hp = 20; } // low health
        if (i === 24) { P.hp = 100; }
        if (i % 9 === 8) { A.mag = 0; A.rl = 1.0; }
        if (i === 30) { const b = E.find(x => x.boss); if (b) { b.hp = 0; E.splice(E.indexOf(b), 1); } }
        if (i === 31) { for (const e of E.slice()) { try { e.hp = 0; } catch (_) {} } }
      }, i);
      if (process.env.HUD_DBG) console.log(i, Date.now() - t0);
      if (i === 17) lowSeen.on = await p.evaluate(() => document.getAnimations().some(a => /hud-(beat|pulse|lhp)/.test(a.animationName || "")));
      await p.waitForTimeout(250);
    }
    const dur = Date.now() - t0;
    await p.waitForTimeout(400);
    const an = await p.evaluate(() => { clearInterval(window.__sam); return window.__an; });
    const nodes = await p.evaluate(() => [...document.querySelectorAll("#hud *")].filter(n => !n.closest("#kfeed")).length);
    const extra = await p.evaluate(() => ({ dn: document.querySelectorAll(".dn").length, stb: document.querySelectorAll("#stb").length, boss: document.querySelectorAll("#bossbar").length, kf: document.querySelectorAll("#kfeed>*").length }));
    ck(`fight ran ~10 s ${tag}`, dur > 9000 && dur < 16000, dur + " ms");
    ck(`only transform and opacity ever run in a fight ${tag}`, an.bad.length === 0, [...new Set(an.bad)].slice(0, 4).join(" | ") || Object.keys(an.names).length + " animations seen: " + Object.keys(an.names).slice(0, 12).join(","));
    ck(`#hud node count after the fight is within +10 of idle ${tag}`, nodes - idleNodes <= 10 && extra.kf <= 5, `idle ${idleNodes}, after ${nodes} (the kill feed, capped at 5 lines, is counted apart), body extras ${JSON.stringify(extra)}`);
    if (mode === "default") ck(`the low-health pulse runs at full quality ${tag}`, lowSeen.on);
    if (mode === "lite" || mode === "potato") ck(`Low and Potato run no pulse and no pop ${tag}`, !Object.keys(an.names).some(n => /hud-(beat|pulse|lhp|pop|tick|boost|shake|kcf|stb|dn|hm|kf|xp|boss|sum)/.test(n)), Object.keys(an.names).filter(n => /hud-/.test(n)).join(","));
    if (mode === "motion") ck(`reduced motion: nothing runs except the step-timed hold-and-hide ${tag}`, Object.keys(an.names).every(n => /^hud-fade2?$/.test(n)), Object.keys(an.names).join(","));
    // ---- computed styles ----
    await p.evaluate(() => { P.hp = 100; if (!document.getElementById("bossbar")) { spawnBoss(false, false); bossHud(); } HX.num(null, cam.localToWorld(new T.Vector3(0, .4, -8)), 30, true); HX.banner("Wave 9", "5 monsters", "wv"); });
    await p.waitForTimeout(80);
    const f = await p.evaluate(() => [...document.querySelectorAll("#hud *,#bossbar,#bossbar *,.dn,#stb,#lhv,#hud")].filter(n => !n.closest("#scopeov,#dth")).map(n => { const c = getComputedStyle(n); return [(c.backdropFilter && c.backdropFilter !== "none") ? "backdrop" : "", (c.filter && c.filter !== "none") ? "filter" : "", c.willChange && c.willChange !== "auto" ? "will-change" : "", n.id || n.className || n.tagName]; }).filter(a => a[0] || a[1] || a[2]));
    ck(`no HUD element has backdrop-filter, filter or will-change ${tag}`, f.length === 0, JSON.stringify(f.slice(0, 4)));
    // ---- feedback on a scripted hit ----
    await p.evaluate(() => { document.querySelectorAll(".dn,#stb").forEach(e => e.remove()); document.getElementById("hm").style.opacity = 0; window.__hit = performance.now(); hitMark(true, false); HX.num(null, cam.localToWorld(new T.Vector3(0, .4, -8)), 44, true); HX.kill({ t: "mon", name: "Brute", k: 2, hpMax: 100 }, true); hurtDir({ x: P.x + 5, z: P.z + 3 }); });
    await p.waitForTimeout(60);
    const op = () => p.evaluate(() => { const o = n => n ? +getComputedStyle(n).opacity : 0; return { hm: o(document.getElementById("hm")), dn: Math.max(0, ...[...document.querySelectorAll(".dn")].map(o)), kcf: o(document.getElementById("kcf")), hdir: o(document.getElementById("hdir")), stk: !document.getElementById("stk").classList.contains("hid") }; });
    const a = await op();
    ck(`hit marker, damage number, kill confirm and direction arc appear on a hit ${tag}`, a.hm > .3 && a.dn > .2 && a.kcf > .2 && a.hdir > .2, JSON.stringify(a));
    await p.waitForTimeout(1250);
    const b = await op();
    ck(`... and are gone within 1.2 s ${tag}`, b.hm < .05 && b.dn < .05 && b.kcf < .05 && b.hdir < .05, JSON.stringify(b));
    ck(`the streak chip shows from the third kill ${tag}`, b.stk, JSON.stringify(b));
    const rd = await p.evaluate(() => document.getElementById("radar").getAttribute("aria-label"));
    ck(`radar label states heading, range and contacts ${tag}`, /^Radar: heading-up, 34 metre range, \d+ contacts?$/.test(rd || ""), rd);
    await calm(p);
    const cross1 = await p.evaluate(() => { const b = document.getElementById("cross").getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top)]; });
    ck(`crosshair anchor unchanged after the fight ${tag}`, Math.abs(cross1[0] - cross0[0]) <= 1 && Math.abs(cross1[1] - cross0[1]) <= 1, JSON.stringify(cross1));
    if (mode === "motion") {
      await p.evaluate(() => { hitMark(true, true); HX.banner("Boss wave", "Wave 10", "bs"); HX.num(null, cam.localToWorld(new T.Vector3(0, .4, -8)), 30, true); P.hp = 20; });
      await p.waitForTimeout(300);
      const run = await p.evaluate(() => document.getAnimations().filter(a => !/^hud-fade2?$/.test(a.animationName || "") && !(a.effect.getTiming().duration <= 1)).map(a => a.animationName || "transition:" + a.transitionProperty));
      ck(`reduced motion: no other animation is running while effects are live ${tag}`, run.length === 0, run.join(","));
    }
    ck(`no console errors ${tag}`, !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.filter(e => !NOISE.test(e)).slice(0, 3)));
  } catch (e) {
    ck(`probe ran to the end ${tag}`, false, e.message.split("\n")[0]);
  } finally { await g.close(); }
}

// ---------------------------------------------------------------- phone (Task 8)
const HUD_BOXES = ["hpw", "boosts", "regen", "lowl", "topc", "kc", "kfeed", "ammo", "stk", "bossbar", "radar", "tut", "rgun", "msg"];
// every box a person sees, measured in one page call: the HUD boxes, the controls (#tc buttons, #tj the resting stick) and the stick zone #tz
const MEASURE = () => {
  const vis = e => { if (!e) return null; const c = getComputedStyle(e); if (c.display === "none" || c.visibility === "hidden" || +c.opacity === 0) return null; for (let n = e.parentElement; n && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === "none") return null; } const b = e.getBoundingClientRect(); return b.width < 1 || b.height < 1 ? null : b; };
  const rc = b => [b.left, b.top, b.right, b.bottom].map(x => Math.round(x * 10) / 10);
  const hud = {}, ctl = {};
  for (const id of ["hpw", "boosts", "regen", "lowl", "topc", "kc", "kfeed", "ammo", "slots", "stk", "bossbar", "radar", "tut", "rgun", "xptxt"]) { const b = vis(document.getElementById(id)); if (b) hud[id] = rc(b); }
  for (const e of document.querySelectorAll("#tc button")) { const b = vis(e); if (b) ctl[e.id] = rc(b); }
  { const b = vis(document.getElementById("tj")); if (b) ctl.tj = rc(b); }
  const tz = document.getElementById("tz").getBoundingClientRect();
  const clip = []; for (const id of ["hpw", "topc", "kc", "ammo", "bossbar", "tut"]) { const e = document.getElementById(id); if (vis(e) && e.scrollWidth > e.clientWidth + 1) clip.push(id); }
  const tx = {}; for (const id of ["top", "sub", "kcn", "kct", "hpn", "coins", "am"]) { const e = document.getElementById(id); if (vis(e)) { const r = e.getBoundingClientRect(), pr = e.parentElement.getBoundingClientRect(); tx[id] = r.right <= pr.right + 1 && r.left >= pr.left - 1 && r.right <= innerWidth && r.left >= 0; } }
  return { hud, ctl, tz: rc(tz), clip, tx, w: innerWidth, h: innerHeight, am: parseFloat(getComputedStyle(document.getElementById("am")).fontSize), sw: document.documentElement.scrollWidth, bsw: document.body.scrollWidth, hp: document.getElementById("hpw").getBoundingClientRect().height, feed: [...document.querySelectorAll("#kfeed>*")].filter(e => getComputedStyle(e).display !== "none").length };
};
const hit = (a, b, pad = 0) => a[0] < b[2] - pad && b[0] < a[2] - pad && a[1] < b[3] - pad && b[1] < a[3] - pad;
async function phoneLayout(p, mode, tag, opt = {}) {
  await start(p, mode); await noShake(p);
  if (mode === "waves") await p.evaluate(RICH);
  if (opt.low) await p.evaluate(() => { P.hp = 20; P.sinceHit = 0; });
  if (opt.feed) await p.evaluate(() => { for (const [a, b] of [["You", "Spitter"], ["Mira", "Crawler"], ["Kade", "Brute"], ["You", "Husk"], ["Rin", "Spitter"]]) killFeed(a, b, "Rifle", a === "You", a === "You"); });
  if (mode === "tut") await p.evaluate(() => { const t = document.getElementById("tut"); t.textContent = "Move with the left stick, look with the right. Tap FIRE to shoot."; t.classList.remove("hid"); });
  if (opt.kc) await p.evaluate(() => { const k = document.getElementById("kc"); k.classList.remove("hid"); document.getElementById("kcn").textContent = "12"; document.getElementById("kct").textContent = "/ 15"; document.getElementById("kcs").textContent = "Rival 9"; });
  await p.evaluate(() => { hudT = 0; hudFrame(.2); }); await p.waitForTimeout(300);
  const m = await p.evaluate(MEASURE), name = `${mode}${opt.low ? "+low" : ""}${opt.kc ? "+kc" : ""}`;
  const items = { ...Object.fromEntries(Object.entries(m.hud).map(([k, v]) => [k, v])), ...Object.fromEntries(Object.entries(m.ctl).map(([k, v]) => ["#" + k, v])) };
  const bad = [], hn = Object.keys(m.hud).filter(k => k !== "xptxt" || true), cn = Object.keys(m.ctl);
  // HUD against HUD, HUD against controls, controls against controls
  for (let i = 0; i < hn.length; i++) { for (let j = i + 1; j < hn.length; j++) if (hit(m.hud[hn[i]], m.hud[hn[j]], 1) && !(hn[i] === "ammo" && hn[j] === "slots" || hn[i] === "slots" && hn[j] === "ammo")) bad.push(hn[i] + "x" + hn[j]); for (const c of cn) if (hit(m.hud[hn[i]], m.ctl[c], 1) && !(hn[i] === "rgun")) bad.push(hn[i] + "x#" + c); }
  for (let i = 0; i < cn.length; i++) for (let j = i + 1; j < cn.length; j++) if (hit(m.ctl[cn[i]], m.ctl[cn[j]], 1)) bad.push("#" + cn[i] + "x#" + cn[j]);
  ck(`phone ${name}: nothing overlaps (HUD, controls, stick) ${tag}`, !bad.length, bad.join(",") || Object.keys(items).join(" "));
  const small = Object.entries(m.ctl).filter(([k, v]) => k !== "tj" && (v[2] - v[0] < 43.5 || v[3] - v[1] < 43.5)).map(([k, v]) => `#${k} ${Math.round(v[2] - v[0])}x${Math.round(v[3] - v[1])}`);
  if (mode !== "range") ck(`phone ${name}: every control is 44 px or more (${cn.length}) ${tag}`, !small.length && cn.length >= 9, small.join(",") || cn.join(","));
  if (m.hud.radar) {
    const r = m.hud.radar;
    ck(`phone ${name}: radar is 118 px ${tag}`, Math.abs(r[2] - r[0] - 118) <= .5 && Math.abs(r[3] - r[1] - 118) <= .5, JSON.stringify(r));
    ck(`phone ${name}: radar is clear of the stick zone ${tag}`, !hit(r, m.tz) && !(m.ctl.tj && hit(r, m.ctl.tj)), JSON.stringify({ r, tz: m.tz }));
  }
  if (m.hud.kfeed) ck(`phone ${name}: kill feed shows at most 3 lines, off the controls ${tag}`, m.feed <= 3 && m.feed >= 1 && !cn.some(c => hit(m.hud.kfeed, m.ctl[c], 1)), `${m.feed} lines ${JSON.stringify(m.hud.kfeed)}`);
  ck(`phone ${name}: health, wave and kills sit on one line, unclipped ${tag}`, m.hp <= 30 && !m.clip.length && Object.values(m.tx).every(Boolean), `hp row ${Math.round(m.hp)} px, clip ${m.clip.join(",") || "none"}, ${JSON.stringify(m.tx)}`);
  if (m.w > m.h && mode !== "range") ck(`phone ${name}: ammo numerals are 40 px or more ${tag}`, m.am >= 40 || mode === "parkour", m.am + " px");
  ck(`phone ${name}: no sideways overflow ${tag}`, m.sw <= m.w && m.bsw <= m.w, `${m.sw}/${m.bsw} in ${m.w}`);
  const inside = Object.entries(items).filter(([k, v]) => v[0] < -.5 || v[2] > m.w + .5 || v[1] < -.5 || v[3] > m.h + .5).map(([k]) => k);
  ck(`phone ${name}: every box is inside the screen ${tag}`, !inside.length, inside.join(","));
  return m;
}
async function bannerCheck(p, tag, label) {
  // the boss banner, a message line, the kill confirm and the boss bar are all up at once: none may cover another, and none may sit on the crosshair
  await p.evaluate(() => { HX.banner("Boss wave", "Wave 10", "bs"); HX.kill({ t: "mon", name: "Spitter", k: 0 }, true); document.getElementById("msg").textContent = "The Dune Pharaoh is stunned. Horde incoming!"; });
  await p.addStyleTag({ content: "#stb,#stb.on,#stb.on2,#kcf,#kcf.k1,#kcf.k2{opacity:1!important;animation:none!important}#stb::before,#stb::after{display:none}" });
  await p.waitForTimeout(150);
  const r = await p.evaluate(() => {
    const b = id => { const e = document.getElementById(id); if (!e) return null; const c = getComputedStyle(e); if (c.display === "none") return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; };
    const m = document.getElementById("msg"), rg = document.createRange(); rg.selectNodeContents(m); const t = rg.getBoundingClientRect();
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const ctl = {}; for (const e of document.querySelectorAll("#tc button")) { const q = e.getBoundingClientRect(); if (getComputedStyle(e).display !== "none" && q.width) ctl["#" + e.id] = [q.left, q.top, q.right, q.bottom]; }
    const am = b("ammo");
    return { stb: b("stb"), boss: b("bossbar"), kcf: b("kcf"), msg: [t.left, t.top, t.right, t.bottom], cross: [cx - 26, cy - 26, cx + 26, cy + 26], ammo: am, ctl };
  });
  const bad = [], pairs = [["stb", "boss"], ["stb", "msg"], ["msg", "boss"], ["msg", "cross"], ["stb", "cross"], ["kcf", "msg"], ["boss", "cross"]];
  for (const [a, c] of pairs) if (r[a] && r[c] && hit(r[a], r[c], 1)) bad.push(a + "x" + c);
  for (const [k, v] of Object.entries(r.ctl)) for (const n of ["stb", "msg", "kcf"]) if (hit(r[n], v, 1)) bad.push(n + "x" + k);
  if (r.ammo && hit(r.msg, r.ammo, 1)) bad.push("msgxammo");
  ck(`phone ${label}: boss banner, message, kill confirm and boss bar cover neither each other nor the crosshair ${tag}`, !bad.length && !!r.stb && !!r.boss, (bad.join(",") ? bad.join(",") + " " : "") + JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== "ctl").map(([k, v]) => [k, v && v.map(Math.round)]))));
  await p.evaluate(() => { [...document.querySelectorAll("style")].pop().remove(); document.getElementById("msg").textContent = ""; });
}
async function runPhone() {
  const tag = "[phone]", g = await openGame({ tier: 1, width: 844, height: 390, mobile: true }), p = g.page;
  try {
    // ---- landscape 844x390 in each mode, with the extra states that add boxes ----
    await phoneLayout(p, "waves", tag, { feed: true });
    await phoneLayout(p, "waves", tag, { low: true, feed: true });
    await phoneLayout(p, "gg", tag, { kc: true });
    await phoneLayout(p, "duel", tag);
    await phoneLayout(p, "parkour", tag);
    await phoneLayout(p, "tut", tag);
    // range: the gun picker is a control row of its own
    { const m = await phoneLayout(p, "range", tag); const b = await p.evaluate(() => [...document.querySelectorAll("#rgun button")].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
      ck(`phone range: gun picker buttons are 44 px or more ${tag}`, b.length >= 3 && b.every(([w, h]) => w >= 44 && h >= 44), JSON.stringify(b)); }
    // ---- the emote list is a control too ----
    await start(p, "waves");
    await p.evaluate(() => { const t = document.getElementById("tem"), r = t.getBoundingClientRect(), o = { pointerId: 7, bubbles: true, clientX: r.left + 5, clientY: r.top + 5 }; t.dispatchEvent(new PointerEvent("pointerdown", o)); t.dispatchEvent(new PointerEvent("pointerup", o)); });
    await p.waitForTimeout(150);
    const ep = await p.evaluate(() => { const e = document.getElementById("tep"); if (!e.classList.contains("open")) return null; return [...e.querySelectorAll("button")].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.right), Math.round(r.bottom)]; }); });
    ck(`phone: the emote list opens and its buttons are 44 px or more ${tag}`, !!ep && ep.length >= 1 && ep.every(([w, h, r, b]) => w >= 44 && h >= 44 && r <= 844 && b <= 390), JSON.stringify(ep));
    // ---- computed styles: no blur, no filter ----
    await p.evaluate(RICH); await p.evaluate(() => { hudT = 0; hudFrame(.2); HX.num(null, cam.localToWorld(new T.Vector3(0, .4, -8)), 30, true); HX.banner("Wave 9", "5 monsters", "wv"); });
    await p.waitForTimeout(100);
    const f = await p.evaluate(() => [...document.querySelectorAll("#hud, #hud *, #tc, #tc *, #bossbar, #bossbar *, .dn, #stb, #lhv, #kcf")].map(n => { const c = getComputedStyle(n); return [(c.backdropFilter && c.backdropFilter !== "none") || (c.webkitBackdropFilter && c.webkitBackdropFilter !== "none") ? "backdrop" : "", (c.filter && c.filter !== "none") ? "filter" : "", c.willChange && c.willChange !== "auto" ? "will-change" : "", n.id || n.className || n.tagName]; }).filter(a => a[0] || a[1] || a[2]));
    ck(`phone: no backdrop-filter, filter or will-change in the HUD or the controls ${tag}`, f.length === 0, JSON.stringify(f.slice(0, 4)));
    await start(p, "waves"); await noShake(p); await p.evaluate(RICH); await p.evaluate(() => { hudT = 0; hudFrame(.2); });
    await bannerCheck(p, tag, "844x390");
    await contrast(p, "frost", tag, "waves", 14); await contrast(p, "lv_forge", tag, "waves", 14);
    // ---- the notch: 44 px insets left and right (the same variables the phone CSS reads) ----
    await start(p, "waves"); await noShake(p); await p.evaluate(RICH);
    await p.evaluate(() => { for (const [a, b] of [["You", "Spitter"], ["Mira", "Crawler"], ["Kade", "Brute"]]) killFeed(a, b, "Rifle", false, a === "You"); const r = document.documentElement.style; r.setProperty("--ml", "44px"); r.setProperty("--mr", "44px"); r.setProperty("--mb", "21px"); hudT = 0; hudFrame(.2); });
    await p.waitForTimeout(300);
    const n = await p.evaluate(MEASURE);
    const EXEMPT = new Set(["msg"]); // full-width box, its text is centred
    const under = [...Object.entries(n.hud).filter(([k]) => !EXEMPT.has(k)), ...Object.entries(n.ctl).filter(([k]) => k !== "tz")].filter(([k, v]) => v[0] < 43.5 || v[2] > n.w - 43.5).map(([k, v]) => k + " " + v.map(Math.round));
    ck(`notch 44 px insets: no HUD box or control sits in the left or right inset ${tag}`, !under.length && Object.keys(n.hud).length >= 8 && Object.keys(n.ctl).length >= 9, under.join(" | ") || `${Object.keys(n.hud).length} HUD boxes, ${Object.keys(n.ctl).length} controls`);
    const nb = []; const hn = Object.keys(n.hud), cn = Object.keys(n.ctl);
    for (let i = 0; i < hn.length; i++) { for (let j = i + 1; j < hn.length; j++) if (hit(n.hud[hn[i]], n.hud[hn[j]], 1) && !(["ammo", "slots"].includes(hn[i]) && ["ammo", "slots"].includes(hn[j]))) nb.push(hn[i] + "x" + hn[j]); for (const c of cn) if (hit(n.hud[hn[i]], n.ctl[c], 1)) nb.push(hn[i] + "x#" + c); }
    ck(`notch: nothing overlaps with the insets applied ${tag}`, !nb.length, nb.join(","));
    const nbot = Object.entries(n.ctl).filter(([k, v]) => v[3] > n.h - 20.5 && k !== "tj").map(([k]) => k);
    ck(`notch: controls clear the 21 px home indicator ${tag}`, !nbot.length, nbot.join(","));
    await p.evaluate(() => { const r = document.documentElement.style; r.removeProperty("--ml"); r.removeProperty("--mr"); r.removeProperty("--mb"); });
    // ---- rotation: 844x390 -> 390x844 keeps every id visible or intentionally hidden ----
    await p.evaluate(() => { for (const [a, b] of [["You", "Spitter"], ["Mira", "Crawler"]]) killFeed(a, b, "Rifle", false, a === "You"); hudT = 0; hudFrame(.2); });
    await p.waitForTimeout(200);
    const ids = [...OLD_IDS, ...NEW_IDS, "slots"];
    const visIds = () => p.evaluate(ids => ids.filter(id => { const e = document.getElementById(id); if (!e) return false; const c = getComputedStyle(e); if (c.display === "none" || c.visibility === "hidden") return false; for (let n = e.parentElement; n && n !== document.documentElement; n = n.parentElement) if (getComputedStyle(n).display === "none") return false; const b = e.getBoundingClientRect(); return b.width >= 1 && b.height >= 1; }), ids);
    const land = await visIds();
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
    await p.evaluate(() => { hudT = 0; hudFrame(.2); });
    const port = await visIds();
    const lost = land.filter(i => !port.includes(i)), INTENT = new Set(["kfeed", "xptxt"]);
    ck(`rotation to 390x844: every visible HUD id stays visible or is intentionally hidden (${[...INTENT].join(", ")}) ${tag}`, lost.every(i => INTENT.has(i)) && port.length >= land.length - INTENT.size, `lost ${lost.join(",") || "none"}; ${land.length} -> ${port.length}`);
    const pm = await p.evaluate(MEASURE);
    const pn = Object.keys(pm.hud), pc = Object.keys(pm.ctl), pb = [];
    for (let i = 0; i < pn.length; i++) { for (let j = i + 1; j < pn.length; j++) if (hit(pm.hud[pn[i]], pm.hud[pn[j]], 1) && !(["ammo", "slots"].includes(pn[i]) && ["ammo", "slots"].includes(pn[j]))) pb.push(pn[i] + "x" + pn[j]); for (const c of pc) if (hit(pm.hud[pn[i]], pm.ctl[c], 1)) pb.push(pn[i] + "x#" + c); }
    ck(`portrait 390x844: nothing overlaps, every box inside, no sideways scroll ${tag}`, !pb.length && pm.sw <= pm.w && Object.values({ ...pm.hud, ...pm.ctl }).every(v => v[0] >= -.5 && v[2] <= 390.5 && v[3] <= 844.5), pb.join(",") || "ok");
    const ps = Object.entries(pm.ctl).filter(([k, v]) => k !== "tj" && (v[2] - v[0] < 43.5 || v[3] - v[1] < 43.5)).map(([k]) => k);
    ck(`portrait 390x844: every control is 44 px or more ${tag}`, !ps.length, ps.join(","));
    await bannerCheck(p, tag, "390x844");
    await p.setViewportSize({ width: 844, height: 390 });
    ck(`no console errors ${tag}`, !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.filter(e => !NOISE.test(e)).slice(0, 3)));
  } catch (e) {
    ck(`probe ran to the end ${tag}`, false, e.message.split("\n")[0]);
  } finally { await g.close(); }
}

async function runFixes() {
  for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true], [844, 390, true]]) {
    const tag = `[fixes ${w}x${h}]`, g = await openGame({ tier: 1, width: w, height: h, mobile }), p = g.page;
    try {
      await start(p, "waves"); await noShake(p);
      const s = await p.evaluate(() => {
        const rects = () => ["#hpw", "#topc", "#ammo", "#radar"].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(" ");
        const root = document.documentElement, ps = document.getElementById("ps"), font = () => { const f = getComputedStyle(ps); return `${f.display} ${f.fontSize} ${f.fontWeight} ${f.borderTopWidth}`; }, plain = (ps.classList.remove("kb"), font());
        root.classList.add("kb"); ps.classList.add("kb");
        const c = getComputedStyle(root), b = document.body.getBoundingClientRect(), a = rects(), keyed = font();
        document.body.style.transform = "translate(0px,0px)"; const z = rects(); document.body.style.transform = ""; ps.classList.remove("kb");
        return { html: c.display + " " + c.fontSize, body: [b.x, b.y, b.width, b.height].map(Math.round), a, z, plain, keyed,
          shade: ["::before", "::after"].map(q => getComputedStyle(document.getElementById("hud"), q).content) };
      });
      ck(`.kb leaves <html> alone: a block, 1rem = 12.8 px ${tag}`, s.html === "block 12.8px", s.html);
      ck(`body fills the window and a transform on it (screen shake) leaves the HUD in place ${tag}`, s.body.join() === [0, 0, w, h].join() && s.a === s.z, JSON.stringify([s.body, s.a, s.z]));
      ck(`.kb leaves the pause screen's text alone ${tag}`, s.plain === s.keyed, `${s.plain} | ${s.keyed}`);
      ck(`no screen-wide shade over the game ${tag}`, s.shade.every(x => x === "none"), s.shade.join(" "));
      if (mobile) {
        await start(p, "range"); await noShake(p);
        const r = await p.evaluate(() => [...document.querySelectorAll("#rgun button, #tc button")].filter(b => b.offsetWidth && getComputedStyle(b).visibility !== "hidden").map(b => {
          const q = b.getBoundingClientRect(), t = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return b.contains(t) ? "" : (b.id || b.textContent.trim() || b.getAttribute("aria-label")) + " under " + (t && (t.id || t.tagName)); }));
        ck(`range: every picker and touch button can be tapped ${tag}`, r.length >= 12 && r.every(x => !x), r.filter(x => x).join(", ") || `${r.length} buttons`);
      }
      // last: the level order is changed for this page only
      await p.evaluate(() => { try { quit(); } catch (e) {} state = "lobby"; window.__order = LV_ORDER.slice(); LV_ORDER.splice(0, LV_ORDER.length, "corrupt"); startGame0("waves"); P.prot = 1e6; wn = 1e9; });
      await p.waitForFunction(() => [...document.body.children].some(d => d.style.background.includes("radial-gradient") && +d.style.opacity > 0), null, { timeout: 20000 }).catch(() => {});
      const z = await p.evaluate(() => { const Z = e => +getComputedStyle(e).zIndex, over = [...document.body.children].filter(d => d.tagName === "DIV" && d.style.position === "fixed" && d.style.pointerEvents === "none" && d.style.background.includes("gradient"));
        const tc = document.getElementById("tc"); return { over: over.map(Z), hud: Z(document.getElementById("hud")), tc: tc && getComputedStyle(tc).display !== "none" ? Z(tc) : null }; });
      ck(`Corrupted Arena: the red overlay stays under the HUD${mobile ? " and the touch controls" : ""} ${tag}`, z.over.length >= 2 && z.over.every(v => v < z.hud && (!mobile || v < z.tc)), JSON.stringify(z));
      // every standing full-screen overlay: each level modifier, each phase and the low-health edge, one at a time, plus a sweep for anything else painted over the whole screen
      // the low-health edge is made by the game loop the first time health drops under 30
      await p.evaluate(() => { P.hp = 5; }); await p.waitForFunction(() => document.getElementById("lhv") && document.body.classList.contains("lowhp"), null, { timeout: 20000 }).catch(() => {});
      const all = await p.evaluate(() => {
        const Z = e => +getComputedStyle(e).zIndex || 0, $id = id => document.getElementById(id), tc = $id("tc");
        const limit = Math.min(Z($id("hud")), tc && getComputedStyle(tc).display !== "none" ? Z(tc) : Infinity), seen = {}, bad = new Set();
        const sweep = tag => { for (const e of document.querySelectorAll("body *")) { const c = getComputedStyle(e);
          if (c.position !== "fixed" || c.pointerEvents !== "none" || c.display === "none" || c.visibility === "hidden" || !(c.backgroundImage.includes("gradient") || c.boxShadow.includes("inset"))) continue;
          const r = e.getBoundingClientRect(); if (r.width >= innerWidth && r.height >= innerHeight) { seen[tag] = (seen[tag] || []).concat(e.id || e.className || "overlay"); if (Z(e) >= limit) bad.add(`${tag}: ${e.id || e.className || "overlay"} z ${Z(e)}`); } } };
        Phase.reset(); corrReset(); LV.reset(); LV_ORDER.splice(0, LV_ORDER.length, ...window.__order);
        for (let n = 1; n <= 80; n++) { wave = n; LV.startWave(); if (document.querySelector(".lvov")) sweep(LV.mod); }
        LV.reset();
        for (const k of ["frost", "blight", "ember"]) { Phase.begin(k); sweep(k); Phase.reset(); }
        sweep("low health");
        return { limit, kinds: Object.keys(seen).sort(), bad: [...bad], low: (seen["low health"] || []).includes("lhv") };
      });
      ck(`every level, phase and low-health overlay stays under the HUD${mobile ? " and the touch controls" : ""} ${tag}`,
        ["blackout", "heatwave", "goldrush", "frenzy", "frost", "blight", "ember"].every(k => all.kinds.includes(k)) && all.low && !all.bad.length, JSON.stringify(all));
      if (mobile && w < h) {
        await p.evaluate(() => { try { quit(); } catch (e) {} goLobby(); openPage("load"); }); await p.waitForTimeout(700);
        const l = await p.evaluate(() => { const b = document.getElementById("pgb"), k = b.querySelector(".pg-lk"); return { sw: b.scrollWidth, cw: b.clientWidth, lk: Math.round(k.getBoundingClientRect().width) }; });
        ck(`portrait Loadout does not swipe sideways ${tag}`, l.sw <= l.cw && l.lk <= w, JSON.stringify(l));
      }
      ck(`no console errors ${tag}`, !g.errors.some(e => !NOISE.test(e)), JSON.stringify(g.errors.filter(e => !NOISE.test(e)).slice(0, 3)));
    } catch (e) {
      ck(`probe ran to the end ${tag}`, false, e.message.split("\n")[0]);
    } finally { await g.close(); }
  }
}

for (const m of MODES) await (m === "phone" ? runPhone() : m === "fixes" ? runFixes() : run(m));
console.log(fail ? `\n${fail} of ${total} failed` : `\nall ${total} checks passed`);
process.exit(fail ? 1 : 0);
