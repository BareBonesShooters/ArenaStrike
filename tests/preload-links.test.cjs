"use strict";
// Every script that js/00b-boot.js injects (the data-src tags in index.html) needs a <link rel="preload" as="script"> with the same URL,
// and the Three.js modules that boot imports need modulepreload links. The rule itself lives in tools/lib/preload-links.cjs (shared with npm run check).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { spawnSync } = require("node:child_process");
const ROOT = path.join(__dirname, "..");
const { dataSrcScripts, linkHrefs, missingPreloads, orphanPreloads, preloadProblems } = require(path.join(ROOT, "tools", "lib", "preload-links.cjs"));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

test("index.html has a preload link for every data-src script, and none for a script that is not loaded", () => {
  assert.ok(dataSrcScripts(html).length > 20, "the page defers its game scripts");
  assert.deepEqual(missingPreloads(html), []);
  assert.deepEqual(orphanPreloads(html), []);
});

test("deleting one preload link is reported (this is what makes npm run check fail)", () => {
  const target = dataSrcScripts(html)[3];
  const link = new RegExp("<link\\b[^>]*rel=\"preload\"[^>]*href=\"" + target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"[^>]*>\\s*", "g");
  const cut = html.replace(link, "");
  assert.notEqual(cut, html, "the link for " + target + " was found and removed");
  assert.deepEqual(missingPreloads(cut), [target]);
  assert.match(preloadProblems(cut)[0], new RegExp(target.replace(/[.]/g, "\\.") + " is loaded through data-src but has no <link rel=\"preload\""));
});

test("a preload link for a script that nothing loads is reported", () => {
  const extra = html.replace("</head>", '<link rel="preload" as="script" href="js/gone.js"></head>');
  assert.deepEqual(orphanPreloads(extra), ["js/gone.js"]);
});

test("link attribute order does not matter, and other link kinds are not mistaken for script preloads", () => {
  const page = '<link as="script" href="js/a.js" rel="preload"><link rel="preload" href="css/f.ttf" as="font"><script type="text/x-deferred" data-src="js/a.js"></script><script type="text/x-deferred" data-src="js/b.js"></script>';
  assert.deepEqual(missingPreloads(page), ["js/b.js"]);
  assert.deepEqual(orphanPreloads(page), []);
});

test("check.mjs applies the shared preload rule and reports its problems", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools", "check.mjs"), "utf8");
  assert.match(src, /preload-links\.cjs/, "check.mjs uses the shared rule");
  assert.match(src, /preloadProblems\(html\)/, "check.mjs reports its problems");
});

// the deploy workflow stamps every css/js URL in index.html with ?v=<sha> (its sed also matches inside data-src="..."). A preload only helps when
// its URL is byte-for-byte the URL the injected script asks for, so both must come out of the stamp identical.
test("after the deploy workflow's stamping, each preload URL equals its data-src URL", () => {
  const wf = fs.readFileSync(path.join(ROOT, ".github", "workflows", "deploy-pages.yml"), "utf8");
  const m = wf.match(/sed -i -E "((?:[^"\\]|\\.)*)" _site\/index\.html/);
  if (!m) return; // the stamp moved into tools/build-site.mjs (Task 4), which carries its own test
  const expr = m[1].replace(/\\"/g, '"').replace("${V}", "abc1234"); // what the shell hands to sed
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "stamp-"));
  try {
    const f = path.join(tmp, "index.html");
    fs.writeFileSync(f, html);
    const r = spawnSync("sed", ["-E", expr, f], { encoding: "utf8", maxBuffer: 64 << 20 });
    assert.equal(r.status, 0, r.stderr);
    const stamped = r.stdout;
    const scripts = dataSrcScripts(stamped);
    assert.ok(scripts.every(s => /\?v=abc1234$/.test(s)), "every data-src URL is stamped");
    assert.deepEqual(missingPreloads(stamped), [], "every stamped preload URL equals its stamped data-src URL");
    assert.deepEqual(orphanPreloads(stamped), []);
    // the module preloads for boot and the vendored Three.js stay unstamped (vendor/ is not css or js), and boot's own link is stamped like its script tag
    const boot = stamped.match(/<script\b[^>]*type="module"[^>]*src="([^"]*00b-boot\.js[^"]*)"/)[1];
    assert.ok(linkHrefs(stamped, "modulepreload").includes(boot), "the modulepreload for js/00b-boot.js equals the stamped script URL " + boot);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// modulepreload: boot imports Three.js and its post-processing add-ons through the import map; each file in that graph gets a link so they download in parallel
// instead of one level at a time (three.module.js only reveals three.core.js after it has been parsed)
function moduleGraph() {
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const resolve = (from, spec) => {
    for (const k of Object.keys(map).sort((a, b) => b.length - a.length)) {
      if (spec === k) return path.posix.normalize(map[k]);
      if (k.endsWith("/") && spec.startsWith(k)) return path.posix.normalize(map[k] + spec.slice(k.length));
    }
    return path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  };
  const seen = new Set(), order = [];
  const walk = f => {
    if (seen.has(f)) return;
    seen.add(f);
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\b[^;"']*?\bfrom\s*["']([^"']+)["']/g)) walk(resolve(f, m[1]));
    for (const m of src.matchAll(/(?:^|\n)\s*import\s*["']([^"']+)["']/g)) walk(resolve(f, m[1]));
    order.push(f);
  };
  const boot = fs.readFileSync(path.join(ROOT, "js", "00b-boot.js"), "utf8");
  for (const m of boot.matchAll(/\bfrom\s*"([^"]+)"/g)) walk(resolve("js/00b-boot.js", m[1]));
  return order;
}

test("every Three.js module that boot pulls in has a modulepreload link", () => {
  const graph = moduleGraph();
  assert.ok(graph.length >= 10 && graph.some(f => f.endsWith("three.module.js")) && graph.some(f => f.endsWith("three.core.js")), "found the module graph: " + graph.length + " files");
  const have = new Set(linkHrefs(html, "modulepreload"));
  assert.deepEqual(graph.filter(f => !have.has(f)), [], "modules without a modulepreload link");
  for (const h of have) if (!/00b-boot\.js$/.test(h)) assert.ok(graph.includes(h), "modulepreload link for a module boot does not import: " + h);
});

test("the modulepreload links come after the import map", () => {
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('rel="modulepreload"'));
});
