#!/usr/bin/env node
// Builds the folder GitHub Pages publishes (the deploy workflow runs: node tools/build-site.mjs --out _site --sha $GITHUB_SHA).
// It does what the workflow's inline cp and sed used to do, and two things more:
//   1. copies the paths listed in site.config.json "include" (files and folders; names starting with "." are skipped) into <out>
//   2. cache-busts index.html: every local css/js URL gets ?v=<first 7 characters of the sha> (the old sed also matched inside data-src="...",
//      which is how the injected game scripts and their preload links get the same stamp)
//   3. stamps sw.js with the full sha (the `const VERSION = "dev"; // @build-version` line), so every deploy is a new service worker for browsers to see
//   4. writes precache.json = { version: <sha>, urls: [...] }, the files sw.js downloads for offline play: every file under css/, js/, vendor/,
//      icons/ and assets/ (the lobby map pictures, about 320 KB, fetched after the game is playable like the rest) plus connect.html and site.webmanifest, as URLs relative to the site. Never index.html (stamped and network-first) or precache.json itself
// It refuses to build (throws, the workflow step fails) when index.html has nothing to stamp, a page URL or import map entry names a file that is not
// shipped, or a <link rel="preload" as="script"> href differs from the stamped data-src URL it is meant to serve (a preload that does not match is a wasted download).
//   3b. fills in the placeholders {{SITE_URL}} and {{ISSUES_URL}} (values from site.config.json "url" and "issuesUrl") in every .html file it ships, in the same step as the
//      stamping and before minify. A placeholder with no value, an unknown placeholder, or any {{ left over fails the build. In the source tree the placeholders just stay as text
//      (in meta tags and JSON-LD, which is harmless), so a checkout still opens and plays.
//   3c. about.html, privacy.html and contact.html are copied only when site.config.json has "publicPages": true (it ships false until the owner confirms the privacy wording).
//      They are never part of the offline cache list, and while publicPages is false nothing the game ships may link to them.
//   5. with --minify, after all of the above, shrinks the game's own code with esbuild: each top-level js/*.js (never js/vendor/) and each css/**/*.css, in place.
//      File names, the ?v= stamps, the preload links and precache.json do not change; index.html, sw.js, vendor/, json, images and fonts are not touched.
//      JS: whitespace and syntax only (minifyIdentifiers is off, so every global name the scripts share stays). CSS: full minify. Both are lowered to TARGET, so the output
//      never needs a newer browser than the game's players are likely to have (school Chromebooks). If esbuild cannot minify a file for that target the build fails,
//      naming the file, and the output folder is removed: it never ships unminified or half-minified files (an esbuild warning counts as a failure: for css
//      esbuild drops what it cannot parse and only warns). esbuild is loaded only when minify is on.
//   node tools/build-site.mjs --out _site --sha <commit> [--src .] [--minify]
// buildSite({ src, out, sha, minify = false, config }) -> { files, version, minified }   config: used instead of reading <src>/site.config.json (the tests build with publicPages on).   files: every file written, relative to out (including precache.json); version: sha;
//   minified: [{ file, before, after }] for every file minify rewrote (empty without minify)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { dataSrcScripts, linkHrefs, plainScripts, preloadProblems } = createRequire(import.meta.url)("./lib/preload-links.cjs");

