"use strict";
// ---------- lobby backdrop, adaptive quality and main loop ----------
function backdrop(){
bkReady=true;clearEnts();Fx.clear();endEmote();
buildWorld("meadow",918273,{});
cam.fov=58;cam.updateProjectionMatrix();
try{Backdrop.enter()}catch(e){console.error(e)}}

// Four quality levels plus a render scale. Auto first shrinks the render resolution (down to half) whenever play averages under ~38 fps, drops a whole level once that is not enough, and
// wins resolution back only up to the last scale that held, so it never pulses. Picking a level by hand turns all of that off.
// High only: a cheap bloom. The frame is copied into a tiny canvas every other frame; CSS turns that copy into a soft glow of just the brightest parts and screens it over the scene
// sun glare: a soft halo, an anamorphic streak and a few lens ghosts that follow the sun across the screen, fade when a wall or building covers it, and stay off at night
const Flare=(()=>{let el=null,on=false,vis=0,occ=0,tick=0,kids=null,lo="";const sd=new T.Vector3(),cd=new T.Vector3(),pr=new T.Vector3();
const GH=[["sg",0,540],["st",0,0],["g1",.55,110],["g2",1.05,46],["g3",1.55,150],["g4",.25,70]];
function make(){el=document.createElement("div");el.id="sunfx";el.setAttribute("aria-hidden","true");el.innerHTML=GH.map(g=>`<i class="${g[0]}"></i>`).join("");rd.domElement.after(el);kids=[...el.children]}
function covered(){const px=cam.position.x,py=cam.position.y,pz=cam.position.z;for(let t=2.5;t<70;t+=3){const x=px+sd.x*t,y=py+sd.y*t,z=pz+sd.z*t;if(y>40)return false;for(const b of boxes)if(y<b.h&&Math.abs(x-b.x)<b.w/2&&Math.abs(z-b.z)<b.d/2)return true}return false}
return{set(v){v=!!v&&!SOFT;if(v===on)return;on=v;if(v&&!el)make();if(el)el.style.display=v?"":"none"},
draw(){if(!on||!el)return;const th=THEMES[WORLD.theme];let a=0;
if(th&&(th.night||0)<.6&&state!=="title"){sd.copy(sun.position).sub(sun.target.position).normalize();cam.getWorldDirection(cd);const d=cd.dot(sd);
if(d>.25){if(!(tick++&3))occ=covered()?1:0;vis+=((occ?0:1)-vis)*.12;a=Math.min(1,(d-.25)/.55)*vis*(1-(th.night||0)*1.4)*(typeof scoped!=="undefined"&&scoped?.35:1)*(document.body.classList.contains("dthfx")?.2:1)}
else vis*=.9;
if(a>.01){pr.copy(cam.position).addScaledVector(sd,300).project(cam);const W=innerWidth,H=innerHeight,x=(pr.x*.5+.5)*W,y=(-pr.y*.5+.5)*H,cx=W/2,cy=H/2,fr=Math.min(1,Math.hypot(x-cx,y-cy)/(W*.6));
kids.forEach((k,i)=>{const g=GH[i],gx=x+(cx-x)*g[1],gy=y+(cy-y)*g[1];k.style.transform="translate("+gx.toFixed(1)+"px,"+gy.toFixed(1)+"px) translate(-50%,-50%)"+(i===1?" scaleX("+(1+fr*.5).toFixed(2)+")":"")});}}
const o=a>.01?a.toFixed(3):"0";if(o!==lo){lo=o;el.style.opacity=o;el.style.visibility=a>.01?"visible":"hidden"}}}})();
const Bloom=(()=>{let cv=null,x=null,on=false,w=0,h=0;
function size(){const nw=Math.max(64,Math.round(innerWidth/6)),nh=Math.max(48,Math.round(innerHeight/6));if(nw!==w||nh!==h){w=cv.width=nw;h=cv.height=nh}}
return{set(v){v=!!v&&!SOFT;if(v===on)return;on=v;if(v&&!cv){cv=document.createElement("canvas");cv.id="bloom";cv.setAttribute("aria-hidden","true");rd.domElement.after(cv);x=cv.getContext("2d");size()}
if(cv)cv.style.display=v?"":"none"},draw(){if(!on||!x)return;size();try{x.drawImage(rd.domElement,0,0,w,h)}catch(e){}}}})();
// post: effect chain level in js/02b-post.js (3 bloom+AO+SMAA, 2 bloom+FXAA, 1 light bloom+FXAA, 0 none); rim: character rim light strength
const QL=[
{n:"Ultra High",pr:2,sh:4096,cloud:2,props:1.2,fx:1.2,tex:2048,dust:1.3,lite:0,tm:1.12,mz:1,vg:0,post:3,rim:.5,shR:42},
{n:"High",pr:1.5,sh:2048,cloud:2,props:1,fx:1,tex:1536,dust:1,lite:0,tm:1.12,mz:1,vg:0,post:2,rim:.45,shR:40},
{n:"Medium",pr:1,sh:1024,cloud:2,props:.8,fx:.8,tex:1024,dust:.7,lite:0,tm:1.06,mz:0,vg:0,post:1,rim:.4,shR:40},
{n:"Low",pr:1,sh:0,cloud:1,props:.6,fx:.6,tex:1024,dust:.5,lite:1,tm:0,mz:0,vg:0,post:0,rim:.35,shR:40},
{n:"Potato",pr:.7,sh:0,cloud:0,props:.4,fx:.4,tex:512,dust:.25,lite:1,tm:0,mz:0,vg:0,post:0,rim:.3,shR:40}];
const Q=(()=>{
let acc=0,n=0,skip=90,rs=1,cap=1,hold=0,good=0,upAt=-1e9,noUp=false,secs=0,scaleAt=-1e9,scaleDir=0; // scaleAt, scaleDir: when the render scale last changed and which way (-1 down, +1 up); PerfPolicy holds a reversal back for 3 s
function fit(){rd.setPixelRatio(Math.min(devicePixelRatio||1,QL[S.gfx].pr)*rs);rd.setSize(innerWidth,innerHeight);Post.size()}
function set(l,keep){
l=clamp(l|0,0,QL.length-1);S.gfx=l;const q=QL[l];
for(const k in LOD)LOD[k]=q[k];
if(!keep)rs=cap=1;
fit();
sun.castShadow=q.sh>0;
if(q.sh&&sun.shadow.mapSize.x!==q.sh){sun.shadow.mapSize.set(q.sh,q.sh);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}}
if(!q.sh&&sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
Bloom.set(false);Flare.set(false);Post.set(q.post);Post.rimK(q.rim);MISTU.lampK.value=q.post>=2?Tune.n("gfx.lampFog",1.8,0,4):0;document.body.classList.remove("grade");document.body.classList.toggle("lite",!!q.lite);document.body.classList.toggle("vg",!!q.vg);
// filmic tone mapping (High and Medium) rolls bright skies and muzzle glare off smoothly instead of clipping them
const tmWas=rd.toneMapping;rd.toneMapping=T.NoToneMapping;rd.toneMappingExposure=1;
if(q.mz&&!mzL.parent)sc.add(mzL);else if(!q.mz&&mzL.parent)sc.remove(mzL);
sc.traverse(o=>{if(o.userData&&o.userData.blob)o.visible=!q.sh});
if(tmWas!==rd.toneMapping)sc.traverse(o=>{if(o.material){for(const m of[].concat(o.material))m.needsUpdate=true}});
const th=THEMES[WORLD.theme];if(th)Sky.u.cloud.value=q.cloud>0?th.cloud:0;Sky.u.cq.value=q.cloud;
if(WORLD.dust)WORLD.dust.visible=q.dust>0;
acc=n=0;skip=90}
function pick(v){if(v==="auto"){S.auto=1;S.ac=0;set(HW.tier)}else{S.auto=0;set(+v)}sv()}
// a resolution change shifts frame times for a moment, so the next frames are skipped instead of being counted as slowness (that used to cascade into needless drops)
function refit(d){fit();skip=45;scaleAt=performance.now();scaleDir=d}
function tick(ms){
if(skip>0){skip--;return}
if(ms>250||!S.auto)return;acc+=ms;n++;
if(acc<1000&&n<90)return;
const avg=acc/n;acc=n=0;secs++;const fl=PerfPolicy.scaleFloor({touch:isTouch()});
if(avg>26){
good=0;hold=3;cap=Math.min(cap,rs-.04);
// dropping again soon after a step up means that level is too much for this device: stay below it for the rest of the session
if(secs-upAt<25)noUp=true;
// the floor is half resolution on a phone and 0.7 on a computer (PerfPolicy.scaleFloor); the small margin stops 0.7000000000000001 from counting as one more, invisible step
if(rs>fl+.001){if(PerfPolicy.scaleStepAllowed(performance.now(),scaleAt,scaleDir,-1)){rs=Math.max(fl,rs-.1);refit(-1)}}
else if(S.gfx<QL.length-1){set(S.gfx+1,true);S.ac=S.gfx;rs=.9;cap=1;refit(-1);sv();toast("Graphics lowered to "+QL[S.gfx].n+" for smoother play")}}
else if(hold>0)hold--;
else if(avg<19.5&&rs<cap){if(PerfPolicy.scaleStepAllowed(performance.now(),scaleAt,scaleDir,1)){rs=Math.min(cap,rs+.05);refit(1)}}
// smooth for 20 seconds at full resolution: win back a level that an earlier slow patch took away, up to what this device was picked for
else if(avg<18.5&&rs>=1&&!noUp&&S.gfx>HW.tier&&++good>=20){good=0;upAt=secs;set(S.gfx-1,true);S.ac=Math.max(HW.tier,S.gfx);rs=cap=1;refit(1);sv();toast("Graphics raised to "+QL[S.gfx].n)}}
return{set,pick,tick,get scale(){return rs},reset(){acc=n=0;skip=90;cap=1}}})();
rd.shadowMap.autoUpdate=false;
Q.set(S.gfx==null?1:S.gfx);
// a GPU driver reset (common on Windows and Linux when a driver is pushed too hard) loses the WebGL context. While it is gone the loop draws nothing and starts no shader compiles (GLCtx.lost);
// preventDefault() on the loss is what lets the browser give the context back. three.js re-uploads its own textures, geometry and programs once it is restored, Q.set() below rebuilds the
// render size, shadow map and post-processing targets through the usual fit() path, Warm.kick() compiles the current world's shaders again, and Auto drops a level so it does not happen again.
const GLCtx={lost:false};
// One calm toast per loss and one per recovery (a repeated event while already lost, or restored without a loss, says nothing), so a context that never comes back does not look like a silent freeze.
rd.domElement.addEventListener("webglcontextlost",e=>{e.preventDefault();if(GLCtx.lost)return;GLCtx.lost=true;try{toast("Graphics interrupted. Reconnecting...",6000)}catch(e){}});
rd.domElement.addEventListener("webglcontextrestored",()=>{
const was=GLCtx.lost;GLCtx.lost=false;
try{if(S.auto&&S.gfx<QL.length-1){Q.set(S.gfx+1);S.ac=S.gfx;sv();toast("Graphics driver reset. Lowered to "+QL[S.gfx].n)}else{Q.set(S.gfx);if(was)toast("Graphics restored")}}catch(e){}
try{Warm.kick()}catch(e){}});

