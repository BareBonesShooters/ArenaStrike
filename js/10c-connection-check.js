/* Connection check: the "Check my connection" button on the Help page. It runs only when someone presses it, never at start-up, and tests the few addresses the game may
   use with a plain fetch (mode no-cors, no cookies, no headers, no body), so nothing about the player, the account or the session is ever sent. Each address that
   answers is "Reachable"; one that errors or takes more than 6 seconds is "Blocked or slow", with one plain sentence about what it is for and what still works.
   The account address is read from the account backend's own config (js/supabase-config.js, window.ARENA_CLOUD_CONFIG), loaded the way the game loads it if it is not there yet.
   The PeerJS broker is asked at its root, never at the endpoint that makes ids. The Help page shows section(); js/10-ui-pages.js routes the data-a clicks to start() and copy(). */
window.ConnCheck=(()=>{
 const TIMEOUT_MS=6000,BROKER='0.peerjs.com',ISSUES='https://github.com/BareBonesShooters/ArenaStrike/issues';
 // the ?v= stamp this file was loaded with is the build (js/00b-boot.js injects every script with it); a plain checkout has none
 const BUILD=(()=>{try{const m=/[?&]v=([0-9A-Za-z]+)/.exec(document.currentScript&&document.currentScript.src||'');return m?m[1]:'dev'}catch{return'dev'}})();
 const ADVICE={
  game:'This is the website the game is delivered from, so if it is blocked the game cannot start; ask whoever runs your network to allow it.',
  supabase:'This server holds accounts and cloud saves, and if it is blocked you can still play as a guest with your progress saved on this device.',
  fallback:'This is a backup address for accounts and cloud saves, and if it is blocked the main account address is used and a guest can still play.',
  broker:'This server helps friends find each other for online parties, and if it is blocked parties will not connect but a guest can still play solo and against bots.'
 };
 let state={phase:'idle',rows:null};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const originOf=u=>{try{const o=new URL(u);return{host:o.host,url:o.origin+'/'}}catch{return null}};
 // The game host is probed at precache.json: a real file on a deployed site, in the service worker's scope, but neither a page nor in its cache list, so the worker
 // always sends it to the network. (connect.html would be answered from the cache when the network fails or is slow, and a blocked host would read "Reachable".)
 function probeUrl(){return new URL('precache.json',location.href).href.split('#')[0].split('?')[0]+'?cc='+Date.now()}
 // what to test, in the order it is shown: this game's own host, the account host, any configured fallback host, the party broker
 async function targets(){
  const list=[{id:'game',host:location.host,url:probeUrl(),advice:ADVICE.game}],seen=new Set([location.host]);
  let cfg=window.ARENA_CLOUD_CONFIG;
  if(!cfg&&window.ArenaAccount&&typeof ArenaAccount.loadAccountsBackend==='function'){try{await ArenaAccount.loadAccountsBackend()}catch{}cfg=window.ARENA_CLOUD_CONFIG}
  const add=(id,u,advice)=>{const o=u&&originOf(u);if(o&&!seen.has(o.host)){seen.add(o.host);list.push({id,host:o.host,url:o.url,advice})}};
  if(cfg){add('supabase',cfg.url,ADVICE.supabase);(Array.isArray(cfg.fallbackUrls)?cfg.fallbackUrls:[]).forEach((u,i)=>add(i?'fallback'+(i+1):'fallback',u,ADVICE.fallback))}
  add('broker','https://'+BROKER+'/',ADVICE.broker);
  return list;
 }
 async function probe(t,timeoutMs){
  const t0=performance.now(),ctl=typeof AbortController==='function'?new AbortController():null;let timer,ok=false;
  try{
   await Promise.race([fetch(t.url,{mode:'no-cors',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',...(ctl?{signal:ctl.signal}:{})}),new Promise((_,no)=>{timer=setTimeout(()=>{if(ctl)ctl.abort();no(Error('timeout'))},timeoutMs)})]);
   ok=true;
  }catch{ok=false}
  clearTimeout(timer);
  // belt and braces: a device that knows it is offline is not connected, whatever answered
  if(t.id==='game'&&navigator.onLine===false)ok=false;
  return{id:t.id,host:t.host,ok,ms:Math.max(0,Math.round(performance.now()-t0)),advice:t.advice};
 }
 async function run(opts){
  const ms=opts&&opts.timeoutMs>0?opts.timeoutMs:TIMEOUT_MS;
  return Promise.all((await targets()).map(t=>probe(t,ms)));
 }
 // plain text for the Copy button: one line per host, then nothing but the build
 function report(rows){
  return['Arena Strike connection check','Build: '+BUILD,...(rows||[]).map(r=>r.host+': '+(r.ok?'Reachable':'Blocked or slow')+' ('+r.ms+' ms)')].join('\n');
 }
 // the green or red state always comes with its word, so colour is never the only signal
 function list(rows){
  return'<ul class="connlist">'+rows.map(r=>`<li class="connrow ${r.ok?'ok':'bad'}"><span class="conndot" aria-hidden="true"></span><b>${esc(r.host)}</b><span class="connword">${r.ok?'Reachable':'Blocked or slow'}</span><small>${r.ms} ms</small>${r.ok?'':`<p class="connadv">${esc(r.advice)}</p>`}</li>`).join('')+'</ul>';
 }
 function inner(rows){
  const busy=state.phase==='running';
  return`<h3>Can't connect?</h3><p class="sm" style="line-height:1.55">See which game addresses this network lets through. It only checks that each one answers, and sends nothing about you.</p><div class="connbtns"><button class="b p" data-a="cccheck"${busy?' disabled':''}>${busy?'Checking...':rows?'Check again':'Check my connection'}</button>${rows&&!busy?'<button class="b" data-a="cccopy">Copy report</button>':''}</div><div id="cc-out" role="status" aria-live="polite">${rows&&!busy?list(rows):''}</div><p class="sm"><a href="connect.html" target="_blank" rel="noopener">Help for school IT</a> &middot; <a href="${ISSUES}" target="_blank" rel="noopener">Report it on GitHub</a></p>`;
 }
 function section(rows){return`<div class="sec" id="ccsec">${inner(rows||state.rows)}</div>`}
 function paint(){
  const el=document.getElementById('ccsec');if(!el)return;
  const had=el.contains(document.activeElement);
  el.innerHTML=inner(state.rows);
  if(had){const b=el.querySelector('[data-a="cccheck"]');if(b&&!b.disabled)b.focus({preventScroll:true})}
 }
 async function start(){
  if(state.phase==='running')return;
  state={phase:'running',rows:state.rows};paint();
  let rows=[];try{rows=await run()}catch{}
  state={phase:'done',rows};paint();
 }
 function copy(){
  const text=report(state.rows||[]),said=m=>{if(typeof toast==='function')toast(m)};
  const show=()=>{const out=document.getElementById('cc-out');if(out&&!out.querySelector('textarea')){const t=document.createElement('textarea');t.readOnly=true;t.rows=Math.min(8,text.split('\n').length);t.value=text;t.setAttribute('aria-label','Connection report');t.style.cssText='width:100%;margin-top:8px';out.appendChild(t);t.select()}said('Select the report and copy it')};
  try{navigator.clipboard.writeText(text).then(()=>said('Report copied'),show)}catch{show()}
 }
 return{run,report,section,list,start,copy,probeUrl,TIMEOUT_MS,ISSUES_URL:ISSUES,get build(){return BUILD}};
})();
