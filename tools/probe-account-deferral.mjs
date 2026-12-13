#!/usr/bin/env node
// node tools/probe-account-deferral.mjs   proves the account backend (js/supabase-config.js + js/vendor/supabase-2.118.0.js) stays out of the start-up path.
//  guest      a guest load: no request to the Supabase host or to any host but this one before the as3d-playable mark; both account scripts are asked for
//             only after it; the account button reads "Connecting..." and then "Account & profile"; no page error
//  blocked    the Supabase host refused (page.route + route.abort, like a school network): still reaches playable, no page error, no console error
//  signed-in  a remembered login plus the Supabase host refused: still reaches playable with no page error, then plays on the device's own save
//  stalled    the Supabase library request never answers: playable is reached, frames keep running, the button stays "Connecting...", no page error
//  missing    the Supabase library request fails: playable is reached, no page error, the button goes back to "Account & profile"
// Nothing here touches the real account server (every request to it is refused or never sent).
import { serve, launch } from "./lib/browser.mjs";

const { srv, url } = await serve();
const browser = await launch({ headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
let fail = 0;
const report = (name, ok, detail) => { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name.padEnd(10)} ${detail}`); };

async function open({ blockHost = false, stall = false, abortLib = false, session = null } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const seen = { errors: [], consoleErrors: [], requests: [] };
  page.on("pageerror", e => seen.errors.push(String(e.message || e)));
  page.on("console", m => { if (m.type() === "error") seen.consoleErrors.push(m.text()); });
  page.on("request", r => { if (/^https?:/.test(r.url())) seen.requests.push(r.url()); });
  if (blockHost) await page.route(/supabase\.co/, r => r.abort("blockedbyclient"));
  if (stall) await page.route(/vendor\/supabase-2\.118\.0\.js/, () => {}); // never fulfilled, never continued: the request just hangs
  if (abortLib) await page.route(/vendor\/supabase-2\.118\.0\.js/, r => r.abort("failed"));
  await page.addInitScript(({ session }) => {
    window.__HARNESS = true;
    window.__labels = [];
    document.addEventListener("DOMContentLoaded", () => {
      const read = () => { const b = document.getElementById("account-button"), t = b && (b.querySelector("span") || b).textContent; if (t && window.__labels[window.__labels.length - 1] !== t) window.__labels.push(t); };
      read(); new MutationObserver(read).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    if (session && !sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", 1);
      localStorage.setItem("sb-bjwjkhkfbismtipworth-auth-token", JSON.stringify(session));
      localStorage.setItem("arena_sync_u-test", JSON.stringify({ revision: 4, dirty: false, data: { coins: 777, name: "Saved" } }));
    }
  }, { session });
  await page.goto(url + "index.html", { waitUntil: "commit" });
  await page.waitForFunction(() => performance.getEntriesByName("as3d-playable").length > 0, null, { timeout: 60000, polling: 50 });
  return { page, seen };
}
const timing = page => page.evaluate(() => {
  const playable = performance.getEntriesByName("as3d-playable")[0].startTime;
  return { playable, resources: performance.getEntriesByType("resource").map(e => [e.name, e.startTime]) };
});
const hostOf = u => new URL(u).hostname;

try {
  // ---- guest
  {
    const { page, seen } = await open();
    const t = await timing(page);
    await page.waitForFunction(() => window.ArenaAccount && ArenaAccount.pending !== true, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    const before = t.resources.filter(([, at]) => at < t.playable).map(([n]) => n);
    const outsideBefore = [...new Set(before.map(hostOf).filter(h => h !== "127.0.0.1"))];
    const accountStarts = t.resources.filter(([n]) => /supabase/.test(n));
    const late = await page.evaluate(() => performance.getEntriesByType("resource").filter(e => /supabase/.test(e.name)).map(e => [e.name.split("/").pop().split("?")[0], Math.round(e.startTime)]));
    const labels = await page.evaluate(() => window.__labels);
    const state = await page.evaluate(() => ({ client: !!ArenaAccount.client, configured: ArenaAccount.configured, ready: ArenaAccount.ready, msg: ArenaAccount.message }));
    const allOutside = [...new Set(seen.requests.map(hostOf).filter(h => h !== "127.0.0.1"))];
    const accountBeforePlay = before.filter(n => /supabase/.test(n));
    const ok = outsideBefore.length === 0 && accountBeforePlay.length === 0 && late.length === 2 && late.every(([, at]) => at >= t.playable)
      && labels.includes("Connecting...") && labels[labels.length - 1] === "Account & profile" && state.client && state.configured && state.ready && allOutside.length === 0 && seen.errors.length === 0;
    report("guest", ok, `before playable (${Math.round(t.playable)} ms): ${before.length} requests, outside hosts [${outsideBefore}], account scripts before: ${accountBeforePlay.length}; account scripts asked for at ${late.map(l => l.join("@")).join(", ")} ms; button ${JSON.stringify(labels)}; outside hosts over the whole load [${allOutside}]; ${state.client ? "client built" : "NO client"}; page errors ${seen.errors.length}`);
    await page.close();
  }
  // ---- Supabase host refused
  {
    const { page, seen } = await open({ blockHost: true });
    await page.waitForFunction(() => window.ArenaAccount && ArenaAccount.pending !== true, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => ({ ready: ArenaAccount.ready, user: ArenaAccount.user?.id || null, msg: ArenaAccount.message }));
    report("blocked", seen.errors.length === 0 && seen.consoleErrors.length === 0 && st.ready && !st.user, `playable reached; page errors ${seen.errors.length}, console errors ${seen.consoleErrors.length}${seen.consoleErrors[0] ? " (" + seen.consoleErrors[0].slice(0, 80) + ")" : ""}; ready ${st.ready}, signed-in user ${st.user}, "${st.msg}"`);
    await page.close();
  }
  // ---- remembered login, Supabase host refused
  {
    const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
    const at = Math.floor(Date.now() / 1000) + 3600;
    const jwt = [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: "u-test", exp: at, aud: "authenticated", role: "authenticated" }), "sig"].join(".");
    const session = { access_token: jwt, refresh_token: "r-test", token_type: "bearer", expires_in: 3600, expires_at: at, user: { id: "u-test", aud: "authenticated", email: "probe@example.test" } };
    const { page, seen } = await open({ blockHost: true, session });
    await page.waitForFunction(() => window.ArenaAccount && ArenaAccount.ready, null, { timeout: 30000 });
    const st = await page.evaluate(() => ({ user: ArenaAccount.user?.id || null, coins: S.coins, msg: ArenaAccount.message }));
    report("signed-in", seen.errors.length === 0 && st.user === "u-test" && st.coins === 777 && /unreachable/.test(st.msg), `playable reached; page errors ${seen.errors.length}; user ${st.user}, coins ${st.coins}, "${st.msg}"`);
    await page.close();
  }
  // ---- library request never answers
  {
    const { page, seen } = await open({ stall: true });
    const f1 = await page.evaluate(() => fr);
    await page.waitForTimeout(2500);
    const f2 = await page.evaluate(() => fr);
    const st = await page.evaluate(() => ({ pending: ArenaAccount.pending, label: (document.querySelector("#account-button span") || {}).textContent }));
    report("stalled", seen.errors.length === 0 && f2 > f1 + 20 && st.pending && st.label === "Connecting...", `playable reached; frames ${f1} -> ${f2} in 2.5 s; still pending ${st.pending}, button "${st.label}"; page errors ${seen.errors.length}`);
    await page.close();
  }
  // ---- library request fails
  {
    const { page, seen } = await open({ abortLib: true });
    await page.waitForFunction(() => window.ArenaAccount && ArenaAccount.pending !== true, null, { timeout: 30000 });
    const st = await page.evaluate(() => ({ ready: ArenaAccount.ready, configured: ArenaAccount.configured, label: (document.querySelector("#account-button span") || {}).textContent, msg: ArenaAccount.message }));
    report("missing", seen.errors.length === 0 && st.ready && !st.configured && st.label === "Account & profile", `playable reached; page errors ${seen.errors.length}; ready ${st.ready}, configured ${st.configured}, button "${st.label}", "${st.msg}"`);
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
process.exit(fail ? 1 : 0);
