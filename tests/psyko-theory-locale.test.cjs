const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const api=require("../js/psykoTheoryLocale.js");
const base=JSON.parse(fs.readFileSync("data/psychology/psychology_theories.json","utf8")).theories;
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
for(const code of api.codes)test("integrates every theory and source: "+code,()=>{
 const files=api.paths(code).map(read), before=JSON.stringify(base);
 const bundle=api.combine(code,base,files);
 assert.equal(bundle.byId.size,35);
 assert.equal(bundle.theories.reduce((n,t)=>n+t.reference_links.length,0),174);
 assert.equal(bundle.labels.dir,["ar","fa","ur"].includes(code)?"rtl":"ltr");
 for(const t of bundle.theories){
  const original=base.find(o=>o.id===t.id);
  assert.equal(t.title,files[0].theories.find(x=>x.id===t.id).title);
  assert.deepEqual(t.reference_links.map(r=>r.url),original.reference_links.map(r=>r.url));
  for(const field of ["founders","period","idea","method","limit","example","example_secondary","contrast"])assert.ok(t[field].trim());
 }
 assert.equal(JSON.stringify(base),before);
});
test("rejects incomplete, mismatched or unsafe language catalog selection",()=>{
 const files=api.paths("es").map(read);
 assert.throws(()=>api.combine("es",base,files.slice(1)));
 assert.throws(()=>api.combine("fr",base,files));
 files[3].theories[0].reference_links[0].url="https://example.com";
 assert.throws(()=>api.combine("es",base,files));
 assert.deepEqual(api.paths("../en"),[]);
 assert.deepEqual(api.paths("nb"),[]);
});
test("load uses only local public URLs and recovers after failure",async()=>{
 const seen=[];
 const fetcher=async url=>{seen.push(url);return {ok:true,json:async()=>read(new URL(url).pathname.replace(/^\/Psyko\//,""))};};
 await assert.rejects(api.load("es",base,async()=>({ok:false,status:404}),"https://example.test/Psyko/"));
 const result=await api.load("es",base,fetcher,"https://example.test/Psyko/");
 assert.equal(result.byId.size,35);
 assert.equal(seen.length,api.paths("es").length);
 assert.ok(seen.every(u=>u.startsWith("https://example.test/Psyko/data/psychology/locales/es/")));
 const cached=await api.load("es",base,fetcher,"https://example.test/Psyko/");
 assert.equal(cached,result);
});

const phenomena=read("data/psychology/psychology_phenomena.json").phenomena;
for(const code of api.codes)test("integrates 26 translated phenomena: "+code,()=>{
 const before=JSON.stringify(phenomena);
 const bundle=api.combinePhenomena(code,phenomena,api.phenomenonPaths(code).map(read));
 assert.equal(bundle.byId.size,26);
 for(const item of bundle.phenomena){
  const original=phenomena.find(t=>t.id===item.id);
  for(const k of ["related_tools","related_tests","related_exercises","category"])assert.deepEqual(item[k],original[k]);
  assert.ok(item.description.trim());assert.ok(item.helpful_questions.length);
 }
 assert.equal(JSON.stringify(phenomena),before);
});
test("rejects missing and modified phenomenon records",()=>{
 const files=api.phenomenonPaths("es").map(read);
 assert.throws(()=>api.combinePhenomena("es",phenomena,files.slice(1)));
 files[0].phenomena[0].related_tools=["unknown"];
 assert.throws(()=>api.combinePhenomena("es",phenomena,files));
 assert.deepEqual(api.phenomenonPaths("../es"),[]);
});