let lastT=performance.now(),clock=0,loopErr="",fr=0;
// frame cap (the rules are in js/00c-perf-policy.js): a chosen limit (S.opt.fps 60 or 30, or "none"), 30 from the battery saver (always on, or "auto" when the battery is low and not charging),
// and with no choice saved 60 on a touch phone and no limit on a computer. Skipped display refreshes leave the GPU idle, which is what saves heat and battery on phones and 120 Hz screens.
const Batt={low:false};try{if(navigator.getBattery)navigator.getBattery().then(b=>{const up=()=>{const w=Batt.low;Batt.low=!b.charging&&b.level<=.2;if(Batt.low&&!w&&(!S.opt||S.opt.bsave!=="off"))try{toast("Battery low: frame rate capped at 30 to save power")}catch(e){}};up();b.addEventListener("levelchange",up);b.addEventListener("chargingchange",up)}).catch(()=>{})}catch(e){}
const FPO={opt:null,battLow:false,touch:false,tierName:""},PACE={next:0};
function fpsCap(){FPO.opt=S.opt;FPO.battLow=Batt.low;FPO.touch=isTouch();FPO.tierName=QL[S.gfx]?QL[S.gfx].n:"";return PerfPolicy.fpsCap(FPO)}
// Shader warm-up. A freshly built world compiled its shaders on the first draw, which froze the title reel, the lobby and the start of a match
// for 0.2-0.7 s on a fast Mac (seconds on weaker GPUs). After any world build we compile in parallel (KHR_parallel_shader_compile) and hold
// frames, game time included, until the programs are ready. Capped (warm.maxMs) so a slow driver can never hang the game.
// compileAsync is already the polling form: three.js (WebGLRenderer.compileAsync) asks each program for KHR_parallel_shader_compile's COMPLETION_STATUS every 10 ms instead of
// reading its link status, and shader error checks are off for players (see 02-render-audio.js), so nothing here waits on the driver; without the extension programs count as ready at once.
// compile for the target the frame really draws into: shader keys include it (Post renders into linear render targets with no tone mapping, the plain path
// draws to the screen in sRGB), so compiling only against the screen left every Post-mode shader to compile again on first draw, mid-fight. vm: the
// viewmodel pass can end on either, so it gets both.
// world: unhide hidden objects (pooled sparks, rings; compile() skips hidden ones) just for the compile call, so effects do not compile mid-fight
let WRT=null;function warmFor(s,c,vm){const L=[],prev=rd.getRenderTarget(),hid=[];
if(!vm)s.traverse(o=>{if(!o.visible){o.visible=true;hid.push(o)}});
const post=typeof Post==="object"&&Post.on; // only touch the render target in Post mode: setRenderTarget() re-applies the viewport, which shifted Potato's reduced-resolution frame
try{if(post){rd.setRenderTarget(WRT||(WRT=new T.WebGLRenderTarget(1,1)));L.push(rd.compileAsync(s,c));if(vm){rd.setRenderTarget(null);L.push(rd.compileAsync(s,c))}}
else L.push(rd.compileAsync(s,c))}catch(e){}finally{if(post)rd.setRenderTarget(prev);hid.forEach(o=>o.visible=false)}return L}
const Warm=(()=>{let busy=0,since=0,gen=0;return{
kick(){if(typeof rd.compileAsync!=="function"||GLCtx.lost)return;const g=++gen;busy=1;since=performance.now();
const L=warmFor(sc,cam,0);try{if(VM.scene&&VM.cam)L.push(...warmFor(VM.scene,VM.cam,1))}catch(e){}
Promise.all(L).catch(()=>{}).finally(()=>{if(g===gen)busy=0})},
get busy(){if(busy&&performance.now()-since>Tune.n("warm.maxMs",1500,200,5000))busy=0;return!!busy},
get gen(){return gen}}})(); // gen: counts world builds (buildWorld calls kick), so the shadow cadence can redraw the shadow map on the first frame of a new world
// Service worker (sw.js): once the game is playable, tell it to start filling its offline cache (it never starts earlier, so the first visit is not slowed), and show
// one small toast when a newer build is waiting (the worker posts {type:"update"}, one is already waiting when the page looks, or the page's own update() check finds it). The reload applies it; see the header of sw.js.
const SWPage=(()=>{let sw;try{sw=navigator.serviceWorker}catch(e){} // Chrome throws SecurityError on this read when site data is blocked or in a sandboxed frame: no worker then, and this script must still load (the loop below starts it)
let said=0,mine=0;
const own=()=>{try{const m=/[?&]v=([0-9A-Za-z]{7})(?:&|$)/.exec(document.querySelector('script[type="module"][src*="00b-boot"]').getAttribute("src"));return m?m[1]:""}catch(e){return""}}; // this page's build stamp, from its boot script
const say=()=>{if(said||mine)return;said=1;try{toast("Update ready, reload to apply",9000)}catch(e){}};
// the worker names its build (full sha; the stamp is its first 7 characters): when that is the build this page already is (a returning player's worker installs after the newest page loaded), there is nothing to reload for, here or from the state signals below
if(sw)try{sw.addEventListener("message",e=>{const d=e.data;if(d&&d.type==="update"){const o=own();mine=!!(o&&d.version&&String(d.version).slice(0,7)===o);say()}})}catch(e){}
const tell=w=>{try{if(w)w.postMessage({type:"ready"})}catch(e){}};
const watch=reg=>{const n=reg.installing;if(n)n.addEventListener("statechange",()=>{if(n.state==="installed"){tell(reg.waiting);if(sw.controller)say()}})};
const look=reg=>{tell(reg.active);const w=reg.waiting;if(w){tell(w);if(sw.controller)say()}watch(reg);try{reg.addEventListener("updatefound",()=>watch(reg));reg.update().catch(()=>{})}catch(e){}}; // update(): ask for a newer sw.js now, so a game left open or a browser that skips its own check still finds a new deploy
return{ready(){if(!sw)return;const go=()=>{sw.ready.then(look).catch(()=>{})};if(window.requestIdleCallback)requestIdleCallback(go,{timeout:4000});else setTimeout(go,1500)}}})();
let playMarked=0;
const SHO={tierName:"",touch:false},SHC={x:0,y:0,z:0,w:-1,v:"",s:""};
function shadowCut(){const p=cam.position,dx=p.x-SHC.x,dy=p.y-SHC.y,dz=p.z-SHC.z,cut=dx*dx+dy*dy+dz*dz>16||SHC.w!==Warm.gen||SHC.v!==view||SHC.s!==state;SHC.x=p.x;SHC.y=p.y;SHC.z=p.z;SHC.w=Warm.gen;SHC.v=view;SHC.s=state;return cut}
// body.pg-open is set while a page (shop, loadout, settings...) is showing (js/10-ui-pages.js). The world is skipped behind it only when that page's own style is opaque: today it is a thin
// dark gradient with a blurred glass sheet on top, so the world shows through: it is still drawn, but at half the lobby rate (pgOn doubles the lobby's skip divisor in loop()). The opaque check
// is read once per opening, not per frame.
let pgSeen=false,pgHides=false,pgOn=false;
function pgCovers(){pgOn=document.body.classList.contains("pg-open");if(!pgOn){pgSeen=false;return false}
if(!pgSeen){pgSeen=true;const el=$("pg");pgHides=!!el&&PerfPolicy.coversCanvas(getComputedStyle(el))}return pgHides}
function loop(now){
requestAnimationFrame(loop);
const fcap=fpsCap();if(!PerfPolicy.pace(PACE,now,fcap))return;
const raw=now-lastT,dt=Math.min(.05,Math.max(0,raw/1000));lastT=now;
if(GLCtx.lost)return; // no GPU context: nothing draws, nothing compiles; lastT is current, so the first frame after it comes back has a normal dt
clock+=dt;fr++;
try{
if(Warm.busy)return;
if(!playMarked){playMarked=1;try{performance.mark("as3d-playable")}catch(e){}try{startBaking()}catch(e){}try{ArenaAccount.loadWhenIdle()}catch(e){}try{SWPage.ready()}catch(e){}} // load probe: the first frame after the shader warm-up hold, so the game is drawing and the lobby takes input. Sound baking and the account backend (Supabase) start only after this
const playing=state==="play",paused=state==="pause";
// an opaque page (checked once per opening) hides the world, so a lobby behind it is not drawn at all; lastT and clock above keep running, so the first frame after it closes has a normal dt
const pgHid=pgCovers(); // asked every frame so the once-per-opening check resets whenever the page is closed
if(pgHid&&!playing&&!paused&&state!=="title")return;
// the lobby orbit is slow, so it renders at half rate (a third on weak settings) and leaves the GPU free for the blurred panels; behind an open page, which hides most of it, at half of that again
if(!playing&&!paused&&state!=="title"&&fr%((S.gfx>2?(SOFT?6:3):2)*(pgOn?2:1))){return}
// a paused scene is static, so it only needs an occasional redraw
if(paused&&fr%(S.gfx>2?4:2)){return}
if(playing){update(dt*Death.frame(dt)*HitStop.k(dt));Q.tick(fcap?Math.max(1,raw-(1000/fcap-1000/60)):raw)}
else if(state==="title"){Title.frame(dt,clock)}
else if(!paused){
const a=.72+Math.sin(clock*.035)*.075;
if(cam.fov!==58){cam.fov=58;cam.updateProjectionMatrix()}
cam.position.set(Math.sin(a)*34,Tune.n("lobby.camY",10,4,24),Math.cos(a)*34);cam.lookAt(-9,Tune.n("lobby.lookY",5,0,12),-15)}// framed toward the horizon so the pale centre platform sits low and out of the panels' way
worldFrame(dt,clock);animSkins(clock);if(playing){HB.update(dt);warmGunsOnce()}else LH.frame(dt); // low-health muffle and red edge ease out after leaving a match too, or the menus stay dulled at ~2 kHz
if(!paused){Fx.step(dt);Fx.tracers(dt);Gfx.step(dt)}
Light.frame(dt);Cleaner.frame(dt);BossLit.tick();
// the shadow map is redrawn every PerfPolicy.shadowEvery frames (every frame on a computer's Ultra High and High); a world build, a view or state change or a camera jump of 4 m or more redraws it at once
SHO.tierName=QL[S.gfx].n;SHO.touch=isTouch();const sEv=PerfPolicy.shadowEvery(SHO);
rd.shadowMap.needsUpdate=sEv<2||shadowCut()||!(fr%sEv);
const vmOn=(playing||paused||(state==="title"&&Title.fp))&&!(CustomBattle.active&&!CustomBattle.joined);
Post.frame();
if(Post.on){if(playing&&!(CustomBattle.active&&!CustomBattle.joined))Scope.lens(cg());Post.render(vmOn)}
else{
rd.render(sc,cam);
if(playing&&!(CustomBattle.active&&!CustomBattle.joined))Scope.lens(cg());
if(vmOn){rd.autoClear=false;rd.clearDepth();rd.render(VM.scene,VM.cam);rd.autoClear=true}}
if(!(fr&1))Bloom.draw();Flare.draw();
}catch(e){
rd.autoClear=true;
if(String(e)!==loopErr){loopErr=String(e);console.error(e)}}}

