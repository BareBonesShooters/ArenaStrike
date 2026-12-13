// Arena Strike 3D service worker (v3): offline play from a precache that never slows the first visit, and updates that wait for the player.
//  - tools/build-site.mjs stamps VERSION with the deploy's commit and writes precache.json {version, urls} beside this file. Unstamped (a checkout served as it is, as
//    npm run smoke does) this worker does nothing: every request goes straight to the network and no cache is touched.
//  - index.html and connect.html: network first; if the network has not answered in 3 s, fails, or answers with an error (404, 5xx), the copy in the cache is used.
//    index.html is only stored when it carries this worker's own ?v=<7 characters> stamp (a newer deploy's page is served but not kept).
//  - every other same-origin GET: the cache first (a query is ignored, so css/x.css?v=abc1234 finds css/x.css), else the network. A file that is not cached is fetched
//    like any other, so a gap in the cache is slower, never a broken page. One exception keeps builds apart: a URL stamped ?v=<7 characters> for a different build than
//    this worker's goes to the network, so a page from a newer deploy never gets this worker's older copy of a script.
//  - the cache is filled only after the page posts {type:"ready"} (js/11-main-loop.js, once the game is playable): precache.json plus index.html and arena-logo.svg, 4 at a time,
//    low priority, a request that fails is skipped, a full disk stops the fill quietly. A later visit carries on where this one stopped.
//  - the cache is named as3d-<VERSION>. Activating deletes every other cache that starts with as3d- (the old v2 worker's as3d-v2 included), and no cache that is not ours.
//  - updates: a new worker never calls skipWaiting by itself. When it has installed while an older one is serving, it posts {type:"update", version} (its build) to the open pages; a page that is already that build says nothing, any other shows
//    "Update ready, reload to apply". The older worker applies it when the player reloads or opens the game again: its next page navigation, when answered fresh from the network (never from the cache), tells the waiting worker
//    {type:"skip"}, the waiting worker calls skipWaiting, and on activate it claims the pages. Pages that stay open untouched keep the build they started with.
//    The one exception is the first v3 over the old v2 worker (network first, no precache, nothing to keep consistent): it takes over at once.
const VERSION = "dev"; // @build-version
const PREFIX = "as3d-";
const CACHE = PREFIX + VERSION;
const LIVE = VERSION !== "dev";
const NET_WAIT = 3000; // ms the network gets to answer for a page before the cached copy is used
const BATCH = 4, GAP = 60; // precache: requests at a time, ms of quiet between batches
const PAGES = new Map([["", "index.html"], ["index.html", "index.html"], ["connect.html", "connect.html"]]);
const SHELL = ["index.html", "arena-logo.svg"]; // fetched by this worker besides precache.json (index.html is stamped per build, so the list cannot name it)
const SCOPE = new URL(self.registration.scope).pathname;
const STAMP = VERSION.slice(0, 7); // what build-site.mjs puts after ?v= on every css/js URL in index.html
const OWN = u => !/^\?v=[0-9A-Za-z]{7}$/.test(u.search) || u.search === "?v=" + STAMP; // other queries (?v=5 on the icons) are not build stamps
const url = p => new URL(p, self.registration.scope).href;
const found = (key, r) => caches.match(r || key, { cacheName: CACHE, ignoreSearch: true, ignoreVary: true }).catch(() => undefined);
const quota = e => !!e && (e.name === "QuotaExceededError" || e.code === 22);
const tell = msg => self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l.forEach(c => { try { c.postMessage(msg); } catch (e) {} })).catch(() => {});

self.addEventListener("install", e => {
  if (!LIVE) return;
  e.waitUntil((async () => {
    if (!self.registration.active) return; // first visit: nothing is serving yet, so this one just becomes active
    let legacy = false;
    try { legacy = (await caches.keys()).some(k => /^as3d-v\d+$/.test(k)); } catch (err) {}
    if (legacy) self.skipWaiting(); // the old network-first worker has no precache to keep consistent
    else await tell({ type: "update", version: VERSION });
  })());
});

