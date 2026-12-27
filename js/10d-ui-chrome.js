"use strict";
// ---------- top bar (#topbar, markup in index.html, styles in css/ui-v6.css) ----------
// Marks the current tab, slides the one underline under it, runs the More menu and the profile popover, and paints the level readout (Lv N and six XP segments).
// show() and goLobby() in js/10-ui-pages.js call UIChrome.sync() after they set body.ui-bar; paintCoins() calls it too, so the readout follows the save.
// levelInfo() is pure (tests/ui-state.test.cjs runs this file in a sandbox with stand-ins for S, bpTier, BP_XP and BP_TIERS).
const UIChrome=(()=>{
const SEGS=6;
// level = Battle Pass tier (bpTier, 150 tiers); the segments show progress inside the current tier
function levelInfo(){
const t=bpTier();
if(t>=BP_TIERS)return{lv:t,seg:SEGS,segs:SEGS};
const lo=BP_XP[t]||0,span=Math.max(1,(BP_XP[t+1]||lo+1)-lo),into=Math.max(0,(S.bpXP|0)-lo);
return{lv:t,seg:Math.min(SEGS,Math.max(0,Math.floor(into/span*SEGS))),segs:SEGS}}
// the tab row scrolls sideways on narrow phones: which edges still hide tabs (a 1 px slack for sub-pixel scroll positions). Pure, so tests/ui-state.test.cjs can run it.
function tabFade(scrollLeft,clientWidth,scrollWidth){return{left:scrollLeft>1,right:scrollLeft+clientWidth<scrollWidth-1}}
if(typeof document==="undefined"){const api={levelInfo,tabFade};if(typeof module!=="undefined")module.exports=api;return api}

let bar,nav,navw,ink,more,menu,prof,pop,nameEl,lvEl,xpEl,sig="",wasBar=false,lvShown=null,lvGoal=null,lvRaf=0,ready=false;
const RM=matchMedia("(prefers-reduced-motion:reduce)"),$i=id=>document.getElementById(id);
const isOpen=e=>!!e&&e.classList.contains("open");
function init(){
if(ready)return true;
bar=$i("topbar");if(!bar)return false;
nav=bar.querySelector(".tb-scroll");navw=bar.querySelector(".tb-nav");ink=bar.querySelector(".tb-ink");more=$i("tb-more");menu=$i("tb-menu");prof=$i("tb-prof");pop=$i("tb-pop");
nameEl=$i("tb-name");lvEl=$i("tb-lv");xpEl=$i("tb-xp");
if(!nav||!navw||!more||!menu||!prof||!pop)return false;
menu.inert=true;pop.inert=true;
for(const b of bar.querySelectorAll(".tb-tab"))if(!b.hasAttribute("aria-label"))b.setAttribute("aria-label",b.textContent.trim()); // the label can be hidden on small screens
nav.addEventListener("scroll",queueFade,{passive:true});
addEventListener("touchstart",()=>{},{passive:true}); // iOS shows :active (the press response) only when a touch listener exists
ready=true;return true}

// ---- which tab is current ----
function keyNow(){return typeof view==="undefined"?"":view==="lobby"?"play":view==="pg"?(typeof PAGE==="string"?PAGE:""):""}
function tabFor(key){
if(!key)return{};
if(key==="play")return{tab:nav.querySelector('.tb-tab[data-a="tabplay"]')};
for(const b of bar.querySelectorAll('[data-a="page"]')){
if(b.dataset.v!==key)continue;
if(b.closest(".tb-menu"))return{tab:more,item:b};
if(b.closest(".tb-nav")||b.classList.contains("tb-gear"))return{tab:b}}
return{}}
function inkTo(el,snap){
if(!ink||!nav)return;
if(!el||!nav.contains(el)){ink.classList.add("off");return}
const nr=nav.getBoundingClientRect(),r=el.getBoundingClientRect();
if(!r.width)return; // the bar is not displayed
const jump=snap||ink.classList.contains("off");
if(jump)ink.classList.add("still");
ink.style.setProperty("--x",(r.left-nr.left+nav.scrollLeft).toFixed(1)+"px"); // the whole tab: the tint fills it and the underline is inset (css/ui-v6.css .ink)
ink.style.setProperty("--s",(Math.max(8,r.width)/100).toFixed(4));
ink.classList.remove("off");
if(jump){void ink.offsetWidth;ink.classList.remove("still")}}
let curTab=null;
function setActive(key,snap){
if(!init())return;
const m=tabFor(key);
for(const b of bar.querySelectorAll("[aria-current]"))if(b!==m.tab&&b!==m.item)b.removeAttribute("aria-current");
if(m.tab)m.tab.setAttribute("aria-current",m.tab===more?"true":"page");
if(m.item)m.item.setAttribute("aria-current","page");
curTab=m.tab||null;
inkTo(curTab,snap)}

// ---- the tab row scrolls on narrow phones: classes fade-l and fade-r on .tb-nav show an edge fade (and the right chevron) while tabs are hidden on that side; the active tab is brought into view ----
let fl=false,fr=false,fadeRaf=0;
function paintFade(){
fadeRaf=0;if(!ready)return;
const f=tabFade(nav.scrollLeft,nav.clientWidth,nav.scrollWidth);
if(f.left!==fl){fl=f.left;navw.classList.toggle("fade-l",fl)}
if(f.right!==fr){fr=f.right;navw.classList.toggle("fade-r",fr)}}
function queueFade(){if(!fadeRaf)fadeRaf=requestAnimationFrame(paintFade)}
function revealTab(){
if(!curTab||nav.scrollWidth<=nav.clientWidth+1)return;
const nr=nav.getBoundingClientRect(),r=curTab.getBoundingClientRect();
if(!r.width||(r.left>=nr.left&&r.right<=nr.right))return;
// inline:"start" lands on a snap point (scroll-snap-align:start, 16 px scroll-padding), so the proximity snap keeps the position; "nearest" put the tab 16 px in and was pulled back to the start, and it would sit under the edge fade
try{curTab.scrollIntoView({inline:"start",block:"nearest",behavior:RM.matches?"auto":"smooth"})}catch(e){}}

// ---- level readout: Lv N counts up (retargets from what is shown, so it is interruptible); the segments are class toggles that scale in ----
function writeLv(v){lvShown=v;const t="Lv "+v;if(lvEl.textContent!==t)lvEl.textContent=t}
function paintLevel(){
const li=levelInfo();
for(let i=0;i<xpEl.children.length;i++)xpEl.children[i].classList.toggle("on",i<li.seg);
if(li.lv===lvGoal)return;
lvGoal=li.lv;cancelAnimationFrame(lvRaf);lvRaf=0;
if(lvShown==null||RM.matches||document.hidden||Math.abs(li.lv-lvShown)<2||!bar.offsetWidth){writeLv(li.lv);return}
const from=lvShown,to=li.lv,t0=performance.now(),D=Math.min(300,120+Math.abs(to-from)*12);
const step=now=>{const k=Math.min(1,(now-t0)/D);if(k>=1){lvRaf=0;writeLv(lvGoal);return}writeLv(Math.round(from+(to-from)*(1-Math.pow(1-k,3))));lvRaf=requestAnimationFrame(step)};
lvRaf=requestAnimationFrame(step)}
function paintLabels(){
const nm=S.name||"Player";
if(nameEl.textContent!==nm)nameEl.textContent=nm;
const pl="Profile: "+nm+", level "+(lvGoal==null?0:lvGoal);
if(prof.getAttribute("aria-label")!==pl)prof.setAttribute("aria-label",pl);
const q=nav.querySelector('[data-v="quests"]');
if(q){const want="Quests"+(q.querySelector(".rdot")?" (new)":"");if(q.getAttribute("aria-label")!==want)q.setAttribute("aria-label",want)}}

function sync(force){
if(!init())return;
const on=document.body.classList.contains("ui-bar"),key=keyNow(),next=on+"|"+key;
if(on){
if(force||next!==sig||!wasBar){
if(next!==sig){closeMore(false);closePop(false)}
setActive(key,!!force||!wasBar);
if(!force||!wasBar)revealTab()}
paintLevel();paintLabels()}
else{closeMore(false);closePop(false)}
sig=next;wasBar=on;paintFade();queueFade()} // paint now (a picture or a probe right after show() must see the fade), and once more after layout settles

// ---- More menu and profile popover ----
function openMore(){
if(!init()||isOpen(menu))return;
closePop(false);
menu.style.setProperty("--mx",(more.getBoundingClientRect().left-bar.querySelector(".tb-nav").getBoundingClientRect().left).toFixed(1)+"px");
menu.inert=false;menu.classList.add("open");more.setAttribute("aria-expanded","true");
const f=menu.querySelector(".tb-mi:not([hidden])");try{if(f)f.focus({preventScroll:true})}catch(e){}}
function closeMore(back){
if(!ready||!isOpen(menu))return;
const had=menu.contains(document.activeElement);
if(back||had){try{more.focus({preventScroll:true})}catch(e){}}
menu.classList.remove("open");menu.inert=true;more.setAttribute("aria-expanded","false")}
function openPop(kb){
if(!init()||isOpen(pop))return;
closeMore(false);
pop.inert=false;pop.classList.add("open");prof.setAttribute("aria-expanded","true");
if(kb){const n=$i("nm");try{if(n)n.focus({preventScroll:true})}catch(e){}}}
function closePop(back){
if(!ready||!isOpen(pop))return;
const had=pop.contains(document.activeElement);
if(back||had){try{prof.focus({preventScroll:true})}catch(e){}}
pop.classList.remove("open");pop.inert=true;prof.setAttribute("aria-expanded","false")}

if(document.readyState!=="loading")init();else document.addEventListener("DOMContentLoaded",init);
document.addEventListener("click",e=>{
if(!ready)return;
const t=e.target;if(!t||!t.closest)return;
if(t.closest("#tb-more")){isOpen(menu)?closeMore(false):openMore();return}
if(t.closest("#tb-prof")){isOpen(pop)?closePop(false):openPop(e.detail===0);return}
// anything outside the open panel, or an item inside it, closes it (a tab change, a page link, the logo)
if(isOpen(menu)&&(!t.closest(".tb-morew,#tb-menu")||t.closest(".tb-mi")))closeMore(false);
if(isOpen(pop)&&(!t.closest(".tb-profw")||t.closest(".tb-mi")))closePop(false)},true);
addEventListener("keydown",e=>{
if(!ready)return;
const m=isOpen(menu),p=isOpen(pop);
if(!m&&!p){if(e.key==="ArrowDown"&&document.activeElement===more){e.preventDefault();openMore()}return}
if(e.key==="Escape"){e.preventDefault();e.stopPropagation();m?closeMore(true):closePop(true);return} // the page's own Esc (back) must not also fire
if(!m)return;
const items=[...menu.querySelectorAll(".tb-mi:not([hidden])")],i=items.indexOf(document.activeElement);
const go=n=>{e.preventDefault();const b=items[(n+items.length)%items.length];if(b)b.focus()};
if(e.key==="ArrowDown")go(i+1);else if(e.key==="ArrowUp")go(i<0?-1:i-1);else if(e.key==="Home")go(0);else if(e.key==="End")go(-1)},true);
// tabbing out of an open panel closes it (a null relatedTarget is a click that does not focus, not a tab-out)
document.addEventListener("focusout",e=>{
const r=e.relatedTarget;if(!r)return;
if(isOpen(menu)&&(menu.contains(e.target)||e.target===more)&&!menu.contains(r)&&r!==more)closeMore(false); // focus left the More group (the button and its menu)
if(isOpen(pop)&&e.target.closest&&e.target.closest(".tb-profw")&&!r.closest(".tb-profw"))closePop(false)});
addEventListener("orientationchange",()=>sync(true));
let rz=0;addEventListener("resize",()=>{if(rz)return;rz=requestAnimationFrame(()=>{rz=0;sync(true)})});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{sync(true);revealTab()}).catch(()=>{});

// ---- count-up for numbers in the lobby cards and tiles: <b data-n="42" data-k="key">; the text is already final, so the tween only plays when a value changed or is new, and it is retargetable ----
const cm={};
function count(root){
if(!root)return;
for(const e of root.querySelectorAll("[data-n]")){
const to=+e.dataset.n,k=e.dataset.k||e.id||"";if(!isFinite(to))continue;
if(!e.offsetWidth)continue; // not on screen yet: the final text stays, nothing is remembered, the next visible rebuild may animate
const from=k in cm?cm[k]:0;cm[k]=to;
if(from===to||RM.matches||document.hidden||document.body.classList.contains("lite"))continue;
const t0=performance.now(),D=Math.min(300,150+Math.abs(to-from)*3);e.textContent=from.toLocaleString();
const step=now=>{if(!e.isConnected)return;const q=Math.min(1,(now-t0)/D);e.textContent=Math.round(from+(to-from)*(1-Math.pow(1-q,3))).toLocaleString();if(q<1)requestAnimationFrame(step)};
requestAnimationFrame(step)}}
// ---- key-hint bar: keyboard glyphs by default, pad glyphs after a pad press (js/10e-menu-nav.js dispatches "ui-input" with detail "pad" or "key") ----
function setHints(kind){const h=$i("keyhints");if(h)h.dataset.in=kind==="pad"?"pad":"key"}
addEventListener("ui-input",e=>setHints(e.detail));

const api={sync,setActive,inkTo,openMore,closeMore,levelInfo,tabFade,count,setHints};
window.UIChrome=api;
return api})();
