"use strict";
// Nothing the lobby, the shop and the pages they open rely on may be dropped by the UI rebuild.
// tools/lib/ui-contract.json lists every id, data-a action, page key and page button that must survive; this test reads index.html and the js files as text.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const html = read("index.html"), pages = read("js/10-ui-pages.js"), accounts = read("js/10a-accounts.js");
const allJs = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js")).map(f => read("js/" + f)).join("\n");
const C = JSON.parse(read("tools/lib/ui-contract.json"));
const between = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const ACT = new Set([...between(pages, "const ACT={", 'document.addEventListener("click"').matchAll(/(?:^|\n|,)\s*([A-Za-z0-9_]+)\s*\([a-z]?\)\s*\{/g)].map(m => m[1]));
const PGK = new Set([...pages.match(/const PG=\{.*\};/)[0].matchAll(/([a-z]+):\{t:/g)].map(m => m[1]));
for (const m of accounts.match(/Object\.assign\(PG,\{.*$/m)[0].matchAll(/([a-z]+):\{t:/g)) PGK.add(m[1]);
// the contract may only grow: these counts are the lists as seeded from the feature inventory
test("the contract lists are not shortened", () => {
  assert.ok(C.ids.length >= 60, "ids " + C.ids.length);
  assert.ok(C.dataA.length >= 70, "dataA " + C.dataA.length);
  assert.ok(C.pgKeys.length >= 14, "pgKeys " + C.pgKeys.length);
  assert.ok(C.dataV.page.length >= 13, "page buttons " + C.dataV.page.length);
});
test("every contract id is in index.html or built by a js file", () => {
  const miss = C.ids.filter(id => !new RegExp(`id=["']${id}["']|id=\\\\?["']${id}\\\\?["']|getElementById\\(["']${id}["']\\)|\\.id\\s*=\\s*["']${id}["']|id:["']${id}["']`).test(html + "\n" + allJs));
  assert.deepEqual(miss, []);
});
test("every contract data-a is a key of ACT and is used by some markup", () => {
  assert.deepEqual(C.dataA.filter(a => !ACT.has(a)), [], "not in ACT");
  const DEAD = new Set(["claim", "pbots2", "quit", "eqp"]); // ACT keys that no markup builds today (claim returns first: quests complete by themselves); they stay in ACT so nothing that still sends them errors
  const unused = C.dataA.filter(a => !DEAD.has(a) && !new RegExp(`data-a=\\\\?["']${a}\\\\?["']|\\bseg\\(["']${a}["']|\\b(?:chip|flt)\\(\\[?["']${a}["']|a:["']${a}["']|\\?"${a}":"`).test(html + "\n" + allJs));
  assert.deepEqual(unused, [], "no markup names these");
});
test("every page key of the contract is a PG key and every page button targets one", () => {
  assert.deepEqual(C.pgKeys.filter(k => !PGK.has(k)), []);
  assert.deepEqual(C.dataV.page.filter(k => !PGK.has(k)), []);
  for (const m of html.matchAll(/data-a="page"[^>]*data-v="([a-z]+)"/g)) assert.ok(PGK.has(m[1]), "index.html page button " + m[1]);
});
test("every page button of the contract is reachable from index.html", () => {
  const have = new Set([...html.matchAll(/data-a="page"[^>]*data-v="([a-z]+)"/g)].map(m => m[1]));
  const need = C.dataV.page.filter(v => !have.has(v) && !/\bdata-v="\$\{/.test(html)); // Account and Developer are plain buttons in the More menu
  assert.deepEqual(need, []);
});
test("#account-button holds a span, the top bar sits outside the lobby and the page sheet, and Help is reachable inside the lobby", () => {
  assert.match(html, /<button[^>]*id="account-button"[^>]*>(?:(?!<\/button>)[\s\S])*<span[ >]/);
  const top = html.indexOf('id="topbar"'), lobby = html.indexOf('id="lobby"'), pg = html.indexOf('id="pg"');
  assert.ok(top > 0 && lobby > 0 && pg > 0, "ids exist");
  const closeTop = html.indexOf("</header>", top);
  assert.ok(closeTop > top && closeTop < lobby, "#topbar closes before #lobby opens (a sibling, not a child)");
  const lobbyBody = html.slice(lobby, pg);
  assert.match(lobbyBody, /data-a="page"[^>]*data-v="help"/, "a Help link inside #lobby (tools/probe-conn-check.mjs finds it there)");
});
test("show() marks the bar and the Play tab has an action", () => {
  assert.match(pages, /classList\.toggle\("ui-bar",v==="lobby"\|\|v==="pg"\)/);
  assert.match(pages, /UIChrome\.sync\(\)/);
  assert.ok(ACT.has("tabplay"));
  assert.match(html, /data-a="tabplay"/);
});
test("the quests dot targets the top bar and the old rail is gone", () => {
  assert.match(read("js/01-core.js"), /#topbar \[data-v="quests"\]/);
  assert.doesNotMatch(html, /class="gl rail"/);
});
test("the More menu is not inside the scrolling, masked tab strip (a mask clips even fixed-position children)", () => {
  const s = html.indexOf('class="tb-scroll"'), m = html.indexOf('id="tb-menu"');
  assert.ok(s > 0 && m > s, "both exist");
  let depth = 0, i = html.lastIndexOf("<", s), end = -1;
  for (const t of html.slice(i).matchAll(/<(\/?)div\b/g)) { depth += t[1] ? -1 : 1; if (depth === 0) { end = i + t.index; break; } }
  assert.ok(end > 0 && m > end, "#tb-menu comes after .tb-scroll closes");
});
test("show() syncs the top bar after view is assigned, so the current tab is right at once", () => {
  const body = between(pages, "function show(v){", "function goLobby");
  assert.ok(body.lastIndexOf("UIChrome.sync()") > body.lastIndexOf("view=v"), "sync after view=v");
});
// ---- Task 2: the lobby body ----
const lobbyHtml = html.slice(html.indexOf('id="lobby"'), html.indexOf('id="pg"'));
test("the lobby has the Game mode panel, the Selected mode card and the quest and pass cards, each with its ids", () => {
  assert.match(lobbyHtml, /<section class="glass[^"]*"[^>]*aria-label="Game mode"/);
  assert.match(lobbyHtml, /<section class="glass[^"]*"[^>]*aria-label="Selected mode"/);
  assert.equal((lobbyHtml.match(/class="glass[ "]/g) || []).length, 2, "exactly two blurred panels in the lobby");
  for (const id of ["mds", "jc", "ml", "mi", "o-df", "sg-df", "o-dft", "dfnote", "df", "rg", "o-rd", "sg-rg", "o-pkk", "o-gl", "o-ghost", "o-party", "pm", "o-gr", "sg-gr", "grinfo", "go", "gotxt", "hostbtn", "qcard", "pcard", "keyhints"])
    assert.match(lobbyHtml, new RegExp(`id="${id}"`), "#" + id);
  assert.match(lobbyHtml, /<nav[^>]*aria-label="Key hints"[^>]*id="keyhints"|<nav[^>]*id="keyhints"[^>]*aria-label="Key hints"/);
  for (const a of ["lvprev", "lvnext", "pty", "join", "play", "host"]) assert.match(lobbyHtml, new RegExp(`data-a="${a}"`), a);
  assert.match(lobbyHtml, /<select id="df"[^>]*class="hid"|<select id="df" class="hid"/);
  assert.match(lobbyHtml, /<select id="rg"/);
  assert.equal((lobbyHtml.match(/data-a="page"[^>]*data-v="help"/g) || []).length, 2, "How to play and Can't connect? both stay in the lobby");
});
test("the new lobby actions exist in ACT, the mode list keeps its build-once guard and the old rail/stage markup is gone", () => {
  for (const a of ["lvprev", "lvnext", "pty"]) assert.ok(ACT.has(a), a);
  assert.match(pages, /mds\._h!==h/);
  assert.doesNotMatch(lobbyHtml, /class="gl (play|joinbox)"|class="stage"|class="modes/);
});
test("quest card reads S.qb and the pass card reads bpTier, and Claim shows only when there is something to claim", () => {
  const fn = between(pages, "function lobbyCards", "function endCard");
  assert.match(fn, /S\.qb/); assert.match(fn, /bpTier\(\)/); assert.match(fn, /BP_XP/);
  assert.match(fn, /data-a="bpall"/); assert.match(fn, /data-v="bp"/); assert.match(fn, /data-v="quests"/);
});
test("the difficulty note is built from the game's own tables", () => {
  const fn = between(pages, "function diffNote", "function lobbyCards");
  for (const t of ["LV_DIFF", "MONDIF", "DF[", "REACT", "PKD"]) assert.ok(fn.includes(t), t);
});
test("the pause screen keeps its controls and gains the tab row, the live line and the countdown", () => {
  for (const id of ["ps-tabs", "ps-live", "ps-cd"]) { assert.ok(C.ids.includes(id), id + " is in the contract"); assert.match(html, new RegExp(`id="${id}"`), id + " is in index.html"); }
  assert.ok(C.dataA.includes("pstab") && ACT.has("pstab") && /data-a="pstab"/.test(html), "pstab");
  for (const a of ["pleave", "prestart", "mapo", "ads", "resume"]) { assert.ok(ACT.has(a), a + " in ACT"); assert.ok(C.dataA.includes(a), a + " in the contract"); assert.match(html, new RegExp(`data-a="${a}"`), a + " in the markup"); }
  for (const id of ["pleave", "prestart", "sens", "ssens"]) assert.match(html, new RegExp(`id="${id}"`), id);
  const ps = between(html, 'id="ps"', 'id="mapov"');
  for (const k of ["controls", "audio", "display"]) { assert.match(ps, new RegExp(`id="ps-pan-${k}"[^>]*role="tabpanel"`)); assert.match(ps, new RegExp(`data-a="pstab" data-v="${k}"`)); }
  assert.ok(html.indexOf('data-src="js/10f-pause-ui.js"') > html.indexOf('data-src="js/10e-menu-nav.js"') && html.indexOf('data-src="js/10f-pause-ui.js"') < html.indexOf('data-src="js/11-main-loop.js"'), "10f loads after 10e and before the main loop");
  assert.match(html, /css\/ui-v6-pause\.css/);
});
test("#ps keeps role dialog, aria-modal and aria-labelledby=pst", () => {
  assert.match(html, /<div id="ps" class="ov hid" role="dialog" aria-modal="true" aria-labelledby="pst">/);
});
test("#pst, #pmeta, #pq, #pleave, #prestart and the Task 2 deck classes exist", () => {
  const ps = between(html, 'id="ps"', 'id="mapov"');
  for (const id of ["pst", "pmeta", "pq", "pleave", "prestart", "ps-tabs"]) assert.match(ps, new RegExp(`id="${id}"`), id);
  for (const cl of ["pdeck", "pact-list", "ptabs", "pbtn"]) assert.match(ps, new RegExp(`class="[^"]*\\b${cl}\\b`), cl);
  assert.match(ps, /class="[^"]*\bpbtn\b[^"]*\bprimary\b[^"]*"[^>]*data-a="resume"|data-a="resume"[^>]*class="[^"]*\bprimary\b/, "Resume is the primary button");
  assert.match(html, /id="ps-cd"[^>]*>[\s\S]*class="cd-n"/, "countdown numeral");
});
test("every data-a in #ps (and the quest rows it builds) is an ACT key", () => {
  const ps = between(html, 'id="ps"', 'id="mapov"');
  const used = new Set([...ps.matchAll(/data-a="([a-z0-9]+)"/g)].map(m => m[1]));
  for (const m of between(pages, "function pauseQuests", "function qRefresh").matchAll(/data-a="([a-z0-9]+)"/g)) used.add(m[1]);
  assert.ok(used.size >= 8, "the pause screen uses " + used.size + " actions");
  for (const a of used) assert.ok(ACT.has(a), a + " is an ACT key");
});
