"use strict";
// ---------- stylized look: post-processing and character rim light ----------
// Ultra High, High and Medium draw the scene through a small effect chain: scene, ambient occlusion (Ultra only), the gun,
// bloom, the output pass (ACES filmic tone mapping, then linear light to the screen's sRGB), a colour grade (punchier colour, cool shadows,
// warm highlights, vignette) and anti-aliasing. Everything up to bloom works in linear light; the grade and anti-aliasing see display values.
// Low and Potato skip the chain and draw straight to the screen. Every tier keeps the rim light on players and monsters.
// Grass, vines and the gate flags also glow a little when seen against the sun (backlight), on Medium and up.
const Post=(()=>{
const RIM={k:{value:.45},c:{value:new T.Color(0xcfe4ff)}};
// backlight switch shared by every patched material: a uniform, so a quality change mid-match needs no recompile
const BACK={value:0};
// tier settings by post level: 3 Ultra High, 2 High, 1 Medium, 0 off
const LV=[null,
{bloom:null,half:true,aa:"fxaa",ao:false,hdr:false},
{bloom:[.3,.4,1.05],half:false,aa:"fxaa",ao:false,hdr:true},
{bloom:[.36,.45,1.05],half:false,aa:"smaa",ao:true,hdr:true}];
// ACES exposure for themes that set no grade.aces, the shadow offset, and the saturation ACES takes out of bright sky and sand
const ACES_EXP=.88,ACES_TOE=.008,HI_SAT=.24;
// The output pass, patched around its ACES call:
//  - uToe: ACES's toe crushes shadows to black, so linear values under 0.2 get a small offset first and night maps stay readable
//  - uWh: with an HDR buffer, near-white neutrals (name tags, reticles, snow) take the same roll-off so white stays white.
//    Not the sky (it writes alpha 10): there the roll-off turns the sun's soft glow into a flat disc with a hard edge
//  - ACES also bleaches bright saturated colour towards white (neon strips turned ice-white, toxic glow pale). Pixels that are both bright and
//    saturated (light sources, and their clipped 8-bit form on Medium) therefore keep their hue: per-channel roll-off above 0.78 on display values,
//    as the grade did before ACES. Whites, skies and ordinary surfaces are unsaturated or dim enough to stay on ACES.
const ACES_CALL="gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );";
const ACES_PATCH=`{vec3 x=gl_FragColor.rgb;float m=max(x.r,max(x.g,x.b)),n=min(x.r,min(x.g,x.b));
float s=(m-n)/max(m,1e-4),w=max(smoothstep(.55,.72,s)*smoothstep(.6,.95,m),uWh*step(gl_FragColor.a,5.)*smoothstep(.85,1.,m)*(1.-smoothstep(.1,.3,s)));
vec3 d=max(sRGBTransferOETF(vec4(x,1.)).rgb-.78,0.),r=pow((.78+.22*(1.-exp(-d/.22)))*.9478672986+.0521327014,vec3(2.4));
x+=uToe*(1.-smoothstep(0.,.2,x));
gl_FragColor.rgb=mix(ACESFilmicToneMapping(x),mix(gl_FragColor.rgb,r,step(vec3(1e-4),d)),w);gl_FragColor.a=1.;}`;
const GradeShader={
uniforms:{tDiffuse:{value:null},uExp:{value:1},uSat:{value:1.25},uCon:{value:1},uLift:{value:new T.Vector3(.012,.02,.045)},uGain:{value:new T.Vector3(1.03,1.01,.97)},uVig:{value:.28},uHi:{value:1},uHiSat:{value:HI_SAT},uCB:{value:new T.Matrix3()},uCBon:{value:0}},
vertexShader:"varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
fragmentShader:`uniform sampler2D tDiffuse;uniform float uExp,uSat,uCon,uVig,uHi,uHiSat,uCBon;uniform vec3 uLift,uGain;uniform mat3 uCB;varying vec2 vUv;
void main(){vec4 t=texture2D(tDiffuse,vUv);vec3 c=max(t.rgb*uExp,0.);
// without an HDR buffer the picture is clipped at 1.0 before tone mapping, which puts white below white: lift the highlights back (uHi is 1 otherwise)
c*=mix(1.,uHi,smoothstep(.74,.95/uHi,max(c.r,max(c.g,c.b))));
float l=dot(c,vec3(.299,.587,.114)),mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
c=mix(vec3(l),c,uSat*(1.+uHiSat*smoothstep(.4,.8,l)*(1.-smoothstep(.9,.97,mx)*smoothstep(.35,.55,mx-mn)))+(1.-(mx-mn))*.12);
c=clamp((c-.5)*uCon+.5,0.,1.);
c=c*uGain+uLift*(1.-c);
if(uCBon>.5)c=clamp(uCB*c,0.,1.);
vec2 d=vUv-.5;c*=1.-uVig*smoothstep(.35,.85,length(d*vec2(1.25,1.)));
gl_FragColor=vec4(clamp(c,0.,1.),t.a);}`};
// display value of a linear 1.0 grey after ACES at exposure e (three's fit; its colour matrices keep grey as grey)
const acesWhite=e=>{const v=e/.6,l=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);return 1.055*Math.pow(l,1/2.4)-.055};
let cmp=null,lvl=0,rp,ao,vmp,bloom,grade,aa,vmOn=false,hdrOn=false,gm=null;
// draws the first-person gun into the frame after the world (and its ambient occlusion), so the gun gets bloom and grading too
class VMPass extends T.Pass{constructor(){super();this.needsSwap=false}
render(r,wb,rb){if(!vmOn)return;const ac=r.autoClear;r.autoClear=false;r.setRenderTarget(this.renderToScreen?null:rb);r.clearDepth();r.render(VM.scene,VM.cam);r.autoClear=ac}}
function canHDR(){try{return rd.extensions.has("EXT_color_buffer_float")&&!SOFT}catch(e){return false}}
function build(L){
dispose();
const pr=rd.getPixelRatio(),w=innerWidth,h=innerHeight,hdr=L.hdr&&canHDR();hdrOn=hdr;gm=null;
const rt=new T.WebGLRenderTarget(w*pr,h*pr,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,format:T.RGBAFormat,type:hdr?T.HalfFloatType:T.UnsignedByteType,stencilBuffer:false});
// without HDR the 8-bit buffer is stored sRGB-encoded (the GPU converts on write and read), so linear light doesn't band in the shadows
if(!hdr)rt.texture.colorSpace=T.SRGBColorSpace;
cmp=new T.EffectComposer(rd,rt);cmp.setPixelRatio(pr);cmp.setSize(w,h);
rp=new T.RenderPass(sc,cam);cmp.addPass(rp);
// ambient occlusion runs at half resolution with a depth texture (one extra cheap scene draw instead of two full-size ones); the soft result hides the lower resolution
// ambient occlusion (Ultra only): GTAO at half resolution with its own normal and depth pass, then a Poisson denoise; it finds contact shadow
// in corners, under props and where walls meet the ground, with fewer halos and less noise than the old SAO
if(L.ao&&T.GTAOPass){ao=new T.GTAOPass(sc,cam,Math.max(1,w*pr/2),Math.max(1,h*pr/2));const ss=ao.setSize.bind(ao);ao.setSize=(x,y)=>ss(Math.max(1,x/2),Math.max(1,y/2));
ao.updateGtaoMaterial({radius:Tune.n("gfx.aoR",1.1,.2,4),distanceExponent:1.5,thickness:Tune.n("gfx.aoThick",1.5,.2,6),scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});
ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,radiusExponent:1,rings:2,samples:12});ao.blendIntensity=Tune.n("gfx.aoK",.85,0,1);
// its normal and depth pass hides only points and lines; halo sprites, glow quads and other see-through effects would draw there as solid squares
// and cast dark rectangles of occlusion, so they are hidden too
ao._overrideVisibility=function(){const c=this._visibilityCache;this.scene.traverse(o=>{if(o.visible&&(o.userData.noAO||o.isPoints||o.isLine||o.isLine2||o.isSprite||(o.material&&o.material.transparent&&!o.material.depthWrite))){o.visible=false;c.push(o)}})};cmp.addPass(ao)}
vmp=new VMPass();cmp.addPass(vmp);
// bloom needs the HDR buffer: lit ground already reaches 1.0, so only light sources above that (glow parts, sun, muzzle flash, sparks) should glow
// the threshold sits just above 1.0 so light sources visibly glow, while sunlit walls (graded down to at most about 1.0) stay clean
const b=L.bloom,bs=L.half?.5:1;if(b&&hdr){// bloom is added in linear light before the sRGB output step, which lifts its faint outer halo, so radius is trimmed here and strength in look()
bloom=new T.UnrealBloomPass(new T.Vector2(w*bs,h*bs),b[0],b[1]*Tune.n("gfx.bloomR",.6,.2,1.5),b[2]);bloom.highPassUniforms.smoothWidth.value=.25;
const bset=bloom.setSize.bind(bloom);bloom.setSize=(x,y)=>bset(Math.max(1,Math.round(x/rd.getPixelRatio()*bs)),Math.max(1,Math.round(y/rd.getPixelRatio()*bs)));cmp.addPass(bloom)}
// ACES tone mapping and linear light to the screen's sRGB, both applied by the output pass; the grade and anti-aliasing then work on display values
// (scene materials drawn into the buffers are not tone mapped, so this happens once)
rd.toneMapping=T.ACESFilmicToneMapping;const op=new T.OutputPass(),om=op.material;om.uniforms.uToe={value:ACES_TOE};om.uniforms.uWh={value:hdr?1:0};
om.fragmentShader=om.fragmentShader.replace(ACES_CALL,ACES_PATCH).replace("void main","uniform float uWh;uniform float uToe;void main");cmp.addPass(op);
grade=new T.ShaderPass(GradeShader);cmp.addPass(grade);
if(L.aa==="smaa"&&T.SMAAPass){aa=new T.SMAAPass()}else{aa=new T.ShaderPass(T.FXAAShader);aa.material.uniforms.resolution.value.set(1/(w*pr),1/(h*pr))}
cmp.addPass(aa)}
function dispose(){hdrOn=false;glowGain();if(typeof Sky!=="undefined")Sky.u.tm.value=0;rd.toneMapping=T.NoToneMapping;rd.toneMappingExposure=1;if(!cmp)return;try{for(const p of cmp.passes){if(p.dispose)p.dispose()}cmp.renderTarget1.dispose();cmp.renderTarget2.dispose()}catch(e){}cmp=null;rp=ao=vmp=bloom=grade=aa=null}
// per-level colour: night and fog levels get less saturation boost so they stay moody, bright ones get more punch
function look(){if(!grade)return;const th=THEMES[WORLD.theme]||{},n=th.night||0,g=th.grade||{},u=grade.uniforms;
u.uSat.value=satB=g.sat!=null?g.sat:1.25-n*.1;u.uCon.value=g.con!=null?g.con:1;u.uExp.value=g.exp!=null?g.exp:1+n*.05;u.uVig.value=g.vig!=null?g.vig:.26+n*.1;
const e=g.aces!=null?g.aces:ACES_EXP;rd.toneMappingExposure=e;if(typeof Sky!=="undefined")Sky.u.tm.value=e;u.uHi.value=hdrOn?1:Math.max(1,.95/acesWhite(e));
u.uHiSat.value=hdrOn?HI_SAT:HI_SAT/2;
if(bloom){bloom.strength=LV[lvl].bloom[0]*Tune.n("gfx.bloomK",.55,.1,2)*(g.bloom!=null?g.bloom:1+n*.35);
// sunlit sand and snow go past 1.0 by themselves, so bright-ground themes raise the threshold (light sources are pushed far enough to still clear it)
const gl=th.gr&&th.gr.base?(C_T.set(th.gr.base),C_T.r*.299+C_T.g*.587+C_T.b*.114):.5;
bloom.threshold=g.bloomThr!=null?g.bloomThr:Tune.n("gfx.bloomThr",1.05,.8,2)+Math.max(0,gl-.55)*Tune.n("gfx.bloomBright",1.2,0,3)}}
// glowing scenery, muzzle flashes, tracers, flares and monster eyes are pushed past 1.0 only when the HDR buffer is on, so they bloom there and look exactly as before everywhere else
function glowGain(){const m=WORLD.glowM;if(m)m.color.setScalar(hdrOn?Tune.n("gfx.glowGain",1.7,1,4):1)}
let lastTheme="",satB=1.25;
return{RIM,
// low health drains colour (k 0..1)
lowHp(k){if(grade)grade.uniforms.uSat.value=satB*(1-.6*k)},
get on(){return !!cmp},get grade(){return grade},
// brightness multiplier for light-source effects: above 1 only on HDR tiers (see glowGain)
get hdr(){return hdrOn},get hot(){return hdrOn?Tune.n("gfx.hot",2.2,1,4):1},
get passes(){return cmp?cmp.passes:[]},
// level: 0 off, 1 Medium, 2 High, 3 Ultra High
set(l){BACK.value=S.gfx<=2?1:0;l=l|0;if(SOFT)l=0;if(l===lvl&&(!!cmp)===(l>0))return;lvl=l;if(l>0){try{build(LV[l]);lastTheme=""}catch(e){console.error(e);dispose();lvl=0}}else dispose();try{CBlind.apply()}catch(e){}},
// a resize or an Auto-quality resolution step only resizes the existing buffers; rebuilding the chain (new shaders, new targets) caused hitches
size(){if(!cmp)return;try{const pr=rd.getPixelRatio(),w=innerWidth,h=innerHeight;if(cmp._pixelRatio!==pr)cmp._pixelRatio=pr;cmp.setSize(w,h);
const u=aa&&aa.material&&aa.material.uniforms&&aa.material.uniforms.resolution;if(u)u.value.set(1/(w*pr),1/(h*pr))}catch(e){try{build(LV[lvl]);lastTheme=""}catch(e2){dispose();lvl=0}}},
rimK(v){RIM.k.value=v},
render(withVM){vmOn=withVM;if(WORLD.glowM!==gm){gm=WORLD.glowM;glowGain()}if(WORLD.theme!==lastTheme){lastTheme=WORLD.theme;look()}cmp.render()},
frame(){RIM.c.value.copy(Sky.u.cT.value).lerp(Sky.u.sunCol.value,.45).lerp(C_W,.35)},
// adds a soft fresnel rim to a model's Lambert materials so players and monsters pop off the background
rim(g){g.traverse(o=>{if(!o.isMesh)return;for(const m of[].concat(o.material)){if(!m||!m.isMeshLambertMaterial||m.userData.rim)continue;m.userData.rim=1;const prev=m.onBeforeCompile;
m.onBeforeCompile=sh=>{if(prev)prev(sh);sh.uniforms.rimK=RIM.k;sh.uniforms.rimC=RIM.c;
sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vRimN;varying vec3 vRimV;").replace("#include <project_vertex>","#include <project_vertex>\nvRimN=normalize(transformedNormal);vRimV=-mvPosition.xyz;");
sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vRimN;varying vec3 vRimV;uniform float rimK;uniform vec3 rimC;").replace("#include <envmap_fragment>","#include <envmap_fragment>\nfloat rimF=pow(1.-clamp(dot(normalize(vRimN),normalize(vRimV)),0.,1.),2.6);outgoingLight+=rimC*rimF*rimK*(.35+.65*diffuseColor.rgb);")};
const ck=m.customProgramCacheKey;m.customProgramCacheKey=()=>(ck?ck.call(m):"")+"rim";m.needsUpdate=true}});return g},
// thin things (grass, vines, flags) let the sun through: seen against it they pick up the sun's colour times their own (a Lambert material, patched once).
// The sun is taken lower than it is, so the glow shows at eye level; in shadow there is none (where the mesh receives shadows)
backlight(m,strength){if(m.userData.backlight)return m;m.userData.backlight=1;const prev=m.onBeforeCompile,ck=m.customProgramCacheKey,k={value:strength};
// three's default key is the hook's own source, which would read the same for every patched material, so then the earlier hook's source is the base
const own=ck&&!(T.Material&&ck===T.Material.prototype.customProgramCacheKey);
m.onBeforeCompile=(sh,r)=>{if(prev)prev.call(m,sh,r);Object.assign(sh.uniforms,{blDir:Sky.u.sunDir,blCol:Sky.u.sunCol,blK:k,blOn:BACK});
sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nuniform vec3 blDir,blCol;uniform float blK,blOn;").replace("#include <envmap_fragment>","#include <envmap_fragment>\noutgoingLight+=blCol*diffuseColor.rgb*blK*blOn*pow(max(dot(-normalize(vViewPosition),normalize((viewMatrix*vec4(blDir*vec3(1.,.3,1.),0.)).xyz)),0.),2.)*getShadowMask();").replace("#include <shadowmap_pars_fragment>","#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>")};
m.customProgramCacheKey=()=>(own?ck.call(m):String(prev))+"bl";m.needsUpdate=true;return m}}})();
const C_W=new T.Color(1,1,1),C_T=new T.Color();
addEventListener("resize",()=>Post.size());

