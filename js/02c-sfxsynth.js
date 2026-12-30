"use strict";
// Gunshots, hit confirms and every other sound of the fight and the menus, built sample by sample. Pure: no Web Audio and no DOM, so tests/sfxsynth.test.cjs and tools/sound-lab.mjs measure it in Node.
// A shot is layered: crack (a few ms, broadband), muzzle blast (noise through a falling low-pass), low thump (falling sine under 200 Hz), a few early
// reflections, a decaying tail and the action's clicks, with soft saturation over the sum. Everything is noise or a low sine: no beeps.
// The rest (FX) is built the same way; creature voices are jittered pulses of noise through moving formants, so no pitch holds still.
const SfxSynth=(()=>{
const BED_RMS=.016; // of a map bed's samples; the game plays them at half
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
// filtered noise added into buf from `at` seconds: linear attack, then exponential decay with time constant tau. type "lp" | "hp" | "bp";
// the cutoff starts at f0 and glides to f1 with time constant fT. A narrow or dark band carries little of the white noise, so most of that loss is
// made up: g then means about the same loudness at any cutoff.
function noise(buf,sr,r,{at=0,g,att=.0004,tau,type="lp",f0,f1=f0,fT=.03,q=.7}){
const from=Math.round(at*sr),n=Math.min(buf.length-from,Math.round((att+tau*7)*sr)),k=1/q;let s1=0,s2=0,a1=0,a2=0,a3=0,c=1;
for(let i=0;i<n;i++){const t=i/sr;
if(!(i&15)){const f=Math.min(sr*.45,f1+(f0-f1)*Math.exp(-t/fT)),w=Math.tan(Math.PI*f/sr);a1=1/(1+w*(w+k));a2=w*a1;a3=w*a2;c=Math.pow(Math.max(.015,Math.min(1,type==="lp"?2*f/sr:type==="bp"?3*f/(q*sr):1)),-.4)}
const x=r()*2-1,v3=x-s2,v1=a1*s1+a2*v3,v2=s2+a2*s1+a3*v3;s1=2*v1-s1;s2=2*v2-s2;
buf[from+i]+=g*c*(t<att?t/att:Math.exp(-(t-att)/tau))*(type==="lp"?v2:type==="bp"?v1*k:x-k*v1-v2)}}
// the low thump: a sine whose pitch drops from f0 to f1
function thump(buf,sr,{at=0,g,f0,f1,fT=.025,att=.0015,tau}){
const from=Math.round(at*sr),n=Math.min(buf.length-from,Math.round((att+tau*7)*sr));let ph=0;
for(let i=0;i<n;i++){const t=i/sr;ph+=2*Math.PI*(f1+(f0-f1)*Math.exp(-t/fT))/sr;buf[from+i]+=g*(t<att?t/att:Math.exp(-(t-att)/tau))*Math.sin(ph)}}
// a small piece of metal or brass: two very short bands of noise, a hair apart
function click(buf,sr,r,at,g,f){noise(buf,sr,r,{at,g,att:.0002,tau:.0035,type:"bp",f0:f,q:1.2});noise(buf,sr,r,{at:at+.006,g:g*.6,att:.0002,tau:.0025,type:"bp",f0:f*1.6,q:1})}
// echoes off nearby surfaces: later, quieter and duller copies of the dry shot
function reflect(buf,sr,r,dry,{n,first,gap,g,lp}){
for(let i=0;i<n;i++){const d=Math.round((first+i*gap*(.7+.6*r()))*sr),c=1-Math.exp(-2*Math.PI*lp*Math.pow(.8,i)/sr),a=g*Math.pow(.74,i)*(.8+.4*r());let y=0;
for(let j=0;j+d<buf.length&&j<dry.length;j++){y+=c*(dry[j]-y);buf[j+d]+=a*y}}}
// remove DC, round the loud parts off, set the peak, fade the last 8 ms
function finish(buf,sr,drive,level){
const hp=Math.exp(-2*Math.PI*28/sr);let x1=0,y=0,pk=1e-9;
for(let i=0;i<buf.length;i++){const x=buf[i];y=hp*(y+x-x1);x1=x;buf[i]=y;pk=Math.max(pk,Math.abs(y))}
const k=level/Math.tanh(drive),fade=Math.round(sr*.008);
for(let i=0;i<buf.length;i++)buf[i]=Math.tanh(buf[i]/pk*drive)*k*Math.min(1,(buf.length-i-1)/fade);
return buf}

// per family: level = peak, len = seconds; crack [gain, high-pass Hz, decay s]; blast [gain, low-pass from, to, glide s, decay s];
// thump [gain, from Hz, to Hz, decay s]; tail [gain, from, to, decay s]; refl [count, first s, gap s, gain]; clicks [at s, gain, Hz]
const F={
pistol:{level:.74,len:.5,drive:1.25,crack:[1,2200,.0025],blast:[1.1,6500,700,.018,.022],thump:[0.48,190,62,.035],tail:[.3,1800,450,.055],refl:[4,.011,.013,.3],clicks:[[.048,.1,2500],[.068,.07,3600],[.24,.035,5200]]},
smg:{level:.71,len:.42,drive:1.2,crack:[1,2800,.002],blast:[.9,7500,1100,.014,.016],thump:[0.27,198,85,.022],tail:[.26,2400,700,.048],refl:[3,.009,.011,.26],clicks:[[.032,.11,3200],[.19,.025,5600]]},
ar:{level:.8,len:.6,drive:1.35,crack:[1,1500,.003],blast:[1.2,5500,500,.028,.036],thump:[0.54,165,52,.05],tail:[.34,1500,350,.075],refl:[5,.014,.016,.3],clicks:[[.058,.09,2100],[.084,.07,3200],[.27,.03,5000]]},
shot:{level:.92,len:.9,drive:1.6,crack:[.7,1000,.004],blast:[1.3,3800,230,.045,.07],thump:[0.75,135,38,.075],tail:[.36,900,220,.11],refl:[5,.019,.022,.3],clicks:[[.42,.1,1300],[.445,.07,2100],[.53,.13,1700]]},
snip:{level:.9,len:1.15,drive:1.5,crack:[1.3,1200,.004],blast:[1.1,5200,280,.055,.055],thump:[0.6,145,38,.085],tail:[.6,1500,240,.23],refl:[6,.033,.031,.36],clicks:[[.52,.075,1900],[.545,.05,3000],[.66,.085,1500]]},
revolver:{level:.85,len:.8,drive:1.5,crack:[1.2,1600,.0042],blast:[1.2,5000,420,.03,.038],thump:[0.6,175,48,.06],tail:[.34,1300,300,.105],refl:[5,.017,.019,.32],clicks:[[.5,.07,2300],[.62,.08,1700]]},
cannon:{level:.95,len:1.15,drive:1.7,crack:[.75,900,.005],blast:[1.4,3000,170,.065,.1],thump:[0.78,115,30,.14],tail:[.46,850,160,.19],refl:[5,.028,.03,.32],clicks:[[.6,.07,900]]},
pulse:{level:.8,len:.55,drive:1.4,crack:[.8,1400,.003],blast:[1.2,3600,420,.025,.034],thump:[0.66,155,55,.05],tail:[.32,1100,300,.07],refl:[4,.013,.015,.28],clicks:[[.05,.09,1500],[.075,.06,2600]]},
storm:{level:.84,len:.65,drive:1.5,crack:[.9,1700,.003],blast:[1.1,4200,350,.035,.045],thump:[0.66,140,42,.06],tail:[.34,1400,280,.08],refl:[4,.012,.018,.3],clicks:[[.07,.08,1800]],extraBand:[.6,2200,450,.05,.06,1.6]},
omega:{level:.83,len:.7,drive:1.4,crack:[1,1900,.003],blast:[1,6000,600,.03,.034],thump:[0.57,165,46,.055],tail:[.32,1900,400,.085],refl:[5,.015,.018,.32],clicks:[[.06,.08,2700]],extraBand:[.55,5200,1100,.04,.07,2.2]},
// sci-fi: the same air and weight, with a resonant band of noise sweeping through it
plasma:{level:.76,len:.6,drive:1.25,crack:[.5,3000,.002],blast:[.6,3000,500,.025,.03],thump:[0.42,185,60,.04],tail:[.22,1800,500,.06],refl:[3,.015,.018,.22],clicks:[],bands:[[0,1.3,3400,380,.04,.075,2.2],[.012,.6,5200,900,.04,.055,1.8]],sparks:[14,.14,.45,2000,6500]},
arc:{level:.78,len:.6,drive:1.4,crack:[1,3600,.0025],blast:[.45,4500,900,.02,.02],thump:[0.36,170,60,.035],tail:[.18,3000,900,.06],refl:[3,.008,.012,.2],clicks:[],bands:[[0,.5,2600,1200,.05,.06,1.4]],sparks:[46,.17,1,1600,7500]},
rail:{level:.88,len:1,drive:1.45,crack:[1.3,2000,.003],blast:[1,6000,250,.06,.07],thump:[0.72,160,32,.12],tail:[.3,2200,250,.15],refl:[5,.022,.026,.3],clicks:[[.5,.06,2400]],bands:[[.004,1.1,6000,320,.09,.14,2.8]],sparks:[10,.12,.3,3000,7000]},
coil:{level:.84,len:.8,drive:1.45,crack:[.6,2500,.002],blast:[.7,2600,300,.04,.05],thump:[0.66,120,36,.11],tail:[.24,1000,260,.1],refl:[4,.02,.02,.24],clicks:[[.03,.3,1500],[.062,.34,1100],[.098,.4,800]],bands:[[0,.7,2400,450,.07,.08,2.4]]},
aether:{level:.74,len:.75,drive:1.2,crack:[.55,4200,.003],blast:[.35,5000,1500,.04,.04],thump:[0.33,150,58,.045],tail:[.26,3200,1100,.11],refl:[5,.024,.027,.34],clicks:[],bands:[[0,1.1,900,3400,.07,.085,3],[.008,.8,4200,1300,.08,.1,2.6]]},
laser:{level:.72,len:.45,drive:1.2,crack:[.9,4800,.002],blast:[.3,6000,2000,.02,.015],thump:[0.27,195,75,.025],tail:[.16,4000,1500,.045],refl:[3,.01,.013,.22],clicks:[],bands:[[0,1.5,7600,1000,.022,.042,2.6],[.006,.7,4600,700,.03,.035,2]]}
};
// one trigger pull, before saturation
function body(fam,pitch,seed,extra,sr){
const P=F[fam]||F.pistol,r=rng(seed*7919+fam.length*131),j=()=>.92+.16*r(),p=pitch,stretch=Math.pow(p,-.3);
const buf=new Float32Array(Math.round(sr*P.len*Math.max(1,stretch))),dry=new Float32Array(Math.min(buf.length,Math.round(sr*.12)));
const[cg,chp,ct]=P.crack,[bg,b0,b1,bfT,bt]=P.blast,[tg,t0,t1,tt]=P.thump,[eg,e0,e1,et]=P.tail;
noise(dry,sr,r,{g:cg*j(),att:.0002,tau:ct*j(),type:"hp",f0:chp*p*j()});
noise(dry,sr,r,{g:cg*.45,att:.001,tau:ct*7,type:"hp",f0:chp*1.4*p}); // the sizzle right behind the crack
noise(dry,sr,r,{g:bg*j(),tau:bt*stretch*j(),f0:b0*p*j(),f1:b1*p,fT:bfT});
for(let i=0;i<dry.length;i++)buf[i]+=dry[i];
const hz=Math.sqrt(p);
thump(buf,sr,{g:tg*j(),f0:Math.min(198,t0*hz*j()),f1:Math.min(150,t1*hz),tau:tt*stretch*j()});
const[n,first,gap,rg]=P.refl;reflect(buf,sr,r,dry,{n,first,gap,g:rg,lp:2600*p});
noise(buf,sr,r,{at:.008,g:eg*j(),att:.006,tau:et*stretch*j(),f0:e0*p,f1:e1*p,fT:et});
for(const[at,g,f]of P.clicks)click(buf,sr,r,at*j(),g*.75*j(),f*hz*j());
for(const[at,g,f0,f1,fT,tau,q]of P.bands||(P.extraBand?[[0,...P.extraBand]]:[]))noise(buf,sr,r,{at,g:g*j(),att:.0008,tau:tau*stretch*j(),type:"bp",f0:f0*p*j(),f1:f1*p,fT,q});
if(P.sparks){const[count,span,g,lo,hi]=P.sparks;for(let i=0;i<count;i++){const at=span*(i+r())/count;noise(buf,sr,r,{at,g:g*(.4+r())*(1-at/span*.7),att:.0001,tau:.0012+.0018*r(),type:"bp",f0:(lo+(hi-lo)*r())*Math.min(1.2,p),q:1.8})}}
if(extra){click(buf,sr,r,.095*j(),.09,1900*hz);noise(buf,sr,r,{at:.012,g:.12,att:.004,tau:et*.8*stretch,type:"bp",f0:520*p,q:1.1})}
return buf}
function shot({fam,pitch=1,seed=1,extra=0,burst=0,sr=32000}){
const P=F[fam]||F.pistol,name=F[fam]?fam:"pistol",a=body(name,pitch,seed,extra,sr);
if(!burst)return finish(a,sr,P.drive,P.level);
const b=body(name,pitch*1.05,seed+101,extra,sr),at=Math.round(sr*.045),out=new Float32Array(Math.max(a.length,b.length+at));
out.set(a);for(let i=0;i<b.length;i++)out[at+i]+=.75*b[i];
return finish(out,sr,P.drive,P.level)}
// what you hear when your shot lands. hit: a dull slap into a body; head: a crack and a short metal clank; kill: a heavy thud with a crunch
function confirm({kind,seed=1,sr=32000}){
const r=rng(seed*2654435761+(kind||"").length),j=()=>.93+.14*r();
if(kind==="head"){const buf=new Float32Array(Math.round(sr*.22));
noise(buf,sr,r,{g:1.1,att:.0002,tau:.0025*j(),type:"hp",f0:2600*j()});
noise(buf,sr,r,{g:.6,att:.001,tau:.022,type:"hp",f0:3200});
for(const[f,g,tau,q]of[[1300,.5,.028,2],[2700,.65,.024,2.2],[4600,.5,.016,1.8]])noise(buf,sr,r,{at:.004,g:g*j(),att:.0003,tau:tau*j(),type:"bp",f0:f*j(),q});
thump(buf,sr,{g:.35,f0:180,f1:80,tau:.018});
return finish(buf,sr,1.5,.55)}
if(kind==="kill"){const buf=new Float32Array(Math.round(sr*.4));
noise(buf,sr,r,{g:.7,att:.0002,tau:.004,type:"bp",f0:1800*j(),q:.8});
thump(buf,sr,{g:.95,f0:135*j(),f1:42,fT:.035,tau:.055});
noise(buf,sr,r,{g:1.2*j(),att:.001,tau:.05,f0:2400,f1:300,fT:.035});
for(let i=0;i<7;i++)noise(buf,sr,r,{at:.008+.009*i*j(),g:(.9-.09*i)*(.6+r()),att:.0002,tau:.003,type:"bp",f0:600+1400*r(),q:1.6});
thump(buf,sr,{at:.075,g:.5,f0:95,f1:40,tau:.045});noise(buf,sr,r,{at:.075,g:.45,att:.002,tau:.04,f0:600,f1:150});
return finish(buf,sr,1.6,.74)}
const buf=new Float32Array(Math.round(sr*.18));
noise(buf,sr,r,{g:.7,att:.0003,tau:.008*j(),type:"bp",f0:2300*j(),q:.6});
thump(buf,sr,{g:.8,f0:165*j(),f1:66,tau:.028});
noise(buf,sr,r,{g:1.1*j(),att:.001,tau:.026,f0:1500,f1:350,fT:.03});
return finish(buf,sr,1.2,.46)}
// ---------- parts the other sounds are made of ----------
// small random bursts spread over span seconds: debris, grit, crunching snow, sparks. They fade toward the end
function grains(buf,sr,r,{at=0,span,n,g,lo,hi,tau=.004,q=1.5,type="bp",fade=.7}){
for(let i=0;i<n;i++){const t=span*(i+r())/n;noise(buf,sr,r,{at:at+t,g:g*(.4+r())*(1-t/span*fade),att:.0003,tau:tau*(.7+.6*r()),type,f0:lo+(hi-lo)*r(),q})}}
// a part of an action snapping home: the metal click, the body it sits in and a little weight
function clack(buf,sr,r,at,g,f){click(buf,sr,r,at,g,f);noise(buf,sr,r,{at,g:g*.7,att:.0004,tau:.011,type:"bp",f0:f*.45,q:.6});thump(buf,sr,{at,g:g*.45,f0:220,f1:90,tau:.014})}
// one part sliding against another: noise that swells and moves in pitch
function scrape(buf,sr,r,at,dur,g,f0,f1,q=1.2){noise(buf,sr,r,{at,g,att:dur*.6,tau:dur*.18,type:"bp",f0,f1,fT:dur*.5,q});grains(buf,sr,r,{at:at+dur*.1,span:dur*.8,n:6,g:g*.3,lo:Math.min(f0,f1),hi:Math.max(f0,f1)*1.6,tau:.0025,fade:0})}
// a creature's voice: irregular pulses of noise (a throat never repeats exactly) through formants that move, plus some of the pulses themselves for
// weight. rate = pulses per second from start to end; formants = [from Hz, to Hz, gain, q]
function voice(buf,sr,r,{at=0,dur,rate:[r0,r1],formants,att=.04,rel=.15,g,jit=.3}){
const n=Math.round(dur*sr),ex=new Float32Array(n),len=Math.round(sr*.0065);
for(let t=r()/r0,k=0;t<dur;k++){const from=Math.round(t*sr),amp=(.5+r())*(k&1?.72:1);
for(let i=0;i<len*3&&from+i<n;i++)ex[from+i]+=amp*(r()*2-1)*Math.exp(-i/len);
t+=(1+jit*(r()*2-1))/(r0+(r1-r0)*t/dur)}
const out=new Float32Array(n);
for(const[f0,f1,fg,q]of formants){const k=1/q,shift=.94+.12*r();let s1=0,s2=0,a1=0,a2=0,a3=0;
for(let i=0;i<n;i++){if(!(i&31)){const w=Math.tan(Math.PI*Math.min(sr*.45,(f0+(f1-f0)*i/n)*shift)/sr);a1=1/(1+w*(w+k));a2=w*a1;a3=w*a2}
const v3=ex[i]-s2,v1=a1*s1+a2*v3,v2=s2+a2*s1+a3*v3;s1=2*v1-s1;s2=2*v2-s2;out[i]+=fg*v1*k}}
// a mouth swallows the top: without this the pulses hiss
let lp=0,d1=0,d2=0,pk=1e-9;const c=1-Math.exp(-2*Math.PI*260/sr),dk=1-Math.exp(-2*Math.PI*2600/sr);
for(let i=0;i<n;i++){lp+=c*(ex[i]-lp);d1+=dk*(out[i]+lp*.9-d1);d2+=dk*(d1-d2);const t=i/sr;out[i]=d2*Math.min(1,t/att,(dur-t)/rel);pk=Math.max(pk,Math.abs(out[i]))}
const from=Math.round(at*sr);for(let i=0;i<n&&from+i<buf.length;i++)buf[from+i]+=g*out[i]/pk}
// a horn being blown: lips buzzing near f Hz (never twice the same period) that scoop up into the note, ringing in the bell
function blow(buf,sr,r,{at=0,dur,f,g,att=.08,rel=.3,jit=.028}){
const n=Math.round(dur*sr),ex=new Float32Array(n);
for(let t=r()/f;t<dur;){const from=Math.round(t*sr),P=sr/(f*(1-.08*Math.exp(-t/.07))),amp=.85+.3*r();
for(let i=0;i<P*.6&&from+i<n;i++)ex[from+i]+=amp*(Math.exp(-i/(P*.1))+(r()-.5)*.25);
t+=P/sr*(1+jit*(r()*2-1))}
const out=new Float32Array(n);
for(const[fc,fg,q]of[[430,.85,1.1],[880,.8,2],[1500,.3,2]]){const k=1/q,w=Math.tan(Math.PI*fc*(.96+.08*r())/sr),a1=1/(1+w*(w+k)),a2=w*a1,a3=w*a2;let s1=0,s2=0;
for(let i=0;i<n;i++){const v3=ex[i]-s2,v1=a1*s1+a2*v3,v2=s2+a2*s1+a3*v3;s1=2*v1-s1;s2=2*v2-s2;out[i]+=fg*v1*k}}
let lp=0,d1=0,pk=1e-9;const c=1-Math.exp(-2*Math.PI*300/sr),dk=1-Math.exp(-2*Math.PI*2400/sr);
for(let i=0;i<n;i++){lp+=c*(ex[i]-lp);d1+=dk*(out[i]+lp*.7-d1);const t=i/sr;out[i]=d1*Math.max(0,Math.min(1,t/att,(dur-t)/rel));pk=Math.max(pk,Math.abs(out[i]))}
const from=Math.round(at*sr);for(let i=0;i<n&&from+i<buf.length;i++)buf[from+i]+=g*out[i]/pk}
// the echo off the walls, for the big ones
const room=(buf,sr,r,g,first=.035)=>reflect(buf,sr,r,buf.slice(0,Math.min(buf.length,Math.round(sr*.3))),{n:4,first,gap:.04,g,lp:1400});

// ---------- reload, dry fire and knives, which depend on the weapon ----------
// reload: the mechanical events laid out across the reload time T, per kind of gun. p shifts the pitch of the metal
const RELOAD={
pistol:(buf,sr,r,j,T,p)=>{clack(buf,sr,r,.15*T,.55,2600*p*j());scrape(buf,sr,r,.19*T,.09,.3,1900*p,800*p);clack(buf,sr,r,.58*T,.85,1700*p*j());scrape(buf,sr,r,.8*T,.07,.3,900*p,2600*p);clack(buf,sr,r,.88*T,1,2300*p*j())},
smg:(buf,sr,r,j,T,p)=>{clack(buf,sr,r,.12*T,.55,3000*p*j());scrape(buf,sr,r,.17*T,.09,.3,2400*p,1000*p);clack(buf,sr,r,.6*T,.85,2000*p*j());scrape(buf,sr,r,.77*T,.08,.45,1200*p,3200*p);clack(buf,sr,r,.9*T,1,2700*p*j())},
ar:(buf,sr,r,j,T,p)=>{clack(buf,sr,r,.14*T,.6,1700*p*j());scrape(buf,sr,r,.2*T,.1,.3,1500*p,600*p);click(buf,sr,r,.3*T,.35,2400*p);clack(buf,sr,r,.55*T,.9,1200*p*j());scrape(buf,sr,r,.74*T,.1,.5,900*p,2400*p);clack(buf,sr,r,.88*T,1,1900*p*j());clack(buf,sr,r,.93*T,.6,2500*p*j())},
shot:(buf,sr,r,j,T,p)=>{for(let i=0;i<3;i++){const at=(.14+i*.16)*T*j();scrape(buf,sr,r,at,.07,.28,1400*p,800*p);clack(buf,sr,r,at+.07,.55,(1500+90*i)*p*j())}
scrape(buf,sr,r,.69*T,.09,.55,1500*p,600*p);clack(buf,sr,r,.76*T,.95,1000*p*j());scrape(buf,sr,r,.8*T,.07,.5,700*p,1900*p);clack(buf,sr,r,.86*T,1,1300*p*j())},
snip:(buf,sr,r,j,T,p)=>{click(buf,sr,r,.18*T,.6,3200*p*j());scrape(buf,sr,r,.2*T,.12,.45,1700*p,800*p);clack(buf,sr,r,.3*T,.6,1100*p*j());clack(buf,sr,r,.5*T,.75,1600*p*j());scrape(buf,sr,r,.63*T,.11,.45,800*p,2200*p);clack(buf,sr,r,.8*T,1,1400*p*j());click(buf,sr,r,.92*T,.6,2600*p*j())},
// an energy cell out and in, the charge coming back up as rushing noise
energy:(buf,sr,r,j,T,p)=>{clack(buf,sr,r,.08*T,.8,2200*p*j());noise(buf,sr,r,{at:.1*T,g:.5,att:.01,tau:.06,type:"bp",f0:3200*p,f1:500,fT:.08,q:1.8});clack(buf,sr,r,.45*T,.7,1400*p*j());
noise(buf,sr,r,{at:.5*T,g:.5,att:.3*T,tau:.04,type:"bp",f0:500*p,f1:3800*p,fT:.22*T,q:2});grains(buf,sr,r,{at:.55*T,span:.3*T,n:14,g:.18,lo:2500,hi:7000,tau:.0015,fade:-1});clack(buf,sr,r,.94*T,.9,2900*p*j())},
rail:(buf,sr,r,j,T,p)=>{clack(buf,sr,r,.06*T,.7,1100*p*j());noise(buf,sr,r,{at:.15*T,g:.55,att:.6*T,tau:.04,type:"bp",f0:180*p,f1:2600*p,fT:.4*T,q:1.8});grains(buf,sr,r,{at:.35*T,span:.45*T,n:18,g:.2,lo:1500,hi:6000,tau:.0015,fade:-1});clack(buf,sr,r,.82*T,1,900*p*j());noise(buf,sr,r,{at:.92*T,g:.6,att:.001,tau:.025,type:"hp",f0:3000});click(buf,sr,r,.93*T,.5,2200*p)},
heavy:(buf,sr,r,j,T,p)=>{for(let i=0;i<4;i++)clack(buf,sr,r,(.1+i*.16)*T*j(),.6+.05*i,(800+110*i)*p);noise(buf,sr,r,{at:.2*T,g:.22,att:.05,tau:.09,type:"hp",f0:2800});
scrape(buf,sr,r,.72*T,.11,.5,600*p,1500*p);clack(buf,sr,r,.83*T,.9,700*p*j());clack(buf,sr,r,.9*T,1,500*p*j());thump(buf,sr,{at:.9*T,g:.7,f0:110,f1:44,tau:.05})}
};
// the edge of each kind of blade, added to the swing (and to the throw)
const EDGE={
steel:(buf,sr,r,p,g)=>noise(buf,sr,r,{at:.05,g:.28*g,att:.02,tau:.03,type:"bp",f0:4800*p,q:1.8}),
ring:(buf,sr,r,p,g)=>{noise(buf,sr,r,{at:.04,g:.3*g,att:.004,tau:.07,type:"bp",f0:5600*p,q:2});noise(buf,sr,r,{at:.04,g:.2*g,att:.004,tau:.05,type:"bp",f0:3300*p,q:2})},
curve:(buf,sr,r,p,g)=>noise(buf,sr,r,{at:.04,g:.45*g,att:.02,tau:.028,type:"hp",f0:5200*p}),
shing:(buf,sr,r,p,g)=>{noise(buf,sr,r,{at:.04,g:.5*g,att:.008,tau:.055,type:"hp",f0:4400*p});noise(buf,sr,r,{at:.05,g:.3*g,att:.01,tau:.11,type:"bp",f0:6400*p,f1:5600*p,fT:.08,q:2})},
plasma:(buf,sr,r,p,g)=>{noise(buf,sr,r,{g:.8*g,att:.06,tau:.07,type:"bp",f0:380*p,f1:1700*p,fT:.09,q:2});grains(buf,sr,r,{at:.03,span:.2,n:12,g:.35*g,lo:2000,hi:7000,tau:.0015})},
fire:(buf,sr,r,p,g)=>{noise(buf,sr,r,{g:.9*g,att:.08,tau:.08,f0:900*p,f1:2800*p,fT:.1});grains(buf,sr,r,{at:.05,span:.25,n:14,g:.3*g,lo:1200,hi:5000,tau:.002})},
flip:(buf,sr,r,p,g)=>{for(let i=0;i<3;i++)click(buf,sr,r,.07*i,.4*g,(3000+600*i)*p*.8)},
heavy:(buf,sr,r,p,g)=>{thump(buf,sr,{at:.06,g:.7*g,f0:130*p,f1:50,tau:.05});noise(buf,sr,r,{at:.05,g:.5*g,att:.02,tau:.035,f0:700*p,f1:250})},
void:(buf,sr,r,p,g)=>noise(buf,sr,r,{g:.8*g,att:.05,tau:.1,type:"bp",f0:1100*p,f1:140,fT:.11,q:2.2}),
star:(buf,sr,r,p,g)=>grains(buf,sr,r,{at:.03,span:.22,n:16,g:.3*g,lo:4000*p,hi:9000*p,tau:.006,q:2}),
echo:(buf,sr,r,p,g)=>{noise(buf,sr,r,{at:.12,g:.5*g,att:.04,tau:.03,type:"bp",f0:2600*p,f1:1200*p,fT:.06,q:1.6});noise(buf,sr,r,{at:.2,g:.22*g,att:.03,tau:.025,type:"bp",f0:2000*p,f1:900*p,fT:.05,q:1.6})},
apex:(buf,sr,r,p,g)=>{noise(buf,sr,r,{at:.09,g:.45*g,att:.006,tau:.045,type:"hp",f0:4000*p});grains(buf,sr,r,{at:.05,span:.12,n:8,g:.3*g,lo:3000,hi:8000,tau:.002})}
};
const edge=(o,buf,sr,r,g=1)=>(EDGE[o.kind]||EDGE.steel)(buf,sr,r,o.pitch||1,g);

// every other sound: [seconds, saturation, peak, layers]; seconds and peak may depend on the params
const FX={
reload:[o=>(o.T||1.5)+.2,1.2,.6,(buf,sr,r,j,o)=>(RELOAD[o.kind]||RELOAD.ar)(buf,sr,r,j,o.T||1.5,o.pitch||1)],
// the trigger falling on nothing: a hammer click and its spring; an energy gun fizzles instead
dry:[.16,1.1,.26,(buf,sr,r,j,o)=>{const p=o.pitch||1;
if(o.kind==="energy"){noise(buf,sr,r,{g:.8,att:.002,tau:.02,type:"bp",f0:2800*p*j(),f1:600,fT:.03,q:1.6});grains(buf,sr,r,{at:.01,span:.08,n:7,g:.3,lo:2000,hi:6000,tau:.0015});click(buf,sr,r,.002,.4,2200*p)}
else{clack(buf,sr,r,0,.9,2000*p*j());click(buf,sr,r,.035*j(),.35,3600*p)}}],
// a blade through the air: the swoosh swells, then the edge of that blade. w = weight, heavier is longer and louder
swing:[o=>.34+.12*(o.w||1),1.15,o=>Math.min(.85,.3+.3*(o.w||1)),(buf,sr,r,j,o)=>{const w=o.w||1,p=o.pitch||1,d=.12+.1*w;
noise(buf,sr,r,{g:1,att:d*.55,tau:d*.14,type:"bp",f0:750*p*j(),f1:2800*p,fT:d*.5,q:1.3});noise(buf,sr,r,{at:.02,g:.3,att:d*.45,tau:d*.1,type:"hp",f0:2600*p});noise(buf,sr,r,{g:.3*w,att:d*.6,tau:d*.14,f0:300,f1:600});edge(o,buf,sr,r)}],
// a knife thrown: it spins, so the air comes in pulses
knthrow:[.42,1.2,o=>Math.min(.75,.22+.22*(o.w||1)),(buf,sr,r,j,o)=>{const p=o.pitch||1;
for(let i=0;i<4;i++)noise(buf,sr,r,{at:.055*i*j(),g:1-.16*i,att:.028,tau:.012,type:"bp",f0:(700+350*i)*p*j(),f1:(1400+450*i)*p,fT:.04,q:1.5});edge(o,buf,sr,r,.6)}],
// the blade going in: a thud, a wet cut, a little metal
knhit:[.28,1.4,.45,(buf,sr,r,j,o)=>{const p=o.pitch||1,w=o.w||1;
thump(buf,sr,{g:.8,f0:170/Math.sqrt(w)*j(),f1:55,tau:.034});noise(buf,sr,r,{g:1,att:.001,tau:.03,f0:2400*j(),f1:450,fT:.025});
grains(buf,sr,r,{at:.006,span:.06,n:7,g:.45,lo:600,hi:2400,tau:.003});click(buf,sr,r,.008,.2,2900*p*j());
if(o.kind==="plasma"||o.kind==="void")grains(buf,sr,r,{at:.01,span:.16,n:20,g:.3,lo:2500,hi:8000,tau:.0014})}],
// it stuck in a wall: a thunk, then the handle shivering
stick:[.34,1.3,.32,(buf,sr,r,j,o)=>{const p=o.pitch||1;
noise(buf,sr,r,{g:.8,att:.0002,tau:.006,type:"hp",f0:2200*j()});noise(buf,sr,r,{g:1,att:.001,tau:.018,f0:1500,f1:300,fT:.02});thump(buf,sr,{g:.8,f0:260/Math.sqrt(o.w||1),f1:120,tau:.022});noise(buf,sr,r,{g:.3,att:.001,tau:.016,type:"bp",f0:1500*j(),q:.6});
for(let i=0;i<6;i++)noise(buf,sr,r,{at:.028+.026*i*j(),g:.35*Math.pow(.72,i),att:.004,tau:.007,type:"bp",f0:850*p,q:1.4})}],
// a spent casing on the floor: a few light brass bounces, closer together each time
shell:[.32,1.1,.18,(buf,sr,r,j)=>{let at=0;for(let i=0;i<4;i++){const g=Math.pow(.65,i),f=j();
noise(buf,sr,r,{at,g,att:.0002,tau:.012,type:"bp",f0:3900*f,q:2.2});noise(buf,sr,r,{at,g:g*.7,att:.0002,tau:.008,type:"bp",f0:6200*f,q:2});at+=(.085-.02*i)*j()}}],
// a bullet going past: the air torn open, falling in pitch as it leaves
whizz:[.3,1.3,.34,(buf,sr,r,j)=>{noise(buf,sr,r,{g:1.1,att:.05,tau:.024*j(),type:"bp",f0:5400*j(),f1:700,fT:.055,q:1.7});noise(buf,sr,r,{at:.02,g:.4,att:.04,tau:.03,f0:1600*j(),f1:400,fT:.05});noise(buf,sr,r,{at:.045,g:.3,att:.0005,tau:.004,type:"hp",f0:2500})}],
// a ricochet: the smack on stone and the slug singing off, falling fast
rico:[.34,1.3,.24,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.9,att:.0002,tau:.004,type:"hp",f0:2400*j()});noise(buf,sr,r,{at:.005,g:.8,att:.006,tau:.06*j(),type:"bp",f0:5000*j(),f1:1300,fT:.09,q:2.4});grains(buf,sr,r,{at:.004,span:.07,n:6,g:.3,lo:1500,hi:5000,tau:.0025})}],
// an explosion: the crack, the blast falling away, the ground under it and debris coming down
boom:[1.3,1.7,.92,(buf,sr,r,j)=>{
noise(buf,sr,r,{g:.6,att:.0002,tau:.006*j(),type:"hp",f0:1100*j()});
noise(buf,sr,r,{g:1.2,att:.002,tau:.14*j(),f0:2200*j(),f1:110,fT:.08});
thump(buf,sr,{g:1,f0:95*j(),f1:28,fT:.09,tau:.2*j()});thump(buf,sr,{at:.03,g:.5,f0:58*j(),f1:32,tau:.22});
noise(buf,sr,r,{at:.02,g:.6,att:.03,tau:.2,f0:420*j(),f1:120,fT:.3});
grains(buf,sr,r,{at:.06,span:.7,n:34,g:.16,lo:700,hi:4200,tau:.004});room(buf,sr,r,.3)}],
// footsteps: heel then sole. dirt and floors: a soft thud and a scuff
step:[.18,1.1,.17,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.75,att:.003,tau:.016*j(),f0:520*j(),f1:200,fT:.015});thump(buf,sr,{g:.8,f0:125*j(),f1:58,tau:.018});
noise(buf,sr,r,{at:.004,g:.42,att:.005,tau:.014,type:"bp",f0:1100*j(),q:.5});noise(buf,sr,r,{at:.014*j(),g:.3,att:.006,tau:.012,type:"bp",f0:2800*j(),q:.7});grains(buf,sr,r,{at:.008,span:.04,n:7,g:.2,lo:900,hi:4500,tau:.002})}],
// crates and roofs: a hollow wooden knock
stepw:[.18,1.1,.19,(buf,sr,r,j)=>{const f=j();noise(buf,sr,r,{g:.85,att:.001,tau:.022,type:"bp",f0:350*f,q:.9});noise(buf,sr,r,{g:.8,att:.001,tau:.014,type:"bp",f0:700*f,q:1.1});noise(buf,sr,r,{g:.45,att:.001,tau:.012,type:"bp",f0:1200*j(),q:.6});
noise(buf,sr,r,{g:.25,att:.0003,tau:.004,type:"bp",f0:2100*j(),q:1});thump(buf,sr,{g:.4,f0:165*f,f1:105,tau:.018});noise(buf,sr,r,{at:.04*j(),g:.2,att:.004,tau:.008,type:"bp",f0:560*f,q:2.4})}],
// snow: the crunch of many small grains giving way
steps:[.18,1.15,.36,(buf,sr,r,j)=>{grains(buf,sr,r,{span:.1,n:34,g:.7,lo:1600,hi:6000,tau:.0028,q:1,fade:.5});noise(buf,sr,r,{g:.55,att:.012,tau:.018,type:"bp",f0:2600*j(),q:.7});noise(buf,sr,r,{g:.3,att:.006,tau:.016,f0:500*j()})}],
// landing: both boots, the weight behind them and the gear settling
land:[.36,1.3,.36,(buf,sr,r,j)=>{for(const[at,g]of[[0,1],[.022*j(),.7]]){noise(buf,sr,r,{at,g,att:.002,tau:.032,f0:900*j(),f1:200,fT:.03});thump(buf,sr,{at,g:g*.8,f0:105*j(),f1:45,tau:.04})}
grains(buf,sr,r,{at:.01,span:.09,n:8,g:.2,lo:900,hi:3600,tau:.003});click(buf,sr,r,.05*j(),.12,2400*j());click(buf,sr,r,.085*j(),.08,3200*j())}],
// a jump: the boot pushing off and cloth moving
jump:[.3,1.1,.17,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.6,att:.002,tau:.02,f0:700*j(),f1:250});noise(buf,sr,r,{at:.02,g:.7,att:.06,tau:.035,type:"bp",f0:500*j(),f1:1500,fT:.08,q:1.1});grains(buf,sr,r,{at:.01,span:.08,n:6,g:.15,lo:1800,hi:5000,tau:.003})}],
// the second jump: a burst of air underfoot
djump:[.34,1.2,.26,(buf,sr,r,j)=>{noise(buf,sr,r,{g:1,att:.025,tau:.055*j(),type:"bp",f0:550*j(),f1:3000,fT:.08,q:1.3});noise(buf,sr,r,{g:.3,att:.008,tau:.04,type:"hp",f0:3600*j()});thump(buf,sr,{g:.5,f0:140*j(),f1:60,tau:.03})}],
// you are hit: the blow and a short grunt
hurt:[.32,1.4,.44,(buf,sr,r,j)=>{thump(buf,sr,{g:.8,f0:140*j(),f1:52,tau:.035});noise(buf,sr,r,{g:.9,att:.001,tau:.022,f0:2200*j(),f1:400,fT:.02});
voice(buf,sr,r,{at:.025,dur:.19*j(),rate:[135*j(),95],formants:[[640,520,1,3],[1150,950,.6,3],[2500,2300,.15,2.5]],att:.015,rel:.1,g:.65,jit:.14})}],
// menu clicks: a physical button, a tick over a small low body
ui:[.07,1.1,.36,(buf,sr,r,j)=>{for(const[at,g]of[[0,1],[.016*j(),.45]]){noise(buf,sr,r,{at,g:.7*g,att:.0004,tau:.004,type:"bp",f0:4000*j(),q:.45});
noise(buf,sr,r,{at,g:.9*g,att:.0004,tau:.006,type:"bp",f0:1600*j(),q:.7});noise(buf,sr,r,{at,g:.6*g,att:.0008,tau:.009,type:"bp",f0:420*j(),q:.9})}}],
hover:[.07,1,.13,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.6,att:.0004,tau:.004,type:"hp",f0:3800*j()});noise(buf,sr,r,{g:.8,att:.0008,tau:.008,type:"bp",f0:2500*j(),q:.7})}],
// two ticks, the second higher: a page turning over
tab:[.13,1.1,.4,(buf,sr,r,j)=>{for(const[at,g,f]of[[0,.8,1200],[.048,1,2000]]){noise(buf,sr,r,{at,g,att:.0004,tau:.008,type:"bp",f0:f*j(),q:1.6});noise(buf,sr,r,{at,g:g*.5,att:.0002,tau:.0016,type:"hp",f0:3800});noise(buf,sr,r,{at,g:g*.45,att:.0008,tau:.009,type:"bp",f0:360*j(),q:1.1})}}],
// few rounds left: a dry tick from the magazine; and the slide locking back on an empty one
lastr:[.07,1.1,.13,(buf,sr,r,j)=>{click(buf,sr,r,0,.9,3300*j());noise(buf,sr,r,{g:.5,att:.0002,tau:.003,type:"hp",f0:4000})}],
mclack:[.18,1.2,.29,(buf,sr,r,j)=>{clack(buf,sr,r,0,1,1500*j());click(buf,sr,r,.032*j(),.55,2700*j());noise(buf,sr,r,{at:.002,g:.35,att:.001,tau:.02,type:"bp",f0:620*j(),q:2.2})}],
// ---------- monsters ----------
roar:[1.25,1.6,.7,(buf,sr,r,j)=>{
voice(buf,sr,r,{dur:1.05*j(),rate:[88*j(),54],formants:[[380,620,1,2.6],[900,1100,.8,2.6],[2300,2000,.3,2]],att:.09,rel:.4,g:1,jit:.35});
voice(buf,sr,r,{at:.04,dur:.95,rate:[52*j(),34],formants:[[220,300,1,2],[640,560,.5,2]],att:.12,rel:.4,g:.6,jit:.4});
noise(buf,sr,r,{at:.03,g:.25,att:.2,tau:.16,type:"bp",f0:1500*j(),f1:900,fT:.3,q:.7});thump(buf,sr,{g:.35,f0:90*j(),f1:40,fT:.2,att:.05,tau:.18});room(buf,sr,r,.22,.06)}],
growl:[.6,1.5,.35,(buf,sr,r,j)=>{
voice(buf,sr,r,{dur:.52*j(),rate:[58*j(),44],formants:[[420,340,1,2.8],[1000,820,.6,2.8],[2400,2100,.2,2]],att:.08,rel:.2,g:1,jit:.3});
noise(buf,sr,r,{at:.02,g:.14,att:.12,tau:.07,type:"bp",f0:900*j(),q:.8})}],
// a swipe: three claws through the air, the hit and a snarl
claw:[.34,1.4,.68,(buf,sr,r,j)=>{for(let i=0;i<3;i++)noise(buf,sr,r,{at:.024*i*j(),g:.9-.12*i,att:.012,tau:.016,type:"bp",f0:(4200-500*i)*j(),f1:900,fT:.035,q:1.3});
thump(buf,sr,{at:.06,g:.7,f0:135*j(),f1:55,tau:.035});noise(buf,sr,r,{at:.06,g:.7,att:.001,tau:.025,f0:1800,f1:400});
voice(buf,sr,r,{dur:.2,rate:[105*j(),70],formants:[[700,500,1,2.6],[1500,1100,.6,2.6]],att:.02,rel:.09,g:.45})}],
// the big ones hitting the ground
mslam:[.75,1.6,.76,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.6,att:.0002,tau:.007,type:"hp",f0:1500*j()});thump(buf,sr,{g:1,f0:80*j(),f1:27,fT:.07,tau:.11});
noise(buf,sr,r,{g:1.1,att:.002,tau:.08*j(),f0:1300*j(),f1:120,fT:.06});grains(buf,sr,r,{at:.03,span:.4,n:22,g:.25,lo:500,hi:3200,tau:.004})}],
slam:[1,1.6,.7,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.7,att:.0002,tau:.008,type:"hp",f0:1200*j()});thump(buf,sr,{g:1,f0:115*j(),f1:28,fT:.08,tau:.14});
noise(buf,sr,r,{g:1,att:.002,tau:.11*j(),f0:1100*j(),f1:130,fT:.07});grains(buf,sr,r,{at:.05,span:.55,n:26,g:.22,lo:400,hi:2600,tau:.005});room(buf,sr,r,.28)}],
// climbing out of the ground: earth breaking, then a groan
mrise:[.98,1.4,.72,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.3,att:.18,tau:.08,type:"bp",f0:750*j(),q:.6});noise(buf,sr,r,{g:.9,att:.12,tau:.09,f0:240*j(),f1:620,fT:.3});thump(buf,sr,{g:.5,f0:52*j(),f1:40,att:.1,tau:.12});
grains(buf,sr,r,{span:.55,n:40,g:.35,lo:500,hi:3800,tau:.004,fade:.3});
voice(buf,sr,r,{at:.34,dur:.55*j(),rate:[42*j(),74],formants:[[330,520,1,2.6],[850,1200,.6,2.6],[2200,2300,.2,2]],att:.15,rel:.2,g:.75,jit:.35});noise(buf,sr,r,{at:.5,g:.15,att:.004,tau:.05,type:"hp",f0:3000})}],
// about to strike: a sharp breath in and a short grunt
mwind:[.46,1.3,.27,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.8,att:.2,tau:.035,type:"bp",f0:500*j(),f1:1800,fT:.15,q:1.4});
voice(buf,sr,r,{at:.1,dur:.32*j(),rate:[62*j(),92],formants:[[500,720,1,2.8],[1100,1400,.6,2.8]],att:.1,rel:.1,g:.75})}],
// a spitter lobbing slime: "ptoo", with wet bits
glob:[.3,1.3,.32,(buf,sr,r,j)=>{thump(buf,sr,{g:.5,f0:210*j(),f1:90,tau:.018});noise(buf,sr,r,{g:1,att:.004,tau:.032*j(),type:"bp",f0:1500*j(),f1:420,fT:.03,q:1.3});
grains(buf,sr,r,{at:.008,span:.11,n:9,g:.55,lo:400,hi:1500,tau:.004,q:2});noise(buf,sr,r,{at:.012,g:.25,att:.008,tau:.035,type:"bp",f0:3400*j(),f1:1600,fT:.05,q:1})}],
splat:[.32,1.4,.46,(buf,sr,r,j)=>{thump(buf,sr,{g:.7,f0:190*j(),f1:58,tau:.03});noise(buf,sr,r,{g:1,att:.001,tau:.035*j(),f0:2600*j(),f1:300,fT:.03});
grains(buf,sr,r,{at:.02,span:.17,n:12,g:.5,lo:500,hi:2200,tau:.0045,q:2})}],
// a monster dying: the voice sags and the body drops
mdie:[.65,1.5,.52,(buf,sr,r,j)=>{voice(buf,sr,r,{dur:.44*j(),rate:[88*j(),34],formants:[[720,330,1,2.6],[1500,700,.7,2.6],[2600,1800,.2,2]],att:.02,rel:.2,g:1,jit:.3});
thump(buf,sr,{at:.24,g:.7,f0:110*j(),f1:40,tau:.05});noise(buf,sr,r,{at:.24,g:.65,att:.002,tau:.045,f0:900*j(),f1:180});grains(buf,sr,r,{at:.06,span:.3,n:10,g:.25,lo:500,hi:2400,tau:.004})}],
// the corrupted kind goes harder: deeper, longer, with something boiling off
cdie:[1.2,1.6,.86,(buf,sr,r,j)=>{voice(buf,sr,r,{dur:.85*j(),rate:[72*j(),24],formants:[[560,220,1,2.6],[1150,480,.7,2.6],[2400,1200,.25,2]],att:.02,rel:.4,g:1,jit:.35});
noise(buf,sr,r,{g:.45,att:.01,tau:.16,f0:700*j(),f1:100,fT:.2});grains(buf,sr,r,{at:.08,span:.8,n:44,g:.2,lo:1800,hi:6500,tau:.0025});
thump(buf,sr,{at:.55,g:.9,f0:75*j(),f1:28,tau:.11});noise(buf,sr,r,{at:.55,g:.7,att:.002,tau:.08,f0:800,f1:130});room(buf,sr,r,.2,.07)}],
// an elite arrives: a heavy landing and a deep bellow
elite:[1.1,1.6,.6,(buf,sr,r,j)=>{thump(buf,sr,{g:.8,f0:90*j(),f1:30,fT:.08,tau:.12});noise(buf,sr,r,{g:.7,att:.001,tau:.05,f0:1600*j(),f1:200});
voice(buf,sr,r,{at:.08,dur:.9*j(),rate:[68*j(),46],formants:[[300,460,1,2.8],[760,900,.7,2.8],[2100,1900,.25,2]],att:.12,rel:.35,g:.9,jit:.33});room(buf,sr,r,.25,.07)}],
// ---------- boss specials and the big moments ----------
// graves opening, roots breaking through: three heaves of earth and stones rattling
dig:[1.5,1.5,.82,(buf,sr,r,j)=>{for(let i=0;i<3;i++){noise(buf,sr,r,{at:.3*i*j(),g:.9,att:.08,tau:.075,f0:(850-90*i)*j(),f1:220,fT:.14});noise(buf,sr,r,{at:.3*i*j(),g:.35,att:.05,tau:.06,type:"bp",f0:800*j(),q:.5});noise(buf,sr,r,{at:.3*i*j()+.02,g:.2,att:.04,tau:.07,type:"bp",f0:420*j(),q:.7});thump(buf,sr,{at:.3*i+.05,g:.6,f0:66*j(),f1:34,tau:.09})}
grains(buf,sr,r,{span:1.2,n:56,g:.3,lo:600,hi:4000,tau:.004,fade:.3})}],
// the sky tearing before a laser: rushing air climbing, sparks, a heavy shudder underneath
rift:[1.7,1.5,.84,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.8,att:.9,tau:.1,type:"bp",f0:260*j(),f1:3200,fT:.6,q:1.5});for(let i=0;i<3;i++)noise(buf,sr,r,{at:.4*i,g:.6,att:.2,tau:.07,type:"bp",f0:450*j(),f1:2400,fT:.2,q:1.8});
grains(buf,sr,r,{at:.2,span:1.2,n:44,g:.22,lo:2000,hi:7500,tau:.002,fade:-1});thump(buf,sr,{g:.8,f0:50*j(),f1:30,fT:.6,att:.3,tau:.2});noise(buf,sr,r,{g:.5,att:.4,tau:.18,f0:170,f1:260})}],
// a corrupted wave begins: the ground rumbling up into one great hit
cstart:[2.45,1.5,.88,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.8,att:1.5,tau:.08,f0:150*j(),f1:700,fT:1});noise(buf,sr,r,{g:.6,att:1.6,tau:.05,type:"bp",f0:250*j(),f1:2200,fT:1.1,q:1.3});
let at=.1;for(let i=0;i<7;i++){thump(buf,sr,{at,g:.3+.07*i,f0:80*j(),f1:36,tau:.05});at+=(.34-.035*i)*j()}
thump(buf,sr,{at:1.68,g:1.1,f0:100*j(),f1:26,fT:.1,tau:.16});noise(buf,sr,r,{at:1.68,g:1,att:.002,tau:.11,f0:1800*j(),f1:120,fT:.08});room(buf,sr,r,.2,.08)}],
// your death: the blow, everything falling away, two last heartbeats
// the wave's war horn: two players a fifth apart, their breath and the valley answering
horn:[1.25,1.5,.66,(buf,sr,r,j)=>{const f=110*(.97+.06*r());blow(buf,sr,r,{dur:.95,f,g:1});blow(buf,sr,r,{at:.03,dur:.9,f:f*1.5,g:.45,att:.11});
noise(buf,sr,r,{g:.12,att:.05,tau:.35,type:"bp",f0:1300*j(),q:.6});room(buf,sr,r,.2,.09)}],
// air swelling and climbing toward the wave
riser:[1.05,1.3,.45,(buf,sr,r,j)=>{noise(buf,sr,r,{g:.9,att:.86,tau:.025,type:"bp",f0:260*j(),f1:5200*j(),fT:1.3,q:1.2});
noise(buf,sr,r,{g:.35,att:.88,tau:.02,type:"hp",f0:900*j(),f1:6000,fT:1.4});noise(buf,sr,r,{g:.45,att:.8,tau:.04,f0:120*j(),f1:420,fT:.8})}],
// speed pickup: two quick rushes of air, the second higher, and a glitter
spd:[.42,1.2,.45,(buf,sr,r,j)=>{noise(buf,sr,r,{g:1,att:.07,tau:.035*j(),type:"bp",f0:600*j(),f1:3200,fT:.09,q:1.4});
noise(buf,sr,r,{at:.09,g:.7,att:.05,tau:.04,type:"bp",f0:1100*j(),f1:5200,fT:.08,q:1.3});grains(buf,sr,r,{at:.08,span:.18,n:9,g:.22,lo:4000,hi:8500,tau:.004,q:2})}],
dth:[1.65,1.4,.8,(buf,sr,r,j)=>{thump(buf,sr,{g:.9,f0:130*j(),f1:28,fT:.12,tau:.18});noise(buf,sr,r,{g:.9,att:.001,tau:.04,f0:2400,f1:300});
noise(buf,sr,r,{at:.02,g:.8,att:.03,tau:.27*j(),type:"bp",f0:1800*j(),f1:110,fT:.35,q:1.4});for(const[at,g]of[[.75,.55],[.98,.38],[1.2,.3]])thump(buf,sr,{at:at*j(),g,f0:66,f1:38,tau:.05})}],
// a grenade leaving the hand: the pin, the lever, then the arm through the air. No boom: that comes when it lands
toss:[.36,1.1,.42,(buf,sr,r,j)=>{
click(buf,sr,r,0,.5,3400*j());click(buf,sr,r,.045*j(),.35,2300*j());
noise(buf,sr,r,{at:.06,g:.7,att:.08,tau:.045*j(),type:"bp",f0:450*j(),f1:1900,fT:.09,q:1.1});
noise(buf,sr,r,{at:.08,g:.18,att:.05,tau:.04,type:"hp",f0:3000})}],
// the boss spitting a ring of slime: a wet throat slap, bubbles bursting and the spray
spit:[.55,1.35,.6,(buf,sr,r,j)=>{
thump(buf,sr,{g:.45,f0:170*j(),f1:60,tau:.045});
noise(buf,sr,r,{g:1,att:.004,tau:.065*j(),f0:2600*j(),f1:280,fT:.05,q:1.6});
for(let i=0;i<14;i++)noise(buf,sr,r,{at:.01+.016*i*j(),g:(.8-.045*i)*(.5+r()),att:.001,tau:.006,type:"bp",f0:350+900*r(),q:1.6});
noise(buf,sr,r,{at:.02,g:.3,att:.02,tau:.07,type:"bp",f0:3800*j(),f1:1500,fT:.08,q:1})}],
// the boss staggering: its armour cracks, it drops, groans as it sags and a knee hits the floor
stun:[1.15,1.5,.82,(buf,sr,r,j)=>{
noise(buf,sr,r,{g:1,att:.0002,tau:.006*j(),type:"hp",f0:1400*j()});
for(let i=0;i<5;i++)click(buf,sr,r,.004+.022*i*j(),.55-.08*i,1100+1800*r());
thump(buf,sr,{g:.8,f0:110*j(),f1:34,fT:.08,tau:.15});
noise(buf,sr,r,{g:1,att:.002,tau:.1,f0:1800*j(),f1:220,fT:.08});
for(let i=0;i<6;i++)noise(buf,sr,r,{at:.16+.1*i*j(),g:(.75-.07*i)*j(),att:.05,tau:.045,type:"bp",f0:(620-60*i)*j(),f1:440-45*i,q:1.6});
thump(buf,sr,{at:.62,g:.5,f0:85*j(),f1:36,tau:.06});noise(buf,sr,r,{at:.62,g:.45,att:.001,tau:.05,f0:900,f1:200})}],
// the boss charging: air pushed ahead of it, rising as it comes, over three quickening footfalls
dash:[.8,1.4,.72,(buf,sr,r,j)=>{
noise(buf,sr,r,{g:1.1,att:.3,tau:.09*j(),type:"bp",f0:220*j(),f1:2400,fT:.22,q:.9});
noise(buf,sr,r,{g:.35,att:.2,tau:.1,f0:420*j(),f1:250});
let at=0;for(let i=0;i<3;i++){thump(buf,sr,{at,g:.45+.08*i,f0:120*j(),f1:44,tau:.035});noise(buf,sr,r,{at,g:.35+.06*i,att:.001,tau:.018,f0:1400*j(),f1:400});at+=(.15-.02*i)*j()}}]
};
// o may carry kind (reload, dry and knives), T (reload seconds), pitch and w (knife weight)
function fx(name,o={}){
const{seed=1,sr=32000}=o,[len,drive,level,layers]=FX[name],r=rng(seed*40503+name.length*977+name.charCodeAt(0)),j=()=>.92+.16*r(),val=v=>typeof v==="function"?v(o):v;
const buf=new Float32Array(Math.round(sr*val(len)));
layers(buf,sr,r,j,o);
return finish(buf,sr,drive,val(level))}
// ----- map beds: one quiet loop of the place behind the fight -----
const BEDMAPS={meadow:"forest",sunset:"wind",frost:"wind",neon:"city",desert:"wind",autumn:"forest",toxic:"swamp",ruin:"temple",
lv_hollow:"swamp",lv_dunes:"wind",lv_corrupt:"forge",lv_spire:"city",lv_frost:"wind",lv_swamp:"swamp",lv_forge:"forge",lv_temple:"temple"};
const bedFor=map=>BEDMAPS[map]||"wind";
// a slow rise and fall around 1 that comes round exactly with the loop: whole cycles only. parts = [cycles, depth]
function swell(r,secs,parts){const p=parts.map(([n,d])=>[2*Math.PI*n/secs,d,r()*2*Math.PI]);return t=>p.reduce((v,[w,d,ph])=>v+d*Math.sin(w*t+ph),1)}
// a band of noise that never stops, added over the whole buffer; the cutoff f and the loudness am may follow swells
function*wash(buf,sr,r,{type="lp",f,q=.7,g,am}){
const k=1/q,level=t=>g*(am?Math.max(0,am(t)):1);let s1=0,s2=0,a1=0,a2=0,a3=0,e=level(0),de=0;
for(let i=0;i<buf.length;i++){
if(i&&!(i&65535))yield; // a whole layer is too long for one slice on a slow device
if(!(i&63)){const hz=Math.min(sr*.45,typeof f==="function"?f(i/sr):f),w=Math.tan(Math.PI*hz/sr);a1=1/(1+w*(w+k));a2=w*a1;a3=w*a2;
const c=Math.pow(Math.max(.015,Math.min(1,type==="lp"?2*hz/sr:type==="bp"?3*hz/(q*sr):1)),-.4);de=(level((i+64)/sr)*c-e)/64;if(!i){e=level(0)*c;de=0}}
e+=de;const x=r()*2-1,v3=x-s2,v1=a1*s1+a2*v3,v2=s2+a2*s1+a3*v3;s1=2*v1-s1;s2=2*v2-s2;
buf[i]+=e*(type==="lp"?v2:type==="bp"?v1*k:x-k*v1-v2)}}
// per kind: washes = the continuous layers; events = [how many per loop, seconds each, draw(buf,sr,r)], spread over the loop
const BED={
// gusting wind: a body whose pitch rises with its strength, ground rumble, a thin whistle that only the gusts bring, dry hiss
wind:(r,S)=>{const a=swell(r,S,[[1,.3],[3,.25],[7,.1]]),b=swell(r,S,[[2,.35],[5,.2]]),gust=t=>a(t)*a(t);
return{washes:[{type:"bp",f:t=>430*a(t),q:.8,g:1,am:gust},{f:150,g:.55,am:b},{type:"bp",f:t=>880*b(t),q:5,g:.14,am:t=>gust(t)*gust(t)*.6},{type:"hp",f:3200,g:.035,am:gust}],events:[]}},
// leaves in a light breeze and a few birds some way off (their whistles are swept bands of noise, not tones)
forest:(r,S)=>{const a=swell(r,S,[[1,.35],[3,.2]]),b=swell(r,S,[[2,.45],[7,.25],[13,.15]]);
return{washes:[{f:380,g:.7,am:a},{type:"bp",f:t=>2500*(.8+.2*b(t)),q:.6,g:.2,am:t=>a(t)*b(t)},{type:"bp",f:850,q:.7,g:.2,am:a}],events:[
[6,.9,(buf,sr,r)=>{const f=2300+1900*r(),up=(r()<.5?.62:1.35)+.2*r(),g=.4+.5*r();for(let i=0,at=0,n=2+(r()*3|0);i<n;i++){noise(buf,sr,r,{at,g,att:.016,tau:.022,type:"bp",f0:f*(.95+.1*r()),f1:f*up,fT:.028,q:10});at+=.09+.07*r()}}],
[5,.6,(buf,sr,r)=>grains(buf,sr,r,{span:.45,n:18,g:.16,lo:1800,hi:6000,tau:.004,q:1,fade:0})]]}},
// still, heavy air over water: crickets in short runs, frogs, gas coming up through the mud
swamp:(r,S)=>{const a=swell(r,S,[[1,.3],[4,.2]]),b=swell(r,S,[[3,.4],[8,.2]]);
return{washes:[{f:250,g:.8,am:a},{type:"bp",f:700,q:.6,g:.16,am:a},{type:"bp",f:4300,q:3,g:.035,am:b}],events:[
[9,.6,(buf,sr,r)=>{const f=3900+900*r(),g=.3+.4*r();for(let i=0,n=3+(r()*5|0);i<n;i++)noise(buf,sr,r,{at:i*(.04+.004*r()),g,att:.004,tau:.005,type:"bp",f0:f,q:10})}],
[4,.9,(buf,sr,r)=>{const p=.8+.45*r(),g=.2+.1*r(),two=r()<.6;for(let i=0;i<(two?2:1);i++)voice(buf,sr,r,{at:i*(.3+.08*r()),dur:.16+.1*r(),rate:[34*p,26*p],formants:[[560*p,400*p,1,3.5],[1350*p,1000*p,.4,4]],att:.025,rel:.07,g})}],
[7,.3,(buf,sr,r)=>noise(buf,sr,r,{g:.8+.6*r(),att:.012,tau:.02,type:"bp",f0:220+120*r(),f1:650,fT:.05,q:7})]]}},
// a furnace: deep rumble, a flickering roar, the crackle of embers, now and then iron a long way off
forge:(r,S)=>{const a=swell(r,S,[[1,.25],[4,.18]]),b=swell(r,S,[[7,.18],[17,.14],[29,.1]]);
return{washes:[{f:120,g:1,am:a},{type:"bp",f:t=>400*b(t),q:.6,g:.4,am:t=>a(t)*b(t)},{type:"hp",f:2600,g:.02,am:b}],events:[
[22,.25,(buf,sr,r)=>grains(buf,sr,r,{span:.16,n:3+(r()*4|0),g:.4+1.2*r()*r(),lo:1400,hi:5500,tau:.0016,q:1,fade:.3})],
[6,.35,(buf,sr,r)=>{const g=.25+.2*r();thump(buf,sr,{g,f0:110+40*r(),f1:48,att:.012,tau:.035});noise(buf,sr,r,{g:g*1.6,att:.01,tau:.03,f0:420,f1:150})}],
[2,1.2,(buf,sr,r)=>{const g=.09+.05*r();clack(buf,sr,r,.005,g,650+350*r());noise(buf,sr,r,{at:.008,g,att:.002,tau:.09,type:"bp",f0:1100+500*r(),q:14});room(buf,sr,r,.6,.09)}]]}},
// a stone hall: hollow air moving through it and water dripping, each drop answering from the walls
temple:(r,S)=>{const a=swell(r,S,[[1,.35],[3,.2]]),b=swell(r,S,[[2,.45],[5,.2]]);
return{washes:[{type:"bp",f:t=>210*(.85+.15*a(t)),q:2.2,g:.7,am:a},{type:"bp",f:t=>470*(.9+.1*b(t)),q:3,g:.28,am:b},{f:110,g:.5,am:a},{type:"bp",f:1900,q:.5,g:.04,am:b}],events:[
[8,1,(buf,sr,r)=>{const f=800+1100*r(),g=1+1.4*r()*r();noise(buf,sr,r,{g,att:.002,tau:.016,type:"bp",f0:f,f1:f*2,fT:.018,q:4});reflect(buf,sr,r,buf.slice(0,Math.round(sr*.12)),{n:4,first:.13,gap:.14,g:.45,lp:2600})}]]}},
// a city at night from a rooftop: traffic far below, a car going by, something knocking in the wind
city:(r,S)=>{const a=swell(r,S,[[1,.3],[2,.2],[5,.1]]),b=swell(r,S,[[3,.3],[7,.15]]);
return{washes:[{f:210,g:.9,am:a},{type:"bp",f:t=>520*(.85+.15*b(t)),q:.8,g:.25,am:b},{type:"hp",f:3000,g:.018,am:a}],events:[
[3,3.6,(buf,sr,r)=>noise(buf,sr,r,{g:.6+.3*r(),att:1.3+.4*r(),tau:.32,type:"bp",f0:380,f1:750+300*r(),fT:1.1,q:1})],
[4,.7,(buf,sr,r)=>{const g=.12+.1*r();noise(buf,sr,r,{g,att:.002,tau:.02,type:"bp",f0:700+900*r(),q:3});noise(buf,sr,r,{at:.09+.05*r(),g:g*.6,att:.002,tau:.018,type:"bp",f0:600+700*r(),q:3});room(buf,sr,r,.5,.07)}]]}}
};
// bedSteps: the loop built a layer at a time (a generator, so the game can slice it); returns the samples. Everything wraps: washes are crossfaded
// end into start, events that run past the end come round to the start, and the swells hold whole cycles.
function*bedSteps(kind,{seed=1,sr=32000,secs=10}={}){
const name=BED[kind]?kind:"wind",r=rng(seed*69069+name.length*811+name.charCodeAt(0)*31+name.charCodeAt(1)),n=Math.round(sr*secs),x=Math.round(sr*.8),P=BED[name](r,secs);
const long=new Float32Array(n+x);
for(const w of P.washes){yield*wash(long,sr,r,w);yield}
const out=long.slice(0,n);
for(let i=0;i<x;i++){const a=i/x*Math.PI/2;out[i]=long[n+i]*Math.cos(a)+long[i]*Math.sin(a)}
for(const[count,len,draw]of P.events){const from=r()*secs;for(let e=0;e<count;e++){
const one=new Float32Array(Math.round(sr*len)),at=Math.round((from+secs*(e+.8*r())/count)*sr),fade=Math.round(sr*.01);draw(one,sr,r);
for(let i=0;i<one.length;i++)out[(at+i)%n]+=one[i]*Math.min(1,(one.length-1-i)/fade);yield}}
// cut what is below hearing, going round twice so the filter meets the start the way it left the end
const hp=Math.exp(-2*Math.PI*35/sr),low=new Float32Array(n);let x1=out[n-1],y=0,sq=0;
for(let pass=0;pass<2;pass++)for(let i=0;i<n;i++){y=hp*(y+out[i]-x1);x1=out[i];low[i]=y}
yield;
for(let i=0;i<n;i++)sq+=low[i]*low[i];
// level: every bed at the same loudness, its rare tall peaks rounded off
const gain=BED_RMS/Math.sqrt(sq/n||1),knee=.11,top=.2;
for(let i=0;i<n;i++){const v=low[i]*gain,m=Math.abs(v);low[i]=m<=knee?v:Math.sign(v)*(knee+(top-knee)*Math.tanh((m-knee)/(top-knee)))}
// turn the loop so that it starts where the wave is near zero and barely moving
let cut=0,best=Infinity;for(let i=0;i<n;i++){const a=low[(i+n-1)%n],b=low[i],c=Math.abs(a)+Math.abs(b)+Math.abs(b-a);if(c<best){best=c;cut=i}}
out.set(low.subarray(cut));out.set(low.subarray(0,cut),n-cut);
return out}
function bed(kind,o){const it=bedSteps(kind,o);let s=it.next();while(!s.done)s=it.next();return s.value}
return{shot,confirm,fx,bed,bedSteps,bedFor,bedMaps:BEDMAPS,families:Object.keys(F),fxNames:Object.keys(FX)}})();
if(typeof module!=="undefined"&&module.exports)module.exports=SfxSynth;
