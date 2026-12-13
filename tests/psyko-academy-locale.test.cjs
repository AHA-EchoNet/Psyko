const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const read=p=>JSON.parse(fs.readFileSync("data/psychology/"+p,"utf8"));
const source=read("psykoakademiet.json").modules;
const metadata=new Set(["id","chapter","theory","phenomenon","tool","level","correct","best","editorial_state","source_urls","target_theory","source_module_id","comparison_type"]);
function validateDraft(original,translated){
 const projected={...original};
 for(const key of ["transfer_questions","critical_questions","comparison_questions"]){
  if(!Array.isArray(original[key]))continue;
  if(!Object.hasOwn(translated,key)){assert.equal(key,"comparison_questions");delete projected[key];continue;}
  assert.ok(Array.isArray(translated[key]));
  assert.ok(translated[key].length>= (key==="comparison_questions"?0:1));
  assert.deepEqual(translated[key].map(q=>q.id),original[key].slice(0,translated[key].length).map(q=>q.id));
  projected[key]=original[key].slice(0,translated[key].length);
 }
 validate(projected,translated,[original.id]);
}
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
 assert.equal(data.modules.length,source.length);
 assert.equal(new Set(data.modules.map(m=>m.id)).size,data.modules.length);
 for(const original of source.slice(0,6))assert.ok(data.modules.some(m=>m.id===original.id),original.id);
 for(const m of data.modules){
  const original=source.find(t=>t.id===m.id);
  assert.ok(original,m.id);
  validateDraft(original,m);
  const listing=catalog.modules.find(t=>t.id===m.id);
  assert.equal(m.title,listing.title);
  assert.equal(m.goal,listing.goal);
 }
});

const api=require("../js/psykoTheoryLocale.js");
test("runtime integrates all English academy modules in canonical order without mutation",()=>{
 const data=read("locales/en/academy-modules.json"),before=JSON.stringify(source);
 const reversed={...data,modules:[...data.modules].reverse()};
 const bundle=api.combineAcademy("en",source,reversed);
 assert.equal(bundle.byId.size,35);
 assert.deepEqual(bundle.modules.map(m=>m.id),source.map(m=>m.id));
 assert.equal(bundle.byId.get("metode").title,"Psychology as a science");
 assert.equal(JSON.stringify(source),before);
});
test("runtime rejects incomplete, unsafe, changed and untranslated academy records",()=>{
 const data=read("locales/en/academy-modules.json");
 assert.throws(()=>api.combineAcademy("en",source,{...data,modules:data.modules.slice(1)}));
 assert.throws(()=>api.combineAcademy("fr",source,data));
 assert.throws(()=>api.combineAcademy("en",source,{...data,editorial_state:"approved"}));
 const clone=()=>JSON.parse(JSON.stringify(data));
 let x=clone();x.modules[0].questions[0].correct=(x.modules[0].questions[0].correct+1)%3;
 assert.throws(()=>api.combineAcademy("en",source,x));
 x=clone();x.modules[0].lesson.source_urls[0]="https://example.test/";
 assert.throws(()=>api.combineAcademy("en",source,x));
 x=clone();x.modules[0].title=source.find(m=>m.id===x.modules[0].id).title;
 assert.throws(()=>api.combineAcademy("en",source,x));
 x=clone();x.modules[0].goal="";
 assert.throws(()=>api.combineAcademy("en",source,x));
 x=clone();x.modules[1]=x.modules[0];
 assert.throws(()=>api.combineAcademy("en",source,x));
 assert.deepEqual(api.academyPaths("../en"),[]);
 assert.deepEqual(api.academyPaths("nb"),[]);
});
test("academy locale loading is local, cached, and retryable",async()=>{
 const data=read("locales/en/academy-modules.json"),seen=[];
 const root="https://example.test/Psyko/";
 await assert.rejects(api.loadAcademy("en",source,async()=>({ok:false,status:404}),root));
 const fetcher=async url=>{seen.push(url);return {ok:true,json:async()=>data};};
 const first=await api.loadAcademy("en",source,fetcher,root);
 const second=await api.loadAcademy("en",source,fetcher,root);
 assert.equal(first,second);
 assert.equal(first.byId.size,35);
 assert.deepEqual(seen,[root+"data/psychology/locales/en/academy-modules.json"]);
 assert.equal(await api.loadAcademy("sw",source,fetcher,root),null);
 assert.equal(seen.length,1);
});

