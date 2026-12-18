"use strict";
// js/10g-backdrop.js, BackdropPlan: the pure planner behind the lobby backdrop (which map, debounce, idle drift). No DOM, time is passed in.
// Loaded the way the page loads it: one vm context, the file appended with an export line. Results are copied through JSON because arrays from the vm realm are not deepEqual to ours.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const SRC=fs.readFileSync(path.join(ROOT,"js","10g-backdrop.js"),"utf8");
const ctx=vm.createContext({});
vm.runInContext(SRC+";globalThis.BackdropPlan=BackdropPlan;",ctx,{filename:"10g-backdrop.js"});
const BP=ctx.BackdropPlan,J=x=>JSON.parse(JSON.stringify(x));
const E=(o)=>Object.assign({lite:false,reduced:false,hidden:false,idle:true},o);
const types=fx=>J(fx).map(e=>e.do);
const mk=(env,slow)=>{const p=BP.create(slow?{slow}:{});p.enter(0,"meadow",env||E());return p};
const MAP_FILES=fs.readdirSync(path.join(ROOT,"assets","maps")).filter(f=>f.endsWith(".webp")).map(f=>f.slice(0,-5));

test("constants are the planned values",()=>{
assert.equal(BP.SEED,918273);assert.equal(BP.DEBOUNCE_MS,600);assert.equal(BP.FADE_MS,420);assert.ok(BP.FADE_MS<BP.DEBOUNCE_MS);
assert.equal(BP.IDLE_FIRST_MS,45000);assert.equal(BP.IDLE_MS,60000);assert.equal(BP.IDLE_LITE_MS,40000);assert.equal(BP.PREFETCH_LEAD_MS,5000);
assert.ok(Array.isArray(BP.SLOW))});

