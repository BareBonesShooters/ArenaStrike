"use strict";
// Shared map-effect helpers (MapFx): tier and reduced-motion gating, an own random stream, one instanced liquid shader and one vertex-shader weather helper.
// Levels reach it as c.fx. Looks only: never calls the world's rng() (it drives collision and spawns) and never touches the collision list.
// Low and Potato get nothing here that costs GPU time (liquid and weather return null); reduced motion freezes the animation, the frame stays visible.
// Everything animated runs in the vertex shader from the shared time uniform: no per-frame CPU rewrite of any buffer.
// Effects live in WORLD.group, so disposeWorld removes and disposes them; MapFx.clear() only forgets their names.
const MapFx=(()=>{
const U={motion:{value:1},jit:{value:1}}; // jit: 1, or 0 under reduced motion (Corrupt vertex jitter)
const RES={value:900}; // drawing-buffer height in pixels (point sizes), refreshed from frame()
const MAX_POINTS=[16000,12000,8000,0,0]; // per layer, by S.gfx; lower by measurement on the mid profile
const live=[];
let hush=false; // MapFx.quiet: the lobby backdrop builds a world with no signature effects and no lightning (liquid is the floor of Forge and Swamp, it stays)
let calls=0;
const gfx=()=>S.gfx|0;
function reduced(){
if(typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches)return true;
return typeof document!=="undefined"&&!!document.body&&document.body.classList.contains("reduce-motion")}
const animated=()=>!reduced()&&gfx()<3;
const tierOk=m=>gfx()<=m;
const points=n=>Math.min(n,MAX_POINTS[gfx()]||0);
const rng=(seed,salt)=>mkRng(((seed^salt)>>>0)||1);
function reg(name,obj){
if(obj){obj.name="fx:"+name;obj.userData=obj.userData||{};obj.userData.fx=true;obj.raycast=()=>{}}
live.push(name)}
const active=()=>live.slice();
const closers=[]; // effects that changed the shared lights give them back here
const quiet=on=>{hush=!!on};
function clear(){while(closers.length)try{closers.pop()()}catch(e){}live.length=0;calls=0}
function frame(dt,t){
if(calls++%30===0){U.motion.value=animated()?1:0;U.jit.value=reduced()?0:1;if(typeof rd!=="undefined"&&rd&&rd.domElement)RES.value=rd.domElement.height||RES.value}}
function weatherData(n,seed,box){
const r=rng(seed,0x3c6ef372),pos=new Float32Array(n*3),sd=new Float32Array(n);
const dx=box.x1-box.x0,dy=box.y1-box.y0,dz=box.z1-box.z0;
for(let i=0;i<n;i++){pos[i*3]=box.x0+r()*dx;pos[i*3+1]=box.y0+r()*dy;pos[i*3+2]=box.z0+r()*dz;sd[i]=r()}
return{pos,seed:sd}}
const lum=h=>{const r=(h>>16&255)/255,g=(h>>8&255)/255,b=(h&255)/255;return .3*r+.59*g+.11*b};
// weather: Points (dust, motes, embers, snow) or LineSegments (rain streaks). o={name,n,box,vy,sway,size,col,alpha,pulse,streak,seed,fadeNear=4}
// o.core (.05 to .4, default .12) is the radius of the full-strength middle of a round particle (snow uses a bigger one so flakes read against white).
// position is the start point inside the box; the vertex shader wraps y through the box height (vy m/s, negative falls), sways x and z, pulses alpha.
// Every particle fades out between 1.5 m and fadeNear metres from the camera so nothing covers the crosshair; alpha is capped at .55.
function weather(grp,o){
if(hush)return null;
const n=points(o.n|0);if(n<=0)return null;
const box=o.box,d=weatherData(n,o.seed||1,box),streak=o.streak>0,H2=Math.max(.01,box.y1-box.y0);
let pos=d.pos,sd=d.seed,end=null;
if(streak){ // two vertices per drop: the same start point, end 0 then 1 (the second is lifted by uStreak in the shader)
pos=new Float32Array(n*6);sd=new Float32Array(n*2);end=new Float32Array(n*2);
for(let i=0;i<n;i++)for(let k=0;k<2;k++){const j=i*2+k;pos[j*3]=d.pos[i*3];pos[j*3+1]=d.pos[i*3+1];pos[j*3+2]=d.pos[i*3+2];sd[j]=d.seed[i];end[j]=k}}
const geo=new T.BufferGeometry();
geo.setAttribute("position",new T.BufferAttribute(pos,3));geo.setAttribute("aSeed",new T.BufferAttribute(sd,1));
if(end)geo.setAttribute("end",new T.BufferAttribute(end,1));
const col=o.col==null?0xffffff:o.col,add=o.additive!=null?!!o.additive:lum(col)>.45;
const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{}]);
Object.assign(uniforms,{uTime:Sky.u.time,uMotion:U.motion,uRes:RES,uVy:{value:o.vy||0},uSway:{value:o.sway||0},uSize:{value:o.size||.1},uStreak:{value:streak?o.streak:0},
uPulse:{value:o.pulse||0},uCore:{value:Math.max(.05,Math.min(.4,o.core==null?.12:o.core))},uFade:{value:Math.max(4,o.fadeNear==null?4:o.fadeNear)},uAlpha:{value:Math.min(.55,o.alpha==null?.4:o.alpha)},uCol:{value:new T.Color(col)},uY:{value:[box.y0,H2]}});
const vs=`uniform float uTime,uMotion,uRes,uVy,uSway,uSize,uStreak,uPulse,uFade;uniform vec2 uY;attribute float aSeed;${streak?"attribute float end;":""}varying float vA;
#include <fog_pars_vertex>
void main(){
float t=uTime*uMotion,k=aSeed*6.2832;vec3 p=position;
p.y=uY.x+mod(p.y-uY.x+t*uVy,uY.y);
p.x+=sin(t*1.3+k)*uSway;p.z+=cos(t*.9+k*1.7)*uSway;
${streak?"p.y+=end*uStreak;":""}
vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
${streak?"":"gl_PointSize=clamp(uSize*uRes*.5*projectionMatrix[1][1]/max(-mvPosition.z,.1),1.,48.);"}
vA=smoothstep(1.5,uFade,length(mvPosition.xyz))*(uPulse>0.?.55+.45*sin(t*uPulse+k*3.):1.);
#include <fog_vertex>
}`;
const fs=`uniform vec3 uCol;uniform float uAlpha,uCore;varying float vA;
#include <fog_pars_fragment>
void main(){
float a=${streak?"1.":"1.-smoothstep(uCore,.5,length(gl_PointCoord-.5))"};a*=uAlpha*vA;
#ifdef USE_FOG
#ifdef FOG_EXP2
a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#else
a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
#endif
#endif
if(a<.004)discard;
gl_FragColor=vec4(uCol,a);
#include <colorspace_fragment>
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,fog:true,blending:add?T.AdditiveBlending:T.NormalBlending});
const m=streak?new T.LineSegments(geo,mat):new T.Points(geo,mat);
m.frustumCulled=false;reg(o.name||"weather",m);grp.add(m);return m}
// the world's fog (the FOGF chunk of js/03-world.js, minus cloud shadows and lamp glow) for the liquid's own shader: the blend is done in a gamma-2 space on the render-target path,
// the haze takes on the sun's glare and the ground mist thickens it, so a pool far away has the same haze as the ground around it. Applied after the colour-space step, like three's own fog.
const WFOG={
uniforms:()=>{const SU=typeof Sky!=="undefined"&&Sky.u||{},M=typeof MISTU!=="undefined"?MISTU:{};return{sunD:SU.sunDir||{value:null},sunC:SU.sunCol||{value:null},fogT:SU.time||{value:0},mistT:M.mistT||{value:null},mistP:M.mistP||{value:null},mistH:M.mistH||{value:3},camP:M.camP||{value:null}}},
pars:"uniform vec3 sunD,sunC,mistT,mistP,camP;uniform float fogT,mistH;",
apply:`#ifdef USE_FOG
#ifdef FOG_EXP2
float fogFactor=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#else
float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
#endif
bool fogLin=linearToOutputTexel(vec4(.25)).r<.3;
vec3 fc=gl_FragColor.rgb;if(fogLin)fc=sqrt(max(fc,0.));
vec3 vd=normalize(vWP-camP);float sA=pow(max(dot(vd,normalize(sunD)),0.),5.);
vec3 fogC=mix(fogColor,min(fogColor*.5+sunC*.7,vec3(1.)),sA*fogFactor*.75);if(fogLin)fogC=sqrt(fogC);
fc=mix(fc,fogC,fogFactor);
float hm=1.-smoothstep(0.,mistH,vWP.y);
float bank=1.+mistP.y*sin(vWP.x*.11+fogT*.21)*sin(vWP.z*.083-fogT*.16);
float ml=vd.y<-.001?min(vFogDepth,max(mistH-vWP.y,0.)/-vd.y):vFogDepth;
float mk=clamp(hm*hm*mistP.x*bank*smoothstep(2.,24.,ml),0.,.5);
fc=mix(fc,min(fogC*mistT,vec3(1.)),mk);
if(fogLin)fc*=fc;
gl_FragColor.rgb=fc;
#endif`};
// liquid: ONE InstancedMesh (one draw call; o.core/o.coreK add a hot middle, same call) of a 24x24 grid (o.seg lowers it, 4 to 24: a level with many patches trades vertices for triangle budget), one instance per patch {x,z,w,d,ry}; Medium and up only.
// The vertex shader lifts a slow wave (amp, flat at the rim); the fragment mixes deep to shallow, rings the rim with foam and fades the edge. No depth texture, no extra pass.
// o.sheen (0..1, default 0) adds a wet surface: at grazing angles it mirrors the sky's gradient, and small ripples catch a glint of the sun.
function liquid(grp,patches,o){
if(!tierOk(2)||!patches||!patches.length)return null;
const sg=Math.max(4,Math.min(24,o.seg|0||24)),geo=new T.PlaneGeometry(1,1,sg,sg);geo.rotateX(-Math.PI/2);
const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{}]),sheen=Math.max(0,Math.min(1,+o.sheen||0));
if(sheen)Object.assign(uniforms,{uSheen:{value:sheen},uSkyH:Sky.u.cH,uSkyM:Sky.u.cM});
Object.assign(uniforms,{uTime:Sky.u.time,uMotion:U.motion,uDeep:{value:new T.Color(o.deep)},uShallow:{value:new T.Color(o.shallow)},uFoam:{value:new T.Color(o.foam)},
uAmp:{value:o.amp==null?.05:o.amp},uSpeed:{value:o.speed==null?1:o.speed},uSeed:{value:(o.seed||0)%97},uAlpha:{value:o.alpha==null?.92:o.alpha},uCore:{value:new T.Color(o.core==null?o.shallow:o.core)},uCoreK:{value:o.core==null?0:Math.min(1,o.coreK==null?.9:o.coreK)}},WFOG.uniforms());
const vs=`uniform float uTime,uMotion,uAmp,uSpeed,uSeed;varying vec2 vUv;varying float vW;varying vec3 vWP;
#include <fog_pars_vertex>
void main(){
vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);
float tt=uTime*uMotion*uSpeed+uSeed;
float h=(sin(wp.x*.8+tt*1.3)+sin(wp.z*1.1-tt*.9)+sin((wp.x+wp.z)*.5+tt*.6))*.3333;
vUv=position.xz*2.;
wp.y+=uAmp*h*(1.-smoothstep(.7,1.,length(vUv)));
vW=h*.5+.5;vWP=wp.xyz;
vec4 mvPosition=viewMatrix*wp;gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const fs=`uniform vec3 uDeep,uShallow,uFoam,uCore;uniform float uTime,uMotion,uSpeed,uSeed,uAlpha,uCoreK;varying vec2 vUv;varying float vW;varying vec3 vWP;
${WFOG.pars}${sheen?"uniform float uSheen;uniform vec3 uSkyH,uSkyM;":""}
#include <fog_pars_fragment>
void main(){
float r=length(vUv);if(r>1.)discard;
float tt=uTime*uMotion*uSpeed+uSeed;
float ring=.82+.035*sin(atan(vUv.y,vUv.x)*6.+tt*1.2)+.02*sin(atan(vUv.y,vUv.x)*11.-tt*.8);
float foam=exp(-pow((r-ring)/.07,2.))*(.55+.45*vW);
vec3 c=mix(uDeep,uShallow,clamp(vW*.55+smoothstep(.2,.95,r)*.45,0.,1.));
c+=uShallow*smoothstep(.86,1.,vW)*.12;
c=mix(c,uCore*(.88+.24*vW),(1.-smoothstep(.5,.78,r))*uCoreK); // optional hot core (lava): a brighter middle that pulses with the wave
c=mix(c,uFoam,foam*.85);${sheen?`
vec3 V=normalize(cameraPosition-vWP);vec2 q=vWP.xz;
vec3 N=normalize(vec3(.05*cos(q.x*2.3+q.y*1.1+tt*1.7)+.03*cos(q.x*5.1-q.y*3.7-tt*2.3),1.,.05*cos(q.y*2.7-q.x*.9-tt*1.4)+.03*cos(q.y*4.3+q.x*4.9+tt*2.1)));
vec3 R=reflect(-V,N);
c=mix(c,mix(uSkyH,uSkyM,smoothstep(0.,.32,R.y)),min(pow(1.-clamp(dot(N,V),0.,1.),4.)*1.2,.75)*uSheen);
c+=sunC*pow(max(dot(R,normalize(sunD)),0.),90.)*uSheen*1.2;`:""}
float a=uAlpha*(1.-smoothstep(.9,1.,r));
gl_FragColor=vec4(c,a);
#include <colorspace_fragment>
${WFOG.apply}
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,fog:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
const n=patches.length,m=new T.InstancedMesh(geo,mat,n),a=m.instanceMatrix.array,y=o.y==null?.06:o.y;
for(let i=0;i<n;i++){const p=patches[i],c=Math.cos(p.ry||0),s=Math.sin(p.ry||0),b=i*16;
a[b]=c*p.w;a[b+1]=0;a[b+2]=-s*p.w;a[b+3]=0;a[b+4]=0;a[b+5]=1;a[b+6]=0;a[b+7]=0;a[b+8]=s*p.d;a[b+9]=0;a[b+10]=c*p.d;a[b+11]=0;a[b+12]=p.x;a[b+13]=y;a[b+14]=p.z;a[b+15]=1}
if(m.instanceMatrix)m.instanceMatrix.needsUpdate=true;
m.frustumCulled=false;reg(o.name||"liquid",m);grp.add(m);
if(sheen)m.onBeforeRender=()=>{uniforms.uSheen.value=tierOk(2)?sheen:0}; // no wet sheen after a drop to Low mid-match
return m}
// streaks: wind-blown sand (or any ground haze) as ONE InstancedMesh of thin standing sheets, one instance per sheet; Medium and up.
// o={name,count,len,y0,y1,col,alpha,speed,dir,seed,box}: each sheet is len metres long (varied), lies along the wind direction dir, and fills part of y0..y1 (top at most 0.9 m, below head height).
// The streak pattern scrolls along each sheet in the fragment shader (Sky.u.time*speed*uMotion), so nothing is rewritten on the CPU. Alpha is capped at .4 and every sheet fades out within 4 m of the camera.
const HASH=`float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y);}`;
function streaks(grp,o){
if(hush)return null;
if(!tierOk(2)||!o)return null;
const n=Math.max(1,o.count|0),r=rng(o.seed||1,0x1b873593),len=o.len||7,box=o.box||27;
const y0=Math.max(0,o.y0==null?.15:o.y0),top=Math.min(.9,o.y1==null?.8:o.y1),span=Math.max(.05,top-y0);
const geo=new T.PlaneGeometry(1,1,1,1);geo.translate(0,.5,0);
const sd=new Float32Array(n);geo.setAttribute("aSeed",new T.InstancedBufferAttribute(sd,1));
const col=o.col==null?0xffffff:o.col;
const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{}]);
Object.assign(uniforms,{uTime:Sky.u.time,uMotion:U.motion,uSpeed:{value:o.speed==null?2:o.speed},uTop:{value:top},uLen:{value:len},uAlpha:{value:Math.min(.4,o.alpha==null?.3:o.alpha)},uCol:{value:new T.Color(col)}});
const vs=`attribute float aSeed;varying vec2 vUv;varying float vS,vWy,vDist,vF;
#include <fog_pars_vertex>
void main(){
vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);
vUv=vec2(position.x+.5,position.y);vS=aSeed;vWy=wp.y;
vF=abs(dot(normalize((modelMatrix*instanceMatrix*vec4(0.,0.,1.,0.)).xyz),normalize(cameraPosition-wp.xyz))); // 0 when a sheet is seen edge-on
vec4 mvPosition=viewMatrix*wp;vDist=length(mvPosition.xyz);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const fs=`uniform vec3 uCol;uniform float uTime,uMotion,uSpeed,uTop,uLen,uAlpha;varying vec2 vUv;varying float vS,vWy,vDist,vF;
${HASH}
#include <fog_pars_fragment>
void main(){
float x=vUv.x*uLen*.9+vS*61.-uTime*uMotion*uSpeed;
float s=vn(vec2(x*.55,vUv.y*4.+vS*40.))*.62+vn(vec2(x*1.6+9.,vUv.y*9.+vS*17.))*.38;
s=mix(.55,1.,smoothstep(.25,.65,s));
float a=s*smoothstep(0.,.2,vUv.x)*(1.-smoothstep(.8,1.,vUv.x))*smoothstep(0.,.1,vUv.y)*(1.-smoothstep(.7,1.,vUv.y))*(1.-smoothstep(uTop*.85,uTop,vWy));
a*=uAlpha*smoothstep(1.5,4.,vDist)*smoothstep(.04,.28,vF);
#ifdef USE_FOG
#ifdef FOG_EXP2
a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#else
a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
#endif
#endif
if(a<.004)discard;
gl_FragColor=vec4(uCol,a);
#include <colorspace_fragment>
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,fog:true,side:T.DoubleSide});
const m=new T.InstancedMesh(geo,mat,n),a=m.instanceMatrix.array,dir=o.dir||0;
for(let i=0;i<n;i++){const L=len*(.9+.8*r()),h=span*(.7+.3*r()),ry=dir+(r()-.5)*.3,c=Math.cos(ry),s2=Math.sin(ry),b=i*16;
const x=(r()*2-1)*box,z=(r()*2-1)*box,y=y0+r()*(span-h);sd[i]=r();
a[b]=c*L;a[b+1]=0;a[b+2]=-s2*L;a[b+3]=0;a[b+4]=0;a[b+5]=h;a[b+6]=0;a[b+7]=0;a[b+8]=s2;a[b+9]=0;a[b+10]=c;a[b+11]=0;a[b+12]=x;a[b+13]=y;a[b+14]=z;a[b+15]=1}
if(m.instanceMatrix)m.instanceMatrix.needsUpdate=true;
m.frustumCulled=false;reg(o.name||"streaks",m);grp.add(m);return m}
// band: a mirage shimmer, ONE open cylinder of radius r around the arena (High and up). A vertex sine wobbles the top edge, the fragment scrolls soft light bands round the horizon.
// o={name,r,y0,y1,col,alpha,amp,speed}; alpha is capped at .14. It sits past the fog, so it ignores fog (the fog would erase it) and fades to nothing at the top and bottom edges.
function band(grp,o){
if(hush)return null;
if(!tierOk(1)||!o)return null;
const rad=o.r||230,y0=o.y0==null?0:o.y0,y1=o.y1==null?5:o.y1,h=Math.max(.5,y1-y0);
const geo=new T.CylinderGeometry(rad,rad,h,96,6,true);geo.translate(0,y0+h/2,0);
const uniforms={uTime:Sky.u.time,uMotion:U.motion,uAmp:{value:o.amp==null?.25:o.amp},uSpeed:{value:o.speed==null?1:o.speed},uY:{value:[y0,h]},uAlpha:{value:Math.min(.14,o.alpha==null?.1:o.alpha)},uCol:{value:new T.Color(o.col==null?0xfff2dc:o.col)}};
const vs=`uniform float uTime,uMotion,uAmp,uSpeed;uniform vec2 uY;varying vec2 vUv;
void main(){
float t=uTime*uMotion*uSpeed,ang=atan(position.z,position.x);vUv=vec2(ang,(position.y-uY.x)/uY.y);
vec3 p=position;p.y+=uAmp*vUv.y*(sin(ang*47.+t*1.9)+.6*sin(ang*113.-t*2.7));
gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const fs=`uniform vec3 uCol;uniform float uTime,uMotion,uSpeed,uAlpha;varying vec2 vUv;
void main(){
float t=uTime*uMotion*uSpeed,v=vUv.y;
float prof=smoothstep(0.,.18,v)*(1.-smoothstep(.35,1.,v));
float w=.55+.3*sin(vUv.x*61.+t*2.2+sin(vUv.x*7.)*2.)+.15*sin(vUv.x*173.-t*3.1+v*9.);
float a=uAlpha*prof*clamp(w,0.,1.);
if(a<.003)discard;
gl_FragColor=vec4(uCol,a);
#include <colorspace_fragment>
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,fog:false,side:T.DoubleSide,blending:T.AdditiveBlending});
const m=new T.Mesh(geo,mat);m.frustumCulled=false;reg(o.name||"band",m);grp.add(m);return m}
// bubbles: ONE InstancedMesh of small spheres rising out of each liquid patch (Medium and up). o={name,count (per patch),seed,col,size,rise}.
// Position is a function of Sky.u.time in the vertex shader: every bubble loops up .rise metres (never above head height), swells, then fades before it pops.
// Each instance carries (angle, distance from the patch centre, phase, speed) in aS and its size in aSz; the instance matrix only holds the patch centre. Fades out within 4 m of the camera.
function bubbles(grp,patches,o){
if(hush)return null;
if(!tierOk(2)||!patches||!patches.length||!o)return null;
const per=o.count>0?o.count|0:5,n=patches.length*per,r=rng(o.seed||1,0x2545f491),rise=Math.min(1.2,o.rise||.8),size=o.size||.1;
const geo=new T.SphereGeometry(1,6,4),aS=new Float32Array(n*4),aSz=new Float32Array(n);
geo.setAttribute("aS",new T.InstancedBufferAttribute(aS,4));geo.setAttribute("aSz",new T.InstancedBufferAttribute(aSz,1));
const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{}]);
Object.assign(uniforms,{uTime:Sky.u.time,uMotion:U.motion,uRise:{value:rise},uAlpha:{value:Math.min(.55,o.alpha==null?.5:o.alpha)},uCol:{value:new T.Color(o.col==null?0xd8ff9a:o.col)}});
const vs=`attribute vec4 aS;attribute float aSz;uniform float uTime,uMotion,uRise;varying float vA,vRim;
#include <fog_pars_vertex>
void main(){
float u=fract(uTime*uMotion*aS.w+aS.z);
vec3 c=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
c.xz+=vec2(cos(aS.x),sin(aS.x))*aS.y+vec2(sin(u*9.+aS.x*3.),cos(u*7.+aS.x*5.))*.04;
c.y+=u*uRise;
float grow=smoothstep(0.,.2,u)*(1.-smoothstep(.88,1.,u));
vec3 wp=c+position*aSz*grow;
vec4 mvPosition=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mvPosition;
vec3 nv=normalize((viewMatrix*vec4(position,0.)).xyz);vRim=pow(1.-abs(dot(nv,normalize(-mvPosition.xyz))),1.6);
vA=smoothstep(1.5,4.,length(mvPosition.xyz))*(1.-smoothstep(.75,1.,u));
#include <fog_vertex>
}`;
const fs=`uniform vec3 uCol;uniform float uAlpha;varying float vA,vRim;
#include <fog_pars_fragment>
void main(){
float a=(.18+.82*vRim)*uAlpha*vA;
#ifdef USE_FOG
#ifdef FOG_EXP2
a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#else
a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
#endif
#endif
if(a<.004)discard;
gl_FragColor=vec4(uCol*(.55+.6*vRim),a);
#include <colorspace_fragment>
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,fog:true});
const m=new T.InstancedMesh(geo,mat,n),a=m.instanceMatrix.array,y=o.y==null?.1:o.y;
for(let i=0;i<n;i++){const p=patches[Math.floor(i/per)],R=Math.min(p.w,p.d)/2,b=i*16;
a[b]=1;a[b+5]=1;a[b+10]=1;a[b+12]=p.x;a[b+13]=y;a[b+14]=p.z;a[b+15]=1;
aS[i*4]=r()*6.2832;aS[i*4+1]=Math.sqrt(r())*R*.8;aS[i*4+2]=r();aS[i*4+3]=.22+r()*.3;aSz[i]=size*(.55+.9*r())}
if(m.instanceMatrix)m.instanceMatrix.needsUpdate=true;
m.frustumCulled=false;reg(o.name||"bubbles",m);grp.add(m);return m}
// footprints: a fixed pool of small dark prints on the snow (High and up). The pool never grows: the newest print takes the oldest slot.
// frame(dt,t) reads the global player P: one print every o.gap metres walked (alternating feet), none while standing still, none after a teleport,
// none within 1 m of the camera. Older prints shrink a little (instance scale), but only at the moment of a stamp, so nothing is rewritten per frame otherwise.
function footprints(grp,o){
if(hush)return null;
if(!tierOk(1))return null;
o=o||{};const max=Math.max(4,o.max|0||32),gap=o.gap||1.1;
const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{}]);
Object.assign(uniforms,{uAlpha:{value:Math.min(.55,o.alpha==null?.5:o.alpha)},uCol:{value:new T.Color(o.col==null?0x3e5876:o.col)}});
const vs=`varying vec2 vUv;varying float vD;
#include <fog_pars_vertex>
void main(){
vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);
vUv=position.xz;
vec4 mvPosition=viewMatrix*wp;vD=length(mvPosition.xyz);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const fs=`uniform vec3 uCol;uniform float uAlpha;varying vec2 vUv;varying float vD;
#include <fog_pars_fragment>
float ell(vec2 p,vec2 c,vec2 r){vec2 q=(p-c)/r;return 1.-smoothstep(.72,1.,length(q));}
void main(){
vec2 p=vec2(vUv.x*2.,vUv.y*2.);
float a=max(ell(p,vec2(0.,.42),vec2(.78,.5)),ell(p,vec2(.04,-.56),vec2(.55,.38)));
a*=uAlpha*smoothstep(1.2,3.,vD);
#ifdef USE_FOG
a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
#endif
if(a<.004)discard;
gl_FragColor=vec4(uCol,a);
#include <colorspace_fragment>
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,fog:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const m=new T.InstancedMesh(geo,mat,max),arr=m.instanceMatrix.array;
const slot=[]; // newest first: {x,y,z,ry,side}
let head=0,lx=null,lz=null,side=1,hx=0,hz=1;
const W=.26,L=.44;
function write(){for(let k=0;k<max;k++){const b=((head-1-k)%max+max)%max*16,s=slot[k];
if(!s){for(let q=0;q<16;q++)arr[b+q]=0;arr[b+15]=1;continue}
const f=1-.55*k/(max-1),c=Math.cos(s.ry),sn=Math.sin(s.ry);
arr[b]=c*W*f;arr[b+1]=0;arr[b+2]=-sn*W*f;arr[b+3]=0;arr[b+4]=0;arr[b+5]=1;arr[b+6]=0;arr[b+7]=0;arr[b+8]=sn*L*f;arr[b+9]=0;arr[b+10]=c*L*f;arr[b+11]=0;arr[b+12]=s.x;arr[b+13]=s.y;arr[b+14]=s.z;arr[b+15]=1}
m.instanceMatrix.needsUpdate=true}
for(let i=0;i<max;i++){const b=i*16;arr[b+15]=1}
function frame(dt,t){
if(typeof P==="undefined"||!P)return;
const px=P.x,pz=P.z;
if(lx===null){lx=px;lz=pz;return}
const dx=px-lx,dz=pz-lz,d=Math.hypot(dx,dz);
if(d<gap)return;
if(d>8){lx=px;lz=pz;return} // a respawn or teleport: start again from here
hx=dx/d;hz=dz/d;lx=px;lz=pz;
let y=(P.y||0);
if(typeof floorAt==="function"){const fl=floorAt(px,pz,y+.5);if(typeof fl==="number"&&isFinite(fl)){if(y-fl>.4)return;y=fl}} // airborne: no print
y+=.09;side=-side;
const x=px-hz*side*.14,z=pz+hx*side*.14; // each foot a little off the line of travel
if(typeof cam!=="undefined"&&cam&&cam.position){const cp=cam.position;if(Math.hypot(cp.x-x,cp.y-y,cp.z-z)<1)return}
slot.unshift({x,y,z,ry:Math.atan2(hx,hz)});if(slot.length>max)slot.length=max;
head=(head+1)%max;write()}
m.frustumCulled=false;reg(o.name||"footprints",m);grp.add(m);
return{mesh:m,frame}}
// vine sway: the same formula as Terrain.grass in js/03b-terrain.js (kept there untouched), here with a motion switch so it freezes under reduced motion
const SWAY=amp=>`vec2 ip=instanceMatrix[3].xz;float wt=windT*uMotion;
float wp=wt*1.8+ip.x*.23+ip.y*.19;vec3 wd=vec3(sin(wp)+.35*sin(wp*2.3+ip.y),0.,.55*cos(wp*1.4));transformed+=gh*gh*${amp}*(wd*mat3(instanceMatrix));`;
// vines: ONE InstancedMesh of single-triangle blades hanging down from each anchor {x,y,z,len?} (Medium and up).
// Lit and fogged like the world (Lambert plus the world fog chunk); sways like the grass. o={name,len:2.4,col,amp}
function vines(grp,anchors,o){
if(hush)return null;
if(!tierOk(2)||!anchors||!anchors.length)return null;
o=o||{};const n=anchors.length,r=rng(o.seed||1,0x6d2b79f5),len=o.len||2.4,amp=(o.amp==null?.13:o.amp).toFixed(3);
const geo=new T.BufferGeometry();
geo.setAttribute("position",new T.BufferAttribute(new Float32Array([-.03,0,0,.03,0,0,0,-1,0]),3));
geo.setAttribute("normal",new T.BufferAttribute(new Float32Array([0,0,1,0,0,1,0,0,1]),3));
geo.setAttribute("gh",new T.BufferAttribute(new Float32Array([0,0,1]),1));
const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:false});
mat.onBeforeCompile=sh=>{sh.uniforms.windT=Sky.u.time;sh.uniforms.uMotion=U.motion;
sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nattribute float gh;uniform float windT,uMotion;").replace("#include <begin_vertex>","#include <begin_vertex>\n"+SWAY(amp));
sh.fragmentShader=sh.fragmentShader.replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\nnormal=normalize(vNormal);")};
if(typeof fogFx==="function"&&typeof LOD!=="undefined"&&LOD.cloud>0)fogFx(mat,"vn"+amp);else mat.customProgramCacheKey=()=>"vn"+amp;
if(typeof Post!=="undefined")Post.backlight(mat,.9);
const m=new T.InstancedMesh(geo,mat,n),a=m.instanceMatrix.array,cl=new Float32Array(n*3),base=new T.Color(o.col==null?0x3f8a2c:o.col);
for(let i=0;i<n;i++){const q=anchors[i],L=q.len||len,ry=r()*6.2832,c=Math.cos(ry),s=Math.sin(ry),b=i*16,k=.82+.36*r();
a[b]=c*L;a[b+1]=0;a[b+2]=-s*L;a[b+3]=0;a[b+4]=0;a[b+5]=L;a[b+6]=0;a[b+7]=0;a[b+8]=s*L;a[b+9]=0;a[b+10]=c*L;a[b+11]=0;a[b+12]=q.x;a[b+13]=q.y;a[b+14]=q.z;a[b+15]=1;
cl[i*3]=base.r*k;cl[i*3+1]=base.g*k;cl[i*3+2]=base.b*k}
m.instanceColor=new T.InstancedBufferAttribute(cl,3);
if(m.instanceMatrix)m.instanceMatrix.needsUpdate=true;
m.frustumCulled=false;reg(o.name||"vines",m);grp.add(m);return m}
// shafts: additive crossed planes with a soft vertical-gradient texture (the idea of Atmos in js/03-world.js, for levels), High and up.
// o={name,count:8,col,opacity:.28,dir:[x,y,z] (towards the light, from the ground),seed,r0,r1,len}. Each shaft stands on the ground between r0 and r1 metres from the centre and leans along dir;
// it fades out within 7 m of the camera. The texture is built once and shared by every shaft mesh.
let shaftTex=null;
function shaftTexture(){
if(!shaftTex){const c=document.createElement("canvas");c.width=64;c.height=256;const x=c.getContext("2d");
const v=x.createLinearGradient(0,0,0,256);v.addColorStop(0,"rgba(255,255,255,0)");v.addColorStop(.25,"rgba(255,255,255,.9)");v.addColorStop(.7,"rgba(255,255,255,.6)");v.addColorStop(1,"rgba(255,255,255,0)");x.fillStyle=v;x.fillRect(0,0,64,256);
x.globalCompositeOperation="destination-in";const h=x.createLinearGradient(0,0,64,0);h.addColorStop(0,"rgba(0,0,0,0)");h.addColorStop(.5,"rgba(0,0,0,1)");h.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=h;x.fillRect(0,0,64,256);
shaftTex=new T.CanvasTexture(c)}
return shaftTex}
function shafts(grp,o){
if(hush)return null;
if(!tierOk(1))return null;
o=o||{};const N=o.count>0?o.count|0:8,r=rng(o.seed||1,0x3c6ef372),r0=o.r0==null?6:o.r0,r1=o.r1==null?20:o.r1;
let dx=.4,dy=.7,dz=.3;if(o.dir){dx=o.dir[0];dy=Math.max(.25,o.dir[1]);dz=o.dir[2]}
const dl=Math.hypot(dx,dy,dz)||1;dx/=dl;dy/=dl;dz/=dl;
// two unit vectors perpendicular to the shaft axis (dx,dy,dz)
let vx=dy*0-dz*1,vy=dz*0-dx*0,vz=dx*1-dy*0;{const l=Math.hypot(vx,vy,vz)||1;vx/=l;vy/=l;vz/=l}
const wx=dy*vz-dz*vy,wy=dz*vx-dx*vz,wz=dx*vy-dy*vx;
const geo=new T.PlaneGeometry(1,1,1,1);geo.translate(0,.5,0);
const sd=new Float32Array(N*2);geo.setAttribute("aSeed",new T.InstancedBufferAttribute(sd,1));
const uniforms={uMap:{value:shaftTexture()},uTime:Sky.u.time,uMotion:U.motion,uCol:{value:new T.Color(o.col==null?0xfff2d0:o.col)},uOpacity:{value:Math.min(.55,o.opacity==null?.28:o.opacity)}};
const vs=`attribute float aSeed;varying vec2 vUv;varying float vS,vD;
void main(){
vUv=uv;vS=aSeed;
vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vD=length(mv.xyz);gl_Position=projectionMatrix*mv;
}`;
const fs=`uniform sampler2D uMap;uniform vec3 uCol;uniform float uTime,uMotion,uOpacity;varying vec2 vUv;varying float vS,vD;
void main(){
float a=texture2D(uMap,vUv).a*uOpacity*(.82+.18*sin(uTime*uMotion*.5+vS*6.2832))*smoothstep(2.,7.,vD);
if(a<.003)discard;
gl_FragColor=vec4(uCol*a,a);
#include <colorspace_fragment>
}`;
const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false});
const m=new T.InstancedMesh(geo,mat,N*2),a=m.instanceMatrix.array;
for(let i=0;i<N;i++){const ang=i/N*6.2832+r()*.7,d=r0+(r1-r0)*r(),len=o.len||(14+r()*9),w=3.4+r()*3.6,bx=Math.cos(ang)*d,bz=Math.sin(ang)*d;
sd[i*2]=sd[i*2+1]=r();
for(let k=0;k<2;k++){const b=(i*2+k)*16,ux=k?wx:vx,uy=k?wy:vy,uz=k?wz:vz;
a[b]=ux*w;a[b+1]=uy*w;a[b+2]=uz*w;a[b+3]=0;a[b+4]=dx*len;a[b+5]=dy*len;a[b+6]=dz*len;a[b+7]=0;
a[b+8]=(k?-vx:wx)*1;a[b+9]=(k?-vy:wy)*1;a[b+10]=(k?-vz:wz)*1;a[b+11]=0;a[b+12]=bx;a[b+13]=0;a[b+14]=bz;a[b+15]=1}}
if(m.instanceMatrix)m.instanceMatrix.needsUpdate=true;
m.frustumCulled=false;reg(o.name||"shafts",m);grp.add(m);return m}
// lightning: pure plan of strike start times (seconds) over span; consecutive strikes are at least gap[0] (and never under 6) seconds apart,
// so with 2 pulses .14 s apart there are never 3 pulses inside one second. A longer span extends the same plan.
function lightningPlan(seed,span,o){
o=o||{};const g=o.gap||[6,16],lo=Math.max(6,g[0]),hi=Math.max(lo,g[1]),r=rng(seed|0,0x7a31c5),out=[];
let t=3+r()*(hi-lo+4);
while(t<span){out.push(t);t+=lo+r()*(hi-lo)}
return out}
// lightning: strikes lift hemi.intensity by +boost and pull the sky (Sky.u.cH and cM) toward white for .12 s, twice, .14 s apart. Any tier (no geometry); under reduced motion it never changes anything.
// The base values are taken at the start of each strike (the world sets its lights after the level is built, so values read at creation could be stale) and put back exactly after it and in clear().
let settleFn=null; // puts a strike in flight back at once (a wave phase or Blackout is about to snapshot the sky)
function settle(){if(settleFn)settleFn()}
const busyElsewhere=()=>typeof Phase!=="undefined"&&Phase&&(Phase.on||Phase.busy)||typeof Light!=="undefined"&&Light&&Light.busy;
function lightning(o){
if(hush)return{frame(){}};
o=o||{};reg("lightning");
if(reduced())return{frame(){}};
const boost=o.boost==null?.6:o.boost,pulses=Math.max(1,Math.min(2,o.pulses||2)),pg=o.pulseGap||.14,dur=.12,span=3600,plan=lightningPlan(o.seed||1,span,o);
const white=new T.Color(0xffffff),base={h:null,m:null,i:0};
let dirty=false,dead=false,chk=0,rm=false;
function restore(){if(!dirty)return;dirty=false;hemi.intensity=base.i;Sky.u.cH.value.copy(base.h);Sky.u.cM.value.copy(base.m)}
closers.push(()=>{restore();dead=true;if(settleFn===restore)settleFn=null});
settleFn=restore;
return{frame(dt,t){
if(dead)return;
if(chk++%30===0)rm=reduced();
let k=0;
if(!rm&&plan.length){const tt=t%span;let lo=0,hi=plan.length-1,i=-1;
while(lo<=hi){const mid=(lo+hi)>>1;if(plan[mid]<=tt){i=mid;lo=mid+1}else hi=mid-1}
if(i>=0)for(let j=0;j<pulses;j++){const u=(tt-plan[i]-j*pg)/dur;if(u>=0&&u<1)k=Math.max(k,u<.15?u/.15:1-(u-.15)/.85)}}
if(k<=0){restore();return}
if(!dirty&&busyElsewhere())return; // never start a strike on top of a phase or blackout: they snapshot the sky and would write the white back
if(!dirty){base.i=hemi.intensity;base.h=Sky.u.cH.value.clone();base.m=Sky.u.cM.value.clone();dirty=true}
hemi.intensity=base.i+boost*k;Sky.u.cH.value.copy(base.h).lerp(white,.7*k);Sky.u.cM.value.copy(base.m).lerp(white,.55*k)}}}
return{U,MAX_POINTS,reduced,animated,tierOk,points,rng,reg,active,clear,quiet,frame,weatherData,weather,liquid,streaks,band,bubbles,footprints,vines,shafts,SWAY,lightningPlan,lightning,settle}})();
