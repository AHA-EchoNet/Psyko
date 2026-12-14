const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = name => JSON.parse(fs.readFileSync('data/psychology/' + name + '.json', 'utf8'));
function checkChoices(choices) {
  assert.ok(Array.isArray(choices) && choices.length >= 3);
  assert.equal(new Set(choices).size, choices.length);
  assert.ok(choices.every(v => typeof v === 'string' && v.trim()));
  assert.ok(choices.includes('Ønsker ikke å svare'));
}
test('all practice steps and path days provide valid selectable answers', () => {
  const exercises = read('psychology_exercises').exercises;
  const tools = read('cbt_tools').tools;
  const paths = read('psychology_paths').paths;
  for (const item of exercises) for (const step of item.steps) checkChoices(step.choices);
  for (const item of tools) {
    for (const step of item.steps) checkChoices(step.choices);
    assert.equal(item.reflection_choices.length, item.reflection_questions.length);
    for (const choices of item.reflection_choices) checkChoices(choices);
  }
  for (const path of paths) for (const day of path.days) {
    assert.ok(day.choice_question.trim());
    checkChoices(day.choices);
  }
  assert.ok(exercises.length >= 10 && tools.length >= 16);
  assert.ok(paths.reduce((n, p) => n + p.days.length, 0) >= 42);
});
test('advanced study questions have distinct choices, valid keys and explanations', () => {
  const projects = read('psykoakademiet').advanced_studies;
  const tasks = projects.flatMap(p => p.tasks);
  assert.ok(projects.length >= 12 && tasks.length >= 36);
  for (const item of tasks) {
    assert.ok(item.choice_prompt.trim().endsWith('?'));
    assert.equal(item.options.length, 3);
    assert.equal(new Set(item.options).size, 3);
    assert.ok(item.options.every(v => typeof v === 'string' && v.trim()));
    assert.ok(Number.isInteger(item.correct) && item.correct >= 0 && item.correct < item.options.length);
    assert.ok(item.feedback.trim() && item.criterion.trim());
  }
  const counts = [0, 1, 2].map(i => tasks.filter(t => t.correct === i).length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
});

test('each study chapter has an explained multiple-choice synthesis', () => {
  const chapters = read('psykoakademiet').study_program.chapters;
  assert.equal(chapters.length, 6);
  for (const chapter of chapters) {
    const task = chapter.reflection_choice;
    assert.ok(task.prompt.trim() && task.feedback.trim());
    assert.equal(task.options.length, 3);
    assert.equal(new Set(task.options).size, 3);
    assert.ok(task.options.every(v => typeof v === 'string' && v.trim()));
    assert.ok(Number.isInteger(task.correct) && task.correct >= 0 && task.correct < 3);
    assert.ok(chapter.reflection.trim());
  }
});

test('chapter mastery requires all modules and an up-to-date perfect exam', () => {
  const vm = require('node:vm');
  const source = fs.readFileSync('js/psychologyRoom.js','utf8');
  const start = source.indexOf('  function academyMastery(');
  const end = source.indexOf('  function getAcademyMastery(',start);
  assert.ok(start >= 0 && end > start);
  const mastery = vm.runInNewContext(source.slice(start,end)+'\nacademyMastery');
  const academy = read('psykoakademiet');
  const program = academy.study_program, exams = academy.chapter_exams;
  const all = new Set(program.chapters.flatMap(c=>c.module_ids));
  const passes = exams.map(e=>({type:'academy_exam_pass',source_id:e.id,score:e.questions.length,total:e.questions.length,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))}));
  assert.equal(mastery(program,exams,new Set(),passes).filter(a=>a.mastered).length,0);
  assert.equal(mastery(program,exams,all,[]).filter(a=>a.mastered).length,0);
  assert.equal(mastery(program,exams,all,passes).filter(a=>a.mastered).length,6);
  const partial=new Set(all);partial.delete(program.chapters[0].module_ids[0]);
  assert.equal(mastery(program,exams,partial,passes).filter(a=>a.mastered).length,5);
  const stale=passes.map((p,i)=>i===0?{...p,exam_signature:'obsolete'}:p);
  assert.equal(mastery(program,exams,all,stale).filter(a=>a.mastered).length,5);
  const wrong=passes.map((p,i)=>i===0?{...p,score:p.total-1}:p);
  assert.equal(mastery(program,exams,all,wrong).filter(a=>a.mastered).length,5);
  const reflections=passes.map(p=>({...p,type:'journal'}));
  assert.equal(mastery(program,exams,all,reflections).filter(a=>a.mastered).length,0);
});

test('program competency unlocks only for all six distinct mastered areas', () => {
  const vm=require('node:vm');
  const source=fs.readFileSync('js/psychologyRoom.js','utf8');
  const start=source.indexOf('  function academyProgramCompetency(');
  const end=source.indexOf('  function getAcademyProgramCompetency(',start);
  assert.ok(start>=0 && end>start);
  const calculate=vm.runInNewContext(source.slice(start,end)+'\nacademyProgramCompetency');
  const chapters=read('psykoakademiet').study_program.chapters;
  const all=chapters.map(c=>({chapter:c.chapter,total:c.module_ids.length,count:c.module_ids.length,passed:true,mastered:true}));
  const full=calculate(all);
  assert.equal(full.eligible,true);assert.equal(full.earned,6);assert.equal(full.modules,35);
  for(let n=0;n<6;n++){
    const rows=all.map((a,i)=>({...a,passed:i<n,mastered:i<n}));
    const state=calculate(rows);
    assert.equal(state.eligible,false);assert.equal(state.earned,n);
  }
  assert.equal(calculate(all.slice(1)).eligible,false);
  assert.equal(calculate([...all.slice(1),all[1]]).eligible,false);
  assert.equal(calculate(all.map((a,i)=>i===0?{...a,count:a.total-1}:a)).eligible,false);
  assert.equal(calculate(all.map((a,i)=>i===0?{...a,passed:false}:a)).eligible,false);
  assert.equal(calculate(null).eligible,false);
});

test('advanced badges require current perfect study and all linked modules', () => {
  const vm=require('node:vm');
  const source=fs.readFileSync('js/psychologyRoom.js','utf8');
  const start=source.indexOf('  function advancedStudySignature(');
  const end=source.indexOf('  function getAcademyAdvancedMastery(',start);
  assert.ok(start>=0 && end>start);
  const api=vm.runInNewContext(source.slice(start,end)+'\n({advancedStudySignature,academyAdvancedMastery})');
  const academy=read('psykoakademiet');
  const projects=academy.advanced_studies;
  const all=new Set(academy.modules.map(m=>m.id));
  const passes=projects.map(p=>({type:'academy_advanced_pass',source_id:p.id,study_signature:api.advancedStudySignature(p),score:p.tasks.length,total:p.tasks.length}));
  const count=(completed,records)=>api.academyAdvancedMastery(projects,completed,records).filter(m=>m.mastered).length;
  assert.equal(projects.length,12);
  assert.equal(count(all,passes),12);
  assert.equal(count(new Set(),passes),0);
  assert.equal(count(all,[]),0);
  for(let i=0;i<projects.length;i++){
    assert.equal(count(all,passes.filter((_,n)=>n!==i)),11);
    assert.equal(count(all,passes.map((p,n)=>n===i?{...p,study_signature:'stale'}:p)),11);
    assert.equal(count(all,passes.map((p,n)=>n===i?{...p,score:p.total-1}:p)),11);
    const partial=new Set(all);partial.delete(projects[i].module_ids[0]);
    assert.equal(api.academyAdvancedMastery(projects,partial,passes)[i].mastered,false);
  }
  assert.equal(count(all,passes.map(p=>({...p,type:'journal'}))),0);
  const revised=projects.map((p,i)=>i===0?{...p,scenario:p.scenario+' revised'}:p);
  assert.equal(api.academyAdvancedMastery(revised,all,passes)[0].passed,false);
});

