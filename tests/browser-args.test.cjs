"use strict";
// tools/lib/browser.mjs launchArgs(platform): the Chromium flags the smoke, shots and perf runs launch with.
// A Mac has a GPU (ANGLE on Metal). The GitHub Actions ubuntu runner has none, so it needs SwiftShader, Chromium's software WebGL.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path"), { pathToFileURL } = require("node:url");
const ROOT = path.join(__dirname, "..");
const mod = () => import(pathToFileURL(path.join(ROOT, "tools", "lib", "browser.mjs")).href);

test("darwin keeps the Metal flags exactly as they were", async () => {
  const { launchArgs } = await mod();
  assert.deepEqual(launchArgs("darwin"), ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]);
});

test("every other platform renders WebGL in software with SwiftShader (the Linux CI runner has no GPU)", async () => {
  const { launchArgs } = await mod();
  for (const platform of ["linux", "win32", "freebsd"]) {
    const a = launchArgs(platform);
    for (const flag of ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]) assert.ok(a.includes(flag), `${platform}: ${flag}`);
    assert.ok(!a.some(f => f.includes("metal")), platform + ": nothing Mac-only");
    assert.ok(!a.includes("--enable-gpu"), platform + ": there is no GPU to enable");
    assert.equal(new Set(a).size, a.length, "no flag twice");
  }
});

test("the platform defaults to the one running, and the launch uses launchArgs", async () => {
  const { launchArgs } = await mod();
  assert.deepEqual(launchArgs(), launchArgs(process.platform));
  const src = require("node:fs").readFileSync(path.join(ROOT, "tools", "lib", "browser.mjs"), "utf8");
  assert.doesNotMatch(src.replace(/export function launchArgs[\s\S]*?\n}\n/, ""), /--use-angle=metal/, "no Mac-only flag outside launchArgs");
  assert.match(src, /args: launchArgs\(\)/);
});
