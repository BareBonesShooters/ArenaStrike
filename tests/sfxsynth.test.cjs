"use strict";
// Gunshots and hit confirms (js/02c-sfxsynth.js) judged by numbers, since nobody runs them through a speaker here, and the wiring that plays them
// (the <sfx> block of js/02-render-audio.js, run on its own with stand-ins for the audio engine).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const M = require("../tools/lib/sound-measure.cjs");
const Sfx = require("../js/02c-sfxsynth.js");
const SRC = fs.readFileSync(path.join(__dirname, "..", "js", "02-render-audio.js"), "utf8");

const SR = 32000;
const BALLISTIC = ["pistol", "smg", "ar", "shot", "snip", "cannon", "pulse", "storm", "omega"];
const SCIFI = ["plasma", "arc", "rail", "coil", "aether", "laser"];
const ALL = [...BALLISTIC, ...SCIFI, "revolver"];
const CONFIRMS = ["hit", "head", "kill"];
const BOSS = ["toss", "spit", "stun", "dash"];
// everything else in the fight and the menu clicks, as the game calls it in RAW (the monster's spit is "glob": "spit" is the boss volley)
const WORLD = ["shell", "whizz", "rico", "boom", "step", "stepw", "steps", "land", "jump", "djump", "hurt", "ui", "hover", "tab", "lastr", "mclack"];
const BEASTS = ["roar", "growl", "claw", "mslam", "slam", "mrise", "mwind", "glob", "splat", "mdie", "cdie", "elite", "dig", "rift", "cstart", "dth"];
const RELOADS = ["pistol", "smg", "ar", "shot", "snip", "energy", "rail", "heavy"];
const BLADES = ["steel", "ring", "curve", "shing", "plasma", "fire", "flip", "heavy", "void", "star", "echo", "apex"];
const KNIFE = ["swing", "knthrow", "knhit", "stick"];
// every fx name, with the params the game gives it
const CUES = ["horn", "riser", "spd"];
// built by the synth, but nothing in the game plays them, so they are not baked
const UNUSED = ["rico", "shell"];
const VARIANTS = [...[...BOSS, ...WORLD, ...BEASTS, ...CUES].map(n => [n]),
  ...RELOADS.map(kind => ["reload", { kind, T: 1.6 }]), ["reload", { kind: "shot", T: 3.6, pitch: .6 }], ["reload", { kind: "pistol", T: .5, pitch: 1.5 }],
  ["dry", { kind: "pistol" }], ["dry", { kind: "energy", pitch: 1.4 }],
  ...KNIFE.flatMap(n => [[n, { kind: "steel" }], [n, { kind: "plasma", w: 1.5, pitch: .6 }]]),
  ...BLADES.map(kind => ["swing", { kind, w: .5, pitch: 1.4 }])];
const fx = (name, seed = 1, o) => Sfx.fx(name, { ...o, seed, sr: SR });
// a take from where it gets audible: a reload's first click comes late, and the one-take tone measure reads the first 200 ms
function fromOnset(d) { const h = M.peak(d) * .05; let i = 0; while (i < d.length && Math.abs(d[i]) < h) i++; return d.subarray(Math.max(0, i - 64)); }
const read = file => fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8");
const PITCHES = [.55, 1, 1.55]; // the lowest, the middle and the highest voice in the gun table
const shot = (fam, o = {}) => Sfx.shot({ fam, pitch: 1, seed: 1, sr: SR, ...o });
const confirm = (kind, seed = 1) => Sfx.confirm({ kind, seed, sr: SR });
// The beep guard, for a sound that can be rendered with any seed. make(seed) gives one take. Two measures, either of which fails it:
// something in a narrow band comes back identical take after take (an oscillator: noise never does), or one take has a line standing out of its spectrum.
const TAKES = 16;
function noBeep(make, what, from) {
  const takes = Array.from({ length: TAKES }, (_, i) => make(i + 1)), same = M.repeats(takes, SR);
  assert.ok(same.ratio <= .5, `${what}: ${Math.round(same.hz)} Hz at ${Math.round(same.ms)} ms repeats in every take (${same.ratio.toFixed(2)})`);
  for (const d of takes.slice(0, 3)) {
    const t = M.toneRatio(d, SR, from);
    assert.ok(t.ratio <= 6, `${what}: a line at ${Math.round(t.hz)} Hz stands ${t.ratio.toFixed(1)}x above its neighbourhood`);
  }
}
// an oscillator voice as the old tone() made it, mixed into a copy of d: `gain` is a sample amplitude
function osc(d, { f, f2 = f, dur, type = "sine", gain, at = 0 }) {
  const out = Float32Array.from(d), from = Math.round(at * SR), n = Math.round(dur * SR), A = Math.min(.003, dur * .2);
  let phase = 0;
  for (let i = 0; i < n && from + i < out.length; i++) {
    const t = i / SR; phase += f * Math.pow(f2 / f, t / dur) / SR;
    const p = phase % 1, w = type === "square" ? (p < .5 ? 1 : -1) : type === "triangle" ? 1 - 4 * Math.abs(p - .5) : Math.sin(2 * Math.PI * p);
    out[from + i] += gain * (t < A ? t / A : Math.pow(.0008 / gain, (t - A) / (dur - A))) * w;
  }
  return out;
}
const layers = (d, list) => list.reduce(osc, d);
// the old game baked its voices at gain 3 and then .8, so this is how loud a tone() gain really came out
const BAKED = 2.4;

test("the tone measure finds a beep in noise and not in noise alone", () => {
  let a = 1; const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647 * 2 - 1;
  const noise = Float32Array.from({ length: 6400 }, () => rnd() * .2), beep = noise.map((v, i) => v + .3 * Math.sin(2 * Math.PI * 1500 * i / SR));
  assert.ok(M.toneRatio(noise, SR).ratio <= 6);
  assert.ok(M.toneRatio(beep, SR).ratio > 50);
});