test('competency profile separates unique voluntary practice from recorded achievements',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyCompetencyProfile('),end=source.indexOf('  function getAcademyCompetencyProfile(',start);
 const profile=vm.runInNewContext(source.slice(start,end)+'\nacademyCompetencyProfile');
 const a=read('psykoakademiet'),modules=a.modules,m=modules[0],q=m.questions[0];
 const areas=a.study_program.chapters.map(c=>({chapter:c.chapter,title:c.title,count:0,total:c.module_ids.length,passed:false,mastered:false}));
 const key=JSON.stringify(['recall',m.id,0,q.prompt,q.options,q.correct]),success=new Set([key,key,'unrelated']);
 const initial=profile(modules,areas,[],[],new Set());
 assert.equal(initial.areas.length,6);
 assert.equal(initial.levels.reduce((n,l)=>n+l.available,0),379);
 assert.equal(initial.levels.reduce((n,l)=>n+l.practiced,0),0);
 const result=profile(modules,areas,[{mastered:true},{mastered:false}],[{id:m.id,stage:2,total:5}],success);
 assert.equal(result.levels.find(l=>l.mode==='recall').practiced,1);
 assert.equal(result.levels.find(l=>l.mode==='transfer').practiced,0);
 assert.equal(result.advanced.earned,1);
 assert.equal(result.review.done,2);
 assert.equal(result.review.total,5);
 assert.equal(result.areas.find(a=>a.chapter===m.chapter).reviewStages,2);
 assert.equal(result.areas.filter(a=>a.mastered).length,0);
 assert.equal(result.areas.reduce((n,a)=>n+a.modules,0),0);
});

test('personal study plan prioritizes current review topics and ready exams, not private reflections',()=>{
  const vm=require('node:vm');
  const source=fs.readFileSync('js/psychologyRoom.js','utf8');
  const start=source.indexOf('  function academyLearningPlan(');
  const end=source.indexOf('  function getAcademyLearningPlan(',start);
  assert.ok(start>=0&&end>start);
  const plan=vm.runInNewContext(source.slice(start,end)+'\nacademyLearningPlan');
  const a=read('psykoakademiet'),p=a.study_program,modules=a.modules,exams=a.chapter_exams;
  const first=p.chapters[0],exam=exams.find(e=>e.id===first.exam_id);
  const all=new Set(modules.map(m=>m.id));
  const areas=(completed,passed)=>p.chapters.map(c=>({chapter:c.chapter,total:c.module_ids.length,count:c.module_ids.filter(id=>completed.has(id)).length,passed}));
  const empty=new Set(),fresh=plan(p,modules,exams,empty,areas(empty,false),new Map());
  assert.equal(fresh[0].kind,'module');assert.equal(fresh[0].id,first.module_ids[0]);
  assert.equal(fresh.length,4);
  const partial=new Set(first.module_ids),ready=plan(p,modules,exams,partial,areas(partial,false),new Map());
  assert.equal(ready[0].kind,'exam');assert.equal(ready[0].id,first.exam_id);
  const missed=exam.questions[0].module_id;
  const targeted=plan(p,modules,exams,partial,areas(partial,false),new Map([[exam.id,[missed,missed,'not-a-module']]]));
  assert.equal(targeted[0].kind,'review');assert.equal(targeted[0].id,missed);
  assert.equal(targeted.filter(x=>x.id===missed).length,1);
  assert.equal(targeted[1].kind,'exam');
  assert.equal(plan(p,modules,exams,all,areas(all,true),new Map()).length,0);
  assert.equal(plan(p,modules,exams,all,areas(all,true),new Map([['unknown',[missed]]])).length,0);
  assert.equal(plan(p,modules,exams,all,areas(all,true),new Map([[exam.id,[missed]]]))[0].id,missed);
});

test('all 35 Academy modules have unique applied practice questions',()=>{
 const a=read('psykoakademiet'),ids=new Set(),prompts=new Set(),positions=[0,0,0];
 assert.equal(a.modules.length,35);
 for(const m of a.modules){
  assert.equal(m.transfer_questions.length,2);
  for(const q of m.transfer_questions){
  assert.equal(q.source_module_id,m.id);
  assert.ok(q.id&&q.prompt.trim()&&!ids.has(q.id)&&!prompts.has(q.prompt));
  assert.ok(!m.questions.some(old=>old.prompt===q.prompt));
  ids.add(q.id);prompts.add(q.prompt);
  assert.equal(q.options.length,3);
  assert.equal(new Set(q.options).size,3);
  assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
  assert.equal(q.feedback.length,3);
  assert.ok(q.feedback.every(x=>typeof x==='string'&&x.trim()));
  assert.equal(q.editorial_state,'draft_not_independently_reviewed');
  positions[q.correct]++;
  }
 }
 assert.equal(ids.size,70);
 assert.ok(Math.max(...positions)-Math.min(...positions)<=1);
});

test('critical analysis covers all 35 modules without changing original or application questions',()=>{
 const a=read('psykoakademiet'),ids=new Set(),prompts=new Set(),positions=[0,0,0];
 assert.equal(a.modules.length,35);
 for(const m of a.modules){
  assert.equal(m.critical_questions.length,3);
  for(const q of m.critical_questions){
  assert.equal(q.source_module_id,m.id);
  assert.ok(q.id&&q.prompt.trim()&&!ids.has(q.id)&&!prompts.has(q.prompt));
  assert.ok(![...m.questions,...m.transfer_questions].some(old=>old.prompt===q.prompt||old.id===q.id));
  ids.add(q.id);prompts.add(q.prompt);
  assert.equal(q.options.length,3);
  assert.equal(new Set(q.options).size,3);
  assert.ok(q.options.every(x=>typeof x==='string'&&x.trim()));
  assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
  assert.equal(q.feedback.length,3);
  assert.ok(q.feedback.every(x=>typeof x==='string'&&x.trim()));
  assert.equal(q.editorial_state,'draft_not_independently_reviewed');
  positions[q.correct]++;
  }
 }
 assert.equal(ids.size,105);
 assert.equal(a.modules.filter(m=>m.critical_questions.length===3).length,35);
 assert.ok(Math.max(...positions)-Math.min(...positions)<=1);
});

test('spaced review honors five sequential due intervals and current question identity',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academySpacedReview('),end=source.indexOf('  function getAcademySpacedReview(',start);
 assert.ok(start>=0&&end>start);
 const calculate=vm.runInNewContext(source.slice(start,end)+'\nacademySpacedReview');
 const module=read('psykoakademiet').modules[0],day=86400000,base=Date.parse('2026-01-01T00:00:00Z');
 const rows=[{type:'academy_lesson',source_id:module.id,created_at:new Date(base).toISOString()}];
 const state=now=>calculate([module],rows,now)[0];
 assert.equal(calculate([module],[],base).length,0);
 assert.equal(state(base).due,false);
 let previous=base;
 for(const [i,interval] of [1,3,7,14,30].entries()){
  const due=previous+interval*day;
  assert.equal(state(due-1).due,false);
  assert.equal(state(due).due,true);
  const record={type:'academy_spaced_review',source_id:module.id,stage:i+1,review_signature:state(due).signature,created_at:new Date(due).toISOString()};
  rows.push({...record,created_at:new Date(due-1).toISOString()});
  assert.equal(state(due).stage,i);
  rows.push(record,record);
  assert.equal(state(due).stage,i+1);
  previous=due;
 }
 assert.equal(state(previous).dueAt,null);
 assert.equal(state(previous+100*day).due,false);
 const revised={...module,transfer_questions:[{...module.transfer_questions[0],prompt:'Revised prompt'}]};
 assert.equal(calculate([revised],rows,previous)[0].stage,0);
 assert.equal(calculate([module],[{...rows[0],type:'journal'}],previous).length,0);
});

test('five distinct spaced questions per module preserve legacy completion and validate stage-specific content',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academySpacedReview('),end=source.indexOf('  function getAcademySpacedReview(',start);
 const api=vm.runInNewContext(source.slice(start,end)+'\n({academySpacedReview,academySpacedQuestions,academyReviewSignature})');
 const modules=read('psykoakademiet').modules,day=86400000,base=Date.parse('2026-01-01T00:00:00Z');
 for(const m of modules){
  const pool=api.academySpacedQuestions(m);
  assert.equal(pool.length,5,m.id);
  assert.equal(new Set(pool.map(q=>q.id)).size,5,m.id);
  assert.equal(new Set(pool.map(q=>q.prompt)).size,5,m.id);
  const rows=[{type:'academy_lesson',source_id:m.id,created_at:new Date(base).toISOString()}];
  const legacy=api.academyReviewSignature(pool[0]);
  let previous=base;
  for(const [i,interval] of [1,3,7,14,30].entries()){
   const now=previous+interval*day;
   const state=api.academySpacedReview([m],rows,now)[0];
   assert.equal(state.stage,i,m.id);
   assert.equal(state.question.id,pool[i].id,m.id);
   assert.equal(state.due,true,m.id);
   rows.push({type:'academy_spaced_review',source_id:m.id,stage:i+1,review_signature:i<2?legacy:state.signature,created_at:new Date(now).toISOString()});
   previous=now;
  }
  assert.equal(api.academySpacedReview([m],rows,previous)[0].stage,5,m.id);
  const wrong=rows.map((row,i)=>i===3?{...row,review_signature:'invalid'}:row);
  assert.equal(api.academySpacedReview([m],wrong,previous)[0].stage,2,m.id);
  const revised={...m,critical_questions:[{...m.critical_questions[0],prompt:'Changed critical question'}]};
  assert.equal(api.academySpacedReview([revised],rows,previous)[0].stage,2,m.id);
 }
});

test('topic profile resolves only canonical curriculum links and separates practice from completion',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyTopicProfile('),end=source.indexOf('  function getAcademyTopicProfile(',start);
 const profile=vm.runInNewContext(source.slice(start,end)+'\nacademyTopicProfile');
 const a=read('psykoakademiet'),theories=read('psychology_theories').theories,phenomena=read('psychology_phenomena').phenomena;
 const m=a.modules[0],q=m.questions[0],success=new Set([JSON.stringify(['recall',m.id,0,q.prompt,q.options,q.correct])]);
 const rows=profile(a.modules,theories,phenomena,new Set([m.id]),[{id:m.id,stage:2,total:5}],success);
 assert.equal(rows.length,35);
 assert.equal(new Set(rows.map(r=>r.theory?.id)).size,35);
 assert.equal(rows.filter(r=>r.theory).length,35);
 assert.equal(rows.filter(r=>r.phenomenon).length,9);
 assert.equal(rows.filter(r=>r.completed).length,1);
 assert.equal(rows.reduce((n,r)=>n+r.levels.reduce((s,l)=>s+l.available,0),0),379);
 assert.equal(rows[0].levels[0].practiced,1);
 assert.equal(rows[0].reviewStage,2);
 assert.equal(rows[0].reviewTotal,5);
 const missing=profile([{...m,theory:'unknown',phenomenon:'unknown'}],theories,phenomena,new Set(),[],new Set());
 assert.equal(missing[0].theory,null);
 assert.equal(missing[0].phenomenon,null);
 assert.equal(missing[0].completed,false);
});

 test('theory comparison questions have unique links, types and balanced keys',()=>{
 const a=read('psykoakademiet'),ids=new Set(),prompts=new Set(),positions=[0,0,0];
 const theories=new Set(read('psychology_theories').theories.map(t=>t.id));
 for(const m of a.modules){
  assert.equal(m.comparison_questions?.length,3);
  assert.deepEqual(m.comparison_questions.slice(1).map(q=>q.comparison_type),['empirical','synthesis']);
  for(const q of m.comparison_questions){
   assert.equal(q.source_module_id,m.id);assert.equal(q.target_theory,m.comparison.target_theory);assert.ok(theories.has(q.target_theory));
   assert.ok(q.id&&q.prompt.trim()&&!ids.has(q.id)&&!prompts.has(q.prompt));
   assert.ok(![...m.questions,...m.transfer_questions,...m.critical_questions].some(old=>old.id===q.id||old.prompt===q.prompt));
   ids.add(q.id);prompts.add(q.prompt);assert.equal(q.options.length,3);assert.equal(new Set(q.options).size,3);assert.ok(q.options.every(o=>o.trim()));
   assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);assert.equal(q.feedback.length,3);assert.ok(q.feedback.every(f=>f.trim()));
   assert.equal(q.editorial_state,'draft_not_independently_reviewed');positions[q.correct]++;
  }
 }
 assert.equal(ids.size,105);assert.deepEqual(positions,[35,35,35]);
 assert.equal(a.modules.filter(m=>m.comparison_questions?.length===3).length,35);
});

 test('level exams cover all four banks by chapter, unlock sequentially and preserve legacy credentials',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyLevelExams('),end=source.indexOf('  function getAcademyLevelStatus(',start);
 const {build,status}=vm.runInNewContext(source.slice(start,end)+'\n({build:academyLevelExams,status:academyLevelStatus})');
 const a=read('psykoakademiet'),exams=build(a.study_program,a.modules);
 assert.equal(exams.length,24);assert.equal(new Set(exams.map(e=>e.id)).size,24);assert.equal(exams.reduce((n,e)=>n+e.questions.length,0),379);
 assert.equal(exams.filter(e=>e.level==='recall').reduce((n,e)=>n+e.questions.length,0),99);
 assert.equal(exams.filter(e=>e.level==='transfer').reduce((n,e)=>n+e.questions.length,0),70);
 for(const field of ['critical','comparison'])assert.equal(exams.filter(e=>e.level===field).reduce((n,e)=>n+e.questions.length,0),105);
 const pass=e=>({type:'academy_exam_pass',source_id:e.id,score:e.questions.length,total:e.questions.length,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))});
 const legacy={...pass(exams[0]),source_id:a.study_program.chapters[0].exam_id};
 let rows=status(exams,[legacy]);assert.equal(rows.filter(r=>r.unlocked).length,6);assert.equal(rows.filter(r=>r.passed).length,0);
 rows=status(exams,[pass(exams[1])]);assert.equal(rows[1].recorded,true);assert.equal(rows[1].unlocked,false);assert.equal(rows[1].passed,false);
 rows=status(exams,[pass(exams[0]),{...pass(exams[1]),score:0}]);assert.equal(rows[0].passed,true);assert.equal(rows[1].unlocked,true);assert.equal(rows[1].passed,false);assert.equal(rows[2].unlocked,false);
 rows=status(exams,exams.map(pass));assert.equal(rows.filter(r=>r.passed).length,24);
 const changed=exams.map((e,i)=>i?e:{...e,questions:[{...e.questions[0],prompt:'Revised question'},...e.questions.slice(1)]});
 rows=status(changed,exams.map(pass));assert.equal(rows[0].passed,false);assert.equal(rows[1].unlocked,false);assert.equal(rows.filter(r=>r.passed).length,20);
 assert.equal(status(exams,[{...pass(exams[0]),exam_signature:'bad'}])[0].passed,false);
 const incomplete=build(a.study_program,a.modules.map((m,i)=>i?m:{...m,questions:[]}));assert.equal(status(incomplete,[])[0].available,false);
 });

test('competency atlas derives 24 badges and ten aggregate proofs only from valid current passes',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyLevelExams('),end=source.indexOf('  function getAcademyLevelStatus(',start);
 const atlasStart=source.indexOf('  function academyCompetencyAtlas('),atlasEnd=source.indexOf('  function getAcademyCompetencyAtlas(',atlasStart);
 const {build,status,atlas}=vm.runInNewContext(source.slice(start,end)+source.slice(atlasStart,atlasEnd)+'\n({build:academyLevelExams,status:academyLevelStatus,atlas:academyCompetencyAtlas})');
 const a=read('psykoakademiet'),exams=build(a.study_program,a.modules);
 const pass=e=>({type:'academy_exam_pass',source_id:e.id,score:e.questions.length,total:e.questions.length,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))});
 let state=atlas(status(exams,[]));
 assert.equal(state.available,true);assert.equal(state.badges.length,24);assert.equal(state.areas.length,6);assert.equal(state.levels.length,4);assert.equal(state.earned,0);
 assert.equal(new Set([...state.badges,...state.areas,...state.levels].map(r=>r.id)).size,34);
 state=atlas(status(exams,exams.slice(0,4).map(pass)));
 assert.equal(state.earned,4);assert.equal(state.areas.filter(r=>r.passed).length,1);assert.equal(state.levels.filter(r=>r.passed).length,0);
 state=atlas(status(exams,exams.filter(e=>e.rank===1).map(pass)));
 assert.equal(state.earned,6);assert.equal(state.areas.filter(r=>r.passed).length,0);assert.equal(state.levels.filter(r=>r.passed).length,1);
 state=atlas(status(exams,exams.map(pass)));
 assert.equal(state.earned,24);assert.equal(state.areas.filter(r=>r.passed).length,6);assert.equal(state.levels.filter(r=>r.passed).length,4);
 const revised=exams.map((e,i)=>i===0?{...e,questions:[{...e.questions[0],prompt:'Revised question'},...e.questions.slice(1)]}:e);
 state=atlas(status(revised,exams.map(pass)));assert.equal(state.earned,20);assert.equal(state.areas.filter(r=>r.passed).length,5);assert.equal(state.levels.filter(r=>r.passed).length,0);
 assert.equal(atlas(status(exams,[]).slice(1)).available,false);
 const duplicate=status(exams,[]);duplicate[1]=duplicate[0];assert.equal(atlas(duplicate).available,false);
 state=atlas(status(exams,[]).map((r,i)=>i===1?{...r,available:true,unlocked:true,passed:true}:r));assert.equal(state.earned,0);
});

test('education journey derives the main proof and next steps without changing any credential',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const part=(a,b)=>source.slice(source.indexOf('  function '+a+'('),source.indexOf('  function '+b+'('));
 const {build,status,atlas,journey}=vm.runInNewContext(part('academyLevelExams','getAcademyLevelStatus')+part('academyCompetencyAtlas','getAcademyCompetencyAtlas')+part('academyEducationJourney','getAcademyEducationJourney')+'\n({build:academyLevelExams,status:academyLevelStatus,atlas:academyCompetencyAtlas,journey:academyEducationJourney})');
 const a=read('psykoakademiet'),exams=build(a.study_program,a.modules);
 const pass=e=>({type:'academy_exam_pass',source_id:e.id,score:e.questions.length,total:e.questions.length,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))});
 const state=records=>journey(atlas(status(exams,records)));
 let j=state([]);assert.equal(j.available,true);assert.equal(j.eligible,false);assert.equal(j.questions,379);assert.equal(j.passedQuestions,0);assert.equal(j.next.length,6);assert.ok(j.next.every(r=>r.rank===1));
 j=state([pass(exams[0])]);assert.equal(j.earned,1);assert.equal(j.passedQuestions,exams[0].questions.length);assert.equal(j.next.length,6);assert.ok(j.next.some(r=>r.id===exams[1].id));
 j=state(exams.slice(0,4).map(pass));assert.equal(j.areaCount,1);assert.equal(j.next.length,5);assert.equal(j.eligible,false);
 j=state(exams.slice(0,23).map(pass));assert.equal(j.earned,23);assert.equal(j.eligible,false);assert.equal(j.next.length,1);
 j=state(exams.map(pass));assert.equal(j.eligible,true);assert.equal(j.areaCount,6);assert.equal(j.levelCount,4);assert.equal(j.passedQuestions,379);assert.equal(j.next.length,0);
 assert.equal(journey(atlas(status(exams,[]).slice(1))).available,false);
 const records=exams.map(pass),before=JSON.stringify(records);state(records);assert.equal(JSON.stringify(records),before);
});

