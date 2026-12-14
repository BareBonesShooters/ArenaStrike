"use strict";
// tools/build-site.mjs: what the deploy publishes. It must do exactly what the old inline cp and sed in the workflow did, plus write
// precache.json (what sw.js downloads for offline play) and stamp sw.js with the build, so every deploy is a new service worker.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process"), { pathToFileURL } = require("node:url"), vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const mod = () => import(pathToFileURL(path.join(ROOT, "tools", "build-site.mjs")).href);
const { dataSrcScripts, linkHrefs, missingPreloads, orphanPreloads } = require(path.join(ROOT, "tools", "lib", "preload-links.cjs"));

const SHA = "0123456789abcdef0123456789abcdef01234567"; // a full commit id; the css/js stamp is its first 7 characters, as in the workflow (${GITHUB_SHA::7})
const STAMP = SHA.slice(0, 7);
const mk = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
  const f = path.join(dir, d.name);
  return d.isDirectory() ? walk(f, base) : [path.relative(base, f).split(path.sep).join("/")];
}).sort();
const shipped = rel => (fs.statSync(path.join(ROOT, rel)).isDirectory() ? walk(path.join(ROOT, rel), ROOT) : [rel]).filter(f => !f.split("/").some(p => p.startsWith(".")));

// one real build of this repo, shared by the tests that look at the real site
const real = { out: null, result: null };
test.before(async () => {
  real.out = mk("site-real-");
  real.result = (await mod()).buildSite({ src: ROOT, out: real.out, sha: SHA });
});
// the same build with minify on (built on first use, so a broken minifier fails its own tests and not every test in this file)
const realMin = { out: null, result: null };
async function minified() {
  if (!realMin.result) { realMin.out = mk("site-min-"); realMin.result = (await mod()).buildSite({ src: ROOT, out: realMin.out, sha: SHA, minify: true }); }
  return realMin;
}
test.after(() => { if (real.out) rm(real.out); if (realMin.out) rm(realMin.out); });

// a tiny source tree for the tests that need a broken site
function fixture(over = {}) {
  const src = mk("site-src-");
  const files = {
    "site.config.json": JSON.stringify({ base: "/ArenaStrike/", include: ["index.html", "sw.js", "js", "vendor"] }),
    "index.html": '<!DOCTYPE html><html><head><link rel="preload" as="script" href="js/a.js"><script type="importmap">{"imports":{"three":"./vendor/t.js"}}</script></head><body><script type="text/x-deferred" data-src="js/a.js"></script><script type="module" src="js/b.js"></script></body></html>',
    "sw.js": 'const VERSION = "dev"; // @build-version\n',
    "js/a.js": "var a=1;", "js/b.js": "export default 1;", "vendor/t.js": "export default 2;",
    ...over,
  };
  for (const [f, body] of Object.entries(files)) {
    if (body === null) continue;
    fs.mkdirSync(path.dirname(path.join(src, f)), { recursive: true });
    fs.writeFileSync(path.join(src, f), body);
  }
  return src;
}

test("precache.json lists every css, js, vendor, icons and assets file plus connect.html and site.webmanifest, never index.html or itself", () => {
  const { out, result } = real;
  const list = JSON.parse(fs.readFileSync(path.join(out, "precache.json"), "utf8"));
  assert.equal(list.version, SHA, "the version is the sha it was built from");
  assert.equal(result.version, SHA);
  const want = [...["css", "js", "vendor", "icons", "assets"].flatMap(shipped), "connect.html", "site.webmanifest"].sort();
  assert.deepEqual([...list.urls].sort(), want);
  for (const u of list.urls) { assert.ok(!u.startsWith("/") && !/^[a-z]+:/.test(u), "relative URL: " + u); assert.ok(fs.existsSync(path.join(out, u)), "shipped: " + u); }
  assert.ok(!list.urls.includes("index.html") && !list.urls.includes("precache.json"));
  for (const u of ["js/supabase-config.js", "js/vendor/supabase-2.118.0.js", "css/fonts/outfit-latin.woff2", "vendor/three-0.187.0/three.module.js", "icons/icon-512.png", "assets/maps/lv-hollow.webp", "js/00b-boot.js"]) assert.ok(list.urls.includes(u), u + " is precached");
  assert.ok(result.files.includes("precache.json") && result.files.includes("index.html") && result.files.includes("sw.js"), "files lists everything written");
  assert.deepEqual([...result.files].sort(), walk(out), "files is exactly what is in the output folder");
});

