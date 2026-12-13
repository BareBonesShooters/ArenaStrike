"use strict";
// tools/lib/outside-hosts.cjs: finds every outside host the game's own files name, shared by tests/no-outside-hosts.test.cjs and tools/check.mjs.
// The game must reach "playable" using only its own host (some school and office filters block everything else), so the only hosts that may
// appear in index.html, connect.html, css/*.css and js/*.js (js/vendor/ is third-party and excluded) are the ones in tools/lib/allowed-hosts.json:
// hosts used by OPTIONAL online features (accounts, online play, the level maker) and page metadata.
// It matches by host only: a host inside a comment still counts, so keep comments free of outside addresses (or add the host to the list on purpose).
// Besides http(s)/ws(s) addresses it flags the three removed hosts (Google Fonts, cdnjs) written as bare hostnames.
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const HOST_RE = /\b(?:https?|wss?):\/\/([a-z0-9][a-z0-9.-]*)/gi;
// The hosts the game used to load from. They are also flagged as bare hostnames (no https:// in front, e.g. in a <code> tag on connect.html),
// so a page can never tell people to allow an address the game no longer needs.
const REMOVED_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "cdnjs.cloudflare.com"];
const BARE_RE = new RegExp("(?<![a-z0-9.-])(" + REMOVED_HOSTS.map(h => h.replace(/\./g, "\\.")).join("|") + ")(?![a-z0-9-])", "gi");

function allowedHosts(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, "tools", "lib", "allowed-hosts.json"), "utf8")).map(h => h.toLowerCase());
}

function scannedFiles(root = ROOT) {
  const list = d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).map(f => d + "/" + f) : [];
  const own = ["index.html", "connect.html"].filter(f => fs.existsSync(path.join(root, f)));
  return [...own, ...list("css").filter(f => f.endsWith(".css")), ...list("js").filter(f => f.endsWith(".js"))];
}

// -> [{file, line, host}] for every outside host not on the allowlist, in file order
function scanOutsideHosts(root = ROOT, allowed = allowedHosts(root)) {
  const ok = new Set(allowed.map(h => h.toLowerCase()));
  const found = [];
  for (const file of scannedFiles(root)) {
    const lines = fs.readFileSync(path.join(root, file), "utf8").split("\n");
    lines.forEach((text, i) => {
      const seen = new Set();
      for (const m of text.matchAll(HOST_RE)) {
        const host = m[1].toLowerCase().replace(/\.+$/, "");
        if (!ok.has(host)) { found.push({ file, line: i + 1, host }); seen.add(host); }
      }
      for (const m of text.matchAll(BARE_RE)) {
        const host = m[1].toLowerCase();
        if (!ok.has(host) && !seen.has(host)) { found.push({ file, line: i + 1, host }); seen.add(host); }
      }
    });
  }
  return found;
}

module.exports = { ROOT, allowedHosts, scannedFiles, scanOutsideHosts };
