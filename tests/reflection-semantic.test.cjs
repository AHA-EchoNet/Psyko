'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {inspectSemantic,features,similarity}=require('../scripts/reflection-semantic.cjs');
const bank=require('../data/psychology/psychology_tests.json'),catalog=require('../data/psychology/reflection_constructs.json');
const clone=x=>JSON.parse(JSON.stringify(x));
test('all items map to distinct current editorial facets',()=>{
 const r=inspectSemantic(bank,catalog);
 assert.deepEqual(r.errors,[]);assert.equal(r.facetDuplicates.length,0);
 assert.equal(r.rows,279);assert.equal(r.comparisons,38781);assert.equal(r.mainComparisons,990);
});
test('synonym features can detect overlap without identical words',()=>{
 const a=features('Jeg er anspent når jeg forsøker å hvile.');
 const b=features('Jeg kjenner uro når jeg forsøker å ta en pause.');
 const s=similarity(a,b);
 assert.ok(s.shared.includes('concept_uro'));assert.ok(s.shared.includes('concept_hvile'));
});
test('identical editorial facet with different wording is rejected',()=>{
 const c=clone(catalog);
 const a=c.items.find(i=>i.id==='grubling_03'),b=c.items.find(i=>i.id==='depressiv_04_v4');
 b.family=a.family;b.facet=a.facet;
 const r=inspectSemantic(bank,c);
 assert.equal(r.facetDuplicates.length,1);assert.ok(r.errors.some(e=>e.includes('identical editorial facet')));
});
test('related but distinct facets are not rejected',()=>{
 const r=inspectSemantic(bank,catalog);
 assert.ok(r.related.some(p=>p.family==='sosial_kontakt'&&p.facets[0]!==p.facets[1]));
 assert.equal(r.errors.length,0);
});
test('missing, stale, duplicate and obsolete construct mapping fails',()=>{
 for(const mutate of [c=>c.items.pop(),c=>c.items[0].text_fingerprint='wrong',c=>c.items.push(c.items[0]),c=>c.items.push({...c.items[0],id:'obsolete'})]){
  const c=clone(catalog);mutate(c);assert.ok(inspectSemantic(bank,c).errors.length);
 }
});
test('wording change invalidates old construct assessment',()=>{
 const b=clone(bank);b.tests[0].questions[0].text='Jeg kjenner spenning når jeg sitter helt i ro.';
 assert.ok(inspectSemantic(b,catalog).errors.some(e=>e.includes('stale editorial construct')));
});

test('all current related pairs have a valid editorial rationale',()=>{
 const {inspectPairReview}=require('../scripts/reflection-semantic.cjs');
 const audit=require('../data/psychology/reflection_pair_review.json');
 const result=inspectSemantic(bank,catalog);
 assert.equal(audit.reviewed_before.length,40);
 assert.equal(audit.reviewed_before.filter(p=>p.decision==='resolved_by_revision').length,8);
 assert.equal(result.related.length,33);
 assert.deepEqual(inspectPairReview(result,audit),[]);
});
test('pair review becomes invalid when wording or rationale changes',()=>{
 const {inspectPairReview}=require('../scripts/reflection-semantic.cjs');
 const audit=require('../data/psychology/reflection_pair_review.json');
 const result=inspectSemantic(bank,catalog);
 for(const mutate of [a=>a.current.pop(),a=>a.current[0].text_fingerprints[0]='wrong',a=>a.current[0].rationale='',a=>a.current.push(a.current[0])]){
  const copy=clone(audit);mutate(copy);assert.ok(inspectPairReview(result,copy).length);
 }
});
