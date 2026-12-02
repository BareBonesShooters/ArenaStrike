#!/usr/bin/env node
// node tools/probe-blocked-signin.mjs   acts like a school network that blocks *.supabase.co, then tries to sign in.
//  blocked:  supabase.co refused, no fallback set      -> sign-in must fail with the plain "network blocks" message
//  fallback: supabase.co refused, fallback host set     -> sign-in must reach the fallback host (a canned reply here)
//  offline:  signed in before, supabase.co refused      -> their own save loads from this device and keeps saving there
// Nothing here touches the real account server.
import { serve, launch } from "./lib/browser.mjs";

const FALLBACK = "https://accounts.example.test";
const { srv, url } = await serve();
const browser = await launch({ headless: true });
let fail = 0;
for (const mode of ["blocked", "fallback"]) {
  const page = await browser.newPage();
  const hits = [];
  await page.route(/supabase\.co/, r => r.abort("blockedbyclient"));
  await page.route(u => u.href.startsWith(FALLBACK), r => { hits.push(new URL(r.request().url()).pathname);
    r.fulfill({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }) }); });
  if (mode === "fallback") await page.route(/supabase-config\.js/, async r => { const res = await r.fetch(); const body = (await res.text()).replace('"siteUrl"', `"fallbackUrls": ["${FALLBACK}"],\n  "siteUrl"`); r.fulfill({ response: res, body }); });
  await page.addInitScript(() => { window.__HARNESS = true; });
  await page.goto(url + "index.html");
  await page.waitForFunction(() => window.ArenaAccount && window.ArenaAccount.client, null, { timeout: 30000 });
  const msg = await page.evaluate(async () => { try { const r = await ArenaAccount.client.auth.signInWithPassword({ email: "probe@example.test", password: "not-a-real-password" }); return r.error ? r.error.message : "no error"; } catch (e) { return "threw: " + e.message; } });
  const ok = mode === "blocked" ? /blocked|can't reach|cannot reach/i.test(msg) : hits.some(p => p.startsWith("/auth/v1/token")) && /Invalid login/.test(msg);
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${mode.padEnd(8)} ${msg}${hits.length ? "  (fallback got " + hits.join(", ") + ")" : ""}`);
  await page.close();
}
// a player who signed in before, now on a blocked network: their own save must load from this device and keep saving here
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
for (const [label, exp] of [["offline", 3600], ["offline-expired", -3600]]) {
  const page = await browser.newPage();
  await page.route(/supabase\.co/, r => r.abort("blockedbyclient"));
  const now = Math.floor(Date.now() / 1000), at = now + exp;
  const jwt = [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: "u-test", exp: at, aud: "authenticated", role: "authenticated" }), "sig"].join(".");
  const session = { access_token: jwt, refresh_token: "r-test", token_type: "bearer", expires_in: exp, expires_at: at, user: { id: "u-test", aud: "authenticated", email: "probe@example.test" } };
  await page.addInitScript(({ session }) => { window.__HARNESS = true; if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", 1);
    localStorage.setItem("sb-bjwjkhkfbismtipworth-auth-token", JSON.stringify(session));
    localStorage.setItem("arena_sync_u-test", JSON.stringify({ revision: 4, dirty: false, data: { coins: 777, name: "Saved" } })); }, { session });
  const look = async () => { await page.waitForFunction(() => window.ArenaAccount && ArenaAccount.ready, null, { timeout: 30000 });
    return page.evaluate(() => ({ user: ArenaAccount.user?.id || null, coins: S.coins, msg: ArenaAccount.message })); };
  await page.goto(url + "index.html");
  const a = await look();
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  a.accountPage = await page.evaluate(async () => { try { Title.end(); } catch (e) {} openPage("account"); await new Promise(r => setTimeout(r, 300)); return /unreachable/.test(document.body.innerText) ? "shows status" : "no status"; });
  a.accountPage += errs.length ? " ERR " + errs[0] : "";
  await page.evaluate(() => { S.coins = 901; sv(); dispatchEvent(new Event("pagehide")); });
  await page.waitForTimeout(300);
  await page.reload();
  const b = await look();
  const ok = a.user === "u-test" && a.coins === 777 && b.user === "u-test" && b.coins === 901 && /unreachable/.test(a.msg) && a.accountPage === "shows status";
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label.padEnd(15)} first ${JSON.stringify(a)}  after reload ${JSON.stringify(b)}`);
  await page.close();
}
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