test('six specializations resolve canonical modules and require current mastered studies',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academySpecializationDefinitions('),end=source.indexOf('  function getAcademySpecializations(',start);
 const {defs,status}=vm.runInNewContext(source.slice(start,end)+'\n({defs:academySpecializationDefinitions,status:academySpecializationStatus})');
 const a=read('psykoakademiet'),d=defs(),all=new Set(a.modules.map(m=>m.id));
 const mastery=a.advanced_studies.map(p=>({id:p.id,mastered:true,passed:true,count:p.module_ids.length,total:p.module_ids.length}));
 let rows=status(d,a.modules,a.advanced_studies,new Set(),[]);
 assert.equal(rows.length,6);assert.ok(rows.every(r=>r.available&&!r.eligible));
 assert.ok(rows.every(r=>r.modules.length===new Set(r.modules.map(m=>m.id)).size&&r.studies.length>=2));
 assert.equal(new Set(rows.flatMap(r=>r.studies.map(p=>p.id))).size,12);
 rows=status(d,a.modules,a.advanced_studies,all,[]);assert.ok(rows.every(r=>!r.eligible));
 rows=status(d,a.modules,a.advanced_studies,new Set(),mastery);assert.ok(rows.every(r=>!r.eligible));
 rows=status(d,a.modules,a.advanced_studies,all,mastery);assert.equal(rows.filter(r=>r.eligible).length,6);
 const incomplete=new Set(all);incomplete.delete('metode');
 rows=status(d,a.modules,a.advanced_studies,incomplete,mastery);assert.equal(rows.find(r=>r.id==='methods').eligible,false);
 rows=status(d,a.modules,a.advanced_studies.filter(p=>p.id!=='measurement'),all,mastery);assert.equal(rows.find(r=>r.id==='methods').available,false);
 rows=status(d,a.modules,a.advanced_studies,all,mastery.map(m=>m.id==='measurement'?{...m,passed:false}:m));assert.equal(rows.find(r=>r.id==='methods').eligible,false);
 assert.equal(status(d,[...a.modules,a.modules[0]],a.advanced_studies,all,mastery).length,0);
});

test('specialization finals contain sixty new linked questions and require full prerequisites',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const part=(a,b)=>source.slice(source.indexOf('  function '+a+'('),source.indexOf('  function '+b+'('));
 const {defs,status,exams,finals}=vm.runInNewContext(part('academySpecializationDefinitions','getAcademySpecializations')+part('academySpecializationFinalExams','getAcademySpecializationFinalStatus')+'\n({defs:academySpecializationDefinitions,status:academySpecializationStatus,exams:academySpecializationFinalExams,finals:academySpecializationFinalStatus})');
 const a=read('psykoakademiet'),all=new Set(a.modules.map(m=>m.id)),mastery=a.advanced_studies.map(p=>({id:p.id,mastered:true,passed:true,count:p.module_ids.length,total:p.module_ids.length}));
 const paths=status(defs(),a.modules,a.advanced_studies,all,mastery),bank=exams();
 assert.equal(bank.length,6);const qs=bank.flatMap(e=>e.questions);assert.equal(qs.length,60);assert.equal(new Set(qs.map(q=>q.id)).size,60);assert.equal(new Set(qs.map(q=>q.prompt)).size,60);assert.equal(new Set(bank.map(e=>e.specialization)).size,6);
 const old=new Set(a.modules.flatMap(m=>[...m.questions,...m.transfer_questions,...m.critical_questions,...m.comparison_questions].map(q=>q.prompt)));
 const keys=[0,0,0];for(const q of qs){assert.ok(!old.has(q.prompt));assert.equal(q.feedback.length,3);assert.ok(q.feedback.every(f=>f.trim()));assert.equal(q.editorial_state,'draft_not_independently_reviewed');keys[q.correct]++;}
 assert.deepEqual(keys,[20,20,20]);
 const pass=e=>({type:'academy_exam_pass',source_id:e.id,score:e.questions.length,total:e.questions.length,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))});
 assert.ok(finals(bank,paths,[]).every(r=>r.available&&r.unlocked&&!r.passed));
 assert.ok(finals(bank,paths,bank.map(pass)).every(r=>r.passed));
 assert.ok(finals(bank,paths.map(p=>({...p,eligible:false})),bank.map(pass)).every(r=>!r.unlocked&&!r.passed));
 assert.equal(finals(bank,paths,[{...pass(bank[0]),score:9}])[0].passed,false);
 assert.equal(finals(bank,paths,[{...pass(bank[0]),exam_signature:'old'}])[0].passed,false);
});

