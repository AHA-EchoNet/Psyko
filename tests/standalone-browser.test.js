const assert = require('node:assert/strict');
const {test,before,after} = require('node:test');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium,webkit,devices} = require('playwright');
const root=path.resolve(__dirname,'..');
let server,origin;
async function openDirectory(page){
 await page.locator('[data-psych-nav="home"]').click();
 await page.locator('[data-room-directory]').click();
}

before(async()=>{
 server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{
   const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'};
   res.setHeader('content-type',(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');
   res.end(await fs.readFile(file));
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));});
for(const [name,engine,options] of [
 ['desktop Chromium',chromium,{viewport:{width:1440,height:900}}],
 ['mobile Chromium',chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
 ['iPad WebKit',webkit,devices['iPad Pro 11']]
]){
 test(name+' standalone navigation and local notes',async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext(options);
   const page=await context.newPage();
   const errors=[],failed=[],external=[];
   page.on('pageerror',e=>errors.push(String(e)));
   page.on('response',r=>{if(r.status()>=400)failed.push(r.url());});
   await page.route(/^https?:\/\//,route=>{if(!route.request().url().startsWith(origin+'/')){external.push(route.request().url());return route.abort();}return route.continue();});
   await page.goto(origin+'/');
   await page.locator('#psychologyRoomTitle').waitFor({state:'visible'});
   assert.equal(await page.locator('#psychologyRoomTitle').innerText(),'Psyko');
   assert.equal(await page.title(),'Psyko');
   assert.equal(await page.locator('.psyko-portals button').count(),4);
   await page.locator('[data-room-directory]').click();
   assert.equal(await page.locator('.psyko-workspace-group').count(),4);
   assert.equal(await page.locator('[data-workspace-id]').count(),17);
   assert.equal(await page.locator('[data-workspace-id]').evaluateAll(els=>new Set(els.map(el=>el.dataset.workspaceId)).size),17);
   const originalViewport=page.viewportSize();
   // Check the new branded chrome and personal launcher across five viewport widths.
   for(const width of [320,390,768,1024,1440]){
     await page.setViewportSize({width,height:originalViewport.height});
     await page.locator('[data-psych-nav="profile"]').click();
     const chrome=await page.evaluate(()=>{
       const nav=document.querySelector('.psychology-room-footer');
       const header=document.querySelector('.psychology-room-header');
       const buttons=[...nav.querySelectorAll('button')];
       const bounds=nav.getBoundingClientRect();
       const within=(el,container)=>{if(!el)return false;const a=el.getBoundingClientRect(),b=container.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;};
       const actions=[...document.querySelectorAll('.psychology-room-personal-overview .psychology-room-inner-actions button')];
       const stats=[...document.querySelectorAll('.psychology-room-personal-overview .psychology-room-inner-stats > div')];
       return {
         navCount:buttons.length,
         navFits:bounds.left>=-1&&bounds.right<=innerWidth+1&&bounds.bottom<=innerHeight+2,
         targets:buttons.every(b=>b.getBoundingClientRect().height>=44&&b.getBoundingClientRect().width>=44&&within(b,nav)),
         labels:buttons.every(b=>within(b.lastElementChild,b)&&within(b.querySelector('.psyko-nav-mark'),b)&&parseFloat(getComputedStyle(b).fontSize)>=10.5),
         logo:within(header.querySelector('.psychology-room-header-logo img'),header),
         actions:actions.length===7&&actions.every(b=>b.getBoundingClientRect().height>=44&&b.scrollWidth<=b.clientWidth+1&&within(b.querySelector('.psyko-activity-mark'),b)),
         stats:stats.length===3&&stats.every(b=>b.scrollWidth<=b.clientWidth+1),
         noOverflow:document.documentElement.scrollWidth<=innerWidth+2
       };
     });
     assert.deepEqual(chrome,{navCount:6,navFits:true,targets:true,labels:true,logo:true,actions:true,stats:true,noOverflow:true},'branded touch chrome and overview at '+width+'px');
     await openDirectory(page);
   }
   await page.setViewportSize(originalViewport);

   for(const width of [320,390,768,1024,1440]){
     await page.setViewportSize({width,height:originalViewport.height});
     const layout=await page.locator('.psyko-workspace-tile').evaluateAll(tiles=>{
       const boxes=tiles.map(t=>t.getBoundingClientRect());
       const contained=tiles.every(t=>{
         const outer=t.getBoundingClientRect(),copy=t.querySelector('.psyko-workspace-copy'),text=copy.getBoundingClientRect();
         return outer.width>0&&outer.height>=44&&text.left>=outer.left&&text.right<=outer.right+1&&text.bottom<=outer.bottom+1&&copy.scrollWidth<=copy.clientWidth+1;
       });
       const disjoint=boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1));
       return {contained,disjoint,overflow:document.documentElement.scrollWidth>innerWidth+2};
     });
     assert.deepEqual(layout,{contained:true,disjoint:true,overflow:false},'workspace layout at '+width+'px');
   }
   await page.setViewportSize(originalViewport);
   for(const id of ['phenomena','theories','academy','library','knowledge','lab','workbench','relationships','tools','exercises','paths','journal','tests','profile','inner-map','life','development']){
     const mark=await page.locator('[data-workspace-id="'+id+'"] .psyko-workspace-icon').innerHTML();
     await page.locator('[data-workspace-id="'+id+'"]').click();
     assert.equal(await page.locator('.psykorom-app').getAttribute('data-active-workspace'),id);
     assert.ok(await page.locator('[data-current-workspace]').isVisible());
     assert.equal(await page.locator('.psyko-current-mark').innerHTML(),mark);
     assert.equal(await page.locator('[data-workspace-id]').count(),0,'destination opens: '+id);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'no overflow in '+id);
     await openDirectory(page);
     assert.ok(await page.locator('[data-current-workspace]').isHidden());
   }
   assert.equal(await page.locator('.psyko-workspace-icon svg').count(),17);
   assert.equal(await page.locator('.psychology-room-hero').count(),0);
   assert.equal(await page.locator('.psychology-room-header-logo img').evaluate(img=>img.complete&&img.naturalWidth>0),true);
   assert.equal(await page.locator('.psychology-room-header .psychology-room-kicker').count(),0);
   assert.equal(await page.locator('.psychology-room-footer .psyko-nav-mark').count(),6);
   assert.equal(await page.locator('[data-psych-nav="home"] img').getAttribute('src'),'psyko-mark.svg');
   for(const [section,id] of [['phenomena','phenomena'],['practice','tools'],['theories','theories'],['academy','academy'],['profile','profile']]){
     const mark=await page.locator('[data-workspace-id="'+id+'"] .psyko-workspace-icon').innerHTML();
     assert.equal(await page.locator('[data-psych-nav="'+section+'"] .psyko-nav-mark').innerHTML(),mark);
   }
   const navTargets=await page.locator('.psychology-room-footer button').evaluateAll(buttons=>buttons.map(b=>({width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height})));
   assert.ok(navTargets.every(b=>b.width>=44&&b.height>=44),'persistent navigation touch targets');

   const palette=await page.locator('.psykorom-app').evaluate(el=>{
     const tile=el.querySelector('.psyko-workspace-tile');
     const style=getComputedStyle(tile);
     return {background:style.backgroundColor,foreground:style.color,appBackground:getComputedStyle(el.querySelector('.psychology-room-panel')).backgroundColor};
   });
   assert.equal(palette.background,'rgba(0, 0, 0, 0)');
   assert.equal(palette.foreground,'rgb(241, 245, 251)');
   assert.equal(palette.appBackground,'rgb(13, 20, 32)');

   assert.equal(await page.locator('[role="dialog"],[aria-modal],.psychology-room-close,#open-room').count(),0,'no modal or close launcher');
   assert.equal(await page.locator('main#psykorom-content').count(),1);
   assert.equal(await page.locator('.psykorom-app').evaluate(el=>getComputedStyle(el).position),'static');
   await page.keyboard.press('Escape');
   assert.ok(await page.locator('#psychologyRoomTitle').isVisible(),'Escape cannot close the app');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'no horizontal page overflow');
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
   if(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight+2)) await page.waitForFunction(()=>window.scrollY>0);
   assert.ok(await page.locator('.psychology-room-footer').isVisible(),'persistent navigation while scrolling');
   await page.evaluate(()=>window.scrollTo(0,0));
   const footer=await page.locator('.psychology-room-footer').boundingBox();
   const viewport=page.viewportSize();
   assert.ok(footer&&footer.y>=0&&footer.y+footer.height<=viewport.height+2,'bottom navigation fits viewport');
   for(const section of ['phenomena','practice','theories','profile','home']){
    const nav=page.locator('[data-psych-nav="'+section+'"]');
    await nav.click();
    assert.equal(await nav.getAttribute('aria-current'),'page');
   }
   for (const [section,selector] of [['phenomena','[data-phenomenon-id]'],['theories','[data-theory-id]']]) {
     await page.locator('[data-psych-nav="'+section+'"]').click();
     const count=await page.locator(selector).count();
     assert.ok(count>0);
     const query=page.locator('#psyko-directory-query');
     const title=await page.locator(selector).first().locator('strong').innerText();
     await query.fill(title);
     assert.ok(await page.locator(selector+':visible').count()>0);
     assert.ok(await page.locator(selector).first().isVisible());
     await query.fill('zzzzunmatchedsynthetic');
     assert.equal(await page.locator(selector+':visible').count(),0);
     assert.match(await page.locator('#psyko-directory-count').innerText(),/^0 av /);
     await query.clear();
     assert.equal(await page.locator(selector+':visible').count(),count);
   }
   await page.locator('[data-psych-nav="academy"]').click();
   assert.equal(await page.locator('.academy-entry-actions .psyko-activity-mark svg').count(),5);
   await openDirectory(page);
   const beforeRelationships=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-open-relationships]').click();
   assert.equal(await page.locator('[data-relationship-id]').count(),6);
   for(const id of ['naerhet','kommunikasjon','grenser','konflikt','tilhorighet','trygghet']){
     await page.locator('[data-relationship-id="'+id+'"]').click();
     assert.equal(await page.locator('[data-relationship-choice]').count(),3);
     assert.equal(await page.locator('[data-relationship-reveal]:visible').count(),0);
     const feedback=new Set();
     for(let i=0;i<3;i++){
       await page.locator('[data-relationship-choice="'+i+'"]').click();
       assert.equal(await page.locator('[data-relationship-choice][aria-pressed="true"]').count(),1);
       feedback.add(await page.locator('#relationship-feedback').innerText());
     }
     assert.equal(feedback.size,3);
     assert.equal(await page.locator('[data-relationship-reveal]:visible').count(),2);
     assert.ok(await page.locator('[data-relationship-theory]').isVisible());
     await page.locator('[data-psych-back="relationships"]').click();
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),beforeRelationships);
   await page.locator('[data-relationship-library]').click();
   assert.match(await page.locator('#research-count').innerText(),/160 av 160/);
   await openDirectory(page);
   const beforeKnowledge=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-open-knowledge]').click();
   assert.match(await page.locator('#knowledge-count').innerText(),/112 fagoppføringer/);
   await page.locator('[data-knowledge-tutor]').click();
   assert.equal(await page.locator('#tutor-module option').count(),35);
   assert.equal(await page.locator('[data-tutor-mode]').count(),8);
   assert.equal(await page.locator('#tutor-module').inputValue(),'metode');
   assert.match(await page.locator('[data-tutor-recommendation]').innerText(),/Psykologi som vitenskap/);
   const tutorModules=["metode","kognisjon","laring","sosial","krise","helse","fordypning_atferd","fordypning_arbeidsminne","fordypning_motivasjon","fordypning_grupper","fordypning_sorg","fordypning_allianse","fordypning_klassifikasjon","fordypning_psykoanalyse","fordypning_trekk","fordypning_persepsjon","fordypning_tilknytning","fordypning_ensomhet","fordypning_krisetrygghet","fordypning_medvirkning","fordypning_bevissthet","fordypning_kognisjon","fordypning_humanisme","fordypning_emosjoner","fordypning_attribusjon","fordypning_stress","fordypning_sosial_laring","fordypning_identitet","fordypning_stigma","fordypning_kollektiv_krise","fordypning_tvangskontroll","fordypning_kognitiv_terapi","fordypning_institusjoner","fordypning_omsorg","fordypning_kriseintervensjon"];
   const transferModules=require('../data/psychology/psykoakademiet.json').modules;
   const transferBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   // Every practice level supports optional text, but no text is needed to proceed.
   for(const mode of ['recall','transfer','critical']){
    await page.locator('#tutor-module').selectOption('metode');
    await page.locator('[data-tutor-mode="'+mode+'"]').click();
    const details=page.locator('[data-tutor-elaboration]');
    await details.locator('summary').click();
    const field=details.locator('textarea');
    assert.equal(await field.getAttribute('required'),null);
    assert.equal(await field.inputValue(),'');
    await page.locator('input[name="tutor_answer"]').first().check();
    assert.ok(await page.locator('[data-tutor-next-question]').isEnabled());
    await page.locator('[data-tutor-next-question]').click();
    await details.locator('summary').click();
    assert.equal(await field.inputValue(),'');
    await field.fill('Fiktiv faglig utdyping – nettlesertest');
    await page.locator('input[name="tutor_answer"]').first().check();
    await page.locator('[data-tutor-next-question]').click();
    await details.locator('summary').click();
    assert.equal(await field.inputValue(),'');
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),transferBefore);

   for(const m of transferModules){
    await page.locator('#tutor-module').selectOption(m.id);
    await page.locator('[data-tutor-mode="transfer"]').click();
    for(const [index,q] of m.transfer_questions.entries()){
    assert.equal(await page.locator('[data-tutor-question-count]').innerText(),'Spørsmål '+(index+1)+' av '+m.transfer_questions.length);
    assert.equal(await page.locator('#tutor-content fieldset legend').innerText(),q.prompt);
    assert.ok(await page.locator('[data-tutor-next-question]').isDisabled());
    await page.locator('input[name="tutor_answer"][value="'+((q.correct+1)%3)+'"]').check();
    assert.match(await page.locator('[data-tutor-feedback]').innerText(),/Vurder dette videre/);
    await page.locator('input[name="tutor_answer"][value="'+q.correct+'"]').check();
    assert.match(await page.locator('[data-tutor-feedback]').innerText(),/^Riktig/);
    await page.locator('[data-tutor-next-question]').click();
    assert.equal(await page.locator('input[name="tutor_answer"]:checked').count(),0);
    }
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),transferBefore);
   for(const m of transferModules){
    await page.locator('#tutor-module').selectOption(m.id);
    await page.locator('[data-tutor-mode="critical"]').click();
    for(const [index,q] of m.critical_questions.entries()){
    assert.equal(await page.locator('[data-tutor-question-count]').innerText(),'Spørsmål '+(index+1)+' av '+m.critical_questions.length);
    assert.equal(await page.locator('#tutor-content fieldset legend').innerText(),q.prompt);
    assert.ok(await page.locator('[data-tutor-next-question]').isDisabled());
    await page.locator('input[name="tutor_answer"][value="'+((q.correct+1)%3)+'"]').check();
    assert.match(await page.locator('[data-tutor-feedback]').innerText(),/Vurder dette videre/);
    await page.locator('input[name="tutor_answer"][value="'+q.correct+'"]').check();
    assert.match(await page.locator('[data-tutor-feedback]').innerText(),/^Riktig/);
    await page.locator('[data-tutor-next-question]').click();
    assert.equal(await page.locator('input[name="tutor_answer"]:checked').count(),0);
    }
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),transferBefore);

   for(const m of transferModules){
    await page.locator('#tutor-module').selectOption(m.id);
    await page.locator('[data-tutor-mode="comparison"]').click();
    if(!m.comparison_questions?.length){assert.match(await page.locator('#tutor-content').innerText(),/ennå ikke tilgjengelige/);continue;}
    for(const [index,q] of m.comparison_questions.entries()){
     assert.equal(await page.locator('[data-tutor-question-count]').innerText(),'Spørsmål '+(index+1)+' av '+m.comparison_questions.length);
     assert.equal(await page.locator('#tutor-content fieldset legend').innerText(),q.prompt);
     assert.ok(await page.locator('[data-tutor-next-question]').isDisabled());
     await page.locator('input[name="tutor_answer"][value="'+((q.correct+1)%3)+'"]').check();
     assert.match(await page.locator('[data-tutor-feedback]').innerText(),/Vurder dette videre/);
     await page.locator('input[name="tutor_answer"][value="'+q.correct+'"]').check();
     assert.match(await page.locator('[data-tutor-feedback]').innerText(),/^Riktig/);
     await page.locator('[data-tutor-next-question]').click();
    }
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),transferBefore);
   const practiceProfile=await page.evaluate(()=>window.PsychologyRoom.getAcademyCompetencyProfile());
   assert.equal(practiceProfile.levels.find(l=>l.mode==='transfer').practiced,70);
   assert.equal(practiceProfile.levels.find(l=>l.mode==='critical').practiced,105);
   assert.equal(practiceProfile.levels.find(l=>l.mode==='comparison').practiced,105);
   assert.equal(practiceProfile.areas.filter(a=>a.mastered).length,0);
   assert.equal(practiceProfile.advanced.earned,0);
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.locator('[data-profile-level]').count(),4);
   assert.match(await page.locator('[data-profile-level="transfer"] [data-profile-level-count]').innerText(),/^70 av 70/);
   await page.locator('[data-profile-areas] summary').click();
   assert.equal(await page.locator('[data-profile-area]:visible').count(),6);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),transferBefore);
   await page.locator('[data-open-tutor]').click();

   for(const id of tutorModules){
    await page.locator('#tutor-module').selectOption(id);
    await page.locator('[data-tutor-mode="explain"]').click();
    assert.match(await page.locator('#tutor-content').innerText(),/Kjerneidé/);
    await page.locator('[data-tutor-mode="compare"]').click();
    assert.match(await page.locator('#tutor-content').innerText(),/Forskjeller/);
    assert.equal(await page.locator('[data-tutor-paired]').count(),1);
    await page.locator('[data-tutor-mode="deepen"]').click();
    assert.ok(await page.locator('[data-tutor-project]').count()>0);
   }
   await page.locator('#tutor-module').selectOption('metode');
   await page.locator('[data-tutor-mode="explain"]').click();
   await page.locator('[data-tutor-sources] summary').click();
   assert.ok(await page.locator('[data-tutor-sources] a').count()>0);
   await page.locator('[data-tutor-mode="recall"]').click();
   assert.ok(await page.locator('[data-tutor-next-question]').isDisabled());
   await page.locator('input[name="tutor_answer"][value="1"]').check();
   assert.match(await page.locator('[data-tutor-feedback]').innerText(),/Vurder dette videre/);
   await page.locator('[data-tutor-next-question]').click();
   assert.match(await page.locator('[data-tutor-question-count]').innerText(),/2 av 2/);
   await page.locator('[data-tutor-mode="practice"]').click();
   assert.match(await page.locator('[data-practice-step]').innerText(),/1 av 2/);
   await page.locator('[data-tutor-mode="compare"]').click();
   await page.locator('[data-tutor-paired]').click();
   assert.equal(await page.locator('#tutor-module').inputValue(),'fordypning_trekk');
   await page.locator('[data-tutor-full-module]').click();
   await page.locator('[data-psych-back="tutor:fordypning_trekk:compare"]').click();
   assert.equal(await page.locator('#tutor-module').inputValue(),'fordypning_trekk');
   assert.equal(await page.locator('[data-tutor-mode="compare"]').getAttribute('aria-pressed'),'true');
   await page.locator('[data-tutor-mode="deepen"]').click();
   await page.locator('[data-tutor-project]').first().click();
   await page.locator('[data-advanced-module]').first().click();
   await page.locator('[data-psych-back^="project:"]').click();
   await page.locator('[data-psych-back="tutor:fordypning_trekk:deepen"]').click();
   assert.equal(await page.locator('#tutor-module').inputValue(),'fordypning_trekk');
   assert.equal(await page.locator('[data-tutor-mode="deepen"]').getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),beforeKnowledge);
   await openDirectory(page);
   await page.locator('[data-open-knowledge]').click();
   await page.locator('#knowledge-query').fill('Hva er tilknytning?');
   const result=page.locator('.research-source').filter({has:page.locator('[data-knowledge-open="theory:tilknytning"]')});
   await result.locator('summary').click();
   assert.ok(await result.locator('.knowledge-provenance a').count()>0);
   assert.match(await result.locator('.knowledge-provenance').innerText(),/psychology_theories.json/);
   await page.locator('#knowledge-query').fill('Forklar utvikling og læring');
   await page.locator('#knowledge-kind').selectOption('academy');
   assert.ok(await page.locator('[data-knowledge-open="academy:laring"]').isVisible());
   await page.locator('[data-knowledge-open="academy:laring"]').click();
   assert.ok(await page.locator('#academy-quiz').isVisible());
   await openDirectory(page);
   await page.locator('[data-open-knowledge]').click();
   await page.locator('[data-knowledge-topic="tilknytning"]').click();
   assert.ok(await page.locator('#knowledge-results .research-source').count()>0);
   await page.locator('#knowledge-kind').selectOption('theory');
   await page.locator('[data-knowledge-open="theory:tilknytning"]').click();
   assert.ok(await page.locator('.psychology-room-theory-detail').isVisible());
   await openDirectory(page);
   await page.locator('[data-open-knowledge]').click();
   await page.locator('#knowledge-query').fill('zzzzunmatchedsynthetic');
   assert.match(await page.locator('#knowledge-count').innerText(),/^0 faglige treff/);
   assert.equal(await page.locator('[data-knowledge-open]').count(),0);
   await page.locator('#knowledge-query').fill('tanke eller fakta');
   await page.locator('#knowledge-kind').selectOption('tool');
   assert.ok(await page.locator('[data-knowledge-open="tool:tanke_fakta_v1"]').isVisible());
   // Direct original-entry links must return to the same local search, not the general list.
   for(const [queryText,kind,id] of [
     ['tanke eller fakta','tool','tanke_fakta_v1'],
     ['katastrofetanke','phenomenon','katastrofetanke'],
     ['tilknytning','theory','tilknytning'],
     ['Forklar utvikling og læring','academy','laring']
   ]){
     await page.locator('#knowledge-query').fill(queryText);
     await page.locator('#knowledge-kind').selectOption(kind);
     const key=kind+':'+id;
     await page.locator('[data-knowledge-open="'+key+'"]').click();
     await page.locator('[data-psych-back="knowledge-result"]').click();
     assert.equal(await page.locator('#knowledge-query').inputValue(),queryText);
     assert.equal(await page.locator('#knowledge-kind').inputValue(),kind);
     assert.ok(await page.locator('[data-knowledge-open="'+key+'"]').isVisible());
   }
   await openDirectory(page);
   await page.locator('[data-open-knowledge]').click();
   assert.equal(await page.locator('#knowledge-query').inputValue(),'','a new search starts empty');

   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),beforeKnowledge);
   await openDirectory(page);
   await page.locator('[data-psych-action="library"]').click();
   assert.match(await page.locator('#research-count').innerText(),/160 av 160/);
   assert.equal(await page.locator('.research-source').count(),20);
   await page.locator('#research-more').click();
   assert.equal(await page.locator('.research-source').count(),40);
   await page.locator('#research-search').fill('Freud Museum');
   assert.ok(await page.locator('.research-source').count()>0);
   assert.ok(await page.locator('.research-source').count()<20);
   await page.locator('#research-chapter').selectOption('sosialpsykologi-normalitet-og-stigma');
   assert.match(await page.locator('#research-count').innerText(),/^0 av/);
   await page.locator('#research-search').fill('');
   assert.ok(await page.locator('.research-source').count()>0);
   await page.locator('[data-library-theory]').first().click();
   assert.ok(await page.locator('.psychology-room-theory-detail').isVisible());
   await page.locator('[data-psych-nav="theories"]').click();
   await page.locator('[data-open-library]').click();
   assert.match(await page.locator('#research-count').innerText(),/160 av 160/);
   await openDirectory(page);
   await page.locator('[data-psych-nav="academy"]').click();
   assert.equal(await page.locator('[data-academy-module]').count(),35);
   const moduleList=page.locator('.psyko-academy-module-list');
   assert.equal(await moduleList.locator('[data-academy-module]:visible').count(),35);
   assert.ok(await page.locator('.psyko-academy-privacy').isVisible());
   assert.match(await page.locator('.psyko-academy-privacy').innerText(),/Fullførte moduler og beståtte kapittelprøver lagres lokalt/);
   assert.equal(await moduleList.evaluate(el=>getComputedStyle(el).overflowY),'visible');
   assert.ok(await moduleList.evaluate(el=>el.scrollHeight<=el.clientHeight+2));
   for(const selector of ['[data-open-study]','[data-open-advanced]','[data-open-tutor]','[data-open-lab]','[data-open-exams]'])assert.ok(await page.locator(selector).isVisible());
   assert.equal(await page.locator('[data-academy-chapter]').count(),6);
   const advancedBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('#academy-chapter-filter').selectOption('sosialpsykologi-normalitet-og-stigma');
   assert.equal(await page.locator('[data-academy-module]:visible').count(),4);
   assert.match(await page.locator('[data-academy-filter-count]').innerText(),/4 av 35/);
   await page.locator('#academy-status-filter').selectOption('completed');
   assert.equal(await page.locator('[data-academy-module]:visible').count(),0);
   assert.ok(await page.locator('[data-academy-empty]').isVisible());
   await page.locator('#academy-status-filter').selectOption('');
   await page.locator('#academy-chapter-filter').selectOption('');
   assert.equal(await page.locator('[data-academy-module]:visible').count(),35);
   await page.locator('[data-open-advanced]').click();
   assert.equal(await page.locator('[data-advanced-project]').count(),12);
   assert.equal(await page.locator('[data-advanced-mastery-count]').innerText(),'0 av 12 fordypningsmerker oppnådd');
   const projects=[{"id":"measurement","modules":["metode","fordypning_klassifikasjon","fordypning_trekk"]},{"id":"mind_models","modules":["fordypning_psykoanalyse","fordypning_atferd","fordypning_kognisjon","fordypning_humanisme","fordypning_bevissthet","fordypning_emosjoner"]},{"id":"decision_lab","modules":["kognisjon","fordypning_arbeidsminne","fordypning_persepsjon"]},{"id":"daily_explanations","modules":["fordypning_attribusjon","fordypning_stress","fordypning_emosjoner"]},{"id":"learning_design","modules":["laring","fordypning_sosial_laring","fordypning_motivasjon"]},{"id":"development_paths","modules":["fordypning_tilknytning","fordypning_identitet","fordypning_sosial_laring","fordypning_grupper"]},{"id":"group_dynamics","modules":["sosial","fordypning_grupper","fordypning_trekk"]},{"id":"access_belonging","modules":["fordypning_ensomhet","fordypning_stigma","fordypning_grupper","fordypning_medvirkning"]},{"id":"recovery_study","modules":["krise","fordypning_sorg","fordypning_kollektiv_krise","fordypning_krisetrygghet"]},{"id":"safety_evidence","modules":["fordypning_tvangskontroll","fordypning_krisetrygghet","fordypning_stress"]},{"id":"therapy_evidence","modules":["helse","fordypning_kognitiv_terapi","fordypning_allianse","fordypning_psykoanalyse"]},{"id":"services_history","modules":["fordypning_institusjoner","fordypning_omsorg","fordypning_medvirkning","fordypning_kriseintervensjon"]}];
   for(const p of projects){
    await page.locator('[data-advanced-project="'+p.id+'"]').click();
    assert.equal(await page.locator('[data-advanced-task]').count(),3);
    const tasks=require('../data/psychology/psykoakademiet.json').advanced_studies.find(item=>item.id===p.id).tasks;
    const choiceForm=page.locator('#advanced-choice-form');
    assert.equal(await choiceForm.locator('textarea[required]').count(),0);
    assert.equal(await choiceForm.locator('textarea').inputValue(),'');
    for(let i=0;i<tasks.length;i++){
     assert.equal(await choiceForm.locator('input[name="advanced_'+i+'"]').count(),3);
     assert.equal(await choiceForm.locator('[data-advanced-task]:visible').count(),1);
     assert.ok(await choiceForm.locator('[data-advanced-task]').nth(i).isVisible());
     if(i<tasks.length-1)assert.ok(await choiceForm.locator('[data-question-next]').isDisabled());
     await choiceForm.locator('input[name="advanced_'+i+'"][value="'+((tasks[i].correct+1)%3)+'"]').check();
     if(i<tasks.length-1)await choiceForm.locator('[data-question-next]').click();
    }
    await choiceForm.locator('button[type="submit"]').click();
    assert.match(await choiceForm.locator('[data-advanced-score]').innerText(),/0 av 3 riktige/);
    assert.match(await choiceForm.locator('[data-advanced-pass]').innerText(),/Ikke bestått/);
    assert.equal(await page.evaluate(id=>window.PsychologyRoom.getAcademyAdvancedMastery().find(x=>x.id===id).passed,p.id),false);
    assert.equal(await choiceForm.locator('[data-advanced-task]:visible').count(),3);
    for(let i=0;i<tasks.length;i++){
     assert.match(await choiceForm.locator('[data-advanced-feedback="'+i+'"]').innerText(),/Best begrunnede svar/);
     await choiceForm.locator('input[name="advanced_'+i+'"][value="'+tasks[i].correct+'"]').check();
    }
    await choiceForm.locator('button[type="submit"]').click();
    assert.match(await choiceForm.locator('[data-advanced-score]').innerText(),/3 av 3 riktige/);
    assert.match(await choiceForm.locator('[data-advanced-pass]').innerText(),/Bestått og lagret/);
    await choiceForm.locator('button[type="submit"]').click();
    assert.equal(await choiceForm.locator('textarea').inputValue(),'');
    const criterion=page.locator('[data-advanced-criterion]').first();
    assert.ok(!(await criterion.locator('p').isVisible()));
    await criterion.locator('summary').click();
    assert.ok(await criterion.locator('p').isVisible());
    const model=page.locator('[data-advanced-model]');
    await model.locator('summary').click();
    assert.ok(await model.locator('p').isVisible());
    assert.equal(await page.locator('[data-advanced-module]').count(),p.modules.length);
    await page.locator('[data-advanced-module]').first().click();
    assert.ok(await page.locator('[data-academy-reading]').isVisible());
    await page.locator('[data-psych-back="project:'+p.id+'"]').click();
    assert.equal(await page.locator('[data-advanced-task]').count(),3);
    await page.locator('[data-psych-back="advanced"]').click();
   }
   const advancedMastery=await page.evaluate(()=>window.PsychologyRoom.getAcademyAdvancedMastery());
   assert.equal(advancedMastery.filter(x=>x.passed).length,12);
   assert.equal(advancedMastery.filter(x=>x.mastered).length,0);
   const advancedPasses=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)).filter(e=>e.type==='academy_advanced_pass'));
   assert.equal(advancedPasses.length,12);
   assert.ok(advancedPasses.every(e=>!e.answers && e.reflection==='' && e.insight_points===0));
   const advancedModules=require('../data/psychology/psykoakademiet.json').modules;
   await page.evaluate(modules=>{
     const key=window.PsychologyRoom.storageKeys.sessions;
     const rows=JSON.parse(localStorage.getItem(key));
     for(const m of modules)if(!rows.some(e=>e.type==='academy_lesson'&&e.source_id===m.id))rows.push({id:'advanced_test_'+m.id,type:'academy_lesson',source_id:m.id,title:m.title,reflection:'',insight_points:0,created_at:'2026-01-01T00:00:00.000Z'});
     localStorage.setItem(key,JSON.stringify(rows));
   },advancedModules);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-advanced]').click();
   assert.equal(await page.locator('[data-advanced-mastery-count]').innerText(),'12 av 12 fordypningsmerker oppnådd');
   assert.equal(await page.locator('[data-advanced-badge]').filter({hasText:'Fordypningsmerke oppnådd'}).count(),12);
   await page.evaluate(before=>{
     const key=window.PsychologyRoom.storageKeys.sessions;
     const prior=JSON.parse(before).find(([k])=>k===key);
     if(prior)localStorage.setItem(key,prior[1]);else localStorage.removeItem(key);
   },advancedBefore);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),advancedBefore);
   await page.locator('[data-psych-back="academy"]').click();
   const examBefore=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.locator('[data-open-exams]').click();
   assert.equal(await page.locator('[data-academy-exam]').count(),6);
   const exams=[{"id":"exam_fagtradisjoner-teori-og-sinnet","correct":[1,1,1,2,0,0,1,2,0]},{"id":"exam_kognisjon-folelser-og-atferd","correct":[2,2,1,1,2]},{"id":"exam_utvikling-oppvekst-og-laring","correct":[0,0,2,0,1]},{"id":"exam_sosialpsykologi-normalitet-og-stigma","correct":[1,1,0,2]},{"id":"exam_traume-krise-resiliens-og-omsorg","correct":[2,2,1,0,1]},{"id":"exam_psykisk-helse-institusjoner-og-behandling","correct":[0,0,2,2,0,1,2]}];
   for(const exam of exams){
    await page.locator('[data-academy-exam="'+exam.id+'"]').click();
    assert.equal(await page.locator('[data-exam-question]').count(),exam.correct.length);
    const examForm=page.locator('#academy-exam-form');
    for(let i=0;i<exam.correct.length;i++){
     assert.equal(await examForm.locator('[data-exam-question]:visible').count(),1);
     assert.ok(await examForm.locator('[data-exam-question]').nth(i).isVisible());
     await examForm.locator('input[name="exam_'+i+'"][value="'+(i===0?(exam.correct[i]+1)%3:exam.correct[i])+'"]').check();
     if(i===0){
      await examForm.locator('[data-question-all]').click();
      assert.equal(await examForm.locator('[data-exam-question]:visible').count(),exam.correct.length);
      await examForm.locator('[data-question-all]').click();
      assert.ok(await examForm.locator('input[name="exam_0"][value="'+((exam.correct[0]+1)%3)+'"]').isChecked());
     }
     if(i<exam.correct.length-1)await examForm.locator('[data-question-next]').click();
    }
    await page.locator('#academy-exam-form button[type="submit"]').click();
    assert.equal(await page.locator('[data-exam-score]').innerText(),(exam.correct.length-1)+' av '+exam.correct.length+' riktige');
    assert.equal(await page.locator('[data-exam-review]').count(),exam.correct.length);
    assert.equal(await page.locator('[data-exam-module]').count(),1);
    await page.locator('[data-exam-retry]').click();
    assert.equal(await page.locator('#academy-exam-form input:checked').count(),0);
    await page.locator('[data-exam-list]').click();
   }
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),examBefore);
   const targetedPlan=await page.evaluate(()=>window.PsychologyRoom.getAcademyLearningPlan());
   assert.equal(targetedPlan[0].kind,'review');
   assert.equal(targetedPlan.length,4);
   assert.equal(new Set(targetedPlan.map(x=>x.id)).size,4);
   await page.locator('[data-psych-back="academy"]').click();
   const application=page.locator('[data-learning-application]').first();
   assert.equal(await application.getAttribute('data-learning-application'),targetedPlan[0].id);
   await application.click();
   assert.equal(await page.locator('#tutor-module').inputValue(),targetedPlan[0].id);
   assert.equal(await page.locator('[data-tutor-mode="transfer"]').getAttribute('aria-pressed'),'true');
   const reviewQuestion=require('../data/psychology/psykoakademiet.json').modules.find(m=>m.id===targetedPlan[0].id).transfer_questions[0];
   assert.equal(await page.locator('#tutor-content fieldset legend').innerText(),reviewQuestion.prompt);
   await page.locator('input[name="tutor_answer"][value="'+reviewQuestion.correct+'"]').check();
   assert.match(await page.locator('[data-tutor-feedback]').innerText(),/^Riktig/);
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),examBefore);
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.locator('[data-learning-application]').first().getAttribute('data-learning-application'),targetedPlan[0].id);
   const nextReview=page.locator('[data-learning-kind="review"]').first();
   assert.equal(await nextReview.getAttribute('data-learning-id'),targetedPlan[0].id);
   await nextReview.click();
   assert.ok(await page.locator('[data-academy-reading]').isVisible());
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-exams]').click();

   // Preserve the guided flow above; verify successful submissions separately in all-question mode.
   for(const exam of exams){
    await page.locator('[data-academy-exam="'+exam.id+'"]').click();
    for(let attempt=0;attempt<2;attempt++){
     const form=page.locator('#academy-exam-form');
     await form.locator('[data-question-all]').click();
     for(let i=0;i<exam.correct.length;i++)await form.locator('input[name="exam_'+i+'"][value="'+exam.correct[i]+'"]').check();
     await form.locator('button[type="submit"]').click();
     assert.match(await page.locator('[data-exam-pass]').innerText(),/bestått og lagret/);
     if(attempt===0)await page.locator('[data-exam-retry]').click();
    }
    await page.locator('[data-exam-list]').click();
   }
   const mastery=await page.evaluate(()=>window.PsychologyRoom.getAcademyMastery());
   assert.equal(mastery.filter(x=>x.passed).length,6);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyLearningPlan().some(x=>x.kind==='review')),false);
   assert.equal(mastery.filter(x=>x.mastered).length,0);
   const savedPasses=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)).filter(e=>e.type==='academy_exam_pass'));
   assert.equal(savedPasses.length,6);
   assert.ok(savedPasses.every(e=>!e.answers && e.reflection==='' && e.insight_points===0));
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyProgramCompetency().eligible),false);
   const academyData=require('../data/psychology/psykoakademiet.json');
   // Synthetic module completions in this isolated browser test only.
   await page.evaluate(modules=>{
     const key=window.PsychologyRoom.storageKeys.sessions;
     const rows=JSON.parse(localStorage.getItem(key));
     for(const m of modules)if(!rows.some(e=>e.type==='academy_lesson'&&e.source_id===m.id))rows.push({id:'test_'+m.id,type:'academy_lesson',source_id:m.id,title:m.title,reflection:'',insight_points:0,created_at:'2026-01-01T00:00:00.000Z'});
     localStorage.setItem(key,JSON.stringify(rows));
   },academyData.modules);
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.locator('[data-mastery-count]').innerText(),'6 av 6 fagområder mestret');
   assert.match(await page.locator('[data-program-status]').innerText(),/kompetansebevis tilgjengelig/);
   const cert=page.locator('[data-program-certificate]');
   await cert.locator('summary').click();
   assert.equal(await cert.locator('li').count(),6);
   assert.match(await cert.innerText(),/ikke identitetsverifisert/);
   // Level exams are additive: old six chapter passes must remain valid.
   const legacyBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)));
   await page.locator('[data-open-level-exams]').click();
   const levelButtons=page.locator('[data-level-exam]');
   assert.equal(await levelButtons.count(),24);
   assert.equal(await page.locator('[data-level-exam]:enabled').count(),6);
   assert.ok(await levelButtons.nth(1).isDisabled());
   const levelState=await page.evaluate(()=>window.PsychologyRoom.getAcademyLevelStatus());
   const firstChapter=academyData.study_program.chapters[0];
   const firstQuestions=firstChapter.module_ids.flatMap(id=>academyData.modules.find(m=>m.id===id).questions);
   assert.equal(levelState[0].total,firstQuestions.length);
   for(let attempt=0;attempt<3;attempt++){
    if(attempt===0)await levelButtons.first().click();
    else await page.locator('[data-exam-retry]').click();
    const form=page.locator('#academy-exam-form');
    await form.locator('[data-question-all]').click();
    for(let i=0;i<firstQuestions.length;i++){
     const q=firstQuestions[i],answer=attempt===0&&i===0?(q.correct+1)%3:q.correct;
     await form.locator('input[name="exam_'+i+'"][value="'+answer+'"]').check();
    }
    await form.locator('button[type="submit"]').click();
    if(attempt===0){
     assert.match(await page.locator('[data-exam-pass]').innerText(),/Ikke bestått/);
     assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions))),legacyBefore);
    }else assert.match(await page.locator('[data-exam-pass]').innerText(),/Nivåprøven er bestått og lagret/);
   }
   await page.locator('[data-exam-list]').click();
   assert.ok(await levelButtons.nth(1).isEnabled());
   assert.ok(await levelButtons.nth(2).isDisabled());
   const afterLevel=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)));
   assert.equal(afterLevel.length,legacyBefore.length+1);
   assert.deepEqual(afterLevel.slice(0,legacyBefore.length),legacyBefore);
   assert.equal(afterLevel.at(-1).source_id,levelState[0].id);
   assert.ok(!afterLevel.at(-1).answers&&afterLevel.at(-1).reflection===''&&afterLevel.at(-1).insight_points===0);
   await page.locator('[data-psych-back="academy"]').click();
   assert.match(await page.locator('[data-level-count]').innerText(),/^1 av 24/);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyProgramCompetency().eligible),true);
   const atlasBefore=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.locator('[data-open-specializations]').click();
   assert.equal(await page.locator('[data-specialization]').count(),6);
   await page.locator('[data-specialization="cognitive"]').click();
   assert.ok(await page.locator('[data-specialization-detail]').isVisible());
   assert.equal(await page.locator('[data-specialization-proof]').count(),0);
   assert.ok(await page.locator('[data-specialization-final-start]').isDisabled());
   assert.equal(await page.locator('[data-specialization-final-proof]').count(),0);
   await page.locator('[data-specialization-module]').first().click();
   assert.ok(await page.locator('#academy-quiz').isVisible());
   await page.locator('[data-psych-back="specialization:cognitive"]').click();
   await page.locator('[data-specialization-study]').first().click();
   assert.ok(await page.locator('#advanced-choice-form').isVisible());
   await page.locator('[data-psych-back="specialization:cognitive"]').click();
   assert.ok(await page.locator('[data-specialization-detail]').isVisible());
   await page.locator('[data-psych-back="specializations"]').click();
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),atlasBefore);
   // Complete all six final exams through the actual UI. Only prerequisites are seeded.
   const source=await fs.readFile(path.join(root,'js/psychologyRoom.js'),'utf8');
   const bankStart=source.indexOf('    return ',source.indexOf('  function academySpecializationFinalExams('))+11;
   const finalBank=JSON.parse(source.slice(bankStart,source.indexOf(';\n  }',bankStart)));
   assert.equal(finalBank.length,6);
   await page.evaluate(data=>{
    const key=window.PsychologyRoom.storageKeys.sessions,rows=JSON.parse(localStorage.getItem(key));
    for(const p of data.advanced_studies){
     if(rows.some(r=>r.type==='academy_advanced_pass'&&r.source_id===p.id))continue;
     const sig=JSON.stringify([p.scenario,p.module_ids,p.tasks.map(t=>[t.choice_prompt||t.prompt,t.options,t.correct])]);
     rows.push({id:'test_advanced_'+p.id,type:'academy_advanced_pass',source_id:p.id,title:'Test',reflection:'',insight_points:0,score:p.tasks.length,total:p.tasks.length,study_signature:sig,created_at:'2026-01-01T00:00:00.000Z'});
    }
    localStorage.setItem(key,JSON.stringify(rows));
   },academyData);
   const beforeFinals=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)));
   await page.locator('[data-open-specializations]').click();
   for(const [index,exam] of finalBank.entries()){
    await page.locator('[data-specialization="'+exam.specialization+'"]').click();
    assert.ok(await page.locator('[data-specialization-final-start]').isEnabled());
    assert.equal(await page.locator('[data-specialization-final-proof]').count(),0);
    for(let attempt=0;attempt<(index===0?3:1);attempt++){
     if(attempt===0)await page.locator('[data-specialization-final-start]').click();
     else await page.locator('[data-exam-retry]').click();
     const form=page.locator('#academy-exam-form');
     assert.equal(await form.locator('[data-exam-question]').count(),10);
     assert.equal(await page.locator('[data-exam-review]').count(),0);
     await form.locator('[data-question-all]').click();
     for(const [i,q] of exam.questions.entries()){
      const answer=index===0&&attempt===0&&i===0?(q.correct+1)%3:q.correct;
      await form.locator('input[name="exam_'+i+'"][value="'+answer+'"]').check();
     }
     await form.locator('button[type="submit"]').click();
     if(index===0&&attempt===0){
      assert.match(await page.locator('[data-exam-pass]').innerText(),/Ikke bestått/);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions))),beforeFinals);
     }else assert.match(await page.locator('[data-exam-pass]').innerText(),/Spesialiseringsprøven er bestått og lagret/);
     assert.equal(await page.locator('[data-exam-review]').count(),10);
    }
    await page.locator('[data-exam-list]').click();
    assert.equal(await page.locator('[data-specialization-final-proof]').count(),1);
    await page.locator('[data-psych-back="specializations"]').click();
   }
   assert.match(await page.locator('[data-specialization-count]').innerText(),/^6 av 6/);
   const afterFinals=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)));
   assert.equal(afterFinals.length,beforeFinals.length+6);
   assert.deepEqual(afterFinals.slice(0,beforeFinals.length),beforeFinals);
   assert.ok(afterFinals.slice(-6).every(e=>e.type==='academy_exam_pass'&&e.score===10&&e.total===10&&!e.answers&&e.reflection===''&&e.insight_points===0));
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-competency-atlas]').click();
   assert.equal(await page.locator('[data-atlas-specialization]').count(),6);
   assert.equal(await page.locator('[data-atlas-specialization-earned="true"]').count(),6);
   assert.equal(await page.locator('[data-specialization-insignia]').count(),6);
   await page.locator('[data-atlas-specialization="cognitive"]').click();
   await page.locator('[data-specialization-final-proof] summary').click();
   assert.match(await page.locator('[data-specialization-final-proof]').innerText(),/ikke identitetsverifisert/);
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions))),afterFinals);
   await page.evaluate(before=>localStorage.setItem(window.PsychologyRoom.storageKeys.sessions,before),atlasBefore);
   await page.locator('[data-psych-back="specializations"]').click();
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-competency-atlas]').click();
   assert.equal(await page.locator('[data-atlas-specialization-earned="true"]').count(),0);
   assert.equal(await page.locator('[data-atlas-badge]').count(),24);
   assert.equal(await page.locator('[data-atlas-badge][data-atlas-earned="true"]').count(),1);
   assert.equal(await page.locator('[data-atlas-certificate]').count(),10);
   assert.equal(await page.locator('[data-atlas-proof]').count(),0);
   assert.equal(await page.locator('[data-atlas-insignia]').count(),34);
   assert.match(await page.locator('[data-atlas-count]').innerText(),/^1 av 24/);
   assert.ok(await page.locator('[data-atlas-badge]').nth(2).isDisabled());
   await page.locator('[data-atlas-badge]').nth(1).click();
   assert.ok(await page.locator('#academy-exam-form').isVisible());
   await page.locator('[data-psych-back="competency-atlas"]').click();
   assert.ok(await page.locator('[data-competency-atlas]').isVisible());
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),atlasBefore);
   // Seed all current level passes only for the isolated test, then verify the complete atlas.
   await page.evaluate(data=>{
    const key=window.PsychologyRoom.storageKeys.sessions,rows=JSON.parse(localStorage.getItem(key));
    for(const ch of data.study_program.chapters)for(const [level,field] of [['recall','questions'],['transfer','transfer_questions'],['critical','critical_questions'],['comparison','comparison_questions']]){
     const id='level_exam_'+ch.chapter+'_'+level;
     if(rows.some(r=>r.source_id===id))continue;
     const qs=ch.module_ids.flatMap(id=>data.modules.find(m=>m.id===id)[field].map(q=>[q.prompt,q.options,q.correct,id]));
     rows.push({id:'test_'+id,type:'academy_exam_pass',source_id:id,title:'Test',reflection:'',insight_points:0,score:qs.length,total:qs.length,exam_signature:JSON.stringify(qs),created_at:'2026-01-01T00:00:00.000Z'});
    }
    localStorage.setItem(key,JSON.stringify(rows));
   },academyData);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-competency-atlas]').click();
   assert.equal(await page.locator('[data-atlas-badge][data-atlas-earned="true"]').count(),24);
   assert.equal(await page.locator('[data-atlas-certificate][data-atlas-earned="true"]').count(),10);
   assert.equal(await page.locator('[data-atlas-proof]').count(),10);
   await page.locator('[data-atlas-proof] summary').first().click();
   assert.match(await page.locator('[data-atlas-proof]').first().innerText(),/ikke identitetsverifisert/);
   const journeyFullBefore=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-education-journey]').click();
   assert.match(await page.locator('[data-journey-count]').innerText(),/^24 av 24/);
   assert.match(await page.locator('[data-journey-questions]').innerText(),/^379 av 379/);
   assert.match(await page.locator('[data-journey-main-status]').innerText(),/^Hovedbevis oppnådd/);
   assert.equal(await page.locator('[data-journey-next]').count(),0);
   await page.locator('[data-journey-proof] summary').click();
   assert.equal(await page.locator('[data-journey-proof] li').count(),6);
   assert.match(await page.locator('[data-journey-proof]').innerText(),/ikke identitetsverifisert/);
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),journeyFullBefore);
   await page.evaluate(before=>localStorage.setItem(window.PsychologyRoom.storageKeys.sessions,before),atlasBefore);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-education-journey]').click();
   assert.match(await page.locator('[data-journey-count]').innerText(),/^1 av 24/);
   assert.equal(await page.locator('[data-journey-proof]').count(),0);
   assert.equal(await page.locator('[data-journey-next]').count(),6);
   await page.locator('[data-journey-next]').first().click();
   assert.ok(await page.locator('#academy-exam-form').isVisible());
   await page.locator('[data-psych-back="education-journey"]').click();
   assert.ok(await page.locator('[data-education-journey]').isVisible());
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),atlasBefore);
   await page.locator('[data-journey-atlas]').click();
   assert.ok(await page.locator('[data-competency-atlas]').isVisible());
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-open-exams]').click();

   await page.evaluate(before=>{const key=window.PsychologyRoom.storageKeys.sessions;if(before===null)localStorage.removeItem(key);else localStorage.setItem(key,before);},examBefore);

   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.locator('[data-program-certificate]').count(),0);
   for(const id of ["metode","kognisjon","laring","sosial","krise","helse","fordypning_atferd","fordypning_arbeidsminne","fordypning_motivasjon","fordypning_grupper","fordypning_sorg","fordypning_allianse","fordypning_klassifikasjon","fordypning_psykoanalyse","fordypning_trekk","fordypning_persepsjon","fordypning_tilknytning","fordypning_ensomhet","fordypning_krisetrygghet","fordypning_medvirkning","fordypning_bevissthet","fordypning_kognisjon","fordypning_humanisme","fordypning_emosjoner","fordypning_attribusjon","fordypning_stress","fordypning_sosial_laring","fordypning_identitet","fordypning_stigma","fordypning_kollektiv_krise","fordypning_tvangskontroll","fordypning_kognitiv_terapi","fordypning_institusjoner","fordypning_omsorg","fordypning_kriseintervensjon"]){
    await page.locator('[data-academy-module="'+id+'"]').click();
    const reading=page.locator('[data-academy-reading]');
    assert.ok(await reading.isVisible());
    assert.equal(await reading.locator('h5').count(),3);
    assert.equal(await reading.locator(':scope > section > p').count(),6);
    await reading.locator('summary').click();
    assert.ok(await reading.locator('a[href^="https://"]').count()>0);
    assert.ok(await page.locator('#academy-quiz').isVisible());
    const practice=page.locator('[data-academy-practice]');
    assert.equal(await practice.count(),1);
    await practice.locator('summary').click();
    assert.match(await practice.locator('[data-practice-step]').innerText(),/1 av 2/);
    const next=practice.locator('[data-practice-next]');
    assert.ok(await next.isDisabled());
    const before=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
    const feedback=practice.locator('[data-practice-feedback]');
    await practice.locator('input[value="0"]').check();
    assert.ok((await feedback.innerText()).length>30);
    if(id==='metode'){
     const previous=await feedback.innerText();
     await practice.locator('input[value="1"]').check();
     assert.match(await feedback.innerText(),/Godt begrunnet valg/);
     assert.notEqual(await feedback.innerText(),previous);
     await practice.locator('input[value="2"]').check();
     assert.match(await feedback.innerText(),/Vurder dette videre/);
    }
    await next.click();
    assert.match(await practice.locator('[data-practice-step]').innerText(),/2 av 2/);
    assert.ok(await next.isDisabled());
    await practice.locator('input[value="1"]').check();
    assert.ok((await feedback.innerText()).length>30);
    await next.click();
    assert.match(await practice.locator('[data-practice-heading]').innerText(),/gjennomført/);
    assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),before);
    if(id==='metode'){
     await practice.locator('[data-practice-reset]').click();
     assert.match(await practice.locator('[data-practice-step]').innerText(),/1 av 2/);
     assert.ok(await next.isDisabled());
    }
    const targets={"metode":"fordypning_trekk","kognisjon":"fordypning_grupper","laring":"fordypning_motivasjon","sosial":"fordypning_grupper","krise":"fordypning_stress","helse":"fordypning_humanisme","fordypning_atferd":"fordypning_sosial_laring","fordypning_arbeidsminne":"laring","fordypning_motivasjon":"fordypning_sosial_laring","fordypning_grupper":"fordypning_trekk","fordypning_sorg":"krise","fordypning_allianse":"fordypning_kognitiv_terapi","fordypning_klassifikasjon":"metode","fordypning_psykoanalyse":"fordypning_kognisjon","fordypning_trekk":"fordypning_grupper","fordypning_persepsjon":"fordypning_arbeidsminne","fordypning_tilknytning":"fordypning_sosial_laring","fordypning_ensomhet":"fordypning_grupper","fordypning_krisetrygghet":"fordypning_kollektiv_krise","fordypning_medvirkning":"fordypning_omsorg","fordypning_bevissthet":"fordypning_kognisjon","fordypning_kognisjon":"fordypning_atferd","fordypning_humanisme":"fordypning_atferd","fordypning_emosjoner":"fordypning_stress","fordypning_attribusjon":"kognisjon","fordypning_stress":"krise","fordypning_sosial_laring":"fordypning_atferd","fordypning_identitet":"fordypning_grupper","fordypning_stigma":"fordypning_grupper","fordypning_kollektiv_krise":"krise","fordypning_tvangskontroll":"fordypning_stress","fordypning_kognitiv_terapi":"fordypning_psykoanalyse","fordypning_institusjoner":"helse","fordypning_omsorg":"fordypning_institusjoner","fordypning_kriseintervensjon":"fordypning_krisetrygghet"};
    const comparison=page.locator('[data-academy-comparison]');
    assert.equal(await comparison.count(),targets[id]?1:0);
    if(targets[id]){
     assert.ok(await comparison.isVisible());
     assert.equal(await comparison.locator('h5').count(),4);
     const answer=comparison.locator('[data-comparison-answer]');
     assert.ok(!(await answer.locator('p').isVisible()));
     await answer.locator('summary').click();
     assert.ok(await answer.locator('p').isVisible());
     const link=comparison.locator('[data-comparison-module]');
     assert.equal(await link.getAttribute('data-comparison-module'),targets[id]);
     await link.click();
     assert.ok(await page.locator('[data-academy-reading]').isVisible());
     assert.ok(await page.locator('#academy-quiz').isVisible());
    }
    await page.locator('[data-psych-back="academy"]').click();
   }
   await page.locator('[data-academy-module="fordypning_bevissthet"]').click();
   assert.equal(await page.locator('.academy-question').count(),3);
   assert.match(await page.locator('.academy-lesson h3').innerText(),/Bevissthet og globalt arbeidsrom/);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-academy-module="fordypning_tilknytning"]').click();
   assert.equal(await page.locator('.academy-question').count(),3);
   assert.match(await page.locator('.academy-lesson h3').innerText(),/Tilknytning og trygg utforskning/);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-academy-module="fordypning_arbeidsminne"]').click();
   assert.equal(await page.locator('.academy-question').count(),3);
   assert.match(await page.locator('.academy-lesson .psychology-room-eyebrow').innerText(),/FORDYPNING/);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-academy-module="metode"]').click();
   assert.equal(await page.locator('[data-academy-theory]').count(),9);
   await page.locator('input[name="academy_0"][value="1"]').check();
   await page.locator('input[name="academy_1"][value="1"]').check();
   await page.locator('#academy-quiz button[type="submit"]').click();
   assert.match(await page.locator('#academy-result').innerText(),/1 av 2/);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getProfile().insight_points),0);
   await page.locator('input[name="academy_0"][value="0"]').check();
   await page.locator('#academy-quiz button[type="submit"]').click();
   assert.match(await page.locator('#academy-result').innerText(),/Modulen er fullført/);
   await page.locator('#academy-quiz button[type="submit"]').click();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)).filter(e=>e.type==="academy_lesson").length),1);
   await page.reload();
   await page.locator('[data-psych-nav="academy"]').click();
   assert.match(await page.locator('[data-academy-module="metode"]').innerText(),/Fullført/);
   assert.equal(await page.locator('[data-study-percent]').innerText(),'3 %');
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyCompetencyProfile().levels.reduce((n,l)=>n+l.practiced,0)),0);
   assert.match(await page.locator('[data-profile-review]').innerText(),/^0 av 5/);

   assert.equal(await page.locator('[data-study-remaining]').innerText(),'34');
   assert.equal(await page.locator('[data-study-areas]').innerText(),'0 / 6');
   assert.equal(await page.locator('[data-study-review]').count(),1);
   assert.equal(await page.locator('[data-study-review]').getAttribute('data-study-review'),'metode');
   // Synthetic timestamps: one eligible repetition, with no modification to original module completion.
   const originalReviewSessions=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.evaluate(()=>{
     const key=window.PsychologyRoom.storageKeys.sessions;
     const rows=JSON.parse(localStorage.getItem(key));
     rows.find(e=>e.type==='academy_lesson'&&e.source_id==='metode').created_at=new Date(Date.now()-2*86400000).toISOString();
     localStorage.setItem(key,JSON.stringify(rows));
   });
   await page.reload();
   await page.locator('[data-psych-nav="academy"]').click();
   assert.equal(await page.locator('[data-spaced-module="metode"]').count(),1);
   await page.locator('[data-spaced-module="metode"]').click();
   assert.equal(await page.locator('[data-tutor-mode="transfer"]').getAttribute('aria-pressed'),'true');
   assert.ok(await page.locator('[data-spaced-save]').isDisabled());
   const spacedQuestion=require('../data/psychology/psykoakademiet.json').modules.find(m=>m.id==='metode').transfer_questions[0];
   await page.locator('input[name="tutor_answer"][value="'+((spacedQuestion.correct+1)%3)+'"]').check();
   assert.ok(await page.locator('[data-spaced-save]').isDisabled());
   await page.locator('input[name="tutor_answer"][value="'+spacedQuestion.correct+'"]').check();
   await page.locator('[data-spaced-save]').click();
   assert.match(await page.locator('[data-spaced-result]').innerText(),/lagret/);
   assert.equal(await page.locator('[data-spaced-save]').count(),0);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademySpacedReview().find(p=>p.id==='metode').stage),1);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)).filter(e=>e.type==='academy_spaced_review').length),1);
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.locator('[data-spaced-module="metode"]').count(),0);
   assert.match(await page.locator('[data-spaced-progress]').innerText(),/^1 av 5/);
   await page.locator('[data-spaced-upcoming] summary').click();
   assert.equal(await page.locator('[data-spaced-upcoming-id="metode"]').count(),1);
   const firstStageSessions=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.evaluate(()=>{
     const key=window.PsychologyRoom.storageKeys.sessions,rows=JSON.parse(localStorage.getItem(key));
     rows.find(e=>e.type==='academy_lesson'&&e.source_id==='metode').created_at=new Date(Date.now()-6*86400000).toISOString();
     rows.find(e=>e.type==='academy_spaced_review'&&e.source_id==='metode').created_at=new Date(Date.now()-4*86400000).toISOString();
     localStorage.setItem(key,JSON.stringify(rows));
   });
   await page.reload();
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-spaced-module="metode"]').click();
   const secondQuestion=require('../data/psychology/psykoakademiet.json').modules.find(m=>m.id==='metode').questions[0];
   assert.match(await page.locator('[data-spaced-stage]').innerText(),/trinn 2\/5/);
   assert.equal(await page.locator('#tutor-content fieldset legend').innerText(),secondQuestion.prompt);
   assert.notEqual(secondQuestion.prompt,spacedQuestion.prompt);
   await page.locator('input[name="tutor_answer"][value="'+((secondQuestion.correct+1)%3)+'"]').check();
   assert.ok(await page.locator('[data-spaced-save]').isDisabled());
   await page.locator('input[name="tutor_answer"][value="'+secondQuestion.correct+'"]').check();
   await page.locator('[data-spaced-save]').click();
   assert.match(await page.locator('[data-spaced-result]').innerText(),/lagret/);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademySpacedReview().find(p=>p.id==='metode').stage),2);
   await page.evaluate(before=>localStorage.setItem(window.PsychologyRoom.storageKeys.sessions,before),firstStageSessions);
   await page.reload();
   await page.locator('[data-psych-nav="academy"]').click();
   const allReviewModules=require('../data/psychology/psykoakademiet.json').modules.slice(1,8);
   await page.evaluate(modules=>{
     const key=window.PsychologyRoom.storageKeys.sessions,rows=JSON.parse(localStorage.getItem(key));
     for(const [i,m] of modules.entries())rows.push({id:'synthetic_calendar_'+m.id,type:'academy_lesson',source_id:m.id,title:m.title,reflection:'',insight_points:0,created_at:new Date(Date.now()-(i<6?2:0)*86400000).toISOString()});
     localStorage.setItem(key,JSON.stringify(rows));
   },allReviewModules);
   await page.reload();
   await page.locator('[data-psych-nav="academy"]').click();
   assert.match(await page.locator('[data-spaced-count]').innerText(),/^6 fagmoduler/);
   assert.match(await page.locator('[data-spaced-progress]').innerText(),/^1 av 40/);
   assert.equal(await page.locator('[data-spaced-module]:visible').count(),4);
   const calendarBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-spaced-more] summary').click();
   assert.equal(await page.locator('[data-spaced-module]:visible').count(),6);
   await page.locator('[data-spaced-upcoming] summary').click();
   assert.equal(await page.locator('[data-spaced-upcoming-id]:visible').count(),2);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),calendarBefore);
   await page.evaluate(before=>localStorage.setItem(window.PsychologyRoom.storageKeys.sessions,before),originalReviewSessions);
   await page.reload();
   await page.locator('[data-psych-nav="academy"]').click();
   assert.match(await page.locator('[data-topic-count]').innerText(),/^1 av 35/);
   assert.equal(await page.locator('[data-topic-id]').count(),35);
   assert.equal(await page.locator('[data-topic-theory]').count(),35);
   const topicBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-topic-filter]').selectOption('completed');
   assert.match(await page.locator('[data-topic-visible]').innerText(),/^1 av 35/);
   await page.locator('[data-topic-chapter]:not([hidden]) summary').click();
   assert.equal(await page.locator('[data-topic-id]:visible').count(),1);
   await page.locator('[data-topic-open="metode"]').click();
   assert.ok(await page.locator('[data-academy-reading]').isVisible());
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-topic-chapter]').first().locator('summary').click();
   await page.locator('[data-topic-id="metode"] [data-topic-theory]').click();
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),topicBefore);
   await page.locator('[data-topic-filter]').selectOption('remaining');
   assert.match(await page.locator('[data-topic-visible]').innerText(),/^34 av 35/);
   await page.locator('[data-topic-filter]').selectOption('all');
   const summaryStorage=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-study-review]').click();
   assert.ok(await page.locator('[data-academy-reading]').isVisible());
   await page.locator('[data-psych-back="academy"]').click();
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),summaryStorage);
   const studyBefore=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.locator('#academy-status-filter').selectOption('completed');
   assert.equal(await page.locator('[data-academy-module]:visible').count(),1);
   assert.ok(await page.locator('[data-academy-module="metode"]').isVisible());
   await page.locator('#academy-status-filter').selectOption('remaining');
   assert.equal(await page.locator('[data-academy-module]:visible').count(),34);
   await page.locator('#academy-status-filter').selectOption('');
   await page.locator('[data-open-study]').click();
   assert.match(await page.locator('[data-study-progress]').innerText(),/1 av 35/);
   assert.equal(await page.locator('[data-study-chapter]').count(),6);
   const chapterData=require('../data/psychology/psykoakademiet.json').study_program.chapters;
   const chapterStorage=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   for(const chapter of chapterData){
     const section=page.locator('[data-study-chapter="'+chapter.chapter+'"]');
     const details=section.locator('details').first();
     await details.locator(':scope > summary').click();
     const form=section.locator('[data-chapter-choice]');
     assert.equal(await form.locator('textarea[required]').count(),0);
     assert.equal(await form.locator('textarea').inputValue(),'');
     assert.equal(await form.locator('input[type="radio"]').count(),3);
     await form.locator('input[value="'+((chapter.reflection_choice.correct+1)%3)+'"]').check();
     await form.locator('button[type="submit"]').click();
     assert.match(await form.locator('[data-chapter-feedback]').innerText(),/Best begrunnede svar/);
     await form.locator('input[value="'+chapter.reflection_choice.correct+'"]').check();
     await form.locator('button[type="submit"]').click();
     assert.match(await form.locator('[data-chapter-feedback]').innerText(),/^Riktig/);
     await details.locator(':scope > summary').click();
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),chapterStorage);
   assert.equal(await page.locator('[data-study-next]').getAttribute('data-study-next'),'fordypning_klassifikasjon');
   assert.equal(await page.locator('[data-study-jump]').count(),6);
   assert.equal(await page.locator('[data-study-jump][aria-current="step"]').count(),1);
   await page.locator('[data-study-jump]').last().click();
   assert.equal(await page.locator('[data-study-chapter] details[open]').count(),1);
   assert.ok(await page.locator('[data-study-chapter]').last().locator(':scope > details').evaluate(el=>el.open));

   const first=page.locator('[data-study-chapter]').first();
   assert.match(await first.locator('[data-study-chapter-progress]').innerText(),/1 av 9/);
   await first.locator('summary').first().click();
   assert.equal(await first.locator('[data-study-module]').count(),9);
   await page.locator('[data-study-next]').click();
   assert.match(await page.locator('.academy-lesson h3').innerText(),/Diagnosehistorie/);
   assert.ok(await page.locator('[data-study-completion]').isHidden());
   assert.equal(await page.locator('[data-lesson-phase]').count(),5);
   assert.equal(await page.locator('[data-lesson-section]:visible').count(),1);
   assert.match(await page.locator('[data-lesson-progress]').innerText(),/1 av 5/);
   for(let i=1;i<5;i++){
     await page.locator('[data-lesson-next]').click();
     assert.equal(await page.locator('[data-lesson-section]:visible').count(),1);
     assert.ok(await page.locator('[data-lesson-section="'+i+'"]').isVisible());
   }
   const answers=chapterData.length&&require('../data/psychology/psykoakademiet.json').modules.find(m=>m.id==='fordypning_klassifikasjon').questions;
   await page.locator('input[name="academy_0"][value="'+answers[0].correct+'"]').check();
   await page.locator('[data-lesson-prev]').click();
   await page.locator('[data-lesson-next]').click();
   assert.ok(await page.locator('input[name="academy_0"][value="'+answers[0].correct+'"]').isChecked());
   await page.locator('[data-lesson-all]').click();
   assert.equal(await page.locator('[data-lesson-section]:visible').count(),5);
   await page.locator('[data-lesson-phase="0"]').click();
   assert.equal(await page.locator('[data-lesson-section]:visible').count(),1);
   await page.locator('[data-psych-back="study"]').click();
   await page.locator('[data-study-chapter]').first().locator('summary').first().click();
   await page.locator('[data-study-exam]').first().click();
   assert.equal(await page.locator('[data-exam-question]').count(),9);
   await page.locator('[data-psych-back="study"]').click();
   assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),studyBefore);
   await page.locator('[data-psych-back="academy"]').click();
   await openDirectory(page);

   const beforeLab=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-open-lab]').click();
   assert.equal(await page.locator('[data-lab-id]').count(),3);
   await page.locator('[data-lab-id="anchor"]').click();
   assert.match(await page.locator('.lab-difference').innerText(),/15 poeng/);
   await page.locator('#lab-weight').selectOption('0');
   assert.match(await page.locator('.lab-difference').innerText(),/0 poeng/);
   await page.locator('[data-psych-back="lab"]').click();
   await page.locator('[data-lab-id="recall"]').click();
   assert.match(await page.locator('.lab-difference').innerText(),/-7 poeng/);
   await page.locator('#lab-delay').selectOption('week');
   assert.match(await page.locator('.lab-difference').innerText(),/25 poeng/);
   await page.locator('[data-psych-back="lab"]').click();
   await page.locator('[data-lab-id="confound"]').click();
   assert.match(await page.locator('.lab-difference').innerText(),/-14 poeng/);
   await page.locator('#lab-balance').selectOption('equal');
   assert.match(await page.locator('.lab-difference').innerText(),/10 poeng/);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),beforeLab);
   await page.locator('[data-lab-theory]').click();
   assert.ok(await page.locator('.psychology-room-theory-detail').isVisible());
   await openDirectory(page);
   await page.locator('[data-psych-action="workbench"]').first().click();
   await page.locator('fieldset').filter({has:page.locator('textarea[name="situation"]')}).locator('summary').click();
   await page.locator('textarea[name="situation"]').fill('Synthetic paper boat test');
   assert.equal(await page.locator('[data-workbench-stage]:visible').count(),1);
   await page.locator('[data-workbench-next]').click();
   await page.locator('fieldset').filter({has:page.locator('textarea[name="thoughts"]')}).locator('summary').click();
   await page.locator('textarea[name="thoughts"]').fill('Synthetic reflection');
   await page.locator('[data-workbench-prev]').click();
   assert.equal(await page.locator('textarea[name="situation"]').inputValue(),'Synthetic paper boat test');
   await page.locator('[data-workbench-next]').click();
   assert.equal(await page.locator('textarea[name="thoughts"]').inputValue(),'Synthetic reflection');
   for(let i=0;i<4;i++) await page.locator('[data-workbench-next]').click();
   assert.equal(await page.locator('[data-workbench-stage]:visible').count(),1);
   assert.equal(await page.locator('[data-workbench-step]').innerText(),'6 av 6');
   await page.locator('#psychologyRoomWorkbenchForm button[type="submit"]').click();
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries().length),1);
   await page.reload();
   await page.locator('#psychologyRoomTitle').waitFor();
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries()[0].situation),'Synthetic paper boat test');
   await page.locator('[data-psych-nav="profile"]').click();
   await page.locator('[data-psych-open-workbench]').first().click();
   const handoff=page.locator('[data-psych-open-aha-manually]');
   assert.equal(await handoff.getAttribute('href'),'https://echonetaha.github.io/AHA-EchoNet/psykologi.html');
   assert.equal(await handoff.getAttribute('target'),'_blank');
   assert.equal(await handoff.getAttribute('rel'),'noopener noreferrer');
   assert.equal(await handoff.getAttribute('referrerpolicy'),'no-referrer');
   const selected=page.locator('#psychologyRoomAhaShareForm [name="selected_insight"]');
   assert.equal(await selected.inputValue(),'','private note must not be prefilled');
   // Exercise the private archive using temporary synthetic data only.
   await page.locator('[data-psych-nav="profile"]').click();
   const archiveSnapshot=await page.evaluate(()=>{
    const key=window.PsychologyRoom.storageKeys.workbench;
    const mapKey=window.PsychologyRoom.storageKeys.innerMap;
    const snapshot=[localStorage.getItem(key),localStorage.getItem(mapKey)];
    const existing=JSON.parse(snapshot[0]);
    existing[0].created_at="2026-01-01T10:00:00Z";
    existing[0].follow_ups=[{id:"synthetic-follow",created_at:"2026-01-03T10:00:00Z",tried:"Synthetic rehearsal",outcome:"Synthetic unusual outcome"}];
    existing.push({id:"synthetic-archive-second",created_at:"2026-02-02T10:00:00Z",situation:"Synthetic second note <script>unsafe</script>",thoughts:"A different view"});
    localStorage.setItem(key,JSON.stringify(existing));
    window.PsychologyRoom.toggleInnerMap(existing[0].id);
    const group=window.PsychologyRoom.createInnerMapGroup("Synthetic group");
    const groups=window.PsychologyRoom.getInnerMapGroups();
    window.PsychologyRoom.setInnerMapGroup(existing[0].id,groups[0].id);
    return snapshot;
   });
   // Read-only theme journey projects only explicitly assigned map groups.
   const themeBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const themeNetwork=external.length;
   await page.locator('[data-open-theme-journeys]').click();
   assert.equal(await page.locator('[data-theme-group]').count(),1);
   await page.locator('[data-theme-group]').click();
   assert.match(await page.locator('[data-theme-summary]').innerText(),/1 refleksjoner/);
   assert.equal(await page.locator('#theme-note option').count(),1);
   assert.match(await page.locator('.theme-focus').innerText(),/Synthetic paper boat/);
   assert.ok(!(await page.locator('.theme-focus').innerText()).includes('Synthetic second note'));
   await page.locator('.theme-stages [data-theme-stage="perspectives"]').click();
   assert.match(await page.locator('.theme-focus').innerText(),/ikke valgt fagperspektiver/);
   await page.locator('[data-theme-lenses]').click();
   await page.locator('[data-psych-back^="note:"]').click();
   await page.locator('[data-psych-back^="theme:"]').click();
   assert.equal(await page.locator('.theme-stages [aria-current="step"]').getAttribute('data-theme-stage'),'perspectives');
   await page.locator('.theme-stages [data-theme-stage="continuation"]').click();
   assert.match(await page.locator('.theme-focus').innerText(),/1 tidligere oppfølginger/);
   await page.locator('[data-theme-followup]').click();
   assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-followup-heading')),true);
   await page.locator('[data-psych-back^="theme:"]').click();
   assert.equal(await page.locator('.theme-stages [aria-current="step"]').getAttribute('data-theme-stage'),'continuation');
   await page.locator('.theme-stages [data-theme-stage="synthesis"]').click();
   assert.match(await page.locator('.theme-focus').innerText(),/Hva har endret seg/);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),themeBefore);
   assert.equal(external.length,themeNetwork);
   assert.equal(await page.locator('[data-theme-note-step="-1"]').isDisabled(),true);
   assert.equal(await page.locator('[data-theme-note-step="1"]').isDisabled(),true);
   assert.equal(await page.locator('#theme-compare-note').count(),0);
   const themeMapBefore=await page.evaluate(()=>{
     const key=window.PsychologyRoom.storageKeys.innerMap;
     const before=localStorage.getItem(key);
     window.PsychologyRoom.toggleInnerMap("synthetic-archive-second");
     window.PsychologyRoom.setInnerMapGroup("synthetic-archive-second",window.PsychologyRoom.getInnerMapGroups()[0].id);
     return before;
   });
   await page.locator('.theme-stages [data-theme-stage="experience"]').click();
   const themePairBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   assert.match(await page.locator('[data-theme-summary]').innerText(),/2 refleksjoner/);
   await page.locator('#theme-note').selectOption('synthetic-archive-second');
   assert.match(await page.locator('.theme-focus').innerText(),/Synthetic second note/);
   const previous=page.locator('[data-theme-note-step="-1"]'), next=page.locator('[data-theme-note-step="1"]');
   if(await previous.isEnabled()) await previous.click(); else await next.click();
   assert.match(await page.locator('.theme-focus').innerText(),/Synthetic paper boat/);
   await page.locator('.theme-stages [data-theme-stage="synthesis"]').click();
   await page.locator('#theme-compare-note').selectOption('synthetic-archive-second');
   assert.equal(await page.locator('.theme-compare-grid article').count(),2);
   assert.match(await page.locator('[data-theme-comparison]').innerText(),/Synthetic second note/);
   assert.equal(await page.locator('[data-theme-comparison] script').count(),0);
   await page.locator('[data-theme-map]').click();
   assert.ok(await page.locator('[data-map-inspector]').isVisible());
   assert.equal(await page.locator('[data-psych-map-drag][aria-pressed="true"]').count(),1);
   assert.match(await page.locator('[data-map-inspector]').innerText(),/Synthetic paper boat/);
   await page.locator('[data-map-connect]').click();
   assert.equal(await page.locator('[data-map-panel="links"]').getAttribute('aria-pressed'),'true');
   assert.ok(await page.locator('#psychologyRoomLinkForm [name="from"]').inputValue());
   await page.locator('[data-psych-back^="theme:"]').click();
   assert.equal(await page.locator('.theme-stages [aria-current="step"]').getAttribute('data-theme-stage'),'synthesis');
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),themePairBefore);
   assert.equal(external.length,themeNetwork);
   await page.evaluate(before=>localStorage.setItem(window.PsychologyRoom.storageKeys.innerMap,before),themeMapBefore);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),themeBefore);
   await page.locator('[data-theme-list]').click();
   await page.locator('[data-psych-back="profile"]').click();
   await page.locator('[data-psych-overview-archive]').click();
   const archiveBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const archiveNetwork=external.length;
   assert.equal(await page.locator('[data-archive-open]').count(),2);
   await page.locator('#archive-query').fill('UNUSUAL outcome');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('[data-archive-clear]').click();
   await page.locator('#archive-group').selectOption('group-1');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('[data-archive-clear]').click();
   await page.locator('#archive-from').fill('2026-02-01');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('#archive-to').fill('2026-01-01');
   assert.equal(await page.locator('[data-archive-open]').count(),0);
   assert.match(await page.locator('[data-archive-count]').innerText(),/Fra-dato/);
   await page.locator('[data-archive-clear]').click();
   await page.locator('#archive-follow').selectOption('yes');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('[data-archive-clear]').click();
   await page.locator('#archive-map').selectOption('yes');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('[data-archive-clear]').click();
   assert.ok(await page.locator('[data-archive-compare]').isDisabled());
   await page.locator('[data-archive-select]').first().check();
   await page.locator('[data-archive-select]').last().check();
   await page.locator('[data-archive-compare]').click();
   assert.equal(await page.locator('.archive-compare-grid article').count(),2);
   assert.match(await page.locator('[data-archive-comparison]').innerText(),/Synthetic unusual outcome/);
   assert.equal(await page.locator('[data-archive-comparison] script').count(),0);
   await page.locator('[data-archive-unselect]').click();
   assert.ok(!(await page.locator('[data-archive-comparison]').isVisible()));
   await page.locator('[data-archive-open]').first().click();
   await page.locator('[data-psych-back="archive"]').click();
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),archiveBefore);
   assert.equal(external.length,archiveNetwork);
   // Follow-up queue: the last explicit note supersedes earlier intentions.
   await page.evaluate(()=>{
    const key=window.PsychologyRoom.storageKeys.workbench;
    const notes=JSON.parse(localStorage.getItem(key));
    notes[0].next_step="Synthetic obsolete intention";
    notes[1].next_step="Synthetic current intention";
    localStorage.setItem(key,JSON.stringify(notes));
   });
   await page.locator('[data-psych-nav="profile"]').click();
   const threadBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const threadNetwork=external.length;
   await page.locator('[data-psych-overview-followups]').click();
   assert.equal(await page.locator('[data-followup-open]').count(),1);
   assert.match(await page.locator('[data-followup-results]').innerText(),/Synthetic current intention/);
   assert.ok(!(await page.locator('[data-followup-results]').innerText()).includes('Synthetic obsolete intention'));
   await page.locator('#followup-filter').selectOption('none');
   assert.equal(await page.locator('[data-followup-open]').count(),1);
   assert.match(await page.locator('[data-followup-results]').innerText(),/Ingen ny intensjon/);
   await page.locator('#followup-filter').selectOption('all');
   await page.locator('#followup-sort').selectOption('old');
   assert.match(await page.locator('.reflection-thread').first().innerText(),/Synthetic paper boat/);
   await page.locator('#followup-filter').selectOption('planned');
   await page.locator('[data-followup-open]').click();
   assert.match(await page.locator('.reflection-continuation').innerText(),/Synthetic current intention/);
   assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-followup-heading')),true);
   assert.equal(await page.locator('#psychologyRoomWorkbenchFollowUpForm textarea[name="tried"]').inputValue(),'');
   await page.locator('[data-psych-back="followups"]').click();
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),threadBefore);
   assert.equal(external.length,threadNetwork);
   await page.locator('[data-followup-open]').click();
   const followForm=page.locator('#psychologyRoomWorkbenchFollowUpForm');
   await followForm.locator('fieldset').filter({has:page.locator('textarea[name="tried"]')}).locator('summary').click();
   await followForm.locator('[name="tried"]').fill('Synthetic changed plan');
   await followForm.locator('fieldset').filter({has:page.locator('textarea[name="outcome"]')}).locator('summary').click();
   await followForm.locator('[name="outcome"]').fill('Synthetic outcome');
   await followForm.locator('fieldset').filter({has:page.locator('textarea[name="new_view"]')}).locator('summary').click();
   await followForm.locator('[name="new_view"]').fill('Synthetic revised understanding');
   await followForm.locator('fieldset').filter({has:page.locator('textarea[name="next_step"]')}).locator('summary').click();
   await followForm.locator('[name="next_step"]').fill('Synthetic new intention');
   await followForm.locator('button[type="submit"]').click();
   await page.locator('[data-psych-back="followups"]').click();
   assert.match(await page.locator('[data-followup-results]').innerText(),/Synthetic new intention/);
   assert.match(await page.locator('[data-followup-results]').innerText(),/Synthetic revised understanding/);
   assert.ok(!(await page.locator('[data-followup-results]').innerText()).includes('Synthetic current intention'));
   assert.equal(external.length,threadNetwork);
   await page.evaluate(snapshot=>{
    const keys=[window.PsychologyRoom.storageKeys.workbench,window.PsychologyRoom.storageKeys.innerMap];
    keys.forEach((k,i)=>snapshot[i]===null?localStorage.removeItem(k):localStorage.setItem(k,snapshot[i]));
   },archiveSnapshot);
   await page.locator('[data-psych-nav="profile"]').click();
   await page.locator('[data-psych-open-workbench]').first().click();
   const lensBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const lensNetwork=external.length;
   await page.locator('[data-reflection-lenses]').click();
   assert.equal(await page.locator('#lens-first option').count(),36);
   assert.equal(await page.locator('[data-lens-card]').count(),0);
   const lensIds=["metode","kognisjon","laring","sosial","krise","helse","fordypning_atferd","fordypning_arbeidsminne","fordypning_motivasjon","fordypning_grupper","fordypning_sorg","fordypning_allianse","fordypning_klassifikasjon","fordypning_psykoanalyse","fordypning_trekk","fordypning_persepsjon","fordypning_tilknytning","fordypning_ensomhet","fordypning_krisetrygghet","fordypning_medvirkning","fordypning_bevissthet","fordypning_kognisjon","fordypning_humanisme","fordypning_emosjoner","fordypning_attribusjon","fordypning_stress","fordypning_sosial_laring","fordypning_identitet","fordypning_stigma","fordypning_kollektiv_krise","fordypning_tvangskontroll","fordypning_kognitiv_terapi","fordypning_institusjoner","fordypning_omsorg","fordypning_kriseintervensjon"];
   for(const id of lensIds){
    await page.locator('#lens-first').selectOption(id);
    assert.equal(await page.locator('[data-lens-card]').count(),1);
    assert.equal(await page.locator('[data-lens-card] li').count(),2);
   }
   await page.locator('#lens-first').selectOption('fordypning_attribusjon');
   await page.locator('#lens-second').selectOption('fordypning_stress');
   assert.equal(await page.locator('[data-lens-card]').count(),2);
   assert.ok(await page.locator('[data-lens-synthesis]').isVisible());
   await page.locator('[data-lens-module]').first().click();
   assert.ok(await page.locator('[data-academy-reading]').isVisible());
   await page.locator('[data-psych-back^="lens:"]').click();
   assert.equal(await page.locator('#lens-first').inputValue(),'fordypning_attribusjon');
   assert.equal(await page.locator('#lens-second').inputValue(),'fordypning_stress');
   await page.locator('#lens-second').selectOption('fordypning_attribusjon');
   assert.equal(await page.locator('[data-lens-card]').count(),1);
   await page.locator('[data-lens-followup]').click();
   assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-followup-heading')),true);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),lensBefore);
   assert.equal(external.length,lensNetwork);
   // Explicit linking changes only the original note, never the selected perspective itself.
   await page.locator('[data-reflection-lenses]').click();
   await page.locator('#lens-first').selectOption('fordypning_stress');
   await page.locator('[data-lens-add="stressvurdering"]').click();
   assert.equal(await page.locator('[data-lens-remove="stressvurdering"]').count(),1);
   assert.ok(await page.locator('[data-lens-add="stressvurdering"]').isDisabled());
   assert.deepEqual(await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries()[0].theory_ids),['stressvurdering']);
   await page.locator('[data-psych-back^="note:"]').click();
   assert.match(await page.locator('[data-reflection-link-count]').innerText(),/1 selvvalgte/);
   await page.locator('[data-reflection-lenses]').click();
   assert.equal(await page.locator('#lens-first').inputValue(),'fordypning_stress');
   await page.locator('#lens-second').selectOption('fordypning_attribusjon');
   await page.locator('[data-lens-add="hverdagsattribusjon_og_vaner"]').click();
   assert.deepEqual(await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries()[0].theory_ids),['stressvurdering','hverdagsattribusjon_og_vaner']);
   await page.locator('[data-psych-nav="profile"]').click();
   await page.locator('[data-psych-overview-archive]').click();
   await page.locator('#archive-theory').selectOption('stressvurdering');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('#archive-theory').selectOption('unlinked');
   assert.equal(await page.locator('[data-archive-open]').count(),0);
   await page.locator('[data-archive-clear]').click();
   await page.locator('#archive-query').fill('mestringsressurser');
   assert.equal(await page.locator('[data-archive-open]').count(),1);
   await page.locator('[data-archive-open]').click();
   await page.locator('[data-reflection-lenses]').click();
   await page.locator('[data-lens-view="fordypning_attribusjon"]').click();
   assert.equal(await page.locator('#lens-first').inputValue(),'fordypning_attribusjon');
   await page.locator('[data-lens-remove="stressvurdering"]').click();
   await page.locator('[data-lens-remove="hverdagsattribusjon_og_vaner"]').click();
   assert.equal(await page.evaluate(()=>Object.hasOwn(window.PsychologyRoom.getWorkbenchEntries()[0],'theory_ids')),false);
   await page.locator('[data-psych-back^="note:"]').click();
   await page.locator('[data-psych-back="archive"]').click();
   await page.locator('[data-psych-back="profile"]').click();
   await page.locator('[data-psych-open-workbench]').first().click();
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),lensBefore);
   assert.equal(external.length,lensNetwork);
   const beforeHandoff=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const externalBefore=external.length;
   await page.evaluate(()=>{
     window.__syntheticCopied=null;
     Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
       writeText:async text=>{window.__syntheticCopied=text;}
     }});
   });
   await selected.fill('Synthetic selected insight only');
   assert.equal(await page.evaluate(()=>window.__syntheticCopied),null);
   await page.locator('[data-psych-copy-aha]').click();
   assert.equal(await page.evaluate(()=>window.__syntheticCopied),'Synthetic selected insight only');
   assert.match(await page.locator('#psychologyRoomAhaShareStatus').innerText(),/Åpne AHA separat/);
   assert.equal(await handoff.getAttribute('href'),'https://echonetaha.github.io/AHA-EchoNet/psykologi.html');
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),beforeHandoff);
   assert.equal(external.length,externalBefore,'copying must make no network requests');
   assert.equal(context.pages().length,1,'copying must not open a window');
   await page.locator('[data-psych-nav="profile"]').click();
   const vault=page.locator('#psychologyAccountVaultPilot a');
   assert.equal(await vault.getAttribute('href'),'https://echonetaha.github.io/AHA-EchoNet/psykologi-vault.html');
   assert.equal(await vault.getAttribute('rel'),'noopener noreferrer');
   assert.equal(await page.locator('.psychology-room-personal-overview .psyko-activity-mark svg').count(),7);
   await page.locator('[data-psych-overview-map]').click();
   assert.equal(await page.locator('[data-map-panel]').count(),6);
   assert.equal(await page.locator('[data-map-content]:visible').count(),1);
   assert.equal(await page.locator('[data-map-panel="notes"]').getAttribute('aria-pressed'),'true');
   await page.locator('[data-psych-map-add]').first().click();
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getInnerMapIds().length),1);
   assert.ok(await page.locator('.psychology-room-map-stage').isVisible());
   const mapStorage=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-psych-map-drag]').first().focus();
   assert.ok(await page.locator('[data-map-inspector]').isVisible());
   assert.equal(await page.locator('[data-psych-map-drag][aria-pressed="true"]').count(),1);
   await page.locator('[data-map-clear]').click();
   assert.equal(await page.locator('[data-map-inspector]').isVisible(),false);
   for(const id of ['groups','links','timeline','details','notes']){
     await page.locator('[data-map-panel="'+id+'"]').click();
     assert.equal(await page.locator('[data-map-content]:visible').count(),1);
     assert.ok(await page.locator('[data-map-content="'+id+'"]').isVisible());
     assert.ok(await page.locator('.psychology-room-map-stage').isVisible());
   }
   // Return to the exact map panel after reading an original reflection.
   for(const [panel,selector] of [['details','[data-psych-map-open]'],['timeline','[data-psych-map-timeline-open]']]){
     await page.locator('[data-map-panel="'+panel+'"]').click();
     await page.locator(selector).first().click();
     assert.ok(await page.locator('.psychology-room-workbench-detail').isVisible());
     await page.locator('[data-psych-back="inner-map:'+panel+'"]').click();
     assert.equal(await page.locator('[data-map-panel="'+panel+'"]').getAttribute('aria-pressed'),'true');
     assert.ok(await page.locator('[data-map-content="'+panel+'"]').isVisible());
     await page.locator(selector).first().click();
     await page.locator('[data-psych-open-map]').click();
     assert.equal(await page.locator('[data-map-panel="'+panel+'"]').getAttribute('aria-pressed'),'true');
     assert.ok(await page.locator('.psychology-room-map-stage').isVisible());
   }
   await page.locator('[data-map-panel="map"]').click();
   assert.equal(await page.locator('[data-map-content]:visible').count(),0);
   assert.ok(await page.locator('.psychology-room-map-stage').isVisible());
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),mapStorage);
   await page.locator('[data-psych-nav="profile"]').click();
   const beforeDevelopment=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await page.locator('[data-open-development]').click();
   assert.match(await page.locator('#development-academy').innerText(),/1 av 35/);
   assert.equal(await page.locator('.development-stats strong').first().innerText(),'1');
   assert.equal(await page.locator('.development-section table tbody tr').count(),1);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),beforeDevelopment);
   await page.locator('#development-goal-form [name=title]').fill('Synthetic learning goal');
   await page.locator('#development-goal-form button[type=submit]').click();
   assert.match(await page.locator('.development-goals').innerText(),/Synthetic learning goal/);
   await page.locator('[data-goal-edit]').click();
   await page.locator('#development-goal-form [name=title]').fill('Synthetic revised goal');
   await page.locator('#development-goal-form button[type=submit]').click();
   await page.locator('[data-goal-toggle]').click();
   assert.match(await page.locator('.development-goals').innerText(),/Avsluttet av deg/);
   await page.locator('[data-goal-toggle]').click();
   assert.match(await page.locator('.development-goals').innerText(),/Aktivt mål/);
   await page.locator('#development-goal-form [name=title]').fill('Temporary synthetic goal');
   await page.locator('#development-goal-form button[type=submit]').click();
   page.once('dialog',dialog=>dialog.accept());
   await page.locator('.development-goals article').filter({hasText:'Temporary synthetic goal'}).locator('[data-goal-remove]').click();
   assert.equal(await page.locator('.development-goals article').count(),1);

   await page.locator('[data-psych-back="profile"]').click();
   await page.locator('[data-open-life-history]').click();
   const id=await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries()[0].id);
   await page.locator('#life-form [name=entry]').selectOption(id);
   await page.locator('#life-form [name=year]').fill('2018');
   await page.locator('#life-form [name=title]').fill('Synthetic life event');
   await page.locator('#life-form button[type=submit]').click();
   assert.equal(await page.locator('.life-year').innerText(),'2018');
   await page.locator('[data-life-edit]').click();
   await page.locator('#life-form [name=year]').fill('2019');
   await page.locator('#life-form button[type=submit]').click();
   assert.equal(await page.locator('.life-year').innerText(),'2019');
   await page.locator('[data-life-remove]').click();
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getLifeHistory().length),0);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getInnerMapIds().length),1);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.setLifeEvent(window.PsychologyRoom.getWorkbenchEntries()[0].id,{year:2019,title:'Synthetic life event'}).ok),true);
   await page.locator('[data-psych-nav="profile"]').click();
   const exportForm=page.locator('#psychologyPrivateBackupExport');
   await exportForm.locator('[name=password]').fill('synthetic-test-password');
   await exportForm.locator('[name=confirm_password]').fill('synthetic-test-password');
   await exportForm.locator('[name=full_archive]').check();
   await exportForm.locator('button[type=submit]').click();
   const link=exportForm.locator('a[download]');
   await link.waitFor();
   assert.match(await link.getAttribute('download'),/^psykorom-komplett-/);
   const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
   assert.equal(await download.failure(),null);
   const archive=await fs.readFile(await download.path(),'utf8');
   assert.equal(JSON.parse(archive).format,'psykorom-full-encrypted-archive-v1');
   assert.ok(!archive.includes('Synthetic paper boat test'));
   const target=await browser.newContext(options);
   try {
    const dest=await target.newPage();
    await dest.goto(origin+'/');
    await dest.locator('#psychologyRoomTitle').waitFor();
    await dest.locator('[data-psych-nav="profile"]').click();
    await dest.locator('.psychology-room-backup-restore summary').click();
    const restore=dest.locator('#psychologyPrivateBackupRestore');
    await restore.locator('[name=file]').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(archive)});
    await restore.locator('[name=password]').fill('synthetic-test-password');
    await restore.locator('[name=full_archive]').check();
    await restore.locator('[name=confirm]').check();
    await restore.locator('button[type=submit]').click();
    await dest.waitForFunction(()=>window.PsychologyRoom.getWorkbenchEntries().length===1);
    assert.equal(await dest.evaluate(()=>window.PsychologyRoom.getInnerMapIds().length),1);
    assert.equal(await dest.evaluate(()=>window.PsychologyRoom.getLifeHistory()[0].life_event.year),2019);
    await dest.locator('[data-psych-nav="profile"]').click();
    await dest.locator('[data-open-development]').click();
    assert.match(await dest.locator('.development-goals').innerText(),/Synthetic revised goal/);

    await dest.locator('[data-psych-nav="academy"]').click();
    assert.match(await dest.locator('[data-academy-module="metode"]').innerText(),/Fullført/);
   } finally {await target.close();}
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);assert.deepEqual(external,[]);
  }finally{await browser.close();}
 });
}

