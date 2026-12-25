const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const context = {crypto:webcrypto, TextEncoder, TextDecoder, btoa, atob};
context.window=context;
vm.runInNewContext(fs.readFileSync('js/psychologyPrivateBackup.js','utf8'),context);
const api=context.HGPsychologyPrivateBackup;
const NOTE='hg_psychology_workbench_v1', MAP='hg_psychology_inner_map_v1';
const password='synthetic-test-password';
function storage(init={}) {const m=new Map(Object.entries(init));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
test('encrypted transfer preserves notes, links, positions and groups',async()=>{
 const notes=[{id:'one',situation:'Synthetic note one',follow_ups:[{id:'follow',tried:'Synthetic follow-up'}]},{id:'two',situation:'Synthetic note two'}];
 const map={version:4,selected_ids:['one','two'],links:[{from:'one',to:'two',kind:'similar'}],layout:{one:{x:.4,y:.5}},groups:[{id:'group-1',label:'Synthetic group'}],assignments:{one:'group-1'}};
 const source=storage({[NOTE]:JSON.stringify(notes),[MAP]:JSON.stringify(map)});
 const exported=await api.exportEncrypted(source,password);
 assert.equal(exported.count,2);assert.ok(!exported.text.includes(notes[0].situation));
 const dest=storage();
 await assert.rejects(api.restoreEncrypted(dest,exported.text,'wrong-password-123'),e=>e.code==='cannot_decrypt');
 assert.equal(dest.getItem(NOTE),null);assert.equal(dest.getItem(MAP),null);
 await api.restoreEncrypted(dest,exported.text,password);
 assert.deepEqual(JSON.parse(dest.getItem(NOTE)),notes);assert.deepEqual(JSON.parse(dest.getItem(MAP)),map);
 await assert.rejects(api.restoreEncrypted(dest,exported.text,password),e=>e.code==='archive_not_empty');
 assert.deepEqual(JSON.parse(source.getItem(NOTE)),notes);
});
test('standalone Fagverk links point back to History Go',()=>{
 const source=fs.readFileSync('js/psychologyRoom.js','utf8');
 assert.ok(source.includes('https://paradispartiet.github.io/History-Go/fagverk.html?subject=psykologi'));
 assert.ok(!source.includes('href="fagverk.html?'));
});
test('all seven local data sources are valid JSON',()=>{
 for(const name of ['psychology_tests','psychology_exercises','module_text_config','psychology_phenomena','cbt_tools','psychology_paths','psychology_theories']){
 const data=JSON.parse(fs.readFileSync('data/psychology/'+name+'.json','utf8'));assert.ok(data&&typeof data==='object');
 }
});

const keys=Array.from(api.fullKeys);
const fixtures=[
 {insight_points:4,completed_sessions:1,last_session_at:'2026-12-08',screening:{synthetic:25},psychology_competence:0},
 [{id:'session-1',type:'screening',title:'Synthetic',source_id:'test',reflection:'',answers:{q1:2},dimensions:{synthetic:25},top_score:25}],
 [{id:'insight-1',type:'journal',title:'Synthetic',reflection:'Private synthetic journal text'}],
 {path:{path_id:'path',current_day:2,completed_days:[1],started_at:'2026-12-08',workbench_entry_id:'note'}},
 {path:{1:{reflection:'Synthetic path reflection',updated_at:'2026-12-08'}}},
 [{id:'note',situation:'Synthetic situation'}],
 {version:4,selected_ids:['note'],links:[],layout:{note:{x:.4,y:.5}},groups:[],assignments:{}}
];
const raw=Object.fromEntries(keys.map((key,i)=>[key,JSON.stringify(fixtures[i])]));
test('full archive transfers all seven stores, excluding unrelated data and without modifying source',async()=>{
 const source=storage({...raw,unrelated:'unrelated private data'});
 const file=await api.exportFullEncrypted(source,password);
 assert.equal(file.count,7);
 assert.equal(JSON.parse(file.text).format,api.fullFormat);
 assert.ok(!file.text.includes('Private synthetic journal text'));
 const dest=storage({unrelated:'keep me'});
 await assert.rejects(api.restoreFullEncrypted(dest,file.text,'wrong-password-123'),e=>e.code==='cannot_decrypt');
 assert.ok(keys.every(k=>dest.getItem(k)===null));
 await assert.rejects(api.decryptBackup(file.text,password),e=>e.code==='invalid_file');
 await api.restoreFullEncrypted(dest,file.text,password);
 for(const key of keys){assert.deepEqual(JSON.parse(dest.getItem(key)),JSON.parse(raw[key]));assert.equal(source.getItem(key),raw[key]);}
 assert.equal(dest.getItem('unrelated'),'keep me');
 await assert.rejects(api.restoreFullEncrypted(dest,file.text,password),e=>e.code==='archive_not_empty');
});
test('full archive rejects malformed data, nonempty target and rolls back simulated quota failure',async()=>{
 await assert.rejects(api.exportFullEncrypted(storage({...raw,[keys[1]]:'[null]'}),password),e=>e.code==='invalid_backup');
 const file=await api.exportFullEncrypted(storage(raw),password);
 const occupied=storage({[keys[4]]:'{}'});
 await assert.rejects(api.restoreFullEncrypted(occupied,file.text,password),e=>e.code==='archive_not_empty');
 assert.equal(occupied.getItem(keys[4]),'{}');
 const dest=storage({unrelated:'preserved'});
 const set=dest.setItem;
 dest.setItem=(k,v)=>{if(k===keys[3])throw Error('synthetic quota');set(k,v);};
 await assert.rejects(api.restoreFullEncrypted(dest,file.text,password),e=>e.code==='storage_failed');
 assert.ok(keys.every(k=>dest.getItem(k)===null));assert.equal(dest.getItem('unrelated'),'preserved');
});
test('legacy backup remains separate and absent stores remain absent',async()=>{
 const source=storage({[keys[5]]:raw[keys[5]]});
 const old=await api.exportEncrypted(source,password);
 await assert.rejects(api.decryptFullArchive(old.text,password),e=>e.code==='invalid_file');
 const full=await api.exportFullEncrypted(source,password);
 const dest=storage();await api.restoreFullEncrypted(dest,full.text,password);
 assert.equal(dest.getItem(keys[5]),raw[keys[5]]);
 assert.ok(keys.filter(k=>k!==keys[5]).every(k=>dest.getItem(k)===null));
});

test('full export rejects corrupt null or malformed stored JSON',async()=>{
 for(const key of keys) {
   const source=storage({...raw,[key]:'null'});
   await assert.rejects(api.exportFullEncrypted(source,password),e=>e.code==='invalid_stored_data');
   assert.equal(source.getItem(key),'null');
 }
 await assert.rejects(api.exportFullEncrypted(storage({[keys[0]]:'{'}),password),e=>e.code==='invalid_stored_data');
});
test('tampered ciphertext is rejected without writing any local data',async()=>{
 const file=await api.exportFullEncrypted(storage(raw),password);
 const envelope=JSON.parse(file.text);
 const bytes=Buffer.from(envelope.data,'base64');
 bytes[0]^=1;
 envelope.data=bytes.toString('base64');
 const dest=storage({unrelated:'keep'});
 await assert.rejects(api.restoreFullEncrypted(dest,JSON.stringify(envelope),password),e=>e.code==='cannot_decrypt');
 assert.ok(keys.every(k=>dest.getItem(k)===null));
 assert.equal(dest.getItem('unrelated'),'keep');
});
test('restore rechecks destination after asynchronous decryption',async()=>{
 const file=await api.exportFullEncrypted(storage(raw),password);
 const dest=storage();
 const pending=api.restoreFullEncrypted(dest,file.text,password);
 dest.setItem(keys[0],'{"insight_points":99}');
 await assert.rejects(pending,e=>e.code==='archive_not_empty');
 assert.equal(dest.getItem(keys[0]),'{"insight_points":99}');
 assert.ok(keys.slice(1).every(k=>dest.getItem(k)===null));
});

test('academy modules have valid existing chapter and resource references',()=>{
 const read=name=>JSON.parse(fs.readFileSync('data/psychology/'+name+'.json','utf8'));
 const academy=read('psykoakademiet'),theories=read('psychology_theories'),phenomena=read('psychology_phenomena'),tools=read('cbt_tools');
 assert.equal(academy.modules.length,35);
 const expanded=academy.modules.filter(m=>m.lesson);
 assert.deepEqual(expanded.map(m=>m.id).sort(),["metode","kognisjon","laring","sosial","krise","helse","fordypning_atferd","fordypning_arbeidsminne","fordypning_motivasjon","fordypning_grupper","fordypning_sorg","fordypning_allianse","fordypning_klassifikasjon","fordypning_psykoanalyse","fordypning_trekk","fordypning_persepsjon","fordypning_tilknytning","fordypning_ensomhet","fordypning_krisetrygghet","fordypning_medvirkning","fordypning_bevissthet","fordypning_kognisjon","fordypning_humanisme","fordypning_emosjoner","fordypning_attribusjon","fordypning_stress","fordypning_sosial_laring","fordypning_identitet","fordypning_stigma","fordypning_kollektiv_krise","fordypning_tvangskontroll","fordypning_kognitiv_terapi","fordypning_institusjoner","fordypning_omsorg","fordypning_kriseintervensjon"].sort());
 for(const m of expanded){
  const theory=theories.theories.find(t=>t.id===m.theory);
  assert.equal(m.lesson.editorial_state,'draft_not_independently_reviewed');
  assert.equal(m.lesson.sections.length,3);
  assert.equal(new Set(m.lesson.sections.map(s=>s.title)).size,3);
  for(const s of m.lesson.sections){assert.ok(s.title.trim());assert.equal(s.paragraphs.length,2);assert.ok(s.paragraphs.every(p=>p.trim().length>80));}
  assert.ok(m.lesson.source_urls.length>=1);
  assert.equal(new Set(m.lesson.source_urls).size,m.lesson.source_urls.length);
  assert.ok(m.lesson.source_urls.every(url=>theory.reference_links.some(r=>r.url===url)));
 }
 const compared=academy.modules.filter(m=>m.comparison);
 assert.deepEqual(compared.map(m=>m.id).sort(),["metode","kognisjon","laring","sosial","krise","helse","fordypning_atferd","fordypning_arbeidsminne","fordypning_motivasjon","fordypning_grupper","fordypning_sorg","fordypning_allianse","fordypning_klassifikasjon","fordypning_psykoanalyse","fordypning_trekk","fordypning_persepsjon","fordypning_tilknytning","fordypning_ensomhet","fordypning_krisetrygghet","fordypning_medvirkning","fordypning_bevissthet","fordypning_kognisjon","fordypning_humanisme","fordypning_emosjoner","fordypning_attribusjon","fordypning_stress","fordypning_sosial_laring","fordypning_identitet","fordypning_stigma","fordypning_kollektiv_krise","fordypning_tvangskontroll","fordypning_kognitiv_terapi","fordypning_institusjoner","fordypning_omsorg","fordypning_kriseintervensjon"].sort());
 assert.equal(new Set(compared.map(m=>m.chapter)).size,theories.chapters.length);
 for(const m of compared){
  const c=m.comparison, theory=theories.theories.find(t=>t.id===m.theory);
  assert.equal(c.editorial_state,'draft_not_independently_reviewed');
  assert.equal(c.target_theory,theory.compare_with);
  assert.notEqual(c.target_theory,m.theory);
  assert.ok(academy.modules.some(n=>n.theory===c.target_theory&&n.lesson));
  for(const key of ['shared','difference','synthesis','question','model_answer'])assert.ok(typeof c[key]==='string'&&c[key].trim().length>60);
 }
 const practiced=academy.modules.filter(m=>m.practice);
 assert.equal(practiced.length,35);
 assert.equal(new Set(practiced.map(m=>m.practice.title)).size,35);
 assert.equal(practiced.reduce((n,m)=>n+m.practice.stages.length,0),70);
 assert.equal(practiced.flatMap(m=>m.practice.stages).reduce((n,s)=>n+s.options.length,0),210);
 const allFeedback=practiced.flatMap(m=>m.practice.stages.flatMap(s=>s.options.map(o=>o.feedback)));
 assert.equal(new Set(allFeedback).size,210);
 for(const m of practiced){
  const p=m.practice;
  assert.equal(p.editorial_state,'draft_not_independently_reviewed');
  assert.ok(p.title.trim());
  assert.equal(p.stages.length,2);
  assert.notEqual(p.stages[0].evidence,p.stages[1].evidence);
  for(const s of p.stages){
   assert.ok(s.evidence.trim().length>30&&s.prompt.trim().length>10);
   assert.equal(s.options.length,3);
   assert.ok(Number.isInteger(s.best)&&s.best>=0&&s.best<3);
   assert.equal(new Set(s.options.map(o=>o.label)).size,3);
   assert.equal(new Set(s.options.map(o=>o.feedback)).size,3);
   assert.ok(s.options.every(o=>o.label.trim().length>3&&o.feedback.trim().length>=30));
  }
 }
 assert.equal(academy.modules.filter(m=>m.level==='advanced').length,29);
 assert.equal(academy.modules.reduce((n,m)=>n+m.questions.length,0),99);
 const chapters=new Set(academy.modules.map(m=>m.chapter));
 assert.equal(chapters.size,theories.chapters.length);
 assert.equal(new Set(academy.modules.map(m=>m.id)).size,35);
 assert.deepEqual([...new Set(academy.modules.map(m=>m.theory))].sort(),theories.theories.map(t=>t.id).sort());
 assert.equal(academy.modules.reduce((n,m)=>n+m.questions.reduce((v,q)=>v+q.feedback.length,0),0),297);
 assert.equal(new Set(academy.modules.filter(m=>m.level==='advanced').map(m=>m.chapter)).size,theories.chapters.length);
 for(const m of academy.modules){
  assert.ok(theories.theories.some(t=>t.id===m.theory&&t.chapter_id===m.chapter));
  if(m.phenomenon)assert.ok(phenomena.phenomena.some(t=>t.id===m.phenomenon));
  if(m.tool)assert.ok(tools.tools.some(t=>t.id===m.tool));
  assert.equal(m.questions.length,m.level==='advanced'?3:2);
  for(const q of m.questions){assert.equal(q.options.length,3);assert.equal(q.feedback.length,3);assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);}
 }
});