test('specialization insignia awards require a valid final pass and preserve preparatory status',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academySpecializationAwards('),end=source.indexOf('  function getAcademySpecializationAwards(',start);
 const awards=vm.runInNewContext(source.slice(start,end)+'\nacademySpecializationAwards');
 const ids=['cognitive','development','social','personality','clinical','methods'];
 const paths=ids.map(id=>({id,title:id,available:true,eligible:true}));
 const finals=ids.map(id=>({id:'specialization_final_'+id,specialization:id,available:true,unlocked:true,passed:true,total:10}));
 let rows=awards(paths,finals);assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.id)).size,6);assert.ok(rows.every(r=>r.passed));
 rows=awards(paths,finals.map(f=>({...f,passed:false})));assert.ok(rows.every(r=>r.prepared&&!r.passed));
 rows=awards(paths.map(p=>({...p,eligible:false})),finals);assert.ok(rows.every(r=>!r.passed));
 rows=awards(paths,[...finals,finals[0]]);assert.equal(rows[0].available,false);assert.equal(rows.filter(r=>r.passed).length,5);
 rows=awards(paths,finals.slice(1));assert.equal(rows[0].passed,false);
 rows=awards(paths,finals.map((f,i)=>i?f:{...f,total:9}));assert.equal(rows[0].passed,false);
});

test('research academy pilot validates curriculum, exact passes and sequential unlocking',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchCurriculum('),end=source.indexOf('  function getAcademyResearchStatus(',start);
 const {courses,status}=vm.runInNewContext(source.slice(start,end)+'\n({courses:academyResearchCurriculum,status:academyResearchStatus})');
 const a=read('psykoakademiet'),bank=courses(),qs=bank.flatMap(c=>c.exam.questions);
 assert.equal(bank.length,8);assert.equal(qs.length,40);assert.equal(new Set(qs.map(q=>q.id)).size,40);
 assert.equal(new Set(qs.map(q=>q.prompt)).size,40);assert.ok(qs.every(q=>q.feedback.length===3&&q.editorial_state==='draft_not_independently_reviewed'));
 const pass=c=>({type:'academy_exam_pass',source_id:c.exam.id,score:5,total:5,exam_signature:JSON.stringify(c.exam.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))});
 let rows=status(bank,a.modules,[]);assert.equal(rows[0].unlocked,true);assert.equal(rows[1].unlocked,false);
 rows=status(bank,a.modules,[pass(bank[1])]);assert.equal(rows[1].passed,false);
 rows=status(bank,a.modules,[pass(bank[0])]);assert.equal(rows[0].passed,true);assert.equal(rows[1].unlocked,true);
 rows=status(bank,a.modules,bank.map(pass));assert.ok(rows.every(r=>r.passed));
 const keys=[0,0,0];for(const q of qs)keys[q.correct]++;assert.deepEqual(keys,[14,13,13]);
 assert.equal(rows.filter(r=>r.passed).length,8);
 rows=status(bank,a.modules,bank.slice(0,2).map(pass));assert.equal(rows[2].unlocked,true);assert.equal(rows[3].unlocked,false);
 rows=status(bank,a.modules,bank.slice(0,4).map(pass));assert.equal(rows[4].unlocked,true);assert.equal(rows[5].unlocked,false);
 rows=status(bank,a.modules,bank.slice(0,5).map(pass));assert.equal(rows[5].unlocked,true);assert.equal(rows[5].passed,false);
 for(let n=0;n<bank.length;n++){rows=status(bank,a.modules,bank.slice(0,n).map(pass));assert.equal(rows.filter(r=>r.passed).length,n);assert.equal(rows[n].unlocked,true);assert.ok(rows.slice(n+1).every(r=>!r.unlocked));}
 rows=status(bank,a.modules,[...bank.slice(0,6).map(pass),{...pass(bank[6]),score:4},pass(bank[7])]);assert.equal(rows[6].passed,false);assert.equal(rows[7].unlocked,false);assert.equal(rows[7].passed,false);
 rows=status(bank,a.modules,[{...pass(bank[0]),exam_signature:'stale'},pass(bank[1])]);assert.ok(rows.every(r=>!r.passed));
 rows=status(bank,a.modules.filter(m=>m.id!=='metode'),bank.map(pass));assert.equal(rows[0].available,false);assert.equal(rows[1].unlocked,false);
});

test('research capstone requires all eight current course passes and exact final signature',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchCurriculum('),end=source.indexOf('  function getAcademyResearchCapstoneStatus(',start);
 const {courses,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({courses:academyResearchCurriculum,exam:academyResearchCapstone,status:academyResearchCapstoneStatus})');
 const bank=courses(),project=exam(),modules=read('psykoakademiet').modules,qs=project.questions;
 const pass=e=>({type:'academy_exam_pass',source_id:e.id,score:e.questions.length,total:e.questions.length,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))});
 const records=bank.map(c=>pass(c.exam)),final=pass(project);
 assert.equal(qs.length,12);assert.equal(new Set(qs.map(q=>q.course)).size,8);
 assert.equal(new Set([...bank.flatMap(c=>c.exam.questions),...qs].map(q=>q.id)).size,52);
 assert.ok(qs.every(q=>q.editorial_state==='draft_not_independently_reviewed'));
 const keys=[0,0,0];qs.forEach(q=>keys[q.correct]++);assert.deepEqual(keys,[4,4,4]);
 assert.equal(status(bank,modules,[],project).unlocked,false);
 for(let i=0;i<8;i++){const s=status(bank,modules,[...records.filter((_,j)=>i!==j),final],project);assert.equal(s.unlocked,false);assert.equal(s.passed,false);}
 assert.equal(status(bank,modules,records,project).unlocked,true);
 assert.equal(status(bank,modules,records,project).passed,false);
 assert.equal(status(bank,modules,[...records,{...final,score:11}],project).passed,false);
 assert.equal(status(bank,modules,[...records,{...final,exam_signature:'stale'}],project).passed,false);
 assert.equal(status(bank,modules,[...records,final],project).passed,true);
 assert.equal(status(bank,modules,[...records,final],{...project,questions:qs.slice(1)}).available,false);
 assert.equal(status(bank,modules.filter(m=>m.id!=='metode'),[...records,final],project).passed,false);
});