test("English program preserves all six chapters, 35 modules and canonical exam answer indices",()=>{
 const original=read("psykoakademiet.json"),file=read("locales/en/academy-program.json");
 const before=JSON.stringify(original);
 const bundle=api.combineAcademyProgram("en",original.study_program,original.chapter_exams,file);
 assert.equal(bundle.program.chapters.length,6);
 assert.equal(bundle.exams.length,6);
 assert.equal(bundle.exams.reduce((n,e)=>n+e.questions.length,0),35);
 assert.deepEqual(bundle.program.chapters.flatMap(c=>c.module_ids),original.study_program.chapters.flatMap(c=>c.module_ids));
 for(const [i,e] of bundle.exams.entries()){
  assert.equal(e.id,original.chapter_exams[i].id);
  assert.deepEqual(e.questions.map(q=>[q.correct,q.module_id]),original.chapter_exams[i].questions.map(q=>[q.correct,q.module_id]));
 }
 assert.equal(JSON.stringify(original),before);
});
test("Reject modified program routes, exam answers, review links and incomplete translations",()=>{
 const original=read("psykoakademiet.json"),file=read("locales/en/academy-program.json");
 const validate=x=>api.combineAcademyProgram("en",original.study_program,original.chapter_exams,x);
 const clone=()=>JSON.parse(JSON.stringify(file));
 for(const mutate of [
  x=>x.study_program.chapters[0].module_ids.reverse(),
  x=>x.study_program.chapters[0].reflection_choice.correct=2,
  x=>x.chapter_exams[0].questions[0].correct=2,
  x=>x.chapter_exams[0].questions[0].module_id="other",
  x=>x.chapter_exams.pop(),
  x=>x.study_program.chapters[0].introduction="",
  x=>x.chapter_exams[0].questions[0].prompt=original.chapter_exams[0].questions[0].prompt
 ]){const x=clone();mutate(x);assert.throws(()=>validate(x));}
 assert.throws(()=>api.combineAcademyProgram("fr",original.study_program,original.chapter_exams,file));
});
test("English program loading uses local public data, retries and caches",async()=>{
 const original=read("psykoakademiet.json"),file=read("locales/en/academy-program.json"),seen=[];
 const {study_program:p,chapter_exams:e}=original,root="https://example.test/Psyko/";
 await assert.rejects(api.loadAcademyProgram("en",p,e,async()=>({ok:false,status:404}),root));
 const fetcher=async url=>{seen.push(url);return {ok:true,json:async()=>file};};
 const a=await api.loadAcademyProgram("en",p,e,fetcher,root);
 const b=await api.loadAcademyProgram("en",p,e,fetcher,root);
 assert.equal(a,b);assert.equal(a.exams.length,6);
 assert.deepEqual(seen,[root+"data/psychology/locales/en/academy-program.json"]);
 assert.equal(await api.loadAcademyProgram("fr",p,e,fetcher,root),null);
 assert.equal(seen.length,1);
});

test("English advanced studies preserve all research tasks, assessment keys and module links",()=>{
 const original=read("psykoakademiet.json").advanced_studies,file=read("locales/en/academy-advanced.json");
 const before=JSON.stringify(original),bundle=api.combineAcademyAdvanced("en",original,file);
 assert.equal(bundle.byId.size,12);
 assert.equal(bundle.projects.reduce((n,p)=>n+p.tasks.length,0),36);
 assert.equal(bundle.projects.reduce((n,p)=>n+p.module_ids.length,0),44);
 for(const [i,p] of bundle.projects.entries()){
  assert.equal(p.id,original[i].id);
  assert.deepEqual(p.module_ids,original[i].module_ids);
  assert.deepEqual(p.tasks.map(t=>t.correct),original[i].tasks.map(t=>t.correct));
 }
 assert.equal(JSON.stringify(original),before);
});
test("Advanced loader rejects missing studies, changed keys, links and incomplete translations",()=>{
 const original=read("psykoakademiet.json").advanced_studies,file=read("locales/en/academy-advanced.json");
 const validate=x=>api.combineAcademyAdvanced("en",original,x);
 for(const mutate of [
  x=>x.advanced_studies.pop(),
  x=>x.advanced_studies[0].tasks[0].correct=2,
  x=>x.advanced_studies[0].module_ids[0]="other",
  x=>x.advanced_studies[0].tasks[0].criterion="",
  x=>x.advanced_studies[0].model=original[0].model,
  x=>x.editorial_state="approved"
 ]){const x=JSON.parse(JSON.stringify(file));mutate(x);assert.throws(()=>validate(x));}
 assert.throws(()=>api.combineAcademyAdvanced("fr",original,file));
});
test("Advanced study loading is local, retryable and cached",async()=>{
 const original=read("psykoakademiet.json").advanced_studies,file=read("locales/en/academy-advanced.json"),seen=[],root="https://example.test/Psyko/";
 await assert.rejects(api.loadAcademyAdvanced("en",original,async()=>({ok:false,status:404}),root));
 const fetcher=async url=>{seen.push(url);return {ok:true,json:async()=>file};};
 const first=await api.loadAcademyAdvanced("en",original,fetcher,root);
 assert.equal(first,await api.loadAcademyAdvanced("en",original,fetcher,root));
 assert.equal(first.byId.size,12);
 assert.deepEqual(seen,[root+"data/psychology/locales/en/academy-advanced.json"]);
 assert.equal(await api.loadAcademyAdvanced("fr",original,fetcher,root),null);
 assert.equal(seen.length,1);
});

