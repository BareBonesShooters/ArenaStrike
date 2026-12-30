"use strict";
// ---------- views ----------
let view="lobby",PAGE="",bkReady=false,endAgain="",CB=0,WON=null,CQ=1;
const IDX={cat:"gun",f:"all",sel:"g0"},LD={slot:0};
const KIND={g:"gun",s:"skin",n:"knife",p:"out"},HUDV=["lobby","pg","end"];
const rcol=it=>RC[it.r]||RC[0],owns=it=>!!S.own[it.id];
// names starting "n-" are the line icon set (one stroke weight, see svg.ic.ln); the rest are the older filled glyphs
const ico=(n,s)=>`<svg class="ic${n.slice(0,2)==="n-"?" ln":""}"${s?` style="width:${s}px;height:${s}px"`:""} aria-hidden="true"><use href="#i-${n}"/></svg>`;
const seg=(a,items,cur)=>items.map(([v,l])=>`<button class="b${String(cur)===String(v)?" on":""}" data-a="${a}" data-v="${v}">${l}</button>`).join("");

// entrance gate: .enter exists only while a view opens, so renderPage() rebuilds (tab/filter clicks) never replay the stagger
function enterEl(el){if(!el)return;clearTimeout(el._en);el.classList.remove("enter");void el.offsetWidth;el.classList.add("enter");el._en=setTimeout(()=>el.classList.remove("enter"),520)}
function show(v){
if(v!=="pg")LoadoutPreview.stop();
try{if(v==="lobby"&&!bkReady)backdrop()}catch(e){}
if(v===""){bkReady=false;try{Backdrop.leave()}catch(e){}}
try{if(view==="pg"&&v!=="pg"&&typeof Thumb!=="undefined")Thumb.flush()}catch(e){}
try{if(v!==view)snd("whoosh",.55);Mus.view(v)}catch(e){}
for(const id of["lobby","pg","ps","end"]){const el=$(id);if(!el)continue;const was=el.classList.contains("hid");el.classList.toggle("hid",id!==v);if(was&&id===v)enterEl(el)}
document.body.classList.toggle("pg-open",v==="pg"); // the main loop reads this (see pgCovers in js/11-main-loop.js)
document.body.classList.toggle("ui-bar",v==="lobby"||v==="pg"); // the top bar (js/10d-ui-chrome.js) shows on the lobby and the pages only; it syncs below, once view is set
if(HUDV.includes(v)){const h=$("hud");if(h)h.classList.add("hid")}
// canvas must not steal lobby/UI clicks
try{if(rd&&rd.domElement)rd.domElement.style.pointerEvents=(v===""||v==="hud")?"auto":"none"}catch(e){}
view=v;try{UIChrome.sync()}catch(e){}
if(v==="lobby")try{const m=$("mds");if(m&&m._sel!==sel&&mdsReveal())m._sel=sel}catch(e){}}
function goLobby(){
if(typeof CustomBattle!=="undefined")CustomBattle.stop();
LoadoutPreview.stop();
try{Death.stop()}catch(e){}
try{Party.leave()}catch(e){}
try{Aim.release()}catch(e){}
try{document.body.classList.remove("playing","edge")}catch(e){}
try{menuOpen=false;state="lobby"}catch(e){}
try{PauseUI.end()}catch(e){} // no stale resume countdown over the lobby
// hard-toggle visibility without relying on anything else
const pg=$("pg"),lb=$("lobby"),ps=$("ps"),en=$("end"),hd=$("hud");
if(pg)pg.classList.add("hid");
document.body.classList.remove("pg-open");
if(ps)ps.classList.add("hid");
if(en)en.classList.add("hid");
if(lb){const was=lb.classList.contains("hid");lb.classList.remove("hid");if(was)enterEl(lb)}
if(hd)hd.classList.add("hid");
view="lobby";
document.body.classList.add("ui-bar");try{UIChrome.sync()}catch(e){} // goLobby does not go through show(), so it sets the top bar itself
try{Mus.view("lobby")}catch(e){}
try{if(rd&&rd.domElement)rd.domElement.style.pointerEvents="none"}catch(e){}
try{lobbyUI()}catch(e){console.error(e)}
try{if(!bkReady)backdrop()}catch(e){}}

// ---------- thumbnails ----------
function thumb(it,o){
o=o||{};const c=PRE(it.id),st=`--rc:${rcol(it)}`;
if(KIND[c])return`<div class="th" style="${st}" data-th="${it.id}" data-w="${o.w||240}" data-h="${o.h||150}"${o.sk?` data-sk="${o.sk}"`:""}></div>`;
if(c==="f")return`<div class="th fin" style="${st};--c1:${it.c1};--c2:${it.c2}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i>${gly(it.e)}</div>`;
if(c==="m")return`<div class="th gt" style="${st}" aria-hidden="true">${gly(it.e)}</div>`;
if(c==="u")return`<div class="th gt disc" style="${st}" aria-hidden="true"><i></i>${gly(it.e)}</div>`;
if(c==="b")return`<div class="th" style="${st};background:${it.css}"></div>`;
return`<div class="th" style="${st};background:${I(S.bg).css}" aria-hidden="true">${gly(it.e)}</div>`}
function fillThumbs(root){
root.querySelectorAll("[data-th]").forEach(e=>{
const it=I(e.dataset.th);if(!it)return;const kind=KIND[PRE(it.id)];let item=it;
if(kind==="gun"&&e.dataset.sk)item=Object.assign({},it,{skin:e.dataset.sk});
Thumb.req(kind,item,+e.dataset.w||240,+e.dataset.h||150,u=>{
if(!e.isConnected||e.firstChild)return;
if(!u){e.textContent=it.n[0];return}
const im=new Image();im.alt=it.n;im.src=u;e.appendChild(im)})})}
function card(it,o){
o=o||{};const ow=owns(it);
return`<button class="it${o.sel?" sel":""}${ow||o.all?"":" lock"}${it.r>=3?" hi":""}" data-a="${o.a}"${o.f?` data-f="${o.f}"`:""} data-v="${it.id}" style="--rc:${rcol(it)};--i:${Math.min(o.i||0,12)}">${thumb(it,o)}<b>${esc(it.n)}</b><span class="m"><span class="rar">${R[it.r]}</span>${ow?"":ico("n-lock",14)}</span>${o.badge?`<span class="badge ok">${ico("check",13)}</span>`:""}</button>`}

// ---------- lobby ----------
MD.splice(MD.findIndex(m=>m[0]==="tut"),0,
["battle_sim","Battle Simulator","Choose a challenge, build an army within its budget, and defeat the enemy formation. Includes levels published by developers."],
["sandbox","Sandbox","Fly freely, place troops on either team, watch them fight, or join a battle yourself."]);
// the party stays together between matches, so the lobby keeps saying so
function roomLine(){const s=Net.state;if(s!=="hosting"&&s!=="joined")return "";const n=Net.roster().length;return (s==="hosting"?"Hosting party ":"In party ")+Net.code+" \u00b7 "+n+" player"+(n===1?"":"s")+(s==="hosting"?" \u00b7 open Servers to manage teams and start":"")}
// picture for each mode card
const MIC={duel:"duel",gg:"gg",party:"party",waves:"horde",duel1:"swords",coop:"coop",range:"target",parkour:"run",battle_sim:"flag",sandbox:"cube",tut:"cap"};
// scroll the picked mode row into view; false while the lobby is hidden (no layout yet), so the pick is remembered until the lobby shows
function mdsReveal(){const mds=$("mds"),sc=mds&&mds.parentNode,b=mds&&mds.querySelector(".lm.on");
if(!b||!sc.offsetHeight)return false;
const y=b.offsetTop,t=sc.scrollTop,x=b.offsetLeft,l=sc.scrollLeft,pd=parseFloat(getComputedStyle(sc).paddingLeft)||0; // pd: the phone chip row sits in a padded panel
if(y<t)sc.scrollTop=y;else if(y+b.offsetHeight>t+sc.clientHeight)sc.scrollTop=y+b.offsetHeight-sc.clientHeight;if(x<l)sc.scrollLeft=x;else if(x+b.offsetWidth+2*pd>l+sc.clientWidth)sc.scrollLeft=x+b.offsetWidth+2*pd-sc.clientWidth;
return true}
function lobbyUI(msg){
if(sel==="duel1"||sel==="coop")S.mp.mode=sel;
const nm=$("nm");if(document.activeElement!==nm)nm.value=S.name;
paintCoins();$("sk").textContent=S.streak;try{questDot()}catch(e){}
const bg=I(S.bg),av=I(S.av);$("pfpic").style.background=bg.css;$("av").innerHTML=gly(av.e);
Thumb.req("out",I(eq().p),440,520,u=>{if(u){const i=$("pfo");if(i.getAttribute("src")!==u)i.src=u;i.hidden=false}});
// the list is built once and only the highlight moves afterwards, so picking a mode does not replay every row's entrance
{const mds=$("mds"),h=MD.map((m,i)=>`<button class="lm" data-a="mode" data-v="${m[0]}" style="--i:${i}"><i class="lm-ic">${ico("n-"+(MIC[m[0]]||"play"),20)}</i><span class="lm-t"><b>${m[1]}</b><small>${MSUB[m[0]]||""}</small></span>${PMS(m[0])?`<span class="tag net" title="Online">${ico("n-globe",14)}<span class="sr">Online</span></span>`:m[0]==="tut"&&!S.tut?'<span class="tag">New</span>':""}${ico("n-chev",16)}</button>`).join("");
if(mds._h!==h){mds._h=h;mds.innerHTML=h}
const rows=[...mds.querySelectorAll(".lm")];let at=0;rows.forEach((b,i)=>{const on=b.dataset.v===sel;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);if(on)at=i});
const sc=mds.parentNode;sc.style.setProperty("--sel",at); // the accent bar and tint are one element that slides (rows have a fixed height, so the slide needs no layout read)
if(mds._sel!==sel&&mdsReveal())mds._sel=sel}
{const md=MD.find(m=>m[0]===sel)||MD[0],mi=$("mi");$("mname").textContent=md[1];mi.textContent=md[2];if(sel==="tut"){mi.insertAdjacentHTML("beforeend",Cine.clips([["move","Move"],["aim","Aim and shoot"]]));Cine.scan(mi)}}
const dfv=S.opt.df,rgv=S.opt.rg;$("df").value=dfv;$("rg").value=String(rgv);
$("sg-df").innerHTML=seg("df",[["easy","Easy"],["medium","Medium"],["hard","Hard"],["impossible","Nightmare"]],dfv);
$("sg-rg").innerHTML=seg("rg",[[3,"3"],[5,"5"],[10,"10"]],rgv);
hide("o-df",!(sel==="duel"||sel==="gg"||sel==="parkour"||sel==="waves"));$("o-dft").textContent=sel==="parkour"?"Course difficulty":sel==="waves"?"Monster difficulty":"Bot difficulty";hide("o-rd",sel!=="duel");hide("o-party",!PMS(sel));
const hasGhost=Object.keys(S.pkt||{}).some(k=>k.indexOf((S.opt.df||"easy")+"_")===0&&S.pkg&&S.pkg[k]&&S.pkg[k].length>2);
hide("o-gr",false);{const access=DevAccess.unlocked;
$("sg-gr").innerHTML=access?'<button class="b" data-a="custommode" data-v="grind">Grinding Mode</button><button class="b" data-a="custommode" data-v="battle_maker">Battle Sim Maker</button>'+devLockBtn("Lock"):'<button class="b" data-a="devaccess">'+ico("n-lock",16)+'Input code</button>';
$("grinfo").textContent=access?"Developer modes unlocked on this device.":"Input code for a dev-only gamemode."}
hide("o-gl",sel!=="waves");{const gl=!!S.opt.ghostLvl;$("sg-gl").innerHTML=seg("gl",[["0","Classic"],["1","Ghost level"]],gl?1:0);$("glinfo").textContent=gl?"Every monster is a ghost: they hover, keep their distance and shoot when they see you. Every 5th wave brings the Ghost boss.":"Classic Monster Rush. A ghost wave still haunts the arena every 7th wave."}
hide("o-ghost",sel!=="parkour");hide("o-pkk",sel!=="parkour");$("sg-pk").innerHTML=seg("pkknife",[["0","Off"],["1","On"]],pkKnifeOn()?1:0);
if(sel==="parkour"){
const gr=clamp(+S.opt.ghostRace||0,0,2);
$("sg-gh").innerHTML=seg("ghost",[["0","Solo"],["1","Time only"],["2","Show ghost"]],gr);
$("ghinfo").textContent=hasGhost?(gr===2?"Ghost race against your best run on the map you pick.":gr===1?"Time attack against your best time on the map you pick, no visible ghost.":"Solo run. You'll hear it if you beat your best time."):"Finish a course first to unlock time attack and ghost race.";
document.querySelectorAll("#sg-gh .b").forEach(b=>{if(b.dataset.v!=="0"&&!hasGhost)b.disabled=true});
}
$("pm").innerHTML=Object.entries(PM_MODES).map(([k,m])=>`<button class="b${S.mp.mode===k?" on":""}" data-a="pmode" data-v="${k}">${esc(m.n)}<small>${esc(m.perk)}</small></button>`).join("");
const pm=PM_MODES[S.mp.mode];$("perk").innerHTML=`<b>${esc(pm.perk)}</b> ${esc(pm.pd)}<br><small>${esc(pm.d)}</small>`;
$("sg-pb").innerHTML=seg("pbots",[[0,"0"],[3,"3"],[5,"5"],[7,"7"],[9,"9"]],S.mp.bots);
$("sg-pd").innerHTML=seg("pdiff",[["easy","Easy"],["medium","Medium"],["hard","Hard"]],S.mp.diff);
hide("hostbtn",!PMS(sel));$("gotxt").textContent=sel==="party"?"Play party with bots":sel==="duel1"?"Play 1v1 vs bot":sel==="coop"?"Host to play":sel==="tut"?"Start tutorial":sel==="parkour"?"Start course":"Play";$("go").disabled=sel==="coop";$("go").classList.toggle("long",$("gotxt").textContent.length>12);
{const one=sel!=="party",row=(id,off)=>{const x=$(id);x.classList.toggle("hid",off);if(x.previousElementSibling)x.previousElementSibling.classList.toggle("hid",off)};row("pm",one);row("sg-pb",sel!=="party");row("sg-pd",sel==="coop")}
$("ml").textContent=msg!=null?msg:Net.err||roomLine();
mcHead();lobbyTiles();lobbyCards();
$("dfnote").textContent=diffNote(sel,dfv);
document.querySelectorAll('#lobby [data-a="pty"]').forEach(b=>{const on=(b.dataset.v==="party")===PMS(sel);b.setAttribute("aria-pressed",on);b.classList.toggle("on",on)})}

// ---------- lobby v6: mode card header, tiles, notes, quest and pass cards ----------
// S.ms = {[mode]:{runs,best,coins}} is additive and written once per finished solo match (endGame in js/06-game-modes.js); a save without it reads as zeros
function msRecord(m,s,c){s=+s;c=c==null?0:+c;if(typeof m!=="string"||!m||m==="__proto__"||!isFinite(s)||!isFinite(c))return;if(!S.ms||typeof S.ms!=="object"||Array.isArray(S.ms))S.ms={};const r=S.ms[m]&&typeof S.ms[m]==="object"?S.ms[m]:(S.ms[m]={});r.runs=(r.runs|0)+1;r.best=Math.max(+r.best||0,Math.max(0,Math.round(s)));r.coins=(+r.coins||0)+Math.max(0,Math.round(c))}
function msGet(m){const r=S.ms&&typeof S.ms==="object"&&S.ms[m]&&typeof S.ms[m]==="object"?S.ms[m]:{},runs=Math.max(0,r.runs|0),best=Math.max(0,+r.best||0),coins=Math.max(0,+r.coins||0);return{runs,best,coins,avg:runs?Math.round(coins/runs):0}}
const MSUB={duel:"Rounds against a bot",gg:"Climb the weapon ladder",party:"Up to 10 players",waves:"Wave survival \u00b7 8 levels",duel1:"1v1, first to 7 kills",coop:"Waves with friends",range:"40 shots, moving targets",parkour:"Time trials over lava",battle_sim:"Build an army and fight",sandbox:"Place troops, fly freely",tut:"Learn the controls"};
const MCAP={duel:"Bot match",gg:"Bot match",party:"Party game",duel1:"1v1",coop:"Co-op arena",range:"Practice",parkour:"Time trial",battle_sim:"Battle builder",sandbox:"Sandbox",tut:"Tutorial"};
// backdrop colours for modes with no level of their own (sky top, middle, horizon); the levels use their own theme sky
const MSKY={duel:[0x0e1a2e,0x24476b,0x7aa6c9],gg:[0x1a1030,0x4a2d6a,0xd98a5a],party:[0x102a2a,0x2a6a5a,0xb8d890],coop:[0x1a1a24,0x3a4a5a,0xd0a070],range:[0x0c1c30,0x2a5a8a,0xe8d8a8],parkour:[0x2a0c08,0x8a2a10,0xff9a3a],battle_sim:[0x14182a,0x3a4a6a,0xa8b0c0],sandbox:[0x10202a,0x2a5a6a,0xa8d0c0],tut:[0x14301c,0x3a7a4a,0xd0e8a8]};
let lvPreview=0,lastSolo="waves"; // lvPreview browses the level preview only; it never changes what a match plays
// modes whose finished solo matches go through endGame with PT.on false; party, 1v1 (Party.startSolo) and co-op are never recorded, so they show no tiles
const MSREC=new Set(["duel","gg","waves","range","parkour","tut"]);
function mcHead(){
const lvm=sel==="waves"||sel==="coop",n=LV_ORDER.length;lvPreview=((lvPreview%n)+n)%n;
const d=lvm?LV_REG[LV_ORDER[lvPreview]]:null,sky=(d&&d.theme&&d.theme.sky)||MSKY[sel]||MSKY.duel,hx=c=>"#"+(c>>>0).toString(16).padStart(6,"0"),h=$("mchead");
sky.forEach((c,i)=>h.style.setProperty("--s"+i,hx(c)));
const t=lvm?(d?d.n:"Level "+(lvPreview+1)):(MD.find(m=>m[0]===sel)||MD[0])[1];
$("lvcap").textContent=lvm?"Level "+(lvPreview+1)+" of "+n:MCAP[sel]||"";
$("lvt").textContent=t;
$("lvnote").textContent=sel==="coop"?"Preview only. Online co-op plays one arena":lvm?"Levels change as waves go on":"";
hide("lvarr",!lvm);mcPic(mapPic(sel,lvPreview),lvm?[mapPic(sel,lvPreview-1),mapPic(sel,lvPreview+1)]:[]);
try{Backdrop.want(mapPic(sel,lvPreview))}catch(e){} // the 3D world behind the lobby follows the same choice (js/10g-backdrop.js; only recorded until the lobby is entered)
}
// the picture in the banner: the map the mode plays on (assets/maps/<id>.webp, made by tools/make-map-thumbs.mjs). Monster Rush and Co-op follow the level arrows; the other modes pick
// their map at random for every match (or, for parkour, from five), so each shows the outdoor map that fits it best. "ruin" is the fallback for a mode this table does not know
const MPIC={duel:"desert",gg:"neon",party:"toxic",duel1:"frost",range:"autumn",parkour:"sunset",tut:"meadow",battle_sim:"meadow",sandbox:"meadow"};
function mapPic(m,i){return m==="waves"||m==="coop"?"lv-"+LV_ORDER[((i%LV_ORDER.length)+LV_ORDER.length)%LV_ORDER.length]:MPIC[m]||"ruin"}
// Three img layers stacked under the scrim. A new picture loads on a free layer, then fades in over the ones showing (opacity only, 220 ms): the first picture of a visit fades in from the
// tint, and a change inside a fade starts its own fade on top while the first one finishes where it is (nothing jumps). A layer under a finished one is hidden (it is covered). Only if
// three changes land inside one fade is the middle one finished at once. The scrim and the tint cross-fade on .pic (css), so no gradient pops. A failed picture hides every layer
// (never a wrong level's picture under the weak tint) and clears the wish, so the next lobbyUI asks again. Low and Potato (body.lite): no picture, no request; reduced motion: no fades.
// Both neighbours of a level are fetched once the level shows, so an arrow never changes the title before its picture. The imgs are lazy and sit in the lobby: nothing is fetched while
// the lobby is not on screen.
function mcPic(id,near){
const h=$("mchead"),s=mcPic.s||(mcPic.s={want:"",stack:[],t:0,seen:{}}),L=[$("mcpa"),$("mcpb"),$("mcpc")],url=i=>"assets/maps/"+i+".webp";
const off=e=>e.classList.remove("on","now","top"),clear=()=>{clearTimeout(s.t);L.forEach(off);s.stack=[]};
const rank=()=>s.stack.forEach((e,i)=>{e.style.zIndex=i-4;e.classList.toggle("top",i===s.stack.length-1)});
const sweep=()=>{const top=s.stack[s.stack.length-1];if(top&&top.fin<=performance.now()){s.stack.slice(0,-1).forEach(off);s.stack=[top];rank()}};
if(!id||document.body.classList.contains("lite")){if(s.stack.length)clear();h.classList.remove("pic");s.want="";return}
if(id===s.want)return;s.want=id;
const still=matchMedia("(prefers-reduced-motion:reduce)").matches;
sweep();
let to=L.find(e=>!s.stack.includes(e));
if(!to){const[b,m]=s.stack;m.classList.remove("on");m.classList.add("now");off(b);s.stack=s.stack.slice(1);to=b;rank()}
off(to);
const go=()=>{if(s.want!==id||s.stack.includes(to))return;h.classList.add("pic");void to.offsetWidth;s.stack.push(to);rank();
if(still){to.classList.add("now");s.stack.slice(0,-1).forEach(off);s.stack=[to];rank()}
else{to.classList.add("on");to.fin=performance.now()+240;clearTimeout(s.t);s.t=setTimeout(sweep,260)}
(near||[]).forEach(n=>{if(n&&!s.seen[n]){s.seen[n]=new Image();s.seen[n].src=url(n)}})};
const fail=()=>{if(s.want!==id)return;clear();h.classList.remove("pic");s.want=""},same=to.getAttribute("src")===url(id);
to.onload=go;to.onerror=fail;if(!same)to.src=url(id);
if(to.complete)to.naturalWidth?go():same&&fail()}
// a quality change while the lobby is open (Low and Potato set body.lite) redraws the banner at once instead of at the next click
try{let lite=document.body.classList.contains("lite");new MutationObserver(()=>{const l=document.body.classList.contains("lite");if(l!==lite){lite=l;try{mcHead()}catch(e){}}}).observe(document.body,{attributes:true,attributeFilter:["class"]})}catch(e){}
function lobbyTiles(){
const box=$("mtiles"),rec=MSREC.has(sel);hide("mtiles",!rec);if(!rec)return;
const g=msGet(sel),lb=sel==="waves"?"Best wave":sel==="parkour"?"Best gems":"Best score",has=g.runs>0,v=(k,n,ok)=>ok?`<b data-n="${n}" data-k="ms.${sel}.${k}">${n.toLocaleString()}</b>`:"<b>-</b>";
const h=`<div class="mt" style="--i:0"><span class="cap">${lb}</span>${v("b",g.best,has)}</div><div class="mt" style="--i:1"><span class="cap">Runs</span>${v("r",g.runs,has)}</div><div class="mt" style="--i:2"><span class="cap">Avg coins</span>${v("a",g.avg,has)}</div>`;
if(box._h!==h){box._h=h;box.innerHTML=h;countUp(box)}}
function countUp(root){try{UIChrome.count(root)}catch(e){}}
// what a difficulty changes, read from the game's own tables (MONDIF, LV_DIFF, DF, REACT, PKD); empty for modes with no difficulty
function diffNote(m,d){
const fx=n=>String(+(+n).toFixed(2));
try{
if(m==="waves"){const q=MONDIF[d],c=LV_DIFF[d];return"Monsters \u00d7"+fx(q.hp)+" health, \u00d7"+fx(q.dm)+" damage, \u00d7"+fx(q.n)+" count \u00b7 Coins and Pass XP \u00d7"+fx(c)}
if(m==="duel"||m==="gg"){const b=DF[d];return b.n+": "+b.hp+" health, "+Math.round(b.acc*100)+"% aim skill, reacts in "+REACT[d]+" s or more"+(m==="duel"?" \u00b7 A win pays "+b.coins+" coins, +20 per win streak (up to 5)":"")}
if(m==="parkour"){const k=PKD[d];return"Platform size "+k.sz[0]+" to "+k.sz[1]+", gaps "+k.gap[0]+" to "+k.gap[1]+(k.dj?", "+k.dj+" double-jump gap"+(k.dj>1?"s":""):"")}
}catch(e){}
return""}
function lobbyCards(){
const qc=$("qcard"),pc=$("pcard");if(!qc||!pc)return;
const qb=(Array.isArray(S.qb)?S.qb:[]).filter(q=>q&&q.need>0),started=qb.filter(q=>q.p>0).length,nx=qb.filter(q=>q.p<q.need).sort((a,b)=>(b.p/b.need)-(a.p/a.need)||a.t-b.t),ql=nx.map(q=>`<li><span>${esc(q.n)}</span><em>${q.p|0}/${q.need}${q.xp?` \u00b7 ${q.xp} XP`:""}</em><i class="lc-bar"><i style="--p:${(q.p/q.need).toFixed(3)}"></i></i></li>`).join("");
let h=`<div class="lc-h"><span class="cap">Daily quests</span>${questReady()&&qb.length?'<span class="lc-new"><i></i>New</span>':""}</div>`+(qb.length?`<div class="lc-big"><b data-n="${started}" data-k="q.s">${started}</b> of ${qb.length} started</div><div class="pip-bar lc-pips">${qb.map(q=>`<i${q.p>0?' class="on"':""}></i>`).join("")}</div>${ql?`<ul class="lc-list" aria-label="Next quests">${ql}</ul>`:""}`:'<div class="lc-big">No quests yet</div>')+`<button type="button" class="lc-btn press" data-a="page" data-v="quests">Open quests</button>`;
if(qc._h!==h){qc._h=h;qc.innerHTML=h;countUp(qc)}
const t=bpTier(),max=t>=BP_TIERS,lo=BP_XP[t]||0,span=Math.max(1,(BP_XP[t+1]||lo+1)-lo),into=Math.max(0,Math.min(span,(S.bpXP|0)-lo)),on=max?10:Math.floor(into/span*10),bc=S.bpClaim&&typeof S.bpClaim==="object"?S.bpClaim:{},nclaim=BP_REW.filter(r=>r.tier<=t&&!bc[r.tier]).length,rl=BP_REW.filter(r=>!bc[r.tier]).slice(0,16).map(r=>`<li>${gly(r.icon)}<span>${esc(r.n)}</span><em>${r.tier<=t?"Ready":"Tier "+r.tier}</em></li>`).join("");
h=`<div class="lc-h"><span class="cap">Battle pass</span><span class="lc-sm">Tier <b data-n="${t}" data-k="bp.t">${t}</b> of ${BP_TIERS}</span></div><div class="pip-bar lc-pips">${Array.from({length:10},(_,i)=>`<i${i<on?' class="on"':""}></i>`).join("")}</div><div class="lc-sub">${max?"Max tier reached":`<b data-n="${into}" data-k="bp.x">${into.toLocaleString()}</b> / ${span.toLocaleString()} XP`}</div>`+(rl?`<ul class="lc-list rw" aria-label="Next rewards">${rl}</ul>`:"")+(nclaim>0?`<button type="button" class="lc-btn go press" data-a="bpall">Claim ${nclaim} reward${nclaim>1?"s":""}</button>`:`<button type="button" class="lc-btn press" data-a="page" data-v="bp">Open battle pass</button>`);
if(pc._h!==h){pc._h=h;pc.innerHTML=h;countUp(pc)}}

