import { fileURLToPath } from "node:url";
// The lobby and shop pictures used by tools/shots.mjs --ui (and by the UI probe later in this plan).
// Each scene says which viewport, phone mode and graphics tier to open, and how to reach the screen from a fresh load.
// A scene's setup(page) runs inside the game page; it must leave the screen ready to be photographed.
const VIEWPORTS = [
  { id: "1440x900", w: 1440, h: 900, mobile: false },
  { id: "844x390", w: 844, h: 390, mobile: true },
  { id: "390x844", w: 390, h: 844, mobile: true },
  { id: "1024x768", w: 1024, h: 768, mobile: true }, // a tablet (touch)
  { id: "901x700", w: 901, h: 700, mobile: false }, // a narrow desktop window, just over the 900 px breakpoint
  { id: "1180x820", w: 1180, h: 820, mobile: true }, // a large tablet, the top of the tablet range
];
export const VIEWPORT_LIST = VIEWPORTS;
const lobby = pick => page => page.evaluate(pick => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; sel = pick; goLobby(); lobbyUI();
}, pick);
const shop = tab => page => page.evaluate(tab => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; goLobby(); SH.tab = tab; openPage("shop");
}, tab);

// shop with coins in hand and an affordable, unowned card picked (the Buy button is live)
const shopPick = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; S.coins = 5000; goLobby(); SH.tab = "items"; SH.sel = null; SH.wl = false; openPage("shop");
  const c = [...document.querySelectorAll(".shp-grid .shc")].find(c => { const it = I(c.dataset.v); return it && !owns(it) && itemPrice(it) > 0 && itemPrice(it) <= S.coins; });
  if (c) ACT.shsel({ dataset: { v: c.dataset.v } });
});
// wishlist: five unowned items hearted, the wishlist filter on
const shopWish = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; S.coins = 1200; goLobby(); SH.tab = "items"; SH.sel = null; openPage("shop");
  const ids = [...document.querySelectorAll(".shp-grid .shc")].map(c => c.dataset.v).filter(id => { const it = I(id); return it && !owns(it); }).slice(0, 5);
  for (const id of ids) ACT.wish({ dataset: { v: id } });
  ACT.shwish({}); SH.sel = null; renderPage(true);
});
// the lobby scrolled to the end: the two-column Daily quests and Battle pass row
const lobbyCards = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; sel = "waves"; goLobby(); lobbyUI();
  setTimeout(() => { document.getElementById("lobby").scrollTop = 1e5; }, 700);
}).then(() => page.waitForTimeout(800));
// a page of the lobby (Loadout, Index, Battle pass, Quests, Settings, Help, Servers, Codes, Leaderboard, Account), optionally scrolled to an element
const pageScene = (key, to) => page => page.evaluate(([key, to]) => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; goLobby(); openPage(key);
  if (to) setTimeout(() => document.querySelector(to)?.scrollIntoView({ block: "center" }), 700);
}, [key, to]).then(() => to ? page.waitForTimeout(800) : 0);

const LOBBY_SCENES = [["lobby", "waves"], ["lobby-party", "party"], ["lobby-parkour", "parkour"]];
const SHOP_SCENES = [["shop-cases", "cases"], ["shop-items", "items"], ["shop-finishers", "fin"]];

