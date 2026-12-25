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
    const catalogSize=async(file,key)=>JSON.parse(await readFile(resolve(root,'data/psychology',file),'utf8'))[key].length;
    const sections=[
      ['phenomena','[data-phenomenon-id]',await catalogSize('psychology_phenomena.json','phenomena')],
      ['practice','[data-tool-id]',await catalogSize('cbt_tools.json','tools')],
      ['theories','[data-theory-id]',await catalogSize('psychology_theories.json','theories')],
      ['academy','[data-academy-module]',await catalogSize('psykoakademiet.json','modules')]
    ];
    for(const [nav,selector,count] of sections){
      await page.locator('[data-psych-nav="'+nav+'"]').click();
      assert.equal(await page.locator(selector).count(),count,nav+' must display its catalog');
    }
    for(const [id,selector,count] of [
      ['exercises','[data-exercise-id]',await catalogSize('psychology_exercises.json','exercises')],
      ['paths','[data-path-id]',await catalogSize('psychology_paths.json','paths')]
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
        assert.equal(await broken.locator('#psyko-directory-query, #psyko-atlas-query').count(),0,'no search controls for unavailable catalog');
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
        if(nav==='phenomena'||nav==='theories') assert.ok(await broken.locator(nav==='phenomena'?'#psyko-atlas-query':'#psyko-directory-query').isVisible(),'search returns after successful retry');
      }
      assert.equal(await broken.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),storage);
      assert.deepEqual(runtimeErrors,[]);
    }finally{await broken.close();}

   }finally{await browser.close();}
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