// software GL compiles shaders slowly, so the game's materials are compiled once while the lobby sits idle instead of freezing the first seconds of a match
function prewarm(){
if(GLCtx.lost)return;
const a=new T.Group(),b=new T.Group();
try{
a.add(mkHuman({gun:GB("g2")}),mkMon(0),mkMon(1),mkMon(2),tag("warm","#fff",2),new T.Mesh(new T.TorusGeometry(1.1,.07,8,32),new T.MeshBasicMaterial({color:0xff3344})));
b.add(buildGun(GB("g2"),SK[0]).grp,buildKnife(KN[0]).grp);
sc.add(a);VM.scene.add(b);rd.compile(sc,cam);rd.compile(VM.scene,VM.cam)}catch(e){}
sc.remove(a);VM.scene.remove(b);disposeGeo(a);disposeGeo(b)}
// once a match has its own lights, build one boss-shaped model off-screen (the same parts spawnBoss uses) and compile it, so the first boss does not stall the fight
function warmBoss(){if(GLCtx.lost)return;const a=new T.Group();try{a.add(mkMon(2),new T.Mesh(new T.TorusGeometry(1.1,.07,8,32),new T.MeshBasicMaterial({color:0xff3344})));sc.add(a);rd.compile(sc,cam)}catch(e){}sc.remove(a);disposeGeo(a)}
setTimeout(()=>{if(state!=="play")prewarm()},1200);
// every gun, skin and knife once, off-screen in its own scene but lit like the viewmodel, compiled in the background: a gun-game swap or a pickup then never compiles a shader mid-fight
function prewarmGuns(){if(typeof rd.compileAsync!=="function"||GLCtx.lost)return;const s=new T.Group(),add=f=>{try{s.add(f().grp)}catch(e){}};G.forEach(x=>add(()=>{const b=buildGun(x,SK[0]);try{Scope.buildLens(b,x)}catch(e){}return b}));SK.forEach(k=>add(()=>buildGun(G[0],k)));KN.forEach(k=>add(()=>buildKnife(k)));
// inside the real viewmodel scene so every shader key matches; programs are created synchronously, so it is removed before any frame draws it
VM.scene.add(s);let L=[];try{L=warmFor(VM.scene,VM.cam,1)}catch(e){}VM.scene.remove(s);Promise.all(L).catch(()=>{}).finally(()=>disposeGeo(s))}
let gunsWarm=0; // run once, on the first match: the viewmodel only gets its lights then, and shader keys include the light setup
function warmGunsOnce(){if(gunsWarm)return;gunsWarm=1;const go=()=>{try{prewarmGuns()}catch(e){}};setTimeout(()=>window.requestIdleCallback?requestIdleCallback(go,{timeout:2000}):go(),600)}

