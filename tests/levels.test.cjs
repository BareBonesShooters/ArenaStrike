"use strict";
// Monster Rush levels: loads js/06g-levels.js and every js/06h-lv-*.js in a sandbox with stand-in 3D objects,
// then checks the schedule, scaling, rewards, and that every level's props, skin and boss special run cleanly.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
// a do-anything object: any property, call or `new` returns another one, and it reads as 0 in maths
function any(){const f=function(){};const store={};return new Proxy(f,{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="then"?undefined:k in store?store[k]:(store[k]=any()),set:(t,k,v)=>{store[k]=v;return true},apply:()=>any(),construct:()=>any()})}
function load(){
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const ctx={console,Math,Object,Array,JSON,Number,String,Set,Map,Symbol,Promise,THEMES:{},T:any(),SOFTDOT:any(),document:any(),performance:{now:()=>0},
mode:"waves",PT:{on:false},wave:1,diff:"medium",state:"play",menuOpen:false,E:[],P:{x:0,y:0,z:0,vx:0,vz:0,hp:100,max:100,prot:0},H:40,rnd,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
setTimeout:fn=>{fn();return 0},flash(){},snd(){},hit(){},ringFx(){},Fx:{burst(){}},Gfx:{flare(){},bolt(){},crack(){}},spit(){},spawnMon(){},bossHit(){},module:undefined};
ctx.globalThis=ctx;vm.createContext(ctx);
const files=["06g-levels.js",...fs.readdirSync(path.join(ROOT,"js")).filter(f=>/^06h-lv-.*\.js$/.test(f)).sort()];
for(const f of files)vm.runInContext(fs.readFileSync(path.join(ROOT,"js",f),"utf8")+"\n;globalThis.LV=LV;globalThis.LV_REG=LV_REG;globalThis.LV_ORDER=LV_ORDER;globalThis.LV_DIFF=LV_DIFF;",ctx,{filename:f});
return ctx}
const C=load(),{LV,LV_REG,LV_ORDER}=C;
const at=(w,d)=>{C.wave=w;if(d)C.diff=d};

test("index.html loads the level system and every level file",()=>{
const html=fs.readFileSync(path.join(ROOT,"index.html"),"utf8");
assert.ok(html.includes('src="js/06g-levels.js"'));
for(const id of LV_ORDER)assert.ok(html.includes(`src="js/06h-lv-${id}.js"`),id+" script tag");
assert.ok(html.indexOf("06g-levels.js")<html.indexOf("06h-lv-"),"core loads before level files");});

test("eight distinct levels are registered in order",()=>{
assert.equal(LV_ORDER.length,8);
for(const id of LV_ORDER){const d=LV_REG[id];assert.ok(d,id+" registered");assert.equal(d.id,id);assert.ok(C.THEMES["lv_"+id],id+" theme")}
const uniq=f=>new Set(LV_ORDER.map(id=>f(LV_REG[id]))).size;
assert.equal(uniq(d=>d.n),8,"names");assert.equal(uniq(d=>d.theme.sky.join()),8,"skies");assert.equal(uniq(d=>d.theme.gr.base),8,"ground colours");
assert.equal(uniq(d=>d.boss.name),8,"boss names");assert.equal(uniq(d=>d.mon.names[0]),8,"monster families");});

test("each level has monsters, a boss and a known modifier",()=>{
for(const id of LV_ORDER){const d=LV_REG[id];
assert.equal(d.mon.names.length,7,id);assert.ok(d.mon.weights.length>=3,id);assert.equal(typeof d.skin,"function",id);assert.equal(typeof d.props,"function",id);
const b=d.boss;assert.ok(b.scale>=2&&b.scale<=3,id+" boss scale");assert.ok(b.minions>=3&&b.minions<=8,id+" minions");assert.equal(typeof b.special,"function",id+" special");
assert.ok(Object.keys(b.attacks).length>=3&&b.attacks.special>0,id+" attacks");assert.ok(LV.MODS[d.mod],id+" modifier "+d.mod)}
assert.equal(new Set(LV_ORDER.map(id=>LV_REG[id].boss.minions+":"+Object.entries(LV_REG[id].boss.attacks).join())).size,8,"boss kits differ");});