// the old workflow line: sed -i -E "s#(href|src)=\"((css|js)/[^\"?]+\.(css|js))\"#\1=\"\2?v=${V}\"#g" _site/index.html
const STAMP = /(href|src)="((?:css|js)\/[^"?]+\.(?:css|js))"/g;
const PRECACHE_DIRS = ["css", "js", "vendor", "icons", "assets"];
const PRECACHE_FILES = ["connect.html", "site.webmanifest"];
const PUBLIC_PAGES = ["about.html", "privacy.html", "contact.html"];
const SW_VERSION = /(const VERSION = ")[^"]*(";\s*\/\/ @build-version)/;
// the oldest browsers the minified output must still run in: Chrome 80 (an old school Chromebook), Safari 15, Firefox 78 (ESR). esbuild lowers newer syntax
// and css to this; it never emits more. Never leave this at esbuild's default (esnext).
export const TARGET = ["chrome80", "safari15", "firefox78"];

const posix = p => p.split(path.sep).join("/");
const inside = (parent, child) => child === parent || child.startsWith(parent + path.sep);

// every file under dir, as paths relative to base (posix), skipping names that start with "."
function walk(dir, base = dir) {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.name.startsWith(".")) continue;
    const f = path.join(dir, d.name);
    if (d.isDirectory() || (d.isSymbolicLink() && fs.statSync(f).isDirectory())) out.push(...walk(f, base));
    else out.push(posix(path.relative(base, f)));
  }
  return out.sort();
}

