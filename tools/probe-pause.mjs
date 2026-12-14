#!/usr/bin/env node
// node tools/probe-pause.mjs [--only=1440x900,844x390,390x844] [--modes=default,motion,lite]
// The pause screen in a real browser (UI Phase B, Task 1): behaviour only, no looks.
//  focus: Resume gets it on open; Tab and Shift+Tab stay inside #ps; Esc with a slider focused still resumes
//  keys:  Esc resumes once and shows the countdown; a second resume() in the same moment does nothing; Esc during the countdown pauses again, cleanly
//  confirm: Leave match and Restart run need two presses; a double click, a double Enter or a held Enter never confirms; 500 ms later the second press does; the arm lapses after 3 s
//  pad:   Start opens, B resumes; Start resumes and a held Start does not pause again; A on Leave twice 500 ms apart leaves, twice in 150 ms does not; d-pad steps a slider
//  map:   Esc with the map open closes only the map, focus goes in and comes back; Tab stays inside the map
//  tabs:  arrows, Home and End change the tab and the panel; every input stays in the DOM
//  custom battle: Resume calls CustomBattle.resume; no sideways scroll; no console errors
// Looks (Task 2), after the behaviour: at most one blurred panel in #ps (none on Low, reduced transparency and phones); Resume, Map, Restart, Leave whole inside the
//  viewport and 44 px tall on touch; every tab panel reachable and no control cut by the scroll edge or the pinned Resume bar; text contrast over the brightest world
//  pixel; reduced motion leaves no running animation 400 ms after open; only opacity and transform ever run; the orange focus ring on Resume, tabs, sliders, Leave;
//  open to the first frame under 120 ms; focus goes back to the power-up picker and the custom battle panel after Resume.
import { openGame } from "./lib/browser.mjs";

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1];
const VIEWS = [["1440x900", 1440, 900, false], ["844x390", 844, 390, true], ["390x844", 390, 844, true], ["375x667", 375, 667, true]];
const only = arg("only") ? arg("only").split(",") : null, modesWanted = (arg("modes") || "default,motion,lite,transparency").split(",");
let fail = 0, total = 0;
const ck = (name, ok, detail = "") => { total++; if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(60)} ${ok && detail.length > 160 ? detail.slice(0, 160) + "..." : detail}`); };

const start = (p, m) => p.evaluate(m => {
  if (typeof Title === "object" && state === "title") { try { Title.end(); } catch (e) {} }
  document.getElementById("arena-entry")?.remove();
  if (state !== "lobby") { try { quit(); } catch (e) {} }
  state = "lobby"; if (m === "parkour") pkPicked = true; startGame0(m);
}, m).then(() => p.waitForTimeout(m === "parkour" ? 900 : 500));
const info = p => p.evaluate(() => ({
  state, view, fz: P.fz, psHid: document.getElementById("ps").classList.contains("hid"),
  cdHid: document.getElementById("ps-cd").classList.contains("hid"), cd: document.querySelector("#ps-cd .cd-n").textContent,
  live: document.getElementById("ps-live").textContent, inPs: document.getElementById("ps").contains(document.activeElement),
  act: document.activeElement && (document.activeElement.id || document.activeElement.dataset.a || document.activeElement.tagName),
  armed: [...document.querySelectorAll("#pleave,#prestart")].filter(b => b.classList.contains("arm")).map(b => b.id),
}));
const visible = "n=>!!(n.offsetWidth||n.offsetHeight||n.getClientRects().length)";
const spy = (p, names) => p.evaluate(names => { window.__calls = {}; window.__orig = window.__orig || {}; for (const n of names) { window.__orig[n] = window.__orig[n] || window[n]; window.__calls[n] = 0; window[n] = (...a) => { window.__calls[n]++; }; } }, names);
const unspy = p => p.evaluate(() => { for (const n in window.__orig || {}) window[n] = window.__orig[n]; });
const calls = (p, n) => p.evaluate(n => window.__calls[n], n);


// ---------- looks (Task 2) ----------
const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const over = (fg, a, bg) => fg.map((c, i) => c * a + bg[i] * (1 - a));
const rgba = s => { const m = (s.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number); return { c: m.slice(0, 3), a: m.length > 3 ? m[3] : 1 }; };
const mapBlurCount = p => p.evaluate(() => [document.getElementById("mapov"), ...document.querySelectorAll("#mapov *")].filter(n => { const c = getComputedStyle(n); return (c.backdropFilter && c.backdropFilter !== "none") || (c.webkitBackdropFilter && c.webkitBackdropFilter !== "none"); }).length); // the pause map overlay is outside #ps
const blurCount = p => p.evaluate(() => [document.getElementById("ps"), ...document.querySelectorAll("#ps *")].filter(n => { const c = getComputedStyle(n); return (c.backdropFilter && c.backdropFilter !== "none") || (c.webkitBackdropFilter && c.webkitBackdropFilter !== "none"); }).length);
const reopen = p => p.evaluate(() => { P.fz = .02; if (state === "pause") resume(); }).then(() => p.waitForTimeout(150)).then(() => p.evaluate(() => { if (state !== "play") state = "play"; pauseGame(); })).then(() => p.waitForTimeout(450));

// the worst case under every text of #ps: the brightest 24 px block of the world with the pause UI hidden, taken through the scrim, the deck's brightness and its fill
async function contrast(p, tag, solid) {
  await p.addStyleTag({ content: "#ps,#ps-cd,.report-launcher{visibility:hidden!important}" });
  const png = (await p.screenshot()).toString("base64");
  await p.evaluate(() => [...document.querySelectorAll("style")].pop().remove());
  const world = await p.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    let best = [255, 255, 255], bl = -1; const B = 24, sx = img.width / innerWidth, sy = img.height / innerHeight;
    for (let yy = 0; yy + B <= innerHeight; yy += B) for (let xx = 0; xx + B <= innerWidth; xx += B) {
      const d = x.getImageData(xx * sx, yy * sy, B * sx, B * sy).data; let r = 0, g = 0, b = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const m = [r / n, g / n, b / n], L = .2126 * m[0] + .7152 * m[1] + .0722 * m[2]; if (L > bl) { bl = L; best = m; }
    }
    return best;
  }, png);
  const info = await p.evaluate(() => {
    const ps = document.getElementById("ps"), deck = ps.querySelector(".pdeck"), cs = getComputedStyle(deck), sb = getComputedStyle(ps, "::before").backgroundImage;
    const al = [...sb.matchAll(/rgba\(([^)]*)\)/g)].map(m => m[1].split(",").map(Number)), bf = (cs.backdropFilter.match(/brightness\(([\d.]+)\)/) || [0, 1])[1];
    const items = [];
    for (const [sel, large] of [["#pst", true], [".prun", false], [".pcap", false], [".pmeta .pill", false], [".pbtn.primary span", false], [".pbtn.primary kbd", false], ['[data-a="mapo"] span', false], ['[data-a="mapo"] kbd', false], ["#pleave span", false], [".ptabs button", false], [".ptabs button[aria-selected=true]", false], [".pgrp:not([hidden]) .sf>span", false], [".pkeys b", false], [".pkeys kbd", false], [".eyebrow", false]]) {
      for (const el of document.querySelectorAll("#ps " + sel)) {
        if (!(el.offsetWidth || el.offsetHeight)) continue;
        const layers = []; let n = el; while (n && !n.classList.contains("pdeck") && n !== ps) { const c = getComputedStyle(n); if (c.backgroundColor && !/rgba?\(0, 0, 0, 0\)/.test(c.backgroundColor)) layers.push(c.backgroundColor); if (n.classList && n.classList.contains("primary")) layers.push("rgb(242, 106, 10)"); n = n.parentElement; }
        items.push({ sel, large, color: getComputedStyle(el).color, layers, size: parseFloat(getComputedStyle(el).fontSize) });
      }
    }
    return { fill: cs.backgroundColor, blurred: cs.backdropFilter !== "none", bf: +bf, scrim: al.length ? Math.min(...al.map(a => a[3] ?? 1)) : 0, scrimRgb: al.length ? al[0].slice(0, 3) : [0, 0, 0], items };
  });
  const behind = over(info.scrimRgb, info.scrim, world);                     // the lightest part of the scrim over the brightest world pixel
  const base = info.blurred ? behind.map(v => v * info.bf) : behind;         // the deck brightens nothing: brightness(.8) darkens the blurred backdrop
  const f = rgba(info.fill), deck = over(f.c, f.a, base);
  let worst = 99, worstName = "";
  for (const it of info.items) {
    let bg = deck; for (const l of [...it.layers].reverse()) { const q = rgba(l); bg = over(q.c, q.a, bg); }
    const t = rgba(it.color), fg = over(t.c, t.a, bg), r = ratio(fg, bg), need = it.large || it.size >= 24 ? 3 : 4.5;
    if (r / need < worst) { worst = r / need; worstName = `${it.sel} ${r.toFixed(2)}:1 (need ${need})`; }
  }
  ck(`text contrast over the brightest world pixel (${world.map(Math.round)}) ${tag}`, worst >= 1, `${info.items.length} texts, worst ${worstName}${solid ? " (solid)" : ""}`);
}

async function looks(p, g, tag, mode, id, mobile) {
  await start(p, "waves"); await p.evaluate(() => pauseGame()); await p.waitForTimeout(500);
  const phone = mobile && (innerW(id) <= 700 || innerH(id) <= 700);
  // one blurred panel on a desktop with transparency, none on Low, reduced transparency and phones
  const want = mode === "lite" || mode === "transparency" || phone ? 0 : 1, got = await blurCount(p);
  ck(`blurred panels in #ps: ${want} expected ${tag}`, got === want, String(got));
  const mapGot = await mapBlurCount(p); // computed style counts even while the overlay is hidden
  ck(`blurred panels in #mapov: ${want ? "at most 1" : "none"} expected ${tag}`, want ? mapGot <= 1 : mapGot === 0, String(mapGot));
  const quest = await p.evaluate(() => { const q = document.getElementById("pq"); return { ok: !!q && !!q.querySelector(".qr") && !!q.querySelector('[data-a="pqtoggle"]'), blur: getComputedStyle(q).backdropFilter }; });
  ck(`#pq is a solid card with quests and its toggle ${tag}`, quest.ok && quest.blur === "none", JSON.stringify(quest));
  const toggle = await p.evaluate(() => { const b = document.querySelector('#pq [data-a="pqtoggle"]'), q = document.getElementById("pq"), was = q.classList.contains("closed"); b.click(); const now = q.classList.contains("closed"), exp = b.getAttribute("aria-expanded"); b.click(); return { was, now, exp, back: q.classList.contains("closed") }; });
  ck(`pqtoggle opens and closes the quest list ${tag}`, toggle.was !== toggle.now && toggle.back === toggle.was && toggle.exp === String(!toggle.now), JSON.stringify(toggle));
  if (mode === "transparency") { await contrast(p, tag, true); return; }
  // open to first interactive frame (sync work plus one frame), from a clean pause
  await p.evaluate(() => { P.fz = .02; resume(); }); await p.waitForTimeout(200);
  const t = await p.evaluate(() => new Promise(res => { if (state !== "play") state = "play"; const t0 = performance.now(); pauseGame(); const sync = performance.now() - t0; requestAnimationFrame(() => res({ sync, frame: performance.now() - t0, focus: document.activeElement && document.activeElement.dataset.a })); }));
  ck(`pause opens to the first frame in under 120 ms ${tag}`, t.frame < 120 && t.focus === "resume", JSON.stringify(t));
  // the pinned Resume (phone upright, position:fixed inside the deck) must not move while the deck animates: sample it frame by frame from the open
  await p.evaluate(() => { P.fz = .02; resume(); }); await p.waitForTimeout(200);
  const pin = await p.evaluate(() => new Promise(res => { if (state !== "play") state = "play"; pauseGame(); const r = document.querySelector('#ps [data-a="resume"]'), fixed = getComputedStyle(document.querySelector("#ps .pgo")).position === "fixed", tops = [r.getBoundingClientRect().top]; let n = 0;
    const tick = () => { tops.push(r.getBoundingClientRect().top); if (++n < 20) requestAnimationFrame(tick); else res({ fixed, tops: tops.map(Math.round), spread: Math.max(...tops) - Math.min(...tops), bottom: innerHeight - r.getBoundingClientRect().bottom }); }; requestAnimationFrame(tick); }));
  ck(`pinned Resume does not move during the open animation (phone upright) ${tag}`, !pin.fixed || pin.spread <= 1, JSON.stringify(pin));
  await p.waitForTimeout(450);
  // animations: reduced motion leaves none running 400 ms after open; otherwise only opacity and transform ever run
  const anims = () => p.evaluate(() => { const ok = ["opacity", "transform", "offset", "easing", "composite", "computedOffset"], ps = document.getElementById("ps"), cd = document.getElementById("ps-cd");
    return document.getAnimations().filter(a => { const t = a.effect && a.effect.target; return t && (ps.contains(t) || cd.contains(t)); }).map(a => ({ n: a.animationName || a.transitionProperty || "", t: a.effect.target.id || a.effect.target.className, props: [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !ok.includes(k)) })); });
  if (mode === "motion") {
    ck(`reduced motion: no running animation 400 ms after open ${tag}`, (await anims()).length === 0, JSON.stringify(await anims()));
    await p.evaluate(() => PauseUI.askLeave(() => {})); await p.waitForTimeout(150);
    ck(`reduced motion: the armed bar is static, full width, and the label states 3 s ${tag}`, await p.evaluate(() => { const b = document.getElementById("pleave"), a = getComputedStyle(b, "::after"), l = getComputedStyle(b.querySelector("span"), "::after").content; return b.getAnimations({ subtree: true }).length === 0 && new DOMMatrix(a.transform).a === 1 && /3 s/.test(l); }), "");
    await p.evaluate(() => PauseUI.disarm());
  } else {
    await p.evaluate(() => PauseUI.askLeave(() => {})); await p.waitForTimeout(100);
    const all = await anims();
    ck(`only opacity and transform ever run (drain bar armed) ${tag}`, all.every(a => a.props.length === 0) && (mode === "lite" || all.some(a => /pdrain/.test(a.n))), JSON.stringify(all));
    await p.evaluate(() => PauseUI.disarm());
  }
  // geometry: Resume, Map, Leave (Restart in parkour) whole inside the viewport, 44 px tall on touch, nothing under the pinned Resume bar
  if (mode === "default") {
    const geo = await p.evaluate(() => { const vw = innerWidth, vh = innerHeight, ps = document.getElementById("ps"); ps.scrollTop = 0;
      const touch = matchMedia("(pointer:coarse)").matches || document.documentElement.classList.contains("mobile-ui");
      return ["resume", "mapo", "pleave"].map(a => { const b = a === "pleave" ? document.getElementById("pleave") : document.querySelector(`#ps [data-a="${a}"]`), r = b.getBoundingClientRect(); return { a, in: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh, h: Math.round(r.height), touch }; }); });
    ck(`Resume, Map, Leave whole inside the viewport ${tag}`, geo.every(x => x.in), JSON.stringify(geo));
    const cap = await p.evaluate(() => { const c = document.querySelector("#ps .pcap"), r = c.getBoundingClientRect(), cs = getComputedStyle(c); return { text: c.textContent, vis: cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0, fs: parseFloat(cs.fontSize), in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, oneLine: r.height < parseFloat(cs.fontSize) * 2.6 }; });
    ck(`the 3 second countdown note is shown, 12 px or more, inside the viewport ${tag}`, /3 second/.test(cap.text) && cap.vis && cap.fs >= 12 && cap.in, JSON.stringify(cap));
    ck(`the map pills stay and the note is one line on a phone on its side ${tag}`, await p.evaluate(() => { const m = document.getElementById("pmeta"); const land = innerHeight <= 500 && innerWidth >= 560; return !!m.children.length && m.getBoundingClientRect().width > 0 && (!land || (document.querySelector("#ps .pcap").getBoundingClientRect().height < 24 && m.getBoundingClientRect().height < 40)); }), "");
    if (geo[0].touch) ck(`Resume, Map, Leave 44 px tall on touch ${tag}`, geo.every(x => x.h >= 44), JSON.stringify(geo.map(x => x.h)));
    // every tab: each control reachable, not cut by the scroll edge, not under the pinned Resume bar
    const cut = [];
    for (const k of ["controls", "audio", "display"]) {
      await p.evaluate(k => PauseUI.tab(k), k);
      cut.push(...await p.evaluate(k => { const ps = document.getElementById("ps"), pr = ps.getBoundingClientRect(), bar = getComputedStyle(document.querySelector("#ps .pgo")).position === "fixed" ? document.querySelector("#ps .pgo").getBoundingClientRect() : null, out = [];
        const vis = document.querySelector(`#ps-pan-${k}`); if (!vis || vis.hidden) return [`${k}: panel hidden`];
        for (const c of vis.querySelectorAll("input,select,button")) { c.scrollIntoView({ block: "center" }); const r = c.getBoundingClientRect(); const under = bar && r.bottom > bar.top && r.top < bar.bottom; if (r.top < pr.top - 1 || r.bottom > pr.bottom + 1 || r.left < 0 || r.right > innerWidth || under) out.push(`${k}:${c.dataset.i || c.dataset.a || c.id} ${Math.round(r.top)}-${Math.round(r.bottom)} of ${Math.round(pr.top)}-${Math.round(pr.bottom)}${under ? " under bar" : ""}`); }
        return out; }, k));
    }
    await p.evaluate(() => { PauseUI.tab("controls"); document.getElementById("ps").scrollTop = 0; });
    ck(`all three tab panels reachable, no control cut by the scroll edge ${tag}`, cut.length === 0, cut.join(" | "));
    // the orange focus ring (after a key press, so :focus-visible applies)
    const rings = [];
    await p.keyboard.press("Shift");
    for (const [name, sel, tab] of [["Resume", '#ps [data-a="resume"]', "controls"], ["Leave", "#pleave", "controls"], ["tab Controls", "#ps-tab-controls", "controls"], ["tab Audio", "#ps-tab-audio", "controls"], ["tab Display", "#ps-tab-display", "controls"], ["slider sens", "#sens", "controls"], ["slider ssens", "#ssens", "controls"], ["slider vol", '#ps [data-i="vol"]', "audio"], ["slider mvol", '#ps [data-i="mvol"]', "audio"], ["select gfx", '#ps [data-i="gfx"]', "display"]]) {
      await p.evaluate(t => PauseUI.tab(t), tab);
      rings.push(...await p.evaluate(([name, sel]) => { const el = document.querySelector(sel); el.focus(); const c = getComputedStyle(el); return c.outlineStyle !== "none" && c.outlineWidth === "2px" && c.outlineColor === "rgb(255, 122, 26)" && c.outlineOffset === "3px" ? [] : [`${name}: ${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor} off ${c.outlineOffset}`]; }, [name, sel]));
    }
    await p.evaluate(() => PauseUI.tab("controls"));
    ck(`orange focus ring on Resume, each tab, each slider, the select and Leave ${tag}`, rings.length === 0, rings.join(" | "));
    await contrast(p, tag, false);
    // parkour has the fourth action: all four whole inside the viewport, 44 px tall on touch, no vertical scroll needed on a phone on its side
    await start(p, "parkour"); await p.evaluate(() => pauseGame()); await p.waitForTimeout(450);
    const pk = await p.evaluate(() => { const ps = document.getElementById("ps"); ps.scrollTop = 0; const out = {}; for (const [k, sel] of [["resume", '#ps [data-a="resume"]'], ["map", '#ps [data-a="mapo"]'], ["restart", "#prestart"], ["leave", "#pleave"]]) { const r = document.querySelector(sel).getBoundingClientRect(); out[k] = [Math.round(r.top), Math.round(r.bottom), Math.round(r.height), r.top >= 0 && r.bottom <= innerHeight]; } return out; });
    ck(`parkour: Resume, Map, Restart run, Leave all inside the viewport ${tag}`, Object.values(pk).every(v => v[3]) && pk.restart[2] > 0, JSON.stringify(pk));
  }
}
const innerW = id => +id.split("x")[0], innerH = id => +id.split("x")[1];