// the level context a world build hands to props(c): counts what the level places; fx is the MapFx stand-in (any() by default)
function mkCtx(id,fx,R,lamps){
const st={parts:0,solids:0,out:[],rng:0,boxes:[],lights:[],nl:0,ne:0},boxes=[],rn=R||C.rnd,rng=()=>{st.rng++;return rn()};
const free=(x,z,r)=>Math.abs(x)<38-r&&Math.abs(z)<38-r&&!boxes.some(b=>Math.abs(x-b[0])<b[2]/2+r&&Math.abs(z-b[1])<b[3]/2+r);
const reg=(x,z,w,dd,h)=>{st.solids++;boxes.push([x,z,w,dd]);st.boxes.push([x,z,w,dd,h]);if(Math.abs(x)>40||Math.abs(z)>40)st.out.push([x,z])};
const c={fx,P:()=>{st.parts++},blk:(x,z,w,h,dd)=>{st.parts++;reg(x,z,w,dd,h)},reg,free,glow:any(),solid:any(),grp:any(),rng,crng:C.rnd,rr:(a,b)=>a+(b-a)*rng(),cr:(a,b)=>a+(b-a)*C.rnd(),
pick:a=>a[Math.floor(rng()*a.length)],cpick:a=>a[Math.floor(C.rnd()*a.length)],place:(n,fn,m)=>{let ok=0;for(let i=0;i<n*5&&ok<n;i++){if(fn((rng()-.5)*(80-(m||10)),(rng()-.5)*(80-(m||10)),Math.floor(rng()*4)))ok++}return ok},
pc:n=>n,crateAt:()=>true,crate:()=>true,barrel:()=>true,rock:()=>true,lerpC:a=>a,th:C.THEMES["lv_"+id],key:"lv_"+id,H:40,PI:Math.PI,U:any(),LOD:{props:1},light:(...a)=>{st.lights.push(a);if(!lamps)return any();const [,,,,,,extra,own]=a; // lamps={high}: the world's real caps (4 normal, 4 extra on High and up) and the rng draw each created lamp makes (the own flag uses the looks stream)
if(extra){if(!lamps.high||st.ne>=4)return null;st.ne++}else{if(st.nl>=4)return null;st.nl++}(own?C.rnd:rng)();return any()},halo:()=>any(),add:o=>o,anim:()=>{}};
return{c,st}}
// a MapFx stand-in that records which effect helpers a level asks for (rng stays real so levels can draw from it)
function recorder(over){over=over||{};const calls=[];const fx=new Proxy({},{get:(t,k)=>k in over?(...a)=>{calls.push(String(k));return over[k]}:k==="rng"?()=>C.rnd:k==="tierOk"?()=>true:k==="animated"||k==="reduced"?()=>false:(...a)=>{calls.push(String(k));return any()}});return{fx,calls}}

test("props, ground paint, skins and boss specials run without errors",()=>{
for(const id of LV_ORDER.filter(i=>LV_REG[i])){const d=LV_REG[id];const {c,st}=mkCtx(id,any());
assert.doesNotThrow(()=>d.props(c),id+" props");
assert.ok(st.parts>=150,id+" has a full set of scenery ("+st.parts+" pieces)");assert.ok(st.solids>=15,id+" has solid cover ("+st.solids+")");
assert.deepEqual(st.out,[],id+" solid props stay inside the walls");
if(d.paint)assert.doesNotThrow(()=>d.paint(any(),1024,12.8,C.rnd),id+" paint");
const u={head:any(),torso:any(),arms:[any(),any()],legs:[any(),any()],mats:[0,1,2,3,4,5,6].map(()=>any())};
for(let k=0;k<7;k++)assert.doesNotThrow(()=>d.skin({userData:u,scale:any(),add(){},traverse(){}},k,{}),id+" skin "+k);
assert.doesNotThrow(()=>d.skin({userData:u,scale:any(),add(){},traverse(){}},2,{boss:true}),id+" boss skin");
C.E=[];const e={g:{position:{x:5,y:0,z:5}},dmg:40,hp:1,lvDef:d.boss};C.E.push(e);
assert.doesNotThrow(()=>d.boss.special(e,LV.BA),id+" boss special");
if(d.frame)assert.doesNotThrow(()=>d.frame(.016,1),id+" frame")}});