test('chapter exams cover every module with independent questions and feedback',()=>{
 const data=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 const exams=data.chapter_exams;
 assert.equal(exams.length,6);
 assert.equal(new Set(exams.map(e=>e.id)).size,6);
 const questions=exams.flatMap(e=>e.questions);
 assert.equal(questions.length,35);
 assert.deepEqual(questions.map(q=>q.module_id).sort(),data.modules.map(m=>m.id).sort());
 assert.equal(new Set(questions.map(q=>q.prompt)).size,35);
 for(const e of exams){assert.equal(e.editorial_state,'draft_not_independently_reviewed');assert.equal(e.questions.length,data.modules.filter(m=>m.chapter===e.chapter).length);for(const q of e.questions){assert.ok(data.modules.some(m=>m.id===q.module_id&&m.chapter===e.chapter));assert.equal(q.options.length,3);assert.equal(q.feedback.length,3);assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);assert.equal(new Set(q.options).size,3);assert.equal(new Set(q.feedback).size,3);assert.ok(q.feedback.every(f=>f.length>=25));assert.ok(!data.modules.flatMap(m=>m.questions).some(x=>x.prompt===q.prompt));}}
});


test('study program orders all modules once and connects every chapter exam',()=>{
 const d=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 const p=d.study_program;
 assert.equal(p.editorial_state,'draft_not_independently_reviewed');
 assert.equal(p.chapters.length,6);
 assert.deepEqual(p.chapters.map(c=>c.order),[1,2,3,4,5,6]);
 assert.deepEqual(p.chapters.flatMap(c=>c.module_ids).sort(),d.modules.map(m=>m.id).sort());
 for(const c of p.chapters){assert.equal(c.outcomes.length,3);assert.ok(c.outcomes.every(s=>s.length>25));assert.ok(c.introduction.length>50&&c.reflection.length>50);assert.ok(c.module_ids.every(id=>d.modules.some(m=>m.id===id&&m.chapter===c.chapter)));const exam=d.chapter_exams.find(e=>e.id===c.exam_id);assert.ok(exam&&exam.chapter===c.chapter);assert.deepEqual(exam.questions.map(q=>q.module_id).sort(),[...c.module_ids].sort());}
});