function endCard(o){
const win=o.win===true,lose=o.win===false,end=$("end");end.classList.toggle("win",win);end.classList.toggle("lose",lose);end.classList.toggle("neu",!win&&!lose);
const t=$("et");t.className="endt"+(win?" win":lose?" lose":"");t.setAttribute("aria-label",o.title);{const wd=o.title.split(" "),ci={n:0};t.style.setProperty("--n",Math.max(...wd.map(w=>w.length)));t.innerHTML=wd.map(w=>'<span class="w">'+[...w].map(c=>`<b style="--i:${ci.n++}">${esc(c)}</b>`).join("")+"</span>").join("")}
$("emed").innerHTML=gly(win?"trophy":lose?"skull":"star");$("ek").textContent=win?"Match won":lose?"Match lost":"Well played";
$("es").textContent=o.sub||"";
$("est").innerHTML=(o.stats||[]).map(([a,b],i)=>`<div class="pg-kv" style="--i:${i}"><span>${esc(a)}</span><b data-n="${/^\d+$/.test(String(b))?b:""}">${esc(b)}</b></div>`).join("");
$("er").innerHTML=o.coins>0?`${gly("coin")}<span data-n="${o.coins}">+${o.coins} coins</span>`:"";hide("er",!(o.coins>0));
endAgain=o.again||"";hide("eagain",!endAgain);
$("hud").classList.add("hid");show("end");try{const b=$("eagain"),f=b&&!b.classList.contains("hid")?b:end.querySelector('[data-a="lobby"]');if(f)f.focus({preventScroll:true})}catch(e){}if(win){Cine.confetti(3);const live=()=>!end.classList.contains("hid")&&end.classList.contains("win");
setTimeout(()=>{if(!live())return;document.body.classList.add("shk");setTimeout(()=>document.body.classList.remove("shk"),220);try{flashScreen("#ffe27a")}catch(e){}},380);
setTimeout(()=>{if(live())Cine.confetti(4)},900);setTimeout(()=>{if(live())Cine.confetti(3)},1900)}
// count the numbers up while the tiles rise in
if(!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches))end.querySelectorAll("#est b[data-n],#er span[data-n]").forEach((e,i)=>{const n=+e.dataset.n;if(!n)return;const rw=e.parentNode.id==="er",t0=performance.now()+1100+(rw?500:i*100);e.textContent=rw?"+0 coins":"0";
const f=now=>{if(!end.isConnected||end.classList.contains("hid"))return;const k=Math.min(1,Math.max(0,(now-t0)/900)),v=Math.round(n*(1-Math.pow(1-k,3)));e.textContent=rw?"+"+v+" coins":v;if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)})}

function renderScoreboard(){
let rows;
if(PT.on)rows=Party.board();
else if(mode==="duel"||mode==="gg"||mode==="tut")rows=[{n:S.name,k:myS,d:opS,me:1},{n:DF[diff].n,k:opS,d:myS}];
else if(mode==="parkour")rows=[{n:S.name,k:PK.st.cp+1,d:PK.st.falls,me:1}];
else rows=[{n:S.name,k:mode==="range"?myS:kills,d:null,me:1}];
rows=rows.slice().sort((a,b)=>b.k-a.k);
const pkm=mode==="parkour"&&!PT.on,h="<table><tr><th>Player</th><th>"+(pkm?"Stage":"Kills")+"</th><th>"+(pkm?"Falls":"Deaths")+"</th></tr>"+rows.map(r=>`<tr class="tm${r.t==null?"":r.t}${r.me?" me":""}"><td>${esc(r.n)}</td><td>${r.k}</td><td>${r.d==null?"":r.d}</td></tr>`).join("")+"</table>";
const e=el("sbd");if(e._s!==h){e._s=h;e.innerHTML=h}}

