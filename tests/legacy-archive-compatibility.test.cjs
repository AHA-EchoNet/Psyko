const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const {webcrypto, createHash} = require('node:crypto');

// Immutable copy of History Go js/psychologyPrivateBackup.js at
// db1fc39abf226a4743f889561c96b4bf6dbfeacb, verified Git blob below.
// Only synthetic data. No network or real accounts.
const legacySource = fs.readFileSync('tests/fixtures/history-go-backup-20261210.txt','utf8');
const actualBlob = createHash('sha1').update('blob '+Buffer.byteLength(legacySource)+'\0').update(legacySource).digest('hex');
assert.equal(actualBlob,'3d35815ffcbf58815d285f964d39eb6421a37192','legacy snapshot must not drift');
function load(source) {
  const c = {crypto:webcrypto, TextEncoder, TextDecoder, btoa, atob};
  c.window=c;
  vm.runInNewContext(source,c);
  return c.HGPsychologyPrivateBackup;
}
const legacy = load(legacySource);
const current = load(fs.readFileSync('js/psychologyPrivateBackup.js','utf8'));
const keys = Array.from(legacy.fullKeys);
const NOTE='hg_psychology_workbench_v1', MAP='hg_psychology_inner_map_v1';
const password='synthetic-test-password';
function storage(init={}) {
  const m=new Map(Object.entries(init));
  return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
}
const notes=[{id:'one',situation:'Synthetic note one',follow_ups:[{id:'follow',tried:'Synthetic follow-up'}]},{id:'two',situation:'Synthetic note two'}];
const map={version:4,selected_ids:['one','two'],links:[{from:'one',to:'two',kind:'similar'}],layout:{one:{x:.4,y:.5}},groups:[{id:'group-1',label:'Synthetic group'}],assignments:{one:'group-1'}};
const fixtures=[
  {insight_points:4,completed_sessions:1,last_session_at:'2026-12-08',screening:{synthetic:25},psychology_competence:0},
  [{id:'session-1',type:'screening',title:'Synthetic',source_id:'test',reflection:'',answers:{q1:2},dimensions:{synthetic:25},top_score:25}],
  [{id:'insight-1',type:'journal',title:'Synthetic',reflection:'Private synthetic journal text'}],
  {path:{path_id:'path',current_day:2,completed_days:[1],started_at:'2026-12-08',workbench_entry_id:'one'}},
  {path:{1:{reflection:'Synthetic path reflection',updated_at:'2026-12-08'}}},
  notes,map
];
const raw=Object.fromEntries(keys.map((key,i)=>[key,JSON.stringify(fixtures[i])]));
test('actual legacy standard export restores notes and map in current Psyko',async()=>{
  const source=storage({[NOTE]:raw[NOTE],[MAP]:raw[MAP]});
  const file=await legacy.exportEncrypted(source,password);
  const dest=storage({unrelated:'keep'});
  assert.ok(!file.text.includes('Synthetic note one'));
  await current.restoreEncrypted(dest,file.text,password);
  for(const k of [NOTE,MAP]){
    assert.deepEqual(JSON.parse(dest.getItem(k)),JSON.parse(raw[k]));
    assert.equal(source.getItem(k),raw[k]);
  }
  assert.equal(dest.getItem('unrelated'),'keep');
});
test('actual legacy complete export restores all seven stores in current Psyko',async()=>{
  assert.equal(keys.length,7);
  assert.deepEqual(Array.from(current.fullKeys),keys);
  const source=storage({...raw,unrelated:'private unrelated source'});
  const file=await legacy.exportFullEncrypted(source,password);
  assert.equal(file.count,7);
  assert.equal(JSON.parse(file.text).format,current.fullFormat);
  assert.ok(!file.text.includes('Private synthetic journal text'));
  const dest=storage({unrelated:'keep'});
  await current.restoreFullEncrypted(dest,file.text,password);
  for(const k of keys){
    assert.deepEqual(JSON.parse(dest.getItem(k)),JSON.parse(raw[k]));
    assert.equal(source.getItem(k),raw[k]);
  }
  assert.equal(dest.getItem('unrelated'),'keep');
  assert.equal(source.getItem('unrelated'),'private unrelated source');
});
test('actual old complete archive fails safely on wrong password, tampering and occupied destination',async()=>{
  const file=await legacy.exportFullEncrypted(storage(raw),password);
  const dest=storage({unrelated:'keep'});
  await assert.rejects(current.restoreFullEncrypted(dest,file.text,'wrong-password-123'),e=>e.code==='cannot_decrypt');
  const envelope=JSON.parse(file.text);
  const bytes=Buffer.from(envelope.data,'base64');
  bytes[0]^=1;
  envelope.data=bytes.toString('base64');
  await assert.rejects(current.restoreFullEncrypted(dest,JSON.stringify(envelope),password),e=>e.code==='cannot_decrypt');
  assert.ok(keys.every(k=>dest.getItem(k)===null));
  assert.equal(dest.getItem('unrelated'),'keep');
  const occupied=storage({[NOTE]:raw[NOTE]});
  await assert.rejects(current.restoreFullEncrypted(occupied,file.text,password),e=>e.code==='archive_not_empty');
  assert.equal(occupied.getItem(NOTE),raw[NOTE]);
  assert.ok(keys.filter(k=>k!==NOTE).every(k=>occupied.getItem(k)===null));
});
test('actual old complete archive import rolls back a simulated partial-write failure',async()=>{
  const file=await legacy.exportFullEncrypted(storage(raw),password);
  const dest=storage({unrelated:'keep'});
  const set=dest.setItem;
  dest.setItem=(k,v)=>{if(k===keys[3])throw Error('synthetic quota');set(k,v);};
  await assert.rejects(current.restoreFullEncrypted(dest,file.text,password),e=>e.code==='storage_failed');
  assert.ok(keys.every(k=>dest.getItem(k)===null));
  assert.equal(dest.getItem('unrelated'),'keep');
});

// Both versions are executed using actual encryption with synthetic fixtures.
test('legacy readers reject linked v2 payloads without overwriting any stores',async()=>{
 const linked=[{...notes[0],theory_ids:['stressvurdering','future_theory']},notes[1]],source=storage({...raw,[NOTE]:JSON.stringify(linked)});
 for(const [exportName,restoreName] of [['exportEncrypted','restoreEncrypted'],['exportFullEncrypted','restoreFullEncrypted']]){
  const file=await current[exportName](source,password),dest=storage({unrelated:'keep'});
  await assert.rejects(legacy[restoreName](dest,file.text,password),e=>e.code==='invalid_backup');
  assert.ok(keys.every(k=>dest.getItem(k)===null));assert.equal(dest.getItem('unrelated'),'keep');
  await current[restoreName](dest,file.text,password);assert.deepEqual(JSON.parse(dest.getItem(NOTE)),linked);
 }
});
test('document the older-tab standard export limitation; it never mutates the source',async()=>{
 const linked=[{...notes[0],theory_ids:['stressvurdering']},notes[1]],source=storage({...raw,[NOTE]:JSON.stringify(linked)});
 const old=await legacy.exportEncrypted(source,password),dest=storage();
 await current.restoreEncrypted(dest,old.text,password);
 assert.deepEqual(JSON.parse(dest.getItem(NOTE)),notes);
 assert.deepEqual(JSON.parse(source.getItem(NOTE)),linked);
 const safe=await current.exportEncrypted(source,password),safeDest=storage();
 await current.restoreEncrypted(safeDest,safe.text,password);
 assert.deepEqual(JSON.parse(safeDest.getItem(NOTE)),linked);
});
