"use strict";
// Pure performance rules, kept free of the page so tests/perf-policy.test.cjs can load this file on its own. A classic script (no import/export): it only assigns the global
// PerfPolicy, which js/10-ui-pages.js (the settings list) and js/11-main-loop.js (frame cap, auto-quality, shadow cadence, lobby pause) read.
const PerfPolicy=(()=>{
const SCALE_GAP_MS=3000;
// what is saved in opt.fps: "none" (chosen: no limit), 30 or 60, or nothing/anything else = Default. Older saves wrote a number, 0 or "" for "no limit"; those now read as Default.
// Default is the device's own choice: 60 on a touch phone (it halves the work of a 120 Hz screen), no limit on a computer, which is what it always was.
function fpsSetting(opt){const f=opt&&opt.fps;if(f==="none")return"none";const n=typeof f==="number"?f:typeof f==="string"&&f.trim()!==""?Number(f):NaN;return n===30||n===60?n:""}
// the value the settings list shows for what is saved, and what the list stores back: "" (Default) deletes the key
function fpsOption(opt){return String(fpsSetting(opt))}
function fpsFromSelect(v){return v==="none"?"none":v==="30"?30:v==="60"?60:undefined}
// 0 means no cap. The battery saver wins over everything (always on, or auto while the battery is low) unless it is off.
function fpsCap({opt,battLow,touch,tierName}={}){
const o=opt||{};
if(o.bsave==="on"||(o.bsave!=="off"&&battLow))return 30;
const s=fpsSetting(o);
if(s==="none")return 0;
if(s)return s;
return touch?(/^potato/i.test(String(tierName||""))?30:60):0}
// frame limiter: p is {next:0}; returns true when this display refresh should run a frame. The next due time moves on by one whole interval (not "now + interval"), so a screen whose
// refresh does not divide the cap (90 or 144 Hz with a 60 cap) still averages the cap instead of falling to 45 or 48, and a stall (a hidden tab) never leads to a burst of catch-up frames.
// 2 ms of slack lets a refresh that arrives a hair early count. No cap: always true.
function pace(p,now,fcap){
if(!fcap){p.next=0;return true}
const iv=1000/fcap;
if(now<p.next-2)return false;
p.next=now-p.next>iv?now+iv:p.next+iv;
return true}
// the lowest render scale auto-quality may step down to before it drops a whole level
function scaleFloor({touch}={}){return touch?.5:.7}
// the shadow map is redrawn every Nth frame: every frame on a computer's Ultra High and High (as it always was), every other on Medium, every third on a phone.
// Low and Potato draw no shadows, so their number only has to match what the loop did before. An unknown tier counts as the best one, so a shadow is never stale.
function shadowEvery({tierName,touch}={}){
if(touch)return 3;
const t=String(tierName||"");
return /^(medium|low|potato)/i.test(t)?2:1}
// auto-quality hysteresis: a REVERSAL (a step up right after a step down, or the other way round) waits at least 3 s, so one slow patch cannot step the resolution down and up again within
// a few frames. A step the same way as the last one (prevDir === dir, -1 down / +1 up) and the very first step (prevDir 0) are never held back, so a struggling phone still goes down at the controller's own pace.
function scaleStepAllowed(now,last,prevDir,dir){return !prevDir||prevDir===dir||now-last>=SCALE_GAP_MS}
// alpha of a computed CSS colour, or NaN when it cannot be read
function alphaOf(c){
if(typeof c!=="string")return NaN;
const s=c.trim().toLowerCase();
if(s==="transparent")return 0;
const m=/^(rgba?|hsla?|color)\(([^)]*)\)$/.exec(s);
if(!m)return NaN;
const b=m[2];let a;
if(b.includes("/"))a=b.split("/")[1];
else if(m[1]==="rgba"||m[1]==="hsla"){const p=b.split(",");a=p.length>3?p[3]:"1"}
else a="1";
a=a.trim();
const n=a.endsWith("%")?parseFloat(a)/100:parseFloat(a);
return isFinite(n)?n:NaN}
// true only when a page's computed style hides the canvas behind it: an opaque flat colour, no gradient, not faded. Anything unreadable counts as see-through, so the world keeps drawing.
function coversCanvas(cs){
if(!cs||cs.backgroundImage!=="none")return false;
const op=cs.opacity==null||cs.opacity===""?1:parseFloat(cs.opacity);
return alphaOf(cs.backgroundColor)>=.98&&op>=.98}
return{SCALE_GAP_MS,fpsSetting,fpsOption,fpsFromSelect,fpsCap,scaleFloor,shadowEvery,scaleStepAllowed,coversCanvas,pace}})();