for (const [name, engine, options] of [
 ['Chromium', chromium, {viewport:{width:390,height:844}}],
 ['iPad WebKit', webkit, devices['iPad Pro 11']]
]) {
 test(name+' all practice forms complete without writing', async()=>{
  const browser=await engine.launch({headless:true});
  try {
   const page=await browser.newPage(options);
   await page.goto(origin+'/');
   await page.locator('[data-room-directory]').waitFor();
     await page.locator('[data-room-directory]').click();
   const exerciseData=require('../data/psychology/psychology_exercises.json').exercises;
   const toolData=require('../data/psychology/cbt_tools.json').tools;
   for(const [workspace, itemAttr, formId, items] of [
    ['exercises','exercise','#psychologyRoomExerciseForm',exerciseData],
    ['tools','tool','#psychologyRoomToolForm',toolData]
   ]) {
    for(const item of items) {
     await page.locator('[data-workspace-id="'+workspace+'"]').click();
     await page.locator('[data-'+itemAttr+'-id="'+item.id+'"]').click();
     const form=page.locator(formId);
     await form.waitFor();
     assert.equal(await form.locator('textarea[required],input[type="text"][required]').count(),0);
     assert.equal(await form.locator('textarea').count(),1);
     assert.equal(await form.locator('textarea').inputValue(),'');
     const groups=form.locator('fieldset');
     assert.equal(await groups.count(),item.steps.length+(item.reflection_questions||[]).length);
     for(const group of await groups.all()) {
      assert.ok(await group.locator('input[type="radio"]').count()>=3);
      await group.locator('input[type="radio"]').first().check();
     }
     assert.equal(await form.evaluate(el=>el.checkValidity()),true);
     await form.locator('button[type="submit"]').click();
     await page.locator('[data-room-directory]').waitFor();
     await page.locator('[data-room-directory]').click();
    }
   }
   await openDirectory(page);
   await page.locator('[data-psych-action="workbench"]').first().click();
   const workbench=page.locator('#psychologyRoomWorkbenchForm');
   assert.equal(await workbench.locator('textarea[required]').count(),0);
   for(const field of ['situation','thoughts','feelings','body','actions','next_step']){
    assert.equal(await workbench.locator('[data-workbench-stage]:visible').count(),1);
    await workbench.locator('input[name="'+field+'_choice"]').first().check();
    assert.equal(await workbench.locator('textarea[name="'+field+'"]').inputValue(),'');
    if(field!=='next_step') await workbench.locator('[data-workbench-next]').click();
   }
   await workbench.locator('button[type="submit"]').click();
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries()[0].situation),'En samtale eller melding');
   await page.locator('[data-psych-nav="profile"]').click();
   await page.locator('[data-psych-open-workbench]').first().click();
   const follow=page.locator('#psychologyRoomWorkbenchFollowUpForm');
   assert.equal(await follow.locator('textarea[required]').count(),0);
   for(const field of ['tried','outcome','new_view','next_step']){
    await follow.locator('input[name="'+field+'_choice"]').first().check();
    assert.equal(await follow.locator('textarea[name="'+field+'"]').inputValue(),'');
   }
   await follow.locator('button[type="submit"]').click();
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getWorkbenchEntries()[0].follow_ups[0].outcome),'Situasjonen ble lettere');
   await openDirectory(page);
   await page.locator('[data-psych-action="journal"]').first().click();
   const journal=page.locator('#psychologyRoomJournalForm');
   assert.equal(await journal.locator('textarea[required]').count(),0);
   await journal.locator('input[name="reflection_choice"]').first().check();
   assert.equal(await journal.locator('textarea').inputValue(),'');
   await journal.locator('button[type="submit"]').click();
   await page.locator('[data-room-directory]').waitFor();
     await page.locator('[data-room-directory]').click();
   const paths=require('../data/psychology/psychology_paths.json').paths;
   assert.equal(paths.length,6);
   assert.equal(paths.reduce((total,path)=>total+path.days.length,0),42);
   for(const path of paths){
    await openDirectory(page);
    await page.locator('[data-workspace-id="paths"]').click();
    await page.locator('[data-path-id="'+path.id+'"]').click();
    await page.locator('[data-start-path]').click();
    for(const day of path.days){
     assert.match(await page.locator('.psychology-room-active-day h4').innerText(),new RegExp('Dag '+day.day+':'));
     const choice=page.locator('#psychologyRoomDayChoice');
     const note=page.locator('#psychologyRoomDayReflection');
     assert.deepEqual(await choice.locator('option').evaluateAll(els=>els.map(el=>el.value)),['',...day.choices]);
     assert.equal(await note.inputValue(),'');
     assert.equal(await note.getAttribute('required'),null);
     // Empty answers cannot advance. Declining to answer is a valid selection.
     await page.locator('[data-complete-path-day]').click();
     assert.equal(await page.evaluate(id=>window.PsychologyRoom.getPathProgress(id).current_day,path.id),day.day);
     const selected=day.day%2===0?'Ønsker ikke å svare':day.choices[0];
     await choice.selectOption(selected);
     if(day.day===1){
      await page.locator('[data-save-day-reflection]').click();
      assert.equal(await choice.inputValue(),selected);
      assert.equal(await note.inputValue(),'');
     }
     await page.locator('[data-complete-path-day]').click();
     const progress=await page.evaluate(id=>window.PsychologyRoom.getPathProgress(id),path.id);
     assert.deepEqual(progress.completed_days,path.days.slice(0,day.day).map(item=>item.day));
    }
    const progress=await page.evaluate(id=>window.PsychologyRoom.getPathProgress(id),path.id);
    assert.ok(progress.completed_at);
    assert.ok(progress.reward_claimed_at);
    assert.equal(await page.locator('[data-complete-path-day]').count(),0);
   }
  } finally { await browser.close(); }
 });
}