test("the repeat measure finds what comes back in every take and ignores noise", () => {
  let a = 1; const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647 * 2 - 1;
  const noise = Array.from({ length: TAKES }, () => Float32Array.from({ length: 6400 }, () => rnd() * .2));
  assert.ok(M.repeats(noise, SR).ratio <= .5);
  const beep = noise.map(d => d.map((v, i) => v + .1 * Math.sin(2 * Math.PI * 1500 * i / SR))), r = M.repeats(beep, SR);
  assert.ok(r.ratio > .8 && Math.abs(r.hz - 1500) < 130, JSON.stringify(r));
  assert.throws(() => M.repeats(noise.slice(0, 2), SR), "two takes cannot tell");
});

test("every voice a gun can have has a shot", () => {
  const a = SRC.indexOf("const GVOICE="), b = SRC.indexOf("function gunLive(");
  const ctx = vm.createContext({ SfxSynth: Sfx });
  vm.runInContext(SRC.slice(a, b) + "\nthis.GVOICE=GVOICE;this.gunVoice=gunVoice;", ctx);
  for (const n of Object.keys(ctx.GVOICE)) assert.ok(ALL.includes(ctx.gunVoice({ n }).f) && ctx.gunVoice({ n }).f === ctx.GVOICE[n][0], n + " keeps its family");
  const traits = [{ coil: 1 }, { glow: 1, scope: 1 }, { glow: 1 }, { pel: 6 }, { scope: 1 }, { multi: 1 }, { glow: 1, st: 1 }, { a: 1, t: .05 }, { a: 1, t: .2 }, {}];
  traits.forEach((t, i) => assert.ok(Sfx.families.includes(ctx.gunVoice({ n: "new gun " + i, ...t }).f)));
  assert.deepEqual([...Sfx.families].sort(), [...ALL].sort());
});

test("peak is between 0.7 and 1 for every family", () => {
  for (const f of ALL) for (const pitch of PITCHES) {
    const d = shot(f, { pitch }), p = M.peak(d);
    assert.ok(d instanceof Float32Array && d.every(Number.isFinite), f + " is finite samples");
    assert.ok(p >= .7 && p <= 1, `${f} at ${pitch}: peak ${p}`);
    assert.ok(Math.abs(d[d.length - 1]) < .002, f + " ends in silence, no click");
  }
});

test("ballistic shots reach half peak within 3 ms", () => {
  for (const f of BALLISTIC) for (const pitch of PITCHES) assert.ok(M.attackMs(shot(f, { pitch }), SR) <= 3, `${f} at ${pitch}`);
});

test("no beep in any gun or confirm", () => {
  for (const f of ALL) for (const pitch of PITCHES) noBeep(seed => shot(f, { pitch, seed, extra: 1 }), `${f} at ${pitch}`);
  for (const k of CONFIRMS) noBeep(seed => confirm(k, seed), k);
});

test("the guard rejects the old pistol and SMG oscillator layers", () => {
  const brass = [[4200, 3600, .05, .03, .22], [3100, 2800, .07, .025, .28], [5200, 4800, .04, .02, .35]].map(([f, f2, dur, g, at]) => ({ f, f2, dur, at, gain: g * .9 * BAKED }));
  const pistol = [{ f: 260, f2: 68, dur: .09, type: "square", gain: .16 * BAKED }, { f: 1700, f2: 700, dur: .025, type: "square", gain: .06 * BAKED }];
  const smg = [{ f: 330, f2: 110, dur: .055, type: "square", gain: .09 * BAKED }, { f: 2400, f2: 900, dur: .015, type: "square", gain: .04 * BAKED }];
  for (const [fam, what, list] of [["pistol", "pistol", [...pistol, ...brass]], ["smg", "smg", [...smg, ...brass]], ["pistol", "brass alone", brass]])
    assert.throws(() => noBeep(seed => layers(shot(fam, { seed }), list), what), /repeats in every take|a line at/, what);
});

test("the guard rejects a 120 ms beep 10 dB under the peak of the AR or the sniper", () => {
  for (const fam of ["ar", "snip"]) for (const f of [500, 1000, 2500, 7000]) for (const at of [0, .05])
    assert.throws(() => noBeep(seed => {
      const d = shot(fam, { seed }), out = Float32Array.from(d), a = M.peak(d) * Math.pow(10, -10 / 20), from = Math.round(at * SR);
      for (let i = 0; i < .12 * SR; i++) out[from + i] += a * Math.min(1, i / 96, (.12 * SR - i) / 160) * Math.sin(2 * Math.PI * f * i / SR);
      return out;
    }, fam), /repeats in every take|a line at/, `${fam} ${f} Hz at ${at}`);
});

test("the guard rejects the old hit beeps on the kill", () => {
  for (const [f, f2, dur, g] of [[900, 600, .05, .06], [1100, 700, .04, .05]])
    assert.throws(() => noBeep(seed => osc(confirm("kill", seed), { f, f2, dur, type: "square", gain: g * BAKED }), "kill"), /repeats in every take|a line at/, f + " Hz");
});

test("grenade, boss volley, stagger and charge have their own noise-built sounds", () => {
  for (const n of BOSS) {
    const d = fx(n);
    assert.ok(d instanceof Float32Array && d.every(Number.isFinite), n);
    assert.ok(M.peak(d) >= .35 && M.peak(d) <= 1, `${n}: peak ${M.peak(d)}`);
    assert.ok(d.length <= 1.3 * SR && Math.abs(d[d.length - 1]) < .002, n + " is short and ends in silence");
    assert.deepEqual(fx(n, 7), fx(n, 7));
    assert.notDeepEqual(fx(n, 7), fx(n, 8));
    noBeep(seed => fx(n, seed), n);
  }
  assert.ok(M.bands(fx("toss"), SR).low < .15, "a throw has no boom");
  assert.ok(M.decayMs(fx("stun"), SR) >= 2 * M.decayMs(confirm("kill"), SR), "the stagger sags far longer than a kill thud");
  const dash = fx("dash"), win = .05 * SR;
  assert.ok(M.rms(dash, .25 * SR, .25 * SR + win) > M.rms(dash, .08 * SR, .08 * SR + win), "the charge builds up");
});

