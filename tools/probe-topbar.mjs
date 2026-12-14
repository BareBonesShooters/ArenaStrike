#!/usr/bin/env node
// node tools/probe-topbar.mjs   the top bar in a real browser at 1440x900, 1024x768, 844x390 and 390x844 (the phones in touch mode):
//  - the bar does not overflow sideways
//  - the More menu opens and every item can be hit (elementFromPoint at its centre returns the item), and an item opens its page
//  - the current tab is right synchronously after openPage() and after going back to the lobby (no wait for the 500 ms tick)
//  - on the phones, the bar's buttons are at least 44 px in both directions
import { openGame } from "./lib/browser.mjs";

let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(12)} ${detail}`); };
for (const [w, h, mobile] of [[1440, 900, false], [1024, 768, false], [844, 390, true], [390, 844, true]]) {
  const name = `${w}x${h}`;
  const g = await openGame({ tier: 1, width: w, height: h, mobile });
  try {
    const p = g.page;
    await p.evaluate(() => { try { Title.end(); } catch (e) {} state = "lobby"; goLobby(); });
    await p.waitForTimeout(700);
    await p.click("#tb-more"); await p.waitForTimeout(350);
    const hits = await p.evaluate(() => [...document.querySelectorAll("#tb-menu .tb-mi:not([hidden])")].map(b => {
      const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { id: b.dataset.v, ok: !!e && e.closest(".tb-mi") === b, w: Math.round(r.width), h: Math.round(r.height), onScreen: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
    }));
    report("more-hit " + name, hits.length >= 6 && hits.every(x => x.ok && x.onScreen && x.h >= 44), JSON.stringify(hits.map(x => x.ok && x.onScreen && x.h >= 44 ? x.id : `${x.id}!${x.ok ? "" : "hit "}${x.onScreen ? "" : "off "}${x.h}h`)));
    await p.click('#tb-menu [data-v="board"]'); await p.waitForTimeout(400);
    const pg = await p.evaluate(() => ({ view, PAGE, open: document.getElementById("tb-menu").classList.contains("open"), cur: [...document.querySelectorAll("#topbar [aria-current]")].map(x => x.id || x.dataset.v || x.dataset.a) }));
    report("more-open " + name, pg.view === "pg" && pg.PAGE === "board" && !pg.open && pg.cur.includes("tb-more"), JSON.stringify(pg));
    await p.evaluate(() => { goLobby(); });
    const sync1 = await p.evaluate(() => { openPage("shop"); return { cur: [...document.querySelectorAll("#topbar [aria-current]")].map(x => x.dataset.v || x.dataset.a) }; });
    report("sync-page " + name, sync1.cur.length === 1 && sync1.cur[0] === "shop", JSON.stringify(sync1));
    const sync2 = await p.evaluate(() => { show("lobby"); return { cur: [...document.querySelectorAll("#topbar [aria-current]")].map(x => x.dataset.v || x.dataset.a) }; });
    report("sync-lobby " + name, sync2.cur.length === 1 && sync2.cur[0] === "tabplay", JSON.stringify(sync2));
    if (mobile) {
      const small = await p.evaluate(() => [...document.querySelectorAll("#topbar .tb-tab, #topbar .tb-logo, #topbar .tb-gear, #topbar .tb-chip")].map(b => { const r = b.getBoundingClientRect(); return { n: b.id || b.className.split(" ")[0] + ":" + (b.dataset.v || ""), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.w < 44 || x.h < 44));
      report("targets " + name, small.length === 0, small.length ? JSON.stringify(small) : "all 44 px or more");
    }
    const ov = await p.evaluate(() => { const b = document.getElementById("topbar"); return { bar: b.scrollWidth - b.clientWidth, page: document.documentElement.scrollWidth - innerWidth }; });
    report("overflow " + name, ov.bar <= 0 && ov.page <= 0, JSON.stringify(ov));
    report("errors " + name, !g.errors.some(e => !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET|Failed to load resource/.test(e)), JSON.stringify(g.errors.slice(0, 2)));
  } finally { await g.close(); }
}
console.log(fail ? `\n${fail} failed` : "\nall checks passed");
process.exit(fail ? 1 : 0);
