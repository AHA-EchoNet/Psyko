const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const api=require("../js/psykoLocale.js");
const codes=["nb","en","fr","pt","sw","ar","fa","ur","ru","zh-Hans","es"];
const sections=["home","phenomena","practice","theories","academy","profile"];
test("all eleven locales have complete navigation and accurate direction",()=>{
  assert.deepEqual(Object.keys(api.locales).sort(),codes.slice().sort());
  const keys=Object.keys(api.locales.nb).sort();
  for(const [code,locale] of Object.entries(api.locales)){
    assert.deepEqual(Object.keys(locale).sort(),keys);
    assert.equal(locale.code,code);
    assert.equal(locale.dir,["ar","fa","ur"].includes(code)?"rtl":"ltr");
    for(const key of keys.filter(k=>k!=="notice"))assert.ok(locale[key].trim());
    assert.equal(Boolean(locale.notice),code!=="nb");
  }
  assert.equal(api.locales.en.app,"Psycho");
  assert.equal(api.locales.en.academy,"PsychoAcademy");
});
test("language preference never overwrites private data and survives denied storage",()=>{
  const values=new Map([["hg_psychology_workbench_v1","private synthetic"],["hg_psychology_profile_v1","progress synthetic"]]);
  const store={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  for(const code of codes){api.savePreference(store,code);assert.equal(api.readPreference(store),code);}
  assert.equal(values.get("hg_psychology_workbench_v1"),"private synthetic");
  assert.equal(values.get("hg_psychology_profile_v1"),"progress synthetic");
  for(const code of ["constructor","__proto__","invalid",null]) assert.equal(api.normalize(code),"nb");
  const denied={getItem(){throw Error("denied")},setItem(){throw Error("denied")}};
  assert.equal(api.readPreference(denied),"nb");assert.doesNotThrow(()=>api.savePreference(denied,"en"));
});
function element(){
  return {children:[],attrs:{},listeners:{},textContent:"",append(...nodes){this.children.push(...nodes)},before(node){this.previous=node},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.listeners[k]=fn}};
}
test("all languages switch in place without replacing content or navigation handlers",()=>{
  const header=element(),nav=element(),main=element(),overlay=element(),title=element(),kicker=element();
  const buttons=Object.fromEntries(sections.map(k=>{const button=element(),span=element();button.querySelector=()=>span;button.listeners.click=()=>k;return [k,button]}));
  nav.querySelector=selector=>buttons[selector.split('"')[1]];
  header.querySelector=()=>kicker;
  overlay.querySelector=selector=>({".psychology-room-header":header,".psychology-room-footer":nav,".psychology-room-content":main,"#psychologyRoomTitle":title,"#psyko-language-select":header.children[0]?.children[1]}[selector]);
  const doc={documentElement:element(),createElement:element,getElementById:()=>overlay};
  const stored=new Map();
  const storage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)};
  main.textContent="Existing private synthetic reflection";
  api.init(doc,storage);
  const select=header.children[0].children[1];
  assert.equal(select.children.length,11);
  for(const code of codes){
    const locale=api.locales[code];
    select.value=code;select.listeners.change();
    assert.equal(doc.documentElement.lang,code);
    assert.equal(doc.documentElement.dir,locale.dir);
    assert.equal(doc.title,locale.app);
    assert.equal(main.lang,"nb");assert.equal(main.dir,"ltr");
    assert.equal(main.textContent,"Existing private synthetic reflection");
    assert.equal(main.previous.hidden,code==="nb");
    assert.equal(buttons.academy.attrs["aria-label"],locale.academy);
    for(const key of sections)assert.equal(buttons[key].listeners.click(),key);
    assert.equal(api.readPreference(storage),code);
  }
  api.init(doc,storage);assert.equal(header.children.length,1);
});
test("standalone loads locale script before startup",()=>{
 const html=fs.readFileSync("index.html","utf8");
 assert.ok(html.includes('src="js/psykoLocale.js"'));
 assert.ok(html.indexOf('src="js/psykoLocale.js"')<html.indexOf('src="js/standalone.js"'));
 assert.match(fs.readFileSync("js/standalone.js","utf8"),/PsykoLocale\?\.init/);
});
