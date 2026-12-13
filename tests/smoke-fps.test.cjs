"use strict";
// tools/lib/smoke-fps.mjs: the fps floor of `npm run smoke`. 10 on a machine with a GPU; the deploy workflow lowers it with --min-fps because the CI runner
// draws WebGL in software (SwiftShader), which is far slower. A floor of 2 still catches a frozen or blank page.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const ROOT = path.join(__dirname, "..");
const mod = () => import(pathToFileURL(path.join(ROOT, "tools", "lib", "smoke-fps.mjs")).href);

test("parseMinFps: the floor is 10 unless --min-fps says otherwise", async () => {
  const { parseMinFps, DEFAULT_MIN_FPS } = await mod();
  assert.equal(DEFAULT_MIN_FPS, 10);
  assert.equal(parseMinFps([]), 10);
  assert.equal(parseMinFps(["--dir", "_site", "--modes", "duel"]), 10);
  assert.equal(parseMinFps(["--min-fps", "2"]), 2);
  assert.equal(parseMinFps(["--dir", "_site", "--min-fps", "2", "--phone"]), 2);
  assert.equal(parseMinFps(["--min-fps", "0.5"]), 0.5);
  assert.equal(parseMinFps(["--min-fps", "30"]), 30);
});

test("parseMinFps: a missing, non-numeric or non-positive value is an error with a usage message", async () => {
  const { parseMinFps } = await mod();
  for (const argv of [["--min-fps"], ["--min-fps", ""], ["--min-fps", "abc"], ["--min-fps", "2fps"], ["--min-fps", "0"], ["--min-fps", "-3"], ["--min-fps", "NaN"], ["--min-fps", "Infinity"], ["--min-fps", "--dir", "_site"], ["--dir", "_site", "--min-fps"]]) {
    assert.throws(() => parseMinFps(argv), /--min-fps.*(positive number|frames per second)/i, JSON.stringify(argv));
  }
});

test("fpsProblem is the comparison smoke makes: below the floor is a failure, at or above it is not", async () => {
  const { fpsProblem } = await mod();
  assert.equal(fpsProblem(60, 10), null);
  assert.equal(fpsProblem(10, 10), null);
  assert.match(fpsProblem(9.9, 10), /loop barely ran/);
  assert.equal(fpsProblem(3, 2), null, "a lowered floor lets a slow software-GL run pass");
  assert.match(fpsProblem(1.5, 2), /loop barely ran.*1\.5.*2/, "the message names the rate and the floor");
  assert.match(fpsProblem(0, 2), /loop barely ran/, "a frozen page still fails at the lowest useful floor");
});

test("phoneFramesNeeded: today's 10 frames at the default floor or above, scaled down proportionally below it, never under 2", async () => {
  const { phoneFramesNeeded } = await mod();
  for (const [floor, frames] of [[10, 10], [100, 10], [30, 10], [5, 5], [2, 2], [0.5, 2], [1, 2], [7.4, 7], [7.6, 8], [2.4, 2], [3.6, 4]]) assert.equal(phoneFramesNeeded(floor), frames, "floor " + floor);
});

test("smoke.mjs takes its floor from --min-fps and uses fpsProblem for the check; a bad value exits 2 before any browser starts", () => {
  const src = fs.readFileSync(path.join(ROOT, "tools", "smoke.mjs"), "utf8");
  assert.match(src, /parseMinFps\(argv\)/);
  assert.match(src, /fpsProblem\(fps, MIN_FPS\)/);
  assert.doesNotMatch(src, /fps < 10/, "no hard-coded floor left");
  assert.match(src, /st\.fr - fr0 < phoneFramesNeeded\(MIN_FPS\)/, "the phone passes use the floor too");
  assert.doesNotMatch(src, /st\.fr - fr0 < 10\b/, "no hard-coded phone frame count left");
  const r = spawnSync(process.execPath, [path.join(ROOT, "tools", "smoke.mjs"), "--min-fps", "abc"], { encoding: "utf8", timeout: 20000 });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /--min-fps/);
  const r2 = spawnSync(process.execPath, [path.join(ROOT, "tools", "smoke.mjs"), "--min-fps"], { encoding: "utf8", timeout: 20000 });
  assert.equal(r2.status, 2, r2.stderr);
});
