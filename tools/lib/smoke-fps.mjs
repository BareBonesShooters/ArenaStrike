// The frame-rate floor of `npm run smoke` (tools/smoke.mjs). Pure functions, so tests/smoke-fps.test.cjs can check them without a browser.
// The floor is 10 frames per second by default. The deploy workflow runs smoke with --min-fps 2 because the CI runner has no GPU and draws WebGL in software
// (SwiftShader), which is several times slower: 2 still catches a frozen or blank page, and a floor of 10 would fail the deploy for a slow machine, not a broken game.
export const DEFAULT_MIN_FPS = 10;

// --min-fps <number>: the floor as a positive number of frames per second. Absent: DEFAULT_MIN_FPS. A missing, non-numeric or non-positive value throws a usage message.
export function parseMinFps(argv) {
  const i = argv.indexOf("--min-fps");
  if (i < 0) return DEFAULT_MIN_FPS;
  const raw = argv[i + 1];
  const n = raw == null || raw.trim() === "" ? NaN : Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`smoke: --min-fps needs a positive number of frames per second (default ${DEFAULT_MIN_FPS}), got ${raw == null ? "nothing" : JSON.stringify(raw)}`);
  return n;
}

// the check smoke makes on each mode's measured rate: null when it is at or above the floor, otherwise the failure message
export function fpsProblem(fps, floor = DEFAULT_MIN_FPS) {
  return fps < floor ? `loop barely ran (${fps.toFixed(1)} frames/s, the floor is ${floor})` : null;
}

// the phone passes count frames over a fixed window (about 1.5 s of a touch drag) instead of measuring a rate: they need 10 frames at the default floor,
// and the same share of it when --min-fps is lower (a floor of 5 needs 5 frames, 2 needs 2), never fewer than 2
export function phoneFramesNeeded(minFps = DEFAULT_MIN_FPS) {
  return Math.max(2, Math.round(10 * Math.min(1, minFps / DEFAULT_MIN_FPS)));
}
