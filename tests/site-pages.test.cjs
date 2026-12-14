"use strict";
// Task 7: the public pages (about, privacy, contact), the school-IT page (connect.html) and the crawler metadata in index.html.
// Everything here is checked on what tools/build-site.mjs would publish, because {{SITE_URL}} and {{ISSUES_URL}} are filled in only by the build.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { pathToFileURL } = require("node:url");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const cfg = JSON.parse(read("site.config.json"));
const ISSUES = "https://github.com/BareBonesShooters/ArenaStrike/issues";
const PAGES = ["about.html", "privacy.html", "contact.html"];
// Hosts that are only XML or JSON-LD namespace identifiers: a browser never fetches them, so nobody can or needs to unblock them and connect.html does not list them.
const NAMESPACE_ONLY = ["www.w3.org", "schema.org"];
const SHA = "0123456789abcdef0123456789abcdef01234567";
const mod = () => import(pathToFileURL(path.join(ROOT, "tools", "build-site.mjs")).href);
const mk = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const text = html => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const listFiles = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? listFiles(path.join(dir, d.name), base) : [path.relative(base, path.join(dir, d.name)).split(path.sep).join("/")]);

// one build with the public pages on (a temp config, the shipped config stays false) and one with the real config
const built = { on: null, off: null };
test.before(async () => {
  const { buildSite } = await mod();
  built.on = { out: mk("pages-on-") }; built.on.result = buildSite({ src: ROOT, out: built.on.out, sha: SHA, config: { ...cfg, publicPages: true } });
  built.off = { out: mk("pages-off-") }; built.off.result = buildSite({ src: ROOT, out: built.off.out, sha: SHA });
});
test.after(() => { for (const b of [built.on, built.off]) if (b) rm(b.out); });

test("site.config.json holds the site URL, the Issues URL, and ships publicPages:false until the owner confirms", () => {
  assert.equal(cfg.url, "https://barebonesshooters.github.io/ArenaStrike/");
  assert.equal(cfg.issuesUrl, ISSUES);
  assert.equal(cfg.publicPages, false, "the owner has not confirmed the privacy wording yet");
  assert.ok(cfg.url.endsWith(cfg.base), "the URL path is the base path");
});

test("after a build no {{ placeholder remains in any page, and the Issues URL is the only contact", () => {
  for (const b of [built.on, built.off]) {
    const htmls = b.result.files.filter(f => f.endsWith(".html"));
    assert.ok(htmls.includes("index.html") && htmls.includes("connect.html"));
    for (const f of htmls) {
      const html = fs.readFileSync(path.join(b.out, f), "utf8");
      assert.ok(!html.includes("{{"), f + " still has a placeholder");
      assert.ok(!/[\w.+-]+@[\w-]+(\.[\w-]+)+/.test(html), f + " must not contain an email address");
    }
  }
  const contact = fs.readFileSync(path.join(built.on.out, "contact.html"), "utf8");
  assert.ok(contact.includes('href="' + ISSUES + '"'), "contact.html links the Issues URL");
});

test("canonical, og:url and twitter:url equal the site URL in the built index.html", () => {
  const html = fs.readFileSync(path.join(built.off.out, "index.html"), "utf8");
  assert.ok(html.includes('<link rel="canonical" href="' + cfg.url + '">'));
  assert.ok(html.includes('<meta property="og:url" content="' + cfg.url + '">'));
  assert.ok(html.includes('<meta name="twitter:url" content="' + cfg.url + '">'));
  assert.ok(html.includes('content="' + cfg.url + 'preview-image.png'), "the share image is served from the site itself");
});

test("index.html carries a description, Open Graph and Twitter card tags", () => {
  const html = read("index.html");
  for (const re of [/<meta name="description" content="[^"]{40,}">/, /<meta property="og:title" content="[^"]+">/, /<meta property="og:description" content="[^"]{40,}">/,
    /<meta property="og:type" content="website">/, /<meta property="og:url" content="\{\{SITE_URL\}\}">/, /<link rel="canonical" href="\{\{SITE_URL\}\}">/,
    /<meta name="twitter:card" content="[^"]+">/, /<meta name="twitter:url" content="\{\{SITE_URL\}\}">/, /<meta name="viewport"/, /<meta name="theme-color"/, /<title>[^<]+<\/title>/]) assert.match(html, re);
  assert.ok(!/barebonesshooters\.github\.io/.test(html), "the site URL is written once, in site.config.json");
});

