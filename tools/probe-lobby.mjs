#!/usr/bin/env node
// node tools/probe-lobby.mjs   the lobby body in a real browser (Task 2 of the UI rebuild):
//  - every mode: the option rows (#o-*) and Host/Play show for the same modes as before the rebuild, the list is built once (rows keep identity) and only the highlight moves
//  - Solo/Party moves between the two sides of a game and back; the level arrows change the preview only, and only for Monster Rush and Co-op
//  - the difficulty note and the tiles read the game's own data; claiming from the pass card works and the card follows
//  - a finished match writes S.ms once, and a save without S.ms loads
//  - map pictures: the banner shows the map of the selected mode or level and changes with the level arrows; nothing under assets/maps is fetched at boot, and on Low the banner fetches none (only the backdrop behind the lobby does, after a change);
//    at most the shown picture and the next level are fetched; no request fails; the level name and note keep 4.5:1 over every one of the pictures; no layout shift; reduced motion: no fade
//  - blur budget: at most two blurred elements while the lobby shows; no sideways page scroll at 1440x900, 844x390, 390x844; PLAY on screen
import { openGame } from "./lib/browser.mjs";

const PICS = "/assets/maps/";
const lum = (r, g, b) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
// the banner's text over the picture: hide the glyphs, read the brightest pixel behind each text box (the chip of the note is part of the background), and compare it with the ink the text is drawn in.
// Worst case on purpose: the brightest pixel anywhere in the box, not the average.
async function bannerContrast(p) {
  await p.evaluate(() => { const st = document.createElement("style"); st.id = "pc-hide"; st.textContent = "#lvt,#lvcap,#lvnote{color:transparent!important;text-shadow:none!important}"; document.head.appendChild(st); });
  const info = await p.evaluate(() => {
    const box = e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return e.textContent && b.width ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; };
    const h = document.getElementById("mchead").getBoundingClientRect();
    return { head: { x: h.x, y: h.y, width: h.width, height: h.height }, boxes: { lvt: box(document.getElementById("lvt")), lvcap: box(document.getElementById("lvcap")), lvnote: box(document.getElementById("lvnote")) } };
  });
  const shot = await p.screenshot({ clip: info.head });
  const worst = await p.evaluate(async ({ b64, info }) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const x = c.getContext("2d"); x.drawImage(bmp, 0, 0);
    const out = {};
    for (const [k, b] of Object.entries(info.boxes)) {
      if (!b) continue;
      const d = x.getImageData(Math.max(0, Math.floor(b.x - info.head.x)), Math.max(0, Math.floor(b.y - info.head.y)), Math.min(c.width, Math.ceil(b.w)), Math.min(c.height, Math.ceil(b.h))).data;
      let best = null;
      const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
      for (let i = 0; i < d.length; i += 4) { const L = .2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2]); if (!best || L > best.L) best = { L, r: d[i], g: d[i + 1], b: d[i + 2] }; }
      out[k] = best;
    }
    return out;
  }, { b64: shot.toString("base64"), info });
  const ink = await p.evaluate(() => { document.getElementById("pc-hide").remove(); return ["lvt", "lvcap", "lvnote"].map(id => { const e = document.getElementById(id), cs = getComputedStyle(e); return [id, cs.color]; }); });
  const res = {};
  for (const [id, col] of ink) {
    const w = worst[id]; if (!w) continue;
    const m = col.match(/[\d.]+/g).map(Number), a = m.length > 3 ? m[3] : 1;
    const text = [0, 1, 2].map(i => m[i] * a + [w.r, w.g, w.b][i] * (1 - a));
    res[id] = ratio(lum(...text), w.L);
  }
  return res;
}
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(14)} ${detail}`); };

// the picture in the mode card banner (js/10-ui-pages.js mapPic/mcPic, css/ui-v6.css .mc-pic)
const shownPic = p => p.evaluate(() => { const t = document.querySelector("#mchead .mc-pic.top"); return t ? t.getAttribute("src").split("/").pop() : null; });
// positions of the card parts relative to the banner (a click may scroll the page by a pixel or two; that is not a shift inside the card)
const metrics = p => p.evaluate(() => { const h = document.querySelector("#mchead").getBoundingClientRect(), r = e => { const b = document.querySelector(e).getBoundingClientRect(); return [Math.round(b.x - h.x), Math.round(b.y - h.y), Math.round(b.width), Math.round(b.height)].join(); }; return [Math.round(h.width) + "x" + Math.round(h.height), r(".mc-body"), r("#go"), r("#lvt")].join("|"); });
async function pictureChecks(p, name, mobile, pics, badPic) {
  const q = ms => p.waitForTimeout(ms);
  await p.evaluate(() => { sel = "waves"; lvPreview = 0; lobbyUI(); }); await q(500);
  const id0 = await shownPic(p);
  report("pic-start " + name, id0 === "lv-hollow.webp", `Monster Rush level 1 shows ${id0}`);
  // arrows: the picture follows, one fade (opacity only), no movement, no layout shift
  await p.evaluate(() => { window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift" }); });
  await q(1000); // the entrance of the cards (a rise of a few pixels) has finished
  const m0 = await metrics(p);
  await p.click('[data-a="lvnext"]'); await q(60);
  const fade = await p.evaluate(() => { const t = document.querySelector("#mchead .mc-pic.top"), c = getComputedStyle(t); return { on: t.classList.contains("on"), prop: c.transitionProperty, ms: c.transitionDuration }; });
  await q(450); const id1 = await shownPic(p);
  await p.click('[data-a="lvprev"]'); await p.click('[data-a="lvprev"]'); await q(500); const id2 = await shownPic(p);
  const m1 = await metrics(p);
  const cls = await p.evaluate(() => window.__cls);
  report("pic-arrows " + name, id1 === "lv-dunes.webp" && id2 === "lv-temple.webp", `next ${id1}, prev prev ${id2}`);
  report("pic-fade " + name, fade.on && fade.prop === "opacity" && /^0\.2/.test(fade.ms), JSON.stringify(fade));
  const near = m0.split("|").length === m1.split("|").length && m0.split("|").every((a, i) => a.split(/[x,]/).every((v, j) => Math.abs(+v - +m1.split("|")[i].split(/[x,]/)[j]) <= 1)); // pixel rounding of a half-scrolled page
  report("pic-shift " + name, near && cls < 0.001, `layout shift ${cls}; ${near ? "banner, card, PLAY and title did not move" : m0 + " -> " + m1}`);
  // three quick clicks (a fade interrupted twice): the last level wins and exactly one layer is visible
  await p.evaluate(() => { lvPreview = 0; lobbyUI(); }); await q(450);
  for (let i = 0; i < 3; i++) await p.click('[data-a="lvnext"]');
  await q(600);
  const rapid = await p.evaluate(() => ({ id: document.querySelector("#mchead .mc-pic.top")?.getAttribute("src").split("/").pop(), op: [...document.querySelectorAll("#mchead .mc-pic")].map(e => +getComputedStyle(e).opacity) }));
  report("pic-rapid " + name, rapid.id === "lv-spire.webp" && rapid.op.length === 3 && rapid.op.filter(o => o === 1).length === 1 && rapid.op.filter(o => o === 0).length === 2, JSON.stringify(rapid));
  // every picture the lobby can show: it is the one the mode maps to, it loaded, and the title, caption and note keep 4.5:1 over it
  const cases = [...Array.from({ length: 8 }, (_, i) => ["waves", i]), ...["duel", "gg", "party", "duel1", "range", "parkour", "tut", "battle_sim", "sandbox"].map(m => [m, 0]), ["coop", 3]];
  const rows = []; let minR = 99, minAt = "", wrong = [];
  for (const [m, i] of cases) {
    await p.evaluate(([m, i]) => { sel = m; lvPreview = i; lobbyUI(); }, [m, i]); await q(340);
    const st = await p.evaluate(([m, i]) => { const t = document.querySelector("#mchead .mc-pic.top"); return { want: mapPic(m, i) + ".webp", got: t ? t.getAttribute("src").split("/").pop() : null, ok: !!t && t.naturalWidth > 0, pic: document.getElementById("mchead").classList.contains("pic") }; }, [m, i]);
    if (st.want !== st.got || !st.ok || !st.pic) wrong.push(`${m}/${i}: ${JSON.stringify(st)}`);
    const r = await bannerContrast(p);
    for (const [k, v] of Object.entries(r)) { rows.push(v); if (v < minR) { minR = v; minAt = `${m}/${i} ${st.got} ${k}`; } }
  }
  report("pic-modes " + name, wrong.length === 0, wrong.join(" | ") || `${cases.length} modes and levels show their own picture`);
  report("pic-contrast " + name, minR >= 4.5, `worst ${minR.toFixed(2)}:1 (${minAt}) over ${rows.length} text boxes`);
  const total = await pics();
  report("pic-failed " + name, badPic.length === 0, `${new Set(total).size} picture files fetched over ${cases.length} views; failed requests: ${badPic.length ? badPic : "none"}`);
}
const WANT = { // mode -> visible rows, as lobbyUI showed them before the rebuild
  duel: ["o-df", "o-rd"], gg: ["o-df"], party: ["o-party", "hostbtn"], waves: ["o-df", "o-gl"], duel1: ["o-party", "hostbtn"], coop: ["o-party", "hostbtn"],
  range: [], parkour: ["o-df", "o-pkk", "o-ghost"], battle_sim: [], sandbox: [], tut: [],
};
const ROWS = ["o-df", "o-rd", "o-pkk", "o-gl", "o-ghost", "o-party", "hostbtn"];
for (const [w, h, mobile] of [[1440, 900, false], [844, 390, true], [390, 844, true]]) {
  const name = `${w}x${h}`;
  const g = await openGame({ tier: 1, width: w, height: h, mobile });
  try {
    const p = g.page;
    const badPic = []; p.on("response", r => { if (r.url().includes(PICS) && r.status() >= 400) badPic.push(r.status() + " " + r.url()); }); p.on("requestfailed", r => { if (r.url().includes(PICS) && !/ERR_ABORTED/.test(r.failure()?.errorText || "")) badPic.push("failed " + r.url()); }); // a picture the player moved past before it arrived is cancelled by the browser, not failed
    const pics = () => p.evaluate(P => performance.getEntriesByType("resource").map(e => e.name).filter(n => n.includes(P)).map(n => n.split("/").pop()), PICS);
    await p.evaluate(() => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); });
    await p.waitForTimeout(700);
    if (!mobile) {
      const first = await p.evaluate(() => { window.__r0 = document.querySelector('#mds [data-v="waves"]'); return document.querySelectorAll("#mds .lm").length; });
      const bad = [];
      for (const m of Object.keys(WANT)) {
        await p.evaluate(m => document.querySelector(`#mds [data-v="${m}"]`).click(), m);
        const seen = await p.evaluate(rows => rows.filter(id => document.getElementById(id).offsetParent !== null), ROWS);
        const need = WANT[m];
        if (seen.slice().sort().join() !== need.slice().sort().join()) bad.push(`${m}: ${seen} vs ${need}`);
        const st = await p.evaluate(() => ({ same: window.__r0 === document.querySelector('#mds [data-v="waves"]'), on: [...document.querySelectorAll("#mds .lm.on")].map(b => b.dataset.v), go: document.getElementById("go").disabled, sel: document.querySelector(".lm-scroll").style.getPropertyValue("--sel") }));
        if (!st.same || st.on.join() !== m) bad.push(`${m} list ${JSON.stringify(st)}`);
        const tiles = await p.evaluate(() => document.getElementById("mtiles").offsetParent !== null);
        if (tiles !== ["duel", "gg", "waves", "range", "parkour", "tut"].includes(m)) bad.push(`${m} tiles ${tiles}`);
        if (m === "coop" && !st.go) bad.push("coop Play should be disabled");
        if (m !== "coop" && st.go) bad.push(m + " Play disabled");
      }
      report("modes " + name, first === 11 && bad.length === 0, `${first} rows; ` + (bad.join(" | ") || "rows match, list built once"));

      await p.evaluate(() => document.querySelector('#mds [data-v="waves"]').click());
      await p.click('[data-a="pty"][data-v="party"]');
      let s1 = await p.evaluate(() => sel); await p.click('[data-a="pty"][data-v="solo"]'); let s2 = await p.evaluate(() => sel);
      await p.evaluate(() => document.querySelector('#mds [data-v="duel"]').click());
      await p.click('[data-a="pty"][data-v="party"]'); const s3 = await p.evaluate(() => sel); await p.click('[data-a="pty"][data-v="solo"]'); const s4 = await p.evaluate(() => sel);
      await p.evaluate(() => document.querySelector('#mds [data-v="range"]').click());
      await p.click('[data-a="pty"][data-v="party"]'); const s5 = await p.evaluate(() => sel); await p.click('[data-a="pty"][data-v="solo"]'); const s6 = await p.evaluate(() => sel);
      report("solo-party " + name, s1 === "coop" && s2 === "waves" && s3 === "duel1" && s4 === "duel" && s5 === "party" && s6 === "range", [s1, s2, s3, s4, s5, s6].join(">"));

      await p.evaluate(() => document.querySelector('#mds [data-v="waves"]').click());
      const t0 = await p.evaluate(() => document.getElementById("lvt").textContent);
      await p.click('[data-a="lvnext"]'); const t1 = await p.evaluate(() => [document.getElementById("lvt").textContent, document.getElementById("lvcap").textContent, sel, mode]);
      await p.click('[data-a="lvprev"]'); await p.click('[data-a="lvprev"]'); const t2 = await p.evaluate(() => document.getElementById("lvcap").textContent);
      await p.evaluate(() => document.querySelector('#mds [data-v="duel"]').click());
      const arrows = await p.evaluate(() => document.getElementById("lvarr").offsetParent !== null);
      report("level-preview", t0 !== t1[0] && t1[1] === "Level 2 of 8" && t2 === "Level 8 of 8" && !arrows && t1[2] === "waves", JSON.stringify([t0, t1, t2, arrows]));

      const notes = await p.evaluate(() => { const o = {}; for (const m of ["waves", "duel", "gg", "parkour", "range"]) { document.querySelector(`#mds [data-v="${m}"]`).click(); o[m] = document.getElementById("dfnote").textContent; } return o; });
      report("diff-note", notes.waves.includes("health") && notes.waves.includes("Coins") && /Rookie Bot/.test(notes.duel) && /Rookie Bot/.test(notes.gg) && /Platform/.test(notes.parkour) && notes.range === "", JSON.stringify(notes));
      await p.evaluate(() => document.querySelector('#mds [data-v="waves"]').click());
      await p.click('#sg-df [data-v="impossible"]');
      const nm = await p.evaluate(() => { document.querySelector('#mds [data-v="waves"]').click(); const a = document.getElementById("dfnote").textContent; S.opt.df = "easy"; lobbyUI(); return a; });
      report("diff-follow", /×1\.1 health/.test(nm) && /×2\.2/.test(nm), nm);

      // pass card: claim from the lobby
      const pass = await p.evaluate(() => { S.bpXP = BP_XP[3]; S.bpClaim = {}; lobbyUI(); const before = document.getElementById("pcard").textContent; const c0 = S.coins; document.querySelector('#pcard [data-a="bpall"]').click(); return { before, after: document.getElementById("pcard").textContent, claimed: Object.keys(S.bpClaim).length, c0, c1: S.coins }; });
      report("pass-claim", /Claim 3 rewards/.test(pass.before) && /Open battle pass/.test(pass.after) && pass.claimed === 3, JSON.stringify(pass));
      const quest = await p.evaluate(() => document.getElementById("qcard").textContent);
      report("quest-card", /of \d+ started/.test(quest) && /Open quests/.test(quest), quest);

      // S.ms from a real match end and from a save without it
      const ms = await p.evaluate(() => { delete S.ms; lobbyUI(); const a = JSON.stringify(msGet("range")); startGame("range"); const st = state; const c = S.coins; endGame(true); return { a, st, ms: S.ms && S.ms.range, over: state }; });
      await p.evaluate(() => { try { goLobby(); } catch (e) {} });
      await p.evaluate(() => document.querySelector('#mds [data-v="range"]').click());
      await p.waitForTimeout(500);
      const tiles = await p.evaluate(() => [...document.querySelectorAll("#mtiles .mt")].map(t => t.textContent));
      report("ms-record", ms.a === '{"runs":0,"best":0,"coins":0,"avg":0}' && ms.ms && ms.ms.runs === 1 && /^Runs1$/.test(tiles[1]), JSON.stringify({ ...ms, tiles }));
      const blur = await p.evaluate(() => { document.querySelector('#mds [data-v="waves"]').click(); return [...document.querySelectorAll("#lobby *, #topbar *")].filter(e => { const c = getComputedStyle(e); return (c.backdropFilter && c.backdropFilter !== "none") || (c.webkitBackdropFilter && c.webkitBackdropFilter !== "none"); }).map(e => e.className); });
      report("blur-budget", blur.length <= 2, JSON.stringify(blur));
    }
    if (mobile) {
      const small = await p.evaluate(() => [...document.querySelectorAll('#lobby .mc-sw button, #lobby .mc-body .seg .b, #lobby .lb-cu summary, #lobby .lm, #lobby .lb-join .b, #lobby .lb-join input, #lobby .lc-btn, #lobby .mc-arr .pill, #lobby .mc-play, #lobby .mc-host, #lobby .lobby-help a')].filter(b => b.offsetParent !== null).map(b => { const r = b.getBoundingClientRect(); return { n: (b.className || b.tagName) + ":" + (b.dataset.v || b.textContent.trim().slice(0, 12)), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.h < 44 && !/lobby-help/.test(x.n)));
      report("targets " + name, small.length === 0, small.length ? JSON.stringify(small) : "44 px or more");
    }
    await pictureChecks(p, name, mobile, pics, badPic);
    const lay = await p.evaluate(() => { document.querySelector('#mds [data-v="waves"]').click(); const go = document.getElementById("go").getBoundingClientRect(); const act = document.querySelector(".mc-act").getBoundingClientRect(); return { page: document.documentElement.scrollWidth - innerWidth, lobby: document.getElementById("lobby").scrollWidth - document.getElementById("lobby").clientWidth, goIn: go.top >= 0 && go.bottom <= innerHeight, goH: Math.round(go.height), kh: getComputedStyle(document.getElementById("keyhints")).display }; });
    report("layout " + name, lay.page <= 0 && lay.lobby <= 0 && lay.goIn && lay.goH >= 44 && (mobile ? lay.kh === "none" : lay.kh !== "none"), JSON.stringify(lay));
    report("errors " + name, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}
// a fresh game, desktop, High: nothing under assets/maps is fetched while the title shows; opening the lobby on Monster Rush fetches exactly level 1 and its two neighbours (next, and the
// previous one, which wraps to level 8) and nothing else until an arrow is pressed; an arrow then shows its picture in the same task as the title (it was fetched already)
{
  const g = await openGame({ tier: 1, width: 1440, height: 900 });
  try {
    const p = g.page, got = () => p.evaluate(P => performance.getEntriesByType("resource").map(e => e.name).filter(n => n.includes(P)).map(n => n.split("/").pop()), PICS);
    const boot = await got();
    // the mode is chosen before the lobby opens: the backdrop behind the lobby asks for its own first picture on entry, and it must be the same level 1 the banner shows
    await p.evaluate(() => { sel = "waves"; lvPreview = 0; try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); lobbyUI(); });
    await p.waitForTimeout(900);
    const lobby = [...new Set(await got())].sort();
    report("pic-boot", boot.length === 0, boot.length ? "fetched at boot: " + boot : "nothing under assets/maps is fetched before the lobby shows");
    const want = ["lv-dunes.webp", "lv-hollow.webp", "lv-temple.webp"];
    report("pic-fetch", lobby.length <= 3 && lobby.join() === want.join(), `lobby open on Monster Rush, no arrow pressed: ${lobby} (never more than 3: level 1 and level 2 and 8 beside it)`);
    // the first picture fades in from the tint: the layer has the fade class, and the tint and scrim cross-fade with opacity
    const first = await p.evaluate(() => { const t = document.querySelector("#mchead .mc-pic.top"), h = getComputedStyle(document.getElementById("mchead"), "::before"), a = getComputedStyle(document.getElementById("mchead"), "::after"); return { on: t.classList.contains("on") || t.classList.contains("now"), tint: h.transitionProperty, scrim: a.transitionProperty }; });
    report("pic-first", first.on && first.tint === "opacity" && first.scrim === "opacity", JSON.stringify(first));
    // an arrow shows its picture in the same task as the title: next, then previous twice (the second wraps 1 -> 8)
    const sync = await p.evaluate(() => { const top = () => document.querySelector("#mchead .mc-pic.top")?.getAttribute("src").split("/").pop(), out = []; for (const [a, want] of [["lvnext", "lv-dunes.webp"], ["lvprev", "lv-hollow.webp"], ["lvprev", "lv-temple.webp"]]) { document.querySelector(`[data-a="${a}"]`).click(); out.push([document.getElementById("lvt").textContent, top() === want]); } return out; });
    report("pic-sync", sync.every(x => x[1]), JSON.stringify(sync));
    await p.waitForTimeout(500);
    // a second click inside a fade does not jump the first picture to full opacity: it keeps fading where it was
    await p.evaluate(() => { lvPreview = 0; lobbyUI(); }); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('[data-a="lvnext"]').click()); await p.waitForTimeout(70);
    const mid = await p.evaluate(() => { document.querySelector('[data-a="lvnext"]').click(); return [...document.querySelectorAll("#mchead .mc-pic")].map(e => ({ src: (e.getAttribute("src") || "").split("/").pop(), op: +getComputedStyle(e).opacity, now: e.classList.contains("now") })); });
    const dunes = mid.find(x => x.src === "lv-dunes.webp");
    await p.waitForTimeout(600);
    const end = await p.evaluate(() => [...document.querySelectorAll("#mchead .mc-pic")].map(e => +getComputedStyle(e).opacity));
    report("pic-interrupt", dunes && dunes.op > 0 && dunes.op < 0.99 && !dunes.now && end.filter(o => o === 1).length === 1, JSON.stringify({ mid, end }));
    // a quality change while the lobby is open: Low drops the picture at once, High brings it back, no lobbyUI call
    await p.evaluate(() => { Q.set(3); }); await p.waitForTimeout(300);
    const low = await p.evaluate(() => ({ lite: document.body.classList.contains("lite"), pic: document.getElementById("mchead").classList.contains("pic"), vis: [...document.querySelectorAll("#mchead .mc-pic")].filter(e => getComputedStyle(e).display !== "none" && +getComputedStyle(e).opacity > 0).length }));
    await p.evaluate(() => { Q.set(1); }); await p.waitForTimeout(700);
    const high = await p.evaluate(() => ({ lite: document.body.classList.contains("lite"), pic: document.getElementById("mchead").classList.contains("pic"), shown: document.querySelector("#mchead .mc-pic.top")?.getAttribute("src").split("/").pop(), vis: [...document.querySelectorAll("#mchead .mc-pic")].filter(e => +getComputedStyle(e).opacity > 0).length }));
    report("pic-quality-switch", low.lite && !low.pic && low.vis === 0 && !high.lite && high.pic && high.shown === "lv-corrupt.webp" && high.vis === 1, JSON.stringify({ low, high }));
  } finally { await g.close(); }
}
// a picture that fails (the network drops it, or the file is gone): the layers hide, the tint scrim stays, the title keeps 4.5:1 over it, and the next lobbyUI asks again
{
  const g = await openGame({ tier: 1, width: 1440, height: 900 });
  try {
    const p = g.page;
    await p.evaluate(() => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); sel = "waves"; lvPreview = 0; lobbyUI(); });
    await p.waitForTimeout(800);
    let broken = true;
    await p.route("**/assets/maps/lv-frost.webp", r => (broken ? r.fulfill({ status: 404, body: "gone" }) : r.continue()));
    // jump to level 5 (Frozen Pass, the whitest picture) so the failing picture would have been the worst case
    await p.evaluate(() => { lvPreview = 4; lobbyUI(); }); await p.waitForTimeout(600);
    const st = await p.evaluate(() => ({ pic: document.getElementById("mchead").classList.contains("pic"), vis: [...document.querySelectorAll("#mchead .mc-pic")].filter(e => +getComputedStyle(e).opacity > 0).length, title: document.getElementById("lvt").textContent }));
    const r = await bannerContrast(p), worst = Math.min(...Object.values(r));
    report("pic-error-hidden", !st.pic && st.vis === 0, JSON.stringify(st));
    report("pic-error-contrast", worst >= 4.5, `tint only, ${st.title}: ${Object.entries(r).map(([k, v]) => k + " " + v.toFixed(2)).join(", ")}`);
    broken = false;
    await p.evaluate(() => { lobbyUI(); }); await p.waitForTimeout(800);
    const back = await p.evaluate(() => ({ pic: document.getElementById("mchead").classList.contains("pic"), shown: document.querySelector("#mchead .mc-pic.top")?.getAttribute("src").split("/").pop() }));
    report("pic-error-retry", back.pic && back.shown === "lv-frost.webp", JSON.stringify(back));
  } finally { await g.close(); }
}
// reduced motion: the picture swaps without a fade. Low (and Potato): the tint stays, nothing is fetched and the img layers are not drawn
for (const [label, tier, rm] of [["reduced-motion", 1, true], ["low", 3, false], ["potato", 4, false]]) {
  const g = await openGame({ tier, width: 1440, height: 900 });
  try {
    const p = g.page;
    if (rm) await p.emulateMedia({ reducedMotion: "reduce" });
    const boot = await p.evaluate(P => performance.getEntriesByType("resource").map(e => e.name).filter(n => n.includes(P)), PICS); // nothing under assets/maps before the lobby is entered
    await p.evaluate(() => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); sel = "waves"; lvPreview = 0; lobbyUI(); });
    await p.waitForTimeout(600);
    if (rm) {
      await p.click('[data-a="lvnext"]'); await p.waitForFunction(() => document.querySelector("#mchead .mc-pic.top")?.getAttribute("src").endsWith("lv-dunes.webp"), null, { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(20);
      const r = await p.evaluate(() => { const t = document.querySelector("#mchead .mc-pic.top"), c = getComputedStyle(t); return { id: t.getAttribute("src").split("/").pop(), now: t.classList.contains("now"), on: t.classList.contains("on"), op: +c.opacity, dur: c.transitionDuration }; });
      report("pic-reduced-motion", r.id === "lv-dunes.webp" && r.now && !r.on && r.op === 1 && parseFloat(r.dur) < 0.001, JSON.stringify(r));
    } else {
      // Low and Potato: the mode-card banner draws and fetches nothing. The backdrop behind the lobby (#bk, js/10g-backdrop.js) does fetch after a change, so every file under assets/maps must be one #bk asked for
      const files = P => p.evaluate(P => [...new Set(performance.getEntriesByType("resource").map(e => e.name).filter(n => n.includes(P)).map(n => n.split("/").pop()))], P);
      const r = await p.evaluate(() => ({ lite: document.body.classList.contains("lite"), pic: document.getElementById("mchead").classList.contains("pic"), display: getComputedStyle(document.getElementById("mcpa")).display, srcs: ["mcpa", "mcpb", "mcpc"].map(i => document.getElementById(i).getAttribute("src")), bk: [...document.querySelectorAll("#bk .bk-pic")].map(e => (e.getAttribute("src") || "").split("/").pop()).filter(Boolean) }));
      await p.click('[data-a="lvnext"]'); await p.waitForTimeout(300);
      const got = await files(PICS), bk = await p.evaluate(() => [...document.querySelectorAll("#bk .bk-pic")].map(e => (e.getAttribute("src") || "").split("/").pop()).filter(Boolean));
      report("pic-" + label, r.lite && !r.pic && r.display === "none" && r.srcs.every(x => !x) && boot.length === 0 && got.length > 0 && got.every(f => bk.includes(f)), JSON.stringify({ ...r, boot, got, bk }));
    }
    report("pic-errors " + label, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}
console.log(fail ? `\n${fail} check(s) failed` : "\nall checks passed");
process.exit(fail ? 1 : 0);