// ---------- liquid thumb: slides a glass highlight to the active option of every segmented strip, from wherever the last one stood ----------
const Glide=(()=>{const seen=new Map(),RM=matchMedia("(prefers-reduced-motion:reduce)");let raf=0;
const key=(el,i)=>el.id||el.getAttribute("aria-label")||"seg"+i;
function sync(){raf=0;if(state==="play"&&!menuOpen)return; // mid-fight the HUD flips classes every frame; measuring hidden menu strips then forced a layout per frame
document.querySelectorAll(".seg:not(.tg),.shtabs").forEach((el,i)=>{
const on=el.querySelector(".b.on");let t=el.querySelector(":scope>.gthumb");
if(!on||!el.offsetWidth){if(t)t.classList.remove("go");el.classList.remove("glided");return}
const k=key(el,i),r={x:on.offsetLeft,y:on.offsetTop,w:on.offsetWidth,h:on.offsetHeight},p=seen.get(k);
if(!t){t=document.createElement("i");t.className="gthumb";t.setAttribute("aria-hidden","true");el.prepend(t);
const q=p||r;t.classList.add("still");t.style.width=q.w+"px";t.style.height=q.h+"px";t.style.transform="translate("+q.x+"px,"+q.y+"px)";if(p)t.classList.add("go");void t.offsetWidth;t.classList.remove("still")}
el.classList.add("glided");t.classList.add("go");
if(RM.matches)t.classList.add("still");
t.style.width=r.w+"px";t.style.height=r.h+"px";t.style.transform="translate("+r.x+"px,"+r.y+"px)";seen.set(k,r)})}
const go=()=>{if(!raf)raf=requestAnimationFrame(sync)};
const th=n=>n.classList&&n.classList.contains("gthumb");
new MutationObserver(m=>{if(m.some(x=>x.type==="attributes"?!th(x.target):(x.addedNodes.length||x.removedNodes.length)&&![...x.addedNodes,...x.removedNodes].every(th)))go()}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
addEventListener("resize",go);document.fonts&&document.fonts.ready.then(go);
return{sync:go}})();
// ---------- pages ----------
// UX pass: focus the Back button only when the player is on a keyboard (a forced ring after every tap looked like an error);
// each page also takes one history entry so the browser/hardware Back button returns to the lobby.
let kbNav=false,pgHist=false;
addEventListener("keydown",()=>{kbNav=true},true);addEventListener("pointerdown",()=>{kbNav=false},true);
addEventListener("popstate",()=>{if(view==="pg"&&state==="lobby"){pgHist=false;goLobby()}else if(view!=="pg")pgHist=false});
function pgHistPop(){if(!pgHist)return;pgHist=false;try{history.back()}catch(e){}}
function openPage(v){if(v==="bp"){BPV.ch=-1;BPV.st=""}
if(!PG[v])return;
if(PAGE==="load"&&v!=="load"&&Mus.prev){Mus.prev=null;Mus.go()}
PAGE=v;Thumb.flush();$("pgt").textContent=PG[v].t;$("pgk").textContent=pgCrumb(v);$("pgb").classList.remove("still");$("pgb").scrollTop=0;
renderPage(false);show("pg");enterEl($("pg"));try{if(!pgHist&&state==="lobby"){history.pushState({pg:v},"");pgHist=true}}catch(e){}
const b=document.querySelector("#pg .sh-h .b");if(b&&kbNav)b.focus({preventScroll:true});
}
const fkOf=r=>{const a=document.activeElement;return kbNav&&a&&r.contains(a)&&a.dataset&&a.dataset.a?[a.dataset.a,a.dataset.v]:null}, // a keyboard user keeps their place when a page repaints
fkBack=(r,k,alt)=>{if(!k)return;const n=r.querySelector(`[data-a="${k[0]}"]`+(k[1]!=null?`[data-v="${k[1]}"]`:"")),t=n&&!n.disabled?n:alt&&r.querySelector(alt);if(t)t.focus({preventScroll:true})};
function renderPage(still){
if(!PG[PAGE])return; // a claim made from the lobby asks for a repaint before any page was opened
$("pg").dataset.pg=PAGE; // css hooks for the page that shows (the shop has its own header look)
LoadoutPreview.stop();
const b=$("pgb"),fk=fkOf(b),st=b.scrollTop,sl=[...b.querySelectorAll(".strip")].map(s=>s.scrollLeft);
if(still!==false)b.classList.add("still");
b.innerHTML=PG[PAGE].f();b.querySelectorAll(".strip").forEach((s,i)=>{s.scrollLeft=sl[i]||0});b.scrollTop=st;
fkBack(b,fk,".shp .shc.sel");paintCoins();fillThumbs(b);Cine.scan(b);paintRanges();Glide.sync();LoadoutPreview.mount(b);SSpy.mount(b);window.AccountUI?.mount(b)}
// Settings anchor list: one IntersectionObserver marks the group nearest the top (aria-current); no scroll listener
const SSpy=(()=>{let io=null;
function mark(id){document.querySelectorAll(".pg-snav [data-v]").forEach(n=>{if(n.dataset.v===id)n.setAttribute("aria-current","true");else n.removeAttribute("aria-current")})}
function mount(root){if(io){io.disconnect();io=null}const nav=root.querySelector(".pg-snav");if(!nav)return;const secs=[...nav.querySelectorAll("[data-v]")].map(n=>document.getElementById(n.dataset.v)).filter(Boolean);if(!secs.length)return;mark(secs[0].id);
if(typeof IntersectionObserver!=="function")return;const seen=new Set();
io=new IntersectionObserver(es=>{for(const e of es){if(e.isIntersecting)seen.add(e.target);else seen.delete(e.target)}const top=secs.find(x=>seen.has(x));if(top)mark(top.id)},{root,rootMargin:"0px 0px -62% 0px",threshold:0});secs.forEach(x=>io.observe(x))}
return{mount,mark}})();

// shop
function roll(c){
const L=c.L.filter(x=>!x.free&&!x.bp&&!x.codeOnly),sec=L.filter(x=>x.r===5);
if(sec.length&&rnd()<.001)return pk(sec);
const tiers=[0,1,2,3,4].filter(r=>L.some(x=>x.r===r));let tot=0;tiers.forEach(r=>tot+=W[r]);let x=rnd()*tot;
for(const r of tiers){x-=W[r];if(x<=0)return pk(L.filter(y=>y.r===r))}
return pk(L.filter(y=>y.r<5))}
function wonHTML(w){
if(w.list&&w.list.length>1){const nw=w.list.filter(x=>!x.dup).length,rf=w.list.reduce((a,x)=>a+x.rf,0);
return`<div class="row"><div class="l"><b>Opened ${w.list.length} cases</b><small>${nw} new, ${w.list.length-nw} duplicate${w.list.length-nw==1?"":"s"}${rf?", refunded "+rf+" coins":""}</small></div></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:8px">${w.list.map(x=>`<div style="--rc:${rcol(x.it)};border:1px solid var(--rc);border-radius:12px;padding:6px;text-align:center;background:rgba(255,255,255,.05)">${thumb(x.it,{w:100,h:64})}<small class="rar" style="display:block">${R[x.it.r]}</small><small style="display:block;color:var(--ink)">${esc(x.it.n)}</small>${x.dup?`<small>+${x.rf}</small>`:""}</div>`).join("")}</div>`}
if(w.list)w=w.list[0];
return`<div class="won" style="--rc:${rcol(w.it)}">${thumb(w.it,{w:200,h:126})}<div><small class="rar">${R[w.it.r]}</small><b>${esc(w.it.n)}</b><small>${w.dup?"Duplicate, refunded "+w.rf+" coins":"Added to your collection"}</small></div></div>`}
function csStats(){
const s=S.cs,net=s.spent-s.ref,epic=s.r[3]+s.r[4]+s.r[5],pc=(a,b)=>b?Math.round(a/b*100)+"%":"0%",
tn=s.opened===0?"No cases opened yet. These numbers will be waiting for you.":s.dry>=25?s.dry+" cases in a row without an Epic or better. It is totally due.":s.dry>=10?s.dry+" cases since your last Epic or better. Just one more.":net>=3000?net.toLocaleString()+" coins gone for good. Imagine what you could have done with them.":s.dups>s.opened/2?"More than half your pulls were duplicates. The refunds are a nice touch though.":"Keep going. Statistically, something good will happen eventually.",
cell=(l,v,sub)=>`<div class="stc"><small>${l}</small><b>${v}</b>${sub?`<small>${sub}</small>`:""}</div>`;
return`<div class="csb"><h3>Your case stats</h3><div class="csg">`+cell("Coins spent",s.spent.toLocaleString())+cell("Cases opened",s.opened.toLocaleString())+cell("Net lost",net.toLocaleString(),"after "+s.ref.toLocaleString()+" refunded")+cell("Duplicates",s.dups.toLocaleString(),pc(s.dups,s.opened)+" of your pulls")+cell("Epic or better",epic.toLocaleString(),pc(epic,s.opened)+" of your pulls")+cell("Dry streak",s.dry,"cases since last Epic+")+cell("Coins per Epic+",epic?Math.round(net/epic).toLocaleString():"\u221e","net, on average")+cell("Best pull",s.opened?R[s.best]:"None yet")+`</div><div class="rr">`+s.r.map((n,i)=>`<span style="--rc:${RC[i]}">${R[i]} ${n}</span>`).join("")+`</div><div class="tn">${tn}</div></div>`}
// shop: two sections, Cases and Finishers. Kill finishers have their own tab instead of a row of buttons on the case page
const SH={tab:"cases",cat:"all",ff:"all",ic:"g",itf:"all",sel:null,pg:1,wl:false,more:false,sg:{}},finId=()=>S.own[S.fin]?S.fin:"f0";
const CM={"Gun Case":["gun","Guns","#ff8a3d"],"Skin Case":["paint","Skins","#c084fc"],"Knife Case":["blade","Knives","#7dd3fc"],"Emote Case":["shuf","Emotes","#f9a8d4"],"Outfit Case":["shirt","Outfits","#86efac"],"Profile Case":["prism","Profile","#fcd34d"],"Finisher Case":["burst","Finishers","#fb7185"],"Music Case":["disc","Music","#a5b4fc"],
"Sidearm Case":["gun","Guns","#fb923c"],"Close Quarters Case":["gun","Guns","#f87171"],"Marksman Case":["target","Guns","#38bdf8"],"Heavy Arms Case":["burst","Guns","#facc15"],
"Elemental Case":["flame","Skins","#fb7185"],"Street Case":["paint","Skins","#facc15"],"Mythic Case":["gem","Skins","#a78bfa"],
"Frontier Knife Case":["axe","Knives","#fbbf24"],"Arcane Knife Case":["blade","Knives","#818cf8"],
"Party Emote Case":["party","Emotes","#f472b6"],"Legend Emote Case":["crown","Emotes","#fbbf24"],
"Street Outfit Case":["cap","Outfits","#4ade80"],"Royal Outfit Case":["crown","Outfits","#fde047"],
"Avatar Case":["cool","Profile","#67e8f9"],"Backdrop Case":["prism","Profile","#a5b4fc"],"Prestige Backdrop Case":["eclipse","Profile","#f0abfc"],
"Chill Disc Case":["headp","Music","#7dd3fc"],"Hype Disc Case":["rush","Music","#fb7185"]};
const oddsHTML=()=>`<div class="odb" role="img" aria-label="Drop odds by rarity">${W.map((w,j)=>`<s style="flex:${w};background:${RC[j]}"></s>`).join("")}<s style="flex:.5;background:${RC[5]}"></s></div><div class="odl">${W.map((w,j)=>`<span style="--rc:${RC[j]}">${R[j]} ${w}%</span>`).join("")}<span style="--rc:${RC[5]}">Secret 0.1%</span></div>`;
// single items cost more than the case they drop from: Common 0.6x the case, Uncommon the same, then 2.5x, 6x and 14x. Secret items are case only
const IPM=[.6,1,2.5,6,14],caseOf=it=>CS.find(c=>c.L.includes(it)),itemPrice=it=>{const c=caseOf(it),m=IPM[it.r];return c&&m&&!it.free&&!it.bp&&!it.codeOnly?Math.round(c.p*m/50)*50:0};
const ITC=[["g","Guns",G.filter(x=>!x.bp&&!x.codeOnly),"gun"],["s","Skins",SK.filter(x=>!x.bp&&!x.codeOnly),"paint"],["n","Knives",KN.filter(x=>!x.bp&&!x.codeOnly),"blade"],["m","Emotes",EM.filter(x=>!x.bp&&!x.codeOnly),"shuf"],["p","Outfits",PS.filter(x=>!x.bp&&!x.codeOnly),"shirt"],["b","Backgrounds",BG.filter(x=>!x.bp&&!x.codeOnly),"prism"],["a","Avatars",AV.filter(x=>!x.bp&&!x.codeOnly),"cool"],["u","Music",MU.filter(x=>!x.bp&&!x.codeOnly),"disc"]],KLB={g:"Gun",s:"Gun skin",n:"Knife",m:"Emote",p:"Outfit",b:"Background",a:"Avatar",u:"Music disc"};
const itemTotal=()=>ITC.reduce((a,c)=>a+c[2].length,0),itemOwned=()=>ITC.reduce((a,c)=>a+c[2].filter(owns).length,0);
// ---------- shop (UI v6): pure helpers first, tests/ui-shop.test.cjs runs them in a sandbox ----------
function shopPage(L,p,n){const per=n>0&&n!==Infinity?n:0,pages=per?Math.max(1,Math.ceil(L.length/per)):1,pg=Math.min(Math.max(Math.floor(+p)||1,1),pages);return{items:per?L.slice((pg-1)*per,pg*per):L.slice(),page:pg,pages}}
function collectionSegs(o,t,s){s=s||20;return t>0?Math.round(Math.min(Math.max(+o||0,0),t)/t*s):0}
function statPips(v,m){return v>0&&m>0&&isFinite(v)?Math.min(10,Math.max(1,Math.ceil(Math.min(v/m,1)*10-1e-9))):1}
// ---------- shared page primitives (UI Phase B, Task 4): tests/ui-pages.test.cjs runs the pure ones in a sandbox ----------
// breadcrumb table: [group, page]. The group shows over the page title in the sheet header (#pgk); the page name is the page's own title (PG[k].t), never invented
const PGK={load:["Collection","Loadout"],index:["Collection","Index"],codes:["Collection","Redeem codes"],bp:["Progress","Battle Pass"],quests:["Progress","Quests"],board:["Progress","Leaderboard"],settings:["Account","Settings"],account:["Account","Account & profile"],help:["Help","How to play"],updates:["Help","Update Log"],servers:["Play","Servers"]};
function pgCrumb(k){return PGK[k]?PGK[k][0]:""}
// one block for a page that is loading, empty or failed. loading and empty announce politely (role status), error is an alert; the caller names the action (o.a, o.v, o.label)
function pgState(kind,o){o=o||{};const e=typeof esc==="function"?esc:x=>String(x),m=e(o.msg||(kind==="loading"?"Loading":kind==="error"?"Something went wrong.":"Nothing here yet.")),act=kind!=="loading"&&o.a?`<button type="button" class="b pg-sa${kind==="error"?" p":""}" data-a="${e(o.a)}"${o.v!=null?` data-v="${e(o.v)}"`:""}>${e(o.label||(kind==="error"?"Retry":"Continue"))}</button>`:"";return kind==="loading"?`<div class="pg-state loading" role="status" aria-live="polite"><div class="pg-skel" aria-hidden="true"><i></i><i></i><i></i></div><p>${m}</p></div>`:`<div class="pg-state ${kind}" role="${kind==="error"?"alert":"status"}">${o.title?`<b>${e(o.title)}</b>`:""}<p>${m}</p>${act}</div>`}
// where an item comes from, in a few words for a card strip (foundIn() has the full sentence and stays the source of truth for the detail panel)
function foundShort(it){if(it.codeOnly)return"Reward code";if(it.free)return"Starter item";const cs=CS.filter(c=>c.L.includes(it));return cs.length?cs[0].n+(cs.length>1?" +"+(cs.length-1):""):"Not available"}
// the state strip on a Loadout or Index card
const pgStrip=(k,t)=>k==="eq"?`<span class="shc-st st-eq">${ico("check",15)}Equipped</span>`:k==="own"?`<span class="shc-st st-own">${ico("check",15)}Owned</span>`:`<span class="shc-st st-case"${t?` title="${esc(t)}"`:""}>${ico("n-lock",14)}<span class="shc-stt">${esc(t||"Locked")}</span></span>`;
function wishIds(S){const w=S&&S.wish;return w&&typeof w==="object"&&!Array.isArray(w)?Object.keys(w).filter(k=>w[k]):[]}
function wishToggle(S,id){if(!S.wish||typeof S.wish!=="object"||Array.isArray(S.wish))S.wish={};if(S.wish[id])delete S.wish[id];else S.wish[id]=1;return !!S.wish[id]}
function shState(ow,eq,pr,coins){return eq?{k:"eq"}:ow?{k:"own"}:!pr?{k:"case"}:coins<pr?{k:"need",n:pr-coins}:{k:"buy",n:pr}}
const shopPer=()=>document.documentElement.classList.contains("mobile-ui")?Infinity:8;
const shKey=x=>x.L?"c"+CS.indexOf(x):x.id,shFind=k=>/^c\d+$/.test(k||"")?CS[+k.slice(1)]:I(k);
const HRT=`<svg class="shp-hi" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>`;
// pips are normalised to the strongest item of the same kind, from the numbers the strengths sheet and the weapon inspector already read
let _shM=null;const shM=()=>_shM||(_shM={d:Math.max(...G.map(g=>g.d*(g.pel||1))),f:Math.max(...G.map(g=>1/g.t)),m:Math.max(...G.map(g=>g.m)),rl:Math.min(...G.map(g=>g.rl)),kd:Math.max(...KN.map(k=>KNIFE_D*KNM[k.r])),kr:Math.max(...KN.map(k=>k.s.len*(1+.04*k.r))),ks:Math.max(...KN.map(k=>KSPD[ksty(k)]))});
// one stat row: a label, ten pips (value over the strongest of its kind) and the real number
function pipRow(l,v,m,txt){const p=statPips(v,m);return`<div class="shp-row"><span>${l}</span><div class="pip-bar" role="img" aria-label="${l}: ${p} of 10, ${txt}">${Array.from({length:10},(_,i)=>`<i${i<p?' class="on"':""}></i>`).join("")}</div><b>${txt}</b></div>`}
function shStats(it){
const k=PRE(it.id),M=shM(),row=pipRow;
if(k==="g")return row("Damage",it.d*(it.pel||1),M.d,it.d+(it.pel?" ×"+it.pel:""))+row("Fire rate",1/it.t,M.f,(1/it.t).toFixed(1)+"/s")+row("Magazine",it.m,M.m,it.m)+row("Reload",M.rl/it.rl,1,it.rl+"s");
if(k==="n"){const d=Math.round(KNIFE_D*KNM[it.r]),sp=KSPD[ksty(it)];return row("Damage",d,M.kd,d)+row("Reach",it.s.len*(1+.04*it.r),M.kr,Math.round(it.s.len*(1+.04*it.r)*100)+" cm")+row("Swing rate",sp,M.ks,sp+"/s")}
return""}
const shWished=()=>wishIds(S).filter(k=>I(k)&&!S.own[k]);
function shStrip(st){return st.k==="eq"?`<span class="shc-st st-eq">${ico("check",15)}Equipped</span>`:st.k==="own"?`<span class="shc-st st-own">${ico("check",15)}Owned</span>`:st.k==="buy"?`<span class="shc-st st-buy">${ico("n-coin",15)}${st.n.toLocaleString()}</span>`:st.k==="need"?`<span class="shc-st st-need">Need ${st.n.toLocaleString()} more</span>`:`<span class="shc-st st-case">${ico("n-lock",14)}Case only</span>`}
const shStWord=st=>st.k==="eq"?"equipped":st.k==="own"?"owned":st.k==="buy"?"costs "+st.n.toLocaleString()+" coins":st.k==="need"?"need "+st.n.toLocaleString()+" more coins":"case only";
function shCard(x,i,sel){
if(x.L){const m=CM[x.n]||["gift",x.n,"#ff8a3d"],n=x.L.filter(y=>!y.free&&!y.bp&&!y.codeOnly).length,st=shState(0,0,x.p*CQ,S.coins);
return`<button class="shc shc-case${sel?" sel":""}" data-a="shsel" data-v="${shKey(x)}" aria-pressed="${!!sel}" aria-label="${esc(x.n)}, ${n} items, ${shStWord(st)}" style="--cc:${m[2]};--i:${Math.min(i,14)}"><span class="shc-pv shc-art">${gly(m[0])}</span><span class="shc-n">${esc(x.n)}</span><span class="cap shc-r">${n} items</span>${shStrip(st)}</button>`}
const fin=PRE(x.id)==="f",st=shState(owns(x),fin&&finId()===x.id,itemPrice(x),S.coins);
return`<button class="shc${sel?" sel":""}${owns(x)?"":" lock"}" data-a="shsel" data-v="${x.id}" aria-pressed="${!!sel}" aria-label="${esc(x.n)}, ${R[x.r]}, ${shStWord(st)}" style="--rc:${rcol(x)};--i:${Math.min(i,14)}"><span class="shc-pv">${thumb(x,{w:200,h:110})}</span><span class="shc-n">${esc(x.n)}</span><span class="cap shc-r">${R[x.r]}</span>${shStrip(st)}</button>`}
function shOpts(){return`<div class="shp-opts"><div class="seg fit tg"><button class="b${S.skipCase?" on":""}" data-a="skipc" aria-pressed="${!!S.skipCase}"${CB?" disabled":""}>Skip animation</button><button class="b${S.autoCase?" on":""}" data-a="autoc" aria-pressed="${!!S.autoCase}"${CB?" disabled":""}>Auto open</button></div></div>`}
function shSideHTML(x){
if(!x)return`<div class="shp-scroll"><p class="shp-empty">${SH.wl?"Nothing saved here yet. Tap the heart on any item to keep it for later.":"Nothing to show here yet."}</p></div>`;
const more=`<button class="shp-mt" data-a="shmore" aria-expanded="${!!SH.more}"${CB?" disabled":""}>Details${ico("n-chev",16)}</button>`;
if(x.L){const m=CM[x.n]||["gift",x.n,"#ff8a3d"],items=x.L.filter(y=>!y.free&&!y.bp&&!y.codeOnly),got=items.filter(owns).length,cost=x.p*CQ,st=shState(0,0,cost,S.coins),idx=CS.indexOf(x),
chase=items.filter(y=>y.r>=4&&y.r<5).slice(0,2).map(y=>esc(y.n)).join(", ");
return`<div class="shp-scroll"><div class="shp-top"><div class="shp-pvw shp-art" style="--cc:${m[2]}">${gly(m[0])}</div><div class="shp-hd"><span class="cap shp-tag" style="--rc:${m[2]}">${m[1]} case</span><h2 class="shp-name">${esc(x.n)}</h2></div></div>
<div class="shp-more"><p class="shp-desc">${got} of ${items.length} items collected${chase?` · chase: <b>${chase}</b>`:""}. Duplicates refund 12% of the price.</p>${oddsHTML()}${csStats()}</div></div>
<div class="shp-foot">${shOpts()}<div class="seg fit shp-q" role="group" aria-label="Open at once"><small>Open at once</small>${[1,2,3,5,10].map(n=>`<button class="b${CQ===n?" on":""}" data-a="cq" data-v="${n}"${CB?" disabled":""}>×${n}</button>`).join("")}</div>
<div class="shp-fr"><button class="b p shp-buy" data-a="case" data-v="${idx}"${st.k==="buy"&&!CB?"":" disabled"}>${ico("n-coin",18)}${st.k==="need"?"Need "+st.n.toLocaleString()+" more":"Open · "+cost.toLocaleString()}${st.k==="buy"&&!CB?`<kbd class="cap shp-key">Enter</kbd>`:""}</button>${more}</div></div>`}
const k=PRE(x.id),fin=k==="f",ow=owns(x),eq=fin&&finId()===x.id,pr=itemPrice(x),st=shState(ow,eq,pr,S.coins),wl=wishIds(S).includes(x.id),cs=caseOf(x),
sx=GSX[x.n]&&k==="g"?GSX[x.n][0][0]:KSX[x.n]&&k==="n"?KSX[x.n][0][0]:"",
desc=fin?x.d:k==="u"?x.desc||"":(KLB[k]+(k==="g"?" · "+gClass(x):"")+(cs?". Drops from the "+cs.n+(sx?". "+sx:"."):".")),
dis=CB?" disabled":"",sts=shStats(x);
let buy;
if(st.k==="eq")buy=`<button class="b shp-buy" disabled>${ico("check",18)}Equipped</button>`;
else if(st.k==="own")buy=fin?`<button class="b p shp-buy" data-a="fin" data-v="${x.id}"${dis}>Equip<kbd class="cap shp-key">Enter</kbd></button>`:`<button class="b shp-buy" disabled>${ico("check",18)}Owned</button>`;
else if(st.k==="case")buy=`<button class="b shp-buy" disabled>${ico("n-lock",18)}Case only</button>`;
else if(st.k==="need")buy=`<button class="b shp-buy" disabled>${ico("n-coin",18)}Need ${st.n.toLocaleString()} more</button>`;
else buy=fin?`<button class="b p shp-buy" data-a="finbuy" data-v="${x.id}"${dis}>${ico("n-coin",18)}Buy and equip · ${st.n.toLocaleString()}<kbd class="cap shp-key">Enter</kbd></button>`:`<button class="b p shp-buy" data-a="itembuy" data-v="${x.id}"${dis}>${ico("n-coin",18)}Buy · ${st.n.toLocaleString()}<kbd class="cap shp-key">Enter</kbd></button>`;
return`<div class="shp-scroll" style="--rc:${rcol(x)}"><div class="shp-top"><div class="shp-pvw">${thumb(x,{w:320,h:120})}</div><div class="shp-hd"><span class="cap shp-tag">${R[x.r]}</span><h2 class="shp-name">${esc(x.n)}</h2></div>${ow?"":`<button class="shp-heart${wl?" on":""}" data-a="wish" data-v="${x.id}" aria-pressed="${wl}" aria-label="${wl?"Remove from wishlist":"Add to wishlist"}"${dis}>${HRT}</button>`}</div>
<div class="shp-more"><p class="shp-desc">${esc(desc)}</p>${sts?`<div class="shp-stats">${sts}</div>`:""}${wshBtn(x)}${ow&&!fin?`<button class="shp-lk" data-a="page" data-v="load"${dis}>Equip in Loadout</button>`:""}${st.k==="case"&&cs?`<p class="shp-note">This one only drops from the ${esc(cs.n)}.</p>`:""}</div></div>
<div class="shp-foot"><div class="shp-fr">${buy}${more}</div></div>`}
function shPaint(){const r=document.querySelector(".shp");if(!r){renderPage(true);return} // a selection repaints the ring and the right panel only; the grid and its pictures stay
r.querySelectorAll(".shc.sel").forEach(c=>{c.classList.remove("sel");c.setAttribute("aria-pressed","false")});
const c=[...r.querySelectorAll(".shc")].find(x=>x.dataset.v===SH.sel);if(c){c.classList.add("sel");c.setAttribute("aria-pressed","true")}
r.querySelectorAll(".shp-fc").forEach(f=>{const on=f.dataset.v===SH.sel;f.classList.toggle("sel",on);f.setAttribute("aria-pressed",String(on))});
const sd=r.querySelector(".shp-side"),fk=fkOf(sd);sd.innerHTML=shSideHTML(shFind(SH.sel));fillThumbs(sd);fkBack(sd,fk,".shp-buy:not(:disabled)");const w=r.querySelector(".shp-wl em");if(w)w.textContent=shWished().length}
function pShop(){
const cases=CS.filter(c=>c.L!==FN),fcase=CS.find(c=>c.L===FN),fo=FN.filter(owns).length,wl=SH.wl&&SH.tab!=="cases"?new Set(shWished()):null,nW=shWished().length,per=shopPer(),
top=WON?wonHTML(WON):"",bt=(k,l,ic,em)=>`<button class="b${SH.tab===k?" on":""}" role="tab" aria-selected="${SH.tab===k}" data-a="shtab" data-v="${k}"${CB?" disabled":""}>${gly(ic,18)}${l}<em>${em}</em></button>`,
tabs=`<div class="tabs shtabs" role="tablist" aria-label="Shop section">${bt("cases","Cases","gift",cases.length)}${bt("fin","Finishers","burst",fo+"/"+FN.length)}${bt("items","Items","gun",itemOwned()+"/"+itemTotal())}</div>`,
chip=(a,k,on,l,em)=>`<button class="b${on?" on":""}" data-a="${a}" data-v="${k}" aria-pressed="${on}">${l}${em==null?"":`<em>${em}</em>`}</button>`,
flt=(a,cur,N,O)=>`<div class="shp-flt" role="group" aria-label="Filter">${[["all","All",N],["own","Owned",O],["lock","Locked",N-O]].map(([k,l,n])=>chip(a,k,cur===k,l,n)).join("")}</div>`;
let L,chips,cap,own,tot,crumb;
if(SH.tab==="items"){const C=ITC.find(c=>c[0]===SH.ic)||ITC[0],all=C[2].filter(x=>!wl||wl.has(x.id));
L=all.filter(x=>SH.itf==="own"?owns(x):SH.itf==="lock"?!owns(x):true).sort((a,b)=>a.r-b.r);own=C[2].filter(owns).length;tot=C[2].length;crumb="Items · "+C[1];cap=wl?"Wishlist · "+C[1]+" · "+all.length+" saved":C[1]+" · "+own+" / "+tot+" owned";
chips=`<div class="shp-cats" role="group" aria-label="Item type">${ITC.map(c=>chip("shic",c[0],C===c,c[1],wl?c[2].filter(x=>wl.has(x.id)).length:c[2].filter(owns).length+"/"+c[2].length)).join("")}</div>`+flt("shif",SH.itf,C[2].length,own)}
else if(SH.tab==="fin"){L=FN.filter(x=>(SH.ff==="own"?owns(x):SH.ff==="lock"?!owns(x):true)&&(!wl||wl.has(x.id)));own=fo;tot=FN.length;crumb="Finishers";cap=(wl?"Wishlist · Finishers · "+FN.filter(x=>wl.has(x.id)).length+" saved":"Finishers · "+fo+" / "+FN.length+" owned");
const fk=shKey(fcase),fs=shState(0,0,fcase.p*CQ,S.coins);chips=`<button class="shp-fc${SH.sel===fk?" sel":""}" data-a="shsel" data-v="${fk}" aria-pressed="${SH.sel===fk}" aria-label="Finisher Case, ${shStWord(fs)}">${gly("burst",18)}Finisher Case<em>${fcase.p*CQ>S.coins?"Need "+(fcase.p*CQ-S.coins).toLocaleString()+" more":ico("n-coin",15)+(fcase.p*CQ).toLocaleString()}</em></button>`+flt("shff",SH.ff,FN.length,fo)}
else{const grp=c=>(CM[c.n]||[0,c.n])[1],cats=[["all","All"]].concat([...new Set(cases.map(grp))].map(g=>[g,g]));
L=cases.filter(c=>SH.cat==="all"||grp(c)===SH.cat);const its=cases.flatMap(c=>c.L.filter(x=>!x.free&&!x.bp&&!x.codeOnly));own=its.filter(owns).length;tot=its.length;crumb="Cases";cap="Cases · "+own+" / "+tot+" items collected";
chips=`<div class="shp-cats" role="group" aria-label="Case type">${cats.map(([k,l])=>chip("shcat",k,SH.cat===k,l)).join("")}</div>`}
const pg=shopPage(L,SH.pg,per);SH.pg=pg.page;
const cur=pg.items.find(x=>shKey(x)===SH.sel)||(SH.tab==="fin"&&fcase&&SH.sel===shKey(fcase)?fcase:pg.items[0]);SH.sel=cur?shKey(cur):null;
const segs=collectionSegs(own,tot),sk=SH.tab+":"+(SH.tab==="items"?SH.ic:""),was=SH.sg[sk];SH.sg[sk]=segs;
const bar=Array.from({length:20},(_,i)=>`<i${i<segs?` class="on${was!=null&&i>=was&&i<segs?" pop":""}"`:""}></i>`).join(""),
nav=(d,l,dis)=>`<button class="shp-pgb pill v6" data-a="shpage" data-v="${d}" aria-label="${l}"${dis||CB?" disabled":""}>${ico("n-chev",18)}</button>`;
return`<div class="shp v6${SH.more?" more":""}" data-tab="${SH.tab}"><div class="shp-head"><div class="shp-hl"><div class="cap shp-crumb">Shop · ${crumb}</div>${tabs}</div><button class="shp-wl pill v6" data-a="shwish" aria-pressed="${!!SH.wl}"${CB?" disabled":""}>${HRT}<span class="shp-wlt">Wishlist</span><em>${nW}</em></button></div>
<div class="shp-chips">${chips}</div>
<div class="shp-body"><div class="shp-main"><div id="reelbox" aria-live="polite">${top}</div><div class="shp-grid stagger">${pg.items.length?pg.items.map((x,i)=>shCard(x,i,x===cur)).join(""):`<p class="lke">${SH.wl?"Nothing on your wishlist here yet. Pick an item and tap the heart.":"Nothing here yet."}</p>`}</div>
<div class="shp-coll">${nav(-1,"Previous page",pg.page<=1)}<span class="cap shp-cap">${esc(cap)}</span><div class="shp-seg" role="img" aria-label="${own} of ${tot} collected">${bar}</div><span class="cap shp-pgn">Page ${pg.page} of ${pg.pages}</span>${nav(1,"Next page",pg.page>=pg.pages)}</div>
<small class="shp-fine">${SH.tab==="items"?"Prices follow the case each item drops from. Bought items go to your collection, then equip them in Loadout.":SH.tab==="fin"?"Your finisher: "+I(finId()).n+". "+I(finId()).d+" It plays every time you eliminate someone. Common to Legendary finishers can be bought directly; Secret ones only drop from the Finisher Case.":"Pick a case, set how many to open, and the odds are on every case."}</small></div>
<aside class="shp-side" aria-label="Selected item">${shSideHTML(cur)}</aside></div></div>`}
function openCase(i){
const c=CS[i],n=clamp(CQ,1,10);if(!c||CB||S.coins<c.p*n)return;
S.coins-=c.p*n;S.cs.spent+=c.p*n;CB=1;WON=null;snd("chest");sv();paintCoins();
const wins=Array.from({length:n},()=>roll(c)),best=wins.reduce((a,b)=>b.r>a.r?b:a),zm=n>6?.5:n>3?.65:n>1?.85:1,N=44,WI=36;
const box=$("reelbox");try{box.scrollIntoView({block:"nearest"})}catch(e){} // the docked Open button on a phone can be far below the reel
const fast=matchMedia("(prefers-reduced-motion:reduce)").matches||!!S.skipCase,dur=fast?200:4600,rare=best.r>=3&&!fast;
const finish=()=>{const list=wins.map(w=>{const dup=owns(w);let rf=0;if(dup){rf=Math.floor(c.p*.12);S.coins+=rf;S.cs.ref+=rf;S.cs.dups++}else S.own[w.id]=1;S.cs.opened++;S.cs.r[w.r]=(S.cs.r[w.r]|0)+1;if(w.r>=3)S.cs.dry=0;else S.cs.dry++;S.cs.best=Math.max(S.cs.best,w.r);return{it:w,dup,rf}});
WON={list};CB=0;SH.ot=performance.now();qAdd("cases",n);sv();if(!fast&&best.r>=2){const bw=list.find(x=>x.it===best)||{};Cine.reward({title:bw.dup?"Duplicate unlocked":"New unlock",item:best,r:best.r,sub:R[best.r]+(bw.dup?" · duplicate, +"+bw.rf+" coins":"")})}if(S.cs.dry>=8)toast("Dry streak: "+S.cs.dry+" cases without an Epic or better. "+S.cs.spent.toLocaleString()+" coins spent so far",3600);if(!rare)snd(best.r>=3?"win":"pick");
if(view==="pg"&&PAGE==="shop")renderPage(true);
else toast((list[0].dup?"Duplicate ":"New: ")+list[0].it.n);
if(S.autoCase&&S.coins>=c.p*n&&view==="pg"&&PAGE==="shop")setTimeout(()=>openCase(i),400)};
if(fast){box.innerHTML="";finish();return}
box.innerHTML=wins.map(win=>{const cards=[];for(let k=0;k<N;k++)cards.push(k===WI?win:pk(c.L));
return`<div class="reelwrap" style="zoom:${zm};margin-bottom:${n>1?4:0}px"><div class="reel">${cards.map(it=>`<div class="rc" style="--rc:${rcol(it)}">${thumb(it,{w:160,h:100})}<span style="font-size:.72rem">${esc(it.n)}</span></div>`).join("")}</div></div>`}).join("");
fillThumbs(box);
$("pgb").querySelectorAll(".shp button").forEach(b=>b.disabled=true);
const cw=box.clientWidth/zm;
box.querySelectorAll(".reel").forEach(reel=>{const stop=WI*104+48-cw/2+(rnd()-.5)*60;
reel.animate([{transform:"translateX(0)"},{transform:`translateX(${-stop}px)`}],{duration:dur,easing:"cubic-bezier(.12,.72,.08,1)",fill:"forwards"})});
setTimeout(()=>box.querySelectorAll(".reel").forEach(rl=>{const c=rl.children[WI];if(c)c.classList.add("win")}),dur);
snd("tick",.6);
if(rare)setTimeout(()=>rareFx(best),dur-200);
setTimeout(finish,dur+(rare?2000:250))}

// loadout
function stripOf(title,L,a,f,cur,o){
o=o||{};return`<div class="sec"><h3>${title}</h3><div class="strip">`+L.filter(owns).map((it,i)=>card(it,{a,f,sel:cur===it.id,i,badge:cur===it.id,w:o.w||200,h:o.h||124,sk:o.sk&&o.sk(it)})).join("")+"</div></div>"}
const LK={cat:"g",sel:null,own:0};
const LKC=[["g","Guns",G,"gun","g"],["s","Skins",SK,"paint","s"],["k","Knives",KN,"blade","k"],["p","Outfits",PS,"shirt","p"],["m","Emotes",EM,"shuf","e"],["bg","Backgrounds",BG,"prism","bg"],["av","Avatars",AV,"cool","av"],["u","Music discs",MU,"disc","mh"],["f","Finishers",FN,"burst","fin"]];
const lkEq=(c,e)=>c==="f"?finId():c==="bg"||c==="av"?S[c]:c==="u"?S[LK.ms||"mh"]:c==="m"?e.e[LD.slot]:e[c];
// One reusable renderer; models, effects and scheduled bursts belong to this panel.
const LoadoutPreview=(()=>{
let renderer=null,scene=null,camera=null,model=null,host=null,observer=null,raf=0,last=0;
let item=null,cat="",time=0,paused=false,cycle=-1,queue=[],particles=[],mesh=null,flash=0;
let pivot=null,radius=1,targetY=0,baseY=0,cursor=0;
const matrix=new T.Matrix4(),rotation=new T.Quaternion(),pos=new T.Vector3(),scale=new T.Vector3(),color=new T.Color();
const zero=new T.Matrix4().makeScale(0,0,0),reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
function markup(it,c){
if(c==="bg"||c==="av"){
const bg=c==="bg"?it:I(S.bg),av=c==="av"?it:I(S.av);
return`<div class="lk-profile" style="background:${bg.css}" role="img" aria-label="${esc(it.n)} profile preview"><span>${gly(av.e)}</span><b>${esc(S.name)}</b><small>Profile preview</small></div>`}
if(!["g","s","k","p","m","f"].includes(c))return thumb(it,{w:420,h:250});
return`<div class="lk-live" data-preview="${it.id}" data-category="${c}"><div class="lk-fallback">${thumb(it,{w:420,h:250,sk:c==="g"?eq().s:undefined})}</div><i class="lk-flash" aria-hidden="true"></i></div><div class="lk-controls"><small class="lk-preview-status">Loading preview…</small><button class="b" data-a="lkplay" disabled>Pause preview</button><button class="b" data-a="lkreplay" disabled>Replay</button></div>`}
function release(){
if(!scene)return;
// These materials, textures and blob geometry are also used by the match.
const shared=new Set([MDK,MMT,MWD,MGL,MBL,MRD,MMG,RAILM,HURT,BLOBM,...Object.values(SKM)]);
const maps=new Set([ENV,FLASH,BLOBT]);shared.forEach(m=>{if(m)Object.values(m).forEach(v=>{if(v&&v.isTexture)maps.add(v)})});
const geometries=new Set(),materials=new Set(),textures=new Set();
scene.traverse(o=>{
if(o.geometry&&o.geometry!==BLOBG&&!o.isSprite)geometries.add(o.geometry);
for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])if(!shared.has(m)){
materials.add(m);Object.values(m).forEach(v=>{if(v&&v.isTexture&&!maps.has(v))textures.add(v)})}
});
geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
if(mesh&&mesh.dispose)mesh.dispose();
if(renderer)renderer.renderLists.dispose();
}
function stop(){
cancelAnimationFrame(raf);raf=0;if(observer)observer.disconnect();observer=null;
release();if(renderer)renderer.domElement.remove();
scene=camera=model=host=item=pivot=mesh=null;queue=[];particles=[];last=0;
}
function resize(){
if(!host||!camera)return;
const w=host.clientWidth||300,h=host.clientHeight||260;
renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
const angle=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect));
const distance=radius/Math.sin(angle)*1.1;
camera.position.set(0,targetY+distance*.07,distance);camera.lookAt(0,targetY,0);
renderer.render(scene,camera);
}
function burst(p,col,n,spd,size,up,grav){
for(let i=0;i<Math.max(2,n||14);i++){
const o=particles[cursor=(cursor+1)%particles.length],a=rnd()*6.283,e=rnd()*2-.4,sp=(spd||5)*(.3+rnd()*.7);
Object.assign(o,{x:p.x,y:p.y,z:p.z,vx:Math.cos(a)*sp*(1-Math.abs(e)*.3),vz:Math.sin(a)*sp*(1-Math.abs(e)*.3),vy:e*sp+(up||0),l:.5+rnd()*.5,s:(size||.1)*(.6+rnd()*.8),g:grav==null?14:grav});
o.max=o.l;mesh.setColorAt(cursor,color.setHex(col))}
mesh.instanceColor.needsUpdate=true;
}
function stepParticles(dt){
for(let i=0;i<particles.length;i++){
const o=particles[i];if(o.l<=0)continue;o.l-=dt;
if(o.l<=0){mesh.setMatrixAt(i,zero);continue}
o.vy-=o.g*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;
if(o.y<.03){o.y=.03;o.vy*=-.3;o.vx*=.6;o.vz*=.6}
const k=o.s*Math.min(1,o.l/o.max*2);pos.set(o.x,o.y,o.z);scale.set(k,k,k);mesh.setMatrixAt(i,matrix.compose(pos,rotation,scale))}
mesh.instanceMatrix.needsUpdate=true;
}
function advance(dt){
time+=dt;
if(cat==="m")model.position.y=baseY+danceHuman(model,time,item.k,.35);
else if(cat==="f"){
const next=Math.floor(time/3.5),phase=time%3.5;
model.visible=phase<.45;
if(phase>=.45&&next!==cycle){cycle=next;playFinisher(item,{x:0,y:0,z:0},{burst,
later(fn,ms){queue.push({at:time+ms/1000,fn})},
flash(c){flash=.12;host.querySelector(".lk-flash").style.background=c}})}
const due=queue.filter(q=>q.at<=time);queue=queue.filter(q=>q.at>time);due.forEach(q=>q.fn());stepParticles(dt);
flash=Math.max(0,flash-dt*.5);host.querySelector(".lk-flash").style.opacity=flash;
}else pivot.rotation.y=time*.6;
}
function controls(){
if(!host)return;const bar=host.nextElementSibling;
bar.querySelector('[data-a="lkplay"]').textContent=paused?"Play preview":"Pause preview";
bar.querySelector("small").textContent=paused?"Paused":cat==="f"?"Effect preview · looping":cat==="m"?"Emote preview · looping":"360° preview";
bar.querySelectorAll("button").forEach(b=>b.disabled=false);
}
function reset(){
time=0;cycle=-1;queue=[];flash=0;cursor=0;
if(mesh){particles.forEach((p,i)=>{p.l=0;mesh.setMatrixAt(i,zero)});mesh.instanceMatrix.needsUpdate=true}
if(host)host.querySelector(".lk-flash").style.opacity=0;
advance(0);renderer.render(scene,camera);
}
function frame(now){
if(!host||!host.isConnected||view!=="pg"||PAGE!=="load"){stop();return}
raf=requestAnimationFrame(frame);
if(document.hidden||paused){last=0;return}
const box=host.getBoundingClientRect();if(box.bottom<0||box.top>innerHeight){last=0;return}
if(last&&now-last<1000/30)return;
const dt=last?Math.min(.06,(now-last)/1000):0;last=now;
advance(dt);renderer.render(scene,camera);
}
function mount(root){
if(PAGE!=="load")return;
if(LK.cat!=="u"&&Mus.prev){Mus.prev=null;Mus.go()}
host=root.querySelector("[data-preview]");if(!host)return;
const panel=host;
try{
item=I(host.dataset.preview);cat=host.dataset.category;
if(!renderer){renderer=new T.WebGLRenderer({antialias:!SOFT,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0x000000,0)}
scene=new T.Scene();scene.add(new T.HemisphereLight(0xa9d2ce,0x7c7054,LU(.67)));
const key=new T.DirectionalLight(0xffe0a5,LU(.85));key.position.set(3,4,5);scene.add(key);
const rim=new T.DirectionalLight(0xa9d2ce,LU(.3));rim.position.set(-4,3,-3);scene.add(rim);
camera=new T.PerspectiveCamera(35,1,.05,100);pivot=new T.Group();scene.add(pivot);
const outfit=cat==="p"?item:I(eq().p);
if(cat==="g"||cat==="s"){model=buildGun(cat==="g"?item:GB(eq().g),cat==="s"?item:I(eq().s)).grp;model.rotation.y=Math.PI/2+.4}
else if(cat==="k"){model=buildKnife(item).grp;model.rotation.set(0,-Math.PI/2-.35,.25)}
else{model=mkHuman({body:outfit.c,trim:outfit.t,style:outfit.sty});model.rotation.y=.35}
pivot.add(model);
model.traverse(o=>{if(o.userData.blob)o.visible=false});
baseY=cat==="m"||cat==="f"?.04:0;
if(cat==="m"||cat==="f"){
targetY=cat==="f"?2.8:1.45;radius=cat==="f"?3.65:2.1;
const floor=new T.Mesh(new T.CircleGeometry(cat==="f"?4:1.7,48),new T.MeshBasicMaterial({color:0x334155,transparent:true,opacity:.35,side:T.DoubleSide}));floor.rotation.x=-Math.PI/2;floor.position.y=-.04;scene.add(floor);
}else{
const box=new T.Box3().setFromObject(model),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
model.position.sub(center);radius=size.length()/2;targetY=0;
}
if(cat==="f"){
mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),320);mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
particles=Array.from({length:320},(_,i)=>{mesh.setMatrixAt(i,zero);mesh.setColorAt(i,color.setHex(0xffffff));return{l:0}});scene.add(mesh);
}
const canvas=renderer.domElement;canvas.setAttribute("role","img");canvas.setAttribute("aria-label",item.n+" preview");host.appendChild(canvas);host.classList.add("ready");
paused=reduced();resize();reset();
// Reduced motion starts on a representative still; Play is always available.
if(paused){for(let i=0;i<48;i++)advance(1/60);renderer.render(scene,camera)}
controls();observer=new ResizeObserver(resize);observer.observe(host);raf=requestAnimationFrame(frame);
}catch(error){
stop();panel.classList.remove("ready");panel.nextElementSibling.querySelector("small").textContent="Live preview unavailable";
console.warn("Loadout preview unavailable",error);
}}
function toggle(){if(!host)return;paused=!paused;last=0;controls()}
function replay(){if(!host)return;paused=false;last=0;reset();controls()}
function reveal(){const panel=document.querySelector(".lkp");if(panel&&matchMedia("(max-width: 860px)").matches)panel.scrollIntoView({block:"start",behavior:"instant"})}
return{markup,mount,stop,toggle,replay,reveal};
})();

