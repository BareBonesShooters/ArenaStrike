"use strict";
// .github/workflows/deploy-pages.yml: build, check and smoke the minified site first; deploy only if all of that passed.
// No YAML library in the project, so the file is read as text: jobs are the two-space-indented keys under `jobs:`.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "deploy-pages.yml"), "utf8");

function jobs() {
  const body = wf.split(/^jobs:\s*$/m)[1];
  assert.ok(body, "a jobs: section");
  const out = {};
  let name = null;
  for (const line of body.split("\n")) {
    const m = line.match(/^  ([\w-]+):\s*$/);
    if (m) { name = m[1]; out[name] = ""; } else if (name) out[name] += line + "\n";
  }
  return out;
}
const at = (text, re) => { const i = text.search(re); assert.ok(i >= 0, "missing in the build job: " + re); return i; };

test("two jobs: build, then deploy, and deploy needs build", () => {
  const j = jobs();
  assert.deepEqual(Object.keys(j), ["build", "deploy"]);
  assert.match(j.deploy, /^    needs:\s*(?:build|\[\s*build\s*\])\s*$/m, "deploy needs build, so it only runs when every build step passed");
  assert.doesNotMatch(j.build, /^    needs:/m);
  assert.doesNotMatch(j.deploy, /^    if:/m, "no condition that could let the deploy run after a failed build");
  assert.doesNotMatch(wf, /continue-on-error|if:\s*(?:always|failure)\(\)/, "no step is allowed to fail quietly");
});

test("the build job: node 22 with the npm cache, npm ci, Chromium, the minified build, check, smoke on the built folder, then the Pages artifact, in that order", () => {
  const b = jobs().build;
  const order = [
    /actions\/checkout@/,
    /actions\/setup-node@/,
    /npm ci\b/,
    /npx playwright-core install --with-deps chromium/,
    /node tools\/build-site\.mjs --out _site --sha \$\{\{ github\.sha \}\} --minify\b/,
    /npm run check\b/,
    /node tools\/smoke\.mjs --dir _site --min-fps 2\s*$/m,
    /actions\/upload-pages-artifact@/,
  ].map(re => at(b, re));
  assert.deepEqual([...order].sort((x, y) => x - y), order, "the steps run in this order");
  assert.match(b, /^    timeout-minutes:\s*20\s*$/m, "a hung software-GL run must not hold the github-pages concurrency group for the 6 hour default");
  assert.match(b, /node-version:\s*["']?22["']?\s*$/m);
  assert.match(b, /cache:\s*npm\s*$/m);
  assert.match(b, /upload-pages-artifact@v4[\s\S]*path:\s*_site/);
  assert.doesNotMatch(b, /^ {6,}(?:- )?if:/m, "no step in the build job is skipped on a condition (the job itself only runs on main)");
});

test("the deploy job only deploys: the Pages action, the permissions and the environment it had", () => {
  const d = jobs().deploy;
  assert.match(d, /actions\/deploy-pages@v4/);
  assert.match(d, /pages:\s*write/); assert.match(d, /id-token:\s*write/);
  assert.match(d, /name:\s*github-pages/); assert.match(d, /url:\s*\$\{\{ steps\.deployment\.outputs\.page_url \}\}/);
  assert.doesNotMatch(d, /npm |node tools\//, "no build work in the deploy job");
});

test("triggers, permissions and concurrency are as before", () => {
  assert.match(wf, /^on:\s*\n  push:\s*\n    branches: \[main\]\s*\n  workflow_dispatch:\s*$/m);
  assert.match(wf, /^permissions:\s*\n  contents: read\s*$/m);
  assert.match(wf, /^concurrency:\s*\n  group: github-pages\s*\n  cancel-in-progress: false\s*$/m);
  assert.match(jobs().build, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(jobs().build, /actions\/configure-pages@v5/);
});

// CI runs these on Node 22, whose test runner treats a positional argument as a glob, so a bare directory (node --test tests/) fails there while it works on newer Node.
// Both callers (npm test and npm run check) must pass the explicit glob, and it must match every file in tests/.
test("npm test and npm run check pass an explicit glob that matches every test file, not a bare directory", () => {
  const root = path.join(__dirname, "..");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const chk = fs.readFileSync(path.join(root, "tools", "check.mjs"), "utf8");
  const GLOB = "tests/*.test.cjs";
  assert.equal(pkg.scripts.test, 'node --test "' + GLOB + '"');
  assert.ok(chk.includes('["--test", "' + GLOB + '"]'), "tools/check.mjs spawns node --test with the glob");
  assert.doesNotMatch(chk, /"--test", "tests\/"/, "no bare directory in check.mjs");
  const files = fs.readdirSync(__dirname);
  const matched = files.filter(f => /^[^/]*\.test\.cjs$/.test(f));
  assert.deepEqual(files.filter(f => !matched.includes(f)), [], "every file in tests/ is a *.test.cjs, so the glob runs all of them");
});