test("hollow, dunes, corrupt and spire ask MapFx for their signature",()=>{
const want={hollow:["weather"],dunes:["streaks","band"],corrupt:["weather"],spire:["weather","lightning"]};
for(const [id,names] of Object.entries(want)){const r=recorder(),{c}=mkCtx(id,r.fx);LV_REG[id].props(c);assert.deepEqual(r.calls,names,id)}});

test("the signature effects keep to their budgets and names",()=>{
// every effect call carries a name, keeps below head height or far away, and stays semi-transparent
const seen={};const fx=new Proxy({},{get:(t,k)=>k==="rng"?()=>C.rnd:k==="tierOk"?()=>true:(...a)=>{(seen[k]=seen[k]||[]).push(a.length>1?a[a.length-1]:a[0]);return any()}});
for(const id of["hollow","dunes","corrupt","spire"]){const {c}=mkCtx(id,fx);LV_REG[id].props(c)}
const byName=n=>[].concat(...Object.values(seen)).find(o=>o&&o.name===n);
const want={fireflies:"weather",ash:"weather",rain:"weather",sandstreaks:"streaks",mirage:"band"};
for(const [n,k] of Object.entries(want)){const o=byName(n);assert.ok(o,n+" is asked for");assert.ok((seen[k]||[]).includes(o),n+" through "+k)}
assert.equal(byName("fireflies").n,900);assert.equal(byName("fireflies").col,0xc8ff7a);assert.equal(byName("ash").n,1400);assert.equal(byName("ash").vy,.6);
assert.equal(byName("rain").n,3200);assert.equal(byName("rain").vy,-16);assert.equal(byName("rain").streak,.55);
assert.ok(byName("sandstreaks").y1<=.9&&byName("sandstreaks").count===48);assert.equal(byName("mirage").r,230);
for(const n of["fireflies","ash","rain","sandstreaks","mirage"])assert.ok(byName(n).alpha<=.55,n+" alpha");
assert.ok(typeof(seen.lightning||[])[0]==="object"&&seen.lightning[0].seed>0,"lightning gets a seed from the theme")});

test("only hollow, frost and forge let their own particles replace the old motes",()=>{
const own=["hollow","frost","forge"];
for(const id of own){assert.equal(LV_REG[id].theme.fxMotes,true,id);assert.ok(LV_REG[id].theme.motes,id+": the motes stay in the theme for Low and Potato")}
for(const id of LV_ORDER.filter(i=>!own.includes(i)))assert.ok(!LV_REG[id].theme.fxMotes,id)});

test("only forge drops the horizon haze band",()=>{
assert.equal(LV_REG.forge.theme.noHazeBand,true);
for(const id of LV_ORDER.filter(i=>i!=="forge"))assert.ok(!LV_REG[id].theme.noHazeBand,id)});

test("hollow has a cool mist tint",()=>{const m=LV_REG.hollow.theme.mist;assert.ok(m&&m[3][2]>m[3][0],"blue over red in the mist tint")});
test("corrupt has vertex jitter",()=>{assert.equal(LV_REG.corrupt.theme.jitter,.05)});

