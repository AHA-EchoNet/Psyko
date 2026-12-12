const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const read=p=>JSON.parse(fs.readFileSync("data/psychology/"+p,"utf8"));
const source=read("psykoakademiet.json").modules;
const metadata=new Set(["id","chapter","theory","phenomenon","tool","level","correct","best","editorial_state","source_urls","target_theory","source_module_id"]);
function validate(a,b,path=[]){
 if(Array.isArray(a)){
  assert.ok(Array.isArray(b),path.join("."));
  assert.equal(b.length,a.length,path.join("."));
  a.forEach((item,i)=>validate(item,b[i],[...path,i]));
 }else if(a!==null&&typeof a==="object"){
  assert.ok(b&&typeof b==="object",path.join("."));
  assert.deepEqual(Object.keys(b).sort(),Object.keys(a).sort(),path.join("."));
  for(const k of Object.keys(a))validate(a[k],b[k],[...path,k]);
 }else if(typeof a==="string"&&!path.some(k=>metadata.has(k))){
  assert.ok(typeof b==="string"&&b.trim(),path.join("."));
  assert.notEqual(b,a,"Untranslated field: "+path.join("."));
 }else assert.equal(b,a,"Metadata mismatch: "+path.join("."));
}
test("English academy modules preserve complete current source structure and assessment keys",()=>{
 const data=read("locales/en/academy-modules.json");
 const catalog=read("locales/en/academy-catalog.json");
 assert.equal(data.locale,"en");
 assert.equal(data.editorial_state,"draft_not_independently_reviewed");
 assert.ok(data.modules.length>=6&&data.modules.length<=source.length);
 assert.equal(new Set(data.modules.map(m=>m.id)).size,data.modules.length);
 for(const original of source.slice(0,6))assert.ok(data.modules.some(m=>m.id===original.id),original.id);
 for(const m of data.modules){
  const original=source.find(t=>t.id===m.id);
  assert.ok(original,m.id);
  validate(original,m,[m.id]);
  const listing=catalog.modules.find(t=>t.id===m.id);
  assert.equal(m.title,listing.title);
  assert.equal(m.goal,listing.goal);
 }
});
