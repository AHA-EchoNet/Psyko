/* Psyko language foundation. Draft navigation translations only.
 * No personal or clinical content is sent to a translation service. */
(function(root){
  "use strict";
  const locales = {
  "nb": {
    "code": "nb",
    "name": "Norsk",
    "dir": "ltr",
    "app": "Psyko",
    "academy": "PsykoAkademiet",
    "language": "Språk",
    "space": "Fagrom",
    "navigation": "Navigasjon i Psyko",
    "home": "Hjem",
    "phenomena": "Fenomener",
    "practice": "Verktøy",
    "theories": "Teori",
    "academyShort": "Akademi",
    "profile": "Oversikt",
    "notice": ""
  },
  "en": {
    "code": "en",
    "name": "English",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "PsychoAcademy",
    "language": "Language",
    "space": "Learning space",
    "navigation": "Psycho navigation",
    "home": "Home",
    "phenomena": "Phenomena",
    "practice": "Exercises",
    "theories": "Theory",
    "academyShort": "Academy",
    "profile": "Overview",
    "notice": "Language preview: navigation is translated. Learning materials and other content are still in Norwegian."
  },
  "fr": {
    "code": "fr",
    "name": "Français",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "Académie Psycho",
    "language": "Langue",
    "space": "Espace d’apprentissage",
    "navigation": "Navigation dans Psycho",
    "home": "Accueil",
    "phenomena": "Phénomènes",
    "practice": "Exercices",
    "theories": "Théorie",
    "academyShort": "Académie",
    "profile": "Aperçu",
    "notice": "Aperçu linguistique : la navigation est traduite. Les contenus pédagogiques et les autres textes sont encore en norvégien."
  },
  "pt": {
    "code": "pt",
    "name": "Português",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "Academia Psycho",
    "language": "Idioma",
    "space": "Espaço de aprendizagem",
    "navigation": "Navegação no Psycho",
    "home": "Início",
    "phenomena": "Fenómenos",
    "practice": "Exercícios",
    "theories": "Teoria",
    "academyShort": "Academia",
    "profile": "Visão geral",
    "notice": "Pré-visualização do idioma: a navegação está traduzida. Os materiais de aprendizagem e os restantes conteúdos ainda estão em norueguês."
  },
  "sw": {
    "code": "sw",
    "name": "Kiswahili",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "Akademia ya Psycho",
    "language": "Lugha",
    "space": "Nafasi ya kujifunza",
    "navigation": "Urambazaji wa Psycho",
    "home": "Mwanzo",
    "phenomena": "Matukio",
    "practice": "Mazoezi",
    "theories": "Nadharia",
    "academyShort": "Akademia",
    "profile": "Muhtasari",
    "notice": "Hakikisho la lugha: menyu zimetafsiriwa. Nyenzo za kujifunza na maudhui mengine bado yako katika Kinorwe."
  },
  "ar": {
    "code": "ar",
    "name": "العربية",
    "dir": "rtl",
    "app": "Psycho",
    "academy": "أكاديمية سايكو",
    "language": "اللغة",
    "space": "مساحة التعلّم",
    "navigation": "التنقل في سايكو",
    "home": "الرئيسية",
    "phenomena": "الظواهر",
    "practice": "التمارين",
    "theories": "النظرية",
    "academyShort": "الأكاديمية",
    "profile": "نظرة عامة",
    "notice": "معاينة اللغة: تمت ترجمة قوائم التنقل. لا تزال المواد التعليمية والمحتويات الأخرى باللغة النرويجية."
  },
  "fa": {
    "code": "fa",
    "name": "فارسی",
    "dir": "rtl",
    "app": "Psycho",
    "academy": "آکادمی سایکو",
    "language": "زبان",
    "space": "فضای یادگیری",
    "navigation": "پیمایش سایکو",
    "home": "خانه",
    "phenomena": "پدیده‌ها",
    "practice": "تمرین‌ها",
    "theories": "نظریه",
    "academyShort": "آکادمی",
    "profile": "نمای کلی",
    "notice": "پیش‌نمایش زبان: منوهای ناوبری ترجمه شده‌اند. مطالب آموزشی و سایر محتواها هنوز به زبان نروژی هستند."
  },
  "ur": {
    "code": "ur",
    "name": "اردو",
    "dir": "rtl",
    "app": "Psycho",
    "academy": "سائیکو اکیڈمی",
    "language": "زبان",
    "space": "سیکھنے کی جگہ",
    "navigation": "سائیکو میں رہنمائی",
    "home": "ہوم",
    "phenomena": "مظاہر",
    "practice": "مشقیں",
    "theories": "نظریہ",
    "academyShort": "اکیڈمی",
    "profile": "جائزہ",
    "notice": "زبان کا پیش منظر: نیویگیشن کا ترجمہ ہو گیا ہے۔ تعلیمی مواد اور دیگر متن ابھی ناروے کی زبان میں ہیں۔"
  },
  "ru": {
    "code": "ru",
    "name": "Русский",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "Академия Psycho",
    "language": "Язык",
    "space": "Учебное пространство",
    "navigation": "Навигация по Psycho",
    "home": "Главная",
    "phenomena": "Явления",
    "practice": "Упражнения",
    "theories": "Теория",
    "academyShort": "Академия",
    "profile": "Обзор",
    "notice": "Предварительный перевод: навигация переведена. Учебные материалы и остальной текст пока на норвежском языке."
  },
  "zh-Hans": {
    "code": "zh-Hans",
    "name": "简体中文",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "Psycho 学院",
    "language": "语言",
    "space": "学习空间",
    "navigation": "Psycho 导航",
    "home": "首页",
    "phenomena": "心理现象",
    "practice": "练习",
    "theories": "理论",
    "academyShort": "学院",
    "profile": "概览",
    "notice": "语言预览：导航已翻译，学习资料及其他内容仍为挪威语。"
  },
  "es": {
    "code": "es",
    "name": "Español",
    "dir": "ltr",
    "app": "Psycho",
    "academy": "Academia Psycho",
    "language": "Idioma",
    "space": "Espacio de aprendizaje",
    "navigation": "Navegación de Psycho",
    "home": "Inicio",
    "phenomena": "Fenómenos",
    "practice": "Ejercicios",
    "theories": "Teoría",
    "academyShort": "Academia",
    "profile": "Resumen",
    "notice": "Vista previa del idioma: la navegación está traducida. Los materiales educativos y el resto del contenido siguen en noruego."
  }
};
  let currentCode = "nb";
  const preferenceKey = "psyko_ui_language_v1";
  const sections = ["home","phenomena","practice","theories","academy","profile"];
  const normalize = code => Object.hasOwn(locales, code) ? code : "nb";
  function readPreference(storage) {
    try { return normalize(storage.getItem(preferenceKey)); } catch { return "nb"; }
  }
  function savePreference(storage, code) {
    try { storage.setItem(preferenceKey, normalize(code)); } catch { /* selection remains usable */ }
  }
  function init(doc, storage) {
    const overlay = doc.getElementById("psychologyRoomOverlay");
    if (!overlay || overlay.querySelector("#psyko-language-select")) return;
    const header = overlay.querySelector(".psychology-room-header");
    const nav = overlay.querySelector(".psychology-room-footer");
    const main = overlay.querySelector(".psychology-room-content");
    if (!header || !nav || !main) return;
    const label = doc.createElement("label");
    label.className = "psyko-language-picker";
    const caption = doc.createElement("span");
    const select = doc.createElement("select");
    select.id = "psyko-language-select";
    label.htmlFor = select.id;
    for (const locale of Object.values(locales)) {
      const option = doc.createElement("option");
      option.value = locale.code;
      option.textContent = locale.name;
      option.lang = locale.code;
      option.dir = locale.dir;
      select.append(option);
    }
    label.append(caption, select);
    header.append(label);
    const notice = doc.createElement("p");
    notice.className = "psyko-language-notice";
    notice.setAttribute("role","status");
    main.before(notice);
    function apply(code) {
      const locale = locales[normalize(code)];
      currentCode = locale.code;
      select.value = locale.code;
      doc.documentElement.lang = locale.code;
      doc.documentElement.dir = locale.dir;
      doc.title = locale.app;
      for (const node of [header, nav, notice]) {
        node.lang = locale.code;
        node.dir = locale.dir;
      }
      // Untranslated content must retain its actual language and direction.
      main.lang = "nb";
      main.dir = "ltr";
      caption.textContent = locale.language;
      select.setAttribute("aria-label",locale.language);
      overlay.querySelector("#psychologyRoomTitle").textContent = locale.app;
      const kicker = header.querySelector(".psychology-room-kicker");
      if (kicker) kicker.textContent = "AHA / " + locale.space;
      nav.setAttribute("aria-label",locale.navigation);
      for (const section of sections) {
        const button = nav.querySelector('[data-psych-nav="'+section+'"]');
        const short = section === "academy" ? locale.academyShort : locale[section];
        button.querySelector("span:last-child").textContent = short;
        button.setAttribute("aria-label", section === "academy" ? locale.academy : locale.code === "nb" && section === "practice" ? "Øvelser og verktøy" : short);
      }
      notice.textContent = root.PsykoTheoryLocale?.strings(locale.code)?.notice || locale.notice;
      notice.hidden = !locale.notice;
      savePreference(storage, locale.code);
      root.PsychologyRoom?.refreshTheoryLocale?.();
    }
    select.addEventListener("change",()=>apply(select.value));
    apply(readPreference(storage));
  }
  const api = {locales, normalize, readPreference, savePreference, init, preferenceKey, getCurrent:()=>currentCode};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PsykoLocale = api;
})(typeof window !== "undefined" ? window : globalThis);
