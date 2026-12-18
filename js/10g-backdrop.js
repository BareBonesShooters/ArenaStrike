"use strict";
// ---------- lobby backdrop: the 3D world behind the lobby follows the selected mode and level, and drifts to other maps when left alone ----------
// This file holds three pieces: BackdropPlan (the pure planner), BackdropPic (the picture layers in #bk) and Backdrop (the driver: timers, the live rebuild behind the picture). BackdropPlan has no DOM, no timers, no three.js.
// Time is a `now` number in ms that the caller passes in, and the caller's view of the page is `env = {lite, reduced, hidden, idle}` (lite = body.lite, idle = lobby showing
// with no page or dialog open; scale, optional, multiplies every idle interval: the probe sets it below 1 to see a drift in seconds, players always have 1). Every call returns a list of effects for the driver to carry out, in order:
//   {do:"pic", id, instant, hold}  show that map's picture (hold: it is the backdrop to stay, on Low and Potato or for a map on the slow list; otherwise a rebuild follows)
//   {do:"live", instant}           fade the picture out to the live world
//   {do:"build", id}               run buildWorld for that map behind the picture, then call built(), and settled() once Warm.busy is false and two frames have drawn
//   {do:"prefetch", id}            start fetching that picture (the next stop of the drift, 5 s ahead)
// Rules in short: a new map shows its picture at once and the rebuild starts 600 ms after the last change (a change during a build or warm-up cancels and restarts it).
// Low and Potato and the slow maps (build over 250 ms on the mid profile, see docs/lobby-backdrop) keep the picture and never rebuild. want() before enter() only records,
// because lobbyUI() runs at boot behind the title; that is also what keeps assets/maps out of first load. The same selection again is a no-op, so a drifted backdrop does
// not snap back when something unrelated re-runs lobbyUI(). Drift: first move 45 s after the lobby is idle, then every 60 s (40 s on Low and Potato); the clock only runs
// while idle, visible and not reduced, and restarts fresh when those hold again; a move waits 5 s while a rebuild is pending, building or warming. Reduced motion: instant swaps.
const BackdropPlan=(()=>{
const SEED=918273,DEBOUNCE_MS=600,FADE_MS=420,IDLE_FIRST_MS=45000,IDLE_MS=60000,IDLE_LITE_MS=40000,PREFETCH_LEAD_MS=5000,POSTPONE_MS=5000;
// the maps whose picture is the backdrop on every tier (buildWorld above 250 ms at tier 2, 4x throttle); copied from docs/lobby-backdrop/build-times.json, tools/probe-build-time.mjs --check compares them
const SLOW=[];
// the drift order: all 16 picture ids once, outdoor and levels alternating, Meadow first
const TOUR=["meadow","lv-hollow","sunset","lv-dunes","frost","lv-corrupt","neon","lv-spire","desert","lv-frost","autumn","lv-swamp","toxic","lv-forge","ruin","lv-temple"];
Object.freeze(SLOW);Object.freeze(TOUR);
// picture id -> what buildWorld needs: "lv-forge" is the Monster Rush level (THEMES key lv_forge, waves + level options), anything else is an outdoor map by its own name
function specFor(id){const m=/^lv-(.+)$/.exec(id);return m?{id,key:"lv_"+m[1],opt:{waves:true,level:m[1]},seed:SEED}:{id,key:id,opt:{},seed:SEED}}
function nextInTour(id){const i=TOUR.indexOf(id);return i<0?TOUR[0]:TOUR[(i+1)%TOUR.length]}
function create(o){
const slow=new Set((o&&o.slow)||SLOW);
// state: entered = the lobby is showing; liveId = the map built in the scene (null after leave); shownId = the picture on screen (null = the live world); wantId = where the backdrop
// is heading (selection or drift); selId = what the player chose; rebuildAt / idleAt / prefetchAt = deadlines; warm = a build finished and its shader warm-up has not settled; building = between build and built
const st={drifted:0,entered:false,liveId:null,shownId:null,wantId:null,selId:null,rebuildAt:null,idleAt:null,prefetchAt:null,warm:false,building:false,buildingId:null};
let lastEnv={};const k=env=>(env&&env.scale>0?env.scale:1);
const holds=(id,env)=>!!env.lite||slow.has(id),inst=env=>!!env.reduced;
const pic=(id,env)=>({do:"pic",id,instant:inst(env),hold:holds(id,env)});
// the drift clock runs only while the lobby is idle, visible and not reduced; otherwise it is cleared and the next call that sees the conditions arms it fresh
function sync(now,env){
if(!(st.entered&&env.idle&&!env.hidden&&!env.reduced)){st.idleAt=null;st.prefetchAt=null}
else if(st.idleAt==null){st.idleAt=now+IDLE_FIRST_MS*k(env);st.prefetchAt=st.idleAt-PREFETCH_LEAD_MS*k(env)}}
// point the backdrop at an id (a choice or a drift move); returns the effects. Back to the live map: the live world comes back (while warming, settled() does that) and no rebuild is left pending
function retarget(id,now,env){
const out=[];st.wantId=id;st.rebuildAt=null;
if(st.building&&id===st.buildingId){if(st.shownId!==id){st.shownId=id;out.push(pic(id,env))}return out}
if(!st.building&&id===st.liveId){if(!st.warm&&st.shownId!==null){st.shownId=null;out.push({do:"live",instant:inst(env)})}return out}
if(st.shownId!==id){st.shownId=id;out.push(pic(id,env))}
if(!holds(id,env))st.rebuildAt=now+DEBOUNCE_MS;
return out}
return{state:st,
// the lobby is on screen with liveId built in the scene; env is optional and defaults to the last one seen
enter(now,liveId="meadow",env){
env=env||lastEnv;lastEnv=env;
Object.assign(st,{entered:true,liveId,shownId:null,warm:false,building:false,buildingId:null,rebuildAt:null,idleAt:null,prefetchAt:null});
st.wantId=st.selId!=null?st.selId:liveId;
sync(now,env);
return st.wantId!==liveId?retarget(st.wantId,now,env):[]},
// the lobby is gone (match, title): forget the scene and every timer, keep the selection so the next enter goes back to it
leave(){Object.assign(st,{entered:false,liveId:null,shownId:null,wantId:st.selId,rebuildAt:null,idleAt:null,prefetchAt:null,warm:false,building:false,buildingId:null})},
want(id,now,env){
lastEnv=env;
if(!st.entered){st.selId=id;st.wantId=id;return[]}
if(id===st.selId)return[];
st.selId=id;st.idleAt=null;st.prefetchAt=null;sync(now,env);
return retarget(id,now,env)},
tick(now,env){
const out=[];if(!st.entered)return out;lastEnv=env;
if(st.rebuildAt!=null){
if(holds(st.wantId,env))st.rebuildAt=null;
else if(now>=st.rebuildAt&&!env.hidden&&!st.building){st.rebuildAt=null;st.building=true;st.buildingId=st.wantId;out.push({do:"build",id:st.wantId})}}
sync(now,env);
if(st.prefetchAt!=null&&now>=st.prefetchAt){st.prefetchAt=null;out.push({do:"prefetch",id:nextInTour(st.wantId)})}
if(st.idleAt!=null&&now>=st.idleAt){
if(st.rebuildAt!=null||st.warm||st.building)st.idleAt=now+POSTPONE_MS*k(env);
else{st.drifted++;out.push(...retarget(nextInTour(st.wantId),now,env));st.idleAt=now+(env.lite?IDLE_LITE_MS:IDLE_MS)*k(env);st.prefetchAt=st.idleAt-PREFETCH_LEAD_MS*k(env)}}
return out},
// buildWorld for the last "build" effect finished: that map is now in the scene, warming up behind the picture
built(){if(!st.entered||!st.building)return;st.building=false;st.liveId=st.buildingId;st.buildingId=null;st.warm=true},
// the warm-up settled (Warm.busy false, two frames drawn): fade to the live world, unless the backdrop has moved on meanwhile
settled(now,env){
st.warm=false;
if(!st.entered||st.wantId!==st.liveId||st.shownId===null)return[];
st.shownId=null;return[{do:"live",instant:inst(env||lastEnv)}]},
// the player did something in the lobby: the first interval starts again
activity(now){if(st.idleAt!=null){st.idleAt=now+IDLE_FIRST_MS*k(lastEnv);st.prefetchAt=st.idleAt-PREFETCH_LEAD_MS*k(lastEnv)}},
nextAt(){const v=[st.rebuildAt,st.prefetchAt,st.idleAt].filter(x=>x!=null);return v.length?Math.min(...v):null}}}
return{SEED,DEBOUNCE_MS,FADE_MS,IDLE_FIRST_MS,IDLE_MS,IDLE_LITE_MS,PREFETCH_LEAD_MS,SLOW,TOUR,specFor,nextInTour,create}})();

