"use strict";
// Horizon ridges (03c-horizon.js): layered, hazy distant ridges that replace the old ring of icosahedron mountains on every map.
// Pure maths first (parameter table, tier plan, profile, geometry arrays: unit-tested headless in tests/horizon.test.cjs), then the scene helpers.
// Looks only: never touches the collision list or the gameplay random stream (own seed), so spawns and collision cannot move.
// Low and Potato put their ridges into the world's existing solid batch (0 extra draw calls, fewer triangles than the old ring);
// Medium and up add one ridge mesh with per-layer aerial haze plus a soft haze band at the sky seam.
const Horizon=(()=>{
const TPC=3; // triangles per column: the base quad (2) and the peak (1)
const PARAMS={
meadow:{shape:"round",h:[28,44,62],snowLine:36,haze:[.28,.46,.64]},
sunset:{shape:"jagged",h:[38,54,68],snowLine:null},
frost:{shape:"snow",h:[34,50,66],snowLine:20},
neon:{shape:"snow",h:[38,56,70],snowLine:null,haze:[.22,.52,.8]},
desert:{shape:"dune",h:[32,48,64],snowLine:null},
autumn:{shape:"round",h:[34,50,66],snowLine:null},
toxic:{shape:"ruins",h:[30,46,62],snowLine:null},
lv_hollow:{shape:"round",h:[26,42,62],snowLine:null},
lv_dunes:{shape:"dune",h:[22,36,52],snowLine:null},
lv_corrupt:{shape:"jagged",h:[30,50,70],snowLine:null},
lv_spire:{shape:"spire",h:[32,52,70],snowLine:null},
lv_frost:{shape:"snow",h:[30,48,68],snowLine:18},
lv_swamp:{shape:"round",h:[18,30,44],snowLine:null},
lv_forge:{shape:"mesa",h:[22,36,54],snowLine:null},
lv_temple:{shape:"ruins",h:[18,30,46],snowLine:null},
battle_vale:{shape:"round",h:[40,56,70],snowLine:null},
battle_mesa:{shape:"mesa",h:[34,50,66],snowLine:null},
battle_frost:{shape:"snow",h:[34,50,66],snowLine:20},
default:{shape:"round",h:[24,38,56],snowLine:null}};
// the old ring: Math.max(10,Math.round(26*LOD.props)) icosahedra of 20 triangles each (LOD.props is 1.2, 1, .8, .6, .4 from Ultra to Potato)
const legacyTris=tier=>Math.max(10,Math.round(26*[1.2,1,.8,.6,.4][Math.max(0,Math.min(4,tier|0))]))*20;
// aerial haze per layer (near to far; a PARAMS entry may carry its own `haze`) and radius multipliers
const HAZE=[.30,.52,.74],RMUL=[1,1.5,2.15];
const COLS=[[128,112,96],[112,96,80],[96,80,64]]; // Ultra, High, Medium
function plan(tier,params,r0,rmul){
r0=r0||100;rmul=rmul||RMUL;tier=Math.max(0,Math.min(4,tier|0));params=params||PARAMS.default;
let ids,cols,hs;
const h=params.h;
if(tier>=4){ids=[0];cols=[48];hs=[Math.round(h[1]*.8)]}
else if(tier===3){ids=[0,1];cols=[52,48];hs=[h[0],h[1]]}
else{ids=[0,1,2];cols=COLS[tier];hs=[h[0],h[1],h[2]]}
const layers=ids.map((k,i)=>({r:r0*rmul[k],cols:cols[i],h:hs[i],haze:(params.haze||HAZE)[k]}));
let tris=0;for(const l of layers)tris+=l.cols*TPC;
return{layers,inBatch:tier>=3,tris}}
// the near ridge is the darkest and most contrasty, each farther one lighter (aerial perspective): tonal steps that keep the layers readable
const DEPTH=[.8,.91,1];
const clamp01=v=>v<0?0:v>1?1:v;
// heights 0..1 for `cols` columns; a sum of integer-frequency sines (so it wraps), folded and shaped per ridge style
function profile(seed,shape,cols){
const rng=mkRng((seed>>>0)||1),out=new Float32Array(cols);
const rough=shape==="jagged"||shape==="snow"||shape==="spire";
const fr=shape==="snow"?[2,3,4,7,12,19]:rough?[2,3,5,8,13,21,34]:shape==="dune"?[3,5,8,13,21]:shape==="mesa"?[2,3,5,9]:[2,3,5,8,13];
const am=fr.map((f,k)=>(rough?1/Math.pow(f,shape==='spire'?.55:shape==='snow'?1:.8):1/Math.pow(f,shape==='round'?.7:.85))*(.6+.4*rng())),ph=fr.map(()=>rng()*6.2832);
const raw=new Float64Array(cols);let lo=1e9,hi=-1e9;
for(let i=0;i<cols;i++){let s=0;for(let k=0;k<fr.length;k++)s+=am[k]*Math.sin(6.2832*fr[k]*i/cols+ph[k]);if(rough)s+=(rng()-.5)*(shape==="spire"?.5:.3)*am[0];raw[i]=s;if(s<lo)lo=s;if(s>hi)hi=s}
const sp=hi-lo||1;
for(let i=0;i<cols;i++){const n=clamp01((raw[i]-lo)/sp);let p;
if(shape==="jagged"||shape==="snow"){const r=1-Math.abs(2*n-1);p=.12+.88*Math.pow(r,1.5)}
else if(shape==="spire"){const r=1-Math.abs(2*n-1);p=.06+.94*Math.pow(r,3)}
else if(shape==="dune"){p=.12+.88*Math.pow(n*n*(3-2*n),1.6)}
else if(shape==="mesa"){p=n<.45?.08:n<.62?.45:n<.8?.75:1}
else{p=.16+.84*Math.pow(n,1.2)}
out[i]=Math.max(0,Math.min(1,p))}
if(shape==="ruins")for(let i=0;i<cols;i+=5)out[i]=Math.max(out[i],.55+.4*rng());
return out}
// vertex colours are read as linear light by the renderer, so the hex values (sRGB) are converted here, like T.Color does
const lin=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)};
function hex3(c){return[lin(c>>16&255),lin(c>>8&255),lin(c&255)]}
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const hash=(i,k)=>{let h=Math.imul(i+1,73856093)^Math.imul(k+7,19349663);h=Math.imul(h^h>>>15,2246822507);h^=h>>>13;return(h>>>0)/4294967296};
const fogDist=()=>Tune.n("gfx.fogDist",1,.5,2);
function layerArrays(l,li,th,seed,params,fogN,fogF,fogC){
const{r,cols,h,haze}=l,shape=params.shape,sd=((seed>>>0)^0x6a09e667)+li*7919,p=profile(sd,shape,cols);
const frac=shape==="round"?.97:shape==="dune"?.96:shape==="snow"?.78:shape==="jagged"?.7:shape==="spire"?.1:shape==="ruins"?.55:.55;
const flatCol=i=>shape==="mesa"||(shape==="ruins"&&i%5===0);
const mc=(th.mount&&th.mount.length?th.mount:[0x7189a0,0x8aa0b4]),base=hex3(mc[(li)%mc.length]),white=[1,1,1],fogRGB=hex3(fogC);
const snowLine=params.snowLine,hz=(fogN+(fogF-fogN)*haze)/r,nt=cols*TPC;
const pos=new Float32Array(nt*9),col=new Float32Array(nt*9),hzA=new Float32Array(nt*3);
const BASEY=-10,smooth=shape==='round'||shape==='dune',leanVar=smooth?.03:.08; // smooth ridges keep their feet nearly aligned, so no vertical streaks of light and shade
let o=0,oc=0,oh=0;
const put=(x,y,z,ci)=>{pos[o++]=x;pos[o++]=y;pos[o++]=z;col[oc++]=ci[0];col[oc++]=ci[1];col[oc++]=ci[2];hzA[oh++]=hz};
// vertex colour: lighter toward the summit, thicker haze in the valleys and at the foot, snow above the snow line, then the layer's aerial haze
const cAt=(y,j,peak)=>{const t=clamp01(y/(h||1)),v=.97+.06*hash(j,li);
const k=v*(.82+.3*t)*DEPTH[Math.min(li,2)];let c=[base[0]*k,base[1]*k,base[2]*k];
if(snowLine!=null){const s=clamp01((y-snowLine)/7)*(peak?1:.85);if(s>0)c=mix(c,white,s*.92)}
c=mix(c,fogRGB,clamp01((1-t)*.3));
return mix(c,fogRGB,clamp01(haze*.5))};
const tri=(a,b,c,j)=>{ // keep every face looking at the centre (the player): flip when its normal points outward
const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
const nx=uy*vz-uz*vy,nz=ux*vy-uy*vx,cx=a[0]+b[0]+c[0],cz=a[2]+b[2]+c[2];
if(nx*cx+nz*cz>0){const t=b;b=c;c=t}
for(const q of[a,b,c])put(q[0],q[1],q[2],q[3])};
for(let i=0;i<cols;i++){
const a0=i/cols*6.2832,a1=(i+1)/cols*6.2832,tm=.3+.4*hash(i,li*3+1),aP=a0+(a1-a0)*tm,rP=r*(1+(smooth?.015:.05)+(smooth?.02:.07)*hash(i,li*3+2));
const pk=h*p[i],pm=h*p[(i+cols-1)%cols],pn=h*p[(i+1)%cols];
let yL,yR,yP=pk;
if(flatCol(i)){yL=yR=pk*(shape==="mesa"?.96:.97);yP=shape==="mesa"?yL:pk}
else{yL=frac*Math.min(pk,pm);yR=frac*Math.min(pk,pn)}
const V=(a,rr,y,peak)=>[Math.cos(a)*rr,y,Math.sin(a)*rr,cAt(y,i,peak)];
const L=V(a0,r,yL,false),R=V(a1,r,yR,false),P=V(aP,rP,yP,true);
// each edge's foot sits nearer the player by its own amount (shared by the two columns that meet there, so no gap opens), so neighbouring faces lean at different angles and catch the sun differently
const lnE=j=>1-(.1+leanVar*hash(j%cols,li*3+3)),lnL=lnE(i),lnR=lnE(i+1),bc=cAt(0,i,false),BL=[L[0]*lnL,BASEY,L[2]*lnL,bc],BR=[R[0]*lnR,BASEY,R[2]*lnR,bc];
tri(L,P,R,i);tri(BL,L,R,i);tri(BL,R,BR,i)}
return{pos,col,hzA}}
function geometry(pl,th,seed,params){
params=params||PARAMS.default;const fd=fogDist(),f=th.fog||[0xcfe4f7,55,190];
const fogN=f[1]*fd,fogF=f[2]*fd,parts=pl.layers.map((l,li)=>layerArrays(l,li,th,seed,params,fogN,fogF,f[0]));
const nt=pl.tris,positions=new Float32Array(nt*9),colors=new Float32Array(nt*9),haze=new Float32Array(nt*3),layerOf=new Uint8Array(nt*3);
let o=0,h=0;parts.forEach((a,li)=>{positions.set(a.pos,o);colors.set(a.col,o);haze.set(a.hzA,h);layerOf.fill(li,h,h+a.hzA.length);o+=a.pos.length;h+=a.hzA.length});
return{positions,colors,haze,layerOf,params}}
// normals: each vertex's normal is mostly the inward radial direction (a smooth cone, so no column-by-column light and dark stripes) mixed with its face's
// own normal by `facet` (0 smooth .. 1 flat), then tilted up a little so the far faces catch sky light (a vertical wall would only get the dim horizon term)
function normalsOf(pos,tilt,facet){const n=new Float32Array(pos.length);facet=facet==null?.4:facet;
for(let t=0;t<pos.length;t+=9){const ux=pos[t+3]-pos[t],uy=pos[t+4]-pos[t+1],uz=pos[t+5]-pos[t+2],vx=pos[t+6]-pos[t],vy=pos[t+7]-pos[t+1],vz=pos[t+8]-pos[t+2];
let fx=uy*vz-uz*vy,fy=uz*vx-ux*vz,fz=ux*vy-uy*vx;const fl=Math.hypot(fx,fy,fz)||1;fx/=fl;fy/=fl;fz/=fl;
const cx=pos[t]+pos[t+3]+pos[t+6],cz=pos[t+2]+pos[t+5]+pos[t+8];if(fx*cx+fz*cz>0){fx=-fx;fy=-fy;fz=-fz} // face towards the centre
for(let k=0;k<3;k++){const px=pos[t+k*3],pz=pos[t+k*3+2],pl=Math.hypot(px,pz)||1;
let nx=-px/pl*(1-facet)+fx*facet,ny=fy*facet+tilt,nz=-pz/pl*(1-facet)+fz*facet;const m=Math.hypot(nx,ny,nz)||1;
n[t+k*3]=nx/m;n[t+k*3+1]=ny/m;n[t+k*3+2]=nz/m}}
return n}
const facetOf=params=>{const sh=(params||PARAMS.default).shape;return sh==="round"||sh==="dune"?.15:sh==="mesa"?.3:.45}; // how flat-shaded each shape's faces look
function paramsFor(key){return PARAMS[key]||PARAMS.default}
const tierNow=()=>typeof S!=="undefined"&&S&&S.gfx!=null?S.gfx:1;
// Low and Potato: each layer joins the world's solid batch as one tinted piece (no extra draw call). Local y is squeezed to -.5..+.5 so the
// batch's own foot-to-summit shading gives each ridge a dark base and a lit crest.
function addToBatch(solid,pl,g,th){
const f=th.fog||[0xcfe4f7,55,190],fogRGB=hex3(f[0]);let vo=0;
pl.layers.forEach((l,li)=>{const n=l.cols*TPC*9,pos=g.positions.slice(vo*3,vo*3+n),col=g.colors.slice(vo*3,vo*3+n);vo+=l.cols*TPC*3;
let ymin=1e9,ymax=-1e9;for(let i=1;i<n;i+=3){if(pos[i]<ymin)ymin=pos[i];if(pos[i]>ymax)ymax=pos[i]}
const span=ymax-ymin||1,mid=(ymax+ymin)/2,lp=new Float32Array(n);
for(let i=0;i<n;i+=3){lp[i]=pos[i];lp[i+1]=(pos[i+1]-mid)/span;lp[i+2]=pos[i+2]}
// the batch takes one colour per piece: the mean of the layer's vertex colours (summit-lit, foot-hazed)
let cr=0,cg=0,cb=0;for(let i=0;i<n;i+=3){cr+=col[i];cg+=col[i+1];cb+=col[i+2]}const k=3/n;
const c=mix([cr*k,cg*k,cb*k],fogRGB,li===0?.24:.12); // the batch darkens each piece's foot, so the near ridge is lifted toward the haze colour to keep its warmth
const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(lp,3));geo.setAttribute("normal",new T.Float32BufferAttribute(normalsOf(pos,.85,facetOf(g.params)),3));
solid.add(geo,new T.Matrix4().makeScale(1,span,1).setPosition(0,mid,0),new T.Color(c[0],c[1],c[2]),.62,1);geo.dispose()})}
// Medium and up: all layers in one mesh with per-vertex aerial haze (the fog depth is stretched per layer by the "hz" attribute)
function ridgeMesh(grp,g){
const geo=new T.BufferGeometry();geo.setAttribute("position",new T.BufferAttribute(g.positions,3));geo.setAttribute("color",new T.BufferAttribute(g.colors,3));geo.setAttribute("hz",new T.BufferAttribute(g.haze,1));
geo.setAttribute("normal",new T.BufferAttribute(normalsOf(g.positions,.55,facetOf(g.params)),3));
const mat=new T.MeshLambertMaterial({vertexColors:true});
if(LOD.cloud>0)fogFx(mat,"hz");
const pb=mat.onBeforeCompile;mat.onBeforeCompile=sh=>{if(pb)pb(sh);sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nattribute float hz;").replace("#include <fog_vertex>","#include <fog_vertex>\n#ifdef USE_FOG\nvFogDepth*=hz;\n#endif")};
if(LOD.cloud<=0)mat.customProgramCacheKey=()=>"hzf";else{const pk=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>pk()+"h"}
const m=new T.Mesh(geo,mat);m.name="horizon";m.receiveShadow=false;m.castShadow=false;grp.add(m);return m}
function build(grp,solid,th,key,opt,seed,o){
o=o||{};const tier=tierNow(),params=paramsFor(key),res={tris:0,mesh:null};
if(o.terrain){res.haze=haze(grp,th,tier);return res}
const pl=plan(tier,params,100),g=geometry(pl,th,seed,params);res.tris=pl.tris;
if(pl.inBatch){addToBatch(solid,pl,g,th);return res}
res.mesh=ridgeMesh(grp,g);res.haze=haze(grp,th,tier);return res}
// Battle landscapes (BattleVisuals, custom and campaign battles): the same ridges around the island instead of the old ring of 20 icosahedra.
// mapIndex 0 vale, 1 mesa, 2 frost. The first layer sits at min(extent+60,130) m so the outer one (x2.15) stays at most 280 m, inside the 300 m sky sphere.
// A big field (custom and free-placement battles, extent 174, play area out to 119 m with its corners at 168 m) would put those ridges inside the play area,
// so there the first layer moves out to extent+36 and the layers sit closer together (x1, x1.2, x1.4: 210, 252, 294 m), still inside the sky sphere and the 420 m far plane.
const BATTLE=["battle_vale","battle_mesa","battle_frost"],BIG_FIELD=110,RMUL_BIG=[1,1.2,1.4];
function battlePlan(mapIndex,extent,tier){
const key=BATTLE[mapIndex]||BATTLE[0],params=paramsFor(key),ext=extent||82,big=ext>BIG_FIELD,r0=big?ext+36:Math.min(ext+60,130);
return{key,params,r0,plan:plan(tier,params,r0,big?RMUL_BIG:RMUL)}}
// the battle's own colours: valley green, canyon rock, cold blue-grey; the aerial haze fades them into the battle sky (fog 160 to 390 in BattleVisuals.light)
function battleTheme(mapIndex,spec){
const sky=spec&&spec.sky!=null?spec.sky:0xd1d9c7,rock=spec&&spec.rock!=null?spec.rock:0xa08e73;
return{mount:mapIndex===1?[rock,0xc98a5e]:mapIndex===2?[0x97b7b2,0xb4cdd0]:[0x7f9f8c,0x8faa92],fog:[sky,160,390]}}
function buildBattle(group,mapIndex,spec,extent,tier,solid){
tier=tier==null?tierNow():tier;const bp=battlePlan(mapIndex,extent,tier),th=battleTheme(mapIndex,spec),g=geometry(bp.plan,th,9107+mapIndex*619,bp.params),res={tris:bp.plan.tris,mesh:null};
if(bp.plan.inBatch){if(solid)addToBatch(solid,bp.plan,g,th);else res.tris=0;return res}
res.mesh=ridgeMesh(group,g);return res}
// a soft haze band where the ridges meet the sky: an open ring, clear at the top and densest at the foot (Medium and up)
function haze(grp,th,tier){
if(tier==null)tier=tierNow();if(tier>2||(th&&th.noHazeBand))return null; // noHazeBand: a theme that spends this draw call on a signature effect (Molten Forge)
const SEG=48,R=255,y0=-4,y1=46,pos=new Float32Array((SEG+1)*2*3),col=new Float32Array((SEG+1)*2*4),idx=[];
const c=hex3((th.fog||[0xcfe4f7])[0]);
for(let i=0;i<=SEG;i++){const a=i/SEG*6.2832,x=Math.cos(a)*R,z=Math.sin(a)*R;
pos.set([x,y0,z,x,y1,z],i*6);col.set([c[0],c[1],c[2],.34,c[0],c[1],c[2],0],i*8);
if(i<SEG){const b=i*2;idx.push(b,b+1,b+2,b+1,b+3,b+2)}}
const geo=new T.BufferGeometry();geo.setAttribute("position",new T.BufferAttribute(pos,3));geo.setAttribute("color",new T.BufferAttribute(col,4));geo.setIndex(idx);
const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,fog:false,depthWrite:false,side:T.BackSide});
const m=new T.Mesh(geo,mat);m.name="horizon-haze";m.frustumCulled=false;grp.add(m);return m}
return{PARAMS,TPC,legacyTris,plan,profile,geometry,build,buildBattle,battlePlan,haze}})();
