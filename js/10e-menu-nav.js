"use strict";
// ---------- keyboard and gamepad navigation for the lobby and the pages ----------
// Q/E (LB/RB) step the top-bar tabs, the arrow keys (d-pad, left stick) move focus to the nearest control in that direction, Enter (A) activates, Esc (B) goes back.
// On the lobby the arrows also pick the mode (up/down) and the difficulty (left/right) when nothing has focus; Enter then plays. In the shop, Enter buys the selected card.
// Active only while view is "lobby" or "pg" and state is not "play", or while the pause menu is open (view "ps", state "pause"): see isActive. It never touches a match or the in-match gamepad code in js/05-player-input.js.
// In the pause menu Start and B resume (padAction), Q, E, LB and RB do nothing, and js/10f-pause-ui.js keeps Tab inside the dialog.
// Esc is not handled here: B sends an Escape keydown, and the one Escape handler in js/10-ui-pages.js (and the More menu in js/10d-ui-chrome.js) answers it.
// The last input type sets html.kb or html.pad and dispatches window "ui-input" ("key" or "pad") so the key-hint glyphs swap (UIChrome.setHints listens).
// The pure helpers below are exported for tests/ui-nav.test.cjs, which runs this file in a sandbox with no document.
const MenuNav=(()=>{
const SEL='a[href],button,input,select,textarea,summary,[tabindex]',GONE_SEL=".hid,[hidden],[inert]",STICK_DZ=.4;
// visible, enabled, tabbable controls under root, in reading order; vis is an optional layout test (offsetWidth) the caller supplies
function focusOrder(root,vis){return[...root.querySelectorAll(SEL)].filter(n=>!n.disabled&&!n.hidden&&n.type!=="hidden"&&n.getAttribute("tabindex")!=="-1"&&!n.closest(GONE_SEL)&&(!vis||vis(n)))}
const KEYS={KeyQ:{tab:-1},KeyE:{tab:1},ArrowUp:{dir:"up"},ArrowDown:{dir:"down"},ArrowLeft:{dir:"left"},ArrowRight:{dir:"right"},Enter:{act:true}};
const keyAction=c=>KEYS[c]?{...KEYS[c]}:null;
const PAD={0:{act:true},1:{back:true},4:{tab:-1},5:{tab:1},12:{dir:"up"},13:{dir:"down"},14:{dir:"left"},15:{dir:"right"}};
const padAction=(i,v="")=>PAD[i]?{...PAD[i]}:i===9&&v==="ps"?{back:true}:null; // Start resumes from the pause menu (view "ps"); everywhere else it is not a menu button
function stickDir(x,y,dz=STICK_DZ){x=+x||0;y=+y||0;const ax=Math.abs(x),ay=Math.abs(y);if(ax<dz&&ay<dz)return null;return ax>=ay?(x<0?"left":"right"):(y<0?"up":"down")}
// the candidate nearest in the pressed direction: distance along the direction plus three times the drift sideways, so a control in line beats a closer diagonal one
function pickDir(cur,rects,dir){
const cx=(cur.left+cur.right)/2,cy=(cur.top+cur.bottom)/2,h=dir==="left"||dir==="right",s=dir==="left"||dir==="up"?-1:1;let best=null,bs=Infinity;
for(let i=0;i<rects.length;i++){const r=rects[i],dx=(r.left+r.right)/2-cx,dy=(r.top+r.bottom)/2-cy,p=(h?dx:dy)*s,q=Math.abs(h?dy:dx);
if(p<=1)continue;const sc=p+3*q;if(sc<bs){bs=sc;best=i}}
return best==null?null:{i:best}}
const tabStep=(n,cur,d)=>n<1?-1:cur<0?(d>0?0:n-1):Math.max(0,Math.min(n-1,cur+d));
const isActive=(v,st)=>(v==="lobby"||v==="pg")&&st!=="play"||v==="ps"&&st==="pause";
// a modal is open (the sign-in/entry dialog is a <dialog> from showModal(), which has no aria-modal): menu keys must not reach the screen behind it
const modalOpen=d=>!!(d.body&&d.body.classList.contains("entry-open"))||!!d.querySelector('dialog[open], [aria-modal="true"]:not(.hid):not(#ps)'); // the pause menu (#ps) is aria-modal but is a menu this file drives
const ownsEnter=el=>!!el&&/^(BUTTON|A|SUMMARY|INPUT|SELECT|TEXTAREA)$/.test(el.tagName||"");
const isField=el=>!!el&&(/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName||"")||!!el.isContentEditable);
if(typeof document==="undefined"){const api={focusOrder,keyAction,padAction,stickDir,pickDir,tabStep,isActive,modalOpen,ownsEnter,isField,GONE_SEL,STICK_DZ};if(typeof module!=="undefined")module.exports=api;return api}

const $m=id=>document.getElementById(id),html=document.documentElement,padCbs=[];
let running=false,lastIn="",padRaf=0,padTimer=0,padWas={},padArmed=false,stickAt=0,stickDirNow=null;
const vis=n=>!!(n.offsetWidth||n.offsetHeight||n.getClientRects().length);
const V=()=>typeof view==="undefined"?"":view,ST=()=>typeof state==="undefined"?"":state;
// a case reel, the wishlist sheet or any modal dialog owns the keys while it is up
function blocked(){return(typeof CB!=="undefined"&&!!CB)||!!$m("wsh")||modalOpen(document)}
const active=()=>isActive(V(),ST())&&!blocked();
function scope(){const out=[],bar=$m("topbar");
if(bar&&document.body.classList.contains("ui-bar"))out.push(...focusOrder(bar,vis));
if(V()==="ps"){const map=$m("mapov"),c=map&&!map.classList.contains("hid")?map:$m("ps");if(c)out.push(...focusOrder(c,vis));return out} // the pause menu, or the map while it is open
const c=$m(V()==="pg"?"pg":"lobby");if(c)out.push(...focusOrder(c,vis));return out}
function setIn(k){if(lastIn===k)return;lastIn=k;html.classList.toggle("kb",k==="key");html.classList.toggle("pad",k==="pad");try{dispatchEvent(new CustomEvent("ui-input",{detail:k}))}catch(e){}}
const rectOf=n=>n.getBoundingClientRect();
const press=el=>{if(el&&!el.disabled)el.click()};
// the PLAY button (lobby) or the Buy, Equip or Open button (shop) when nothing has focus
function primary(){const v=V();
if(v==="lobby")return $m("go");
if(v==="ps")return document.querySelector('#ps [data-a="resume"]'); // nothing focused: Enter and A resume
if(v==="pg"&&PAGE==="shop"){const b=document.querySelector("#pg .shp-buy");return b&&b.dataset.a?b:null}
return null}
// what Enter and pad A do, one rule for both: nothing focused (or focus outside the menu) goes (PLAY, Buy); the picked mode row goes; the selected shop card moves focus to
// Buy (a second press buys, so a stray Enter never spends coins); any other control is activated as itself (the browser does it for Enter, the pad clicks it)
function resolve(cur){
if(!cur||cur===document.body||!scope().includes(cur))return{go:primary()};
if(isField(cur))return null;
if(V()==="lobby"&&cur.classList.contains("lm")&&cur.classList.contains("on"))return{go:$m("go")};
if(V()==="pg"&&cur.classList.contains("sel")&&(cur.classList.contains("shc")||cur.classList.contains("shp-fc"))){const b=primary();if(b&&!b.disabled)return{focus:b}}
return{native:cur}}
function activate(fromPad){
if(!active())return false;
const r=resolve(document.activeElement);if(!r)return false;
if(r.go){if(r.go.disabled)return false;press(r.go);return true}
if(r.focus){r.focus.focus();return true}
if(fromPad){press(r.native);return true}
return false}
// difficulty and mode pickers when nothing has focus
function seg(id,d){const s=$m(id);if(!s||s.closest(".hid"))return false;
const bs=[...s.querySelectorAll(".b:not(:disabled)")],at=bs.findIndex(b=>b.classList.contains("on")),n=bs[Math.max(0,Math.min(bs.length-1,at+d))];
if(n&&at>=0&&n!==bs[at]){press(n);return true}return false}
function pickMode(d){const rows=[...document.querySelectorAll("#mds .lm")],at=rows.findIndex(b=>b.classList.contains("on")),n=rows[at+d];if(!n)return false;press(n);try{n.scrollIntoView({block:"nearest",inline:"nearest"})}catch(e){}return true}
// step a range input or move a select by one, then tell the page the way a user's change would
function adjust(el,d){if(el.tagName==="INPUT"&&el.type==="range"){if(d>0)el.stepUp();else el.stepDown()}
else if(el.tagName==="SELECT"){const i=Math.max(0,Math.min(el.options.length-1,el.selectedIndex+d));if(i===el.selectedIndex)return true;el.selectedIndex=i}
else return false;
el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return true}
function next(dir,fromPad){
if(!active())return false;
const cur=document.activeElement,list=scope();
if(cur&&list.includes(cur)){
if(fromPad&&V()==="ps"&&(dir==="left"||dir==="right")){ // the pause menu: left and right change a tab, step a slider or the Graphics select (a keyboard does this natively)
if(cur.getAttribute("role")==="tab"){cur.dispatchEvent(new KeyboardEvent("keydown",{key:dir==="left"?"ArrowLeft":"ArrowRight",bubbles:true,cancelable:true}));return true}
if(adjust(cur,dir==="right"?1:-1))return true}
if(isField(cur)&&dir!=="up"&&dir!=="down")return false;
if(V()==="lobby"&&cur.classList.contains("lm")){ // the mode list is one choice: moving along it picks
const rows=list.filter(n=>n.classList.contains("lm")),p=pickDir(rectOf(cur),rows.map(rectOf),dir);
if(p){const n=rows[p.i];n.focus();press(n);return true}}
const cands=list.filter(n=>n!==cur),p=pickDir(rectOf(cur),cands.map(rectOf),dir);
if(p){cands[p.i].focus();return true}
return false}
// nothing (usable) has focus
if(V()==="lobby"){
if(dir==="up"||dir==="down")return pickMode(dir==="down"?1:-1);
return seg("sg-df",dir==="right"?1:-1)}
if(!fromPad&&!(PAGE==="shop"&&(dir==="left"||dir==="right"||dir==="down")))return false; // a key with nothing focused keeps scrolling a page; the shop and the pad take focus
const c=$m("pg"),inPage=list.filter(n=>c&&c.contains(n));
const first=c&&c.querySelector('.shc.sel,.shp-fc.sel,[aria-pressed="true"]');
const t=first&&inPage.includes(first)?first:inPage[0];
if(t){t.focus();return true}
return false}
function tab(d){
if(!active()||V()==="ps")return false; // Q, E, LB and RB have no meaning in the pause menu
const bar=$m("topbar");if(!bar)return false;
const tabs=[...bar.querySelectorAll(".tb-nav .tb-tab")].filter(t=>t.id!=="tb-more"&&t.dataset.a&&vis(t)),more=$m("tb-more");
let at=tabs.findIndex(t=>t.getAttribute("aria-current")==="page");
if(at<0&&more&&more.hasAttribute("aria-current")){if(d>0)return false;at=tabs.length}
const to=tabStep(tabs.length,at,d);if(to<0||to===at)return false;
const t=tabs[to];press(t);return true} // UIChrome.sync() brings the new active tab into view
function back(){if(!active())return false;const t=document.activeElement||document.body;try{t.dispatchEvent(new KeyboardEvent("keydown",{code:"Escape",key:"Escape",bubbles:true,cancelable:true}))}catch(e){}return true}

// ---- keyboard ----
function onKey(e){
if(!e.isTrusted)return; // the pad's Back sends a synthetic Escape (back()): it is not keyboard input and must not flip the glyphs
setIn("key");
if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||!active())return;
const a=keyAction(e.code);if(!a)return;
const t=e.target;
if(a.act){
if(e.repeat)return;
const r=resolve(t&&t!==document.body&&scope().includes(t)?t:document.activeElement&&scope().includes(document.activeElement)?document.activeElement:null);
if(!r||r.native)return; // a native button, link, summary or field activates itself: never twice, and a mode row Tabbed to picks itself
if(r.go){if(r.go.disabled)return;e.preventDefault();press(r.go);return}
if(r.focus){e.preventDefault();r.focus.focus()}
return}
if(isField(t))return; // typing, sliders and menus keep their own arrows, Q and E
if(a.tab){if(tab(a.tab))e.preventDefault();return}
if(a.dir&&next(a.dir))e.preventDefault()}

