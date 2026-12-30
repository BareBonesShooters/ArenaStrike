"use strict";
// Hearing where enemies are: the <locate> block of js/02-render-audio.js (behind is duller, who is heard stepping) and the
// <steps> block of js/06-game-modes.js (who makes footsteps), each run on its own with stand-ins for the engine.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const block = (file, tag) => fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8").match(new RegExp(`// <${tag}>[\\s\\S]*?// </${tag}>`))[0];
const LOCATE = block("02-render-audio.js", "locate"), STEPS = block("06-game-modes.js", "steps");

function audio() {
  const log = { heard: [], wired: [] };
  const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; } });
  const node = () => ({ type: "", frequency: param(), pan: param(), to: new Set(), connect(d) { this.to.add(d); log.wired.push(this); }, disconnect(d) { assert.ok(this.to.delete(d), "only drops a link it has"); } });
  const master = node();
  const ctx = vm.createContext({
    PANV: 0, BEHIND: 0, BKG: false, MG: master, AC: { createStereoPanner: node, createBiquadFilter: node },
    Howler: { masterGain: master, ctx: { currentTime: 0, createBiquadFilter: node } },
    Tune: { n: (k, d) => d }, cam: { position: { x: 0, y: 1.6, z: 0 } }, P: { x: 0, z: 0, yaw: 0, landDip: 0 }, S: { comfort: false }, los: () => true,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), WORLD: { theme: "meadow" }, THEMES: { meadow: {}, frost: { snow: 1 } },
  });
  vm.runInContext(LOCATE, ctx);
  ctx.snd = (k, v, rate) => log.heard.push({ k, v, rate, behind: ctx.BEHIND, pan: ctx.PANV });
  return { ctx, log, node, master };
}

test("behindAmt is 0 ahead and sideways, 1 directly behind", () => {
  const { ctx } = audio();
  for (const yaw of [0, .7, Math.PI / 2, -2.4]) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    assert.equal(ctx.behindAmt(yaw, fx * 5, fz * 5), 0, "ahead");
    assert.ok(ctx.behindAmt(yaw, -fz * 5, fx * 5) < 1e-9 && ctx.behindAmt(yaw, fz * 5, -fx * 5) < 1e-9, "sideways");
    assert.ok(Math.abs(ctx.behindAmt(yaw, -fx * 5, -fz * 5) - 1) < 1e-9, "behind");
  }
  assert.equal(ctx.behindAmt(0, 0, 0), 0);
});

test("sndAt marks a sound behind you, and nothing after it", () => {
  const { ctx, log } = audio();
  ctx.sndAt("step", 0, 1, 10, 1, 1, 30);  // yaw 0 looks down -z, so +z is behind
  ctx.sndAt("step", 0, 1, -10, 1, 1, 30);
  assert.equal(log.heard[0].behind, 1);
  assert.equal(log.heard[1].behind, 0);
  assert.equal(ctx.BEHIND, 0);
});

test("a pooled voice used behind you is bright again in front", () => {
  const { ctx, node, master } = audio();
  const voice = node(), echo = node(), howl = { _soundById: () => ({ _node: voice }) };
  voice.connect(master); voice.connect(echo);
  ctx.voiceBehind(howl, 1, 0);
  assert.ok(voice.to.has(master) && !voice._bf, "a voice never used behind you is left alone");
  ctx.voiceBehind(howl, 1, 1);
  const f = voice._bf;
  assert.ok(f.type === "lowpass" && f.frequency.value <= 3000 && f.to.has(master));
  assert.ok(voice.to.has(f) && !voice.to.has(master) && voice.to.has(echo), "goes through the filter, keeps its echo send");
  ctx.voiceBehind(howl, 2, 0);
  assert.equal(f.frequency.value, 20000);
  ctx.voiceBehind(howl, 3, 1);
  assert.equal(voice._bf, f, "one filter per voice");
});