// colour-blind presets (S.opt.cb = "" | "prot" | "deut" | "trit"): a daltonize matrix moves the colour differences a player cannot see into
// ones they can (reds and greens apart for protan/deutan, blues and yellows for tritan). With post-processing it runs in the grade pass;
// on Low and Potato (no post chain) the same matrix is an SVG colour filter on the canvas.
const CBlind=(()=>{const M={prot:[1,0,0,.4789,.4769,.0442,.5973,-.6887,1.0914],deut:[1,0,0,.1628,.725,.1122,.4547,-.6454,1.1907],trit:[1,0,0,-.1005,1.1229,-.0225,-.1836,-.6376,1.8212]};
let svg=null;
function filt(m){if(!svg){svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("aria-hidden","true");svg.style.cssText="position:absolute;width:0;height:0";svg.innerHTML='<filter id="cbf" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=""/></filter>';document.body.appendChild(svg)}
svg.querySelector("feColorMatrix").setAttribute("values",[0,1,2].map(i=>m[i*3]+" "+m[i*3+1]+" "+m[i*3+2]+" 0 0").join(" ")+" 0 0 0 1 0")}
function apply(){const k=S.opt&&S.opt.cb,m=M[k];document.body.classList.remove("cb-prot","cb-deut","cb-trit");if(m)document.body.classList.add("cb-"+k);
const g=Post.on&&Post.grade;if(g){g.uniforms.uCBon.value=m?1:0;if(m)g.uniforms.uCB.value.set(...m)}
const useCss=m&&!g;if(useCss)filt(m);rd.domElement.style.filter=useCss?"url(#cbf)":""}
return{apply,list:[["","Off"],["prot","Protanopia (red-weak)"],["deut","Deuteranopia (green-weak)"],["trit","Tritanopia (blue-weak)"]]}})();