// ---------- BackdropPic: the full-screen picture behind the lobby ----------
// #bk holds three <img class="bk-pic"> layers between the canvas and the lobby, no src until a picture is asked for (nothing is fetched at boot). show() loads the picture on a free layer and
// fades it in over the ones showing; opacity only (css/ui-v6.css), 420 ms. A change inside a fade starts its own fade on top while the first finishes where it is, a layer under a finished one is
// hidden (covered), and only if all three layers are busy is the middle one finished at once. {hold:true} adds .hold to the top layer: the slow CSS drift, one animation on one layer. An outgoing
// layer keeps .hold until it is hidden, so nothing jumps mid-fade. clear() fades the pictures out to whatever is behind (the live world); a failed picture clears every layer at once, so the live
// world shows and never another map's picture, and calls onfail(id). Reduced motion or {instant:true}: no fade class, the swap is in the same frame. No timers except the one that hides covered layers.
const BackdropPic=(()=>{
const FADE=BackdropPlan.FADE_MS,url=i=>"assets/maps/"+i+".webp";
function reducedNow(){try{return matchMedia("(prefers-reduced-motion:reduce)").matches||document.body.classList.contains("reduce-motion")}catch(e){return false}}
function create(root,o){
o=o||{};
const L=[...root.querySelectorAll(".bk-pic")],now=o.now||(()=>performance.now()),setT=o.setTimeout||((f,ms)=>setTimeout(f,ms)),clrT=o.clearTimeout||(t=>clearTimeout(t)),Img=o.Image||(typeof Image!=="undefined"?Image:null),reduced=o.reduced||reducedNow;
const s={want:null,hold:false,inst:false,stack:[],out:[],t:0,ot:0,seen:new Map()};
const off=e=>{e.classList.remove("on","now","top","out","hold");e.style.zIndex=""};
const rank=()=>s.stack.forEach((e,i)=>{e.style.zIndex=i;e.classList.toggle("top",i===s.stack.length-1)});
const cleanOut=()=>{clrT(s.ot);s.out.forEach(off);s.out=[]};
const sweep=()=>{const top=s.stack[s.stack.length-1];if(top&&top.fin<=now()){s.stack.slice(0,-1).forEach(off);s.stack=[top];rank()}};
function free(){
let to=L.find(e=>!s.stack.includes(e)&&!s.out.includes(e));
if(!to&&s.out.length){cleanOut();to=L.find(e=>!s.stack.includes(e))}
if(!to){const m=s.stack.length>2?s.stack[1]:null;if(m){m.classList.remove("on");m.classList.add("now")}to=s.stack[0];off(to);s.stack=s.stack.slice(1);rank()}
return to}
const p={onfail:null,
show(id,opt){
opt=opt||{};
if(id===s.want){s.hold=!!opt.hold;const top=s.stack[s.stack.length-1];if(top&&top.bkId===id)top.classList.toggle("hold",s.hold);return}
s.want=id;s.hold=!!opt.hold;s.inst=!!opt.instant||reduced();
sweep();
const to=free();off(to);to.bkId=id;
const go=()=>{if(s.want!==id||to.bkId!==id||s.stack.includes(to))return;
root.classList.add("pic");void to.offsetWidth;s.stack.push(to);
if(s.inst){to.classList.add("now");s.stack.slice(0,-1).forEach(off);s.stack=[to];cleanOut()}
else{to.classList.add("on");to.fin=now()+FADE;clrT(s.t);s.t=setT(sweep,FADE+30)}
to.classList.toggle("hold",s.hold);rank()};
const fail=()=>{if(s.want!==id||to.bkId!==id)return;p.clear({instant:true});to.removeAttribute("src");to.bkId=null;if(p.onfail)p.onfail(id)};
const same=to.getAttribute("src")===url(id);
to.onload=go;to.onerror=fail;if(!same)to.src=url(id);
if(to.complete)to.naturalWidth?go():same&&fail()},
clear(opt){
clrT(s.t);s.want=null;root.classList.remove("pic");
if((opt&&opt.instant)||reduced()){s.stack.forEach(off);s.stack=[];cleanOut();return}
s.stack.forEach(e=>{e.classList.remove("on","now","top");e.classList.add("out")});s.out.push(...s.stack);s.stack=[];
clrT(s.ot);s.ot=setT(cleanOut,FADE+30)},
prefetch(id){if(!Img||!id||id===s.want||s.seen.has(id)||L.some(e=>e.getAttribute("src")===url(id)))return;const i=new Img();s.seen.set(id,i);i.src=url(id)},
pause(on){root.classList.toggle("paused",!!on)},
top(){const t=s.stack[s.stack.length-1];return t?t.bkId:null}};
return p}
return{create,reducedNow}})();

