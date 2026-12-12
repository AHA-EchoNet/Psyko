'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inspectBank,fingerprint}=require('../scripts/reflection-quality.cjs');
const bank=require('../data/psychology/psychology_tests.json');
const review=require('../data/psychology/reflection_editorial_review.json');
const clone=x=>JSON.parse(JSON.stringify(x));
test('current editorial baseline passes the quality gate',()=>{
 const out=inspectBank(bank,review);
 assert.deepEqual(out.errors,[]);
 assert.equal(out.rows.length,279);
 assert.equal(out.themes.length,9);
});
const cases=[
 ['original vague phrase',b=>b.tests[0].questions[4].text='Når jeg får en pause, klarer jeg faktisk å lande litt.','known low-quality'],
 ['shaming',b=>b.tests[0].questions[0].follow_up.low='Hvorfor kan du ikke bare ta deg sammen?','shaming'],
 ['diagnostic claim',b=>b.tests[0].questions[0].text='Du har en depresjon som styrer livet ditt.','diagnostic'],
 ['generic question',b=>b.tests[0].questions[0].follow_up.low='Hvordan går det?','generic'],
 ['duplicate with case and punctuation',b=>b.tests[0].questions[1].text=b.tests[0].questions[0].text.toUpperCase()+'!','duplicate normalized'],
 ['missing follow-up',b=>delete b.tests[0].questions[0].follow_up.high,'three follow-up'],
 ['duplicate question id',b=>b.tests[0].questions[1].id=b.tests[0].questions[0].id,'duplicate question id'],
 ['invalid dimension',b=>b.tests[0].questions[0].dimension='missing','unknown dimension'],
 ['unknown dialogue item',b=>b.tests[0].dialogue_pairs[0].question_ids[0]='missing','invalid dialogue question references'],
 ['self comparison',b=>b.tests[0].dialogue_pairs[0].question_ids[0]=b.tests[0].dialogue_pairs[0].question_ids[1],'invalid dialogue question references'],
 ['duplicate pair reversed',b=>b.tests[0].dialogue_pairs[1].question_ids=b.tests[0].dialogue_pairs[0].question_ids.slice().reverse(),'duplicate dialogue pair'],
 ['clinical thresholds',b=>b.tests[0].result_rules=[],'clinical scoring'],
 ['reverse scoring',b=>b.tests[0].questions[0].reverse=true,'reverse scoring'],
 ['scale alteration',b=>b.tests[0].scale.labels[1]='Aldri','incompatible response scale'],
 ['invalid revision',b=>b.tests[0].revision=1,'invalid revision'],
 ['unreviewed wording',b=>b.tests[0].questions[0].follow_up.low='Hva merket du i kroppen i går?','editorial review required'],
 ['unreviewed new primary item',b=>b.tests[0].questions[0].text='Jeg kjenner meg anspent i rolige omgivelser.','main item snapshot changed']
];
for(const [name,mutate,expected] of cases)test('rejects '+name,()=>{
 const b=clone(bank);mutate(b);
 assert.ok(inspectBank(b,review).errors.some(e=>e.includes(expected)),expected);
});
for(const [name,mutate,expected] of [
 ['missing theme',r=>r.themes.shift(),'missing editorial review'],
 ['unchecked criterion',r=>r.themes[0].criteria.non_diagnostic=false,'checklist'],
 ['missing rationale',r=>r.themes[0].rationale='','checklist'],
 ['obsolete review',r=>r.themes.push({...r.themes[0],id:'obsolete'}),'obsolete review entry'],
 ['duplicate review',r=>r.themes.push(r.themes[0]),'duplicate theme entry']
])test('rejects '+name,()=>{
 const r=clone(review);mutate(r);
 assert.ok(inspectBank(bank,r).errors.some(e=>e.includes(expected)));
});
test('null manifest fails closed',()=>assert.ok(inspectBank(bank,null).errors.length));
test('fingerprint ignores object key order but detects content changes',()=>{
 assert.equal(fingerprint({b:1,a:2}),fingerprint({a:2,b:1}));
 assert.notEqual(fingerprint({a:2}),fingerprint({a:3}));
});