test("every local css and js URL in the built index.html carries ?v=<first 7 of the sha>", () => {
  const html = fs.readFileSync(path.join(real.out, "index.html"), "utf8");
  const local = [...html.matchAll(/\b(href|src)="((?:css|js)\/[^"]+\.(?:css|js)(?:\?[^"]*)?)"/g)].map(m => m[2]);
  assert.ok(local.length > 60, "found the page's local css/js URLs: " + local.length);
  assert.deepEqual(local.filter(u => !u.endsWith("?v=" + STAMP)), [], "URLs without the stamp");
  assert.ok(dataSrcScripts(html).every(u => u.endsWith("?v=" + STAMP)), "the data-src URLs are stamped too (the old sed matched inside data-src)");
});

test("the output is what the old workflow produced: the same cp, then the same sed on index.html", () => {
  const old = mk("site-old-");
  try {
    const sh = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
    // the steps of the old "Copy game files" step, verbatim
    sh("cp", ["index.html", "connect.html", "site.webmanifest", "arena-logo.svg", "preview-image.png", "sw.js", old]);
    sh("cp", ["-r", "css", "js", "icons", "assets", "vendor", old]);
    const expr = `s#(href|src)="((css|js)/[^"?]+\\.(css|js))"#\\1="\\2?v=${STAMP}"#g`;
    const sed = spawnSync("sed", ["-E", expr, path.join(old, "index.html")], { encoding: "utf8", maxBuffer: 64 << 20 });
    assert.equal(sed.status, 0, sed.stderr);
    // Task 7: the build also fills in {{SITE_URL}} and {{ISSUES_URL}} (page metadata and links). The expectation is the old sed result with those two substitutions applied to it,
    // so everything else about index.html and connect.html is still held to the old cp and sed byte for byte.
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
    const fill = s => s.replaceAll("{{SITE_URL}}", cfg.url).replaceAll("{{ISSUES_URL}}", cfg.issuesUrl);
    assert.ok(sed.stdout.includes("{{SITE_URL}}"), "the source index.html uses the placeholder");
    const dot = f => f.split("/").some(p => p.startsWith(".")); // a stray .DS_Store on a laptop is not shipped
    const oldFiles = walk(old).filter(f => !dot(f)), newFiles = walk(real.out).filter(f => f !== "precache.json");
    assert.deepEqual(newFiles, oldFiles, "the same set of files (publicPages is false, so about, privacy and contact are not shipped)");
    for (const f of oldFiles) {
      if (f === "index.html") { assert.equal(fs.readFileSync(path.join(real.out, f), "utf8"), fill(sed.stdout), "index.html equals the old sed output, then the placeholder substitutions"); continue; }
      if (f === "connect.html") { assert.equal(fs.readFileSync(path.join(real.out, f), "utf8"), fill(fs.readFileSync(path.join(old, f), "utf8")), "connect.html equals the old copy, then the placeholder substitutions"); continue; }
      if (f === "sw.js") continue; // stamped on purpose, checked in its own test
      assert.ok(fs.readFileSync(path.join(old, f)).equals(fs.readFileSync(path.join(real.out, f))), f + " is a byte for byte copy");
    }
  } finally { rm(old); }
});

test("each preload URL equals its data-src URL after stamping (the Task 3 rule, on the real build output)", () => {
  const html = fs.readFileSync(path.join(real.out, "index.html"), "utf8");
  assert.ok(dataSrcScripts(html).length > 20);
  assert.deepEqual(missingPreloads(html), []);
  assert.deepEqual(orphanPreloads(html), []);
  const boot = html.match(/<script\b[^>]*type="module"[^>]*src="([^"]*00b-boot\.js[^"]*)"/)[1];
  assert.ok(linkHrefs(html, "modulepreload").includes(boot), "the modulepreload for js/00b-boot.js equals the stamped script URL " + boot);
});

test("buildSite refuses a site whose preload URL differs from the data-src URL it is meant to serve", async () => {
  const { buildSite } = await mod();
  const good = fixture(), out = mk("site-out-");
  try {
    const r = buildSite({ src: good, out, sha: SHA });
    const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
    assert.deepEqual(linkHrefs(html, "preload"), ["js/a.js?v=" + STAMP]);
    assert.deepEqual(dataSrcScripts(html), ["js/a.js?v=" + STAMP]);
    assert.equal(r.version, SHA);
  } finally { rm(good); rm(out); }
  for (const [name, html, re] of [
    ["a preload with no matching data-src", '<link rel="preload" as="script" href="js/other.js"><script type="text/x-deferred" data-src="js/a.js"></script>', /preload/i],
    ["a data-src with no preload", '<script type="text/x-deferred" data-src="js/a.js"></script>', /preload/i],
    ["a preload whose URL is not stamped like its script", '<link rel="preload" as="script" href="js/a.js?v=old"><script type="text/x-deferred" data-src="js/a.js"></script>', /preload/i],
  ]) {
    const src = fixture({ "index.html": html }), o = mk("site-out-");
    try { assert.throws(() => buildSite({ src, out: o, sha: SHA }), re, name); } finally { rm(src); rm(o); }
  }
});

test("buildSite refuses a page that names a file it does not ship, or an import map target that is missing", async () => {
  const { buildSite } = await mod();
  const cases = [
    ["a script that is not there", { "index.html": '<link rel="preload" as="script" href="js/gone.js"><script type="text/x-deferred" data-src="js/gone.js"></script>' }, /js\/gone\.js/],
    ["an import map target that is not there", { "vendor/t.js": null, "vendor/other.js": "x" }, /vendor\/t\.js/],
    ["no stamped URL at all", { "index.html": "<html><body>hello</body></html>" }, /stamp/i],
  ];
  for (const [name, over, re] of cases) {
    const src = fixture(over), o = mk("site-out-");
    try { assert.throws(() => buildSite({ src, out: o, sha: SHA }), re, name); } finally { rm(src); rm(o); }
  }
});

test("sw.js is stamped with the build, and nothing else in it changes", async () => {
  const src = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), out = fs.readFileSync(path.join(real.out, "sw.js"), "utf8");
  assert.match(out, new RegExp('const VERSION = "' + SHA + '"; // @build-version'));
  assert.equal(out.replace(SHA, "dev"), src, "only the version differs from the source");
  const { buildSite } = await mod();
  const bad = fixture({ "sw.js": "// no marker here\n" }), o = mk("site-out-");
  try { assert.throws(() => buildSite({ src: bad, out: o, sha: SHA }), /@build-version/); } finally { rm(bad); rm(o); }
});