test("the live synth dulls a sound from behind too", () => {
  const { ctx, master } = audio();
  assert.equal(ctx.OUT(), master);
  ctx.BEHIND = 1;
  const o = ctx.OUT();
  assert.ok(o.type === "lowpass" && o.frequency.value <= 3000 && o.to.has(master));
});

test("stepEmitters keeps the 3 nearest walkers, nearest first", () => {
  const { ctx } = audio();
  const w = (d, o) => ({ d, mv: true, dead: false, ...o });
  const list = [w(9), w(2, { mv: false }), w(1, { dead: true }), w(4), w(50), w(12), w(6)];
  assert.deepEqual(Array.from(ctx.stepEmitters(list, 30), e => e.d), [4, 6, 9]);
  assert.deepEqual(Array.from(ctx.stepEmitters(list, 30, 1), e => e.d), [4]);
});

function game() {
  const a = audio(), { ctx } = a;
  Object.assign(ctx, { E: [], PT: { remotes: new Map() }, floorAt: () => 0, Party: { friendly: r => r.team === 1 }, CustomBattle: { playerTeam: 0 } });
  vm.runInContext(STEPS, ctx);
  const ent = (x, z, o) => ({ t: "bot", hp: 100, g: { position: { x, y: 0, z }, scale: { x: 1 } }, ...o });
  // walk(seconds): everything in movers heads along x at 4 m/s
  const walk = (secs, movers) => { for (let i = 0; i < secs * 60; i++) { for (const p of movers) p.x += 4 / 60; ctx.enemySteps(1 / 60); } };
  return { ...a, ent, walk };
}

test("a walking bot steps by the ground it covers; a standing or dead one is silent", () => {
  const { ctx, log, ent, walk } = game();
  const bot = ent(0, -10), idle = ent(2, -3), corpse = ent(1, -2, { hp: 0 });
  ctx.E.push(bot, idle, corpse);
  walk(2, [bot.g.position, corpse.g.position]);
  assert.ok(log.heard.length >= 3 && log.heard.length <= 4, `8 m of walking: ${log.heard.length} steps`);
  assert.ok(log.heard.every(h => h.k === "step" && h.v > 0 && h.v <= 1));
  log.heard.length = 0;
  walk(2, []);
  assert.equal(log.heard.length, 0);
});

test("only the 3 nearest are heard, and jumping or teleporting makes no step", () => {
  const { ctx, log, ent, walk } = game();
  const near = [ent(0, -4), ent(0, -5), ent(0, -6)], fourth = ent(0, -20, { t: "mon", k: 0 });
  ctx.E.push(...near, fourth);
  walk(2, ctx.E.map(e => e.g.position));
  const n = log.heard.length;
  assert.ok(n >= 9 && n <= 12, `three walkers, 8 m each: ${n} steps`);
  log.heard.length = 0;
  ctx.E.splice(0, 3);
  fourth.hop = {};
  walk(2, [fourth.g.position]);
  fourth.hop = null;
  for (let i = 0; i < 60; i++) { fourth.g.position.x += 5; ctx.enemySteps(1 / 60); }
  assert.equal(log.heard.length, 0);
  fourth.g.position.x = 0;
  walk(1, [fourth.g.position]);
  assert.ok(log.heard.length >= 1, "walking again, back in earshot");
});

test("other players step on their surface; dead and airborne ones do not", () => {
  const { ctx, log, walk } = game();
  const remote = (z, o) => ({ init: true, hp: 100, dead: false, g: { position: { x: 0, y: 0, z } }, ...o });
  const live = remote(-8), dead = remote(-3, { dead: true });
  ctx.PT.remotes.set("a", live).set("b", dead);
  ctx.WORLD.theme = "frost";
  walk(2, [live.g.position, dead.g.position]);
  assert.ok(log.heard.length >= 3 && log.heard.every(h => h.k === "steps"));
  log.heard.length = 0;
  live.g.position.y = 1.4;
  walk(2, [live.g.position]);
  assert.equal(log.heard.length, 0, "in the air");
  ctx.floorAt = () => 1.4;
  walk(2, [live.g.position]);
  assert.ok(log.heard.length >= 3 && log.heard.every(h => h.k === "stepw"), "up on a crate");
});

