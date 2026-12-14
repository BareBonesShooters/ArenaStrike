"use strict";
// css/ui-v6.css obeys the motion and blur rules of the UI rebuild (docs/superpowers/specs/2026-12-12-ui-phase-a-design.md, Animation spec and Performance).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const css = ["ui-v6.css", "ui-v6-small.css"].map(f => fs.readFileSync(path.join(__dirname, "..", "css", f), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, ""); // the phone and tablet rules live in the second file
// flatten to [{at:[enclosing @media/@supports preludes], sel, body}]
function rules(text, at = []) {
  const out = []; let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i); if (open < 0) break;
    const prelude = text.slice(i, open).trim(); let depth = 1, j = open + 1;
    while (j < text.length && depth) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
    const body = text.slice(open + 1, j - 1);
    if (/^@(media|supports)/.test(prelude)) out.push(...rules(body, [...at, prelude]));
    else out.push({ at, sel: prelude, body });
    i = j;
  }
  return out;
}
const R = rules(css);
const decls = b => b.split(";").map(d => d.trim()).filter(Boolean).map(d => { const k = d.indexOf(":"); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; });
const props = v => v.replace(/\s*!important/g, "").split(/,(?![^(]*\))/).map(p => p.trim().split(/\s+/)[0]).filter(Boolean);

