"use strict";
// js/03a-art-direction.js: YardArt.ruinDress, the extra dressing of the Ruined Hall (cable runs, hanging lamps, crate and barrel clusters,
// floor stains, far-wall detail). Loaded the way the page loads it, in a vm with stand-ins for the 3D objects; Batch records every add.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const SRC=fs.readFileSync(path.join(ROOT,"js","03a-art-direction.js"),"utf8");
const core=fs.readFileSync(path.join(ROOT,"js","01-core.js"),"utf8");
const mkRngSrc=core.match(/function mkRng\([^)]*\)\{.*\}/)[0].split("\n")[0];
function any(){const f=function(){};const store={};return new Proxy(f,{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="then"?undefined:k in store?store[k]:(store[k]=any()),set:(t,k,v)=>{store[k]=v;return true},apply:()=>any(),construct:()=>any()})}
const SPAWNS=[{x:-30,z:-30},{x:30,z:20},{x:0,z:35}];
// a fresh sandbox per run: boxes start with a few existing solids (a pillar, a wall, a low block) so overlap rules are exercised
function run(seed,props,pre){
  const adds=[],meshes=[];
  class Batch{constructor(){this.p=[];this.adds=adds}add(g,m,col){adds.push({g,m,col});this.p.push(1)}mesh(){const o=any();meshes.push(o);return o}}
  const ctx={Math,Object,Array,Number,String,Set,Map,JSON,Float32Array,T:any(),THEMES:any(),PS:any(),matchMedia:()=>({matches:false}),document:any(),
    U:{box:{n:"box"},cyl:{n:"cyl"},cone:{n:"cone"},ico:{n:"ico"},sph:{n:"sph"}},mt:(x,y,z,sx,sy,sz,ry,rx,rz)=>({x,y,z,sx,sy,sz,ry:ry||0,rx:rx||0,rz:rz||0}),
    Batch,LOD:{props},WORLD:{spawns:SPAWNS},S:{gfx:1},boxes:[],material:undefined,STEP:.55,H:40};
  ctx.blocked=(x,z,y,r)=>{for(const b of ctx.boxes){if((b.nc?y<b.h+2.2:y<b.h-ctx.STEP)&&Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r)return true}return false};
  vm.createContext(ctx);
  vm.runInContext(mkRngSrc+"\n"+SRC+"\n;globalThis.YardArt=YardArt;",ctx,{filename:"03a-art-direction.js"});
  ctx.boxes.push({x:12,z:-14,w:1.1,d:1.1,h:7,nc:0,rf:0},{x:-20,z:15,w:8,d:.7,h:4,nc:0,rf:0},{x:8,z:22,w:1.2,d:1.2,h:.4,nc:0,rf:0});
  if(pre)pre(ctx);
  const before=ctx.boxes.length,group={add(){}};
  const r=ctx.YardArt.ruinDress(group,seed,{});
  return{r,boxes:ctx.boxes.slice(before),old:ctx.boxes.slice(0,before),adds,meshes,ctx};
}
const segDist=(px,pz,ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/l)):0;return Math.hypot(px-(ax+t*dx),pz-(az+t*dz))};

test("ruinDress is deterministic for a seed",()=>{
  const a=run(777,1),b=run(777,1),c=run(778,1);
  assert.equal(JSON.stringify(a.r),JSON.stringify(b.r));assert.equal(JSON.stringify(a.boxes),JSON.stringify(b.boxes));
  assert.ok(JSON.stringify(a.boxes)!==JSON.stringify(c.boxes),"another seed lays out other cover");
  assert.equal(typeof a.r.boxes,"number");assert.equal(a.r.boxes,a.boxes.length);
});
test("new boxes stay low and away from spawns",()=>{
  const {boxes}=run(777,1);assert.ok(boxes.length>=8,"some cover is placed ("+boxes.length+")");
  for(const b of boxes){
    assert.ok(b.h<=1.5,"h "+b.h);assert.ok(Math.hypot(b.x,b.z)>=10,"inside the central disc "+b.x+","+b.z);
    assert.equal(b.nc,0);assert.equal(b.rf,0);
    for(const s of SPAWNS)assert.ok(Math.hypot(b.x-s.x,b.z-s.z)>=4,"too near a spawn");
  }
});
test("new boxes keep spawn lines clear",()=>{
  for(const seed of[1,777,4242]){const {boxes}=run(seed,1);
    for(const b of boxes)for(const s of SPAWNS)assert.ok(segDist(b.x,b.z,s.x,s.z,0,0)>=1.5,"in the lane of a spawn "+b.x+","+b.z);}
});
test("new box count is capped",()=>{
  for(const seed of[1,777,4242]){assert.ok(run(seed,1).boxes.length<=24);assert.ok(run(seed,1.2).boxes.length<=24);assert.ok(run(seed,.4).boxes.length<=10);}
  assert.ok(run(777,.4).boxes.length<=run(777,1).boxes.length);
});
test("no solid is placed inside an existing box",()=>{
  for(const seed of[1,777,4242]){const {boxes,old}=run(seed,1);
    for(const n of boxes){for(const o of old)assert.ok(!(Math.abs(n.x-o.x)<(n.w+o.w)/2&&Math.abs(n.z-o.z)<(n.d+o.d)/2),"overlaps an existing box");
      for(const o of boxes)if(o!==n)assert.ok(!(Math.abs(n.x-o.x)<(n.w+o.w)/2&&Math.abs(n.z-o.z)<(n.d+o.d)/2),"new boxes overlap each other");}}
  // a map where the floor is already full gets no cover and still dresses
  const full=run(777,1,ctx=>{for(let x=-38;x<=38;x+=2)for(let z=-38;z<=38;z+=2)ctx.boxes.push({x,z,w:2,d:2,h:3,nc:0,rf:0})});
  assert.equal(full.boxes.length,0);assert.ok(full.r.parts>=60);
});
test("dressing adds parts",()=>{
  const {r,adds}=run(777,1);assert.ok(r.parts>=120,"parts "+r.parts);assert.equal(adds.length,r.parts);
  assert.ok(adds.every(a=>Number.isFinite(a.m.x)&&Number.isFinite(a.m.y)&&Number.isFinite(a.m.z)),"finite positions");
  assert.ok(adds.every(a=>Math.abs(a.m.x)<=41&&Math.abs(a.m.z)<=41&&a.m.y>=0&&a.m.y<=7.2),"every part inside the hall");
});
test("Potato drops stains and cables, a lower LOD adds fewer parts",()=>{
  const hi=run(777,1).r.parts,lo=run(777,.6).r.parts,po=run(777,.4).r.parts;
  assert.ok(lo<hi&&po<=lo,hi+" "+lo+" "+po);
});
test("it never draws from rng or Math.random",()=>{
  const code=SRC.slice(SRC.indexOf("function ruinDress"),SRC.indexOf("function world("));
  assert.ok(code.length>500);assert.ok(!/[^a-zA-Z]rng\(\)/.test(code.replace(/mkRng/g,"")),"no rng()");assert.ok(!/crng|Math\.random/.test(code));
});
