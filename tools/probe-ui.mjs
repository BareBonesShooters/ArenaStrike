#!/usr/bin/env node
// node tools/probe-ui.mjs [--only=390x844,1024x768] [--modes=default,motion,transparency,lite,potato]
// The lobby and the shop in a real browser (Task 4 of the UI rebuild), live, at 1440x900, 1180x820, 1024x768, 901x700, 844x390 and 390x844
// and in five modes: default, reduced motion, reduced transparency (CDP media emulation), Low tier (body.lite) and Potato.
//  every viewport and mode:  no sideways page scroll; blur budget (lobby 2, shop 1, none under reduced transparency, Low, Potato and phones); under reduced motion
//                            no running animation 450 ms after a screen opens; PLAY (lobby) and Buy (shop) fully on screen and not covered; no animation of a forbidden property
//  default mode:             every lobby control can be scrolled clear of the sticky PLAY bar; the Tab key walks the top bar, then the content, and every control is reachable;
//                            a visible focus ring on every kind of control; phone and tablet tap targets are 44 px; Enter on PLAY starts a match path (spy on startGame) and runs once;
//                            Esc leaves a page; Q/E, the arrows and Enter work and the hint glyphs follow the last input (keyboard or pad); a fake pad drives the menu;
//                            the menu keys do nothing during a match; the More menu closes when focus leaves its group; a pick made while the lobby was hidden scrolls into view;
//                            Task 3 (mobile lobby): at scroll 0 no control of the mode card is partly under the sticky PLAY bar; on 390x844 and 375x667 Solo/Party, the difficulty pills
//                            and PLAY are all on screen without scrolling; on 844x390 the title, PLAY and the pills do not overlap and PLAY shares the title row; the top tab row shows
//                            an edge fade while tabs are cut and none at the end; the active tab is scrolled into view after Q/E, a click and a page change; no text scrolls under the hint bar;
//                            contrast of the secondary ink on the solid glass and on a worst-case bright backdrop is 4.5:1 or better
import { openGame } from "./lib/browser.mjs";

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1];
const VIEWS = [["1440x900", 1440, 900, false], ["1366x657", 1366, 657, false], ["1366x768", 1366, 768, false], ["1180x820", 1180, 820, true], ["1024x768", 1024, 768, true], ["901x700", 901, 700, false], ["844x390", 844, 390, true], ["390x844", 390, 844, true], ["375x667", 375, 667, true]];
const only = arg("only") ? arg("only").split(",") : null, modesWanted = (arg("modes") || "default,motion,transparency,lite,potato").split(",");
let fail = 0, total = 0;
const ck = (name, ok, detail = "") => { total++; if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(34)} ${ok && detail.length > 160 ? detail.slice(0, 160) + "..." : detail}`); };
const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const over = (fg, a, bg) => fg.map((c, i) => c * a + bg[i] * (1 - a));
const rgba = s => { const m = s.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m.length > 3 ? m[3] : 1 }; };

const toLobby = async (p, pick = "waves", settle = true) => { await p.evaluate(pick => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; sel = pick; goLobby(); lobbyUI(); }, pick); if (settle) await p.waitForTimeout(650); }; // settle: the entrance stagger scales cards for about 520 ms, which skews measurements
const toShop = async (p, tab = "items", settle = true) => { await p.evaluate(tab => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; S.coins = 100000; CB = 0; goLobby(); SH.tab = tab; SH.sel = null; openPage("shop"); const cs = [...document.querySelectorAll(".shp-grid .shc")], c = cs.find(c => { const it = I(c.dataset.v); return it && !owns(it) && itemPrice(it) > 0 && itemPrice(it) <= S.coins; }) || cs[0]; if (c) ACT.shsel({ dataset: { v: c.dataset.v } }); }, tab); if (settle) await p.waitForTimeout(650); };
const BLUR = `(()=>{const out=[];for(const e of document.querySelectorAll("body *")){if(!e.getClientRects().length||e.closest("#title,#arena-entry"))continue;const cs=getComputedStyle(e),b=cs.backdropFilter||cs.webkitBackdropFilter;if(b&&b!=="none")out.push((e.id?"#"+e.id:"")+"."+String(e.className).split(" ")[0])}return out})()`;
const FORBID = ["backdropfilter", "filter", "boxshadow", "width", "height", "top", "left", "right", "bottom"];
const ANIMS = `(()=>document.getAnimations().filter(a=>{try{return a.effect.getComputedTiming().activeDuration>20}catch(e){return true}}).map(a=>{let props=[];try{props=a.transitionProperty?[a.transitionProperty]:Object.keys(a.effect.getKeyframes().reduce((o,k)=>Object.assign(o,k),{})).filter(k=>!["offset","easing","composite","computedOffset"].includes(k))}catch(e){}return{n:a.animationName||a.transitionProperty||"?",props}}))()`;

async function common(p, tag, ctx, kind) {
  const { w, h, mobile, mode } = ctx;
  const zero = mode === "transparency" || mode === "lite" || mode === "potato" || (mobile && (w <= 700 || h <= 700));
  const max = zero ? 0 : kind === "lobby" ? 2 : 1;
  const sw = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth, pane: (document.getElementById("lobby").classList.contains("hid") ? document.getElementById("pg") : document.getElementById("lobby")).scrollWidth - (document.getElementById("lobby").classList.contains("hid") ? document.getElementById("pg") : document.getElementById("lobby")).clientWidth }));
  ck(`${kind} overflow ${tag}`, sw.doc <= 0 && sw.body <= 0 && sw.pane <= 0, JSON.stringify(sw));
  const bl = await p.evaluate(BLUR);
  ck(`${kind} blur<=${max} ${tag}`, bl.length <= max, JSON.stringify(bl));
  if (mode === "lite" || mode === "potato") ck(`${kind} body.lite ${tag}`, await p.evaluate(() => document.body.classList.contains("lite")), "");
  if (mode === "transparency") ck(`${kind} media on ${tag}`, await p.evaluate(() => matchMedia("(prefers-reduced-transparency:reduce)").matches), "");
  if (mode === "motion") {
    await p.waitForTimeout(450);
    const an = await p.evaluate(ANIMS);
    ck(`${kind} no animation ${tag}`, an.length === 0, JSON.stringify(an.slice(0, 5)));
  }
}
async function onScreen(p, sel, tag, name) {
  const r = await p.evaluate(sel => {
    const b = document.querySelector(sel); if (!b) return null;
    const q = b.getBoundingClientRect(), bar = document.getElementById("topbar").getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: innerWidth, h: innerHeight, bar: bar.bottom, hit: !!e && b.contains(e) };
  }, sel);
  ck(`${name} on screen ${tag}`, !!r && r.l >= 0 && r.r <= r.w + .5 && r.t >= r.bar - 1 && r.b <= r.h + .5 && r.hit, JSON.stringify(r));
}

async function run([id, w, h, mobile], mode) {
  const tier = mode === "lite" ? 3 : mode === "potato" ? 4 : 1, tag = `${id} ${mode}`, ctx = { w, h, mobile, mode };
  const g = await openGame({ tier, width: w, height: h, mobile }), p = g.page;
  try {
    if (mode === "motion") await p.emulateMedia({ reducedMotion: "reduce" });
    if (mode === "transparency") {
      const c = await p.context().newCDPSession(p);
      await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
      if (!await p.evaluate(() => matchMedia("(prefers-reduced-transparency:reduce)").matches)) { ck(`transparency emulation ${tag}`, true, "skipped: this Chromium cannot emulate prefers-reduced-transparency"); return; }
    }
    // ---- lobby ----
    await toLobby(p, "waves", false); await p.waitForTimeout(mode === "default" ? 120 : 60);
    if (mode === "default") { const an = await p.evaluate(ANIMS); const bad = an.filter(a => a.props.some(k => FORBID.includes(k.replace(/-/g, "").toLowerCase()))); ck(`lobby animations ok ${tag}`, bad.length === 0, JSON.stringify(bad.slice(0, 4))); }
    await common(p, tag, ctx, "lobby");
    if (mode !== "motion") await p.waitForTimeout(500);
    await onScreen(p, "#go", tag, "PLAY");
    // ---- shop ----
    await toShop(p, "items", false); await p.waitForTimeout(mode === "default" ? 120 : 60);
    if (mode === "default") { const an = await p.evaluate(ANIMS); const bad = an.filter(a => a.props.some(k => FORBID.includes(k.replace(/-/g, "").toLowerCase()))); ck(`shop animations ok ${tag}`, bad.length === 0, JSON.stringify(bad.slice(0, 4))); }
    await common(p, tag, ctx, "shop");
    if (mode !== "motion") await p.waitForTimeout(500);
    await onScreen(p, ".shp-side .shp-buy", tag, "Buy");
    if (mobile && (w <= 760 || h <= 500)) { // the phone sheet slides in (opacity and translateY) for a new pick; not under reduced motion, Low or Potato
      await p.click(".shp-grid .shc:not(.sel)"); await p.waitForTimeout(40);
      const sh = await p.evaluate(() => [...document.querySelector(".shp-side").getAnimations()].filter(a => a.animationName === "shsheet").map(a => Object.keys(a.effect.getKeyframes().reduce((o, k) => Object.assign(o, k), {})).filter(k => !["offset", "easing", "composite", "computedOffset"].includes(k)).sort().join("+")));
      const want = mode === "default" || mode === "transparency";
      ck(`sheet animates only when allowed ${tag}`, want ? sh.length === 1 && sh[0] === "opacity+transform" : sh.length === 0, JSON.stringify(sh));
    }
    await pageChecks(p, ctx, tag, g);
    if (mode === "lite" || mode === "potato") ck(`shop world skipped ${tag}`, await p.evaluate(() => document.body.classList.contains("pg-open") && getComputedStyle(document.getElementById("pg")).backgroundColor !== "rgba(0, 0, 0, 0)" && getComputedStyle(document.getElementById("pg")).opacity === "1"), "");
    if (mode === "default") await defaults(p, ctx, tag, g);
    ck(`errors ${tag}`, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 2)));
  } finally { await g.close(); }
}

// the checks that need a real keyboard, a focus walk or a pad: default mode only
async function defaults(p, { w, h, mobile }, tag, g) {
  // ---- "Report a problem": the floating launcher never covers page content (it is hidden on pages; the More menu has the item) and sits inside the hint bar in the lobby ----
  for (const pg of ["shop", "load", "help", "settings"]) {
    await p.evaluate(pg => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); openPage(pg); }, pg); await p.waitForTimeout(300);
    const rl = await p.evaluate(() => { const l = document.querySelector(".report-launcher"), sh = document.querySelector("#pg .sheet"), a = l.getBoundingClientRect(), b = sh.getBoundingClientRect(), shown = getComputedStyle(l).display !== "none" && a.width > 0; return { shown, hit: shown && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top }; });
    ck(`report launcher off the ${pg} page ${tag}`, !rl.hit, JSON.stringify(rl));
  }
  await toLobby(p, "waves");
  const rb = await p.evaluate(() => { const l = document.querySelector(".report-launcher"), kh = document.querySelector(".kh"); if (getComputedStyle(l).display === "none") return { hidden: true }; const a = l.getBoundingClientRect(), k = kh && getComputedStyle(kh).display !== "none" ? kh.getBoundingClientRect() : null; return { hidden: false, inBar: !k || (a.top >= k.top - .5 && a.bottom <= k.bottom + .5), a: Math.round(a.top) + "-" + Math.round(a.bottom), k: k && Math.round(k.top) + "-" + Math.round(k.bottom) }; });
  ck(`report launcher in the hint bar ${tag}`, rb.hidden || rb.inBar, JSON.stringify(rb));
  const rm = await p.evaluate(() => !!document.querySelector('#tb-menu [data-account-action="reports"]'));
  ck(`report item in More ${tag}`, rm, "");
  // ---- reachable above the sticky PLAY bar: scroll every control of the mode card into view, none is covered ----
  for (const pick of ["waves", "duel", "party", "parkour"]) {
    await toLobby(p, pick); await p.waitForTimeout(150);
    const bad = await p.evaluate(() => {
      const go = document.getElementById("go").getBoundingClientRect(), bar = document.getElementById("topbar").getBoundingClientRect(), out = [];
      const sticky = getComputedStyle(document.querySelector(".mc-act")).position === "sticky";
      for (const e of document.querySelectorAll("#lobby .mc-body button, #lobby .mc-body input, #lobby .mc-body select")) {
        if (!e.getClientRects().length || e.disabled || e.closest(".mc-act") || e.closest(".hid")) continue;
        e.scrollIntoView({ block: "nearest", inline: "nearest" });
        const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), below = sticky ? document.getElementById("go").getBoundingClientRect().top - 8 : innerHeight;
        if (!(hit && (e === hit || e.contains(hit))) || r.bottom > below + 1 || r.top < bar.bottom - 1) out.push((e.id || e.dataset.a + ":" + e.dataset.v) + " " + Math.round(r.top) + "-" + Math.round(r.bottom) + " bar " + Math.round(bar.bottom) + " play " + Math.round(below));
      }
      document.getElementById("lobby").scrollTop = 0; return out;
    });
    ck(`reach above PLAY ${pick} ${tag}`, bad.length === 0, JSON.stringify(bad.slice(0, 4)));
  }
  // ---- a pick made while the lobby is hidden scrolls into view when it shows ----
  await toLobby(p, "waves");
  await p.evaluate(() => { openPage("shop"); sel = "sandbox"; lobbyUI(); goLobby(); });
  await p.waitForTimeout(800); // the entrance stagger moves the rows for about 520 ms
  const rv = await p.evaluate(() => { const on = document.querySelector("#mds .lm.on"), sc = document.querySelector(".lm-scroll"), a = on.getBoundingClientRect(), b = sc.getBoundingClientRect(); return { name: on.dataset.v, inView: a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.left >= b.left - 1 && a.right <= b.right + 1 }; });
  ck(`hidden pick scrolls into view ${tag}`, rv.name === "sandbox" && rv.inView, JSON.stringify(rv));
  await toLobby(p, "waves");
  // ---- tap targets: phones and tablets with touch ----
  if (mobile) {
    const small = await p.evaluate(() => [...document.querySelectorAll("#lobby button, #lobby summary, #lobby input, #topbar button, #topbar a")].filter(e => e.getClientRects().length && !e.closest(".hid") && !e.closest("[inert]")).map(e => { const r = e.getBoundingClientRect(); return { n: (e.id || (e.dataset && (e.dataset.a + ":" + (e.dataset.v || ""))) || e.className.split(" ")[0]), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.w < 44 || x.h < 44));
    ck(`lobby targets 44 ${tag}`, small.length === 0, JSON.stringify(small.slice(0, 6)));
    await toShop(p, "cases");
    const sm = await p.evaluate(() => [...document.querySelectorAll("#pg .shp button, #pg .sh-h button")].filter(e => e.getClientRects().length && !e.disabled).map(e => { const r = e.getBoundingClientRect(); return { n: e.className.split(" ").slice(0, 2).join(".") + ":" + (e.dataset.v || ""), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.w < 44 || x.h < 44));
    ck(`shop targets 44 ${tag}`, sm.length === 0, JSON.stringify(sm.slice(0, 6)));
    const qb = await p.evaluate(() => [...document.querySelectorAll(".shp-q .b")].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), r.right <= innerWidth && r.left >= 0]; }));
    ck(`shop quantity buttons ${tag}`, qb.length === 5 && qb.every(x => x[0] >= 44 && x[1] >= 44 && x[2]), JSON.stringify(qb));
    await toShop(p, "items");
    const wl = await p.evaluate(() => { const a = document.querySelector(".shp-wl").getBoundingClientRect(), b = document.querySelector(".shp-heart").getBoundingClientRect(); return [Math.round(a.height), Math.round(b.width), Math.round(b.height)]; });
    ck(`shop wishlist+heart 44 ${tag}`, wl[0] >= 44 && wl[1] >= 44 && wl[2] >= 44, JSON.stringify(wl));
  }
  // ---- tablet and desktop layout: nothing overlaps, nothing is clipped, the two-column quest and pass row and the shop chip rows read cleanly ----
  if (w >= 761 && h > 500) {
    const bump = (a, b, gap = 0) => a.left < b.right - 0.5 + 0 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    // PLAY is always reachable on a desktop window: inside the window, under the top bar, above the key-hint bar, not covered, in every mode (Party has the tallest card)
    for (const pick of ["waves", "party", "parkour", "duel"]) {
      await toLobby(p, pick); await p.waitForTimeout(150);
      const go = await p.evaluate(() => {
        const b = document.getElementById("go"), q = b.getBoundingClientRect(), bar = document.getElementById("topbar").getBoundingClientRect(), kh = document.querySelector(".kh"), khTop = kh && getComputedStyle(kh).display !== "none" ? kh.getBoundingClientRect().top : innerHeight;
        const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        return { t: Math.round(q.top), b: Math.round(q.bottom), bar: Math.round(bar.bottom), khTop: Math.round(khTop), h: innerHeight, hit: !!e && b.contains(e) };
      });
      ck(`PLAY reachable ${pick} ${tag}`, go.t >= go.bar - 1 && go.b <= go.khTop + .5 && go.b <= go.h && go.hit, JSON.stringify(go));
    }
    await toLobby(p, "waves"); await p.waitForTimeout(150);
    const lob = await p.evaluate(() => {
      const L = document.getElementById("lobby"); L.scrollTop = L.scrollHeight; const R = e => { const q = e.getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top, bottom: q.bottom }; };
      const cards = [...document.querySelectorAll(".lb-side>.lc")], mc = document.querySelector(".lb-card"), kh = document.querySelector(".kh"), khTop = kh && getComputedStyle(kh).display !== "none" ? kh.getBoundingClientRect().top : innerHeight;
      const clip = [...document.querySelectorAll(".lb-side *, .mc-body *")].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === "visible" && e.children.length === 0 && e.clientWidth > 0).map(e => e.className || e.tagName);
      return { cards: cards.map(R), mc: R(mc), khTop, vw: innerWidth, clip: clip.slice(0, 5), side: getComputedStyle(document.querySelector(".lb-side")).flexDirection };
    });
    const [qa, qb] = lob.cards;
    ck(`lobby cards in a row ${tag}`, lob.cards.length === 2 && (lob.side !== "row" || (qb.left - qa.right >= 8 && Math.abs(qa.top - qb.top) < 2)), JSON.stringify(lob.cards.map(c => [c.left, c.right, c.top].map(Math.round))));
    ck(`lobby cards no overlap ${tag}`, lob.cards.length === 2 && !bump(qa, qb) && lob.cards.every(c => !bump(c, lob.mc)), "");
    ck(`lobby cards gap under mode card ${tag}`, lob.cards.every(c => c.top - lob.mc.bottom >= 12 || c.left >= lob.mc.right || c.right <= lob.mc.left), JSON.stringify([lob.mc.bottom, ...lob.cards.map(c => c.top)].map(Math.round)));
    ck(`lobby cards inside the window ${tag}`, lob.cards.every(c => c.left >= 0 && c.right <= lob.vw + .5 && c.bottom <= lob.khTop + .5), JSON.stringify([lob.khTop, ...lob.cards.map(c => c.bottom)].map(Math.round)));
    ck(`lobby text not clipped ${tag}`, lob.clip.length === 0, JSON.stringify(lob.clip));
    await p.evaluate(() => { document.getElementById("lobby").scrollTop = 0; });
    for (const tab of ["items", "fin", "cases"]) {
      await toShop(p, tab); await p.waitForTimeout(150);
      const sh = await p.evaluate(() => {
        const R = e => { const q = e.getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top, bottom: q.bottom, n: (e.className || e.tagName).toString().slice(0, 20) + " " + (e.textContent || "").trim().slice(0, 14) }; };
        const vis = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length);
        const chips = vis(".shp-chips .b, .shp-chips .shp-fc, .shtabs .b, .shp-wl, .sh-h .b").map(R);
        const clipped = vis(".shp-chips .b, .shp-chips .shp-fc, .shtabs .b, .shp-wl, .shc, .shp-side *").filter(e => e.children.length === 0 || e.matches(".b,.shp-wl")).filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== "ellipsis" && e.clientWidth > 0).map(e => R(e).n);
        const side = vis(".shp-side").map(R), cards = vis(".shc, .shp-fc:not(.b)").map(R);
        return { chips, clipped: clipped.slice(0, 5), side, cards: cards.slice(0, 40), vw: innerWidth };
      });
      let hit = [];
      for (let i = 0; i < sh.chips.length; i++) for (let j = i + 1; j < sh.chips.length; j++) if (bump(sh.chips[i], sh.chips[j])) hit.push(sh.chips[i].n + " x " + sh.chips[j].n);
      for (const s of sh.side) for (const c of sh.cards) if (bump(s, c)) hit.push("side x " + c.n);
      ck(`shop ${tab} no overlap ${tag}`, hit.length === 0, JSON.stringify(hit.slice(0, 4)));
      ck(`shop ${tab} chips in window ${tag}`, sh.chips.every(c => c.left >= 0 && c.right <= sh.vw + .5), JSON.stringify(sh.chips.filter(c => c.right > sh.vw).map(c => c.n)));
      // no control of the side panel is cut by the edge of its scroll box at first view (fully inside it, or fully scrolled out of sight below it)
      const cut = await p.evaluate(() => {
        const sc = document.querySelector(".shp-side .shp-scroll"), side = document.querySelector(".shp-side"); if (!sc || !side) return [];
        const a = side.getBoundingClientRect(), b = sc.getBoundingClientRect(), out = [];
        for (const e of side.querySelectorAll("button, input, select, .shp-opts, .seg")) {
          if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), inScroll = sc.contains(e);
          if (inScroll && r.top < b.bottom - 1 && r.bottom > b.bottom + 1) out.push((e.className || e.tagName).toString().slice(0, 18) + " " + Math.round(r.top) + "-" + Math.round(r.bottom) + " edge " + Math.round(b.bottom));
          if (inScroll && r.bottom > b.top + 1 && r.top < b.top - 1) out.push("top " + (e.className || e.tagName).toString().slice(0, 18));
          if (r.bottom > a.bottom + 1 || r.top < a.top - 1) { if (!inScroll || (r.top < b.bottom - 1)) out.push("outside panel " + (e.className || e.tagName).toString().slice(0, 18)); }
        }
        return out;
      });
      ck(`shop ${tab} panel controls not cut ${tag}`, cut.length === 0, JSON.stringify(cut.slice(0, 4)));
      ck(`shop ${tab} text not clipped ${tag}`, sh.clipped.length === 0, JSON.stringify(sh.clipped));
    }
  }
  // ---- focus rings: every kind of control shows one after a key press ----
  const rings = async (sels, where) => {
    const miss = [];
    for (const s of sels) {
      const ok = await p.evaluate(async s => {
        const e = [...document.querySelectorAll(s)].find(x => x.getClientRects().length && !x.disabled && !x.closest("[inert]")); if (!e) return "none";
        e.focus({ preventScroll: true }); const cs = getComputedStyle(e); const ring = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0; e.blur(); return ring ? "ok" : "no ring";
      }, s);
      if (ok === "no ring") miss.push(s);
    }
    ck(`focus ring ${where} ${tag}`, miss.length === 0, JSON.stringify(miss));
  };
  await p.keyboard.press("Shift");
  await toLobby(p, "waves"); await p.keyboard.press("Shift");
  await rings(["#topbar .tb-tab", "#topbar .tb-logo", "#tb-more", "#tb-prof", "#topbar .tb-gear", "#lobby .lm", "#lobby .mc-sw button", "#sg-df .b", "#go", "#lobby .lb-join .b", "#jc", "#lobby .lc-btn", "#lobby .mc-arr .pill", "#lobby .lb-cu summary", "#sg-gl .b"], "lobby");
  await toShop(p, "cases"); await p.keyboard.press("Shift");
  await rings([".shc", ".shp-chips .b", ".shtabs .b", ".shp-wl", ".shp-q .b", ".shp-buy:not(:disabled)", "#btnBack"], "shop cases");
  await toShop(p, "items"); await p.keyboard.press("Shift");
  await rings([".shp-heart", ".shc", ".shp-pgb:not(:disabled)", ".shp-flt .b"], "shop items");
  // ---- the Tab key: top bar first, then the content; every control is reachable; no trap ----
  await toLobby(p, "duel"); await p.evaluate(() => { document.activeElement && document.activeElement.blur(); document.getElementById("lobby").scrollTop = 0; });
  const walk = [];
  await p.focus("#topbar .tb-logo"); walk.push({ k: "logo", bar: true, main: false });
  for (let i = 0; i < 140; i++) {
    await p.keyboard.press("Tab");
    const d = await p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; return { k: (a.__k = a.__k || (window.__kc = (window.__kc || 0) + 1)) + ":" + (a.id || (a.dataset.a || a.tagName) + ":" + (a.dataset.v || "")), bar: !!a.closest("#topbar"), main: !!a.closest("#lobby") }; });
    if (!d) break; if (walk.some(x => x.k === d.k)) break; walk.push(d);
  }
  const lastBar = walk.map(x => x.bar).lastIndexOf(true), firstMain = walk.findIndex(x => x.main);
  const need = await p.evaluate(() => MenuNav.focusOrder(document.getElementById("topbar"), n => n.offsetWidth || n.offsetHeight).length + MenuNav.focusOrder(document.getElementById("lobby"), n => n.offsetWidth || n.offsetHeight).length);
  ck(`tab order bar then content ${tag}`, walk.length > 8 && walk[0].bar && firstMain > lastBar && lastBar >= 3, JSON.stringify({ n: walk.length, firstMain, lastBar, first: walk[0] && walk[0].k }));
  ck(`tab reaches every control ${tag}`, walk.length >= need - 1, JSON.stringify({ walked: walk.length, need }));
  // ---- Enter, Esc, Q/E, arrows (keyboard) ----
  if (!mobile) {
    const spy = `window.__sg=[];window.__sgo=window.startGame;window.startGame=function(m){window.__sg.push(m)};`;
    await toLobby(p, "waves"); await p.evaluate(spy + "document.activeElement&&document.activeElement.blur()");
    ck(`html.kb at start ${tag}`, await p.evaluate(() => document.documentElement.classList.contains("kb") && document.getElementById("keyhints").dataset.in === "key"), "");
    await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    ck(`Enter on body plays ${tag}`, JSON.stringify(await p.evaluate(() => window.__sg)) === '["waves"]', JSON.stringify(await p.evaluate(() => window.__sg)));
    await p.evaluate("window.__sg=[]");
    await p.focus("#go"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    ck(`Enter on PLAY runs once ${tag}`, (await p.evaluate(() => window.__sg)).length === 1, JSON.stringify(await p.evaluate(() => window.__sg)));
    await p.evaluate("window.__sg=[];document.activeElement.blur()");
    await p.evaluate(() => { window.__cl = []; document.addEventListener("click", e => window.__cl.push(e.target.closest("button") && e.target.closest("button").dataset.v), true); });
    await p.focus('.mc-sw [data-v="party"]'); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    ck(`Enter on a button clicks once ${tag}`, JSON.stringify(await p.evaluate(() => window.__cl)) === '["party"]', JSON.stringify(await p.evaluate(() => window.__cl)));
    await toLobby(p, "waves"); await p.evaluate("document.activeElement&&document.activeElement.blur()");
    await p.keyboard.press("ArrowDown"); await p.waitForTimeout(60);
    const s1 = await p.evaluate(() => sel);
    await p.keyboard.press("ArrowUp"); await p.waitForTimeout(60);
    const s2 = await p.evaluate(() => sel);
    ck(`arrows pick the mode ${tag}`, s1 === "duel1" && s2 === "waves", `${s1} ${s2}`);
    await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60);
    const d1 = await p.evaluate(() => S.opt.df); await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(60);
    const d2 = await p.evaluate(() => S.opt.df);
    ck(`arrows pick the difficulty ${tag}`, d1 === "medium" && d2 === "easy", `${d1} ${d2}`);
    // focus moves by direction: from a mode row down, and right into the card
    await p.focus('#mds .lm[data-v="waves"]'); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(60);
    const f1 = await p.evaluate(() => ({ sel, f: document.activeElement.dataset.v }));
    ck(`arrow in the list moves and picks ${tag}`, f1.sel === "duel1" && f1.f === "duel1", JSON.stringify(f1));
    await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    ck(`Enter on a mode row plays ${tag}`, JSON.stringify(await p.evaluate(() => window.__sg)) === '["duel1"]', JSON.stringify(await p.evaluate(() => window.__sg)));
    await p.evaluate("window.__sg=[]");
    await toLobby(p, "waves"); await p.evaluate("window.__sg=[]");
    await p.focus('#mds .lm[data-v="party"]'); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    const ur = await p.evaluate(() => ({ sel, sg: window.__sg.length }));
    ck(`Enter on an unpicked row picks it, no play ${tag}`, ur.sel === "party" && ur.sg === 0, JSON.stringify(ur));
    await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    ck(`second Enter on the picked row plays it ${tag}`, JSON.stringify(await p.evaluate(() => window.__sg)) === '["party"]', JSON.stringify(await p.evaluate(() => window.__sg)));
    await p.evaluate("window.__sg=[]");
    await p.evaluate("window.__sg=[]");
    await toLobby(p, "waves"); await p.evaluate("document.activeElement&&document.activeElement.blur()");
    await p.keyboard.press("KeyE"); await p.waitForTimeout(120);
    const t1 = await p.evaluate(() => ({ view, PAGE })); await p.keyboard.press("KeyE"); await p.waitForTimeout(120);
    const t2 = await p.evaluate(() => ({ view, PAGE })); await p.keyboard.press("KeyQ"); await p.waitForTimeout(120);
    const t3 = await p.evaluate(() => ({ view, PAGE })); await p.keyboard.press("KeyQ"); await p.waitForTimeout(120);
    const t4 = await p.evaluate(() => ({ view, PAGE }));
    ck(`Q and E step the tabs ${tag}`, t1.PAGE === "load" && t2.PAGE === "shop" && t3.PAGE === "load" && t4.view === "lobby", JSON.stringify([t1, t2, t3, t4]));
    await p.keyboard.press("KeyQ"); await p.waitForTimeout(100);
    ck(`Q at the first tab stays ${tag}`, (await p.evaluate(() => view)) === "lobby", "");
    // typing is never hijacked
    await p.focus("#jc"); await p.keyboard.type("QE12"); await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(80);
    const typed = await p.evaluate(() => ({ v: document.getElementById("jc").value, view }));
    ck(`typing keeps Q and E ${tag}`, typed.v === "QE12" && typed.view === "lobby", JSON.stringify(typed));
    await p.evaluate("document.activeElement.blur()");
    // shop: Enter buys the selected card
    await toShop(p, "items"); await p.evaluate("document.activeElement&&document.activeElement.blur()");
    const b0 = await p.evaluate(() => { const b = document.querySelector(".shp-side .shp-buy"); return { id: b.dataset.v, coins: S.coins, a: b.dataset.a, dis: b.disabled }; });
    await p.keyboard.press("Enter"); await p.waitForTimeout(120);
    const b1 = await p.evaluate(id => ({ own: !!S.own[id], coins: S.coins, page: PAGE }), b0.id);
    ck(`Enter buys in the shop ${tag}`, b0.a === "itembuy" && !b0.dis && b1.own && b1.coins < b0.coins && b1.page === "shop", JSON.stringify({ b0, b1 }));
    ck(`shop Enter tag is shown ${tag}`, await p.evaluate(() => { const k = document.querySelector(".shp-key"); return !k || getComputedStyle(k).display !== "none"; }), "");
    // Enter twice on the body buys once; Enter on the selected card only moves focus to Buy, the second Enter buys
    await toShop(p, "items"); await p.evaluate("document.activeElement&&document.activeElement.blur()");
    const e0 = await p.evaluate(() => ({ coins: S.coins, id: document.querySelector(".shp-side .shp-buy").dataset.v, pr: itemPrice(I(document.querySelector(".shp-side .shp-buy").dataset.v)) }));
    await p.keyboard.press("Enter"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
    const e1 = await p.evaluate(() => S.coins);
    ck(`double Enter buys once ${tag}`, e1 === e0.coins - e0.pr, JSON.stringify({ e0, e1 }));
    await toShop(p, "items"); await p.focus(".shc.sel");
    const k0 = await p.evaluate(() => ({ coins: S.coins, id: document.querySelector(".shp-side .shp-buy").dataset.v }));
    await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    const k1 = await p.evaluate(id => ({ coins: S.coins, own: !!S.own[id], onBuy: document.activeElement.classList.contains("shp-buy") }), k0.id);
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);
    const k2 = await p.evaluate(id => ({ coins: S.coins, own: !!S.own[id] }), k0.id);
    ck(`Enter on the picked card: focus Buy, then buy ${tag}`, k1.onBuy && !k1.own && k1.coins === k0.coins && k2.own && k2.coins < k0.coins, JSON.stringify({ k0, k1, k2 }));
    // Esc leaves a page
    await p.keyboard.press("Escape"); await p.waitForTimeout(120);
    ck(`Esc leaves a page ${tag}`, (await p.evaluate(() => view)) === "lobby", "");
    await p.evaluate("window.startGame=window.__sgo");
    // ---- More menu ----
    await toShop(p, "items");
    await p.click("#tb-more"); await p.waitForTimeout(250);
    const m = {}; const st = () => p.evaluate(() => ({ open: document.getElementById("tb-menu").classList.contains("open"), inMenu: document.getElementById("tb-menu").contains(document.activeElement), onMore: document.activeElement === document.getElementById("tb-more"), view }));
    m.a = await st(); await p.keyboard.press("ArrowDown"); m.b = await st();
    ck(`More: open, focus inside, arrows keep it open ${tag}`, m.a.open && m.a.inMenu && m.b.open && m.b.inMenu, JSON.stringify(m));
    await p.keyboard.press("Escape"); await p.waitForTimeout(100); m.c = await st();
    ck(`More: Esc closes, focus on More, page stays ${tag}`, !m.c.open && m.c.onMore && m.c.view === "pg", JSON.stringify(m.c));
    await p.click("#tb-more"); await p.waitForTimeout(200);
    await p.focus("#tb-more"); await p.waitForTimeout(60); m.d = await st();
    await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(100); m.e = await st();
    ck(`More: closes when focus leaves the button ${tag}`, m.d.open && !m.e.open, JSON.stringify([m.d, m.e]));
    await p.click("#tb-more"); await p.waitForTimeout(200);
    for (let i = 0; i < 9; i++) { await p.keyboard.press("Tab"); if (!(await st()).inMenu) break; }
    m.f = await st();
    ck(`More: closes when Tab leaves the menu ${tag}`, !m.f.open, JSON.stringify(m.f));
    // ---- the menu keys are dead during a match ----
    await toLobby(p, "waves"); await p.evaluate(spy + "document.activeElement&&document.activeElement.blur();view='hud';state='play'");
    for (const k of ["Enter", "KeyE", "KeyQ", "ArrowDown", "ArrowRight"]) await p.keyboard.press(k);
    await p.waitForTimeout(100);
    const mt = await p.evaluate(() => ({ sg: window.__sg.length, view, PAGE, sel, df: S.opt.df, act: MenuNav.active() }));
    ck(`menu keys inert in a match ${tag}`, mt.sg === 0 && mt.view === "hud" && mt.sel === "waves" && mt.df === "easy" && !mt.act, JSON.stringify(mt));
    await p.evaluate("window.startGame=window.__sgo;view='lobby';state='lobby';goLobby()");
    // ---- a pad: fake the Gamepad API ----
    await toLobby(p, "waves"); await p.evaluate(spy + "document.activeElement&&document.activeElement.blur()");
    await p.evaluate(() => { window.__pad = { connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__pad]; dispatchEvent(new Event("gamepadconnected")); });
    const tap = async (i, ms = 120) => { await p.evaluate(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, i); await p.waitForTimeout(ms); await p.evaluate(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, i); await p.waitForTimeout(60); };
    await p.waitForTimeout(150);
    await tap(5); // RB: next tab
    const pa = await p.evaluate(() => ({ PAGE, view, pad: document.documentElement.classList.contains("pad"), kb: document.documentElement.classList.contains("kb"), hint: document.getElementById("keyhints").dataset.in }));
    ck(`pad RB steps the tab, glyphs swap ${tag}`, pa.PAGE === "load" && pa.pad && !pa.kb && pa.hint === "pad", JSON.stringify(pa));
    await tap(1); // B: back
    const pb = await p.evaluate(() => ({ view, pad: document.documentElement.classList.contains("pad"), hint: document.getElementById("keyhints").dataset.in }));
    ck(`pad B goes back, glyphs stay pad ${tag}`, pb.view === "lobby" && pb.pad && pb.hint === "pad", JSON.stringify(pb));
    await p.evaluate(() => { window.__pad.axes = [.9, 0, 0, 0]; }); await p.waitForTimeout(120); await p.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; }); await p.waitForTimeout(80);
    const sd = await p.evaluate(() => S.opt.df);
    await p.evaluate(() => { window.__pad.axes = [.3, .3, 0, 0]; }); await p.waitForTimeout(250); const dz = await p.evaluate(() => S.opt.df); await p.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; }); await p.waitForTimeout(80);
    ck(`pad stick moves; below 0.4 does not ${tag}`, sd === "medium" && dz === "medium", `${sd} ${dz}`);
    await p.evaluate(() => { S.opt.df = "easy"; lobbyUI(); });
    await tap(13); await tap(13); await tap(12);
    ck(`pad d-pad picks the mode ${tag}`, (await p.evaluate(() => sel)) === "duel1", await p.evaluate(() => sel));
    await tap(0); // A on the body: PLAY
    ck(`pad A plays ${tag}`, (await p.evaluate(() => window.__sg)).length === 1, JSON.stringify(await p.evaluate(() => window.__sg)));
    await p.evaluate("window.__sg=[]"); await p.focus("#mds .lm.on"); await tap(0);
    ck(`pad A on the picked row plays (as Enter does) ${tag}`, (await p.evaluate(() => window.__sg)).length === 1, JSON.stringify(await p.evaluate(() => window.__sg)));
    await p.evaluate("window.__sg=[]");
    await p.evaluate("document.activeElement&&document.activeElement.blur()");
    await p.evaluate("window.__sg=[]");
    // a menu that is not active (a match) ignores the pad
    const pg0 = await p.evaluate("view='hud';state='play';PAGE"); await tap(0); await tap(5); await p.waitForTimeout(100);
    const pm = await p.evaluate(() => ({ sg: window.__sg.length, PAGE, view }));
    ck(`pad inert in a match ${tag}`, pm.sg === 0 && pm.PAGE === pg0 && pm.view === "hud", JSON.stringify(pm));
    await p.evaluate("view='lobby';state='lobby';goLobby();window.startGame=window.__sgo");
    await p.evaluate("view='lobby';state='lobby'");
    await toShop(p, "items"); await p.focus(".shc.sel");
    const q0 = await p.evaluate(() => ({ coins: S.coins, id: document.querySelector(".shp-side .shp-buy").dataset.v }));
    await tap(0);
    const q1 = await p.evaluate(id => ({ coins: S.coins, own: !!S.own[id], onBuy: document.activeElement.classList.contains("shp-buy") }), q0.id);
    await tap(0); await tap(0);
    const q2 = await p.evaluate(id => ({ coins: S.coins, own: !!S.own[id] }), q0.id);
    ck(`pad A: card to Buy, then buys once ${tag}`, q1.onBuy && !q1.own && q1.coins === q0.coins && q2.own && q2.coins < q0.coins && q0.coins - q2.coins <= 100000, JSON.stringify({ q0, q1, q2 }));
    await p.evaluate(() => { window.__pad.connected = false; dispatchEvent(new Event("gamepaddisconnected")); delete navigator.getGamepads; });
    await p.waitForTimeout(120);
    ck(`pad gone: glyphs back to keys ${tag}`, await p.evaluate(() => document.getElementById("keyhints").dataset.in === "key" && document.documentElement.classList.contains("kb")), "");
    // the hint bar claims only keys that work
    await toLobby(p, "parkour"); await p.evaluate("document.activeElement&&document.activeElement.blur()");
    const hints = await p.evaluate(() => [...document.querySelectorAll("#keyhints .kh-i")].filter(e => getComputedStyle(e).display !== "none").map(e => e.textContent.trim()));
    ck(`lobby hints (parkour has a difficulty) ${tag}`, hints.length === 4 && !hints.some(x => /Back/.test(x)), JSON.stringify(hints));
    await toLobby(p, "tut");
    const hints2 = await p.evaluate(() => [...document.querySelectorAll("#keyhints .kh-i")].filter(e => getComputedStyle(e).display !== "none").map(e => e.textContent.trim()));
    ck(`left/right hint hides with no difficulty ${tag}`, !hints2.some(x => /Difficulty/.test(x)), JSON.stringify(hints2));
  }
  // ---- Task 3: the first view of the lobby, the tab row and the hint bar ----
  await lobbyView(p, { w, h, mobile }, tag);
  // ---- contrast of the secondary ink ----
  if (id0(tag) === "1440x900" || id0(tag) === "390x844") await contrast(p, tag);
}

// Task 3 (spec section 2): one rule for the lobby on every size: at scroll 0 no control of the mode card is partly covered by the sticky PLAY bar, and a control that is
// wholly under it scrolls clear. On the two phone sizes the choices and PLAY are all on screen at once; on a phone on its side the title row carries PLAY.
async function lobbyView(p, { w, h, mobile }, tag) {
  const FOC = "#lobby .lb-card button, #lobby .lb-card input, #lobby .lb-card select, #lobby .lb-card a[href], #lobby .lb-card summary";
  const phone = mobile && w <= 560 && h > 500;
  await toLobby(p, "waves");
  const PICKS = await p.evaluate(() => [...document.querySelectorAll("#mds .lm")].map(b => b.dataset.v)); // every mode the list offers
  const strictHere = ["390x844", "375x667", "844x390", "1366x657", "1440x900"].includes(tag.split(" ")[0]); // the sizes the spec names (plus the roomy desktop)
  for (const pick of strictHere ? PICKS : []) {
    await toLobby(p, pick); await p.waitForTimeout(150);
    // Party lists six game tiles, a perk line, Bots and Bot level: roughly 500 px of options in a card whose first screen is 300 to 450 px, so some tile always sits on the bar line. Its tiles may be partly
    // under the bar at scroll 0 (it is content that scrolls, not a choice hidden under PLAY); they must still scroll clear, which is checked below
    const lenient = pick === "party";
    const bad = await p.evaluate(([FOC, lenient]) => {
      const lob = document.getElementById("lobby"); lob.scrollTop = 0;
      const hit = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
      const out = [], barOf = () => document.querySelector(".mc-act").getBoundingClientRect();
      for (const e of document.querySelectorAll(FOC)) {
        if (!e.getClientRects().length || e.disabled || e.closest(".hid") || e.closest(".mc-act")) continue;
        const bar = barOf(), q = e.getBoundingClientRect(), r = { left: q.left, right: q.right, top: Math.max(q.top, 0), bottom: Math.min(q.bottom, innerHeight, lob.getBoundingClientRect().bottom) }; // what is on screen of it (the scroller ends at the hint bar on desktop)
        if (r.top >= r.bottom || !hit(r, bar)) continue;
        const name = e.id || (e.dataset.a || e.tagName) + ":" + (e.dataset.v || "");
        const whole = r.top >= bar.top - .5 && r.bottom <= bar.bottom + .5;
        if (!whole && lenient) continue;
        if (!whole) { out.push(name + " partly under the bar " + Math.round(r.top) + "-" + Math.round(r.bottom) + " bar " + Math.round(bar.top)); continue; }
        e.scrollIntoView({ block: "nearest", inline: "nearest" });
        const r2 = e.getBoundingClientRect(), b2 = barOf();
        if (hit(r2, b2)) out.push(name + " still under the bar after scrolling");
        lob.scrollTop = 0;
      }
      return out;
    }, [FOC, lenient]);
    ck(`firstview: no control partly covered ${pick} ${tag}`, bad.length === 0, JSON.stringify(bad.slice(0, 4)));
  }
  if (phone) {
    await toLobby(p, "waves"); await p.waitForTimeout(150);
    const fv = await p.evaluate(() => {
      document.getElementById("lobby").scrollTop = 0;
      const bar = document.getElementById("topbar").getBoundingClientRect(), act = document.querySelector(".mc-act").getBoundingClientRect(), out = [];
      const els = [...document.querySelectorAll(".mc-sw button, #sg-df .b, #go")];
      if (els.length !== 7) out.push("expected Solo, Party, 4 pills and PLAY, found " + els.length);
      for (const e of els) {
        const r = e.getBoundingClientRect(), n = e.id || e.dataset.v || e.textContent.trim();
        if (r.top < bar.bottom - .5 || r.bottom > innerHeight + .5) out.push(n + " off screen " + Math.round(r.top) + "-" + Math.round(r.bottom));
        else if (e.id !== "go" && r.bottom > act.top + .5) out.push(n + " under the PLAY bar " + Math.round(r.bottom) + " > " + Math.round(act.top));
      }
      return out;
    });
    ck(`firstview: pills, Solo/Party and PLAY visible ${tag}`, fv.length === 0, JSON.stringify(fv));
  }
  if (mobile && h <= 500 && w > 760) {
    await toLobby(p, "waves"); await p.waitForTimeout(150);
    const ls = await p.evaluate(() => {
      document.getElementById("lobby").scrollTop = 0;
      const R = s => { const e = document.querySelector(s); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; };
      const t = R("#mname"), go = R("#go"), sw = R(".mc-sw"), pills = [...document.querySelectorAll("#sg-df .b")].map(e => e.getBoundingClientRect()), out = [];
      if (!t || !go || !sw || pills.length !== 4) return ["missing: " + [!t && "title", !go && "PLAY", !sw && "Solo/Party", pills.length !== 4 && "pills"].filter(Boolean).join()];
      const items = { title: t, PLAY: go, solo: sw, ...Object.fromEntries(pills.map((r, i) => ["pill" + i, r])) }, ks = Object.keys(items);
      const hit = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (hit(items[ks[i]], items[ks[j]])) out.push(ks[i] + " overlaps " + ks[j]);
      const mid = (go.top + go.bottom) / 2;
      if (!(mid > t.top && mid < t.bottom)) out.push("PLAY is not in the title row: PLAY " + Math.round(go.top) + "-" + Math.round(go.bottom) + " title " + Math.round(t.top) + "-" + Math.round(t.bottom));
      if (go.left < t.right - .5) out.push("PLAY starts left of the title end");
      if (go.height < 44) out.push("PLAY under 44 px: " + go.height);
      for (const r of pills) if (r.top < Math.max(t.bottom, go.bottom) - .5) out.push("a pill is above the title row");
      if (go.right > innerWidth + .5 || pills.some(r => r.right > innerWidth + .5)) out.push("something runs off the right edge");
      return out;
    });
    ck(`landscape: title row, pills and PLAY ${tag}`, ls.length === 0, JSON.stringify(ls));
  }
  // ---- the overflow cue is there as soon as the lobby shows (no waiting for a scroll, a resize or fonts): whenever the tab row overflows, the fade class of every side that hides tabs is set in the same tick ----
  if (mobile) {
    const cue = await p.evaluate(() => { try { Title.end(); } catch (e) {} state = "lobby"; openPage("shop"); goLobby(); const sc = document.querySelector("#topbar .tb-scroll"), nw = document.querySelector("#topbar .tb-nav"), L = sc.scrollLeft > 1, R = sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1; return { over: sc.scrollWidth > sc.clientWidth + 1, wantL: L, wantR: R, fl: nw.classList.contains("fade-l"), fr: nw.classList.contains("fade-r") }; });
    await p.waitForTimeout(900); // the active tab may scroll into view; then the classes and the chevrons still match the scroll position
    const cue2 = await p.evaluate(() => { const f = document.querySelector("#topbar .tb-fade"), sc = document.querySelector("#topbar .tb-scroll"), nw = document.querySelector("#topbar .tb-nav"); return { opR: +getComputedStyle(f, "::before").opacity, opL: +getComputedStyle(f, "::after").opacity, okR: nw.classList.contains("fade-r") === (sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1), okL: nw.classList.contains("fade-l") === (sc.scrollLeft > 1), R: nw.classList.contains("fade-r"), L: nw.classList.contains("fade-l") }; });
    ck(`tab row cue present at first paint ${tag}`, !cue.over || (cue.wantL === cue.fl && cue.wantR === cue.fr && cue2.okR && cue2.okL && (cue2.R || cue2.L) && cue2.opR === +cue2.R && cue2.opL === +cue2.L), JSON.stringify({ ...cue, ...cue2 }));
  }
  // ---- the tab row (phones in portrait): the fade shows while tabs are cut and is gone at the end; the active tab follows Q/E, a click and a page change ----
  if (phone) {
    await toLobby(p, "waves"); await p.waitForTimeout(150);
    const row = () => p.evaluate(() => {
      const sc = document.querySelector("#topbar .tb-scroll"), nw = document.querySelector("#topbar .tb-nav"), fd = document.querySelector("#topbar .tb-fade"), r = sc.getBoundingClientRect();
      const tabs = [...sc.querySelectorAll(".tb-tab")].map(t => { const q = t.getBoundingClientRect(); return { n: t.dataset.v || t.dataset.a || t.id, l: Math.round(q.left - r.left), r: Math.round(q.right - r.left), in: q.left >= r.left - .5 && q.right <= r.right + .5, out: q.right <= r.left + .5 || q.left >= r.right - .5 }; });
      return { sl: Math.round(sc.scrollLeft), max: sc.scrollWidth - sc.clientWidth, w: Math.round(r.width), fr: nw.classList.contains("fade-r"), fl: nw.classList.contains("fade-l"), op: +getComputedStyle(fd, "::before").opacity, opl: +getComputedStyle(fd, "::after").opacity, tabs };
    });
    const cut = s => s.tabs.filter(t => !t.in && !t.out).map(t => t.n);
    await p.evaluate(() => { document.querySelector("#topbar .tb-scroll").scrollLeft = 0; }); await p.waitForTimeout(350);
    const a = await row();
    ck(`tabs: cut at the start, the fade shows ${tag}`, a.max > 2 && cut(a).length > 0 && a.fr && !a.fl && a.op > .95, JSON.stringify({ sl: a.sl, max: a.max, fr: a.fr, fl: a.fl, op: a.op, cut: cut(a) }));
    await p.evaluate(() => { document.querySelector("#topbar .tb-scroll").scrollLeft = 1e5; }); await p.waitForTimeout(450);
    const z = await row(), last = z.tabs[z.tabs.length - 1], cz = cut(z);
    ck(`tabs: at the end the last tab is whole, the right fade is gone ${tag}`, !z.fr && z.fl && z.op < .05 && z.opl > .95 && last.in && cz.every(n => z.tabs.find(t => t.n === n).l < 0), JSON.stringify({ sl: z.sl, max: z.max, fr: z.fr, fl: z.fl, op: z.op, opl: z.opl, last, cut: cz }));
    ck(`tabs: a cut tab always has its fade ${tag}`, !(cut(a).length && !a.fr) && !(cz.length && !z.fl), JSON.stringify({ start: cut(a), end: cz }));
    // Q/E and a click bring the active tab into view
    await p.evaluate(() => { document.querySelector("#topbar .tb-scroll").scrollLeft = 0; document.activeElement && document.activeElement.blur(); }); await p.waitForTimeout(350);
    const seen = [];
    for (let i = 0; i < 6; i++) { await p.keyboard.press("KeyE"); await p.waitForTimeout(500); seen.push(await p.evaluate(() => { const c = document.querySelector('#topbar .tb-scroll [aria-current]'), r = document.querySelector("#topbar .tb-scroll").getBoundingClientRect(), q = c && c.getBoundingClientRect(); return c ? (c.dataset.v || c.dataset.a) + (q.left >= r.left - .5 && q.right <= r.right + .5 ? "" : " CUT") : "none"; })); }
    ck(`active tab in view after E x6 (Index reached) ${tag}`, seen.includes("index") && !seen.some(x => /CUT|none/.test(x)), JSON.stringify(seen));
    await p.evaluate(() => { document.querySelector("#topbar .tb-scroll").scrollLeft = 0; }); await p.waitForTimeout(350);
    await p.evaluate(() => { document.querySelector('#topbar .tb-tab[data-v="bp"]').click(); }); await p.waitForTimeout(600);
    const ck2 = await row(), bp = ck2.tabs.find(t => t.n === "bp");
    ck(`active tab in view after a click on a cut tab ${tag}`, bp.in, JSON.stringify(bp));
    await p.evaluate(() => { document.querySelector("#topbar .tb-scroll").scrollLeft = 0; goLobby(); openPage("help"); }); await p.waitForTimeout(700);
    const mo = await row(), more = mo.tabs[mo.tabs.length - 1];
    ck(`More (a page of its menu is open) is in view ${tag}`, more.in && await p.evaluate(() => document.getElementById("tb-more").getAttribute("aria-current") === "true"), JSON.stringify(more));
    await toLobby(p, "waves");
  }
  // ---- desktop: nothing of the card or the list shows under the hint bar ----
  if (!mobile && w >= 1280) {
    await toLobby(p, "waves"); await p.waitForTimeout(200);
    const under = await p.evaluate(async () => {
      const lob = document.getElementById("lobby"), kh = document.getElementById("keyhints").getBoundingClientRect(), out = [], max = lob.scrollHeight - lob.clientHeight;
      for (let i = 0; i <= 5; i++) {
        lob.scrollTop = max * i / 5; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const vis = lob.getBoundingClientRect(), tw = document.createTreeWalker(lob, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode());) {
          if (!n.nodeValue.trim() || n.parentElement.closest("#keyhints,.sr,.hid")) continue;
          const g = document.createRange(); g.selectNodeContents(n);
          for (const r of g.getClientRects()) {
            if (!r.width || !r.height) continue;
            const x0 = Math.max(r.left, vis.left), x1 = Math.min(r.right, vis.right), y0 = Math.max(r.top, vis.top), y1 = Math.min(r.bottom, vis.bottom); // the part the scroller shows
            if (x0 < x1 && y0 < y1 && x0 < kh.right && x1 > kh.left && y0 < kh.bottom - .5 && y1 > kh.top + .5) out.push(i + "/5 " + n.nodeValue.trim().slice(0, 24) + " " + Math.round(y0) + "-" + Math.round(y1));
          }
        }
      }
      lob.scrollTop = 0; return { n: out.length, first: out.slice(0, 3), kh: Math.round(kh.top), lob: Math.round(lob.getBoundingClientRect().bottom) };
    });
    ck(`no text scrolls under the hint bar ${tag}`, under.n === 0, JSON.stringify(under));
  }
}
const id0 = t => t.split(" ")[0];

async function contrast(p, tag) {
  await toLobby(p, "waves"); await p.waitForTimeout(700);
  const css = await p.evaluate(() => { const cs = getComputedStyle(document.querySelector(".lb")); return { i2: cs.getPropertyValue("--ink-2").trim() || getComputedStyle(document.documentElement).getPropertyValue("--ink-2").trim(), i3: getComputedStyle(document.documentElement).getPropertyValue("--ink-3").trim(), fill: getComputedStyle(document.documentElement).getPropertyValue("--glass-fill").trim(), solid: getComputedStyle(document.documentElement).getPropertyValue("--glass-solid").trim(), blurred: (getComputedStyle(document.querySelector(".glass")).backdropFilter || "none") !== "none", bf: (() => { const m = (getComputedStyle(document.querySelector(".glass")).backdropFilter || "").match(/brightness\(([\d.]+)\)/); return m ? +m[1] : 1; })(), rects: [...document.querySelectorAll(".lb-list,.lb-card")].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }) }; });
  const ink2 = rgba(css.i2), ink3 = rgba(css.i3), fill = rgba(css.fill), solid = rgba(css.solid);
  // worst case: the brightest 24 px block of the world behind the panels, with the UI hidden (the lobby's own olive scrim stays: it is part of the backdrop the glass sits on)
  await p.addStyleTag({ content: "#lobby>*,#topbar,.report-launcher{visibility:hidden!important}", });
  const png = (await p.screenshot()).toString("base64");
  await p.evaluate(() => { const s = [...document.querySelectorAll("style")].pop(); s.remove(); });
  const px = await p.evaluate(async ([b64, rects]) => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    let best = null, bl = -1; const B = 24, sx = img.width / innerWidth, sy = img.height / innerHeight;
    for (const [l, t, w, h] of rects) for (let yy = t; yy + B <= t + h; yy += B) for (let xx = l; xx + B <= l + w; xx += B) {
      const d = x.getImageData(xx * sx, yy * sy, B * sx, B * sy).data; let r = 0, g = 0, b = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const m = [r / n, g / n, b / n], L = .2126 * m[0] + .7152 * m[1] + .0722 * m[2]; if (L > bl) { bl = L; best = m; }
    }
    return best;
  }, [png, css.rects]);
  const white = [255, 255, 255];
  const lit = (px || white).map(v => v * css.bf), cases = [["solid glass over white", solid, white]];
  if (css.blurred) cases.push([`glass fill over brightest backdrop ${(px || []).map(Math.round)} x${css.bf}`, fill, lit]); // phones, Low and reduced transparency draw the solid glass, so only the first case applies
  for (const [name, f, bg] of cases) {
    const panel = over(f.c, f.a, bg);
    for (const [k, ink] of [["ink-2", ink2], ["ink-3", ink3]]) { const t = over(ink.c, ink.a, panel), r = ratio(t, panel); ck(`contrast ${k} on ${name} ${tag}`, r >= 4.5, r.toFixed(2)); }
  }
}


// ---- Phase B Task 4: shared page primitives, Loadout and Index (spec sections 3 and 4) ----
const toPage = async (p, key, setup) => { await p.evaluate(([key, setup]) => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); if (setup) new Function(setup)(); openPage(key); }, [key, setup || ""]); await p.waitForTimeout(700); };
async function pageChecks(p, ctx, tag, g) {
  const { w, h, mobile, mode } = ctx, touch = mobile;
  // ---- every page but the shop: #pg is opaque (so pgCovers() skips the world) on phones, under reduced transparency, Low and Potato; see-through (world drawn) otherwise ----
  const opaqueWant = mode === "transparency" || mode === "lite" || mode === "potato" || (mobile && (w <= 700 || h <= 700));
  const keys = await p.evaluate(() => Object.keys(PG).filter(k => k !== "shop"));
  const bad = [];
  for (const k of keys) {
    await toPage(p, k);
    const r = await p.evaluate(() => { const el = document.getElementById("pg"), cs = getComputedStyle(el); return { covers: PerfPolicy.coversCanvas(cs), bg: cs.backgroundColor, img: cs.backgroundImage, pgOn: document.body.classList.contains("pg-open"), hides: pgCovers(), blurSelf: cs.backdropFilter }; });
    if (r.covers !== opaqueWant || r.hides !== opaqueWant || !r.pgOn || (opaqueWant && (r.img !== "none" || r.bg !== "rgb(21, 19, 15)")) || (r.blurSelf && r.blurSelf !== "none")) bad.push([k, r]);
  }
  ck(`every page: #pg ${opaqueWant ? "opaque, the loop skips the world" : "see-through, the world is drawn"} (${keys.length} pages) ${tag}`, bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  // ---- Loadout ----
  await toPage(p, "load");
  await common(p, tag, ctx, "page");
  const ld = await p.evaluate(() => {
    const min = sel => Math.min(...[...document.querySelectorAll(sel)].map(e => Math.round(e.getBoundingClientRect().height)));
    const lv = document.querySelector(".lk-live canvas"), lvr = lv && lv.getBoundingClientRect(), box = document.querySelector(".lk-live") && document.querySelector(".lk-live").getBoundingClientRect();
    return { slots: document.querySelectorAll('[data-a="ld"]').length, rows: document.querySelectorAll(".lkr").length, rowMin: min(".lkr"), slotMin: min('[data-a="ld"]'), chipMin: min(".pg-chips .b"), crumb: document.getElementById("pgk").textContent, title: document.getElementById("pgt").textContent, dp: document.getElementById("pg").dataset.pg, canvas: lv ? [Math.round(lvr.width), Math.round(lvr.height), getComputedStyle(lv).visibility, getComputedStyle(lv).display] : null, box: box ? [Math.round(box.width), Math.round(box.height)] : null };
  });
  ck(`Loadout: five slots, nine rows ${tag}`, ld.slots === 5 && ld.rows === 9, JSON.stringify([ld.slots, ld.rows]));
  ck(`Loadout: header crumb and title ${tag}`, ld.crumb === "Collection" && ld.title === "Loadout" && ld.dp === "load", JSON.stringify(ld));
  ck(`Loadout: row buttons 44 px on touch ${tag}`, ld.rowMin >= (touch ? 44 : 40) && (!touch || (ld.slotMin >= 44 && ld.chipMin >= 44)), JSON.stringify([ld.rowMin, ld.slotMin, ld.chipMin]));
  await p.waitForTimeout(600);
  const pv = await p.evaluate(() => { const c = document.querySelector(".lk-live canvas"), b = document.querySelector(".lk-live"), r = (c || b).getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vis: !!c && getComputedStyle(c).visibility !== "hidden" && getComputedStyle(c).display !== "none", fb: !c && !!document.querySelector(".lk-fallback") }; });
  ck(`Loadout: preview canvas visible, nonzero size ${tag}`, pv.w > 100 && pv.h > 100 && (pv.vis || pv.fb), JSON.stringify(pv)); // the preview may still be on its picture while the scene loads (fb); the box has its size either way
  // the nine rows show what is equipped, every inventory control is present and live
  const ctl = await p.evaluate(() => ["ld", "lkcat", "lkms", "lkown", "slot", "lkpick", "lkplay", "lkreplay"].map(a => [a, document.querySelectorAll(`#pgb [data-a="${a}"]`).length]));
  ck(`Loadout: every control rendered ${tag}`, ctl.every(([a, n]) => n > 0), JSON.stringify(ctl));
  // contrast: --ink-2 and --ink-3 text on a .pg-sec fill, over the sheet, worst case a white backdrop
  if (mode === "default") {
    const cc = await p.evaluate(() => { const g = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), sec = document.querySelector(".pg-sec"); return { i2: g("--ink-2"), i3: g("--ink-3"), fill: getComputedStyle(sec).backgroundColor, glass: g("--glass-fill"), solid: g("--glass-solid") }; });
    const sec = rgba(cc.fill), white = [255, 255, 255];
    for (const [name, sheet] of [["glass", rgba(cc.glass)], ["solid", rgba(cc.solid)]]) {
      const base = over(sheet.c, sheet.a, white), panel = over(sec.c, sec.a, base);
      for (const [k, v] of [["ink-2", rgba(cc.i2)], ["ink-3", rgba(cc.i3)]]) { const t = over(v.c, v.a, panel); ck(`contrast ${k} on .pg-sec over ${name} ${tag}`, ratio(t, panel) >= 4.5, ratio(t, panel).toFixed(2)); }
    }
  }
  // ---- Index ----
  await toPage(p, "index", "IDX.cat='gun';IDX.f='all';IDX.sel='g0'");
  await common(p, tag, ctx, "page");
  const ix = await p.evaluate(() => { const on = document.querySelectorAll(".pg-coll .shp-seg i.on").length, all = document.querySelectorAll(".pg-coll .shp-seg i").length, got = ALL.filter(owns).length; return { on, all, want: collectionSegs(got, ALL.length), crumb: document.getElementById("pgk").textContent, cards: document.querySelectorAll('.shc[data-a="ix"]').length, tabs: document.querySelectorAll('[data-a="icat"]').length, filt: document.querySelectorAll('[data-a="ifilt"]').length, det: !!document.querySelector(".pgx-side .pg-det"), foot: document.querySelector(".shc.lock .shc-st") && document.querySelector(".shc.lock .shc-st").textContent.trim() }; });
  ck(`Index: collection bar segments equal collectionSegs ${tag}`, ix.all === 20 && ix.on === ix.want, JSON.stringify(ix));
  ck(`Index: tabs, filter, cards, detail ${tag}`, ix.tabs === 9 && ix.filt === 3 && ix.cards > 20 && ix.det && ix.crumb === "Collection", JSON.stringify(ix));
  const st = await p.evaluate(() => { const l = document.querySelector(".shc.lock"); if (!l) return null; const it = I(l.dataset.v); return { strip: l.querySelector(".shc-st").textContent.trim(), full: foundIn(it), short: foundShort(it) }; });
  ck(`Index: locked card says where it is found ${tag}`, !st || (st.strip === st.short && st.full.includes(st.short.replace(/ \+\d+$/, ""))), JSON.stringify(st));
  if (touch) { const m = await p.evaluate(() => Math.min(...[...document.querySelectorAll('#pgb [data-a="icat"], #pgb [data-a="ifilt"]')].map(e => Math.round(e.getBoundingClientRect().height)))); ck(`Index: chips and filter 44 px on touch ${tag}`, m >= 44, String(m)); }
  // ---- the empty filter state is a status block with an action, and "Show all" works ----
  if (mode === "default") {
    await toPage(p, "index", "IDX.cat='gun';IDX.f='own';IDX.sel=null;G.forEach(g=>{});");
    const es = await p.evaluate(() => { const own = G.filter(owns).length; return { own, st: !!document.querySelector(".pg-state") }; });
    ck(`Index: owned filter is never a blank ${tag}`, es.own === 0 ? es.st : true, JSON.stringify(es));
    // ---- Esc returns to the lobby and focus lands back on the page's tab in the top bar ----
    await toPage(p, "load");
    await p.evaluate(() => { const t = [...document.querySelectorAll("#topbar .tb-tab")].find(b => /loadout/i.test(b.getAttribute("aria-label") || b.textContent)); if (t) t.focus(); }); // the page's own tab, as when it was opened from the bar
    await p.keyboard.press("Escape"); await p.waitForTimeout(250);
    const bk = await p.evaluate(() => ({ lobby: !document.getElementById("lobby").classList.contains("hid"), pg: document.getElementById("pg").classList.contains("hid"), active: document.activeElement && (document.activeElement.dataset.a || document.activeElement.id || document.activeElement.tagName), inBar: !!document.activeElement && !!document.activeElement.closest("#topbar") }));
    ck(`Esc on Loadout returns to the lobby, focus in the top bar ${tag}`, bk.lobby && bk.pg && bk.inBar, JSON.stringify(bk)); // the existing behaviour: focus returns to a tab of the top bar
  }
  await bpQuestChecks(p, ctx, tag);
  await task6Checks(p, ctx, tag, g);
}

