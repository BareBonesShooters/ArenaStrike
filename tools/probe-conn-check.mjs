#!/usr/bin/env node
// node tools/probe-conn-check.mjs   proves the Help page's "Check my connection" (js/10c-connection-check.js) in a real browser. Nothing here touches a real outside server:
// the account host is refused with page.route + route.abort (like a school filter) or answered with a canned reply, and the PeerJS broker is answered with a canned reply
// so the result does not depend on this machine's network.
//  blocked     account host refused: the game still reaches playable with no page error; a guest has contacted no outside host before playable and none before the check is
//              pressed; the check reports the account host as "Blocked or slow" with its advice sentence, the game host and the broker as "Reachable"; during the check only
//              the probed hosts were contacted, at their root, with no cookies, credentials or keys; the Copy button puts the plain-text report on the clipboard
//  reachable   every host answers: all three rows read Reachable, none shows advice, and Check again works
import { serve, launch, launchArgs } from "./lib/browser.mjs";

const { srv, url } = await serve();
const browser = await launch({ headless: true, args: launchArgs() });
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(10)} ${detail}`); };
const hostOf = u => new URL(u).host;
const JSON_OK = { status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "{}" };

async function open({ blockAccount }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const seen = { errors: [], consoleErrors: [], requests: [], headers: new Map() };
  page.on("pageerror", e => seen.errors.push(String(e.message || e)));
  page.on("console", m => { if (m.type() === "error") seen.consoleErrors.push(m.text()); });
  page.on("request", r => { if (/^https?:/.test(r.url())) { seen.requests.push(r.url()); seen.headers.set(r.url(), r.headers()); } });
  await page.route(/supabase\.co/, r => blockAccount ? r.abort("blockedbyclient") : r.fulfill(JSON_OK));
  await page.route(/^https:\/\/0\.peerjs\.com\//, r => r.fulfill(JSON_OK));
  await page.route(/\/precache\.json/, r => r.fulfill({ status: 200, contentType: "application/json", body: "{}" })); // the game host is probed at precache.json (a deploy has it, a plain checkout does not)
  await page.addInitScript(() => { window.__HARNESS = true; });
  await page.goto(url + "index.html", { waitUntil: "commit" });
  await page.waitForFunction(() => performance.getEntriesByName("as3d-playable").length > 0, null, { timeout: 60000, polling: 50 });
  await page.waitForFunction(() => window.ArenaAccount && ArenaAccount.pending !== true, null, { timeout: 30000 });
  return { page, context, seen };
}
const outside = list => [...new Set(list.map(hostOf).filter(h => h !== new URL(url).host))];
async function openHelp(page) {
  await page.click("#title"); // "Press any button": a click gets past the title screen to the lobby
  await page.waitForSelector('#lobby:not(.hid) [data-a="page"][data-v="help"]', { timeout: 10000 });
  await page.click('#lobby [data-a="page"][data-v="help"]');
  await page.waitForSelector('#ccsec [data-a="cccheck"]', { timeout: 10000 });
}
async function rows(page) {
  await page.waitForFunction(() => document.querySelectorAll("#cc-out .connrow").length >= 3, null, { timeout: 20000 });
  return page.evaluate(() => [...document.querySelectorAll("#cc-out .connrow")].map(li => ({ host: li.querySelector("b").textContent, word: li.querySelector(".connword").textContent, bad: li.classList.contains("bad"), advice: (li.querySelector(".connadv") || {}).textContent || "" })));
}

try {
  // ---- account host refused
  {
    const { page, context, seen } = await open({ blockAccount: true });
    const early = await page.evaluate(() => { const p = performance.getEntriesByName("as3d-playable")[0].startTime; return performance.getEntriesByType("resource").filter(e => e.startTime < p).map(e => e.name); });
    const outsideBeforePlay = outside(early), outsideBeforeClick = outside(seen.requests);
    await openHelp(page);
    const idle = await page.evaluate(() => ({ list: document.querySelectorAll("#cc-out .connrow").length, button: document.querySelector('#ccsec [data-a="cccheck"]').textContent }));
    const outsideOnHelp = outside(seen.requests);
    const mark = seen.requests.length;
    await page.click('#ccsec [data-a="cccheck"]');
    const r = await rows(page);
    const probed = seen.requests.slice(mark).filter(u => !/\.(js|css|woff2|png|svg|json)(\?|$)/.test(u) || outside([u]).length);
    const probedOutside = probed.filter(u => outside([u]).length);
    const sup = r.find(x => /supabase\.co$/.test(x.host)), game = r.find(x => x.host === new URL(url).host), broker = r.find(x => x.host === "0.peerjs.com");
    const cfgHost = hostOf(await page.evaluate(() => ARENA_CLOUD_CONFIG.url));
    const rootsOnly = probedOutside.every(u => new URL(u).pathname === "/" && new URL(u).search === "");
    const clean = probedOutside.every(u => { const h = seen.headers.get(u) || {}; return !h.cookie && !h.authorization && !h.apikey && !h["x-client-info"]; });
    const only = [...new Set(probedOutside.map(hostOf))].sort();
    await page.click('#ccsec [data-a="cccopy"]');
    await page.waitForTimeout(300);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const planned = await page.evaluate(() => ConnCheck.report([...document.querySelectorAll("#cc-out .connrow")].map(li => ({ host: li.querySelector("b").textContent, ok: !li.classList.contains("bad"), ms: parseInt(li.querySelector("small").textContent, 10) }))));
    const links = await page.evaluate(() => [...document.querySelectorAll("#ccsec a")].map(a => a.getAttribute("href")));
    const ok = seen.errors.length === 0 && outsideBeforePlay.length === 0 && outsideBeforeClick.length === 0 && outsideOnHelp.length === 0 && idle.list === 0 && idle.button === "Check my connection"
      && r.length === 3 && sup && sup.host === cfgHost && sup.bad && sup.word === "Blocked or slow" && /guest/i.test(sup.advice) && sup.advice.length > 30
      && game && !game.bad && game.word === "Reachable" && broker && !broker.bad && broker.word === "Reachable" && !game.advice && !broker.advice
      && only.join() === [cfgHost, "0.peerjs.com"].sort().join() && rootsOnly && clean
      && copied === planned && /^Arena Strike connection check\nBuild: \S+\n/.test(copied) && copied.split("\n").length === 5
      && links.length === 2 && links[0] === "connect.html" && links[1] === "https://github.com/BareBonesShooters/ArenaStrike/issues"
      && seen.consoleErrors.every(m => /ERR_BLOCKED_BY_CLIENT|Failed to load resource|supabase/i.test(m));
    report("blocked", ok, `playable reached; page errors ${seen.errors.length}; outside hosts before playable [${outsideBeforePlay}], before the click [${outsideBeforeClick}], with Help open [${outsideOnHelp}]; check contacted [${only}] at "/" only ${rootsOnly}, no cookies or keys ${clean}; rows ${r.map(x => `${x.host}=${x.word}`).join(", ")}; advice: "${sup && sup.advice}"; copy: ${JSON.stringify(copied)}; console errors from the refused host ${seen.consoleErrors.length}`);
    await context.close();
  }
  // ---- everything answers
  {
    const { page, context, seen } = await open({ blockAccount: false });
    await openHelp(page);
    await page.click('#ccsec [data-a="cccheck"]');
    const first = await rows(page);
    await page.click('#ccsec [data-a="cccheck"]');
    await page.waitForFunction(() => document.querySelector('#ccsec [data-a="cccheck"]').textContent === "Check again" && document.querySelectorAll("#cc-out .connrow").length >= 3, null, { timeout: 20000 });
    const again = await rows(page);
    const ok = seen.errors.length === 0 && seen.consoleErrors.length === 0 && first.length === 3 && first.every(x => !x.bad && x.word === "Reachable" && !x.advice) && again.length === 3 && again.every(x => !x.bad);
    report("reachable", ok, `page errors ${seen.errors.length}, console errors ${seen.consoleErrors.length}; rows ${first.map(x => `${x.host}=${x.word}`).join(", ")}; after Check again ${again.length} rows`);
    await context.close();
  }
} finally { await browser.close(); srv.close(); }
process.exit(fail ? 1 : 0);