test("the JSON-LD is valid JSON describing a free browser VideoGame, with no ratings or reviews", () => {
  const html = fs.readFileSync(path.join(built.off.out, "index.html"), "utf8");
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1);
  const ld = JSON.parse(blocks[0][1]);
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(ld["@type"], "VideoGame");
  assert.equal(ld.name, "Arena Strike 3D");
  assert.ok(ld.description.length > 40);
  assert.equal(ld.url, cfg.url);
  assert.equal(ld.genre, "Shooter");
  assert.equal(ld.gamePlatform, "Web browser");
  assert.equal(ld.applicationCategory, "Game");
  assert.equal(ld.operatingSystem, "Any");
  assert.equal(ld.isAccessibleForFree, true);
  assert.deepEqual(ld.offers, { "@type": "Offer", price: "0", priceCurrency: "USD" });
  assert.equal(ld.publisher.name, "BareBonesShooters");
  assert.equal(ld.publisher.url, "https://github.com/BareBonesShooters");
  assert.equal(ld.aggregateRating, undefined);
  assert.equal(ld.review, undefined);
  assert.equal(ld.image, undefined, "no images from other hosts");
  const hosts = new Set([...JSON.stringify(ld).matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(m => m[1].toLowerCase()));
  assert.deepEqual([...hosts].sort(), ["barebonesshooters.github.io", "github.com", "schema.org"]);
});

test("connect.html names every host the game may contact (the no-outside-hosts allowlist), except namespace identifiers", () => {
  const { allowedHosts } = require(path.join(ROOT, "tools", "lib", "outside-hosts.cjs"));
  const html = fs.readFileSync(path.join(built.off.out, "connect.html"), "utf8");
  const list = allowedHosts();
  assert.ok(list.includes("schema.org") && list.includes("www.w3.org"), "the namespace hosts are on the allowlist so the scanner accepts them");
  for (const host of list.filter(h => !NAMESPACE_ONLY.includes(h))) assert.ok(html.includes(host), "connect.html does not mention " + host);
  for (const host of NAMESPACE_ONLY) assert.ok(!html.includes(host), "connect.html should not ask IT to allow " + host + ", a name that is never fetched");
  assert.ok(html.includes('href="' + ISSUES + '"'), "connect.html offers the Issues URL for reporting a block");
  assert.match(text(html), /developers use them to publish community levels/, "the GitHub hosts are a developer-only tool (BattleLevels requireDev), not something a player needs");
  assert.ok(!/Battle Sim Maker reads and publishes/.test(html));
});

test("publicPages false ships none of the three pages and nothing links to them; true ships all three, outside the offline cache", () => {
  for (const f of PAGES) {
    assert.ok(!built.off.result.files.includes(f), f + " must not ship while publicPages is false");
    assert.ok(built.on.result.files.includes(f), f + " ships when publicPages is true");
  }
  const cache = o => JSON.parse(fs.readFileSync(path.join(o, "precache.json"), "utf8")).urls;
  assert.ok(!cache(built.off.out).some(u => PAGES.includes(u)));
  assert.ok(!cache(built.on.out).some(u => PAGES.includes(u)), "the public pages are not part of the game's offline cache");
  // while false, nothing the game ships (page, script or style) may point at them
  const re = /\b(about|privacy|contact)\.html\b/;
  for (const f of built.off.result.files.filter(f => /\.(html|js|css|json)$/.test(f) && !f.startsWith("vendor/") && !f.startsWith("js/vendor/"))) assert.ok(!re.test(fs.readFileSync(path.join(built.off.out, f), "utf8")), f + " links to a public page that is not shipped");
  assert.ok(!re.test(read("index.html")) && !re.test(read("connect.html")));
});

test("buildSite refuses an unknown or unconfigured placeholder", async () => {
  const { buildSite } = await mod(), src = mk("site-ph-"), out = mk("site-ph-out-");
  try {
    const put = (f, b) => { fs.mkdirSync(path.dirname(path.join(src, f)), { recursive: true }); fs.writeFileSync(path.join(src, f), b); };
    put("site.config.json", JSON.stringify({ base: "/ArenaStrike/", include: ["index.html", "js"] }));
    put("index.html", '<link rel="preload" as="script" href="js/a.js"><script type="text/x-deferred" data-src="js/a.js"></script><meta content="{{SITE_URL}}">');
    put("js/a.js", "var a=1;");
    assert.throws(() => buildSite({ src, out, sha: SHA }), /SITE_URL/, "a placeholder with no value in site.config.json");
    put("index.html", '<link rel="preload" as="script" href="js/a.js"><script type="text/x-deferred" data-src="js/a.js"></script><meta content="{{NOPE}}">');
    assert.throws(() => buildSite({ src, out, sha: SHA, config: { ...cfg, include: ["index.html", "js"] } }), /NOPE/, "an unknown placeholder");
  } finally { rm(src); rm(out); }
});