// ---------- title screen: a live Monster Rush wave with a squad shooting it ----------
const Title=(()=>{
// the title screen is a showreel made of the game's own systems: a first-person Monster Rush with your equipped gun, a real parkour course,
// the weapon inspector on rarity-ordered guns and knives, the case reel, and a bot duel. Nothing here is a mock-up.
let on=false,seg=-1,segT=0,tt=0,objs=[],fade=null,lab=null,swp=0,A={},fpOn=false,ov=null,fails=0,glowTex=null;
const SEGS=["rush","parkour","inspect","duel"],DUR={rush:17,parkour:15,inspect:15,cases:13,duel:13};
const add=o=>{sc.add(o);objs.push(o);return o};
function clearSeg(){if(A&&A.keep){mode=A.keep.mode;wave=A.keep.wave;PU=A.keep.PU;wq=0;wPend.clear();wt=0;wn=0;try{for(const o of projs)sc.remove(o.m);projs.length=0}catch(e){}try{clearEnts()}catch(e){}}for(const o of objs){sc.remove(o);try{disposeGeo(o)}catch(e){}}objs=[];try{Fx.clear()}catch(e){}if(ov){ov.remove();ov=null}fpOn=false;A={};if(cam.fov!==66){cam.fov=66;cam.updateProjectionMatrix()}}
const setLab=t=>{if(lab&&lab.textContent!==t)lab.textContent=t};
const fwdV=(ry)=>[Math.sin(ry),Math.cos(ry)];
const mkOv=html=>{ov=document.createElement("div");ov.className="tov";ov.innerHTML=html;const el=$("title");if(el)el.appendChild(ov);return ov};
function world(th,seed,opts){clearEnts();Fx.clear();buildWorld(th,seed,opts)}
const rseed=()=>(rnd()*2147483647)|0,orbit=()=>{const a=tt*.11;if(cam.fov!==58){cam.fov=58;cam.updateProjectionMatrix()}cam.position.set(Math.sin(a)*30,14+Math.sin(tt*.2)*1.5,Math.cos(a)*30);cam.lookAt(0,2,0)};
function glowT(){if(glowTex)return glowTex;const c=document.createElement("canvas");c.width=c.height=128;const x=c.getContext("2d"),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,"rgba(255,255,255,.9)");g.addColorStop(.35,"rgba(255,255,255,.28)");g.addColorStop(1,"rgba(255,255,255,0)");x.fillStyle=g;x.fillRect(0,0,128,128);glowTex=new T.CanvasTexture(c);return glowTex}
// ---------- monster rush: the real Ruined Hall arena, real spawn points, real monster and boss AI, first person with your equipped gun ----------
function startRush(){
world("ruin",rseed(),{});
const keep={mode,wave,PU};mode="waves";PU=PUbase();PU.on=1;wave=3;wq=0;wt=0;wn=0;
const s=freeSpot(0,H-8);placePlayer(s,Math.atan2(s.x,s.z),0);
const g=cg(),sk=I(eq().s)||SK[0],kn=I(eq().k)||KN[0],ps=I(eq().p)||PS[0];VM.set(g,sk,kn,ps);fpOn=true;
mkOv('<div style="position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;border:1.5px solid rgba(255,255,255,.85);box-shadow:0 0 4px #000"></div><div id="bossbar" style="display:none;top:40vh;width:min(520px,80vw)"><div class="bn"></div><div class="bt"><i class="bl"></i><i class="bf"></i><u style="left:25%"></u><u style="left:50%"></u><u style="left:75%"></u></div></div>');
A={g,keep,ex:s.x,ez:s.z,ey:floorAt(s.x,s.z,2)+1.7,spawnT:.2,kills:0,cd:.5,ax:0,ay:1.3,az:0,boss:null,bossDone:false,t:0,bar:ov.querySelector("#bossbar"),lag:1,rush:1}}
function rushKill(e){
const a=A,p=e.g.position,i=E.indexOf(e);a.kills++;
Fx.burst({x:p.x,y:1.2,z:p.z},e.boss?0xffaa33:e.k===2?0xff3344:0x7cff5a,e.boss?60:e.k===2?30:14,5,.12,2,16);
if(e.k===2||e.boss)ringFx(p.x,p.z,e.boss?9:5,0xff6a2a,.5);
if(e.boss){a.bossDone=true;a.boss=null;a.bar.style.display="none";const cols=[0xffd24a,0xff6a2a,0xff3344,0xffffff];for(let k=0;k<4;k++){Fx.burst({x:p.x,y:1.2+k*.5,z:p.z},cols[k],24+k*8,7+k,.1+.02*k,2+k*.3,28);ringFx(p.x,p.z,3+k*2.6,cols[k],.6+k*.15)}}
if(i>=0)E.splice(i,1);dropModel(e.g,e.tag)}
function fRush(dt){
const a=A,cp=cam.position;a.t+=dt;
// the game's own spawner: waves of mixed monsters from the arena spawn points, then the boss
a.spawnT-=dt;
if((a.t<7.5||a.bossDone)&&a.spawnT<=0&&E.length<10){a.spawnT=.6;spawnMon()}
if(!a.boss&&!a.bossDone&&a.t>7.5){wave=5;spawnBoss();const b=E.find(x=>x.boss);if(b){b.hp=b.hpMax=900;a.boss=b}try{flashScreen("#ff2244")}catch(e){}}
// pick the nearest monster the player can actually see, skipping an invulnerable boss while minions live
const minions=E.some(x=>x.t==="mon"&&!x.boss&&x.hp>0);
let tg=null,bd=1e9;
for(const e of E){if(e.hp<=0||e.em>0||(e.boss&&minions))continue;const p=e.g.position,d=Math.hypot(p.x-a.ex,p.z-a.ez);if(d<bd&&los(a.ex,a.ey,a.ez,p.x,e.boss?2.2:1.1,p.z)){bd=d;tg=e}}
let tx=0,ty=1.3,tz=0;if(tg){tx=tg.g.position.x;tz=tg.g.position.z;ty=tg.boss?2.2:1.1}
a.ax+=(tx-a.ax)*Math.min(1,dt*9);a.ay+=(ty-a.ay)*Math.min(1,dt*9);a.az+=(tz-a.az)*Math.min(1,dt*9);
cp.set(a.ex,a.ey+Math.sin(tt*2.1)*.015,a.ez);cam.lookAt(a.ax,a.ay,a.az);
if(cam.fov!==75){cam.fov=75;cam.updateProjectionMatrix()}
a.cd-=dt;
if(tg&&a.cd<=0&&Math.hypot(a.ax-tx,a.az-tz)<1.2+bd*.03){
a.cd=clamp(a.g.t,.09,.3)*(1+rnd()*.25);VM.kick(.55);VM.flash();
const f=new T.Vector3(a.ax-cp.x,a.ay-cp.y,a.az-cp.z).normalize(),rt=new T.Vector3(f.z,0,-f.x).normalize();
const a0=cp.clone().addScaledVector(f,1.1).addScaledVector(rt,.22);a0.y-=.18;
const b0=new T.Vector3(tx+(rnd()-.5)*.5,ty+(rnd()-.5)*.4,tz);
Fx.tracer(a0,b0,a.g.glow?0x66e0ff:0xffe9a0,.035);Fx.burst(b0,tg.boss?0xff5533:0x7cff5a,3,3,.06,1,12);
if(rnd()<.9){tg.hp-=Math.max(8,a.g.d*(a.g.pel?3:1));tg.hf=.1;hurtFlash(tg.g,true);monBar(tg);if(tg.hp<=0)rushKill(tg)}}
VM.frame(dt,{dyaw:0,dpitch:0,speed:0,gr:true,scoped:false,reload:0,slot:0,hide:false,pull:0,knifeCD:0,charging:false,charge:0});
for(const e of E.slice())if(e.hp>0)monStep(e,dt);
projStep(dt);
const b=a.boss;
if(b&&b.hp>0){const f=clamp(b.hp/b.hpMax,0,1);a.bar.style.display="block";a.bar.querySelector(".bn").textContent=b.name+(minions?"  ·  CLEAR MINIONS":"");
a.bar.querySelector(".bf").style.width=f*100+"%";a.lag+=(f-a.lag)*.04;if(a.lag<f)a.lag=f;a.bar.querySelector(".bl").style.width=a.lag*100+"%"}
setLab("MONSTER RUSH  ·  WAVE "+wave+(a.boss?"  ·  BOSS":"")+"  ·  "+a.kills+" KILLS")}
// ---------- parkour: a real generated course (platforms, lava, gems, checkpoints) run with the real runner pose ----------
function lobbyRunReset(r){const u=r.userData;u.torso.position.set(0,1.26,0);u.torso.rotation.set(0,0,0);u.head.position.set(0,1.9,0);u.head.rotation.set(0,0,0);
u.arms[0].position.set(-.36,1.56,0);u.arms[1].position.set(.36,1.56,0);u.arms.forEach(x=>{x.rotation.set(0,0,0);if(x.userData.el)x.userData.el.rotation.set(0,0,0)});
u.legs.forEach(l=>l.rotation.set(0,0,0));r.rotation.z=0;r.rotation.x=0}
function startParkour(){
const mp=pk(PKMAPS),df=pk(["easy","medium","hard"]);
world(mp.th,mp.seed,{empty:true,parkour:df,pkmap:mp});
const c=WORLD.course,rt=c&&c.route;if(!rt||rt.length<3)throw new Error("parkour route missing");
const ps=pk(PS.filter(x=>x.sty)),r=mkHuman({body:ps.c,trim:ps.t,style:ps.sty});r.userData.nar=true;add(r);
A={rt,r,i:0,t:0,ry:0,fin:0,fw:0,clock:0,lab:"PARKOUR  ·  "+PKDN[df]+"  ·  "+mp.n};
const s=rt[0];r.position.set(s.x,s.h,s.z);cam.fov=70;cam.updateProjectionMatrix();cam.position.set(s.x,s.h+3,s.z+6)}
const _want=new T.Vector3();
function fParkour(dt){
const a=A,rt=a.rt,r=a.r;let ry=a.ry;
if(a.fin>0){a.fin+=dt;const lp=rt[rt.length-1];r.position.set(lp.x,lp.h+danceHuman(r,a.fin,a.fin<1.6?"flip":"lev",ry),lp.z);
a.fw-=dt;if(a.fw<=0){a.fw=.28;Fx.burst({x:lp.x+(rnd()-.5)*8,y:lp.h+4+rnd()*4,z:lp.z-2+rnd()*4},pk([0xffd24a,0xff5a6a,0x5ad1ff,0x7dff9a,0xe879f9]),26,8,.13,3,14)}
setLab(a.lab+"  ·  COURSE COMPLETE  "+a.clock.toFixed(1)+"s")}
else{
a.clock+=dt;
const p0=rt[a.i],p1=rt[a.i+1],dx=p1.x-p0.x,dz=p1.z-p0.z,dist=Math.hypot(dx,dz)||1,dur=clamp(dist/10,.42,.95);
a.t+=dt/dur;
if(a.t>=1){a.t=0;a.i++;if(a.i>=rt.length-1){a.fin=.01;a.fw=0;lobbyRunReset(r);return}}
const q0=rt[a.i],q1=rt[a.i+1],ex=q1.x-q0.x,ez=q1.z-q0.z,ed=Math.hypot(ex,ez)||1,u=a.t;
const s0=clamp(Math.max(q0.w,q0.d)/2/ed,0,.45),s1=1-clamp(Math.max(q1.w,q1.d)/2/ed,0,.45),span=Math.max(.05,s1-s0),v=clamp((u-s0)/span,0,1),air=v>0&&v<1&&span*ed>1;
const x=lerp(q0.x,q1.x,u),z=lerp(q0.z,q1.z,u),y=q0.h+(q1.h-q0.h)*v+(air?Math.sin(v*Math.PI)*(.8+ed*.04):0);
ry=turnTo(ry,Math.atan2(ex,ez),dt*10);r.rotation.y=ry;r.position.set(x,y,z);a.ry=ry;
narutoPose(r,dt,1.25,air);
setLab(a.lab+"  ·  PLATFORM "+(a.i+1)+" / "+rt.length+"  ·  "+a.clock.toFixed(1)+"s")}
const [fx,fz]=fwdV(ry),rx=fz,rz=-fx,rp=r.position;
_want.set(rp.x-fx*3.9+rx*.7,rp.y+2.1,rp.z-fz*3.9+rz*.7);const want=_want;
cam.position.lerp(want,1-Math.exp(-dt*5));cam.lookAt(rp.x+fx*2.2,rp.y+1.4,rp.z+fz*2.2)}
// ---------- weapon inspection: the real gun and knife models, shown in rarity order ----------
function startInspect(){
clearEnts();Fx.clear();
const C=new T.Vector3(0,400,0);
const dome=add(new T.Mesh(new T.SphereGeometry(16,24,16),new T.MeshBasicMaterial({color:0x090e1b,side:T.BackSide,fog:false})));dome.position.copy(C);
const fl=add(new T.Mesh(new T.CircleGeometry(5,48),new T.MeshBasicMaterial({color:0x111a2f,fog:false})));fl.rotation.x=-Math.PI/2;fl.position.set(C.x,C.y-1.3,C.z);
const pickN=(L,n)=>{const p=L.slice(),o=[];while(o.length<n&&p.length)o.push(p.splice((rnd()*p.length)|0,1)[0]);return o};
const gs=G.filter(x=>x.r>=3),ks=KN.filter(x=>x.r>=3);
const list=[...pickN(gs.length?gs:G,3),...pickN(ks.length?ks:KN,2)].sort((x,y)=>x.r-y.r);
const skins=SK.filter(s=>s.r>=2);
mkOv('<div id="ipanel" style="position:absolute;right:5vw;top:64%;transform:translateY(-50%);width:min(250px,36vw);text-align:left;padding:12px 15px;border-radius:16px;background:rgba(10,16,32,.66);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 20px 50px -20px #000"></div>');
A={C,list,i:-1,t:99,pivot:null,glow:null,sc:1,skin:skins.length?pk(skins):SK[0],panel:ov.querySelector("#ipanel")};
cam.fov=38;cam.updateProjectionMatrix()}
function inspShow(i){
const a=A,it=a.list[i%a.list.length],C=a.C,isG=G.includes(it),rc=RC[it.r];
if(a.pivot){sc.remove(a.pivot);try{disposeGeo(a.pivot)}catch(e){}objs=objs.filter(o=>o!==a.pivot)}
if(a.glow){sc.remove(a.glow);objs=objs.filter(o=>o!==a.glow)}
const b=isG?buildGun(it,a.skin):buildKnife(it),pivot=new T.Group(),holder=new T.Group();
b.grp.rotation.y=-Math.PI/2;if(b.mf)b.grp.remove(b.mf);b.grp.updateMatrixWorld(true);
const box=new T.Box3().setFromObject(b.grp),size=box.getSize(new T.Vector3()),ctr=box.getCenter(new T.Vector3());
if(b.mf){b.grp.add(b.mf);b.mf.visible=false}
b.grp.position.copy(ctr).negate();holder.add(b.grp);pivot.add(holder);
a.sc=2.3/Math.max(size.x,size.y,size.z,.01);pivot.scale.setScalar(a.sc);pivot.position.set(C.x-.55,C.y,C.z);add(pivot);a.pivot=pivot;
const gl=new T.Sprite(new T.SpriteMaterial({map:glowT(),color:new T.Color(rc),transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false,fog:false}));gl.scale.set(6,6,1);gl.position.set(C.x-.55,C.y,C.z-1.5);add(gl);a.glow=gl;
const bar=(l,v)=>'<div style="display:flex;align-items:center;gap:10px;margin-top:7px;font-size:.72rem;color:#cbd5e1"><span style="width:84px">'+l+'</span><span style="flex:1;height:6px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden"><i style="display:block;height:100%;width:'+clamp(v,.05,1)*100+'%;background:'+rc+';box-shadow:0 0 8px '+rc+'"></i></span></div>';
const mx=k=>Math.max(...G.map(x=>x[k]||0)),stats=isG?bar("Damage",it.d/mx("d"))+bar("Fire rate",(1/it.t)/Math.max(...G.map(x=>1/x.t)))+bar("Magazine",it.m/mx("m"))+bar("Reload speed",1-it.rl/mx("rl")+.15):bar("Reach",((it.s&&it.s.len)||.3)/.7)+bar("Blade width",((it.s&&it.s.w)||.04)/.09);
a.panel.style.borderColor=rc;
a.panel.innerHTML='<div style="font-size:.7rem;letter-spacing:.22em;text-transform:uppercase;color:#94a3b8">Inspect · '+(isG?"Gun":"Knife")+'</div><div style="font-size:1.25rem;font-weight:900;margin:3px 0;color:#fff">'+esc(it.n)+'</div><span style="display:inline-block;padding:3px 11px;border-radius:999px;font-size:.72rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#0b1020;background:'+rc+'">'+R[it.r]+'</span>'+stats}
function fInspect(dt){
const a=A;a.t+=dt;if(a.t>3.7){a.t=0;a.i++;inspShow(a.i)}
const it=a.list[a.i%a.list.length],ap=clamp(a.t/.45,0,1),e=1-Math.pow(1-ap,3);
if(a.pivot){a.pivot.rotation.set(.18+Math.sin(tt*.7)*.08,tt*.9+a.i*1.3,0);a.pivot.position.y=a.C.y+Math.sin(tt*1.6)*.04;a.pivot.scale.setScalar(a.sc*(.8+.2*e))}
cam.position.set(a.C.x,a.C.y+.25,a.C.z+3.6);cam.lookAt(a.C.x-.35,a.C.y+.3,a.C.z);
setLab("INSPECT  ·  "+(it?it.n:"")+"  ·  "+(it?R[it.r]:""))}
// ---------- case opening: the real reel, real items and odds, over the same lobby scene ----------
function startCases(){
world(pk(OUTDOOR),rseed(),{});
const cs=CS.filter(c=>c.L.length>6&&!(c.L===FN)),c=pk(cs.length?cs:CS);let win=roll(c),tries=0;while(win.r<3&&tries++<40)win=roll(c);
const N=44,WI=36,cards=[];for(let k=0;k<N;k++)cards.push(k===WI?win:pk(c.L));
mkOv('<div id="cbox" style="position:absolute;left:50%;top:63%;transform:translate(-50%,-50%);width:min(600px,88vw);padding:12px 16px 14px;border-radius:18px;background:rgba(10,16,32,.66);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 24px 60px -20px #000;text-align:center"><div class="eyebrow">Case opening</div><h3 style="margin:2px 0 8px;font-size:1.1rem">'+esc(c.n)+'</h3><div class="reelwrap"><div class="reel">'+cards.map(it=>'<div class="rc" style="--rc:'+rcol(it)+'">'+thumb(it,{w:160,h:100})+'<span style="font-size:.72rem">'+esc(it.n)+'</span></div>').join("")+'</div></div><div id="cres" style="min-height:24px;margin-top:8px;font-weight:800;font-size:.95rem;opacity:0;transition:opacity .4s"></div></div>');
try{fillThumbs(ov)}catch(e){}
A={c,win,t:0,done:false,reel:ov.querySelector(".reel"),res:ov.querySelector("#cres"),started:false}}
function fCases(dt){
const a=A;a.t+=dt;orbit();
if(!a.started&&a.t>.8){a.started=true;const wrap=a.reel.parentNode,cw=wrap.clientWidth||600,stop=36*104+48-cw/2+(rnd()-.5)*60;
a.reel.animate([{transform:"translateX(0)"},{transform:"translateX("+(-stop)+"px)"}],{duration:5200,easing:"cubic-bezier(.12,.72,.08,1)",fill:"forwards"})}
if(!a.done&&a.t>6.4){a.done=true;const w=a.win;a.res.innerHTML='<span style="color:'+rcol(w)+'">'+R[w.r]+'</span> · '+esc(w.n);a.res.style.opacity=1;try{flashScreen(rcol(w))}catch(e){}}
setLab("CASES  ·  "+a.c.n+(a.done?"  ·  "+R[a.win.r]+" pull":""))}
// ---------- duel vs bot, on a real arena ----------
function startDuel(){
world(pk(OUTDOOR),rseed(),{});
const gl=[GB("g2"),GB("g4"),GB("g5"),GB("g1"),GB("g3")].filter(Boolean),o1=pk(PS.filter(x=>x.sty)),o2=pk(PS.filter(x=>x.sty));
const mk=(col,xx,ps,gn)=>{const g=mkHuman({body:col,trim:0x1f2937,style:ps.sty,gun:gn});g.position.set(xx,0,-8);add(g);return{g,gn,x:xx,z:-8,hp:100,cd:.6+rnd()*.5,dead:0,kills:0,sd:1,sdT:0,spd:0,col}};
A={bots:[mk(0x2563eb,-12,o1,pk(gl)),mk(0xef4444,12,o2,pk(gl))],round:1}}
function fDuel(dt){
const [b0,b1]=A.bots;
for(const b of A.bots){
const o=b===b0?b1:b0,gp=b.g.position;
if(b.dead>0){b.dead-=dt;const f=clamp((1.6-b.dead)/.35,0,1);b.g.rotation.x=-f*1.45;b.g.position.y=f*.12;
if(b.dead<=0){b.hp=100;b.g.rotation.x=0;b.g.position.y=0;b.x=(b===b0?-1:1)*(10+Math.random()*4);b.z=-8+(Math.random()-.5)*8;b.cd=.8}
continue}
if(o.dead>0&&b.spd>0)b.spd*=.9;
let dx=o.x-b.x,dz=o.z-b.z;const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;
b.sdT-=dt;if(b.sdT<=0){b.sd=Math.random()<.5?-1:1;b.sdT=.7+Math.random()*1.1}
const fwd=o.dead>0?0:clamp((d-11)*.5,-3,3),px=-dz,pz=dx,sp=3.4;
b.x=clamp(b.x+(dx*fwd+px*b.sd*sp)*dt,-18,18);b.z=clamp(b.z+(dz*fwd+pz*b.sd*sp)*dt,-20,2);
b.spd=Math.hypot(dx*fwd+px*b.sd*sp,dz*fwd+pz*b.sd*sp);
gp.x=b.x;gp.z=b.z;b.g.rotation.y=turnTo(b.g.rotation.y,Math.atan2(o.x-b.x,o.z-b.z),dt*9);
b.cd-=dt;
if(b.cd<=0&&o.dead<=0){
b.cd=b.gn.t*(1+Math.random()*.7)+.14;b.g.userData.kick=1;setMuzzle(b.g,true);setTimeout(()=>{try{setMuzzle(b.g,false)}catch(e){}},50);
const fy=b.g.rotation.y,a0=new T.Vector3(gp.x+Math.sin(fy)*.9,1.4,gp.z+Math.cos(fy)*.9),hit=Math.random()<.6,e=new T.Vector3(o.x+(hit?0:(Math.random()-.5)*2.5),1.2+Math.random()*.5,o.z);
Fx.tracer(a0,e,b.gn.glow?0x66e0ff:0xffe9a0,.035);
if(hit){o.hp-=9+Math.random()*7;Fx.burst(e,0xff3b3b,5,3,.07,1,12);hurtFlash(o.g,true);setTimeout(()=>{try{hurtFlash(o.g,false)}catch(er){}},90);
if(o.hp<=0){o.dead=1.6;b.kills++;Fx.burst({x:o.x,y:1.2,z:o.z},0xff5555,26,6,.12,2,16);if(b.kills>=5){b0.kills=b1.kills=0;A.round++}}}}
poseHuman(b.g,dt,b.spd/6.5,0)}
setLab("DUEL VS BOT  ·  BLUE "+b0.kills+"  -  "+b1.kills+" RED");
const ang=tt*.2,cx=(b0.x+b1.x)/2,cz=(b0.z+b1.z)/2;
cam.position.set(cx+Math.sin(ang)*17,5.4,cz+Math.cos(ang)*17);cam.lookAt(cx,1.5,cz)}

const RUN={rush:fRush,parkour:fParkour,inspect:fInspect,cases:fCases,duel:fDuel},START={rush:startRush,parkour:startParkour,inspect:startInspect,cases:startCases,duel:startDuel};
function goSeg(i){clearSeg();seg=((i%SEGS.length)+SEGS.length)%SEGS.length;segT=0;swp=0;
try{START[SEGS[seg]]();fails=0}catch(err){console.error(err);clearSeg();if(++fails<SEGS.length)goSeg(seg+1);else{fails=0;end()}}}
function begin(){
try{
on=true;state="title";bkReady=true;clearEnts();Fx.clear();endEmote();try{Backdrop.leave()}catch(e){}
cam.fov=66;cam.updateProjectionMatrix();
const el=$("title");
fade=document.createElement("div");fade.style.cssText="position:fixed;inset:0;background:#000;opacity:0;transition:opacity .4s;pointer-events:none;z-index:-1";el.appendChild(fade);
lab=document.createElement("div");lab.style.cssText="position:absolute;left:22px;bottom:20px;font-weight:800;letter-spacing:.14em;font-size:.8rem;color:#fff;text-shadow:0 2px 8px #000;text-transform:uppercase;text-align:left;pointer-events:none;z-index:3";el.appendChild(lab);
goSeg(Math.floor(Math.random()*SEGS.length));
const go=e=>{if(!on||e.metaKey||e.ctrlKey||e.altKey||/^F\d+$/.test(e.key||""))return;e.stopImmediatePropagation();e.preventDefault();end()};
addEventListener("keydown",go,true);addEventListener("click",go,true);
try{performance.mark("as3d-title")}catch(e){} // load probe (tools/loadprobe.mjs): the title screen is live and takes input
}catch(err){console.error(err);end()}}
function end(){
if(!on&&!objs.length)return;
on=false;clearSeg();
const el=$("title");if(el){el.classList.add("out");setTimeout(()=>el.remove(),600)}
try{snd("ui")}catch(e){}
bkReady=false;state="lobby";goLobby();window.ArenaEntry?.open()}
function frame(dt,t){
if(!on)return;tt+=dt;segT+=dt;
const k=SEGS[seg];
try{RUN[k](dt)}catch(err){console.error(err);goSeg(seg+1)}
if(!swp&&segT>DUR[k]-.45){swp=1;if(fade)fade.style.opacity=1}
if(segT>DUR[k]){goSeg(seg+1);if(fade)fade.style.opacity=0}}
return{begin,end,frame,get fp(){return fpOn}}})();