for (const [name,engine,options] of [
 ['desktop Chromium',chromium,{viewport:{width:1440,height:900}}],
 ['mobile Chromium',chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
 ['iPad WebKit',webkit,devices['iPad Pro 11']]
]) {
 test(name+' reflection journey saves only after review',async()=>{
  const browser=await engine.launch({headless:true});
  try {
   const context=await browser.newContext(options),page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(origin+'/');
   await page.locator('[data-room-directory]').click();
   await page.locator('[data-workspace-id="tests"]').click();
   const before=await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1'));
   await page.locator('[data-test-id="stressprofil_kort_v1"]').click();
   assert.equal(await page.locator('.psychology-room-journey-question').count(),1);
   assert.ok(await page.locator('[data-journey-next]').isDisabled());
   for(let i=0;i<5;i++){
    assert.equal(await page.locator('.psychology-room-journey-question').count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
    await page.locator('input[name="journey-answer"][value="3"]').check();
    await page.locator('[data-journey-next]').click();
   }
   assert.equal(await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1')),before);
   assert.equal(await page.locator('[data-journey-edit]').count(),5);
   await page.locator('[data-journey-edit="4"]').click();
   assert.ok(await page.locator('input[name="journey-answer"][value="3"]').isChecked());
   await page.locator('input[name="journey-answer"][value="5"]').check();
   await page.locator('[data-journey-next]').click();
   assert.match(await page.locator('[data-journey-edit="4"]').innerText(),/Stemmer svært godt/);
   await page.locator('[data-journey-save]').click();
   const result=await page.evaluate(()=>JSON.parse(localStorage.getItem('hg_psychology_sessions_v1')).at(-1));
   assert.equal(result.test_revision,4);
   assert.equal(result.response_items[4].value,5);
   assert.equal(result.dimensions,undefined);
   assert.equal(await page.locator('[data-journey-phenomenon]').count(),1);
   assert.equal(await page.locator('[data-journey-theory]').count(),1);
   assert.equal(await page.locator('[data-followup-item]').count(),5);
   assert.equal(await page.locator('[data-followup-panel]').isVisible(),false);
   const stored=await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1'));
   const bank=require('../data/psychology/psychology_tests.json').tests;
   const test=bank.find(t=>t.id==='stressprofil_kort_v1');
   await page.locator('[data-followup-item]').nth(4).click();
   assert.ok((await page.locator('[data-followup-panel]').innerText()).includes(test.questions[4].follow_up.high));
   await page.locator('[data-followup-item]').first().click();
   assert.ok((await page.locator('[data-followup-panel]').innerText()).includes(test.questions[0].follow_up.mixed));
   assert.equal(await page.locator('[data-followup-item][aria-pressed="true"]').count(),1);
   await page.locator('[data-followup-close]').click();
   assert.equal(await page.locator('[data-followup-panel]').isVisible(),false);
   assert.equal(await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1')),stored);
   await page.locator('.psychology-room-dialogue summary').click();
   assert.equal(await page.locator('[data-dialogue-pair]').count(),3);
   await page.locator('[data-dialogue-pair]').first().click();
   assert.ok((await page.locator('[data-dialogue-panel]').innerText()).includes(test.dialogue_pairs[0].prompts.equal));
   assert.equal(await page.locator('.psychology-room-dialogue-answers > div').count(),2);
   await page.locator('[data-dialogue-pair]').nth(1).click();
   assert.equal(await page.locator('[data-dialogue-pair][aria-pressed="true"]').count(),1);
   await page.locator('[data-dialogue-close]').click();
   assert.equal(await page.locator('[data-dialogue-panel]').isVisible(),false);
   assert.equal(await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1')),stored);
   await page.locator('.psychology-room-test-insight summary').click();
   const insightForm=page.locator('[data-test-insight-form]');
   await insightForm.locator('[name="situation"]').fill('Syntetisk situasjon');
   await insightForm.locator('[name="thoughts"]').fill('Syntetisk egen innsikt');
   await insightForm.locator('[name="next_step"]').fill('Syntetisk neste steg');
   await insightForm.locator('button[type="submit"]').click();
   assert.ok((await page.locator('[data-test-insight-status]').innerText()).includes('ikke lagt i kartet automatisk'));
   assert.equal(await page.locator('[data-test-insight-form]').isVisible(),false);
   await page.locator('[data-test-insight-map]').click();
   await page.locator('[data-map-panel="notes"]').click();
   const candidate=page.locator('[data-psych-map-add]').filter({hasText:'Syntetisk situasjon'});
   assert.equal(await candidate.count(),1);
   const id=await candidate.getAttribute('data-psych-map-add');
   await candidate.click();
   assert.equal(await page.locator('[data-psych-map-remove="'+id+'"]').count(),1);
   await page.locator('[data-map-panel="details"]').click();
   assert.equal(await page.locator('[data-psych-map-remove="'+id+'"]').isVisible(),true);
   await page.locator('[data-psych-map-remove="'+id+'"]').click();
   await page.locator('[data-map-panel="notes"]').click();
   assert.equal(await page.locator('[data-psych-map-add="'+id+'"]').isVisible(),true);
   assert.equal(await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1')),stored);
   await page.locator('[data-psych-map-new]').click();
   assert.ok(await page.locator('#psychologyRoomWorkbenchForm').isVisible());
   const draftStorage = await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const firstAnswer=page.locator('input[name="situation_choice"]').first();
   const firstValue=await firstAnswer.getAttribute('value');
   await firstAnswer.check();
   await page.locator('[data-workbench-next]').click();
   await page.locator('input[name="thoughts_choice"]').first().check();
   const thoughtValue=await page.locator('input[name="thoughts_choice"]:checked').getAttribute('value');
   await page.locator('[data-psych-nav="profile"]').click();
   await openDirectory(page);
   await page.locator('[data-workspace-id="workbench"]').click();
   assert.match(await page.locator('[data-workbench-step]').innerText(),/2 av 6/);
   assert.equal(await page.locator('input[name="thoughts_choice"]:checked').getAttribute('value'),thoughtValue);
   await page.locator('[data-workbench-prev]').click();
   assert.equal(await page.locator('input[name="situation_choice"]:checked').getAttribute('value'),firstValue);
   page.once('dialog',dialog=>dialog.dismiss());
   await page.locator('[data-workbench-discard]').click();
   assert.ok(await page.locator('input[name="situation_choice"]:checked').count());
   page.once('dialog',dialog=>dialog.accept());
   await page.locator('[data-workbench-discard]').click();
   assert.equal(await page.locator('#psychologyRoomWorkbenchForm input:checked').count(),0);
   assert.ok(await page.locator('[data-workbench-discard]').isHidden());
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),draftStorage);

   await openDirectory(page);
   await page.locator('[data-workspace-id="tests"]').click();
   await page.locator('[data-test-id="stressprofil_kort_v1"]').click();
   await page.locator('input[name="journey-answer"][value="1"]').check();
   await page.locator('[data-journey-exit]').click();
   assert.equal(await page.locator('[data-test-id]').count(),9);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('hg_psychology_sessions_v1')).length),1);
   // Add a synthetic earlier completed reflection to test history without private user data.
   await page.evaluate(()=>{const key='hg_psychology_sessions_v1';const rows=JSON.parse(localStorage.getItem(key));const old={...rows[0],id:'synthetic-earlier',created_at:'2025-01-01T12:00:00.000Z',response_items:rows[0].response_items.map(q=>({...q,value:1,label:'Stemmer ikke'}))};localStorage.setItem(key,JSON.stringify([old,...rows]));});
   const snapshot=await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1'));
   await page.locator('[data-psych-nav="profile"]').click();
   await page.locator('[data-open-test-history]').click();
   assert.equal(await page.locator('[data-test-history-select]').count(),2);
   await page.locator('[data-test-history-select]').first().check();
   await page.locator('[data-test-history-select]').last().check();
   await page.locator('[data-test-history-compare]').click();
   assert.equal(await page.locator('[data-test-history-result] .psychology-room-dialogue-answers').count(),5);
   assert.ok((await page.locator('[data-test-history-message]').innerText()).includes('Ingen utviklingsscore'));
   await page.locator('[data-test-history-reset]').click();
   assert.equal(await page.locator('[data-test-history-result]').isVisible(),false);
   await page.locator('[data-test-history-reopen]').first().click();
   assert.equal(await page.locator('[data-followup-item]').count(),5);
   assert.equal(await page.evaluate(()=>localStorage.getItem('hg_psychology_sessions_v1')),snapshot);
   await page.locator('[data-psych-back="test-history"]').click();
   assert.equal(await page.locator('[data-test-history-select]').count(),2);
   assert.deepEqual(errors,[]);
  } finally {await browser.close();}
 });
}



for(const [name,engine,options] of [
 ['Chromium',chromium,{viewport:{width:390,height:844}}],
 ['iPad WebKit',webkit,devices['iPad Pro 11']]
]){
 test(name+' guided Academy lesson retains authored sections and in-progress answers',async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on('pageerror',error=>errors.push(String(error)));
   await page.goto(origin+'/');
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-academy-module="metode"]').click();
   const root=page.locator('[data-lesson-root]'),mode=page.locator('[data-lesson-mode]');
   const all=await root.locator(':scope > section, :scope > form').count();
   assert.ok(all>=8);
   const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await mode.click();
   assert.equal(await mode.getAttribute('aria-pressed'),'true');
   assert.equal(await root.locator(':scope > section:visible, :scope > form:visible').count(),1);
   assert.ok(await page.locator('[data-lesson-prev]').isDisabled());
   assert.equal(await page.locator('[data-lesson-select] option').count(),all);
   for(let i=1;i<all;i++){
    await page.locator('[data-lesson-next]').click();
    assert.equal(await page.locator('[data-lesson-select]').inputValue(),String(i));
    assert.equal(await root.locator(':scope > section:visible, :scope > form:visible').count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   }
   assert.ok(await page.locator('[data-lesson-next]').isDisabled());
   const quizIndex=await root.locator(':scope > section, :scope > form').evaluateAll(els=>els.findIndex(el=>el.id==='academy-quiz'));
   await page.locator('[data-lesson-select]').selectOption(String(quizIndex));
   await page.locator('#academy-quiz input[type=radio]').first().check();
   await page.locator('[data-lesson-prev]').click();
   await page.locator('[data-lesson-next]').click();
   assert.ok(await page.locator('#academy-quiz input[type=radio]').first().isChecked());
   await mode.click();
   assert.equal(await mode.getAttribute('aria-pressed'),'false');
   assert.equal(await root.locator(':scope > section:visible, :scope > form:visible').count(),all);
   assert.ok(await page.locator('#academy-quiz input[type=radio]').first().isChecked());
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}

for(const [name,engine,options] of [
 ['Chromium',chromium,{viewport:{width:390,height:844},reducedMotion:'reduce'}],
 ['iPad WebKit',webkit,{...devices['iPad Pro 11'],reducedMotion:'reduce'}]
]){
 test(name+' original educational illustrations retain content and respect reduced motion',async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(origin+'/');
   const theoryData=require('../data/psychology/psychology_theories.json');
   for(const chapter of theoryData.chapters){
    await page.locator('[data-psych-nav="theories"]').click();
    const theory=theoryData.theories.find(t=>t.chapter_id===chapter.id);
    const button=page.locator('[data-theory-id="'+theory.id+'"]');
    if(!(await button.isVisible()))await button.evaluate(el=>{const details=el.closest('details');if(details)details.open=true;});
    await button.click();
    const art=page.locator('[data-chapter-art="'+chapter.id+'"]');
    assert.equal(await art.count(),1);
    assert.equal(await art.getAttribute('aria-hidden'),'true');
    assert.equal(await art.locator('.psyko-art-orbit').evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   }
   for(const id of ['tankelesing','alt_eller_ingenting_tenkning','bekreftelsesbias','ruminasjon','spotlight_effekten','arbeidsminne']){
    await page.locator('[data-psych-nav="phenomena"]').click();
    await page.locator('[data-phenomenon-id="'+id+'"]').click();
    const art=page.locator('[data-phenomenon-art="'+id+'"]');
    assert.ok(await art.isVisible());
    assert.equal(await art.locator('.psyko-phenomenon-labels span').count(),2);
    assert.match(await art.locator('figcaption').innerText(),/Prinsippskisse/i);
    assert.ok(await page.locator('.psychology-room-phenomenon-detail .psychology-room-lead').isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   }
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}


test('iPad landscape rail remains accessible on rotation and while reading',async()=>{
 const browser=await webkit.launch({headless:true});
 try{
  const page=await browser.newPage({...devices['iPad Pro 11'],viewport:{width:1194,height:834}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(origin+'/');
  await page.locator('#psychologyRoomTitle').waitFor({state:'visible'});
  const measure=()=>page.evaluate(()=>{
   const nav=document.querySelector('.psychology-room-footer'),content=document.querySelector('#psykorom-content'),header=document.querySelector('.psychology-room-header');
   const n=nav.getBoundingClientRect(),c=content.getBoundingClientRect(),h=header.getBoundingClientRect();
   return {rail:n.width<200,navFits:n.left>=-1&&n.right<=innerWidth+1&&n.top>=h.bottom-2&&n.bottom<=innerHeight+2,clear:c.left>=n.right-1,targets:[...nav.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44&&b.getBoundingClientRect().width>=44),noOverflow:document.documentElement.scrollWidth<=innerWidth+2};
  });
  assert.deepEqual(await measure(),{rail:true,navFits:true,clear:true,targets:true,noOverflow:true});
  await page.locator('[data-psych-nav="academy"]').click();
  await page.locator('[data-academy-module="metode"]').click();
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  assert.ok(await page.locator('.psychology-room-footer').isVisible());
  assert.equal(await page.locator('[data-psych-nav="academy"]').getAttribute('aria-current'),'page');
  await page.setViewportSize({width:834,height:1194});
  const portrait=await page.locator('.psychology-room-footer').boundingBox();
  assert.ok(portrait.width>800&&portrait.y>1000&&portrait.y+portrait.height<=1196);
  await page.setViewportSize({width:1194,height:834});
  assert.deepEqual(await measure(),{rail:true,navFits:true,clear:true,targets:true,noOverflow:true});
  assert.ok(await page.locator('[data-lesson-mode]').isVisible());
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

for(const [name,engine,options] of [
 ['mobile Chromium',chromium,{viewport:{width:390,height:844},hasTouch:true,isMobile:true}],
 ['landscape iPad WebKit',webkit,{...devices['iPad Pro 11'],viewport:{width:1194,height:834}}]
]){
 test(name+' unified room preview retains access, local privacy and Academy shortcuts',async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(origin+'/');
   await page.locator('#psychologyRoomTitle').waitFor();
   const open=async()=>{await page.locator('[data-psych-nav="home"]').click();};
   assert.equal(await page.locator('.psyko-portals button').count(),4);
   assert.equal(await page.locator('.psyko-workspace-group').count(),0);
   await open();
   await page.locator('.psyko-portals [data-psyko-room="0"]').click();
   assert.equal(await page.locator('.psyko-knowledge-map [data-workspace-id]').count(),6);
   await page.locator('[data-workspace-id="phenomena"]').click();
   assert.equal(await page.locator('[data-phenomenon-id]').count(),26);
   await open();
   await page.locator('.psyko-portals [data-psyko-room="1"]').click();
   assert.equal(await page.locator('[data-activity-id]').count(),6);
   const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   for(const id of ['workbench','relationships','tools','exercises','paths','journal']){
    await page.locator('[data-activity-id="'+id+'"]').click();
    assert.equal(await page.locator('[data-activity-stage]').getAttribute('data-activity-stage'),id);
    assert.equal(await page.locator('[data-workspace-id]').count(),1);
    assert.ok(await page.locator('[data-workspace-id="'+id+'"]').isVisible());
   }
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before);
   await open();
   await page.locator('.psyko-portals [data-psyko-room="2"]').click();
   assert.deepEqual(await page.locator('[data-personal-stat]').allTextContents(),['0','0','0','0']);
   await page.evaluate(()=>{
    const keys=window.PsychologyRoom.storageKeys;
    localStorage.setItem(keys.workbench,JSON.stringify([{id:'preview-a',situation:'PRIVATE_PREVIEW_A',created_at:'2026-01-01'},{id:'preview-b',situation:'PRIVATE_PREVIEW_B',created_at:'2026-01-02'}]));
    localStorage.setItem(keys.innerMap,JSON.stringify({selected_ids:['preview-a','preview-b'],links:[{from:'preview-a',to:'preview-b',kind:'similar'}],groups:[{id:'group-1',label:'PRIVATE_THEME_LABEL'}],assignments:{'preview-a':'group-1'}}));
    localStorage.setItem(keys.sessions,JSON.stringify([{type:'development_goal',id:'goal-preview',title:'PRIVATE_GOAL',goal_status:'active'}]));
   });
   const seeded=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   await open();await page.locator('.psyko-portals [data-psyko-room="2"]').click();
   assert.deepEqual(await page.locator('[data-personal-stat]').allTextContents(),['2','2','0','1']);
   assert.equal(await page.locator('.psyko-personal-graph circle').count(),2);
   assert.equal(await page.locator('.psyko-personal-graph line').count(),1);
   assert.doesNotMatch(await page.locator('#psykorom-content').innerText(),/PRIVATE_/);
   assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),seeded);
   await page.locator('[data-personal-action="themes"]').click();
   assert.equal(await page.locator('[data-theme-group]').count(),1);
   await open();await page.locator('[data-room-directory]').click();
   assert.equal(await page.locator('[data-workspace-id]').count(),17);
   await page.locator('[data-psych-nav="academy"]').click();
   assert.equal(await page.locator('[data-academy-chapter]').count(),6);
   const first=page.locator('[data-academy-chapter]').first();
   const id=await first.getAttribute('data-academy-chapter');
   await first.click();assert.equal(await first.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#academy-chapter-filter').inputValue(),id);
   await first.click();assert.equal(await page.locator('#academy-chapter-filter').inputValue(),'');
   const resume=await page.locator('[data-academy-continue]').getAttribute('data-academy-continue');
   assert.ok(await page.locator('[data-academy-module="'+resume+'"]').count());
   await page.locator('[data-academy-continue]').click();
   assert.ok(await page.locator('[data-lesson-root]').isVisible());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}


for(const [name,engine,options] of [
 ['Chromium',chromium,{viewport:{width:390,height:844},hasTouch:true}],
 ['iPad WebKit',webkit,devices['iPad Pro 11']]
]){
 test(name+' guided Academy quiz repeats only missed questions and saves once',async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(origin+'/');
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-open-study]').click();
   const id=await page.locator('[data-study-next]').getAttribute('data-study-next');
   const module=require('../data/psychology/psykoakademiet.json').modules.find(m=>m.id===id);
   const before=await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   await page.locator('[data-study-next]').click();
   await page.locator('[data-lesson-phase="4"]').click();
   const form=page.locator('#academy-quiz'),submit=form.locator('button[type="submit"]');
   for(let i=0;i<module.questions.length;i++){
    const q=module.questions[i],field=form.locator('[data-quiz-question="'+i+'"]');
    assert.equal(await form.locator('[data-quiz-question]:visible').count(),1);
    assert.ok(await field.isVisible());assert.ok(await submit.isDisabled());
    await field.locator('input[value="'+(i===0?(q.correct+1)%q.options.length:q.correct)+'"]').check();
    await submit.click();
    assert.match(await field.locator('[data-academy-feedback]').innerText(),i===0?/Undersøk videre/:/^Riktig/);
    assert.equal(await page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)),before);
    await form.locator('[data-quiz-next]').click();
   }
   assert.match(await form.locator('[data-quiz-round]').innerText(),/Repetisjon 1 · Spørsmål 1 av 1/);
   assert.match(await form.locator('[data-quiz-progress]').innerText(),new RegExp((module.questions.length-1)+' av '+module.questions.length));
   const missed=form.locator('[data-quiz-question="0"]');
   assert.ok(await missed.isVisible());
   await missed.locator('input[value="'+module.questions[0].correct+'"]').check();
   await submit.click();
   assert.match(await form.locator('#academy-result').innerText(),/Modulen er fullført/);
   assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)).filter(e=>e.type==='academy_lesson'&&e.source_id===id).length,id),1);
   assert.ok(await form.locator('[data-study-completion]').isVisible());
   await form.locator('[data-study-continue]').click();
   assert.match(await page.locator('[data-lesson-progress]').innerText(),/1 av 5/);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}

for(const [name,engine,options] of [
 ["desktop Chromium",chromium,{viewport:{width:1440,height:900}}],
 ["mobile Chromium",chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
 ["iPad WebKit",webkit,devices["iPad Pro 11"]]
]){
 test(name+" English Academy loads all modules, preserves progress and switches languages",async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[],external=[];
   page.on("pageerror",e=>errors.push(String(e)));
   await page.route(/^https?:\/\//,route=>{if(!route.request().url().startsWith(origin+"/")){external.push(route.request().url());return route.abort();}return route.continue();});
   await page.goto(origin+"/");
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-academy-locale="en"] [data-academy-module="metode"]').waitFor();
   assert.equal(await page.locator("[data-academy-module]").count(),35);
   const module=require("../data/psychology/locales/en/academy-modules.json").modules.find(m=>m.id==="metode");
   await page.locator('[data-academy-module="metode"]').click();
   assert.equal(await page.locator(".academy-lesson h3").innerText(),module.title);
   assert.equal(await page.locator('[data-academy-locale="en"]').getAttribute("lang"),"en");
   assert.ok(await page.locator("[data-academy-reflection]").isVisible());
   const session=()=>page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   const before=await session();
   await page.locator("[data-practice-workshop] summary").click();
   for(const stage of module.practice.stages){
    await page.locator('[name="academy_practice_choice"][value="'+stage.best+'"]').check();
    await page.locator("[data-practice-next]").click();
   }
   assert.match(await page.locator("[data-practice-heading]").innerText(),/Case completed/);
   assert.equal(await session(),before);
   const form=page.locator("#academy-quiz");
   for(const [i,q] of module.questions.entries())await form.locator('input[name="academy_'+i+'"][value="'+q.correct+'"]').check();
   await form.locator('button[type="submit"]').click();
   assert.match(await page.locator("#academy-result").innerText(),/Module completed/);
   await form.locator('button[type="submit"]').click();
   const rows=JSON.parse(await session()).filter(e=>e.type==="academy_lesson");
   assert.equal(rows.length,1);assert.equal(rows[0].source_id,"metode");
   assert.equal(rows[0].title,require("../data/psychology/psykoakademiet.json").modules.find(m=>m.id==="metode").title);
   await page.locator("#psyko-language-select").selectOption("nb");
   assert.equal(await page.locator("[data-academy-locale]").count(),0);
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-academy-locale="en"] .academy-lesson h3').waitFor();
   assert.equal(await page.locator(".academy-lesson h3").innerText(),module.title);
   await page.locator("#psyko-language-select").selectOption("fr");
   await page.locator('[data-academy-locale="fr"] .academy-lesson h3').waitFor();
   const french=require("../data/psychology/locales/fr/academy-modules.json").modules.find(m=>m.id==="metode");
   assert.equal(await page.locator(".academy-lesson h3").innerText(),french.title);
   assert.equal(await page.locator('[data-academy-locale="fr"]').getAttribute("lang"),"fr");
   assert.match(await page.locator('#academy-quiz button[type="submit"]').innerText(),/Vérifier les réponses/);
   const frenchSession=await session();
   await page.locator("[data-practice-workshop] summary").click();
   for(const step of french.practice.stages){
     await page.locator('[name="academy_practice_choice"][value="'+step.best+'"]').check();
     await page.locator("[data-practice-next]").click();
   }
   assert.match(await page.locator("[data-practice-heading]").innerText(),/Cas terminé/);
   assert.equal(await session(),frenchSession);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-academy-locale="fr"] [data-academy-module="metode"]').waitFor();
   assert.equal(await page.locator("[data-academy-module]").count(),35);
   assert.equal(await page.locator("[data-academy-mastery]").count(),1);
   await page.locator("#academy-status-filter").selectOption("completed");
   assert.equal(await page.locator("[data-academy-module]:visible").count(),1);
   await page.locator("#psyko-language-select").selectOption("pt");
   await page.locator('[data-academy-locale="pt"] [data-academy-module="metode"]').waitFor();
   assert.equal(await page.locator("[data-academy-module]").count(),35);
   assert.equal(await page.locator("[data-academy-mastery]").count(),1);
   await page.locator("#academy-status-filter").selectOption("completed");
   assert.equal(await page.locator("[data-academy-module]:visible").count(),1);
   assert.match(await page.locator('[data-academy-module="metode"]').innerText(),/Concluído/);
   await page.locator('[data-academy-module="metode"]').click();
   const portuguese=require("../data/psychology/locales/pt/academy-modules.json").modules.find(m=>m.id==="metode");
   assert.equal(await page.locator(".academy-lesson h3").innerText(),portuguese.title);
   assert.equal(await page.locator('[data-academy-locale="pt"]').getAttribute("lang"),"pt");
   assert.match(await page.locator('#academy-quiz button[type="submit"]').innerText(),/Verificar respostas/);
   const ptSession=await session();
   await page.locator("[data-practice-workshop] summary").click();
   for(const step of portuguese.practice.stages){
     await page.locator('[name="academy_practice_choice"][value="'+step.best+'"]').check();
     await page.locator("[data-practice-next]").click();
   }
   assert.match(await page.locator("[data-practice-heading]").innerText(),/Caso concluído/);
   assert.equal(await session(),ptSession);
   for(const [i,q] of portuguese.questions.entries())await page.locator('#academy-quiz input[name="academy_'+i+'"][value="'+q.correct+'"]').check();
   await page.locator('#academy-quiz button[type="submit"]').click();
   assert.match(await page.locator("#academy-result").innerText(),/Módulo concluído/);
   assert.equal(JSON.parse(await session()).filter(e=>e.type==="academy_lesson").length,1);
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-academy-locale="pt"] [data-academy-module="metode"]').waitFor();
   await page.locator("#psyko-language-select").selectOption("es");
   const spanishFrame=page.locator('[data-academy-locale="es"]');
   await spanishFrame.locator('[data-academy-module="metode"]').waitFor();
   assert.equal(await spanishFrame.getAttribute("lang"),"es");
   assert.equal(await spanishFrame.locator("[data-academy-module]").count(),35);
   assert.equal(await spanishFrame.locator("[data-open-study],[data-open-exams],[data-open-advanced],[data-open-tutor]").count(),0);
   assert.match(await spanishFrame.innerText(),/aún no están disponibles en español/);
   await page.locator("#academy-status-filter").selectOption("completed");
   assert.equal(await page.locator("[data-academy-module]:visible").count(),1);
   await page.locator('[data-academy-module="metode"]').click();
   const spanish=require("../data/psychology/locales/es/academy-modules.json").modules.find(m=>m.id==="metode");
   assert.equal(await page.locator(".academy-lesson h3").innerText(),spanish.title);
   assert.match(await page.locator('#academy-quiz button[type="submit"]').innerText(),/Comprobar respuestas/);
   const esSession=await session();
   await page.locator("[data-practice-workshop] summary").click();
   for(const step of spanish.practice.stages){
     await page.locator('[name="academy_practice_choice"][value="'+step.best+'"]').check();
     await page.locator("[data-practice-next]").click();
   }
   assert.match(await page.locator("[data-practice-heading]").innerText(),/Caso completado/);
   assert.equal(await session(),esSession);
   for(const [i,q] of spanish.questions.entries())await page.locator('#academy-quiz input[name="academy_'+i+'"][value="'+q.correct+'"]').check();
   await page.locator('#academy-quiz button[type="submit"]').click();
   assert.match(await page.locator("#academy-result").innerText(),/Módulo completado/);
   assert.equal(JSON.parse(await session()).filter(e=>e.type==="academy_lesson").length,1);
   await page.locator('[data-psych-back="academy"]').click();
   await spanishFrame.locator('[data-academy-module="metode"]').waitFor();
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-academy-locale="en"] [data-academy-module="metode"]').waitFor();
   await page.locator('[data-academy-module="metode"]').click();
   await page.locator('[data-psych-back="academy"]').click();
   await page.locator('[data-academy-locale="en"] [data-academy-module="metode"]').waitFor();
   await page.locator("#academy-status-filter").selectOption("completed");
   assert.equal(await page.locator("[data-academy-module]:visible").count(),1);
   assert.match(await page.locator('[data-academy-module="metode"]').innerText(),/Completed/);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  }finally{await browser.close();}
 });
}

