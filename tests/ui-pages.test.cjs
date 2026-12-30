"use strict";
// UI Phase B, Task 4: the shared page primitives (pgState, the breadcrumb table, foundShort, pipRow) run in a sandbox, the Loadout and Index markup is checked against the feature inventory,
// and css/ui-v6-pages.css obeys the motion and blur rules. tools/probe-ui.mjs checks the same pages in a real browser.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const src = read("js/10-ui-pages.js"), accounts = read("js/10a-accounts.js"), html = read("index.html");
const grab = n => { const m = src.match(new RegExp("^function " + n + "\\(.*\\)\\{.*\\}\\s*$", "m")); assert.ok(m, n + " exists as a one-line function"); return m[0]; };
const grabConst = n => { const m = src.match(new RegExp("^const " + n + "=.*;\\s*$", "m")); assert.ok(m, n + " exists as a one-line const"); return m[0]; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function load(fns, consts, extra) {
  const ctx = { Math, Number, Object, Array, String, isFinite, esc, ...(extra || {}), out: null };
  vm.createContext(ctx);
  vm.runInContext([...consts.map(grabConst), ...fns.map(grab)].join("\n") + "\nout={" + [...consts, ...fns].join(",") + "}", ctx);
  return ctx.out;
}
const g1 = { id: "g1" }, g2 = { id: "g2", r: 0 };
const CS = [{ n: "Gun Case", L: [g1, g2] }, { n: "Close Quarters Case", L: [g2] }];
const H = load(["pgState", "foundShort", "pipRow", "statPips", "pgCrumb"], ["PGK"], { CS });

test("pgState loading has role status and no button, even when an action is passed", () => {
  const h = H.pgState("loading", { msg: "Loading the board", a: "retry" });
  assert.match(h, /role="status"/); assert.match(h, /pg-state loading/); assert.doesNotMatch(h, /<button/); assert.match(h, /Loading the board/);
  assert.match(H.pgState("loading"), /role="status"/, "a default message exists");
});
test("pgState error has role alert and a Retry button with the given data-a", () => {
  const h = H.pgState("error", { msg: "Could not reach the server.", a: "bpclaim", v: "3" });
  assert.match(h, /role="alert"/); assert.match(h, /<button[^>]*data-a="bpclaim"[^>]*data-v="3"[^>]*>Retry<\/button>/); assert.match(h, /Could not reach the server\./);
  assert.match(H.pgState("error", { msg: "x", a: "go", label: "Try again" }), />Try again<\/button>/, "the label can be set");
  assert.doesNotMatch(H.pgState("error", { msg: "x" }), /<button/, "no action given, no button (the caller owns the action)");
});
test("pgState empty carries the given message and next action", () => {
  const h = H.pgState("empty", { title: "Nothing owned yet", msg: "Open cases in the Shop.", a: "page", v: "shop", label: "Open the Shop" });
  assert.match(h, /role="status"/); assert.match(h, /Nothing owned yet/); assert.match(h, /Open cases in the Shop\./); assert.match(h, /data-a="page"[^>]*data-v="shop"[^>]*>Open the Shop</);
  assert.doesNotMatch(H.pgState("empty", { msg: "Just a note" }), /<button/, "an empty block without an action has no button");
});
test("pgState escapes what the caller passes", () => {
  const h = H.pgState("empty", { title: "<b>x</b>", msg: "a & <i>", a: 'x"y', label: "<go>" });
  assert.doesNotMatch(h, /<b>x<\/b>|<i>|<go>/); assert.match(h, /&lt;b&gt;x&lt;\/b&gt;/); assert.match(h, /a &amp; &lt;i&gt;/); assert.match(h, /data-a="x&quot;y"/);
});
test("the breadcrumb table: groups only from the table, the page name is the page's own title, the shop has none", () => {
  const K = H.PGK, titles = {};
  for (const m of src.match(/const PG=\{.*\};/)[0].matchAll(/([a-z]+):\{t:"([^"]+)"/g)) titles[m[1]] = m[2];
  for (const m of accounts.match(/Object\.assign\(PG,\{.*$/m)[0].matchAll(/([a-z]+):\{t:'([^']+)'/g)) titles[m[1]] = m[2];
  assert.equal(K.shop, undefined, "the shop keeps its own header");
  for (const [k, v] of Object.entries(K)) {
    assert.equal(v.length, 2, k); assert.ok(titles[k], k + " is a page key"); assert.ok(["Collection", "Progress", "Account", "Help", "Play"].includes(v[0]), k + " group " + v[0]);
    if (k !== "board") assert.equal(v[1].toLowerCase(), titles[k].toLowerCase(), k + " names the page by its own title"); // the leaderboard is renamed Rankings by the account file
  }
  assert.deepEqual([...K.load], ["Collection", "Loadout"]); assert.deepEqual([...K.index], ["Collection", "Index"]);
  assert.equal(H.pgCrumb("load"), "Collection"); assert.equal(H.pgCrumb("shop"), ""); assert.equal(H.pgCrumb("nope"), "");
});
test("the breadcrumb is written when a page opens, from the table", () => {
  assert.match(src, /\$\("pgk"\)\.textContent=pgCrumb\(v\)/);
  assert.match(html, /<span[^>]*class="cap pg-crumb"[^>]*id="pgk"/);
});
test("foundShort names the first case, counts the rest, and agrees with foundIn", () => {
  assert.equal(H.foundShort({ id: "g1" , codeOnly: 1 }), "Reward code"); assert.equal(H.foundShort({ id: "g1", free: 1 }), "Starter item");
  assert.equal(H.foundShort(CS[0].L[0]), "Gun Case"); assert.equal(H.foundShort(CS[0].L[1]), "Gun Case +1"); assert.equal(H.foundShort({ id: "zz" }), "Not available");
  // the long sentence the detail panel shows names the same cases
  const i = src.indexOf("function foundIn(it){"), j = src.indexOf("function statRow", i);
  const ctx = { CS, R: ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Secret"], W: [55, 25, 12, 6, 2], itemPrice: () => 0, PRE: id => id[0], out: null }; vm.createContext(ctx);
  vm.runInContext(src.slice(i, j) + "\nout=foundIn", ctx);
  const it = g2; assert.match(ctx.out(it), /Gun Case/); assert.match(ctx.out(it), /Close Quarters Case/); assert.match(H.foundShort(it), /^Gun Case \+1$/);
  assert.match(ctx.out({ id: "q", codeOnly: 1 }), /reward code/i); assert.match(ctx.out({ id: "q", free: 1 }), /Starter/);
});
test("pipRow draws ten pips, the filled count is statPips, and the real number is in the text and the label", () => {
  const h = H.pipRow("Damage", 22, 44, "22");
  assert.equal((h.match(/<i[ >]/g) || []).length, 10); assert.equal((h.match(/<i class="on">/g) || []).length, H.statPips(22, 44)); assert.equal(H.statPips(22, 44), 5);
  assert.match(h, /aria-label="Damage: 5 of 10, 22"/); assert.match(h, /<b>22<\/b>/); assert.match(h, /role="img"/);
  assert.equal((H.pipRow("X", 0, 10, "0").match(/class="on"/g) || []).length, 1, "never fewer than one pip");
});

// ---------- Loadout and Index keep every control of the feature inventory ----------
const slice = (a, b) => { const i = src.indexOf(a); assert.ok(i >= 0, a); return src.slice(i, src.indexOf(b, i)); };
const ACTBLOCK = slice("const ACT={", 'document.addEventListener("click"');
const ACT = new Set([...ACTBLOCK.matchAll(/(?:^|\n|,)\s*([A-Za-z0-9_]+)\s*\([a-z]?\)\s*\{/g)].map(m => m[1]));
const PAGES_SRC = slice("function pLoad(){", "// ---------- weapon sheet") + slice("function detailHTML(it,cat){", "function moreHTML(){") + slice("function pIndex(){", "// quests, board, help") + slice("function discPanel(", "const CATS=");
test("every id and data-a of Loadout and Index is in ACT and built by pLoad, pIndex, detailHTML or discPanel (or by LoadoutPreview.markup for the preview buttons)", () => {
  const names = ["ld", "slot", "lkcat", "lkms", "eqp", "em", "lkpick", "lkown", "lkplay", "lkreplay", "dskeq", "dskprev", "icat", "ifilt", "ix", "ixeq"];
  for (const n of names) assert.ok(ACT.has(n), n + " is a key of ACT");
  const DEAD = new Set(["eqp"]); // ACT key that no markup builds today (tests/ui-contract.test.cjs lists it too); it stays so nothing that still sends it errors
  const MARKUP = PAGES_SRC + slice("function markup(it,c){", "function release(){");
  for (const n of names.filter(n => !DEAD.has(n))) assert.match(MARKUP, new RegExp(`data-a="${n}"|seg\\("${n}"|\\?"${n}":`), n + " is emitted by the page");
});
test("Loadout keeps five slot buttons, nine equipped rows, owned-only and emote slots; Index keeps the filter, the tabs and the equip button", () => {
  const L = slice("function pLoad(){", "// index");
  assert.match(L, /\[0,1,2,3,4\]\.map\(i=>`<button class="b\$\{i===S\.cur/); assert.match(L, /aria-label="Loadout slot"/);
  assert.equal((L.match(/\["(g|s|k|p|f|bg|av|mh|mm)","[A-Za-z ]+",/g) || []).length, 9, "nine rows");
  assert.match(L, /data-a="lkown"/); assert.match(L, /data-a="slot"/); assert.match(L, /LoadoutPreview\.markup\(pv,C\[0\]\)/); assert.match(L, /shStats\(pv\)/, "gun and knife stats are ten-pip rows");
  const X = slice("function pIndex(){", "// quests, board, help");
  assert.match(X, /seg\("ifilt"/); assert.match(X, /data-a="icat"/); assert.match(X, /data-a="ix"/); assert.match(X, /collectionSegs\(got,tot\)/); assert.match(X, /detailHTML\(shown,IDX\.cat\)/); assert.match(X, /csStats\(\)/, "the case stats stay on the Index");
  assert.match(slice("function detailHTML(it,cat){", "function moreHTML(){"), /data-a="ixeq"/);
});
test("renderPage still stops the live preview and mounts it again after every repaint", () => {
  const r = slice("function renderPage(still){", "// shop");
  assert.match(r, /LoadoutPreview\.stop\(\)/); assert.match(r, /LoadoutPreview\.mount\(b\)/); assert.match(r, /\$\("pg"\)\.dataset\.pg=PAGE/);
});
test("Index 'Found in' on a card is the short form of foundIn, and the detail panel still prints foundIn", () => {
  const X = slice("function pIndex(){", "// quests, board, help"), D = slice("function detailHTML(it,cat){", "function moreHTML(){");
  assert.match(X, /foundShort\(it\)/); assert.match(D, /esc\(foundIn\(it\)\)/);
});
test("the page tabs are tablists with aria-selected, the collection bar is an image with a text equivalent", () => {
  const L = slice("function pLoad(){", "// index"), X = slice("function pIndex(){", "// quests, board, help");
  assert.match(L, /role="tablist" aria-label="Item type"/); assert.match(L, /role="tab" aria-selected=/); assert.match(X, /role="tablist" aria-label="Item type"/); assert.match(X, /role="tab" aria-selected=/);
  assert.match(X, /role="img" aria-label="\$\{got\} of \$\{tot\} collected"/);
});

// ---------- css/ui-v6-pages.css ----------
const css = read("css/ui-v6-pages.css").replace(/\/\*[\s\S]*?\*\//g, "");
function rules(text, at = []) {
  const out = []; let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i); if (open < 0) break;
    const prelude = text.slice(i, open).trim(); let depth = 1, j = open + 1;
    while (j < text.length && depth) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
    const body = text.slice(open + 1, j - 1);
    if (/^@(media|supports)/.test(prelude)) out.push(...rules(body, [...at, prelude])); else out.push({ at, sel: prelude, body });
    i = j;
  }
  return out;
}
const R = rules(css);
const decls = b => b.split(";").map(d => d.trim()).filter(Boolean).map(d => { const k = d.indexOf(":"); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; });
const props = v => v.replace(/\s*!important/g, "").split(/,(?![^(]*\))/).map(p => p.trim().split(/\s+/)[0]).filter(Boolean);
test("ui-v6-pages.css parses and is linked after the pause css", () => { assert.ok(R.length > 60, "rules " + R.length); assert.match(html, /css\/ui-v6-pause\.css"><link rel="stylesheet" href="css\/ui-v6-pages\.css"/); });
test("ui-v6-pages.css has one backdrop-filter rule (the sheet) and fallbacks", () => {
  const blur = R.filter(r => decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && v.replace(/\s*!important/, "") !== "none"));
  const outside = blur.filter(r => !r.at.some(a => /@supports not/.test(a)));
  assert.equal(outside.length, 1, outside.map(r => r.sel).join(" | ")); assert.match(outside[0].sel, /\.sheet/, "the sheet is the one blurred panel");
  const none = R.filter(r => /\.sheet/.test(r.sel) && decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && v.replace(/\s*!important/, "") === "none"));
  assert.ok(none.some(r => r.at.some(a => /@supports not/.test(a))), "@supports not"); assert.ok(none.some(r => r.at.some(a => /prefers-reduced-transparency/.test(a))), "reduced transparency");
  assert.ok(none.some(r => /body\.lite/.test(r.sel)), "body.lite"); assert.ok(none.some(r => /mobile-ui/.test(r.sel)), "phones");
  assert.ok(R.some(r => /\.sheet \.gl/.test(r.sel) && decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && /none/.test(v))), "a .gl panel inside the sheet is never a second blur");
});
test("#pg itself gets no blur and no image", () => {
  for (const r of R) { if (r.sel.split(",").some(x => /#pg(\[[^\]]*\]|:[\w-]+(\([^)]*\))?)*$/.test(x.trim()))) for (const [k, v] of decls(r.body)) { if (/backdrop-filter/.test(k)) assert.equal(v, "none", r.sel); if (/^background(-image)?$/.test(k)) assert.doesNotMatch(v, /gradient|url/, r.sel); } }
  assert.ok(R.some(r => /^body\.ui-bar:not\(\.lite\) #pg\[data-pg\]/.test(r.sel) && /background:\s*rgba\(21,19,15,\.55\)/.test(r.body)), "the dim behind the sheet is a flat colour");
});
test("cascade: the translucent #pg dim is overridden by an opaque #pg (flat colour, no image) on phones and under reduced transparency, for every page but the shop", () => {
  // the dim has specificity 1,4,1 and beats ui-v6.css's opaque #pg rules (1,0,0 and 1,1,1), so this file must carry its own opaque overrides on the same selector, later in the file
  const dim = R.findIndex(r => /^body\.ui-bar:not\(\.lite\) #pg\[data-pg\]:not\(\[data-pg="shop"\]\)$/.test(r.sel) && !r.at.length);
  assert.ok(dim >= 0, "the translucent dim rule exists with no media");
  const opaque = (re, selRe) => R.findIndex((r, i) => i > dim && selRe.test(r.sel) && r.at.some(a => re.test(a)) && /background:\s*#15130F/i.test(r.body) && /background-image:\s*none/.test(r.body) && /opacity:\s*1/.test(r.body));
  assert.ok(opaque(/prefers-reduced-transparency:\s*reduce/, /^body\.ui-bar:not\(\.lite\) #pg\[data-pg\]:not\(\[data-pg="shop"\]\)$/) > dim, "reduced transparency makes #pg opaque");
  assert.ok(opaque(/max-width:\s*700px/, /^html\.mobile-ui body\.ui-bar:not\(\.lite\) #pg\[data-pg\]:not\(\[data-pg="shop"\]\)$/) > dim, "phones make #pg opaque");
  // Low and Potato: the dim is excluded by :not(.lite), so ui-v6.css's body.lite #pg (opaque) is what applies
  assert.match(read("css/ui-v6.css"), /body\.lite #pg\{background:#15130F;background-image:none;opacity:1\}/);
  // nothing else in this file sets a see-through background on #pg itself
  for (const r of R) if (/#pg\b/.test(r.sel) && !/\.sheet|\.pg-|\.lk|\.shc|\.b\b/.test(r.sel) && !r.at.length === false) for (const [k, v] of decls(r.body)) if (/^background$/.test(k)) assert.match(v, /#15130F/i, r.sel);
});
test("tools/shots.mjs reads --k=value as well as --k value (so --scenes=a,b filters)", () => {
  const line = read("tools/shots.mjs").match(/^const opt = .*$/m); assert.ok(line, "opt exists");
  const opt = new Function("argv", line[0].replace(/^const opt = /, "return ").replace(/;\s*\/\/.*$/, ";"))(["--ui", "--scenes=a,b", "--maps", "x"]);
  assert.equal(opt("scenes"), "a,b"); assert.equal(opt("maps"), "x"); assert.equal(opt("views"), null);
});
test("the Index detail button says Equipped on an equipped item (same data-a), and an unowned item gets no second shop hint", () => {
  assert.match(src, /const eqd=ow&&\(cat==="emote"\?eq\(\)\.e\[LD\.slot\]===it\.id:idxEq\(it\)\)/);
  assert.match(src, /data-a="ixeq" data-v="\$\{it\.id\}"\$\{eqd\?' aria-disabled="true"':""\}>\$\{eqd\?"Equipped":"Equip"\}/);
  assert.doesNotMatch(src, /Open cases in the Shop to find it/);
});
test("only transform and opacity animate; no transition: all; nothing animates backdrop-filter, filter, box-shadow, width or height", () => {
  const kf = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)]; assert.ok(kf.length >= 1);
  for (const m of kf) { let depth = 1, j = m.index + m[0].length; while (j < css.length && depth) { if (css[j] === "{") depth++; else if (css[j] === "}") depth--; j++; } for (const d of css.slice(m.index + m[0].length, j - 1).matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:/g)) assert.ok(["transform", "opacity"].includes(d[1]), `@keyframes ${m[1]} sets ${d[1]}`); }
  for (const r of R) for (const [k, v] of decls(r.body)) {
    if (k === "transition" || k === "transition-property") for (const p of props(v)) { if (p === "none" || p === "0s") continue; assert.ok(p === "transform" || p === "opacity" || (/body\.lite/.test(r.sel) && (p === "color" || p === "background-color")), `${r.sel} ${k}: ${v}`); }
    if (/^(transition|animation|will-change)/.test(k)) assert.doesNotMatch(v, /backdrop-filter|\bfilter\b|box-shadow|\bwidth\b|\bheight\b/, `${r.sel} ${k}`);
    assert.notEqual(k, "will-change", r.sel + " has will-change");
  }
  assert.doesNotMatch(css, /transition\s*:[^;}]*\ball\b/); assert.doesNotMatch(css, /transition-property\s*:\s*all/);
});
test("every animation sits in the reduced-motion gate and off on body.lite; hover lift only with a fine hover pointer; reduce switches it all off", () => {
  for (const r of R) {
    if (/animation(-name)?\s*:/.test(r.body) && !/animation(-name)?\s*:\s*none/.test(r.body)) { assert.ok(r.at.some(a => /prefers-reduced-motion:\s*no-preference/.test(a)), `${r.sel} animates outside the gate`); assert.match(r.sel, /body:not\(\.lite\)/, `${r.sel} animates on Low`); }
    if (/:hover/.test(r.sel) && /translate/.test(r.body)) assert.ok(r.at.some(a => /no-preference/.test(a)) && r.at.some(a => /hover:\s*hover/.test(a)) && r.at.some(a => /pointer:\s*fine/.test(a)), `${r.sel} lifts outside the gate or on touch`);
  }
  assert.ok(R.some(r => r.at.some(a => /prefers-reduced-motion:\s*reduce/.test(a)) && /transition\s*:\s*none/.test(r.body)), "reduced motion removes the transitions");
  assert.ok(R.some(r => /body\.lite/.test(r.sel) && /transform\s*:\s*none/.test(r.body)), "Low drops the lift");
});
test("the focus ring is 2px #FF7A1A with offset 3 and is never removed", () => {
  assert.ok(R.some(r => /:focus-visible/.test(r.sel) && /outline:\s*2px solid #FF7A1A/i.test(r.body) && /outline-offset:\s*3px/.test(r.body)));
  for (const r of R) if (!/:focus-visible/.test(r.sel)) assert.doesNotMatch(r.body, /outline\s*:\s*(none|0)\b/, r.sel);
});
test("touch targets: segments, chips, controls and rows are 44 px or more on touch", () => {
  const need = ["#pg .pg-seg .b", "#pg .pg-chips .b", ".lkr.pg-row"];
  for (const t of need) assert.ok(R.some(r => (/^html\.mobile-ui/.test(r.sel) || r.at.some(a => /pointer:\s*coarse/.test(a))) && r.sel.split(",").some(x => x.includes(t)) && /min-height\s*:\s*(4[4-9]|[5-9]\d)px/.test(r.body)), t + " has a 44 px rule on touch");
  assert.ok(R.some(r => /\.pg-row\b/.test(r.sel) && /min-height\s*:\s*56px/.test(r.body)), ".pg-row is 56 px");
});
test("the primitives named in the spec exist: .pg-sec (20 radius), .pg-row, .pg-chip, .pg-seg, .pg-state, .pg-kv", () => {
  for (const c of [".pg-sec", ".pg-row", ".pg-chip", ".pg-seg", ".pg-state", ".pg-kv"]) assert.ok(R.some(r => r.sel.split(",").some(x => x.trim().startsWith(c) || x.includes(c))), c);
  assert.ok(R.some(r => r.sel === ".pg-sec" && /border-radius\s*:\s*20px/.test(r.body)));
});

// ---------- UI Phase B, Task 5: Battle pass and Quests ----------
const BP = load(["bpTierState"], []);
test("bpTierState: claimed wins, at or under the tier is claimable, the next tier is current, the rest are locked, out-of-range tiers never throw", () => {
  assert.equal(BP.bpTierState(1, 5, true), "claimed");
  assert.equal(BP.bpTierState(9, 5, true), "claimed", "a claimed tier above cur never happens, and must not throw or fall through");
  assert.equal(BP.bpTierState(3, 5, false), "claimable");
  assert.equal(BP.bpTierState(5, 5, false), "claimable");
  assert.equal(BP.bpTierState(6, 5, false), "current");
  assert.equal(BP.bpTierState(7, 5, false), "locked");
  assert.equal(BP.bpTierState(150, 0, false), "locked");
  assert.equal(BP.bpTierState(1, 0, false), "current", "tier 1 is the first goal for a new player");
  assert.equal(BP.bpTierState(25, 24, false), "current"); assert.equal(BP.bpTierState(26, 25, false), "current"); assert.equal(BP.bpTierState(26, 26, false), "claimable");
  for (const [t, c] of [[0, 0], [0, 7], [151, 150], [151, 0], [-3, 2], [NaN, 4], [undefined, undefined], ["12", "12"]]) assert.doesNotThrow(() => BP.bpTierState(t, c, false), `${t},${c}`);
  assert.equal(BP.bpTierState(0, 7, false), "locked", "there is no tier 0 to claim");
  assert.equal(BP.bpTierState("12", "12", false), "claimable");
});
const BPSRC = slice("function bpTierState(", "function pBoard(){"), QSRC = slice("function qCard(", "function pUpdates(){");
test("the Battle pass and Quests controls are in ACT and built by pBP, pQuests, qCard and qRow", () => {
  for (const n of ["bpclaim", "bpall", "bpskip", "bpch", "qtab", "qswap", "qskip", "pqtoggle"]) assert.ok(ACT.has(n), n + " is a key of ACT");
  for (const n of ["bpclaim", "bpall", "bpskip", "bpch"]) assert.match(BPSRC, new RegExp(`data-a="${n}"`), n + " is emitted by the pass");
  for (const n of ["qtab", "qswap", "qskip", "pqtoggle"]) assert.match(QSRC, new RegExp(`data-a="${n}"`), n + " is emitted by the quests");
});
test("the pass: Claim all only when something is ready, Skip names its cost and says why it is off, only ready tiers carry a Claim button, a chapter is 25 cards", () => {
  assert.match(BPSRC, /claimable\.length\?`<button[^`]*data-a="bpall"/, "bpall is behind claimable.length");
  assert.doesNotMatch(BPSRC.replace(/claimable\.length\?`<button[^`]*data-a="bpall"[^`]*`/, ""), /data-a="bpall"/, "no second bpall");
  assert.match(BPSRC, /data-a="bpskip"\$\{short\?` disabled aria-describedby="bpwhy"`:""\}/); assert.match(BPSRC, /class="bpwhy" id="bpwhy" role="note"/, "the disabled Skip tier button points at its reason note"); assert.match(BPSRC, /Need \$\{short\.toLocaleString\(\)\} more coin\$\{short>1\?"s":""\}/); assert.match(BPSRC, /Skip tier · \$\{cost\.toLocaleString\(\)\}/);
  assert.match(BPSRC, /st==="claimable"\?`<button[^`]*data-a="bpclaim"/, "the Claim button is only built for a claimable tier");
  assert.equal((BPSRC.match(/data-a="bpclaim"/g) || []).length, 1);
  assert.match(BPSRC, /BP_REW\.slice\(ch\*25,ch\*25\+25\)/, "one chapter of 25 cards at a time");
  assert.match(BPSRC, /bpTierState\(rw\.tier,t,/, "the card state comes from bpTierState");
});
test("the pass shows its empty and error track through pgState, with the existing way back, and thumbnails keep the missing-item fallback", () => {
  assert.match(BPSRC, /pgState\("error",\{[^}]*a:"page",v:"bp",label:"Retry"/); assert.match(BPSRC, /pgState\("empty",\{[^}]*a:"bpch"/);
  assert.match(BPSRC, /bpArt=|\$\{bpArt\(rw\)\}/); assert.match(src, /bpArt=\(rw,done,lock\)=>rw\.kind==="item"&&I\(rw\.id\)\?thumb\(I\(rw\.id\)[^`]*:`<div class="th gt bpc"/, "an item with no picture falls back to the glyph tile");
  assert.match(src, /function openPage\(v\)\{if\(v==="bp"\)\{BPV\.ch=-1;BPV\.st=""\}/, "opening the pass clears a forced state");
});
test("a claim pops the card (opacity and scale, 220 ms) and does not touch the Cine.reward flow", () => {
  assert.match(src, /bpclaim\(e\)\{const tier=\+e\.dataset\.v,rw=bpGrant\(tier\);if\(!rw\)return;BPV\.pop=\[tier\];sv\(\);snd\("win"\);/);
  assert.match(src, /Cine\.reward\(\{title:"Tier "\+tier\+" reward"/); assert.match(src, /BPV\.pop=got\.map\(r=>r\.tier\)/);
  const pop = R.find(r => /\.bpt\.pop$/.test(r.sel.trim())); assert.ok(pop && /bp-pop var\(--dur-2\)/.test(pop.body), "the pop uses --dur-2 (220 ms)");
  assert.ok(R.some(r => /body:not\(\.lite\)/.test(r.sel) && r.at.some(a => /no-preference/.test(a)) && /\.bpt\.pop/.test(r.sel)), "the pop is gated");
});
test("quest progress bars fill with --p and scaleX (never width), in the page cards, the weekly cards and the pause rows", () => {
  for (const f of ["qCard", "lqCard", "qRow"]) { const i = src.indexOf("function " + f + "("), body = src.slice(i, src.indexOf("\nfunction ", i + 10) < 0 ? undefined : src.indexOf("\nfunction ", i + 10)).split("\n").slice(0, 4).join("\n"); assert.match(body, /<i style="--p:/, f); assert.doesNotMatch(body, /<i style="width/, f + " no width fill"); }
  assert.ok(R.some(r => /#pg \.qb>i/.test(r.sel) && /scaleX\(var\(--p/.test(r.body) && /transform-origin\s*:\s*left/.test(r.body) && /width\s*:\s*100%/.test(r.body)), "#pg .qb>i scales");
  assert.ok(R.some(r => /\.bpseg>i::after/.test(r.sel) && /scaleX\(var\(--f/.test(r.body)), "pass segments scale");
  assert.match(read("css/style.css"), /\.qr \.qb i\{[^}]*scaleX\(var\(--p,0\)\)/, "the pause rows scale too");
  assert.doesNotMatch(read("css/style.css"), /\.qb i\{[^}]*transition:width/, "no width transition is left on a quest bar");
});
test("quests: three tabs, started wording, Switch and Skip keep their costs, empty and all-started go through pgState", () => {
  assert.match(QSRC, /\["daily","Daily",S\.qb\.length\?questFill\(\)\.filter\(q=>q\.p>0\)\.length\+" started":""\]/, "the started count wording is kept");
  assert.match(QSRC, /\["weekly","Weekly",wd\+"\/"\+S\.wq\.list\.length\],\["season","Season "\+SEASON_ID,sd\+"\/"\+S\.sq\.list\.length\]/);
  assert.match(QSRC, /Switch<small> \$\{sw\} left<\/small>/); assert.match(QSRC, /Skip<small> \$\{c\} coins<\/small>/);
  assert.match(QSRC, /pgState\("empty",\{title:"All started"/); assert.match(QSRC, /const qGrid=\(cards,title,msg\)=>cards\.length\?[^:]*:pgState\("empty"/);
  assert.match(QSRC, /Stays until you finish it/); assert.match(QSRC, /"New one in "\+qLeft\(\)/); assert.match(QSRC, /"Resets in "\+wqLeft\(\)/, "the real timers are shown");
});
test("the old Battle pass and quest card rules are retired, and the new ones need no second blur", () => {
  const old = read("css/style.css") + read("css/glass.css");
  assert.doesNotMatch(old, /(^|\n|,)\.bpt\b|(^|\n)\.bph\{|(^|\n)\.qc\{|\.bpt \.tn/, "style.css and glass.css no longer style .bpt, .bph or .qc");
  const t5 = css.slice(css.indexOf("Battle pass and Quests (UI Phase B, Task 5")); assert.doesNotMatch(t5, /backdrop-filter/, "no blur in the Task 5 rules");
  assert.doesNotMatch(t5, /transition[^;}]*\b(width|height|box-shadow|filter)\b/);
});
test("touch targets of the pass and quests are 44 px on touch", () => {
  for (const t of ["#pg[data-pg=\"bp\"] .bpa .b", "#pg .bpt .bpcb", "#pg .qc .rsb"]) assert.ok(R.some(r => /^html\.mobile-ui/.test(r.sel) && r.sel.split(",").some(x => x.includes(t)) && /min-height\s*:\s*44px/.test(r.body)), t);
});

// ---- UI Phase B, Task 6: Settings, Help, Servers, Codes, Leaderboard, Updates, Account, the end screen and the entry dialog ----
const fnSrc = n => { const i = src.indexOf("function " + n + "("); assert.ok(i >= 0, n); const j = src.indexOf("\nfunction ", i + 10); return src.slice(i, j < 0 ? undefined : j); };
test("settingsNav: one entry per group, nothing for a single group, and it escapes", () => {
  const N = load(["settingsNav"], []);
  const h = N.settingsNav([{ id: "sg-aim", label: "Aim" }, { id: "sg-sound", label: "Sound" }, { id: "sg-keys", label: "Keys" }]);
  assert.equal((h.match(/data-a="sgo"/g) || []).length, 3); assert.match(h, /<nav class="pg-snav" aria-label="Settings sections">/); assert.match(h, /data-v="sg-aim"[^>]*>Aim</);
  assert.equal(N.settingsNav([{ id: "a", label: "A" }]), ""); assert.equal(N.settingsNav([]), ""); assert.equal(N.settingsNav(null), "");
  assert.doesNotMatch(N.settingsNav([{ id: 'a"b', label: "<i>" }, { id: "c", label: "C" }]), /<i>|a"b/);
});
test("Settings keeps every control: the data-i set, rebind, keyreset, tclay, devaccess, devlock and the account hooks", () => {
  const body = fnSrc("settingsHTML") + fnSrc("pSettings");
  for (const i of ["sens", "ssens", "bob", "comfort", "fps", "bsave", "fov", "vol", "mvol", "evol", "gfx", "gyro", "cb", "assist", "autofire", "scope"]) assert.ok(body.includes('"' + i + '"') || body.includes('data-i="' + i + '"') || src.includes('data-i="' + i + '"'), "data-i " + i);
  for (const a of ["rebind", "keyreset", "tclay", "devaccess", "devlock"]) assert.ok(src.includes('data-a="' + a + '"') || src.includes("data-a=\\\"" + a) || new RegExp("data-a=[\"\\\\]*" + a).test(src), "data-a " + a);
  assert.match(fnSrc("settingsHTML"), /const nav=head\?"":settingsNav/, "the nav is built only on the Settings page, not in the Help embed");
});
test("Help: the connection check markup and its ids are untouched", () => {
  const cc = read("js/10c-connection-check.js");
  for (const s of ['id="ccsec"', 'id="cc-out"', 'data-a="cccheck"', 'data-a="cccopy"', "connrow", "conndot", "connword", "connadv"]) assert.ok(cc.includes(s), s);
  assert.match(fnSrc("pHelp"), /ConnCheck\.section\(\)/, "Help embeds the check section as is");
});
test("Servers, Codes, Account and the end screen keep their contract ids and actions", () => {
  const s = fnSrc("pServers");
  for (const a of ["hostgo", "join2", "copy", "leave", "swapteam", "kickp", "start", "solo", "pmode2"]) assert.ok(s.includes('data-a="' + a + '"') || s.includes("data-a=\"" + a) || s.includes(a), "servers " + a);
  assert.ok(s.includes('id="jc2"'));
  const c = fnSrc("pCodes"); for (const id of ["redeem-form", "reward-code", "redeem-status", "developer-password"]) assert.ok(c.includes(id), id);
  for (const a of ["data-account-action", "data-account-form", "data-account-load"]) assert.ok(accounts.includes(a), a);
  for (const id of ["eagain", "emed", "ek", "et", "es", "est", "er"]) assert.ok(new RegExp('id="' + id + '"').test(html), "#" + id);
  assert.match(html, /data-a="again"/); assert.match(html, /data-a="lobby"/);
  assert.match(fnSrc("endCard"), /class="pg-kv"/, "end stats are pg-kv pairs");
});
test("Leaderboard: empty goes through pgState with a next action; the table has a caption and column headers", () => {
  const b = fnSrc("pBoard"); assert.match(b, /pgState\("empty"/); assert.match(b, /Pick a mode and play/); assert.match(b, /<caption/); assert.match(b, /<th scope="col"/);
});
test("the Task 6 page rules add no blur, no #pg translucency and keep transitions to transform and opacity", () => {
  const raw = read("css/ui-v6-pages.css"), t6 = raw.slice(raw.indexOf("(UI Phase B, Task 6")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(t6, /backdrop-filter/); assert.doesNotMatch(t6, /will-change/);
  assert.doesNotMatch(t6, /(^|\})\s*#pg(\[data-pg[^\]]*\])?\s*\{[^}]*background\s*:\s*rgba/, "#pg stays opaque");
  assert.doesNotMatch(t6, /transition[^;}]*\b(width|height|box-shadow|filter|top|left)\b/);
});
test("end screen: one blurred card, #end itself unblurred, solid fallbacks, motion gated", () => {
  const g = read("css/glass.css"), e = g.slice(g.indexOf("The end screen (UI Phase B, Task 6"));
  assert.ok(e.length > 500); const rs = rules(e.replace(/\/\*[\s\S]*?\*\//g, ""));
  const blurred = rs.filter(r => /backdrop-filter\s*:\s*blur/.test(r.body)); assert.equal(blurred.length, 1); assert.match(blurred[0].sel, /#end \.endc$/);
  for (const k of ["body.lite #end .endc", "prefers-reduced-transparency"]) assert.ok(e.includes(k), k);
  assert.match(e, /@media \(max-width:700px\),\(max-height:700px\)\{html\.mobile-ui #end \.endc\{background:var\(--glass-solid\)/, "solid on phones");
  for (const m of e.matchAll(/animation:([^;}]*)/g)) assert.ok(/end-|^none/.test(m[1].trim()), "end keyframes only");
  const kf = [...e.matchAll(/@keyframes end-[a-z]+\{([^@]*?)\}\}?/g)].map(x => x[0]).join(""); assert.doesNotMatch(kf, /\b(width|height|top|left|filter|box-shadow)\s*:/);
  const anim = e.slice(e.indexOf("@media (prefers-reduced-motion:no-preference)")); assert.ok(/body:not\(\.lite\) #end/.test(anim));
  assert.doesNotMatch(read("css/style.css"), /#end\.win|eRays|eMedal/, "the old end rules are retired");
});
test("entry dialog: one blurred panel, solid on Low and phones and under reduced transparency, focus ring kept", () => {
  const e = read("css/entry.css"); assert.equal((e.match(/;backdrop-filter:blur\(/g) || []).length, 1, "one blurred panel");
  assert.match(e, /body\.lite #arena-entry\{[^}]*backdrop-filter:none/); assert.match(e, /html\.mobile-ui #arena-entry\{[^}]*backdrop-filter:none/); assert.match(e, /prefers-reduced-transparency/);
  assert.doesNotMatch(e, /::backdrop\{[^}]*backdrop-filter/); assert.match(e, /outline:2px solid #FF7A1A;outline-offset:3px/); assert.doesNotMatch(e, /transition[^;}]*\ball\b/);
});