async function run([id, w, h, mobile], mode) {
  const tier = mode === "lite" ? 3 : 1, tag = `${id} ${mode}`;
  const g = await openGame({ tier, width: w, height: h, mobile }), p = g.page;
  try {
    if (mode === "motion") await p.emulateMedia({ reducedMotion: "reduce" });
    if (mode === "transparency") {
      const c = await p.context().newCDPSession(p); await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
      if (!(await p.evaluate(() => matchMedia("(prefers-reduced-transparency:reduce)").matches))) { ck(`transparency emulation ${tag}`, true, "skipped: this Chromium cannot emulate it"); return; }
      await looks(p, g, tag, mode, id, mobile);
      ck(`no console errors ${tag}`, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 3)));
      return;
    }
    await start(p, "waves");
    // ---- open with Esc (keyboard) ----
    await p.keyboard.press("Escape"); await p.waitForTimeout(250);
    let s = await info(p);
    ck(`pause opens with focus on Resume ${tag}`, s.state === "pause" && !s.psHid && s.act === "resume" && s.inPs, JSON.stringify(s));
    const run1 = await p.evaluate(() => document.querySelector("#ps .prun").textContent);
    ck(`run line shows only real fields ${tag}`, /^Monster Rush( · Wave \d+)?( · \d+ kills?)?$/.test(run1) && !/NaN|undefined/.test(run1), run1);
    const sw = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, ps: document.getElementById("ps").scrollWidth - document.getElementById("ps").clientWidth }));
    ck(`no horizontal overflow ${tag}`, sw.doc <= 0 && sw.ps <= 1, JSON.stringify(sw));
    // ---- Tab trap ----
    let out = 0; for (let i = 0; i < 20; i++) { await p.keyboard.press("Tab"); if (!(await info(p)).inPs) out++; }
    ck(`Tab x20 stays inside #ps ${tag}`, out === 0, `escaped ${out}`);
    await p.focus('#ps [data-a="resume"]');
    await p.keyboard.press("Shift+Tab");
    const last = await p.evaluate(`(()=>{const l=MenuNav.focusOrder(document.getElementById("ps"),${visible}).at(-1);return{ok:document.activeElement===l,inPs:document.getElementById("ps").contains(document.activeElement),id:l&&(l.id||l.dataset.a||l.className)}})()`);
    ck(`Shift+Tab from Resume lands on the last control ${tag}`, last.ok && last.inPs, JSON.stringify(last));
    // ---- tabs ----
    await p.focus("#ps-tab-controls");
    const tabs = [];
    const snap = () => p.evaluate(() => ({ sel: [...document.querySelectorAll("#ps-tabs [role=tab]")].filter(t => t.getAttribute("aria-selected") === "true").map(t => t.dataset.v), vis: [...document.querySelectorAll("#ps [role=tabpanel]")].filter(x => !x.hidden).map(x => x.id.replace("ps-pan-", "")), foc: document.activeElement.dataset.v }));
    await p.keyboard.press("ArrowRight"); tabs.push(await snap());
    await p.keyboard.press("End"); tabs.push(await snap());
    await p.keyboard.press("ArrowRight"); tabs.push(await snap());
    await p.keyboard.press("ArrowLeft"); tabs.push(await snap());
    await p.keyboard.press("Home"); tabs.push(await snap());
    const want = ["audio", "display", "controls", "display", "controls"];
    ck(`tab keys: arrows change tab, panel switches ${tag}`, tabs.every((t, i) => t.sel.length === 1 && t.sel[0] === want[i] && t.vis.length === 1 && t.vis[0] === want[i] && t.foc === want[i]), JSON.stringify(tabs.map(t => t.sel[0])));
    const inputs = await p.evaluate(() => ["sens", "ssens"].every(i => document.getElementById(i)) && document.querySelectorAll('#ps [data-i="vol"],#ps [data-i="mvol"],#ps [data-i="gfx"],#ps [data-a="ads"]').length === 5);
    ck(`every settings input still exists (sens, ssens, vol, mvol, gfx, ads) ${tag}`, inputs, "");
    // ---- Esc from a focused slider still resumes ----
    await p.focus("#sens"); await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    s = await info(p);
    ck(`Esc with a slider focused resumes ${tag}`, s.state === "play" && s.psHid, JSON.stringify(s));
    // ---- Esc: once, countdown ----
    ck(`countdown shows in #ps-cd with the freeze running ${tag}`, s.fz > 0 && !s.cdHid && s.cd === "3" && /Resuming in 3/.test(s.live), JSON.stringify(s));
    if (mode === "default") {
      await p.waitForTimeout(60);
      ck(`numeral animates (transform and opacity only) ${tag}`, await p.evaluate(() => { const a = document.querySelector("#ps-cd .cd-n").getAnimations().filter(x => x.animationName === "cdpop"); return a.length === 1 && Object.keys(a[0].effect.getKeyframes().reduce((o, k) => Object.assign(o, k), {})).filter(k => !["offset", "easing", "composite", "computedOffset"].includes(k)).sort().join() === "opacity,transform"; }), "");
    }
    if (mode === "motion") ck(`no animation under reduced motion ${tag}`, await p.evaluate(() => document.getElementById("ps-cd").getAnimations({ subtree: true }).length === 0), "");
    const fz1 = await p.evaluate(() => { resume(); resume(); return P.fz; });
    ck(`a second resume() does not restart the freeze ${tag}`, fz1 <= s.fz + 1e-6, `${s.fz} -> ${fz1}`);
    // Esc during the countdown pauses again, cleanly; Esc again resumes
    await p.keyboard.press("Escape"); await p.waitForTimeout(120); s = await info(p);
    ck(`Esc during the countdown pauses, the countdown hides ${tag}`, s.state === "pause" && s.cdHid && s.act === "resume", JSON.stringify(s));
    await p.keyboard.press("Escape"); await p.waitForTimeout(120); s = await info(p);
    ck(`Esc again resumes once, countdown back ${tag}`, s.state === "play" && !s.cdHid && s.fz > 0, JSON.stringify(s));
    // the window loses focus mid-countdown: pause once, no stuck countdown; a second blur does nothing; one Esc resumes once
    await p.evaluate(() => dispatchEvent(new Event("blur"))); await p.waitForTimeout(120); s = await info(p);
    ck(`blur during the countdown pauses and hides the countdown ${tag}`, s.state === "pause" && s.cdHid && !s.psHid, JSON.stringify(s));
    await p.evaluate(() => dispatchEvent(new Event("blur"))); await p.waitForTimeout(80);
    await p.keyboard.press("Escape"); await p.waitForTimeout(120); s = await info(p);
    const fzB = s.fz;
    await p.evaluate(() => { resume(); });
    ck(`after blur: one resume, countdown back, no second resume ${tag}`, s.state === "play" && !s.cdHid && s.fz > 0 && (await p.evaluate(() => P.fz)) <= fzB + 1e-6, JSON.stringify(s));
    // the tab is hidden mid-countdown (js/11-main-loop.js attaches visibilitychange in its touch block only; a desktop tab switch is covered by blur above)
    if (mobile) {
      await p.evaluate(() => { Object.defineProperty(document, "hidden", { get: () => true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); delete document.hidden; });
      await p.waitForTimeout(120); s = await info(p);
      ck(`tab hidden during the countdown pauses, countdown hidden ${tag}`, s.state === "pause" && s.cdHid, JSON.stringify(s));
      await p.keyboard.press("Escape"); await p.waitForTimeout(120);
    }
    await p.keyboard.press("Escape"); await p.waitForTimeout(120);
    await p.evaluate(() => { P.fz = .02; }); await p.waitForTimeout(250); s = await info(p);
    ck(`countdown ends with the freeze ${tag}`, s.cdHid, JSON.stringify(s));
    // ---- Leave match: confirm ----
    await p.evaluate(() => pauseGame()); await p.waitForTimeout(150);
    await spy(p, ["quit"]);
    await p.focus("#pleave");
    await p.keyboard.press("Enter"); await p.waitForTimeout(60); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    s = await info(p);
    ck(`double Enter on Leave match does not leave, stays armed ${tag}`, (await calls(p, "quit")) === 0 && s.armed.join() === "pleave" && /again/i.test(s.live), JSON.stringify([await calls(p, "quit"), s]));
    ck(`armed label says press again ${tag}`, await p.evaluate(() => /Press again/.test(document.querySelector("#pleave span").textContent)), "");
    await p.waitForTimeout(500); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    ck(`second Enter after 500 ms leaves ${tag}`, (await calls(p, "quit")) === 1, String(await calls(p, "quit")));
    s = await info(p);
    ck(`armed state cleared after leaving ${tag}`, s.armed.length === 0 && await p.evaluate(() => document.querySelector("#pleave span").textContent === "Leave match"), JSON.stringify(s));
    await p.dblclick("#pleave"); await p.waitForTimeout(80);
    ck(`double click does not leave ${tag}`, (await calls(p, "quit")) === 1 && (await info(p)).armed.join() === "pleave", String(await calls(p, "quit")));
    await p.waitForTimeout(3300); s = await info(p);
    ck(`armed state clears after 3.2 s ${tag}`, s.armed.length === 0 && s.live === "" && await p.evaluate(() => document.querySelector("#pleave span").textContent === "Leave match"), JSON.stringify(s));
    // a held Enter: arms on the first press, the key repeat after the guard must not confirm
    await p.focus("#pleave"); await p.keyboard.down("Enter"); await p.waitForTimeout(550); await p.keyboard.down("Enter"); await p.waitForTimeout(80); await p.keyboard.down("Enter"); await p.waitForTimeout(80); await p.keyboard.up("Enter");
    ck(`held Enter never confirms ${tag}`, (await calls(p, "quit")) === 1 && (await info(p)).armed.join() === "pleave", String(await calls(p, "quit")));
    // another click disarms
    await p.click("#ps-tab-audio"); await p.waitForTimeout(60);
    ck(`a tab change disarms ${tag}`, (await info(p)).armed.length === 0, "");
    await p.click("#ps-tab-controls");
    await p.click("#pleave"); await p.waitForTimeout(60); await p.click("#ps-tab-display"); await p.waitForTimeout(60); await p.click("#pleave"); await p.waitForTimeout(500);
    ck(`click elsewhere between presses disarms (no leave) ${tag}`, (await calls(p, "quit")) === 1, String(await calls(p, "quit")));
    await p.waitForTimeout(3300);
    await unspy(p);
    // ---- party host: the armed label and live line say the match ends for everyone ----
    await spy(p, ["quit"]);
    await p.evaluate(() => { PT.on = true; Object.defineProperty(Net, "ready", { get: () => true, configurable: true }); Net.state = "hosting"; if (state !== "pause") pauseGame(); });
    await p.waitForTimeout(120); await p.focus("#pleave"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    s = await info(p);
    const hl = await p.evaluate(() => document.querySelector("#pleave span").textContent);
    ck(`party host: armed label says it ends for everyone ${tag}`, /end for everyone/i.test(hl) && /ends the match for everyone/.test(s.live) && (await calls(p, "quit")) === 0, JSON.stringify([hl, s.live]));
    await p.evaluate(() => { Net.state = "joined"; }); await p.keyboard.press("Tab"); await p.waitForTimeout(3300); await p.focus("#pleave"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    const gl = await p.evaluate(() => [document.querySelector("#pleave span").textContent, document.getElementById("ps-live").textContent]);
    ck(`party guest: plain "Press again to leave" ${tag}`, gl[0] === "Press again to leave" && !/everyone/.test(gl[1]), JSON.stringify(gl));
    await p.waitForTimeout(3300);
    await p.evaluate(() => { PT.on = false; Net.state = "idle"; delete Net.ready; });
    await unspy(p);
    // ---- the map ----
    await p.evaluate(() => { if (state !== "pause") pauseGame(); }); await p.waitForTimeout(120);
    await p.focus('#ps [data-a="mapo"]'); await p.keyboard.press("KeyM"); await p.waitForTimeout(120);
    let m = await p.evaluate(() => ({ open: !document.getElementById("mapov").classList.contains("hid"), inMap: document.getElementById("mapov").contains(document.activeElement), state }));
    ck(`M opens the map and focus goes into it ${tag}`, m.open && m.inMap && m.state === "pause", JSON.stringify(m));
    out = 0; for (let i = 0; i < 4; i++) { await p.keyboard.press("Tab"); if (!(await p.evaluate(() => document.getElementById("mapov").contains(document.activeElement)))) out++; }
    ck(`Tab stays inside the open map ${tag}`, out === 0, `escaped ${out}`);
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    m = await p.evaluate(() => ({ open: !document.getElementById("mapov").classList.contains("hid"), state, psHid: document.getElementById("ps").classList.contains("hid"), fz: P.fz, onMapBtn: document.activeElement.dataset.a === "mapo" }));
    ck(`Esc with the map open closes the map only ${tag}`, !m.open && m.state === "pause" && !m.psHid && m.onMapBtn, JSON.stringify(m));
    await p.keyboard.press("Escape"); await p.waitForTimeout(120); s = await info(p);
    ck(`the next Esc resumes ${tag}`, s.state === "play", JSON.stringify(s));
    // ---- Restart run: parkour only, two presses ----
    ck(`Restart run is hidden outside parkour ${tag}`, await p.evaluate(() => { pauseGame(); const b = document.getElementById("prestart"); const r = b.classList.contains("hid") || !b.offsetWidth; return r; }), "");
    await start(p, "parkour");
    await p.evaluate(() => { PK.st.t = 75.4; pauseGame(); }); await p.waitForTimeout(200);
    ck(`Restart run exists in parkour ${tag}`, await p.evaluate(() => document.getElementById("prestart").offsetWidth > 0 && mode === "parkour"), "");
    const prun = await p.evaluate(() => document.querySelector("#ps .prun").textContent);
    ck(`parkour run line shows the time ${tag}`, /^Parkour .+ 1:15$/.test(prun) || /^.+ · 1:15$/.test(prun), prun);
    await spy(p, ["startGame0"]);
    await p.focus("#prestart"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    s = await info(p);
    ck(`Restart run: first press only arms ${tag}`, (await calls(p, "startGame0")) === 0 && s.armed.join() === "prestart" && /Restart run again/.test(s.live), JSON.stringify(s));
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);
    ck(`Restart run: a second press inside 400 ms is ignored ${tag}`, (await calls(p, "startGame0")) === 0, "");
    await p.waitForTimeout(450); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
    ck(`Restart run: second press after the guard restarts once ${tag}`, (await calls(p, "startGame0")) === 1, String(await calls(p, "startGame0")));
    await unspy(p);
    // ---- gamepad ----
    await start(p, "waves");
    await p.evaluate(() => { window.__pad = { connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__pad]; dispatchEvent(new Event("gamepadconnected")); });
    await p.waitForTimeout(250);
    const tap = async (i, ms = 120, after = 160) => { await p.evaluate(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, i); await p.waitForTimeout(ms); await p.evaluate(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, i); await p.waitForTimeout(after); };
    await tap(9); s = await info(p);
    ck(`pad Start opens the pause menu ${tag}`, s.state === "pause" && s.act === "resume", JSON.stringify(s));
    await p.waitForTimeout(500);
    await tap(1); s = await info(p);
    ck(`pad B resumes ${tag}`, s.state === "play" && s.fz > 0 && !s.cdHid, JSON.stringify(s));
    await p.evaluate(() => { P.fz = 0; });
    // Start held through the opening does not resume at once
    await p.evaluate(() => { window.__pad.buttons[9] = { pressed: true, value: 1 }; }); await p.waitForTimeout(900); s = await info(p);
    ck(`a Start still held from opening does not resume ${tag}`, s.state === "pause", JSON.stringify(s));
    await p.evaluate(() => { window.__pad.buttons[9] = { pressed: false, value: 0 }; }); await p.waitForTimeout(300);
    await p.evaluate(() => { window.__pad.buttons[9] = { pressed: true, value: 1 }; }); await p.waitForTimeout(500); s = await info(p);
    ck(`pad Start resumes and a held Start does not pause again ${tag}`, s.state === "play", JSON.stringify(s));
    await p.evaluate(() => { window.__pad.buttons[9] = { pressed: false, value: 0 }; }); await p.waitForTimeout(250);
    await p.evaluate(() => { P.fz = .02; }); await p.waitForTimeout(100); await p.evaluate(() => pauseGame()); await p.waitForTimeout(400);
    // d-pad and A on a slider / Leave
    await p.click("#ps-tab-controls"); await spy(p, ["quit"]);
    await p.evaluate(() => document.getElementById("sens").focus()); const sv0 = await p.evaluate(() => +document.getElementById("sens").value);
    await tap(15); const sv1 = await p.evaluate(() => +document.getElementById("sens").value);
    ck(`pad d-pad right steps the focused slider ${tag}`, sv1 > sv0 && (await p.evaluate(() => S.sens)) === sv1, `${sv0} -> ${sv1}`);
    await p.evaluate(() => document.getElementById("ps-tab-controls").focus()); await tap(15); s = await snap();
    ck(`pad d-pad right on the tab row changes tab ${tag}`, s.sel[0] === "audio" && s.vis[0] === "audio", JSON.stringify(s));
    await p.evaluate(() => document.getElementById("pleave").focus());
    await tap(0, 100, 100); await tap(0, 100, 150);
    ck(`pad A twice within 400 ms does not leave ${tag}`, (await calls(p, "quit")) === 0 && (await info(p)).armed.join() === "pleave", String(await calls(p, "quit")));
    await p.waitForTimeout(3300);
    await tap(0, 100, 100); await p.waitForTimeout(500); await tap(0, 100, 150);
    ck(`pad A on Leave twice 500 ms apart leaves ${tag}`, (await calls(p, "quit")) === 1, String(await calls(p, "quit")));
    await unspy(p);
    // Start and B with the map open: the map closes first, the next press resumes once
    for (const [btn, name] of [[1, "B"], [9, "Start"]]) {
      await p.evaluate(() => { P.fz = .02; }); await p.waitForTimeout(100);
      await p.evaluate(() => { if (state !== "pause") pauseGame(); }); await p.waitForTimeout(450);
      await p.keyboard.press("KeyM"); await p.waitForTimeout(150);
      await tap(btn); const m1 = await p.evaluate(() => ({ open: !document.getElementById("mapov").classList.contains("hid"), state }));
      ck(`pad ${name} with the map open closes the map only ${tag}`, !m1.open && m1.state === "pause", JSON.stringify(m1));
      await tap(btn, 120, 40); const r1 = await p.evaluate(() => ({ state, fz: P.fz }));
      await tap(btn, 120, 40); const r2 = await p.evaluate(() => ({ state, fz: P.fz }));
      // B in a match is crouch (nothing); Start in a match is pause (the in-match rule), so it pauses again without restarting the freeze
      ck(`pad ${name} then resumes once, a second press does not restart it ${tag}`, r1.state === "play" && r1.fz > 0 && r2.state === (btn === 9 ? "pause" : "play") && r2.fz <= r1.fz + 1e-6, JSON.stringify([r1, r2]));
    }
    await p.evaluate(() => { window.__pad.connected = false; dispatchEvent(new Event("gamepaddisconnected")); delete navigator.getGamepads; });
    // ---- looks (Task 2) ----
    await looks(p, g, tag, mode, id, mobile);
    // ---- focus goes back to the power-up picker's first card after Resume ----
    await start(p, "waves");
    await p.evaluate(() => { offerPU(); });
    await p.waitForTimeout(250);
    await p.evaluate(() => { pauseGame(); }); await p.waitForTimeout(400);
    await p.click('#ps [data-a="resume"]'); await p.waitForTimeout(150);
    const pu = await p.evaluate(() => ({ state, on: document.activeElement && document.activeElement.classList.contains("puc"), inPicker: !!document.activeElement && !!document.activeElement.closest("#puov"), vis: !!(document.activeElement && document.activeElement.offsetWidth) }));
    ck(`Resume over the power-up picker puts focus on a card ${tag}`, pu.on && pu.inPicker && pu.vis, JSON.stringify(pu));
    await p.evaluate(() => { document.getElementById("puov")?.remove(); menuOpen = false; });
    // ---- custom battle path (last: it overrides CustomBattle); focus returns to the panel's first enabled button ----
    await start(p, "waves");
    await p.evaluate(() => { let panel = document.getElementById("custom-battle-ui"); if (!panel) { panel = document.createElement("div"); panel.id = "custom-battle-ui"; panel.innerHTML = '<button type="button" id="cb-fake" style="min-height:44px">Fake</button>'; document.body.appendChild(panel); }
      window.__cbr = 0; Object.defineProperty(CustomBattle, "active", { get: () => true, configurable: true }); CustomBattle.resume = () => { window.__cbr++; panel.hidden = false; panel.style.display = "block"; }; pauseGame(); });
    await p.waitForTimeout(120);
    const hid = await p.evaluate(() => document.getElementById("custom-battle-ui").hidden);
    await p.click('#ps [data-a="resume"]'); await p.waitForTimeout(80);
    ck(`custom battle pause path calls CustomBattle.resume ${tag}`, (await p.evaluate(() => window.__cbr)) === 1 && !(await p.evaluate(() => document.getElementById("ps-live").textContent.includes("Resuming"))), String(await p.evaluate(() => window.__cbr)));
    const cbf = await p.evaluate(() => ({ hid: document.getElementById("custom-battle-ui").hidden, inPanel: !!document.activeElement && !!document.activeElement.closest("#custom-battle-ui") }));
    ck(`custom battle: Resume hides nothing it should not, and focus returns to the panel ${tag}`, hid === true && cbf.hid === false && cbf.inPanel, JSON.stringify({ hid, ...cbf }));
    ck(`no console errors ${tag}`, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } catch (e) {
    ck(`probe ran to the end ${tag}`, false, e.message.split("\n")[0]);
  } finally { await g.close(); }
}

for (const v of VIEWS) {
  if (only && !only.includes(v[0])) continue;
  for (const m of modesWanted) await run(v, m);
}
console.log(fail ? `\n${fail} of ${total} failed` : `\nall ${total} checks passed`);
process.exit(fail ? 1 : 0);