test("a stalled remote player catching up does not fire a burst of steps", () => {
  const { ctx } = audio(), st = {}, at = [];
  let x = 0;
  for (let i = 0; i < 60; i++) { x += i < 20 ? 2 : .1; ctx.stepTrack(st, x, 0, 1 / 60, 2.2, false); if (st.due) at.push(i / 60); }
  assert.ok(at.length >= 2);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= .2, `steps ${(at[i] - at[i - 1]).toFixed(3)} s apart`);
});

test("teammates only get the slots enemies leave free", () => {
  const { ctx } = audio();
  const w = (d, ally) => ({ d, ally, mv: true, dead: false });
  assert.deepEqual(Array.from(ctx.stepEmitters([w(1, true), w(2, true), w(3, true), w(9), w(8), w(20)], 30), e => e.d), [8, 9, 20]);
  assert.deepEqual(Array.from(ctx.stepEmitters([w(1, true), w(9)], 30), e => e.d), [9, 1]);
  const g = game(), mate = (z, team) => ({ init: true, hp: 100, dead: false, team, g: { position: { x: 0, y: 0, z } } });
  const ally = mate(-3, 1), foe = mate(-9, 0);
  g.ctx.PT.remotes.set("a", ally).set("b", foe);
  g.walk(1, [ally.g.position, foe.g.position]);
  assert.deepEqual([ally.ft.ally, foe.ft.ally], [true, false]);
  g.ctx.PT.coop = true;
  g.walk(1, [foe.g.position]);
  assert.equal(foe.ft.ally, true, "everyone is a teammate in co-op");
});

test("Custom Battles troops step, teammates marked, on the ground of a hill", () => {
  const { ctx, log, walk } = game();
  const unit = (z, team, t) => ({ custom: true, team, t, hp: 100, g: { position: { x: 0, y: 4 + (t.hover || 0), z }, scale: { x: 1 } } });
  const foe = unit(-8, 1, { human: true }), mate = unit(-4, 0, { k: 2 });
  ctx.E.push(foe, mate);
  walk(2, [foe.g.position, mate.g.position]);
  assert.ok(log.heard.length >= 6 && log.heard.every(h => h.k === "step"), "not the wooden knock of a crate");
  assert.equal(foe.ft.ally, false);
  assert.equal(mate.ft.ally, true);
});

test("a brute or boss close by stomps on a footfall; only a brute nudges your view", () => {
  for (const [o, d, rate] of [[{ k: 2 }, 8, .7], [{ k: 4 }, 8, .7], [{ k: 2, boss: true }, 12, .55]]) {
    const { ctx, log, ent } = game();
    const big = ent(0, -d, { t: "mon", ...o });
    big.g.userData = { ph: 3.3 };
    ctx.stomp(big, d, 3);
    assert.equal(log.heard.length, 1, "one stomp on a footfall");
    assert.ok(log.heard[0].k === "step" && log.heard[0].v > .5);
    assert.ok(Math.abs(log.heard[0].rate / rate - 1) < .07, "heavy and low: " + log.heard[0].rate);
    assert.equal(ctx.P.landDip > 0, !o.boss, "view nudge");
    ctx.stomp(big, d, 3.2);
    assert.equal(log.heard.length, 1, "none between footfalls");
    ctx.S.comfort = true; ctx.P.landDip = 0;
    ctx.stomp(big, d, 3);
    assert.ok(log.heard.length === 2 && ctx.P.landDip === 0, "comfort mode drops the nudge, not the sound");
  }
  const modes = fs.readFileSync(path.join(__dirname, "..", "js", "06-game-modes.js"), "utf8");
  assert.equal(modes.match(/poseMon\(g,dt\);stomp\(e,dist,ph0\)/g).length, 2, "monsters and the boss on foot");
});

