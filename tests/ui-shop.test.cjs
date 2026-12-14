"use strict";
// The shop rebuild (UI phase A, task 3): pure helpers cut out of js/10-ui-pages.js and run in a sandbox, the wishlist save shape, and the shop markup and CSS rules.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(ROOT, "js", "10-ui-pages.js"), "utf8");
const css = ["ui-v6.css", "ui-v6-small.css"].map(f => fs.readFileSync(path.join(ROOT, "css", f), "utf8")).join("\n"); // the phone and tablet rules live in the second file
const grab = n => { const m = src.match(new RegExp("^function " + n + "\\(.*\\)\\{.*\\}\\s*$", "m")); assert.ok(m, n + " exists as a one-line function"); return m[0]; };
function load(names, extra) {
  const ctx = { Math, Number, Object, Array, isFinite, Infinity, ...(extra || {}), out: null };
  vm.createContext(ctx); vm.runInContext(names.map(grab).join("\n") + "\nout={" + names.join(",") + "}", ctx);
  return ctx.out;
}
const H = load(["shopPage", "collectionSegs", "statPips", "wishIds", "wishToggle", "shState"]);

test("shopPage paginates, clamps the page to [1,pages] and treats 0 items as page 1 of 1", () => {
  const L = Array.from({ length: 19 }, (_, i) => i);
  const a = H.shopPage(L, 1, 8); assert.deepEqual([a.items.length, a.page, a.pages], [8, 1, 3]);
  const c = H.shopPage(L, 3, 8); assert.deepEqual([c.items.length, c.items[0], c.page, c.pages], [3, 16, 3, 3]);
  assert.equal(H.shopPage(L, 99, 8).page, 3); assert.equal(H.shopPage(L, -4, 8).page, 1); assert.equal(H.shopPage(L, NaN, 8).page, 1); assert.equal(H.shopPage(L, "2", 8).page, 2);
  const z = H.shopPage([], 5, 8); assert.deepEqual([z.items.length, z.page, z.pages], [0, 1, 1]);
  assert.equal(H.shopPage(L, 1, 19).pages, 1); assert.equal(H.shopPage(L, 1, 20).pages, 1);
});
test("shopPage with perPage Infinity (phones) returns everything on one page", () => {
  const L = Array.from({ length: 40 }, (_, i) => i), r = H.shopPage(L, 7, Infinity);
  assert.deepEqual([r.items.length, r.page, r.pages], [40, 1, 1]);
  assert.notEqual(r.items, L, "a copy, so a caller sorting it cannot change the list");
});
test("collectionSegs fills round(owned/total*20) segments and never divides by zero", () => {
  assert.equal(H.collectionSegs(5, 14), 7); assert.equal(H.collectionSegs(0, 0), 0); assert.equal(H.collectionSegs(14, 14), 20); assert.equal(H.collectionSegs(0, 14), 0);
  assert.equal(H.collectionSegs(20, 14), 20, "more owned than total clamps"); assert.equal(H.collectionSegs(-3, 14), 0); assert.equal(H.collectionSegs(1, 2, 10), 5);
});
test("statPips is 1..10 for every input, normalised to the maximum", () => {
  assert.equal(H.statPips(10, 10), 10); assert.equal(H.statPips(5, 10), 5); assert.equal(H.statPips(1, 1000), 1); assert.equal(H.statPips(0, 10), 1);
  assert.equal(H.statPips(50, 10), 10, "above the maximum clamps"); assert.equal(H.statPips(-5, 10), 1);
  for (const [v, m] of [[NaN, 10], [5, 0], [5, NaN], [undefined, undefined], [Infinity, 10], [3, Infinity]]) { const p = H.statPips(v, m); assert.ok(Number.isInteger(p) && p >= 1 && p <= 10, `${v}/${m} -> ${p}`); }
});
test("wishlist: toggling on a save without S.wish works, twice returns to empty, other keys survive", () => {
  const S = { coins: 5, own: { g0: 1 }, future: { x: 1 } };
  assert.deepEqual([...H.wishIds(S)], [], "reading a save without S.wish does not throw or create it"); assert.equal(S.wish, undefined);
  assert.equal(H.wishToggle(S, "g3"), true); assert.deepEqual([...H.wishIds(S)], ["g3"]);
  assert.equal(H.wishToggle(S, "s7"), true); assert.deepEqual([...H.wishIds(S)].sort(), ["g3", "s7"]);
  assert.equal(H.wishToggle(S, "g3"), false); assert.deepEqual([...H.wishIds(S)], ["s7"]);
  assert.equal(S.coins, 5); assert.deepEqual({ ...S.future }, { x: 1 }); assert.deepEqual({ ...S.own }, { g0: 1 });
});
test("wishlist: a damaged S.wish (null, array, number, string) is replaced, never thrown on", () => {
  for (const bad of [null, [], 7, "x", true]) { const S = { wish: bad }; assert.deepEqual([...H.wishIds(S)], []); assert.equal(H.wishToggle(S, "f2"), true); assert.deepEqual([...H.wishIds(S)], ["f2"]); }
});
test("the wishlist survives a save and a reload through ArenaStorage, and a legacy save without it loads", () => {
  const store = new Map(), localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) };
  const window = {}, ctx = { window, localStorage, JSON, Object, Array }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "00-account-storage.js"), "utf8"), ctx);
  const A = window.ArenaStorage, S = { coins: 9, own: { g0: 1 }, unknownFutureKey: { a: [1, 2] } };
  H.wishToggle(S, "g3"); A.save(S);
  const back = JSON.parse(JSON.stringify(A.load()));
  assert.deepEqual(back.wish, { g3: 1 }); assert.deepEqual(back.unknownFutureKey, { a: [1, 2] });
  store.clear(); A.save({ coins: 1, own: {} }); const old = JSON.parse(JSON.stringify(A.load()));
  assert.equal(old.wish, undefined); assert.deepEqual([...H.wishIds(old)], []);
});
test("state strip: Owned wins over the price, Equipped over Owned, Case only when the price is 0, Need N more when coins are short", () => {
  assert.equal(H.shState(true, false, 500, 0).k, "own"); assert.equal(H.shState(true, false, 0, 0).k, "own");
  assert.equal(H.shState(true, true, 500, 0).k, "eq"); assert.equal(H.shState(false, true, 0, 0).k, "eq", "the default finisher counts as equipped");
  assert.equal(H.shState(false, false, 0, 99999).k, "case");
  const n = H.shState(false, false, 1500, 1160); assert.deepEqual([n.k, n.n], ["need", 340]);
  const b = H.shState(false, false, 1500, 1500); assert.deepEqual([b.k, b.n], ["buy", 1500]);
  assert.equal(H.shState(false, false, 1500, 99999).k, "buy");
});
test("the real itemPrice is 0 for Secret and Battle Pass items, so they get the Case only strip", () => {
  const core = fs.readFileSync(path.join(ROOT, "js", "01-core.js"), "utf8");
  assert.match(src, /itemPrice=it=>\{const c=caseOf\(it\),m=IPM\[it\.r\];return c&&m&&!it\.free&&!it\.bp&&!it\.codeOnly\?/);
  assert.match(core, /W=\[55,26,12,5,1\.8\]/);
});

// ---------- markup and wiring ----------
const pShop = src.slice(src.indexOf("function pShop()"), src.indexOf("function openCase("));
test("#reelbox is the first child of the main column, and the right panel is a sibling of that column", () => {
  const m = pShop.match(/<div class="shp-main"><div id="reelbox"/); assert.ok(m, "main column starts with #reelbox");
  assert.match(pShop, /<aside class="shp-side"/);
});
test("every shop action exists in ACT: shsel, shpage, shwish, wish, shmore, plus the old ones the panel still sends", () => {
  const act = src.slice(src.indexOf("const ACT={"), src.indexOf('document.addEventListener("click"'));
  for (const a of ["shsel", "shpage", "shwish", "wish", "shmore", "shtab", "shcat", "shic", "shif", "shff", "itembuy", "finbuy", "fin", "case", "cq", "skipc", "autoc", "wsh", "wshx"]) assert.match(act, new RegExp("(^|\\n|,)" + a + "\\(e?\\)\\{"), a);
  const all = pShop + src;
  for (const a of ["shsel", "shpage", "shwish", "wish", "shmore", "itembuy", "finbuy", "fin", "case", "cq", "skipc", "autoc", "wsh"]) assert.match(all, new RegExp(`data-a="(\\$\\{[^}]*)?${a}"|data-a="\\$\\{[^"]*"${a}"`), "markup names " + a);
});
test("buying, finisher buying and case opening still guard on CB, and so do the new actions that would repaint during a reel", () => {
  const act = src.slice(src.indexOf("const ACT={"), src.indexOf('document.addEventListener("click"'));
  for (const a of ["shsel", "shpage", "shwish", "wish"]) assert.match(act.match(new RegExp("(^|\\n|,)" + a + "\\(e\\)\\{[^\\n]*"))[0], /if\(CB\)return/, a + " is inert while a case opens");
  assert.match(pShop, /CB\?" disabled"|\$\{CB\?" disabled":""\}/);
});
test("the disabled-while-opening list covers every shop button, so nothing can repaint a running reel", () => {
  assert.match(src, /\$\("pgb"\)\.querySelectorAll\("\.shp button/);
});
test("the contract lists the new actions", () => {
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "lib", "ui-contract.json"), "utf8"));
  for (const a of ["shsel", "shwish", "wish", "shpage", "shmore"]) assert.ok(C.dataA.includes(a), a);
  for (const a of ["shtab", "shcat", "shic", "shif", "itembuy", "shff", "finbuy", "fin", "cq", "skipc", "autoc", "case", "wsh", "wshx"]) assert.ok(C.dataA.includes(a), "kept " + a);
});
test("stat pips show only the game's real numbers: guns and knives read the same helpers as the strengths sheet", () => {
  const s = src.slice(src.indexOf("let _shM=null"), src.indexOf("const shWished"));
  assert.match(s, /statPips\(/); assert.match(s, /\bG\b/); assert.match(s, /\bKN\b/); assert.match(s, /KNIFE_D/); assert.match(s, /role="img"/); assert.match(s, /aria-label/);
});

// ---------- css ----------
const strip = css.replace(/\/\*[\s\S]*?\*\//g, "");
test("shop css: only the sheet blurs (no backdrop-filter on any .shp rule), cards are solid", () => {
  for (const m of strip.matchAll(/([^{}]*\.shp[^{}]*)\{([^{}]*)\}/g)) assert.doesNotMatch(m[2], /backdrop-filter/, m[1]);
  assert.match(strip, /\.shc\{[^}]*background:rgba\(21,19,15,\.5\)/);
});
test("shop css: cards lift only with a fine hover pointer and motion allowed; Low tier and reduced motion get no lift or stagger", () => {
  assert.match(strip, /@media \(prefers-reduced-motion:no-preference\) and \(hover:hover\) and \(pointer:fine\)\{[^@]*\.shc:hover/);
  assert.match(strip, /body\.lite \.shc[^{]*\{[^}]*transform:none/);
  assert.match(strip, /@media \(prefers-reduced-motion:reduce\)\{[^@]*\.shc/);
  assert.match(strip, /\.shc::after\{[^}]*opacity:0/); assert.match(strip, /\.shc\.sel::after\{[^}]*opacity:1/);
});
test("shop css: on phones every shop tap target is at least 44 px", () => {
  for (const sel of [".shp .shp-chips .b", ".shp .shtabs .b", ".shp .shp-buy", ".shp .shp-wl", ".shp .shp-heart", ".shp .shp-q .b"]) {
    const re = new RegExp("html\\.mobile-ui[^{}]*" + sel.replace(/[.]/g, "\\.").replace(/ /g, "[^{}]*") + "[^{}]*\\{[^}]*(min-)?(height|width):\\s*(4[4-9]|[5-9]\\d)px");
    assert.match(strip, re, sel + " has a 44 px phone rule");
  }
});
test("the pager and the collection bar: segment pop uses transform only", () => {
  assert.match(strip, /\.shp-seg>i\.pop\{[^}]*animation:/); assert.match(strip, /@keyframes shseg\{[^}]*transform:scaleY/);
});

// ---------- fix round 1 ----------
test("knife pips come from real game data: Damage, Reach and KSPD (the swing table), never the audio descriptor knVoice", () => {
  const block = src.slice(src.indexOf("let _shM=null"), src.indexOf("const shWished"));
  assert.doesNotMatch(block, /knVoice/); assert.match(block, /KSPD\[ksty\(/);
  const input = fs.readFileSync(path.join(ROOT, "js", "05-player-input.js"), "utf8");
  const code = [input.match(/^const KSPD=\{.*\};/m)[0], input.match(/^const KSTY=\{.*\};/m)[0], input.match(/^const ksty=.*$/m)[0]].join("\n");
  const ctx = { Math, Array, Number, isFinite, Infinity, PRE: id => id[0], statPips: H.statPips, out: null,
    G: [{ d: 10, t: .5, m: 10, rl: 1 }], KNIFE_D: 55, KNM: [1, 1.06, 1.14, 1.25, 1.4, 1.6] };
  vm.createContext(ctx); vm.runInContext(code + "\nKN=[{n:'Combat Knife',id:'n0',r:0,s:{len:.34}},{n:'Katana',id:'n1',r:3,s:{len:.64}}];", ctx);
  vm.runInContext(block + "\nout={shStats}", ctx);
  const html = ctx.out.shStats({ n: "Combat Knife", id: "n0", r: 0, s: { len: .34 } });
  const rows = [...html.matchAll(/<span>([^<]+)<\/span>.*?aria-label="[^"]*: (\d+) of 10, ([^"]*)"/g)].map(m => [m[1], +m[2], m[3]]);
  assert.deepEqual(rows.map(r => r[0]), ["Damage", "Reach", "Swing rate"], html);
  const kspd = vm.runInContext("KSPD[ksty(KN[0])]", ctx), best = vm.runInContext("Math.max(...KN.map(k=>KSPD[ksty(k)]))", ctx);
  assert.equal(rows[2][1], H.statPips(kspd, best)); assert.equal(rows[2][2], kspd + "/s");
  assert.doesNotMatch(html, /Very fast|Heavy|Medium/);
});
test("a bought item's panel button is not a navigation button (a double click on Buy must not open Loadout); Loadout is a separate link", () => {
  assert.doesNotMatch(src, /shp-buy"[^>]*data-a="page"/); assert.match(src, /class="b shp-buy" disabled>\$\{ico\("check",18\)\}Owned</);
  assert.match(src, /shp-lk" data-a="page" data-v="load"/);
});
test("a second Open click right after a case finished is ignored", () => {
  assert.match(src, /case\(e\)\{if\(performance\.now\(\)-\(SH\.ot\|\|0\)<\d+\)return;/); assert.match(src, /SH\.ot=performance\.now\(\)/);
});
test("shPaint keeps the Finisher Case chip in step and returns keyboard focus to the control that was used", () => {
  const sp = src.slice(src.indexOf("function shPaint()"), src.indexOf("function pShop()"));
  assert.match(sp, /\.shp-fc/); assert.match(sp, /fkOf\(/); assert.match(sp, /fkBack\(/);
  const rp = src.slice(src.indexOf("function renderPage("), src.indexOf("// shop"));
  assert.match(rp, /fkOf\(/); assert.match(rp, /fkBack\(/);
});
test("one wishlist definition (not owned) for the count and the filter; the heart is not offered on owned items; the filter clears on Cases", () => {
  assert.match(pShop, /wl=SH\.wl&&SH\.tab!=="cases"\?new Set\(shWished\(\)\)/);
  assert.match(src, /\$\{ow\?"":`<button class="shp-heart/);
  assert.match(src, /shtab\(e\)\{if\(CB\)return;[^\n]*SH\.wl=false/);
});
test("phone quantity buttons are at least 44 px wide and the landscape dock does not squeeze them", () => {
  assert.match(strip, /html\.mobile-ui \.shp \.shp-q \.b\{[^}]*min-width:44px/);
  assert.match(strip, /html\.mobile-ui \.shp-side \.shp-q\{[^}]*flex:none/);
});
