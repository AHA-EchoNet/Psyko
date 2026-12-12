'use strict';
// Deterministic editorial change detector, not a security signature.
function canonical(value) {
 if(Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
 if(value && typeof value==='object') return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
 return JSON.stringify(value);
}
function fingerprint(value) {
 let h=14695981039346656037n;
 const s=canonical(value);
 for(let i=0;i<s.length;i++) h=BigInt.asUintN(64,(h^BigInt(s.charCodeAt(i)))*1099511628211n);
 return h.toString(16).padStart(16,'0');
}
function normalize(s) {return s.normalize('NFKC').toLocaleLowerCase('nb').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
const labels=['Stemmer ikke','Stemmer litt','Stemmer delvis','Stemmer godt','Stemmer svært godt'];
const criteria=['clear_construct','distinct_value','natural_language','neutral_assumptions','contextual_followup','non_diagnostic','version_integrity'];
const nonDiagnostic=/\b(?:du har|du lider av|du er|dette beviser at du har)\s+(?:en\s+)?(?:depresjon|angstlidelse|personlighetsforstyrrelse|ADHD|psykisk syk|narsissist|psykopat)\b/iu;
const banned=/\b(?:lande litt|bare skjerp deg|ta deg sammen|normale mennesker|alle andre klarer|du burde vite bedre)\b/iu;
const generic=/^(?:hvordan går det|hva føler du|hva tenker du|hva synes du|hvorfor er det slik|hva med deg|er du glad|har du det bra)$/u;
function inspectBank(bank,review) {
 const errors=[],warnings=[],rows=[],themes=[],seenThemes=new Set(),seenIds=new Set(),seenPairs=new Set(),seenText=new Map();
 const err=(where,msg)=>errors.push(where+': '+msg);
 const warn=(where,msg)=>warnings.push(where+': '+msg);
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const arr=x=>Array.isArray(x)?x:[];
 const exactKeys=(x,keys)=>obj(x)&&Object.keys(x).sort().join('|')===keys.slice().sort().join('|');
 const nonempty=x=>typeof x==='string'&&x.trim().length>0;
 function add(where,text,kind) {
  if(!nonempty(text)){err(where,'missing text');return;}
  const n=normalize(text);rows.push({where,text,kind});
  if(text!==text.trim()||/\s{2,}/u.test(text))err(where,'unexpected whitespace');
  if(n.split(' ').length<5||generic.test(n))err(where,'generic or excessively short prompt');
  if(text.length>180)warn(where,'long wording: check reading burden');
  if(!text.endsWith(kind==='main'?'.':'?'))err(where,'incorrect statement/question punctuation');
  if(banned.test(text))err(where,'known low-quality or shaming phrase');
  if(nonDiagnostic.test(text))err(where,'diagnostic or identity claim');
  if(seenText.has(n))err(where,'duplicate normalized wording: '+seenText.get(n));else seenText.set(n,where);
 }
 if(!obj(bank)||!Array.isArray(bank.tests)||!bank.tests.length){err('bank','missing tests');return {errors,warnings,rows,themes};}
 if(!nonempty(bank.safety_note))err('bank','missing safety note');
 for(const t of bank.tests){
  if(!obj(t)||!nonempty(t.id)){err('theme','missing id');continue;}
  const key=t.id;
  if(seenThemes.has(key))err(key,'duplicate theme id');seenThemes.add(key);
  if(!Number.isInteger(t.revision)||t.revision<2)err(key,'invalid revision');
  if(t.type!=='self_reflection_test'||Object.hasOwn(t,'result_rules'))err(key,'non-reflection or clinical scoring rules');
  if(!nonempty(t.title)||!nonempty(t.description)||!nonempty(t.reference_period))err(key,'missing theme context');
  if(t.scale?.min!==1||t.scale?.max!==5||!exactKeys(t.scale?.labels,['1','2','3','4','5'])||labels.some((v,i)=>t.scale.labels[String(i+1)]!==v))err(key,'incompatible response scale');
  const qs=arr(t.questions),dims=arr(t.dimensions),ids=new Set();
  if(!qs.length)err(key,'no main questions');
  if(!dims.length||dims.some(d=>!nonempty(d?.id)||!nonempty(d?.label))||new Set(dims.map(d=>d?.id)).size!==dims.length)err(key,'invalid dimensions');
  for(const q of qs){
   if(!obj(q)||!nonempty(q.id)){err(key,'invalid question id');continue;}
   const qkey=key+'/'+q.id;
   if(seenIds.has(q.id))err(qkey,'duplicate question id');seenIds.add(q.id);ids.add(q.id);
   if(!dims.some(d=>d?.id===q.dimension))err(qkey,'unknown dimension');
   if(q.reverse!==undefined)err(qkey,'reverse scoring is not used');
   add(qkey,q.text,'main');
   if(!exactKeys(q.follow_up,['low','mixed','high']))err(qkey,'requires exactly three follow-up paths');
   for(const k of ['low','mixed','high'])add(qkey+'/'+k,q.follow_up?.[k],'follow');
  }
  if(!Array.isArray(t.reflection_prompts)||!t.reflection_prompts.length)err(key,'missing general prompts');
  arr(t.reflection_prompts).forEach((p,i)=>add(key+'/general/'+i,p,'general'));
  if(!Array.isArray(t.dialogue_pairs)||!t.dialogue_pairs.length)err(key,'missing dialogue pairs');
  const pairKeys=new Set();
  for(const p of arr(t.dialogue_pairs)){
   if(!obj(p)||!nonempty(p.id)){err(key,'invalid dialogue id');continue;}
   const pk=key+'/'+p.id;
   if(seenPairs.has(p.id))err(pk,'duplicate dialogue id');seenPairs.add(p.id);
   if(!nonempty(p.title))err(pk,'missing dialogue title');
   if(!Array.isArray(p.question_ids)||p.question_ids.length!==2||new Set(p.question_ids).size!==2||p.question_ids.some(id=>!ids.has(id)))err(pk,'invalid dialogue question references');
   else {const k=p.question_ids.slice().sort().join('|');if(pairKeys.has(k))err(pk,'duplicate dialogue pair');pairKeys.add(k);}
   if(!exactKeys(p.prompts,['equal','first','second']))err(pk,'requires exactly three dialogue paths');
   for(const k of ['equal','first','second'])add(pk+'/'+k,p.prompts?.[k],'pair');
  }
  themes.push({id:key,revision:t.revision,fingerprint:fingerprint(t),question_ids:qs.filter(q=>obj(q)&&nonempty(q.id)).map(q=>({id:q.id,fingerprint:fingerprint(q.text??null)}))});
 }
 // Surface unusually similar wording for editorial review, not automatic rejection.
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];if(a.kind!==b.kind)continue;
  const x=new Set(normalize(a.text).split(' ')),y=new Set(normalize(b.text).split(' '));
  const intersection=[...x].filter(w=>y.has(w)).length;
  if(intersection>=7&&intersection/(x.size+y.size-intersection)>=0.8&&normalize(a.text)!==normalize(b.text))warn(a.where,'similar wording: '+b.where);
 }
 if(review!==undefined){
  if(!obj(review)||review.schema!==1||!Array.isArray(review.themes))err('review','invalid review manifest');
  else{
   const approved=new Map();
   for(const p of review.themes){if(!obj(p)||!nonempty(p.id)||approved.has(p.id)){err('review','invalid/duplicate theme entry');continue;}approved.set(p.id,p);}
   for(const t of themes){
    const p=approved.get(t.id);
    if(!p){err(t.id,'missing editorial review');continue;}
    if(p.fingerprint!==t.fingerprint||p.revision!==t.revision)err(t.id,'content changed: editorial review required');
    if(!nonempty(p.rationale)||!['editorial_baseline','editorial_review'].includes(p.status)||!exactKeys(p.criteria,criteria)||criteria.some(k=>p.criteria[k]!==true))err(t.id,'missing explicit editorial checklist or rationale');
    if(canonical(p.question_ids)!==canonical(t.question_ids))err(t.id,'main item snapshot changed: verify IDs and revision');
   }
   for(const id of approved.keys())if(!seenThemes.has(id))err(id,'obsolete review entry');
  }
 }
 return {errors,warnings,rows,themes};
}
module.exports={inspectBank,fingerprint,criteria};

if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const root=path.resolve(__dirname,'..');
 const load=file=>JSON.parse(fs.readFileSync(path.join(root,'data/psychology',file),'utf8'));
 try {
  const bank=load('psychology_tests.json');
  const report=process.argv.includes('--report');
  const result=inspectBank(bank,report?undefined:load('reflection_editorial_review.json'));
  for(const message of result.errors)console.error('ERROR '+message);
  for(const message of result.warnings)console.warn('REVIEW '+message);
  console.log(result.rows.length+' prompts; '+result.themes.length+' themes; '+result.errors.length+' errors; '+result.warnings.length+' editorial warnings.');
  if(report)console.log(JSON.stringify(result.themes,null,2));
  if(result.errors.length)process.exitCode=1;
 }catch(err){console.error('Reflection quality check failed:',err.message);process.exitCode=1;}
}