for(const [name,engine,options] of [
 ["desktop Chromium",chromium,{viewport:{width:1440,height:900}}],
 ["mobile Chromium",chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
 ["iPad WebKit",webkit,devices["iPad Pro 11"]]
]){
 test(name+" English study and chapter exam preserve Norwegian mastery and privacy",async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on("pageerror",e=>errors.push(String(e)));
   await page.goto(origin+"/");
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-academy-locale="en"] [data-open-study]').click();
   await page.locator('[data-academy-locale="en"] [data-study-progress]').waitFor();
   assert.equal(await page.locator("[data-study-chapter]").count(),6);
   assert.equal(await page.locator("[data-study-module]").count(),35);
   const program=require("../data/psychology/locales/en/academy-program.json"),original=require("../data/psychology/psykoakademiet.json");
   const chapter=program.study_program.chapters[0],exam=program.chapter_exams[0];
   const section=page.locator("[data-study-chapter]").first();
   await section.locator("summary").click();
   const reflection=section.locator("[data-chapter-choice]");
   const session=()=>page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   const before=await session();
   await reflection.locator('input[value="'+chapter.reflection_choice.correct+'"]').check();
   await reflection.locator('button[type="submit"]').click();
   assert.match(await reflection.locator("[data-chapter-feedback]").innerText(),/^Correct/);
   assert.equal(await session(),before);
   await section.locator("[data-study-exam]").click();
   const form=page.locator("#academy-exam-form");
   assert.equal(await form.locator("[data-exam-question]").count(),exam.questions.length);
   for(const [i,q] of exam.questions.entries())await form.locator('input[name="exam_'+i+'"][value="'+(i===0?(q.correct+1)%q.options.length:q.correct)+'"]').check();
   await form.locator('button[type="submit"]').click();
   assert.match(await page.locator("[data-exam-pass]").innerText(),/Not passed yet/);
   assert.equal(await session(),before);
   await page.locator("[data-exam-retry]").click();
   for(const [i,q] of exam.questions.entries())await form.locator('input[name="exam_'+i+'"][value="'+q.correct+'"]').check();
   await form.locator('button[type="submit"]').click();
   assert.match(await page.locator("[data-exam-pass]").innerText(),/passed and saved/);
   const rows=JSON.parse(await session()).filter(e=>e.type==="academy_exam_pass");
   assert.equal(rows.length,1);
   assert.equal(rows[0].source_id,exam.id);
   assert.equal(rows[0].exam_signature,JSON.stringify(original.chapter_exams[0].questions.map(q=>[q.prompt,q.options,q.correct,q.module_id])));
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyMastery()[0].passed),true);
   await page.locator("#psyko-language-select").selectOption("nb");
   assert.equal(await page.locator("[data-academy-locale]").count(),0);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyMastery()[0].passed),true);
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-academy-locale="en"] #academy-exam-form').waitFor();
   for(const [i,q] of exam.questions.entries())await form.locator('input[name="exam_'+i+'"][value="'+q.correct+'"]').check();
   await form.locator('button[type="submit"]').click();
   assert.equal(JSON.parse(await session()).filter(e=>e.type==="academy_exam_pass").length,1);
   await page.locator('[data-psych-back="study"]').click();
   await page.locator('[data-academy-locale="en"] [data-study-progress]').waitFor();
   assert.match(await page.locator("[data-study-chapter-progress]").first().innerText(),/Exam passed/);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}

