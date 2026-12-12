/* Public theory translations only; never send private content. */
(function(root){
const labels={
  "en": [
    "Psychological theories",
    "Search theories",
    "Back",
    "Core idea",
    "Research methods",
    "Limitations and criticism",
    "Teaching example 1 (hypothetical)",
    "Teaching example 2 (hypothetical)",
    "Compare theories",
    "Related phenomena (Norwegian)",
    "Sources and further reading",
    "Further reading in Norwegian",
    "Historical period",
    "Teaching overview",
    "Extended study",
    "Research library (Norwegian)",
    "Editorial teaching draft; not independently reviewed. Examples are hypothetical, not patient histories or self-tests. No clinical assessment.",
    "Translation could not be loaded. Norwegian content is shown.",
    "Theories and phenomena are available in translation; other sections may still be in Norwegian.",
    "Theoretical traditions",
    "Cognition, emotion and behavior",
    "Development and learning",
    "Social psychology",
    "Crisis and resilience",
    "Mental health and treatment"
  ],
  "fr": [
    "Théories psychologiques",
    "Rechercher des théories",
    "Retour",
    "Idée centrale",
    "Méthodes de recherche",
    "Limites et critiques",
    "Exemple pédagogique 1 (hypothétique)",
    "Exemple pédagogique 2 (hypothétique)",
    "Comparer les théories",
    "Phénomènes associés (norvégien)",
    "Sources et lectures complémentaires",
    "Approfondissement en norvégien",
    "Période historique",
    "Présentation pédagogique",
    "Approfondissement",
    "Bibliothèque de recherche (norvégien)",
    "Brouillon pédagogique non évalué indépendamment. Exemples hypothétiques, ni dossiers de patients ni autotests. Aucune évaluation clinique.",
    "Impossible de charger la traduction. Le contenu norvégien est affiché.",
    "Les théories et les phénomènes sont disponibles en traduction ; d’autres sections peuvent rester en norvégien.",
    "Traditions théoriques",
    "Cognition, émotions et comportement",
    "Développement et apprentissage",
    "Psychologie sociale",
    "Crises et résilience",
    "Santé mentale et traitement"
  ],
  "pt": [
    "Teorias psicológicas",
    "Pesquisar teorias",
    "Voltar",
    "Ideia central",
    "Métodos de investigação",
    "Limitações e críticas",
    "Exemplo pedagógico 1 (hipotético)",
    "Exemplo pedagógico 2 (hipotético)",
    "Comparar teorias",
    "Fenómenos relacionados (norueguês)",
    "Fontes e leituras complementares",
    "Aprofundamento em norueguês",
    "Período histórico",
    "Introdução pedagógica",
    "Aprofundamento",
    "Biblioteca de investigação (norueguês)",
    "Rascunho pedagógico sem revisão independente. Exemplos hipotéticos, não casos clínicos nem autotestes. Sem avaliação clínica.",
    "Não foi possível carregar a tradução. Apresenta-se o conteúdo norueguês.",
    "As teorias e os fenómenos estão traduzidos; outras secções podem continuar em norueguês.",
    "Tradições teóricas",
    "Cognição, emoções e comportamento",
    "Desenvolvimento e aprendizagem",
    "Psicologia social",
    "Crise e resiliência",
    "Saúde mental e tratamento"
  ],
  "sw": [
    "Nadharia za saikolojia",
    "Tafuta nadharia",
    "Rudi",
    "Wazo kuu",
    "Mbinu za utafiti",
    "Mipaka na ukosoaji",
    "Mfano wa kujifunza 1 (wa kubuni)",
    "Mfano wa kujifunza 2 (wa kubuni)",
    "Linganisha nadharia",
    "Matukio yanayohusiana (Kinorwe)",
    "Vyanzo na usomaji zaidi",
    "Usomaji zaidi kwa Kinorwe",
    "Kipindi cha kihistoria",
    "Muhtasari wa kujifunza",
    "Maelezo ya kina",
    "Maktaba ya utafiti (Kinorwe)",
    "Rasimu ya kufundishia, haijapitiwa kwa kujitegemea. Mifano ni ya kubuni, si historia za wagonjwa wala vipimo binafsi. Hakuna tathmini ya kliniki.",
    "Tafsiri haikuweza kupakiwa. Maudhui ya Kinorwe yanaonyeshwa.",
    "Nadharia na matukio ya kisaikolojia yametafsiriwa; sehemu nyingine zinaweza kuwa kwa Kinorwe.",
    "Mikabala ya kinadharia",
    "Utambuzi, hisia na tabia",
    "Ukuaji na ujifunzaji",
    "Saikolojia ya kijamii",
    "Migogoro na ustahimilivu",
    "Afya ya akili na matibabu"
  ],
  "ar": [
    "النظريات النفسية",
    "البحث في النظريات",
    "رجوع",
    "الفكرة الأساسية",
    "طرق البحث",
    "الحدود والنقد",
    "مثال تعليمي ١ (افتراضي)",
    "مثال تعليمي ٢ (افتراضي)",
    "مقارنة النظريات",
    "ظواهر مرتبطة (بالنرويجية)",
    "المصادر وقراءات إضافية",
    "قراءات متعمقة بالنرويجية",
    "الفترة التاريخية",
    "عرض تعليمي",
    "دراسة متعمقة",
    "مكتبة الأبحاث (بالنرويجية)",
    "مسودة تعليمية لم تخضع لمراجعة مستقلة. الأمثلة افتراضية وليست سجلات مرضى أو اختبارات ذاتية. لا يوجد تقييم سريري.",
    "تعذر تحميل الترجمة. يُعرض المحتوى النرويجي.",
    "النظريات والظواهر النفسية متاحة مترجمة؛ قد تظل أقسام أخرى بالنرويجية.",
    "التقاليد النظرية",
    "الإدراك والعواطف والسلوك",
    "النمو والتعلم",
    "علم النفس الاجتماعي",
    "الأزمات والمرونة النفسية",
    "الصحة النفسية والعلاج"
  ],
  "fa": [
    "نظریه‌های روان‌شناسی",
    "جست‌وجوی نظریه‌ها",
    "بازگشت",
    "ایدهٔ اصلی",
    "روش‌های پژوهش",
    "محدودیت‌ها و نقد",
    "مثال آموزشی ۱ (فرضی)",
    "مثال آموزشی ۲ (فرضی)",
    "مقایسهٔ نظریه‌ها",
    "پدیده‌های مرتبط (نروژی)",
    "منابع و مطالعهٔ بیشتر",
    "مطالعهٔ بیشتر به نروژی",
    "دورهٔ تاریخی",
    "مرور آموزشی",
    "مطالعهٔ عمیق",
    "کتابخانهٔ پژوهش (نروژی)",
    "پیش‌نویس آموزشی، بدون بازبینی مستقل. مثال‌ها فرضی هستند، نه پروندهٔ بیماران یا خودآزمایی. ارزیابی بالینی ارائه نمی‌شود.",
    "ترجمه بارگیری نشد. محتوای نروژی نمایش داده می‌شود.",
    "نظریه‌ها و پدیده‌های روان‌شناسی ترجمه شده‌اند؛ بخش‌های دیگر ممکن است به نروژی باشند.",
    "سنت‌های نظری",
    "شناخت، هیجان و رفتار",
    "رشد و یادگیری",
    "روان‌شناسی اجتماعی",
    "بحران و تاب‌آوری",
    "سلامت روان و درمان"
  ],
  "ur": [
    "نفسیاتی نظریات",
    "نظریات تلاش کریں",
    "واپس",
    "بنیادی خیال",
    "تحقیقی طریقے",
    "حدود اور تنقید",
    "تعلیمی مثال ۱ (فرضی)",
    "تعلیمی مثال ۲ (فرضی)",
    "نظریات کا موازنہ",
    "متعلقہ مظاہر (نارویجین)",
    "ذرائع اور مزید مطالعہ",
    "نارویجین میں مزید مطالعہ",
    "تاریخی دور",
    "تعلیمی خلاصہ",
    "تفصیلی مطالعہ",
    "تحقیقی کتب خانہ (نارویجین)",
    "تعلیمی مسودہ، آزادانہ جائزہ نہیں ہوا۔ مثالیں فرضی ہیں، مریضوں کی حقیقی روداد یا خود آزمائی نہیں۔ کوئی طبی تشخیص نہیں۔",
    "ترجمہ لوڈ نہیں ہو سکا۔ نارویجین مواد دکھایا جا رہا ہے۔",
    "نظریات اور نفسیاتی مظاہر کے تراجم دستیاب ہیں؛ دیگر حصے نارویجین میں ہو سکتے ہیں۔",
    "نظریاتی روایات",
    "ادراک، جذبات اور رویہ",
    "نشوونما اور سیکھنا",
    "سماجی نفسیات",
    "بحران اور نفسیاتی لچک",
    "ذہنی صحت اور علاج"
  ],
  "ru": [
    "Психологические теории",
    "Поиск теорий",
    "Назад",
    "Основная идея",
    "Методы исследования",
    "Ограничения и критика",
    "Учебный пример 1 (вымышленный)",
    "Учебный пример 2 (вымышленный)",
    "Сравнить теории",
    "Связанные явления (норвежский)",
    "Источники и дальнейшее чтение",
    "Дополнительное чтение на норвежском",
    "Исторический период",
    "Учебный обзор",
    "Углублённое изучение",
    "Исследовательская библиотека (норвежский)",
    "Учебный черновик без независимой экспертизы. Примеры вымышлены, не истории пациентов и не самотесты. Клиническая оценка не проводится.",
    "Не удалось загрузить перевод. Показан норвежский текст.",
    "Теории и психологические явления переведены; другие разделы могут оставаться на норвежском.",
    "Теоретические традиции",
    "Познание, эмоции и поведение",
    "Развитие и научение",
    "Социальная психология",
    "Кризис и резильентность",
    "Психическое здоровье и лечение"
  ],
  "zh-Hans": [
    "心理学理论",
    "搜索理论",
    "返回",
    "核心理念",
    "研究方法",
    "局限与批评",
    "教学示例一（假设）",
    "教学示例二（假设）",
    "比较理论",
    "相关现象（挪威语）",
    "资料来源与延伸阅读",
    "挪威语延伸阅读",
    "历史时期",
    "教学概览",
    "深入学习",
    "研究资料库（挪威语）",
    "教学草稿，未经独立审阅。示例均为假设，并非真实患者记录或自测。不提供临床评估。",
    "无法加载译文，正在显示挪威语内容。",
    "理论和心理现象已有译文；其他部分可能仍为挪威语。",
    "理论传统",
    "认知、情绪与行为",
    "发展与学习",
    "社会心理学",
    "危机与心理韧性",
    "心理健康与治疗"
  ],
  "es": [
    "Teorías psicológicas",
    "Buscar teorías",
    "Volver",
    "Idea central",
    "Métodos de investigación",
    "Limitaciones y críticas",
    "Ejemplo didáctico 1 (hipotético)",
    "Ejemplo didáctico 2 (hipotético)",
    "Comparar teorías",
    "Fenómenos relacionados (noruego)",
    "Fuentes y lecturas adicionales",
    "Lectura ampliada en noruego",
    "Periodo histórico",
    "Introducción didáctica",
    "Estudio en profundidad",
    "Biblioteca de investigación (noruego)",
    "Borrador didáctico sin revisión independiente. Ejemplos hipotéticos, no historias clínicas ni autoevaluaciones. No se realiza evaluación clínica.",
    "No se pudo cargar la traducción. Se muestra el contenido noruego.",
    "Las teorías y los fenómenos están traducidos; otras secciones pueden seguir en noruego.",
    "Tradiciones teóricas",
    "Cognición, emociones y conducta",
    "Desarrollo y aprendizaje",
    "Psicología social",
    "Crisis y resiliencia",
    "Salud mental y tratamiento"
  ]
};
function createApi(labels){
 const fields=["title","search","back","idea","method","limit","example","example2","compare","phenomena","sources","further","period","overview","extended","library","draft","error","notice"];
 const chapterIds=["fagtradisjoner-teori-og-sinnet","kognisjon-folelser-og-atferd","utvikling-oppvekst-og-laring","sosialpsykologi-normalitet-og-stigma","traume-krise-resiliens-og-omsorg","psykisk-helse-institusjoner-og-behandling"];
 const codes=Object.keys(labels);
 const sourceBlob="b7594ae9d2389c1f2b4e17c9576f9a5ef1d334b9";
 const kinds=["examples","history","method","references"];
 const expected=["extended_examples_and_comparisons_only","extended_period_and_idea_only","extended_method_and_limit","extended_reference_supports"];
 const nonempty=s=>typeof s==="string"&&s.trim().length>0;
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const withoutSupports=({supports,...metadata})=>metadata;
 function paths(code){
   if(!codes.includes(code))return [];
   const prefix="data/psychology/locales/"+code+"/";
   return [...kinds.map(k=>prefix+"theory-extended-"+k+"-batch-01.json"),...Array.from({length:["en","es","zh-Hans"].includes(code)?2:3},(_,i)=>prefix+"theory-teaching-batch-0"+(i+1)+".json")];
 }
 function strings(code){const a=labels[code];if(!a||!codes.includes(code))return null;return {...Object.fromEntries(fields.map((k,i)=>[k,a[i]])),chapters:Object.fromEntries(chapterIds.map((k,i)=>[k,a[fields.length+i]])),dir:["ar","fa","ur"].includes(code)?"rtl":"ltr"};}
 function combine(code,base,files){
   if(!codes.includes(code)||files.length!==paths(code).length||!Array.isArray(base)||base.length!==35||new Set(base.map(t=>t.id)).size!==35)throw Error("Invalid theory catalog");
   const ids=new Set(base.map(t=>t.id));
   for(const [i,f] of files.entries()){
     if(f?.locale!==code||f.source_blob!==sourceBlob||f.coverage!==(i<4?expected[i]:"teaching_view_only")||!Array.isArray(f.theories)||f.theories.some(t=>!ids.has(t.id))||new Set(f.theories.map(t=>t.id)).size!==f.theories.length||i<4&&f.theories.length!==base.length)throw Error("Invalid locale file "+i);
   }
   const maps=files.slice(0,4).map(f=>new Map(f.theories.map(t=>[t.id,t])));
   const teach=files.slice(4).flatMap(f=>f.theories);
   if(teach.length!==base.length||new Set(teach.map(t=>t.id)).size!==base.length)throw Error("Incomplete teaching views");
   const teaching=new Map(teach.map(t=>[t.id,t]));
   const theories=base.map(t=>{
     const [x,h,m,r]=maps.map(a=>a.get(t.id));const v=teaching.get(t.id);
     const urls=t.reference_links.map(r=>r.url);
     for(const a of [x,h,m])if(a.chapter_id!==t.chapter_id||a.emne_id!==t.emne_id||!equal(a.reference_urls,urls)||!nonempty(a.title)||a.title!==v.title)throw Error("Metadata mismatch "+t.id);
     if(x.compare_with!==t.compare_with||!equal(x.related_phenomena,t.related_phenomena))throw Error("Relations mismatch "+t.id);
     if(!r.reference_links||r.reference_links.length!==t.reference_links.length||r.reference_links.some((q,i)=>!nonempty(q.supports)||!equal(withoutSupports(q),withoutSupports(t.reference_links[i]))))throw Error("References mismatch "+t.id);
     const translated={title:x.title,founders:x.founders,example:x.example,example_secondary:x.example_secondary,contrast:x.contrast,period:h.period,idea:h.idea,method:m.method,limit:m.limit};
     if(!Object.values(translated).every(nonempty)||!["period","idea","method","limit"].every(k=>nonempty(v.teaching_view?.[k])))throw Error("Missing text "+t.id);
     if(!Array.isArray(v.teaching_view.featured_reference_urls)||v.teaching_view.featured_reference_urls.some(u=>!urls.includes(u)))throw Error("Featured sources "+t.id);
     return {...t,...translated,teaching_view:{...v.teaching_view},reference_links:t.reference_links.map((q,i)=>({...q,supports:r.reference_links[i].supports}))};
   });
   return {code,labels:strings(code),theories,byId:new Map(theories.map(t=>[t.id,t]))};
 }
 const cache=new Map();
 async function load(code,base,fetcher,root){
   if(!codes.includes(code))return null;
   // Keep only public catalogue promises; no private storage or data is used.
   const cached=cache.get(code);if(cached?.base===base)return cached.promise;
   const promise=Promise.all(paths(code).map(async path=>{
     const response=await fetcher(root?new URL(path,root).href:path,{cache:"no-cache"});
     if(!response.ok)throw Error("Locale HTTP "+response.status);
     return response.json();
   })).then(files=>combine(code,base,files));
   cache.set(code,{base,promise});
   try{return await promise;}catch(e){if(cache.get(code)?.promise===promise)cache.delete(code);throw e;}
 }

 const phenomenonLabels={"en":["Psychological phenomena","Search phenomena","Common signs","Questions to explore","Related tools and readings (Norwegian)"],"fr":["Phénomènes psychologiques","Rechercher des phénomènes","Signes fréquents","Questions à explorer","Outils et lectures associés (norvégien)"],"pt":["Fenómenos psicológicos","Pesquisar fenómenos","Sinais comuns","Questões a explorar","Ferramentas e leituras associadas (norueguês)"],"sw":["Matukio ya kisaikolojia","Tafuta matukio","Dalili za kawaida","Maswali ya kuchunguza","Zana na usomaji unaohusiana (Kinorwe)"],"ar":["الظواهر النفسية","البحث في الظواهر","علامات شائعة","أسئلة للاستكشاف","أدوات وقراءات مرتبطة (بالنرويجية)"],"fa":["پدیده‌های روان‌شناسی","جست‌وجوی پدیده‌ها","نشانه‌های رایج","پرسش‌هایی برای بررسی","ابزارها و مطالعهٔ مرتبط (نروژی)"],"ur":["نفسیاتی مظاہر","مظاہر تلاش کریں","عام نشانیاں","غور کرنے کے سوالات","متعلقہ اوزار اور مطالعہ (نارویجین)"],"ru":["Психологические явления","Поиск явлений","Распространённые признаки","Вопросы для исследования","Связанные инструменты и материалы (норвежский)"],"zh-Hans":["心理现象","搜索心理现象","常见表现","探索问题","相关工具和阅读材料（挪威语）"],"es":["Fenómenos psicológicos","Buscar fenómenos","Señales habituales","Preguntas para explorar","Herramientas y lecturas relacionadas (noruego)"]};
 const phenomenonCache=new Map();
 function phenomenonPaths(code){
   if(!codes.includes(code))return [];
   const p="data/psychology/locales/"+code+"/";
   return code==="en"?[p+"psychology_phenomena.json"]:[p+"phenomena-batch-01.json",p+"phenomena-batch-02.json"];
 }
 function combinePhenomena(code,base,files){
   if(!codes.includes(code)||!Array.isArray(base)||base.length!==26||new Set(base.map(t=>t.id)).size!==26||files.length!==phenomenonPaths(code).length)throw Error("Invalid phenomenon catalog");
   if(files.some(f=>!Array.isArray(f.phenomena)||(code!=="en"&&f.locale!==code)||!nonempty(f.description)||!nonempty(f.safety_note)))throw Error("Invalid phenomenon file");
   const all=files.flatMap(f=>f.phenomena);
   if(all.length!==26||new Set(all.map(t=>t.id)).size!==26)throw Error("Incomplete phenomenon translations");
   const map=new Map(all.map(t=>[t.id,t]));
   const fields=["title","short","description","history_go_angle"],arrays=["appears_when","common_signs","helpful_questions"];
   const phenomena=base.map(t=>{
     const x=map.get(t.id);
     if(!x||x.category!==t.category||!fields.every(k=>nonempty(x[k]))||!arrays.every(k=>Array.isArray(x[k])&&x[k].length===t[k].length&&x[k].every(nonempty))||!["related_tools","related_tests","related_exercises"].every(k=>equal(x[k],t[k])))throw Error("Phenomenon mismatch "+t.id);
     return {...t,...Object.fromEntries([...fields,...arrays].map(k=>[k,x[k]]))};
   });
   const [title,search,signs,questions,related]=phenomenonLabels[code];
   return {code,labels:{...strings(code),title,search,signs,questions,related},description:files[0].description,safety:files[0].safety_note,phenomena,byId:new Map(phenomena.map(t=>[t.id,t]))};
 }
 async function loadPhenomena(code,base,fetcher,root){
   if(!codes.includes(code))return null;
   const cached=phenomenonCache.get(code);if(cached?.base===base)return cached.promise;
   const promise=Promise.all(phenomenonPaths(code).map(async p=>{
     const response=await fetcher(root?new URL(p,root).href:p,{cache:"no-cache"});
     if(!response.ok)throw Error("Phenomenon HTTP "+response.status);
     return response.json();
   })).then(files=>combinePhenomena(code,base,files));
   phenomenonCache.set(code,{base,promise});
   try{return await promise;}catch(e){if(phenomenonCache.get(code)?.promise===promise)phenomenonCache.delete(code);throw e;}
 }
 return {codes,paths,strings,combine,load,phenomenonPaths,combinePhenomena,loadPhenomena};
}
const api=createApi(labels);
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PsykoTheoryLocale=api;
})(typeof window!=="undefined"?window:globalThis);
