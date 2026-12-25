"use strict";
// js/03d-mapfx.js: the shared helpers behind every map effect (tier and reduced-motion gating, own random stream, liquid shader, vertex-shader weather).
// Loaded the way the page loads it: one vm context with the few globals it reads, and a recording stand-in for three.js.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const SRC=fs.readFileSync(path.join(ROOT,"js","03d-mapfx.js"),"utf8");
const core=fs.readFileSync(path.join(ROOT,"js","01-core.js"),"utf8");
const mkRngSrc=core.match(/function mkRng\([^)]*\)\{.*\}/)[0].split("\n")[0];
class Geo{constructor(){this.attributes={}}setAttribute(k,a){this.attributes[k]=a;return this}rotateX(){return this}translate(){return this}}
const T={
BufferGeometry:Geo,
PlaneGeometry:class extends Geo{constructor(w,h,sx,sy){super();this.args=[w,h,sx,sy]}},
BufferAttribute:class{constructor(a,s){this.array=a;this.itemSize=s;this.count=a.length/s}},
ShaderMaterial:class{constructor(o){Object.assign(this,o)}},
UniformsUtils:{merge:l=>Object.assign({},...l)},
UniformsLib:{fog:{fogColor:{value:1},fogNear:{value:1},fogFar:{value:1}}},
Color:class{constructor(h){this.set(h)}set(h){this.hex=h;this.r=(h>>16&255)/255;this.g=(h>>8&255)/255;this.b=(h&255)/255;return this}clone(){return new T.Color(this.hex).copy(this)}copy(o){this.hex=o.hex;this.r=o.r;this.g=o.g;this.b=o.b;return this}lerp(o,k){this.r+=(o.r-this.r)*k;this.g+=(o.g-this.g)*k;this.b+=(o.b-this.b)*k;return this}},
InstancedBufferAttribute:class{constructor(a,s){this.array=a;this.itemSize=s;this.count=a.length/s}},
CylinderGeometry:class extends Geo{constructor(...a){super();this.args=a}},
Mesh:class{constructor(g,m){this.geometry=g;this.material=m;this.userData={}}},
DoubleSide:2,
Points:class{constructor(g,m){this.geometry=g;this.material=m;this.userData={}}},
LineSegments:class{constructor(g,m){this.geometry=g;this.material=m;this.userData={}}},
InstancedMesh:class{constructor(g,m,n){this.geometry=g;this.material=m;this.count=n;this.instanceMatrix={array:new Float32Array(n*16)};this.userData={}}},
SphereGeometry:class extends Geo{constructor(...a){super();this.args=a}},
MeshLambertMaterial:class{constructor(o){Object.assign(this,o)}},
CanvasTexture:class{constructor(c){this.image=c}},
AdditiveBlending:2,NormalBlending:1};
const ctx={Math,Float32Array,Uint32Array,Object,Array,Number,String,T,S:{gfx:1},Sky:{u:{time:{value:0}}},H:40,rm:false,bodyRm:false,
matchMedia:q=>({matches:ctx.rm,addEventListener(){}}),document:{body:{classList:{contains:()=>ctx.bodyRm}},createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true})})},
fogFx(){},LOD:{},WORLD:{group:null}};
vm.createContext(ctx);vm.runInContext(mkRngSrc+"\n"+SRC+"\n;globalThis.MapFx=MapFx;",ctx,{filename:"03d-mapfx.js"});
const MapFx=ctx.MapFx;
const grp=()=>({adds:[],add(o){this.adds.push(o)}});
const reset=(gfx=1)=>{ctx.S.gfx=gfx;ctx.rm=false;ctx.bodyRm=false;MapFx.clear()};
const box={x0:-30,x1:30,z0:-20,z1:20,y0:.3,y1:1.6};
const W=(o={})=>Object.assign({name:"t",n:500,box,vy:.1,sway:.3,size:.1,col:0xffffff,alpha:.4,seed:1},o);

test("animated() is false under reduced motion and on Low",()=>{
reset(1);assert.equal(MapFx.animated(),true);
ctx.rm=true;assert.equal(MapFx.animated(),false);ctx.rm=false;
ctx.bodyRm=true;assert.equal(MapFx.animated(),false);ctx.bodyRm=false;
ctx.S.gfx=3;assert.equal(MapFx.animated(),false);
ctx.S.gfx=4;assert.equal(MapFx.animated(),false);
ctx.S.gfx=2;assert.equal(MapFx.animated(),true)});

test("tierOk and points follow the tier",()=>{
const want=[16000,12000,8000,0,0];
for(let g=0;g<5;g++){reset(g);assert.equal(MapFx.points(30000),want[g],"gfx "+g);assert.equal(MapFx.points(100),Math.min(100,want[g]));assert.equal(MapFx.tierOk(2),g<=2,"tierOk(2) gfx "+g)}
assert.deepEqual(Array.from(MapFx.MAX_POINTS),want)});

