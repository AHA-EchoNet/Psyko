import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {readdir,readFile} from 'node:fs/promises';
import {resolve,extname,relative,sep} from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import {stagePages,publicFiles} from '../scripts/stage-pages.mjs';
test('staged public files load under GitHub Pages repository subpath',async()=>{
 const root=await stagePages();
 const actual=(await readdir(root,{recursive:true,withFileTypes:true}))
  .filter(x=>x.isFile()).map(x=>relative(root,resolve(x.parentPath??x.path,x.name)).split(sep).join('/')).sort();
 assert.deepEqual(actual,[...publicFiles,'.nojekyll'].sort());
 const repositoryName=process.env.GITHUB_REPOSITORY?.split('/').pop()||'Psyko';
 assert.match(repositoryName,/^[A-Za-z0-9_.-]+$/);
 const prefix='/'+repositoryName+'/';
 const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(!pathname.startsWith(prefix)){res.writeHead(404).end();return;}
  const file=resolve(root,pathname.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'};
  try{res.setHeader('content-type',(mime[extname(file)]||'application/octet-stream')+'; charset=utf-8');res.end(await readFile(file));}
  catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+prefix;
 try{
  for(const [engine,options] of [[chromium,{viewport:{width:390,height:844}}],[webkit,devices['iPad Pro 11']]]){
   const browser=await engine.launch();
   try{
    const page=await browser.newPage(options),errors=[],failed=[],external=[];
    page.on('pageerror',error=>errors.push(String(error)));
    page.on('response',response=>{if(response.status()>=400)failed.push(response.url());});
    await page.route(/^https?:\/\//,route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url());return route.abort();}return route.continue();});
    await page.goto(url);
    await page.locator('#psychologyRoomTitle').waitFor({state:'visible'});
    assert.equal(await page.locator('#psychologyRoomTitle').innerText(),'Psyko');
   assert.equal(await page.title(),'Psyko');
    assert.equal(await page.locator('.psychology-room-header-logo img').evaluate(img=>img.complete&&img.naturalWidth>0),true);
    assert.equal(await page.locator('.psyko-portals button').count(),4);
    await page.locator('[data-room-directory]').click();
    assert.equal(await page.locator('[data-workspace-id]').count(),17);
    assert.equal(await page.locator('.psyko-workspace-group').count(),4);
    // A mounted shell is not enough: verify the actual public catalog content.
    const sections=[
      ['phenomena','[data-phenomenon-id]',26],
      ['practice','[data-tool-id]',16],
      ['theories','[data-theory-id]',35],
      ['academy','[data-academy-module]',35]
    ];
    for(const [nav,selector,count] of sections){
      await page.locator('[data-psych-nav="'+nav+'"]').click();
      assert.equal(await page.locator(selector).count(),count,nav+' must display its catalog');
    }

    // Public theory translations: all cards in Chromium, representative card in every locale in WebKit.
    const languages=['en','fr','pt','sw','ar','fa','ur','ru','zh-Hans','es'];
    const originalCatalog=JSON.parse(await readFile(resolve(root,'data/psychology/psychology_theories.json'),'utf8'));
    const privateSnapshot=()=>page.evaluate(()=>JSON.stringify(Object.entries(localStorage).filter(([key])=>key!=='psyko_ui_language_v1').sort()));
    const beforeLanguage=await privateSnapshot();
    await page.locator('[data-psych-nav="theories"]').click();
    for(const code of languages){
      await page.locator('#psyko-language-select').selectOption(code);
      const frame=page.locator('[data-theory-locale="'+code+'"]');
      await frame.waitFor();
      assert.equal(await frame.getAttribute('lang'),code);
      assert.equal(await frame.getAttribute('dir'),['ar','fa','ur'].includes(code)?'rtl':'ltr');
      const translated=JSON.parse(await readFile(resolve(root,'data/psychology/locales/'+code+'/theory-extended-examples-batch-01.json'),'utf8'));
      const translatedTitles=new Map(translated.theories.map(t=>[t.id,t.title]));
      const visibleCards=await frame.locator('[data-theory-id]').evaluateAll(items=>items.map(item=>[item.dataset.theoryId,item.querySelector('strong').textContent]));
      assert.equal(visibleCards.length,35);
      for(const [id,title] of visibleCards)assert.equal(title,translatedTitles.get(id));
      const chosen=engine===chromium?originalCatalog.theories:[originalCatalog.theories[0]];
      for(const theory of chosen){
        await frame.locator('[data-theory-id="'+theory.id+'"]').click();
        const detail=frame.locator('[data-localized-theory-id="'+theory.id+'"]');
        await detail.waitFor();
        assert.equal(await detail.locator('h3').innerText(),translatedTitles.get(theory.id));
        for(const field of ['founders','period','idea','method','limit','example','example_secondary','contrast']){
          assert.ok((await detail.locator('[data-theory-field="'+field+'"]').innerText()).trim(),code+' '+theory.id+' '+field);
        }
        assert.equal(await detail.locator('[data-theory-reference-support]').count(),theory.reference_links.length);
        assert.deepEqual(await detail.locator('.psychology-room-theory-references a').evaluateAll(items=>items.map(item=>item.getAttribute('href'))),theory.reference_links.map(r=>r.url));
        await frame.locator('[data-psych-back]').click();
        await frame.locator('[data-theory-id]').first().waitFor();
      }
      assert.equal(await privateSnapshot(),beforeLanguage);
      assert.equal(await page.locator('.psychology-room-footer .psyko-nav-mark').count(),6);
    }
    // Changing language on an open card retains its identity and restores Norwegian on request.
    await page.locator('[data-theory-locale="es"] [data-theory-id]').first().click();
    const currentId=await page.locator('[data-localized-theory-id]').getAttribute('data-localized-theory-id');
    await page.locator('#psyko-language-select').selectOption('ar');
    await page.locator('[data-theory-locale="ar"] [data-localized-theory-id="'+currentId+'"]').waitFor();
    await page.locator('#psyko-language-select').selectOption('nb');
    assert.equal(await page.locator('[data-theory-locale]').count(),0);
    assert.equal(await page.locator('#psykorom-content').getAttribute('lang'),'nb');
    assert.equal(await page.locator('.psychology-room-theory-detail h3').innerText(),originalCatalog.theories.find(t=>t.id===currentId).title);
    assert.equal(await privateSnapshot(),beforeLanguage);


    // Check translated phenomenon cards, language direction, and original action links.
    const originalPhenomena=JSON.parse(await readFile(resolve(root,'data/psychology/psychology_phenomena.json'),'utf8')).phenomena;
    await page.locator('[data-psych-nav="phenomena"]').click();
    for(const code of languages){
      await page.locator('#psyko-language-select').selectOption(code);
      const frame=page.locator('[data-phenomenon-locale="'+code+'"]');
      await frame.waitFor();
      assert.equal(await frame.getAttribute('dir'),['ar','fa','ur'].includes(code)?'rtl':'ltr');
      const files=code==='en'?['psychology_phenomena.json']:['phenomena-batch-01.json','phenomena-batch-02.json'];
      const rows=(await Promise.all(files.map(async f=>JSON.parse(await readFile(resolve(root,'data/psychology/locales/'+code+'/'+f),'utf8')).phenomena))).flat();
      const translations=new Map(rows.map(t=>[t.id,t]));
      const cards=await frame.locator('[data-phenomenon-id]').evaluateAll(items=>items.map(item=>[item.dataset.phenomenonId,item.querySelector('strong').textContent]));
      assert.equal(cards.length,26);
      for(const [id,title] of cards)assert.equal(title,translations.get(id).title);
      const original=originalPhenomena[0],translated=translations.get(original.id);
      await frame.locator('[data-phenomenon-id="'+original.id+'"]').click();
      const detail=frame.locator('[data-localized-phenomenon-id="'+original.id+'"]');
      await detail.waitFor();
      assert.equal(await detail.locator('h3').first().innerText(),translated.title);
      assert.equal(await detail.locator('.psychology-room-lead').innerText(),translated.short);
      assert.ok((await detail.innerText()).includes(translated.description));
      const actionIds=await detail.locator('[data-psych-related-id]').evaluateAll(items=>items.map(item=>item.dataset.psychRelatedId));
      assert.deepEqual(actionIds.sort(),[...original.related_tools,...original.related_exercises,...original.related_tests].sort());
      assert.equal(await privateSnapshot(),beforeLanguage);
      await page.locator('[data-psych-nav="phenomena"]').click();
      await frame.locator('[data-phenomenon-id]').first().waitFor();
    }
    await page.locator('[data-phenomenon-locale="es"] [data-phenomenon-id]').first().click();
    const phenomenonId=await page.locator('[data-phenomenon-locale="es"] [data-localized-phenomenon-id]').getAttribute('data-localized-phenomenon-id');
    await page.locator('#psyko-language-select').selectOption('ur');
    await page.locator('[data-phenomenon-locale="ur"] [data-localized-phenomenon-id="'+phenomenonId+'"]').waitFor();
    await page.locator('#psyko-language-select').selectOption('nb');
    assert.equal(await page.locator('[data-phenomenon-locale]').count(),0);
    assert.equal(await page.locator('.psychology-room-phenomenon-detail h3').first().innerText(),originalPhenomena.find(t=>t.id===phenomenonId).title);
    assert.equal(await privateSnapshot(),beforeLanguage);

    for(const [id,selector,count] of [
      ['exercises','[data-exercise-id]',10],
      ['paths','[data-path-id]',6]
    ]){
      await page.locator('[data-psych-nav="home"]').click();
      await page.locator('[data-room-directory]').click();
      await page.locator('[data-workspace-id="'+id+'"]').click();
      assert.equal(await page.locator(selector).count(),count);
    }
    await page.locator('[data-psych-nav="home"]').click();
    await page.locator('[data-workspace-id="tests"]').click();
    assert.equal(await page.locator('[data-test-id]').count(),9);
    await page.locator('[data-psych-nav="profile"]').click();
    const form=page.locator('#psychologyPrivateBackupExport');
    await form.locator('[name=password]').fill('synthetic-release-password');
    await form.locator('[name=confirm_password]').fill('synthetic-release-password');
    await form.locator('button[type=submit]').click();
    const link=form.locator('a[download]');
    await link.waitFor();
    const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
    assert.equal(await download.failure(),null);
    const envelope=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(envelope.format,'history-go-psychology-encrypted-backup-v1');
    await form.locator('[name=password]').fill('synthetic-release-password');
    await form.locator('[name=confirm_password]').fill('synthetic-release-password');
    await form.locator('[name=full_archive]').check();
    await form.locator('button[type=submit]').click();
    const fullLink=form.locator('a[download]');
    await fullLink.waitFor();
    const [fullDownload]=await Promise.all([page.waitForEvent('download'),fullLink.click()]);
    assert.equal(await fullDownload.failure(),null);
    const fullEnvelope=JSON.parse(await readFile(await fullDownload.path(),'utf8'));
    assert.equal(fullEnvelope.format,'psykorom-full-encrypted-archive-v1');
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);assert.deepEqual(external,[]);

    // Locale failure must leave the real Norwegian catalogue accessible.
    const localeFailure=await browser.newPage(options);
    try{
      await localeFailure.route('**/locales/es/theory-extended-history-batch-01.json',route=>route.fulfill({status:404,body:'not found'}));
      await localeFailure.goto(url);
      await localeFailure.locator('#psyko-language-select').selectOption('es');
      await localeFailure.locator('[data-psych-nav="theories"]').click();
      await localeFailure.locator('[data-theory-locale-error="es"]').waitFor();
      assert.equal(await localeFailure.locator('[data-theory-id]').count(),35);
      assert.equal(await localeFailure.locator('[data-theory-locale]').count(),0);
      assert.equal(await localeFailure.locator('#psykorom-content').getAttribute('lang'),'nb');
      await localeFailure.unroute('**/locales/es/theory-extended-history-batch-01.json');
      await localeFailure.locator('[data-psych-nav="theories"]').click();
      await localeFailure.locator('[data-theory-locale="es"]').waitFor();
      assert.equal(await localeFailure.locator('[data-theory-id]').count(),35);

      await localeFailure.route('**/locales/es/academy-modules.json',route=>route.fulfill({status:404,body:'not found'}));
      await localeFailure.locator('[data-psych-nav="academy"]').click();
      await localeFailure.locator('[data-academy-locale-error="es"]').waitFor();
      assert.equal(await localeFailure.locator('[data-academy-module]').count(),35);
      assert.equal(await localeFailure.locator('[data-academy-locale]').count(),0);
      await localeFailure.unroute('**/locales/es/academy-modules.json');
      await localeFailure.locator('[data-psych-nav="academy"]').click();
      await localeFailure.locator('[data-academy-locale="es"] [data-academy-module="metode"]').waitFor();
      assert.equal(await localeFailure.locator('[data-academy-module]').count(),35);
      await localeFailure.route('**/locales/es/phenomena-batch-02.json',route=>route.fulfill({status:404,body:'not found'}));
      await localeFailure.locator('[data-psych-nav="phenomena"]').click();
      await localeFailure.locator('[data-phenomenon-locale-error="es"]').waitFor();
      assert.equal(await localeFailure.locator('[data-phenomenon-id]').count(),26);
      assert.equal(await localeFailure.locator('[data-phenomenon-locale]').count(),0);
      await localeFailure.unroute('**/locales/es/phenomena-batch-02.json');
      await localeFailure.locator('[data-psych-nav="phenomena"]').click();
      await localeFailure.locator('[data-phenomenon-locale="es"]').waitFor();
      assert.equal(await localeFailure.locator('[data-phenomenon-id]').count(),26);

    }finally{await localeFailure.close();}

    // Simulate 404, malformed JSON, wrong schema and an empty catalog.
    const broken=await browser.newPage(options);
    try{
      const failures={
        'psychology_phenomena.json':{status:404,body:'not found'},
        'cbt_tools.json':{status:200,body:'not JSON'},
        'psychology_theories.json':{status:200,body:'{"wrong":[]}'},
        'psykoakademiet.json':{status:200,body:'{"modules":[]}'}
      };
      let fail=true;
      let persistentFailure=false;
      const requests=[];
      const runtimeErrors=[];
      broken.on('pageerror',e=>runtimeErrors.push(String(e)));
      await broken.route('**/data/psychology/*.json',route=>{
        const name=new URL(route.request().url()).pathname.split('/').pop();
        requests.push(name);
        const failure=(fail&&failures[name]) || (persistentFailure&&name==='psykoakademiet.json'&&failures[name]);
        return failure?route.fulfill({...failure,contentType:'application/json'}):route.continue();
      });
      await broken.goto(url);
      await broken.locator('#psychologyRoomTitle').waitFor({state:'visible'});
      const storage=await broken.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
      for(const [nav,selector] of sections){
        await broken.locator('[data-psych-nav="'+nav+'"]').click();
        assert.equal(await broken.locator(selector).count(),0);
        assert.ok(await broken.locator('[data-catalog-retry]').isVisible());
        assert.match(await broken.locator('[role="alert"]').innerText(),/kunne ikke lastes/);
        assert.doesNotMatch(await broken.locator('#psykorom-content').innerText(),/0 av 0/);
        assert.equal(await broken.locator('#psyko-directory-query').count(),0,'no search controls for unavailable catalog');
      }
      // First retry: recover three catalogs while the academy still fails.
      fail=false;
      persistentFailure=true;
      requests.length=0;
      await broken.locator('[data-catalog-retry]').click();
      await broken.locator('[data-catalog-retry]').waitFor();
      await broken.waitForFunction(()=>document.querySelector('[data-catalog-retry]')?.disabled===false);
      assert.deepEqual(requests.slice().sort(),Object.keys(failures).sort(),'retry only unavailable catalogs');
      for(const [nav,selector,count] of sections.slice(0,3)){
        await broken.locator('[data-psych-nav="'+nav+'"]').click();
        assert.equal(await broken.locator(selector).count(),count);
      }
      await broken.locator('[data-psych-nav="academy"]').click();
      assert.ok(await broken.locator('[data-catalog-retry]').isVisible());
      // Second retry must not request or disturb already recovered catalogs.
      persistentFailure=false;
      requests.length=0;
      await broken.locator('[data-catalog-retry]').click();
      await broken.locator('[data-academy-module]').first().waitFor();
      assert.deepEqual(requests,['psykoakademiet.json']);
      for(const [nav,selector,count] of sections){
        await broken.locator('[data-psych-nav="'+nav+'"]').click();
        assert.equal(await broken.locator(selector).count(),count);
        assert.equal(await broken.locator('[data-catalog-retry]').count(),0);
        if(nav==='phenomena'||nav==='theories') assert.ok(await broken.locator('#psyko-directory-query').isVisible(),'search returns after successful retry');
      }
      assert.equal(await broken.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),storage);
      assert.deepEqual(runtimeErrors,[]);
    }finally{await broken.close();}

   }finally{await browser.close();}
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