test("two builds from the same source with different shas differ in sw.js, in precache.json and in the stamps", async () => {
  const { buildSite } = await mod();
  const src = fixture(), a = mk("site-a-"), b = mk("site-b-");
  try {
    buildSite({ src, out: a, sha: "aaaaaaa1111" }); buildSite({ src, out: b, sha: "bbbbbbb2222" });
    for (const f of ["sw.js", "precache.json", "index.html"]) assert.notEqual(fs.readFileSync(path.join(a, f), "utf8"), fs.readFileSync(path.join(b, f), "utf8"), f);
    assert.equal(JSON.parse(fs.readFileSync(path.join(a, "precache.json"), "utf8")).version, "aaaaaaa1111");
  } finally { rm(src); rm(a); rm(b); }
});

test("an output folder that would swallow the source is refused, and a sha is required", async () => {
  const { buildSite } = await mod();
  const src = fixture(), o = mk("site-out-");
  try {
    assert.throws(() => buildSite({ src, out: src, sha: SHA }), /output/i);
    assert.throws(() => buildSite({ src, out: path.dirname(src), sha: SHA }), /output/i);
    assert.throws(() => buildSite({ src, out: path.join(src, "js"), sha: SHA }), /output/i);
    assert.throws(() => buildSite({ src, out: o }), /sha/i);
    assert.ok(fs.existsSync(path.join(src, "index.html")), "the source is untouched");
  } finally { rm(src); rm(o); }
});

