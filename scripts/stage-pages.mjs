import {mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const publicFiles=Object.freeze([
 'index.html','psyko-mark.svg','css/psychologyRoom.css','css/standalone.css',
 'js/psychologyRoom.js','js/psychologyPrivateBackup.js','js/standalone.js',
 ...['cbt_tools','module_text_config','psychology_exercises','psychology_paths','psychology_phenomena','psychology_tests','psychology_theories','psykoakademiet'].map(x=>'data/psychology/'+x+'.json')
]);
export async function stagePages(){
 const site=resolve(root,'_site');
 await rm(site,{recursive:true,force:true});
 for(const name of publicFiles){
  const dest=resolve(site,name);
  await mkdir(dirname(dest),{recursive:true});
  await copyFile(resolve(root,name),dest);
 }
 await writeFile(resolve(site,'.nojekyll'),'');
 return site;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) await stagePages();