test("specFor maps every one of the 16 assets/maps files to a THEMES key that exists",()=>{
const world=fs.readFileSync(path.join(ROOT,"js","03-world.js"),"utf8");
const themes=new Set([...world.matchAll(/^(\w+):\{n:"/gm)].map(m=>m[1]));
const order=/const LV_ORDER=\[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT,"js","06g-levels.js"),"utf8"))[1].match(/"(\w+)"/g).map(s=>s.slice(1,-1));
for(const o of order)themes.add("lv_"+o); // LV.reg puts these in THEMES at load
assert.equal(MAP_FILES.length,16);
for(const id of MAP_FILES){const s=J(BP.specFor(id));assert.equal(s.id,id);assert.equal(s.seed,BP.SEED);assert.ok(themes.has(s.key),`${id} -> ${s.key} is not a THEMES key`)}
assert.deepEqual(J(BP.specFor("lv-forge")),{id:"lv-forge",key:"lv_forge",opt:{waves:true,level:"forge"},seed:918273});
assert.deepEqual(J(BP.specFor("meadow")),{id:"meadow",key:"meadow",opt:{},seed:918273})});

test("the tour holds each of the 16 ids once and wraps",()=>{
assert.deepEqual([...BP.TOUR].sort(),[...MAP_FILES].sort());assert.equal(BP.TOUR[0],"meadow");
BP.TOUR.forEach((id,i)=>assert.equal(id.startsWith("lv-"),i%2===1,"outdoor and levels alternate: "+id));
assert.equal(BP.nextInTour("meadow"),BP.TOUR[1]);assert.equal(BP.nextInTour(BP.TOUR[15]),"meadow");assert.equal(BP.nextInTour("nope"),"meadow")});

test("want before enter records and enter then targets it",()=>{
const p=BP.create({});
assert.deepEqual(J(p.want("lv-forge",0,E())),[]);
assert.equal(p.state.selId,"lv-forge");assert.equal(p.state.wantId,"lv-forge");
const fx=J(p.enter(10,"meadow",E()));
assert.deepEqual(fx,[{do:"pic",id:"lv-forge",instant:false,hold:false}]);
assert.equal(p.state.rebuildAt,610)});

test("want records nothing visible during boot",()=>{
const p=BP.create({});
for(const id of["ruin","lv-dunes","meadow"]){assert.deepEqual(J(p.want(id,5,E())),[])}
assert.equal(p.state.entered,false);assert.equal(p.nextAt(),null);assert.deepEqual(J(p.tick(100000,E())),[]);
assert.deepEqual(J(p.enter(1,"meadow",E())),[]); // the last record was meadow, already live
assert.equal(p.state.shownId,null)});

test("a different map shows its picture at once and builds at exactly 600 ms after the last change",()=>{
const p=mk();
assert.deepEqual(J(p.want("ruin",1000,E())),[{do:"pic",id:"ruin",instant:false,hold:false}]);
assert.deepEqual(J(p.tick(1599,E())),[]);
assert.equal(p.nextAt(),1600);
assert.deepEqual(J(p.tick(1600,E())),[{do:"build",id:"ruin"}]);
assert.deepEqual(J(p.tick(1700,E())),[]); // one build per change
p.built(1700);assert.equal(p.state.liveId,"ruin");assert.equal(p.state.warm,true);
assert.deepEqual(J(p.settled(1800,E())),[{do:"live",instant:false}]);
assert.equal(p.state.shownId,null);assert.equal(p.state.warm,false)});

test("20 wants inside one second give one build for the last id",()=>{
const p=mk(),ids=["lv-hollow","lv-dunes","lv-corrupt"],fx=[];
let last;for(let i=0;i<20;i++){last=ids[i%3];fx.push(...J(p.want(last,i*50,E())),...J(p.tick(i*50,E())))}
assert.ok(!types(fx).includes("build"));
assert.equal(p.state.shownId,last);
const t=19*50;assert.deepEqual(J(p.tick(t+599,E())),[]);
assert.deepEqual(J(p.tick(t+600,E())),[{do:"build",id:last}]);
assert.deepEqual(J(p.tick(t+5000,E())),[])});

test("a want during warm-up cancels the settled fade and schedules a new build",()=>{
const p=mk();p.want("ruin",0,E());p.tick(600,E());p.built(700);
assert.deepEqual(J(p.want("sunset",750,E())),[{do:"pic",id:"sunset",instant:false,hold:false}]);
assert.deepEqual(J(p.settled(800,E())),[]);
assert.equal(p.state.warm,false);assert.equal(p.state.rebuildAt,1350);
assert.deepEqual(J(p.tick(1350,E())),[{do:"build",id:"sunset"}]);
// a want during the build itself: the build lands, then the last choice builds
const q=mk();q.want("ruin",0,E());q.tick(600,E());
q.want("neon",620,E());q.built(700);
assert.equal(q.state.liveId,"ruin");assert.deepEqual(J(q.settled(750,E())),[]);
assert.deepEqual(J(q.tick(1220,E())),[{do:"build",id:"neon"}]);
// a want back to the map that is being built: no second build, the world fades in when it settles
const r=mk();r.want("ruin",0,E());r.tick(600,E());r.want("neon",610,E());r.want("ruin",620,E());
assert.equal(r.state.rebuildAt,null);r.built(700);assert.deepEqual(J(r.settled(750,E())),[{do:"live",instant:false}])});

test("a rebuild due while the tab is hidden waits, then fires when it is visible",()=>{
const p=mk();p.want("ruin",0,E());
assert.deepEqual(J(p.tick(600,E({hidden:true}))),[]);assert.equal(p.state.rebuildAt,600);
assert.deepEqual(J(p.tick(5000,E())),[{do:"build",id:"ruin"}])});

test("a want made during a build waits for built(), then the last id builds",()=>{
const p=mk();p.want("ruin",0,E());
assert.deepEqual(J(p.tick(600,E())),[{do:"build",id:"ruin"}]);
p.want("neon",620,E());assert.equal(p.state.rebuildAt,1220);
assert.deepEqual(J(p.tick(1300,E())),[]); // due, but the first build has not reported back
assert.equal(p.state.rebuildAt,1220);
p.built(1400);
assert.deepEqual(J(p.tick(1400,E())),[{do:"build",id:"neon"}])});

test("lite never builds and holds the picture; a SLOW map never builds on any tier",()=>{
const p=mk(E({lite:true}));
assert.deepEqual(J(p.want("ruin",0,E({lite:true}))),[{do:"pic",id:"ruin",instant:false,hold:true}]);
assert.equal(p.state.rebuildAt,null);assert.deepEqual(J(p.tick(5000,E({lite:true}))),[]);
const q=mk(E(),["lv-spire"]);
assert.deepEqual(J(q.want("lv-spire",0,E())),[{do:"pic",id:"lv-spire",instant:false,hold:true}]);
assert.equal(q.state.rebuildAt,null);assert.deepEqual(J(q.tick(5000,E())),[]);
// other maps on the same planner still build
assert.deepEqual(J(q.want("ruin",6000,E())),[{do:"pic",id:"ruin",instant:false,hold:false}]);
assert.equal(q.state.rebuildAt,6600);
// the slow list can also be what a map goes back to: nothing was built, so Meadow is still live
q.want("lv-spire",7000,E());assert.deepEqual(J(q.want("meadow",8000,E())),[{do:"live",instant:false}])});

test("back to the live map fades to live and cancels the rebuild",()=>{
const p=mk();p.want("ruin",0,E());
assert.equal(p.state.rebuildAt,600);
assert.deepEqual(J(p.want("meadow",300,E())),[{do:"live",instant:false}]);
assert.equal(p.state.rebuildAt,null);assert.equal(p.state.shownId,null);
assert.deepEqual(J(p.tick(5000,E())),[]);
// while warming the live fade is left to settled()
const q=mk();q.want("ruin",0,E());q.tick(600,E());q.built(650);q.want("meadow",700,E());
assert.deepEqual(J(q.want("ruin",720,E())),[]); // ruin is the live map now: nothing to show
assert.equal(q.state.rebuildAt,null);assert.deepEqual(J(q.settled(800,E())),[{do:"live",instant:false}])});

test("same selection again does not move a drifted backdrop",()=>{
const p=mk();p.want("ruin",0,E());p.tick(600,E());p.built(650);p.settled(700,E());
// idle drift moves the backdrop away from the selection
const fx=J(p.tick(45000,E()));
assert.deepEqual(fx.filter(e=>e.do==="pic"),[{do:"pic",id:p.state.wantId,instant:false,hold:false}]);
assert.equal(p.state.wantId,"lv-temple"); // after ruin in the tour
assert.equal(p.state.selId,"ruin");
const rb=p.state.rebuildAt,idle=p.state.idleAt;
// lobbyUI() runs again for an unrelated reason and reports the same mode
assert.deepEqual(J(p.want("ruin",45100,E())),[]);
assert.equal(p.state.wantId,"lv-temple");assert.equal(p.state.rebuildAt,rb);assert.equal(p.state.idleAt,idle);
// a real change still works
assert.deepEqual(types(p.want("neon",46000,E())),["pic"])});

test("a quality change between calls follows the new env",()=>{
const p=mk();p.want("ruin",0,E()); // medium: a rebuild is pending
assert.equal(p.state.rebuildAt,600);
assert.deepEqual(J(p.tick(600,E({lite:true}))),[]); // switched to Low: the pending rebuild is dropped
assert.equal(p.state.rebuildAt,null);assert.equal(p.state.shownId,"ruin");
assert.deepEqual(J(p.want("neon",1000,E({lite:true}))),[{do:"pic",id:"neon",instant:false,hold:true}]);
assert.equal(p.state.rebuildAt,null);
// back to Medium: the next change builds again
assert.deepEqual(J(p.want("desert",2000,E())),[{do:"pic",id:"desert",instant:false,hold:false}]);
assert.equal(p.state.rebuildAt,2600);assert.deepEqual(J(p.tick(2600,E())),[{do:"build",id:"desert"}])});

test("drift: first move at 45 s, then every 60 s, 40 s on lite, prefetch lands 5 s before",()=>{
const p=mk();
assert.equal(p.state.idleAt,45000);assert.equal(p.nextAt(),40000);
assert.deepEqual(J(p.tick(39999,E())),[]);
assert.deepEqual(J(p.tick(40000,E())),[{do:"prefetch",id:"lv-hollow"}]);
assert.deepEqual(J(p.tick(44999,E())),[]);
assert.deepEqual(J(p.tick(45000,E())),[{do:"pic",id:"lv-hollow",instant:false,hold:false}]);
assert.equal(p.state.selId,null);assert.equal(p.state.idleAt,105000);
assert.deepEqual(J(p.tick(45600,E())),[{do:"build",id:"lv-hollow"}]);p.built(45700);p.settled(45800,E());
assert.deepEqual(J(p.tick(99999,E())),[]);
assert.deepEqual(J(p.tick(100000,E())),[{do:"prefetch",id:"sunset"}]);
assert.deepEqual(J(p.tick(104999,E())),[]);
assert.deepEqual(types(p.tick(105000,E())),["pic"]);assert.equal(p.state.wantId,"sunset");
// the picture drift on lite: 45 s, then 40 s, never a build
const q=mk(E({lite:true}));
assert.deepEqual(J(q.tick(45000,E({lite:true}))),[{do:"prefetch",id:"lv-hollow"},{do:"pic",id:"lv-hollow",instant:false,hold:true}]);
assert.equal(q.state.idleAt,85000);assert.equal(q.state.rebuildAt,null);
assert.deepEqual(J(q.tick(80000,E({lite:true}))),[{do:"prefetch",id:"sunset"}]);
assert.deepEqual(J(q.tick(85000,E({lite:true}))),[{do:"pic",id:"sunset",instant:false,hold:true}])});

test("drift never runs while hidden, not idle, reduced, building or warm",()=>{
for(const bad of[{hidden:true},{idle:false},{reduced:true}]){
const p=mk();assert.deepEqual(J(p.tick(50000,E(bad))),[],JSON.stringify(bad));
assert.equal(p.state.idleAt,null);assert.equal(p.nextAt(),null);
// the conditions return: the 45 s start fresh from there
assert.deepEqual(J(p.tick(60000,E())),[]);assert.equal(p.state.idleAt,105000);
assert.deepEqual(J(p.tick(104999,E())).filter(e=>e.do==="pic"),[]);
assert.deepEqual(types(p.tick(105000,E())),["pic"])}
// building: a due move waits 5 s, and again
const b=mk();b.want("ruin",1000,E());
assert.deepEqual(J(b.tick(46000,E())),[{do:"build",id:"ruin"},{do:"prefetch",id:"lv-temple"}]); // the clock was due too, but a build is running
assert.equal(b.state.idleAt,51000);
assert.deepEqual(J(b.tick(51000,E())),[]);assert.equal(b.state.idleAt,56000);
b.built(51500); // warm: still waits
assert.deepEqual(J(b.tick(56000,E())),[]);assert.equal(b.state.idleAt,61000);
b.settled(61500,E());
assert.deepEqual(types(b.tick(66000,E())),["pic"]);
// a pending rebuild postpones too
const r=mk();r.want("ruin",0,E());r.state.idleAt=100;
assert.equal(r.state.rebuildAt,600);assert.deepEqual(J(r.tick(150,E())),[]);assert.equal(r.state.idleAt,5150)});

test("activity and want restart the 45 s",()=>{
const p=mk();
p.activity(30000);assert.equal(p.state.idleAt,75000);assert.equal(p.state.prefetchAt,70000);
assert.deepEqual(J(p.tick(50000,E())),[]);
p.want("ruin",60000,E());assert.equal(p.state.idleAt,105000);assert.equal(p.state.prefetchAt,100000);
// activity while the clock is off arms nothing; the next tick that sees idle does
const q=mk();q.tick(1000,E({idle:false}));q.activity(2000);assert.equal(q.state.idleAt,null);assert.equal(q.nextAt(),null)});

test("nextAt returns the earliest deadline and null when nothing is pending",()=>{
const p=BP.create({});assert.equal(p.nextAt(),null);
p.enter(0,"meadow",E({idle:false}));assert.equal(p.nextAt(),null);
p.tick(0,E());assert.equal(p.nextAt(),40000); // prefetch is the earliest
p.want("ruin",1000,E());assert.equal(p.nextAt(),1600); // rebuild
p.tick(1600,E());assert.equal(p.nextAt(),41000); // 1000 + 45000 - 5000
p.tick(41000,E());assert.equal(p.nextAt(),46000)});

test("leave clears timers; a tick after leave returns nothing",()=>{
const p=mk();p.want("ruin",0,E());p.tick(600,E());
p.leave();
assert.equal(p.state.entered,false);assert.equal(p.state.liveId,null);assert.equal(p.state.selId,"ruin");
assert.equal(p.nextAt(),null);assert.deepEqual(J(p.tick(999999,E())),[]);
p.built(1);assert.deepEqual(J(p.settled(2,E())),[]);assert.equal(p.state.liveId,null);
// the next enter targets the selection again, with the fresh scene (Meadow)
assert.deepEqual(J(p.enter(5000,"meadow",E())),[{do:"pic",id:"ruin",instant:false,hold:false}]);
assert.equal(p.state.rebuildAt,5600)});

test("reduced makes pic and live instant and stops drift",()=>{
const R=E({reduced:true}),p=mk(R);
assert.equal(p.state.idleAt,null);
assert.deepEqual(J(p.want("ruin",0,R)),[{do:"pic",id:"ruin",instant:true,hold:false}]);
assert.deepEqual(J(p.tick(600,R)),[{do:"build",id:"ruin"}]);p.built(650);
assert.deepEqual(J(p.settled(700,R)),[{do:"live",instant:true}]);
assert.deepEqual(J(p.tick(999999,R)),[]);assert.equal(p.nextAt(),null);
assert.deepEqual(J(p.want("meadow",1000000,R)),[{do:"pic",id:"meadow",instant:true,hold:false}]); // ruin is live now, so Meadow needs its picture again
// drift stops at once when reduced motion is switched on while the clock is running
const q=mk();assert.equal(q.state.idleAt,45000);q.tick(100,R);assert.equal(q.state.idleAt,null);assert.equal(q.nextAt(),null)});

test("index.html loads 10g after 10f and before 11-main-loop, with a matching preload",()=>{
const html=fs.readFileSync(path.join(ROOT,"index.html"),"utf8");
const src=[...html.matchAll(/data-src="(js\/[^"]+)"/g)].map(m=>m[1]),pre=[...html.matchAll(/<link rel="preload" as="script" href="(js\/[^"]+)"/g)].map(m=>m[1]);
for(const list of[src,pre]){
assert.equal(list.filter(f=>f==="js/10g-backdrop.js").length,1);
const i=list.indexOf("js/10g-backdrop.js");
assert.equal(list[i-1],"js/10f-pause-ui.js");assert.equal(list[i+1],"js/11-main-loop.js")}});