export const SCENES = [];
for (const v of VIEWPORTS) {
  for (const [name, sel] of LOBBY_SCENES) SCENES.push({ name: `${name}_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: lobby(sel) });
  for (const [name, tab] of SHOP_SCENES) SCENES.push({ name: `${name}_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: shop(tab) });
}
// Low tier (body.lite: solid panels, no stagger): the lobby and the shop at desktop size
SCENES.push({ name: "lobby-low_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: lobby("waves") });
SCENES.push({ name: "shop-low_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: shop("cases") });

// shop: an item picked (Buy live) and the wishlist, at every size
for (const v of VIEWPORTS) {
  SCENES.push({ name: `shop-items-picked_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: shopPick });
  SCENES.push({ name: `shop-wishlist_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: shopWish });
}
// tablets: the quest and pass row at the end of the lobby scroll
for (const v of VIEWPORTS.filter(v => ["1024x768", "901x700", "1180x820"].includes(v.id))) {
  SCENES.push({ name: `lobby-cards_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: lobbyCards });
}
// every other page, desktop and phone (the pages sit on the opaque #pg), and Low tier for three of them
export const PAGE_SCENES = [["load", "loadout"], ["index", "index"], ["bp", "battlepass"], ["quests", "quests"], ["settings", "settings"], ["help", "help"], ["servers", "servers"], ["codes", "codes"], ["board", "leaderboard"], ["account", "account"]];
for (const v of VIEWPORTS.filter(v => v.id === "1440x900" || v.id === "390x844")) {
  for (const [key, name] of PAGE_SCENES) SCENES.push({ name: `page-${name}_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: pageScene(key) });
  SCENES.push({ name: `page-help-check_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: pageScene("help", "#ccsec") });
}
for (const [key, name] of PAGE_SCENES.filter(([k]) => ["load", "settings", "help"].includes(k))) SCENES.push({ name: `page-${name}-low_1440x900`, viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: pageScene(key) });
// reduced transparency (the OS setting): the same pages on solid panels, no blur
for (const [key, name] of PAGE_SCENES.filter(([k]) => ["help", "index", "account"].includes(k))) SCENES.push({ name: `page-${name}-solid_1440x900`, viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, transparency: true, setup: pageScene(key) });
SCENES.push({ name: "lobby-solid_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, transparency: true, setup: lobby("waves") });
SCENES.push({ name: "shop-solid_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, transparency: true, setup: shop("items") });
// a common laptop window (the review found PLAY off screen here): the lobby in two modes and the shop's Cases tab
for (const [id, w, h] of [["1366x657", 1366, 657], ["1366x768", 1366, 768]]) {
  SCENES.push({ name: `lobby_${id}`, viewport: { w, h }, mobile: false, tier: 1, setup: lobby("waves") });
  SCENES.push({ name: `lobby-party_${id}`, viewport: { w, h }, mobile: false, tier: 1, setup: lobby("party") });
  SCENES.push({ name: `shop-cases_${id}`, viewport: { w, h }, mobile: false, tier: 1, setup: shop("cases") });
}

// the pause screen (Phase B, Task 1): a match is started the way tools/smoke.mjs does, then paused. pause-parkour shows Restart run; pause-low is the Low tier (solid card)
const pauseScene = mode => page => page.evaluate(mode => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  if (state !== "lobby" && state !== "title") { try { quit(); } catch (e) {} }
  state = "lobby"; if (mode === "parkour") pkPicked = true;
  startGame0(mode); pauseGame(); try { PauseUI.tab("controls"); } catch (e) {}
}, mode);
for (const v of VIEWPORTS.filter(v => ["1440x900", "844x390", "390x844"].includes(v.id))) {
  SCENES.push({ name: `pause_${v.id}`, viewport: { w: v.w, h: v.h }, mobile: v.mobile, tier: 1, setup: pauseScene("waves") });
}
SCENES.push({ name: "pause-parkour_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: pauseScene("parkour") });
SCENES.push({ name: "pause-low_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: pauseScene("waves") });
// Task 2: the Audio tab, Leave match armed (the drain bar is frozen part-way so the picture is stable), the reduced-transparency solid deck, and the smallest phone
SCENES.push({ name: "pause-audio_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: async page => { await pauseScene("waves")(page); await page.evaluate(() => PauseUI.tab("audio")); } });
SCENES.push({ name: "pause-armed_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: async page => { await pauseScene("waves")(page); await page.evaluate(() => { PauseUI.askLeave(() => {}); const st = document.createElement("style"); st.textContent = "#pleave.arm::after{animation-delay:-1.2s!important;animation-play-state:paused!important}"; document.head.appendChild(st); }); } });
SCENES.push({ name: "pause-solid_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, transparency: true, setup: pauseScene("waves") });
SCENES.push({ name: "pause_375x667", viewport: { w: 375, h: 667 }, mobile: true, tier: 1, setup: pauseScene("waves") });
SCENES.push({ name: "pause-parkour_844x390", viewport: { w: 844, h: 390 }, mobile: true, tier: 1, setup: pauseScene("parkour") });

// Task 3 (mobile lobby): the smallest phone, and the top tab row scrolled to its end (every tab whole, the edge fade gone)
SCENES.push({ name: "lobby_375x667", viewport: { w: 375, h: 667 }, mobile: true, tier: 1, setup: lobby("waves") });
SCENES.push({ name: "lobby-tabs-end_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: async page => { await lobby("waves")(page); await page.evaluate(() => { const n = document.querySelector("#topbar .tb-scroll"); n.scrollLeft = 1e5; n.dispatchEvent(new Event("scroll")); }); await page.waitForTimeout(250); } });

// Task 4: Loadout with slot 3 picked and the owned-only filter on; Index on the missing filter with one item picked (the detail panel open)
const loadoutSlot3 = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; goLobby(); S.cur = 2; LK.own = true; openPage("load");
});
const indexLocked = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; goLobby(); IDX.cat = "gun"; IDX.f = "miss"; const it = G.find(x => !owns(x)); IDX.sel = it ? it.id : null; openPage("index");
});
SCENES.push({ name: "page-loadout-slot3_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: loadoutSlot3 });
SCENES.push({ name: "page-index-locked_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: indexLocked });
for (const [id, w, h] of [["1024x768", 1024, 768], ["844x390", 844, 390]]) {
  SCENES.push({ name: `page-loadout_${id}`, viewport: { w, h }, mobile: true, tier: 1, setup: pageScene("load") });
  SCENES.push({ name: `page-index_${id}`, viewport: { w, h }, mobile: true, tier: 1, setup: pageScene("index") });
}

// Task 5: Battle pass chapter 3 (tiers 51 to 57 claimed, 58 to 60 ready, 61 next) and the Weekly quests tab; plus the pass and quests at the other sizes
const bpChapter3 = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; goLobby(); S.bpXP = BP_XP[60] + 120; S.bpClaim = {}; for (let i = 1; i <= 57; i++) S.bpClaim[i] = 1; S.coins = 20000; BPV.ch = 2; openPage("bp");
});
const questsWeekly = page => page.evaluate(() => {
  try { Title.end(); } catch (e) {}
  try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
  state = "lobby"; goLobby(); QV.tab = "weekly"; openPage("quests");
});
SCENES.push({ name: "page-battlepass-chapter3_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: bpChapter3 });
SCENES.push({ name: "page-quests-weekly_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: questsWeekly });
for (const [id, w, h] of [["1024x768", 1024, 768], ["844x390", 844, 390]]) {
  SCENES.push({ name: `page-battlepass_${id}`, viewport: { w, h }, mobile: true, tier: 1, setup: pageScene("bp") });
  SCENES.push({ name: `page-quests_${id}`, viewport: { w, h }, mobile: true, tier: 1, setup: pageScene("quests") });
}
SCENES.push({ name: "page-battlepass-chapter3_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: bpChapter3 });
// the track states (the pass is local data, so only the art can really be "loading"): loading = the art of every card still decoding, empty and error = BPV.st (a preview hook used here only)
const bpState = st => async page => {
  await bpChapter3(page);
  await page.evaluate(st => {
    if (st === "loading") { setTimeout(() => document.querySelectorAll("#pgb .bpa2 .th[data-th]").forEach(e => { e.replaceChildren(); }), 600); }
    else { BPV.st = st; renderPage(true); }
  }, st);
  await page.waitForTimeout(st === "loading" ? 900 : 200);
};
for (const st of ["loading", "empty", "error"]) SCENES.push({ name: `page-battlepass-${st}_1440x900`, viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: bpState(st) });
SCENES.push({ name: "page-battlepass-error_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: bpState("error") });
SCENES.push({ name: "page-battlepass-low_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: bpChapter3 });
SCENES.push({ name: "page-quests-low_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: pageScene("quests") });
SCENES.push({ name: "page-battlepass-solid_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, transparency: true, setup: bpChapter3 });
for (const [id, w, h] of [["1024x768", 1024, 768], ["844x390", 844, 390]]) SCENES.push({ name: `page-battlepass-chapter3_${id}`, viewport: { w, h }, mobile: true, tier: 1, setup: bpChapter3 });
SCENES.push({ name: "page-quests-weekly_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: questsWeekly });

// Task 6: Settings, Help, Servers, Codes, Leaderboard, Updates, Account, the entry dialog and the end screen
const prep = "try { Title.end(); } catch (e) {} try { document.getElementById('arena-entry')?.remove(); } catch (e) {} state = 'lobby'; goLobby();";
const evalScene = (body, wait) => page => page.evaluate(new Function(prep + body)).then(() => wait ? page.waitForTimeout(wait) : 0);
const T6 = [["1440x900", 1440, 900, false], ["1024x768", 1024, 768, true], ["844x390", 844, 390, true], ["390x844", 390, 844, true]];
for (const [id, w, h, mobile] of T6) {
  for (const [key, name] of [["updates", "updates"], ["settings", "settings"], ["help", "help"], ["servers", "servers"], ["codes", "codes"], ["board", "leaderboard"], ["account", "account"]]) {
    if (SCENES.some(s => s.name === `page-${name}_${id}`)) continue;
    SCENES.push({ name: `page-${name}_${id}`, viewport: { w, h }, mobile, tier: 1, setup: pageScene(key) });
  }
}
// states: an empty board (no wins, no kills), a failed host (Net.err), the signed-out account on a phone
SCENES.push({ name: "page-leaderboard-empty_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: evalScene("S.board = {}; openPage('board');") });
SCENES.push({ name: "page-leaderboard-empty_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: evalScene("S.board = {}; openPage('board');") });
SCENES.push({ name: "page-servers-error_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: evalScene("Net.err = 'PeerJS failed to load. Check your internet connection.'; openPage('servers');") });
SCENES.push({ name: "page-servers-error_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: evalScene("Net.err = 'PeerJS failed to load. Check your internet connection.'; openPage('servers');") });
SCENES.push({ name: "page-account-signedout_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: pageScene("account") });
SCENES.push({ name: "page-codes-error_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: evalScene("openPage('codes'); const i = document.getElementById('reward-code'); i.value = 'NOPE-NOPE'; i.setAttribute('aria-invalid', 'true'); document.getElementById('redeem-status').textContent = 'That code is not valid. Check it and try again.'; document.getElementById('redeem-status').className = 'code-status error';") });
for (const [key, name] of [["settings", "settings"], ["servers", "servers"], ["board", "leaderboard"], ["codes", "codes"], ["account", "account"]]) SCENES.push({ name: `page-${name}-solid_1440x900`, viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, transparency: true, setup: pageScene(key) });
for (const [key, name] of [["servers", "servers"], ["board", "leaderboard"], ["codes", "codes"]]) SCENES.push({ name: `page-${name}-low_1440x900`, viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: pageScene(key) });
// the end screen (wait for the letters, the tiles and the count-up) and the entry dialog
// the pictures run with requestAnimationFrame frozen after the first one of a group, so the count-up is set to its end values by hand once the CSS entrance has played
const endFinal = "document.querySelectorAll('#est b[data-n],#er span[data-n]').forEach(e => { const n = +e.dataset.n; if (n) e.textContent = e.parentNode.id === 'er' ? '+' + n + ' coins' : String(n); });";
const endScene = body => page => evalScene(body, 3000)(page).then(() => page.evaluate(new Function(endFinal)));
const endBody = (win, title) => `endCard({ title: ${JSON.stringify(title)}, sub: 'Wave 8 of 8 cleared', stats: [['Kills', '27'], ['Deaths', '3'], ['Accuracy', '41%'], ['Score', '4200']], coins: 180, win: ${win}, again: 'waves' });`;
SCENES.push({ name: "end-win_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: endScene(endBody("true", "Victory")) });
SCENES.push({ name: "end-lose_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: endScene(endBody("false", "Defeat")) });
SCENES.push({ name: "end-neutral_844x390", viewport: { w: 844, h: 390 }, mobile: true, tier: 1, setup: endScene(endBody("null", "Run complete")) });
SCENES.push({ name: "end-win-low_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: endScene(endBody("true", "Victory")) });
// the sign-in dialog is not wired into index.html yet (js/10b-entry.js and css/entry.css are the unfinished entry screen, see UNWIRED in tools/check.mjs), so the picture loads both by hand
const entryScene = page => (async () => {
  await page.evaluate(() => { try { Title.end(); } catch (e) {} state = "lobby"; goLobby(); });
  if (!(await page.evaluate(() => !!window.ArenaEntry))) { await page.addScriptTag({ path: fileURLToPath(new URL("../../js/10b-entry.js", import.meta.url)) }); await page.addStyleTag({ path: fileURLToPath(new URL("../../css/entry.css", import.meta.url)) }); }
  await page.evaluate(() => ArenaEntry.open()); await page.waitForTimeout(400);
})();
SCENES.push({ name: "entry-dialog_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: entryScene });
SCENES.push({ name: "entry-dialog_390x844", viewport: { w: 390, h: 844 }, mobile: true, tier: 1, setup: entryScene });
// a name is used once (the Task 6 pictures above repeat a few of the earlier ones)
{ const seen = new Set(); for (let i = 0; i < SCENES.length; i++) { if (seen.has(SCENES[i].name)) SCENES.splice(i--, 1); else seen.add(SCENES[i].name); } }

// Task 7: the in-match HUD. A match is started the way tools/smoke.mjs does, the loop is stopped (so every picture is the same), one frame is drawn for the world behind the HUD,
// then the state is set by hand and the HUD frame runs once. Animations are switched off in the pictures; the elements that live only for a moment are held visible.
const HUD_HOLD = "*{animation:none!important;transition:none!important}.dn{opacity:1!important}#hm{opacity:1!important}#hdir.on{opacity:.9!important}#stb.on,#stb.on2,#kcf.k1,#kcf.k2{opacity:1!important}#stb::before{transform:none!important}#toasts{display:none!important}";
const hudScene = (mode, body = "") => async page => {
  await page.evaluate(mode => {
    try { Title.end(); } catch (e) {}
    try { document.getElementById("arena-entry")?.remove(); } catch (e) {}
    if (state !== "lobby" && state !== "title") { try { quit(); } catch (e) {} }
    state = "lobby"; if (mode === "parkour") pkPicked = true;
    window.__rafReal = window.__rafReal || window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    startGame0(mode);
  }, mode);
  await page.waitForTimeout(250);
  await page.evaluate(new Function(`
    P.fz = 0; P.prot = 0; document.getElementById("msg").textContent = "";
    for (let i = 0; i < 3; i++) loop(performance.now() + 16 * (i + 1));
    document.querySelectorAll(".dn,#stb").forEach(e => e.remove()); document.getElementById("kcf")?.classList.remove("k1", "k2"); document.getElementById("hdir")?.classList.remove("on");
    ${body}
    hudT = 0; Radar.frame(1); hudFrame(0);
    if (!document.getElementById("hudhold")) { const s = document.createElement("style"); s.id = "hudhold"; s.textContent = ${JSON.stringify(HUD_HOLD)}; document.head.appendChild(s); }
  `));
  await page.waitForTimeout(150);
};
const HB = {
  base: "S.coins = 1240; P.hp = 72; A.mag = Math.ceil(cg().m * .8); PU.on = 1;",
  boss: "wave = 7; spawnBoss(false, false); { const b = E.find(x => x.boss); b.hp = Math.round(b.hpMax * .62); bossLag = .7; bossHud(); } xp = Math.round(xpNeed * .42); PU.dmg = 1.15; PU.arm = .8; PU.regen = 2; P.sinceHit = 5; P.hp = 72;",
  hit: "hitMark(true); const d1 = cam.localToWorld(new T.Vector3(-1.4, .5, -7)), d2 = cam.localToWorld(new T.Vector3(1.6, .9, -9)); HX.num(null, d1, 48, true); HX.num(null, d2, 24, false); for (let i = 0; i < 3; i++) HX.kill({ t: 'mon', name: 'Spitter' }, i === 2); hurtDir({ x: P.x + 6, z: P.z + 6 });",
  low: "P.hp = 18; LH.frame(1); P.hp = 18;",
};
HB.boss1 = "wave = 10; spawnBoss(false, false); { const b = E.find(x => x.boss); b.hp = Math.round(b.hpMax * .62); bossLag = .7; bossHud(); }";
HB.banner = "wave = 10; HX.banner('Boss wave', 'Wave 10', 'bs');";
HB.wbanner = "wave = 7; HX.banner('Wave 7', '8 monsters', 'wv');";
HB.kill = "wave = 7; HX.kill({ t: 'mon', name: 'Spitter' }, true); HX.kill({ t: 'mon', name: 'Spitter' }, false); HX.kill({ t: 'mon', name: 'Spitter' }, true);";
const HUD_SIZES = [[1440, 900], [1024, 768]];
for (const [w, h] of HUD_SIZES) {
  const add = (name, mode, body, tier = 1) => SCENES.push({ name: `hud-${name}_${w}x${h}`, viewport: { w, h }, mobile: false, tier, setup: hudScene(mode, /banner/.test(name) ? body : `${body} hudWave = wave;`) });
  add("waves", "waves", `${HB.base} ${HB.boss}`);
  add("hit", "waves", `${HB.base} wave = 7; ${HB.hit}`);
  add("low", "waves", `${HB.base} wave = 7; ${HB.low}`);
  add("boss", "waves", `${HB.base} ${HB.boss1} P.hp = 72;`);
  add("banner", "waves", `${HB.base} ${HB.banner}`);
  add("wavebanner", "waves", `${HB.base} ${HB.wbanner}`);
  add("kill", "waves", `${HB.base} ${HB.kill}`);
}
SCENES.push({ name: "hud-duel_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: hudScene("duel", `${HB.base} myS = 3; opS = 2;`) });
SCENES.push({ name: "hud-parkour_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 1, setup: hudScene("parkour", "") });
SCENES.push({ name: "hud-low-tier_1440x900", viewport: { w: 1440, h: 900 }, mobile: false, tier: 3, setup: hudScene("waves", `${HB.base} ${HB.boss} ${HB.hit} hudWave = wave;`) });

// Task 8: the phone HUD (touch controls and the HUD together). Same states as the desktop pictures; the notch picture sets 44 px side insets through the variables the phone CSS reads.
const PHONE_SIZES = [[844, 390], [390, 844]];
for (const [w, h] of PHONE_SIZES) {
  const add = (name, mode, body, tier = 1) => SCENES.push({ name: `hud-${name}_${w}x${h}`, viewport: { w, h }, mobile: true, tier, setup: hudScene(mode, /banner/.test(name) ? body : `${body} hudWave = wave;`) });
  add("waves", "waves", `${HB.base} ${HB.boss}`);
  add("hit", "waves", `${HB.base} wave = 7; ${HB.hit}`);
  add("low", "waves", `${HB.base} wave = 7; ${HB.low}`);
  add("boss", "waves", `${HB.base} ${HB.boss1} P.hp = 72;`);
  add("banner", "waves", `${HB.base} ${HB.banner}`);
  add("wavebanner", "waves", `${HB.base} ${HB.wbanner}`);
  add("kill", "waves", `${HB.base} ${HB.kill}`);
}
SCENES.push({ name: "hud-parkour_844x390", viewport: { w: 844, h: 390 }, mobile: true, tier: 1, setup: hudScene("parkour", "") });
SCENES.push({ name: "hud-duel_844x390", viewport: { w: 844, h: 390 }, mobile: true, tier: 1, setup: hudScene("duel", `${HB.base} myS = 3; opS = 2;`) });
SCENES.push({ name: "hud-notch_844x390", viewport: { w: 844, h: 390 }, mobile: true, tier: 1, setup: async page => {
  await hudScene("waves", `${HB.base} ${HB.boss} ${HB.hit} hudWave = wave;`)(page);
  await page.evaluate(() => { const r = document.documentElement.style; r.setProperty("--ml", "44px"); r.setProperty("--mr", "44px"); r.setProperty("--mb", "21px"); r.setProperty("--tsl", "44px"); r.setProperty("--tsr", "44px"); r.setProperty("--tsb", "21px"); });
  await page.waitForTimeout(150);
} });