addEventListener("resize",()=>Aim.reset());
document.addEventListener("visibilitychange",()=>{if(document.hidden){clearKeys();lastT=performance.now()}else Q.reset()});
setVol(S.vol);primeSnd();
lobbyUI();Title.begin();
requestAnimationFrame(loop);

// ---------- touch controls and profile boot ----------
(function touchUI(){
// Built only when the main pointer is a finger on a device that reports touch points. Desktops and laptops never get any of this.
const force=/[?&]touch=1/.test(location.search);
if(!force&&!(matchMedia("(pointer:coarse)").matches&&(navigator.maxTouchPoints>0||"ontouchstart" in window)))return;
document.body.classList.add("touch");Aim.touchOn();
const ic=(p)=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';
const d=document.createElement("div");d.id="tc";d.dataset.m="";
d.innerHTML='<div id="tl"></div><div id="tz"></div><div id="tj"><i></i><b>SPRINT</b></div>'
+'<button id="tfl" aria-label="Fire">FIRE</button><button id="tf" aria-label="Fire">FIRE</button>'
+'<button id="tjp" aria-label="Jump">'+ic('<path d="M12 19V6M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')+'JUMP</button>'
+'<button id="trl" aria-label="Reload">'+ic('<path d="M19 12a7 7 0 1 1-2.1-5M19 4v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>')+'RELOAD</button>'
+'<button id="tcr" aria-label="Crouch or slide">'+ic('<path d="M6 10l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')+'CROUCH</button>'
+'<button id="tsw" aria-label="Swap weapon">KNIFE</button>'
+'<button id="tad" aria-label="Aim down sights">'+ic('<circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2"/>')+'AIM</button>'
+'<button id="tgr" aria-label="Grenade, hold to aim and release to throw">'+ic('<circle cx="12" cy="14" r="6" fill="currentColor"/><path d="M12 8V4h4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>')+'NADE</button>'
+'<button id="tps" aria-label="Pause">II</button><button id="tsc" aria-label="Scoreboard">TAB</button><button id="tem" aria-label="Emotes">EMOTE</button><button id="tmp" aria-label="Map">MAP</button>'
+'<button id="tpk1" class="md pk" aria-label="Restart run">RESET</button><button id="tpk2" class="md pk" aria-label="Change view">VIEW</button><button id="tri" class="md rg" aria-label="Inspect gun">LOOK</button>'
+'<div id="tep"></div>';
document.body.appendChild(d);
// button layout editor: TouchLayout.edit() shows the controls over a dimmed screen; drag a button to move it, pick one and use the size
// buttons to resize it. Saved per device in S.opt.tcl as {id:[dx,dy,scale]} and applied with the CSS translate/scale properties, which
// stack with the buttons' own layout and press animations instead of replacing them. The move pad only resizes (it follows the thumb).
window.TouchLayout=(()=>{const IDS=["tf","tfl","tjp","trl","tcr","tsw","tad","tgr","tj","tps","tsc","tem","tmp"];let bar=null,sel=null,drag=null;
const L=()=>{if(!S.opt||typeof S.opt!=="object")S.opt={};if(!S.opt.tcl||typeof S.opt.tcl!=="object")S.opt.tcl={};return S.opt.tcl};
function apply(){const l=(S.opt&&S.opt.tcl)||{};for(const id of IDS){const el=$(id);if(!el)continue;const v=l[id];el.style.translate=v&&(v[0]||v[1])?v[0]+"px "+v[1]+"px":"";el.style.scale=v&&v[2]&&v[2]!==1?String(v[2]):""}}
function pick(id){sel=id;for(const i of IDS){const el=$(i);if(el)el.classList.toggle("tsel",i===id)}if(bar)bar.querySelector("b").textContent=id?($(id).getAttribute("aria-label")||id)+" selected":"Drag a button, or tap one to resize it"}
function size(k){if(!sel)return;const l=L(),v=l[sel]||[0,0,1];v[2]=clamp(Math.round((v[2]+k)*100)/100,.6,1.6);l[sel]=v;apply()}
function down(e){if(!document.body.classList.contains("tcedit"))return;const el=e.target.closest&&e.target.closest(IDS.map(i=>"#"+i).join(","));if(!el)return;e.preventDefault();e.stopPropagation();pick(el.id);
const v=L()[el.id]||[0,0,1];drag={id:el.id,x:e.clientX,y:e.clientY,v0:v.slice(),pid:e.pointerId}}
function move(e){if(!drag||e.pointerId!==drag.pid)return;e.preventDefault();e.stopPropagation();if(drag.id==="tj")return;const l=L(),v=drag.v0.slice();v[0]=Math.round(v[0]+e.clientX-drag.x);v[1]=Math.round(v[1]+e.clientY-drag.y);l[drag.id]=v;apply()}
function up(e){if(drag&&e.pointerId===drag.pid){e.stopPropagation();drag=null;try{sv()}catch(_){}}}
for(const t of["pointerdown"])addEventListener(t,down,true);addEventListener("pointermove",move,true);addEventListener("pointerup",up,true);addEventListener("pointercancel",up,true);
function edit(){if(bar)return;document.body.classList.add("tcedit");bar=document.createElement("div");bar.id="tcbar";bar.setAttribute("role","toolbar");bar.setAttribute("aria-label","Edit touch controls");
bar.innerHTML='<b></b><button data-k="-" aria-label="Smaller">−</button><button data-k="+" aria-label="Bigger">+</button><button data-k="r">Reset</button><button data-k="d" class="pri">Done</button>';
bar.addEventListener("click",e=>{const k=e.target.dataset&&e.target.dataset.k;if(k==="-")size(-.1);else if(k==="+")size(.1);else if(k==="r"){S.opt.tcl={};apply();try{sv()}catch(_){}}else if(k==="d")done()});
document.body.appendChild(bar);pick(null)}
function done(){document.body.classList.remove("tcedit");if(bar){bar.remove();bar=null}pick(null);try{sv()}catch(_){}}
{const st=document.createElement("style");st.textContent="body.tcedit #tc{display:block;z-index:2147483000;background:rgba(6,10,20,.62)}body.tcedit #tc #tl,body.tcedit #tc #tz,body.tcedit #tc #tep{pointer-events:none}body.tcedit #tc .md{display:none!important}body.tcedit #tj{opacity:1}"
+"body.tcedit #tc button,body.tcedit #tj{cursor:grab;outline:2px dashed rgba(255,255,255,.35);outline-offset:3px}body.tcedit #tc .tsel{outline:2px solid #ff7a29;outline-offset:3px}"
+"#tcbar{position:fixed;z-index:2147483001;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);translate:-50% 0;display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:14px;background:rgba(14,20,36,.94);border:1px solid rgba(255,255,255,.14);color:#e8eef8;font:600 13px/1.2 Outfit,system-ui,sans-serif;max-width:calc(100vw - 24px)}"
+"#tcbar b{font-weight:600;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:38vw}#tcbar button{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:inherit;font:inherit;padding:0 12px}#tcbar button.pri{background:#ff7a29;border-color:#ff7a29;color:#160b02}";document.head.appendChild(st)}
apply();return{edit,done,apply}})();
const rot=document.createElement("div");rot.id="rot";rot.innerHTML='<svg viewBox="0 0 64 64"><rect x="20" y="6" width="24" height="46" rx="5"/><path d="M30 46h4"/></svg><b>Turn your phone sideways</b><span>Arena Strike plays best in landscape.</span>';document.body.appendChild(rot);
const key=(c,dn)=>dispatchEvent(new KeyboardEvent(dn?"keydown":"keyup",{code:c,key:c,bubbles:true})),held={},set=(c,v)=>{if(!!held[c]!==v){held[c]=v;key(c,v)}};
const buzz=n=>{try{if(S.opt&&S.opt.haptics===false)return;navigator.vibrate&&navigator.vibrate(n)}catch(e){}};
let fsTried=false;const goFull=()=>{if(fsTried)return;fsTried=true;try{const de=document.documentElement,f=de.requestFullscreen||de.webkitRequestFullscreen;if(f&&!document.fullscreenElement){const p=f.call(de);p&&p.then&&p.then(()=>{try{screen.orientation&&screen.orientation.lock&&screen.orientation.lock("landscape").catch(()=>{})}catch(e){}}).catch(()=>{})}}catch(e){}};
const resets=[];const tj=$("tj"),knob=tj.firstChild;let jid=null,j0=null,lid=null,lx=0,ly=0,lookStart=null;
const flight=()=>CustomBattle.active&&!CustomBattle.joined;
const jmove=(x,y)=>{const dx=x-j0.x,dy=y-j0.y,l=Math.hypot(dx,dy)||1,m=Math.min(l,56),nx=dx/l*m,ny=dy/l*m;knob.style.transform=`translate(${nx}px,${ny}px)`;const dz=16;
set("KeyW",ny<-dz);set("KeyS",ny>dz);set("KeyA",nx<-dz);set("KeyD",nx>dz);
// analog: the walk speed follows how far the thumb pushes (small dead zone in the middle)
{const r=Math.min(1,m/56),q=r<.14?0:(r-.14)/.86;AN.on=true;AN.x=nx/(m||1)*q;AN.y=ny/(m||1)*q}const sp=ny<-48&&Math.abs(nx)<40;set("ShiftLeft",sp);tj.classList.toggle("sp",sp)};
const jend=()=>{jid=null;AN.on=false;AN.x=AN.y=0;["KeyW","KeyS","KeyA","KeyD","ShiftLeft"].forEach(c=>set(c,false));knob.style.transform="";tj.classList.remove("on","sp");tj.style.left="";tj.style.top="";tj.style.bottom="";tj.style.marginLeft=""};
const z=$("tz");
z.addEventListener("pointerdown",e=>{if(jid!=null)return;e.preventDefault();goFull();try{z.setPointerCapture(e.pointerId)}catch(_){}jid=e.pointerId;j0={x:e.clientX,y:e.clientY};tj.classList.add("on");tj.style.left=(e.clientX-tj.offsetWidth/2)+"px";tj.style.top=(e.clientY-tj.offsetHeight/2)+"px";tj.style.bottom="auto";tj.style.marginLeft="0"});
z.addEventListener("pointermove",e=>{if(e.pointerId===jid)jmove(e.clientX,e.clientY)});z.addEventListener("pointerup",e=>{if(e.pointerId===jid)jend()});z.addEventListener("pointercancel",e=>{if(e.pointerId===jid)jend()});
z.addEventListener("lostpointercapture",e=>{if(e.pointerId===jid)jend()});
// thumb look curve: slow drags stay precise, fast swipes turn quickly
const look=(dx,dy)=>{if(flight())return CustomBattle.touchLook(dx,dy);const m=2.2*(.8+Math.min(1.1,Math.hypot(dx,dy)*Tune.n("touch.accel",.05,0,.2)));Aim.touchLook(dx*m,dy*m);if(lookStart){lookStart.ax+=dx*m;lookStart.ay+=dy*m}},l=$("tl");
l.addEventListener("pointerdown",e=>{if(lid!=null)return;e.preventDefault();goFull();try{l.setPointerCapture(e.pointerId)}catch(_){}lid=e.pointerId;lx=e.clientX;ly=e.clientY;lookStart={x:lx,y:ly,t:performance.now(),moved:false,ax:0,ay:0}});
l.addEventListener("pointermove",e=>{if(e.pointerId!==lid)return;if(Math.hypot(e.clientX-lookStart.x,e.clientY-lookStart.y)>8)lookStart.moved=true;look(e.clientX-lx,e.clientY-ly);lx=e.clientX;ly=e.clientY});
const lend=e=>{if(e.pointerId!==lid)return;
// a quick flick on the look side: up jumps, down crouches or slides (the view turn the flick caused is undone)
if(e.type==="pointerup"&&lookStart&&!flight()&&performance.now()-lookStart.t<260){const fx=e.clientX-lookStart.x,fy=e.clientY-lookStart.y;if(Math.abs(fy)>70&&Math.abs(fx)<Math.abs(fy)*.6){Aim.touchLook(-lookStart.ax,-lookStart.ay);if(fy<0){key("Space",1);setTimeout(()=>key("Space",0),90)}else{set("ControlLeft",true);setTimeout(()=>set("ControlLeft",false),160)}}}if(e.type==="pointerup"&&flight()&&lookStart&&!lookStart.moved&&performance.now()-lookStart.t<350)CustomBattle.touchPlace(e.clientX,e.clientY);lid=null;lookStart=null};l.addEventListener("pointerup",lend);l.addEventListener("pointercancel",lend);l.addEventListener("lostpointercapture",lend);
// a button can also steer the view: fire buttons keep aiming while the thumb drags
const bind=(id,dn,up,steer)=>{const b=$(id);let pid=null,px=0,py=0;
resets.push(()=>{pid=null;b.classList.remove("on","lk")});
b.addEventListener("pointerdown",e=>{if(pid!==null)return;e.preventDefault();e.stopPropagation();goFull();try{b.setPointerCapture(e.pointerId)}catch(_){}pid=e.pointerId;px=e.clientX;py=e.clientY;b.classList.add("on");buzz(8);dn()});
if(steer)b.addEventListener("pointermove",e=>{if(e.pointerId!==pid)return;look(e.clientX-px,e.clientY-py);px=e.clientX;py=e.clientY});
const u=e=>{if(e.pointerId!==pid)return;pid=null;b.classList.remove("on");if(up)up()};b.addEventListener("pointerup",u);b.addEventListener("pointercancel",u);b.addEventListener("lostpointercapture",u)};
const fireDn=()=>rd.domElement.dispatchEvent(new MouseEvent("mousedown",{button:0,bubbles:true})),fireUp=()=>dispatchEvent(new MouseEvent("mouseup",{button:0}));
bind("tf",fireDn,fireUp,true);bind("tfl",fireDn,fireUp,true);
bind("tjp",()=>key("Space",1),()=>key("Space",0));
bind("trl",()=>{key("KeyR",1);key("KeyR",0)});
bind("tcr",()=>{if(flight()){set("ControlLeft",true);return}const v=!held.ControlLeft;set("ControlLeft",v);$("tcr").classList.toggle("lk",v)},()=>{if(flight())set("ControlLeft",false)});
bind("tsw",()=>{const kn=slot!==1,c=kn?"Digit2":"Digit1";key(c,1);key(c,0)});
bind("tad",()=>rd.domElement.dispatchEvent(new MouseEvent("mousedown",{button:2,bubbles:true})),()=>dispatchEvent(new MouseEvent("mouseup",{button:2})));
bind("tgr",()=>key("KeyG",1),()=>key("KeyG",0));
bind("tps",()=>pauseGame());
bind("tmp",()=>BigMap.toggle());
bind("tsc",()=>key("Tab",1),()=>key("Tab",0));
bind("tpk1",()=>{key("KeyT",1);key("KeyT",0)});bind("tpk2",()=>{key("KeyV",1);key("KeyV",0)});bind("tri",()=>{key("KeyI",1);key("KeyI",0)});
// emote picker lists the emotes in the current loadout
const ep=$("tep");
bind("tem",()=>{if(ep.classList.contains("open")){ep.classList.remove("open");return}
const e=eq().e;ep.innerHTML=e.map((id,i)=>{const it=id&&S.own[id]&&I(id);return it?`<button data-i="${i}">${esc(it.n)}</button>`:""}).join("")||'<button disabled>No emotes</button>';ep.classList.add("open")});
ep.addEventListener("pointerdown",e=>{const b=e.target.closest("button[data-i]");if(!b)return;e.preventDefault();e.stopPropagation();ep.classList.remove("open");key("Digit"+(3+ +b.dataset.i),1);key("Digit"+(3+ +b.dataset.i),0)});
// state that follows the game: mode specific buttons, knife label, portrait pause, and no stuck inputs when a menu opens
function resetTouch(){
 clearKeys();jend();lid=null;lookStart=null;for(const k in held)held[k]=false;resets.forEach(f=>f());ep.classList.remove("open");Aim.reset();
}
addEventListener("blur",resetTouch);addEventListener("pagehide",resetTouch);addEventListener("orientationchange",resetTouch);
document.addEventListener("visibilitychange",()=>{if(document.hidden){resetTouch();if(state==="play"&&!menuOpen&&!PT.on)try{pauseGame()}catch(e){}}}); // backgrounded or locked: pause (solo only)
const controlsActive=()=>document.body.classList.contains("playing")||(CustomBattle.active&&state==="play"&&!menuOpen);
new MutationObserver(()=>{if(!controlsActive())resetTouch()}).observe(document.body,{attributes:true,attributeFilter:["class"]});
let lastPlay=false,lastFlight=false;
setInterval(()=>{const playing=controlsActive();d.classList.toggle("mobile-flight",flight()&&state==="play"&&!menuOpen);
if(d.dataset.m!==mode)d.dataset.m=mode;d.classList.toggle("tpok",TP.ok());
const sw=$("tsw");const want=slot===1?"GUN":"KNIFE";if(sw.textContent!==want)sw.textContent=want;
if(!(slot===0))$("tad").style.opacity=.35;else $("tad").style.opacity="";
if(playing&&!lastPlay){ep.classList.remove("open");$("tcr").classList.remove("lk");set("ControlLeft",false)}
if(!playing&&lastPlay)resetTouch();
// reload by itself when the magazine runs dry
if(playing&&slot===0&&A.mag<=0&&A.rl<=0&&!(S.opt&&S.opt.autoRl===false)){key("KeyR",1);key("KeyR",0)}
const flying=flight();if(flying!==lastFlight){resetTouch();$("tjp").lastChild.textContent=flying?"UP":"JUMP";$("tcr").lastChild.textContent=flying?"DOWN":"CROUCH";lastFlight=flying}
lastPlay=playing;
},150);
document.addEventListener("contextmenu",e=>e.preventDefault());
})();
{const n=$("nm");
if(n){n.value=S.name||"Player";n.addEventListener("change",()=>{S.name=cleanName(n.value)||"Player";n.value=S.name;sv()})}
// hard-wire Back so it always works even if delegated clicks fail
const bb=$("btnBack");
if(bb){const go=e=>{e.preventDefault();e.stopPropagation();goLobby()};
bb.addEventListener("click",go);bb.addEventListener("pointerup",e=>{if(e.button===0)go(e)})}
// Esc from any page sheet
addEventListener("keydown",e=>{if(e.code==="Escape"&&view==="pg"){e.preventDefault();goLobby()}})}

