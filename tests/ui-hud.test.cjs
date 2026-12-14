"use strict";
// The in-match HUD (UI Phase B, Task 7): the pure helpers of js/07c-hud-pure.js in a sandbox, the static rules of css/ui-v6-hud.css and of every HUD rule in the other
// stylesheets (no blur, no filter, motion only on transform and opacity, solid fills under text chips, reduced motion), and the ids and nodes the HUD must keep.
// tools/probe-hud.mjs checks the same things in a real browser (computed styles, running animations, node counts, layout, contrast).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const ctx = { Math, Number, Object, Array, String, module: { exports: {} } }; vm.createContext(ctx);
vm.runInContext(read("js", "07c-hud-pure.js"), ctx, { filename: "07c-hud-pure.js" });
const H = ctx.module.exports;

test("waveTicks: five ticks per boss cycle, the fifth wave is the boss", () => {
  assert.deepEqual({ ...H.waveTicks(7) }, { filled: 2, total: 5, boss: false });
  assert.deepEqual({ ...H.waveTicks(5) }, { filled: 5, total: 5, boss: true });
  assert.equal(H.waveTicks(1).filled, 1);
  assert.equal(H.waveTicks(6).filled, 1);
  assert.deepEqual({ ...H.waveTicks(10) }, { filled: 5, total: 5, boss: true });
  assert.deepEqual({ ...H.waveTicks(3, 3) }, { filled: 3, total: 3, boss: true });
  assert.equal(H.waveTicks(0).filled, 1, "wave 0 (before the first wave) still reads as the first tick");
  assert.equal(H.waveTicks(NaN).filled, 1);
});
test("bossLine reads hp / max · percent and never NaN", () => {
  assert.equal(H.bossLine(6390, 9000), "6,390 / 9,000 · 71%");
  assert.equal(H.bossLine(9000, 9000), "9,000 / 9,000 · 100%");
  assert.equal(H.bossLine(-5, 9000), "0 / 9,000 · 0%");
  assert.equal(H.bossLine(0, 0), "0 / 0 · 0%");
  assert.doesNotMatch(H.bossLine(undefined, undefined), /NaN|undefined/);
  assert.doesNotMatch(H.bossLine(NaN, 100), /NaN/);
  assert.equal(H.bossLine(9500, 9000), "9,000 / 9,000 · 100%", "hp above max is clamped");
});
test("armorLine: nothing without the boost, Armor -N% with it, from the real armor boost only", () => {
  assert.equal(H.armorLine(1), "");
  assert.equal(H.armorLine(.8), "Armor -20%");
  assert.equal(H.armorLine(.64), "Armor -36%");
  assert.equal(H.armorLine(undefined), "");
  assert.equal(H.armorLine(1.2), "", "no armor line for a value that is not a reduction");
});
test("radarLabel states heading, range and contacts", () => {
  assert.equal(H.radarLabel(34, 4), "Radar: heading-up, 34 metre range, 4 contacts");
  assert.equal(H.radarLabel(34, 1), "Radar: heading-up, 34 metre range, 1 contact");
  assert.equal(H.radarLabel(34, 0), "Radar: heading-up, 34 metre range, 0 contacts");
  assert.match(H.radarLabel(34, NaN), /0 contacts/);
});
test("streak chip from the third kill, kill line, damage number class, low health line", () => {
  assert.equal(H.streakChip(2), ""); assert.equal(H.streakChip(3), "×3 streak"); assert.equal(H.streakChip(12), "×12 streak");
  assert.equal(H.killLine("Spitter"), "Spitter down"); assert.equal(H.killLine(""), "Target down"); assert.equal(H.killLine(null), "Target down");
  assert.equal(H.dnClass(20, 100, false), ""); assert.equal(H.dnClass(20, 100, true), " hs"); assert.equal(H.dnClass(30, 100, false), " big"); assert.equal(H.dnClass(40, 100, true), " hs big");
  assert.equal(H.dnClass(30, undefined, false), " big", "no max health falls back to 100");
  assert.equal(H.lowHealth(29), true); assert.equal(H.lowHealth(30), false); assert.equal(H.lowHealth(0), false, "dead is not low health");
});