for (const f of PAGES) {
  test(f + " is a plain, self-contained page: lang, viewport, headings, nav, no scripts, no outside hosts", () => {
    const html = read(f);
    assert.match(html, /^<!doctype html>/i);
    assert.match(html, /<html lang="en">/);
    assert.match(html, /<meta name="viewport" content="width=device-width,initial-scale=1">/);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]{30,}">/);
    assert.ok(html.includes('<link rel="canonical" href="{{SITE_URL}}' + f + '">'));
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, "exactly one h1");
    assert.match(html, /<header>[\s\S]*<nav aria-label="Pages">[\s\S]*<\/nav>[\s\S]*<\/header>|<nav aria-label="Pages">/);
    assert.match(html, /<main>/);
    assert.ok(!/<script\b/i.test(html), "no scripts");
    assert.ok(!/<iframe|<img\b[^>]*src="https?:|<link\b[^>]*href="https?:|<form\b/i.test(html), "nothing loaded from elsewhere and no form");
    for (const page of PAGES) assert.ok(html.includes('href="' + page + '"'), f + " links " + page);
    assert.ok(html.includes('href="./"'), f + " links back to the game");
    const hosts = [...html.matchAll(/\b(?:https?):\/\/([a-z0-9.{}_-]+)/gi)].map(m => m[1].toLowerCase());
    for (const h of hosts) assert.ok(["github.com", "{{site_url}}"].includes(h) || h.startsWith("{{"), f + " names an outside host: " + h);
    assert.ok(!/[\w.+-]+@[\w-]+(\.[\w-]+)+/.test(html), "no email address");
    assert.ok(html.includes('href="css/fonts.css"') || !/@font-face/.test(html), "fonts come from this site");
  });
}

test("privacy.html says what the code stores and sends, and claims nothing the repo cannot prove", () => {
  const html = read("privacy.html"), t = text(html).toLowerCase();
  for (const word of ["account email", "saves", "leaderboard names", "bug reports", "peerjs", "network address", "this device"]) assert.ok(t.includes(word), "privacy.html does not mention " + word);
  assert.ok(!/\[owner to confirm\]/.test(html), "the owner answered every open item (2026-12-13); no marker left");
  assert.ok(/<h2[^>]*>[^<]*(age|children)/i.test(html), "a visible section for age and child privacy");
  assert.match(t, /aged 13 or older \(the age line in us law\), or 16 or older where the player lives in the european union/);
  assert.match(t, /if we learn that a player below that age has an account, the account and its data will be removed/);
  assert.match(t, /complain to your national data protection authority/);
  assert.match(t, /the controller of the data described here/);
  assert.ok(/<h2[^>]*>\s*your rights/i.test(html), "a visible section for the data-protection rights");
  assert.match(t, /does not ask for your age and does not check it/);
  assert.match(t, /kept until the player asks for them to be removed/);
  assert.match(t, /github's own privacy statement applies/);
  assert.ok(!/we (do not|never) (collect|store) any/i.test(html), "no blanket claim the code does not prove");
  // what the server decides or stores cannot be proven from this repo (no SQL in it): the page says what the game sends and nothing more
  assert.ok(!/shown publicly only for/i.test(t), "no 'only' claim about who the rankings list");
  assert.match(t, /account service decides who is listed/);
  assert.ok(!/linked to (their|the) account|not to a name/i.test(t), "no claim about how the server links a report");
  assert.match(t, /does not describe how the account service stores reports or who can read them/);
  assert.match(t, /a guest who opens report a problem, the rankings or the community-level list does reach the account service/);
  assert.ok(!/\b(ltd|llc|inc\.|gmbh)\b/i.test(t), "no invented company name");
});

test("about.html says what the game is and what a school needs to allow; contact.html says what to put in a report", () => {
  const about = text(read("about.html")).toLowerCase(), contact = text(read("contact.html")).toLowerCase();
  for (const w of ["free", "no install", "browser", "offline", "connect.html"]) assert.ok(about.includes(w) || read("about.html").includes(w), "about.html: " + w);
  assert.ok(about.includes("game-icons.net") && about.includes("phosphor"), "about.html credits both icon sets the game ships (js/01-core.js)");
  for (const w of ["what happened", "device", "personal"]) assert.ok(contact.includes(w), "contact.html: " + w);
});

test("the in-game Connection check links only to connect.html and the Issues URL, and its Issues URL is the configured one", () => {
  const js = read("js/10c-connection-check.js");
  assert.ok(js.includes(ISSUES));
  assert.ok(js.includes('href="connect.html"'));
  assert.ok(!/(about|privacy|contact)\.html/.test(js));
  assert.ok(read("index.html").includes('data-src="js/10c-connection-check.js"'));
  assert.ok(read("index.html").includes('<link rel="preload" as="script" href="js/10c-connection-check.js">'));
});
