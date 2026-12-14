"use strict";
// ---------- pause screen behaviour: settings tabs, press-again confirm, focus trap, run line, resume countdown ----------
// js/05-player-input.js owns pausing and resuming (pauseGame, resume, leaveMatch, restartMatch) and calls in here; the markup is #ps in index.html.
// Leave match and Restart run go through one confirm: the first press arms the button for 3 s, a second press confirms only after a 400 ms guard,
// so a double click or a held Enter never leaves a match (confirmGate). Any other click, a tab change or closing the menu disarms it.
// The pure helpers are exported for tests/ui-pause.test.cjs, which runs this file in a sandbox with no document (same guard as js/10e-menu-nav.js).
const PauseUI=(()=>{
const TABS=["controls","audio","display"],GUARD=400,WINDOW=3000;
// armed at armedAt: inside the guard a press is ignored (a double click), after the window the arm has lapsed, in between it confirms
function confirmGate(armedAt,now,{guard=GUARD,window:win=WINDOW}={}){const d=now-armedAt;return d<guard?"ignore":d>win?"expired":"confirm"}
// the tab to move to for an arrow, Home or End key; any other key keeps the current one
function nextTab(keys,cur,key){const n=keys.length,i=keys.indexOf(cur);if(!n)return cur;
if(key==="ArrowRight")return keys[(i+1)%n];
if(key==="ArrowLeft")return keys[i<=0?n-1:i-1];
if(key==="Home")return keys[0];
if(key==="End")return keys[n-1];
return cur}
// focus index after Tab (shift: Shift+Tab) in a list of n controls; a current index outside the list goes to the first, or the last with shift
function trapIndex(n,cur,shift){if(!(n>0))return -1;if(!(cur>=0&&cur<n))return shift?n-1:0;return shift?(cur-1+n)%n:(cur+1)%n}
const fin=v=>typeof v==="number"&&Number.isFinite(v);
// "Monster Rush · Wave 7 · 41 kills · 5:12": only the fields that are really known, never NaN or undefined
function runLine(info){const i=info||{},p=[];
if(typeof i.mode==="string"&&i.mode.trim())p.push(i.mode.trim());
if(fin(i.wave)&&i.wave>0)p.push("Wave "+Math.floor(i.wave));
if(fin(i.score)&&i.score>=0)p.push("Score "+Math.floor(i.score));
if(fin(i.kills)&&i.kills>=0){const k=Math.floor(i.kills);p.push(k+(k===1?" kill":" kills"))}
if(fin(i.time)&&i.time>0){const t=Math.floor(i.time),s=t%60;p.push(Math.floor(t/60)+":"+(s<10?"0":"")+s)}
return p.join(" · ")}
if(typeof document==="undefined"){const api={confirmGate,nextTab,trapIndex,runLine,TABS,GUARD,WINDOW};if(typeof module!=="undefined")module.exports=api;return api}

const $p=id=>document.getElementById(id),html=document.documentElement;
const ST=()=>typeof state==="undefined"?"":state;
const visible=n=>!!(n.offsetWidth||n.offsetHeight||n.getClientRects().length);
let tabNow="controls",armed=null,armT=0,cdOn=false,lastKey=false;

// ---- the polite status line (#ps-live sits outside #ps so it still speaks after the menu closes) ----
function live(msg){const l=$p("ps-live");if(l)l.textContent=msg||""}

// ---- press again to confirm ----
const labelEl=b=>b&&b.querySelector("span");
function disarm(){clearTimeout(armT);armT=0;if(!armed)return;const a=armed;armed=null;a.btn.classList.remove("arm");const s=labelEl(a.btn);if(s)s.textContent=a.label;live("")}
function arm(btn,armedLabel,fn,say){
if(!btn)return;const now=performance.now();
if(armed&&armed.btn===btn){const g=confirmGate(armed.at,now);if(g==="ignore")return;if(g==="confirm"){disarm();fn();return}}
disarm(); // lapsed (expired) or another button was armed: start again from idle
const s=labelEl(btn);armed={btn,at:now,label:s?s.textContent:""};
btn.classList.add("arm");if(s)s.textContent=armedLabel;live(say||armedLabel);
armT=setTimeout(disarm,WINDOW)}
// in a party the host's Leave match ends the match for everyone (Net.exitMatch broadcasts "back"): the armed label says so
function hostEnds(){try{return!!(PT.on&&typeof Net!=="undefined"&&Net.ready&&Net.state==="hosting")}catch(e){return false}}
function askLeave(fn){const host=hostEnds();
arm($p("pleave"),host?"Press again to end for everyone":"Press again to leave",fn,
host?"Press Leave match again within 3 seconds to confirm. This ends the match for everyone.":"Press Leave match again within 3 seconds to leave.")}
function askRestart(fn){arm($p("prestart"),"Press again to restart",fn,"Press Restart run again within 3 seconds to confirm. Your current run is lost.")}

// ---- settings tabs: only panels hide and show, every input stays in the DOM ----
function tab(key,focus){if(!TABS.includes(key))return;disarm();tabNow=key;
for(const k of TABS){const on=k===key,t=$p("ps-tab-"+k),p=$p("ps-pan-"+k);
if(t){t.setAttribute("aria-selected",on?"true":"false");t.tabIndex=on?0:-1;t.classList.toggle("on",on)}
if(p)p.hidden=!on}
if(focus){const t=$p("ps-tab-"+key);if(t)t.focus({preventScroll:true})}}

// ---- the run line under the title ----
function gather(){const i={};
try{i.mode=BigMap.info()[0]}catch(e){}
try{if(!PT.on&&!CustomBattle.active){
if(mode==="waves")i.wave=wave;
if(mode==="waves"||mode==="duel"||mode==="gg"||mode==="duel1")i.kills=kills;
if(mode==="duel"||mode==="duel1"||mode==="range")i.score=myS;
if(mode==="parkour"&&PK&&PK.st)i.time=PK.st.t}}catch(e){}
return i}
function paintRun(){const el=document.querySelector("#ps .prun");if(el)el.textContent=runLine(gather())}

// ---- the resume countdown: #ps-cd, numerals fed from the existing freeze tick (js/07-actions-update-hud.js), no timer of its own ----
function num(t){const el=$p("ps-cd"),n=el&&el.querySelector(".cd-n");if(!n||n.textContent===t)return;n.textContent=t;n.classList.remove("pop");void n.offsetWidth;n.classList.add("pop")}
function end(){cdOn=false;const el=$p("ps-cd");if(!el)return;el.classList.add("hid");const n=el.querySelector(".cd-n");if(n)n.textContent=""}
function begin(){const el=$p("ps-cd");if(!el)return;cdOn=true;el.classList.remove("hid");num("3");live("Resuming in 3 seconds.")}
// true while the countdown owns the numerals (the caller then skips its own flash); 0 and "Go" end it
function count(c){if(!cdOn)return false;if(!c||c==="Go"){end();return false}num(String(c));return true}

// ---- opening and closing ----
function open(kb){disarm();end();tab(tabNow);
const r=document.querySelector('#ps [data-a="resume"]');
if(r){const ring=!!kb||lastKey||html.classList.contains("pad");try{r.focus({preventScroll:true,focusVisible:ring})}catch(e){r.focus()}}
try{MenuNav.poke()}catch(e){}}
function close(){disarm();live("")}
// Resume hides the menu while focus is on its button: put it back where the player was (the power-up picker's first card, the custom battle panel)
function restore(kind){const el=kind==="puov"?document.querySelector("#puov .puc"):document.querySelector("#custom-battle-ui button:not([disabled])");if(el&&visible(el))try{el.focus({preventScroll:true})}catch(e){}}

// ---- Tab stays inside the dialog (inside the map while it is open) ----
function trap(e){
if(e.key!=="Tab"||e.ctrlKey||e.metaKey||e.altKey||ST()!=="pause")return false;
const map=$p("mapov"),ps=$p("ps"),root=map&&!map.classList.contains("hid")?map:ps;
if(!root||root.classList.contains("hid"))return false;
const list=typeof MenuNav!=="undefined"?MenuNav.focusOrder(root,visible):[...root.querySelectorAll("button,input,select,[tabindex]")].filter(visible);
e.preventDefault();
const to=trapIndex(list.length,list.indexOf(document.activeElement),e.shiftKey);
if(to>=0)list[to].focus({preventScroll:true});
return true}

// ---- focus follows the map: into it when it opens, back to the Map button when it closes ----
function mapSync(){const m=$p("mapov"),was=!!m&&!m.classList.contains("hid");
setTimeout(()=>{const now=!!m&&!m.classList.contains("hid");if(now===was||ST()!=="pause")return;
const b=now?m.querySelector('[data-a="mapx"]'):document.querySelector('#ps [data-a="mapo"]');if(b)b.focus({preventScroll:true})},0)}

// ---- wiring ----
addEventListener("keydown",e=>{
if(e.isTrusted)lastKey=true;
if(ST()!=="pause")return;
if(trap(e))return;
// a held Enter must not confirm the armed button through key repeat (the first repeat arrives after about 500 ms, past the guard)
if(e.repeat&&armed&&e.target===armed.btn&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.stopPropagation();return}
if(!e.repeat&&(e.code==="KeyM"||e.code==="Escape")){if(e.code==="KeyM")disarm();mapSync()}},true);
addEventListener("pointerdown",()=>{lastKey=false},true);
document.addEventListener("click",e=>{
const t=e.target&&e.target.closest?e.target.closest("[data-a]"):null;
if(t&&(t.dataset.a==="mapo"||t.dataset.a==="mapx"))mapSync();
// any click that is not on the armed button disarms it
if(armed&&!armed.btn.contains(e.target))disarm()},true);
document.addEventListener("input",e=>{if(armed&&e.target&&e.target.closest&&e.target.closest("#ps"))disarm()},true);
{const tl=$p("ps-tabs");
if(tl)tl.addEventListener("keydown",e=>{
if(!/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)||e.ctrlKey||e.metaKey||e.altKey)return;
const cur=e.target&&e.target.dataset&&e.target.dataset.v||tabNow,to=nextTab(TABS,cur,e.key);
e.preventDefault();tab(to,true)})}
tab(tabNow);

const api={open,close,restore,tab,arm,disarm,trap,runLine:paintRun,askLeave,askRestart,begin,count,end,confirmGate,nextTab,trapIndex,fmtRun:runLine,get armed(){return!!armed},get tabNow(){return tabNow}};
window.PauseUI=api;
return api})();