test('advanced studies cover every theory and include individual rubrics',()=>{
 const d=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 const ps=d.advanced_studies;
 assert.equal(ps.length,12);assert.equal(new Set(ps.map(p=>p.id)).size,12);
 assert.deepEqual([...new Set(ps.flatMap(p=>p.module_ids))].sort(),d.modules.map(m=>m.id).sort());
 for(const c of d.study_program.chapters)assert.equal(ps.filter(p=>p.chapter===c.chapter).length,2);
 for(const p of ps){assert.equal(p.editorial_state,'draft_not_independently_reviewed');assert.ok(p.scenario.length>80&&p.model.length>150);assert.equal(p.tasks.length,3);assert.ok(p.module_ids.length>=3);assert.equal(new Set(p.module_ids).size,p.module_ids.length);assert.ok(p.module_ids.every(id=>d.modules.some(m=>m.id===id)));for(const task of p.tasks)assert.ok(task.prompt.length>20&&task.criterion.length>40);}
 assert.equal(new Set(ps.flatMap(p=>p.tasks.map(t=>t.criterion))).size,36);
});


test('all academy modules have the authored content needed by the local learning assistant',()=>{
 const d=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 assert.equal(d.modules.length,35);
 for(const m of d.modules){assert.ok(m.lesson.sections.length&&m.comparison.target_theory&&m.practice.stages.length&&m.questions.length);assert.ok(d.advanced_studies.some(p=>p.module_ids.includes(m.id)));assert.ok(d.modules.some(n=>n.theory===m.comparison.target_theory));}
});