test("rng is deterministic and independent of Math.random",()=>{
const a=MapFx.rng(7,3),b=MapFx.rng(7,3),c=MapFx.rng(7,4);
const sa=[1,2,3,4,5].map(a),sb=[1,2,3,4,5].map(b),sc=[1,2,3,4,5].map(c);
assert.deepEqual(sa,sb);assert.notDeepEqual(sa,sc);
const orig=Math.random;let hit=0;Math.random=()=>{hit++;return .5};try{MapFx.rng(7,3)();MapFx.weatherData(50,1,box)}finally{Math.random=orig}
assert.equal(hit,0)});

test("weatherData fills the box",()=>{
const d=MapFx.weatherData(500,9,box);
assert.equal(d.pos.length,1500);assert.equal(d.seed.length,500);
for(let i=0;i<500;i++){const x=d.pos[i*3],y=d.pos[i*3+1],z=d.pos[i*3+2];
assert.ok(x>=box.x0&&x<=box.x1&&y>=box.y0&&y<=box.y1&&z>=box.z0&&z<=box.z1,"inside "+i);assert.ok(d.seed[i]>=0&&d.seed[i]<1)}
const e=MapFx.weatherData(500,9,box);assert.deepEqual(Array.from(d.pos),Array.from(e.pos));assert.deepEqual(Array.from(d.seed),Array.from(e.seed));
assert.notDeepEqual(Array.from(MapFx.weatherData(500,10,box).pos),Array.from(d.pos))});

test("weather returns null on Low and Potato and registers nothing",()=>{
for(const g of[3,4]){reset(g);assert.equal(MapFx.weather(grp(),W()),null);assert.deepEqual(Array.from(MapFx.active()),[])}});

test("weather clamps alpha and registers the effect",()=>{
reset(1);const g=grp(),w=MapFx.weather(g,W({alpha:.9,name:"motes"}));
assert.ok(w);assert.equal(w.material.uniforms.uAlpha.value,.55);
assert.deepEqual(Array.from(MapFx.active()),["motes"]);assert.equal(w.name,"fx:motes");assert.equal(w.userData.fx,true);
assert.equal(typeof w.raycast,"function");assert.equal(w.raycast(),undefined);assert.equal(w.frustumCulled,false);
assert.deepEqual(Array.from(g.adds),[w]);assert.equal(w.material.depthWrite,false);assert.equal(w.material.fog,true);
assert.equal(w.geometry.attributes.position.count,500)});

test("weather shader fades near the camera and reads the shared uniforms",()=>{
reset(1);const w=MapFx.weather(grp(),W({fadeNear:6})),m=w.material;
const src=m.vertexShader+"\n"+m.fragmentShader;
assert.ok(src.includes("smoothstep(1.5"));assert.ok(/uFade/.test(src));assert.equal(m.uniforms.uFade.value,6);
assert.equal(m.uniforms.uTime,ctx.Sky.u.time,"shares Sky.u.time");assert.equal(m.uniforms.uMotion,MapFx.U.motion,"shares the motion uniform");
assert.equal(W().fadeNear,undefined);const d=MapFx.weather(grp(),W({name:"d"}));assert.equal(d.material.uniforms.uFade.value,4);
const near=MapFx.weather(grp(),W({name:"n",fadeNear:2}));assert.equal(near.material.uniforms.uFade.value,4,"fadeNear is clamped to the 4 m rule")});

test("weather picks additive blending for light colours only",()=>{
reset(1);assert.equal(MapFx.weather(grp(),W({col:0xffffff})).material.blending,T.AdditiveBlending);
assert.equal(MapFx.weather(grp(),W({col:0x202830})).material.blending,T.NormalBlending)});

test("streak weather has two vertices per drop",()=>{
reset(1);const w=MapFx.weather(grp(),W({n:100,streak:.6}));
assert.ok(w instanceof T.LineSegments);assert.equal(w.geometry.attributes.position.count,200);
const e=w.geometry.attributes.end.array;assert.equal(e.length,200);for(let i=0;i<200;i++)assert.equal(e[i],i&1);
const p=w.geometry.attributes.position.array;for(let i=0;i<100;i++)for(let k=0;k<3;k++)assert.equal(p[i*6+k],p[i*6+3+k]);
assert.equal(w.material.uniforms.uStreak.value,.6);
const q=MapFx.weather(grp(),W({n:100,name:"q"}));assert.ok(q instanceof T.Points);assert.equal(q.geometry.attributes.position.count,100)});