test("the stylesheet parses into rules", () => { assert.ok(R.length > 30, "rules " + R.length); });
test("every @keyframes animates only transform and opacity", () => {
  const kf = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)];
  assert.ok(kf.length >= 1, "at least the entry keyframes");
  for (const m of kf) {
    let depth = 1, j = m.index + m[0].length; while (j < css.length && depth) { if (css[j] === "{") depth++; else if (css[j] === "}") depth--; j++; }
    const body = css.slice(m.index + m[0].length, j - 1);
    for (const d of body.matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:/g)) assert.ok(["transform", "opacity", "animation-timing-function"].includes(d[1]), `@keyframes ${m[1]} sets ${d[1]}`);
  }
});
test("transitions name only transform and opacity (colour only inside body.lite), never all, never backdrop-filter", () => {
  for (const r of R) for (const [k, v] of decls(r.body)) {
    if (k !== "transition" && k !== "transition-property") continue;
    const lite = /body\.lite/.test(r.sel);
    for (const p of props(v)) {
      if (p === "none" || p === "0s") continue;
      const ok = p === "transform" || p === "opacity" || (lite && (p === "color" || p === "background-color"));
      assert.ok(ok, `${r.sel} { ${k}: ${v} } uses ${p}`);
    }
  }
});
test("nothing animates or transitions backdrop-filter, filter, box-shadow, width or height", () => {
  for (const r of R) for (const [k, v] of decls(r.body)) if (/^(transition|animation|will-change)/.test(k)) assert.doesNotMatch(v, /backdrop-filter|\bfilter\b|box-shadow|\bwidth\b|\bheight\b/, `${r.sel} ${k}`);
});
test("entry stagger and hover lift sit inside prefers-reduced-motion:no-preference, and not on body.lite", () => {
  const rm = R.filter(r => r.at.some(a => /prefers-reduced-motion:\s*no-preference/.test(a)));
  assert.ok(rm.some(r => /animation/.test(r.body) && /enter|--i/.test(r.sel + r.body)), "a stagger rule in the gate");
  assert.ok(rm.some(r => /translateY\(-[12]px\)/.test(r.body) && /:hover/.test(r.sel)), "a hover lift in the gate");
  for (const r of R) {
    if (/animation(-name)?\s*:/.test(r.body) && !/animation(-name)?\s*:\s*none/.test(r.body)) assert.ok(r.at.some(a => /no-preference/.test(a)), `${r.sel} animates outside the reduced-motion gate`);
    if (/:hover/.test(r.sel) && /translate/.test(r.body)) assert.ok(r.at.some(a => /no-preference/.test(a)) && r.at.some(a => /hover:\s*hover/.test(a)), `${r.sel} lifts outside the gate or on touch`);
  }
  assert.ok(R.some(r => /body\.lite/.test(r.sel) && /animation\s*:\s*none|transform\s*:\s*none/.test(r.body)), "body.lite switches stagger and lift off");
});
test("reduced motion switches the slides and pops off", () => {
  assert.ok(R.some(r => r.at.some(a => /prefers-reduced-motion:\s*reduce/.test(a)) && /transition\s*:\s*none|transition-duration\s*:\s*0/.test(r.body) && /#topbar|\.tb|\.ink/.test(r.sel)));
});
test("blur budget: the only backdrop-filter in this file is the .glass recipe, and it has the three solid fallbacks", () => {
  const withBlur = R.filter(r => decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && v.replace(/\s*!important/, "") !== "none"));
  assert.ok(withBlur.length <= 2, "blur declarations " + withBlur.map(r => r.sel).join(" | "));
  for (const r of withBlur) assert.match(r.sel, /\.glass/, "blur only on .glass");
  assert.ok(R.some(r => r.at.some(a => /@supports not/.test(a)) && /\.glass/.test(r.sel)), "@supports not fallback");
  assert.ok(R.some(r => r.at.some(a => /prefers-reduced-transparency/.test(a)) && /\.glass/.test(r.sel)), "reduced transparency fallback");
  assert.ok(R.some(r => /body\.lite/.test(r.sel) && /\.glass/.test(r.sel) && decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && v === "none")), "body.lite fallback");
});
test("the top bar and its menus are not blurred and #pg gets no blur or image", () => {
  for (const r of R) { if (/#topbar|\.tb\b|#pg\b/.test(r.sel) && !/\.sheet/.test(r.sel)) for (const [k, v] of decls(r.body)) { if (/backdrop-filter/.test(k)) assert.equal(v, "none", r.sel); if (/#pg\b/.test(r.sel) && /^background(-image)?$/.test(k)) assert.doesNotMatch(v, /gradient|url/, r.sel); } }
});
test("the focus ring is never removed", () => {
  assert.ok(R.some(r => /:focus-visible/.test(r.sel) && /outline:\s*2px solid var\(--ac\)|outline:\s*2px solid #FF7A1A/i.test(r.body)));
  for (const r of R) if (!/:focus-visible/.test(r.sel)) assert.doesNotMatch(r.body, /outline\s*:\s*(none|0)\b/, r.sel);
});
test("the old colour tokens are not redefined for the whole lobby and pages (body.ui-bar), so old panels and prefers-contrast keep their values", () => {
  for (const r of R) if (/body\.ui-bar\s*$|^body\.ui-bar[\s{,]/.test(r.sel) && !/\s/.test(r.sel.trim()) ) for (const [k] of decls(r.body)) assert.doesNotMatch(k, /^--(ink|ac|ok|gold|rim)$/, r.sel + " sets " + k);
  const scoped = R.find(r => /#topbar/.test(r.sel) && decls(r.body).some(([k]) => k === "--ink"));
  assert.ok(scoped, "the v6 values are set on the new surfaces");
  assert.ok(R.some(r => r.at.some(a => /prefers-contrast:\s*more/.test(a)) && decls(r.body).some(([k]) => k === "--rim")), "high contrast keeps a strong rim on v6 surfaces");
});

test("phone and touch lobby: every tap target in the card keeps a 44 px minimum (the 38 to 40 px desktop pills grow on html.mobile-ui and on coarse pointers)", () => {
  const need = [".mc-sw button", ".mc-body .seg .b", ".lb-cu .seg .b"];
  for (const t of need) {
    for (const gate of [r => /^html\.mobile-ui/.test(r.sel), r => r.at.some(a => /pointer:\s*coarse/.test(a))]) {
      const hit = R.find(r => gate(r) && r.sel.split(",").some(x => x.includes(t)) && /min-height\s*:\s*44px/.test(r.body) && /(^|;)\s*height\s*:\s*44px/.test(r.body));
      assert.ok(hit, `${t} has a 44 px rule for ${gate.toString().includes("mobile-ui") ? "html.mobile-ui" : "pointer:coarse"}`);
    }
  }
  const lm = R.find(r => /(^|,)\s*#lobby \.lm\s*(,|$)/.test(r.sel) && /min-height\s*:\s*(4[4-9]|[5-9]\d)px/.test(r.body));
  assert.ok(lm, "mode rows are at least 44 px tall");
});

// ---------- css/ui-v6-pause.css (UI Phase B, Task 2): the pause deck obeys the same rules ----------
const pcss = fs.readFileSync(path.join(__dirname, "..", "css", "ui-v6-pause.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const PR = rules(pcss);
test("pause css animates only transform and opacity", () => {
  const kf = [...pcss.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)];
  assert.ok(kf.length >= 2, "open and drain keyframes exist");
  for (const m of kf) {
    let depth = 1, j = m.index + m[0].length; while (j < pcss.length && depth) { if (pcss[j] === "{") depth++; else if (pcss[j] === "}") depth--; j++; }
    for (const d of pcss.slice(m.index + m[0].length, j - 1).matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:/g)) assert.ok(["transform", "opacity"].includes(d[1]), `@keyframes ${m[1]} sets ${d[1]}`);
  }
  for (const r of PR) for (const [k, v] of decls(r.body)) {
    if (/^(transition|transition-property)$/.test(k)) for (const p of props(v)) assert.ok(["none", "0s", "transform", "opacity"].includes(p) || (/body\.lite/.test(r.sel) && /^(color|background-color)$/.test(p)), `${r.sel} ${k}: ${v}`);
    if (/^(transition|animation|will-change)/.test(k)) assert.doesNotMatch(v, /backdrop-filter|\bfilter\b|box-shadow|\bwidth\b|\bheight\b/, `${r.sel} ${k}`);
  }
});
test("pause css has no transition: all", () => { assert.doesNotMatch(pcss, /transition\s*:[^;}]*\ball\b/); assert.doesNotMatch(pcss, /transition-property\s*:\s*all/); });
test("pause css has exactly one backdrop-filter rule outside the fallbacks", () => {
  const blur = PR.filter(r => decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && v.replace(/\s*!important/, "") !== "none"));
  const outside = blur.filter(r => !r.at.some(a => /@supports not|prefers-reduced-transparency/.test(a)) && !/body\.lite/.test(r.sel));
  assert.equal(outside.length, 1, outside.map(r => r.sel).join(" | "));
  assert.match(outside[0].sel, /\.pdeck/, "the deck is the one blurred panel");
});
test("every animation of the pause css sits in the reduced-motion gate; the reduce block makes the drain bar static and drops the open animation", () => {
  for (const r of PR) if (/animation(-name)?\s*:/.test(r.body) && !/animation(-name)?\s*:\s*none/.test(r.body)) assert.ok(r.at.some(a => /prefers-reduced-motion:\s*no-preference/.test(a)), `${r.sel} animates outside the gate`);
  const reduce = PR.filter(r => r.at.some(a => /prefers-reduced-motion:\s*reduce/.test(a)));
  assert.ok(reduce.some(r => /\.arm::after|\.armed::after/.test(r.sel) && /scaleX\(1\)/.test(r.body)), "static full drain bar");
  assert.ok(reduce.some(r => /pdeck|#ps/.test(r.sel) && /animation\s*:\s*none/.test(r.body)), "no open animation");
  assert.ok(reduce.some(r => /\.arm|\.armed/.test(r.sel) && /content\s*:/.test(r.body)), "the armed label states the 3 s window as text");
});
test("body.lite, reduced transparency, @supports not and phones set the pause deck's backdrop-filter to none", () => {
  const none = PR.filter(r => /\.pdeck/.test(r.sel) && decls(r.body).some(([k, v]) => /backdrop-filter/.test(k) && v.replace(/\s*!important/, "") === "none"));
  assert.ok(none.some(r => /body\.lite/.test(r.sel)), "body.lite");
  assert.ok(none.some(r => r.at.some(a => /prefers-reduced-transparency/.test(a))), "reduced transparency");
  assert.ok(none.some(r => r.at.some(a => /@supports not/.test(a))), "@supports not");
  assert.ok(none.some(r => /mobile-ui/.test(r.sel)), "phones");
});
test("the pause open animation is 180 ms (120 ms on .kb), animates the deck not #ps, and the focus ring is never removed", () => {
  assert.match(pcss, /pdeck-in[^;}]*180ms|180ms[^;}]*pdeck-in/);
  assert.match(pcss, /\.kb[^{]*\{[^}]*120ms/);
  for (const r of PR) if (!/:focus-visible/.test(r.sel)) assert.doesNotMatch(r.body, /outline\s*:\s*(none|0)\b/, r.sel);
  assert.ok(PR.some(r => /:focus-visible/.test(r.sel) && /outline:\s*2px solid #FF7A1A/i.test(r.body) && /outline-offset:\s*3px/.test(r.body)), "ring 2px #FF7A1A offset 3");
});