// ---------- motion polish: numbers bump when they change, the health bar leaves a damage trail, buttons catch the light under the pointer ----------
{const RM=matchMedia("(prefers-reduced-motion:reduce)");
const bump=el=>{if(!el||RM.matches)return;el.classList.remove("bump");void el.offsetWidth;el.classList.add("bump")};
for(const id of["am","kcn","hpn","amx"]){const el=$(id);if(el)new MutationObserver(()=>bump(el)).observe(el,{childList:true,characterData:true,subtree:true})}
const hp=$("hp");
// the damage trail follows the health bar's --f (hudFrame writes it only when it changes); it is a fill moved with transform, like the bar
if(hp&&hp.parentNode){const tr=document.createElement("i");tr.id="hpt";hp.parentNode.insertBefore(tr,hp);let prev=1,tm=0;
new MutationObserver(()=>{const w=parseFloat(hp.style.getPropertyValue("--f"));if(!(w>=0))return;clearTimeout(tm);
if(w<prev){tr.style.transition="none";tr.style.setProperty("--g",prev);tm=setTimeout(()=>{tr.style.transition="transform .55s cubic-bezier(.22,1,.36,1)";tr.style.setProperty("--g",w)},260)}
else{tr.style.transition="none";tr.style.setProperty("--g",w)}
prev=w}).observe(hp,{attributes:true,attributeFilter:["style"]})}
document.addEventListener("pointermove",e=>{const b=e.target&&e.target.closest&&e.target.closest(".b");if(!b)return;const r=b.getBoundingClientRect();b.style.setProperty("--bx",(e.clientX-r.left)+"px");b.style.setProperty("--by",(e.clientY-r.top)+"px")},{passive:true})}