// ---- gamepad: polled with rAF only while a pad is connected and a menu is open; an idle check every 400 ms otherwise ----
const pad=()=>{try{for(const g of navigator.getGamepads?navigator.getGamepads():[])if(g&&g.connected)return g}catch(e){}return null};
function stepPad(a){
if(a.act)activate(true);else if(a.back)back();else if(a.tab)tab(a.tab);else if(a.dir)next(a.dir,true);
for(const f of padCbs)try{f(a)}catch(e){}}
function poll(){
padRaf=padTimer=0;
const g=pad();if(!g||!running)return;
if(!active()){padArmed=false;padTimer=setTimeout(poll,400);return}
const B=g.buttons||[],now=performance.now();
if(!padArmed){padArmed=true;padWas={};for(let i=0;i<B.length;i++)padWas[i]=!!(B[i]&&(B[i].pressed||B[i].value>.5)); // a button still held from the match does not fire
const d0=stickDir(g.axes[0],g.axes[1]);stickDirNow=d0;stickAt=now+400}
else{
for(let i=0;i<B.length&&i<16;i++){const on=!!(B[i]&&(B[i].pressed||B[i].value>.5));if(on===!!padWas[i])continue;padWas[i]=on;
if(!on)continue;const a=padAction(i,V());if(!a)continue;setIn("pad");stepPad(a);if(!active())break}
const d=stickDir(g.axes[0],g.axes[1]);
if(d!==stickDirNow){stickDirNow=d;stickAt=now+(d?380:0);if(d){setIn("pad");stepPad({dir:d})}} // the first push moves at once, then it repeats after a pause
else if(d&&now>=stickAt){stickAt=now+140;stepPad({dir:d})}}
padRaf=requestAnimationFrame(poll)}
// the pause menu opened: do not wait for the 400 ms idle check, start polling now (a button still held then does not fire)
function poke(){if(!running)return;clearTimeout(padTimer);padTimer=0;wake()}
function wake(){if(!running||padRaf||padTimer||!pad())return;padArmed=false;padRaf=requestAnimationFrame(poll)}
function onPadOn(){wake()}
function killPad(){if(padRaf)cancelAnimationFrame(padRaf);clearTimeout(padTimer);padRaf=padTimer=0;padArmed=false;padWas={}}
function onPadOff(){if(pad())return;killPad();if(lastIn==="pad")setIn("key")} // another pad may still be connected: keep polling it
const onPointer=e=>{if(e.pointerType!=="touch")setIn("key")};

function start(){if(running)return;running=true;
addEventListener("keydown",onKey);addEventListener("pointerdown",onPointer,true);
addEventListener("gamepadconnected",onPadOn);addEventListener("gamepaddisconnected",onPadOff);
setIn("key");wake()}
function stop(){if(!running)return;running=false;
removeEventListener("keydown",onKey);removeEventListener("pointerdown",onPointer,true);
removeEventListener("gamepadconnected",onPadOn);removeEventListener("gamepaddisconnected",onPadOff);
killPad()}
const onPad=cb=>{if(typeof cb==="function")padCbs.push(cb)};
const api={start,stop,poke,next,tab,activate,back,onPad,active,modalOpen,focusOrder,keyAction,padAction,stickDir,pickDir,tabStep,isActive};
window.MenuNav=api;
start();
return api})();