const RIC={g:"gun",s:"paint",k:"blade",p:"shirt",f:"burst",bg:"prism",av:"cool",mh:"disc",mm:"rush"};
function pLoad(){
const e=eq(),C=LKC.find(x=>x[0]===LK.cat)||LKC[0],L=C[2].filter(x=>!LK.own||owns(x)),sk=e.s;
const cur=lkEq(C[0],e),isEq=it=>C[0]==="m"?e.e.includes(it.id):C[0]==="u"?(it.id===S.mh||it.id===S.mm):cur===it.id;
let pv=LK.sel&&C[2].some(x=>x.id===LK.sel)?I(LK.sel):(cur&&I(cur))||C[2].find(owns)||C[2][0];
// emote slots (keys 3 to 7) sit beside the slot picker
const emo=`<div class="pg-emo" role="group" aria-label="Emote slots, keys 3 to 7"><span class="cap pg-emol">${gly("shuf",16)}Emote slots</span><div class="slots5">`+[0,1,2,3,4].map(i=>{const it=e.e[i]&&I(e.e[i]);return`<button class="slot${LD.slot===i&&C[0]==="m"?" on":""}" data-a="slot" data-v="${i}" aria-label="Emote slot ${i+1}${it?": "+esc(it.n):", empty"}">${it?gly(it.e):ico("close",18)}<small>${kw("Key "+(i+3),"Slot "+(i+1))}</small></button>`}).join("")+`</div></div>`;
// slot picker, a segmented row (Glide slides its thumb)
let h=`<div class="lk pg-lk v6"><div class="pg-top"><div class="seg pg-seg" role="tablist" aria-label="Loadout slot">${[0,1,2,3,4].map(i=>`<button class="b${i===S.cur?" on":""}" role="tab" aria-selected="${i===S.cur}" data-a="ld" data-v="${i}" aria-label="Loadout ${i+1}"><span class="pg-w">Loadout </span>${i+1}</button>`).join("")}</div>${emo}</div>`;
// preview panel
let note="";if(pv){const c=PRE(pv.id);note=owns(pv)?(c==="u"?(pv.id===S.mh&&pv.id===S.mm?"Playing at home and in matches":pv.id===S.mh?"Your home music":pv.id===S.mm?"Your match music":"Owned. Tap it to put it in the "+((LK.ms||"mh")==="mm"?"match":"home")+" slot."):isEq(pv)?"Equipped in this loadout":"Owned. Tap it to equip."):"Locked. "+foundIn(pv)}
if(pv&&C[0]==="f")note=(owns(pv)?(isEq(pv)?"Equipped. It plays on every elimination. ":"Owned. Tap it to equip. "):"Locked. "+foundIn(pv)+". ")+pv.d;
const st=pv&&(C[0]==="g"||C[0]==="k")?shStats(pv):""; // ten pips each, the same numbers as the shop panel and the strengths sheet
const rows=[["g","Gun",e.g],["s","Skin",e.s],["k","Knife",e.k],["p","Outfit",e.p],["f","Finisher",finId()],["bg","Background",S.bg],["av","Avatar",S.av],["mh","Home music",S.mh],["mm","Match music",S.mm]].map(([c,l,id])=>{const it=I(id),ms=c==="mh"||c==="mm",on=ms?C[0]==="u"&&(LK.ms||"mh")===c:C[0]===c,nm=it?esc(it.n):"Nothing equipped";return`<button class="lkr pg-row${on?" on":""}" data-a="${ms?"lkms":"lkcat"}" data-v="${c}" aria-pressed="${on}" aria-label="${l}: ${nm}" style="--rc:${it?rcol(it):"#94a3b8"}"><span class="pg-ri">${gly(RIC[c],17)}</span><span class="pg-rt"><small>${l}</small><b>${nm}</b></span><i aria-hidden="true"></i></button>`}).join("");
h+=`<aside class="lkp pg-side" aria-label="Preview"><div class="lkpv" style="--rc:${pv?rcol(pv):"#94a3b8"}">${pv?LoadoutPreview.markup(pv,C[0]):""}${pv&&isEq(pv)?`<span class="eqb big">${ico("check",14)}Equipped</span>`:pv&&!owns(pv)?`<span class="eqb lockb">${ico("n-lock",13)}Locked</span>`:""}</div>
<div class="lkn" style="--rc:${pv?rcol(pv):"#94a3b8"}"><small class="rar">${pv?R[pv.r]:""} ${C[1].replace(/s$/,"")}</small><h3>${pv?esc(pv.n):"Nothing here"}</h3><p>${esc(note)}</p></div>${st?`<div class="shp-stats lks">${st}</div>`:""}${wshBtn(pv)}${C[0]==="u"?discPanel(pv):""}</aside>
<div class="lkm pg-main"><section class="pg-sec" aria-labelledby="lkh1"><h3 class="cap pg-h" id="lkh1">${ico("n-load",16)}This loadout</h3><div class="lkrs pg-rows">${rows}</div></section>
<div class="pg-chips"><div class="lkc" role="tablist" aria-label="Item type">${LKC.map(c=>`<button class="b${C[0]===c[0]?" on":""}" role="tab" aria-selected="${C[0]===c[0]}" data-a="lkcat" data-v="${c[0]}">${c[1]}<em>${c[2].filter(owns).length}/${c[2].length}</em></button>`).join("")}</div><button class="b lkf${LK.own?" on":""}" data-a="lkown" aria-pressed="${!!LK.own}">${ico("check",15)}Owned only</button></div>
<div class="lkg shp-grid stagger">`+(C[0]==="m"?`<button class="shc lkt${e.e[LD.slot]?"":" eqd"}" data-a="em" data-v="" aria-pressed="${!e.e[LD.slot]}" style="--rc:#94a3b8"><span class="shc-pv"><div class="th">${ico("close",26)}</div></span><span class="shc-n">Empty</span><span class="cap shc-r">Slot ${LD.slot+3}</span>${e.e[LD.slot]?`<span class="shc-st st-own">Clear slot</span>`:pgStrip("eq")}</button>`:"")+
(L.length?L.map((it,i)=>{const q=isEq(it),ow=owns(it);return`<button class="shc lkt${q?" eqd":""}${ow?"":" lock"}${pv&&pv.id===it.id?" sel":""}" data-a="lkpick" data-v="${it.id}" style="--rc:${rcol(it)};--i:${Math.min(i,14)}" aria-pressed="${q}" aria-label="${esc(it.n)}, ${R[it.r]}, ${q?"equipped":ow?"owned":"locked"}"><span class="shc-pv">${thumb(it,{w:200,h:124,sk:C[0]==="g"?sk:undefined})}</span><span class="shc-n">${esc(it.n)}</span><span class="cap shc-r">${R[it.r]}</span>${q?pgStrip("eq"):ow?pgStrip("own"):pgStrip("lock","Locked")}</button>`}).join(""):pgState("empty",{title:"Nothing owned in this category yet",msg:"Open cases in the Shop or claim Battle Pass rewards.",a:"page",v:"shop",label:"Open the Shop"}))+`</div></div></div>`;
return h+`<small class="pg-fine">Loadouts save automatically. Gun Game uses its own gun ladder, so the gun slot is ignored there. Items are sorted from Common to Secret.</small>`}
// index
// ---------- weapon sheet: stats, rarity bonus, ratings, and what each weapon is good and bad at ----------
const GSX={ // [strengths, weaknesses]
"Pistol":[["Draws and reloads fast","Steady single shots, easy to control"],["Low damage per shot","Struggles against bosses and packs"]],
"Sidearm+":[["Fires faster than the Pistol","Cheap, quick reloads"],["Tiny damage","Falls off past mid range"]],
"SMG":[["Very high fire rate up close","Big magazine, light to carry"],["Bullets scatter at range","Low damage per bullet"]],
"Burst SMG":[["Tighter spray than the SMG","Solid at mid range"],["Slower fire rate","Missed bursts leave you exposed"]],
"Assault Rifle":[["Reliable at every distance","Stable, forgiving recoil"],["No standout stat","Loses damage past 60 m"]],
"Carbine":[["Quick handling and follow-up shots","Light, keeps you mobile"],["Lower damage than the Assault Rifle","Runs dry quickly"]],
"Shotgun":[["Devastating up close","Great against monsters rushing you"],["Damage drops hard with distance","Slow pump between shots"]],
"Scattergun":[["Wide pattern clears groups","Extra pellets per shot"],["Very short effective range","Spread wastes pellets on single targets"]],
"Marksman":[["Heavy hits, no fall-off","Scope for long sight lines"],["Slow fire rate","Hard to land on fast close targets"]],
"Scout Rifle":[["Faster follow-up than the Marksman","Light, scoped, no fall-off"],["Lower damage per shot","Punishes sloppy aim"]],
"Plasma Gun":[["Near-perfect accuracy","Fast energy bolts"],["Mid damage per bolt","Small magazine for sustained fights"]],
"Arc Blaster":[["Blistering fire rate","Large magazine for quick burn-downs"],["Weak per shot","Falls off past mid range"]],
"Railgun":[["Huge damage, no fall-off","Pinpoint accuracy"],["Slow between shots","Tiny magazine"]],
"Coil Driver":[["Huge damage, no fall-off","Quicker reload than the Railgun"],["Very small magazine","Slow cycling"]],
"Heavy Pulse":[["Giant magazine, endless pressure","Shreds bosses"],["Heavy: slows your movement","Wide spread, long reload"]],
"Storm Cannon":[["Faster than the Heavy Pulse","Huge sustained damage"],["Heavy: slows your movement","Spread opens up fast"]],
"Omega Rifle":[["Excellent damage and accuracy together","Large magazine"],["Needs steady aim to pay off","Bright glow gives away your position"]],
"Aether Rifle":[["Fast, precise and deep magazine","Quick reload for its class"],["Moderate damage per bullet","Glow reveals your position"]],
"Revolver":[["Hits hard for a sidearm","Accurate at range"],["Only 6 rounds","Slow reload"]],
"Machine Pistol":[["Crazy fire rate from a tiny gun","Keeps you fast on your feet"],["Spread explodes at range","Burns ammo quickly"]],
"Battle Rifle":[["Two-shot kills with good range","Forgiving accuracy"],["Semi-automatic only","Slower follow-ups"]],
"Auto Shotgun":[["Full-auto close combat","Great panic button"],["Short range","Drinks ammo"]],
"Light Machine Gun":[["75-round magazine, suppresses crowds","Strong sustained damage"],["Very long reload","Slows your movement"]],
"Hand Cannon":[["Enormous pistol damage","Quick to draw"],["Slow shots","Small magazine"]],
"Anti-Materiel Rifle":[["Deletes almost anything in one hit","No fall-off, perfect accuracy"],["More than a second between shots","Heavy: slows your movement"]],
"Nova Beam":[["Insane fire rate and a 90-round magazine","Scoped and laser accurate"],["Each hit is small, armour soaks it","Needs time on target"]]};
const KSX={
"Combat Knife":[["Fast, reliable swing","No surprises"],["Short reach","Lowest damage"]],
"Kunai":[["Light and quick to throw","Fast recovery"],["Tiny reach","Needs good aim"]],
"Machete":[["Long reach, wide cleave","Good against groups"],["Slower recovery","Heavy on the wrist"]],
"Karambit":[["Quick curved slashes","High damage for its size"],["Short reach","Rewards staying close"]],
"Katana":[["Longest reach in the case","Clean, powerful cuts"],["Slow to ready","Thin guard"]],
"Plasma Blade":[["Searing edge, big damage","Great reach"],["Bright glow draws attention","Heavy swing"]],
"Solar Edge":[["Top-tier damage","Long reach with a blazing arc"],["Hard to hide","Wide swing is easy to read"]],
"Tanto":[["Quick stabs","Reliable and cheap"],["Short reach","Modest damage"]],
"Butterfly":[["Fast flicking swing","Stylish and agile"],["Short reach","Weak against bruisers"]],
"Cleaver":[["Brutal hits","Chops through weak monsters"],["Short for its weight","Slow swing"]],
"Void Fang":[["Strong damage and speed","Glowing edge scares bots"],["Short blade","Glow is easy to see"]],
"Star Piercer":[["Best damage and balance","Precise thrusts"],["Narrow arc","Needs commitment"]]};
function gClass(g){return g.scope&&g.d>=100?"Anti-materiel":g.scope&&g.a?"Beam rifle":g.scope||g.coil?"Marksman":g.pel?(g.a?"Auto shotgun":"Shotgun"):g.multi||g.m>=60?"Heavy":g.glow?"Energy":g.pst?"Sidearm":g.a&&g.mg?"SMG":g.st?"Rifle":"Pistol"}
// 0..1 ratings, relative to the whole arsenal
let _gMax=null;
function gMax(){if(_gMax)return _gMax;const sus=g=>g.d*(g.pel||1)*g.m/(g.m*g.t+g.rl);return _gMax={sus:Math.max(...G.map(sus)),dps:Math.max(...G.map(g=>g.dps)),burst:Math.max(...G.map(g=>g.d*(g.pel||1)))}}
function gRate(g){const M=gMax(),sus=g.d*(g.pel||1)*g.m/(g.m*g.t+g.rl),close=g.dps*(g.fo&&g.fo<=30?1.25:1)/(M.dps*1.1);
return[["Close range",clamp(close,.08,1)],["Long range",g.fo===0?clamp(.55+g.d*(g.pel||1)/M.burst*.45,.55,1):clamp(g.fo/110-(g.sp||0)*3,.05,.7)],["Boss damage",clamp(sus/M.sus,.08,1)],["Crowds",clamp((g.pel?.5:0)+(g.a?.25:0)+g.m/150+(g.fo&&g.fo<50?.1:0),.08,1)],["Mobility",clamp((g.mv-.84)/.24,.05,1)]]}
const rLab=v=>v>=.8?"Great":v>=.55?"Good":v>=.3?"Fair":"Poor";
function wshHTML(it){
const gun=PRE(it.id)==="g",c=rcol(it),[S1,W1]=(gun?GSX:KSX)[it.n]||[["Reliable"],["No special weakness"]];
const pct=(v,inv)=>{const x=Math.round((inv?1-v:v-1)*100);return x?`<em class="${x>0?"up":"dn"}">${x>0?"+":""}${x}%</em>`:""};
let stats="",chips="",rates="",cls="";
if(gun){const mx=k=>Math.max(...G.map(k));cls=gClass(it);const b=it.base;
stats=statRow("Damage",it.d*(it.pel||1),mx(g=>g.d*(g.pel||1)),it.d+(it.pel?" ×"+it.pel:"")+" "+pct(RM.d[it.r]))+statRow("Fire rate",1/it.t,mx(g=>1/g.t),(1/it.t).toFixed(1)+"/s")+statRow("DPS",it.dps,mx(g=>g.dps),it.dps)+statRow("Magazine",it.m,mx(g=>g.m),it.m+" "+pct(RM.m[it.r]))+statRow("Reload",it.rl,3.4,it.rl+"s "+pct(RM.rl[it.r],1),1)+statRow("Accuracy",1-it.sp/.07,1,Math.round(Math.max(0,1-it.sp/.07)*100)+"%")+statRow("Range",it.fo?it.fo:130,130,it.fo?it.fo+" m":"No fall-off");
chips=[["Damage",pct(RM.d[it.r])],["Magazine",pct(RM.m[it.r])],["Reload",pct(RM.rl[it.r],1)],["Accuracy",pct(RM.sp[it.r],1)],["Fire rate",pct(RM.t[it.r],1)],["Headshot","×"+it.hs]].filter(x=>x[1]).map(x=>`<span class="wchip">${x[0]} ${x[1]}</span>`).join("");
rates=gRate(it).map(([n,v])=>`<div class="wrate"><span>${n}</span><i><s style="width:${Math.round(v*100)}%"></s></i><b class="q${Math.min(3,Math.floor(v*4))}">${rLab(v)}</b></div>`).join("")}
else{const d=Math.round(KNIFE_D*KNM[it.r]),rc=Math.round(it.s.len*(1+.04*it.r)*100);cls="Knife";
stats=statRow("Damage",d,100,d+" "+pct(KNM[it.r]))+statRow("Reach",it.s.len*(1+.04*it.r),.75,rc+" cm "+pct(1+.04*it.r))+statRow("Throw damage",d*1.55,160,Math.round(d*1.15)+" to "+Math.round(d*2.05));
chips=[["Damage",pct(KNM[it.r])],["Reach",pct(1+.04*it.r)]].filter(x=>x[1]).map(x=>`<span class="wchip">${x[0]} ${x[1]}</span>`).join("")||`<span class="wchip">Baseline</span>`}
const li=(a,ic,k)=>a.map(x=>`<li class="${k}">${ico(ic,15)}<span>${esc(x)}</span></li>`).join("");
return`<div class="wsh-ov" id="wsh" data-a="wshx" role="dialog" aria-modal="true" aria-label="Weapon sheet"><div class="wsh gl" style="--rc:${c}" data-stop="1">
<button class="b wshc" data-a="wshx" aria-label="Close">${ico("close",18)}</button>
<div class="wsh-h">${thumb(it,{w:220,h:136})}<div><small class="rar" style="color:${c}">${R[it.r]} · ${cls}</small><h3>${esc(it.n)}</h3><div class="wchips">${chips}</div></div></div>
<div class="wsh-g"><div class="sec" style="gap:6px"><h4>Stats</h4>${stats}</div>${rates?`<div class="sec" style="gap:6px"><h4>How it plays</h4>${rates}</div>`:`<div class="sec"><h4>Rarity bonus</h4><p class="sm">Higher rarity swings harder, reaches further and throws harder. Secret knives hit ${Math.round((KNM[5]-1)*100)}% harder than a common one.</p></div>`}</div>
<div class="wsh-sw"><div class="sec"><h4 style="color:var(--ok)">Strengths</h4><ul>${li(S1,"check","g")}</ul></div><div class="sec"><h4 style="color:var(--bad)">Weaknesses</h4><ul>${li(W1,"close","b")}</ul></div></div>
</div></div>`}
function wshOpen(id){const it=I(id);if(!it)return;wshClose();const d=document.createElement("div");d.innerHTML=wshHTML(it);document.body.appendChild(d.firstChild);snd("open",.6)}
function wshClose(){const o=document.getElementById("wsh");if(o){o.remove();snd("shut",.4)}}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.getElementById("wsh")){wshClose();e.stopPropagation()}},true);
const wshBtn=it=>it&&(PRE(it.id)==="g"||PRE(it.id)==="n")?`<button class="b wshb" data-a="wsh" data-v="${it.id}">${ico("n-help",15)}Strengths &amp; weaknesses</button>`:"";
function discPanel(d){
if(!d)return"";const pv=Mus.prev,on=pv&&pv.id===d.id,ow=owns(d),bar=(n,l)=>pipRow(l,n,5,["","Mellow","Easy","Steady","Driving","Intense"][n]);
return`<div class="dsk" style="--rc:${rcol(d)}"><p class="sm">${esc(d.desc||"")}</p><div class="shp-stats lks">${bar(d.en||2,"Energy")}<div class="pg-kv"><span>Tempo</span><b>${d.bl} / ${d.bb} BPM</b></div></div>
<div class="dskb"><button class="b p" data-a="dskeq" data-v="${d.id}" data-s="mh"${ow?"":" disabled"}>${S.mh===d.id?"Home music ✓":"Use at home"}</button><button class="b p" data-a="dskeq" data-v="${d.id}" data-s="mm"${ow?"":" disabled"}>${S.mm===d.id?"Match music ✓":"Use in matches"}</button>
<button class="b" data-a="dskprev" data-v="${d.id}">${ico("n-play")}${on?(pv.kind==="lobby"?"Playing home mix · hear match mix":"Playing match mix · stop"):"Preview"}</button></div></div>`}
const CATS=[["gun","Guns",G],["skin","Gun skins",SK],["knife","Knives",KN],["emote","Emotes",EM],["out","Outfits",PS],["bg","Backgrounds",BG],["av","Avatars",AV],["disc","Music discs",MU],["more","Other",null]];
const EQF={g:"g",s:"s",n:"k",p:"p"};
const idxEq=it=>{const c=PRE(it.id);return EQF[c]?eq()[EQF[c]]===it.id:c==="m"?eq().e.includes(it.id):c==="u"?it.id===S.mh||it.id===S.mm:it.id===S.bg||it.id===S.av};
function foundIn(it){
if(it.codeOnly)return"Exclusive reward. Redeem a reward code from the lobby's Redeem codes page.";
if(it.free)return"Starter item, owned from the beginning";
const cs=CS.filter(c=>c.L.includes(it));if(!cs.length)return"Not available";
return cs.map(c=>`${c.n} (${R[it.r]}${it.r===5?", 0.1% chance":", "+W[it.r]+"% tier"})`).join(", ")+(itemPrice(it)?` or buy it for ${itemPrice(it).toLocaleString()} coins in Shop, ${PRE(it.id)==="f"?"Finishers":"Items"}`:"")}
function statRow(l,v,max,txt,inv){const p=Math.max(4,Math.min(100,(inv?1-v/max+.15:v/max)*100));return`<div class="stat"><span>${l}</span><i><s style="width:${p.toFixed(0)}%"></s></i><b>${txt}</b></div>`}
function detailHTML(it,cat){
const ow=owns(it),mx=k=>Math.max(...G.map(k));let st="",note="";
if(cat==="gun"){
st=shStats(it)+pipRow("DPS",it.dps,mx(g=>g.dps),it.dps)+pipRow("Accuracy",1-it.sp/.07,1,it.sp?Math.round((1-it.sp/.07)*100)+"%":"100%");
note=[it.a?"Automatic":"Semi automatic",scopeOf(it).n,it.pel?it.pel+" pellets":"",it.pump?"Pump action":"",it.glow?"Plasma glow":"",it.coil?"Coil rails":"",it.multi?"Triple barrel":""].filter(Boolean).join(" · ")}
else if(cat==="skin")note="Pattern: "+it.kind+". "+(it.r>=4?"Animated.":"Painted onto every gun you own.")+" Equip it in Loadout.";
else if(cat==="knife"){st=shStats(it);note=[it.s.curve?"Curved blade":"",it.s.guard?"Hand guard":"",it.s.ring?"Ring pommel":"",it.s.glow?"Glowing edge":"",it.s.prism?"Prismatic":""].filter(Boolean).join(" · ")||"Straight blade"}
else if(cat==="emote")note="Equip it in an emote slot, then press keys 3 to 7 in a match. Move or shoot to stop. Style: "+it.k+".";
else if(cat==="out")note=`Player model skin: ${({cap:"Recruit cap",hood:"Leaf hood",flame:"Flame crest",wizard:"Wizard hat",beanie:"Beanie and goggles",ninja:"Ninja mask and headband",horns:"Horns and cape",crown:"Golden crown and pauldrons",halo:"Floating halo, hologram body",band:"Headband and scarf",nvg:"Night vision goggles",champ:"Champion crown and cape"})[it.sty]||"Standard"}. Body ${hex6(it.c)}, trim ${hex6(it.t)}. Shown in emotes, parkour and previews.`;
else if(cat==="disc")note="Put it in the home slot for the lobby, or the match slot for battles. Boss fights and corrupted waves keep their own themes.";
else if(cat==="bg")note="Shown behind your avatar in the lobby.";
else note="Shown in your profile card.";
const f=EQF[PRE(it.id)],can=ow&&(f||cat==="bg"||cat==="av"||cat==="emote");
const eqd=ow&&(cat==="emote"?eq().e[LD.slot]===it.id:idxEq(it)); // an item that is already equipped says so (a click still runs the same handler, so nothing changes)
const btn=!ow?"":cat==="disc"?"":cat==="emote"?`<button class="b p${eqd?" is-eq":""}" data-a="ixeq" data-v="${it.id}"${eqd?' aria-disabled="true"':""}>${eqd?`In slot ${LD.slot+1}`:`Equip to slot ${LD.slot+1}`}</button>`:can?`<button class="b p${eqd?" is-eq":""}" data-a="ixeq" data-v="${it.id}"${eqd?' aria-disabled="true"':""}>${eqd?"Equipped":"Equip"}</button>`:""; // not owned: "Found in" above already says where to get it
return`<div class="detail pg-det" style="--rc:${rcol(it)}"><div class="pg-detv">${thumb(it,{w:320,h:200})}</div><div class="pg-detb"><h3>${esc(it.n)}</h3><div class="pills"><span class="pill" style="color:${rcol(it)}">${R[it.r]}</span><span class="pill">${ow?"Owned":"Not owned"}</span></div>
<p class="pg-note">${esc(note)}</p>${st?`<div class="shp-stats">${st}</div>`:""}<p class="pg-note"><b>Found in:</b> ${esc(foundIn(it))}</p><div class="pg-act">${btn} ${wshBtn(it)}</div>${cat==="disc"?discPanel(it):""}</div></div>`}
function moreHTML(){
const sec=(t,rows,ic)=>`<section class="sec pg-sec"><h3 class="cap pg-h">${ico(ic,16)}${t}</h3>${rows.join("")}</section>`,row=(a,b,c)=>`<div class="row"><div class="l"><b>${a}</b><small>${b}</small></div>${c?`<small>${c}</small>`:""}</div>`;
return sec("Pickups",PUP.map(p=>row(`<span style="color:${p[2]};font-size:.8em">&#9679;</span> ${p[0]}`,p[1],"Spawns in solo matches")),"n-bolt")
+sec("Maps",Object.entries(MAPNOTES).map(([k,v])=>row(k[0].toUpperCase()+k.slice(1),v,k==="ruin"?"Monster Rush":"Random map")),"n-globe")
+sec("Game modes",MD.map(m=>row(m[1],m[2])),"n-play")
+sec("Party games",Object.values(PM_MODES).map(m=>row(m.n+" · "+m.perk,m.pd+" "+m.d)),"n-party")
+sec("Opponents",Object.values(DF).map(d=>row(d.n,"Health "+d.hp+", damage "+d.dmg+", accuracy "+Math.round(d.acc*100)+"%","+"+d.coins+" coins")).concat([row("Walker","Melee monster, the most common.","Waves"),row("Spitter","Keeps its distance and shoots.","Wave 3 and later"),row("Brute","Slow, huge health and heavy hits.","Wave 5 and later")]),"n-target")}
function pIndex(){
const tot=ALL.length,got=ALL.filter(owns).length,segs=collectionSegs(got,tot);
const C=CATS.find(c=>c[0]===IDX.cat);
let h=`<div class="pgx v6"><div class="pg-coll"><span class="cap pg-cap">Collection ${got} / ${tot}</span><div class="shp-seg" role="img" aria-label="${got} of ${tot} collected">${Array.from({length:20},(_,i)=>`<i${i<segs?' class="on"':""}></i>`).join("")}</div><div class="seg pg-seg" role="group" aria-label="Show">${seg("ifilt",[["all","All"],["own","Owned"],["miss","Missing"]],IDX.f)}</div></div>
<div class="pg-chips"><div class="tabs lkc" role="tablist" aria-label="Item type">`+CATS.map(([k,n,L])=>`<button class="b${IDX.cat===k?" on":""}" role="tab" aria-selected="${IDX.cat===k}" data-a="icat" data-v="${k}">${n}${L?`<em>${L.filter(owns).length}/${L.length}</em>`:""}</button>`).join("")+`</div></div>`;
if(!C[2])return h+`<div class="pgx-more">${moreHTML()}</div>`+`<div class="pgx-more">${csStats()}</div></div>`;
const L=C[2].filter(it=>IDX.f==="all"||(IDX.f==="own")===owns(it)),cur=I(IDX.sel),shown=cur&&C[2].includes(cur)?cur:null;
h+=`<div class="pgx-body"><div class="pgx-main">`+(L.length?`<div class="shp-grid stagger">`+L.map((it,i)=>{const ow=owns(it),q=idxEq(it);return`<button class="shc${IDX.sel===it.id?" sel":""}${ow?"":" lock"}" data-a="ix" data-v="${it.id}" style="--rc:${rcol(it)};--i:${Math.min(i,14)}" aria-pressed="${IDX.sel===it.id}" aria-label="${esc(it.n)}, ${R[it.r]}, ${ow?q?"equipped":"owned":"locked, "+esc(foundShort(it))}"><span class="shc-pv">${thumb(it,{w:200,h:110})}</span><span class="shc-n">${esc(it.n)}</span><span class="cap shc-r">${R[it.r]}</span>${q?pgStrip("eq"):ow?pgStrip("own"):pgStrip("lock",foundShort(it))}</button>`}).join("")+"</div>":pgState("empty",{title:"Nothing here",msg:"Change the filter to see more items.",a:"ifilt",v:"all",label:"Show all"}))+csStats()+`</div><aside class="pgx-side" aria-label="Item details">${shown?detailHTML(shown,IDX.cat):`<p class="shp-empty">Pick an item to see its stats and where to find it.</p>`}</aside></div></div>`;
return h}