test("French academy draft preserves all catalog identities and complete translated module structures",()=>{
 const data=read("locales/fr/academy-modules.json"),catalog=read("locales/fr/academy-catalog.json");
 assert.equal(data.locale,"fr");
 assert.equal(data.editorial_state,"draft_not_independently_reviewed");
 assert.equal(catalog.locale,"fr");
 assert.deepEqual(catalog.modules.map(m=>m.id),source.map(m=>m.id));
 assert.equal(data.modules.length,source.length);
 assert.equal(new Set(data.modules.map(m=>m.id)).size,data.modules.length);
 for(const original of source.slice(0,6))assert.ok(data.modules.some(m=>m.id===original.id),original.id);
 for(const original of source){
  const listing=catalog.modules.find(m=>m.id===original.id);
  for(const key of ["title","goal"]){assert.ok(typeof listing[key]==="string"&&listing[key].trim());assert.notEqual(listing[key],original[key]);}
 }
 for(const m of data.modules){
  const original=source.find(x=>x.id===m.id);
  assert.ok(original,m.id);validateDraft(original,m);
  const listing=catalog.modules.find(x=>x.id===m.id);
  assert.equal(m.title,listing.title);assert.equal(m.goal,listing.goal);
 }
});

test("French academy runtime loads all 35 modules with independent cache and canonical answers",async()=>{
 const data=read("locales/fr/academy-modules.json"),seen=[],root="https://example.test/Psyko/";
 const fetcher=async url=>{seen.push(url);return {ok:true,json:async()=>data};};
 const first=await api.loadAcademy("fr",source,fetcher,root);
 assert.equal(first.code,"fr");assert.equal(first.byId.size,35);
 assert.deepEqual(first.modules.map(m=>m.id),source.map(m=>m.id));
 assert.equal(await api.loadAcademy("fr",source,fetcher,root),first);
 assert.deepEqual(seen,[root+"data/psychology/locales/fr/academy-modules.json"]);
 assert.throws(()=>api.combineAcademy("fr",source,{...data,modules:data.modules.slice(1)}));
});

test("Portuguese academy draft preserves the catalog, canonical assessment keys and translated module structures",()=>{
 const data=read("locales/pt/academy-modules.json"),catalog=read("locales/pt/academy-catalog.json");
 assert.equal(data.locale,"pt");assert.equal(data.editorial_state,"draft_not_independently_reviewed");
 assert.equal(catalog.locale,"pt");assert.equal(catalog.editorial_state,"draft_not_independently_reviewed");
 assert.deepEqual(catalog.modules.map(m=>m.id),source.map(m=>m.id));
 assert.ok(data.modules.length>=6&&data.modules.length<=source.length);
 assert.equal(new Set(data.modules.map(m=>m.id)).size,data.modules.length);
 for(const original of source){const listing=catalog.modules.find(m=>m.id===original.id);for(const k of ["title","goal"]){assert.ok(typeof listing[k]==="string"&&listing[k].trim());assert.notEqual(listing[k],original[k]);}}
 for(const original of source.slice(0,6))assert.ok(data.modules.some(m=>m.id===original.id),original.id);
 for(const m of data.modules){const original=source.find(x=>x.id===m.id);assert.ok(original,m.id);validateDraft(original,m);const listing=catalog.modules.find(x=>x.id===m.id);assert.equal(m.title,listing.title);assert.equal(m.goal,listing.goal);}
});

test("Portuguese academy loads complete modules without changing canonical answers or English and French caches",async()=>{
 const root="https://example.test/Psyko/",seen=[];
 const fetcher=async url=>{seen.push(url);const code=new URL(url).pathname.split("/").at(-2);return {ok:true,json:async()=>read("locales/"+code+"/academy-modules.json")};};
 const base=JSON.parse(JSON.stringify(source)),before=JSON.stringify(base);
 const [pt,fr,en]=await Promise.all(["pt","fr","en"].map(code=>api.loadAcademy(code,base,fetcher,root)));
 assert.equal(pt.code,"pt");assert.equal(pt.byId.size,35);
 assert.equal(pt.byId.get("metode").title,"A psicologia como ciência");
 assert.deepEqual(pt.modules.map(m=>m.id),base.map(m=>m.id));
 assert.equal(await api.loadAcademy("pt",base,fetcher,root),pt);
 assert.equal(await api.loadAcademy("fr",base,fetcher,root),fr);
 assert.equal(await api.loadAcademy("en",base,fetcher,root),en);
 assert.equal(seen.length,3);assert.equal(JSON.stringify(base),before);
 assert.throws(()=>api.combineAcademy("pt",base,{...read("locales/pt/academy-modules.json"),modules:pt.modules.slice(1)}));
});

