"use strict";
// js/03b-terrain.js: the land shape and its per-stage parameters. Loaded the way the page loads it (one vm context with the few globals it reads).
// The golden numbers were recorded from Terrain.land(seed).h BEFORE the per-stage generalisation: Meadow must stay byte-for-byte what it was.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const SRC=fs.readFileSync(path.join(ROOT,"js","03b-terrain.js"),"utf8");
const core=fs.readFileSync(path.join(ROOT,"js","01-core.js"),"utf8");
const mkRngSrc=core.match(/function mkRng\([^)]*\)\{.*\}/)[0].split("\n")[0];
function any(){const f=function(){};const store={};return new Proxy(f,{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="then"?undefined:k in store?store[k]:(store[k]=any()),set:(t,k,v)=>{store[k]=v;return true},apply:()=>any(),construct:()=>any()})}
const ctx={Math,Float32Array,Array,Object,Number,T:any(),S:{gfx:1},H:40,Tune:{n:(a,d)=>d},Sky:any(),fogFx(){}};
vm.createContext(ctx);vm.runInContext(mkRngSrc+"\n"+SRC+"\n;globalThis.Terrain=Terrain;",ctx,{filename:"03b-terrain.js"});
const Terrain=ctx.Terrain;
const PTS=[[50,0],[0,60],[-70,30],[90,90],[130,-40],[0,150],[-180,-60],[210,10],[260,260],[41.6,0],[0,-300],[45,45]];
const GOLD={
777:[0.8968376299321861,4.496090139582366,13.189323932661493,27.54233177310745,31.87827641434838,32.46779831612649,44.60124401686469,55.91308822148765,83.28564852456293,-0.29970608564988727,97.76747161576213,3.5991400314401716],
1234:[1.1520075812010608,4.947753241297759,10.738816557090862,24.781520588775145,32.974982676438486,31.501235188760724,41.40124045335126,50.111723942664675,79.8333308109115,-0.29970608564988727,86.83381714334485,4.163619453526605]};
const SIX=["sunset","frost","neon","desert","autumn","toxic"];

test("Meadow land is unchanged by the refactor",()=>{
for(const seed of [777,1234]){const h=Terrain.land(seed).h;
PTS.forEach(([x,z],i)=>assert.ok(Math.abs(h(x,z)-GOLD[seed][i])<1e-9,`seed ${seed} at ${x},${z}: ${h(x,z)} vs ${GOLD[seed][i]}`))}});

test("Meadow land is unchanged when the Meadow parameters are passed explicitly",()=>{
assert.ok(Terrain.PARAMS&&Terrain.PARAMS.meadow,"PARAMS.meadow");
for(const seed of [777,1234]){const h=Terrain.land(seed,Terrain.PARAMS.meadow).h;
PTS.forEach(([x,z],i)=>assert.ok(Math.abs(h(x,z)-GOLD[seed][i])<1e-9,`seed ${seed} at ${x},${z}`))}});

test("source guard: js/03b-terrain.js never names the collision API",()=>{
for(const w of ["boxes","reg(","floorAt","blocked"]){
// the header comment may name floorAt; strip comments before looking
const code=SRC.split("\n").map(l=>l.replace(/\/\/.*$/,"")).join("\n");
assert.ok(!code.includes(w),w+" appears in js/03b-terrain.js code")}});

// Behavioural: run the same gate and calls buildWorld makes (Terrain.has, then hills and forest) for one stage, with scenery on (Medium) and off (Low), in a sandbox whose
// collision data is frozen and whose collision functions and rng() are spies. Scenery must leave the signatures equal and must not call any of them.
function stageRun(gfx,key,opt){
const calls={floorAt:0,blocked:0,rng:0};
const boxes=Object.freeze([Object.freeze({x:5,z:5,w:4,d:4,h:2,nc:0,rf:0}),Object.freeze({x:-12,z:3,w:2,d:8,h:3,nc:0,rf:0})]);
const WORLD={spawns:Object.freeze([Object.freeze({x:10,z:-10}),Object.freeze({x:-20,z:25})])};
const sb={Math,Float32Array,Array,Object,Number,T:any(),S:{gfx},H:40,Tune:{n:(a,d)=>d},Sky:any(),fogFx(){},boxes,WORLD,
floorAt(){calls.floorAt++;return 0},blocked(){calls.blocked++;return false},rng(){calls.rng++;return .5}};
vm.createContext(sb);vm.runInContext(mkRngSrc+"\n"+SRC+"\n;globalThis.Terrain=Terrain;",sb,{filename:"03b-terrain.js"});
const Tr=sb.Terrain,th={leaf:[0x5a7a2a,0x7a8a2f],gr:{base:"#7b8a4a",v:["#6d7d40"]},mount:[0x5a4a7a,0x7a5a7a],fog:[0xf0a07c,40,175],snow:0,night:.3};
let on=false;
if(Tr.has(key,opt||{})){on=true;const L=Tr.hills({add(){}},th,777,true,Tr.PARAMS[key]);Tr.forest({add(){}},th,777,L,true,Tr.PARAMS[key])}
return{on,calls,sig:JSON.stringify({boxes,spawns:WORLD.spawns})}}
test("scenery on or off leaves boxes and spawns identical and never calls floorAt, blocked or rng",()=>{
for(const key of SIX){const off=stageRun(3,key),on=stageRun(2,key);
assert.equal(off.on,false,key+" off on Low");assert.equal(on.on,true,key+" on at Medium");
assert.equal(on.sig,off.sig,key+" collision data differs");
for(const k of["floorAt","blocked","rng"]){assert.equal(on.calls[k],0,key+" scenery called "+k)}}
assert.equal(stageRun(2,"sunset",{level:"hollow"}).on,false)});

