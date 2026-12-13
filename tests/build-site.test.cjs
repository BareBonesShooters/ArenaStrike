"use strict";
// tools/build-site.mjs: what the deploy publishes. It must do exactly what the old inline cp and sed in the workflow did, plus write
// precache.json (what sw.js downloads for offline play) and stamp sw.js with the build, so every deploy is a new service worker.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process"), { pathToFileURL } = require("node:url");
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
test.after(() => { if (real.out) rm(real.out); });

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

test("precache.json lists every css, js, vendor and icons file plus connect.html and site.webmanifest, never index.html or itself", () => {
  const { out, result } = real;
  const list = JSON.parse(fs.readFileSync(path.join(out, "precache.json"), "utf8"));
  assert.equal(list.version, SHA, "the version is the sha it was built from");
  assert.equal(result.version, SHA);
  const want = [...["css", "js", "vendor", "icons"].flatMap(shipped), "connect.html", "site.webmanifest"].sort();
  assert.deepEqual([...list.urls].sort(), want);
  for (const u of list.urls) { assert.ok(!u.startsWith("/") && !/^[a-z]+:/.test(u), "relative URL: " + u); assert.ok(fs.existsSync(path.join(out, u)), "shipped: " + u); }
  assert.ok(!list.urls.includes("index.html") && !list.urls.includes("precache.json"));
  for (const u of ["js/supabase-config.js", "js/vendor/supabase-2.118.0.js", "css/fonts/outfit-latin.woff2", "vendor/three-0.187.0/three.module.js", "icons/icon-512.png", "js/00b-boot.js"]) assert.ok(list.urls.includes(u), u + " is precached");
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
    sh("cp", ["-r", "css", "js", "icons", "vendor", old]);
    const expr = `s#(href|src)="((css|js)/[^"?]+\\.(css|js))"#\\1="\\2?v=${STAMP}"#g`;
    const sed = spawnSync("sed", ["-E", expr, path.join(old, "index.html")], { encoding: "utf8", maxBuffer: 64 << 20 });
    assert.equal(sed.status, 0, sed.stderr);
    const dot = f => f.split("/").some(p => p.startsWith(".")); // a stray .DS_Store on a laptop is not shipped
    const oldFiles = walk(old).filter(f => !dot(f)), newFiles = walk(real.out).filter(f => f !== "precache.json");
    assert.deepEqual(newFiles, oldFiles, "the same set of files");
    for (const f of oldFiles) {
      if (f === "index.html") { assert.equal(fs.readFileSync(path.join(real.out, f), "utf8"), sed.stdout, "index.html equals the old sed output"); continue; }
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

test("minify is not available yet, and an output folder that would swallow the source is refused", async () => {
  const { buildSite } = await mod();
  const src = fixture(), o = mk("site-out-");
  try {
    assert.throws(() => buildSite({ src, out: o, sha: SHA, minify: true }), /not implemented/);
    assert.throws(() => buildSite({ src, out: src, sha: SHA }), /output/i);
    assert.throws(() => buildSite({ src, out: path.dirname(src), sha: SHA }), /output/i);
    assert.throws(() => buildSite({ src, out: path.join(src, "js"), sha: SHA }), /output/i);
    assert.throws(() => buildSite({ src, out: o }), /sha/i);
    assert.ok(fs.existsSync(path.join(src, "index.html")), "the source is untouched");
  } finally { rm(src); rm(o); }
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
  assert.match(wf, /node tools\/build-site\.mjs --out _site --sha "?\$GITHUB_SHA"?/);
  assert.doesNotMatch(wf, /\bsed -i\b|\bcp -r\b/);
  assert.match(wf, /actions\/upload-pages-artifact/);
  assert.ok(fs.existsSync(path.join(ROOT, "site.config.json")));
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
  assert.equal(cfg.base, "/ArenaStrike/");
  assert.deepEqual(Object.keys(cfg).sort(), ["base", "include"], "the config stays small");
});