// ---- deploy-time minification (Task 5) ----
// the function, class, const, let and var names a source file declares at its top level: a declaration at the start of a line that is not inside any
// braces, brackets or parentheses. The scanner skips comments, strings, template literals and regex literals so their contents never count.
function topLevelNames(code) {
  const out = [], n = code.length;
  const declRe = /^(?:(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|class\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*))/;
  const kw = /(?:^|[^\w$])(?:return|typeof|case|of|in|void|delete|throw|else|do|yield|await|new)$/;
  let i = 0, depth = 0, bol = true, prev = "";
  const quote = (j, q) => { for (j++; j < n && code[j] !== q; j++) if (code[j] === "\\") j++; return j + 1; };
  const balanced = j => { // j is just after "${": the index after its matching "}"
    for (let d = 1; j < n; ) {
      const c = code[j];
      if (c === "{") { d++; j++; } else if (c === "}") { if (!--d) return j + 1; j++; }
      else if (c === '"' || c === "'") j = quote(j, c); else if (c === "`") j = template(j); else j++;
    }
    return j;
  };
  const template = j => { for (j++; j < n && code[j] !== "`"; ) { if (code[j] === "\\") j += 2; else if (code[j] === "$" && code[j + 1] === "{") j = balanced(j + 2); else j++; } return j + 1; };
  const regex = j => { for (j++, inClass = false; j < n && (inClass || code[j] !== "/"); j++) { if (code[j] === "\\") j++; else if (code[j] === "[") inClass = true; else if (code[j] === "]") inClass = false; } j++; while (/[a-z]/i.test(code[j] || "")) j++; return j; };
  let inClass = false;
  while (i < n) {
    if (bol) { bol = false; if (depth === 0) { const m = declRe.exec(code.slice(i, i + 200)); if (m) out.push({ kind: m[1] ? "function" : m[2] ? "class" : "var", name: m[1] || m[2] || m[3] }); } }
    const c = code[i];
    if (c === "\n") { bol = true; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && code[i + 1] === "/") { while (i < n && code[i] !== "\n") i++; continue; }
    if (c === "/" && code[i + 1] === "*") { const e = code.indexOf("*/", i + 2); const end = e < 0 ? n : e + 2; if (/\n/.test(code.slice(i, end))) bol = false; i = end; continue; }
    if (c === '"' || c === "'") { i = quote(i, c); prev = "a"; continue; }
    if (c === "`") { i = template(i); prev = "a"; continue; }
    if (c === "/") { if (prev === "" || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || kw.test(code.slice(Math.max(0, i - 12), i).trimEnd())) { i = regex(i); prev = "a"; } else { prev = c; i++; } continue; }
    if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth--;
    prev = c; i++;
  }
  return out;
}
const topJs = base => fs.readdirSync(path.join(base, "js"), { withFileTypes: true }).filter(d => d.isFile() && d.name.endsWith(".js")).map(d => "js/" + d.name).sort();
const cssFiles = base => walk(path.join(base, "css")).filter(f => f.endsWith(".css")).map(f => "css/" + f);
const count = (code, re) => (code.match(re) || []).length;