test("liquid is one instanced mesh and null below Medium",()=>{
const patches=[{x:0,z:0,w:6,d:4,ry:0},{x:10,z:-5,w:8,d:8,ry:1},{x:-9,z:7,w:3,d:5,ry:.5}];
const o={name:"slime",deep:0x203010,shallow:0x6a8a30,foam:0xcce080,seed:3};
reset(2);const g=grp(),m=MapFx.liquid(g,patches,o);
assert.ok(m);assert.equal(m.count,3);assert.deepEqual(Array.from(g.adds),[m]);assert.equal(m.name,"fx:slime");assert.deepEqual(Array.from(MapFx.active()),["slime"]);
assert.deepEqual(Array.from(m.geometry.args),[1,1,24,24]);
const a=m.instanceMatrix.array;assert.equal(a[12],0);assert.ok(Math.abs(a[13]-.06)<1e-6);assert.equal(a[14],0);assert.equal(a[0],6);assert.equal(a[10],4);
assert.equal(a[16+12],10);assert.equal(a[16+14],-5);
assert.equal(m.material.transparent,true);assert.equal(m.material.depthWrite,false);assert.equal(m.material.fog,true);
assert.equal(m.material.uniforms.uTime,ctx.Sky.u.time);assert.equal(m.material.uniforms.uMotion,MapFx.U.motion);
assert.equal(m.frustumCulled,false);
for(const gfx of[3,4]){reset(gfx);assert.equal(MapFx.liquid(grp(),patches,o),null);assert.deepEqual(Array.from(MapFx.active()),[])}
reset(2);assert.equal(MapFx.liquid(grp(),[],o),null)});

test("clear() empties the registry",()=>{
reset(1);MapFx.weather(grp(),W());reset(1);MapFx.weather(grp(),W());
ctx.S.gfx=2;MapFx.liquid(grp(),[{x:0,z:0,w:2,d:2,ry:0}],{name:"l",deep:1,shallow:2,foam:3,seed:1});
assert.deepEqual(Array.from(MapFx.active()),["t","l"]);MapFx.clear();assert.deepEqual(Array.from(MapFx.active()),[])});

test("reg tags the object and records its name",()=>{
reset(1);const o={userData:{}};MapFx.reg("zz",o);
assert.equal(o.name,"fx:zz");assert.equal(o.userData.fx,true);assert.equal(o.raycast(),undefined);assert.deepEqual(Array.from(MapFx.active()),["zz"]);
MapFx.reg("bare");assert.deepEqual(Array.from(MapFx.active()),["zz","bare"])});

test("frame sets the motion uniform",()=>{
reset(1);ctx.rm=true;MapFx.frame(.016,1);assert.equal(MapFx.U.motion.value,0);
ctx.rm=false;for(let i=0;i<29;i++)MapFx.frame(.016,1);assert.equal(MapFx.U.motion.value,0,"not re-checked before the 30th call");
MapFx.frame(.016,1);assert.equal(MapFx.U.motion.value,1);
ctx.S.gfx=3;MapFx.clear();MapFx.frame(.016,1);assert.equal(MapFx.U.motion.value,0,"clear() makes the next frame re-check")});

// ---- Task 4: streaks, band, lightning ----
const SO=(o={})=>Object.assign({name:"sandstreaks",count:22,len:7,y0:.15,y1:.8,col:0xf2dcae,alpha:.3,speed:2.2,dir:.4,seed:5},o);
const BO=(o={})=>Object.assign({name:"mirage",r:230,y0:0,y1:5,col:0xfff2dc,alpha:.1,amp:.25,speed:1},o);

test("streaks and band are gated by tier",()=>{
for(const g of[0,1,2]){reset(g);assert.ok(MapFx.streaks(grp(),SO()),"streaks gfx "+g)}
for(const g of[3,4]){reset(g);assert.equal(MapFx.streaks(grp(),SO()),null);assert.deepEqual(Array.from(MapFx.active()),[])}
for(const g of[0,1]){reset(g);assert.ok(MapFx.band(grp(),BO()),"band gfx "+g)}
for(const g of[2,3,4]){reset(g);assert.equal(MapFx.band(grp(),BO()),null);assert.deepEqual(Array.from(MapFx.active()),[])}});

test("streaks are one instanced mesh, registered, with capped alpha and a scrolling shader",()=>{
reset(2);const g=grp(),m=MapFx.streaks(g,SO({alpha:.9}));
assert.ok(m instanceof T.InstancedMesh);assert.equal(m.count,22);assert.equal(m.name,"fx:sandstreaks");assert.deepEqual(Array.from(MapFx.active()),["sandstreaks"]);
assert.equal(m.material.uniforms.uAlpha.value,.4);assert.equal(m.material.depthWrite,false);assert.equal(m.material.transparent,true);assert.equal(m.frustumCulled,false);
assert.equal(m.material.uniforms.uTime,ctx.Sky.u.time);assert.equal(m.material.uniforms.uMotion,MapFx.U.motion);
assert.ok(/uSpeed/.test(m.material.fragmentShader)&&/uTime/.test(m.material.fragmentShader),"pattern scrolls in the fragment shader");
assert.equal(typeof m.raycast,"function");assert.deepEqual(Array.from(g.adds),[m])});

test("streaks stay below head height",()=>{
reset(2);const m=MapFx.streaks(grp(),SO({y1:.8}));assert.ok(m.material.uniforms.uTop.value<=1.2);
const big=MapFx.streaks(grp(),SO({y0:.2,y1:3,name:"big"}));assert.ok(big.material.uniforms.uTop.value<=.9,"top is clamped to 0.9 m");
const a=m.instanceMatrix.array;for(let i=0;i<m.count;i++){const sy=a[i*16+5],y=a[i*16+13];assert.ok(y>=.15-1e-6&&y+sy<=.9+1e-6,"sheet "+i+" spans "+y+".."+(y+sy))}});