test("levels still run when MapFx is missing",()=>{
for(const id of LV_ORDER){const {c}=mkCtx(id,null);assert.doesNotThrow(()=>LV_REG[id].props(c),id+" with fx null")}});

test("level, wave slot and modifier schedule",()=>{
at(1);assert.equal(LV.cur().id,"hollow");assert.equal(LV.slot(),1);
at(5);assert.equal(LV.slot(),5);assert.equal(LV.cur().id,"hollow");
at(6);assert.equal(LV.cur().id,"dunes");
for(let i=0;i<16;i++){assert.equal(LV.modFor(i,2),LV_REG[LV_ORDER[i%8]].mod)}
const slot4=[0,1,2,3,4,5,6,7].map(i=>LV.modFor(i,4));
assert.equal(slot4.filter(m=>m==="blizzard").length,4,"blizzard every other level");assert.ok(slot4.includes("ghost"),"ghost level");
const newMods=["blackout","heatwave","surge","frenzy","giants","glass","goldrush"].filter(m=>LV.MODS[m]);assert.ok(newMods.length>=3);
at(66);assert.equal(LV.cur().id,"swamp");assert.equal(LV.cycle(),1);});

test("the Corrupted level arrives right after wave 10, every cycle",()=>{
assert.equal(LV_ORDER[2],"corrupt");assert.equal(LV_REG.corrupt.corrupt,true);
for(const w of[11,12,13,14,15,51,55]){at(w);assert.equal(LV.cur().id,"corrupt",String(w))}
at(10);assert.notEqual(LV.cur().id,"corrupt");at(16);assert.notEqual(LV.cur().id,"corrupt");});

test("difficulty and rewards ramp",()=>{
const coins=d=>{at(1,d);return LV.coinMul()},xp=d=>{at(1,d);return LV.bpMul()};
assert.ok(coins("easy")<coins("medium")&&coins("medium")<coins("hard")&&coins("hard")<coins("impossible"),"coin multipliers by difficulty");
assert.ok(xp("easy")<xp("medium")&&xp("medium")<xp("hard")&&xp("hard")<xp("impossible"),"XP multipliers by difficulty");
at(1,"medium");assert.equal(LV.coinMul(),1);const c1=LV.coinMul(),r1=LV.ramp(),x1=LV.bpMul();
at(26,"medium");assert.ok(LV.coinMul()>c1&&LV.bpMul()>x1&&LV.ramp()>r1&&LV.xpMul()>1,"later levels pay and hit harder");
at(36);const r8=LV.ramp();at(41);assert.ok(LV.ramp()-r8>.3,"second cycle jumps in toughness");
assert.ok(LV.countCap()>30&&LV.spdCap()>5.4);
C.PT.on=true;at(26);assert.equal(LV.cur(),null,"online co-op keeps the classic arena");assert.equal(LV.ramp(),1);C.PT.on=false;});

// ---- Task 5: frost, swamp, forge and temple ----
const seeded=n=>{let s=n;return()=>{s=(s*16807)%2147483647;return s/2147483647}};
// the numbers of the unchanged levels, measured with fx:null and seed 99 before this task (P pieces, solid boxes, rng draws)
const STATIC={frost:{P:721,reg:85,rng:882},swamp:{P:631,reg:41,rng:1657},forge:{P:394,reg:64,rng:457},temple:{P:703,reg:56,rng:1933}};

test("frost, swamp, forge and temple ask MapFx for their signature",()=>{
const want={frost:["weather","weather","footprints"],swamp:["liquid","bubbles"],forge:["liquid","weather"],temple:["vines","shafts"]};
for(const [id,names] of Object.entries(want)){const r=recorder(),{c}=mkCtx(id,r.fx);LV_REG[id].props(c);assert.deepEqual(r.calls,names,id)}});

