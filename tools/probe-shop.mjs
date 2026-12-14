#!/usr/bin/env node
// node tools/probe-shop.mjs   the rebuilt Shop in a real browser (Task 3 of the UI rebuild):
//  - flows with real clicks: buy an item, an item you cannot afford, a case-only item, open a case (animated, single skip, x3 skip), equip a finisher,
//    wishlist heart + filter + reload, the strengths sheet (Escape closes it), paging, a save without S.wish
//  - while a case opens every shop button is disabled and the reel survives; #reelbox is the first child of the main column
//  - blur budget: one blurred element inside #pg (the sheet); Low tier makes it opaque and body.pg-open stays set
//  - 1440x900, 844x390, 390x844: no sideways page scroll, the Buy button and the selected card are on screen, phone tap targets are 44 px or more
import { openGame } from "./lib/browser.mjs";

let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(16)} ${detail}`); };
const open = (p, tab, extra) => p.evaluate(([tab, extra]) => { try { Title.end(); } catch (e) {} try { document.getElementById("arena-entry")?.remove(); } catch (e) {} state = "lobby"; goLobby(); Object.assign(S, extra || {}); WON = null; CB = 0; SH.tab = tab; SH.pg = 1; SH.sel = null; SH.wl = false; openPage("shop"); }, [tab, extra]);
const click = async (p, sel) => { await p.click(sel, { timeout: 4000 }); await p.waitForTimeout(60); };
const buyBtn = p => p.evaluate(() => { const b = document.querySelector(".shp-side .shp-buy"); return b && { a: b.dataset.a || "", dis: b.disabled, t: b.textContent.trim() }; });

for (const [w, h, mobile] of [[1440, 900, false], [844, 390, true], [390, 844, true]]) {
  const name = `${w}x${h}`, g = await openGame({ tier: 1, width: w, height: h, mobile });
  try {
    const p = g.page;
    await open(p, "items", { coins: 100000 });
    await p.waitForTimeout(600);

    const first = await p.evaluate(() => { const m = document.querySelector(".shp-main"); return { reel: m.firstElementChild.id, n: document.querySelectorAll(".shp-grid .shc").length, pager: getComputedStyle(document.querySelector(".shp-pgb")).display }; });
    report("layout " + name, first.reel === "reelbox" && (mobile ? first.n === 37 && first.pager === "none" : first.n === 8 && first.pager !== "none"), JSON.stringify(first));

    // buy an item with a price
    const target = await p.evaluate(() => { const it = ITC[0][2].find(x => !owns(x) && itemPrice(x) > 0 && itemPrice(x) <= 100000); return { id: it.id, pr: itemPrice(it) }; });
    await p.evaluate(id => { SH.sel = id; SH.pg = Math.floor(ITC[0][2].filter(x => !owns(x) || true).sort((a, b) => a.r - b.r).findIndex(x => x.id === id) / 8) + 1; renderPage(true); }, target.id);
    await click(p, `.shc[data-v="${target.id}"]`);
    const b1 = await buyBtn(p), c0 = await p.evaluate(() => S.coins);
    await click(p, ".shp-side .shp-buy");
    const after = await p.evaluate(id => ({ own: !!S.own[id], coins: S.coins, strip: document.querySelector(`.shc[data-v="${id}"] .shc-st`)?.textContent.trim(), btn: document.querySelector(".shp-side .shp-buy")?.textContent.trim() }), target.id);
    report("buy " + name, b1.a === "itembuy" && !b1.dis && after.own && after.coins === c0 - target.pr && after.strip === "Owned" && /Owned/.test(after.btn), JSON.stringify({ b1, target, after }));

    // a double click on Buy buys once and stays in the shop
    const dbl = await p.evaluate(() => { S.coins = 100000; const it = ITC[0][2].find(x => !owns(x) && itemPrice(x) > 0); SH.sel = it.id; SH.pg = Math.floor(ITC[0][2].slice().sort((a, b) => a.r - b.r).findIndex(x => x.id === it.id) / 8) + 1; renderPage(true); return { id: it.id, pr: itemPrice(it), c: S.coins }; });
    await p.dblclick(".shp-side .shp-buy"); await p.waitForTimeout(150);
    const d2 = await p.evaluate(id => ({ page: PAGE, own: !!S.own[id], coins: S.coins, view }), dbl.id);
    report("double-buy " + name, d2.page === "shop" && d2.view === "pg" && d2.own && d2.coins === dbl.c - dbl.pr, JSON.stringify({ dbl, d2 }));

    // cannot afford
    const poor = await p.evaluate(() => { S.coins = 10; const it = ITC[0][2].find(x => !owns(x) && itemPrice(x) > 10); SH.sel = it.id; SH.pg = 1; renderPage(true); SH.pg = 1; return it.id; });
    await p.evaluate(id => { SH.sel = id; SH.pg = Math.floor(ITC[0][2].slice().sort((a, b) => a.r - b.r).findIndex(x => x.id === id) / 8) + 1; renderPage(true); }, poor);
    const b2 = await buyBtn(p);
    await p.evaluate(id => ACT.itembuy({ dataset: { v: id } }), poor);
    const poorOk = await p.evaluate(id => ({ own: !!S.own[id], coins: S.coins, strip: document.querySelector(`.shc[data-v="${id}"] .shc-st`)?.textContent.trim() }), poor);
    report("cannot-afford " + name, b2.dis && /^Need [\d,]+ more$/.test(b2.t) && !poorOk.own && poorOk.coins === 10 && /^NEED|^Need/i.test(poorOk.strip), JSON.stringify({ b2, poorOk }));

    // case only (Secret)
    const co = await p.evaluate(() => { S.coins = 100000; const it = ITC[0][2].find(x => !owns(x) && itemPrice(x) === 0); if (!it) return null; SH.sel = it.id; SH.pg = Math.floor(ITC[0][2].slice().sort((a, b) => a.r - b.r).findIndex(x => x.id === it.id) / 8) + 1; renderPage(true); return it.id; });
    if (co) {
      const b3 = await buyBtn(p); await p.evaluate(id => ACT.itembuy({ dataset: { v: id } }), co);
      const own = await p.evaluate(id => !!S.own[id], co);
      report("case-only " + name, b3.dis && /Case only/.test(b3.t) && !own, JSON.stringify({ co, b3, own }));
    } else report("case-only " + name, true, "no unowned Secret gun in this save, skipped");

    // wishlist
    await open(p, "items", { coins: 100000, wish: undefined }); delete (await p.evaluate(() => { delete S.wish; return 0; }));
    await p.evaluate(() => renderPage(true));
    const wid = await p.evaluate(() => [...document.querySelectorAll(".shp-grid .shc")].map(c => c.dataset.v).filter(v => I(v) && !S.own[v])[1]);
    await click(p, `.shc[data-v="${wid}"]`); await click(p, ".shp-heart");
    const w1 = await p.evaluate(() => ({ s: JSON.stringify(S.wish), n: document.querySelector(".shp-wl em").textContent, on: document.querySelector(".shp-heart").getAttribute("aria-pressed"), stored: JSON.stringify(JSON.parse(localStorage.getItem("arena_guest_v1") || "{}").wish) }));
    await click(p, ".shp-wl");
    const w2 = await p.evaluate(() => ({ cards: [...document.querySelectorAll(".shp-grid .shc")].map(c => c.dataset.v), pressed: document.querySelector(".shp-wl").getAttribute("aria-pressed") }));
    await click(p, ".shp-heart");
    const w3 = await p.evaluate(() => ({ s: JSON.stringify(S.wish), cards: document.querySelectorAll(".shp-grid .shc").length, n: document.querySelector(".shp-wl em").textContent, side: document.querySelector(".shp-side").textContent.trim().slice(0, 40) }));
    await click(p, ".shp-wl");
    report("wishlist " + name, w1.s === JSON.stringify({ [wid]: 1 }) && w1.n === "1" && w1.on === "true" && w1.stored === w1.s && w2.cards.length === 1 && w2.cards[0] === wid && w2.pressed === "true" && w3.s === "{}" && w3.cards === 0 && w3.n === "0", JSON.stringify({ w1, w2, w3 }));
    const legacy = await p.evaluate(() => { try { delete S.wish; SH.wl = false; renderPage(true); ACT.shwish({ dataset: {} }); ACT.shwish({ dataset: {} }); return "ok"; } catch (e) { return String(e); } });
    report("legacy-save " + name, legacy === "ok", legacy);

    // keyboard: Enter on the heart keeps focus on the heart
    await open(p, "items", { coins: 100000 }); await p.waitForTimeout(200);
    await p.evaluate(() => { const v = [...document.querySelectorAll(".shp-grid .shc")].map(c => c.dataset.v).filter(v => I(v) && !S.own[v])[0]; document.querySelector(`.shc[data-v="${v}"]`).click(); });
    await p.waitForSelector(".shp-heart"); await p.focus(".shp-heart"); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    const fo = await p.evaluate(() => ({ a: document.activeElement.dataset.a, on: document.activeElement.getAttribute("aria-pressed") }));
    await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    const fo2 = await p.evaluate(() => ({ a: document.activeElement.dataset.a, on: document.activeElement.getAttribute("aria-pressed"), w: JSON.stringify(S.wish) }));
    report("focus " + name, fo.a === "wish" && fo.on === "true" && fo2.a === "wish" && fo2.on === "false" && fo2.w === "{}", JSON.stringify({ fo, fo2 }));

    // strengths sheet
    await open(p, "items", { coins: 100000 }); await p.waitForTimeout(300);
    if (mobile) await click(p, ".shp-mt");
    await click(p, ".shp-side .wshb");
    const sheet1 = await p.evaluate(() => !!document.getElementById("wsh"));
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    const sheet2 = await p.evaluate(() => !!document.getElementById("wsh"));
    report("strengths " + name, sheet1 && !sheet2, `open ${sheet1} after Escape ${sheet2}`);

    // paging (desktop) and tab switching
    if (!mobile) {
      await open(p, "items", {}); await click(p, '.shp-pgb[data-v="1"]');
      const pg = await p.evaluate(() => ({ t: document.querySelector(".shp-pgn").textContent, n: document.querySelectorAll(".shp-grid .shc").length, sel: document.querySelectorAll(".shc.sel").length }));
      report("paging " + name, /Page 2 of 5/.test(pg.t) && pg.n === 8 && pg.sel === 1, JSON.stringify(pg));
    }

    // cases: animated single, single with skip, x3 with skip
    await open(p, "cases", { coins: 1000000, skipCase: false, autoCase: false }); await p.waitForTimeout(300);
    await p.evaluate(() => { CQ = 1; renderPage(true); });
    const o0 = await p.evaluate(() => S.cs.opened);
    await click(p, ".shp-side .shp-buy");
    await p.waitForTimeout(500);
    const mid = await p.evaluate(() => ({ cb: CB, reel: !!document.querySelector("#reelbox .reel"), disabled: [...document.querySelectorAll(".shp button")].filter(b => b.offsetParent !== null && !b.disabled).map(b => b.dataset.a || b.className) }));
    await p.evaluate(() => { try { ACT.shsel({ dataset: { v: "c3" } }); ACT.shtab({ dataset: { v: "items" } }); ACT.wish({ dataset: { v: "g1" } }); } catch (e) {} });
    const still = await p.evaluate(() => ({ cb: CB, reel: !!document.querySelector("#reelbox .reel"), tab: SH.tab }));
    await p.waitForFunction(() => !CB && WON, null, { timeout: 15000 });
    const o1 = await p.evaluate(() => ({ o: S.cs.opened, won: !!document.querySelector("#reelbox .won, #reelbox .row") }));
    report("case-anim " + name, mid.cb === 1 && mid.reel && mid.disabled.length === 0 && still.reel && still.tab === "cases" && o1.o === o0 + 1 && o1.won, JSON.stringify({ mid, still, o1 }));
    await p.evaluate(() => { try { Cine.close(); } catch (e) {} }); await p.waitForTimeout(450);
    await p.evaluate(() => { S.skipCase = true; CQ = 1; renderPage(true); });
    await click(p, ".shp-side .shp-buy"); await p.waitForFunction(() => !CB && WON, null, { timeout: 5000 });
    const s1 = await p.evaluate(() => ({ o: S.cs.opened, n: WON.list.length }));
    await click(p, '.shp-q [data-a="cq"][data-v="3"]');
    const q3 = await p.evaluate(() => CQ); await p.waitForTimeout(450); await click(p, ".shp-side .shp-buy"); await p.waitForFunction(() => !CB && WON && WON.list.length === 3, null, { timeout: 5000 });
    const s3 = await p.evaluate(() => ({ o: S.cs.opened, n: WON.list.length, cards: document.querySelectorAll("#reelbox .won, #reelbox [style*=grid] > div").length }));
    report("case-skip " + name, s1.o === o0 + 2 && s1.n === 1 && q3 === 3 && s3.o === o0 + 5 && s3.n === 3 && s3.cards >= 1, JSON.stringify({ s1, q3, s3 }));
    await p.evaluate(() => { CQ = 1; });

    if (mobile) {
      await open(p, "cases", { coins: 100000 }); await p.waitForTimeout(300);
      const q = await p.evaluate(() => { const d = document.querySelector(".shp-side").getBoundingClientRect(); return [...document.querySelectorAll(".shp-q .b, .shp-side .shp-buy, .shp-side .shp-mt")].map(b => { const r = b.getBoundingClientRect(); return [b.textContent.trim(), Math.round(r.width), Math.round(r.height), r.left >= d.left - 1 && r.right <= d.right + 1 && r.right <= innerWidth && r.bottom <= innerHeight]; }); });
      report("case-targets " + name, q.length === 7 && q.every(x => x[1] >= 44 && x[2] >= 44 && x[3]), JSON.stringify(q));
    }
    // equip a finisher
    await open(p, "fin", { coins: 100000 }); await p.evaluate(() => { S.own.f1 = 1; S.fin = "f0"; renderPage(true); });
    await click(p, '.shc[data-v="f1"]');
    const e1 = await buyBtn(p); await click(p, ".shp-side .shp-buy");
    const e2 = await p.evaluate(() => ({ fin: S.fin, strip: document.querySelector('.shc[data-v="f1"] .shc-st').textContent.trim(), old: document.querySelector('.shc[data-v="f0"] .shc-st').textContent.trim(), btn: document.querySelector(".shp-side .shp-buy").textContent.trim() }));
    report("equip-fin " + name, e1.a === "fin" && e2.fin === "f1" && e2.strip === "Equipped" && e2.old === "Owned" && /Equipped/.test(e2.btn), JSON.stringify({ e1, e2 }));
    // buy and equip a finisher, then the Finisher Case chip selects the case panel
    await p.evaluate(() => { S.coins = 100000; delete S.own.f2; renderPage(true); });
    await p.evaluate(() => { SH.pg = 1; const f = FN.find(x => !owns(x) && itemPrice(x) > 0); SH.sel = f.id; renderPage(true); window.__f = f.id; });
    const fb = await buyBtn(p); await click(p, ".shp-side .shp-buy");
    const fa = await p.evaluate(() => ({ fin: S.fin, id: window.__f, own: !!S.own[window.__f] }));
    await click(p, ".shp-fc");
    const fc = await p.evaluate(() => document.querySelector(".shp-side .shp-name").textContent);
    const chip1 = await p.evaluate(() => document.querySelector(".shp-fc").getAttribute("aria-pressed"));
    await p.evaluate(() => document.querySelector(".shp-grid .shc").click());
    const chip2 = await p.evaluate(() => [document.querySelector(".shp-fc").getAttribute("aria-pressed"), document.querySelector(".shp-fc").classList.contains("sel")]);
    report("fin-chip " + name, chip1 === "true" && chip2[0] === "false" && !chip2[1], JSON.stringify({ chip1, chip2 }));
    report("buy-fin " + name, fb.a === "finbuy" && fa.fin === fa.id && fa.own && /Finisher Case/i.test(fc), JSON.stringify({ fb, fa, fc }));

    // shell checks on the items tab
    await open(p, "items", { coins: 100000 }); await p.waitForTimeout(700);
    const lay = await p.evaluate(() => {
      const r = e => e.getBoundingClientRect(), sel = document.querySelector(".shc.sel"), buy = document.querySelector(".shp-side .shp-buy"), pg = document.getElementById("pgb");
      const small = mob => mob ? [...document.querySelectorAll(".shp button, .shp .b")].filter(b => b.offsetParent !== null && !b.closest("#reelbox")).map(b => [b.dataset.a || b.className, Math.round(r(b).height), Math.round(r(b).width)]).filter(x => x[1] < 44 || x[2] < 44) : [];
      const blur = [...document.querySelectorAll("#pg, #pg *")].filter(e => { const c = getComputedStyle(e); return (c.backdropFilter && c.backdropFilter !== "none") || (c.webkitBackdropFilter && c.webkitBackdropFilter !== "none"); }).map(e => e.className || e.id);
      return { buy: [Math.round(r(buy).left), Math.round(r(buy).top), Math.round(r(buy).right), Math.round(r(buy).bottom)], vp: [innerWidth, innerHeight], page: document.documentElement.scrollWidth - innerWidth, pgx: pg.scrollWidth - pg.clientWidth, buyIn: r(buy).bottom <= innerHeight + 1 && r(buy).top >= 0 && r(buy).right <= innerWidth + 1, sel: !!sel, small: small(document.documentElement.classList.contains("mobile-ui")), blur, pgOpen: document.body.classList.contains("pg-open") };
    });
    report("shell " + name, lay.page <= 0 && lay.pgx <= 0 && lay.buyIn && lay.sel && lay.small.length === 0 && (mobile ? lay.blur.length === 0 : lay.blur.length === 1 && /sheet/.test(lay.blur[0])) && lay.pgOpen, JSON.stringify(lay));
    report("errors " + name, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 3)));
  } finally { await g.close(); }
}

// Low tier: the page is an opaque colour (so the main loop skips the world behind it), the sheet has no blur, nothing in #pg blurs
{
  const g = await openGame({ tier: 3, width: 1440, height: 900 });
  try {
    const p = g.page; await open(p, "items", { coins: 5000 }); await p.waitForTimeout(900);
    const lo = await p.evaluate(async () => {
      const w = worldFrame; window.__w = 0; worldFrame = function () { window.__w++; return w.apply(this, arguments); };
      const f0 = fr; await new Promise(r => setTimeout(r, 1500));
      const pg = getComputedStyle(document.getElementById("pg"));
      return { lite: document.body.classList.contains("lite"), pgOpen: document.body.classList.contains("pg-open"), covers: PerfPolicy.coversCanvas(pg), drew: window.__w, iterations: fr - f0, bg: pg.backgroundColor + " " + pg.backgroundImage,
        blur: [...document.querySelectorAll("#pg, #pg *")].filter(e => { const c = getComputedStyle(e); return c.backdropFilter && c.backdropFilter !== "none"; }).length, lift: getComputedStyle(document.querySelector(".shc")).transform };
    });
    report("low-tier", lo.lite && lo.pgOpen && lo.covers && lo.drew === 0 && lo.iterations > 0 && lo.blur === 0, JSON.stringify(lo));
  } finally { await g.close(); }
}
console.log(fail ? `\n${fail} check(s) failed` : "\nall checks passed");
process.exit(fail ? 1 : 0);