for(const [name,engine,options] of [
 ["desktop Chromium",chromium,{viewport:{width:1440,height:900}}],
 ["mobile Chromium",chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
 ["iPad WebKit",webkit,devices["iPad Pro 11"]]
]){
 test(name+" English advanced studies preserve canonical badges and private answers",async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on("pageerror",e=>errors.push(String(e)));
   await page.goto(origin+"/");
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-academy-locale="en"] [data-open-advanced]').click();
   await page.locator('[data-academy-locale="en"] [data-advanced-project="measurement"]').waitFor();
   assert.equal(await page.locator("[data-advanced-project]").count(),12);
   const project=require("../data/psychology/locales/en/academy-advanced.json").advanced_studies.find(p=>p.id==="measurement");
   const original=require("../data/psychology/psykoakademiet.json").advanced_studies.find(p=>p.id===project.id);
   await page.locator('[data-advanced-project="measurement"]').click();
   assert.equal(await page.locator(".academy-lesson h3").innerText(),project.title);
   const form=page.locator("#advanced-choice-form");
   assert.equal(await form.locator("[data-advanced-task]").count(),3);
   const session=()=>page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   const before=await session();
   await form.locator("details").last().locator("summary").click();
   await form.locator("textarea").fill("PRIVATE SYNTHETIC ANSWER");
   for(const [i,t] of project.tasks.entries())await form.locator('input[name="advanced_'+i+'"][value="'+(i===0?(t.correct+1)%t.options.length:t.correct)+'"]').check();
   await form.locator('button[type="submit"]').click();
   assert.match(await form.locator("[data-advanced-pass]").innerText(),/Not passed yet/);
   assert.equal(await session(),before);
   await form.locator('input[name="advanced_0"][value="'+project.tasks[0].correct+'"]').check();
   await form.locator('button[type="submit"]').click();
   assert.match(await form.locator("[data-advanced-pass]").innerText(),/Passed and saved/);
   await form.locator('button[type="submit"]').click();
   const rows=JSON.parse(await session()).filter(e=>e.type==="academy_advanced_pass");
   assert.equal(rows.length,1);
   assert.equal(rows[0].source_id,project.id);
   assert.equal(rows[0].study_signature,JSON.stringify([original.scenario,original.module_ids,original.tasks.map(t=>[t.choice_prompt||t.prompt,t.options,t.correct])]));
   assert.ok(!(await session()).includes("PRIVATE SYNTHETIC ANSWER"));
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyAdvancedMastery().find(m=>m.id==="measurement").passed),true);
   await page.locator("#psyko-language-select").selectOption("nb");
   assert.equal(await page.locator("[data-academy-locale]").count(),0);
   assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyAdvancedMastery().find(m=>m.id==="measurement").passed),true);
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-academy-locale="en"] #advanced-choice-form').waitFor();
   await page.locator("[data-advanced-module]").first().click();
   assert.equal(await page.locator('[data-academy-locale="en"] #academy-quiz').count(),1);
   await page.locator('[data-psych-back="project:measurement"]').click();
   await page.locator('[data-academy-locale="en"] #advanced-choice-form').waitFor();
   await page.locator('[data-psych-back="advanced"]').click();
   await page.locator('[data-academy-locale="en"] [data-advanced-project="measurement"]').waitFor();
   assert.match(await page.locator('[data-advanced-project="measurement"] [data-advanced-badge]').innerText(),/Passed/);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}