test("a brute or boss close by is heard once however it moves: by its stomp, or by a footstep slot of its own", () => {
  for (const [o, d, rate] of [[{ k: 2 }, 8, .7], [{ k: 2, boss: true }, 12, .55]]) {
    const { ctx, log, ent } = game();
    const near = [ent(0, -3), ent(0, -4), ent(0, -5)]; // they hold the three slots
    const big = ent(0, -d, { t: "mon", ...o });
    big.g.userData = { ph: 0 };
    ctx.E.push(...near, big);
    const heavy = () => log.heard.filter(h => Math.abs(h.rate / rate - 1) < .07).length;
    // a second of moving at 4 m/s; onFoot: the game's frame runs stomp() before enemySteps()
    const run = onFoot => {
      log.heard.length = 0; big.g.position.x = 0;
      for (let i = 0; i < 60; i++) {
        for (const e of ctx.E) e.g.position.x += 4 / 60;
        if (onFoot) ctx.stomp(big, d, 0);
        ctx.enemySteps(1 / 60);
      }
      return heavy();
    };
    assert.equal(run(true), 0, "stomp() has it: no footstep on top (ph stands still here, so no stomp either)");
    assert.ok(run(false) >= 2, "moving past stomp(), as in a dash: heard although three are nearer");
    assert.equal(run(true), 0, "back to stomping");
    for (const air of ["hop", "lp", "em"]) {
      big[air] = 1;
      assert.equal(run(false), 0, "airborne or rising: " + air);
      big[air] = 0;
    }
    log.heard.length = 0;
    for (let i = 0; i < 60; i++) ctx.enemySteps(1 / 60);
    assert.equal(log.heard.length, 0, "standing still");
  }
});

test("a joined Custom Battles player gets the footsteps", () => {
  const line = fs.readFileSync(path.join(__dirname, "..", "js", "07-actions-update-hud.js"), "utf8").match(/function update\(dt\)\{\r?\n(.*CustomBattle\.active.*?)\r?\n/)[1];
  const calls = [], CustomBattle = { active: true, joined: true, update: () => calls.push("battle") };
  const ctx = vm.createContext({ CustomBattle, enemySteps: () => calls.push("steps"), musTick() {} });
  vm.runInContext(`function update(dt){${line}}`, ctx);
  ctx.update(.016);
  CustomBattle.joined = false;
  ctx.update(.016);
  assert.deepEqual(calls, ["battle", "steps", "battle"]);
});

test("another player's gunshot comes from where they are", () => {
  const { ctx, log } = audio();
  const src = fs.readFileSync(path.join(__dirname, "..", "js", "09-party-online.js"), "utf8");
  class V { constructor(x, y, z) { Object.assign(this, { x, y, z }); } }
  Object.assign(ctx, { T: { Vector3: V }, Fx: { tracer() {}, burst() {} }, setMuzzle() {}, GB: () => null, G: [{ id: "g0" }], PM_MODES: {},
    gunSnd: (g, k, v, T, rate) => log.heard.push({ k, v, rate, behind: ctx.BEHIND, pan: ctx.PANV }) });
  vm.runInContext(src.slice(src.indexOf("const PT="), src.indexOf("const Net=")) + "\nPT.on=PT.online=true;this.Party=Party;", ctx);
  ctx.Party.onNet({ t: "fx", a: [0, 1.4, 14], b: [0, 1, 0] }, "x");
  ctx.Party.onNet({ t: "fx", a: [14, 1.4, 0], b: [0, 1, 0] }, "x");
  const [back, right] = log.heard;
  assert.ok(back.k === "fire" && back.behind === 1 && back.v > 0 && back.v < .6);
  assert.ok(right.pan > .5 && right.behind < 1e-9);
  assert.ok(ctx.PANV === 0 && ctx.BEHIND === 0);
});