test("the batch 2 signatures use the brief's values",()=>{
const got={};const fx=new Proxy({},{get:(t,k)=>k==="rng"?()=>C.rnd:k==="tierOk"?()=>true:(...a)=>{(got[k]=got[k]||[]).push(a);return any()}});
for(const id of["frost","swamp","forge","temple"]){const {c}=mkCtx(id,fx);LV_REG[id].props(c)}
const w=n=>got.weather.map(a=>a[1]).find(o=>o.name===n);
const far=w("snow-far"),near=w("snow-near"),emb=w("embers");
assert.ok(far&&near&&emb);
assert.equal(far.n,2600);assert.equal(far.vy,-1.4);assert.equal(far.size,.16);assert.equal(far.alpha,.35);assert.equal(far.box.y0,0);assert.equal(far.box.y1,18);
assert.equal(near.n,1500);assert.equal(near.vy,-2.2);assert.equal(near.size,.07);assert.equal(near.alpha,.45);assert.equal(near.box.y1,8);
for(const o of[far,near]){assert.equal(o.box.x0,-38);assert.equal(o.box.x1,38);assert.equal(o.box.z0,-38);assert.equal(o.box.z1,38);assert.ok(o.alpha<=.55)}
assert.equal(emb.n,1100);assert.equal(emb.vy,.9);assert.equal(emb.col,0xff8a2a);assert.equal(emb.alpha,.5);assert.equal(emb.box.y0,0);assert.equal(emb.box.y1,7);
const lq=got.liquid.map(a=>a[2]);
assert.ok(lq.some(o=>o.deep===0x2a4a12&&o.shallow===0x9dff3a&&o.foam===0xd8ff9a&&o.speed===.6),"swamp liquid colours");
assert.ok(lq.some(o=>o.deep===0x9a1c00&&o.shallow===0xff7a1a&&o.foam===0xffbe3c&&o.core===0xffdc50&&o.speed===1.2),"forge liquid colours");
for(const o of lq){assert.ok(o.seg>=8&&o.seg<=12,"coarser grid keeps the triangle budget ("+o.name+")")}
for(const o of lq)assert.ok(o.y>=.1,"liquid sits above the 0.1 m decals ("+o.name+")");
assert.equal(got.bubbles[0][2].count,5);assert.equal(got.footprints[0][1].max,32);
assert.equal(got.shafts[0][1].count,8);assert.ok(got.vines[0][1].length>=20,"vines hang from the columns and canopy");
for(const a of got.liquid)assert.ok(a[1].length>=3&&a[1].every(q=>q.w>0&&q.d>0&&isFinite(q.x)&&isFinite(q.z)&&q.ry!=null),"patch list is well formed")});

test("swamp and forge keep their static pools when liquid is null",()=>{
for(const id of["swamp","forge"]){
const r=recorder({liquid:null}),{c,st}=mkCtx(id,r.fx,seeded(99));LV_REG[id].props(c);
assert.equal(st.parts,STATIC[id].P,id+" pieces with liquid null, effects asked for");assert.equal(st.solids,STATIC[id].reg,id+" boxes");
const r2=recorder({liquid:null,tierOk:false}),m2=mkCtx(id,r2.fx,seeded(99));LV_REG[id].props(m2.c);
assert.equal(m2.st.parts,STATIC[id].P,id+" pieces on Low (tierOk false)");
const n=mkCtx(id,null,seeded(99));LV_REG[id].props(n.c);assert.equal(n.st.parts,STATIC[id].P,id+" pieces with fx null");
const real=mkCtx(id,recorder().fx,seeded(99));LV_REG[id].props(real.c);assert.ok(real.st.parts<STATIC[id].P,id+": the liquid replaces the static glowing tops")}});