test('reflection lenses contain two distinct questions for every academy theory',()=>{
 const d=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 assert.equal(d.modules.length,35);
 const questions=d.modules.flatMap(m=>{assert.equal(m.reflection_lens.editorial_state,'draft_not_independently_reviewed');assert.equal(m.reflection_lens.questions.length,2);return m.reflection_lens.questions;});
 assert.equal(new Set(questions).size,70);assert.ok(questions.every(q=>q.length>25&&q.endsWith('?')));
});


// The cloud vault only accepts the original outer envelope. Verify the encrypted
// payload version separately so older clients reject rather than drop new links.
async function readSyntheticPayload(file){
 const env=JSON.parse(file.text);
 const base=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 const key=await webcrypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:Buffer.from(env.salt,'base64'),iterations:env.iterations},base,{name:'AES-GCM',length:256},false,['decrypt']);
 const bytes=await webcrypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(env.iv,'base64'),additionalData:new TextEncoder().encode(env.format)},key,Buffer.from(env.data,'base64'));
 return JSON.parse(new TextDecoder().decode(bytes));
}
test('theory links survive both encrypted formats, with unchanged vault envelope and versioned payload',async()=>{
 const notes=[{...fixtures[5][0],theory_ids:['stressvurdering','future_theory'],follow_ups:[{id:'f',tried:'Synthetic follow-up'}]}];
 const source=storage({...raw,[NOTE]:JSON.stringify(notes)});
 const file=await api.exportEncrypted(source,password);
 const envelope=JSON.parse(file.text);
 assert.equal(envelope.format,api.format);assert.equal(envelope.version,1);
 assert.deepEqual(Object.keys(envelope).sort(),['cipher','data','format','iterations','iv','kdf','salt','version']);
 assert.ok(!file.text.includes('stressvurdering'));
 assert.equal((await readSyntheticPayload(file)).format,'history-go-psychology-content-v2');
 const dest=storage();await api.restoreEncrypted(dest,file.text,password);
 assert.deepEqual(JSON.parse(dest.getItem(NOTE)),notes);
 const full=await api.exportFullEncrypted(source,password);
 assert.equal(JSON.parse(full.text).format,api.fullFormat);
 assert.equal((await readSyntheticPayload(full)).format,'psykorom-full-content-v2');
 const fullDest=storage();await api.restoreFullEncrypted(fullDest,full.text,password);
 assert.deepEqual(JSON.parse(fullDest.getItem(NOTE)),notes);
 for(const key of keys.filter(k=>k!==NOTE))assert.deepEqual(JSON.parse(fullDest.getItem(key)),JSON.parse(raw[key]));
 assert.equal(source.getItem(NOTE),JSON.stringify(notes));
 const old=await api.exportEncrypted(storage(raw),password);
 assert.equal((await readSyntheticPayload(old)).format,'history-go-psychology-content-v1');
 const oldFull=await api.exportFullEncrypted(storage(raw),password);
 assert.equal((await readSyntheticPayload(oldFull)).format,api.fullFormat);
});
test('malformed theory links fail closed for both exports',async()=>{
 for(const ids of [null,[],['stressvurdering','stressvurdering'],['<script>'],['constructor','x y'],Array(65).fill('x')]){
  const notes=[{...fixtures[5][0],theory_ids:ids}],source=storage({...raw,[NOTE]:JSON.stringify(notes)});
  await assert.rejects(api.exportEncrypted(source,password),e=>e.code==='invalid_backup');
  await assert.rejects(api.exportFullEncrypted(source,password),e=>e.code==='invalid_backup');
  assert.equal(source.getItem(NOTE),JSON.stringify(notes));
 }
});
test('linked archive restoration rolls back quota failure and never overwrites',async()=>{
 const notes=[{...fixtures[5][0],theory_ids:['stressvurdering']}],source=storage({...raw,[NOTE]:JSON.stringify(notes)});
 const file=await api.exportEncrypted(source,password),dest=storage();
 const set=dest.setItem;dest.setItem=(k,v)=>{if(k===MAP)throw Error('synthetic quota');set(k,v);};
 await assert.rejects(api.restoreEncrypted(dest,file.text,password),e=>e.code==='storage_failed');
 assert.equal(dest.getItem(NOTE),null);assert.equal(dest.getItem(MAP),null);
 const occupied=storage({[NOTE]:raw[NOTE]});
 await assert.rejects(api.restoreEncrypted(occupied,file.text,password),e=>e.code==='archive_not_empty');
 assert.equal(occupied.getItem(NOTE),raw[NOTE]);
});

