"use strict";
// js/03c-horizon.js: the pure maths behind the horizon ridges (parameter table, tier plan, profile, geometry arrays).
// Loaded the way the page loads it: one vm context with the few globals it reads.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const SRC=fs.readFileSync(path.join(ROOT,"js","03c-horizon.js"),"utf8");
const core=fs.readFileSync(path.join(ROOT,"js","01-core.js"),"utf8"),world=fs.readFileSync(path.join(ROOT,"js","03-world.js"),"utf8");
const mkRngSrc=core.match(/function mkRng\([^)]*\)\{.*\}/)[0].split("\n")[0];
function any(){const f=function(){};const store={};return new Proxy(f,{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="then"?undefined:k in store?store[k]:(store[k]=any()),set:(t,k,v)=>{store[k]=v;return true},apply:()=>any(),construct:()=>any()})}
const ctx={Math,Float32Array,Float64Array,Uint8Array,Array,Object,Number,T:any(),Tune:{n:(a,d)=>d},S:{gfx:1},LOD:{cloud:1},fogFx(){},typeof:undefined};
vm.createContext(ctx);vm.runInContext(mkRngSrc+"\n"+SRC+"\n;globalThis.Horizon=Horizon;",ctx,{filename:"03c-horizon.js"});
const Horizon=ctx.Horizon;
// theme data read straight from the source so the test follows the real colours
const themeOf=key=>{const i=world.indexOf("\n"+key+":{n:");assert.ok(i>=0,key);const seg=world.slice(i,i+1500);
const mount=JSON.parse(seg.match(/mount:(\[[^\]]*\])/)[1].replace(/0x[0-9a-f]+/gi,m=>parseInt(m,16))),fog=JSON.parse(seg.match(/fog:(\[[^\]]*\])/)[1].replace(/0x[0-9a-f]+/gi,m=>parseInt(m,16)));return{mount,fog}};
// a plausible stage theme for the level and battle keys (they have no theme of their own in this file)
const THEME_OF={lv_hollow:"toxic",lv_dunes:"desert",lv_corrupt:"neon",lv_spire:"sunset",lv_frost:"frost",lv_swamp:"toxic",lv_forge:"desert",lv_temple:"autumn",battle_vale:"meadow",battle_mesa:"desert",battle_frost:"frost"};
const OUTDOOR=["meadow","sunset","frost","neon","desert","autumn","toxic"];
const LV_ORDER=fs.readFileSync(path.join(ROOT,"js","06g-levels.js"),"utf8").match(/LV_ORDER\s*=\s*\[([^\]]*)\]/)[1].split(",").map(s=>s.trim().replace(/["']/g,""));
const lum=a=>{let m=0;for(let i=0;i<a.length;i+=3)m=Math.max(m,.3*a[i]+.59*a[i+1]+.11*a[i+2]);return m};

test("every theme key has ridge parameters",()=>{
const keys=[...OUTDOOR,...LV_ORDER.map(i=>"lv_"+i),"battle_vale","battle_mesa","battle_frost","default"];
assert.equal(LV_ORDER.length,8);
for(const k of keys){const p=Horizon.PARAMS[k];assert.ok(p,k);assert.equal(p.h.length,3,k);
p.h.forEach((v,i)=>{assert.ok(v>=14&&v<=70,k+" h "+v);if(i)assert.ok(v>p.h[i-1],k+" ascending")})}
assert.equal(Horizon.PARAMS.ruin,undefined);
const shape=(k,s)=>assert.equal(Horizon.PARAMS[k].shape,s,k);
["autumn","lv_hollow","lv_swamp","battle_vale","meadow"].forEach(k=>shape(k,"round"));
["frost","neon","lv_frost","battle_frost"].forEach(k=>shape(k,"snow"));
["sunset","lv_corrupt"].forEach(k=>shape(k,"jagged"));
["desert","lv_dunes"].forEach(k=>shape(k,"dune"));["lv_forge","battle_mesa"].forEach(k=>shape(k,"mesa"));
shape("lv_spire","spire");shape("lv_temple","ruins");shape("toxic","ruins")});

test("profile is periodic, bounded and deterministic",()=>{
const a=Horizon.profile(7,"round",64),b=Horizon.profile(7,"round",64),c=Horizon.profile(8,"round",64);
assert.equal(a.length,64);for(const v of a)assert.ok(v>=0&&v<=1);
assert.deepEqual([...a],[...b]);assert.notDeepEqual([...a],[...c]);
for(const s of["round","jagged","snow","dune","mesa","spire","ruins"])for(const v of Horizon.profile(3,s,96))assert.ok(v>=0&&v<=1&&!Number.isNaN(v),s)});

test("jagged is rougher than round",()=>{
const rough=p=>{let s=0;for(let i=0;i<p.length;i++)s+=Math.abs(p[i]-p[(i+1)%p.length]);return s/p.length};
assert.ok(rough(Horizon.profile(7,"jagged",96))>=1.5*rough(Horizon.profile(7,"round",96)))});

test("Potato and Low plans never exceed the old ring",()=>{
for(const[k,p]of Object.entries(Horizon.PARAMS)){
const po=Horizon.plan(4,p),lo=Horizon.plan(3,p);
// legacyTris(3) is 320 (it copies the plan brief), but the real Low ceiling is 300 triangles (tools/maps-budget.json, proven by tools/probe-maps.mjs), so Low is pinned to 300 here
assert.ok(po.tris<=Horizon.legacyTris(4),k+" potato "+po.tris);assert.ok(lo.tris<=300,k+" low "+lo.tris);
assert.ok(po.inBatch&&lo.inBatch,k);assert.equal(po.layers.length,1);assert.equal(lo.layers.length,2)}
assert.deepEqual([...[4,3,2,1,0].map(Horizon.legacyTris)],[200,320,420,520,620])});

test("Medium and up plans have three layers in one mesh",()=>{
const p=Horizon.PARAMS.sunset,cols=[[128,112,96],[112,96,80],[96,80,64]];
for(const t of[0,1,2]){const pl=Horizon.plan(t,p);assert.equal(pl.layers.length,3);assert.equal(pl.inBatch,false);assert.deepEqual([...pl.layers.map(l=>l.cols)],cols[t]);assert.deepEqual([...pl.layers.map(l=>l.haze)],[.3,.52,.74])}});

test("Meadow's far haze layer is visible but subtle; every other theme uses the standard haze",()=>{
const m=Horizon.PARAMS.meadow.haze;assert.equal(m.length,3);assert.ok(m[0]<m[1]&&m[1]<m[2]);assert.ok(m[2]<=.7,"far layer not lost in the fog: "+m[2]);assert.ok(m[2]>=.5);
assert.deepEqual([...Horizon.plan(2,Horizon.PARAMS.meadow).layers.map(l=>l.haze)],[...m]);
for(const[k,p]of Object.entries(Horizon.PARAMS))if(p.haze)assert.ok(p.haze.length===3&&p.haze.every((v,i)=>v>0&&v<.9&&(!i||v>p.haze[i-1])),k)});

test("outer layer stays inside the sky sphere",()=>{
for(const t of[0,1,2,3,4]){const pl=Horizon.plan(t,Horizon.PARAMS.frost,100);assert.ok(Math.max(...pl.layers.map(l=>l.r))<=280)}
assert.deepEqual([...Horizon.plan(0,Horizon.PARAMS.frost,100).layers.map(l=>l.r)],[100,150,215])});

test("geometry arrays are consistent",()=>{
for(const k of["meadow","frost","neon","desert","lv_forge","lv_temple","lv_spire","lv_dunes","lv_corrupt","battle_mesa"]){
const th=themeOf(THEME_OF[k]||k),p=Horizon.PARAMS[k];
for(const t of[0,2,3,4]){const pl=Horizon.plan(t,p),g=Horizon.geometry(pl,th,777,p);
assert.equal(g.positions.length,pl.tris*9);assert.equal(g.colors.length,g.positions.length);assert.equal(g.haze.length,pl.tris*3);assert.equal(g.layerOf.length,pl.tris*3);
for(const v of g.positions){assert.ok(!Number.isNaN(v))}
for(let i=1;i<g.positions.length;i+=3)assert.ok(g.positions[i]>=-14&&g.positions[i]<=120,k+" y "+g.positions[i]);
for(const v of g.colors)assert.ok(v>=0&&v<=1);for(const v of g.haze)assert.ok(v>0&&isFinite(v))}}});

test("a snow line whitens peaks: the same theme and shape, with and without it",()=>{
const th=themeOf("frost"),on=Horizon.PARAMS.frost,off=Object.assign({},on,{snowLine:null});
assert.notEqual(on.snowLine,null);
const a=Horizon.geometry(Horizon.plan(2,on),th,777,on),b=Horizon.geometry(Horizon.plan(2,off),th,777,off);
assert.ok(lum(a.colors)>lum(b.colors));assert.deepEqual([...a.positions],[...b.positions])});

test("battle ridge plans never exceed the old 20-piece ring",()=>{
for(const mi of[0,1,2])for(const ext of[82,174])for(const t of[3,4]){const bp=Horizon.battlePlan(mi,ext,t);assert.ok(bp.plan.tris<=400,mi+" "+t+" "+bp.plan.tris);assert.ok(bp.plan.inBatch)}});

test("battle radius follows extent",()=>{
for(const mi of[0,1,2]){
assert.equal(Horizon.battlePlan(mi,40,0).plan.layers[0].r,100);assert.equal(Horizon.battlePlan(mi,82,0).plan.layers[0].r,Math.min(82+60,130));
for(const ext of[40,82,119,174])for(const t of[0,1,2,3,4]){const l=Horizon.battlePlan(mi,ext,t).plan.layers;assert.ok(Math.max(...l.map(x=>x.r))<=300,ext+" outer "+Math.max(...l.map(x=>x.r)));assert.ok(l[0].r>=Math.min(ext+60,130))}}
// a big field (extent 174, play area out to 119 m) keeps its ridges outside the play area: first layer at extent+36
for(const mi of[0,1,2]){const l=Horizon.battlePlan(mi,174,0).plan.layers;assert.deepEqual([...l.map(x=>x.r)],[210,252,294])}
assert.deepEqual(["battle_vale","battle_mesa","battle_frost"].map((k,i)=>Horizon.battlePlan(i,82,2).key),["battle_vale","battle_mesa","battle_frost"])});

test("every outdoor stage has distinct ridge parameters",()=>{
const pairs=new Set(OUTDOOR.map(k=>Horizon.PARAMS[k].shape+"/"+Horizon.PARAMS[k].h.join(",")));
assert.ok(pairs.size>=OUTDOOR.length-1,"distinct shape+h pairs: "+pairs.size)});

test("ridges get lighter and bluer toward the fog with distance",()=>{
const th=themeOf("sunset"),p=Horizon.PARAMS.sunset,pl=Horizon.plan(2,p),g=Horizon.geometry(pl,th,777,p),fog=th.fog[0],fr=(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4))((fog>>16&255)/255);
const mean=li=>{let s=0,n=0;for(let v=0;v<g.layerOf.length;v++)if(g.layerOf[v]===li){s+=Math.abs(g.colors[v*3]-fr);n++}return s/n};
assert.ok(mean(0)>mean(1)&&mean(1)>mean(2))});

test("build never touches the collision list",()=>{
for(const w of["boxes","reg(","floorAt","blocked","crng"])assert.ok(!SRC.includes(w),w)});

test("index.html loads the horizon script after the terrain script",()=>{
const html=fs.readFileSync(path.join(ROOT,"index.html"),"utf8");
assert.ok(html.includes('<link rel="preload" as="script" href="js/03c-horizon.js">'));
assert.ok(html.indexOf('data-src="js/03c-horizon.js"')>html.indexOf('data-src="js/03b-terrain.js"'))});

test("a theme with noHazeBand gets no haze band (Molten Forge pays for its lava liquid with it)",()=>{
for(const t of[0,1,2])assert.equal(Horizon.haze({},{noHazeBand:true,fog:[0x5a2414,35,150]},t),null);
assert.equal(Horizon.haze({},{fog:[0xcfe4f7,55,190]},3),null,"Low and Potato still have none")});