test("Spanish academy draft preserves all canonical content and catalog",()=>{
 const data=read("locales/es/academy-modules.json"),catalog=read("locales/es/academy-catalog.json");
 assert.equal(data.locale,"es");assert.equal(data.editorial_state,"draft_not_independently_reviewed");assert.equal(catalog.locale,"es");assert.equal(catalog.editorial_state,"draft_not_independently_reviewed");
 assert.deepEqual(catalog.modules.map(m=>m.id),source.map(m=>m.id));
 assert.ok(data.modules.length>=6&&data.modules.length<=source.length);assert.equal(new Set(data.modules.map(m=>m.id)).size,data.modules.length);
 for(const original of source){const listing=catalog.modules.find(m=>m.id===original.id);for(const k of ["title","goal"]){assert.ok(typeof listing[k]==="string"&&listing[k].trim());assert.notEqual(listing[k],original[k]);}}
 for(const original of source.slice(0,6))assert.ok(data.modules.some(m=>m.id===original.id));
 for(const m of data.modules){const original=source.find(x=>x.id===m.id);assert.ok(original,m.id);validateDraft(original,m);const listing=catalog.modules.find(x=>x.id===m.id);assert.equal(m.title,listing.title);assert.equal(m.goal,listing.goal);}
 assert.equal(data.modules.length,source.length);
 assert.deepEqual(api.academyPaths("es"),["data/psychology/locales/es/academy-modules.json"]);
 assert.equal(api.combineAcademy("es",source,data).byId.size,35);
});

test("Spanish academy runtime is complete, retryable, isolated and preserves assessment keys",async()=>{
 const base=JSON.parse(JSON.stringify(source)),before=JSON.stringify(base),data=read("locales/es/academy-modules.json"),root="https://example.test/Psyko/",seen=[];
 await assert.rejects(api.loadAcademy("es",base,async()=>({ok:false,status:404}),root));
 const fetcher=async url=>{seen.push(url);return {ok:true,json:async()=>read("locales/"+new URL(url).pathname.split("/").at(-2)+"/academy-modules.json")};};
 const [es,pt,fr,en]=await Promise.all(["es","pt","fr","en"].map(code=>api.loadAcademy(code,base,fetcher,root)));
 assert.equal(es.byId.size,35);assert.deepEqual(es.modules.map(m=>m.id),base.map(m=>m.id));
 assert.equal(es.byId.get("metode").title,"La psicología como ciencia");
 for(const bundle of [es,pt,fr,en])assert.equal(await api.loadAcademy(bundle.code,base,fetcher,root),bundle);
 assert.equal(seen.length,4);assert.equal(JSON.stringify(base),before);
 assert.throws(()=>api.combineAcademy("es",base,{...data,modules:data.modules.slice(1)}));
 const changed=JSON.parse(JSON.stringify(data));changed.modules[0].questions[0].correct=2;
 assert.throws(()=>api.combineAcademy("es",base,changed));
 assert.equal(await api.loadAcademyProgram("es",null,null,fetcher,root),null);
 assert.equal(await api.loadAcademyAdvanced("es",null,fetcher,root),null);
});

test("all four Academy previews expose the precise untranslated assessment gap without dropping the Norwegian source",()=>{
 const before=JSON.stringify(source);
 assert.equal(source.reduce((n,m)=>n+m.transfer_questions.length+m.critical_questions.length+m.comparison_questions.length,0),280);
 for(const code of ["en","fr","pt","es"]){
  const data=read("locales/"+code+"/academy-modules.json"),bundle=api.combineAcademy(code,source,data);
  assert.equal(bundle.modules.length,35);
  const missing=bundle.coverage.missingQuestions;
  const expected=source.flatMap(m=>["transfer_questions","critical_questions","comparison_questions"].flatMap(bank=>m[bank].slice((data.modules.find(t=>t.id===m.id)[bank]||[]).length).map(q=>({module_id:m.id,bank,id:q.id}))));
  assert.deepEqual(missing,expected);
  assert.equal(bundle.coverage.complete,expected.length===0);
  assert.equal(new Set(missing.map(q=>q.id)).size,missing.length);
  const clone=()=>JSON.parse(JSON.stringify(data));
  let invalid=clone();delete invalid.modules[0].transfer_questions;assert.throws(()=>api.combineAcademy(code,source,invalid));
  invalid=clone();invalid.modules[0].critical_questions[0].id="wrong";assert.throws(()=>api.combineAcademy(code,source,invalid));
  invalid=clone();delete invalid.modules[0].lesson;assert.throws(()=>api.combineAcademy(code,source,invalid));
 }
 assert.equal(JSON.stringify(source),before);
});