test('workspace identity covers every destination and clears on returning home',()=>{
 const source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const setup=source.slice(source.indexOf('  let activeSection ='),source.indexOf('  function readJson'));
 const mark=source.slice(source.indexOf('  function workspaceMark('),source.indexOf('  function mountApp('));
 const update=source.slice(source.indexOf('  function setActiveSection('),source.indexOf('  function setContent('));
 const api=new Function(setup+mark+update+'return {WORKSPACE_TITLES,setActiveSection,updateWorkspaceIdentity,workspaceMark};')();
 const title={textContent:''},icon={innerHTML:''};
 const node={hidden:true,querySelector:s=>s.includes('title')?title:icon},overlay={querySelector:()=>node};
 const seen=new Set();
 for(const [id,label] of Object.entries(api.WORKSPACE_TITLES)){
   api.setActiveSection('home',id);api.updateWorkspaceIdentity(overlay);
   assert.equal(node.hidden,false);assert.equal(title.textContent,label);assert.equal(icon.innerHTML,api.workspaceMark(id));seen.add(icon.innerHTML);
   api.setActiveSection('home','home');api.updateWorkspaceIdentity(overlay);
   assert.equal(node.hidden,true);assert.equal(title.textContent,'');assert.equal(icon.innerHTML,'');
 }
 assert.equal(seen.size,17);
 assert.ok(source.includes('function renderHome() { renderRoomPreview(); }'));
 const home=source.slice(source.indexOf('  function renderFunctionDirectory('),source.indexOf('  function renderRoomPreview('));
 const preview=source.slice(source.indexOf('  function renderRoomPreview('),source.indexOf('  function renderTestList('));
 const previewIds=[...preview.matchAll(/\{id:"([^"]+)"/g)].map(m=>m[1]);
 assert.equal(previewIds.length,16);
 assert.equal(new Set(previewIds).size,16);
 assert.deepEqual([...previewIds,'tests'].sort(),Object.keys(api.WORKSPACE_TITLES).sort());
 assert.ok(preview.includes('data-workspace-id="tests"'));
 const ids=[...home.matchAll(/\{id:"([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids.sort(),Object.keys(api.WORKSPACE_TITLES).sort());
 const routes=[...source.matchAll(/setActiveSection\("([^"]+)", "([^"]+)"\);/g)];
 assert.ok(routes.length>=41);assert.ok(routes.every(m=>m[2]==='home'||Object.hasOwn(api.WORKSPACE_TITLES,m[2])));
});

test('academy route follows authored chapter order and existing completion records',()=>{
 const source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const data=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 const helper=source.slice(source.indexOf('  function academyStudyRoute('),source.indexOf('  function renderAcademyStudy('));
 const route=new Function('const findById=(a,id)=>a.find(x=>x.id===id);'+helper+'return academyStudyRoute;')();
 const ids=data.study_program.chapters.flatMap(ch=>ch.module_ids);
 assert.equal(ids.length,35);assert.equal(new Set(ids).size,35);
 for(let i=0;i<=ids.length;i++){
   const state=route(data.study_program,data.modules,new Set(ids.slice(0,i)));
   assert.equal(state.done,i);
   assert.deepEqual(state.ordered.map(m=>m.id),ids);
   assert.equal(state.next?.id||null,ids[i]||null);
   assert.equal(state.chapters.reduce((sum,ch)=>sum+ch.done,0),i);
 }
 const partial=route({chapters:[{module_ids:[ids[0],ids[0],'missing']},{module_ids:[ids[0],ids[1]]}]},data.modules,new Set([ids[0],'unknown']));
 assert.deepEqual(partial.ordered.map(m=>m.id),ids.slice(0,2));
 assert.equal(partial.next.id,ids[1]);
});

test('guided mastery quiz repeats only unmastered questions for every module',()=>{
 const source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const data=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 const helper=source.slice(source.indexOf('  function createAcademyQuizState('),source.indexOf('  function bindGuidedAcademyQuiz('));
 const make=new Function(helper+'return createAcademyQuizState;')();
 for(const m of data.modules){
   const q=m.questions,s=make(q);
   assert.equal(s.advance(),false);assert.equal(s.answer(-1),null);
   for(let i=0;i<q.length;i++){
     assert.equal(s.snapshot().index,i);
     assert.equal(s.answer(i===0?(q[i].correct+1)%q[i].options.length:q[i].correct).correct,i!==0);
     assert.equal(s.answer(q[i].correct),null);assert.equal(s.advance(),true);
   }
   assert.equal(s.snapshot().index,0);assert.equal(s.snapshot().round,2);
   assert.equal(s.snapshot().length,1);assert.equal(s.snapshot().mastered,q.length-1);
   assert.equal(s.answer(q[0].correct).correct,true);assert.equal(s.snapshot().done,true);assert.equal(s.advance(),false);
 }
});

test('academic overview derives progress without new storage or false exam completion',()=>{
 const source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const data=JSON.parse(fs.readFileSync('data/psychology/psykoakademiet.json','utf8'));
 const helper=source.slice(source.indexOf('  function academyProgressSummary('),source.indexOf('  function renderAcademyStudy('));
 const summary=new Function('const findById=(a,id)=>a.find(x=>x.id===id);'+helper+'return academyProgressSummary;')();
 const ids=data.study_program.chapters.flatMap(c=>c.module_ids);
 for(let i=0;i<=ids.length;i++){
  const completed=new Set(ids.slice(0,i)),sessions=ids.slice(0,i).map(source_id=>({type:'academy_lesson',source_id}));
  sessions.push({type:'reflection',source_id:ids[0]},{type:'academy_lesson',source_id:'unknown'});
  const r=summary(data.study_program,data.modules,completed,sessions);
  assert.equal(r.percent,Math.round(i*100/35));assert.equal(r.remaining,35-i);
  assert.equal(r.completedChapters,data.study_program.chapters.filter(ch=>ch.module_ids.every(id=>completed.has(id))).length);
  assert.equal(r.chapterCount,6);assert.deepEqual(r.recent.map(x=>x.id),ids.slice(0,i).reverse().slice(0,3));
 }
});


test('phenomenon atlas has unique IDs, valid effect groups and complete draft examples',()=>{
 const atlas=JSON.parse(fs.readFileSync('data/psychology/psychology_phenomena.json','utf8'));
 const groups=new Set(atlas.effect_groups.map(g=>g.id));
 assert.equal(groups.size,atlas.effect_groups.length);
 assert.ok(groups.size>=14);
 const ids=new Set(atlas.phenomena.map(p=>p.id));
 assert.equal(ids.size,atlas.phenomena.length);
 assert.ok(ids.size>=104);
 for(const group of atlas.effect_groups)assert.ok(atlas.phenomena.some(p=>p.effect_group===group.id),group.id);
 for(const p of atlas.phenomena){
   assert.ok(groups.has(p.effect_group),p.id);
   assert.ok(p.title&&p.short&&p.kind,p.id);
   if(p.editorial_status){assert.ok(p.example&&p.reading_suggestion,p.id);assert.match(p.reading_suggestion,/^https:\/\//);}
 }
 for(const id of ['katastrofetanke','tankelesing','bekreftelsesbias','arbeidsminne','spotlight_effekten'])assert.ok(ids.has(id),id);
});


test('atlas cross references resolve and do not point to themselves',()=>{
 const atlas=JSON.parse(fs.readFileSync('data/psychology/psychology_phenomena.json','utf8'));
 const ids=new Set(atlas.phenomena.map(p=>p.id));
 assert.ok(ids.size>=146);
 let edges=0;
 for(const p of atlas.phenomena){
  const refs=p.related_phenomena||[];
  assert.equal(new Set(refs).size,refs.length,p.id);
  for(const ref of refs){assert.ok(ids.has(ref),p.id+' -> '+ref);assert.notEqual(ref,p.id);edges++;}
 }
 assert.ok(edges>=42);
});


test('sourced phenomenon articles include English terms, reference and evidence limitations',()=>{
 const atlas=JSON.parse(fs.readFileSync('data/psychology/psychology_phenomena.json','utf8'));
 const sourced=atlas.phenomena.filter(p=>p.source_status);
 assert.ok(atlas.phenomena.length>=161);
 assert.ok(sourced.length>=15);
 for(const p of sourced){
  for(const field of ['english_term','reference','evidence_note','evidence_type','reading_suggestion'])assert.ok(typeof p[field]==='string'&&p[field].trim(),p.id+' '+field);
  assert.match(p.reading_suggestion,/^https:\/\//);
 }
 const z=atlas.phenomena.find(p=>p.id==='zeigarnik_effect');
 const o=atlas.phenomena.find(p=>p.id==='ovsiankina_effect');
 assert.equal(z.effect_group,'memory');assert.equal(o.effect_group,'motivation');
 assert.ok(z.related_phenomena.includes(o.id)&&o.related_phenomena.includes(z.id));
});
