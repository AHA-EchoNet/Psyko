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
  assert.ok([2,3,4].includes(t.revision)); assert.equal(t.reflection_prompts.length,2);
  assert.match(t.reference_period,/14/); assert.equal(t.result_rules,undefined);
  for(const q of t.questions){assert.ok(t.dimensions.some(d=>d.id===q.dimension)); assert.ok(!q.reverse);}
 }
});
for(const t of bank.tests){
 test(t.id+' preserves every response and rejects invalid submissions',()=>{
  function form(v){return {elements:Object.fromEntries(t.questions.map(q=>[q.id,{value:v}]))};}
  for(let v=1;v<=5;v++){
   const out=record(t,form(String(v)));
   assert.equal(out.test_revision,t.revision); assert.equal(out.response_items.length,5);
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

const journeyFactory=vm.runInNewContext(extract('  function createReflectionJourney(', '  function renderReflectionJourney(')+'\ncreateReflectionJourney',{recordReflectionTest:record});
test('every journey requires answers, preserves edits and saves at most once',()=>{
 for(const t of bank.tests){
  const j=journeyFactory(t);
  assert.equal(j.next(),false); assert.equal(j.finish(),null); assert.equal(j.select(6),false);
  for(let i=0;i<5;i++){assert.equal(j.index,i);assert.equal(j.select(i+1),true);assert.equal(j.next(),true);}
  assert.equal(j.answered,5);assert.equal(j.question,null);
  j.edit(0);assert.equal(j.value,1);assert.equal(j.select(5),true);j.next();
  for(let i=1;i<5;i++){assert.equal(j.value,i+1);assert.equal(j.next(),true);}
  const result=j.finish();assert.equal(result.response_items[0].value,5);
  assert.equal(j.finish(),null);assert.equal(j.select(1),false);
 }
});
test('all educational links point to actual existing content',()=>{
 const p=JSON.parse(fs.readFileSync('data/psychology/psychology_phenomena.json','utf8')).phenomena;
 const t=JSON.parse(fs.readFileSync('data/psychology/psychology_theories.json','utf8')).theories;
 for(const item of bank.tests){
  assert.ok(p.some(x=>x.id===item.learning_links.phenomenon_id));
  assert.ok(t.some(x=>x.id===item.learning_links.theory_id));
 }
});

const followUp=vm.runInNewContext(extract('  function reflectionFollowUp(', '  function renderTestAnswerFollowUps(')+'\nreflectionFollowUp');
test('45 items have unique, answer-sensitive follow-ups without scoring',()=>{
 const prompts=[];
 for(const t of bank.tests){
  for(const q of t.questions){
   const expected=q.follow_up;
   assert.ok(expected.low && expected.mixed && expected.high);
   prompts.push(expected.low,expected.mixed,expected.high);
   for(let value=1;value<=5;value++){
    const result={test_revision:t.revision,response_items:[{id:q.id,text:q.text,value,label:t.scale.labels[value]}]};
    const f=followUp(t,result,q.id);
    assert.equal(f.prompt,expected[value<=2?'low':value===3?'mixed':'high']);
    assert.equal(f.label,t.scale.labels[value]);
    assert.equal(followUp(t,result,'unknown'),null);
    assert.equal(followUp(t,{...result,test_revision:1},q.id),null);
    assert.equal(followUp(t,{...result,response_items:[{...result.response_items[0],text:'old wording'}]},q.id),null);
   }
   for(const value of [0,6,NaN,3.5,'4',null]){
    assert.equal(followUp(t,{test_revision:t.revision,response_items:[{id:q.id,text:q.text,value}]},q.id),null);
   }
  }
 }
 assert.equal(prompts.length,135);assert.equal(new Set(prompts).size,135);
});

const dialogue=vm.runInNewContext(extract('  function testAnswerDialogue(', '  function renderTestAnswerDialogues(')+'\n testAnswerDialogue');
test('all two-answer dialogues select contextual questions without clinical inference',()=>{
 const allPrompts=[],allIds=[];
 for(const t of bank.tests){
  assert.equal(t.dialogue_pairs.length,3);
  for(const p of t.dialogue_pairs){
   allIds.push(p.id);allPrompts.push(...Object.values(p.prompts));
   const qs=p.question_ids.map(id=>t.questions.find(q=>q.id===id));
   assert.equal(qs.length,2);assert.ok(qs.every(Boolean));assert.notEqual(qs[0].id,qs[1].id);
   for(let a=1;a<=5;a++)for(let b=1;b<=5;b++){
    const result={test_revision:t.revision,response_items:qs.map((q,i)=>({id:q.id,text:q.text,value:i===0?a:b,label:t.scale.labels[i===0?a:b]}))};
    const expected=a>=4&&b<=2?'first':b>=4&&a<=2?'second':'equal';
    const selected=dialogue(t,result,p.id);
    assert.equal(selected.prompt,p.prompts[expected]);
    assert.equal(selected.items[0].value,a);assert.equal(selected.items[1].value,b);
    assert.equal(dialogue(t,result,'unknown'),null);
    assert.equal(dialogue(t,{...result,test_revision:1},p.id),null);
    assert.equal(dialogue(t,{...result,response_items:result.response_items.slice(0,1)},p.id),null);
    assert.equal(dialogue(t,{...result,response_items:[...result.response_items,result.response_items[0]]},p.id),null);
    assert.equal(dialogue(t,{...result,response_items:[{...result.response_items[0],text:'old wording'},result.response_items[1]]},p.id),null);
    assert.equal(dialogue(t,{...result,response_items:[{...result.response_items[0],label:'wrong'},result.response_items[1]]},p.id),null);
   }
  }
 }
 assert.equal(new Set(allIds).size,27);
 assert.equal(allPrompts.length,81);assert.equal(new Set(allPrompts).size,81);
});

const saveInsight=vm.runInNewContext(extract('  function saveTestInsight(', '  function renderTestInsightForm(')+'\nsaveTestInsight');
test('insight transfer uses only explicitly written fields and refuses blank or oversized notes',()=>{
 const calls=[];const persist=v=>{calls.push(v);return {saved:true,entry:{id:'synthetic'}}};
 for(const v of [{},{situation:' ',thoughts:'x'},{situation:'x',thoughts:' '},{situation:'x',thoughts:'y'.repeat(2401)},{situation:1,thoughts:'x'}])assert.equal(saveInsight(v,persist).saved,false);
 assert.equal(calls.length,0);
 assert.equal(saveInsight({situation:'  own situation  ',thoughts:' own insight ',next_step:' next ',answers:{private:5},result_text:'not copied'},persist).saved,true);
 assert.deepEqual(JSON.parse(JSON.stringify(calls)),[{situation:'own situation',thoughts:'own insight',next_step:'next'}]);
 assert.equal(saveInsight({situation:'x',thoughts:'y'},()=>({saved:false,reason:'storage_failed'})).reason,'storage_failed');
});

const historyFns=vm.runInNewContext(extract('  function reflectionHistoryEntries(', '  function renderTestHistory(')+'\n({reflectionHistoryEntries,comparableReflectionItems})');
test('history accepts unique sessions and does not merge duplicate IDs or mutate storage',()=>{
 const a={type:'screening',id:'one',source_id:'test',title:'Test'};
 const b={...a,id:'two'},c={...a,id:'three'};
 const raw=[a,b,c,{...c},{type:'journal',id:'four'},null];
 const original=JSON.stringify(raw);
 assert.equal(JSON.stringify(historyFns.reflectionHistoryEntries(raw).map(x=>x.id)),JSON.stringify(['two','one']));
 assert.equal(JSON.stringify(raw),original);
 assert.equal(historyFns.reflectionHistoryEntries(null).length,0);
});
test('historical comparison uses only identical wording and compatible revision, scale, and period',()=>{
 for(const t of bank.tests){
  const build=(id,v)=>({id,source_id:t.id,...record(t,{elements:Object.fromEntries(t.questions.map(q=>[q.id,{value:v}]))})});
  for(let x=1;x<=5;x++)for(let y=1;y<=5;y++){
   const a=build('one',x),b=build('two',y);
   const before=JSON.stringify([a,b]);
   const out=historyFns.comparableReflectionItems(a,b);
   assert.equal(out.length,5);
   assert.equal(out[0].first,t.scale.labels[x]);assert.equal(out[0].second,t.scale.labels[y]);
   assert.equal(JSON.stringify([a,b]),before);
   for(const bad of [{...b,id:'one'},{...b,source_id:'different'},{...b,test_revision:1},{...b,reference_period:'other'},{...b,response_items:[...b.response_items,b.response_items[0]]},{...b,response_items:[null,...b.response_items.slice(1)]},{...b,response_items:[{...b.response_items[0],label:'wrong'},...b.response_items.slice(1)]}])assert.equal(historyFns.comparableReflectionItems(a,bad).length,0);
   const changed={...b,response_items:[{...b.response_items[0],text:'changed wording'},...b.response_items.slice(1)]};
   assert.equal(historyFns.comparableReflectionItems(a,changed).length,4);
  }
 }
});

test('whole editorial bank has no duplicate prompts and revised IDs match dialogue links',()=>{
 const all=bank.tests.flatMap(t=>[...t.questions.flatMap(q=>[q.text,...Object.values(q.follow_up)]),...t.reflection_prompts,...t.dialogue_pairs.flatMap(p=>Object.values(p.prompts))]);
 assert.equal(all.length,279);assert.equal(new Set(all).size,279);
 assert.equal(bank.tests.flatMap(t=>t.questions).filter(q=>q.id.endsWith('_v3')).length,9);
 for(const t of bank.tests)for(const p of t.dialogue_pairs)assert.ok(p.question_ids.every(id=>t.questions.some(q=>q.id===id)));
});