test("the throw and the boss no longer borrow the rifle or the kill thud", () => {
  const modes = read("06-game-modes.js"), hud = read("07-actions-update-hud.js");
  const line = (src, mark) => { const l = src.split("\n").find(x => x.includes(mark)); assert.ok(l, mark); return l; };
  assert.match(line(hud, 'flash("Grenade!"'), /snd\("toss"/);
  assert.match(modes.slice(modes.indexOf("function bossNova("), modes.indexOf("function bossNova(") + 1200), /snd\("bspit"/);
  assert.match(line(modes, "e.stun=4.2"), /snd\("bstun"/);
  assert.match(line(modes, 'e.at==="dash"'), /snd\("bdash"/);
  for (const src of [line(hud, 'flash("Grenade!"'), line(modes, "e.stun=4.2"), line(modes, 'e.at==="dash"'), line(modes, 'ringFx(p.x,p.z,5+r*1.5')]) assert.doesNotMatch(src, /snd\("(sh|kill)"/);
  assert.match(modes, /sndAt\("sh",p\.x/, "bots still shoot a rifle");
});

test("the guard rejects a 120 ms beep 10 dB under the peak of the kill", () => {
  for (const f of [500, 1000, 2500, 7000]) for (const at of [0, .05])
    assert.throws(() => noBeep(seed => {
      const d = confirm("kill", seed), out = Float32Array.from(d), a = M.peak(d) * Math.pow(10, -10 / 20), from = Math.round(at * SR);
      for (let i = 0; i < .12 * SR; i++) out[from + i] += a * Math.min(1, i / 96, (.12 * SR - i) / 160) * Math.sin(2 * Math.PI * f * i / SR);
      return out;
    }, "kill"), /repeats in every take|a line at/, `${f} Hz at ${at}`);
});

// ---------- the rest of the fight ----------
test("every fx name is covered here", () => {
  assert.deepEqual([...Sfx.fxNames].sort(), [...new Set(VARIANTS.map(v => v[0]))].sort());
});

test("every fx is finite, peaks in range, ends in silence, follows its seed and has no beep", () => {
  for (const [n, o] of VARIANTS) {
    const what = n + " " + JSON.stringify(o || {}), d = fx(n, 1, o), p = M.peak(d);
    assert.ok(d instanceof Float32Array && d.every(Number.isFinite), what);
    assert.ok(p >= .1 && p <= 1, `${what}: peak ${p}`);
    assert.ok(Math.abs(d[d.length - 1]) < .002, what + " ends in silence");
    assert.ok(d.length <= (o && o.T ? o.T + .3 : 2.5) * SR, what + " is short");
    assert.deepEqual(fx(n, 7, o), fx(n, 7, o), what);
    assert.notDeepEqual(fx(n, 7, o), fx(n, 8, o), what);
    noBeep(seed => fromOnset(fx(n, seed, o)), what);
  }
});

test("any fx renders in under 40 ms, so a first play before its bake does not hitch", () => {
  for (const [n, o] of VARIANTS) {
    fx(n, 2, o); // warm
    const t0 = performance.now(); fx(n, 3, o);
    assert.ok(performance.now() - t0 < 40, `${n}: ${(performance.now() - t0).toFixed(1)} ms`);
  }
});

test("footsteps are over fast: 30 dB down within 200 ms", () => {
  for (const n of ["step", "stepw", "steps"]) for (let seed = 1; seed <= 5; seed++) {
    const t = M.decayMs(fx(n, seed), SR);
    assert.ok(t <= 200, `${n}: ${t} ms`);
  }
});

test("the three surfaces differ: wood knocks in the middle, snow crunches high, dirt thuds low", () => {
  const [dirt, wood, snow] = ["step", "stepw", "steps"].map(n => M.bands(fx(n), SR));
  assert.ok(snow.high > dirt.high + .3 && snow.high > wood.high + .3, "snow is the brightest");
  assert.ok(wood.mid > dirt.mid + .2, "wood knocks");
  assert.ok(dirt.low > snow.low + .3, "dirt thuds");
});

test("an explosion has most of its energy below 400 Hz", () => {
  for (let seed = 1; seed <= 5; seed++) assert.ok(M.below(fx("boom", seed), SR, 400) > .6, "seed " + seed);
});

test("a reload is spread over its reload time and the last action comes near the end", () => {
  for (const kind of RELOADS) for (const T of [1, 2.5]) {
    const d = fx("reload", 1, { kind, T }), loud = (a, b) => M.peak(d.subarray(Math.round(a * T * SR), Math.round(b * T * SR)));
    assert.ok(loud(0, .25) > .1 * M.peak(d), `${kind} ${T}: starts`);
    assert.ok(loud(.75, 1) > .25 * M.peak(d), `${kind} ${T}: ends with the action closing`);
  }
});

test("a monster's death falls and the corrupted one is longer; a knife swing swells before it cuts", () => {
  assert.ok(M.decayMs(fx("cdie"), SR) > M.decayMs(fx("mdie"), SR) + 200);
  const s = fx("swing", 1, { kind: "steel" });
  assert.ok(M.attackMs(s, SR) > 25, "a swoosh, not a click");
});

test("the war horn is blown: it swells in, holds, and sits low", () => {
  for (let seed = 1; seed <= 3; seed++) {
    const d = fx("horn", seed), top = Math.max(...[.1, .2, .3, .4].map(t => M.rms(d, t * SR, (t + .1) * SR)));
    assert.ok(M.attackMs(d, SR) > 25, "breath first, not a switch");
    assert.ok(M.rms(d, .45 * SR, .55 * SR) > .5 * top, "held");
    assert.ok(M.below(d, SR, 2000) > .85);
    assert.ok(M.decayMs(d, SR) > 700 && M.decayMs(d, SR) < 1500);
  }
});

test("the riser swells and brightens into the wave; the speed pickup is a short whoosh", () => {
  const high = (d, from, to) => M.bands(d.subarray(from * SR, to * SR), SR).high;
  for (let seed = 1; seed <= 3; seed++) {
    const r = fx("riser", seed), w = fx("spd", seed);
    assert.ok(M.rms(r, .65 * SR, .85 * SR) > 2.5 * M.rms(r, .1 * SR, .3 * SR), "swells");
    assert.ok(high(r, .65, .85) > high(r, .1, .3) + .15, "brightens");
    assert.ok(M.attackMs(w, SR) > 25, "a whoosh, not a click");
    assert.ok(M.decayMs(w, SR) < 500);
  }
});

test("sounds nothing plays are not baked, and the waves monsters are baked before a fight", () => {
  const { ctx } = wiring();
  for (const k of UNUSED) assert.ok(!ctx.RAW[k], k);
  const list = name => new RegExp("^const " + name + "=.*$", "m").exec(SRC)[0];
  for (const k of UNUSED) assert.ok(!list("COMBATSND").includes('"' + k + '"'), k);
  for (const k of ["horn", "riser", "claw", "mwind", "mslam", "mrise", "splat", "spit", "mdie", "cdie", "elite"]) assert.ok(list("MODESND").includes('"' + k + '"'), k);
});

test("hurt, the monsters and the rest are no longer oscillator beeps in the game", () => {
  const { ctx } = wiring();
  for (const k of [...WORLD.filter(n => !UNUSED.includes(n)), ...BEASTS.filter(n => n !== "glob"), ...CUES, "spit"]) {
    assert.ok(ctx.RAW[k], k + " comes from the synth");
    for (const line of SRC.match(new RegExp("^" + k + ":.*$", "gm")) || []) assert.doesNotMatch(line, /tone\(|sq\(|nz\(/, k + " has no second definition");
  }
  for (const [a, b] of [["function gunLive(", "// knives:"], ["function knLive(", "// ---------- sound library"]])
    assert.doesNotMatch(SRC.slice(SRC.indexOf(a), SRC.indexOf(b)), /tone\(|nz\(|clk\(/, a);
  assert.doesNotMatch(SRC, /\bconst (GR|KACC)=/);
});

test("reload, dry fire and the knife are baked raw from the synth, and play the same way before the bake", () => {
  const { ctx, log } = wiring(), g = { n: "Pistol", fam: "pistol" }, k = { n: "Katana" };
  ctx.gunBake(g); ctx.knBake(k);
  const jobs = log.jobs.filter(j => /^(r|d|n):/.test(j.key));
  assert.equal(jobs.length, 8, "reload, dry, swing twice, throw, hit twice, stick");
  for (const j of jobs) assert.ok(j.o.raw && j.fn() instanceof Float32Array, j.key);
  assert.deepEqual([...new Set(log.rendered.map(r => r.name))].sort(), ["dry", "knhit", "knthrow", "reload", "stick", "swing"]);
  assert.equal(log.rendered.find(r => r.name === "swing").kind, "shing");
  log.started.length = log.rendered.length = 0;
  for (const m of ["rl", "dry"]) ctx.gunSnd(g, m);
  for (const m of ["swing", "throw", "hit", "stick"]) { ctx.knSnd(k, m); ctx.knSnd(k, m); }
  assert.equal(log.started.length, 10);
  assert.equal(log.rendered.length, 6, "each rendered once");
});

test("a shorter reload (power-up) plays the reload faster", () => {
  const { ctx, log } = wiring();
  ctx.gunSnd({ n: "Pistol", fam: "pistol" }, "rl", 1, 1.25); // gT is 1.5 in this harness
  assert.equal(log.started[0].playbackRate.value, 1.2);
});

test("the spitters and the boss volley make their own sound, never a gun or a hit", () => {
  const modes = read("06-game-modes.js"), at = modes.indexOf("function spit("), own = modes.slice(at, modes.indexOf("function projStep(", at));
  assert.match(own, /snd\("spit"/);
  assert.doesNotMatch(own, /gunSnd|snd\("(sh|kill|kc|hit|head)"/);
  const volley = modes.split("\n").find(l => l.includes('e.at==="dash"'));
  assert.match(volley, /spit\(p\.x/, "the volley branch goes through spit()");
  assert.doesNotMatch(volley, /gunSnd|snd\("(sh|kill|kc|hit|head)"/);
});

// ---------- the ceiling ----------
// stand-ins for audio nodes that remember what they are connected to
function fakeContext() {
  const node = kind => ({ kind, to: [], gain: { value: 1 }, frequency: { value: 0, setTargetAtTime() {} }, connect(n) { this.to.push(n); }, disconnect() { this.to = []; } });
  return { currentTime: 0, destination: node("destination"), createGain: () => node("gain"), createBiquadFilter: () => node("filter"), createWaveShaper: () => node("shaper") };
}
const paths = n => n.kind === "destination" ? [[n]] : n.to.flatMap(m => paths(m).map(p => [n, ...p]));
function ceiling() {
  const a = SRC.indexOf("// <ceil>"), b = SRC.indexOf("// </ceil>"), m = SRC.indexOf("function muffle("), e = SRC.indexOf("\n", SRC.indexOf("try{const H=window.Howler", m));
  assert.ok(a >= 0 && b > a, "js/02-render-audio.js holds a <ceil> block");
  const ac = fakeContext(), master = ac.createGain(); master.connect(ac.destination);
  const ctx = vm.createContext({ window: { Howler: { ctx: ac, masterGain: master } }, AC: null, LPF: null, HLP: null, Math, Float32Array });
  vm.runInContext(SRC.slice(a, b) + SRC.slice(m, e) + "\nthis.outCeil=outCeil;this.howlerOut=howlerOut;this.muffle=muffle;", ctx);
  return { ctx, ac, master };
}

test("every Howler sound leaves through the ceiling, with and without the low-health muffle", () => {
  for (const hurtFirst of [false, true]) {
    const { ctx, master } = ceiling();
    if (hurtFirst) ctx.muffle(1);
    ctx.howlerOut(); ctx.howlerOut();
    ctx.muffle(1); ctx.muffle(0);
    const all = paths(master);
    assert.equal(all.length, 1, "one way out");
    assert.deepEqual(all[0].map(n => n.kind), ["gain", "filter", "gain", "shaper", "destination"]);
  }
  assert.match(SRC, /LPF\.connect\(outCeil\(AC\)\)/, "the live synth too");
  assert.match(SRC, /new Howl\(.*howlerOut\(\)|howlerOut\(\);SB\.h\[key\]=x/, "and the ceiling is in place once a sound is baked");
});

test("full auto and six bots at full volume stay at or under 1, and one shot is untouched", () => {
  const { ctx, ac } = ceiling(), pre = ctx.outCeil(ac), shaper = pre.to[0], curve = shaper.curve;
  const out = v => { const x = Math.max(-1, Math.min(1, v * pre.gain.value)), at = (x + 1) / 2 * (curve.length - 1), i = Math.min(curve.length - 2, at | 0); return curve[i] + (curve[i + 1] - curve[i]) * (at - i); };
  const mix = new Float32Array(SR * 2), add = (d, at, v) => { for (let i = 0; i < d.length && at + i < mix.length; i++) mix[at + i] += d[i] * v; };
  const ar = shot("ar"), bot = shot("ar", { pitch: .9, seed: 5 }).map(x => x * .6);
  for (let t = 0; t < 1.8; t += .09) add(ar, Math.round(t * SR), .75);
  for (let n = 0; n < 6; n++) for (let t = 0; t < 1.6; t += .4) add(bot, Math.round(t * SR), .6); // all six at the same instant, the worst case
  assert.ok(M.peak(mix) > 1.2, "this mix would clip on its own: " + M.peak(mix));
  assert.ok(mix.every(v => Math.abs(out(v)) <= 1), "and does not after the ceiling");
  for (const v of [-.8, -.5, 0, .25, .75, .8]) assert.ok(Math.abs(out(v) - v) < 1e-3, "quiet stays as it was: " + v);
  assert.equal(shaper.oversample || "none", "none", "oversampling could overshoot");
});

test("pistol and smg fall 30 dB within 400 ms, sniper and cannon take at least 500 ms", () => {
  for (const [f, pitches] of [["pistol", [1, 1.3]], ["smg", [.82, 1, 1.55]]]) for (const pitch of pitches) {
    const t = M.decayMs(shot(f, { pitch, extra: 1 }), SR);
    assert.ok(t <= 400, `${f} at ${pitch}: ${t} ms`);
  }
  for (const f of ["snip", "cannon"]) {
    const t = M.decayMs(shot(f), SR);
    assert.ok(t >= 500 && t <= 900, `${f}: ${t} ms, long but not a wash`);
  }
});

test("shotgun has a larger share below 200 Hz than smg", () => {
  assert.ok(M.bands(shot("shot"), SR).low > M.bands(shot("smg"), SR).low + .1);
});

test("same seed gives identical samples, different seed differs", () => {
  for (const f of ALL) {
    assert.deepEqual(shot(f, { seed: 9 }), shot(f, { seed: 9 }));
    assert.notDeepEqual(shot(f, { seed: 9 }), shot(f, { seed: 10 }));
  }
  for (const k of CONFIRMS) { assert.deepEqual(confirm(k, 5), confirm(k, 5)); assert.notDeepEqual(confirm(k, 5), confirm(k, 6)); }
});

test("one shot renders in under 25 ms", () => {
  for (const f of ALL) {
    shot(f, { burst: 1 }); // warm
    const t0 = performance.now(); shot(f, { seed: 3, burst: 1 });
    assert.ok(performance.now() - t0 < 25, `${f}: ${(performance.now() - t0).toFixed(1)} ms`);
  }
});

test("a burst gun has a second shot 45 ms after the first", () => {
  const one = shot("smg"), two = shot("smg", { burst: 1 }), at = Math.round(SR * .045), len = Math.round(SR * .008);
  assert.ok(M.rms(two, at, at + len) > 1.5 * M.rms(one, at, at + len));
});

test("hit, headshot and kill are short and differ: the headshot is the brightest, the kill the heaviest", () => {
  const [hit, head, kill] = CONFIRMS.map(k => confirm(k));
  for (const d of [hit, head, kill]) { assert.ok(M.peak(d) <= 1 && M.peak(d) >= .4); assert.ok(M.attackMs(d, SR) <= 5); }
  assert.ok(M.decayMs(hit, SR) <= 150 && M.decayMs(head, SR) <= 200 && M.decayMs(kill, SR) <= 350);
  assert.ok(M.decayMs(kill, SR) > M.decayMs(hit, SR));
  assert.ok(M.bands(head, SR).high > M.bands(hit, SR).high + .2 && M.bands(head, SR).high > M.bands(kill, SR).high + .2);
  assert.ok(M.bands(kill, SR).low > M.bands(head, SR).low + .2);
});

// ---------- wiring ----------
function wiring({ audio = true, baked = false } = {}) {
  const a = SRC.indexOf("// <sfx>"), b = SRC.indexOf("// </sfx>");
  assert.ok(a >= 0 && b > a, "js/02-render-audio.js holds a <sfx> block");
  const log = { started: [], jobs: [], rendered: [], plays: [] };
  const ac = {
    currentTime: 0,
    createBuffer: (c, n, sr) => { const d = new Float32Array(n); return { sampleRate: sr, length: n, getChannelData: () => d }; },
    createBufferSource: () => { const s = { playbackRate: { value: 1 }, connect() {}, start() { log.started.push(s); } }; return s; },
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
  };
  const spy = new Proxy(Sfx, { get: (t, k) => typeof t[k] === "function" ? (a, o) => { log.rendered.push(typeof a === "string" ? { fn: k, name: a, ...o } : { fn: k, ...a }); return t[k](a, o); } : t[k] });
  const ctx = vm.createContext({
    SfxSynth: spy, SND: {}, DL: 0, Math, Float32Array,
    actx: () => audio ? ac : null, OUT: () => ({}),
    bq: (key, dur, fn, o) => log.jobs.push({ key, fn, o }),
    bplay: keys => { log.plays.push(keys); return baked; }, SDUR: {},
    Echo: { send() {} }, SB: { on: true },
    hashS: s => s.length, gunVoice: g => ({ f: g.fam, p: 1, x: 0, b: g.burst || 0 }),
    gunLive: null, gT: () => 1.5,
  });
  const live = SRC.slice(SRC.indexOf("function gunLive("), SRC.indexOf("// knives:"));
  const knives = SRC.slice(SRC.indexOf("// knives:"), SRC.indexOf("// ---------- sound library"));
  const bake = SRC.slice(SRC.indexOf("function gunBake("), SRC.indexOf("function snd("));
  const rlf = SRC.split("\n").find(l => l.startsWith("const RLF="));
  vm.runInContext(rlf + "\n" + live + knives + SRC.slice(a, b) + bake + "\nthis.RAW=RAW;this.gunSnd=gunSnd;this.gunBake=gunBake;this.knSnd=knSnd;this.knBake=knBake;", ctx);
  return { ctx, log, ac };
}

test("a gun fired before it is baked plays the new shot at once and renders it only once", () => {
  const { ctx, log } = wiring(), g = { n: "Burst SMG", fam: "smg", burst: 1 };
  ctx.gunSnd(g, "fire"); ctx.gunSnd(g, "fire");
  assert.equal(log.started.length, 2);
  assert.equal(log.started[0].buffer, log.started[1].buffer);
  assert.equal(log.rendered.length, 1, "full-auto does not re-render");
  assert.equal(log.rendered[0].burst, 1);
  assert.ok(log.jobs.some(j => j.key === "f0:Burst SMG"), "and its bake is queued");
});

test("the two baked variants of a gun are raw shots that differ", () => {
  const { ctx, log } = wiring();
  ctx.gunBake({ n: "Pistol", fam: "pistol" });
  const [a, b] = ["f0:Pistol", "f1:Pistol"].map(k => log.jobs.find(j => j.key === k));
  assert.ok(a.o.raw && b.o.raw, "baked as they are, not through the compressor");
  assert.notDeepEqual(a.fn(), b.fn());
  assert.deepEqual(log.rendered.map(r => r.fn), ["shot", "shot"]);
});

test("hit, head, kill, the kill chime and bot shots come from the synth, baked and live", () => {
  const { ctx, log } = wiring();
  for (const k of ["hit", "head", "kill", "kc", "sh", "toss", "bspit", "bstun", "bdash"]) {
    assert.ok(ctx.RAW[k]() instanceof Float32Array, k);
    ctx.SND[k](.5, 1.26);
  }
  assert.equal(log.started.length, 9);
  assert.deepEqual(log.rendered.filter(r => r.fn === "fx").map(r => r.name).sort(), [...BOSS, ...BOSS].sort());
  assert.equal(log.started[0].playbackRate.value, 1.26);
});

test("with no audio context nothing renders and nothing throws", () => {
  const { ctx, log } = wiring({ audio: false });
  ctx.gunSnd({ n: "Pistol", fam: "pistol" }, "fire");
  ctx.SND.hit(1);
  assert.equal(log.started.length + log.rendered.length, 0);
});

test("bake() takes a raw job's samples without an offline context", () => {
  assert.match(SRC, /if\(o\.raw\)/);
});

test("no square or saw beep is left in the gun or confirm sounds", () => {
  assert.doesNotMatch(SRC, /\bconst GF=/);
  for (const k of ["hit", "head", "kill", "kc", "sh", "toss", "bspit", "bstun", "bdash", "ktick"]) {
    const own = SRC.match(new RegExp("^" + k + ":.*$", "gm")) || [];
    for (const line of own) assert.doesNotMatch(line, /tone\(|sq\(/, k);
  }
  assert.doesNotMatch(SRC, /SND\.kill=v=>\{_k0/);
});

// ---------- map beds ----------
const BEDS = ["wind", "forest", "swamp", "forge", "temple", "city"];
const bedTakes = {}, bed = k => bedTakes[k] || (bedTakes[k] = Sfx.bed(k, { seed: 1, sr: SR, secs: 10 }));
const windows = (d, ms = 50) => { const w = Math.round(SR * ms / 1000), out = []; for (let i = 0; i + w <= d.length; i += w) out.push(M.rms(d, i, i + w)); return out; };
const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.floor(q * (list.length - 1))];

test("every map with an echo has a bed, and every bed has a map", () => {
  const table = SRC.match(/const Echo=[\s\S]*?const P=\{([\s\S]*?)\};/)[1];
  const maps = [...table.matchAll(/(\w+):\[/g)].map(m => m[1]);
  assert.ok(maps.length >= 16 && maps.includes("lv_temple"), maps.join(" "));
  assert.deepEqual(Object.keys(Sfx.bedMaps).sort(), [...maps].sort());
  for (const k of maps) assert.ok(BEDS.includes(Sfx.bedFor(k)), k);
  assert.deepEqual([...new Set(maps.map(Sfx.bedFor))].sort(), [...BEDS].sort());
  assert.ok(BEDS.includes(Sfx.bedFor("no_such_map")));
});

for (const kind of BEDS) {
  test(`${kind} bed: ten quiet seconds, under the steps and the guns`, () => {
    const d = bed(kind);
    assert.equal(d.length, 10 * SR);
    assert.ok(d.every(Number.isFinite));
    assert.ok(M.peak(d) < .5);
    // played at BED_VOL = .5: below an enemy's step at half volume, and far below a shot
    const played = M.rms(d) * .5;
    assert.ok(played > .004 && played < .012, `plays at rms ${played.toFixed(4)}`);
    assert.ok(played < .5 * M.rms(fx("step")) && played < .25 * M.rms(shot("pistol")));
    assert.ok(M.peak(d) * .5 < .7 * M.peak(fx("step")), `peak ${M.peak(d).toFixed(3)}`);
    assert.ok(quantile(windows(d), .05) > .15 * M.rms(d), "it never drops out to silence");
  });

  test(`${kind} bed loops without a seam`, () => {
    const d = bed(kind), n = d.length, steps = new Float32Array(n - 1);
    for (let i = 1; i < n; i++) steps[i - 1] = Math.abs(d[i] - d[i - 1]);
    assert.ok(Math.abs(d[0] - d[n - 1]) <= quantile(steps, .5), "the jump from the end to the start");
    // no fade in or out at the ends: both are as loud as the loop's quiet parts at least
    const quiet = quantile(windows(d), .05) * .8, w = SR / 20;
    assert.ok(M.rms(d, 0, w) >= quiet && M.rms(d, n - w, n) >= quiet);
  });

  // lines are looked for from 700 Hz: below that the dark body of a bed rolls off so steeply that the slope itself reads as one
  test(`${kind} bed holds no beep`, () => noBeep(seed => Sfx.bed(kind, { seed, sr: SR, secs: 4 }), kind, 700));
}

test("the bed guard rejects a quiet beep in the darkest and the busiest bed", () => {
  for (const kind of ["forge", "forest"]) {
    const make = seed => layers(Sfx.bed(kind, { seed, sr: SR, secs: 4 }), [{ f: 1500, dur: .5, gain: .03 }]);
    assert.throws(() => noBeep(make, kind, 700), undefined, kind);
  }
});

test("a bed is the same for a seed, differs between kinds, and can be built in slices", () => {
  const o = { seed: 3, sr: 22050, secs: 4 };
  assert.deepEqual(Sfx.bed("forest", o), Sfx.bed("forest", o));
  assert.equal(Sfx.bed("forest", o).length, 4 * 22050);
  assert.notDeepEqual(Sfx.bed("wind", o), Sfx.bed("city", o));
  const it = Sfx.bedSteps("temple", o);
  let r = it.next(), pauses = 0;
  while (!r.done) { pauses++; r = it.next(); }
  assert.ok(pauses >= 4, `${pauses} pauses`);
  assert.deepEqual(r.value, Sfx.bed("temple", o));
});

// the <bed> block of js/02-render-audio.js with stand-ins: one Howl per loaded bed
function bedRig({ on = true, hold = false, state = "running", gfx = 1, vol = .7, evol = 1 } = {}) {
  const a = SRC.indexOf("// <bed>"), b = SRC.indexOf("// </bed>");
  assert.ok(a >= 0 && b > a, "js/02-render-audio.js holds a <bed> block");
  const log = { howls: [], built: [], timers: [] };
  const classes = new Set(["playing"]);
  class Howl {
    constructor(o) { this.o = o; this.plays = []; this.stopped = []; this.unloaded = false; this.vols = []; log.howls.push(this); }
    play() { const id = this.plays.length + 1; this.plays.push(id); return id; }
    volume(v) { this.vols.push(v); }
    fade(from, to) { this.vols.push(to); }
    stop(id) { this.stopped.push(id); }
    unload() { this.unloaded = true; }
  }
  const ctx = vm.createContext({
    SfxSynth: { bedFor: Sfx.bedFor, *bedSteps(kind, o) { log.built.push({ kind, ...o }); yield; return new Float32Array(16); } },
    SB: { on, hold }, S: { gfx, vol, evol }, Echo: { key: "meadow" }, Tune: { n: (k, d) => d }, Howl, Howler: { ctx: { state } },
    document: { hidden: false, body: { classList: { contains: c => classes.has(c) } } },
    slicedRun: async gen => { while (!gen.next().done) await null; },
    wavOf: async () => "blob:bed", URL: { revokeObjectURL() {} }, howlerOut() {}, setTimeout: f => log.timers.push(f), Math,
  });
  vm.runInContext(SRC.slice(a, b) + "\nthis.Bed=Bed;", ctx);
  // a tick of the game's timer, then whatever it started; a finished Howl reports itself loaded
  const tick = async () => {
    ctx.Bed.sync(); await new Promise(r => setImmediate(r));
    for (const h of log.howls) if (!h.loaded) { h.loaded = true; h.o.onload(); }
    ctx.Bed.sync(); for (const f of log.timers.splice(0)) f();
  };
  return { ctx, log, classes, tick };
}

test("the current map's bed loops once while playing", async () => {
  const { ctx, log, tick } = bedRig();
  await tick(); await tick(); await tick();
  assert.equal(log.built.length, 1);
  assert.equal(log.built[0].kind, "forest");
  assert.equal(log.built[0].secs, 10);
  assert.equal(log.howls.length, 1);
  assert.equal(log.howls[0].o.loop, true);
  assert.equal(log.howls[0].plays.length, 1);
  assert.equal(log.howls[0].vols.at(-1), .5);
  assert.equal(ctx.Bed.kind, "forest");
});

test("another map unloads the old bed; a map of the same kind keeps it", async () => {
  const { ctx, log, tick } = bedRig();
  await tick();
  ctx.Echo.key = "autumn"; await tick();
  assert.equal(log.howls.length, 1);
  ctx.Echo.key = "lv_forge"; await tick();
  assert.ok(log.howls[0].unloaded);
  assert.deepEqual(log.built.map(b => b.kind), ["forest", "forge"]);
  assert.equal(log.howls[1].plays.length, 1);
});

test("the bed stops in a menu, when muted and in a hidden tab, and comes back without rebuilding", async () => {
  for (const [what, set] of [["menu", (c, cl, q) => q ? cl.delete("playing") : cl.add("playing")],
    ["mute", (c, cl, q) => { c.S.vol = q ? 0 : .7; }], ["hidden", (c, cl, q) => { c.document.hidden = q; }]]) {
    const { ctx, log, classes, tick } = bedRig();
    await tick();
    set(ctx, classes, true); await tick(); await tick();
    assert.deepEqual(log.howls[0].stopped, [1], what);
    set(ctx, classes, false); await tick();
    assert.equal(log.howls[0].plays.length, 2, what);
    assert.equal(log.built.length, 1, what);
  }
});

test("no bed is built on Potato, in menus, muted, before the game is playable or without offline audio", async () => {
  for (const o of [{ gfx: 4 }, { vol: 0 }, { hold: true }, { on: false }]) {
    const { log, tick } = bedRig(o);
    await tick();
    assert.equal(log.built.length + log.howls.length, 0, JSON.stringify(o));
  }
  const menu = bedRig(); menu.classes.delete("playing"); await menu.tick();
  assert.equal(menu.log.built.length, 0);
});

test("switching to Potato unloads the bed, and locked audio queues no play", async () => {
  const { ctx, log, tick } = bedRig();
  await tick();
  ctx.S.gfx = 4; await tick();
  assert.ok(log.howls[0].unloaded);
  const locked = bedRig({ state: "suspended" });
  await locked.tick(); await locked.tick();
  assert.equal(locked.log.howls[0].plays.length, 0);
});

test("the game's timer drives the bed", () => {
  assert.match(SRC, /setInterval\(\(\)=>\{[^\n]*Bed\.sync\(\)[^\n]*,700\)/);
});

// ---------- the Effects slider (S.evol): everything that is not music ----------
const page = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

test("Effects is 100% for a new player and an old save, and clamped", () => {
  const core = page("js/01-core.js");
  assert.equal(core.match(/vol:\.7,mvol:\.35,evol:1,/g).length, 2, "the first S and freshS()");
  const line = core.split("\n").find(l => l.startsWith("S.coins=Math.max"));
  const load = saved => { const ctx = vm.createContext({ S: { ...saved }, clamp, Math }); vm.runInContext(line, ctx); return ctx.S.evol; };
  assert.equal(load({ vol: .3, mvol: .2 }), 1);
  assert.equal(load({ evol: null }), 1);
  assert.equal(load({ evol: 0 }), 0);
  assert.equal(load({ evol: "0.4" }), .4);
  assert.equal(load({ evol: 3 }), 1);
  assert.equal(load({ evol: -1 }), 0);
});

test("Effects is saved on the device like Music and kept out of the cloud progress", () => {
  const store = {}, ctx = vm.createContext({ window: {}, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } } });
  vm.runInContext(page("js/00-account-storage.js"), ctx);
  ctx.window.ArenaStorage.save({ mvol: .2, evol: .4 });
  assert.equal(JSON.parse(store.arena_game_device).evol, .4);
  store.arena_guest_v1 = "{}";
  assert.equal(ctx.window.ArenaStorage.load().evol, .4);
  const keys = f => page(f).match(/const deviceKeys=\[([^\]]*)\]/)[1];
  assert.equal(keys("js/10a-accounts.js"), keys("js/00-account-storage.js"));
});

test("Effects scales the live synth at once, and Volume stays the master of both", () => {
  const line = SRC.split("\n").find(l => l.startsWith("const setVol=")) + "\n" + SRC.split("\n").find(l => l.startsWith("const setEvol="));
  const log = { master: [], bed: 0 };
  const ctx = vm.createContext({ S: { vol: .8, evol: 1 }, MG: { gain: { value: .8 } }, window: { Howler: true }, Howler: { volume: v => log.master.push(v) }, Bed: { sync: () => log.bed++ } });
  vm.runInContext(line + "\nthis.setVol=setVol;this.setEvol=setEvol;", ctx);
  ctx.setEvol(0);
  assert.equal(ctx.MG.gain.value, 0);
  assert.deepEqual(log.master, [], "Howler's master, which carries the music, is left alone");
  assert.equal(log.bed, 1, "the loop that is already playing is told");
  ctx.setEvol(.5); ctx.setVol(.6);
  assert.equal(ctx.MG.gain.value, .3);
  assert.deepEqual(log.master, [.6]);
  assert.match(SRC, /MG=AC\.createGain\(\);MG\.gain\.value=S\.vol\*S\.evol;/, "a context made after the setting was changed starts with it");
});

test("Effects scales a baked sound that is already loaded", () => {
  const a = SRC.indexOf("function bplay("), b = SRC.indexOf("// per-map echo");
  const vols = [], h = { play: () => 1, volume: v => vols.push(v), rate() {}, once() {} };
  const ctx = vm.createContext({ SB: { on: true, act: 0, h: { "s:hit": { ok: true, h } } }, S: { evol: 1 }, PANV: 0, BEHIND: 0, LASTB: {}, voiceBehind() {}, Math });
  vm.runInContext(SRC.slice(a, b) + "\nthis.bplay=bplay;", ctx);
  for (const e of [1, .5, 0]) { ctx.S.evol = e; assert.equal(ctx.bplay(["s:hit"], .8, 1), true); }
  assert.deepEqual(vols, [.8, .4, 0]);
});

test("Effects scales the map bed while it plays, and at 0 stops it without rebuilding", async () => {
  const { ctx, log, tick } = bedRig({ evol: .5 });
  await tick();
  assert.equal(log.howls[0].vols.at(-1), .25);
  ctx.S.evol = 1; await tick();
  assert.equal(log.howls[0].vols.at(-1), .5);
  assert.equal(log.howls[0].plays.length, 1, "the same loop, only louder");
  ctx.S.evol = 0; await tick();
  assert.deepEqual(log.howls[0].stopped, [1]);
  ctx.S.evol = 1; await tick();
  assert.equal(log.howls[0].plays.length, 2);
  assert.equal(log.built.length, 1);
  const off = bedRig({ evol: 0 });
  await off.tick();
  assert.equal(off.log.built.length, 0);
});

test("the Effects slider is the Music slider's twin, in Settings and in the pause menu", () => {
  const ui = page("js/10-ui-pages.js"), html = page("index.html");
  const twin = s => s.replace(/Music volume/g, "Effects volume").replace(/>Music</g, ">Effects<").replace(/"Music"/g, '"Effects"').replace(/mvol/g, "evol");
  const sound = ui.split("\n").find(l => l.startsWith('["Sound",['));
  const music = sound.match(/sRow\("Music",.*?"%"\]\)/)[0];
  assert.ok(sound.includes(music + "," + twin(music)), "Settings page");
  const pause = html.split("\n").find(l => l.includes('data-i="mvol"')).replace("</section>", "");
  assert.ok(html.includes(pause + "\n" + twin(pause) + "</section>"), "pause menu");
  assert.ok(ui.includes("evol(t){setEvol(clamp(+t.value,0,1));sv();syncSliders()},"));
  const els = { '[data-i="evol"]': { value: "1" }, '[data-sv="evol"]': {} };
  const a = ui.indexOf("function syncSliders(){"), b = ui.indexOf('addEventListener("keydown"', a);
  const ctx = vm.createContext({ S: { sens: 1, ssens: 1, vol: .7, mvol: .35, evol: .45, gfx: 1, opt: {} }, QL: [{}, { n: "High" }], Math, paintRanges() {},
    document: { querySelectorAll: q => els[q] ? [els[q]] : [] } });
  vm.runInContext(ui.slice(a, b) + "\nsyncSliders();", ctx);
  assert.equal(els['[data-i="evol"]'].value, .45);
  assert.equal(els['[data-sv="evol"]'].textContent, "45%");
});