for(const [name,engine,options] of [
 ["desktop Chromium",chromium,{viewport:{width:1440,height:900}}],
 ["mobile Chromium",chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
 ["iPad WebKit",webkit,devices["iPad Pro 11"]]
]){
 test(name+" English tutor modes and mastery use authored material and local privacy",async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage(options),errors=[];
   page.on("pageerror",e=>errors.push(String(e)));
   await page.goto(origin+"/");
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-psych-nav="academy"]').click();
   await page.locator('[data-academy-locale="en"] [data-open-tutor]').waitFor();
   assert.equal(await page.locator("[data-mastery-area]").count(),6);
   assert.equal(await page.locator("[data-program-certificate]").count(),0);
   await page.locator("[data-open-tutor]").click();
   await page.locator('[data-academy-locale="en"] #tutor-module').waitFor();
   const select=page.locator("#tutor-module"),host=page.locator("#tutor-content");
   const module=require("../data/psychology/locales/en/academy-modules.json").modules.find(m=>m.id==="metode");
   assert.equal(await select.locator("option").count(),35);
   await select.selectOption(module.id);
   assert.equal(await page.locator("[data-tutor-mode]").count(),7);
   const session=()=>page.evaluate(()=>localStorage.getItem(window.PsychologyRoom.storageKeys.sessions));
   const before=await session();
   for(const mode of ["explain","compare","practice","recall","transfer","critical","deepen"]){
    const b=page.locator('[data-tutor-mode="'+mode+'"]');await b.click();
    assert.equal(await b.getAttribute("aria-pressed"),"true");
    assert.equal(await host.locator("h4").innerText(),module.title);
    if(["recall","transfer","critical"].includes(mode)){
     await host.locator('input[name="tutor_answer"]').first().check();
     assert.ok((await host.locator("[data-tutor-feedback]").innerText()).length>0);
     await host.locator("[data-tutor-elaboration] summary").click();
     await host.locator("textarea").fill("PRIVATE SYNTHETIC STUDY RESPONSE");
     await host.locator("[data-tutor-next-question]").click();
     assert.equal(await host.locator("textarea").inputValue(),"");
    }
   }
   assert.equal(await session(),before);
   await page.locator('[data-tutor-mode="compare"]').click();
   await host.locator("[data-tutor-full-module]").click();
   await page.locator('[data-academy-locale="en"] #academy-quiz').waitFor();
   await page.locator('[data-psych-back="tutor:'+module.id+':compare"]').click();
   await page.locator('[data-academy-locale="en"] #tutor-module').waitFor();
   assert.equal(await select.inputValue(),module.id);
   assert.equal(await page.locator('[data-tutor-mode="compare"]').getAttribute("aria-pressed"),"true");
   await page.locator("#psyko-language-select").selectOption("nb");
   assert.equal(await page.locator("[data-academy-locale]").count(),0);
   await page.locator("#psyko-language-select").selectOption("en");
   await page.locator('[data-academy-locale="en"] #tutor-module').waitFor();
   assert.equal(await select.inputValue(),module.id);
   assert.equal(await page.locator('[data-tutor-mode="compare"]').getAttribute("aria-pressed"),"true");
   assert.equal(await session(),before);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 });
}

