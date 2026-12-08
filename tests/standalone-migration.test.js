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
