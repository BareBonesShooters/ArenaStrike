"use strict";
// The music follows the fight: the level musLevel reports (the <mus-level> block of js/07-actions-update-hud.js) and the harder track a boss brings in
// with its next phase (the Mus player of js/02-render-audio.js), each run on its own with stand-ins for the game and the audio engine.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8");
const AUDIO = read("02-render-audio.js"), HUD = read("07-actions-update-hud.js"), MODES = read("06-game-modes.js");

const at = (x, z, o = {}) => ({ hp: 100, g: { position: { x, y: 0, z } }, ...o });
function game(o = {}) {
  const a = HUD.indexOf("// <mus-level>"), b = HUD.indexOf("// </mus-level>");
  assert.ok(a >= 0 && b > a, "js/07-actions-update-hud.js holds a <mus-level> block");
  const sent = [];
  const ctx = vm.createContext({
    mode: "duel", E: [], wn: 0, wave: 1, rL: 0, myS: 0, opS: 0, GOAL: 5,
    P: { x: 0, z: 0, hp: 100, max: 100, dead: 0, fz: 0 },
    PT: { on: false, mode: "ffa", goal: 15, team: 0, me: null, remotes: new Map() },
    PM_MODES: { ffa: { team: 0 }, tdm: { team: 1 } },
    Party: { friendly: r => ctx.PT.mode === "tdm" && r.team === ctx.PT.team },
    CustomBattle: { active: false, joined: false, fighting: false, playerTeam: 0 },
    Mus: { hot: 0, inten: k => sent.push(k) },
    clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), Math,
  });
  vm.runInContext(HUD.slice(a, b) + "\nthis.musLevel=musLevel;this.musTick=musTick;", ctx);
  Object.assign(ctx, o);
  ctx.level = () => +ctx.musLevel().toFixed(3);
  ctx.sent = sent;
  return ctx;
}

test("duel: the level rises with a near enemy, a recent hit, low health and match point", () => {
  const g = game();
  const calm = g.level();
  assert.ok(calm > .2 && calm < .4, "calm music is held back: " + calm);
  g.E = [at(30, 0)];
  assert.equal(g.level(), calm, "an enemy further than 20 m does not count");
  g.E = [at(12, 12)];
  const near = g.level();
  assert.ok(near >= calm + .3, "an enemy within 20 m: " + near);
  g.Mus.hot = 2;
  const fight = g.level();
  assert.ok(fight >= near + .25 && fight >= .9, "trading damage up close opens the music right up: " + fight);
  g.E = []; g.Mus.hot = 0; g.P.hp = 34;
  assert.ok(g.level() >= calm + .25, "under 35% health");
  g.P.hp = 36;
  assert.equal(g.level(), calm);
  for (const k of ["myS", "opS"]) { const m = game({ [k]: 4 }); assert.ok(m.level() >= calm + .2 - .001, "match point, " + k); }
  assert.equal(game({ myS: 3 }).level(), calm);
});

test("the level is low between rounds, and a hit from the last round does not carry over", () => {
  for (const o of [{ rL: 1 }, { P: { x: 0, z: 0, hp: 100, max: 100, dead: 1e6, fz: 0 } }, { P: { x: 0, z: 0, hp: 100, max: 100, dead: 0, fz: 1.5 } }]) {
    const g = game(o);
    g.E = [at(3, 0)]; g.Mus.hot = 4;
    assert.ok(g.level() <= .15);
    assert.equal(g.Mus.hot, 0);
  }
});

test("online party: other players count when near and not on your team, and the match point is the party goal", () => {
  const g = game({ mode: "party" });
  const calm = g.level();
  g.PT.on = true; g.PT.me = { kills: 0 };
  const r = { ...at(5, 0), init: true, dead: false, team: 0, kills: 0 };
  g.PT.remotes.set("a", r);
  assert.ok(g.level() > calm + .3);
  r.dead = true; assert.equal(g.level(), calm);
  r.dead = false; g.PT.mode = "tdm"; assert.equal(g.level(), calm, "a team mate is no threat");
  r.g.position.x = 50; g.PT.mode = "ffa";
  r.kills = 14; assert.ok(g.level() > calm, "someone else is one kill from winning");
  r.kills = 0; g.PT.me.kills = 14; assert.ok(g.level() > calm);
  g.PT.mode = "tdm"; g.PT.goal = 30; g.PT.me.kills = 14; r.kills = 15; assert.ok(g.level() > calm, "team total");
});