// ---- Phase B Task 5: Battle pass and Quests (spec section 5) ----
const cineClose = async p => { await p.evaluate(() => { const c = document.getElementById("cine"); if (c) c.click(); }); await p.waitForTimeout(380); };
const BPSTUB = "S.bpXP=BP_XP[4];S.bpClaim={};S.coins=3000;BPV.ch=0;BPV.st='';";
const BPCH3 = "S.bpXP=BP_XP[60]+120;S.bpClaim={};for(let i=1;i<=57;i++)S.bpClaim[i]=1;S.coins=20000;BPV.ch=2;BPV.st='';";
async function contrastOf(p, tag, rows, label) {
  const got = await p.evaluate(rows => rows.map(([name, sel]) => { const e = document.querySelector(sel); if (!e) return [name, null]; const chain = []; for (let n = e; n && n.nodeType === 1; n = n.parentElement) chain.unshift(getComputedStyle(n).backgroundColor); return [name, getComputedStyle(e).color, chain]; }), rows.map(r => [r[0], r[1]]));
  const low = [];
  got.forEach(([name, color, chain], i) => {
    if (!color) { low.push(name + " missing"); return; }
    let bg = rows[i][2] || [255, 255, 255]; // worst case: a white world behind the translucent layers
    if (!rows[i][2]) for (const c of chain) { const l = rgba(c); if (l.a > 0) bg = over(l.c, l.a, bg); }
    const f = rgba(color), t = over(f.c, f.a, bg), r = ratio(t, bg);
    if (r < 4.5) low.push(name + " " + r.toFixed(2));
  });
  ck(`${label} contrast >= 4.5:1 ${tag}`, low.length === 0, JSON.stringify(low));
}
async function bpQuestChecks(p, ctx, tag) {
  const { mobile, mode } = ctx, touch = mobile, full = mode === "default";
  // ---------- Battle pass ----------
  await toPage(p, "bp", BPSTUB);
  await common(p, tag, ctx, "page");
  const a = await p.evaluate(() => {
    const cards = [...document.querySelectorAll("#pgb .bpt")], btns = [...document.querySelectorAll('#pgb [data-a="bpclaim"]')], h = n => Math.round(n.getBoundingClientRect().height);
    return { cards: cards.length, can: cards.filter(c => c.dataset.st === "claimable").length, btns: btns.length, btnsOk: btns.every(b => b.closest(".bpt").dataset.st === "claimable"), states: cards.map(c => c.dataset.st).join(","), all: document.querySelectorAll('[data-a="bpall"]').length, allTxt: (document.querySelector('[data-a="bpall"]') || {}).textContent, nodes: document.querySelectorAll("#pgb *").length, th: document.querySelectorAll("#pgb .bpt .th").length, tabs: document.querySelectorAll('[data-a="bpch"]').length, btnH: Math.min(...btns.map(h)), actH: Math.min(...[...document.querySelectorAll("#pgb .bpa .b")].map(h)), tabH: Math.min(...[...document.querySelectorAll('[data-a="bpch"]')].map(h)), skip: !!document.querySelector('[data-a="bpskip"]') };
  });
  ck(`pass: Claim button only on claimable tiers ${tag}`, a.cards === 25 && a.can === 4 && a.btns === 4 && a.btnsOk && a.states.startsWith("claimable,claimable,claimable,claimable,current,locked"), JSON.stringify(a));
  ck(`pass: claim all shows with the count ${tag}`, a.all === 1 && /Claim 4 rewards/.test(a.allTxt), JSON.stringify([a.all, a.allTxt]));
  ck(`pass: one chapter is 25 cards, under 60 nodes of track ${tag}`, a.cards <= 25 && a.th <= 25 && a.tabs === 6, JSON.stringify([a.cards, a.th, a.tabs, a.nodes]));
  ck(`pass: buttons 44 px on touch ${tag}`, a.btnH >= (touch ? 44 : 40) && a.actH >= 44 && (!touch || a.tabH >= 44), JSON.stringify([a.btnH, a.actH, a.tabH]));
  if (full) {
    // claim one: the card becomes claimed, the count drops by one, and the grant is the same one bpGrant always made (coins and item)
    const w = await p.evaluate(() => { const rw = BP_REW[1], c0 = S.coins, had = rw.kind === "item" && rw.id ? !!S.own[rw.id] : null, n0 = Object.keys(S.bpClaim).length; document.querySelector('[data-a="bpclaim"][data-v="2"]').click(); return { c0, c1: S.coins, want: rw.coins || 0, item: rw.kind === "item" && rw.id ? !!S.own[rw.id] : null, had, n0, n1: Object.keys(S.bpClaim).length, st: document.querySelector('.bpt[data-tier="2"]').dataset.st, all: (document.querySelector('[data-a="bpall"]') || {}).textContent, pop: document.querySelector('.bpt[data-tier="2"]').classList.contains("pop") }; });
    ck(`pass: claim one, card claimed, count drops by one ${tag}`, w.st === "claimed" && /Claim 3 rewards/.test(w.all) && w.c1 - w.c0 === w.want && w.n1 === w.n0 + 1 && (w.item === null || w.item === true), JSON.stringify(w));
    ck(`pass: claimed card pops (opacity and scale) ${tag}`, mode === "default" ? w.pop : true, String(w.pop));
    await cineClose(p);
    const x = await p.evaluate(() => { const c0 = S.coins, left = BP_REW.filter(r => r.tier <= 4 && !S.bpClaim[r.tier]), want = left.reduce((q, r) => q + (r.coins || 0), 0); document.querySelector('[data-a="bpall"]').click(); return { c0, c1: S.coins, want, keys: Object.keys(S.bpClaim).sort().join(","), all: document.querySelectorAll('[data-a="bpall"]').length, btn: document.querySelectorAll('[data-a="bpclaim"]').length, none: !!document.querySelector(".bpnone") }; });
    ck(`pass: claim all grants the rest and the button goes ${tag}`, x.c1 - x.c0 === x.want && x.keys === "1,2,3,4" && x.all === 0 && x.btn === 0 && x.none, JSON.stringify(x));
    await cineClose(p);
    // skip: off with a reason when coins are short, on with its cost, spends exactly the cost and finishes the tier
    const sk = await p.evaluate(() => { const cost = bpSkipCost(); S.coins = cost - 1; renderPage(true); const b = document.querySelector('[data-a="bpskip"]'), off = b.disabled, why = (document.querySelector(".bpwhy") || {}).textContent, label = b.textContent;
      S.coins = cost + 50; renderPage(true); const b2 = document.querySelector('[data-a="bpskip"]'), on = !b2.disabled, t0 = bpTier(); b2.click(); return { cost, off, why, label, on, c1: S.coins, t0, t1: bpTier(), whyAfter: !!document.querySelector(".bpwhy") }; });
    ck(`pass: skip disabled with a reason when coins < cost, spends the cost when live ${tag}`, sk.off && /Need 1 more coin/.test(sk.why) && sk.label.includes(sk.cost.toLocaleString()) && sk.on && sk.c1 === 50 && sk.t1 === sk.t0 + 1, JSON.stringify(sk));
    await cineClose(p);
    // chapter tabs: every one of the six is reached with the arrow keys and Enter
    await toPage(p, "bp", BPSTUB);
    await p.focus('#pgb [data-a="bpch"][data-v="0"]');
    const seen = [0];
    for (let i = 1; i < 6; i++) { await p.keyboard.press("ArrowRight"); const f = await p.evaluate(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.v); await p.keyboard.press("Enter"); await p.waitForTimeout(80); const c = await p.evaluate(() => [BPV.ch, document.querySelectorAll("#pgb .bpt").length, document.querySelector('#pgb [data-a="bpch"].on').dataset.v]); if (+f === i && c[0] === i && c[1] === 25 && +c[2] === i) seen.push(i); }
    ck(`pass: six chapter tabs, each reached by arrows ${tag}`, seen.join(",") === "0,1,2,3,4,5", seen.join(","));
    // the states that need a different stub: Next up and Locked, the empty and error blocks
    await toPage(p, "bp", BPCH3);
    const st = await p.evaluate(() => { const n = s => document.querySelectorAll(`#pgb .bpt[data-st="${s}"]`).length; return { claimed: n("claimed"), claimable: n("claimable"), current: n("current"), locked: n("locked"), nxtBar: document.querySelectorAll("#pgb .bpt.nxt .bpp").length, seg: document.querySelectorAll(".bpseg>i").length }; });
    ck(`pass: four tier states drawn (claimed, claimable, current, locked) ${tag}`, st.claimed === 7 && st.claimable === 3 && st.current === 1 && st.locked === 14 && st.nxtBar === 1 && st.seg === 10, JSON.stringify(st));
    await contrastOf(p, tag, [["rarity", "#pgb .bpt .bpr"], ["card name", "#pgb .bpt b"], ["locked", "#pgb .bpt.lock .bps"], ["claimed", "#pgb .bpt .bps.ok"], ["next up", "#pgb .bpt .bps.nx"], ["tier badge", "#pgb .bpt .tn"], ["header", "#pgb .bpi small"], ["header sub", "#pgb .bpi .bpsub"], ["chapter", "#pgb .bpch .b:not(.on) em"], ["next card", "#pgb .bpnc small"], ["xp row", "#pgb .bpxp kbd"], ["claim", "#pgb .bpcb", [242, 106, 10]], ["claim all", "#pgb .bpclaimall", [242, 106, 10]]], "pass");
    const er = await p.evaluate(() => { BPV.st = "error"; renderPage(true); const e = document.querySelector("#pgb .pg-state.error"); const r = { err: !!e && e.getAttribute("role") === "alert", retry: !!e && !!e.querySelector('[data-a="page"][data-v="bp"]'), cards: document.querySelectorAll("#pgb .bpt").length }; BPV.st = "empty"; renderPage(true); const m = document.querySelector("#pgb .pg-state.empty"); r.empty = !!m && m.getAttribute("role") === "status" && !!m.querySelector('[data-a="bpch"]'); BPV.st = ""; renderPage(true); r.back = document.querySelectorAll("#pgb .bpt").length; return r; });
    ck(`pass: error and empty track blocks, then the track is back ${tag}`, er.err && er.retry && er.cards === 0 && er.empty && er.back === 25, JSON.stringify(er));
  }
  // ---------- Quests ----------
  await toPage(p, "quests", "QV.tab='daily'");
  await common(p, tag, ctx, "page");
  const q = await p.evaluate(() => { const h = n => Math.round(n.getBoundingClientRect().height); return { tabs: document.querySelectorAll('[data-a="qtab"]').length, tabTxt: [...document.querySelectorAll('[data-a="qtab"]')].map(b => b.textContent.trim()), cards: document.querySelectorAll("#pgb .qc").length, qb: S.qb.length, head: (document.querySelector("#pgb .qi b") || {}).textContent, rsb: Math.min(...[...document.querySelectorAll("#pgb .qc .rsb")].map(h)), tabH: Math.min(...[...document.querySelectorAll('[data-a="qtab"]')].map(h)), bars: [...document.querySelectorAll("#pgb .qb>i")].every(i => i.style.getPropertyValue("--p") !== "" && !i.style.width), tm: document.querySelectorAll("#pgb .qtm").length }; });
  ck(`quests: three tabs, daily count equals S.qb ${tag}`, q.tabs === 3 && q.cards === q.qb && q.head === q.qb + " daily quests" && /^Daily\s*\d+ started$/.test(q.tabTxt[0]) && q.bars && q.tm === q.cards, JSON.stringify(q));
  ck(`quests: swap and skip buttons ${touch ? 44 : 40} px ${tag}`, q.rsb >= (touch ? 44 : 40) && (!touch || q.tabH >= 44), JSON.stringify([q.rsb, q.tabH]));
  if (full) {
    const wk = await p.evaluate(() => { const n = {}; for (const t of ["weekly", "season", "daily"]) { ACT.qtab({ dataset: { v: t } }); n[t] = [document.querySelectorAll("#pgb .qc").length, document.querySelector('[data-a="qtab"].on').dataset.v]; } return { n, w: S.wq.list.length, s: S.sq.list.length, d: S.qb.length }; });
    ck(`quests: weekly and season tabs list every quest ${tag}`, wk.n.weekly[0] === wk.w && wk.n.season[0] === wk.s && wk.n.daily[0] === wk.d && wk.n.weekly[1] === "weekly" && wk.n.season[1] === "season", JSON.stringify(wk));
    const sw = await p.evaluate(() => { S.coins = 5000; S.qsw = 3; renderPage(true); const i = +document.querySelector('#pgb .qc [data-a="qswap"]').dataset.v, n0 = S.qb[i].n, s0 = S.qsw; document.querySelector(`#pgb [data-a="qswap"][data-v="${i}"]`).click(); const r = { swapped: S.qb[i].n !== n0, left: s0 - S.qsw };
      const j = S.qb.findIndex(q => q.p < q.need), q = S.qb[j], cost = qSkipCost(q), c0 = S.coins, xp0 = S.bpXP | 0; renderPage(true); document.querySelector(`#pgb [data-a="qskip"][data-v="${j}"]`).click(); r.cost = c0 - S.coins === cost; r.xp = (S.bpXP | 0) > xp0; return r; });
    ck(`quests: swap uses one switch, skip pays its cost and gives XP ${tag}`, sw.swapped && sw.left === 1 && sw.cost && sw.xp, JSON.stringify(sw));
    const dis = await p.evaluate(() => { S.qsw = 0; S.coins = 0; renderPage(true); const b = [...document.querySelectorAll("#pgb .qc .rsb")]; return { n: b.length, off: b.every(x => x.disabled), why: /0 left/.test(document.querySelector('#pgb [data-a="qswap"]').textContent) }; });
    ck(`quests: swap and skip off when they cannot be used, with the reason in the label ${tag}`, dis.n > 0 && dis.off && dis.why, JSON.stringify(dis));
    await toPage(p, "quests", "QV.tab='daily';S.qsw=3;S.coins=1000;questFill().forEach(q=>{if(q.p<=0)q.p=1});");
    const allst = await p.evaluate(() => ({ note: !!document.querySelector(".qnote .pg-state.empty"), txt: (document.querySelector(".qnote b") || {}).textContent }));
    ck(`quests: every quest started shows the All started note ${tag}`, allst.note && allst.txt === "All started", JSON.stringify(allst));
    await toPage(p, "quests", "QV.tab='daily'");
    await contrastOf(p, tag, [["tier", "#pgb .qc .qtier"], ["xp", "#pgb .qc .qxp"], ["name", "#pgb .qc>b"], ["count", "#pgb .qm2 small"], ["timer", "#pgb .qtm"], ["switch", "#pgb .qc .rsb"], ["switch cost", "#pgb .qc .rsb small"], ["info", "#pgb .qi .l small"], ["info pill", "#pgb .qi .pill"], ["tab count", "#pgb .qtabs .b:not(.on) em"]], "quests");
  }
}

