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
  assert.equal(m.transfer_questions.length,1);
  const q=m.transfer_questions[0];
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
 assert.ok(Math.max(...positions)-Math.min(...positions)<=1);
});

test('critical analysis covers all 35 modules without changing original or application questions',()=>{
 const a=read('psykoakademiet'),ids=new Set(),prompts=new Set(),positions=[0,0,0];
 assert.equal(a.modules.length,35);
 for(const m of a.modules){
  assert.equal(m.critical_questions.length,1);
  const q=m.critical_questions[0];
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