test("minified js: every top-level js file still compiles, is smaller than its source, and keeps its top-level names", async () => {
  const { out } = await minified();
  const files = topJs(ROOT);
  assert.ok(files.length > 40, "found the game's scripts: " + files.length);
  assert.deepEqual(topJs(out), files, "the same top-level scripts are written");
  const modules = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8"), min = fs.readFileSync(path.join(out, f), "utf8");
    assert.ok(min.length < src.length, `${f} got smaller (${src.length} -> ${min.length})`);
    let isScript = true;
    try { new vm.Script(src); } catch (e) { isScript = false; }
    if (isScript) assert.doesNotThrow(() => new vm.Script(min, { filename: f }), `${f} compiles as a script`);
    else {
      modules.push(f); // an ES module (import/export): vm.Script cannot read it, so let node check it as one
      const tmp = mk("site-mod-"), mjs = path.join(tmp, "m.mjs");
      try { fs.writeFileSync(mjs, min); const r = spawnSync(process.execPath, ["--check", mjs], { encoding: "utf8" }); assert.equal(r.status, 0, `${f} compiles as a module: ${r.stderr}`); } finally { rm(tmp); }
    }
    for (const { kind, name } of topLevelNames(src)) {
      const re = kind === "function" ? new RegExp("function\\s*\\*?\\s*" + name.replace(/\$/g, "\\$") + "\\b") : kind === "class" ? new RegExp("class\\s+" + name.replace(/\$/g, "\\$") + "\\b") : new RegExp("(?<![\\w$])" + name.replace(/\$/g, "\\$") + "(?![\\w$])");
      assert.match(min, re, `${f}: top-level ${kind} ${name} is still there`);
    }
  }
  assert.deepEqual(modules, ["js/00b-boot.js"], "the only ES module among the scripts is the boot script");
});

test("minified css: smaller than its source and every backdrop-filter declaration (prefixed or not) is kept", async () => {
  const { out } = await minified();
  const files = cssFiles(ROOT);
  assert.ok(files.length >= 8, "found the css files: " + files.length);
  assert.deepEqual(cssFiles(out), files);
  let sawBackdrop = 0;
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8"), min = fs.readFileSync(path.join(out, f), "utf8");
    if (src.trim()) assert.ok(min.length < src.length, `${f} got smaller (${src.length} -> ${min.length})`);
    for (const [label, re] of [["-webkit-backdrop-filter", /-webkit-backdrop-filter\s*:/g], ["backdrop-filter", /(?<![-\w])backdrop-filter\s*:/g]]) {
      const a = count(src, re), b = count(min, re);
      sawBackdrop += a;
      assert.ok(b >= a, `${f}: ${label} declarations ${a} -> ${b}`);
    }
  }
  assert.ok(sawBackdrop > 20, "the source really has backdrop-filter declarations to protect: " + sawBackdrop);
});

test("minify changes bytes only: same files list, same precache.json, same stamps and preload links", async () => {
  const { out, result } = await minified();
  assert.deepEqual(result.files, real.result.files, "the same files are written");
  assert.deepEqual(walk(out), walk(real.out));
  assert.equal(result.version, SHA);
  const a = JSON.parse(fs.readFileSync(path.join(real.out, "precache.json"), "utf8")), b = JSON.parse(fs.readFileSync(path.join(out, "precache.json"), "utf8"));
  assert.deepEqual(b, a, "precache.json is identical, names and version");
  const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
  assert.deepEqual(missingPreloads(html), []);
  assert.deepEqual(orphanPreloads(html), []);
  assert.ok(dataSrcScripts(html).every(u => u.endsWith("?v=" + STAMP)), "data-src URLs are stamped");
  const boot = html.match(/<script\b[^>]*type="module"[^>]*src="([^"]*00b-boot\.js[^"]*)"/)[1];
  assert.ok(linkHrefs(html, "modulepreload").includes(boot));
});

test("the boot watchdog's marker for the last game script survives minify: js/11-main-loop.js still declares a top-level function loop, and the watchdog tests for it", async () => {
  const { out } = await minified();
  const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
  assert.match(html, /typeof loop==="function"/, "the inline watchdog tests the global loop");
  const main = fs.readFileSync(path.join(out, "js", "11-main-loop.js"), "utf8");
  assert.match(main, /(^|[;}\n])function loop\(/, "esbuild does not rename or drop a top-level function in a classic script");
});

