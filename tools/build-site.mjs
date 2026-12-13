#!/usr/bin/env node
// Builds the folder GitHub Pages publishes (the deploy workflow runs: node tools/build-site.mjs --out _site --sha $GITHUB_SHA).
// It does what the workflow's inline cp and sed used to do, and two things more:
//   1. copies the paths listed in site.config.json "include" (files and folders; names starting with "." are skipped) into <out>
//   2. cache-busts index.html: every local css/js URL gets ?v=<first 7 characters of the sha> (the old sed also matched inside data-src="...",
//      which is how the injected game scripts and their preload links get the same stamp)
//   3. stamps sw.js with the full sha (the `const VERSION = "dev"; // @build-version` line), so every deploy is a new service worker for browsers to see
//   4. writes precache.json = { version: <sha>, urls: [...] }, the files sw.js downloads for offline play: every file under css/, js/, vendor/
//      and icons/ plus connect.html and site.webmanifest, as URLs relative to the site. Never index.html (stamped and network-first) or precache.json itself
// It refuses to build (throws, the workflow step fails) when index.html has nothing to stamp, a page URL or import map entry names a file that is not
// shipped, or a <link rel="preload" as="script"> href differs from the stamped data-src URL it is meant to serve (a preload that does not match is a wasted download).
//   node tools/build-site.mjs --out _site --sha <commit> [--src .] [--minify]
// buildSite({ src, out, sha, minify = false }) -> { files, version }   files: every file written, relative to out (including precache.json); version: sha
// minify is accepted for Task 5 (deploy-time minification) and throws "not implemented" until then.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { dataSrcScripts, linkHrefs, plainScripts, preloadProblems } = createRequire(import.meta.url)("./lib/preload-links.cjs");

// the old workflow line: sed -i -E "s#(href|src)=\"((css|js)/[^\"?]+\.(css|js))\"#\1=\"\2?v=${V}\"#g" _site/index.html
const STAMP = /(href|src)="((?:css|js)\/[^"?]+\.(?:css|js))"/g;
const PRECACHE_DIRS = ["css", "js", "vendor", "icons"];
const PRECACHE_FILES = ["connect.html", "site.webmanifest"];
const SW_VERSION = /(const VERSION = ")[^"]*(";\s*\/\/ @build-version)/;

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

function readConfig(src) {
  const f = path.join(src, "site.config.json");
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { throw new Error(`buildSite: cannot read ${f}: ${e.message}`); }
  if (!Array.isArray(cfg.include) || !cfg.include.length || cfg.include.some(p => typeof p !== "string" || !p || path.isAbsolute(p) || p.split(/[\\/]/).includes(".."))) {
    throw new Error("buildSite: site.config.json needs include: a list of files and folders inside the project");
  }
  if (typeof cfg.base !== "string" || !cfg.base.startsWith("/") || !cfg.base.endsWith("/")) throw new Error('buildSite: site.config.json needs base, a path like "/ArenaStrike/"');
  return cfg;
}

export function buildSite({ src = ROOT, out, sha, minify = false } = {}) {
  if (minify) throw new Error("buildSite: minify is not implemented yet (it arrives with deploy-time minification)");
  if (typeof sha !== "string" || !/^[0-9A-Za-z._-]+$/.test(sha)) throw new Error("buildSite: sha is required (the commit this site is built from; letters, digits, . _ - only)");
  if (!out) throw new Error("buildSite: out is required");
  const srcAbs = path.resolve(src), outAbs = path.resolve(out), stamp = sha.slice(0, 7);
  const cfg = readConfig(srcAbs);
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

  // index.html: cache-bust every local css/js URL, then check the page against what is shipped
  const indexFile = path.join(outAbs, "index.html");
  if (!fs.existsSync(indexFile)) throw new Error("buildSite: index.html is not shipped");
  let stamped = 0;
  const html = fs.readFileSync(indexFile, "utf8").replace(STAMP, (m, attr, url) => { stamped++; return `${attr}="${url}?v=${stamp}"`; });
  if (!stamped) throw new Error("buildSite: nothing in index.html matched the stamp rule, so no URL would carry ?v=" + stamp);
  fs.writeFileSync(indexFile, html);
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

  const urls = [
    ...PRECACHE_DIRS.filter(d => fs.existsSync(path.join(outAbs, d))).flatMap(d => walk(path.join(outAbs, d), outAbs)),
    ...PRECACHE_FILES.filter(f => fs.existsSync(path.join(outAbs, f))),
  ].sort();
  fs.writeFileSync(path.join(outAbs, "precache.json"), JSON.stringify({ version: sha, urls }, null, 1) + "\n");
  return { files: walk(outAbs), version: sha };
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
    console.log(`build-site: wrote ${path.resolve(out)} for ${r.version} (${r.files.length} files, ${n} in the offline cache list)`);
  } catch (e) { console.error(String(e.message || e)); process.exit(1); }
}