test('advanced research laboratory reproduces data and tests model parameters and optional award',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchLabModel('),end=source.indexOf('  function getAcademyResearchLabStatus(',start);
 const {model,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchLabModel,exam:academyResearchLabExam,status:academyResearchLabStatus})');
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 for(const n of [20,40,80])for(const e of [0,2,4])for(const sd of [2,4,6])for(const offset of [0,2])for(const seed of [1,2,3,4,5]){
   const r=model(n,e,sd,offset,seed);assert.equal(r.control.length,n);assert.equal(r.treatment.length,n);
   assert.ok([...r.control,...r.treatment].every(Number.isFinite));close(r.difference,r.treatmentMean-r.controlMean);close(r.se,sd*Math.sqrt(2/n));close(r.upper-r.lower,2*1.959963984540054*r.se);close(r.target,e+offset);
   assert.equal(JSON.stringify(r),JSON.stringify(model(n,e,sd,offset,seed)));
 }
 const a=model(20,0,4,0,1),b=model(80,0,4,0,1);close(a.se,2*b.se);
 const shifted=model(20,0,4,2,1);close(shifted.difference-a.difference,2);assert.notEqual(model(20,0,4,0,2).difference,a.difference);
 assert.equal(model(0,0,4,0,1),null);assert.equal(model(20,0,4,0,0),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:6,total:6,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(status({passed:false},modules,[pass],e).passed,false);
 assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:5}],e).passed,false);
 assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);
 assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('statistical analysis workshop validates regression, group inference, histogram and award gating',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchAnalysisDescribe('),end=source.indexOf('  function getAcademyResearchAnalysisStatus(',start);
 const {describe,reg,pairs,pvalue,groups,hist,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({describe:researchAnalysisDescribe,reg:researchAnalysisRegression,pairs:researchAnalysisPairs,pvalue:researchAnalysisTwoSidedP,groups:researchAnalysisGroups,hist:researchAnalysisHistogram,exam:academyResearchAnalysisExam,status:academyResearchAnalysisStatus})');
 const close=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t);
 for(const n of [20,40,80])for(const slope of [-1,0,1])for(const noise of [0,1,3])for(const seed of [1,2,3,4,5]){
   const r=pairs(n,slope,noise,seed);assert.equal(r.x.length,n);assert.equal(r.y.length,n);assert.equal(JSON.stringify(r),JSON.stringify(pairs(n,slope,noise,seed)));
   if(noise===0&&slope===0)assert.equal(r.fit,null);else{assert.ok(Math.abs(r.fit.r)<=1);close(r.fit.r2,r.fit.r**2);}
   if(noise===0&&slope!==0){close(r.fit.slope,slope);close(r.fit.r,slope);}
 }
 assert.equal(reg([1,1],[2,3]),null);assert.equal(describe([1]),null);assert.equal(pairs(3,1,1,1),null);
 const g=groups([8,12,16],[11,15,19],4);close(g.d,.75);close(g.difference,3);close(pvalue(1.959963984540054),.05,1e-6);close(pvalue(-2),pvalue(2));assert.ok(pvalue(3)<pvalue(2));
 assert.equal(groups([1,2],[2,3],0),null);assert.equal(groups([1,1],[2,2],4).d,null);
 const h=hist([1,2,3],[2,3,4]);assert.equal(h.a.reduce((s,v)=>s+v,0),3);assert.equal(h.b.reduce((s,v)=>s+v,0),3);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(e.questions.length,9);assert.equal(new Set(e.questions.map(q=>q.id)).size,9);
 assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('qualitative research lab allows multiple interpretive codes and gates methodology award',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchQualitativeData('),end=source.indexOf('  function getAcademyResearchQualitativeStatus(',start);
 const {data,selection,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({data:academyResearchQualitativeData,selection:researchQualitativeSelection,exam:academyResearchQualitativeExam,status:academyResearchQualitativeStatus})');
 const d=data();assert.equal(d.excerpts.length,6);assert.equal(d.codes.length,6);assert.equal(d.themes.length,3);assert.equal(new Set(d.excerpts.map(e=>e.speaker)).size,5);
 for(const e of d.excerpts)for(let mask=0;mask<64;mask++){
   const codes=d.codes.filter((c,i)=>mask&(1<<i)).map(c=>c.id),r=selection(d,{[e.id]:codes});
   assert.equal(r.covered,Number(codes.length>0));assert.equal(r.rows.find(x=>x.id===e.id).notes.length,codes.length);assert.equal(r.counts.reduce((a,c)=>a+c.count,0),codes.length);
 }
 assert.equal(selection(d,{q01:['effort','effort']}),null);assert.equal(selection(d,{q99:[]}),null);assert.equal(selection(d,{q01:['unknown']}),null);
 assert.ok(d.themes.every(t=>t.evidence.every(id=>d.excerpts.some(e=>e.id===id))));
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(e.questions.length,9);const keys=[0,0,0];e.questions.forEach(q=>keys[q.correct]++);assert.deepEqual(keys,[3,3,3]);
 assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('mixed methods laboratory validates integration matrix and assessment gating',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchMixedData('),end=source.indexOf('  function getAcademyResearchMixedStatus(',start);
 const {data,selection,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({data:academyResearchMixedData,selection:researchMixedSelection,exam:academyResearchMixedExam,status:academyResearchMixedStatus})');
 const d=data(),opts=['',...d.relations.map(r=>r.id)];assert.equal(d.designs.length,3);assert.equal(d.rows.length,4);
 for(const a of opts)for(const b of opts)for(const c of opts)for(const e of opts){
   const values=[a,b,c,e],r=selection(d,Object.fromEntries(d.rows.map((x,i)=>[x.id,values[i]])));
   assert.equal(r.covered,values.filter(Boolean).length);assert.equal(r.matched,d.rows.filter((x,i)=>values[i]===x.relation).length);
 }
 assert.equal(selection(d,{m01:'unknown'}),null);assert.equal(selection(d,{m99:''}),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(e.questions.length,9);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('psychometrics workshop reverses scores, calculates alpha and protects award prerequisites',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchPsychometricModel('),end=source.indexOf('  function getAcademyResearchPsychometricsStatus(',start);
 const {model,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchPsychometricModel,exam:academyResearchPsychometricsExam,status:academyResearchPsychometricsStatus})');
 for(const reverse of [false,true])for(const weak of [false,true])for(const omit of [false,true]){
   const r=model(reverse,weak,omit);assert.equal(r.scored.length,8);assert.equal(r.active.length,omit?3:4);
   assert.ok(r.scored.every(row=>row.every(v=>Number.isInteger(v)&&v>=1&&v<=5)));
   assert.ok(r.totals.every((v,i)=>v===r.scored[i].reduce((s,x)=>s+x,0)));assert.ok(r.alpha<=1+1e-10);
   assert.ok(r.itemTotal.every(x=>x.r===null||Math.abs(x.r)<=1));
 }
 assert.ok(model(true,false,false).alpha>model(false,false,false).alpha);assert.ok(model(true,false,false).alpha>model(true,true,false).alpha);
 assert.equal(JSON.stringify(model(true,true,true).scored),JSON.stringify(model(true,false,true).scored));assert.equal(model(1,false,false),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(e.questions.length,9);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('causal research lab distinguishes confounding, mediation, moderation and collider selection',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchCausalModel('),end=source.indexOf('  function getAcademyResearchCausalStatus(',start);
 const {model,data,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchCausalModel,data:academyResearchCausalData,exam:academyResearchCausalExam,status:academyResearchCausalStatus})');
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 for(const m of data())for(const s of [0,1,2])for(const a of [false,true]){
   const r=model(m.id,s,a);assert.ok([r.observed,r.target,r.comparison].every(Number.isFinite));
   if(m.id==='confound'){close(r.observed,2+.9*s);close(r.comparison,a?2:r.observed);}
   if(m.id==='mediation'){close(r.target,2+1.5*s);close(r.comparison,a?2:r.target);}
   if(m.id==='moderation'){close(r.target,2+s/2);close(r.comparison,a?2+s:2);}
   if(m.id==='collider'){close(r.target,0);close(r.comparison,a?.5-1/(2-.4*s):0);}
 }
 assert.equal(model('unknown',1,true),null);assert.equal(model('confound',3,true),null);assert.equal(model('confound',1,1),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(e.questions.length,9);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('replication laboratory computes power, selective publication and preserves gated award',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchReplicationModel('),end=source.indexOf('  function getAcademyResearchReplicationStatus(',start);
 const {model,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchReplicationModel,exam:academyResearchReplicationExam,status:academyResearchReplicationStatus})');
 for(const n of [20,50,100,200])for(const e of [0,.2,.5,.8])for(const a of [.05,.01])for(const seed of [1,2,3,4,5]){
   const r=model(n,e,a,seed);assert.ok(r.power>=0&&r.power<=1);assert.ok(r.positive<=r.significant&&r.significant<=1000);
   assert.equal(JSON.stringify(r),JSON.stringify(model(n,e,a,seed)));if(e===0)assert.equal(r.power,a);
 }
 assert.ok(model(200,.5,.05,1).power>model(20,.5,.05,1).power);
 assert.ok(model(50,.5,.05,1).power>model(50,.5,.01,1).power);
 assert.ok(Math.abs(model(50,0,.05,1).falsePositiveAny-.6415140775914581)<1e-9);
 assert.equal(model(1,.5,.05,1),null);assert.equal(model(50,.5,.05,0),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 assert.equal(e.questions.length,9);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('Bayes laboratory updates beta distributions and preserves exact assessment gating',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchBayesCDF('),end=source.indexOf('  function getAcademyResearchBayesStatus(',start);
 const {model,cdf,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchBayesModel,cdf:researchBayesCDF,exam:academyResearchBayesExam,status:academyResearchBayesStatus})');
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 for(const p of ['uniform','skeptical','optimistic'])for(const n of [0,10,20,40])for(let k=0;k<=n;k++){
   const r=model(p,n,k);close(r.mean,(r.prior[0]+k)/(r.prior[0]+r.prior[1]+n));close(cdf(r.lower,...r.posterior),.025);close(cdf(r.upper,...r.posterior),.975);assert.ok(r.above>=0&&r.above<=1);
   assert.ok(r.grid.every(x=>[x.prior,x.posterior,x.likelihood].every(Number.isFinite)));
 }
 close(model('uniform',0,0).above,.5);close(model('uniform',10,7).mean,8/12);close(model('uniform',0,0).lower,.025);close(model('uniform',0,0).upper,.975);
 assert.equal(model('unknown',10,7),null);assert.equal(model('uniform',10,11),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 const keys=[0,0,0];e.questions.forEach(q=>keys[q.correct]++);assert.deepEqual(keys,[3,3,3]);
 assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('meta analysis workshop computes inverse variance weights, heterogeneity and exact gated award',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchMetaModel('),end=source.indexOf('  function getAcademyResearchMetaStatus(',start);
 const {model,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchMetaModel,exam:academyResearchMetaExam,status:academyResearchMetaStatus})');
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 for(const h of [0,1,2])for(const method of ['common','random'])for(let omit=0;omit<=6;omit++){
   const r=model(h,method,omit);assert.equal(r.studies.length,omit?5:6);assert.ok(r.lower<r.mean&&r.mean<r.upper);assert.ok(r.i2>=0&&r.i2<=1&&r.tau2>=0);
   close(r.studies.reduce((s,x)=>s+x.weight,0),1);close(r.mean,r.studies.reduce((s,x)=>s+x.weight*x.effect,0));
   assert.equal(r.df,r.studies.length-1);assert.ok(r.studies.every(s=>s.id!==omit));
 }
 const r=model(1,'common',0);close(r.studies[0].weight/r.studies[1].weight,(.18/.12)**2);assert.ok(model(1,'random',0).se>r.se);
 close(model(0,'random',0).tau2,0);close(model(0,'random',0).mean,model(0,'common',0).mean);
 assert.equal(model(3,'common',0),null);assert.equal(model(1,'unknown',0),null);assert.equal(model(1,'random',7),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 const keys=[0,0,0];e.questions.forEach(q=>keys[q.correct]++);assert.deepEqual(keys,[3,3,3]);
 assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('publication workshop validates peer review decisions and exact assessment gating',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchPublicationData('),end=source.indexOf('  function getAcademyResearchPublicationStatus(',start);
 const {data,review,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({data:academyResearchPublicationData,review:researchPublicationReview,exam:academyResearchPublicationExam,status:academyResearchPublicationStatus})');
 const d=data();assert.equal(d.sections.length,4);assert.equal(d.reviews.length,4);
 for(const a of [null,0,1,2])for(const b of [null,0,1,2])for(const c of [null,0,1,2])for(const e of [null,0,1,2]){
   const values=[a,b,c,e],r=review(d,Object.fromEntries(d.reviews.map((x,i)=>[x.id,values[i]])));
   assert.equal(r.answered,values.filter(x=>x!==null).length);assert.equal(r.matched,d.reviews.filter((x,i)=>values[i]===x.correct).length);
 }
 assert.equal(review(d,{r1:3}),null);assert.equal(review(d,{unknown:0}),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 const keys=[0,0,0];e.questions.forEach(q=>keys[q.correct]++);assert.deepEqual(keys,[3,3,3]);
 assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

test('research studio gates project stages and verifies analysis and final award',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchStudioData('),end=source.indexOf('  function getAcademyResearchStudioStatus(',start);
 const {data,progress,analysis,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({data:academyResearchStudioData,progress:researchStudioProgress,analysis:researchStudioAnalysis,exam:academyResearchStudioExam,status:academyResearchStudioStatus})');
 const d=data(),keys=d.stages.map(s=>s.correct);assert.equal(keys.length,7);
 for(let n=0;n<=7;n++){const r=progress(d,keys.slice(0,n));assert.equal(r.complete,n);assert.equal(r.records.length,n);assert.equal(r.finished,n===7);if(n<7)for(let k=0;k<3;k++)assert.equal(progress(d,[...keys.slice(0,n),k]).complete,n+Number(k===keys[n]));}
 assert.equal(progress(d,[0,0]),null);assert.equal(progress(d,[3]),null);
 const a=analysis(d.groups);assert.equal(a.difference,2.25);assert.ok(a.lower<0&&a.upper>0);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:12,total:12,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};
 const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[4,4,4]);
 assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);
 assert.equal(status({passed:true},modules,[{...pass,score:11}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);
 assert.equal(status({passed:true},modules,[pass],e).passed,true);assert.equal(status({passed:true},[],[pass],e).passed,false);
});

 test('research studio reproducibility report is gated and numerically traceable',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchStudioData('),end=source.indexOf('  function academyResearchStudioExam(',start);
 const {data,report,questions}=vm.runInNewContext(source.slice(start,end)+'\n({data:academyResearchStudioData,report:researchStudioReport,questions:researchStudioAuditQuestions})');
 const d=data(),keys=d.stages.map(s=>s.correct);for(let n=0;n<keys.length;n++)assert.equal(report(d,keys.slice(0,n)),null);
 const r=JSON.parse(JSON.stringify(report(d,keys)));assert.equal(r.status,'synthetic_teaching_example');assert.deepEqual(r.data,{retrieval:[8,10,12,13,14,16,18,19],reread:[8,9,10,11,12,13,14,15]});
 const a=r.results;assert.deepEqual(a.means,[13.75,11.5]);assert.deepEqual(a.sampleVariances,[14.5,6]);assert.equal(a.difference,2.25);assert.ok(Math.abs(a.df-11.9461928934)<1e-8);assert.equal(a.criticalDf,11);assert.ok(Math.abs(a.confidenceInterval[0]+1.2732953562)<1e-8);assert.ok(Math.abs(a.confidenceInterval[1]-5.7732953562)<1e-8);assert.equal(r.decisions.length,7);assert.equal(r.methodReferences.length,3);
 const q=questions(),counts=[0,0,0];assert.equal(q.length,6);assert.equal(new Set(q.map(x=>x.id)).size,6);for(const x of q){assert.equal(new Set(x.options).size,3);assert.equal(x.feedback.length,3);counts[x.correct]++;}assert.deepEqual(counts,[2,2,2]);
 });

 test('independent research design protocols and exam enforce coherent choices and prerequisite',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function academyResearchDesignProjects('),end=source.indexOf('  function getAcademyResearchDesignStatus(',start);
 const {projects,exam,plan,status}=vm.runInNewContext(source.slice(start,end)+'\n({projects:academyResearchDesignProjects,exam:academyResearchDesignExam,plan:researchDesignPlan,status:academyResearchDesignStatus})');
 const ps=projects();assert.equal(ps.length,3);assert.equal(new Set(ps.map(p=>p.id)).size,3);
 for(const p of ps){assert.equal(p.steps.length,5);const keys=p.steps.map(s=>s.correct);assert.equal(plan(p,[]),null);assert.equal(plan(p,Array(5)),null);assert.equal(plan(p,[-1,...keys.slice(1)]),null);let readyCount=0;for(let n=0;n<243;n++){let x=n;const answers=Array.from({length:5},()=>{const v=x%3;x=Math.floor(x/3);return v;});const r=plan(p,answers);assert.equal(r.score,answers.filter((v,i)=>v===keys[i]).length);assert.equal(r.ready,r.score===5);if(r.ready)readyCount++;}assert.equal(readyCount,1);const r=plan(p,keys);assert.equal(r.protocol.status,'synthetic_protocol_no_data');assert.equal(r.protocol.decisions.length,5);}
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[3,3,3]);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);assert.equal(status({passed:true},modules,[pass],e).passed,true);
 });

 test('statistical simulation models known variance, reproducibility, power and prerequisite',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');
 const start=source.indexOf('  function researchSimulationCdf('),end=source.indexOf('  function getAcademyResearchSimulationStatus(',start);
 const {model,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({model:researchSimulationModel,exam:academyResearchSimulationExam,status:academyResearchSimulationStatus})');
 assert.equal(model(0,.5,0),null);assert.equal(model(25,NaN,0),null);assert.equal(model(25,.5,3),null);
 for(const n of [10,25,50,100,200])for(const e of [0,.2,.5,.8])for(const noise of [0,.5,1,2]){const r=model(n,e,noise);assert.equal(r.trials,2000);assert.equal(r.variance,1+noise*noise);assert.equal(r.se,Math.sqrt(2*r.variance/n));assert.ok(r.theoreticalPower>=.04999&&r.theoreticalPower<=1);assert.ok(Math.abs(r.simulatedPower-r.theoreticalPower)<=4*r.mcse+.003);assert.ok(Math.abs(r.coverage-.95)<.03);assert.ok(Math.abs(r.meanEstimate-e)<4*r.se/Math.sqrt(r.trials));assert.deepEqual(model(n,e,noise),r);}
 assert.ok(Math.abs(model(25,0,0).theoreticalPower-.05)<1e-6);assert.equal(model(100,.5,0).se,model(25,.5,0).se/2);assert.ok(model(100,.5,0).theoreticalPower>model(25,.5,0).theoreticalPower);assert.ok(model(25,.5,1).theoreticalPower<model(25,.5,0).theoreticalPower);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[3,3,3]);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);assert.equal(status({passed:true},modules,[pass],e).passed,true);
 });

 test('research critical lab tests multiplicity, reporting selection and certification',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');const cdfStart=source.indexOf('  function researchSimulationCdf('),cdfEnd=source.indexOf('  function researchSimulationModel(',cdfStart),start=source.indexOf('  function researchCriticalModel('),end=source.indexOf('  function getAcademyResearchCriticalStatus(',start);
 const {model,cases,score,exam,status}=vm.runInNewContext(source.slice(cdfStart,cdfEnd)+source.slice(start,end)+'\n({model:researchCriticalModel,cases:researchCriticalCases,score:researchCriticalScore,exam:academyResearchCriticalExam,status:academyResearchCriticalStatus})');
 assert.equal(model(0,.05,'all'),null);assert.equal(model(20,.2,'all'),null);assert.equal(model(20,.05,'other'),null);
 for(const m of [1,5,10,20,50])for(const a of [.01,.05]){const x=model(m,a,'all'),y=model(m,a,'positive');assert.equal(x.tests,4000*m);assert.equal(x.shown,x.tests);assert.equal(x.rawSim,y.rawSim);assert.equal(x.adjustedSim,y.adjustedSim);assert.equal(x.allMean,y.allMean);assert.ok(Math.abs(x.allMean)<.06);assert.ok(y.shown>0&&y.shownMean>1.9&&y.shown<x.shown);assert.ok(x.adjustedRisk<=a+1e-12&&x.adjustedSim<=x.rawSim);for(const [actual,theory] of [[x.rawSim,x.rawRisk],[x.adjustedSim,x.adjustedRisk]])assert.ok(Math.abs(actual-theory)<4*Math.sqrt(theory*(1-theory)/4000)+.003);}
 const cs=cases(),keys=cs.map(c=>c.correct);assert.equal(cs.length,6);assert.equal(score(keys,cs).ready,true);assert.equal(score([0,0,0,0,0,0],cs).ready,false);assert.equal(score([],cs),null);assert.equal(score(Array(6),cs),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[3,3,3]);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);assert.equal(status({passed:true},modules,[pass],e).passed,true);
 });

 test('philosophy lab distinguishes model fit, decisions and certification',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');const start=source.indexOf('  function researchPhilosophyLessons('),end=source.indexOf('  function getAcademyResearchPhilosophyStatus(',start);
 const {lessons,cases,model,compare,score,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({lessons:researchPhilosophyLessons,cases:researchPhilosophyCases,model:researchPhilosophyModel,compare:researchPhilosophyCompare,score:researchPhilosophyScore,exam:academyResearchPhilosophyExam,status:academyResearchPhilosophyStatus})');
 assert.equal(lessons().length,5);assert.equal(new Set(lessons().map(l=>l.source)).size,5);const ids=model().conditions.map(c=>c.id);assert.equal(compare([]).preferred,null);assert.equal(compare(['baseline']).preferred,'tie');assert.equal(compare(['interrupt']).preferred,'a');assert.equal(compare(['unknown']),null);assert.equal(compare(['baseline','baseline']),null);assert.equal(compare(Array(1)),null);
 for(let mask=0;mask<8;mask++){const selected=ids.filter((id,i)=>mask&(1<<i)),r=compare(selected);assert.equal(r.complete,mask===7);assert.equal(r.rows.length,selected.length);assert.equal(r.a,model().conditions.filter(c=>selected.includes(c.id)).reduce((a,c)=>a+(c.a-c.observed)**2,0));assert.equal(r.b,model().conditions.filter(c=>selected.includes(c.id)).reduce((a,c)=>a+(c.b-c.observed)**2,0));}
 const r=compare(ids);assert.equal(r.a,8);assert.equal(r.b,648);assert.equal(r.preferred,'a');const cs=cases(),keys=cs.map(c=>c.correct);assert.equal(cs.length,6);let ready=0;for(let k=0;k<729;k++){let n=k;const a=Array.from({length:6},()=>{const v=n%3;n=Math.floor(n/3);return v;});const s=score(a,cs);assert.equal(s.score,a.filter((v,i)=>v===keys[i]).length);if(s.ready)ready++;}assert.equal(ready,1);assert.equal(score(Array(6),cs),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[3,3,3]);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);assert.equal(status({passed:true},modules,[pass],e).passed,true);
 });

 test('theory development distinguishes hypothetical mechanisms, predictions and certification',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');const start=source.indexOf('  function researchTheoryTopics('),end=source.indexOf('  function getAcademyResearchTheoryStatus(',start);
 const {topics,predict,plan,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({topics:researchTheoryTopics,predict:researchTheoryPrediction,plan:researchTheoryPlan,exam:academyResearchTheoryExam,status:academyResearchTheoryStatus})');
 const ts=topics();assert.equal(ts.length,3);assert.equal(new Set(ts.map(t=>t.id)).size,3);for(const t of ts){assert.equal(t.steps.length,5);const keys=t.steps.map(s=>s.correct);let ready=0;for(let k=0;k<243;k++){let n=k;const a=Array.from({length:5},()=>{const v=n%3;n=Math.floor(n/3);return v;});const r=plan(t,a);assert.equal(r.score,a.filter((v,i)=>v===keys[i]).length);if(r.ready)ready++;}assert.equal(ready,1);assert.equal(plan(t,Array(5)),null);assert.equal(plan(t,keys).protocol.status,'hypothetical_teaching_model');}
 for(const a of [0,.25,.5,.75,1])for(const b of [0,.25,.5,.75,1])for(const x of [0,1,2]){const r=predict(a,b,x);assert.equal(r.mediator,a*x);assert.equal(r.indirect,a*b*x);assert.equal(r.alternative,b*x);assert.ok(r.indirect<=r.alternative);}
 assert.equal(predict(.5,.5,2).indirect,.5);assert.equal(predict(.5,.5,2).alternative,1);assert.equal(predict(1,.5,2).indirect,1);assert.equal(predict(NaN,.5,2),null);assert.equal(predict(.5,.5,3),null);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[3,3,3]);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);assert.equal(status({passed:true},modules,[pass],e).passed,true);
 });

 test('research library has unique source records, search, practice and certification',()=>{
 const vm=require('node:vm'),source=fs.readFileSync('js/psychologyRoom.js','utf8');const start=source.indexOf('  function researchLibraryEntries('),end=source.indexOf('  function getAcademyResearchLibraryStatus(',start);
 const {entries,core,filter,progress,exam,status}=vm.runInNewContext(source.slice(start,end)+'\n({entries:researchLibraryEntries,core:researchLibraryCoreEntries,filter:researchLibraryFilter,progress:researchLibraryProgress,exam:academyResearchLibraryExam,status:academyResearchLibraryStatus})');
 const es=entries(),base=core(es);assert.equal(es.length,200);assert.equal(base.length,5);assert.deepEqual(Array.from(base,e=>e.id),['asch1956','tversky1974','loftus1974','roediger2006','osc2015']);for(const key of ['id','doi','source'])assert.equal(new Set(es.map(e=>e[key].toLowerCase())).size,200);for(const e of es){assert.ok(/^10\./.test(e.doi));assert.ok(e.source.startsWith('https://'));for(const key of ['authors','title','journal','question','method','finding','limits','verification'])assert.ok(e[key]);assert.equal(e.quiz.options.length,3);assert.equal(e.quiz.feedback.length,3);assert.equal(filter(es,e.doi,'all').length,1);}
 assert.equal(filter(es,'  KARPICKE  ','all').length,1);assert.equal(filter(es,'','Hukommelsespsykologi').length,2);assert.equal(filter(es,'Asch','Metaforskning').length,0);assert.equal(filter(es,'zzzz','all').length,0);assert.equal(progress(es,{}).ready,false);let ready=0;for(let i=0;i<243;i++){let n=i;const a={};for(const e of base){a[e.id]=n%3;n=Math.floor(n/3);}const r=progress(base,a);assert.equal(r.score,base.filter(e=>a[e.id]===e.quiz.correct).length);if(r.ready){ready++;assert.equal(progress(es,a).ready,false);}}assert.equal(ready,1);assert.equal(filter(es,'','Utviklingspsykologi').length,3);assert.equal(filter(es,'Watts','all').length,1);assert.equal(filter(es,'','Tilknytningspsykologi').length,2);for(const f of ['Emosjonspsykologi','Personlighetspsykologi','Motivasjonspsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Ainsworth','all').length,1);for(const f of ['Nevropsykologi','Bevissthetsforskning','Persepsjonspsykologi','Nevroplastisitet'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'McGurk','all').length,1);assert.equal(filter(es,'','Psykoterapiforskning').length,2);for(const f of ['Helsepsykologi','Klinisk psykologi','Psykiatrisk epidemiologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'PHQ-9','all').length,1);for(const f of ['Arbeidspsykologi','Organisasjonspsykologi','Gruppepsykologi','Sosial identitet','Kulturpsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Edmondson','all').length,1);for(const f of ['Moralpsykologi','Empatiforskning','Altruismeforskning','Rettferdighetspsykologi','Politisk psykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Batson','all').length,1);for(const f of ['Eksistensiell psykologi','Positiv psykologi','Livstilfredshetsforskning','Meningsforskning','Resiliensforskning'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Steger','all').length,1);for(const f of ['Kreativitetspsykologi','Intelligensforskning','Problemløsningspsykologi','Metakognisjon','Ekspertiseutvikling'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Macnamara','all').length,1);for(const f of ['Evolusjonspsykologi','Atferdsgenetikk','Temperamentsforskning','Komparativ psykologi','Aldringspsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Polderman','all').length,1);for(const f of ['Søvnpsykologi','Drømmeforskning','Døgnrytmeforskning','Stressforskning','Psykofysiologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Siclari','all').length,1);for(const f of ['Læringspsykologi','Pedagogisk psykologi','Leseutvikling','Matematikkangst','Selvregulert læring'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Dunlosky','all').length,1);for(const f of ['Vitnepsykologi','Rettspsykologi','Avhørspsykologi','Kriminalpsykologi','Risikovurderingsforskning'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Wixted','all').length,1);for(const f of ['Miljøpsykologi','Arkitekturpsykologi','Trafikkpsykologi','Human factors','Ergonomisk psykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Berman','all').length,1);for(const f of ['Mediepsykologi','Cyberpsykologi','Reklamepsykologi','Forbrukerpsykologi','Økonomisk psykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Suler','all').length,1);for(const f of ['Familiepsykologi','Parpsykologi','Foreldrepsykologi','Søskenpsykologi','Intergenerasjonell psykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Pinquart','all').length,1);for(const f of ['Idrettspsykologi','Prestasjonspsykologi','Konkurransepsykologi','Treningspsykologi','Restitusjonspsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Lochbaum','all').length,1);for(const f of ['Religionspsykologi','Spiritualitetsforskning','Dødspsykologi','Sorgpsykologi','Krisepsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Pargament','all').length,1);for(const f of ['Traumepsykologi','Tilgivelsespsykologi','Konfliktpsykologi','Fredspsykologi','Forsoningspsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Brewin','all').length,1);for(const f of ['Tidspsykologi','Vanepsykologi','Selvkontroll','Prokrastineringsforskning','Atferdsendringspsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Lally','all').length,1);assert.equal(filter(es,'','Språkpsykologi').length,2);for(const f of ['Tospråklighetsforskning','Lesepsykologi','Skrivepsykologi','Narrativ psykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Kutas','all').length,1);for(const f of ['Estetisk psykologi','Kunstpsykologi','Musikkpsykologi','Humorpsykologi','Lekpsykologi'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Bolwerk','all').length,1);for(const f of ['Seksualpsykologi','Kjønnspsykologi','Tiltrekningspsykologi','Intimitetspsykologi','Ensomhetsforskning'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Hawkley','all').length,1);for(const f of ['Tillitspsykologi','Sjalusipsykologi','Vennskapspsykologi','Avvisningspsykologi','Sosial eksklusjon'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Hartgerink','all').length,1);for(const f of ['Skampsykologi','Skyldpsykologi','Stolthetspsykologi','Misunnelsespsykologi','Takknemlighetsforskning'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Choi','all').length,2);assert.equal(filter(es,'Hyewon Choi','all')[0].id,'choi2025');for(const f of ['Oppmerksomhetspsykologi','Eksekutive funksjoner','Kognitiv belastning','Arbeidsminneforskning','Prospektiv hukommelse'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Miyake','all').length,1);assert.equal(filter(es,'','Beslutningspsykologi').length,2);for(const f of ['Risikopersepsjon','Attribusjonspsykologi','Kontrafaktisk tenkning','Kognitiv dissonans'])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Slovic','all').length,1);for(const f of ["Heuristikkforskning","Overkonfidens","Bekreftelsesskjevhet","Etterpåklokskap","Illusorisk sannhet"])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Gigerenzer','all').length,1);for(const f of ["Sosial sammenligning","Selvfølelsespsykologi","Mestringstro","Selvmedfølelse","Selvpresentasjon"])assert.equal(filter(es,'',f).length,1);assert.equal(filter(es,'Sowislo','all').length,1);for(const f of ['Identitetspsykologi','Selvbevissthet','Autentisitetsforskning','Selvbestemmelse','Psykologisk autonomi'])assert.equal(filter(es,'',f).length,1);for(const f of ['Tilhørighetspsykologi','Sosial støtte','Mellommenneskelig avhengighet','Relasjonell mobilitet','Kollektiv mestringstro'])assert.equal(filter(es,'',f).length,1);for(const f of ['Kommunikasjonspsykologi','Samtalepsykologi','Selvavsløring','Perspektivtaking','Mellommenneskelig responsivitet'])assert.equal(filter(es,'',f).length,1);for(const f of ['Mentalisering','Sosial kognisjon','Mental tilstandstilskrivning','Emosjonsgjenkjenning','Mellommenneskelig nøyaktighet'])assert.equal(filter(es,'',f).length,1);for(const f of ['Stereotypiforskning','Fordomspsykologi','Implisitte holdninger','Dehumanisering','Intergruppeangst'])assert.equal(filter(es,'',f).length,1);for(const f of ['Overtalelsespsykologi','Holdningsendring','Psykologisk reaktans','Sosial påvirkning','Inokulasjonsteori'])assert.equal(filter(es,'',f).length,1);for(const f of ['Gruppepolarisering','Gruppetenkning','Sosial loffing','Sosial fasilitering','Kollektiv beslutningspsykologi'])assert.equal(filter(es,'',f).length,1);for(const f of ['Lederskapspsykologi','Maktpsykologi','Autoritetspsykologi','Statuspsykologi','Dominanspsykologi'])assert.equal(filter(es,'',f).length,1);for(const f of ['Aggresjonspsykologi','Fiendtlig attribusjon','Hevnpsykologi','Moralsk frakobling','Prososial atferd'])assert.equal(filter(es,'',f).length,1);for(const f of ['Samarbeidspsykologi','Gjensidighet','Forhandlingspsykologi','Sosial dilemmaforskning','Kollektiv intelligens'])assert.equal(filter(es,'',f).length,1);for(const f of ["Tilgivelse i nære relasjoner","Behovsbasert forsoning","Tillitsreparasjon","Relasjonell rettferdighet","Konflikttransformasjon"])assert.equal(filter(es,'',f).length,1);assert.equal(progress(es,Object.fromEntries(es.map(e=>[e.id,e.quiz.correct]))).ready,true);
 const e=exam(),modules=read('psykoakademiet').modules,pass={type:'academy_exam_pass',source_id:e.id,score:9,total:9,exam_signature:JSON.stringify(e.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]))};const counts=[0,0,0];e.questions.forEach(q=>counts[q.correct]++);assert.deepEqual(counts,[3,3,3]);assert.equal(status({passed:false},modules,[pass],e).passed,false);assert.equal(status({passed:true},modules,[],e).unlocked,true);assert.equal(status({passed:true},modules,[{...pass,score:8}],e).passed,false);assert.equal(status({passed:true},modules,[{...pass,exam_signature:'old'}],e).passed,false);assert.equal(status({passed:true},modules,[pass],e).passed,true);
 });

test('research library milestone audit preserves baseline and validates every current record', () => {
 const raw = fs.readFileSync('js/psychologyRoom.js','utf8');
 const part = raw.slice(raw.indexOf('  function researchLibraryEntries(){return '),raw.indexOf('  function researchLibraryCoreEntries('));
 const entries = JSON.parse(part.slice(part.indexOf('['),part.lastIndexOf(']')+1));
 const audit = read('research_library_audit');
 const norm = v => String(v).normalize('NFC').trim().toLowerCase();
 for (const key of ['id','doi','source','title']) assert.equal(new Set(entries.map(e=>norm(e[key]))).size,entries.length,key);
 for (const e of entries) {
  for(const key of ['id','authors','title','field','journal','doi','source','verification','question','method','finding','limits']) assert.ok(typeof e[key]==='string' && e[key].trim(),e.id+' '+key);
  assert.ok(Number.isInteger(e.year)); assert.match(e.doi,/^10\.\d{4,9}\/\S+$/i);
  assert.match(e.source,/^https?:\/\/[^/]+\/.+/);
  assert.ok(e.quiz.prompt.trim()); assert.equal(e.quiz.options.length,3); assert.equal(e.quiz.feedback.length,3);
  assert.ok(Number.isInteger(e.quiz.correct)&&e.quiz.correct>=0&&e.quiz.correct<=2);
  for(const values of [e.quiz.options,e.quiz.feedback]){assert.ok(values.every(v=>typeof v==='string'&&v.trim()));assert.equal(new Set(values.map(norm)).size,3);}
 }
 assert.equal(audit.records.length,audit.summary.records);
 assert.equal(new Set(audit.records.map(r=>r.id)).size,audit.records.length);
 for(const row of audit.records) {
  const entry=entries.find(e=>e.id===row.id); assert.ok(entry,row.id);
  assert.equal(norm(entry.doi),norm(row.doi));assert.equal(row.structure,'passed');
  assert.ok(['matched','pending'].includes(row.bibliographic_recheck));
  assert.ok(['pending','reviewed'].includes(row.fulltext_review));
  if(row.bibliographic_recheck==='matched') assert.ok(row.recheck.sources.length&&row.recheck.note.trim());
 }
 assert.equal(audit.records.filter(r=>r.bibliographic_recheck==='matched').length,audit.summary.bibliographic_rechecked);
 assert.equal(audit.records.filter(r=>r.bibliographic_recheck==='pending').length,audit.summary.bibliographic_pending);
 assert.equal(audit.records.filter(r=>r.fulltext_review==='pending').length,audit.summary.fulltext_pending);
});

test('research library audit classifies designs separately from evidence and fulltext verification', () => {
 const audit=read('research_library_audit');
 assert.ok(audit.schema_version>=2);
 const classified=audit.records.filter(r=>r.classification);
 assert.equal(classified.length,audit.summary.classified);
 assert.equal(audit.records.length-classified.length,audit.summary.classification_pending);
 for(const r of classified){
  const c=r.classification;
  assert.ok(Object.hasOwn(audit.taxonomy.design,c.design),r.id);
  assert.ok(Object.hasOwn(audit.taxonomy.evidence_type,c.evidence_type),r.id);
  assert.ok(['provisional','fulltext_confirmed'].includes(c.status),r.id);
  assert.ok(typeof c.basis==='string'&&c.basis.trim(),r.id);
  assert.ok(Array.isArray(c.tags)&&c.tags.length&&new Set(c.tags).size===c.tags.length&&c.tags.every(x=>typeof x==='string'&&x.trim()),r.id);
  if(c.status==='fulltext_confirmed')assert.equal(r.fulltext_review,'reviewed');
 }
 for(const key of ['design','evidence_type']){
  const actual={};
  for(const r of classified){const k=r.classification[key];actual[k]=(actual[k]||0)+1;}
  assert.deepEqual(actual,audit.summary[key+'_counts']);
 }
 const ids=new Set(audit.records.map(r=>r.id));
 for(const link of audit.research_links){assert.ok(ids.has(link.from)&&ids.has(link.to)&&link.from!==link.to);assert.ok(link.relation&&link.note&&link.source.startsWith('https://'));}
});