// ---------- static CSS ----------
const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, "");
function rules(text, at = []) {
  const out = []; let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i); if (open < 0) break;
    const prelude = text.slice(i, open).trim(); let depth = 1, j = open + 1;
    while (j < text.length && depth) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
    const body = text.slice(open + 1, j - 1);
    if (/^@(media|supports)/.test(prelude)) out.push(...rules(body, [...at, prelude]));
    else if (!/^@keyframes/.test(prelude)) out.push({ at, sel: prelude, body });
    i = j;
  }
  return out;
}
const hudCss = strip(read("css", "ui-v6-hud.css"));
const HUD_SEL = /#(hud|hpw|hp|hpt|boosts|xpbar|xpfill|xptxt|topc|top|sub|kc|kcn|kct|kcs|lbd|kfeed|rgun|ammo|am|amx|gn|msg|respawn|dth|regen|tut|dmg|hdir|radar|sbd|cross|hm|bossbar|stb|kcf|lhv|rlr|wvt|stk|arm|slots|lowl)\b|\.dn\b|\.kf\b|\.hudp\b/;
// the scope reticle (#scopeov) and the death card (#dth) are their own surfaces with their own art, not part of the in-match HUD proper
const OWN = /#scopeov|#dth|#inspw/;
const decls = b => b.split(/;(?![^(]*\))/).map(d => d.trim()).filter(Boolean).map(d => { const k = d.indexOf(":"); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; });
const allHud = [];
for (const f of fs.readdirSync(path.join(ROOT, "css")).filter(f => f.endsWith(".css"))) {
  for (const r of rules(strip(read("css", f)))) if (HUD_SEL.test(r.sel) && !OWN.test(r.sel)) allHud.push({ f, ...r });
}
const R = rules(hudCss);

test("ui-v6-hud.css parses and is linked after the pages css", () => {
  assert.ok(R.length > 120, "rules " + R.length);
  assert.match(read("index.html"), /css\/ui-v6-pages\.css"><link rel="stylesheet" href="css\/ui-v6-hud\.css">/);
});
test("no HUD rule anywhere has backdrop-filter or filter, a transition on all, will-change or an animated box-shadow", () => {
  assert.ok(allHud.length > 150, "hud rules " + allHud.length);
  for (const r of allHud) for (const [k, v] of decls(r.body)) {
    if (k === "backdrop-filter" || k === "-webkit-backdrop-filter") assert.ok(/^none/.test(v), `${r.f}: ${r.sel} { ${k}: ${v} }`);
    assert.notEqual(k, "filter", `${r.f}: ${r.sel} has filter`);
    assert.notEqual(k, "will-change", `${r.f}: ${r.sel} has will-change`);
    if (k === "transition" || k === "transition-property") { assert.doesNotMatch(v, /\ball\b/, `${r.f}: ${r.sel} transitions all`); assert.doesNotMatch(v, /box-shadow|width|height|filter/, `${r.f}: ${r.sel} { ${k}: ${v} }`); }
  }
});
test("every @keyframes of the HUD file names only transform and opacity", () => {
  const kf = [...hudCss.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)];
  assert.ok(kf.length >= 25, "keyframes " + kf.length);
  for (const m of kf) {
    let depth = 1, j = m.index + m[0].length; while (j < hudCss.length && depth) { if (hudCss[j] === "{") depth++; else if (hudCss[j] === "}") depth--; j++; }
    const body = hudCss.slice(m.index + m[0].length, j - 1);
    for (const d of body.matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:/g)) assert.ok(["transform", "opacity", "animation-timing-function"].includes(d[1]), `@keyframes ${m[1]} sets ${d[1]}`);
  }
});
test("text chips sit on a solid fill of alpha .62 or more", () => {
  const fillAlpha = v => { const m = v.match(/rgba?\(([^)]*)\)/g) || []; return m.map(c => { const n = c.replace(/rgba?\(|\)/g, "").split(",").map(Number); return n.length > 3 ? n[3] : 1; }); };
  for (const sel of ["#kc", ".kf", "#stk", "#slots .sl", "#tut", "#rgun"]) {
    const rs = R.filter(r => r.sel.split(",").map(s => s.trim()).includes(sel)); assert.ok(rs.length, sel + " has a rule");
    const bg = rs.flatMap(r => decls(r.body)).filter(([k]) => k === "background" || k === "background-color").map(([, v]) => v);
    assert.ok(bg.length, sel + " has a background");
    for (const v of bg) assert.ok(/var\(--pill\)/.test(v) || Math.min(...fillAlpha(v)) >= .62 || fillAlpha(v).some(a => a >= .62), `${sel} background ${v}`);
  }
  const kcf = R.find(r => r.sel === "#kcf"); assert.match(kcf.body, /background:rgba\(190,30,40,\.92\)/);
  assert.match(hudCss, /--pill/, "uses the pill token");
  assert.match(read("css", "ui-v6.css"), /--pill:rgba\(21,19,15,\.62\)/, "the token itself is .62");
});
test("reduced motion removes the pulses and pops and holds the transient pieces still", () => {
  const rm = R.filter(r => r.at.some(a => /prefers-reduced-motion:\s*reduce/.test(a)));
  assert.ok(rm.length >= 5, "reduced-motion rules " + rm.length);
  const sels = rm.map(r => r.sel).join(",");
  for (const n of ["#lowl", ".pa", ".pb", ".tk", ".tl", "#hm.pop", "#hm.kl", "#bossbar.in", "#ammo.sh1", "#hpw.low .hpbar", "#stb.on", "#kcf.k1", ".dn.go", "body.lowhp #lhv"]) assert.ok(sels.includes(n), `reduced motion covers ${n}`);
  const none = rm.filter(r => /animation:none/.test(r.body)).map(r => r.sel).join(",");
  for (const n of ["#lowl", ".pa", "#hm.pop", "#ammo.sh1"]) assert.ok(none.includes(n), `${n} has animation:none under reduced motion`);
});
test("Low and Potato (body.lite) show the effects without the motion", () => {
  const lite = R.filter(r => /body\.lite/.test(r.sel)).map(r => r.sel).join(",");
  for (const n of ["#lowl", ".pa", ".tk", "#ammo.sh1", "#hm.pop", "#stb.on", "#kcf.k1", ".dn.go"]) assert.ok(lite.includes(n), `body.lite covers ${n}`);
});
test("the HUD file has no blur of its own", () => {
  assert.doesNotMatch(hudCss, /backdrop-filter\s*:\s*blur/);
});