test("minify touches only js/*.js and css/**/*.css: vendor, sw.js, index.html, json, images and fonts are byte for byte what the plain build wrote", async () => {
  const { out } = await minified();
  const minifiable = f => (/^js\/[^/]+\.js$/.test(f)) || /^css\/.+\.css$/.test(f);
  const rest = walk(real.out).filter(f => !minifiable(f));
  assert.ok(rest.length > 40, "files left alone: " + rest.length);
  for (const f of ["sw.js", "index.html", "precache.json", "js/vendor/supabase-2.118.0.js", "vendor/three-0.187.0/three.module.js", "icons/icon-512.png", "css/fonts/outfit-latin.woff2", "js/battle-levels.json"]) assert.ok(rest.includes(f), f + " is among the untouched files");
  for (const f of rest) assert.ok(fs.readFileSync(path.join(out, f)).equals(fs.readFileSync(path.join(real.out, f))), f + " is identical to the plain build");
  assert.match(fs.readFileSync(path.join(out, "sw.js"), "utf8"), new RegExp('const VERSION = "' + SHA + '"; // @build-version'), "sw.js carries the same stamp");
});

test("minify only on request: a plain build leaves js and css byte for byte, and never loads esbuild", () => {
  for (const f of [...topJs(ROOT), ...cssFiles(ROOT)]) assert.ok(fs.readFileSync(path.join(real.out, f)).equals(fs.readFileSync(path.join(ROOT, f))), f + " is a plain copy");
  const src = fixture(), o = mk("site-out-");
  try {
    const script = `const { buildSite } = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, "tools", "build-site.mjs")).href)});
      buildSite({ src: ${JSON.stringify(src)}, out: ${JSON.stringify(o)}, sha: ${JSON.stringify(SHA)} });
      const { default: Module } = await import("node:module");
      console.log(JSON.stringify(Object.keys(Module._cache).filter(k => /[\\/]esbuild[\\/]/.test(k))));`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", cwd: ROOT });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), "[]", "esbuild was not loaded by a plain build");
  } finally { rm(src); rm(o); }
});

test("minify on a small site shrinks js and css, keeps vendor and sw.js as they are, and uses a target old browsers can run", async () => {
  const { buildSite } = await mod();
  const big = "// a comment that minifying removes\nfunction keepMe( a , b ) {\n  const sum = a + b;\n  return sum;\n}\nlet total = 0 ;\n";
  const src = fixture({ "js/a.js": big, "js/vendor/v.js": big, "css/s.css": "/* c */\n.a  {\n  color : red ;\n  -webkit-backdrop-filter : blur( 4px );\n  backdrop-filter : blur( 4px );\n}\n",
    "js/n.js": "const o = { a: { b: 1 } };\nvar v = o?.a?.b ?? 2;\nlet w = null; w ??= 3; w ||= 4;\n" });
  const cfg = JSON.parse(fs.readFileSync(path.join(src, "site.config.json"), "utf8")); cfg.include.push("css"); fs.writeFileSync(path.join(src, "site.config.json"), JSON.stringify(cfg));
  const plain = mk("site-out-"), min = mk("site-out-");
  try {
    buildSite({ src, out: plain, sha: SHA }); const r = buildSite({ src, out: min, sha: SHA, minify: true });
    assert.deepEqual(r.files, walk(min));
    assert.deepEqual(walk(min), walk(plain));
    const js = fs.readFileSync(path.join(min, "js/a.js"), "utf8");
    assert.ok(js.length < big.length && !js.includes("comment") && js.includes("function keepMe(") && js.includes("let total"), "whitespace and comments go, top-level names stay: " + js);
    assert.ok(fs.readFileSync(path.join(min, "js/vendor/v.js"), "utf8") === big, "js/vendor is not touched");
    assert.ok(fs.readFileSync(path.join(min, "vendor/t.js")).equals(fs.readFileSync(path.join(plain, "vendor/t.js"))));
    const css = fs.readFileSync(path.join(min, "css/s.css"), "utf8");
    assert.match(css, /-webkit-backdrop-filter:/); assert.match(css, /(?<!-)backdrop-filter:/);
    // the target is chrome80/safari15/firefox78, so newer syntax is lowered: no optional chaining or logical assignment (|| and ?? with =) survives
    const n = fs.readFileSync(path.join(min, "js/n.js"), "utf8");
    assert.doesNotMatch(n, /\?\.|\?\?=|\|\|=/, "newer syntax is lowered for the old-browser target: " + n);
    new vm.Script(n);
  } finally { rm(src); rm(plain); rm(min); }
});

