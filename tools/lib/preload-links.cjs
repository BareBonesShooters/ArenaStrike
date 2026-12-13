"use strict";
// The preload rule shared by npm run check and tests/preload-links.test.cjs.
// js/00b-boot.js injects every <script type="text/x-deferred" data-src="..."> as a classic script, so the browser only learns about those
// files after Three.js has loaded. A <link rel="preload" as="script" href="..."> for each one lets the downloads start with the page instead.
// A preload nobody uses is wasted bytes and a console warning, so a link whose script is no longer loaded is flagged as well.
const attr = (tag, name) => { const m = tag.match(new RegExp("\\s" + name + "=\"([^\"]*)\"")); return m ? m[1] : null; };
const tags = (html, re) => [...html.matchAll(re)].map(m => m[0]);

// the paths of every deferred script, in load order
function dataSrcScripts(html) {
  return tags(html, /<script\b[^>]*\sdata-src="[^"]*"[^>]*>/g).map(t => attr(t, "data-src"));
}
// hrefs of <link rel="<rel>" ...> tags (as="script" required for rel=preload)
function linkHrefs(html, rel) {
  return tags(html, /<link\b[^>]*>/g).filter(t => attr(t, "rel") === rel && (rel !== "preload" || attr(t, "as") === "script")).map(t => attr(t, "href"));
}
// plain <script src="..."> files (they are found by the page's own parser, so they need no preload)
function plainScripts(html) {
  return tags(html, /<script\b[^>]*\ssrc="[^"]*"[^>]*>/g).map(t => attr(t, "src"));
}
function missingPreloads(html) {
  const have = new Set(linkHrefs(html, "preload"));
  return dataSrcScripts(html).filter(s => !have.has(s));
}
function orphanPreloads(html) {
  const used = new Set([...dataSrcScripts(html), ...plainScripts(html)]);
  return linkHrefs(html, "preload").filter(h => !used.has(h));
}
// one line per problem, the way check.mjs prints it
function preloadProblems(html) {
  return [
    ...missingPreloads(html).map(s => `${s} is loaded through data-src but has no <link rel="preload" as="script" href="${s}"> in index.html`),
    ...orphanPreloads(html).map(s => `<link rel="preload" as="script" href="${s}"> in index.html, but no script loads ${s}`),
  ];
}
module.exports = { dataSrcScripts, linkHrefs, plainScripts, missingPreloads, orphanPreloads, preloadProblems };