// ---------- Backdrop: the driver ----------
// The wiring is the page's: mcHead() reports the picture the selected mode or level wants (want), backdrop() enters, show("") and Title.begin() leave, pointerdown and keydown count as activity.
// One setTimeout is armed for the planner's next deadline; nothing polls and nothing runs per frame while idle. The page's state is read when it is needed (env), so a quality switch or a reduced-motion
// toggle is followed at the next call; body class changes are watched (not polled) to drop the drift at once and to restart the idle clock when a page or dialog closes.
// The live rebuild (Medium and up): a "build" effect runs buildWorld for the target map behind its picture, which has been fully on screen for 180 ms by then (fade 420 ms, debounce 600 ms), so the
// 30 to 130 ms the build blocks the main thread never lands inside a fade. clearEnts and Fx.clear first, MapFx.quiet(true) around the build (no signature effects, no lightning), quiet(false) in a finally.
// Camera and fov stay with the lobby loop. Then built(), and a short rAF chain, alive only until the world has settled: Warm.busy false (loop() draws nothing before that) and two frames in which the
// renderer really drew (rd.info.render.frame moved; the lobby draws every second frame), then settled() and the picture fades out (opacity only, BackdropPic.clear). While the tab is hidden or a page or
// dialog is open the chain parks (no frames are drawn then anyway) and resync() restarts it. Choices made on purpose:
//  - A rebuild that falls due while the world is warming waits for the settle (the driver does not tick the planner while warm) and then runs at once if it is already due: the player has waited
//    600 ms by then and the picture of the new choice has been up the whole time. Hidden tab: no timer is armed (the planner's deadlines are stale then); resync() on visibilitychange re-arms.
//  - buildWorld throws: built() still runs, quiet is off, the picture of that map stays (held, drifting) and is never faded to a broken world; the planner forgets that live world (liveId null), so the
//    next change or drift move rebuilds normally. Entering a match always rebuilds as before (js/06-game-modes.js), whatever happened here.
//  - A picture that fails to load (BackdropPic clears every layer, onfail warns): on Medium and up the rebuild still happens; the old world shows until it, then the new one cuts in, no blank frame
//    and never another map's picture. On Low and Potato (no rebuild) the live world of the last build shows.
const Backdrop=(()=>{
const plan=BackdropPlan.create({});
let root=null,pic=null,timer=0,rs=0,lite=false,job=0,raf=0,parked=false,drawn0=null,frames=0;
const now=()=>performance.now();
function env(){
const b=document.body;let modal=false;try{modal=MenuNav.modalOpen(document)}catch(e){}
const lobby=typeof view!=="undefined"&&view==="lobby"&&typeof state!=="undefined"&&state==="lobby";
let scale=1;try{scale=Tune.n("backdrop.idleScale",1,.001,1)}catch(e){} // developer hook (?tune): the probe shortens the drift intervals with it; 1 for players
return{lite:b.classList.contains("lite"),reduced:BackdropPic.reducedNow(),hidden:document.hidden,idle:lobby&&!b.classList.contains("pg-open")&&!modal,scale}}
function ensure(){
if(pic)return true;
root=document.getElementById("bk");if(!root)return false;
pic=BackdropPic.create(root);pic.onfail=id=>{try{console.warn("lobby backdrop: picture failed",id)}catch(e){}};
pic.pause(document.hidden);return true}
// the number of frames the renderer has drawn (null when it cannot be read: then every animation frame counts)
const drawn=()=>{try{const f=rd.info.render.frame;return typeof f==="number"?f:null}catch(e){return null}};
// build the world of one map behind its picture; the world is in the scene (warming) when this returns, or the build failed
function runBuild(id){
const spec=BackdropPlan.specFor(id),t0=now();let ok=false;
try{clearEnts();Fx.clear();MapFx.quiet(true);buildWorld(spec.key,spec.seed,spec.opt);ok=true}
catch(e){try{console.error("lobby backdrop: build failed",id,e)}catch(_){}}
finally{try{MapFx.quiet(false)}catch(e){}}
api.lastBuildMs=now()-t0;
plan.built();
if(!ok){
// no world to fade to: the picture stays as the backdrop, and the planner does not count the half-built scene as that map's live world
Object.assign(plan.state,{warm:false,liveId:null});
if(ensure())pic.show(id,{hold:true,instant:true});
return}
frames=0;drawn0=drawn();parked=false;const my=++job;chase(my)}
function chase(my){cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>step(my))}
function step(my){
raf=0;
if(my!==job||!plan.state.entered||!plan.state.warm)return;
if(document.hidden||!env().idle){parked=true;return}
if(Warm.busy){frames=0;drawn0=drawn();chase(my);return}
const d=drawn();if(d===null||d!==drawn0){frames++;drawn0=d}
if(frames<2){chase(my);return}
apply(plan.settled(now(),env()));arm()}
function apply(fx){
if(!fx.length)return;
for(const e of fx){
if(e.do==="build"){runBuild(e.id);continue}
if(!ensure())continue;
if(e.do==="pic")pic.show(e.id,{instant:e.instant,hold:e.hold});
else if(e.do==="live")pic.clear({instant:e.instant});
else if(e.do==="prefetch")pic.prefetch(e.id)}}
// the planner is not asked anything while a world warms up (see above)
const tickNow=()=>plan.state.entered&&!plan.state.warm?plan.tick(now(),env()):[];
function arm(){
clearTimeout(timer);timer=0;
const st=plan.state;
if(!st.entered||st.warm||st.building||document.hidden)return;
const at=plan.nextAt();
if(at==null)return;
timer=setTimeout(()=>{timer=0;apply(tickNow());arm()},Math.max(0,at-now()))}
// look at the page again soon: a page or dialog just closed, the tab came back, the quality changed. Debounced, one timer
function resync(){
if(!plan.state.entered)return;
clearTimeout(rs);rs=setTimeout(()=>{rs=0;if(!plan.state.entered)return;
if(parked&&plan.state.warm){parked=false;chase(job)}
apply(tickNow());arm()},150)}
function wire(){
if(typeof document==="undefined"||!document.body)return;
document.addEventListener("visibilitychange",()=>{if(pic)pic.pause(document.hidden);if(!document.hidden)resync();else{apply(tickNow());arm()}}); // hidden: tick once so the planner drops the drift clock (no move is due the moment the tab comes back)
const act=()=>{if(plan.state.entered)Backdrop.activity()};
document.addEventListener("pointerdown",act,true);document.addEventListener("keydown",act,true);
lite=document.body.classList.contains("lite");
try{new MutationObserver(()=>{
if(!plan.state.entered)return;
const l=document.body.classList.contains("lite");
// Low to Medium: the shown picture is no longer the backdrop to stay, so it stops drifting at once (the next change follows the new rules)
if(l!==lite){lite=l;if(pic){const t=pic.top();if(t&&!BackdropPlan.SLOW.includes(t))pic.show(t,{hold:l,instant:true})}}
resync()}).observe(document.body,{attributes:true,attributeFilter:["class"]})}catch(e){}}
const api={plan,lastBuildMs:0,
// the page wants this map's picture (the selected mode or level); only recorded until enter()
want(id){apply(plan.want(id,now(),env()));arm()},
// the lobby is on screen with the Meadow built behind it (backdrop() in js/11-main-loop.js)
enter(){if(!ensure())return;root.classList.add("on");lite=document.body.classList.contains("lite");job++;parked=false;apply(plan.enter(now(),"meadow",env()));arm()},
// a match or the title: forget the scene, every timer and the settle chain, and hide the layer
leave(){job++;parked=false;cancelAnimationFrame(raf);raf=0;plan.leave();clearTimeout(timer);timer=0;clearTimeout(rs);rs=0;if(pic)pic.clear({instant:true});if(root)root.classList.remove("on")},
// the player did something in the lobby: the idle clock starts again, and once the click has been handled the page is looked at again (it may have closed a page)
activity(){plan.activity(now());arm();resync()},
state(){const st=plan.state;return{entered:st.entered,top:pic?pic.top():null,want:st.wantId,sel:st.selId,liveId:st.liveId,warm:st.warm,drifted:st.drifted}}};
wire();
return api})();
