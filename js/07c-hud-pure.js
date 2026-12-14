"use strict";
// Pure helpers of the in-match HUD (UI Phase B, Task 7): the strings and numbers the HUD shows, with no DOM, so tests/ui-hud.test.cjs runs them in a sandbox.
// js/07-actions-update-hud.js and js/06-game-modes.js (bossHud) call them through HudPure. Nothing here touches the page or the game state.
const HudPure=(()=>{
const CYCLE=5,STREAK_MIN=3;
const num=v=>Number.isFinite(+v)?+v:0;
const fmt=n=>Math.max(0,Math.round(num(n))).toLocaleString("en-US");
// Monster Rush: a boss comes on every fifth wave, so the wave counter is five ticks. filled counts the wave being played (2 of 5 on wave 7), boss marks the fifth.
function waveTicks(wave,cycle){const c=cycle>0?Math.floor(cycle):CYCLE,w=Math.max(1,Math.floor(num(wave))||1);return{filled:((w-1)%c)+1,total:c,boss:w%c===0}}
// "6,390 / 9,000 · 71%": the boss bar's text. A boss with no max (or a spawn frame with hp 0) reads 0 / 0 · 0%, never NaN.
function bossLine(hp,max){const m=Math.max(0,num(max)),h=Math.min(Math.max(0,num(hp)),m||Math.max(0,num(hp)));return fmt(h)+" / "+fmt(m)+" · "+(m>0?Math.round(h/m*100):0)+"%"}
// the armor boost multiplies damage taken by arm (0.8 = 20% less); no boost shows nothing
function armorLine(arm){if(typeof arm!=="number"||!Number.isFinite(arm))return"";const n=Math.round((1-arm)*100);return arm===1||!(n>0)?"":"Armor -"+n+"%"}
// the radar canvas is a picture, so its label says what it shows; the HUD refreshes it at most once a second
function radarLabel(range,n){const c=Math.max(0,Math.floor(num(n)));return"Radar: heading-up, "+Math.round(num(range))+" metre range, "+c+(c===1?" contact":" contacts")}
// the streak chip appears from the third kill in a row and reads "×3 streak"
function streakChip(ks){const k=Math.floor(num(ks));return k>=STREAK_MIN?"×"+k+" streak":""}
// the kill-confirm banner under the crosshair: "Spitter down"
function killLine(name){const n=String(name==null?"":name).trim();return(n||"Target")+" down"}
// size class of a floating damage number: a headshot is orange and larger, a hit worth over 28% of the target's health is a bit larger too (the same cut as the hit reaction)
function dnClass(d,hpMax,head){return(head?" hs":"")+(num(d)>=(num(hpMax)>0?num(hpMax):100)*.28?" big":"")}
// low health means under 30 hp and still alive (the same line as the heartbeat and the red edge)
const lowHealth=(hp)=>num(hp)>0&&num(hp)<30;
const api={waveTicks,bossLine,armorLine,radarLabel,streakChip,killLine,dnClass,lowHealth,CYCLE,STREAK_MIN};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
return api})();
