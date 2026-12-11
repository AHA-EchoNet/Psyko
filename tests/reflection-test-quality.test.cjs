const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('js/psychologyRoom.js','utf8');
const bank = JSON.parse(fs.readFileSync('data/psychology/psychology_tests.json','utf8'));
function extract(start,end) { const a=source.indexOf(start), b=source.indexOf(end,a+start.length); assert.ok(a>=0 && b>a); return source.slice(a,b); }
const record = vm.runInNewContext(extract('  function recordReflectionTest(', '  function renderReflectionAnswers(') + '\nrecordReflectionTest');
test('all reflection items are versioned, labeled and free of clinical cutoffs',()=>{
 assert.equal(bank.tests.length,9);
 const ids = bank.tests.flatMap(t=>t.questions.map(q=>q.id));
 assert.equal(ids.length,45); assert.equal(new Set(ids).size,45);
 for(const t of bank.tests){
  assert.equal(t.revision,2); assert.equal(t.reflection_prompts.length,2);
  assert.match(t.reference_period,/14/); assert.equal(t.result_rules,undefined);
  for(const q of t.questions){assert.ok(t.dimensions.some(d=>d.id===q.dimension)); assert.ok(!q.reverse);}
 }
});
for(const t of bank.tests){
 test(t.id+' preserves every response and rejects invalid submissions',()=>{
  function form(v){return {elements:Object.fromEntries(t.questions.map(q=>[q.id,{value:v}]))};}
  for(let v=1;v<=5;v++){
   const out=record(t,form(String(v)));
   assert.equal(out.test_revision,2); assert.equal(out.response_items.length,5);
   assert.equal(out.dimensions,undefined); assert.equal(out.top_score,undefined);
   for(let i=0;i<5;i++){const q=out.response_items[i];assert.equal(q.text,t.questions[i].text);assert.equal(q.value,v);assert.equal(q.label,t.scale.labels[v]);assert.equal(out.answers[q.id],v);}
  }
  for(const invalid of ['',0,6,'NaN',2.5,undefined]){assert.equal(record(t,form(invalid)),null);}
  const missing=form('3');delete missing.elements[t.questions[0].id];assert.equal(record(t,missing),null);
 });
}
test('v2 session preserves historical profile instead of combining scores',()=>{
 const stored=[];const profile={insight_points:2,completed_sessions:1,screening:{restitusjon:75}};
 const ctx={STORAGE_KEYS:{sessions:'sessions',insights:'insights'},appendList:(k,v)=>stored.push([k,v]),getProfile:()=>profile,saveProfile:()=>{},window:{},mergeScreening:()=>{throw Error('unexpected score merge')}};
 vm.runInNewContext(extract('  function completeSession(', '  function getLatestPathReflection(')+'\ncompleteSession("screening","test","Test",10,"",{test_revision:2,answers:{q:3},response_items:[{id:"q",text:"Question",value:3,label:"Stemmer delvis"}]});',ctx);
 assert.equal(profile.screening.restitusjon,75);assert.equal(stored.length,2);assert.equal(stored[0][1].test_revision,2);assert.equal(stored[0][1].response_items[0].text,'Question');
});