// quests, board, help
function qLeft(){const ms=Math.max(0,qNextRot()-Date.now()),h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4);return h?h+"h "+m+"m":Math.max(1,m)+"m"}
// one quest card, shared by the Quests page and the pause screen; i is the quest's place on the board (what Switch and Skip act on)
function qCard(q,i,n,compact){
const v=Math.min(q.p,q.need),sw=S.qsw|0,c=qSkipCost(q);
return`<div class="qc${compact?" qs":""}" style="--i:${n};--qt:${QTC[q.t]}"><div class="qt"><span class="qtier"><i class="qd" aria-hidden="true"></i>${QT[q.t]}</span><span class="qxp">+${q.xp} XP</span></div><b>${esc(q.n)}</b><div class="qb" role="progressbar" aria-label="${esc(q.n)}" aria-valuemin="0" aria-valuemax="${q.need}" aria-valuenow="${v}"><i style="--p:${(v/q.need).toFixed(3)}"></i></div><div class="qm2"><small>${v} / ${q.need}</small><small class="qtm">${q.p>0?"Stays until you finish it":"New one in "+qLeft()}</small></div>
<div class="qa"><button type="button" class="rsb" data-a="qswap" data-v="${i}"${sw?"":" disabled"} title="Replace this quest with a new ${QT[q.t].toLowerCase()} one">Switch<small> ${sw} left</small></button><button type="button" class="rsb" data-a="qskip" data-v="${i}"${S.coins>=c?"":" disabled"} title="Pay coins to finish this quest now and collect its XP">Skip<small> ${c} coins</small></button></div></div>`}
const QV={tab:"daily"},wqLeft=()=>{const ms=Math.max(0,wkNext()-Date.now()),d=Math.floor(ms/864e5),h=Math.floor(ms%864e5/36e5);return d?d+"d "+h+"h":h+"h"};
function lqCard(q,n,col,tm){const v=Math.min(q.p,q.need),done=q.p>=q.need;
return`<div class="qc lq${done?" done":""}" style="--i:${n};--qt:${col}"><div class="qt"><span class="qtier"><i class="qd" aria-hidden="true"></i>${done?"Complete":"In progress"}</span><span class="qxp">+${q.xp.toLocaleString()} XP</span></div><b>${esc(q.n)}</b><div class="qb" role="progressbar" aria-label="${esc(q.n)}" aria-valuemin="0" aria-valuemax="${q.need}" aria-valuenow="${v}"><i style="--p:${(v/q.need).toFixed(3)}"></i></div><div class="qm2"><small>${v.toLocaleString()} / ${q.need.toLocaleString()}</small>${tm?`<small class="qtm">${tm}</small>`:""}</div><div class="lqr">${ico("coin",14)}<span>+${(q.c|0).toLocaleString()} coins</span>${done?`<span class="lqd">${ico("check",14)}Paid out</span>`:""}</div></div>`}
// the quest cards in a grid, or one status block when the list is empty (a quest board can be empty for a moment while it refills)
const qGrid=(cards,title,msg)=>cards.length?`<div class="qgrid stagger">${cards.join("")}</div>`:pgState("empty",{title,msg});
function pQuests(){
longFill();S.qseen=1;setTimeout(()=>{try{questDot()}catch(e){}});
const tab=["daily","weekly","season"].includes(QV.tab)?QV.tab:"daily",wd=S.wq.list.filter(q=>q.p>=q.need).length,sd=S.sq.list.filter(q=>q.p>=q.need).length;
const tabs=`<div class="seg pg-seg qtabs" role="tablist" aria-label="Quest type">${[["daily","Daily",S.qb.length?questFill().filter(q=>q.p>0).length+" started":""],["weekly","Weekly",wd+"/"+S.wq.list.length],["season","Season "+SEASON_ID,sd+"/"+S.sq.list.length]].map(([k,l,e])=>`<button type="button" class="b${tab===k?" on":""}" role="tab" aria-selected="${tab===k}" data-a="qtab" data-v="${k}">${l}<em>${e}</em></button>`).join("")}</div>`;
if(tab==="weekly"){const xp=S.wq.list.reduce((a,q)=>a+(q.p>=q.need?0:q.xp),0);
return tabs+`<div class="row qi"><div class="l"><b>Weekly quests</b><small>${S.wq.list.length} bigger goals that reset every Monday, in ${wqLeft()}. Each one pays Battle Pass XP and coins the moment you finish it.</small></div><span class="pill gold">${ico("n-bolt")}${xp.toLocaleString()} XP left</span></div>
${qGrid(S.wq.list.map((q,i)=>lqCard(q,i,"#38bdf8","Resets in "+wqLeft())),"No weekly quests right now","New ones arrive every Monday.")}`}
if(tab==="season"){const xp=S.sq.list.reduce((a,q)=>a+(q.p>=q.need?0:q.xp),0),pc=S.sq.list.length?sd/S.sq.list.length*100:0;
return tabs+`<div class="row qi"><div class="l"><b>Season ${SEASON_ID} quests</b><small>Long-term goals that never reset and carry across the whole season. Slow and steady, with the biggest XP and coin payouts in the game.</small><div class="qb qseas" role="progressbar" aria-label="Season quests done" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pc)}"><i style="--p:${(pc/100).toFixed(3)}"></i></div></div><span class="pill gold">${ico("n-bolt")}${xp.toLocaleString()} XP left</span></div>
${qGrid(S.sq.list.map((q,i)=>lqCard(q,i,"#f0abfc","")),"No season quests right now","Check back soon.")}`}
const b=questFill().map((q,i)=>({q,i})).sort((a,c)=>a.q.t-c.q.t||a.i-c.i),xp=b.reduce((a,o)=>a+o.q.xp,0);
return tabs+`<div class="row qi"><div class="l"><b>${b.length} daily quests</b><small>New in ${qLeft()}. Started quests stay. Quest XP is extra to match pay.</small></div><span class="pill gold">${ico("n-bolt")}${xp} XP left</span></div>
<div class="row qi"><div class="l"><b>${S.qsw|0} of ${QSW} free switches left today</b><small>Switch: new quest, same difficulty. Skip: pay coins to finish it.</small></div><span class="pill">${ico("coin")}${(S.coins|0).toLocaleString()}</span></div>
${b.length&&b.every(o=>o.q.p>0)?`<div class="qnote">${pgState("empty",{title:"All started",msg:"Every quest on today's board is in progress. Finish one to collect its XP."})}</div>`:""}${qGrid(b.map((o,n)=>qCard(o.q,o.i,n,false)),"No daily quests right now","New quests arrive in "+qLeft()+".")}
<p class="pg-fine">Do the task anywhere in the game and the XP goes straight to your Battle Pass (tier ${bpTier()} of ${BP_TIERS}). Harder quests are rarer and pay much more. You can also check them any time from the pause screen.</p>`}
// the quest list on the pause screen
let PQ_CLOSED;
function pauseQuests(){
const host=$("pq");if(!host)return;
// phones fold the quest list behind a disclosure so Resume and Leave stay in reach; the choice survives re-renders
if(PQ_CLOSED===undefined)PQ_CLOSED=innerHeight<760||document.documentElement.classList.contains("mobile-ui")&&Math.min(innerWidth,innerHeight)<700;
host.classList.toggle("closed",PQ_CLOSED);
const b=questFill().map((q,i)=>({q,i})).sort((a,c)=>(c.q.p>0)-(a.q.p>0)||(c.q.p/c.q.need)-(a.q.p/a.q.need)||a.q.t-c.q.t);
host.innerHTML=`<div class="pqh"><div><small class="eyebrow">Daily quests</small><h3>${b.length} active</h3></div><button type="button" class="pqt" data-a="pqtoggle" aria-expanded="${!PQ_CLOSED}" aria-controls="pql">Quests</button><span class="pill">New in ${qLeft()} · ${S.qsw|0} switch${(S.qsw|0)===1?"":"es"}</span></div><div class="pql" id="pql">${b.map((o,n)=>qRow(o.q,o.i,n)).join("")}</div>`}
function qRow(q,i,n){const v=Math.min(q.p,q.need),pc=v/q.need*100,sw=S.qsw|0,c=qSkipCost(q);
return`<div class="qr" style="--qt:${QTC[q.t]};--i:${n|0}"><span class="qd" title="${QT[q.t]}"></span><div class="qm"><b>${esc(q.n)}</b><div class="qb" role="progressbar" aria-valuemin="0" aria-valuemax="${q.need}" aria-valuenow="${v}"><i style="--p:${(v/q.need).toFixed(3)}"></i></div><small>${v} / ${q.need} · <em>+${q.xp} XP</em> · ${QT[q.t]}</small></div>
<div class="qa"><button class="rsb" data-a="qswap" data-v="${i}"${sw?"":" disabled"} title="Replace this quest with a new ${QT[q.t].toLowerCase()} one">Switch</button><button class="rsb" data-a="qskip" data-v="${i}"${S.coins>=c?"":" disabled"} title="Pay coins to finish this quest now and collect its XP">Skip <small>${c}</small></button></div></div>`}
function qRefresh(){try{if(view==="pg"&&PAGE==="quests")renderPage(true)}catch(e){}try{if(state==="pause")pauseQuests()}catch(e){}}
function pUpdates(){
const U=[
["Beta 2.0","The original logo and title screen are back, plus a lot of fixes",
["The original shield logo and title screen are back, cleaned up, and Arena Strike 3D can now be installed as an app on Android and iPhone (Add to Home Screen)",
"Bosses in Grind mode have far less health, and their health no longer grows with your power-ups stage after stage",
"Damage numbers now show the damage that actually landed, after headshots, crits and power-ups",
"Open the map after pausing and it sits on top of the pause screen; pause with the map open and it stays underneath",
"Music builds as fights heat up, gunfire echoes differently on each map, and there are colour-blind modes, key rebinding, gyro aiming and a touch button layout editor"]],
["Beta 1.6","Roofs, radar, music, shop and menu polish",
["Aether Rifle scope fixed: the gun now drops out of your sightline while aiming, the view is wider, and the sight is a clear centre with a fine iridescent ring, ticks and diamond nodes around the edge",
"Monsters now path around walls and crates, hop up ledges they cannot step onto, and burrow free if they ever get stuck; their stride matches the distance they cover",
"New wave phases from wave 6: Whiteout (frozen monsters thaw as you close in), Blight (poison clouds) and Firestorm (meteors and chain explosions), each with its own sky and a power-up reward when cleared",
"Bosses can no longer kill you in one hit: a single boss attack takes at most about a third of your health, with a short grace window after each hit",
"Nothing passes through walls any more: ghosts hover and walk around cover, and the Ghost boss vanishes where it stands and reappears in sight",
"Bosses now scale with difficulty: on Easy they have half the health, hit about half as hard, move slower, attack less often and one hit can take at most a fifth of your health; Medium sits between Easy and Hard",
"Fixed flickering stripes on some guns where two parts shared a surface, and steadier depth on the held gun",
"The title screen now reads Arena Strike 3D",
"You can now walk up onto house roofs: every house has an outdoor staircase, and pitched roofs are walkable up to the ridge",
"Parkour courses are much harder and more varied: sliding platforms, crumbling slabs that drop after you land, green launch pads that fire you up to a high ledge, walls to vault, narrow beams on the winding maps, double jump gaps, and each map is ringed with its own landmarks (lava spires, neon pylons, ice crystals, giant fungi, obelisks and arches). Nightmare is tighter and faster than before, so saved times were reset",
"Monster Rush arenas are now multi-level: a two-tier fortress, a crossing of raised walkways, a pillared colosseum or a lane maze with sniper decks, all with staircases up, and each new stage rolls a different layout",
"Monster Rush now changes arena after every boss: fade out, a new map and sky, a stage title card, then the next wave (Ruined Hall, Toxic Dusk, Neon Night, Frostbite, Dunes, Sunset, Autumn, Meadow)",
"Every parkour map now has its own course: Magma Run keeps wide slabs with tall pillars, Neon Circuit zigzags on long rails, Frost Spire winds up an ice tower, Toxic Depths follows a winding river of stepping stones and Dune Temple climbs a stepped ziggurat (old best times and ghosts are cleared because the courses changed)",
"Custom mode: input code for a dev-only game mode",
"Third person (Parkour, V) fixed: the camera now follows behind your aim instead of swinging up and losing your character when you look up or down",
"Aiming fixes: the Mythic Pulse and other optic guns no longer show a dark block over the reticle, and 3D iron sights now hide while you look through them",
"Reload animation is now a full sequence: tip the gun, off hand drops the mag, a fresh one comes up, seat it, rack it",
"Optics are rebuilt as open sights and a slimmer rail instead of solid blocks on top of the gun",
"Scoped sensitivity has its own slider and a smoother curve; the tutorial gains hints and R now reloads in it",
"Battle Pass grows to 150 tiers in six chapters, with a new hero header, a next-exclusive card, chapter tabs, Claim all and a Skip tier button; tiers 1 to 30 and everything you already claimed are unchanged",
"Quests now come in three kinds: Daily, Weekly (six bigger goals that reset every Monday) and Season (twelve long-term goals that never reset). Weekly and Season quests pay Battle Pass XP and coins the moment you finish them",
"The Shop gains an Items tab where every gun, skin, knife, emote, outfit, background, avatar and music disc can be bought outright, priced by rarity, plus around 19 new cases, 16 more finishers and a lot more backgrounds",
"Coin totals now match everywhere: the shop, the lobby, the HUD and the Battle Pass all read one rounded number",
"Segmented controls (difficulty, rounds, shop tabs, quest tabs) fill their width, centre their labels and slide a liquid glass highlight to the selected option; panels, buttons and chips share a refreshed liquid glass look",
"Both lobby sidebars are only as tall as their content and scroll only when the window is too short",
"Graphics: a sun glare with an anamorphic streak and lens ghosts that fades behind walls, and a subtle colour grade on High",
"The Shop is rebuilt with two tabs: Cases and Finishers. Kill finishers have their own section with 18 effects, a Finisher Case, buy and equip buttons, and a matching Finishers tab in Loadout",
"The pause menu is redesigned: a big Resume button, Map and Restart run shortcuts, settings grouped into Controls, Audio and Display with live values, and a Leave button that needs a second press so you cannot quit by accident",
"Menus feel more consistent: shorter animations, notifications that drop in from the top, the same slider, scrollbar and disabled styles everywhere, and a lobby Play panel whose mode list scrolls on its own so Play is always in reach",
"Every gun now has its own scope: iron sights, red dot, holographic, combat optic, ghost ring, rail scope, scout, marksman, long-range and beam scopes with different zoom. Aim down sights with right mouse. Scoped guns raise the real scope to your eye and you look through its lens, with the whole world still visible around it",
"Roofs are back: pitched roofs with chimneys and flat roofs you can climb using the crate stairs beside the house",
"Maps are laid out around their roads: houses face the street, lamps line it, cars park along it, towers ring the middle and parkour courses have start and finish arches",
"Radar now works like a real one: contacts show only when the green beam passes over them, pulse once, then stay frozen until the next sweep",
"New victory and defeat screens with a medal, count-up stats and coin reward; the death screen is much brighter",
"Pause screen rebuilt with settings on one card and your quests in matching rows",
"Music: 26 rebuilt discs across synthwave, lofi, metal, orchestral, EDM, trap, funk, jazz and more, each with a real melody, chords and drums",
"Knives have a tighter hitbox, gun hit zones are fuller, shotguns are more accurate, and rapid scrolling no longer flips between gun and knife",
"Animation pass: weapons thump on landing and tilt when sprinting, players lift their legs in the air, numbers bump when they change, the health bar leaves a damage trail",
"High graphics: soft bloom glow around bright lights, signs and the sun"]],
["Beta 1.4","Weapons, monsters, music and phones",
["Rarity matters: Legendary and Secret guns hit far harder, hold more, reload faster and spread less than Common ones",
"Weapon sheets: strengths and weaknesses for every gun and knife, in the Index and Loadout",
"Real gun traits: shotgun and SMG damage falls off with range, heavy guns slow you down, snipers keep full damage at distance",
"Waves have modifiers (Swarm, Brute, Ambush, Elite) and monsters now claw out of the ground with a warning rift",
"Monsters wind up before they strike, with slash, slam and spit effects and claw marks on your screen",
"Corrupted waves: blood moon, lightning, glowing cracks and a heavier soundtrack",
"New muzzle flares, tracers, impact sparks and shell casings",
"Arcade-style sounds across menus, kills, combos and rewards",
"Music discs: collect them in the Music Case and set one for home and one for matches. Boss and corrupted waves have their own themes",
"Phones and tablets: landscape touch controls with a floating stick, fire buttons, aim, grenade, crouch and more. Desktop play is unchanged",
"Death screen: slow-motion kill-cam, shattering title, killer card, run stats and a respawn ring or results bar, in every mode",
"Roofs: hop on from a crate or ledge with a well-timed jump. Hard on purpose, and you stand on top, never inside",
"Nothing hits through walls: bots, monsters, bosses, meteors and slams all need a clear line to you, and monsters no longer walk into objects",
"Ghost level (Monster Rush): spectral monsters hover and shoot you from range when they see you. Every 7th wave is one, or switch it on in the lobby",
"Bosses: the Ghost boss vanishes, reappears in sight and slams down beside you, the Corrupted boss blinks behind you and fires a nova",
"Monsters take stairs and crates smoothly, spawning monsters no longer soak up your bullets, and corpses stay on the ground they fell on",
"Servers stay open until you leave them, and your party stays together after a match. The host can swap teams and remove players from the Servers page",
"Auto graphics now reads your GPU, CPU, memory and screen size to pick a starting level, and remembers if it ever had to step down",
"Low and Potato keep the High look without the cost: baked shadows on the ground, soft discs under players and monsters, same sky and fog",
"Better lighting everywhere: sun-scatter fog toward the sun, ground haze, and soft contact shading around walls, houses and crates",
"Windows and Linux: raw mouse input, more font fallbacks, and a graphics driver reset now lowers the level instead of leaving a black screen",
"Battle Pass reworked: the first tiers come quickly and the climb stays gentle, so all 30 tiers take about 14,000 XP instead of 43,000",
"Every match feeds the pass: 70 XP for a match (130 for a win), +4 per kill, +10 per Monster Rush wave, bigger wave and boss payouts, and the first 3 matches each day pay x1.5. Quests are a bonus on top, not the only way up",
"After Tier 30 the pass keeps paying: 75 coins for every 800 XP. The pass page lists every way to earn XP, and the match results show what you got",
"Quests: 90 tasks in the pool (double what it was), including per-mode plays and wins, monsters defeated, waves cleared and coins earned",
"Quests rotate every day: untouched quests are replaced with new ones, quests you have started stay",
"Switch a quest for a new one of the same difficulty (3 free switches a day) or Skip it for coins to finish it now and collect the XP",
"The pause screen now shows your quests with progress, and you can switch or skip from there",
"Press M (or the MAP button on a phone) for a map of the mode you are in: you, enemies, teammates with names, monsters, bosses and the safe zone. Parkour shows the course, checkpoints, gems and goal. It never pauses the game",
"Monster Rush bosses can no longer leap across the whole arena: a boss jump now covers 13 meters at most"]],
["Launch","Core game ships as a single HTML file",
["3D arena shooter built with Three.js",
"Modes: Duel vs Bot, Gun Game, Party, Monster Rush, Range, Parkour, Tutorial",
"Shop cases, loadout, cosmetics, local save"]],
["Controls & combat",
"Input and weapons polish",
["Slide on Ctrl / Option (replaces crouch)",
"Grenade on G with aim preview",
"Knife charge + throw; 0.5s without knife after a throw",
"ADS toggle or hold (Settings)",
"Crit hits: gold flash, sound, and particles"]],
["Parkour",
"Course tools and fairness",
["Larger maps on Hard / Nightmare so stages stay in bounds",
"Live run timer on the HUD",
"Mario Kart-style ghost of your best run",
"Best times saved per difficulty"]],
["Monster Rush",
"AI, bosses, and chaos",
["Monsters step stairs / low platforms and unstick from walls",
"Speeds by type: green 1.0 · purple 1.5 · red 0.5",
"Extra monster types every 10 waves after wave 10",
"Boss invulnerable while minions live; dizzy until minions are cleared",
"Boss bar lowered so the name stays readable",
"10% Corrupted waves after wave 10 (backrooms look + pick 3 power-ups)"]],
["Progression",
"Quests and Battle Pass",
["Quests grant Battle Pass XP (not only coins)",
"Random quests from any mode, 2:00 countdown between quests, harder tasks give more XP",
"30-tier Battle Pass tab with horizontal reward track",
"Exclusive BP skins, knives, emotes, outfits, and rare guns"]],
["UI & quality",
"Lobby and presentation",
["Battle Pass tab next to Shop / Loadout",
"Bot health bars in duel modes",
"Update Log tab (this page)",
"Syntax fix so lobby buttons work again"]],
["Saves & multiplayer",
"Per-device saves and PeerJS rooms",
["Each device keeps its own save (coins, BP, cosmetics)",
"Name is only for display in matches",
"Host a server → share the 5-letter code",
"Friends open the same HTML file → Join with the code",
"Party Mode online: position sync, damage, kill feed",
"Host can still fill empty slots with bots"]]];
return U.map(([title,sub,bullets],i)=>`<article class="sec pg-sec pg-upd${i?"":" latest"}" style="--i:${i}"><h3 class="cap pg-h">${ico("n-news",16)}${title}${i?"":"<em>Latest</em>"}</h3><p class="pg-upd-t">${sub}</p><ul class="pg-list">${bullets.map(b=>`<li>${b}</li>`).join("")}</ul></article>`).join("")}
// ---------- Battle Pass: 150 tiers in six chapters ----------
const BPV={ch:-1,pop:null,st:""},bpCh=t=>clamp(Math.floor((t-1)/25),0,BP_CH.length-1),bpArt=(rw,done,lock)=>rw.kind==="item"&&I(rw.id)?thumb(I(rw.id),{w:128,h:84}):`<div class="th gt bpc" aria-hidden="true">${gly(rw.icon||"coin")}</div>`;
function bpGrant(tier){const rw=BP_REW[tier-1];if(!rw||bpTier()<tier)return null;if(!S.bpClaim||typeof S.bpClaim!=="object")S.bpClaim={};if(S.bpClaim[tier])return null;
S.bpClaim[tier]=1;if(rw.coins)S.coins+=rw.coins;if(rw.kind==="item"&&rw.id)S.own[rw.id]=1;return rw}
// the four states of a tier card. claimed wins; a tier at or under the player's tier that is not claimed is ready; the next tier up is the current goal; the rest are locked. Out-of-range tiers (0, 151) never throw
function bpTierState(tier,cur,claimed){tier=+tier||0;cur=+cur||0;return claimed?"claimed":tier>=1&&tier<=cur?"claimable":tier===cur+1?"current":"locked"}
// ten segments for the climb to the next tier: whole segments full, the one in progress part full (scaleX through --f)
const bpSegs=raw=>Array.from({length:10},(_,i)=>`<i style="--f:${raw>=i+1?1:raw>i?(raw-i).toFixed(2):0}"></i>`).join("");
const BP_WORD={claimed:"claimed",claimable:"ready to claim",current:"next tier",locked:"locked"};
function bpCard(rw,i,t,pct,pop){
const st=bpTierState(rw.tier,t,!!S.bpClaim[rw.tier]),item=rw.kind==="item",nm=esc(rw.n),
sub=item?R[rw.r]+(rw.coins?" · +"+rw.coins.toLocaleString():""):"Coin reward",
tail=st==="claimed"?`<span class="bps ok">${ico("check",14)}Claimed</span>`:st==="claimable"?`<button type="button" class="bpcb" data-a="bpclaim" data-v="${rw.tier}" aria-label="Claim tier ${rw.tier}, ${nm}">Claim</button>`:st==="current"?`<span class="bps nx">Next up</span><i class="bpp" style="--p:${(pct/100).toFixed(3)}"></i>`:`<span class="bps">${ico("n-lock",14)}Locked</span>`;
return`<div class="bpt ${{claimed:"done",claimable:"can",current:"nxt",locked:"lock"}[st]}${item&&rw.r>=3?" big":""}${pop&&pop.includes(rw.tier)?" pop":""}" role="listitem" data-st="${st}" data-tier="${rw.tier}" style="--rc:${RC[rw.r]};--i:${i}" aria-label="Tier ${rw.tier}, ${nm}, ${BP_WORD[st]}"><span class="tn">${rw.tier}</span><div class="bpa2">${bpArt(rw)}${st==="claimed"?`<span class="bpok" aria-hidden="true">${ico("check",16)}</span>`:""}</div><b>${nm}</b><small class="bpr">${sub}</small>${tail}</div>`}
// the tier track of one chapter (25 cards, never all 150). The pass is local data, so it is never "loading" for real: the cards fill in as their pictures decode (a skeleton on the art, see .bpt .th:empty). Empty and error are kept for a broken or missing reward table; BPV.st lets tools/lib/ui-scenes.mjs show them
function bpTrack(ch,t,pct,pop){
let L;try{L=BP_REW.slice(ch*25,ch*25+25)}catch(e){L=null}
if(BPV.st==="error")L=null;else if(BPV.st==="empty")L=[];
if(!L)return pgState("error",{title:"The pass did not load",msg:"Your tiers and rewards are safe. Try again.",a:"page",v:"bp",label:"Retry"});
if(!L.length)return pgState("empty",{title:"No tiers in this chapter",msg:"Choose another chapter to see its rewards.",a:"bpch",v:"0",label:"Go to chapter 1"});
return`<div class="bpg stagger" role="list" aria-label="Tiers ${L[0].tier} to ${L[L.length-1].tier}">`+L.map((rw,i)=>bpCard(rw,i,t,pct,pop)).join("")+"</div>"}
function pBP(){
const t=bpTier(),xp=S.bpXP|0,max=t>=BP_TIERS,next=Math.min(BP_TIERS,t+1),need=BP_XP[next]||BP_XP[BP_TIERS],prev=BP_XP[t]||0,into=xp-prev,span=Math.max(1,need-prev),pct=max?100:clamp(into/span*100,0,100),left=Math.max(0,need-xp);
if(!S.bpClaim||typeof S.bpClaim!=="object")S.bpClaim={};
if(BPV.ch<0||BPV.ch>=BP_CH.length)BPV.ch=bpCh(next);
const ch=BPV.ch,cc=BP_CH[bpCh(max?BP_TIERS:next)],claimable=BP_REW.filter(r=>r.tier<=t&&!S.bpClaim[r.tier]),claimed=Object.keys(S.bpClaim).filter(k=>S.bpClaim[k]).length,nr=BP_REW.find(r=>r.tier>t&&r.kind==="item"),dl=!S.bpd||S.bpd.d!==qDayKey()?3:Math.max(0,3-S.bpd.n),
cost=bpSkipCost(),short=Math.max(0,cost-(S.coins|0)),pop=BPV.pop;BPV.pop=null;
const acts=`<div class="bpa">${claimable.length?`<button type="button" class="b p bpclaimall" data-a="bpall">${ico("check",16)}Claim ${claimable.length} reward${claimable.length>1?"s":""}</button>`:`<p class="bpnone">${t?ico("check",16)+"Everything unlocked is claimed":"Play a match to earn Tier 1"}</p>`}${max?"":`<button type="button" class="b bpskipb" data-a="bpskip"${short?` disabled aria-describedby="bpwhy"`:""} title="Spend coins to finish this tier">${ico("coin",16)}Skip tier · ${cost.toLocaleString()}</button>${short?`<small class="bpwhy" id="bpwhy" role="note">Need ${short.toLocaleString()} more coin${short>1?"s":""}</small>`:""}`}</div>`;
let h=`<div class="bptop${nr?"":" solo"}"><section class="bph pg-sec" style="--cc:${cc[1]};--p:${pct.toFixed(1)}" aria-label="Your pass"><div class="bpring"><b>${t}</b><small>TIER</small></div>
<div class="bpi"><span class="eyebrow">Season pass · ${max?"Complete":"Chapter "+(bpCh(next)+1)+" · "+cc[0]}</span><h3>Tier ${t} <em>of ${BP_TIERS}</em></h3>
<div class="bpseg" role="progressbar" aria-label="Progress to Tier ${next}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}">${bpSegs(max?10:clamp(into/span,0,1)*10)}</div>
<small>${max?`Max tier reached. Every ${BP_OVER[0].toLocaleString()} XP now pays ${BP_OVER[1]} coins.`:`${Math.max(0,into).toLocaleString()} / ${span.toLocaleString()} XP this tier · ${left.toLocaleString()} to Tier ${next}`}</small>
<div class="bpall" aria-hidden="true"><i style="--p:${(t/BP_TIERS).toFixed(3)}"></i></div><small class="bpsub">${claimed} of ${BP_TIERS} rewards claimed · ${xp.toLocaleString()} XP earned</small></div>${acts}</section>
${nr?`<section class="bpn pg-sec" aria-label="Next exclusive reward"><span class="eyebrow">Next exclusive</span><div class="bpnc" style="--rc:${RC[nr.r]}">${bpArt(nr)}<div><b>${esc(nr.n)}</b><small>${R[nr.r]} · Tier ${nr.tier}${nr.tier>t?` · ${(BP_XP[nr.tier]-xp).toLocaleString()} XP away`:""}</small></div></div></section>`:""}</div>
<div class="seg pg-seg bpch" role="tablist" aria-label="Chapters">${BP_CH.map((c,i)=>{const a=i*25+1,z=a+24,done=BP_REW.slice(a-1,z).filter(r=>S.bpClaim[r.tier]).length,can=BP_REW.slice(a-1,z).some(r=>r.tier<=t&&!S.bpClaim[r.tier]);return`<button type="button" class="b${ch===i?" on":""}" role="tab" aria-selected="${ch===i}" data-a="bpch" data-v="${i}" style="--cc:${c[1]}">${can?`<i class="bpd on" aria-hidden="true"></i><span class="sr">Rewards ready. </span>`:""}<span>${c[0]}</span><em>${a}-${z} · ${done}/25</em></button>`}).join("")}</div>`;
h+=bpTrack(ch,t,pct,pop);
return h+`<section class="sec pg-sec bpxp"><h3 class="cap pg-h">${ico("n-bolt",16)}How to earn XP</h3><div class="keys">
<div><span>Finish a match</span><kbd>70 XP, win 130</kbd></div><div><span>Every kill</span><kbd>+4 XP (up to 150 a match)</kbd></div><div><span>Monster Rush</span><kbd>+10 XP per wave you reach</kbd></div><div><span>Clear a wave</span><kbd>15+ XP, more later on</kbd></div><div><span>Defeat a boss</span><kbd>80+ XP, Corrupted 150+</kbd></div><div><span>Quests</span><kbd>Daily, weekly and season</kbd></div><div><span>Daily boost</span><kbd>${dl} of 3 matches left at x1.5</kbd></div><div><span>After Tier ${BP_TIERS}</span><kbd>${BP_OVER[1]} coins every ${BP_OVER[0].toLocaleString()} XP</kbd></div></div></section>
<p class="pg-fine">${BP_TIERS} tiers in ${BP_CH.length} chapters. Every match counts toward the pass and quests are a bonus on top. Exclusive guns, skins, knives, emotes, outfits, avatars, backgrounds, finishers and music unlock as you climb, and tier ${BP_TIERS} is the grand prize.</p>`}
function pBoard(){
const rows=Object.entries(S.board).sort((a,b)=>b[1].w-a[1].w||b[1].k-a[1].k);
const none=!rows.some(([n,v])=>(v.w|0)+(v.k|0)>0);
return`<div class="sec pg-sec"><h3 class="cap pg-h">${ico("n-board",16)}On this device</h3>`+(none?pgState("empty",{title:"No results yet",msg:"Win a match or get a kill and your name lands on the board.",a:"back",label:"Pick a mode and play"}):"")+(rows.length?`<table class="pg-board"><caption class="sr">Wins and kills saved on this device</caption><thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">Wins</th><th scope="col">Kills</th></tr></thead><tbody>`+rows.map(([n,v],i)=>`<tr class="${n===S.name?"me":""}"${n===S.name?' aria-label="You"':""}><td>${i+1}</td><td>${esc(n)}</td><td>${v.w|0}</td><td>${v.k|0}</td></tr>`).join("")+"</tbody></table>":"")+"</div>"}
try{document.body.classList.toggle("comfort",!!S.comfort)}catch(e){}
function keyLabels(){document.querySelectorAll('[data-a="rebind"]').forEach(x=>{const n=Keys.name(Keys.get(x.dataset.v));x.textContent=n;x.classList.remove("on");x.setAttribute("aria-label",x.closest(".srow").querySelector(".sl span").textContent+": "+n+". Change key")})}
// settings: one row per control (label and value on the left, the control on the right), grouped by what the setting is about
// the anchor list of the Settings page: one entry per real group, none when there is only one (a search with Ctrl+F still finds every row: the groups stay one scroll)
function settingsNav(groups){const g=(Array.isArray(groups)?groups:[]).filter(x=>x&&x.id&&x.label);return g.length<2?"":`<nav class="pg-snav" aria-label="Settings sections">${g.map(x=>`<button type="button" class="pg-sn" data-a="sgo" data-v="${esc(x.id)}">${esc(x.label)}</button>`).join("")}</nav>`}
const sRow=(l,ctl,v)=>`<label class="srow pg-row"><span class="sl pg-l"><span>${l}</span></span>${ctl}${v?`<em class="sv" data-sv="${v[0]}" aria-hidden="true">${v[1]}</em>`:""}</label>`;
const sSlug=h=>"sg-"+String(h).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),SGI={Aim:"n-target",Sound:"n-news",Performance:"n-bolt",Comfort:"n-coop",Touch:"n-cube",Accessibility:"n-party",Keys:"n-code"};
const sGrp=(h,rows)=>`<section class="sgrp pg-sec" id="${sSlug(h)}" tabindex="-1" aria-labelledby="${sSlug(h)}-h"><h3 class="cap pg-h" id="${sSlug(h)}-h">${ico(SGI[h]||"n-gear",16)}${h}</h3>${rows.join("")}</section>`;
function settingsHTML(head){const o=S.opt||{},sel=(i,lab,opts,cur)=>`<select data-i="${i}" aria-label="${lab}">${opts.map(([v,t])=>`<option value="${v}"${String(cur)===String(v)?" selected":""}>${t}</option>`).join("")}</select>`,rng=(i,lab,mn,mx,st,v)=>`<input type="range" min="${mn}" max="${mx}" step="${st}" value="${v}" data-i="${i}" aria-label="${lab}">`,bob=S.bob==null?1:S.bob;
const G=[
["Aim",[sRow("Mouse sensitivity",rng("sens","Mouse sensitivity",.3,2.5,.05,S.sens),["sens",S.sens.toFixed(2)]),sRow("Scoped sensitivity",rng("ssens","Scoped sensitivity",.4,1.6,.05,S.ssens),["ssens",S.ssens.toFixed(2)]),sRow("Field of view",rng("fov","Field of view",60,100,1,S.fov||75),["fov",Math.round(S.fov||75)+"°"]),sRow("Aim down sights",sel("scope","Aim down sights mode",[["toggle",kw("Toggle (click on / off)","Toggle (tap AIM on / off)")],["hold",kw("Hold (must hold right-click)","Hold (keep AIM pressed)")]],o.scopeToggle!==false?"toggle":"hold"))]],
["Sound",[sRow("Volume",rng("vol","Volume",0,1,.05,S.vol),["vol",Math.round(S.vol*100)+"%"]),sRow("Music",rng("mvol","Music volume",0,1,.05,S.mvol),["mvol",Math.round(S.mvol*100)+"%"]),sRow("Effects",rng("evol","Effects volume",0,1,.05,S.evol),["evol",Math.round(S.evol*100)+"%"])]],
["Performance",[gfxSel(),sRow("Frame rate limit",sel("fps","Frame rate limit",[["","Default (60 on phones, no limit on computers)"],["none","No limit"],["60","60 fps"],["30","30 fps (cooler, longer battery)"]],PerfPolicy.fpsOption(o))),sRow("Battery saver",sel("bsave","Battery saver",[["auto","Auto (30 fps when the battery is low)"],["on","Always on (30 fps)"],["off","Off"]],o.bsave==="on"||o.bsave==="off"?o.bsave:"auto"))]],
["Comfort",[sRow("Comfort mode",sel("comfort","Comfort mode",[["0","Off"],["1","On (no camera shake, head bob, FOV kick or screen flashes)"]],S.comfort?"1":"0")),sRow("Head bob",rng("bob","Head bob strength",0,1.5,.05,bob),["bob",Math.round(bob*100)+"%"])]],
["Touch",[sRow("Aim assist",sel("assist","Touch aim assist",[["on","On (aim follows a target a little)"],["off","Off"]],o.assist===false?"off":"on")),sRow("Auto-fire",sel("autofire","Touch auto-fire",[["off","Off"],["on","On (shoots while the crosshair is on an enemy)"]],o.autoFire?"on":"off")),sRow("Gyro aiming",sel("gyro","Gyro aiming",[["off","Off"],["on","On (turn the phone to aim)"],["ads","Only while aiming down sights"]],o.gyro||"off")),
`<div class="srow pg-row"><span class="sl pg-l"><span>Button layout</span></span><button class="b" data-a="tclay">Edit layout</button></div>`].filter((x,i)=>i<2||document.body.classList.contains("touch"))],
["Accessibility",[sRow("Colour-blind mode",sel("cb","Colour-blind mode",CBlind.list,o.cb||""))]],
document.body.classList.contains("touch")?null:["Keys",[...Keys.A.map(([id,l])=>`<div class="srow pg-row"><span class="sl pg-l"><span>${l}</span></span><button class="b kb" data-a="rebind" data-v="${id}" aria-label="${l}: ${Keys.name(Keys.get(id))}. Change key">${Keys.name(Keys.get(id))}</button></div>`),`<div class="srow pg-row"><span class="sl pg-l"><span>Defaults</span></span><button class="b" data-a="keyreset">Reset keys</button></div>`]]
].filter(Boolean);
const nav=head?"":settingsNav(G.map(([h])=>({id:sSlug(h),label:h})));
return`<div class="sec sset${head?" pg-sset-h":" pg-sset"}">${head?`<h3 class="cap pg-h">${ico("n-gear",16)}Settings</h3>`:""}${nav}<div class="sgrid">${G.map(([h,r])=>sGrp(h,r)).join("")}<p class="scred pg-fine">Icons: game-icons.net (CC BY 3.0, Lorc &amp; Delapouite) &middot; Audio: Howler.js (MIT)</p></div></div>`}
// signed-in accounts keep developer access on the account, so "lock" becomes a link to the account page (js/10a-accounts.js)
const devLockBtn=t=>window.ArenaAccount?.configured?`<button class="b" data-a="page" data-v="account">Account</button>`:`<button class="b" data-a="devlock">${t}</button>`;
function pSettings(){
return`<div class="sec pg-sec"><h3 class="cap pg-h">${ico("n-user",16)}This device</h3><div class="row pg-row"><div class="l pg-l"><b>${esc(S.name)}</b><small>Display name for multiplayer. Everything below saves on this device.</small></div><button class="b" data-a="page" data-v="load">${ico("n-load",16)}Loadout</button></div>
<div class="row pg-row"><div class="l pg-l"><b>Developer access</b><small>${DevAccess.unlocked?"Unlocked on this device.":"Locked. Enter a code under Redeem codes."}</small></div>${DevAccess.unlocked?`${devLockBtn("Lock access")}`:`<button class="b" data-a="devaccess">${ico("n-lock",16)}Input code</button>`}</div></div>
${settingsHTML()}`}
function pHelp(){
const K2=[["Move","W A S D"],["Look and aim","Mouse"],["Jump, climb ledges","Space"],["Sprint","Shift"],["Slide","Control / Option"],["Grenade (hold to aim)","Hold G"],["Shoot / charge knife throw","Left click"],["Aim down sights","Right click to toggle"],["Reload","R"],["Gun or knife","1, 2 or scroll"],["Emotes","3 to 7"],["Scoreboard","Hold Tab"],["Map (shows where everyone is)","M"],["Pause (shows your quests)","P or Esc"],["Restart (parkour only)","T"]];
const TCH=document.body.classList.contains("touch")?[["Move","Left thumb: drag anywhere on the left"],["Sprint","Push the stick all the way forward"],["Look and aim","Drag on the right side of the screen"],["Shoot","FIRE (left or right). Drag from it to keep aiming"],["Aim down sights","AIM"],["Jump, double jump","JUMP"],["Slide / crouch","CROUCH"],["Grenade","Hold NADE, release to throw"],["Gun or knife","KNIFE / GUN"],["Emotes","EMOTE"],["Scoreboard","Hold TAB"],["Map","MAP"],["Pause","II"]]:null;
if(TCH)K2.splice(0,K2.length,...TCH);
return`<div class="sec pg-sec"><h3 class="cap pg-h">${ico("n-play",16)}Watch how it works</h3>${Cine.clips([["move","Move and sprint"],["aim","Aim and shoot"],["jump","Jump and double jump"],["slide","Slide"],["reload","Reload"],["knife","Throw a knife"]])}</div>
<div class="sec pg-sec"><h3 class="cap pg-h">${ico("n-code",16)}Controls</h3><div class="keys pg-keys">${K2.map(k=>`<div><span>${k[0]}</span><kbd>${k[1]}</kbd></div>`).join("")}</div></div>
<div class="sec pg-sec"><h3 class="cap pg-h">${ico("n-target",16)}Aiming</h3><p class="sm pg-note">${kw("Click the game to lock your mouse. The crosshair always stays in the centre and the view moves under it. If your browser blocks mouse lock, the mouse still turns the view, Q and E turn too, and the cursor appears when you reach a window edge so you know to bring it back. Right-click aims down sights. In Settings you can choose toggle (click on / off) or hold (keep right-click held to stay aimed). The crosshair turns red when it is over an enemy.","Drag on the right side of the screen to look around. The crosshair always stays in the centre and the view moves under it. Tap AIM to aim down sights. The crosshair turns red when it is over an enemy.")}</p></div>
<div class="sec pg-sec"><h3 class="cap pg-h">${ico("n-run",16)}Movement</h3><p class="sm pg-note">Run into a ledge while jumping and you climb up smoothly. ${kw("Hold Space","Hold JUMP")} for a higher jump, tap it for a short hop, and ${kw("press Space","tap JUMP")} again in the air for a double jump. Stairs and low steps need no jump.</p></div>
${window.ConnCheck?ConnCheck.section():""}
${settingsHTML(1)}
<div class="row pg-row pg-cta"><div class="l pg-l"><b>New here?</b><small>A short guided match against an easy bot.</small></div><button class="b p" data-a="tut">Start tutorial</button></div>`}