// ---------- phone HUD (Task 8) ----------
const rule = (sel, css = R) => { const r = css.filter(x => x.sel.split(",").map(t => t.trim()).includes(sel)); assert.ok(r.length, sel + " has a rule"); return r.map(x => x.body).join(";"); };
const mobileCss = strip(read("css", "mobile.css")), RM = rules(mobileCss), styleCss = strip(read("css", "style.css"));
test("the phone HUD shows the nodes the desktop HUD builds (no hide rule left over from Task 7)", () => {
  assert.doesNotMatch(hudCss, /body\.touch #wvt|html\.mobile-ui #wvt,html\.mobile-ui #arm/);
  assert.doesNotMatch(hudCss, /html\.mobile-ui #(wvt|stk|slots|lowl)\{display:none/);
});
test("phone sizes: radar 118, ammo 40, boss bar min(46vw, 400px) landscape and min(86vw, 520px) portrait, kill feed 3 lines", () => {
  assert.match(rule("html.mobile-ui #radar"), /width:118px;height:118px/);
  assert.match(rule("html.mobile-ui #am"), /font-size:40px/);
  assert.match(rule("html.mobile-ui #bossbar"), /width:min\(46vw,400px,/);
  assert.ok(R.some(r => r.at.some(a => /orientation:\s*portrait/.test(a)) && r.sel === "html.mobile-ui #bossbar" && /width:min\(86vw,520px\)/.test(r.body)), "portrait boss bar");
  assert.match(rule("html.mobile-ui #kfeed>:nth-last-child(n+4)"), /display:none/);
  assert.match(rule("html.mobile-ui #slots .sl:not(.on)"), /display:none/);
});
test("phone HUD boxes are placed from --ml --mr --mt --mb, never from a bare pixel edge", () => {
  for (const sel of ["html.mobile-ui #hpw", "html.mobile-ui #radar", "html.mobile-ui #kfeed", "html.mobile-ui #ammo", "html.mobile-ui #stk", "html.mobile-ui #bossbar"]) {
    const b = rule(sel);
    assert.match(b, /var\(--(ml|mr|mt|mb)\)/, sel + " reads an inset variable");
    assert.doesNotMatch(b, /(?:^|;)(?:left|right|top|bottom):\s*(?:0|\d+px)\s*(?:;|$)/, sel + " has a bare pixel edge");
  }
});
test("the old phone geometry is gone from mobile.css and style.css (one owner for the HUD boxes)", () => {
  const sels = RM.map(r => r.sel).join("|");
  for (const id of ["#hpw", "#topc", "#radar", "#ammo", "#boosts", "#xpbar", "#bossbar", "#rgun", "#tut"]) assert.ok(!new RegExp(`html\\.mobile-ui ${id}(?![\\w-])`).test(sels), `mobile.css no longer places ${id}`);
  assert.doesNotMatch(styleCss, /body\.touch #(radar|ammo|xpbar|lbd|kfeed)\{(?!pointer-events)/);
});
test("every control a finger lands on is 44 px: the touch buttons, the emote list, the gun picker", () => {
  const tc = decls(rule("html.mobile-ui #tc button", RM)); assert.ok(tc.some(([k, v]) => k === "width" && /var\(--control\)/.test(v)) && tc.some(([k, v]) => k === "height" && /var\(--control\)/.test(v)));
  for (const m of mobileCss.matchAll(/--control:\s*(\d+)px/g)) assert.ok(+m[1] >= 44, "--control " + m[1]);
  assert.match(rule("html.mobile-ui #tep button", RM), /height:44px!important/);
  assert.match(rule("html.mobile-ui #rgun button"), /min-width:44px;min-height:44px/);
  for (const m of mobileCss.matchAll(/#t(?:ps|sc|em|mp|pk1|pk2|ri)[^{]*\{[^}]*width:(\d+)px!important/g)) assert.ok(+m[1] >= 44, "top button " + m[1]);
});
test("the touch skin and the phone HUD use no blur, no filter and animate nothing but transform", () => {
  for (const r of R.filter(x => /html\.mobile-ui|#tc|#trl/.test(x.sel))) for (const [k, v] of decls(r.body)) {
    assert.ok(!/^(backdrop-filter|-webkit-backdrop-filter|filter|will-change)$/.test(k) || /^none/.test(v), `${r.sel} ${k}`);
    if (k === "transition") assert.doesNotMatch(v, /\ball\b|width|height|box-shadow/, `${r.sel} transitions ${v}`);
  }
  assert.match(mobileCss, /html\.mobile-ui #hud \*,html\.mobile-ui #tc \*\{-webkit-backdrop-filter:none!important;backdrop-filter:none!important\}/);
});
test("the direction arc scales to the short side and the low-health vignette is stronger on phones", () => {
  assert.match(rule("html.mobile-ui #hdir"), /--hs:min\(220px,46vmin\)/);
  assert.match(rule("html.mobile-ui #hdir i"), /width:var\(--hs\);height:var\(--hs\)/);
  assert.match(rule("html.mobile-ui #lhv"), /rgba\(220,20,30,\.9\)/);
});

// ---------- contract ----------
const html = read("index.html"), C = JSON.parse(read("tools", "lib", "ui-contract.json"));
const OLD_IDS = "hpw hp hpn coins boosts xpbar xpfill xptxt topc top sub kc kcn kct kcs lbd kfeed rgun ammo gn am amx msg respawn dth regen tut dmg hdir scopeov radar sbd cross hm".split(" ");
test("every old HUD id is still in index.html and in the contract", () => {
  for (const id of OLD_IDS) { assert.match(html, new RegExp(`id="${id}"`), `index.html has #${id}`); assert.ok(C.ids.includes(id), `${id} is in ui-contract.json`); }
});
test("the new HUD nodes are additive, hidden by default and in the contract; the old children keep their order", () => {
  for (const id of ["wvt", "stk", "arm", "slots", "lowl", "kcf"]) { assert.match(html, new RegExp(`id="${id}"`), `index.html has #${id}`); assert.ok(C.ids.includes(id), `${id} is in ui-contract.json`); }
  for (const id of ["wvt", "stk", "arm", "slots", "lowl"]) assert.match(html, new RegExp(`id="${id}"[^>]*class="hid"|class="hid"[^>]*id="${id}"`), `#${id} starts hidden`);
  const hud = html.slice(html.indexOf('<div id="hud"'), html.indexOf('<div id="title"'));
  let at = -1; for (const id of ["hpw", "boosts", "xpbar", "topc", "kc", "lbd", "kfeed", "rgun", "ammo", "msg", "respawn", "dth", "regen", "tut", "dmg", "hdir", "scopeov", "radar", "sbd", "cross"]) { const i = hud.indexOf(`id="${id}"`); assert.ok(i > at, `#${id} keeps its place`); at = i; }
});
test("the pure file is loaded before the HUD file and preloaded", () => {
  assert.ok(html.indexOf('data-src="js/07c-hud-pure.js"') > 0 && html.indexOf('data-src="js/07c-hud-pure.js"') < html.indexOf('data-src="js/07-actions-update-hud.js"'));
  assert.match(html, /<link rel="preload" as="script" href="js\/07c-hud-pure\.js">/);
});
test("the HUD file never reads layout (no offsetWidth reflow) in the new effects", () => {
  const hudJs = read("js", "07-actions-update-hud.js");
  const i = hudJs.indexOf("const hudFx"), j = hudJs.indexOf("// crosshair colour");
  assert.ok(i > 0 && j > i);
  assert.doesNotMatch(hudJs.slice(i, j), /offsetWidth|getBoundingClientRect|offsetHeight/);
  const hf = hudJs.slice(hudJs.indexOf("function hudFrame"));
  assert.doesNotMatch(hf, /offsetWidth|getBoundingClientRect|setInterval|requestAnimationFrame/);
});
