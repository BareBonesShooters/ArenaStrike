// A local stand-in for the real host (GitHub Pages), used by the load probe so its numbers mean something.
// The plain server in browser.mjs sends no-store and nothing compressed, which flatters every load. This one copies what changes load cost:
//   - text files (html, js, mjs, css, json, svg) are gzipped when the browser accepts it, so bytes on the wire are the compressed size
//   - every response carries cache-control: max-age=600, plus an ETag so a stale copy revalidates with a 304 like the real host
//   - the site lives under `base` (the repo is published at /ArenaStrike/); anything outside it, including the root, is a 404
// startPagesServer({ dir, base = "/ArenaStrike/" }) -> { url, gameUrl, base, hits, resetHits(), setDir(dir), setDrop(fn), close() }
//   url      http://127.0.0.1:PORT/                (the host's root, with the trailing slash)
//   gameUrl  http://127.0.0.1:PORT/ArenaStrike/    (url + base without its leading slash; open index.html under it)
//   hits     every request that reached the server since the last resetHits(), as site paths ("js/01-core.js", "" for the folder URL): what really crossed the network,
//            whether a page asked for it or a service worker did, and including the revalidations that came back 304
//   setDir   serve another folder from now on (a deploy: build A is live, then build B)
//   setDrop  setDrop(path => boolean): a request whose site path makes the function return true is cut off without an answer (a network failure); setDrop(null) turns it off
//   close()  stops the server and drops open connections; returns a promise
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".mjs": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon", ".gif": "image/gif", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
};
const GZIPPED = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg"]);

export function startPagesServer({ dir, base = "/ArenaStrike/" } = {}) {
  if (!dir) throw new Error("startPagesServer: dir is required");
  let root = path.resolve(dir), drop = null;
  const hits = [];
  if (!base.startsWith("/")) base = "/" + base;
  if (!base.endsWith("/")) base += "/";
  const zipped = new Map(); // gzip once per file version, so repeated probe runs do not pay for compression and skew the timings

  const reply = (rsp, code, headers, body, head) => {
    rsp.writeHead(code, headers);
    rsp.end(head ? undefined : body);
  };
  const notFound = (rsp, head) => reply(rsp, 404, { "content-type": "text/html; charset=utf-8", "content-length": 9 }, "Not Found", head);

  const srv = http.createServer((req, rsp) => {
    const head = req.method === "HEAD";
    if (req.method !== "GET" && !head) return reply(rsp, 405, { allow: "GET, HEAD" }, "", head);
    let p;
    try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch (e) { return notFound(rsp, head); }
    if (p.startsWith(base)) { const site = p.slice(base.length); hits.push(site); if (drop && drop(site)) return req.socket.destroy(); }
    if (p + "/" === base) return reply(rsp, 301, { location: base }, "", head); // /ArenaStrike -> /ArenaStrike/, as the real host does
    if (!p.startsWith(base)) return notFound(rsp, head);
    let f = path.resolve(root, p.slice(base.length));
    if (f !== root && !f.startsWith(root + path.sep)) return notFound(rsp, head);
    let st;
    try { st = fs.statSync(f); } catch (e) { return notFound(rsp, head); }
    if (st.isDirectory()) {
      if (!p.endsWith("/")) return reply(rsp, 301, { location: p + "/" }, "", head);
      f = path.join(f, "index.html");
      try { st = fs.statSync(f); } catch (e) { return notFound(rsp, head); }
    }
    const ext = path.extname(f).toLowerCase();
    const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const h = { "cache-control": "max-age=600", etag, "last-modified": st.mtime.toUTCString(), "access-control-allow-origin": "*", "content-type": TYPES[ext] || "application/octet-stream" };
    if (GZIPPED.has(ext)) h.vary = "Accept-Encoding";
    if (req.headers["if-none-match"] === etag) return reply(rsp, 304, h, "", head);
    let body = fs.readFileSync(f);
    if (GZIPPED.has(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      const key = etag + f;
      let z = zipped.get(key);
      if (!z) zipped.set(key, z = zlib.gzipSync(body));
      body = z; h["content-encoding"] = "gzip";
    }
    h["content-length"] = body.length;
    reply(rsp, 200, h, body, head);
  });

  return new Promise((res, rej) => {
    srv.once("error", rej);
    srv.listen(0, "127.0.0.1", () => {
      const url = `http://127.0.0.1:${srv.address().port}/`;
      res({ url, gameUrl: url + base.slice(1), base, hits, resetHits: () => { hits.length = 0; }, setDir: d => { root = path.resolve(d); }, setDrop: fn => { drop = fn; }, close: () => new Promise(done => { srv.close(() => done()); srv.closeAllConnections(); }) });
    });
  });
}