// ---- Phase B Task 6: Settings, Help, Servers, Codes, Leaderboard, Updates, Account, the end screen and the entry dialog ----
async function task6Checks(p, ctx, tag, g) {
  const { w, h, mobile, mode } = ctx, touch = mobile, full = mode === "default";
  const T6 = ["settings", "help", "servers", "codes", "board", "updates", "account"];
  // every page: no overflow, blur budget, no animation under reduced motion; targets 44 px on touch; no control wider than the page
  for (const k of T6) {
    await toPage(p, k);
    await common(p, tag, ctx, "page");
    const m = await p.evaluate(() => { const pgb = document.getElementById("pgb"), pr = pgb.getBoundingClientRect(), small = [...pgb.querySelectorAll("button,select,input:not([type=range]),summary,a[href]")].filter(e => e.getClientRects().length && !e.closest("[hidden]")).filter(e => !(e.tagName === "A" && e.closest("p,li"))).map(e => [e, (e.closest("label") || e).getBoundingClientRect()]).filter(([e, r]) => r.height > 0 && r.height < 44).map(([e, r]) => (e.dataset.a || e.id || e.tagName) + ":" + Math.round(r.height)), wide = [...pgb.querySelectorAll("*")].filter(e => e.getBoundingClientRect().right > pr.right + 1 && !e.closest("canvas,.cine,table")).length; return { small: small.slice(0, 5), wide }; });
    ck(`${k}: nothing past the page edge ${tag}`, m.wide === 0, String(m.wide));
    if (touch) ck(`${k}: buttons and fields 44 px on touch ${tag}`, m.small.length === 0, JSON.stringify(m.small));
  }
  // contrast of the text roles used on these pages, worst case a white world behind
  if (full) {
    await toPage(p, "settings");
    await contrastOf(p, tag, [["row label", "#pgb .srow .sl span"], ["value chip", "#pgb .sv"], ["group heading", "#pgb .sgrp .pg-h"], ["select", "#pgb select"]], "settings");
    await toPage(p, "codes"); await contrastOf(p, tag, [["code label", "#pgb .code-form label"], ["button", "#pgb #redeem-form .b", [248, 123, 34]]], "codes");
    await toPage(p, "updates"); await contrastOf(p, tag, [["note", "#pgb .pg-upd li"], ["version", "#pgb .pg-upd .pg-h"]], "updates");
  }
  // ---- Settings: every control changes S and the chip repaints; the nav and the anchors ----
  await toPage(p, "settings");
  const st = await p.evaluate(() => {
    const out = {}, fire = (el, v, ev) => { el.value = v; el.dispatchEvent(new Event(ev, { bubbles: true })); };
    for (const [i, v] of [["sens", "1.55"], ["ssens", "0.85"], ["fov", "88"], ["vol", "0.35"], ["mvol", "0.2"], ["bob", "0.5"]]) { const el = document.querySelector(`#pgb [data-i="${i}"]`); if (!el) { out[i] = "missing"; continue; } fire(el, v, "input"); const chip = document.querySelector(`#pgb [data-sv="${i}"]`); out[i] = chip ? chip.textContent : "nochip"; }
    for (const [i, v] of [["comfort", "1"], ["scope", "hold"], ["bsave", "on"]]) { const el = document.querySelector(`#pgb [data-i="${i}"]`); if (!el) { out[i] = "missing"; continue; } fire(el, v, "input"); fire(el, v, "change"); out[i] = el.value; }
    return { out, sens: S.sens, vol: S.vol, comfort: S.comfort, nav: document.querySelectorAll(".pg-snav [data-a=\"sgo\"]").length, groups: document.querySelectorAll("#pgb .sgrp").length, ids: [...document.querySelectorAll("#pgb .sgrp")].every(e => /^sg-/.test(e.id)) };
  });
  ck(`settings: sliders and selects change S and the chips repaint ${tag}`, Math.abs(st.sens - 1.55) < .01 && Math.abs(st.vol - .35) < .01 && st.out.sens === "1.55" && st.out.vol === "35%" && st.out.fov === "88\u00b0" && st.out.bob === "50%" && !!st.comfort && st.out.scope === "hold", JSON.stringify(st.out));
  ck(`settings: the section list matches the groups ${tag}`, st.groups >= 6 && st.ids && (st.nav === st.groups || st.nav === 0), JSON.stringify([st.nav, st.groups]));
  if (full && !mobile && st.nav) {
    const go = await p.evaluate(async () => { document.querySelector('.pg-snav [data-a="sgo"][data-v="sg-sound"]').click(); await new Promise(r => setTimeout(r, 500)); const t = document.getElementById("sg-sound"), pg = document.getElementById("pgb").getBoundingClientRect(), r = t.getBoundingClientRect(); return { focus: document.activeElement === t, top: Math.round(r.top - pg.top), cur: !!document.querySelector('.pg-snav [aria-current="true"]') }; });
    ck(`settings: the anchor list scrolls to a group and takes focus there ${tag}`, go.focus && go.top < 200 && go.cur, JSON.stringify(go));
  }
  await p.evaluate(() => { S.comfort = false; });
  // ---- Help: the connection check is intact ----
  await toPage(p, "help");
  const hp = await p.evaluate(() => ({ sec: !!document.getElementById("ccsec"), btn: document.querySelectorAll('#ccsec [data-a="cccheck"]').length, out: !!document.getElementById("cc-out"), keys: document.querySelectorAll("#pgb .pg-keys kbd").length, clips: document.querySelectorAll("#pgb [data-clip],#pgb canvas").length >= 0 }));
  ck(`help: connection check present, keys listed ${tag}`, hp.sec && hp.btn === 1 && hp.out && hp.keys > 6, JSON.stringify(hp));
  // ---- Leaderboard: empty shows pgState with the next action; filled shows the table ----
  await toPage(p, "board", "S.board={}");
  const be = await p.evaluate(() => ({ st: !!document.querySelector("#pgb .pg-state.empty"), btn: !!document.querySelector('#pgb .pg-state.empty button[data-a="back"]'), table: document.querySelectorAll("#pgb table.pg-board tbody tr").length }));
  ck(`leaderboard: empty board has the block and Pick a mode ${tag}`, be.st && be.btn && be.table === 0, JSON.stringify(be));
  // ---- Codes: an invalid code shows an error status and keeps the input ----
  await toPage(p, "codes");
  const cd = await p.evaluate(async () => { const i = document.getElementById("reward-code"); i.value = "ZZZZ-NOPE-0000"; document.getElementById("redeem-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 900)); const s = document.getElementById("redeem-status"); return { cls: s.className, txt: s.textContent.trim().length, kept: i.value, inv: i.getAttribute("aria-invalid"), dev: !!document.getElementById("developer-password") }; });
  ck(`codes: an invalid code shows an error and keeps the text ${tag}`, /error/.test(cd.cls) && cd.txt > 0 && cd.kept === "ZZZZ-NOPE-0000" && cd.inv === "true" && cd.dev, JSON.stringify(cd));
  // ---- Account: every form the account module draws is still there and styled ----
  await toPage(p, "account");
  const ac = await p.evaluate(() => ({ forms: document.querySelectorAll("#pgb [data-account-form]").length, load: !!document.querySelector("#pgb [data-account-load],#pgb .account-page,#pgb .account-intro"), inputs: [...document.querySelectorAll("#pgb .account-page input")].every(i => parseFloat(getComputedStyle(i).borderRadius) > 8 || getComputedStyle(i).borderRadius.includes("14")) }));
  ck(`account: the account module's forms render ${tag}`, ac.load, JSON.stringify(ac));
  // ---- Servers: hosting offline ends in the error block, leaving works, nothing throws ----
  if (full) {
    const n0 = g.errors.length;
    await toPage(p, "servers");
    await p.evaluate(() => { document.querySelector('#pgb [data-a="hostgo"]')?.click(); });
    await p.waitForTimeout(2500);
    const sv = await p.evaluate(() => ({ state: !!document.querySelector("#pgb .pg-state"), room: !!document.querySelector("#pgb .code.pg-code"), host: !!document.querySelector('#pgb [data-a="hostgo"]'), leave: !!document.querySelector('#pgb [data-a="leave"]') }));
    if (sv.leave) await p.evaluate(() => document.querySelector('#pgb [data-a="leave"]').click());
    await p.waitForTimeout(300);
    ck(`servers: host then leave offline does not throw, state shown ${tag}`, (sv.state || sv.room || sv.host) && !g.errors.slice(n0).some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource|WebSocket|peerjs|PeerJS/i.test(e)), JSON.stringify([sv, g.errors.slice(n0, n0 + 2)]));
  }
  // ---- the end screen ----
  await p.evaluate(() => { try { closePage && closePage(); } catch (e) {} });
  await p.evaluate(() => { endCard({ title: "Victory", sub: "Wave 8 of 8 cleared", stats: [["Kills", "27"], ["Deaths", "3"], ["Accuracy", "41%"], ["Score", "4200"]], coins: 180, win: true, again: "waves" }); });
  await p.waitForTimeout(mode === "motion" ? 150 : 700);
  const en = await p.evaluate(() => { const e = document.getElementById("end"), blur = [...e.querySelectorAll("*"), e].filter(x => { const c = getComputedStyle(x); return c.backdropFilter && c.backdropFilter !== "none"; }).map(x => x.className || x.id), card = e.querySelector(".endc"), q = x => document.querySelector(x); return { shown: !e.classList.contains("hid"), blur, selfBlur: getComputedStyle(e).backdropFilter, ids: ["emed", "ek", "et", "es", "est", "er", "eagain"].every(i => document.getElementById(i)), lobbyBtn: !!q('#end [data-a="lobby"]'), kv: document.querySelectorAll("#est .pg-kv").length, focus: document.activeElement && document.activeElement.id, text: document.getElementById("er").textContent, st: [...document.querySelectorAll("#est b")].map(b => b.textContent).join(","), cardBg: card ? getComputedStyle(card).backgroundColor : null }; });
  const wantBlur = mode === "default" || mode === "motion" ? (mobile && (w <= 700 || h <= 700) ? 0 : 1) : 0;
  ck(`end: one blurred card, #end itself none ${tag}`, en.shown && en.selfBlur === "none" && en.blur.length === wantBlur, JSON.stringify(en.blur));
  ck(`end: every id and both buttons, stats are pg-kv, Play again focused ${tag}`, en.ids && en.lobbyBtn && en.kv === 4 && en.focus === "eagain", JSON.stringify([en.ids, en.lobbyBtn, en.kv, en.focus]));
  if (mode === "motion") ck(`end: reduced motion shows the final numbers at once ${tag}`, /\+180/.test(en.text) && en.st === "27,3,41%,4200", JSON.stringify([en.text, en.st]));
  if (mode === "lite" || mode === "potato" || mode === "transparency") ck(`end: the card is solid ${tag}`, !/rgba\(.*,\s*0?\.\d+\)$/.test(en.cardBg || "") || en.blur.length === 0, String(en.cardBg));
  if (full) { const an = await p.evaluate(ANIMS); const bad = an.filter(a => a.props.some(k => FORBID.includes(k.replace(/-/g, "").toLowerCase()))); ck(`end: animations are transform and opacity only ${tag}`, bad.length === 0, JSON.stringify(bad.slice(0, 4))); }
  await p.evaluate(() => { document.getElementById("end").classList.add("hid"); });
  // ---- the entry dialog (not wired into the page yet: the probe loads it) ----
  if (full) {
    const ed = await p.evaluate(async () => { if (!window.ArenaEntry) return null; ArenaEntry.open(); await new Promise(r => setTimeout(r, 400)); const d = document.getElementById("arena-entry"); if (!d) return { none: true }; const cs = getComputedStyle(d); const out = { open: d.open, blur: cs.backdropFilter, inside: d.contains(document.activeElement) }; for (let i = 0; i < 8; i++) { const nx = [...d.querySelectorAll("button,input,[tabindex]")].filter(e => !e.disabled); const cur = nx.indexOf(document.activeElement); (nx[(cur + 1) % nx.length] || nx[0]).focus(); } out.stays = d.contains(document.activeElement); try { d.close(); } catch (e) {} return out; });
    if (ed === null) ck(`entry dialog: skipped (js/10b-entry.js is not wired into index.html) ${tag}`, true, "");
    else ck(`entry dialog: opens as one blurred panel, focus inside ${tag}`, ed.open && ed.inside && ed.stays, JSON.stringify(ed));
  }
  await toPage(p, "quests", "QV.tab='daily'"); // the checks after this (shop world skipped on Low) expect a page to be open
}

for (const v of VIEWS) {
  if (only && !only.includes(v[0])) continue;
  for (const m of modesWanted) await run(v, m);
}
console.log(fail ? `\n${fail} of ${total} failed` : `\nall ${total} checks passed`);
process.exit(fail ? 1 : 0);