test("English internal certificate requires current canonical passes in every subject",async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),original=require("../data/psychology/psykoakademiet.json");
  await page.goto(origin+"/");
  await page.locator("#psyko-language-select").selectOption("en");
  await page.locator('[data-psych-nav="academy"]').click();
  await page.locator('[data-academy-locale="en"] [data-program-competency]').waitFor();
  assert.equal(await page.locator("[data-program-certificate]").count(),0);
  const records=original.modules.map(m=>({id:"academy_"+m.id,type:"academy_lesson",source_id:m.id,title:m.title,reflection:"",insight_points:0,created_at:"2026-01-01T00:00:00Z"}));
  for(const exam of original.chapter_exams){records.push({id:"test_"+exam.id,type:"academy_exam_pass",source_id:exam.id,title:"Synthetic exam pass",reflection:"",insight_points:0,score:exam.questions.length,total:exam.questions.length,exam_signature:JSON.stringify(exam.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id])),created_at:"2026-01-01T00:00:00Z"});}
  const save=async rows=>page.evaluate(rows=>localStorage.setItem(window.PsychologyRoom.storageKeys.sessions,JSON.stringify(rows)),rows);
  await save(records.slice(0,-1));
  await page.locator('[data-psych-nav="academy"]').click();
  await page.locator('[data-academy-locale="en"] [data-program-competency]').waitFor();
  assert.match(await page.locator("[data-program-status]").innerText(),/5 of 6/);
  assert.equal(await page.locator("[data-program-certificate]").count(),0);
  await save(records);
  await page.locator('[data-psych-nav="academy"]').click();
  await page.locator('[data-academy-locale="en"] [data-program-certificate]').waitFor();
  await page.locator("[data-program-certificate] summary").click();
  assert.equal(await page.locator("[data-program-certificate] li").count(),6);
  assert.match(await page.locator("[data-program-certificate]").innerText(),/not an academic degree/);
  await page.locator("#psyko-language-select").selectOption("nb");
  assert.equal(await page.locator("[data-program-certificate]").count(),1);
  assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademyProgramCompetency().eligible),true);
  records[records.length-1].exam_signature="outdated";
  await save(records);
  await page.locator("#psyko-language-select").selectOption("en");
  await page.locator('[data-academy-locale="en"] [data-program-competency]').waitFor();
  assert.equal(await page.locator("[data-program-certificate]").count(),0);
 }finally{await browser.close();}
});