test("signature effects never draw from rng",()=>{
for(const id of LV_ORDER){
const a=mkCtx(id,null,seeded(99));LV_REG[id].props(a.c);
const b=mkCtx(id,recorder().fx,seeded(99));LV_REG[id].props(b.c);
const d=mkCtx(id,recorder({liquid:null,tierOk:false}).fx,seeded(99));LV_REG[id].props(d.c);
assert.equal(b.st.rng,a.st.rng,id+" rng draws with effects");assert.deepEqual(b.st.boxes,a.st.boxes,id+" collision boxes with effects");
assert.equal(d.st.rng,a.st.rng,id+" rng draws on Low");assert.deepEqual(d.st.boxes,a.st.boxes,id+" collision boxes on Low")}
for(const id of Object.keys(STATIC)){const n=mkCtx(id,null,seeded(99));LV_REG[id].props(n.c);assert.equal(n.st.rng,STATIC[id].rng,id+" rng draws are the ones before this task");assert.equal(n.st.solids,STATIC[id].reg,id)}});

test("forge adds at most 3 own-stream lava lights and keeps every rng draw of the old lights",()=>{
const r=recorder(),{c,st}=mkCtx("forge",r.fx,seeded(99));LV_REG.forge.props(c);
const own=st.lights.filter(a=>a[7]===true);assert.ok(own.length>=1&&own.length<=3,"lava lights: "+own.length);
for(const a of own){assert.equal(a[6],true,"extra lights");assert.equal(a[3],0xff6a1a)}
const n=mkCtx("forge",null,seeded(99));LV_REG.forge.props(n.c);assert.equal(n.st.lights.filter(a=>a[7]===true).length,0,"none without MapFx");
const d=mkCtx("forge",recorder({liquid:null,tierOk:false}).fx,seeded(99));LV_REG.forge.props(d.c);assert.equal(d.st.lights.filter(a=>a[7]===true).length,0,"none on Low")});

test("temple vine anchors come from the columns and trees, not from new rng draws",()=>{
const got=[];const fx=new Proxy({},{get:(t,k)=>k==="rng"?()=>C.rnd:k==="tierOk"?()=>true:k==="vines"?(g,an,o)=>{got.push(an);return any()}:()=>any()});
const {c}=mkCtx("temple",fx,seeded(99));LV_REG.temple.props(c);const an=got[0];
assert.ok(an.length>=20);for(const q of an){assert.ok(q.y>=1&&q.y<=16&&Math.abs(q.x)<45&&Math.abs(q.z)<45&&(q.len==null||q.len>0.5&&q.len<9),JSON.stringify(q))}});

test("forge keeps every rng draw and collision box with the lava lamps, with liquid null and with fx null (High and up, and below)",()=>{
for(const high of[true,false]){const L={high};
const base=mkCtx("forge",null,seeded(99),L);LV_REG.forge.props(base.c);
const withLamps=mkCtx("forge",recorder().fx,seeded(99),L);LV_REG.forge.props(withLamps.c);
const liqNull=mkCtx("forge",recorder({liquid:null}).fx,seeded(99),L);LV_REG.forge.props(liqNull.c);
const lowFx=mkCtx("forge",recorder({liquid:null,tierOk:false}).fx,seeded(99),L);LV_REG.forge.props(lowFx.c);
const tag=high?"High and up":"Medium and below";
for(const [n,r] of Object.entries({withLamps,liqNull,lowFx})){assert.equal(r.st.rng,base.st.rng,tag+": rng draws, "+n);assert.deepEqual(r.st.boxes,base.st.boxes,tag+": boxes, "+n)}
const own=withLamps.st.lights.filter(a=>a[7]===true).length;
if(high){assert.ok(own>=1,"the lava lamps exist on High and up");assert.equal(withLamps.st.ne,4,"the extra-lamp cap is shared: 4 in all");assert.equal(base.st.ne,4,"braziers alone fill the cap today");
assert.ok(withLamps.st.lights.filter(a=>a[6]===true&&a[7]!==true).length>withLamps.st.ne-own,"some braziers lost their lamp to a lava lamp, so the burn path ran")}
else assert.equal(withLamps.st.ne,0,"no extra lamps below High")}});
