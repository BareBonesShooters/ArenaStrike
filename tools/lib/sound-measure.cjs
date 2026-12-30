"use strict";
// Numbers that describe a rendered sound, for people and tests that cannot hear it. Shared by tools/sound-lab.mjs and tests/sfxsynth.test.cjs.

function fft(re, im) { // in place, length a power of two
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = i, k = i + len / 2; k < i + len; j++, k++) {
        const xr = re[k] * cr - im[k] * ci, xi = re[k] * ci + im[k] * cr;
        re[k] = re[j] - xr; im[k] = im[j] - xi; re[j] += xr; im[j] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const peak = d => { let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return p; };
const rms = (d, from = 0, to = d.length) => { let s = 0; for (let i = from; i < to; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, to - from)); };

// ms from the first sample of the buffer to the first one at half of the peak
function attackMs(d, sr) { const h = peak(d) / 2; let i = 0; while (i < d.length && Math.abs(d[i]) < h) i++; return i / sr * 1000; }

// ms until the loudness (10 ms RMS windows) stays more than `db` below the loudest window
function decayMs(d, sr, db = 30) {
  const w = Math.round(sr * .01), r = [];
  for (let i = 0; i < d.length; i += w) r.push(rms(d, i, Math.min(d.length, i + w)));
  const floor = Math.max(...r) * Math.pow(10, -db / 20);
  let last = 0;
  for (let k = 0; k < r.length; k++) if (r[k] > floor) last = k;
  return Math.min(d.length, (last + 1) * w) / sr * 1000;
}

// share of the whole sound's energy below 200 Hz, from 200 to 2000 Hz and above
function bands(d, sr) {
  let n = 1; while (n < d.length) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(d); fft(re, im);
  let lo = 0, mid = 0, hi = 0;
  for (let k = 1; k < n / 2; k++) { const f = k * sr / n, p = re[k] * re[k] + im[k] * im[k]; if (f < 200) lo += p; else if (f < 2000) mid += p; else hi += p; }
  const t = lo + mid + hi || 1;
  return { low: lo / t, mid: mid / t, high: hi / t };
}

// share of the whole sound's energy below `hz`
function below(d, sr, hz) {
  let n = 1; while (n < d.length) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(d); fft(re, im);
  let under = 0, all = 0;
  for (let k = 1; k < n / 2; k++) { const p = re[k] * re[k] + im[k] * im[k]; all += p; if (k * sr / n < hz) under += p; }
  return under / (all || 1);
}

// power spectra of Hann windows `size` long, every `hop` samples, of the first `len` samples
function frames(d, size, hop, len = d.length) {
  const out = [], end = Math.min(d.length, len);
  for (let at = 0; at === 0 || at + size <= end; at += hop) {
    const re = new Float64Array(size), im = new Float64Array(size);
    for (let i = 0; i < size && at + i < end; i++) re[i] = d[at + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / size));
    fft(re, im);
    const p = new Float64Array(size / 2);
    for (let k = 0; k < size / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    out.push(p);
  }
  return out;
}

// How much the strongest spectral line above `from` Hz stands out of its neighbourhood (about 1 kHz each side), over the first 200 ms.
// Noise stays at a few times the local median; a beep is tens to thousands of times above it. Lines more than 40 dB under the loudest bin are ignored.
// The frames start before the sound does, so the onset is not faded out by the window, and each bin is averaged with two neighbours either side (a
// steady tone already fills three): a short burst of noise is one random draw, and single bins of it can stand well over 10x above their neighbours.
function toneRatio(d, sr, from = 400) {
  const lead = 768, x = new Float32Array(d.length + lead); x.set(d, lead);
  const fr = frames(x, 1024, 256, Math.round(sr * .2) + lead), n = 512, sum = new Float64Array(n);
  for (const p of fr) for (let k = 0; k < n; k++) sum[k] += p[k] / fr.length;
  const avg = sum.map((v, k) => { let t = 0; for (let i = -2; i <= 2; i++) t += sum[Math.max(0, Math.min(n - 1, k + i))]; return t / 5; });
  let max = 0; for (let k = 0; k < n; k++) max = Math.max(max, avg[k]);
  let ratio = 0, hz = 0;
  for (let k = Math.ceil(from * 1024 / sr); k < n * .95; k++) {
    const near = Array.from(avg.subarray(Math.max(1, k - 32), Math.min(n, k + 33))).sort((a, b) => a - b);
    const r = avg[k] / Math.max(near[near.length >> 1], max * 1e-4, 1e-30);
    if (r > ratio) { ratio = r; hz = k * sr / 1024; }
  }
  return { ratio, hz };
}

// What comes back the same take after take. Noise from different seeds cancels out; an oscillator written into the code does not, and in its own
// frequency bin it shows however loud the noise around it is. takes = one sound rendered with different seeds, 16 or so. ratio 0 = nothing repeats,
// 1 = some bin from `from` Hz up is identical every time for about 40 ms (hz and ms say where). Bins 30 dB under the loudest are left out.
function repeats(takes, sr, { from = 480, gate = .003 } = {}) {
  const K = takes.length;
  if (K < 8) throw new Error("needs at least 8 takes to tell noise from a repeat");
  const size = 256, hop = 128, n = size / 2, lo = Math.ceil(from * size / sr);
  const count = Math.ceil(Math.max(...takes.map(d => d.length)) / hop);
  const empty = () => Array.from({ length: count }, () => new Float64Array(n));
  const re = empty(), im = empty(), pw = empty(), a = new Float64Array(size), b = new Float64Array(size);
  const win = Float64Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / size));
  for (const d of takes) for (let t = 0; t < count; t++) {
    for (let i = 0; i < size; i++) { a[i] = (d[t * hop - n + i] || 0) * win[i]; b[i] = 0; }
    fft(a, b);
    for (let k = lo; k < n; k++) { re[t][k] += a[k]; im[t][k] += b[k]; pw[t][k] += a[k] * a[k] + b[k] * b[k]; }
  }
  let top = 0;
  for (const p of pw) for (const v of p) top = Math.max(top, v);
  const best = { ratio: 0, hz: 0, ms: 0 };
  for (let t = 0; t < count; t++) for (let k = lo; k < n * .95; k++) {
    if (pw[t][k] < top * gate) continue;
    let same = 0, all = 0;
    for (let i = Math.max(0, t - 4); i <= Math.min(count - 1, t + 4); i++) { same += re[i][k] * re[i][k] + im[i][k] * im[i][k]; all += pw[i][k]; }
    const ratio = (same - all) / ((K - 1) * all); // noise averages to 0 here, not to 1/K
    if (ratio > best.ratio) { best.ratio = ratio; best.hz = k * sr / size; best.ms = t * hop * 1000 / sr; }
  }
  return best;
}

function measure(d, sr) {
  const b = bands(d, sr), t = toneRatio(d, sr);
  return { peak: peak(d), rms: rms(d, 0, Math.min(d.length, Math.round(sr * .2))), attack: attackMs(d, sr), decay: decayMs(d, sr), low: b.low, mid: b.mid, high: b.high, tone: t.ratio, toneHz: t.hz };
}

module.exports = { fft, peak, rms, attackMs, decayMs, bands, below, frames, toneRatio, repeats, measure };