test("custom battles: a joined player hears the fight around them, a watcher hears whether one is on", () => {
  const g = game({ mode: "sandbox", rL: 1.6 }); // a round end left over from a duel that was quit
  g.CustomBattle.active = true;
  const planning = g.level();
  g.CustomBattle.fighting = true;
  assert.ok(g.level() >= planning + .3);
  g.CustomBattle.joined = true;
  const calm = g.level();
  g.E = [at(4, 0, { custom: true, team: 0 })];
  assert.equal(g.level(), calm, "your own troops are no threat");
  g.E = [at(4, 0, { custom: true, team: 1 })];
  assert.ok(g.level() > calm + .3);
});

test("waves: Monster Rush is as it was; parkour and the range stay open", () => {
  const mon = o => at(3, 0, { t: "mon", ...o });
  const g = game({ mode: "waves", wn: 1.6 });
  assert.equal(g.level(), .12);
  g.wn = 0; g.wave = 5; g.E = [mon(), mon(), mon(), mon()];
  assert.equal(g.level(), .6);
  g.P.hp = 30; assert.equal(g.level(), .9);
  g.Mus.hot = 4; g.myS = 4; assert.equal(g.level(), .9, "no extra terms in waves");
  g.E.push(mon({ boss: true })); assert.equal(g.level(), 1);
  for (const mode of ["parkour", "range"]) assert.equal(game({ mode }).level(), 1);
});

test("the tick sends the level four times a second and lets a hit fade after 4 s", () => {
  const g = game();
  g.Mus.hot = 4;
  for (let i = 0; i < 39; i++) g.musTick(.1);
  assert.ok(g.Mus.hot > 0);
  assert.ok(g.sent.length >= 12 && g.sent.length <= 16, "sends: " + g.sent.length);
  for (let i = 0; i < 6; i++) g.musTick(.1);
  assert.equal(g.Mus.hot, 0);
  assert.ok(g.sent.at(-1) < g.sent[0]);
});

test("damage dealt and taken mark the fight, and the joined custom battle branch of update() ticks the music", () => {
  for (const name of ["hitMark", "dmgFlash"]) assert.match(AUDIO.split("\n").find(l => l.startsWith("const " + name + "=")), /Mus\.hot=4/, name);
  assert.match(HUD, /if\(CustomBattle\.active\)\{CustomBattle\.update\(dt\);musTick\(dt\);/);
  assert.equal(HUD.match(/musTick\(dt\)/g).length, 3, "one definition and both paths of update()");
  assert.match(read("06f-custom-battles.js"), /get fighting\(\)\{return running&&!finished\}/);
});

// ---------- the player ----------
function player({ baked = ["boss", "boss2", "battle"], musF = () => null } = {}) {
  const a = AUDIO.indexOf("const MB={"), b = AUDIO.indexOf("let MUSF=null");
  const timers = [], howls = {}, queued = [];
  const howl = () => {
    const h = { _sounds: [], on: false, v: 0, fades: [],
      play() { this.on = true; return 1; }, stop() { this.on = false; }, volume(v) { if (typeof v === "number" && arguments.length === 2) this.v = v; return this.v; },
      fade(from, to, ms) { this.fades.push([from, to, ms]); this.v = to; } };
    return h;
  };
  const SB = { on: true, h: {}, pend: {}, stat: {} };
  const bake = k => { SB.h["m:" + k] = { ok: true, h: howls[k] = howl() }; };
  baked.forEach(bake);
  const ctx = vm.createContext({
    SB, S: { mvol: .5, mh: "u0", mm: "u0" }, I: () => null, view: "", performance: { now: () => 0 }, STDM: { boss2: [1, () => {}, 0] },
    bq: key => queued.push(key), clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), musF, musRoute() {}, Tune: { n: (k, d) => d },
    Howler: { ctx: { state: "running", currentTime: 0 } }, window: { Howler: true }, document: { body: { classList: { contains: () => true } } }, setTimeout: f => timers.push(f), Math,
  });
  vm.runInContext(AUDIO.slice(a, b) + "\nthis.Mus=Mus;", ctx);
  const run = () => { for (const f of timers.splice(0)) f(); };
  const playing = () => Object.keys(howls).filter(k => howls[k].on);
  return { Mus: ctx.Mus, S: ctx.S, howls, queued, run, playing, bake };
}

