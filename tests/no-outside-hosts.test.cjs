"use strict";
// The game must reach "playable" using only its own host: no Google Fonts, no CDN. Optional online features may name the hosts in
// tools/lib/allowed-hosts.json (Task 7's size/preload test reuses that file). The scan itself lives in tools/lib/outside-hosts.cjs, shared with npm run check.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const ROOT = path.join(__dirname, "..");
const { allowedHosts, scanOutsideHosts, scannedFiles } = require(path.join(ROOT, "tools", "lib", "outside-hosts.cjs"));

test("index.html, connect.html, css and js name no host outside the allowlist", () => {
  const bad = scanOutsideHosts();
  const hosts = [...new Set(bad.map(b => b.host))];
  assert.deepEqual(hosts, [], "outside hosts found:\n" + bad.map(b => `  ${b.file}:${b.line}  ${b.host}`).join("\n"));
});

test("the allowlist is plain JSON and never holds a font or script CDN", () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "lib", "allowed-hosts.json"), "utf8"));
  assert.ok(Array.isArray(list) && list.length > 0 && list.every(h => typeof h === "string" && /^[a-z0-9.-]+$/.test(h)));
  for (const banned of ["fonts.googleapis.com", "fonts.gstatic.com", "cdnjs.cloudflare.com"]) assert.ok(!allowedHosts().includes(banned), banned + " must not be allowed");
});

test("the scan covers the pages, css and js but not js/vendor", () => {
  const files = scannedFiles();
  assert.ok(files.includes("index.html") && files.includes("connect.html") && files.includes("css/style.css") && files.includes("js/01-core.js"));
  assert.ok(!files.some(f => f.startsWith("js/vendor/")));
});

test("the scan flags a host that is not on the list", () => {
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "outside-hosts-"));
  try {
    fs.mkdirSync(path.join(tmp, "tools", "lib"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "js"));
    fs.writeFileSync(path.join(tmp, "tools", "lib", "allowed-hosts.json"), '["ok.example"]');
    fs.writeFileSync(path.join(tmp, "index.html"), '<script src="https://ok.example/a.js"></script>\n<link href="https://cdn.bad.example/x.css">');
    assert.deepEqual(scanOutsideHosts(tmp), [{ file: "index.html", line: 2, host: "cdn.bad.example" }]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