test("terrain stays outside the walls",()=>{
assert.ok(Terrain.PARAMS);
let a=12345;const rnd=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};
for(const key of Object.keys(Terrain.PARAMS))for(const seed of [777,31337]){const h=Terrain.land(seed,Terrain.PARAMS[key]).h;
for(let i=0;i<200;i++){const x=(rnd()-.5)*83,z=(rnd()-.5)*83;if(Math.max(Math.abs(x),Math.abs(z))>=41.5)continue;assert.equal(h(x,z),-.3,`${key} ${x},${z}`)}
// and just outside the walls the ground rises smoothly, never a cliff: 0.5 m beyond the wall line it is still within 0.5 m of the floor
assert.ok(Math.abs(h(42,0)+.3)<.6,key+" no step at the wall: "+h(42,0))}});

test("every outdoor stage has parameters",()=>{
const P=Terrain.PARAMS;assert.ok(P);
for(const k of ["meadow",...SIX]){assert.ok(P[k],k);for(const f of ["hill","foot","range","range2","wood","want","rocks"])assert.equal(typeof P[k][f],"number",k+"."+f)}
assert.equal(P.desert.want,0);assert.equal(P.neon.want,0);
const J=v=>JSON.parse(JSON.stringify(v)); // the sandbox has its own Object.prototype
assert.deepEqual(J(P.meadow),{hill:1,foot:1,range:1,range2:1,crag:1,snow:[80,94],wood:1,want:1,pineBias:1,rocks:1});
assert.deepEqual(J(P.sunset),{hill:1,foot:.9,range:.8,range2:.7,crag:P.sunset.crag,snow:null,wood:.6,want:.6,pineBias:.2,rocks:1});
assert.deepEqual(J(P.frost.snow),[30,55]);assert.equal(P.frost.pineBias,1);assert.equal(P.frost.range,1.3);
assert.equal(P.desert.hill,1.2);assert.equal(P.desert.rocks,2);assert.equal(P.neon.rocks,0);assert.equal(P.autumn.wood,1);assert.equal(P.toxic.hill,.5);
assert.equal(P.ruin,undefined)});

test("has() follows tier and options",()=>{
const has=(k,o,g)=>{ctx.S.gfx=g;return Terrain.has(k,o||{})};
for(const g of [0,1,2]){assert.equal(has("sunset",{},g),true,"sunset tier "+g);assert.equal(has("meadow",{},g),true)}
for(const g of [3,4])assert.equal(has("sunset",{},g),false,"sunset tier "+g);
assert.equal(has("sunset",{level:"hollow"},1),false);assert.equal(has("sunset",{parkour:"easy"},1),false);assert.equal(has("sunset",{custom:true},1),false);assert.equal(has("sunset",{empty:true},1),false);
assert.equal(has("ruin",{},1),false);assert.equal(has("lv_swamp",{},1),false);ctx.S.gfx=1});

test("fallback constant exists",()=>{assert.equal(Terrain.SCENERY_MAX_TIER,2)});

test("each stage keeps its identity in the numbers",()=>{
// desert and neon have no trees; frost snow line is far lower than Meadow's; frost has the tallest ranges; neon the lowest hills
const high=(k)=>{const h=Terrain.land(777,Terrain.PARAMS[k]).h;let m=-9;for(let a=0;a<360;a+=6)for(let r=130;r<300;r+=20){m=Math.max(m,h(Math.cos(a/57.3)*r,Math.sin(a/57.3)*r))}return m};
assert.ok(high("frost")>high("sunset"),"frost ranges taller than sunset");
assert.ok(high("neon")<high("meadow")*.7,"neon ranges well under Meadow");
assert.ok(Terrain.PARAMS.frost.snow[0]<Terrain.PARAMS.meadow.snow[0])});

// Neon and Toxic both use the dark-stage hill fog but with different scales; three.js keeps one compiled program per cache key, so they must never share one.
test("hill shader cache keys differ for Meadow, Neon and Toxic on both the fog-fx and the plain path",()=>{
const keys=(key,fxOn)=>{const got={tag:null,key:null};
const TT=any();TT.MeshLambertMaterial=class{};TT.Mesh=class{constructor(g,m){this.material=m;this.userData={}}};
const sb={Math,Float32Array,Array,Object,Number,T:TT,S:{gfx:2},H:40,Tune:{n:(a,d)=>d},Sky:any(),fogFx(m,tag){got.tag=tag}};
vm.createContext(sb);vm.runInContext(mkRngSrc+"\n"+SRC+"\n;globalThis.Terrain=Terrain;",sb,{filename:"03b-terrain.js"});
const Tr=sb.Terrain,th={leaf:[0x5a7a2a],gr:{base:"#7b8a4a",v:["#6d7d40"],edge:"#44ff88"},mount:[0x5a4a7a,0x7a5a7a],fog:[0x143a22,28,140],snow:0,night:.7};
const grp={add(o){const m=o.material;if(m&&m.customProgramCacheKey)got.key=m.customProgramCacheKey()}};
Tr.hills(grp,th,777,fxOn,Tr.PARAMS[key]);return fxOn?got.tag:got.key};
for(const fx of[true,false]){const m=keys("meadow",fx),n=keys("neon",fx),t=keys("toxic",fx);
assert.ok(m&&n&&t,"keys found, fxOn "+fx);
assert.equal(new Set([m,n,t]).size,3,"meadow, neon, toxic keys differ, fxOn "+fx+": "+[m,n,t])}
assert.equal(keys("meadow",true),"hl");assert.equal(keys("meadow",false),"hlf")});