test("English scheduled review uses Norwegian canonical identity and shares the next due date",async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),original=require("../data/psychology/psykoakademiet.json").modules.find(m=>m.id==="metode"),translated=require("../data/psychology/locales/en/academy-modules.json").modules.find(m=>m.id==="metode");
  await page.goto(origin+"/");
  await page.evaluate(m=>localStorage.setItem(window.PsychologyRoom.storageKeys.sessions,JSON.stringify([{id:"synthetic",type:"academy_lesson",source_id:m.id,title:m.title,reflection:"",insight_points:0,created_at:new Date(Date.now()-2*86400000).toISOString()}])),original);
  await page.locator("#psyko-language-select").selectOption("en");
  await page.locator('[data-psych-nav="academy"]').click();
  await page.locator('[data-academy-locale="en"] [data-spaced-module="metode"]').click();
  await page.locator('[data-academy-locale="en"] [data-spaced-save]').waitFor();
  assert.equal(await page.locator("#tutor-content legend").innerText(),translated.transfer_questions[0].prompt);
  const save=page.locator("[data-spaced-save]");
  assert.ok(await save.isDisabled());
  const q=translated.transfer_questions[0];
  await page.locator('input[name="tutor_answer"][value="'+((q.correct+1)%q.options.length)+'"]').check();
  assert.ok(await save.isDisabled());
  await page.locator('input[name="tutor_answer"][value="'+q.correct+'"]').check();
  await save.click();
  assert.match(await page.locator("[data-spaced-result]").innerText(),/Review stage saved/);
  const rows=await page.evaluate(()=>JSON.parse(localStorage.getItem(window.PsychologyRoom.storageKeys.sessions)));
  const review=rows.filter(e=>e.type==="academy_spaced_review");
  assert.equal(review.length,1);
  const canonical=original.transfer_questions[0];
  assert.equal(review[0].review_signature,JSON.stringify([canonical.id,canonical.prompt,canonical.options,canonical.correct]));
  assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademySpacedReview().find(p=>p.id==="metode").stage),1);
  await page.locator('[data-psych-back="academy"]').click();
  await page.locator('[data-academy-locale="en"] [data-spaced-review]').waitFor();
  assert.equal(await page.locator('[data-spaced-module="metode"]').count(),0);
  await page.locator("#psyko-language-select").selectOption("nb");
  assert.equal(await page.locator('[data-spaced-module="metode"]').count(),0);
  assert.equal(await page.evaluate(()=>window.PsychologyRoom.getAcademySpacedReview().find(p=>p.id==="metode").stage),1);
 }finally{await browser.close();}
});