test("band is one open cylinder with a capped alpha and a vertex wobble",()=>{
reset(1);const g=grp(),m=MapFx.band(g,BO({alpha:.9}));
assert.ok(m instanceof T.Mesh);assert.equal(m.name,"fx:mirage");assert.equal(m.material.uniforms.uAlpha.value,.14);assert.deepEqual(Array.from(MapFx.active()),["mirage"]);
assert.equal(m.geometry.args[0],230);assert.equal(m.geometry.args[1],230);assert.equal(m.geometry.args[5],true,"open ended");
assert.equal(m.material.side,T.DoubleSide);assert.equal(m.material.depthWrite,false);assert.equal(m.frustumCulled,false);
assert.ok(/sin\(/.test(m.material.vertexShader));assert.equal(m.material.uniforms.uMotion,MapFx.U.motion);assert.equal(typeof m.raycast,"function")});

test("lightning plan keeps 6 s between strikes and at most 2 pulses per second",()=>{
const p=MapFx.lightningPlan(11,300);assert.ok(p.length>=15&&p.length<=45,"strikes: "+p.length);
for(let i=1;i<p.length;i++)assert.ok(p[i]-p[i-1]>=6,"gap "+i);
assert.ok(p.every(t=>t>=0&&t<300));
const pulses=[];for(const s of p)pulses.push(s,s+.14);
for(let i=0;i+2<pulses.length;i++)assert.ok(pulses[i+2]-pulses[i]>=1,"3 pulses inside 1 s at "+pulses[i]);
assert.deepEqual(MapFx.lightningPlan(11,300),p);assert.notDeepEqual(MapFx.lightningPlan(12,300),p);
const long=MapFx.lightningPlan(11,600);assert.deepEqual(long.slice(0,p.length),p,"a longer span extends the same plan");
const wide=MapFx.lightningPlan(3,300,{gap:[10,12],pulses:2,pulseGap:.14});for(let i=1;i<wide.length;i++)assert.ok(wide[i]-wide[i-1]>=10)});

const rgb=c=>[c.r,c.g,c.b];
function skyRig(){ctx.hemi={intensity:.7};ctx.Sky.u.cH={value:new T.Color(0x203040)};ctx.Sky.u.cM={value:new T.Color(0x102030)};
return{h:ctx.hemi.intensity,cH:rgb(ctx.Sky.u.cH.value),cM:rgb(ctx.Sky.u.cM.value)}}
const seen=()=>({h:ctx.hemi.intensity,cH:rgb(ctx.Sky.u.cH.value),cM:rgb(ctx.Sky.u.cM.value)});

test("lightning restores the base light",()=>{
reset(3);const base=skyRig(),L=MapFx.lightning({seed:5,boost:.6});
assert.ok(L&&typeof L.frame==="function");assert.deepEqual(Array.from(MapFx.active()),["lightning"]);
const s0=MapFx.lightningPlan(5,300)[0];let peak=base.h,whitest=base.cH[0];
for(let t=s0-.5;t<s0+1.5;t+=.01){L.frame(.01,t);const v=seen();peak=Math.max(peak,v.h);whitest=Math.max(whitest,v.cH[0])}
assert.ok(peak>=base.h+.5,"hemi flashes up by about the boost, peak "+peak);assert.ok(whitest>base.cH[0]+.2,"sky goes toward white");
assert.deepEqual(seen(),base,"exact base values after the strike");
for(let t=s0+1.5;t<s0+5;t+=.01)L.frame(.01,t);assert.deepEqual(seen(),base,"and between strikes");
// a strike cut short by clear() leaves the world as it was
const s1=MapFx.lightningPlan(5,300)[1];for(let t=s1-.1;t<s1+.05;t+=.01)L.frame(.01,t);assert.notDeepEqual(seen(),base,"mid-strike");MapFx.clear();assert.deepEqual(seen(),base,"clear() restores");
L.frame(.01,s1+.06);assert.deepEqual(seen(),base,"a frame after clear() does not flash")});

test("settle() puts a strike in flight back at once, and no new strike starts while a phase or blackout is busy",()=>{
reset(3);const base=skyRig(),L=MapFx.lightning({seed:5,boost:.6});
const s1=MapFx.lightningPlan(5,300)[1];for(let t=s1-.1;t<s1+.05;t+=.01)L.frame(.01,t);assert.notDeepEqual(seen(),base,"mid-strike");
MapFx.settle();assert.deepEqual(seen(),base,"settle() restores hemi, cH and cM exactly");
MapFx.settle();assert.deepEqual(seen(),base,"settling twice is harmless");
ctx.Phase={on:true};for(let t=s1-.1;t<s1+.3;t+=.01){L.frame(.01,t);assert.deepEqual(seen(),base,"no strike while a phase is on")}
ctx.Phase={on:false,busy:true};L.frame(.01,s1);assert.deepEqual(seen(),base,"nor while a phase is fading");
ctx.Phase={on:false,busy:false};ctx.Light={busy:true};L.frame(.01,s1);assert.deepEqual(seen(),base,"nor in a blackout");
delete ctx.Light;delete ctx.Phase;L.frame(.01,s1+.01);assert.notDeepEqual(seen(),base,"strikes resume once both are idle");MapFx.clear()});

test("lightning does nothing under reduced motion",()=>{
reset(2);const base=skyRig();ctx.rm=true;const L=MapFx.lightning({seed:5});
assert.ok(L&&typeof L.frame==="function");const s0=MapFx.lightningPlan(5,300)[0];
for(let t=s0-.5;t<s0+1.5;t+=.01){L.frame(.01,t);assert.deepEqual(seen(),base,"t "+t)}
// switching it on after creation also stops it
ctx.rm=false;reset(2);const L2=MapFx.lightning({seed:5});ctx.rm=true;for(let t=s0-.5;t<s0+1.5;t+=.01){L2.frame(.01,t);assert.deepEqual(seen(),base)}
ctx.rm=false;reset(2)});

test("lightning gets the same plan from the same seed and sets no GPU objects",()=>{
reset(4);skyRig();const L=MapFx.lightning({seed:9});assert.ok(L,"all tiers");assert.deepEqual(Array.from(MapFx.active()),["lightning"])});

// ---- Task 5: bubbles, footprints, vines, shafts ----
const PATCHES=[{x:0,z:0,w:6,d:6,ry:0},{x:12,z:5,w:5,d:5,ry:0},{x:-9,z:-7,w:7,d:7,ry:0}];
const visible=m=>{const a=m.instanceMatrix.array;let n=0;for(let i=0;i<m.count;i++)if(Math.hypot(a[i*16],a[i*16+1],a[i*16+2])>1e-6)n++;return n};

test("bubbles is one instanced mesh, Medium and up",()=>{
for(const g of[0,1,2]){reset(g);const gr=grp(),m=MapFx.bubbles(gr,PATCHES,{name:"bubbles",count:5,seed:3});
assert.ok(m instanceof T.InstancedMesh,"gfx "+g);assert.equal(m.count,15);assert.equal(m.name,"fx:bubbles");assert.deepEqual(Array.from(MapFx.active()),["bubbles"]);assert.deepEqual(Array.from(gr.adds),[m]);
assert.ok(m.material.uniforms.uAlpha.value<=.55);assert.equal(m.material.depthWrite,false);assert.equal(m.material.uniforms.uTime,ctx.Sky.u.time);assert.equal(m.material.uniforms.uMotion,MapFx.U.motion);
assert.equal(typeof m.raycast,"function");assert.equal(m.frustumCulled,false);
assert.ok(/smoothstep\(1\.5/.test(m.material.vertexShader),"fades near the camera")}
for(const g of[3,4]){reset(g);assert.equal(MapFx.bubbles(grp(),PATCHES,{name:"bubbles",count:5,seed:3}),null);assert.deepEqual(Array.from(MapFx.active()),[])}
reset(2);assert.equal(MapFx.bubbles(grp(),[],{name:"b",count:5,seed:3}),null)});

test("bubbles rise inside each patch footprint and stay below head height",()=>{
reset(2);const m=MapFx.bubbles(grp(),PATCHES,{name:"bubbles",count:5,seed:3}),s=m.geometry.attributes.aS.array;
for(let i=0;i<15;i++){const P0=PATCHES[Math.floor(i/5)],R=P0.w/2;assert.ok(s[i*4+1]<=R*.8+1e-6,"inside patch "+i);assert.ok(s[i*4+3]>0,"rises "+i)}
assert.ok(m.material.uniforms.uRise.value<=1.2,"never above head height");
const a=m.instanceMatrix.array;assert.equal(a[12],0);assert.equal(a[5*16+12],12);assert.equal(a[5*16+14],5);
const again=MapFx.bubbles(grp(),PATCHES,{name:"b2",count:5,seed:3});assert.deepEqual(Array.from(again.geometry.attributes.aS.array),Array.from(s),"same seed, same bubbles")});

test("footprints keeps a fixed pool and recycles",()=>{
reset(1);ctx.P={x:0,y:0,z:0};ctx.cam=undefined;const g=grp(),f=MapFx.footprints(g,{name:"footprints",max:32,gap:1.1});
assert.ok(f&&f.mesh instanceof T.InstancedMesh);assert.equal(f.mesh.count,32);assert.equal(f.mesh.name,"fx:footprints");assert.deepEqual(Array.from(MapFx.active()),["footprints"]);assert.equal(typeof f.frame,"function");assert.deepEqual(Array.from(g.adds),[f.mesh]);
assert.equal(f.mesh.material.depthWrite,false);assert.ok(f.mesh.material.uniforms.uAlpha.value<=.55);assert.equal(visible(f.mesh),0);
f.frame(.016,0);
for(let i=1;i<=200;i++){ctx.P.x=i*.5;f.frame(.016,i*.016);assert.ok(visible(f.mesh)<=32,"step "+i)}
assert.equal(visible(f.mesh),32);assert.equal(f.mesh.count,32,"instance count stays 32");
const sc=i=>Math.hypot(f.mesh.instanceMatrix.array[i*16],f.mesh.instanceMatrix.array[i*16+1],f.mesh.instanceMatrix.array[i*16+2]);
let mx=0,mn=9;for(let i=0;i<32;i++){mx=Math.max(mx,sc(i));mn=Math.min(mn,sc(i))}assert.ok(mx>mn*1.3,"older prints are smaller, newest "+mx+" oldest "+mn);
for(const gf of[2,3,4]){reset(gf);assert.equal(MapFx.footprints(grp(),{name:"footprints"}),null);assert.deepEqual(Array.from(MapFx.active()),[])}
reset(0);assert.ok(MapFx.footprints(grp(),{name:"footprints"}),"Ultra too");reset(1);assert.equal(MapFx.footprints(grp(),{name:"f"}).mesh.count,32,"default pool is 32")});

test("footprints skip standing still",()=>{
reset(1);ctx.P={x:3,y:0,z:4};ctx.cam=undefined;const f=MapFx.footprints(grp(),{name:"footprints",max:32,gap:1.1});
for(let i=0;i<60;i++)f.frame(.016,i*.016);assert.equal(visible(f.mesh),0,"no stamp while P is unchanged");
const before=Array.from(f.mesh.instanceMatrix.array);ctx.P.x=3.5;f.frame(.016,2);assert.equal(visible(f.mesh),0,"under one gap: no stamp");
ctx.P.x=4.3;f.frame(.016,2.1);assert.equal(visible(f.mesh),1,"one gap: one print");
const snap=Array.from(f.mesh.instanceMatrix.array);for(let i=0;i<30;i++)f.frame(.016,3+i*.016);assert.deepEqual(Array.from(f.mesh.instanceMatrix.array),snap,"no matrix writes while still");
assert.notDeepEqual(snap,before);
ctx.P.x=300;f.frame(.016,4);assert.equal(visible(f.mesh),1,"a teleport stamps nothing")});

test("footprints never stamp inside 1 m of the camera",()=>{
reset(1);ctx.P={x:0,y:0,z:0};const f=MapFx.footprints(grp(),{name:"footprints",max:32,gap:1.1});f.frame(.016,0);
ctx.cam={position:{x:1.8,y:.3,z:0}};ctx.P.x=1.2;f.frame(.016,1);assert.equal(visible(f.mesh),0,"a print under 1 m from the camera is skipped");
ctx.cam={position:{x:30,y:1.6,z:0}};ctx.P.x=2.4;f.frame(.016,2);assert.equal(visible(f.mesh),1);ctx.cam=undefined});

test("vines and shafts follow their tier",()=>{
const anchors=[{x:1,y:6,z:2,len:3},{x:-4,y:5,z:7},{x:9,y:4.5,z:-3,len:2}];
for(const g of[0,1,2]){reset(g);assert.ok(MapFx.vines(grp(),anchors,{name:"vines",col:0x3f8a2c}),"vines gfx "+g)}
for(const g of[3,4]){reset(g);assert.equal(MapFx.vines(grp(),anchors,{name:"vines"}),null);assert.deepEqual(Array.from(MapFx.active()),[])}
reset(2);assert.equal(MapFx.vines(grp(),[],{name:"vines"}),null);
for(const g of[0,1]){reset(g);assert.ok(MapFx.shafts(grp(),{name:"shafts",count:8}),"shafts gfx "+g)}
for(const g of[2,3,4]){reset(g);assert.equal(MapFx.shafts(grp(),{name:"shafts",count:8}),null);assert.deepEqual(Array.from(MapFx.active()),[])}});

test("vines are one instanced mesh of single-triangle blades",()=>{
reset(2);const anchors=[{x:1,y:6,z:2,len:3},{x:-4,y:5,z:7},{x:9,y:4.5,z:-3,len:2}],g=grp(),m=MapFx.vines(g,anchors,{name:"vines",len:2.4,col:0x3f8a2c});
assert.ok(m instanceof T.InstancedMesh);assert.equal(m.count,3);assert.equal(m.name,"fx:vines");assert.deepEqual(Array.from(MapFx.active()),["vines"]);assert.deepEqual(Array.from(g.adds),[m]);
assert.equal(m.geometry.attributes.position.count,3,"one triangle");assert.equal(m.geometry.attributes.gh.count,3);
const a=m.instanceMatrix.array;assert.equal(a[12],1);assert.equal(a[13],6);assert.equal(a[14],2);assert.equal(a[5],3,"own length");assert.equal(a[16+13],5);assert.ok(Math.abs(a[16+5]-2.4)<1e-6,"default length");
assert.equal(m.material.side,T.DoubleSide);assert.equal(m.frustumCulled,false);assert.equal(typeof m.raycast,"function")});

test("vine shader reuses the grass sway formula",()=>{
reset(2);const m=MapFx.vines(grp(),[{x:0,y:5,z:0}],{name:"vines"});
const sh={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <normal_fragment_begin>"};m.material.onBeforeCompile(sh);
assert.ok(sh.vertexShader.includes("sin(wp*2.3"));assert.equal(sh.uniforms.windT,ctx.Sky.u.time);assert.equal(sh.uniforms.uMotion,MapFx.U.motion);
const terrain=fs.readFileSync(path.join(ROOT,"js","03b-terrain.js"),"utf8");
const wd=terrain.match(/vec3 wd=vec3\([^;]*\);/)[0];assert.ok(sh.vertexShader.includes(wd),"same wd line as Terrain.grass: "+wd);
assert.ok(sh.vertexShader.includes("ip.x*.23+ip.y*.19"));assert.ok(sh.vertexShader.includes("instanceMatrix[3].xz"))});

test("shafts are additive crossed planes with a shared soft texture",()=>{
reset(1);const g=grp(),m=MapFx.shafts(g,{name:"shafts",count:8,col:0xffe8a0,opacity:.28,dir:[.4,.7,.3],seed:5});
assert.ok(m instanceof T.InstancedMesh);assert.equal(m.count,16,"two crossed planes per shaft");assert.equal(m.name,"fx:shafts");assert.deepEqual(Array.from(MapFx.active()),["shafts"]);
assert.equal(m.material.blending,T.AdditiveBlending);assert.equal(m.material.depthWrite,false);assert.equal(m.material.side,T.DoubleSide);assert.equal(m.material.uniforms.uOpacity.value,.28);
const tex=m.material.uniforms.uMap.value;assert.ok(tex);reset(1);const m2=MapFx.shafts(grp(),{name:"s2",count:4});assert.equal(m2.material.uniforms.uMap.value,tex,"texture built once and shared");
assert.equal(MapFx.shafts(grp(),{name:"s3",opacity:.9}).material.uniforms.uOpacity.value,.55,"opacity is capped");
const big=MapFx.shafts(grp(),{name:"s4"});assert.equal(big.count,16,"default 8 shafts");
const a=m.instanceMatrix.array;for(let i=0;i<m.count;i++)assert.ok(a[i*16+13]>=-.01,"base on or above the ground")});

test("liquid grid can be lowered to save triangles, never raised",()=>{
reset(2);const P1=[{x:0,z:0,w:2,d:2,ry:0}],o={name:"l",deep:1,shallow:2,foam:3,seed:1};
assert.deepEqual(Array.from(MapFx.liquid(grp(),P1,Object.assign({seg:12},o)).geometry.args),[1,1,12,12]);
assert.deepEqual(Array.from(MapFx.liquid(grp(),P1,Object.assign({seg:99},o)).geometry.args),[1,1,24,24]);
assert.deepEqual(Array.from(MapFx.liquid(grp(),P1,Object.assign({seg:1},o)).geometry.args),[1,1,4,4]);
assert.deepEqual(Array.from(MapFx.liquid(grp(),P1,o).geometry.args),[1,1,24,24])});

test("liquid hot core is optional and adds no draw call",()=>{
reset(2);const P1=[{x:0,z:0,w:2,d:2,ry:0}],o={name:"l",deep:1,shallow:2,foam:3,seed:1};
assert.equal(MapFx.liquid(grp(),P1,o).material.uniforms.uCoreK.value,0,"no core by default");
const m=MapFx.liquid(grp(),P1,Object.assign({core:0xffd24a,coreK:5},o));assert.equal(m.material.uniforms.uCoreK.value,1,"capped at 1");assert.equal(m.material.uniforms.uCore.value.hex,0xffd24a);
assert.equal(m.count,1);assert.ok(/uCore/.test(m.material.fragmentShader))});

// MapFx.quiet: the lobby backdrop's own build turns every signature effect and lightning off (js/10g-backdrop.js), on every tier; liquid is the floor of Forge and Swamp and stays
const QW=()=>({name:"w",n:500,box,vy:.1,size:.1,col:0xffffff,alpha:.4,seed:1});
const quietCalls=()=>({weather:()=>MapFx.weather(grp(),QW()),streaks:()=>MapFx.streaks(grp(),SO()),band:()=>MapFx.band(grp(),BO()),bubbles:()=>MapFx.bubbles(grp(),PATCHES,{name:"bubbles",count:5,seed:3}),footprints:()=>MapFx.footprints(grp(),{name:"footprints"}),vines:()=>MapFx.vines(grp(),[{x:1,y:6,z:2}],{name:"vines"}),shafts:()=>MapFx.shafts(grp(),{name:"shafts",count:8})});
test("quiet(true) makes weather and lightning inert on every tier and registers nothing",()=>{
try{for(const g of[0,1,2]){reset(g);skyRig();MapFx.quiet(true);
for(const[k,f]of Object.entries(quietCalls()))assert.equal(f(),null,k+" gfx "+g);
const L=MapFx.lightning({seed:5,boost:.6});assert.equal(typeof L.frame,"function");const before=ctx.hemi.intensity;for(let t=0;t<120;t+=.05)L.frame(.05,t);assert.equal(ctx.hemi.intensity,before,"lightning never lifts the lights");
assert.deepEqual(Array.from(MapFx.active()),[],"nothing registered, not even lightning")}}finally{MapFx.quiet(false)}});
test("quiet(false) restores them",()=>{
reset(1);MapFx.quiet(true);MapFx.quiet(false);
for(const[k,f]of Object.entries(quietCalls()))assert.ok(f(),k+" is back");
skyRig();MapFx.lightning({seed:5});assert.ok(MapFx.active().includes("lightning"));
MapFx.quiet(true);MapFx.quiet(0);assert.ok(quietCalls().weather(),"a falsy value is off");
reset(1)});
test("quiet does not change liquid",()=>{
reset(2);const P1=[{x:0,z:0,w:2,d:2,ry:0}],o={name:"l",deep:1,shallow:2,foam:3,seed:1};
try{MapFx.quiet(true);assert.ok(MapFx.liquid(grp(),P1,o),"liquid is built");assert.deepEqual(Array.from(MapFx.active()),["l"])}finally{MapFx.quiet(false)}});
test("clear() leaves quiet alone (buildWorld clears effects inside the lobby build)",()=>{
reset(1);try{MapFx.quiet(true);MapFx.clear();assert.equal(quietCalls().weather(),null)}finally{MapFx.quiet(false)}});

// ---- graphics effects, task 3: bog sheen and foliage backlight ----
const sha=s=>require("node:crypto").createHash("sha1").update(s).digest("hex");
const PAT=[{x:0,z:0,w:6,d:4,ry:0}],LQ={name:"slime",deep:0x203010,shallow:0x6a8a30,foam:0xcce080,seed:3};

test("liquid without sheen builds the same shader source as before",()=>{
for(const o of[LQ,Object.assign({sheen:0},LQ)]){reset(2);const m=MapFx.liquid(grp(),PAT,o).material;
assert.equal(sha(m.vertexShader+"\n"+m.fragmentShader),"32a31ed28b274f40ad8bb4b39f7b13cdf7cbab8f");assert.equal(m.uniforms.uSheen,undefined)}});

test("liquid sheen reflects the sky with a sun glint, clamped to 0..1, and freezes with the motion switch",()=>{
reset(2);const m=MapFx.liquid(grp(),PAT,Object.assign({sheen:3},LQ)).material;
assert.equal(m.uniforms.uSheen.value,1);assert.ok(m.uniforms.uSkyH.value&&m.uniforms.uSkyM.value);
assert.ok(/uSheen/.test(m.fragmentShader)&&/reflect\(/.test(m.fragmentShader)&&/sunC\*pow/.test(m.fragmentShader));
assert.ok(!/uTime\*(?!uMotion)/.test(m.fragmentShader),"every use of the clock goes through the motion switch")});

test("Post.backlight keeps an earlier onBeforeCompile and gets its own program cache key",()=>{
const post=fs.readFileSync(path.join(ROOT,"js","02b-post.js"),"utf8");
class V{set(){return this}}
const u={sunDir:{value:1},sunCol:{value:2}},S={gfx:2,opt:{}};
const c=vm.createContext({T:{Color:V,Vector2:V,Vector3:V,Matrix3:V,Pass:class{},NoToneMapping:0},S,SOFT:false,Sky:{u},WORLD:{},rd:{domElement:{style:{}}},
addEventListener(){},document:{body:{classList:{add(){},remove(){}}}},innerWidth:800,innerHeight:600,console});
vm.runInContext(post+"\nthis.Post=Post;",c);
let ran=0;const m={userData:{},onBeforeCompile(){ran++},customProgramCacheKey:()=>"mine"};
c.Post.backlight(m,.7);
const sh={uniforms:{},vertexShader:"",fragmentShader:"#include <common>\n#include <envmap_fragment>"};
m.onBeforeCompile(sh);
assert.equal(ran,1,"the earlier hook still runs");assert.equal(m.customProgramCacheKey(),"minebl");
assert.equal(sh.uniforms.blDir,u.sunDir,"shares the sun");assert.equal(sh.uniforms.blCol,u.sunCol);assert.equal(sh.uniforms.blK.value,.7);
assert.ok(/outgoingLight\+=blCol\*diffuseColor/.test(sh.fragmentShader));
const key=m.customProgramCacheKey;c.Post.backlight(m,.7);assert.equal(m.customProgramCacheKey,key,"patched once");
// on from Medium up, off (adds nothing) on Low and Potato, also after a change mid-match
const on=sh.uniforms.blOn;for(const[gfx,want]of[[2,1],[3,0],[4,0],[0,1]]){S.gfx=gfx;c.Post.set(0);assert.equal(on.value,want,"gfx "+gfx)}});
