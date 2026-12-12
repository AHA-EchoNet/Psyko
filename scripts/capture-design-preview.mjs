import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import {stagePages} from './stage-pages.mjs';

const root=await stagePages();
const output=resolve('design-preview');
await mkdir(output,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith('/Psyko/')){res.writeHead(404).end();return;}
 const file=resolve(root,url.pathname.slice('/Psyko/'.length)||'index.html');
 if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
 try{res.setHeader('content-type',(mime[extname(file)]||'application/octet-stream')+'; charset=utf-8');res.end(await readFile(file));}
 catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port+'/Psyko/';
const devicesToReview=[
 ['iphone',chromium,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}],
 ['ipad-portrait',webkit,{...devices['iPad Pro 11'],viewport:{width:834,height:1194},deviceScaleFactor:1}],
 ['ipad-landscape',webkit,{...devices['iPad Pro 11'],viewport:{width:1194,height:834},deviceScaleFactor:1}]
];
const manifest={commit:process.env.GITHUB_SHA||null,syntheticData:true,devices:[]};
try{
 for(const [name,engine,options] of devicesToReview){
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage({...options,reducedMotion:'reduce'});
   const errors=[],external=[],screens=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route(/^https?:\/\//,route=>{if(!route.request().url().startsWith(origin)){external.push(route.request().url());return route.abort();}return route.continue();});
   await page.goto(origin);
   await page.locator('.psyko-portals').waitFor({state:'visible'});
   const home=()=>page.locator('[data-psych-nav="home"]').click();
   const capture=async(label,focusSelector=null)=>{
    await page.evaluate(async()=>{window.scrollTo(0,0);await document.fonts.ready;});
    if(focusSelector) await page.locator(focusSelector).scrollIntoViewIfNeeded();
    const info=await page.evaluate(()=>{
     const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
     const nav=document.querySelector('.psychology-room-footer');
     const header=document.querySelector('.psychology-room-header');
     const portals=[...document.querySelectorAll('.psyko-portals button')].map(el=>({name:el.querySelector('strong')?.textContent,box:box(el)}));
     const n=box(nav),h=box(header);
     const visiblePortals=portals.filter(p=>p.box.left>=0&&p.box.right<=innerWidth+1&&p.box.top>=h.bottom-1&&p.box.bottom<=(n.width<200?innerHeight:n.top)+1).length;
     return {viewport:{width:innerWidth,height:innerHeight},nav:n,header:h,documentHeight:document.documentElement.scrollHeight,horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2,visiblePortals,portalCount:portals.length};
    });
    assert.equal(info.horizontalOverflow,false,label+' horizontal overflow');
    assert.ok(info.nav.left>=-1&&info.nav.right<=info.viewport.width+1&&info.nav.bottom<=info.viewport.height+2,label+' navigation fits');
    const file=name+'-'+label+'.png';
    await page.screenshot({path:resolve(output,file),animations:'disabled',fullPage:false});
    screens.push({file,...info});
   };
   await capture('01-home');
   await page.locator('[data-room-directory]').click();await capture('00-directory');await home();
   await page.locator('.psyko-portals [data-psyko-room="0"]').click();await capture('02-understand');
   await page.locator('[data-workspace-id="phenomena"]').click();await page.locator('[data-phenomenon-id="bekreftelsesbias"]').click();await capture('03-phenomenon');
   await home();await page.locator('.psyko-portals [data-psyko-room="1"]').click();await capture('04-explore');
   await page.locator('[data-activity-id="relationships"]').click();await capture('05-relationships');
   await home();await page.locator('.psyko-portals [data-psyko-room="2"]').click();await capture('06-personal-empty');
   await page.evaluate(()=>{
    const keys=window.PsychologyRoom.storageKeys;
    localStorage.setItem(keys.workbench,JSON.stringify([{id:'demo-a',situation:'Fiktiv refleksjon A'},{id:'demo-b',situation:'Fiktiv refleksjon B'},{id:'demo-c',situation:'Fiktiv refleksjon C'}]));
    localStorage.setItem(keys.innerMap,JSON.stringify({selected_ids:['demo-a','demo-b','demo-c'],links:[{from:'demo-a',to:'demo-b',kind:'similar'},{from:'demo-b',to:'demo-c',kind:'connected'}],groups:[{id:'group-1',label:'Fiktivt tema'}],assignments:{'demo-a':'group-1','demo-b':'group-1'}}));
   });
   await home();await page.locator('.psyko-portals [data-psyko-room="2"]').click();
   assert.equal(await page.locator('.psyko-personal-graph circle').count(),3);
   await capture('07-personal-demo');
   await page.locator('[data-psych-nav="academy"]').click();await capture('08-academy');
   await page.locator('[data-academy-chapter]').first().click();await capture('14-academy-module-list','[data-academy-module]:visible >> nth=0');
   await page.locator('[data-academy-continue]').click();await page.locator('[data-lesson-mode]').click();await capture('09-guided-lesson');
   await page.locator('[data-psych-nav="profile"]').click();
   await page.locator('[data-psych-overview-map]').click();
   await page.locator('[data-map-panel="map"]').click();
   await page.locator('[data-psych-map-drag="demo-a"]').focus();
   assert.ok(await page.locator('[data-map-inspector]').isVisible());
   await capture('10-inner-map');
   await capture('12-map-selection','[data-map-inspector]');
   await page.locator('[data-map-theme]').click();
   await page.locator('.theme-stages [data-theme-stage="synthesis"]').click();
   await page.locator('#theme-compare-note').selectOption('demo-b');
   assert.equal(await page.locator('.theme-compare-grid article').count(),2);
   await capture('11-theme-comparison');
   await capture('13-comparison-result','.theme-compare-grid');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   manifest.devices.push({name,screens});
  }finally{await browser.close();}
 }
 await writeFile(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2));
 console.log('Captured '+manifest.devices.reduce((n,d)=>n+d.screens.length,0)+' viewport screenshots.');
 for(const device of manifest.devices){const h=device.screens[0];console.log(device.name+': '+h.visiblePortals+'/'+h.portalCount+' home portals fully visible; '+h.documentHeight+'px document height.');}
}finally{await new Promise(resolve=>server.close(resolve));}
