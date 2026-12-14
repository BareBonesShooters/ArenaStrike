"use strict";
// tools/lib/ui-scenes.mjs: the picture list of the UI rebuild covers every lobby page, and the layout rules found by the tablet and page checks stay in the stylesheets.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, "..");
const css = ["ui-v6.css", "ui-v6-small.css"].map(f => fs.readFileSync(path.join(root, "css", f), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const scenes = import(path.join(root, "tools/lib/ui-scenes.mjs"));

test("scene names are unique and carry their viewport", async () => {
  const { SCENES } = await scenes, names = SCENES.map(s => s.name);
  assert.equal(new Set(names).size, names.length);
  for (const s of SCENES) assert.ok(s.name.endsWith(`_${s.viewport.w}x${s.viewport.h}`), s.name);
});
test("every page of the lobby has a picture at desktop and phone size, and three have a Low tier picture", async () => {
  const { SCENES, PAGE_SCENES } = await scenes;
  assert.deepEqual(PAGE_SCENES.map(p => p[0]).sort(), ["account", "board", "bp", "codes", "help", "index", "load", "quests", "servers", "settings"]);
  for (const [, n] of PAGE_SCENES) for (const vp of ["1440x900", "390x844"]) assert.ok(SCENES.some(s => s.name === `page-${n}_${vp}`), `page-${n}_${vp}`);
  assert.ok(SCENES.some(s => s.name === "page-help-check_1440x900" && s.name), "the connection check has its own picture");
  assert.ok(SCENES.filter(s => /^page-.*-low_/.test(s.name) && s.tier >= 3).length >= 3, "Low tier pictures (Loadout, Settings, Help, plus the pass and quests from Task 5)");
  assert.ok(SCENES.filter(s => s.transparency).length >= 3, "reduced transparency pictures");
});
test("the tablet sizes have the lobby, the quest and pass row and the shop", async () => {
  const { SCENES } = await scenes;
  for (const vp of ["1024x768", "901x700", "1180x820"]) for (const n of ["lobby", "lobby-cards", "shop-items"]) assert.ok(SCENES.some(s => s.name === `${n}_${vp}`), `${n}_${vp}`);
});
test("the lobby grid is not stretched to the window height (its padding-bottom must count at the end of the scroll)", () => {
  assert.match(css, /\.lb\{[^}]*align-self:flex-start/);
});
test("the quest and pass row sits a gap under the mode card on tablets", () => {
  assert.match(css, /\.lb\{grid-template-columns:280px minmax\(0,1fr\);column-gap:24px;row-gap:16px\}/);
});
test("shop chips keep their labels and wrap on tablets", () => {
  assert.match(css, /\.shp-cats,\.shp-flt\{flex-wrap:wrap/);
  assert.match(css, /\.shp-chips \.b\{flex:none\}/);
});

// the key-hint bar: as see-through as the v6 mock (.5 to .9) allows while its text keeps 4.5:1 over the brightest backdrop (a white sky)
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
test("the key-hint bar background keeps its text at 4.5:1 over a white backdrop", () => {
  const m = css.match(/\.kh\{[^}]*background:linear-gradient\(180deg,rgba\(21,19,15,([\d.]+)\),rgba\(21,19,15,([\d.]+)\)\)/); assert.ok(m, ".kh gradient");
  const ink = [242, 235, 221], a = .88;
  for (const alpha of [m[1], m[2]].map(Number)) {
    const bg = [21, 19, 15].map(v => v * alpha + 255 * (1 - alpha)), fg = ink.map((v, i) => v * a + bg[i] * (1 - a));
    const l1 = lum(fg), l2 = lum(bg), r = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
    assert.ok(r >= 4.5, `alpha ${alpha} gives ${r.toFixed(2)}:1`);
  }
});
test("Report a problem is in the More menu and the floating launcher is off the pages", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /id="report-button" data-account-action="reports"/);
  assert.match(css, /body\.ui-bar #pg:not\(\.hid\)~\.report-launcher\{display:none!important\}/);
});
test("the gear's label names only settings that exist", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html.match(/class="pill tb-gear"[^>]*/)[0], /language/i);
});

// style fidelity to the Glass deck v6 mock (docs/ui-phase-a/README.md, "Token deltas versus the mock"): the shop sheet and the lobby backdrop use the v6 olive glass, not the old navy glass.css values
test("the shop sheet takes the v6 glass recipe (olive fill, v6 rim, no brightness cut) and the page behind it is the mock's flat olive dim", () => {
  const m = css.match(/#pg\[data-pg="shop"\] \.sheet\{border-radius:30px[^}]*\}/); assert.ok(m, "shop sheet rule");
  assert.match(m[0], /background:var\(--glass-sheen\),var\(--glass-fill\)/);
  assert.match(m[0], /--g-blur:blur\(18px\) saturate\(1\.4\)/);
  assert.doesNotMatch(m[0], /brightness/);
  assert.match(css, /#pg\[data-pg="shop"\]\{background:rgba\(21,19,15,\.55\)\}/);
});
test("the lobby backdrop is the mock's olive left-to-right scrim, and the glass has no brightness cut", () => {
  assert.match(css, /body\.ui-bar #lobby\{background:linear-gradient\(90deg,rgba\(21,19,15,\.7\) 0%,rgba\(21,19,15,\.3\) 55%,rgba\(21,19,15,\.05\) 100%\)\}/);
  const g = css.match(/\.glass\{background:[^}]*\}/)[0]; assert.doesNotMatch(g, /brightness/);
});
test("v6 ink and accent are scoped onto the lobby grid, the hint bar and the shop sheet (the root --ink is blue-white)", () => {
  assert.match(css, /\.lb,\.kh,#pg\[data-pg="shop"\] \.sheet\{--ink:#F2EBDD;--ac:#FF7A1A/);
});
test("the caps face is Barlow Condensed 700, shipped with the game", () => {
  assert.match(css, /--f-cap:"Barlow Condensed"/);
  const fonts = fs.readFileSync(path.join(root, "css/fonts.css"), "utf8");
  assert.match(fonts, /font-family:"Barlow Condensed";[^}]*font-weight:700[^}]*barlow-condensed-700-latin\.woff2/);
  assert.ok(fs.existsSync(path.join(root, "css/fonts/barlow-condensed-700-latin.woff2")));
});