test("minify fails the build, naming the file, when esbuild cannot handle a script or stylesheet, and leaves no output behind", async () => {
  const { buildSite } = await mod();
  for (const [name, over, re] of [
    ["a script with a syntax error", { "js/bad.js": "function ( {" }, /js\/bad\.js/],
    ["a stylesheet esbuild cannot parse", { "css/bad.css": ".a { color: red", "site.config.json": JSON.stringify({ base: "/ArenaStrike/", include: ["index.html", "sw.js", "js", "vendor", "css"] }) }, /css\/bad\.css/],
    ["syntax the target cannot run and esbuild cannot lower", { "js/tla.js": "await Promise.resolve(1);\nexport {};\n" }, /js\/tla\.js/],
  ]) {
    const src = fixture(over), o = mk("site-out-");
    try {
      assert.throws(() => buildSite({ src, out: o, sha: SHA, minify: true }), re, name);
      assert.ok(!fs.existsSync(path.join(o, "precache.json")) && !fs.existsSync(path.join(o, "js")), name + ": nothing half minified is left in the output folder");
      assert.doesNotThrow(() => buildSite({ src, out: o, sha: SHA }), name + ": the same source still builds unminified");
    } finally { rm(src); rm(o); }
  }
});

test("the command line --minify builds a minified site, and exits non-zero naming the file when minifying fails", () => {
  const src = fixture({ "js/a.js": "// c\nvar a = 1 ;\n" }), out = mk("site-out-"), bad = fixture({ "js/oops.js": "var = ;" });
  try {
    const run = (s, extra) => spawnSync(process.execPath, [path.join(ROOT, "tools", "build-site.mjs"), "--src", s, "--out", out, "--sha", SHA, ...extra], { encoding: "utf8" });
    const ok = run(src, ["--minify"]);
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(ok.stdout.trim().split("\n").length, 1);
    assert.match(ok.stdout, /minif/i);
    assert.doesNotMatch(fs.readFileSync(path.join(out, "js/a.js"), "utf8"), /\/\/ c|a = 1/);
    const fail = run(bad, ["--minify"]);
    assert.notEqual(fail.status, 0);
    assert.match(fail.stderr, /js\/oops\.js/);
    assert.equal(run(bad, []).status, 0, "without --minify the same source builds");
  } finally { rm(src); rm(out); rm(bad); }
});

test("the command line builds a site and prints one summary line; a missing --sha is an error", () => {
  const src = fixture(), out = mk("site-out-");
  try {
    const ok = spawnSync(process.execPath, [path.join(ROOT, "tools", "build-site.mjs"), "--src", src, "--out", out, "--sha", SHA], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(ok.stdout.trim().split("\n").length, 1);
    assert.match(ok.stdout, /build-site: .*0123456789abcdef/);
    assert.ok(fs.existsSync(path.join(out, "precache.json")));
    const bad = spawnSync(process.execPath, [path.join(ROOT, "tools", "build-site.mjs"), "--src", src, "--out", out], { encoding: "utf8" });
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /--sha/);
  } finally { rm(src); rm(out); }
});

test("the deploy workflow builds with tools/build-site.mjs and no longer copies or stamps by hand", () => {
  const wf = fs.readFileSync(path.join(ROOT, ".github", "workflows", "deploy-pages.yml"), "utf8");
  assert.match(wf, /node tools\/build-site\.mjs --out _site --sha (?:"?\$GITHUB_SHA"?|\$\{\{ github\.sha \}\})/);
  assert.doesNotMatch(wf, /\bsed -i\b|\bcp -r\b/);
  assert.match(wf, /actions\/upload-pages-artifact/);
  assert.ok(fs.existsSync(path.join(ROOT, "site.config.json")));
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
  assert.equal(cfg.base, "/ArenaStrike/");
  assert.deepEqual(Object.keys(cfg).sort(), ["base", "include", "issuesUrl", "publicPages", "url"], "the config stays small");
});