// ---------- auto cleaner: caps and prunes what builds up over a long session ----------
// Runs every 5 s, never logs. Bullets, particles, tracers, bullet marks and flares already use fixed pools, so this covers the lists that grow with play:
// ring effects (Cleaner.track), enemy shots (projs), dying monsters (dying), and tracked objects that finished without leaving their list.
// Over-cap items go oldest first. Geometry and materials are disposed only when the object made them (userData.own), so shared caches
// (bullet, spit and nova sprites, particle box, crack and mark pools) are never freed.
const Cleaner=(()=>{
const G={ring:[]},CAP={ring:()=>Tune.n("clean.rings",24,4,96),projs:()=>Tune.n("clean.projs",160,40,600),dying:()=>Tune.n("clean.dying",24,4,80)};
let timer=0,sweeps=0,pruned=0;
function track(group,o){(G[group]||(G[group]=[])).push(o)}
function own(o){o.traverse(c=>{if(c.geometry&&c.geometry.userData.own)c.geometry.dispose();for(const m of[].concat(c.material||[]))if(m&&m.userData.own)m.dispose()})}
function sweep(){
sweeps++;
for(const k in G){const L=G[k];for(let i=L.length-1;i>=0;i--)if(!L[i].parent)L.splice(i,1);
const cap=CAP[k]?CAP[k]():96;while(L.length>cap){const o=L.shift();if(o.parent)o.parent.remove(o);own(o);pruned++}}
const cp=CAP.projs();while(projs.length>cp){const o=projs.shift();if(o.m.parent)o.m.parent.remove(o.m);pruned++}
const cd=CAP.dying();while(dying.length>cd){const d=dying.shift();dropModel(d.g);pruned++}
}
window.Cleaner={stats:()=>Cleaner.stats()};
return{track,frame(dt){timer+=dt;if(timer<5)return;timer=0;sweep()},
stats(){return{sweeps,pruned,rings:G.ring.length,tracked:Object.values(G).reduce((a,L)=>a+L.length,0),projs:projs.length,dying:dying.length,
fxLive:Fx.alive(),gfxGroups:Gfx.n,bullets:Bul.n,sc:sc.children.length,geometries:rd.info.memory.geometries,textures:rd.info.memory.textures,programs:rd.info.programs?rd.info.programs.length:0}}}})();