function readConfig(src, given) {
  const f = path.join(src, "site.config.json");
  let cfg = given;
  if (!cfg) { try { cfg = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { throw new Error(`buildSite: cannot read ${f}: ${e.message}`); } }
  if (!Array.isArray(cfg.include) || !cfg.include.length || cfg.include.some(p => typeof p !== "string" || !p || path.isAbsolute(p) || p.split(/[\\/]/).includes(".."))) {
    throw new Error("buildSite: site.config.json needs include: a list of files and folders inside the project");
  }
  if (typeof cfg.base !== "string" || !cfg.base.startsWith("/") || !cfg.base.endsWith("/")) throw new Error('buildSite: site.config.json needs base, a path like "/ArenaStrike/"');
  for (const k of ["url", "issuesUrl"]) if (cfg[k] != null && (typeof cfg[k] !== "string" || !/^https:\/\/[^\s"<>{}]+$/.test(cfg[k]))) throw new Error(`buildSite: site.config.json ${k} must be an https address`);
  if (cfg.publicPages != null && typeof cfg.publicPages !== "boolean") throw new Error("buildSite: site.config.json publicPages must be true or false");
  return cfg;
}

// {{SITE_URL}} and {{ISSUES_URL}}: the one place the site's address and contact are written (site.config.json). Anything else in double braces is a mistake.
function fillPlaceholders(html, cfg, file) {
  const values = { SITE_URL: cfg.url, ISSUES_URL: cfg.issuesUrl };
  const filled = html.replace(/\{\{([A-Za-z0-9_]*)\}\}/g, (m, name) => {
    if (!(name in values)) throw new Error(`buildSite: ${file} has the unknown placeholder ${m}`);
    if (typeof values[name] !== "string") throw new Error(`buildSite: ${file} uses ${m} but site.config.json has no ${name === "SITE_URL" ? "url" : "issuesUrl"}`);
    return values[name];
  });
  if (filled.includes("{{")) throw new Error(`buildSite: ${file} still has a {{ that is not a placeholder`);
  return filled;
}

// the files minify rewrites, as paths relative to the site: top-level js/*.js (not js/vendor/ or any other folder) and every css file under css/
function minifiable(outAbs) {
  const js = path.join(outAbs, "js"), css = path.join(outAbs, "css");
  return [
    ...(fs.existsSync(js) ? fs.readdirSync(js, { withFileTypes: true }).filter(d => d.isFile() && d.name.endsWith(".js")).map(d => "js/" + d.name) : []),
    ...(fs.existsSync(css) ? walk(css, outAbs).filter(f => f.endsWith(".css")) : []),
  ].sort();
}

// esbuild is required here and nowhere else, so a plain build (and every machine without the devDependency) never loads it
function minifyFiles(outAbs) {
  const esbuild = createRequire(import.meta.url)("esbuild");
  const done = [];
  for (const rel of minifiable(outAbs)) {
    const f = path.join(outAbs, rel), code = fs.readFileSync(f, "utf8");
    const opts = rel.endsWith(".css") ? { loader: "css", minify: true } : { loader: "js", minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false };
    const fail = m => new Error(`buildSite: minify failed for ${rel}: ${m && m.text ? m.text + (m.location ? ` (line ${m.location.line}, column ${m.location.column})` : "") : String((m && m.message) || m).split("\n")[0]}`);
    let r;
    try { r = esbuild.transformSync(code, { ...opts, target: TARGET, sourcefile: rel, logLevel: "silent" }); }
    catch (e) { throw fail(e && Array.isArray(e.errors) && e.errors[0] ? e.errors[0] : e); }
    // esbuild reports css it cannot parse, and syntax it cannot lower, as warnings and leaves the rule out or as it was: that is a half-minified file, so any warning fails the build
    if (r.warnings.length) throw fail(r.warnings[0]);
    fs.writeFileSync(f, r.code);
    done.push({ file: rel, before: Buffer.byteLength(code), after: Buffer.byteLength(r.code) });
  }
  return done;
}

export function buildSite({ src = ROOT, out, sha, minify = false, config = null } = {}) {
  if (typeof sha !== "string" || !/^[0-9A-Za-z._-]+$/.test(sha)) throw new Error("buildSite: sha is required (the commit this site is built from; letters, digits, . _ - only)");
  if (!out) throw new Error("buildSite: out is required");
  const srcAbs = path.resolve(src), outAbs = path.resolve(out), stamp = sha.slice(0, 7);
  const cfg = readConfig(srcAbs, config);
  const include = cfg.include.map(p => path.normalize(p).replace(/[\\/]+$/, ""));
  // the build deletes its output folder first, so never point it at the source, a parent of it, or something being copied
  if (inside(outAbs, srcAbs) || include.some(p => inside(path.join(srcAbs, p), outAbs))) throw new Error(`buildSite: the output folder ${outAbs} is the source folder, contains it, or is inside a path being copied`);
  for (const p of include) if (!fs.existsSync(path.join(srcAbs, p))) throw new Error(`buildSite: site.config.json includes ${p}, which does not exist in ${srcAbs}`);

  fs.rmSync(outAbs, { recursive: true, force: true });
  fs.mkdirSync(outAbs, { recursive: true });
  for (const p of include) {
    const from = path.join(srcAbs, p);
    for (const rel of fs.statSync(from).isDirectory() ? walk(from, srcAbs) : [posix(p)]) {
      if (rel.split("/").some(s => s.startsWith("."))) continue;
      fs.mkdirSync(path.dirname(path.join(outAbs, rel)), { recursive: true });
      fs.copyFileSync(path.join(srcAbs, rel), path.join(outAbs, rel));
    }
  }
  // the public pages ship only when the owner has switched them on
  if (cfg.publicPages === true) {
    for (const f of PUBLIC_PAGES) {
      if (!fs.existsSync(path.join(srcAbs, f))) throw new Error(`buildSite: site.config.json has publicPages on, but ${f} does not exist in ${srcAbs}`);
      fs.copyFileSync(path.join(srcAbs, f), path.join(outAbs, f));
    }
  }

  // index.html: cache-bust every local css/js URL, then check the page against what is shipped
  const indexFile = path.join(outAbs, "index.html");
  if (!fs.existsSync(indexFile)) throw new Error("buildSite: index.html is not shipped");
  let stamped = 0;
  const html = fillPlaceholders(fs.readFileSync(indexFile, "utf8").replace(STAMP, (m, attr, url) => { stamped++; return `${attr}="${url}?v=${stamp}"`; }), cfg, "index.html");
  if (!stamped) throw new Error("buildSite: nothing in index.html matched the stamp rule, so no URL would carry ?v=" + stamp);
  fs.writeFileSync(indexFile, html);
  // the other pages: placeholders only (they carry no css/js stamps)
  for (const rel of walk(outAbs).filter(f => f.endsWith(".html") && !f.includes("/") && f !== "index.html")) {
    const f = path.join(outAbs, rel);
    fs.writeFileSync(f, fillPlaceholders(fs.readFileSync(f, "utf8"), cfg, rel));
  }
  const problems = [...preloadProblems(html)];
  const scripts = plainScripts(html);
  for (const h of linkHrefs(html, "modulepreload")) if (/^js\//.test(h) && !scripts.includes(h)) problems.push(`<link rel="modulepreload" href="${h}"> in index.html, but no script tag loads exactly ${h}`);
  for (const u of [...dataSrcScripts(html), ...scripts, ...linkHrefs(html, "preload"), ...linkHrefs(html, "modulepreload")]) {
    const f = u.replace(/\?.*$/, "");
    if (/^(css|js)\//.test(f) && !fs.existsSync(path.join(outAbs, f))) problems.push(`index.html names ${f}, which is not shipped`);
  }
  for (const m of html.matchAll(/(?:href|src)="((?:css|js)\/[^"?]+)\?v=/g)) if (!fs.existsSync(path.join(outAbs, m[1]))) problems.push(`index.html names ${m[1]}, which is not shipped`);
  const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  if (map) for (const [k, v] of Object.entries(JSON.parse(map[1]).imports || {})) if (!fs.existsSync(path.join(outAbs, v))) problems.push(`the import map entry ${k} points at ${v}, which is not shipped`);
  if (problems.length) throw new Error("buildSite: index.html does not match what is shipped:\n  " + [...new Set(problems)].join("\n  "));

  // sw.js: a new build is a new service worker (browsers only update when the file's bytes change)
  const swFile = path.join(outAbs, "sw.js");
  if (fs.existsSync(swFile)) {
    const sw = fs.readFileSync(swFile, "utf8");
    if (!SW_VERSION.test(sw)) throw new Error('buildSite: sw.js has no `const VERSION = "..."; // @build-version` line to stamp');
    fs.writeFileSync(swFile, sw.replace(SW_VERSION, (m, a, b) => a + sha + b));
  }

  // minify last, once every stamp is in place; a failure removes the whole output so nothing half minified can be published
  let minified = [];
  if (minify) {
    try { minified = minifyFiles(outAbs); } catch (e) { fs.rmSync(outAbs, { recursive: true, force: true }); throw e; }
  }

  const urls = [
    ...PRECACHE_DIRS.filter(d => fs.existsSync(path.join(outAbs, d))).flatMap(d => walk(path.join(outAbs, d), outAbs)),
    ...PRECACHE_FILES.filter(f => fs.existsSync(path.join(outAbs, f))),
  ].sort();
  fs.writeFileSync(path.join(outAbs, "precache.json"), JSON.stringify({ version: sha, urls }, null, 1) + "\n");
  return { files: walk(outAbs), version: sha, minified };
}

// command line
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  const opt = k => { const i = argv.indexOf("--" + k); return i < 0 ? null : argv[i + 1] ?? null; };
  const out = opt("out"), sha = opt("sha");
  if (!out || !sha) { console.error("build-site: usage: node tools/build-site.mjs --out <folder> --sha <commit> [--src <folder>] [--minify]  (--out and --sha are both required)"); process.exit(2); }
  try {
    const r = buildSite({ src: opt("src") ? path.resolve(opt("src")) : ROOT, out, sha, minify: argv.includes("--minify") });
    const n = JSON.parse(fs.readFileSync(path.join(path.resolve(out), "precache.json"), "utf8")).urls.length;
    const kb = n => (n / 1024).toFixed(0) + " KB";
    const m = r.minified.length ? `; minified ${r.minified.length} js/css files, ${kb(r.minified.reduce((t, x) => t + x.before, 0))} -> ${kb(r.minified.reduce((t, x) => t + x.after, 0))}` : "";
    console.log(`build-site: wrote ${path.resolve(out)} for ${r.version} (${r.files.length} files, ${n} in the offline cache list${m})`);
  } catch (e) { console.error(String(e.message || e)); process.exit(1); }
}