// servers
function pServers(){
const st=Net.state,room=st==="hosting"||st==="joined",ros=Net.roster();
const sec=(t,ic,inner)=>`<div class="sec pg-sec"><h3 class="cap pg-h">${ico(ic,16)}${t}</h3>${inner}</div>`;
const bad=Net.err?pgState("error",{title:"Could not connect",msg:Net.err}):"",wait=st==="starting"?pgState("loading",{msg:"Creating your server. This needs the internet once."}):"";
let h="";
if(!room){
h+=bad+wait+`<div class="pg-two">`+sec("Host a server","n-globe",`<p class="sm pg-note">Uses PeerJS (needs internet once to connect). Share the 5-letter code. Friends open this same HTML file on any device, enter the code, then you press <b>Start match</b>. Party Mode only for online play.</p>
<button class="b p lg pg-go" data-a="hostgo"${st==="starting"?" disabled":""}>${ico("n-globe")}${st==="starting"?"Creating room":"Create server"}</button>`)
+sec("Join a server","n-user",`<div class="joinbox pg-join"><div class="rw"><input id="jc2" type="text" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false" aria-label="Server code" style="text-transform:uppercase;letter-spacing:.3em;text-align:center;font-weight:800"><button class="b p" data-a="join2">${ico("n-globe")}Join</button></div></div><p class="pg-fine">Ask the host for the 5-letter code.</p>`)+`</div>`;
return h}
h+=bad+sec(st==="hosting"?"Your server code":"Connected to","n-globe",`<div class="code pg-code">${esc(Net.code)}</div>
<div class="rw pg-act"><button class="b" data-a="copy">${ico("copy")}Copy code</button><button class="b" data-a="leave">Leave server</button></div>`);
h+=sec(`Players ${ros.length} / ${S.mp.mode==="duel1"?2:10}`,"n-party",`<div class="roster">`+Array.from({length:S.mp.mode==="duel1"?2:10},(_,i)=>{const r=ros[i],pm=PM_MODES[S.mp.mode]||PM_MODES.ffa,tt=pm.team&&S.mp.mode!=="coop"?(r&&r.team!=null?r.team:i%2):S.mp.mode==="coop"?1:-1,mg=st==="hosting"&&r;return r?`<div class="rs${r.id===Net.pid?" me":""}${tt===1?" tb":tt===0?" tr":""}"><i></i>${esc(r.name)}${r.id===Net.pid?"<em>You</em>":r.host?"<em>Host</em>":""}${mg&&tt>=0&&S.mp.mode!=="coop"?`<button class="rsb" data-a="swapteam" data-v="${esc(r.id)}" aria-label="Move ${esc(r.name)} to the other team">${tt===1?"Blue":"Red"} ⇄</button>`:""}${mg&&r.id!==Net.pid?`<button class="rsb x" data-a="kickp" data-v="${esc(r.id)}" aria-label="Remove ${esc(r.name)}">Kick</button>`:""}</div>`:`<div class="rs empty">Open</div>`}).join("")+"</div>");
{const pm=PM_MODES[S.mp.mode]||PM_MODES.ffa,need=S.mp.mode==="duel1"?"Exactly two players":S.mp.mode==="coop"?"Two or more players":"Two or more players online";
const card=`<div class="perk"><b>${esc(pm.n)}</b> ${esc(pm.perk)}: ${esc(pm.pd)}<br><small>${esc(pm.d)}</small></div>`;
if(st==="hosting"){
const can=S.mp.mode==="duel1"?ros.length===2:ros.length>=2;
h+=sec("Party game","n-party",`<div class="pmodes">${Object.entries(PM_MODES).map(([k,m])=>`<button class="b${S.mp.mode===k?" on":""}" data-a="pmode2" data-v="${k}" aria-pressed="${S.mp.mode===k}">${esc(m.n)}<small>${esc(m.perk)}</small></button>`).join("")}</div>${card}
<p class="sm pg-note">${need}. ${can?"Everyone is in. Press start when you are ready.":ros.length<2?"Waiting for players to join with your code.":"Too many players for this game, pick another."}</p>
<div class="rw pg-act"><button class="b p lg" data-a="start"${can?"":" disabled"}>${ico("n-play")}Start match</button>${S.mp.mode==="coop"?"":`<button class="b" data-a="solo">Play solo with bots</button>`}</div>`)}
else h+=sec("Next game","n-play",`${card}<p class="sm pg-note">Waiting for the host to start. You will drop straight in.</p>`)}
return h}

