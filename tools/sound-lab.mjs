#!/usr/bin/env node
// Look at the sounds instead of hearing them: node tools/sound-lab.mjs <outDir> [fam|hit|head|kill|fxName[:kind]|file.wav ...]
// Writes one WAV per sound and lab.png (per row: the first 40 ms, the whole waveform, a 50 Hz to 16 kHz spectrogram) and prints the numbers.
// With no names it renders every gun family, the three confirms and every fx sound (kind picks a reload, dry or knife voice, e.g. reload:shot). Map beds are bed:wind|forest|swamp|forge|temple|city, best on their own (10 s each). No browser needed.
// "same" is how much comes back identical across 16 seeds in one narrow band (an oscillator; the tests allow .5), "tone" the line in one take (6).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("./lib/sound-measure.cjs");
const SR = 32000;
const CONFIRMS = ["hit", "head", "kill"];
const [outDir, ...names] = process.argv.slice(2);
if (!outDir) { console.error("usage: node tools/sound-lab.mjs <outDir> [name|file.wav ...]"); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });

function readWav(file) { // 16-bit mono PCM, as the game writes it
  const b = fs.readFileSync(file), d = new Float32Array((b.length - 44) >> 1);
  for (let i = 0; i < d.length; i++) d[i] = b.readInt16LE(44 + i * 2) / 32768;
  return { d, sr: b.readUInt32LE(24) };
}
function writeWav(file, d, sr) {
  const b = Buffer.alloc(44 + d.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(d.length * 2, 40);
  for (let i = 0; i < d.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
}

let synth = null;
function load(name) {
  if (name.endsWith(".wav")) return { name: path.basename(name, ".wav"), ...readWav(name), ms: 0 };
  synth = synth || require("../js/02c-sfxsynth.js");
  const [base, kind] = name.split(":"), file = name.replace(":", "-");
  const take = seed => base === "bed" ? synth.bed(kind, { seed, sr: SR }) : CONFIRMS.includes(name) ? synth.confirm({ kind: name, seed, sr: SR }) : synth.fxNames.includes(base) ? synth.fx(base, { kind, T: 1.6, seed, sr: SR }) : synth.shot({ fam: name, pitch: 1, seed, sr: SR });
  const t0 = performance.now(), d = take(1), ms = performance.now() - t0;
  const same = M.repeats(Array.from({ length: 16 }, (_, i) => take(i + 1)), SR).ratio;
  writeWav(path.join(outDir, file + ".wav"), d, SR);
  return { name: file, d, sr: SR, ms, same };
}

// ---------- picture ----------
const FONT = { a: "25755", b: "65656", c: "34443", d: "65556", e: "74647", f: "74644", g: "34553", h: "55755", i: "72227", j: "11152", k: "55655", l: "44447", m: "57755", n: "65555", o: "25552", p: "65644", q: "25563", r: "65655", s: "34216", t: "72222", u: "55557", v: "55552", w: "55775", x: "55255", y: "55222", z: "71247", 0: "75557", 1: "26227", 2: "71747", 3: "71317", 4: "55711", 5: "74717", 6: "74757", 7: "71111", 8: "75757", 9: "75717", "-": "00700", ".": "00002", "_": "00007", " ": "00000" };
const W0 = 300, W1 = 620, W2 = 620, H = 120, GAP = 8, LABEL = 14, W = W0 + W1 + W2 + GAP * 4, ROW = H + LABEL + GAP;
const STOPS = [[0, 0, 4], [66, 10, 104], [147, 38, 103], [221, 81, 58], [252, 165, 10], [252, 255, 164]];
function heat(v) {
  const x = Math.max(0, Math.min(.9999, v)) * (STOPS.length - 1), i = x | 0, f = x - i;
  return [0, 1, 2].map(c => STOPS[i][c] + (STOPS[i + 1][c] - STOPS[i][c]) * f);
}
function picture(sounds) {
  const HT = ROW * sounds.length + GAP, px = Buffer.alloc(W * HT * 3, 24);
  const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < HT) { const o = (y * W + x) * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; } };
  const text = (s, x, y) => { for (const ch of s.toLowerCase()) { const g = FONT[ch] || FONT[" "]; for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (+g[r] & (4 >> c)) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) set(x + c * 2 + a, y + r * 2 + b, [235, 235, 235]); x += 8; } };
  const span = Math.max(.4, ...sounds.map(s => s.d.length / s.sr)); // one time axis for every row, so lengths compare
  const wave = (s, x0, y0, w, secs, mark) => {
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < H; y++) set(x0 + x, y0 + y, [8, 8, 12]);
      set(x0 + x, y0 + H / 2, [60, 60, 70]); set(x0 + x, y0, [90, 40, 40]); set(x0 + x, y0 + H - 1, [90, 40, 40]); // red edges = full scale
      if (mark && Math.floor(x * secs * 1000 / w / mark) !== Math.floor((x + 1) * secs * 1000 / w / mark)) for (let y = 0; y < H; y += 3) set(x0 + x, y0 + y, [50, 50, 60]);
      const a = Math.floor(x / w * secs * s.sr), b = Math.max(a + 1, Math.floor((x + 1) / w * secs * s.sr));
      if (a >= s.d.length) continue;
      let lo = 1, hi = -1;
      for (let i = a; i < b && i < s.d.length; i++) { lo = Math.min(lo, s.d[i]); hi = Math.max(hi, s.d[i]); }
      for (let y = Math.round((1 - hi) * (H - 1) / 2); y <= Math.round((1 - lo) * (H - 1) / 2); y++) set(x0 + x, y0 + y, [110, 205, 255]);
    }
  };
  sounds.forEach((s, row) => {
    const top = GAP + row * ROW, y0 = top + LABEL;
    text(s.name, GAP, top + 1);
    wave(s, GAP, y0, W0, .04, 10);
    wave(s, GAP * 2 + W0, y0, W1, span, 100);
    const size = 512, fr = M.frames(s.d, size, 64);
    let max = 1e-30;
    for (const p of fr) for (let k = 0; k < p.length; k++) max = Math.max(max, p[k]);
    const x0 = GAP * 3 + W0 + W1;
    for (let x = 0; x < W2; x++) {
      const at = x / W2 * span * s.sr, p = at < s.d.length ? fr[Math.min(fr.length - 1, Math.floor(at / 64))] : null;
      for (let y = 0; y < H; y++) {
        const hz = 50 * Math.pow(16000 / 50, 1 - y / (H - 1)), k = Math.min(size / 2 - 1, Math.max(1, hz * size / s.sr)), i = Math.floor(k);
        const v = p ? p[i] + (p[Math.min(size / 2 - 1, i + 1)] - p[i]) * (k - i) : 0;
        set(x0 + x, y0 + y, heat(p ? 1 + 10 * Math.log10(v / max + 1e-12) / 70 : 0)); // 70 dB from black to yellow
      }
    }
    for (const hz of [200, 2000]) { const y = Math.round((1 - Math.log(hz / 50) / Math.log(320)) * (H - 1)); for (let x = 0; x < W2; x += 6) set(x0 + x, y0 + y, [120, 120, 140]); }
  });
  return png(W, HT, px);
}
function png(w, h, rgb) {
  const table = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    let c = -1; for (const v of body) c = table[(c ^ v) & 255] ^ (c >>> 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE((c ^ -1) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ---------- run ----------
const sfx = require("../js/02c-sfxsynth.js");
const list = names.length ? names : [...sfx.families, ...CONFIRMS, ...sfx.fxNames];
const sounds = list.map(load);
fs.writeFileSync(path.join(outDir, "lab.png"), picture(sounds));
const pc = v => String(Math.round(v * 100)).padStart(3);
console.log("name       len_s  peak  rms200 attack_ms  to-30dB_ms  low% mid% high%  tone  at_Hz  same  render_ms");
for (const s of sounds) {
  const m = M.measure(s.d, s.sr);
  console.log([s.name.padEnd(10), (s.d.length / s.sr).toFixed(2).padStart(5), m.peak.toFixed(2).padStart(5), m.rms.toFixed(3).padStart(7), m.attack.toFixed(1).padStart(9), String(Math.round(m.decay)).padStart(11), "  " + pc(m.low), " " + pc(m.mid), " " + pc(m.high), m.tone.toFixed(1).padStart(7), String(Math.round(m.toneHz)).padStart(6), (s.same == null ? "-" : s.same.toFixed(2)).padStart(5), s.ms.toFixed(1).padStart(9)].join(" "));
}
console.log("wrote " + path.join(outDir, "lab.png"));
