import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {readdir,readFile} from 'node:fs/promises';
import {resolve,extname,relative,sep} from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import {stagePages,publicFiles} from '../scripts/stage-pages.mjs';
async function openCatalog(page,nav){
 if(nav==="academy"){await page.locator('[data-psych-nav="academy"]').click();return;}
 await page.locator('[data-psych-nav="home"]').click();
 if(nav==="profile"){
   await page.locator('.psyko-portals [data-psyko-room="2"]').click();
   await page.locator('[data-workspace-id="profile"]').click();return;
 }
 if(["practice","exercises","paths"].includes(nav)){
   await page.locator('.psyko-portals [data-psyko-room="1"]').click();
   const id=nav==="practice"?"tools":nav;
   await page.locator('[data-activity-id="'+id+'"]').click();
   await page.locator('[data-workspace-id="'+id+'"]').click();return;
 }
 await page.locator('.psyko-portals [data-psyko-room="0"]').click();
 await page.locator('[data-workspace-id="'+nav+'"]').click();
}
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
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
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
    // A mounted shell is not enough: verify the actual public catalog content.
    const sections=[
      ['phenomena','[data-phenomenon-id]',26],
      ['practice','[data-tool-id]',16],
      ['theories','[data-theory-id]',35],
      ['academy','[data-academy-module]',35]
    ];
    for(const [nav,selector,count] of sections){
      await openCatalog(page,nav);
      assert.equal(await page.locator(selector).count(),count,nav+' must display its catalog');
    }
    for(const [id,selector,count] of [
      ['exercises','[data-exercise-id]',10],
      ['paths','[data-path-id]',6]
    ]){
      await openCatalog(page,id);
      assert.equal(await page.locator(selector).count(),count);
    }
    await page.locator('[data-psych-nav="home"]').click();
    await page.locator('[data-workspace-id="tests"]').click();
    assert.equal(await page.locator('[data-test-id]').count(),9);
    await openCatalog(page,"profile");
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
      const runtimeErrors=[];
      broken.on('pageerror',e=>runtimeErrors.push(String(e)));
      await broken.route('**/data/psychology/*.json',route=>{
        const name=new URL(route.request().url()).pathname.split('/').pop();
        const failure=fail&&failures[name];
        return failure?route.fulfill({...failure,contentType:'application/json'}):route.continue();
      });
      await broken.goto(url);
      await broken.locator('#psychologyRoomTitle').waitFor({state:'visible'});
      const storage=await broken.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
      for(const [nav,selector] of sections){
        await openCatalog(broken,nav);
        assert.equal(await broken.locator(selector).count(),0);
        assert.ok(await broken.locator('[data-catalog-retry]').isVisible());
        assert.match(await broken.locator('[role="alert"]').innerText(),/kunne ikke lastes/);
        assert.doesNotMatch(await broken.locator('#psykorom-content').innerText(),/0 av 0/);
      }
      fail=false;
      await broken.locator('[data-catalog-retry]').click();
      await broken.locator('[data-academy-module]').first().waitFor();
      for(const [nav,selector,count] of sections){
        await openCatalog(broken,nav);
        assert.equal(await broken.locator(selector).count(),count);
        assert.equal(await broken.locator('[data-catalog-retry]').count(),0);
      }
      assert.equal(await broken.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),storage);
      assert.deepEqual(runtimeErrors,[]);
    }finally{await broken.close();}

   }finally{await browser.close();}
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