self.addEventListener("activate", e => {
  if (!LIVE) return;
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).catch(() => {}).then(() => self.clients.claim()));
});

self.addEventListener("message", e => {
  if (!LIVE) return;
  const d = e.data || {};
  if (d.type === "ready") e.waitUntil(precache());
  else if (d.type === "skip") self.skipWaiting();
});

let filling = null;
function precache() { return filling || (filling = fill().catch(() => {}).then(() => { filling = null; })); }
async function fill() {
  let list;
  try {
    const res = await fetch(new Request(url("precache.json"), { cache: "no-cache" }));
    if (!res.ok) return;
    list = await res.json();
  } catch (err) { return; }
  if (!list || list.version !== VERSION || !Array.isArray(list.urls)) return; // that file belongs to another build: do not mix its files into this build's cache
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map(r => r.url));
  const todo = [...SHELL, ...list.urls].map(url).filter(u => !have.has(u));
  const one = async u => {
    try {
      const res = await fetch(new Request(u, { cache: "no-cache", priority: "low" })); // no-cache: ask the server whether our copy is current, so a 10 minute old copy of another build cannot slip in
      if (res.status === 200 && res.type === "basic") {
        if (u === url("index.html") && !(await res.clone().text()).includes("?v=" + STAMP)) return false; // a deploy landing mid-fill: that page names another build's files (same rule as keep())
        await cache.put(u, res);
      }
    } catch (err) { return quota(err); }
    return false;
  };
  for (let i = 0; i < todo.length; i += BATCH) {
    if ((await Promise.all(todo.slice(i, i + BATCH).map(one))).includes(true)) return; // out of space: stop, the game works without the cache
    await new Promise(r => setTimeout(r, GAP));
  }
}

// a newer worker is waiting: this navigation is the player coming back, so let it take over now. Only called when the page just came fresh from the network:
// from the cache (offline, or after the 3 s wait) the page still carries this build's stamps, and a worker that takes over would refuse them (OWN) and delete this build's cache under it
function applyWaiting() { const w = self.registration.waiting; if (w) try { w.postMessage({ type: "skip" }); } catch (err) {} }

// stores a fresh page copy for offline use. index.html names this build's files (?v=<STAMP>), so a copy for another build (the network already serves the next deploy
// while this worker is still the old one) is served but never kept: offline it would pair a newer page with this worker's older cache
async function keep(name, key, copy) {
  try {
    if (name === "index.html" && !(await copy.clone().text()).includes("?v=" + STAMP)) return;
    await (await caches.open(CACHE)).put(key, copy);
  } catch (err) {}
}

function page(e, r, name) {
  const key = url(name);
  let saved = Promise.resolve(), fresh = false;
  const network = fetch(r).then(res => {
    if (res.ok && res.type === "basic") saved = keep(name, key, res.clone());
    return res;
  });
  e.waitUntil(network.then(() => saved, () => {})); // the answer may go out from the cache first; the fresh copy still lands
  const usable = network.then(res => (res.ok ? res : null), () => null); // an error answer (404, 5xx) or a failure is not an answer while a cached copy exists
  const late = new Promise(done => setTimeout(() => done(null), NET_WAIT));
  const answer = (async () => {
    const first = await Promise.race([usable, late]);
    if (first) { fresh = true; return first; }
    const old = await found(key);
    if (old) return old;
    const res = await network; // no copy: whatever the network says, or its failure, is the answer
    fresh = res.ok;
    return res;
  })();
  if (r.mode === "navigate") e.waitUntil(answer.then(() => { if (fresh) applyWaiting(); }, () => {}));
  return answer;
}

self.addEventListener("fetch", e => {
  if (!LIVE) return;
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || !u.pathname.startsWith(SCOPE) || r.headers.has("range")) return;
  const name = PAGES.get(u.pathname.slice(SCOPE.length));
  if (name) e.respondWith(page(e, r, name));
  else if (OWN(u)) e.respondWith(found(null, r).then(hit => hit || fetch(r)));
});
