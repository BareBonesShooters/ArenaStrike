"use strict";
// tools/lib/pagesserver.mjs: the local stand-in for GitHub Pages used by the load probe.
// It must behave like the real host in the ways that change load numbers: gzip for text, a 10 minute cache lifetime,
// and nothing served outside the /ArenaStrike/ path.
const test=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),path=require("node:path"),{pathToFileURL}=require("node:url");
const ROOT=path.join(__dirname,"..");
const mod=()=>import(pathToFileURL(path.join(ROOT,"tools","lib","pagesserver.mjs")).href);
// plain http.get so nothing decompresses or follows redirects behind the test's back
const get=(url,headers={})=>new Promise((res,rej)=>{http.get(url,{headers},r=>{const parts=[];r.on("data",c=>parts.push(c));r.on("end",()=>res({status:r.statusCode,headers:r.headers,body:Buffer.concat(parts)}))}).on("error",rej)});

test("serves text files gzipped with a 10 minute cache lifetime",async()=>{
const {startPagesServer}=await mod();const s=await startPagesServer({dir:ROOT});
try{
const r=await get(s.url+"ArenaStrike/js/01-core.js",{"accept-encoding":"gzip"});
assert.equal(r.status,200);
assert.equal(r.headers["content-encoding"],"gzip");
assert.equal(r.headers["cache-control"],"max-age=600");
assert.match(r.headers["content-type"],/javascript/);
const raw=require("node:fs").readFileSync(path.join(ROOT,"js","01-core.js"));
assert.ok(r.body.length<raw.length,"the body on the wire is smaller than the file");
assert.deepEqual(require("node:zlib").gunzipSync(r.body),raw,"it unzips to the exact file");
}finally{await s.close()}});

test("does not gzip for a client that did not ask, or for binary files",async()=>{
const {startPagesServer}=await mod();const s=await startPagesServer({dir:ROOT});
try{
const plain=await get(s.url+"ArenaStrike/js/01-core.js");
assert.equal(plain.status,200);
assert.equal(plain.headers["content-encoding"],undefined);
const png=await get(s.url+"ArenaStrike/icons/favicon-32.png",{"accept-encoding":"gzip"});
assert.equal(png.status,200);
assert.equal(png.headers["content-encoding"],undefined);
assert.equal(png.headers["cache-control"],"max-age=600");
}finally{await s.close()}});

test("serves the game page under /ArenaStrike/ and 404s everything outside it",async()=>{
const {startPagesServer}=await mod();const s=await startPagesServer({dir:ROOT});
try{
assert.equal((await get(s.url+"ArenaStrike/index.html")).status,200);
assert.equal((await get(s.url+"ArenaStrike/")).status,200,"the folder URL serves index.html");
assert.equal((await get(s.url+"index.html")).status,404);
assert.equal((await get(s.url+"other/")).status,404);
assert.equal((await get(s.url+"ArenaStrike/nope.js")).status,404);
assert.equal((await get(s.url+"ArenaStrike/../package.json")).status,404,"no walking out of the folder");
assert.equal((await get(s.url+"ArenaStrike/%2e%2e/package.json")).status,404,"no walking out of the folder by escaped dots either");
}finally{await s.close()}});

test("a custom base path moves the whole site",async()=>{
const {startPagesServer}=await mod();const s=await startPagesServer({dir:ROOT,base:"/Other/"});
try{
assert.equal((await get(s.url+"Other/index.html")).status,200);
assert.equal((await get(s.url+"ArenaStrike/index.html")).status,404);
}finally{await s.close()}});

test("hits lists what reached the server, setDir swaps the site for another build, and setDrop cuts chosen requests off",async()=>{
const fs=require("node:fs"),os=require("node:os");
const a=fs.mkdtempSync(path.join(os.tmpdir(),"pages-a-")),b=fs.mkdtempSync(path.join(os.tmpdir(),"pages-b-"));
fs.writeFileSync(path.join(a,"index.html"),"build A");fs.writeFileSync(path.join(b,"index.html"),"build B");
const {startPagesServer}=await mod();const s=await startPagesServer({dir:a});
try{
assert.equal((await get(s.url+"ArenaStrike/index.html")).body.toString(),"build A");
await get(s.url+"ArenaStrike/missing.js");await get(s.url+"elsewhere/x.js");
assert.deepEqual([...s.hits],["index.html","missing.js"],"requests outside the base are not site hits");
s.resetHits();assert.deepEqual([...s.hits],[]);
s.setDir(b);
assert.equal((await get(s.url+"ArenaStrike/index.html")).body.toString(),"build B");
s.setDrop(p=>p==="index.html");
await assert.rejects(get(s.url+"ArenaStrike/index.html"),/socket hang up|ECONNRESET|aborted/);
s.setDrop(null);
assert.equal((await get(s.url+"ArenaStrike/index.html")).status,200);
}finally{await s.close();fs.rmSync(a,{recursive:true,force:true});fs.rmSync(b,{recursive:true,force:true})}});