function pCodes(){
const unlocked=DevAccess.unlocked;
return`<div class="codes-layout">
<section class="code-panel"><span class="eyebrow">Special rewards</span><h3>Got a code?</h3><p>Redeem it for exclusive skins, outfits and other rewards. Each code can be claimed once per save.</p>
<form id="redeem-form" class="code-form"><label for="reward-code">Reward code</label><div class="code-entry"><input id="reward-code" name="code" type="text" maxlength="64" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter your code" aria-describedby="redeem-status"><button class="b p" type="submit">Redeem</button></div></form>
<p id="redeem-status" class="code-status" role="status" aria-live="polite"></p>
<div id="code-rewards" class="code-rewards"></div>
<button class="b" data-a="page" data-v="load">${ico("n-load",16)}Open Loadout</button><small class="code-note">Rewards save on this browser, just like your other items.</small></section>
<section class="code-panel developer-panel"><span class="eyebrow">Developer exclusive</span><h3>Custom Gamemodes</h3><p>Input code for a dev-only gamemode.</p>
${unlocked?`<div class="code-access">${ico("check",18)}Custom Gamemodes unlocked</div><p>Access stays on this device until you lock it. Choose a developer mode.</p><div class="code-actions"><button class="b p" data-a="custommode" data-v="grind">Grinding Mode</button><button class="b p" data-a="custommode" data-v="battle_maker">Battle Sim Maker</button>${devLockBtn("Lock access")}</div>`:`<form id="developer-form" class="code-form"><label for="developer-password">Developer code</label><div class="code-entry"><input id="developer-password" name="password" type="password" maxlength="128" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Enter code" aria-describedby="developer-status"><button class="b" type="submit">Unlock</button></div><small>Developer codes are case-sensitive.</small></form>`}
<p id="developer-status" class="code-status" role="status" aria-live="polite"></p></section></div>`
}
function codeStatus(id,message,ok){const el=$(id);if(el){el.textContent=message;el.classList.toggle("success",!!ok);el.classList.toggle("error",!ok)}}
async function submitReward(form){
const input=form.querySelector("input"),button=form.querySelector("button");if(button.disabled)return;
button.disabled=true;button.textContent="Checking…";
try{const result=await redeemCode(input.value);if(!form.isConnected)return;
codeStatus("redeem-status",result.message,result.ok);
input.setAttribute("aria-invalid",String(!result.ok));snd(result.ok?"chest":"err",.7);
if(!result.ok)return;
input.value="";$("code-rewards").innerHTML=result.items.map(id=>{const it=I(id);return`<article class="code-reward" style="--rc:${rcol(it)}">${thumb(it,{w:240,h:150})}<b>${esc(it.n)}</b><small>${PRE(id)==="s"?"Gun skin":PRE(id)==="p"?"Outfit":"Item"} · Unlocked</small></article>`}).join("");fillThumbs($("code-rewards"))
}catch(error){if(form.isConnected)codeStatus("redeem-status",error.message,false)}
finally{if(button.isConnected){button.disabled=false;button.textContent="Redeem"}}
}
async function submitDeveloper(form){
const input=form.querySelector("input"),button=form.querySelector("button");if(button.disabled)return;
if(!input.value){codeStatus("developer-status","Enter the developer code first.",false);input.setAttribute("aria-invalid","true");return}
button.disabled=true;button.textContent="Checking…";const password=input.value;input.value="";
try{const ok=await DevAccess.unlock(password);if(!form.isConnected)return;
if(ok){snd("equip",.7);renderPage(true);codeStatus("developer-status","Unlocked. Choose Grinding Mode or Battle Sim Maker.",true);$("pgb").querySelector('[data-a="custommode"]').focus()}
else{codeStatus("developer-status","Incorrect code. Custom Gamemodes are still locked.",false);input.setAttribute("aria-invalid","true");input.focus();snd("err",.7)}
}catch(error){if(form.isConnected)codeStatus("developer-status",error.message,false)}
finally{if(button.isConnected){button.disabled=false;button.textContent="Unlock"}}
}
document.addEventListener("submit",event=>{
if(event.target.id==="redeem-form"){event.preventDefault();submitReward(event.target)}
else if(event.target.id==="developer-form"){event.preventDefault();submitDeveloper(event.target)}
});
const PG={shop:{t:"Shop",f:pShop},load:{t:"Loadout",f:pLoad},codes:{t:"Redeem codes",f:pCodes},bp:{t:"Battle Pass",f:pBP},index:{t:"Index",f:pIndex},quests:{t:"Quests",f:pQuests},board:{t:"Leaderboard",f:pBoard},updates:{t:"Update Log",f:pUpdates},help:{t:"How to play",f:pHelp},servers:{t:"Servers",f:pServers},settings:{t:"Settings",f:pSettings}};

// ---------- cinematics: prize reveals, banners and looping tutorial clips. Everything is drawn in code, so there are no video files and it stays one page ----------
const Cine=(()=>{
const calm=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
let el=null,stop=null,tmr=0,fin=null;
function onKey(e){if(e.code==="Escape"||e.code==="Enter"||e.code==="Space"){e.preventDefault();e.stopPropagation();close()}}
function close(){if(!el)return;if(stop){stop();stop=null}clearTimeout(tmr);const e=el;el=null;e.classList.add("out");setTimeout(()=>e.remove(),320);document.removeEventListener("keydown",onKey,true);if(fin){const f=fin;fin=null;try{f()}catch(x){}}}
// confetti, light rays, shock rings and sparkles on a full screen canvas, scaled by rarity
function burst(cv,r,col,life){
const g=cv.getContext("2d");let W=0,H=0,dpr=Math.min(devicePixelRatio||1,1.5);
const fit=()=>{W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;cv.width=W*dpr;cv.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0)};fit();
const cx=()=>W/2,cy=()=>H*.44,pw=[.3,.5,.75,1,1.3,1.7][r],pal=[col,"#ffffff","#fbbf24",col],P=[];
const N=Math.round(36+pw*70);
for(let i=0;i<N;i++){const a=Math.random()*6.283,s=(240+Math.random()*520)*Math.min(1.4,.7+pw*.4);P.push({x:cx(),y:cy(),vx:Math.cos(a)*s,vy:Math.sin(a)*s-220,w:5+Math.random()*7,h:3+Math.random()*5,rot:Math.random()*6,vr:(Math.random()-.5)*14,c:pal[i%pal.length],d:Math.random()*.25})}
const rays=10+r*3;let t0=performance.now(),last=t0,id=0;
function loop(now){id=requestAnimationFrame(loop);const t=(now-t0)/1000,dt=Math.min(.05,(now-last)/1000);last=now;if(t>life+.6){g.clearRect(0,0,W,H);cancelAnimationFrame(id);return}
g.clearRect(0,0,W,H);const fade=t<.25?t/.25:t>life?Math.max(0,1-(t-life)/.6):1;
g.globalCompositeOperation="lighter";
// rotating light rays
g.save();g.translate(cx(),cy());g.rotate(t*.35);const R0=Math.hypot(W,H)*.6;
for(let i=0;i<rays;i++){const a=i/rays*6.283,w=.07+.03*Math.sin(t*2+i);g.fillStyle=col;g.globalAlpha=(.11+.05*pw)*fade*(.6+.4*Math.sin(t*3+i*1.7));g.beginPath();g.moveTo(0,0);g.arc(0,0,R0,a-w,a+w);g.closePath();g.fill()}
g.restore();
// shock rings
for(let k=0;k<3;k++){const u=t-k*.2;if(u<0||u>1.1)continue;g.globalAlpha=(1-u/1.1)*.7*fade;g.strokeStyle=k==1?"#fff":col;g.lineWidth=6-k*1.5;g.beginPath();g.arc(cx(),cy(),40+u*Math.min(W,H)*.6*(1+pw*.2),0,6.283);g.stroke()}
// soft glow behind the card
const gr=g.createRadialGradient(cx(),cy(),0,cx(),cy(),Math.min(W,H)*.42);gr.addColorStop(0,col);gr.addColorStop(1,"transparent");g.globalAlpha=(.28+.1*Math.sin(t*4))*fade;g.fillStyle=gr;g.fillRect(0,0,W,H);
// sparkles
g.globalAlpha=1;for(let i=0;i<8+r*3;i++){const a=i*2.399+t*.4,rr=90+((i*53)%160)+Math.sin(t*2+i)*14,x=cx()+Math.cos(a)*rr*1.3,y=cy()+Math.sin(a)*rr*.8,s=(Math.sin(t*5+i*2.1)*.5+.5)*7*fade;if(s<.6)continue;g.fillStyle="#fff";g.fillRect(x-s,y-.8,s*2,1.6);g.fillRect(x-.8,y-s,1.6,s*2)}
g.globalCompositeOperation="source-over";
// confetti
for(const p of P){if(t<p.d)continue;p.vy+=780*dt;p.vx*=1-1.1*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;if(p.y>H+30)continue;g.save();g.translate(p.x,p.y);g.rotate(p.rot);g.globalAlpha=Math.min(1,fade*1.4);g.fillStyle=p.c;g.scale(1,Math.abs(Math.cos(p.rot*1.7))*.8+.2);g.fillRect(-p.w/2,-p.h/2,p.w,p.h);g.restore()}}
id=requestAnimationFrame(loop);return()=>cancelAnimationFrame(id)}
// a full screen reveal: {title, name, sub, item, r, coins, xp, icon, done}
function reward(o){
if(el)close();o=o||{};const r=clamp(o.r|0,0,5),col=RC[r],it=o.item,life=[1.8,2.2,2.8,3.4,4.2,5][r];
const d=document.createElement("div");d.id="cine";d.className="cine r"+r;d.style.setProperty("--rc",col);d.setAttribute("role","dialog");d.setAttribute("aria-label",o.title||"Reward");
const extra=[o.coins?`<span class="cchip">${ico("coin")}+${o.coins} coins</span>`:"",o.xp?`<span class="cchip">${ico("n-bolt")}+${o.xp} XP</span>`:""].join("");
d.innerHTML=`<canvas aria-hidden="true"></canvas><div class="cflash"></div><div class="cc"><div class="cey">${esc(o.title||"Reward")}</div><div class="cth">${it?thumb(it,{w:320,h:200}):`<div class="th">${gly(o.icon||"coin")}</div>`}</div><div class="cnm">${esc(o.name||(it?it.n:""))}</div><div class="crr">${esc(o.sub||(it?R[it.r]:R[r]))}</div>${extra?`<div class="cchips">${extra}</div>`:""}<small>${kw("Click or press Enter","Tap")} to continue</small></div>`;
document.body.appendChild(d);el=d;fin=o.done||null;fillThumbs(d);
d.addEventListener("click",close);document.addEventListener("keydown",onKey,true);
if(!calm())stop=burst(d.querySelector("canvas"),r,col,life);
if(r>=4){document.body.classList.add("shk");setTimeout(()=>document.body.classList.remove("shk"),620)}
try{snd("rev"+r);if(o.coins)setTimeout(()=>snd("pour",.8),600)}catch(e){}
tmr=setTimeout(close,life*1000+1200)}
// a small slide-in banner for quest and tier moments
function banner(title,sub,r){
const b=document.createElement("div");b.className="cban";b.style.setProperty("--rc",RC[clamp(r|0,0,5)]);
b.innerHTML=`<i class="cbi">${gly(r>=3?"crown":"star")}</i><div><b>${esc(title)}</b><small>${esc(sub||"")}</small></div><s></s>`;
document.body.appendChild(b);setTimeout(()=>b.classList.add("out"),3200);setTimeout(()=>b.remove(),3700)}
// ---- looping tutorial clips ----
const live=new Set();let loopOn=0;
const ACC="#FF7A1A",INK="#F2EBDD",DIM="#a7aa8e",BG1="#23251a",BG2="#16170f";
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function key(g,x,y,l,on,w){w=w||26;g.save();g.translate(x,y);if(on)g.translate(0,2);rr(g,0,0,w,24,6);g.fillStyle=on?ACC:"#2e3020";g.fill();g.strokeStyle=on?"#ffd2a8":"#4a4d36";g.lineWidth=1.5;g.stroke();g.fillStyle=on?"#1a0c00":INK;g.font="700 11px system-ui,sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(l,w/2,12.5);g.restore()}
function man(g,x,y,s,o){ // simple runner: o={ph,lean,crouch,arm}
o=o||{};const ph=o.ph||0,lean=o.lean||0,cr=o.crouch||0;g.save();g.translate(x,y);g.scale(s,s);g.rotate(lean);g.lineCap="round";g.strokeStyle="#cfd3b4";g.lineWidth=7;
const hip=-34+cr*14,sh=hip-30+cr*4;g.beginPath();g.moveTo(0,hip);g.lineTo(0,sh);g.stroke();
for(const k of[0,1]){const a=Math.sin(ph+k*Math.PI)*.8,kx=Math.sin(a)*16,ky=hip+Math.cos(a)*18+cr*2;g.beginPath();g.moveTo(0,hip);g.lineTo(kx,ky);g.lineTo(kx+Math.sin(a*.6)*10,Math.min(0,ky+16));g.stroke()}
g.strokeStyle=ACC;g.lineWidth=6;g.beginPath();g.moveTo(0,sh+4);g.lineTo(14+(o.arm||0),sh+8);g.lineTo(26+(o.arm||0),sh+6);g.stroke();
g.fillStyle="#e0e3c8";g.beginPath();g.arc(2,sh-10,9,0,6.283);g.fill();g.fillStyle="#4a4d36";g.fillRect(2,sh-14,9,4);g.restore()}
function ground(g,W,H,t,sp){g.fillStyle="#1a1c12";g.fillRect(0,H-34,W,34);g.strokeStyle="#3b3e2a";g.lineWidth=2;for(let i=-1;i<12;i++){const x=((i*34-t*sp)%408+408)%408-20;g.beginPath();g.moveTo(x,H-34);g.lineTo(x-14,H);g.stroke()}}
function lab(g,W,t1,t2){g.textAlign="left";g.textBaseline="top";g.fillStyle=INK;g.font="700 13px system-ui,sans-serif";g.fillText(t1,12,10);if(t2){g.fillStyle=DIM;g.font="500 11px system-ui,sans-serif";g.fillText(t2,12,28)}}
const SC={
move(g,W,H,t){ground(g,W,H,t,90);const ph=t*10,k=Math.floor(t/.9)%4;lab(g,W,"Move",kw("W A S D · Shift to sprint","Left stick · push all the way to sprint"));
man(g,W/2+Math.sin(t*1.5)*18,H-34,1.15,{ph,lean:-.12});
if(TOUCH_UI){const sx=W-58,sy=H-48,a=Math.sin(t*1.5);g.strokeStyle="#4a4d36";g.lineWidth=2;g.beginPath();g.arc(sx,sy,28,0,6.283);g.stroke();g.fillStyle=ACC;g.beginPath();g.arc(sx+a*9,sy-13,11,0,6.283);g.fill()}
else[["W",0],["A",1],["S",2],["D",3]].forEach(([l,i],j)=>{const kx=W-118+(i===0?30:i===1?0:i===2?30:60),ky=H-76+(i===0?0:30);key(g,kx,ky,l,j===k)})},
aim(g,W,H,t){lab(g,W,"Aim and shoot",kw("Mouse to look · left click to fire","Drag to look · tap FIRE to shoot"));const cyc=t%1.6,tx=W*.62+Math.sin(t*1.3)*70,ty=H*.52+Math.cos(t*1.9)*26;
for(let i=3;i>0;i--){g.fillStyle=i%2?"#f8fafc":"#ef4444";g.beginPath();g.arc(tx,ty,i*11,0,6.283);g.fill()}
const e=1-Math.pow(1-Math.min(1,cyc/.5),3),px=W*.3+(tx-W*.3)*e,py=H*.6+(ty-H*.6)*e;
g.strokeStyle=cyc>.5?"#fbbf24":ACC;g.lineWidth=2;g.beginPath();g.arc(px,py,13,0,6.283);g.moveTo(px-22,py);g.lineTo(px-7,py);g.moveTo(px+7,py);g.lineTo(px+22,py);g.moveTo(px,py-22);g.lineTo(px,py-7);g.moveTo(px,py+7);g.lineTo(px,py+22);g.stroke();
if(cyc>.5&&cyc<.9){const u=(cyc-.5)/.4;g.strokeStyle="rgba(255,225,160,"+(1-u)+")";g.lineWidth=3;g.beginPath();g.arc(tx,ty,8+u*34,0,6.283);g.stroke();g.fillStyle="rgba(255,255,255,"+(1-u)+")";g.font="800 14px system-ui";g.textAlign="center";g.fillText("HIT",tx,ty-22-u*16);
g.fillStyle="rgba(255,220,140,"+(1-u)+")";g.beginPath();g.moveTo(W*.2,H-30);g.lineTo(px,py);g.lineWidth=2;g.strokeStyle="rgba(255,230,170,"+(1-u)*.8+")";g.stroke()}
if(TOUCH_UI)key(g,W-70,H-42,"FIRE",cyc>.5&&cyc<.8,54);else{g.fillStyle="#2e3020";rr(g,W-52,H-60,34,48,14);g.fill();g.fillStyle=cyc>.5&&cyc<.8?ACC:"#4a4d36";g.fillRect(W-52,H-60,17,22)}},
jump(g,W,H,t){ground(g,W,H,t,40);lab(g,W,"Jump and double jump",kw("Space, then Space again in the air","Tap JUMP, then again in the air"));const c=t%2.4,gy=H-34;let y=0,p=0;
if(c<.5){y=Math.sin(c/.5*Math.PI)*0;p=0}
const u=c;if(u<1.6){const a=u<.8?u/.8:1;y=u<.8?Math.sin(a*Math.PI/2)*46:46+Math.sin(Math.min(1,(u-.8)/.8)*Math.PI/2)*26-Math.max(0,(u-1.25))*60}else y=Math.max(0,(1.7-u)*0);
if(u>=1.6)y=Math.max(0,72-(u-1.6)*180);
const mx=W*.76;y*=.7;man(g,mx,gy-y,1.1,{ph:y>1?.6:t*9,lean:-.05});
if(u>.8&&u<1.2){const k=(u-.8)/.4;g.strokeStyle="rgba(180,230,255,"+(1-k)+")";g.lineWidth=3;g.beginPath();g.ellipse(mx,gy-32-12,16+k*26,5+k*7,0,0,6.283);g.stroke()}
const s1=u<.25,s2=u>.8&&u<1.05;key(g,W/2-60,H-30-2,kw("SPACE","JUMP"),s1||s2,120)},
slide(g,W,H,t){ground(g,W,H,t,150);lab(g,W,"Slide",kw("Sprint, then Control / Option","Sprint, then tap CROUCH"));const c=t%2.2,sl=c>1&&c<1.7;
man(g,W/2+(sl?18:0),H-34,1.1,{ph:t*11,lean:sl?-.55:-.1,crouch:sl?1.3:0});
if(sl){for(let i=0;i<5;i++){g.strokeStyle="rgba(190,230,255,"+(.5-i*.09)+")";g.lineWidth=2;g.beginPath();g.moveTo(W/2-30-i*16,H-30-i*3);g.lineTo(W/2-60-i*16,H-30-i*3);g.stroke()}}
if(TOUCH_UI)key(g,W-80,H-52,"CROUCH",sl,68);else{key(g,W-96,H-52,"SHIFT",c<1,44);key(g,W-48,H-52,"CTRL",sl,44)}},
reload(g,W,H,t){lab(g,W,"Reload",kw("Press R · empty guns reload on their own click","Tap RELOAD · empty guns reload when you fire"));const c=t%2.6,cx=W/2-10,cy=H/2+4;
g.fillStyle="#4a4d36";rr(g,cx-70,cy-14,120,24,6);g.fill();g.fillStyle="#5b5e44";g.fillRect(cx+40,cy-26,48,12);g.fillStyle="#4a4d36";rr(g,cx-52,cy+8,26,40,5);g.fill();
const mx=c<.5?0:c<.9?(c-.5)/.4*70:c<1.4?70:c<1.9?70-(c-1.4)/.5*70:0;
g.fillStyle=ACC;rr(g,cx-8,cy+10+mx,22,38,4);g.fill();g.fillStyle="#1a0c00";for(let i=0;i<4;i++)g.fillRect(cx-4,cy+16+mx+i*8,14,4);
const n=c<1.9?(c<.5?0:0):Math.min(12,Math.round((c-1.9)/.5*12));g.fillStyle=DIM;g.font="700 22px system-ui";g.textAlign="right";g.fillText(String(c<.5?12:c<1.9?0:n),W-20,H-24);
if(TOUCH_UI)key(g,W-78,H-70,"RELOAD",c>.4&&c<.7,66);else key(g,W-60,H-70,"R",c>.4&&c<.7)},
knife(g,W,H,t){ground(g,W,H,t,0);lab(g,W,"Knife",kw("2 to draw · hold click to charge · release to throw","Tap KNIFE · hold FIRE to charge · release to throw"));const c=t%2.4,cx=W*.28;man(g,cx,H-34,1.05,{ph:0,arm:c<1?-c*8:10});
const tx=W*.82;g.fillStyle="#6b4a2a";g.fillRect(tx,H-110,10,76);
if(c<1){g.fillStyle=ACC;g.fillRect(cx-30,H-20,Math.min(60,c*60),5)}
if(c>=1&&c<1.8){const u=(c-1)/.8,x=cx+30+(tx-cx-30)*u,y=H-78-Math.sin(u*Math.PI)*18;g.save();g.translate(x,y);g.rotate(u*18);g.fillStyle="#ece8d8";g.beginPath();g.moveTo(-12,-3);g.lineTo(12,0);g.lineTo(-12,3);g.closePath();g.fill();g.restore()}
else if(c>=1.8){g.save();g.translate(tx-8,H-78);g.fillStyle="#ece8d8";g.fillRect(-14,-2,16,4);g.restore();const u=Math.min(1,(c-1.8)/.4);g.strokeStyle="rgba(255,255,255,"+(1-u)+")";g.lineWidth=2;g.beginPath();g.arc(tx-4,H-78,6+u*22,0,6.283);g.stroke()}}
};
function run(now){if(!live.size){loopOn=0;return}requestAnimationFrame(run);if(now-run.l<33)return;run.l=now;
for(const c of live){if(!c.isConnected){live.delete(c);continue}const r=c.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||!r.width)continue;
const g=c.getContext("2d"),W=c.width/c._d,H=c.height/c._d,t=(now-c._t0)/1000;g.setTransform(c._d,0,0,c._d,0,0);
const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,BG1);gr.addColorStop(1,BG2);g.fillStyle=gr;g.fillRect(0,0,W,H);
try{SC[c.dataset.clip](g,W,H,calm()?1.1:t)}catch(e){}}}
run.l=0;
function scan(root){(root||document).querySelectorAll("canvas[data-clip]:not([data-on])").forEach(c=>{if(!SC[c.dataset.clip])return;c.dataset.on=1;c._d=Math.min(devicePixelRatio||1,2);const W=+c.getAttribute("width")||320,H=+c.getAttribute("height")||180;c.width=W*c._d;c.height=H*c._d;c._t0=performance.now();live.add(c);if(!loopOn){loopOn=1;requestAnimationFrame(run)}})}
const clips=(list)=>`<div class="clips">${list.map(([k,t])=>`<figure><canvas data-clip="${k}" width="320" height="180" role="img" aria-label="${esc(t)} animation"></canvas><figcaption>${esc(t)}</figcaption></figure>`).join("")}</div>`;
function confetti(r){if(calm())return;const c=document.createElement("canvas");c.className="cconf";c.setAttribute("aria-hidden","true");document.body.appendChild(c);burst(c,r,RC[Math.max(2,r)],1.5);setTimeout(()=>c.remove(),3000)}
return{reward,banner,close,scan,clips,confetti}})();
// one coin number for every screen: the lobby pill and the shop pill are painted together from S.coins, so they can never disagree
const paintCoins=(()=>{const els=[$("cn"),$("pgn")].filter(Boolean),RM=matchMedia("(prefers-reduced-motion:reduce)");let shown=null,goal=null,raf=0,fin=0,endAt=0;
const fmt=v=>v.toLocaleString("en-US"),write=v=>{shown=v;const t=fmt(v);for(const n of els)if(n.textContent!==t)n.textContent=t},cls=(g,sp)=>{const n=$("pgn");if(n){n.classList.toggle("gain",g);n.classList.toggle("spend",sp)}};
return function paintCoins(snap){try{UIChrome.sync()}catch(e){} // the top bar's level readout follows the same ticks
const to=Math.max(0,Math.round(+S.coins||0));if(S.coins!==to)S.coins=to;
if(to===goal&&!snap){if(raf&&performance.now()>endAt+120){cancelAnimationFrame(raf);raf=0;write(to);cls(false,false)}else if(!raf&&shown!==to)write(to);return}
goal=to;cancelAnimationFrame(raf);raf=0;clearTimeout(fin);
if(snap||shown==null||RM.matches||document.hidden||Math.abs(to-shown)<2){write(to);cls(false,false);return}
const from=shown,t0=performance.now(),D=Math.min(700,260+Math.abs(to-from)*.4);endAt=t0+D;cls(to>from,to<from);const cn=$("cn");if(cn){cn.classList.remove("bump");void cn.offsetWidth;cn.classList.add("bump")}
const step=now=>{const k=Math.min(1,(now-t0)/D);if(k>=1){raf=0;write(goal);fin=setTimeout(()=>cls(false,false),240);return}write(Math.round(from+(to-from)*(1-Math.pow(1-k,3))));raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step)}})();
setInterval(()=>{try{paintCoins()}catch(e){}},500);

// ---------- actions ----------
const ACT={
shtab(e){if(CB)return;SH.tab=e.dataset.v==="fin"||e.dataset.v==="items"?e.dataset.v:"cases";if(SH.tab==="cases")SH.wl=false;SH.pg=1;SH.sel=null;WON=null;snd("tab",.5);$("pgb").scrollTop=0;renderPage()},
shcat(e){SH.cat=e.dataset.v;SH.pg=1;SH.sel=null;snd("ui",.4);renderPage(true)},
shic(e){if(ITC.some(c=>c[0]===e.dataset.v)){SH.ic=e.dataset.v;SH.itf="all";SH.pg=1;SH.sel=null;snd("ui",.4);renderPage(true)}},
shif(e){SH.itf=e.dataset.v;SH.pg=1;SH.sel=null;snd("ui",.4);renderPage(true)},
itembuy(e){const it=I(e.dataset.v),pr=it?itemPrice(it):0;if(CB||!it||!pr||owns(it)||S.coins<pr){snd("err",.7);return}
S.coins-=pr;S.own[it.id]=1;if(S.wish)delete S.wish[it.id];sv();paintCoins();snd("chest");toast("Bought "+it.n+". Equip it in Loadout");renderPage(true)},
shff(e){SH.ff=e.dataset.v;SH.pg=1;SH.sel=null;snd("ui",.4);renderPage(true)},
finbuy(e){const it=I(e.dataset.v),pr=it?itemPrice(it):0;if(CB||!it||PRE(it.id)!=="f"||!pr||owns(it)||S.coins<pr){snd("err",.7);return}
S.coins-=pr;S.own[it.id]=1;S.fin=it.id;if(S.wish)delete S.wish[it.id];sv();paintCoins();snd("chest");toast("Bought "+it.n+" and equipped it");renderPage(true)},
fin(e){if(I(e.dataset.v)&&(e.dataset.v==="f0"||S.own[e.dataset.v])){S.fin=e.dataset.v;sv();renderPage(true)}},
cq(e){if(!CB){CQ=clamp(+e.dataset.v||1,1,10);renderPage(true)}},
shsel(e){if(CB)return;const k=e.dataset.v;if(!shFind(k))return;const was=SH.sel;SH.sel=k;snd("ui",.3);shPaint();
if(was!==k){const sd=document.querySelector(".shp-side");if(sd){sd.classList.remove("pop");void sd.offsetWidth;sd.classList.add("pop")}}}, // the phone sheet slides in again for a new pick (css/ui-v6-small.css)
shpage(e){if(CB)return;SH.pg+=+e.dataset.v||0;SH.sel=null;snd("ui",.3);renderPage(true)},
shwish(e){if(CB)return;if(SH.tab==="cases"){SH.tab="items";SH.wl=true}else SH.wl=!SH.wl;SH.pg=1;SH.sel=null;snd("ui",.4);renderPage(true)},
wish(e){if(CB)return;const it=I(e.dataset.v);if(!it)return;const on=wishToggle(S,it.id);sv();snd("ui",.5);if(SH.wl&&!on)renderPage(true);else shPaint()},
shmore(e){SH.more=!SH.more;const r=document.querySelector(".shp");if(r){r.classList.toggle("more",SH.more);r.querySelectorAll(".shp-mt").forEach(b=>b.setAttribute("aria-expanded",String(SH.more)))}},
mapx(){BigMap.close()},
mapo(){BigMap.open()},
prestart(){restartMatch()},
pleave(){leaveMatch()},
ads(e){INP.scope({value:e.dataset.v})},
pstab(e){PauseUI.tab(e.dataset.v)},
qswap(e){const i=+e.dataset.v;if(qSwap(i)){snd("ui",.6);toast("Quest switched")}qRefresh()},
qskip(e){const i=+e.dataset.v,q=S.qb[i];if(q&&qSkip(i))toast("Quest skipped · +"+q.xp+" XP");qRefresh()},
bpskip(){const t=bpTier();if(t>=BP_TIERS)return;const c=bpSkipCost();if(S.coins<c)return;S.coins-=c;addBP(BP_XP[t+1]-(S.bpXP|0));renderPage(true)},
skipc(){S.skipCase=!S.skipCase;sv();renderPage(true)},
autoc(){S.autoCase=!S.autoCase;sv();renderPage(true)},
page(e){if(e.dataset.v!=="shop")WON=null;openPage(e.dataset.v)},
tclay(){try{TouchLayout.edit()}catch(_){}},
sgo(e){const t=document.getElementById(e.dataset.v);if(!t)return;snd("ui",.3);t.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});t.focus({preventScroll:true});SSpy.mark(e.dataset.v)},
keyreset(){Keys.reset();toast("Keys reset to defaults");keyLabels()},
cccheck(){if(window.ConnCheck)ConnCheck.start()},
cccopy(){if(window.ConnCheck)ConnCheck.copy()},
// rebinding: the button waits for the next key (Escape cancels); mouse buttons and the system keys stay as they are
rebind(e){const id=e.dataset.v,b=e;b.textContent="Press a key…";b.classList.add("on");const f=ev=>{ev.preventDefault();ev.stopImmediatePropagation();removeEventListener("keydown",f,true);
if(ev.code!=="Escape"&&ev.code!=="MetaLeft"&&ev.code!=="MetaRight"){Keys.set(id,ev.code);snd("ui",.5)}keyLabels()};addEventListener("keydown",f,true)},
back(){pgHistPop();goLobby()},
pqtoggle(){const h=$("pq");if(!h)return;h.classList.toggle("closed");PQ_CLOSED=h.classList.contains("closed");const t=h.querySelector(".pqt");if(t)t.setAttribute("aria-expanded",String(!PQ_CLOSED))},
tabplay(){if(view==="lobby")return;pgHistPop();goLobby()}, // the Play tab and the logo: the same trip home as Back; already in the lobby it does nothing, so a Party room is not left by mistake
mode(e){sel=e.dataset.v;lobbyUI()},
lvprev(){lvPreview--;mcHead()},
lvnext(){lvPreview++;mcHead()},
pty(e){const to=e.dataset.v,SOLO2P={waves:"coop",duel:"duel1"},P2SOLO={coop:"waves",duel1:"duel"}; // Solo and Party only move the picked mode between the two sides of the same game; every mode stays startable
if(to==="party"&&!PMS(sel)){lastSolo=sel;sel=SOLO2P[sel]||"party"}else if(to==="solo"&&PMS(sel))sel=P2SOLO[sel]||(PMS(lastSolo)?"waves":lastSolo);lobbyUI()},
df(e){S.opt.df=e.dataset.v;sv();lobbyUI()},
pkknife(e){S.opt.pkKnife=e.dataset.v==="1";sv();lobbyUI()},
gl(e){S.opt.ghostLvl=e.dataset.v==="1";sv();lobbyUI()},
devaccess(){openPage("codes");const input=$("developer-password");if(input)input.focus()},
custommode(e){if(!DevAccess.unlocked){ACT.devaccess();return}startGame(e.dataset.v)},
devlock(){DevAccess.lock();BattleLevels.disconnect();if(view==="lobby")lobbyUI();else{renderPage(true);codeStatus("developer-status","Custom Gamemodes locked.",true);$("developer-password")?.focus()}},
ghost(e){S.opt.ghostRace=clamp(+e.dataset.v||0,0,2);sv();lobbyUI()},
rg(e){S.opt.rg=+e.dataset.v;sv();lobbyUI()},
pmode(e){if(PM_MODES[e.dataset.v]){S.mp.mode=e.dataset.v;sv();lobbyUI()}},
pbots(e){S.mp.bots=clamp(+e.dataset.v|0,0,9);sv();lobbyUI()},
pdiff(e){if(DF[e.dataset.v]){S.mp.diff=e.dataset.v;sv();lobbyUI()}},
pmode2(e){if(PM_MODES[e.dataset.v]){S.mp.mode=e.dataset.v;sv();Net.setMode(e.dataset.v);renderPage(true)}},
pbots2(e){S.mp.bots=clamp(+e.dataset.v|0,0,9);sv();Net.setBots(S.mp.bots);renderPage(true)},
play(){S.name=cleanName($("nm").value)||S.name;startGame(sel)},
tut(){sel="tut";startGame("tut")},
host(){openPage("servers")},
hostgo(){S.name=cleanName($("nm").value)||S.name||"Player";sv();Net.host()},
join(){S.name=cleanName($("nm").value)||S.name||"Player";sv();Net.join($("jc").value)},
join2(){S.name=cleanName($("nm").value)||S.name||"Player";sv();const i=$("jc2");Net.join(i?i.value:"")},
copy(){const c=Net.code;try{navigator.clipboard.writeText(c).then(()=>toast("Code copied"),()=>toast("Code: "+c))}catch(e){toast("Code: "+c)}},
leave(){Net.leave()},
swapteam(e){Net.setTeam(e.dataset.v);renderPage(true)},
kickp(e){Net.kick(e.dataset.v)},
start(){Net.start()},
solo(){S.name=cleanName($("nm").value)||S.name||"Player";sv();startGame0(S.mp.mode==="duel1"?"duel1":"party")},
resume(){resume()},
quit(){quit()},
lobby(){quit()},
again(){const m=endAgain;if(!m)return quit();show("");startGame(m)},
case(e){if(performance.now()-(SH.ot||0)<400)return;openCase(+e.dataset.v)}, // a double click right after a case finished must not open and charge a second one
claim(e){return;const q=QU[+e.dataset.v];if(!q||(S.q[q.k]||0)<q.need)return;const now=Date.now();if(S.qcd&&S.qcd[q.k]>now)return;addBP(q.xp);S.q[q.k]=0;if(!S.qcd)S.qcd={};S.qcd[q.k]=now+5*60*1000;sv();snd("pick");toast("Quest claimed · 5:00 cooldown");questDot();renderPage(true);startQuestTick()},
bpclaim(e){const tier=+e.dataset.v,rw=bpGrant(tier);if(!rw)return;BPV.pop=[tier];sv();snd("win");
const msg=rw.kind==="item"?("Unlocked "+rw.n+(rw.coins?" · +"+rw.coins+" coins":"")):("+"+(rw.coins||0)+" coins");
toast("Tier "+tier+" · "+msg);Cine.reward({title:"Tier "+tier+" reward",item:rw.kind==="item"&&rw.id?I(rw.id):null,r:rw.r||1,name:rw.n,coins:rw.coins,icon:rw.icon});renderPage(true)},
bpall(){const t=bpTier(),got=[];for(let i=1;i<=t;i++){const rw=bpGrant(i);if(rw)got.push(rw)}if(!got.length)return;sv();snd("win");
BPV.pop=got.map(r=>r.tier);const items=got.filter(r=>r.kind==="item"),coins=got.reduce((a,r)=>a+(r.coins||0),0),best=items.sort((a,b)=>b.r-a.r)[0];
toast("Claimed "+got.length+" reward"+(got.length>1?"s":"")+(coins?" · +"+coins.toLocaleString()+" coins":"")+(items.length?" · "+items.length+" exclusive"+(items.length>1?"s":""):""));
if(best)Cine.reward({title:"Best of "+got.length+" rewards",item:I(best.id),r:best.r,name:best.n,coins:coins||0,icon:best.icon});renderPage(true)},
qtab(e){if(["daily","weekly","season"].includes(e.dataset.v)){QV.tab=e.dataset.v;snd("tab",.5);renderPage(true)}},
bpch(e){const c=+e.dataset.v;if(c>=0&&c<BP_CH.length){BPV.ch=c;snd("ui",.4);renderPage(true)}},
ld(e){S.cur=clamp(+e.dataset.v|0,0,4);sv();renderPage(true)},
eqp(e){const it=I(e.dataset.v),f=e.dataset.f;if(!it||!owns(it))return;
if(f==="bg"||f==="av")S[f]=it.id;else if(["g","k","s","p"].includes(f)&&PRE(it.id)===({g:"g",k:"n",s:"s",p:"p"})[f])eq()[f]=it.id;else return;
sv();snd("ui",.7);renderPage(true)},
slot(e){LD.slot=clamp(+e.dataset.v|0,0,4);if(PAGE==="load")LK.cat="m";renderPage(true)},
lkcat(e){const c=e.dataset.v;if(LKC.some(x=>x[0]===c)){LK.cat=c;LK.sel=null;snd("ui",.4)}renderPage(true)},
lkplay(){LoadoutPreview.toggle()},
lkreplay(){LoadoutPreview.replay()},
lkown(){LK.own=LK.own?0:1;renderPage(true)},
lkms(e){LK.cat="u";LK.ms=e.dataset.v==="mm"?"mm":"mh";LK.sel=null;snd("tab",.5);renderPage(true)},
dskeq(e){const it=I(e.dataset.v),s=e.dataset.s;if(!it||!owns(it)||PRE(it.id)!=="u"||(s!=="mh"&&s!=="mm"))return;S[s]=it.id;sv();Mus.prev=null;Mus.go();snd("disc",.8);toast(it.n+(s==="mh"?" is now your home music":" is now your match music"));renderPage(true)},
dskprev(e){const it=I(e.dataset.v);if(!it)return;const p=Mus.prev;snd("scratch",.5);
if(!p||p.id!==it.id)Mus.prev={id:it.id,kind:"lobby"};else if(p.kind==="lobby")Mus.prev={id:it.id,kind:"battle"};else Mus.prev=null;Mus.go();renderPage(true)},
wsh(e){wshOpen(e.dataset.v)},
wshx(e){wshClose()},
lkpick(e){const it=I(e.dataset.v),c=LK.cat;if(!it)return;LK.sel=it.id;
if(owns(it)){if(c==="bg"||c==="av")S[c]=it.id;else if(c==="f")S.fin=it.id;else if(c==="m")eq().e[LD.slot]=it.id;else if(c==="u"){S[LK.ms||"mh"]=it.id;Mus.prev=null;Mus.go()}else if(["g","s","k","p"].includes(c))eq()[c]=it.id;sv();snd(c==="u"?"disc":"equip",.8)}else snd("ui",.4);
if(c==="u"){Mus.prev={id:it.id,kind:(LK.ms||"mh")==="mm"?"battle":"lobby"};Mus.go()}
renderPage(true);LoadoutPreview.reveal()},
em(e){const id=e.dataset.v,it=id?I(id):null;if(id&&(!it||!owns(it)||PRE(id)!=="m"))return;
eq().e[LD.slot]=id;sv();snd("ui",.7);renderPage(true)},
icat(e){IDX.cat=e.dataset.v;const C=CATS.find(c=>c[0]===IDX.cat);if(C&&C[2]&&!C[2].includes(I(IDX.sel)))IDX.sel=C[2][0].id;renderPage()},
ifilt(e){IDX.f=e.dataset.v;renderPage(true)},
ix(e){IDX.sel=e.dataset.v;renderPage(true);const sd=$("pgb").querySelector(".pgx-side"),pb=$("pgb").getBoundingClientRect(); // phones list the grid first and the detail below it: bring the detail up when it is off screen (side by side layouts never need this)
if(sd&&sd.getBoundingClientRect().top>pb.bottom-120)sd.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"})},
ixeq(e){const it=I(e.dataset.v);if(!it||!owns(it))return;const c=PRE(it.id);
if(c==="m")eq().e[LD.slot]=it.id;else if(c==="b")S.bg=it.id;else if(c==="a")S.av=it.id;else if(EQF[c])eq()[EQF[c]]=it.id;else return;
sv();snd("ui",.7);toast(it.n+" equipped");renderPage(true)}};

document.addEventListener("click",e=>{
let t=e.target;
// SVG <use> / text nodes: walk up to the actionable control
while(t&&t!==document&&!(t.getAttribute&&t.getAttribute("data-a")))t=t.parentNode||t.parentElement;
if(!t||t===document)return;
if(t.disabled||t.getAttribute("disabled")!=null)return;
const a=t.getAttribute("data-a"),f=ACT[a];if(!f)return;if(a==="wshx"&&t.id==="wsh"&&e.target.closest&&e.target.closest("[data-stop]")&&!e.target.closest(".wshc"))return;
e.preventDefault();e.stopPropagation();
try{snd("ui",.8)}catch(err){} // menu clicks: clearly audible, still below gameplay sounds
try{f(t)}catch(err){console.error("ACT."+a,err);toast("Button error: "+a)}
try{if(view==="lobby")lobbyCards()}catch(err){}}); // the quest and pass cards follow a claim made from the lobby
document.addEventListener("input",e=>{const t=e.target,f=t.dataset&&t.dataset.i&&INP[t.dataset.i];if(f)f(t)});
const INP={
sens(t){S.sens=clamp(+t.value||1,.3,2.5);sv();syncSliders()},
ssens(t){S.ssens=clamp(+t.value||1,.4,1.6);sv();syncSliders()},
bob(t){S.bob=clamp(+t.value,0,1.5);sv();syncSliders()},
comfort(t){S.comfort=t.value==="1";document.body.classList.toggle("comfort",S.comfort);sv();toast(S.comfort?"Comfort mode on":"Comfort mode off")},
fps(t){if(!S.opt||typeof S.opt!=="object")S.opt={};const v=PerfPolicy.fpsFromSelect(t.value);if(v===undefined)delete S.opt.fps;else S.opt.fps=v;sv();Q.reset();toast(v===undefined?"Frame rate limit: default":v==="none"?"No frame rate limit":"Frame rate limited to "+v)},
bsave(t){if(!S.opt||typeof S.opt!=="object")S.opt={};S.opt.bsave=t.value;sv();Q.reset();toast(t.value==="on"?"Battery saver on (30 fps)":t.value==="off"?"Battery saver off":"Battery saver: automatic")},
fov(t){S.fov=clamp(Math.round(+t.value||75),60,100);sv();syncSliders()},
vol(t){setVol(clamp(+t.value,0,1));sv();syncSliders()},
mvol(t){S.mvol=clamp(+t.value,0,1);Mus.go();sv();syncSliders()},
evol(t){setEvol(clamp(+t.value,0,1));sv();syncSliders()},
gfx(t){Q.pick(t.value);syncSliders();toast(t.value==="auto"?"Graphics set to Auto ("+QL[S.gfx].n+" for "+(HW.name||"this device")+")":"Graphics set to "+QL[S.gfx].n+". Scenery detail updates next match")},
gyro(t){if(!S.opt||typeof S.opt!=="object")S.opt={};const v=t.value;if(v==="off"){S.opt.gyro="off";sv();toast("Gyro aiming off");return}
Gyro.enable().then(ok=>{if(ok){S.opt.gyro=v;sv();toast(v==="ads"?"Gyro aiming while aiming down sights":"Gyro aiming on")}else{S.opt.gyro="off";t.value="off";sv();toast("Motion sensors are not available or were not allowed")}})},
cb(t){if(!S.opt||typeof S.opt!=="object")S.opt={};S.opt.cb=t.value;sv();CBlind.apply();toast(t.value?"Colour-blind mode: "+CBlind.list.find(x=>x[0]===t.value)[1]:"Colour-blind mode off")},
assist(t){if(!S.opt||typeof S.opt!=="object")S.opt={};S.opt.assist=t.value!=="off";sv();toast(S.opt.assist?"Touch aim assist on":"Touch aim assist off")},
autofire(t){if(!S.opt||typeof S.opt!=="object")S.opt={};S.opt.autoFire=t.value==="on";sv();toast(S.opt.autoFire?"Auto-fire on (touch)":"Auto-fire off")},
scope(t){if(!S.opt||typeof S.opt!=="object")S.opt={};S.opt.scopeToggle=t.value!=="hold";sv();toast(S.opt.scopeToggle?kw("ADS: toggle (click to aim)","ADS: tap AIM to toggle"):kw("ADS: hold right-click","ADS: hold AIM"));syncSliders()}};
const gfxSel=()=>{const v=S.auto?"auto":String(S.gfx);return sRow("Graphics",`<select data-i="gfx" aria-label="Graphics quality">${[["auto",S.auto?"Auto ("+QL[S.gfx].n+")":"Auto"],...QL.map((q,i)=>[String(i),q.n])].map(o=>`<option value="${o[0]}"${o[0]===v?" selected":""}>${o[1]}</option>`).join("")}</select>`)};
// the orange fill on a slider is a CSS variable the script keeps in step with its value
function paintRange(i){i.style.setProperty("--p",((i.value-i.min)/(i.max-i.min)*100).toFixed(1)+"%")}
function paintRanges(){document.querySelectorAll("input[type=range]").forEach(paintRange)}
document.addEventListener("input",e=>{if(e.target.type==="range")paintRange(e.target)},true);
function syncSliders(){
document.querySelectorAll('[data-i="sens"]').forEach(i=>{if(+i.value!==S.sens)i.value=S.sens});document.querySelectorAll('[data-i="ssens"]').forEach(i=>{if(+i.value!==S.ssens)i.value=S.ssens});
document.querySelectorAll('[data-i="vol"]').forEach(i=>{if(+i.value!==S.vol)i.value=S.vol});document.querySelectorAll('[data-i="mvol"]').forEach(i=>{if(+i.value!==S.mvol)i.value=S.mvol});document.querySelectorAll('[data-i="evol"]').forEach(i=>{if(+i.value!==S.evol)i.value=S.evol});
document.querySelectorAll('[data-sv="sens"]').forEach(s=>s.textContent=S.sens.toFixed(2));document.querySelectorAll('[data-sv="ssens"]').forEach(s=>s.textContent=S.ssens.toFixed(2));
document.querySelectorAll('[data-i="gfx"]').forEach(s=>{const v=S.auto?"auto":String(S.gfx);if(s.value!==v)s.value=v;s.options[0].textContent=S.auto?"Auto ("+QL[S.gfx].n+")":"Auto"});
document.querySelectorAll('[data-sv="fov"]').forEach(s=>s.textContent=Math.round(S.fov||75)+"°");document.querySelectorAll('[data-sv="bob"]').forEach(s=>s.textContent=Math.round((S.bob==null?1:S.bob)*100)+"%");document.querySelectorAll('[data-i="bob"]').forEach(i=>{if(+i.value!==S.bob&&S.bob!=null)i.value=S.bob});
document.querySelectorAll('[data-sv="vol"]').forEach(s=>s.textContent=Math.round(S.vol*100)+"%");document.querySelectorAll('[data-sv="mvol"]').forEach(s=>s.textContent=Math.round(S.mvol*100)+"%");document.querySelectorAll('[data-sv="evol"]').forEach(s=>s.textContent=Math.round(S.evol*100)+"%");
paintRanges();
const adsT=!(S.opt&&S.opt.scopeToggle===false);document.querySelectorAll('[data-a="ads"]').forEach(b=>{const on=(b.dataset.v==="toggle")===adsT;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});
document.querySelectorAll('[data-i="scope"]').forEach(s=>{const v=(S.opt&&S.opt.scopeToggle===false)?"hold":"toggle";if(s.value!==v)s.value=v})}
addEventListener("keydown",e=>{
if(e.code==="Escape"&&view==="pg")ACT.back();
if(e.code==="Enter"&&e.target&&(e.target.id==="jc"||e.target.id==="jc2")){e.preventDefault();e.target.id==="jc"?ACT.join():ACT.join2()}});
$("nm").addEventListener("change",()=>{S.name=cleanName($("nm").value)||"Player";$("nm").value=S.name;sv()});
for(const id of["jc"])$(id).addEventListener("input",e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"")});
document.addEventListener("input",e=>{if(e.target.id==="jc2")e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"")});
setInterval(()=>{try{questTickGlobal();questDot()}catch(e){}},1000);
Net.onChange=()=>{
if(view==="pg"&&PAGE==="servers")renderPage(true);
if(view==="lobby")$("ml").textContent=Net.err||roomLine()};

(function initOpt(){
if(!S.opt||typeof S.opt!=="object")S.opt={};
S.opt.grind=false;
if(!DF[S.opt.df])S.opt.df="easy";if(S.pkLay!==3){S.pkt={};S.pkg={};S.pkb={};S.pkLay=3}if(![3,5,10].includes(S.opt.rg))S.opt.rg=5;S.opt.ghostRace=clamp(+S.opt.ghostRace||0,0,2);if(S.opt.scopeToggle==null)S.opt.scopeToggle=true})();

// shop cards tilt toward the pointer and slide a highlight across the picture
document.addEventListener("pointermove",e=>{if(e.pointerType==="touch")return;const it=e.target.closest&&e.target.closest(".it");if(!it)return;
const r=it.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height,s=it.style;
s.setProperty("--mx",(x*100).toFixed(0)+"%");s.setProperty("--my",(y*100).toFixed(0)+"%");s.setProperty("--tx",((x-.5)*16).toFixed(1)+"deg");s.setProperty("--ty",((.5-y)*12).toFixed(1)+"deg")});
document.addEventListener("pointerout",e=>{const it=e.target.closest&&e.target.closest(".it");if(it&&!it.contains(e.relatedTarget)){it.style.removeProperty("--tx");it.style.removeProperty("--ty")}});

