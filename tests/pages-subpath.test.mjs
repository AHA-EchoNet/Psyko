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
    await page.locator('[data-psych-nav="profile"]').click();
    await page.locator('[data-workspace-id="profile"]').click();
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
   }finally{await browser.close();}
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