test("a boss phase crossfades to the harder track, once", () => {
  const { Mus, howls, run, playing } = player();
  Mus.set("boss");
  Mus.phase();
  assert.deepEqual(playing(), ["boss", "boss2"], "both sound while they cross");
  assert.equal(howls.boss.v, 0);
  assert.ok(howls.boss2.v > 0);
  Mus.guard();
  assert.deepEqual(playing(), ["boss", "boss2"], "the watchdog leaves the crossfade alone");
  run();
  assert.deepEqual(playing(), ["boss2"]);
  const fades = howls.boss2.fades.length;
  Mus.phase(); Mus.view(""); Mus.guard();
  assert.equal(Mus.want, "boss2");
  assert.equal(howls.boss2.fades.length, fades, "the later phases change nothing");
  assert.deepEqual(playing(), ["boss2"]);
});

test("Effects at 0 leaves the music as it was", () => {
  const { Mus, howls, S } = player();
  S.evol = 0;
  Mus.set("battle");
  assert.ok(howls.battle.on && howls.battle.v > 0);
  assert.equal(howls.battle.v, Mus.vol("battle"));
});

test("until the harder track is baked the boss track keeps playing", () => {
  const { Mus, queued, playing, run, bake } = player({ baked: ["boss"] });
  Mus.set("boss");
  Mus.phase();
  assert.deepEqual(playing(), ["boss"]);
  assert.ok(queued.includes("m:boss2"));
  bake("boss2"); Mus.go(); run();
  assert.deepEqual(playing(), ["boss2"]);
});

test("the Music slider changes the boss track while the harder one is still baking", () => {
  const { Mus, S, howls } = player({ baked: ["boss"] });
  Mus.set("boss");
  Mus.phase();
  for (const v of [.9, .2]) {
    S.mvol = v; Mus.go(); // what the slider does
    assert.equal(howls.boss.v, Mus.vol("boss"), "at " + v);
  }
});

test("a match that ends settles to one calm level, after a fight or a muffled break alike", () => {
  const sent = [], { Mus } = player({ musF: () => ({ frequency: { setTargetAtTime: hz => sent.push(Math.round(hz)) } }) });
  for (const last of [1, .12]) { Mus.inten(last); Mus.hot = 3; Mus.end(); assert.equal(Mus.hot, 0); }
  Mus.inten(.3);
  assert.deepEqual([sent[1], sent[3]], [sent[4], sent[4]], "the calm level of a fight with nobody near");
  assert.match(MODES, /function endGame\(win\)\{\r?\n.*Mus\.end\(\)/);
});

test("the harder track is written, baked ahead and asked for when the boss reaches its next phase", () => {
  assert.match(AUDIO, /boss2:\[60\/168\*32,musBoss2,/);
  assert.match(AUDIO, /Mus\.ensure\("boss2",false\)/);
  assert.match(MODES, /e\.stage\+\+;[^\n]*Mus\.phase\(\)/);
});

test("the harder theme is the boss tune, faster and busier, inside its loop", () => {
  const a = AUDIO.indexOf("function musBoss("), b = AUDIO.indexOf("function musCorrupt(");
  const play = name => {
    const ev = [], add = (f, t) => { assert.ok(Number.isFinite(f) && f > 0, "frequency " + f); ev.push(t); };
    const ctx = vm.createContext({ tone: (f, d, ty, v, f2, dl) => add(f, dl || 0), nz: (d, v, ty, fq, dl) => add(fq, dl || 0), note: (f, t) => add(f, t) });
    vm.runInContext(AUDIO.slice(a, b) + `\n${name}();`, ctx);
    return ev;
  };
  const one = play("musBoss"), two = play("musBoss2"), secs = 60 / 168 * 32;
  assert.ok(two.length / secs > one.length / (60 / 150 * 32) * 1.3, "more going on each second");
  assert.ok(two.every(t => t >= 0 && t < secs));
});
