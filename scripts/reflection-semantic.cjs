'use strict';
const {inspectBank,fingerprint}=require('./reflection-quality.cjs');
// Small, transparent Norwegian synonym lexicon. These are review signals,
// not an embedding model, clinical constructs, or proof of equivalence.
const lexicon={
 hvile:/\b(?:hvile|hviler|pause\p{L}*|uthvilt|restitusjon|hente seg inn)\b/gu,
 energi:/\b(?:energi\p{L}*|overskudd\p{L}*|sliten\p{L}*|trøtt\p{L}*|trett\p{L}*|tappet)\b/gu,
 uro:/\b(?:uro\p{L}*|urolig\p{L}*|rastløs\p{L}*|anspent\p{L}*|spenning\p{L}*|hjertebank)\b/gu,
 bekymring:/\b(?:bekymr\p{L}*|grubl\p{L}*|forutse|tenke på hva som kan gå galt)\b/gu,
 selvkritikk:/\b(?:selvkrit\p{L}*|klandr\p{L}*|kritikk\p{L}* mot meg selv|streng mot deg selv|bebreid\p{L}*)\b/gu,
 fokus:/\b(?:fokus\p{L}*|konsentr\p{L}*|oppmerksomhet\p{L}*|holde tråden|miste\p{L}* tråden)\b/gu,
 start:/\b(?:oppstart\p{L}*|komme i gang|begynne på|starte på)\b/gu,
 grenser:/\b(?:sette grenser?|si nei|si ja|egne behov|kapasitet\p{L}*)\b/gu,
 tilhorighet:/\b(?:tilhørighet\p{L}*|utenfor\p{L}*|høre til|inkludert|fellesskap\p{L}*)\b/gu,
 sovn:/\b(?:søvn\p{L}*|sovn\p{L}*|leggetid\p{L}*|sove\p{L}*)\b/gu,
 tolkning:/\b(?:antakelse\p{L}*|tolkning\p{L}*|konklusjon\p{L}*|forklaring\p{L}*)\b/gu,
 folelse:/\b(?:følelse\p{L}*|følelsesreaksjon\p{L}*|opprørt|humør\p{L}*)\b/gu,
 konflikt:/\b(?:konflikt\p{L}*|misforståelse\p{L}*|uenighet\p{L}*)\b/gu,
 interesse:/\b(?:interesse\p{L}*|lyst til|glede seg til|se frem til)\b/gu
};
const stop=new Set('jeg meg min mine mitt du deg din dine ditt det den de en et ei er har kan hva hvordan hvilke hvilken når som på i av til og om for med at så da selv ikke noe noen noe også der enn eller hvor gjør blir være vil'.split(' '));
function features(text){
 let s=text.normalize('NFKC').toLocaleLowerCase('nb');
 for(const [key,re] of Object.entries(lexicon))s=s.replace(re,' concept_'+key+' ');
 return new Set(s.split(/[^\p{L}\p{N}_]+/u).filter(w=>w.length>=3&&!stop.has(w)));
}
function similarity(a,b){
 const shared=[...a].filter(w=>b.has(w));
 return {score:shared.length/(a.size+b.size-shared.length||1),shared};
}
function inspectSemantic(bank,catalog){
 const errors=[],candidates=[],related=[],facetDuplicates=[];
 const base=inspectBank(bank);
 if(base.errors.length)return {errors:base.errors,candidates,related,facetDuplicates,comparisons:0};
 const items=Array.isArray(catalog?.items)?catalog.items:[];
 const index=new Map(),main=bank.tests.flatMap(t=>t.questions.map(q=>({...q,theme:t.id})));
 if(catalog?.schema!==1)errors.push('invalid construct schema');
 for(const item of items){
  if(!item||typeof item.id!=='string'||index.has(item.id)){errors.push('invalid or duplicate construct ID');continue;}
  index.set(item.id,item);
 }
 for(const q of main){
  const item=index.get(q.id);
  if(!item||item.text_fingerprint!==fingerprint(q.text)||!['family','facet','intent'].every(k=>typeof item[k]==='string'&&item[k].trim()))errors.push(q.id+': missing or stale editorial construct');
 }
 const ids=new Set(main.map(q=>q.id));
 for(const id of index.keys())if(!ids.has(id))errors.push(id+': obsolete construct');
 for(let i=0;i<main.length;i++)for(let j=i+1;j<main.length;j++){
  const a=main[i],b=main[j],x=index.get(a.id),y=index.get(b.id);
  if(!x||!y)continue;
  if(x.family===y.family){
   const row={first:a.id,second:b.id,family:x.family,facets:[x.facet,y.facet],texts:[a.text,b.text]};
   related.push(row);
   if(x.facet===y.facet){facetDuplicates.push(row);errors.push(a.id+' / '+b.id+': identical editorial facet; revise or consolidate');}
  }
 }
 const rows=base.rows.map(r=>({...r,features:features(r.text)}));
 let comparisons=0;
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  comparisons++;
  const a=rows[i],b=rows[j],s=similarity(a.features,b.features);
  if(s.shared.length>=3&&s.shared.some(x=>x.startsWith('concept_'))&&s.score>=0.58){
   candidates.push({first:a.where,second:b.where,score:Number(s.score.toFixed(3)),shared:s.shared,texts:[a.text,b.text],sameKind:a.kind===b.kind});
  }
 }
 candidates.sort((a,b)=>b.score-a.score||a.first.localeCompare(b.first)||a.second.localeCompare(b.second));
 return {errors,candidates,related,facetDuplicates,comparisons,mainComparisons:main.length*(main.length-1)/2,rows:rows.length};
}
// An editorial review is tied to the exact current pair and wording.
function inspectPairReview(result,audit){
 const errors=[];
 if(audit?.schema!==1||!Array.isArray(audit.current))return ['missing or invalid pair review'];
 const key=(a,b)=>[a,b].sort().join('|');
 const approved=new Map();
 for(const p of audit.current){
  if(!p||typeof p.first!=='string'||typeof p.second!=='string'||p.first===p.second||approved.has(key(p.first,p.second))){errors.push('invalid or duplicate pair review');continue;}
  approved.set(key(p.first,p.second),p);
 }
 for(const p of result.related){
  const k=key(p.first,p.second),entry=approved.get(k);
  if(!entry){errors.push(k+': editorial pair review required');continue;}
  const expected=p.texts.map(fingerprint);
  if(entry.first!==p.first||entry.second!==p.second||JSON.stringify(entry.text_fingerprints)!==JSON.stringify(expected)||typeof entry.rationale!=='string'||!entry.rationale.trim())errors.push(k+': stale or incomplete pair review');
  approved.delete(k);
 }
 for(const k of approved.keys())errors.push(k+': obsolete pair review');
 return errors;
}
module.exports={features,similarity,inspectSemantic,inspectPairReview};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../data/psychology',name),'utf8'));
 try{
  const result=inspectSemantic(read('psychology_tests.json'),read('reflection_constructs.json'));
  result.errors.push(...inspectPairReview(result,read('reflection_pair_review.json')));
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length)process.exitCode=1;
 }catch(err){console.error(err.message);process.exitCode=1;}
}
