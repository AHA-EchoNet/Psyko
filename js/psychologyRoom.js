// js/psychologyRoom.js
// ------------------------------------------------------
// PSYKOLOGROMMET V2
// Spillifisert selvrefleksjon, screening og selvhjelp.
// Ikke helsehjelp, diagnose eller behandling.
// ------------------------------------------------------

(function () {
  const STORAGE_KEYS = {
    profile: "hg_psychology_profile_v1",
    sessions: "hg_psychology_sessions_v1",
    insights: "hg_psychology_insights_v1",
    pathProgress: "hg_psychology_path_progress_v1",
    pathReflections: "hg_psychology_path_reflections_v1",
    workbench: "hg_psychology_workbench_v1",
    innerMap: "hg_psychology_inner_map_v1"
  };

  const DATA_URLS = {
    tests: "data/psychology/psychology_tests.json",
    exercises: "data/psychology/psychology_exercises.json",
    textConfig: "data/psychology/module_text_config.json",
    phenomena: "data/psychology/psychology_phenomena.json",
    tools: "data/psychology/cbt_tools.json",
    paths: "data/psychology/psychology_paths.json",
    theories: "data/psychology/psychology_theories.json",
    academy: "data/psychology/psykoakademiet.json"
  };

  // Resolve content relative to the actual app script, not a stale entry URL.
  const dataRoot = typeof document !== "undefined" && document.currentScript?.src
    ? new URL("../", document.currentScript.src).href : null;
  const catalogFields = { tests: "tests", exercises: "exercises", textConfig: "terms",
    phenomena: "phenomena", tools: "tools", paths: "paths", theories: "theories", academy: "modules" };
  // Valid public catalogs remain available during retries, in memory only.
  const loadedCatalogs = new Map();
  let dataCache = null;
  let pendingLoad = null;
  let activeSection = "home";
  let activeWorkspace = "home";
  let activeMapPanel = null;
  // Unsaved workbench answers live only in the current page's memory.
  let workbenchDraft = null;
  // Only the current search return context, never saved or sent anywhere.
  let knowledgeReturn = null;
  const WORKSPACE_TITLES = Object.freeze({"phenomena":"Fenomenleksikon","theories":"Psykoteori","academy":"PsykoAkademiet","library":"Forskningsbiblioteket","knowledge":"PsykoAI","lab":"Psykologilaboratoriet","workbench":"Tankeverkstedet","relationships":"Relasjonsrommet","tools":"Refleksjonsverktøy","exercises":"Øvelser","paths":"7-dagersløp","journal":"Fri refleksjon","tests":"Frivillig innsjekk","profile":"Min oversikt","inner-map":"Mitt indre kart","life":"Min livshistorie","development":"Min utvikling"});

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn("[PsychologyRoom.readJson]", key, err);
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn("[PsychologyRoom.writeJson]", key, err);
    }
  }

  async function fetchJsonSoft(key, url, fallback, errors) {
    if (loadedCatalogs.has(key)) return loadedCatalogs.get(key);
    try {
      const res = await fetch(dataRoot ? new URL(url, dataRoot).href : url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const value = await res.json();
      if (!Array.isArray(value?.[catalogFields[key]]) || !value[catalogFields[key]].length ||
          (key === "theories" && (!Array.isArray(value.chapters) || !value.chapters.length))) {
        throw new Error("Invalid or empty catalog");
      }
      loadedCatalogs.set(key, value);
      return value;
    } catch (err) {
      errors[key] = true;
      console.warn("[PsychologyRoom.fetchJsonSoft]", url, err);
      return fallback;
    }
  }

  async function loadData(force = false) {
    if (pendingLoad) return pendingLoad;
    if (dataCache && !force) return dataCache;
    pendingLoad = loadCatalogs();
    try { return await pendingLoad; } finally { pendingLoad = null; }
  }

  async function loadCatalogs() {
    const errors = {};

    const [tests, exercises, textConfig, phenomena, tools, paths, theoryCatalog, academy] = await Promise.all([
      fetchJsonSoft("tests", DATA_URLS.tests, { tests: [] }, errors),
      fetchJsonSoft("exercises", DATA_URLS.exercises, { exercises: [] }, errors),
      fetchJsonSoft("textConfig", DATA_URLS.textConfig, {}, errors),
      fetchJsonSoft("phenomena", DATA_URLS.phenomena, { phenomena: [], safety_note: "" }, errors),
      fetchJsonSoft("tools", DATA_URLS.tools, { tools: [], safety_note: "" }, errors),
      fetchJsonSoft("paths", DATA_URLS.paths, { paths: [], safety_note: "" }, errors),
      fetchJsonSoft("theories", DATA_URLS.theories, { chapters: [], theories: [], introduction: "", safety_note: "" }, errors),
      fetchJsonSoft("academy", DATA_URLS.academy, { modules: [] }, errors)
    ]);

    dataCache = {
      errors,
      tests: Array.isArray(tests.tests) ? tests.tests : [],
      exercises: Array.isArray(exercises.exercises) ? exercises.exercises : [],
      textConfig: textConfig && typeof textConfig === "object" ? textConfig : {},
      phenomena: Array.isArray(phenomena.phenomena) ? phenomena.phenomena : [],
      phenomenaSafetyNote: String(phenomena.safety_note || "").trim(),
      tools: Array.isArray(tools.tools) ? tools.tools : [],
      toolsSafetyNote: String(tools.safety_note || "").trim(),
      paths: Array.isArray(paths.paths) ? paths.paths : [],
      pathsSafetyNote: String(paths.safety_note || "").trim(),
      academyModules: Array.isArray(academy.modules) ? academy.modules : [],
      academyExams: Array.isArray(academy.chapter_exams) ? academy.chapter_exams : [],
      academyStudy: academy.study_program && Array.isArray(academy.study_program.chapters) ? academy.study_program : null,
      academyAdvanced: Array.isArray(academy.advanced_studies) ? academy.advanced_studies : [],
      theoryChapters: Array.isArray(theoryCatalog.chapters) ? theoryCatalog.chapters : [],
      theories: Array.isArray(theoryCatalog.theories) ? theoryCatalog.theories : [],
      theoryIntroduction: String(theoryCatalog.introduction || "").trim(),
      theorySafetyNote: String(theoryCatalog.safety_note || "").trim()
    };

    return dataCache;
  }

  function catalogFailure(key, emptyText, target = key) {
    if (!dataCache?.errors?.[key]) return '<p class="psychology-room-muted">' + escapeHtml(emptyText) + '</p>';
    return '<section class="psychology-room-section" role="alert"><p>Faginnholdet kunne ikke lastes. Det betyr ikke at innholdet er slettet.</p>' +
      '<button type="button" class="psychology-room-primary" data-catalog-retry="' + escapeHtml(target) + '">Prøv innlastingen på nytt</button></section>';
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function label(value) {
    return String(value || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function navigationIcon(kind) {
    const paths = {
      home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
      phenomena: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M7 12h10M9 9l6 6M15 9l-6 6"/>',
      practice: '<path d="M7 3h10v4H7zM5 7h14v14H5z"/><path d="m9 14 2 2 4-5"/>',
      theories: '<path d="M12 6C9.3 4.3 6.4 4 3 5v14c3.4-1 6.3-.7 9 1 2.7-1.7 5.6-2 9-1V5c-3.4-1-6.3-.7-9 1zM12 6v14"/>',
      academy: '<path d="m2 8 10-5 10 5-10 5zM5 10v6c4 3 10 3 14 0v-6M22 8v7"/>',
      profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
      library: '<path d="M3 4h4v16H3zM10 4h4v16h-4zM17 5l4-1 3 15-4 1z"/>',
      knowledge: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/><circle cx="12" cy="12" r="5"/>',
      lab: '<path d="M9 3h6M10 3v7L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 15h10"/>',
      relationships: '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20v-2a6 6 0 0 1 12 0v2M15 13a5 5 0 0 1 7 5v2"/>',
      workbench: '<path d="M4 3h16v18H4zM8 8h8M8 12h8M8 16h5"/>',
      map: '<circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="m10 8-4 7m8-7 4 7M8 18h8"/>',
      life: '<path d="M6 3v18M6 6h12M6 12h8M6 18h12"/><circle cx="6" cy="6" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="6" cy="18" r="2"/>',
      development: '<path d="M3 3v18h18M7 16l4-5 4 2 6-7M17 6h4v4"/>',
      paths: '<path d="M4 5h6a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h12M16 15l4 4-4 4"/>',
      journal: '<path d="M4 3h14v18H4zM8 7h6M8 11h4M8 15h4M14 16l6-6 2 2-6 6-3 1z"/>'
    };
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      (paths[kind] || paths.home) + '</svg>';
  }

  function workspaceMark(id) {
    const marks = {
      "phenomena": [
        "#183747",
        "#8fe2dc",
        "<circle cx=\"16\" cy=\"16\" r=\"3\" fill=\"currentColor\"/><ellipse cx=\"16\" cy=\"16\" rx=\"11\" ry=\"6\" transform=\"rotate(-45 16 16)\"/><ellipse cx=\"16\" cy=\"16\" rx=\"11\" ry=\"6\" transform=\"rotate(45 16 16)\"/>"
      ],
      "theories": [
        "#263651",
        "#afc6ff",
        "<path d=\"M16 8c-4-3-8-3-11-1v16c4-2 8-1 11 2 3-3 7-4 11-2V7c-3-2-7-2-11 1zM16 8v17M8 12l5 1M19 13l5-1\"/>"
      ],
      "academy": [
        "#34304d",
        "#d2c3ff",
        "<path d=\"m3 12 13-7 13 7-13 7zM8 15v8c5 4 11 4 16 0v-8M28 13v9\"/><circle cx=\"28\" cy=\"24\" r=\"1.5\" fill=\"currentColor\"/>"
      ],
      "library": [
        "#243951",
        "#b1d0f7",
        "<path d=\"M6 6h5v20H6zM14 6h5v20h-5zM22 7l4-1 3 19-4 1zM8 10h1M16 10h1\"/>"
      ],
      "knowledge": [
        "#193b43",
        "#8fe2dc",
        "<path d=\"M16 4v5m0 14v5M4 16h5m14 0h5M7.5 7.5l4 4m9 9 4 4m0-17-4 4m-9 9-4 4\"/><path d=\"m16 9 2 5 5 2-5 2-2 5-2-5-5-2 5-2z\" fill=\"currentColor\" stroke=\"none\"/>"
      ],
      "lab": [
        "#253d48",
        "#a0e1c8",
        "<path d=\"M12 5h8M13 5v9L6 25q-1 2 2 2h16q3 0 2-2l-7-11V5M10 20h12\"/><circle cx=\"17\" cy=\"23\" r=\"1.5\" fill=\"currentColor\"/>"
      ],
      "workbench": [
        "#3d3346",
        "#f0c4df",
        "<path d=\"M6 7h16v14H12l-6 5zM12 11h6m-6 5h5M23 12h3v10l-4-3\"/>"
      ],
      "relationships": [
        "#403342",
        "#f2bfd2",
        "<path d=\"M16 10a7 7 0 1 0 0 12 7 7 0 1 0 0-12z\"/><circle cx=\"11\" cy=\"16\" r=\"2\" fill=\"currentColor\"/><circle cx=\"21\" cy=\"16\" r=\"2\" fill=\"currentColor\"/>"
      ],
      "tools": [
        "#39414b",
        "#c8d8f0",
        "<path d=\"M6 7h20v18H6zM10 12h12M10 16h12M10 20h12\"/><circle cx=\"13\" cy=\"12\" r=\"2\" fill=\"currentColor\"/><circle cx=\"20\" cy=\"16\" r=\"2\" fill=\"currentColor\"/><circle cx=\"15\" cy=\"20\" r=\"2\" fill=\"currentColor\"/>"
      ],
      "exercises": [
        "#394737",
        "#c2e6a8",
        "<path d=\"M3 17h6l4-8 6 14 4-6h6\"/><circle cx=\"16\" cy=\"16\" r=\"12\" stroke-opacity=\".35\"/>"
      ],
      "paths": [
        "#463b2f",
        "#f4d09b",
        "<path d=\"M7 24c0-12 18 4 18-10 0-5-4-7-9-7\" stroke-dasharray=\"2.5 3\"/><circle cx=\"7\" cy=\"24\" r=\"3\"/><path d=\"M16 5v8m0-8h9l-3 3 3 3h-9\"/>"
      ],
      "journal": [
        "#46364b",
        "#e8c4f5",
        "<path d=\"M6 5h15v22H6zM10 10h7m-7 5h6m-6 5h3M16 23l1-5 9-9 3 3-9 9z\"/>"
      ],
      "tests": [
        "#304641",
        "#a9e6ce",
        "<circle cx=\"16\" cy=\"16\" r=\"11\"/><path d=\"M10 17l4 4 8-10\"/>"
      ],
      "profile": [
        "#2a3c52",
        "#b9d4ff",
        "<circle cx=\"16\" cy=\"11\" r=\"5\"/><path d=\"M6 26v-2a10 10 0 0 1 20 0v2z\"/>"
      ],
      "inner-map": [
        "#303653",
        "#c3caff",
        "<path d=\"m16 7-9 17h18zM16 7v12M7 24l9-5 9 5\"/><circle cx=\"16\" cy=\"7\" r=\"3\" fill=\"currentColor\"/><circle cx=\"7\" cy=\"24\" r=\"3\" fill=\"currentColor\"/><circle cx=\"25\" cy=\"24\" r=\"3\" fill=\"currentColor\"/><circle cx=\"16\" cy=\"19\" r=\"2.5\" fill=\"currentColor\"/>"
      ],
      "life": [
        "#453b32",
        "#f2cfa4",
        "<path d=\"M10 5v22M10 9h14M10 16h9M10 23h14\"/><circle cx=\"10\" cy=\"9\" r=\"2.5\" fill=\"currentColor\"/><circle cx=\"10\" cy=\"16\" r=\"2.5\" fill=\"currentColor\"/><circle cx=\"10\" cy=\"23\" r=\"2.5\" fill=\"currentColor\"/>"
      ],
      "development": [
        "#2c4340",
        "#a5e3c7",
        "<path d=\"M5 26h22M7 23l7-8 5 3 8-12M20 6h7v7\"/><path d=\"M7 26v-3m7 3V15m5 11v-8\" stroke-opacity=\".4\"/>"
      ]
    };
    const mark = Object.hasOwn(marks,id) ? marks[id] : null;
    if (!mark) return navigationIcon('home');
    const [background,foreground,shape] = mark;
    return `<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" color="${foreground}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect width="32" height="32" rx="8" fill="${background}" stroke="none"/>${shape}</svg>`;
  }

  function mountApp() {
    let overlay = document.getElementById("psychologyRoomOverlay");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "psychologyRoomOverlay";
    overlay.className = "psychology-room-overlay psykorom-app";
    overlay.innerHTML = `
      <div class="psychology-room-panel">
        <header class="psychology-room-header">
          <div class="psychology-room-header-logo" aria-hidden="true"><img src="psyko-mark.svg" alt="" width="40" height="40"></div>
          <div class="psychology-room-header-copy">
            <h1 id="psychologyRoomTitle">Psyko</h1>
          </div>
          <div class="psyko-current-workspace" data-current-workspace hidden><span class="psyko-current-mark" aria-hidden="true"></span><span class="psyko-current-title"></span></div>
        </header>
        <main class="psychology-room-content" id="psykorom-content"></main>
        <nav class="psychology-room-footer" aria-label="Navigasjon i Psyko">
          <button type="button" data-psych-nav="home" aria-label="Hjem"><img class="psyko-nav-mark" src="psyko-mark.svg" alt="" width="28" height="28"><span>Hjem</span></button>
          <button type="button" data-psych-nav="phenomena" aria-label="Fenomener"><span class="psyko-nav-mark" aria-hidden="true">${workspaceMark("phenomena")}</span><span>Fenomener</span></button>
          <button type="button" data-psych-nav="practice" aria-label="Øvelser og verktøy"><span class="psyko-nav-mark" aria-hidden="true">${workspaceMark("tools")}</span><span>Verktøy</span></button>
          <button type="button" data-psych-nav="theories" aria-label="Psykoteori"><span class="psyko-nav-mark" aria-hidden="true">${workspaceMark("theories")}</span><span>Teori</span></button>
          <button type="button" data-psych-nav="academy" aria-label="PsykoAkademiet"><span class="psyko-nav-mark" aria-hidden="true">${workspaceMark("academy")}</span><span>Akademi</span></button>
          <button type="button" data-psych-nav="profile" aria-label="Min oversikt"><span class="psyko-nav-mark" aria-hidden="true">${workspaceMark("profile")}</span><span>Oversikt</span></button>
        </nav>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById("start")?.remove();
    const navigation = {
      home: renderHome,
      phenomena: renderPhenomenaList,
      practice: renderToolsList,
      theories: renderTheoryList,
      academy: renderAcademy,
      profile: renderProfile
    };
    Object.entries(navigation).forEach(([section, action]) => {
      overlay.querySelector('[data-psych-nav="' + section + '"]')?.addEventListener("click", () => action());
    });
    return overlay;
  }

  function setActiveSection(section, workspace = section) {
    activeSection = section;
    activeWorkspace = workspace;
    if (workspace !== "inner-map") activeMapPanel = null;
  }

  function updateWorkspaceIdentity(overlay) {
    const identity = overlay.querySelector("[data-current-workspace]");
    if (!identity) return;
    const title = Object.hasOwn(WORKSPACE_TITLES, activeWorkspace) ? WORKSPACE_TITLES[activeWorkspace] : "";
    identity.hidden = !title;
    identity.querySelector(".psyko-current-title").textContent = title;
    identity.querySelector(".psyko-current-mark").innerHTML = title ? workspaceMark(activeWorkspace) : "";
  }

  function setContent(html) {
    const overlay = mountApp();
    const content = overlay.querySelector(".psychology-room-content");
    if (content) {
      content.innerHTML = html;
      const retryViews = { home: renderHome, phenomena: renderPhenomenaList,
        "phenomena-workbench": () => renderPhenomenaList(true), tools: renderToolsList,
        theories: renderTheoryList, academy: renderAcademy, tests: renderTestList,
        exercises: renderExerciseList, paths: renderPathsList };
      content.querySelectorAll("[data-catalog-retry]").forEach(button => {
        button.addEventListener("click", async () => {
          button.disabled = true;
          button.textContent = "Laster faginnhold …";
          try {
            await loadData(true);
            if (button.isConnected) retryViews[button.dataset.catalogRetry]?.();
          } finally {
            if (button.isConnected) { button.disabled = false; button.textContent = "Prøv innlastingen på nytt"; }
          }
        });
      });
      window.scrollTo?.(0, 0);
    }
    overlay.dataset.activeSection = activeSection;
    overlay.dataset.activeWorkspace = activeWorkspace;
    updateWorkspaceIdentity(overlay);
    for (const section of ["home", "phenomena", "practice", "theories", "academy", "profile"]) {
      const button = overlay.querySelector('[data-psych-nav="' + section + '"]');
      if (activeSection === section) button?.setAttribute("aria-current", "page");
      else button?.removeAttribute?.("aria-current");
    }
    overlay.classList.add("is-open");

  }

  function shell(body) { return body; }

  function backButton(target = "home") {
    const label = target === "home" ? "Tilbake til Psyko" : "Tilbake i Psyko";
    return `<button class="psychology-room-back psychology-room-back-nav" type="button" data-psych-back="${escapeHtml(target)}" aria-label="${label}" title="${label}">←</button>`;
  }

  function pathBackButton(pathId) {
    return `<button class="psychology-room-back psychology-room-back-nav" type="button" data-psych-back-path="${escapeHtml(pathId)}" aria-label="Tilbake til 7-dagersløpet" title="Tilbake til 7-dagersløpet">←</button>`;
  }

  function bindBack() {
    document.querySelectorAll("[data-psych-back]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const target = button.dataset.psychBack || "home";
        if (target.startsWith("theory:")) {
          const theory = findById(dataCache?.theories || [], target.slice(7));
          if (theory) renderTheoryDetail(theory);
          else renderTheoryList();
        }
        else if (target === "relationships") renderRelationships();
        else if (target === "knowledge-result") renderKnowledge(true);
        else if (target === "knowledge") renderKnowledge();
        else if (target === "library") renderResearchLibrary();
        else if (target === "lab") renderLaboratory();
        else if (target.startsWith("project:")) {const [id,returnTo="advanced"]=target.slice(8).split("|");const p=findById(dataCache?.academyAdvanced||[],id);if(p)renderAcademyProject(p,returnTo);else renderAcademyAdvanced();}
        else if (target.startsWith("tutor:")) {const [id,mode]=target.slice(6).split(":");renderAcademyTutor(id,mode);}
        else if (target === "tutor") renderAcademyTutor();
        else if (target === "research-academy") renderAcademyResearch();
        else if (target === "research-capstone") renderAcademyResearchCapstone();
        else if (target === "research-lab") renderAcademyResearchLab();
        else if (target === "research-analysis") renderAcademyResearchAnalysis();
        else if (target === "research-qualitative") renderAcademyResearchQualitative();
        else if (target === "research-mixed") renderAcademyResearchMixed();
        else if (target === "research-psychometrics") renderAcademyResearchPsychometrics();
        else if (target === "research-causal") renderAcademyResearchCausal();
        else if (target === "research-replication") renderAcademyResearchReplication();
        else if (target === "research-bayes") renderAcademyResearchBayes();
        else if (target === "research-meta") renderAcademyResearchMeta();
        else if (target === "research-publication") renderAcademyResearchPublication();
        else if (target === "research-studio") renderAcademyResearchStudio();
        else if (target === "research-design") renderAcademyResearchDesign();
        else if (target === "research-simulation") renderAcademyResearchSimulation();
        else if (target === "research-critical") renderAcademyResearchCritical();
        else if (target === "research-philosophy") renderAcademyResearchPhilosophy();
        else if (target === "research-theory") renderAcademyResearchTheory();
        else if (target === "research-library") renderAcademyResearchLibrary();
        else if (target.startsWith("research-course:")) renderAcademyResearchCourse(target.slice(16));
        else if (target === "specializations") renderAcademySpecializations();
        else if (target.startsWith("specialization:")) renderAcademySpecialization(target.slice(15));
        else if (target === "advanced") renderAcademyAdvanced();
        else if (target === "study") renderAcademyStudy();
        else if (target === "education-journey") renderAcademyEducationJourney();
        else if (target === "competency-atlas") renderAcademyCompetencyAtlas();
        else if (target === "level-exams") renderAcademyLevelExams();
        else if (target === "academy") renderAcademy();
        else if (target === "theories") renderTheoryList();
        else if (target === "phenomena") renderPhenomenaList();
        else if (target === "workbench") renderWorkbench();
        else if (target === "development") renderDevelopment();
        else if (target === "life-history") renderLifeHistory();
        else if(target.startsWith("lens:")){const [id,returnTo="profile",first="",second=""]=target.slice(5).split("|").map(decodeURIComponent);renderReflectionLenses(id,returnTo,first,second);}
        else if (target === "followups") renderReflectionFollowUps();
        else if(target.startsWith("note:")){const [id,returnTo="profile"]=target.slice(5).split("|").map(decodeURIComponent);renderWorkbenchEntry(id,returnTo);}
        else if (target === "archive") renderReflectionArchive();
        else if (target === "test-history") renderTestHistory();
        else if (target === "theme-journeys") renderThemeJourneys();
        else if(target.startsWith("theme:")){const [group,stage="experience",id=""]=target.slice(6).split("|").map(decodeURIComponent);renderThemeJourney(group,stage,id);}
        else if(target.startsWith("inner-map:"))renderInnerMap(target.slice(10));
        else if(target==="inner-map")renderInnerMap();
        else if (target === "profile") renderProfile();
        else if (target.startsWith("phenomenon:")) {
          const phenomenon = findById(dataCache?.phenomena || [], target.slice(11));
          if (phenomenon) renderPhenomenonDetail(phenomenon);
          else renderPhenomenaList();
        }
        else if (target === "tools") renderToolsList();
        else if (target === "paths") renderPathsList();
        else renderHome();
      });
    });

    document.querySelectorAll("[data-psych-back-path]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const path = findById(dataCache?.paths || [], button.dataset.psychBackPath);
        if (path) renderPathDetail(path);
        else renderPathsList();
      });
    });
  }

  function getTextConfig() {
    return dataCache?.textConfig || {};
  }

  function getScreeningTerms() {
    const config = getTextConfig();
    return Array.isArray(config.terms) ? config.terms : [];
  }

  function getFollowUpText() {
    const config = getTextConfig();
    return String(config.follow_up || "").trim();
  }

  function getProfile() {
    const profile = readJson(STORAGE_KEYS.profile, {});
    return {
      insight_points: Number(profile.insight_points || 0),
      completed_sessions: Number(profile.completed_sessions || 0),
      last_session_at: profile.last_session_at || null,
      screening: profile.screening && typeof profile.screening === "object" ? profile.screening : {},
      psychology_competence: Number(profile.psychology_competence || 0)
    };
  }

  function saveProfile(profile) {
    writeJson(STORAGE_KEYS.profile, profile);
    window.dispatchEvent(new Event("updateProfile"));
    window.dispatchEvent(new CustomEvent("hg:psychology:profile", { detail: { profile } }));
  }

  function appendList(key, entry) {
    const list = readJson(key, []);
    const safeList = Array.isArray(list) ? list : [];
    safeList.push(entry);
    writeJson(key, safeList);
    return safeList;
  }

  // Reflections remain in local browser storage; they are not personality,
  // diagnosis, or gameplay measurements and are never forwarded to Civication.
  function getWorkbenchEntries() {
    const saved = readJson(STORAGE_KEYS.workbench, []);
    return Array.isArray(saved) ? saved.filter((entry) =>
      entry && typeof entry === "object" && typeof entry.situation === "string") : [];
  }

  // Fail closed on unreadable/corrupt local data. Never replace an existing
  // archive with an empty array when the browser cannot read it safely.
  function readWorkbenchForWrite() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.workbench);
      if (raw === null) return { ok: true, entries: [] };
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries) || entries.some((entry) =>
          !entry || typeof entry !== "object" ||
          typeof entry.id !== "string" || typeof entry.situation !== "string")) {
        return { ok: false, reason: "invalid_stored_data" };
      }
      return { ok: true, entries };
    } catch (error) {
      console.warn("[PsychologyRoom.readWorkbenchForWrite]", error);
      return { ok: false, reason: "storage_failed" };
    }
  }

  function saveWorkbench(values = {}) {
    const fields = ["situation", "thoughts", "feelings", "body", "actions", "next_step"];
    const clean = Object.fromEntries(fields.map((field) =>
      [field, String(values[field] || "").trim().slice(0, 2400)]));
    if (!clean.situation) return { saved: false, reason: "situation_required" };
    const current = readWorkbenchForWrite();
    if (!current.ok) return { saved: false, reason: current.reason };
    // The generated ID must not reuse one when two notes are saved quickly.
    const idBase = "psych_workbench_" + Date.now();
    let id = idBase, serial = 1;
    const used = new Set(current.entries.map((item) => item.id));
    while (used.has(id)) id = idBase + "_" + serial++;
    const entry = { id, created_at: new Date().toISOString(), ...clean };
    try {
      // Do not silently drop the oldest entry after the 30th note.
      localStorage.setItem(STORAGE_KEYS.workbench,
        JSON.stringify([...current.entries, entry]));
      return { saved: true, entry };
    } catch (error) {
      console.warn("[PsychologyRoom.saveWorkbench]", error);
      return { saved: false, reason: "storage_failed" };
    }
  }

  function saveWorkbenchFollowUp(entryId, values = {}) {
    const fields = ["tried", "outcome", "new_view", "next_step"];
    const clean = Object.fromEntries(fields.map((field) =>
      [field, String(values[field] || "").trim().slice(0, 2400)]));
    if (!clean.tried || !clean.outcome) return { saved: false, reason: "required_fields" };
  
    const current = readWorkbenchForWrite();
    if (!current.ok) return { saved: false, reason: current.reason };
    const entries = current.entries;
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) return { saved: false, reason: "not_found" };
    const previous = entries[index];
    const existing = Array.isArray(previous.follow_ups) ? previous.follow_ups : [];
    const followUp = {
      id: "psych_followup_" + Date.now() + "_" + (existing.length + 1),
      created_at: new Date().toISOString(),
      ...clean
    };
    const entry = { ...previous, follow_ups: [...existing, followUp] };
    entries[index] = entry;
    try {
      localStorage.setItem(STORAGE_KEYS.workbench, JSON.stringify(entries));
    } catch (err) {
      console.warn("[PsychologyRoom.saveWorkbenchFollowUp]", err);
      return { saved: false, reason: "storage_failed" };
    }
    return { saved: true, entry, followUp };
  }


  // Explicit map selection. Store IDs only; never duplicate private note text.
  function getInnerMapIds() {
    const state = readJson(STORAGE_KEYS.innerMap, { selected_ids: [] });
    const ids = Array.isArray(state?.selected_ids) ? state.selected_ids : [];
    const available = new Set(getWorkbenchEntries().map((entry) => entry.id));
    return [...new Set(ids.filter((id) =>
      typeof id === "string" && id.length < 130 && available.has(id)))].slice(0, 16);
  }


  // Connection labels are user-chosen, fixed categories—not inferred
  // emotional patterns or AI-generated descriptions.
  const INNER_MAP_RELATIONS = Object.freeze({
    connected: "Henger sammen med",
    similar: "Ligner på",
    contrast: "Skiller seg fra",
    changed: "Utviklet seg til",
    explore: "Jeg vil undersøke"
  });

  function innerMapPairKey(from, to) {
    return [from, to].sort().join("\u0000");
  }

  function getInnerMapLinks() {
    const state = readJson(STORAGE_KEYS.innerMap, { selected_ids: [], links: [] });
    const stored = Array.isArray(state?.links) ? state.links : [];
    const selected = new Set(getInnerMapIds());
    const seen = new Set();
    const valid = [];
    for (const item of stored) {
      if (!item || typeof item !== "object" ||
          typeof item.from !== "string" || typeof item.to !== "string" ||
          item.from === item.to || item.from.length > 129 || item.to.length > 129 ||
          !selected.has(item.from) || !selected.has(item.to) ||
          typeof item.kind !== "string" ||
          !Object.prototype.hasOwnProperty.call(INNER_MAP_RELATIONS, item.kind)) continue;
      const key = innerMapPairKey(item.from, item.to);
      if (seen.has(key)) continue;
      seen.add(key);
      valid.push({ from: item.from, to: item.to, kind: item.kind });
      if (valid.length === 32) break;
    }
    return valid;
  }


  // Positions are optional, local-only metadata. Maps from v1/v2 remain readable.
  function getInnerMapLayout() {
    const state = readJson(STORAGE_KEYS.innerMap, {});
    const saved = state?.layout && typeof state.layout === "object" &&
      !Array.isArray(state.layout) ? state.layout : {};
    const valid = Object.create(null);
    for (const id of getInnerMapIds()) {
      if (!Object.prototype.hasOwnProperty.call(saved, id)) continue;
      const point = saved[id];
      if (point && typeof point.x === "number" && Number.isFinite(point.x) &&
          typeof point.y === "number" && Number.isFinite(point.y) &&
          point.x >= 0.11 && point.x <= 0.89 && point.y >= 0.1 && point.y <= 0.9) {
        valid[id] = { x: point.x, y: point.y };
      }
    }
    return valid;
  }

  function getInnerMapPositions() {
    const layout = getInnerMapLayout();
    return getInnerMapIds().map((id, index) => ({
      id,
      x: layout[id]?.x ?? (0.15 + (index % 4) * 0.23),
      y: layout[id]?.y ?? (0.14 + Math.floor(index / 4) * 0.22)
    }));
  }


  // A maximum of six user-named groups; only group labels and note-ID references
  // are stored, never copied workbench text or screening values.
  function getInnerMapGroups() {
    const state = readJson(STORAGE_KEYS.innerMap, {});
    const raw = Array.isArray(state?.groups) ? state.groups : [];
    const seen = new Set(), groups = [];
    for (const group of raw) {
      if (!group || typeof group.id !== "string" ||
          !/^group-[1-6]$/.test(group.id) || seen.has(group.id) ||
          typeof group.label !== "string") continue;
      const label = group.label.trim();
      if (!label || label.length > 40) continue;
      seen.add(group.id);
      groups.push({ id: group.id, label });
      if (groups.length === 6) break;
    }
    return groups;
  }

  function getInnerMapAssignments() {
    const state = readJson(STORAGE_KEYS.innerMap, {});
    const raw = state?.assignments && typeof state.assignments === "object" &&
      !Array.isArray(state.assignments) ? state.assignments : {};
    const selected = getInnerMapIds();
    const allowed = new Set(getInnerMapGroups().map((item) => item.id));
    const assignments = Object.create(null);
    for (const id of selected) {
      if (!Object.prototype.hasOwnProperty.call(raw, id)) continue;
      const groupId = raw[id];
      if (typeof groupId === "string" && allowed.has(groupId)) assignments[id] = groupId;
    }
    return assignments;
  }

  function createInnerMapGroup(name) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 40) {
      return { ok: false, reason: "invalid_label" };
    }
    const label = name.trim();
    const groups = getInnerMapGroups();
    if (groups.length >= 6) return { ok: false, reason: "group_limit" };
    if (groups.some((item) => item.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      return { ok: false, reason: "duplicate_group" };
    }
    const id = Array.from({ length: 6 }, (_, index) => "group-" + (index + 1))
      .find((item) => !groups.some((group) => group.id === item));
    return saveInnerMapState(getInnerMapIds(), getInnerMapLinks(), getInnerMapLayout(),
      [...groups, { id, label }], getInnerMapAssignments());
  }

  function setInnerMapGroup(entryId, groupId) {
    const selected = getInnerMapIds();
    if (typeof entryId !== "string" || !selected.includes(entryId) ||
        typeof groupId !== "string" ||
        (groupId !== "" && !getInnerMapGroups().some((group) => group.id === groupId))) {
      return { ok: false, reason: "invalid_group" };
    }
    const assignments = getInnerMapAssignments();
    if (groupId) assignments[entryId] = groupId;
    else delete assignments[entryId];
    return saveInnerMapState(selected, getInnerMapLinks(), getInnerMapLayout(),
      getInnerMapGroups(), assignments);
  }

  function deleteInnerMapGroup(groupId) {
    const groups = getInnerMapGroups();
    if (typeof groupId !== "string" || !groups.some((group) => group.id === groupId)) {
      return { ok: false, reason: "unknown_group" };
    }
    const assignments = getInnerMapAssignments();
    for (const id of Object.keys(assignments)) {
      if (assignments[id] === groupId) delete assignments[id];
    }
    return saveInnerMapState(getInnerMapIds(), getInnerMapLinks(), getInnerMapLayout(),
      groups.filter((group) => group.id !== groupId), assignments);
  }

  function getInnerMapTimeline() {
    return getInnerMapModel().map((entry, index) => ({
      id: entry.id, created_at: entry.created_at,
      follow_up_count: entry.follow_up_count,
      title: (entry.fields.find((field) => field.key === "situation")?.text ||
        "Min refleksjon").slice(0, 100),
      order: index
    })).sort((a, b) => {
      // ISO timestamps from existing records only. Invalid dates go last.
      const aTime = Date.parse(a.created_at), bTime = Date.parse(b.created_at);
      const x = Number.isFinite(aTime) ? aTime : Number.POSITIVE_INFINITY;
      const y = Number.isFinite(bTime) ? bTime : Number.POSITIVE_INFINITY;
      return x - y || a.order - b.order;
    });
  }

  function saveInnerMapState(selectedIds, links, layout = getInnerMapLayout(),
    groups = getInnerMapGroups(), assignments = getInnerMapAssignments()) {
    try {
      // One atomic localStorage key keeps selection and manual connections
      // consistent when one note is removed from the map.
      localStorage.setItem(STORAGE_KEYS.innerMap, JSON.stringify({
        version: 4, selected_ids: selectedIds, links,
        layout: Object.fromEntries(Object.entries(layout).filter(([id]) => selectedIds.includes(id))),
        groups,
        assignments: Object.fromEntries(Object.entries(assignments).filter(([id, groupId]) =>
          selectedIds.includes(id) && groups.some((group) => group.id === groupId)))
      }));
      return { ok: true };
    } catch (error) {
      console.warn("[PsychologyRoom.saveInnerMapState]", error);
      return { ok: false, reason: "storage_failed" };
    }
  }


  function setInnerMapPosition(id, x, y) {
    if (typeof id !== "string" || !getInnerMapIds().includes(id) ||
        typeof x !== "number" || !Number.isFinite(x) ||
        typeof y !== "number" || !Number.isFinite(y)) {
      return { ok: false, reason: "invalid_position" };
    }
    const layout = getInnerMapLayout();
    layout[id] = { x: Math.min(0.89, Math.max(0.11, x)),
      y: Math.min(0.9, Math.max(0.1, y)) };
    return saveInnerMapState(getInnerMapIds(), getInnerMapLinks(), layout);
  }

  function connectInnerMapEntries(from, to, kind) {
    const ids = getInnerMapIds();
    if (typeof from !== "string" || typeof to !== "string" ||
        !ids.includes(from) || !ids.includes(to) || from === to) {
      return { ok: false, reason: "invalid_selection" };
    }
    if (typeof kind !== "string" ||
        !Object.prototype.hasOwnProperty.call(INNER_MAP_RELATIONS, kind)) {
      return { ok: false, reason: "invalid_relation" };
    }
    const links = getInnerMapLinks();
    if (links.some((link) => innerMapPairKey(link.from, link.to) === innerMapPairKey(from, to))) {
      return { ok: false, reason: "already_connected" };
    }
    if (links.length >= 32) return { ok: false, reason: "link_limit" };
    const result = saveInnerMapState(ids, [...links, { from, to, kind }]);
    return result.ok ? { ok: true, count: links.length + 1 } : result;
  }

  function disconnectInnerMapEntries(from, to) {
    const ids = getInnerMapIds();
    const links = getInnerMapLinks();
    const next = links.filter((link) =>
      innerMapPairKey(link.from, link.to) !== innerMapPairKey(from, to));
    if (next.length === links.length) return { ok: false, reason: "not_found" };
    const result = saveInnerMapState(ids, next);
    return result.ok ? { ok: true, count: next.length } : result;
  }

  function toggleInnerMap(entryId) {
    if (!getWorkbenchEntries().some((entry) => entry.id === entryId)) {
      return { ok: false, reason: "unknown_entry" };
    }
    const selected = getInnerMapIds();
    const exists = selected.includes(entryId);
    if (!exists && selected.length >= 16) return { ok: false, reason: "map_limit" };
    const next = exists ? selected.filter((id) => id !== entryId) : [...selected, entryId];
    try {
      const links = getInnerMapLinks().filter((link) =>
        next.includes(link.from) && next.includes(link.to));
      const layout = getInnerMapLayout();
      for (const id of Object.keys(layout)) if (!next.includes(id)) delete layout[id];
      const result = saveInnerMapState(next, links, layout);
      return result.ok ? { ok: true, selected: !exists, count: next.length } : result;
    } catch (error) {
      console.warn("[PsychologyRoom.toggleInnerMap]", error);
      return { ok: false, reason: "storage_failed" };
    }
  }

  function getInnerMapModel() {
    const byId = new Map(getWorkbenchEntries().map((entry) => [entry.id, entry]));
    return getInnerMapIds().map((id) => {
      const entry = byId.get(id);
      return {
        id,
        created_at: entry.created_at || "",
        follow_up_count: Array.isArray(entry.follow_ups) ? entry.follow_ups.length : 0,
        fields: [
          ["situation", "Hendelse"], ["thoughts", "Tanke / tolkning"],
          ["feelings", "Følelse"], ["body", "Kroppens reaksjon"],
          ["actions", "Handling"], ["next_step", "Mulig neste steg"]
        ].map(([key, label]) => ({ key, label, text: String(entry[key] || "").trim() }))
          .filter((field) => field.text)
      };
    });
  }


  function renderInnerMapCanvas(selected, links, caseTitle) {
    if (!selected.length) return "";
    const positions = getInnerMapPositions();
    const groups = new Map(getInnerMapGroups().map((group) => [group.id, group.label]));
    const assignments = getInnerMapAssignments();
    const byId = new Map(positions.map((point) => [point.id, point]));
    const lines = links.map((link) => {
      const a = byId.get(link.from), b = byId.get(link.to);
      if (!a || !b) return "";
      return '<line class="psychology-room-map-edge" data-from="' + escapeHtml(link.from) +
        '" data-to="' + escapeHtml(link.to) + '" x1="' + a.x * 1000 + '" y1="' + a.y * 1000 +
        '" x2="' + b.x * 1000 + '" y2="' + b.y * 1000 + '"/>';
    }).join("");
    const nodes = positions.map((point) => {
      const title = caseTitle.get(point.id) || "Min refleksjon";
      const groupId = assignments[point.id] || "";
      const groupLabel = groups.get(groupId) || "";
      return '<button type="button" class="psychology-room-map-node" data-psych-map-drag="' +
        escapeHtml(point.id) + '" data-psych-group="' + escapeHtml(groupId) +
        '" aria-label="Flytt refleksjon: ' + escapeHtml(title) +
        (groupLabel ? ', gruppe ' + escapeHtml(groupLabel) : "") +
        '" aria-describedby="psychologyMapCanvasHelp" style="left:' + point.x * 100 +
        '%;top:' + point.y * 100 + '%"><span class="psychology-room-map-node-grip" aria-hidden="true">⠿</span>' +
        '<span class="psychology-room-map-node-title">' + escapeHtml(title) +
        (groupLabel ? '<small class="psychology-room-map-group-label">' +
          escapeHtml(groupLabel) + '</small>' : '') + '</span></button>';
    }).join("");
    return '<section class="psychology-room-map-section" aria-label="Visuelt indre kart">' +
      '<h4>Mitt kart – flytt refleksjonene</h4>' +
      '<p class="psychology-room-muted" id="psychologyMapCanvasHelp">Dra med finger eller mus. ' +
      'Bruk piltastene på en valgt refleksjon, og Shift for større steg. ' +
      'På smale skjermer kan kartet rulles sidelengs.</p>' +
      '<div class="psychology-room-map-viewport" tabindex="0" aria-label="Rullbar kartflate">' +
      '<div class="psychology-room-map-stage">' +
      '<svg class="psychology-room-map-edges" viewBox="0 0 1000 1000" ' +
      'preserveAspectRatio="none" aria-hidden="true" focusable="false">' + lines + '</svg>' +
      nodes + '</div></div></section>';
  }


  function bindInnerMapCanvas(onSelect = () => {}) {
    /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-psych-map-drag]")).forEach((button) => {
      const id = button.dataset.psychMapDrag;
      const stage = button.closest(".psychology-room-map-stage");
      if (!stage) return;
      /** @type {{pointerId: number, x: number, y: number, moved: boolean, ox: number, oy: number} | null} */
      let drag = null;
      const paint = (x, y) => {
        button.style.left = x * 100 + "%";
        button.style.top = y * 100 + "%";
        stage.querySelectorAll(".psychology-room-map-edge").forEach((line) => {
          if (line.getAttribute("data-from") === id) {
            line.setAttribute("x1", String(x * 1000));
            line.setAttribute("y1", String(y * 1000));
          }
          if (line.getAttribute("data-to") === id) {
            line.setAttribute("x2", String(x * 1000));
            line.setAttribute("y2", String(y * 1000));
          }
        });
      };
      button.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        const rect = stage.getBoundingClientRect();
        const current = getInnerMapPositions().find((p) => p.id === id);
        if (!current) return;
        event.preventDefault();
        drag = { pointerId: event.pointerId, x: current.x, y: current.y, moved: false,
          ox: event.clientX - rect.left - current.x * rect.width,
          oy: event.clientY - rect.top - current.y * rect.height };
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener("pointermove", (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const rect = stage.getBoundingClientRect();
        drag.x = Math.min(0.89, Math.max(0.11, (event.clientX - rect.left - drag.ox) / rect.width));
        drag.y = Math.min(0.9, Math.max(0.1, (event.clientY - rect.top - drag.oy) / rect.height));
        drag.moved = true;
        paint(drag.x, drag.y);
      });
      button.addEventListener("pointerup", (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const current = drag;
        drag = null;
        if (!current.moved) onSelect(id);
        if (current.moved && !setInnerMapPosition(id, current.x, current.y).ok) {
          window.showToast?.("Kunne ikke lagre plasseringen.");
          renderInnerMap();
        }
      });
      button.addEventListener("focus", () => onSelect(id));
      button.addEventListener("click", event => { if (event.detail === 0) onSelect(id); });
      button.addEventListener("pointercancel", () => {
        if (!drag) return;
        drag = null;
        const saved = getInnerMapPositions().find((p) => p.id === id);
        if (saved) paint(saved.x, saved.y);
      });
      button.addEventListener("keydown", (event) => {
        let dx = 0, dy = 0;
        if (event.key === "ArrowLeft") dx = -1;
        else if (event.key === "ArrowRight") dx = 1;
        else if (event.key === "ArrowUp") dy = -1;
        else if (event.key === "ArrowDown") dy = 1;
        else return;
        event.preventDefault();
        const point = getInnerMapPositions().find((p) => p.id === id);
        if (!point) return;
        const step = event.shiftKey ? 0.05 : 0.02;
        const x = Math.min(0.89, Math.max(0.11, point.x + step * dx));
        const y = Math.min(0.9, Math.max(0.1, point.y + step * dy));
        if (setInnerMapPosition(id, x, y).ok) paint(x, y);
        else window.showToast?.("Kunne ikke lagre plasseringen.");
      });
    });
  }


  function renderInnerMapGroups(selected, caseTitle) {
    const groups = getInnerMapGroups();
    const assignments = getInnerMapAssignments();
    const groupRows = groups.map((item) => {
      const count = Object.values(assignments).filter((id) => id === item.id).length;
      return '<li class="psychology-room-map-group-item" data-psych-map-group-row="' +
        escapeHtml(item.id) + '"><span class="psychology-room-map-group-dot ' +
        escapeHtml(item.id) + '" aria-hidden="true"></span><strong>' +
        escapeHtml(item.label) + '</strong><span>' + count + ' refleksjoner</span>' +
        '<button type="button" class="psychology-room-back" data-psych-map-group-delete="' +
        escapeHtml(item.id) + '">Fjern gruppe</button></li>';
    }).join("");
    const noteOptions = selected.map((entry) =>
      '<option value="' + escapeHtml(entry.id) + '">' +
      escapeHtml(caseTitle.get(entry.id) || "Min refleksjon") + '</option>').join("");
    const groupOptions = groups.map((item) =>
      '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.label) +
      '</option>').join("");
    return '<section class="psychology-room-note-section psychology-room-map-groups" ' +
      'aria-labelledby="psychologyMapGroupsHeading"><h4 id="psychologyMapGroupsHeading">Mine temagrupper</h4>' +
      '<p class="psychology-room-muted">Du bestemmer selv navn og tilhørighet. Ingen temaer utledes automatisk.</p>' +
      (groupRows ? '<ul class="psychology-room-map-group-list">' + groupRows + '</ul>' :
        '<p class="psychology-room-muted">Ingen grupper opprettet.</p>') +
      '<form id="psychologyMapGroupCreate" class="psychology-room-form">' +
      '<label>Navn på ny gruppe<input type="text" name="name" maxlength="40" required ' +
      'autocomplete="off" placeholder="For eksempel: Arbeid"></label>' +
      '<button type="submit" class="psychology-room-primary"' +
      (groups.length >= 6 ? ' disabled' : '') + '>Opprett gruppe</button></form>' +
      (selected.length && groups.length ?
        '<form id="psychologyMapGroupAssign" class="psychology-room-form">' +
        '<label>Refleksjon<select name="entry" required>' + noteOptions + '</select></label>' +
        '<label>Gruppe<select name="group"><option value="">Uten gruppe</option>' +
        groupOptions + '</select></label>' +
        '<button type="submit" class="psychology-room-primary">Lagre gruppetilhørighet</button></form>' : '') +
      '<p class="psychology-room-privacy">Gruppenavn lagres lokalt på enheten, uten kryptering. ' +
      'Unngå sensitive opplysninger i navnene.</p></section>';
  }

  function renderInnerMapTimeline() {
    const entries = getInnerMapTimeline();
    const items = entries.map((entry) =>
      '<li class="psychology-room-map-timeline-item"><span class="psychology-room-map-timeline-date">' +
      escapeHtml(/^\d{4}-\d{2}-\d{2}/.test(entry.created_at) ?
        entry.created_at.slice(0, 10) : "Uten dato") + '</span>' +
      '<button type="button" class="psychology-room-inner-open" data-psych-map-timeline-open="' +
      escapeHtml(entry.id) + '"><strong>' + escapeHtml(entry.title) + '</strong><span>' +
      entry.follow_up_count + ' oppfølginger</span></button></li>').join("");
    return '<section class="psychology-room-note-section psychology-room-map-timeline" ' +
      'aria-labelledby="psychologyMapTimelineHeading"><h4 id="psychologyMapTimelineHeading">Min tidslinje</h4>' +
      '<p class="psychology-room-muted">Valgte refleksjoner i datoorden. ' +
      'Tidslinjen viser datoene fra notatene, uten tolkning av utviklingen.</p>' +
      (items ? '<ol class="psychology-room-map-timeline-list">' + items + '</ol>' :
        '<p class="psychology-room-muted">Legg til refleksjoner i kartet for å se dem på tidslinjen.</p>') +
      '</section>';
  }

  function bindInnerMapGroups() {
    document.getElementById("psychologyMapGroupCreate")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const name = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="name"]'))?.value;
      const result = createInnerMapGroup(name);
      if (result.ok) renderInnerMap();
      else window.showToast?.(result.reason === "group_limit" ? "Maksimalt seks grupper." :
        result.reason === "duplicate_group" ? "Gruppen finnes allerede." :
        result.reason === "storage_failed" ? "Kunne ikke lagre gruppen." : "Oppgi et gruppenavn på maks 40 tegn.");
    });
    document.getElementById("psychologyMapGroupAssign")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const entry = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="entry"]'))?.value;
      const group = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="group"]'))?.value;
      const result = setInnerMapGroup(entry, group);
      if (result.ok) renderInnerMap();
      else window.showToast?.("Kunne ikke lagre gruppetilhørigheten.");
    });
    document.querySelectorAll("[data-psych-map-group-delete]").forEach((button) => {
      button.addEventListener("click", () => {
        const result = deleteInnerMapGroup(button.getAttribute("data-psych-map-group-delete"));
        if (result.ok) renderInnerMap();
        else window.showToast?.("Kunne ikke fjerne gruppen.");
      });
    });
    document.querySelectorAll("[data-psych-map-timeline-open]").forEach((button) => {
      button.addEventListener("click", () =>
        renderWorkbenchEntry(button.getAttribute("data-psych-map-timeline-open"), "inner-map:timeline"));
    });
  }

  function renderInnerMap(returnPanel = null) {
    const initial = returnPanel && typeof returnPanel === "object" ? returnPanel : {};
    setActiveSection("profile", "inner-map");
    const returnTo = typeof initial.returnTo === "string" && initial.returnTo.startsWith("theme:") ? initial.returnTo : "profile";
    const selected = getInnerMapModel();
    const selectedIds = new Set(selected.map((entry) => entry.id));
    const available = getWorkbenchEntries().filter((entry) => !selectedIds.has(entry.id));
    const links = getInnerMapLinks();
    const caseTitle = new Map(selected.map((entry) => [
      entry.id, (entry.fields.find((field) => field.key === "situation")?.text || "Min refleksjon").slice(0, 80)
    ]));
    const linkCards = links.map((link) =>
      '<li class="psychology-room-inner-link"><div class="psychology-room-inner-link-path">' +
      '<span class="psychology-room-inner-link-node">' + escapeHtml(caseTitle.get(link.from) || "") + '</span>' +
      '<span class="psychology-room-inner-link-relation"><span aria-hidden="true">→</span> ' +
      escapeHtml(INNER_MAP_RELATIONS[link.kind]) + '</span>' +
      '<span class="psychology-room-inner-link-node">' + escapeHtml(caseTitle.get(link.to) || "") + '</span>' +
      '</div><button type="button" class="psychology-room-back" data-psych-map-unlink="' +
      escapeHtml(link.from) + '" data-psych-map-unlink-to="' + escapeHtml(link.to) +
      '">Fjern forbindelse</button></li>').join("");
    const options = selected.map((entry) => '<option value="' + escapeHtml(entry.id) + '">' +
      escapeHtml((entry.fields.find((field) => field.key === "situation")?.text || "Min refleksjon").slice(0, 90)) +
      '</option>').join("");
    const kinds = Object.entries(INNER_MAP_RELATIONS).map(([code, label]) =>
      '<option value="' + escapeHtml(code) + '">' + escapeHtml(label) + '</option>').join("");
    const cards = selected.map((entry) => {
      const nodes = entry.fields.map((field, index) =>
        '<li class="psychology-room-inner-node"><span class="psychology-room-inner-node-number" aria-hidden="true">' +
        (index + 1) + '</span><div><strong>' + escapeHtml(field.label) +
        '</strong><p>' + escapeHtml(field.text) + '</p></div></li>').join("");
      return '<article class="psychology-room-inner-case">' +
        '<div class="psychology-room-inner-case-head"><div>' +
        '<span class="psychology-room-note-meta">' +
        escapeHtml(String(entry.created_at).slice(0, 10)) + ' · ' +
        entry.follow_up_count + ' oppfølginger</span><h4>' +
        escapeHtml(entry.fields[0]?.text.slice(0, 140) || "Min refleksjon") +
        '</h4></div><button type="button" class="psychology-room-back" data-psych-map-remove="' +
        escapeHtml(entry.id) + '">Ta ut av kartet</button></div>' +
        '<ol class="psychology-room-inner-chain" aria-label="Feltene du selv har fylt ut">' +
        nodes + '</ol><button type="button" class="psychology-room-inner-open" data-psych-map-open="' +
        escapeHtml(entry.id) + '">Åpne original og oppfølginger →</button></article>';
    }).join("");
    const picker = available.map((entry) =>
      '<button type="button" class="psychology-room-inner-picker" data-psych-map-add="' +
      escapeHtml(entry.id) + '"><span>' +
      escapeHtml(String(entry.created_at || "").slice(0, 10)) + '</span><strong>' +
      escapeHtml(entry.situation.slice(0, 110)) +
      '</strong><span>Legg i kartet +</span></button>').join("");
    setContent(shell(backButton(returnTo) +
      '<section class="psychology-room-section psychology-room-inner-map">' +
      '<div class="psychology-room-eyebrow">MITT PERSONLIGE KART</div>' +
      '<h3>Mitt indre kart</h3>' +
      '<p class="psychology-room-muted">Du velger hvilke refleksjoner som skal vises. Kartet følger bare det du selv skrev: hendelse, tanke, følelse, kropp, handling og neste steg. Det tolker deg ikke.</p>' +
      '<div class="psychology-room-inner-overview"><strong>' + selected.length +
      '</strong><span>av 16 mulige refleksjoner i kartet</span></div>' +
      '<nav class="psyko-map-toolbar" aria-label="Kartverktøy">' + [["map","Kart","inner-map"],["notes","Legg til","workbench"],["links","Forbindelser","relationships"],["groups","Temagrupper","tools"],["timeline","Tidslinje","life"],["details","Refleksjoner","journal"]].map(([id,title,mark])=>'<button type="button" data-map-panel="' + id + '" aria-pressed="false"><span class="psyko-map-toolbar-mark" aria-hidden="true">' + workspaceMark(mark) + '</span><span>' + title + '</span></button>').join("") + '</nav>' +
      (renderInnerMapCanvas(selected, links, caseTitle) || '<div class="psyko-map-empty"><span aria-hidden="true">' + workspaceMark("inner-map") + '</span><strong>Kartet er tomt</strong><p>Legg til en refleksjon for å begynne.</p></div>') +
      '<section class="psyko-map-inspector" data-map-inspector aria-label="Valgt refleksjon" hidden></section>' +
      '<div class="psyko-map-panel" data-map-content="groups" hidden>' + renderInnerMapGroups(selected, caseTitle) + '</div>' +
      '<div class="psyko-map-panel" data-map-content="timeline" hidden>' + renderInnerMapTimeline() + '</div>' +
      '<div class="psyko-map-panel" data-map-content="details" hidden>' + (cards || '<div class="psychology-room-inner-empty"><strong>Et tomt kart er også et godt utgangspunkt.</strong><p>Ingen refleksjoner legges inn automatisk. Velg en lagret situasjon eller opprett en ny.</p></div>') + '</div>' +
      '<div class="psyko-map-panel" data-map-content="links" hidden><section class="psychology-room-note-section psychology-room-inner-links" aria-labelledby="psychologyMapLinksHeading">' +
      '<h4 id="psychologyMapLinksHeading">Mine forbindelser (' + links.length + ')</h4>' +
      '<p class="psychology-room-muted">Du lager forbindelser selv. Ingen sammenhenger foreslås eller analyseres automatisk.</p>' +
      (links.length ? '<ul class="psychology-room-inner-link-list">' + linkCards + '</ul>' :
        '<p class="psychology-room-muted">Du har ikke koblet sammen noen refleksjoner ennå.</p>') +
      (selected.length >= 2 ?
        '<form id="psychologyRoomLinkForm" class="psychology-room-form">' +
        '<label>Fra refleksjon<select name="from" required>' + options + '</select></label>' +
        '<label>Til refleksjon<select name="to" required><option value="">Velg en annen refleksjon</option>' + options + '</select></label>' +
        '<label>Hvordan vil du beskrive forbindelsen?<select name="kind" required>' + kinds + '</select></label>' +
        '<button type="submit" class="psychology-room-primary">Koble sammen</button></form>' :
        '<p class="psychology-room-muted">Legg minst to refleksjoner i kartet for å lage en forbindelse.</p>') +
      '</section></div>' +
      '<div class="psyko-map-panel" data-map-content="notes" hidden><section class="psychology-room-note-section"><h4>Legg til en refleksjon</h4>' +
      (picker || '<p class="psychology-room-muted">Ingen flere lagrede situasjoner å legge til.</p>') +
      '<button type="button" class="psychology-room-primary" data-psych-map-new="1">Start en ny refleksjon</button></section></div>' +
      '<p class="psychology-room-privacy">Kartet lagrer bare ID-er til notater i denne nettleseren. Ingen AI, AHA-overføring eller database. GitHub Pages deler nettleserlagring med andre apper på samme domene, og den er ikke kryptert. Ikke lagre sensitive opplysninger her.</p>' +
      '</section>'));
    bindBack();
    const panels = Array.from(document.querySelectorAll("[data-map-content]"));
    const tools = Array.from(document.querySelectorAll("[data-map-panel]"));
    const selectPanel = id => {
      activeMapPanel = id;
      panels.forEach(panel => { panel.hidden = panel.dataset.mapContent !== id; });
      tools.forEach(tool => tool.setAttribute("aria-pressed", String(tool.dataset.mapPanel === id)));
    };
    tools.forEach(tool => tool.addEventListener("click", () => selectPanel(tool.dataset.mapPanel)));
    const requestedPanel = tools.some(tool => tool.dataset.mapPanel === returnPanel) ? returnPanel : null;
    selectPanel(initial.picked && selectedIds.has(initial.picked) ? "map" : requestedPanel || activeMapPanel || (selected.length ? "map" : "notes"));
    const inspector = document.querySelector("[data-map-inspector]");
    function selectNode(id) {
      if (!selectedIds.has(id)) return;
      document.querySelectorAll("[data-psych-map-drag]").forEach(node => node.setAttribute("aria-pressed", String(node.dataset.psychMapDrag === id)));
      inspector.hidden = false;
      const group = getInnerMapAssignments()[id];
      inspector.innerHTML = '<div><small>VALGT REFLEKSJON</small><h4>' + escapeHtml(caseTitle.get(id) || "Min refleksjon") + '</h4></div>' +
        '<div class="psyko-map-inspector-actions"><button type="button" class="psychology-room-primary" data-map-open>Åpne notatet</button>' +
        (group && getInnerMapGroups().some(g => g.id === group) ? '<button type="button" class="psychology-room-back" data-map-theme>Åpne temaløpet</button>' : '') +
        (selected.length > 1 ? '<button type="button" class="psychology-room-back" data-map-connect>Koble til en annen</button>' : '') +
        '<button type="button" class="psychology-room-back" data-map-clear>Lukk valg</button></div>';
      inspector.querySelector("[data-map-open]").addEventListener("click", () => renderWorkbenchEntry(id, "inner-map:map"));
      inspector.querySelector("[data-map-theme]")?.addEventListener("click", () => renderThemeJourney(group, "experience", id));
      inspector.querySelector("[data-map-connect]")?.addEventListener("click", () => {
        selectPanel("links");
        const form = document.getElementById("psychologyRoomLinkForm");
        if (form) { form.querySelector('[name="from"]').value = id; form.querySelector('[name="to"]').focus(); }
      });
      inspector.querySelector("[data-map-clear]").addEventListener("click", () => {
        inspector.hidden = true;
        inspector.replaceChildren();
        document.querySelectorAll("[data-psych-map-drag]").forEach(node => node.setAttribute("aria-pressed", "false"));
        tools.find(tool => tool.dataset.mapPanel === "map")?.focus();
      });
    }
    document.querySelectorAll("[data-psych-map-drag]").forEach(node => node.setAttribute("aria-pressed", "false"));
    bindInnerMapCanvas(selectNode);
    if (initial.picked) selectNode(initial.picked);
    bindInnerMapGroups();
    document.querySelectorAll("[data-psych-map-add], [data-psych-map-remove]").forEach((button) => {
      button.addEventListener("click", () => {
        const id = button.dataset.psychMapAdd || button.dataset.psychMapRemove;
        const result = toggleInnerMap(id);
        if (!result.ok) window.showToast?.(result.reason === "map_limit"
          ? "Kartet har plass til 16 refleksjoner." : "Kunne ikke oppdatere kartet.");
        renderInnerMap();
      });
    });
    document.querySelectorAll("[data-psych-map-open]").forEach((button) =>
      button.addEventListener("click", () => renderWorkbenchEntry(button.dataset.psychMapOpen, "inner-map:details")));
    document.querySelector("[data-psych-map-new]")?.addEventListener("click", renderWorkbench);
    document.getElementById("psychologyRoomLinkForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const fromField = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="from"]'));
      const toField = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="to"]'));
      const kindField = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="kind"]'));
      const result = connectInnerMapEntries(fromField?.value, toField?.value, kindField?.value);
      if (!result.ok) {
        const errors = {
          invalid_selection: "Velg to forskjellige refleksjoner.",
          already_connected: "Disse refleksjonene er allerede koblet sammen.",
          link_limit: "Kartet har plass til 32 forbindelser.",
          storage_failed: "Kunne ikke lagre forbindelsen på denne enheten."
        };
        window.showToast?.(errors[result.reason] || "Velg en gyldig forbindelse.");
        return;
      }
      renderInnerMap();
    });
    document.querySelectorAll("[data-psych-map-unlink]").forEach((button) => {
      button.addEventListener("click", () => {
        const result = disconnectInnerMapEntries(button.dataset.psychMapUnlink,
          button.dataset.psychMapUnlinkTo);
        if (!result.ok) window.showToast?.("Kunne ikke fjerne forbindelsen.");
        else renderInnerMap();
      });
    });
  }

  function renderWorkbenchEntry(entryId,returnTo="profile",focusFollowUp=false) {
    const entry = getWorkbenchEntries().find((item) => item.id === entryId);
    if (!entry) {
      renderProfile();
      window.showToast?.("Refleksjonen finnes ikke lenger på denne enheten");
      return;
    }
    setActiveSection("profile", "workbench");
    const originals = [
      ["situation", "Hva skjedde konkret?"],
      ["thoughts", "Hva tenkte eller antok jeg?"],
      ["feelings", "Hvilke følelser la jeg merke til?"],
      ["body", "Hva merket jeg i kroppen?"],
      ["actions", "Hva gjorde jeg?"],
      ["next_step", "Hva ville jeg prøve?"]
    ];
    const followUps = Array.isArray(entry.follow_ups) ? entry.follow_ups.filter(f=>f&&typeof f==="object") : [];
    const continuation=reflectionContinuation(entry);
    const originalHtml = originals.map(([key, heading]) =>
      `<div class="psychology-room-note-field"><h4>${escapeHtml(heading)}</h4><p>${escapeHtml(entry[key] || "Ikke fylt ut")}</p></div>`).join("");
    const followUpHtml = followUps.map((item, index) =>
      `<article class="psychology-room-followup-card">
        <div class="psychology-room-note-meta">Oppfølging ${index + 1} · ${escapeHtml(String(item.created_at || "").slice(0, 10))}</div>
        <div class="psychology-room-note-field"><h4>Hva prøvde jeg?</h4><p>${escapeHtml(item.tried || "")}</p></div>
        <div class="psychology-room-note-field"><h4>Hva skjedde?</h4><p>${escapeHtml(item.outcome || "")}</p></div>
        ${item.new_view ? `<div class="psychology-room-note-field"><h4>Ser jeg annerledes på situasjonen?</h4><p>${escapeHtml(item.new_view)}</p></div>` : ""}
        ${item.next_step ? `<div class="psychology-room-note-field"><h4>Hva vil jeg prøve videre?</h4><p>${escapeHtml(item.next_step)}</p></div>` : ""}
      </article>`).join("");
  

    const linkedPathsHtml = pathsForWorkbench(entry.id).map((path) => {
      const progress = getPathProgress(path.id);
      const reflections = readPathReflections()[path.id] || {};
      const dayHistory = Object.entries(reflections)
        .filter(([dayNo, item]) => Number(dayNo) >= 1 && Number(dayNo) <= 7 &&
          typeof item?.reflection === "string" && item.reflection.trim())
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([dayNo, item]) => '<div class="psychology-room-note-field"><h4>Dag ' +
          escapeHtml(dayNo) + '</h4><p>' + escapeHtml(item.reflection) + '</p></div>').join("");
      return '<article class="psychology-room-linked-path"><strong>' + escapeHtml(path.title) +
        '</strong><p class="psychology-room-muted">' +
        (progress?.completed_at ? 'Fullført' : 'Pågår: ' + (progress?.completed_days?.length || 0) + '/7 dager') +
        '</p>' + (dayHistory || '<p class="psychology-room-muted">Ingen dagrefleksjoner registrert ennå.</p>') +
        '<button type="button" class="psychology-room-back" data-psych-open-linked-path="' +
        escapeHtml(path.id) + '">Åpne 7-dagersløpet</button></article>';
    }).join("");

    setContent(shell(`${backButton(returnTo)}
      <section class="psychology-room-workbench psychology-room-workbench-detail">
        <div class="psychology-room-eyebrow">TANKEVERKSTED / DIN SITUASJON</div>
        <h3>Fra refleksjon til erfaring</h3>
        <p class="psychology-room-muted">Opprinnelig notat · ${escapeHtml(String(entry.created_at || "").slice(0, 10))}</p>
        <section class="psychology-room-note-section">
          <h4>Den første refleksjonen</h4>
          <div class="psychology-room-note-fields">${originalHtml}</div>
        </section>
        <section class="psychology-room-note-section"><h4>Teori møter praksis</h4><p>Velg selv ett eller to faglige perspektiver. De kan åpne spørsmål, men forklarer ikke automatisk situasjonen din.</p><p data-reflection-link-count>${reflectionTheoryIds(entry).length} selvvalgte fagkoblinger</p><button type="button" class="psychology-room-primary" data-reflection-lenses>Utforsk faglige perspektiver →</button></section>
        <section class="psychology-room-note-section psychology-room-inner-action">
          <h4>Mitt indre kart</h4>
          <p class="psychology-room-muted">Du bestemmer om denne refleksjonen skal vises i kartet. Ingen automatisk tolkning.</p>
          <button type="button" class="psychology-room-back" data-psych-toggle-map="${escapeHtml(entry.id)}">${getInnerMapIds().includes(entry.id) ? "Fjern fra Mitt indre kart" : "Legg i Mitt indre kart"}</button>
          <button type="button" class="psychology-room-inner-open" data-psych-open-map="1">Åpne Mitt indre kart →</button>
        </section>
        <section class="psychology-room-note-section">
          <h4>Oppfølginger (${followUps.length})</h4>
          ${followUpHtml || '<p class="psychology-room-muted">Ingen oppfølginger ennå. Du kan komme tilbake til samme situasjon flere ganger.</p>'}
        </section>
        <section class="psychology-room-note-section">
          <h4>7-dagersløp knyttet til situasjonen</h4>
          ${linkedPathsHtml || '<p class="psychology-room-muted">Ingen løp knyttet til denne situasjonen.</p>'}
          <button type="button" class="psychology-room-primary" data-psych-choose-linked-path="1">Velg et 7-dagersløp</button>
          <p class="psychology-room-muted">Du velger selv løpet. Daglige refleksjoner vises her når løpet er knyttet til situasjonen, uten å endre originalnotatet.</p>
        </section>
        <form id="psychologyRoomWorkbenchFollowUpForm" class="psychology-room-form">
          <h4 tabindex="-1" data-followup-heading>Legg til en oppfølging</h4>
          ${continuation.step?`<aside class="reflection-continuation"><h5>Dette valgte du sist å undersøke eller prøve</h5><p>${escapeHtml(continuation.step)}</p><p class="psychology-room-muted">Du kan ha prøvd det, ombestemt deg eller latt spørsmålet ligge. Notatet er en påminnelse, ikke en oppgave du må fullføre.</p></aside>`:"<p class=\"psychology-room-muted\">Det siste notatet inneholder ikke et nytt neste steg. Du kan fortsatt følge opp hvis du ønsker.</p>"}
          <p class="psychology-room-muted">Velg svar. Du kan utdype frivillig, men trenger ikke skrive noe.</p>
          ${["tried", "outcome", "new_view", "next_step"].map(field => renderReflectionChoice(field, field === "next_step" ? "Hva vil du eventuelt prøve videre?" : "")).join("")}
          <p class="psychology-room-privacy">Oppfølgingen lagres sammen med dette notatet bare i denne nettleseren. Den gir ingen skår, diagnose eller Civication-kompetanse.</p>
          <button class="psychology-room-primary" type="submit">Lagre oppfølging</button>
        </form>
        <section class="psychology-room-note-section" aria-labelledby="psychologyRoomAhaShareHeading">
          <h4 id="psychologyRoomAhaShareHeading">Kopier en selvvalgt innsikt</h4>
          <p class="psychology-room-privacy">Ingen privat tekst sendes til AHA, og automatisk overføring er deaktivert, også når du er innlogget på AHA. Du kan fortsatt kopiere din egen korte tekst eller lage en kryptert sikkerhetskopi fra Min oversikt.</p>
          <form id="psychologyRoomAhaShareForm" class="psychology-room-form">
            <label class="psychology-room-textarea-label">
              <span>Min valgte tekst (ikke hele refleksjonsnotatet)</span>
              <textarea name="selected_insight" rows="3" maxlength="1500" required placeholder="Skriv en kort innsikt du ønsker å kopiere …"></textarea>
            </label>
            <div class="psychology-room-hero-actions">
              <button type="button" class="psychology-room-back" data-psych-copy-aha="1">Kopier valgt tekst</button>
              <a class="psychology-room-back" data-psych-open-aha-manually="1" href="https://echonetaha.github.io/AHA-EchoNet/psykologi.html" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Åpne AHA separat</a>
            </div>
            <p class="psychology-room-muted" id="psychologyRoomAhaShareStatus" role="status" aria-live="polite">Ingen overføring til AHA. Teksten kopieres bare når du trykker på knappen.</p>
          </form>
        </section>
      </section>
    `));
    bindBack();
    document.querySelector("[data-reflection-lenses]")?.addEventListener("click",()=>{
      const ids=reflectionTheoryIds(entry),modules=dataCache?.academyModules||[];
      const selected=ids.map(id=>modules.find(m=>m.theory===id)?.id).filter(Boolean);
      renderReflectionLenses(entry.id,returnTo,selected[0]||"",selected[1]||"");
    });
    if(focusFollowUp)document.querySelector("[data-followup-heading]")?.focus();
    document.querySelector("[data-psych-toggle-map]")?.addEventListener("click", (event) => {
      const button = /** @type {HTMLElement} */ (event.currentTarget);
      const result = toggleInnerMap(button.dataset.psychToggleMap);
      if (!result.ok) window.showToast?.("Kunne ikke oppdatere kartet.");
      else renderWorkbenchEntry(entry.id,returnTo);
    });
    document.querySelector("[data-psych-open-map]")?.addEventListener("click", () => renderInnerMap(returnTo.startsWith("inner-map:") ? returnTo.slice(10) : null));
    const ahaShareForm = /** @type {HTMLFormElement | null} */ (document.getElementById("psychologyRoomAhaShareForm"));
    const ahaShareStatus = document.getElementById("psychologyRoomAhaShareStatus");
    const ahaShareText = /** @type {HTMLTextAreaElement | null} */ (ahaShareForm?.querySelector('textarea[name="selected_insight"]') || null);
    // Keep manual clipboard-only handoff even on the verified separate AHA origin.
    // The fixed link carries no reflection, query parameter or opener.
    function selectedAhaText() {
      const text = String(ahaShareText?.value || "").trim();
      return text.length > 0 && text.length <= 1500 ? text : null;
    }
    document.querySelector("[data-psych-copy-aha]")?.addEventListener("click", async () => {
      const selected = selectedAhaText();
      if (!selected) {
        ahaShareStatus.textContent = "Skriv først en kort tekst du vil kopiere.";
        return;
      }
      try {
        await navigator.clipboard.writeText(selected);
        ahaShareStatus.textContent = "Valgt tekst er kopiert lokalt. Åpne AHA separat, lim inn selv og bekreft før du lagrer.";
      } catch {
        ahaShareText.focus();
        ahaShareText.select();
        ahaShareStatus.textContent = "Marker teksten og kopier den selv. Ingen tekst er sendt til AHA.";
      }
    });
    document.querySelector("[data-psych-choose-linked-path]")?.addEventListener("click", () => renderPathsList(entry.id));
    document.querySelectorAll("[data-psych-open-linked-path]").forEach((button) => {
      button.addEventListener("click", () => {
        const path = findById(dataCache?.paths || [], button.dataset.psychOpenLinkedPath);
        if (path) renderPathDetail(path);
      });
    });
    document.getElementById("psychologyRoomWorkbenchFollowUpForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const values = Object.fromEntries(["tried", "outcome", "new_view", "next_step"]
        .map((field) => [field, readReflectionChoice(form, field)]));
      const result = saveWorkbenchFollowUp(entry.id, values);
      if (!result.saved) {
        window.showToast?.(result.reason === "required_fields" ? "Velg svar på hva du prøvde og hva som skjedde"
          : "Oppfølgingen ble IKKE lagret. Kontroller ledig plass og nettleserlagring.");
        return;
      }
      window.showToast?.("Oppfølgingen er lagret på denne enheten");
      renderWorkbenchEntry(entry.id,returnTo);
    });
  }

  // Explicit, local, user-selected links. Unknown historical IDs remain removable.
  function validReflectionTheoryIds(ids){
    return Array.isArray(ids)&&ids.length<=64&&ids.every(id=>typeof id==="string"&&/^[a-z][a-z0-9_]{0,95}$/.test(id))&&new Set(ids).size===ids.length;
  }
  function reflectionTheoryIds(entry){
    return validReflectionTheoryIds(entry?.theory_ids)?entry.theory_ids.slice():[];
  }
  function changeReflectionTheory(entryId,theoryId,add){
    if(typeof theoryId!=="string"||!/^[a-z][a-z0-9_]{0,95}$/.test(theoryId))return {ok:false,reason:"invalid_theory"};
    if(add&&!(dataCache?.academyModules||[]).some(m=>m.theory===theoryId))return {ok:false,reason:"invalid_theory"};
    const current=readWorkbenchForWrite();
    if(!current.ok)return current;
    const index=current.entries.findIndex(e=>e.id===entryId);
    if(index<0)return {ok:false,reason:"not_found"};
    const entry={...current.entries[index]};
    if(Object.prototype.hasOwnProperty.call(entry,"theory_ids")&&(!validReflectionTheoryIds(entry.theory_ids)||!entry.theory_ids.length))return {ok:false,reason:"invalid_stored_data"};
    const ids=reflectionTheoryIds(entry),exists=ids.includes(theoryId);
    if(add===exists)return {ok:true,changed:false};
    if(add&&ids.length>=64)return {ok:false,reason:"link_limit"};
    const next=add?[...ids,theoryId]:ids.filter(id=>id!==theoryId);
    if(next.length)entry.theory_ids=next;else delete entry.theory_ids;
    current.entries[index]=entry;
    try{localStorage.setItem(STORAGE_KEYS.workbench,JSON.stringify(current.entries));return {ok:true,changed:true};}
    catch{return {ok:false,reason:"storage_failed"};}
  }

  // Exploring a lens is transient; only a separate explicit link action persists.
  function renderReflectionLenses(entryId,returnTo="profile",first="",second=""){
    const entry=getWorkbenchEntries().find(e=>e.id===entryId);
    if(!entry){renderProfile();return;}
    setActiveSection("profile", "workbench");
    const modules=(dataCache?.academyModules||[]).filter(m=>m.reflection_lens?.questions?.length===2);
    const chapters=dataCache?.theoryChapters||[];
    const encoded=(prefix,parts)=>prefix+parts.map(encodeURIComponent).join("|");
    const options=selected=>'<option value="">Velg selv et perspektiv</option>'+chapters.map(ch=>`<optgroup label="${escapeHtml(ch.title)}">${modules.filter(m=>m.chapter===ch.id).map(m=>`<option value="${escapeHtml(m.id)}" ${m.id===selected?"selected":""}>${escapeHtml(m.title)}</option>`).join("")}</optgroup>`).join("");
    setContent(shell(backButton(encoded("note:",[entryId,returnTo]))+`<section class="psychology-room-section"><div class="psychology-room-eyebrow">MITT PSYKO · TEORI MØTER PRAKSIS</div><h3>Utforsk flere perspektiver</h3><p>Du velger fagstoffet. Psyko analyserer ikke notatet, velger ikke teorier for deg og trekker ingen konklusjoner om deg eller andre. Dette er undervisning, ikke diagnostikk eller individuell helsehjelp.</p><details><summary>Se den opprinnelige situasjonen</summary><p>${escapeHtml(entry.situation)}</p></details><div class="archive-filters"><label>Første perspektiv<select id="lens-first">${options(first)}</select></label><label>Andre perspektiv (valgfritt)<select id="lens-second">${options(second)}</select></label></div><p>Før du lagrer fagkoblinger: lukk andre, eldre Psyko-faner og last inn den nyeste versjonen. Eldre eksportkode kan utelate fagkoblingene. Perspektivvalg lagres ikke automatisk. Bare fagkoblinger du uttrykkelig legger til, lagres i notatet i vanlig, ukryptert nettleserlagring. Bruk kryptert sikkerhetskopi ved behov. Ingen automatisk deling med AHA eller andre tjenester.</p><section><h4>Mine fagkoblinger</h4><div data-lens-saved></div><p role="status" data-lens-save-status></p></section></section><div data-lens-results class="lens-grid"></div><section data-lens-synthesis hidden><h4>Fra forklaring til nye spørsmål</h4><p>Hva belyser perspektivene forskjellig? Hva kan utfylle hverandre? Hva mangler av opplysninger? Det er også mulig at ingen av perspektivene passer.</p></section><button type="button" class="psychology-room-primary" data-lens-followup>Skriv en egen oppfølging →</button>`));
    bindBack();
    const one=document.getElementById("lens-first"),two=document.getElementById("lens-second"),host=document.querySelector("[data-lens-results]");
    let saved=reflectionTheoryIds(entry);
    const status=document.querySelector("[data-lens-save-status]");
    const updateLink=(id,add)=>{
      const result=changeReflectionTheory(entryId,id,add);
      if(!result.ok){status.textContent="Fagkoblingen ble ikke endret. Kontroller lagring og notatets format.";return;}
      saved=reflectionTheoryIds(getWorkbenchEntries().find(e=>e.id===entryId));
      draw();status.textContent=add?"Fagkoblingen er lagret på denne enheten.":"Fagkoblingen er fjernet fra notatet.";
    };
    const draw=()=>{
      if(one.value&&one.value===two.value)two.value="";
      const ids=[one.value,two.value].filter(Boolean),chosen=ids.map(id=>findById(modules,id)).filter(Boolean);
      const savedHost=document.querySelector("[data-lens-saved]");
      savedHost.innerHTML=saved.length?saved.map(id=>{const m=modules.find(x=>x.theory===id);return `<div class="lens-saved-row"><span>${escapeHtml(m?.title||("Tidligere fagkobling: "+id))}</span>${m?`<button type="button" class="psychology-room-back" data-lens-view="${escapeHtml(m.id)}">Utforsk</button>`:""}<button type="button" class="psychology-room-back" data-lens-remove="${escapeHtml(id)}" aria-label="Fjern ${escapeHtml(m?.title||id)}">Fjern</button></div>`;}).join(""):"<p>Ingen fagkoblinger lagret.</p>";
      savedHost.querySelectorAll("[data-lens-remove]").forEach(button=>button.addEventListener("click",()=>updateLink(button.dataset.lensRemove,false)));
      savedHost.querySelectorAll("[data-lens-view]").forEach(button=>button.addEventListener("click",()=>{one.value=button.dataset.lensView;draw();}));
      host.innerHTML=chosen.map(m=>{const theory=findById(dataCache?.theories||[],m.theory),reading=theory?.teaching_view||theory;return `<article class="archive-item" data-lens-card><h4>${escapeHtml(m.title)}</h4><h5>Faglig kjerneidé</h5><p>${escapeHtml(reading?.idea||"")}</p><h5>Begrensning</h5><p>${escapeHtml(reading?.limit||"")}</p><h5>Spørsmål å tenke videre på</h5><ol>${m.reflection_lens.questions.map(q=>`<li>${escapeHtml(q)}</li>`).join("")}</ol><p class="psychology-room-muted">Redaksjonelt undervisningsutkast. Ikke uavhengig fagvurdert.</p><button type="button" class="psychology-room-back" data-lens-module="${escapeHtml(m.id)}">Les fagstoff og kilder →</button><button type="button" class="psychology-room-primary" data-lens-add="${escapeHtml(m.theory)}" ${saved.includes(m.theory)?"disabled":""}>${saved.includes(m.theory)?"Koblet til refleksjonen":"Koble til refleksjonen"}</button></article>`;}).join("")||"<p>Velg et faglig perspektiv for å begynne.</p>";
      document.querySelector("[data-lens-synthesis]").hidden=chosen.length!==2;
      host.querySelectorAll("[data-lens-add]").forEach(button=>button.addEventListener("click",()=>updateLink(button.dataset.lensAdd,true)));
      host.querySelectorAll("[data-lens-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.lensModule);if(m)renderAcademyModule(m,encoded("lens:",[entryId,returnTo,one.value,two.value]));}));
    };
    one.addEventListener("change",draw);two.addEventListener("change",draw);
    document.querySelector("[data-lens-followup]").addEventListener("click",()=>renderWorkbenchEntry(entryId,returnTo,true));draw();
  }

  // The most recently appended valid follow-up supersedes the original next step.
  // A blank next step never silently resurrects an earlier intention.
  function reflectionContinuation(entry){
    const follow=Array.isArray(entry?.follow_ups)?entry.follow_ups.filter(f=>f&&typeof f==="object"&&!Array.isArray(f)):[];
    const last=follow[follow.length-1]||entry||{};
    const value=k=>typeof last[k]==="string"?last[k].trim():"";
    const rawDate=value("created_at"),timestamp=Date.parse(rawDate);
    return {step:value("next_step"),newView:follow.length?value("new_view"):"",outcome:follow.length?value("outcome"):"",date:Number.isFinite(timestamp)?rawDate.slice(0,10):"",timestamp:Number.isFinite(timestamp)?timestamp:null,count:follow.length};
  }

  function renderReflectionFollowUps(){
    setActiveSection("profile", "profile");
    const entries=getWorkbenchEntries().filter(e=>typeof e.id==="string").map(e=>({entry:e,...reflectionContinuation(e)}));
    const planned=entries.filter(e=>e.step).length;
    setContent(shell(backButton("profile")+`<section class="psychology-room-section archive-intro"><div class="psychology-room-eyebrow">MITT PSYKO · TIDLIGERE REFLEKSJONER</div><h3>Ta opp igjen en tråd</h3><p>Her finner du det du selv skrev at du ville undersøke videre. Du bestemmer om, når og hvordan du følger opp. Et tomt neste steg betyr bare at det ikke står en ny intensjon i siste notat, ikke at noe er fullført.</p><p data-followup-summary>${planned} refleksjoner med et skrevet neste steg · ${entries.length} totalt</p><div class="archive-filters"><label>Vis refleksjoner<select id="followup-filter"><option value="planned">Med skrevet neste steg</option><option value="all">Alle refleksjoner</option><option value="none">Uten nytt neste steg</option></select></label><label>Sorter etter siste notat<select id="followup-sort"><option value="new">Nyeste først</option><option value="old">Eldste først</option></select></label></div><p role="status" data-followup-count></p><p class="psychology-room-privacy">Ingen påminnelser sendes automatisk. Ingen ny lagring, analyse eller deling med AHA.</p></section><div class="archive-results" data-followup-results></div>`));
    bindBack();
    const filter=document.getElementById("followup-filter"),sort=document.getElementById("followup-sort"),host=document.querySelector("[data-followup-results]");
    if(!planned)filter.value="all";
    const draw=()=>{
      const list=entries.filter(e=>filter.value==="all"||(filter.value==="planned"?Boolean(e.step):!e.step)).sort((a,b)=>{
        if(a.timestamp===null)return b.timestamp===null?0:1;
        if(b.timestamp===null)return -1;
        return sort.value==="old"?a.timestamp-b.timestamp:b.timestamp-a.timestamp;
      });
      document.querySelector("[data-followup-count]").textContent=list.length+" av "+entries.length+" refleksjoner";
      host.innerHTML=list.map(e=>`<article class="archive-item reflection-thread"><p class="psychology-room-note-meta">${escapeHtml(e.date||"Ukjent dato")} · ${e.count} oppfølginger</p><h4>${escapeHtml(e.entry.situation.slice(0,180))}</h4>${e.newView?`<h5>Siste refleksjon om ny forståelse</h5><p>${escapeHtml(e.newView)}</p>`:""}${e.step?`<aside class="reflection-continuation"><h5>Mitt siste valgte neste steg</h5><p>${escapeHtml(e.step)}</p></aside>`:"<p>Ingen ny intensjon i siste notat.</p>"}<button type="button" class="psychology-room-primary" data-followup-open="${escapeHtml(e.entry.id)}">Legg til en oppfølging →</button><button type="button" class="psychology-room-back" data-followup-read="${escapeHtml(e.entry.id)}">Les hele refleksjonen</button></article>`).join("")||"<p>Ingen refleksjoner samsvarer med filteret.</p>";
      host.querySelectorAll("[data-followup-open]").forEach(button=>button.addEventListener("click",()=>renderWorkbenchEntry(button.dataset.followupOpen,"followups",true)));
      host.querySelectorAll("[data-followup-read]").forEach(button=>button.addEventListener("click",()=>renderWorkbenchEntry(button.dataset.followupRead,"followups")));
    };
    filter.addEventListener("change",draw);sort.addEventListener("change",draw);draw();
  }

  // A personal theme journey is a read-only projection of user-assigned map groups.
  // It deliberately does not add a progress score, record or completion state.
  const THEME_STAGES=Object.freeze([
    ["experience","Erfaring","Hva har jeg faktisk erfart?"],
    ["perspectives","Perspektiver","Hvilke faglige spørsmål kan åpne forståelsen?"],
    ["continuation","Oppfølging","Hva har jeg prøvd eller vil undersøke videre?"],
    ["synthesis","Syntese","Hva har endret seg, og hva står åpent?"]
  ]);
  const themeReturn=(group,stage,id="")=>"theme:"+[group,stage,id].map(encodeURIComponent).join("|");
  function themeNotes(groupId){
    const assignments=getInnerMapAssignments(),notes=getWorkbenchEntries();
    const counts=new Map();
    for(const n of notes)if(typeof n.id==="string")counts.set(n.id,(counts.get(n.id)||0)+1);
    return notes.filter(n=>typeof n.id==="string"&&counts.get(n.id)===1&&assignments[n.id]===groupId)
      .sort((a,b)=>{
        const da=Date.parse(a.created_at||""),db=Date.parse(b.created_at||"");
        if(!Number.isFinite(da))return Number.isFinite(db)?1:a.id.localeCompare(b.id);
        if(!Number.isFinite(db))return -1;
        return da-db||a.id.localeCompare(b.id);
      });
  }
  function renderThemeJourneys(){
    setActiveSection("profile", "inner-map");
    const groups=getInnerMapGroups();
    setContent(shell(backButton("profile")+`<section class="theme-journey"><div class="psychology-room-eyebrow">MITT PSYKO · TEMALØP</div><h3>Hva vil du forstå bedre?</h3><p>Velg en temagruppe du selv har laget i Mitt indre kart. Refleksjoner, fagkoblinger og oppfølginger samles i ett temaløp. Du kan gå inn og ut av alle deler, uten krav om å fullføre.</p><div class="theme-directory">${groups.map(g=>{const notes=themeNotes(g.id);return `<button type="button" class="theme-choice" data-theme-group="${escapeHtml(g.id)}"><strong>${escapeHtml(g.label)}</strong><span>${notes.length} refleksjoner · ${notes.filter(n=>reflectionTheoryIds(n).length).length} med fagkobling</span><span aria-hidden="true">→</span></button>`;}).join("")||"<p>Du har ikke laget temagrupper ennå. Opprett en gruppe i Mitt indre kart og velg hvilke refleksjoner som skal tilhøre den.</p>"}</div><button type="button" class="psychology-room-back" data-theme-map>Åpne Mitt indre kart →</button><p class="psychology-room-privacy">Ingen automatisk gruppering, analyse, skår eller deling. Temaløpet viser eksisterende lokale opplysninger; ingen ny lagring.</p></section>`));
    bindBack();
    document.querySelectorAll("[data-theme-group]").forEach(button=>button.addEventListener("click",()=>renderThemeJourney(button.dataset.themeGroup)));
    document.querySelector("[data-theme-map]")?.addEventListener("click",renderInnerMap);
  }
  function renderThemeJourney(groupId,stage="experience",selectedId=""){
    const group=getInnerMapGroups().find(g=>g.id===groupId);
    if(!group){renderThemeJourneys();return;}
    setActiveSection("profile", "inner-map");
    const notes=themeNotes(groupId),modules=dataCache?.academyModules||[];
    const current=THEME_STAGES.find(s=>s[0]===stage)||THEME_STAGES[0];
    const index=THEME_STAGES.indexOf(current);
    const entry=notes.find(n=>n.id===selectedId)||notes[0];
    const noteIndex=notes.findIndex(n=>n.id===entry?.id);
    const back=themeReturn(groupId,current[0],entry?.id||"");
    const count=notes.length;
    const links=[...new Set(notes.flatMap(reflectionTheoryIds))];
    const followCount=notes.reduce((n,e)=>n+reflectionContinuation(e).count,0);
    const noteLabel=n=>n.situation.slice(0,100)||"Refleksjon";
    const date=n=>{const d=Date.parse(n.created_at||"");return Number.isFinite(d)?String(n.created_at).slice(0,10):"Ukjent dato";};
    const noteSelect=entry?`<div class="theme-note-switch"><label for="theme-note">Refleksjon ${noteIndex+1} av ${count}</label><div class="theme-note-controls"><button type="button" class="psychology-room-back" data-theme-note-step="-1" aria-label="Forrige refleksjon" ${noteIndex===0?"disabled":""}>←</button><select id="theme-note">${notes.map(n=>`<option value="${escapeHtml(n.id)}" ${n.id===entry.id?"selected":""}>${escapeHtml(date(n)+" · "+noteLabel(n))}</option>`).join("")}</select><button type="button" class="psychology-room-back" data-theme-note-step="1" aria-label="Neste refleksjon" ${noteIndex===count-1?"disabled":""}>→</button></div></div>`:"";
    const paragraph=(label,value)=>`<div class="theme-field"><h5>${label}</h5><p>${escapeHtml(typeof value==="string"&&value.trim()?value:"Ikke skrevet")}</p></div>`;
    let content="";
    if(!entry)content='<p>Ingen refleksjoner er knyttet til denne gruppen. Legg til en refleksjon fra Mitt indre kart.</p><button type="button" class="psychology-room-primary" data-theme-map>Åpne Mitt indre kart</button>';
    else if(current[0]==="experience")content=noteSelect+paragraph("Situasjonen",entry.situation)+paragraph("Min første forståelse",entry.thoughts)+`<button type="button" class="psychology-room-primary" data-theme-open>Les hele refleksjonen →</button>`;
    else if(current[0]==="perspectives"){
      const ids=reflectionTheoryIds(entry);
      content=noteSelect+`<p>Disse fagperspektivene er dine egne koblinger, ikke en automatisk vurdering av situasjonen.</p><div class="theme-theory-list">${ids.map(id=>{const m=modules.find(m=>m.theory===id);return m?`<button type="button" class="theme-choice" data-theme-module="${escapeHtml(m.id)}"><strong>${escapeHtml(m.title)}</strong><span>Les fagstoff og kilder →</span></button>`:`<p>Tidligere fagkobling: ${escapeHtml(id)} (fagstoff ikke tilgjengelig)</p>`;}).join("")||"<p>Du har ikke valgt fagperspektiver for denne refleksjonen ennå.</p>"}</div><button type="button" class="psychology-room-primary" data-theme-lenses>Utforsk eller endre fagkoblinger →</button>`;
    }else if(current[0]==="continuation"){
      const c=reflectionContinuation(entry);
      content=noteSelect+paragraph("Siste refleksjon om forståelse",c.newView)+paragraph("Siste valgte neste steg",c.step)+`<p>${c.count} tidligere oppfølginger. Et tomt neste steg betyr ikke at temaet er ferdig.</p><button type="button" class="psychology-room-primary" data-theme-followup>Legg til en oppfølging →</button>`;
    }else{
      const c=reflectionContinuation(entry);
      content=noteSelect+paragraph("Situasjonen",entry.situation)+paragraph("Første forståelse",entry.thoughts)+paragraph("Sist skrevne nye forståelse",c.newView)+`<h4>Undersøk din egen forståelse</h4><p>Hva har endret seg? Hva taler imot den første forståelsen? Hva mangler du opplysninger om? Du kan la en motsetning stå åpen.</p><button type="button" class="psychology-room-primary" data-theme-followup>Skriv dine egne tanker i en oppfølging →</button><button type="button" class="psychology-room-back" data-theme-open>Les alle tidligere oppfølginger</button>${notes.length>1?`<section class="theme-compare"><h4>Sammenlign to refleksjoner</h4><p>Velg en annen refleksjon i samme temagruppe. Du avgjør selv hvilke likheter, forskjeller eller åpne spørsmål som er relevante.</p><label for="theme-compare-note">Sammenlign med</label><select id="theme-compare-note"><option value="">Velg refleksjon</option>${notes.filter(n=>n.id!==entry.id).map(n=>`<option value="${escapeHtml(n.id)}">${escapeHtml(date(n)+" · "+noteLabel(n))}</option>`).join("")}</select><div data-theme-comparison></div></section>`:""}`;
    }
    setContent(shell(backButton("theme-journeys")+`<section class="theme-journey"><div class="psychology-room-eyebrow">MITT PSYKO · TEMALØP</div><h3>${escapeHtml(group.label)}</h3><p class="psychology-room-muted" data-theme-summary>${count} refleksjoner · ${links.length} fagperspektiver · ${followCount} oppfølginger</p><div class="theme-context-actions"><button type="button" class="psychology-room-back" data-theme-map>Se temaet i kartet →</button></div><nav class="theme-stages" aria-label="Velg del av temaløpet">${THEME_STAGES.map(([id,label],i)=>`<button type="button" data-theme-stage="${id}" aria-current="${id===current[0]?"step":"false"}"><span>${i+1}</span>${label}</button>`).join("")}</nav><section class="theme-focus" aria-labelledby="theme-stage-title"><p class="psychology-room-eyebrow">Del ${index+1} av 4 · valgfri rekkefølge</p><h4 id="theme-stage-title" tabindex="-1">${current[2]}</h4>${content}</section><div class="theme-navigation">${index>0?`<button type="button" class="psychology-room-back" data-theme-stage="${THEME_STAGES[index-1][0]}">← Forrige</button>`:""}${index<3?`<button type="button" class="psychology-room-primary" data-theme-stage="${THEME_STAGES[index+1][0]}">Neste perspektiv →</button>`:'<button type="button" class="psychology-room-back" data-theme-list>Til alle temaløp</button>'}</div><p class="psychology-room-privacy">Ingen ny lagring eller automatisk deling. Refleksjonene tilhører fortsatt Tankeverkstedet.</p></section>`));
    bindBack();
    document.querySelectorAll("[data-theme-stage]").forEach(button=>button.addEventListener("click",()=>{renderThemeJourney(groupId,button.dataset.themeStage,entry?.id);document.getElementById("theme-stage-title")?.focus();}));
    const changeNote=id=>{renderThemeJourney(groupId,current[0],id);document.getElementById("theme-note")?.focus();};
    document.getElementById("theme-note")?.addEventListener("change",event=>changeNote(event.target.value));
    document.querySelectorAll("[data-theme-note-step]").forEach(button=>button.addEventListener("click",()=>{const next=notes[noteIndex+Number(button.dataset.themeNoteStep)];if(next)changeNote(next.id);}));
    document.getElementById("theme-compare-note")?.addEventListener("change",event=>{
      const host=document.querySelector("[data-theme-comparison]"),other=themeNotes(groupId).find(n=>n.id===event.target.value&&n.id!==entry?.id);
      const fresh=themeNotes(groupId).find(n=>n.id===entry?.id);
      if(!fresh||!other){host.innerHTML="";return;}
      host.innerHTML='<div class="theme-compare-grid">'+[fresh,other].map(n=>{const c=reflectionContinuation(n);return '<article><h5>'+escapeHtml(date(n))+'</h5>'+paragraph("Situasjon",n.situation)+paragraph("Første forståelse",n.thoughts)+paragraph("Sist skrevne nye forståelse",c.newView)+paragraph("Siste valgte neste steg",c.step)+'</article>';}).join("")+'</div><p>Dette er dine egne tidligere formuleringer. Ingen automatisk sammenligning eller konklusjon.</p>';
    });
    document.querySelectorAll("[data-theme-open]").forEach(button=>button.addEventListener("click",()=>renderWorkbenchEntry(entry.id,back)));
    document.querySelector("[data-theme-followup]")?.addEventListener("click",()=>renderWorkbenchEntry(entry.id,back,true));
    document.querySelector("[data-theme-lenses]")?.addEventListener("click",()=>{const ids=reflectionTheoryIds(entry).map(id=>modules.find(m=>m.theory===id)?.id).filter(Boolean);renderReflectionLenses(entry.id,back,ids[0]||"",ids[1]||"");});
    document.querySelectorAll("[data-theme-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.themeModule);if(m)renderAcademyModule(m,back);}));
    document.querySelectorAll("[data-theme-map]").forEach(button=>button.addEventListener("click",()=>renderInnerMap({picked:entry?.id||"",returnTo:back})));
    document.querySelector("[data-theme-list]")?.addEventListener("click",renderThemeJourneys);
  }

  // Archive reads the existing local workbench records. No secondary index, storage or network.
  function renderReflectionArchive(){
    setActiveSection("profile", "profile");
    const entries=getWorkbenchEntries().filter(e=>typeof e.id==="string");
    const groups=getInnerMapGroups(),assignments=getInnerMapAssignments();
    const mapped=new Set(getInnerMapIds()),selected=new Set();
    const linkedIds=[...new Set(entries.flatMap(reflectionTheoryIds))];
    const theoryLabel=id=>(dataCache?.academyModules||[]).find(m=>m.theory===id)?.title||("Tidligere fagkobling: "+id);
    const linkedOptions=linkedIds.sort((a,b)=>theoryLabel(a).localeCompare(theoryLabel(b),"nb-NO")).map(id=>`<option value="${escapeHtml(id)}">${escapeHtml(theoryLabel(id))}</option>`).join("");
    const fields=[["situation","Situasjon"],["thoughts","Tanker"],["feelings","Følelser"],["body","Kropp"],["actions","Handlinger"],["next_step","Neste steg"]];
    const followFields=[["tried","Hva jeg prøvde"],["outcome","Hva skjedde"],["new_view","Ny forståelse"],["next_step","Neste steg"]];
    const follow=e=>Array.isArray(e.follow_ups)?e.follow_ups.filter(f=>f&&typeof f==="object"):[];
    const textValue=v=>typeof v==="string"?v:"";
    const norm=v=>textValue(v).normalize("NFC").toLocaleLowerCase("nb-NO");
    const date=e=>typeof e.created_at==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(e.created_at)&&Number.isFinite(Date.parse(e.created_at))?e.created_at.slice(0,10):"";
    const groupName=e=>groups.find(g=>g.id===assignments[e.id])?.label||"";
    const chronological=(a,b)=>{const x=date(a),y=date(b);if(!x||!y)return x?-1:y?1:0;return String(b.created_at).localeCompare(String(a.created_at));};
    setContent(shell(backButton("profile")+`<section class="psychology-room-section archive-intro"><div class="psychology-room-eyebrow">MITT PSYKO · REFLEKSJONSARKIV</div><h3>Mine refleksjoner</h3><p>Finn igjen tidligere situasjoner og oppfølginger. Sammenlign det du selv skrev, uten automatisk psykologisk tolkning. Søk og valg lagres ikke og sendes ikke ut av nettleseren.</p><div class="archive-filters"><label>Søk i refleksjoner og oppfølginger<input type="search" id="archive-query" autocomplete="off" maxlength="200" placeholder="Søk etter et ord eller uttrykk"></label><label>Temagruppe<select id="archive-group"><option value="">Alle grupper</option><option value="unassigned">Ingen temagruppe</option>${groups.map(g=>`<option value="${escapeHtml(g.id)}">${escapeHtml(g.label)}</option>`).join("")}</select></label><label>Fra dato<input type="date" id="archive-from"></label><label>Til dato<input type="date" id="archive-to"></label><label>Oppfølging<select id="archive-follow"><option value="">Alle</option><option value="yes">Med oppfølging</option><option value="no">Uten oppfølging</option></select></label><label>Mitt indre kart<select id="archive-map"><option value="">Alle</option><option value="yes">I kartet</option><option value="no">Ikke i kartet</option></select></label><label>Selvvalgt fagkobling<select id="archive-theory"><option value="">Alle refleksjoner</option><option value="linked">Med fagkobling</option><option value="unlinked">Uten fagkobling</option>${linkedOptions}</select></label></div><button class="psychology-room-back" type="button" data-archive-clear>Nullstill filtre</button><p role="status" data-archive-count></p></section><section class="archive-selection"><p data-archive-selection>Velg to refleksjoner for å sammenligne.</p><button class="psychology-room-primary" type="button" data-archive-compare disabled>Sammenlign valgte</button><button class="psychology-room-back" type="button" data-archive-unselect>Fjern valg</button></section><section data-archive-comparison hidden></section><div data-archive-results class="archive-results"></div>`));
    bindBack();
    const get=id=>document.getElementById(id);
    const host=document.querySelector("[data-archive-results]"),comparison=document.querySelector("[data-archive-comparison]");
    const controls=["archive-query","archive-group","archive-from","archive-to","archive-follow","archive-map","archive-theory"].map(get);
    const updateSelection=()=>{
      document.querySelector("[data-archive-selection]").textContent=selected.size+" av 2 refleksjoner valgt";
      document.querySelector("[data-archive-compare]").disabled=selected.size!==2;
      host.querySelectorAll("[data-archive-select]").forEach(input=>{input.checked=selected.has(input.value);input.disabled=selected.size>=2&&!input.checked;});
    };
    const clearComparison=()=>{comparison.hidden=true;comparison.replaceChildren();};
    const draw=()=>{
      const [query,group,from,to,followFilter,mapFilter,theoryFilter]=controls.map(c=>c.value);
      const terms=norm(query).trim().split(/\s+/).filter(Boolean);
      const invalid=from&&to&&from>to;
      const matches=invalid?[]:entries.filter(e=>{
        const day=date(e),f=follow(e);
        if(from&&(!day||day<from)||to&&(!day||day>to))return false;
        if(group==="unassigned"?Boolean(assignments[e.id]):group&&assignments[e.id]!==group)return false;
        if(followFilter&&(followFilter==="yes")!==Boolean(f.length))return false;
        if(mapFilter&&(mapFilter==="yes")!==mapped.has(e.id))return false;
        const links=reflectionTheoryIds(e);
        if(theoryFilter&&(theoryFilter==="linked"?!links.length:theoryFilter==="unlinked"?links.length>0:!links.includes(theoryFilter)))return false;
        const haystack=norm([...fields.map(([k])=>textValue(e[k])),...f.flatMap(item=>followFields.map(([k])=>textValue(item[k]))),groupName(e),...links.map(theoryLabel)].join(" "));
        return terms.every(term=>haystack.includes(term));
      }).sort(chronological);
      document.querySelector("[data-archive-count]").textContent=invalid?"Fra-dato må være før eller lik til-dato.":matches.length+" av "+entries.length+" refleksjoner";
      host.innerHTML=matches.map(e=>`<article class="archive-item"><p class="psychology-room-note-meta">${escapeHtml(date(e)||"Ukjent dato")} · ${escapeHtml(groupName(e)||"Ingen temagruppe")} · ${follow(e).length} oppfølginger</p>${reflectionTheoryIds(e).length?`<p>${reflectionTheoryIds(e).map(id=>escapeHtml(theoryLabel(id))).join(" · ")}</p>`:""}<button type="button" class="psychology-room-list-item" data-archive-open="${escapeHtml(e.id)}"><strong>${escapeHtml(e.situation.slice(0,180))}</strong><span>Åpne hele refleksjonen →</span></button><label><input type="checkbox" data-archive-select value="${escapeHtml(e.id)}"> Velg til sammenligning</label></article>`).join("")||`<p>${invalid?"Endre datointervallet.":entries.length?"Ingen refleksjoner samsvarer med filtrene.":"Du har ingen lagrede refleksjoner ennå."}</p>`;
      host.querySelectorAll("[data-archive-open]").forEach(button=>button.addEventListener("click",()=>renderWorkbenchEntry(button.dataset.archiveOpen,"archive")));
      host.querySelectorAll("[data-archive-select]").forEach(input=>input.addEventListener("change",()=>{
        if(input.checked&&selected.size<2)selected.add(input.value);else if(!input.checked)selected.delete(input.value);
        clearComparison();updateSelection();
      }));
      updateSelection();
    };
    controls.forEach(c=>c.addEventListener(c.type==="search"?"input":"change",draw));
    document.querySelector("[data-archive-clear]").addEventListener("click",()=>{controls.forEach(c=>{c.value="";});draw();});
    document.querySelector("[data-archive-unselect]").addEventListener("click",()=>{selected.clear();clearComparison();updateSelection();});
    document.querySelector("[data-archive-compare]").addEventListener("click",()=>{
      const chosen=entries.filter(e=>selected.has(e.id)).sort(chronological).reverse();
      if(chosen.length!==2)return;
      comparison.innerHTML=`<h4 tabindex="-1" data-archive-comparison-heading>To refleksjoner over tid</h4><p>Dette er dine egne notater, ikke en analyse eller vurdering av utviklingen din. Datoen gjelder det opprinnelige notatet.</p><div class="archive-compare-grid">${chosen.map(e=>`<article><h5>${escapeHtml(date(e)||"Ukjent dato")}</h5>${fields.map(([k,label])=>`<section><h6>${label}</h6><p>${escapeHtml(textValue(e[k])||"Ikke fylt ut")}</p></section>`).join("")}<h5>Oppfølginger (${follow(e).length})</h5>${follow(e).map(f=>`<section><p class="psychology-room-note-meta">${escapeHtml(date(f)||"Ukjent dato")}</p>${followFields.map(([k,label])=>`<h6>${label}</h6><p>${escapeHtml(textValue(f[k])||"Ikke fylt ut")}</p>`).join("")}</section>`).join("")||"<p>Ingen oppfølginger.</p>"}</article>`).join("")}</div><p>Hva er likt, hva er forskjellig, og hva er fortsatt uavklart? Du bestemmer selv hva som er relevant.</p>`;
      comparison.hidden=false;comparison.querySelector("[data-archive-comparison-heading]").focus();
    });
    draw();
  }

  // Selections and optional notes use the established local string fields.
  const reflectionChoices = {
  "situation": [
    "Hva skjedde konkret?",
    [
      "En samtale eller melding",
      "En uenighet eller konflikt",
      "En oppgave eller et krav",
      "En sosial situasjon",
      "En hendelse da jeg var alene",
      "Ingen bestemt hendelse"
    ]
  ],
  "thoughts": [
    "Hva tenkte eller antok du?",
    [
      "Jeg var usikker på hva andre mente",
      "Jeg tenkte på hva som kunne gå galt",
      "Jeg vurderte meg selv kritisk",
      "Jeg prøvde å forstå situasjonen",
      "Jeg hadde ingen tydelig tanke"
    ]
  ],
  "feelings": [
    "Hvilke følelser la du merke til?",
    [
      "Glede eller interesse",
      "Uro eller frykt",
      "Tristhet eller skuffelse",
      "Sinne eller frustrasjon",
      "Ro eller lettelse",
      "Flere følelser samtidig",
      "Ingen tydelig følelse"
    ]
  ],
  "body": [
    "Hva merket du i kroppen?",
    [
      "Spenning eller rastløshet",
      "Endret pust eller puls",
      "Tretthet eller lite energi",
      "Ro eller avslapning",
      "Ingen tydelig endring"
    ]
  ],
  "actions": [
    "Hva gjorde du?",
    [
      "Jeg tok kontakt eller snakket",
      "Jeg trakk meg unna",
      "Jeg ventet eller tok en pause",
      "Jeg fortsatte med det jeg gjorde",
      "Jeg forsøkte å løse problemet"
    ]
  ],
  "next_step": [
    "Hva vil du eventuelt prøve neste gang?",
    [
      "Undersøke hva jeg faktisk vet",
      "Ta en pause før jeg reagerer",
      "Snakke med noen",
      "Prøve en liten konkret handling",
      "Jeg har ikke bestemt meg"
    ]
  ],
  "tried": [
    "Hva prøvde du, eller valgte du å ikke gjøre?",
    [
      "Jeg prøvde det jeg planla",
      "Jeg prøvde noe annet",
      "Jeg utsatte handlingen",
      "Jeg valgte å la situasjonen ligge",
      "Jeg har ikke hatt anledning"
    ]
  ],
  "outcome": [
    "Hva skjedde etterpå?",
    [
      "Situasjonen ble lettere",
      "Situasjonen ble vanskeligere",
      "Det ble ingen tydelig endring",
      "Jeg fikk ny informasjon",
      "Det er for tidlig å vite"
    ]
  ],
  "new_view": [
    "Ser du annerledes på situasjonen nå?",
    [
      "Jeg ser flere mulige forklaringer",
      "Jeg har fått mer klarhet",
      "Jeg er fortsatt usikker",
      "Jeg ser omtrent likt på situasjonen"
    ]
  ],
  "journal": [
    "Hva legger du merke til i deg selv akkurat nå?",
    [
      "Jeg føler meg rolig eller tilfreds",
      "Jeg kjenner uro eller stress",
      "Jeg er trøtt eller trenger hvile",
      "Jeg kjenner glede eller interesse",
      "Jeg kjenner tristhet eller frustrasjon",
      "Jeg har blandede følelser",
      "Jeg merker ikke noe bestemt"
    ]
  ]
};
  function renderReflectionChoice(field, labelOverride = "") {
    const [question, options] = reflectionChoices[field];
    const name = field === "journal" ? "reflection" : field;
    const choices = [...options, "Annet", "Ønsker ikke å svare"];
    return `<fieldset class="psychology-room-question"><legend>${escapeHtml(labelOverride || question)}</legend><div style="display:grid;gap:.6rem">${choices.map(choice => `<label style="display:flex;align-items:center;gap:.65rem;padding:.65rem;border:1px solid var(--psych-border, #405063);border-radius:.5rem"><input type="radio" name="${escapeHtml(name)}_choice" value="${escapeHtml(choice)}"><span>${escapeHtml(choice)}</span></label>`).join("")}</div>${renderOptionalPracticeNote(name)}</fieldset>`;
  }
  function readReflectionChoice(form, field) {
    const name = field === "journal" ? "reflection" : field;
    const choice = String(form.elements[name + "_choice"]?.value || "");
    const note = String(form.elements[name]?.value || "").trim();
    const valid = [...reflectionChoices[field][1], "Annet", "Ønsker ikke å svare"].includes(choice);
    if (!valid) return note;
    if (choice === "Ønsker ikke å svare" && !["situation", "tried", "outcome", "journal"].includes(field)) return note;
    return [choice, note].filter(Boolean).join(" – ");
  }

  function renderWorkbench() {
    setActiveSection("home", "workbench");
    const fields = ["situation", "thoughts", "feelings", "body", "actions", "next_step"];
    setContent(shell(`${backButton()}
      <section class="psychology-room-workbench">
        <h3>Tankeverkstedet</h3>
        <p data-workbench-draft-status class="psychology-room-muted" role="status">Kladden beholdes mens Psyko er åpent, men lagres ikke før du velger Lagre.</p>
        <button class="psychology-room-back" type="button" data-workbench-discard hidden>Forkast kladd</button>
        <div class="psyko-workbench-progress"><span data-workbench-step role="status">1 av 6</span><progress aria-label="Trinn i Tankeverkstedet" max="6" value="1"></progress></div>
        <form id="psychologyRoomWorkbenchForm" class="psychology-room-form">
          <p class="psychology-room-muted">Velg svar eller utdyp frivillig. Du trenger ikke skrive noe. Velg «Ønsker ikke å svare» hvis du vil avstå.</p>
          ${fields.map((field,i) => `<div data-workbench-stage="${i}" ${i?"hidden":""}>${renderReflectionChoice(field)}</div>`).join("")}
          <p class="psychology-room-privacy">Lagring skjer bare lokalt i nettleseren på denne enheten. Ingen svar sendes til Civication, brukes til diagnostikk eller gir kompetansepoeng.</p>
          <div class="psyko-workbench-navigation"><button class="psychology-room-back" type="button" data-workbench-prev disabled>Tilbake</button><button class="psychology-room-primary" type="button" data-workbench-next>Videre →</button><button class="psychology-room-primary" type="submit" hidden>Lagre og utforsk fenomener →</button></div>
        </form>
      </section>
    `));
    bindBack();
    const workbenchForm = document.getElementById("psychologyRoomWorkbenchForm");
    const discard = document.querySelector("[data-workbench-discard]");
    const draftStatus = document.querySelector("[data-workbench-draft-status]");
    const previous = workbenchDraft;
    let stage = previous?.stage || 0;
    if (previous) {
      for (const field of fields) {
        const answer = previous.answers[field];
        if (!answer) continue;
        Array.from(workbenchForm.querySelectorAll(`input[name="${field}_choice"]`)).forEach(input => { input.checked = input.value === answer.choice; });
        if (workbenchForm.elements[field]) workbenchForm.elements[field].value = answer.note;
      }
      draftStatus.textContent = "Du fortsetter en ulagret kladd. Ingen kladd er lagret permanent.";
    }
    const rememberDraft = () => {
      const answers = Object.fromEntries(fields.map(field => [field, {
        choice: String(workbenchForm.elements[field + "_choice"]?.value || ""),
        note: String(workbenchForm.elements[field]?.value || "")
      }]));
      const hasAnswers = Object.values(answers).some(answer => answer.choice || answer.note);
      workbenchDraft = hasAnswers ? { stage, answers } : null;
      discard.hidden = !hasAnswers;
    };
    const showStage = next => {
      stage = Math.max(0, Math.min(fields.length - 1, next));
      workbenchForm.querySelectorAll("[data-workbench-stage]").forEach((el,i) => { el.hidden = i !== stage; });
      document.querySelector("[data-workbench-step]").textContent = (stage + 1) + " av " + fields.length;
      document.querySelector(".psyko-workbench-progress progress").value = stage + 1;
      workbenchForm.querySelector("[data-workbench-prev]").disabled = stage === 0;
      workbenchForm.querySelector("[data-workbench-next]").hidden = stage === fields.length - 1;
      workbenchForm.querySelector("button[type=submit]").hidden = stage !== fields.length - 1;
    };
    showStage(stage);
    rememberDraft();
    workbenchForm.addEventListener("input", rememberDraft);
    workbenchForm.addEventListener("change", rememberDraft);
    discard.addEventListener("click", () => {
      if (!window.confirm("Forkaste den ulagrede kladden? Lagrede refleksjoner endres ikke.")) return;
      workbenchDraft = null;
      renderWorkbench();
    });
    workbenchForm.querySelector("[data-workbench-prev]").addEventListener("click", () => { showStage(stage-1); rememberDraft(); });
    workbenchForm.querySelector("[data-workbench-next]").addEventListener("click", () => { showStage(stage+1); rememberDraft(); });
    workbenchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (stage !== fields.length - 1) return;
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const values = Object.fromEntries(["situation", "thoughts", "feelings", "body", "actions", "next_step"]
        .map((field) => [field, readReflectionChoice(form, field)]));
      const result = saveWorkbench(values);
      if (!result.saved) {
        if (result.reason === "situation_required") showStage(0);
        rememberDraft();
        window.showToast?.(result.reason === "situation_required"
          ? "Velg først hva slags situasjon du vil reflektere over."
          : "Refleksjonen ble IKKE lagret. Kontroller ledig plass og nettleserlagring før du prøver igjen.");
        return;
      }
      workbenchDraft = null;
      window.showToast?.("Refleksjonen er lagret på denne enheten");
      renderPhenomenaList(true);
    });
  }

  function readPathProgress() {
    const raw = readJson(STORAGE_KEYS.pathProgress, {});
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  }

  // Course navigation must not announce success if private local data was not saved.
  function persistPathData(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn("[PsychologyRoom.persistPathData]", key, err);
      return false;
    }
  }

  function writePathProgress(progress) {
    if (!persistPathData(STORAGE_KEYS.pathProgress, progress && typeof progress === "object" ? progress : {})) return false;
    window.dispatchEvent(new Event("updateProfile"));
    window.dispatchEvent(new CustomEvent("hg:psychology:path-progress", { detail: { progress: readPathProgress() } }));
    return true;
  }

  function getPathProgress(pathId) {
    const progress = readPathProgress();
    const item = progress[pathId];
    if (!item || typeof item !== "object") return null;
    return {
      path_id: pathId,
      started_at: item.started_at || null,
      current_day: Number(item.current_day || 1),
      completed_days: Array.isArray(item.completed_days) ? item.completed_days.map(Number).filter(Boolean) : [],
      completed_at: item.completed_at || null,
      reward_claimed_at: item.reward_claimed_at || null,
      workbench_entry_id: typeof item.workbench_entry_id === "string" ? item.workbench_entry_id : null
    };
  }

  function savePathProgressItem(pathId, item) {
    const progress = readPathProgress();
    progress[pathId] = item;
    return writePathProgress(progress);
  }

  function readPathReflections() {
    const raw = readJson(STORAGE_KEYS.pathReflections, {});
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  }

  function writePathReflections(reflections) {
    if (!persistPathData(STORAGE_KEYS.pathReflections,
      reflections && typeof reflections === "object" && !Array.isArray(reflections) ? reflections : {})) return false;
    window.dispatchEvent(new Event("updateProfile"));
    return true;
  }

  function getDayReflection(pathId, dayNumber) {
    const reflections = readPathReflections();
    const pathReflections = reflections?.[pathId];
    const dayReflection = pathReflections && typeof pathReflections === "object" ? pathReflections[String(Number(dayNumber))] : null;
    return dayReflection && typeof dayReflection === "object" ? dayReflection : { reflection: "", updated_at: null };
  }

  function saveDayReflection(pathId, dayNumber, reflectionText) {
    if (!pathId || !Number.isFinite(Number(dayNumber))) return null;
    const reflections = readPathReflections();
    const pathReflections = reflections[pathId] && typeof reflections[pathId] === "object" && !Array.isArray(reflections[pathId]) ? reflections[pathId] : {};
    const entry = {
      reflection: String(reflectionText || "").trim(),
      updated_at: new Date().toISOString()
    };
    reflections[pathId] = { ...pathReflections, [String(Number(dayNumber))]: entry };
    return writePathReflections(reflections) ? entry : null;
  }

  function startPath(path, workbenchEntryId = null) {
    if (!path?.id) return;
    const existing = getPathProgress(path.id);
    if (existing?.started_at) {
      renderPathDetail(path);
      return;
    }

    if (!savePathProgressItem(path.id, {
      path_id: path.id,
      started_at: new Date().toISOString(),
      current_day: 1,
      completed_days: [],
      completed_at: null,
      reward_claimed_at: null,
      workbench_entry_id: getWorkbenchEntries().some((item) => item.id === workbenchEntryId) ? workbenchEntryId : null
    })) {
      window.showToast?.("Løpet kunne ikke lagres på denne enheten");
      return;
    }
    window.showToast?.(`Startet: ${path.title}`);
    renderPathDetail(path);
  }

  // Associations are a deliberate choice; neither linking nor viewing a note
  // produces an exercise completion, score or Civication event.
  function linkPathToWorkbench(pathId, entryId) {
    if (!findById(dataCache?.paths || [], pathId)) return { linked: false, reason: "unknown_path" };
    if (!getWorkbenchEntries().some((item) => item.id === entryId)) return { linked: false, reason: "not_found" };
    const progress = getPathProgress(pathId);
    if (!progress?.started_at || progress.completed_at) return { linked: false, reason: "not_active" };
    if (progress.workbench_entry_id && progress.workbench_entry_id !== entryId &&
        getWorkbenchEntries().some((item) => item.id === progress.workbench_entry_id)) {
      return { linked: false, reason: "already_linked" };
    }
    if (!savePathProgressItem(pathId, { ...progress, workbench_entry_id: entryId })) {
      return { linked: false, reason: "storage_failed" };
    }
    return { linked: true, path_id: pathId, workbench_entry_id: entryId };
  }

  function pathsForWorkbench(entryId) {
    const progress = readPathProgress();
    return (dataCache?.paths || []).filter((path) => progress[path.id]?.workbench_entry_id === entryId);
  }

  function completePathDay(path, dayNumber, reflectionText = "") {
    if (!path?.id || !Number.isFinite(Number(dayNumber))) return;

    const dayNo = Number(dayNumber);
    const existing = getPathProgress(path.id);
    if (!existing?.started_at || existing.completed_at || dayNo !== existing.current_day ||
        !Array.isArray(path.days) || !path.days.some((day) => Number(day.day) === dayNo)) {
      window.showToast?.("Denne dagen kan ikke fullføres nå");
      return;
    }
    const savedReflection = getDayReflection(path.id, dayNo).reflection || "";
    const finalReflection = String(reflectionText || savedReflection || "").trim();
    if (!finalReflection) {
      window.showToast?.("Velg et svar før du fullfører dagen");
      return;
    }

    const now = new Date().toISOString();
    if (!saveDayReflection(path.id, dayNo, finalReflection)) {
      window.showToast?.("Refleksjonen kunne ikke lagres. Dagen er ikke fullført.");
      return;
    }

    const totalDays = Array.isArray(path.days) ? path.days.length : Number(path.duration_days || 7);
    const completed = new Set(existing.completed_days || []);
    completed.add(dayNo);
    const completedDays = [...completed].sort((a, b) => a - b);
    const isCompleted = completedDays.length >= totalDays;

    const updated = {
      ...existing,
      completed_days: completedDays,
      current_day: isCompleted ? totalDays : Math.min(totalDays, dayNo + 1),
      completed_at: isCompleted ? (existing.completed_at || now) : null
    };

    if (isCompleted && !existing.reward_claimed_at) updated.reward_claimed_at = now;
    if (!savePathProgressItem(path.id, updated)) {
      window.showToast?.("Dagens fremdrift kunne ikke lagres. Prøv igjen.");
      return;
    }

    const dayEntry = {
      id: `psych_path_day_${path.id}_${dayNo}_${Date.now()}`,
      type: "path_day",
      source_id: path.id,
      title: `${path.title} – dag ${dayNo}`,
      reflection: finalReflection,
      insight_points: 0,
      path_id: path.id,
      day: dayNo,
      created_at: now
    };
    appendList(STORAGE_KEYS.sessions, dayEntry);
    appendList(STORAGE_KEYS.insights, dayEntry);

    if (isCompleted && !existing.reward_claimed_at) {
      const reward = path.completion_reward || {};
      const points = Number(reward.insight_points || 0);
      if (points > 0) {
        const profile = getProfile();
        profile.insight_points += points;
        profile.completed_sessions += 1;
        profile.last_session_at = now;
        saveProfile(profile);
      }

      const completionEntry = {
        id: `psych_path_completed_${path.id}_${Date.now()}`,
        type: "path_completion",
        source_id: path.id,
        title: path.title,
        reflection: `Fullført 7-dagersløp: ${path.title}`,
        insight_points: points,
        path_id: path.id,
        created_at: now,
        badge_hint: reward.badge_hint || null
      };
      appendList(STORAGE_KEYS.sessions, completionEntry);
      appendList(STORAGE_KEYS.insights, completionEntry);
      window.showToast?.(`Fullført løp: +${points} innsikt 🧠`);
    } else {
      window.showToast?.(`Dag ${dayNo} fullført`);
    }

    renderPathDetail(path);
  }

  function mergeScreening(oldScreening, newDimensions) {
    const merged = { ...(oldScreening || {}) };
    Object.entries(newDimensions || {}).forEach(([dim, score]) => {
      const oldScore = Number(merged[dim]);
      const newScore = Number(score);
      if (Number.isFinite(oldScore)) merged[dim] = Math.round(oldScore * 0.6 + newScore * 0.4);
      else merged[dim] = Math.round(newScore);
    });
    return merged;
  }

  // Version 2 records answers, not a clinical or cross-test score.
  function recordReflectionTest(test, form) {
    const min = Number(test.scale.min), max = Number(test.scale.max);
    const answers = {};
    const response_items = (test.questions || []).map(question => {
      const raw = Number(form.elements[question.id]?.value);
      if (!Number.isInteger(raw) || raw < min || raw > max) return null;
      answers[question.id] = raw;
      return { id: question.id, text: question.text, value: raw, label: test.scale.labels[String(raw)] };
    });
    if (!response_items.length || response_items.some(item => item === null)) return null;
    return {
      test_revision: test.revision,
      reference_period: test.reference_period,
      answers,
      response_items,
      reflection_prompts: (test.reflection_prompts || []).slice(),
      result_title: "Dine svar",
      result_text: "Dette er dine egne beskrivelser fra de siste 14 dagene, ikke en psykologisk vurdering."
    };
  }

  function reflectionFollowUp(test, result, questionId) {
    const item = (result.response_items || []).find(q => q.id === questionId);
    const question = (test.questions || []).find(q => q.id === questionId);
    if (!item || !question || item.text !== question.text ||
        !Number.isInteger(item.value) || item.value < 1 || item.value > 5 ||
        result.test_revision !== test.revision) return null;
    const band = item.value <= 2 ? "low" : item.value === 3 ? "mixed" : "high";
    const prompt = question.follow_up?.[band];
    if (typeof prompt !== "string" || !prompt.trim()) return null;
    return { id: item.id, text: item.text, label: item.label, prompt };
  }

  function renderTestAnswerFollowUps(test, result) {
    const choices = (result.response_items || []).filter(item => reflectionFollowUp(test,result,item.id));
    if (!choices.length) return "";
    return `<section class="psychology-room-section psychology-room-followup"><h4>Hva vil du undersøke nærmere?</h4><p>Velg selv et av svarene dine. Oppfølgingsspørsmålet tar utgangspunkt i svaret, ikke en vurdering av deg. Du trenger ikke velge noe.</p><div class="psychology-room-followup-choices">${choices.map(item => `<button class="psychology-room-list-item" type="button" data-followup-item="${escapeHtml(item.id)}" aria-pressed="false"><strong>${escapeHtml(item.text)}</strong><span>${escapeHtml(item.label)}</span></button>`).join("")}</div><section data-followup-panel hidden aria-live="polite"></section></section>`;
  }

  function bindReflectionFollowUps(test, result) {
    const panel = document.querySelector("[data-followup-panel]");
    if (!panel) return;
    const buttons = Array.from(document.querySelectorAll("[data-followup-item]"));
    buttons.forEach(button => button.addEventListener("click", () => {
      const selected = reflectionFollowUp(test,result,button.dataset.followupItem);
      if (!selected) return;
      buttons.forEach(other => other.setAttribute("aria-pressed", String(other === button)));
      panel.innerHTML = `<h4>Et spørsmål å tenke videre på</h4><p class="psychology-room-lead">${escapeHtml(selected.prompt)}</p><p class="psychology-room-muted">Du kan tenke gjennom dette uten å skrive noe, eller åpne Tankeverksted hvis du vil utforske en konkret situasjon. Ingen nye svar lagres her.</p><button type="button" class="psychology-room-back" data-followup-close>Lukk spørsmålet</button><button type="button" class="psychology-room-primary" data-followup-workbench>Åpne Tankeverksted →</button>`;
      panel.hidden = false;
      panel.querySelector("[data-followup-close]")?.addEventListener("click", () => {
        panel.hidden = true;
        panel.innerHTML = "";
        buttons.forEach(other => other.setAttribute("aria-pressed", "false"));
        button.focus();
      });
      panel.querySelector("[data-followup-workbench]")?.addEventListener("click", renderWorkbench);
    }));
  }

  // Compare only explicitly selected pairs within one completed reflection.
  // A small difference is not interpreted; no score or personality inference.
  function testAnswerDialogue(test, result, pairId) {
    if (!test || !result || test.revision !== result.test_revision) return null;
    const pair = (test.dialogue_pairs || []).find(p => p.id === pairId);
    if (!pair || !Array.isArray(pair.question_ids) || pair.question_ids.length !== 2 ||
        pair.question_ids[0] === pair.question_ids[1]) return null;
    const items = pair.question_ids.map(id => {
      const question = (test.questions || []).find(q => q.id === id);
      const matches = (result.response_items || []).filter(q => q.id === id);
      const answer = matches[0];
      if (!question || matches.length !== 1 || question.text !== answer.text ||
          !Number.isInteger(answer.value) || answer.value < 1 || answer.value > 5 ||
          test.scale.labels[String(answer.value)] !== answer.label) return null;
      return { id, text: answer.text, value: answer.value, label: answer.label };
    });
    if (items.some(item => !item)) return null;
    const [a,b] = items;
    const mode = a.value >= 4 && b.value <= 2 ? "first" : b.value >= 4 && a.value <= 2 ? "second" : "equal";
    const prompt = pair.prompts?.[mode];
    if (typeof prompt !== "string" || !prompt.trim()) return null;
    return { id: pair.id, title: pair.title, items, prompt };
  }

  function renderTestAnswerDialogues(test,result) {
    const pairs = (test.dialogue_pairs || []).filter(p => testAnswerDialogue(test,result,p.id));
    if (!pairs.length) return "";
    return `<details class="psychology-room-section psychology-room-dialogue"><summary>Utforsk sammenhengen mellom to svar</summary><p>To svar kan handle om forskjellige situasjoner. De trenger ikke motsi hverandre. Velg et tema du vil undersøke; ingen konklusjon trekkes automatisk.</p><div class="psychology-room-dialogue-choices">${pairs.map(p => `<button type="button" class="psychology-room-list-item" data-dialogue-pair="${escapeHtml(p.id)}" aria-pressed="false">${escapeHtml(p.title)} →</button>`).join("")}</div><section data-dialogue-panel hidden aria-live="polite"></section></details>`;
  }

  function bindTestAnswerDialogues(test,result) {
    const panel = document.querySelector("[data-dialogue-panel]");
    if (!panel) return;
    const buttons = Array.from(document.querySelectorAll("[data-dialogue-pair]"));
    buttons.forEach(button => button.addEventListener("click", () => {
      const selected = testAnswerDialogue(test,result,button.dataset.dialoguePair);
      if (!selected) return;
      buttons.forEach(other => other.setAttribute("aria-pressed",String(other === button)));
      panel.innerHTML = `<h4>${escapeHtml(selected.title)}</h4><div class="psychology-room-dialogue-answers">${selected.items.map(item => `<div><p>${escapeHtml(item.text)}</p><strong>${escapeHtml(item.label)}</strong></div>`).join("")}</div><h4>Et spørsmål til videre refleksjon</h4><p class="psychology-room-lead">${escapeHtml(selected.prompt)}</p><p class="psychology-room-muted">Tenk gjerne på en konkret situasjon. Ingen nye opplysninger lagres her.</p><button type="button" class="psychology-room-back" data-dialogue-close>Lukk sammenhengen</button><button type="button" class="psychology-room-primary" data-dialogue-workbench>Utforsk i Tankeverksted →</button>`;
      panel.hidden = false;
      panel.querySelector("[data-dialogue-close]")?.addEventListener("click", () => {
        panel.hidden = true;
        panel.innerHTML = "";
        buttons.forEach(other => other.setAttribute("aria-pressed","false"));
        button.focus();
      });
      panel.querySelector("[data-dialogue-workbench]")?.addEventListener("click",renderWorkbench);
    }));
  }

  // A new map candidate contains only text the user explicitly entered.
  function saveTestInsight(values, persist = saveWorkbench) {
    const situation = typeof values?.situation === "string" ? values.situation.trim() : "";
    const thoughts = typeof values?.thoughts === "string" ? values.thoughts.trim() : "";
    const next_step = typeof values?.next_step === "string" ? values.next_step.trim() : "";
    if (!situation || !thoughts) return { saved: false, reason: "insight_required" };
    if (situation.length > 2400 || thoughts.length > 2400 || next_step.length > 2400)
      return { saved: false, reason: "too_long" };
    return persist({situation,thoughts,next_step});
  }

  function renderTestInsightForm() {
    return `<details class="psychology-room-section psychology-room-test-insight"><summary>Bevar en egen innsikt</summary><p>Hvis refleksjonen ga deg en ny tanke, kan du skrive den med egne ord. Ingen testsvar, poeng eller automatisk analyse kopieres inn.</p><form data-test-insight-form class="psychology-room-form"><label class="psychology-room-textarea-label">Hvilken konkret situasjon eller erfaring tenker du på?<textarea name="situation" maxlength="2400" rows="2" required></textarea></label><label class="psychology-room-textarea-label">Hva legger du merke til eller forstår annerledes?<textarea name="thoughts" maxlength="2400" rows="3" required></textarea></label><label class="psychology-room-textarea-label">Hva vil du eventuelt undersøke videre?<textarea name="next_step" maxlength="2400" rows="2"></textarea></label><p class="psychology-room-privacy">Notatet lagres lokalt i Tankeverkstedet. Du velger etterpå om det skal vises i Mitt indre kart.</p><button type="submit" class="psychology-room-primary">Lagre min innsikt</button></form><div data-test-insight-status role="status" aria-live="polite"></div></details>`;
  }

  function bindTestInsightForm() {
    const form = document.querySelector("[data-test-insight-form]");
    const status = document.querySelector("[data-test-insight-status]");
    if (!form || !status) return;
    let saved = false;
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (saved) return;
      const result = saveTestInsight({situation:form.elements.situation.value,thoughts:form.elements.thoughts.value,next_step:form.elements.next_step.value});
      if (!result.saved) {
        status.textContent = result.reason === "insight_required" ? "Skriv både en situasjon og en egen innsikt." : result.reason === "too_long" ? "Notatet er for langt." : "Notatet ble ikke lagret. Teksten din er fortsatt her.";
        return;
      }
      saved = true;
      form.hidden = true;
      status.innerHTML = '<p>Innsikten er lagret på denne enheten. Den er ikke lagt i kartet automatisk.</p><button type="button" class="psychology-room-primary" data-test-insight-map>Åpne Mitt indre kart →</button><button type="button" class="psychology-room-back" data-test-insight-original>Se notatet →</button>';
      status.querySelector("[data-test-insight-map]")?.addEventListener("click",renderInnerMap);
      status.querySelector("[data-test-insight-original]")?.addEventListener("click",()=>renderWorkbenchEntry(result.entry.id));
    });
  }

  function renderReflectionAnswers(result) {
    return (result.response_items || []).map(item =>
      `<article class="psychology-room-insight"><p>${escapeHtml(item.text)}</p><strong>${escapeHtml(item.label)} (${escapeHtml(item.value)}/5)</strong></article>`
    ).join("");
  }

  function scoreTest(test, form) {
    if (Number(test.revision) >= 2) return recordReflectionTest(test, form);
    const min = Number(test?.scale?.min ?? 1);
    const max = Number(test?.scale?.max ?? 5);
    const denom = Math.max(1, max - min);
    const answers = {};
    const grouped = {};

    (test.questions || []).forEach((question) => {
      const raw = Number(form.elements[question.id]?.value);
      answers[question.id] = raw;
      const adjusted = question.reverse ? max - (raw - min) : raw;
      const normalized = Math.max(0, Math.min(100, ((adjusted - min) / denom) * 100));
      const dimension = String(question.dimension || "generell");
      grouped[dimension] = grouped[dimension] || [];
      grouped[dimension].push(normalized);
    });

    const dimensions = Object.fromEntries(
      Object.entries(grouped).map(([dimension, values]) => [dimension, Math.round(values.reduce((sum, v) => sum + v, 0) / values.length)])
    );

    const sorted = Object.entries(dimensions).sort((a, b) => b[1] - a[1]);
    const [topDimension = "", topScore = 0] = sorted[0] || [];

    const matchingRules = (test.result_rules || [])
      .filter((rule) => rule.dimension === topDimension && Number(topScore) >= Number(rule.min || 0))
      .sort((a, b) => Number(b.min || 0) - Number(a.min || 0));

    const bestRule = matchingRules[0] || null;
    const resultLanguage = String(getTextConfig().result_language || "").trim();
    const defaultText = resultLanguage === "faglig_screening"
      ? `Dette er et screeningmønster knyttet til ${topDimension || "dette området"}. Bruk resultatet som et øyeblikksbilde av hvordan du svarer akkurat nå.`
      : "Svarene dine er lagret som et screeningmønster. Bruk dette som et øyeblikksbilde av hvordan du svarer akkurat nå.";

    return {
      answers,
      dimensions,
      top_dimension: topDimension,
      top_score: Number(topScore) || 0,
      result_title: bestRule?.title || "Screeningprofil registrert",
      result_text: bestRule?.text || defaultText,
      recommended_exercise_id: bestRule?.recommended_exercise_id || null
    };
  }

  function findById(list, id) {
    return (Array.isArray(list) ? list : []).find((item) => String(item?.id || "") === String(id || "")) || null;
  }

  function titleFor(list, id) {
    const item = findById(list, id);
    return item?.title || id;
  }

  function renderTags(values) {
    const list = Array.isArray(values) ? values : [];
    if (!list.length) return "";
    return `<div class="psychology-room-tag-row">${list.map((item) => `<span class="psychology-room-tag">${escapeHtml(item)}</span>`).join("")}</div>`;
  }

  function renderRelatedActions(title, ids, source, kind) {
    const entries = (Array.isArray(ids) ? ids : [])
      .map((id) => findById(source, id)).filter(Boolean);
    if (!entries.length) return "";
    return '<section class="psychology-room-related"><h4>' + escapeHtml(title) +
      '</h4><div class="psychology-room-related-grid">' +
      entries.map((item) => '<button type="button" class="psychology-room-related-action" data-psych-related="' +
        escapeHtml(kind) + '" data-psych-related-id="' + escapeHtml(item.id) +
        '"><strong>' + escapeHtml(item.title) + '</strong><span aria-hidden="true">↗</span></button>').join("") +
      '</div></section>';
  }

  function renderLinkedList(title, ids, sourceList, className = "psychology-room-link-list") {
    const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (!list.length) return "";
    return `<section class="${escapeHtml(className)}"><h4>${escapeHtml(title)}</h4><ul>${list.map((id) => `<li>${escapeHtml(titleFor(sourceList, id))}</li>`).join("")}</ul></section>`;
  }


  // Learning cards reference canonical Fagverk chapter and emne IDs. They never
  // score mental health, modify psychology competence, or award insight points.
  function theoryChapterLink(chapterId) {
    return "https://paradispartiet.github.io/History-Go/fagverk.html?subject=psykologi&chapter=" + encodeURIComponent(chapterId);
  }

  function theoryEmneLink(emneId) {
    return "https://paradispartiet.github.io/History-Go/fagverk.html?subject=psykologi&emne=" + encodeURIComponent(emneId);
  }


  // Academic learning records are not screening, reflections or personality measurements.
  // Reuse the existing archive-compatible session list; no new personal storage key.
  function academyCompleted() {
    const valid = new Set((dataCache?.academyModules || []).map(m => m.id));
    const list = readJson(STORAGE_KEYS.sessions, []);
    return new Set(Array.isArray(list) ? list.filter(e => e?.type === "academy_lesson" && valid.has(e.source_id)).map(e => e.source_id) : []);
  }
  function completeAcademyModule(module) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sessions);
      const list = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(list) || list.some(e => !e || typeof e !== "object" || Array.isArray(e))) return false;
      if (!list.some(e => e.type === "academy_lesson" && e.source_id === module.id)) {
        list.push({id:"academy_"+module.id,type:"academy_lesson",source_id:module.id,title:module.title,
          reflection:"",insight_points:0,created_at:new Date().toISOString()});
        localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(list));
      }
      return true;
    } catch { return false; }
  }
  // Only knowledge-test achievements count. Private reflection records never do.
  function academyMastery(program, exams, completed, sessions) {
    const records = Array.isArray(sessions) ? sessions : [];
    return (program?.chapters || []).map(chapter => {
      const exam = exams.find(e => e.id === chapter.exam_id && e.chapter === chapter.chapter);
      const count = chapter.module_ids.filter(id => completed.has(id)).length;
      const signature = exam ? JSON.stringify(exam.questions.map(q => [q.prompt, q.options, q.correct, q.module_id])) : "";
      const passed = Boolean(exam?.questions?.length && records.some(e => e?.type === "academy_exam_pass" && e.source_id === exam.id && e.exam_signature === signature && e.score === exam.questions.length && e.total === exam.questions.length));
      return { chapter: chapter.chapter, title: chapter.title, count, total: chapter.module_ids.length, passed, mastered: chapter.module_ids.length > 0 && count === chapter.module_ids.length && passed };
    });
  }
  function getAcademyMastery() {
    return academyMastery(dataCache?.academyStudy, dataCache?.academyExams || [], academyCompleted(), readJson(STORAGE_KEYS.sessions, []));
  }
  function recordAcademyExamPass(exam, answers) {
    const questions = exam?.questions;
    if (!Array.isArray(questions) || !questions.length || answers.length !== questions.length || !questions.every((q,i) => Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < q.options.length && answers[i] === q.correct)) return false;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sessions);
      const list = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(list) || list.some(e => !e || typeof e !== "object" || Array.isArray(e))) return false;
      const signature = JSON.stringify(questions.map(q => [q.prompt, q.options, q.correct, q.module_id]));
      if (!list.some(e => e.type === "academy_exam_pass" && e.source_id === exam.id && e.exam_signature === signature && e.score === questions.length && e.total === questions.length)) {
        list.push({id:"academy_exam_pass_"+exam.id+"_"+Date.now(),type:"academy_exam_pass",source_id:exam.id,title:exam.research?"Bestått forskningsprøve":exam.specialization?"Bestått spesialiseringsprøve":exam.level?"Bestått faglig nivåprøve":"Bestått kapittelprøve",reflection:"",insight_points:0,score:questions.length,total:questions.length,exam_signature:signature,created_at:new Date().toISOString()});
        localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(list));
      }
      return true;
    } catch { return false; }
  }
  // Derived local record, never an accredited or identity-verified credential.
  function academyProgramCompetency(areas) {
    const rows = Array.isArray(areas) ? areas : [];
    const valid = rows.length === 6 && new Set(rows.map(a=>a.chapter)).size === 6 &&
      rows.every(a=>typeof a.chapter === "string" && a.chapter && Number.isInteger(a.total) && a.total > 0 && Number.isInteger(a.count) && a.count >= 0 && a.count <= a.total);
    const earned = valid ? rows.filter(a=>a.mastered === true && a.passed === true && a.count === a.total).length : 0;
    return {earned, required:6, modules:valid?rows.reduce((n,a)=>n+a.count,0):0, moduleTotal:valid?rows.reduce((n,a)=>n+a.total,0):0, eligible:valid&&earned===6};
  }
  function getAcademyProgramCompetency() {
    return academyProgramCompetency(getAcademyMastery());
  }
  function renderAcademyProgramCompetency(areas) {
    const state = academyProgramCompetency(areas);
    return `<section class="psychology-room-section" data-program-competency><h4>Samlet kompetansebevis</h4><p data-program-status>${state.eligible?"Alle seks fagområder mestret – internt kompetansebevis tilgjengelig.":state.earned+" av "+state.required+" kompetansemerker oppnådd"}</p><progress aria-label="Kompetansemerker oppnådd" max="${state.required}" value="${state.earned}"></progress><p>${state.modules} av ${state.moduleTotal} fagmoduler fullført. Bestå alle seks gjeldende kapittelprøver for å oppnå beviset.</p>${state.eligible?'<details data-program-certificate><summary>Vis internt kompetansebevis</summary><h5>PsykoAkademiet – faglig selvstudium</h5><p>Alle seks fagområder er registrert som mestret på denne enheten.</p><ul>'+areas.map(a=>'<li>'+escapeHtml(a.title)+' – '+a.total+' fagmoduler og bestått kapittelprøve</li>').join("")+'</ul><p>Beviset er lokalt, egenregistrert og ikke identitetsverifisert. Det er ikke en akademisk grad, autorisasjon eller klinisk kvalifikasjon.</p></details>':'<p>Fortsett med ufullførte fagmoduler eller kapittelprøver.</p>'}<p class="psychology-room-muted">Status beregnes fra gjeldende faglige krav. Private refleksjoner teller ikke, og ingen opplysninger sendes til andre tjenester.</p></section>`;
  }

  // Separate, additive internal level awards. Existing chapter exams and program badges retain their requirements.
  function academyLevelExams(program,modules){
    const levels=[["recall","Begrepsforståelse","questions"],["transfer","Anvendelse","transfer_questions"],["critical","Kritisk analyse","critical_questions"],["comparison","Teorisammenligning","comparison_questions"]];
    const byId=new Map(modules.map(m=>[m.id,m])),chapters=program?.chapters||[];
    if(new Set(chapters.map(c=>c.chapter)).size!==chapters.length||byId.size!==modules.length)return [];
    return chapters.flatMap(ch=>{
      const members=ch.module_ids.map(id=>byId.get(id));
      if(!members.length||new Set(ch.module_ids).size!==members.length||members.some(m=>!m||m.chapter!==ch.chapter))return [];
      return levels.map(([level,levelTitle,field],index)=>{
        const valid=q=>q&&typeof q.prompt==="string"&&q.prompt.trim()&&Array.isArray(q.options)&&q.options.length===3&&q.options.every(o=>typeof o==="string"&&o.trim())&&new Set(q.options).size===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3&&Array.isArray(q.feedback)&&q.feedback.length===3&&q.feedback.every(f=>typeof f==="string"&&f.trim());
        const ready=members.every(m=>Array.isArray(m[field])&&m[field].length>0&&m[field].every(valid));
        const questions=ready?members.flatMap(m=>m[field].map(q=>({...q,module_id:m.id}))):[];
        return {id:"level_exam_"+ch.chapter+"_"+level,chapter:ch.chapter,chapterTitle:ch.title,level,levelTitle,rank:index+1,questions};
      });
    });
  }
  function academyLevelStatus(exams,sessions){
    const records=Array.isArray(sessions)?sessions:[],prior=new Map();
    return exams.map(exam=>{
      const signature=JSON.stringify(exam.questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
      const available=exam.questions.length>0;
      const unlocked=available&&(exam.rank===1||prior.get(exam.chapter)===true);
      const recorded=available&&records.some(e=>e?.type==="academy_exam_pass"&&e.source_id===exam.id&&e.exam_signature===signature&&e.score===exam.questions.length&&e.total===exam.questions.length);
      const passed=unlocked&&recorded;
      prior.set(exam.chapter,passed);
      return {id:exam.id,chapter:exam.chapter,chapterTitle:exam.chapterTitle,level:exam.level,levelTitle:exam.levelTitle,rank:exam.rank,total:exam.questions.length,available,unlocked,passed,recorded};
    });
  }
  function getAcademyLevelStatus(){
    return academyLevelStatus(academyLevelExams(dataCache?.academyStudy,dataCache?.academyModules||[]),readJson(STORAGE_KEYS.sessions,[]));
  }

  // Atlas awards are derived from current sequential level passes, never separately saved.
  function academyCompetencyAtlas(rows){
    const chapters=["fagtradisjoner-teori-og-sinnet","kognisjon-folelser-og-atferd","utvikling-oppvekst-og-laring","sosialpsykologi-normalitet-og-stigma","traume-krise-resiliens-og-omsorg","psykisk-helse-institusjoner-og-behandling"];
    const levels=["recall","transfer","critical","comparison"];
    const valid=Array.isArray(rows)&&rows.length===24&&new Set(rows.map(r=>r.id)).size===24&&chapters.every(ch=>levels.every((level,i)=>rows.filter(r=>r.chapter===ch&&r.level===level&&r.rank===i+1&&r.id==="level_exam_"+ch+"_"+level).length===1));
    if(!valid)return {available:false,badges:[],areas:[],levels:[],earned:0,total:24};
    const badges=chapters.flatMap((ch,areaIndex)=>levels.map((level,i)=>{
      const r=rows.find(r=>r.chapter===ch&&r.level===level);
      const passed=r.available===true&&r.unlocked===true&&r.passed===true&&r.total>0&&levels.slice(0,i).every(prev=>rows.some(p=>p.chapter===ch&&p.level===prev&&p.available===true&&p.unlocked===true&&p.passed===true&&p.total>0));
      return {...r,areaIndex,passed};
    }));
    const areas=chapters.map((chapter,areaIndex)=>{
      const members=badges.filter(r=>r.chapter===chapter),earned=members.filter(r=>r.passed).length;
      return {id:"atlas_area_"+chapter,chapter,title:members[0].chapterTitle,areaIndex,earned,total:4,passed:earned===4};
    });
    const levelAwards=levels.map((level,i)=>{
      const members=badges.filter(r=>r.level===level),earned=members.filter(r=>r.passed).length;
      return {id:"atlas_level_"+level,level,rank:i+1,title:members[0].levelTitle,earned,total:6,passed:earned===6};
    });
    return {available:true,badges,areas,levels:levelAwards,earned:badges.filter(r=>r.passed).length,total:24};
  }
  function getAcademyCompetencyAtlas(){return academyCompetencyAtlas(getAcademyLevelStatus());}
  // Original vector insignia; six area symbols and four numbered rank rings.
  function academyAtlasInsignia(areaIndex,rank,passed){
    const palette=["#475569","#0369a1","#0f766e","#7e22ce","#b45309","#9f1239"];
    const symbols=[
      '<path d="M21 28h22M21 35h22M24 21h16M25 42h14"/>',
      '<circle cx="24" cy="26" r="4"/><circle cx="40" cy="26" r="4"/><circle cx="32" cy="40" r="4"/><path d="M28 26h8M26 30l4 6M38 30l-4 6"/>',
      '<path d="M22 42l10-21 10 21M25 35h14"/><path d="M20 45h24"/>',
      '<circle cx="23" cy="27" r="5"/><circle cx="41" cy="27" r="5"/><path d="M16 43c0-10 14-10 14 0M34 43c0-10 14-10 14 0M30 33h4"/>',
      '<path d="M32 19l14 7v10c0 9-14 15-14 15S18 45 18 36V26z"/><path d="M25 35l5 5 10-12"/>',
      '<path d="M32 20v24M20 32h24"/><circle cx="32" cy="32" r="13"/>'
    ];
    const color=passed?(palette[areaIndex]||"#334155"):"#64748b";
    const symbol=symbols[areaIndex]||'<path d="M22 32l7 7 14-14"/>';
    const rankText=Number.isInteger(rank)&&rank>=1&&rank<=4?String(rank):"✓";
    return `<svg data-atlas-insignia aria-hidden="true" width="64" height="72" viewBox="0 0 64 72" xmlns="http://www.w3.org/2000/svg"><path d="M17 45l-2 23 17-8 17 8-2-23" fill="${color}" opacity=".65"/><circle cx="32" cy="31" r="28" fill="${color}"/><circle cx="32" cy="31" r="23" fill="none" stroke="white" stroke-width="1.5" opacity=".85"/><g fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbol}</g><circle cx="49" cy="52" r="12" fill="${color}" stroke="white" stroke-width="2"/><text x="49" y="56" fill="white" text-anchor="middle" font-size="12" font-weight="bold">${rankText}</text></svg>`;
  }
  function renderAcademyCompetencyAtlas(){
    setActiveSection("academy","academy");
    const atlas=getAcademyCompetencyAtlas();
    const cert=(item,kind)=>`<article class="psychology-room-list-item" data-atlas-certificate="${escapeHtml(item.id)}" data-atlas-earned="${item.passed}">${academyAtlasInsignia(item.areaIndex??-1,item.rank,item.passed)}<strong>${escapeHtml(item.title)}</strong><span>${item.earned} av ${item.total} ${kind==="area"?"nivåer":"fagområder"} bestått</span><progress aria-label="${escapeHtml(item.title)}" max="${item.total}" value="${item.earned}"></progress>${item.passed?`<details data-atlas-proof><summary>Vis internt kompetansebevis</summary><h5>PsykoAkademiet · ${escapeHtml(item.title)}</h5><p>${kind==="area"?"Alle fire faglige nivåer i dette fagområdet er bestått.":"Dette nivået er bestått i alle seks fagområder."}</p><p>Lokalt, egenregistrert og ikke identitetsverifisert. Ikke en formell utdanning, grad eller klinisk kvalifikasjon.</p></details>`:"<span>Ikke oppnådd ennå</span>"}</article>`;
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro" data-competency-atlas><h3>Kompetanseatlas</h3><p>Samle faglige merker ved å bestå nivåprøver. Bevisene beregnes fra gjeldende prøveresultater, ikke private refleksjoner. Tidligere kapittelbevis beholdes uendret.</p>${atlas.available?`<p data-atlas-count>${atlas.earned} av 24 nivåmerker</p><progress aria-label="Nivåmerker" max="24" value="${atlas.earned}"></progress><p data-atlas-area-count>${atlas.areas.filter(a=>a.passed).length} av 6 fagområdebevis</p><p data-atlas-level-count>${atlas.levels.filter(a=>a.passed).length} av 4 overordnede nivåbevis</p>`:"<p>Kompetanseatlaset er ikke tilgjengelig før alle seks fagområder har gyldige nivåprøver.</p>"}</section>${atlas.available?atlas.areas.map(a=>`<section class="psychology-room-section"><h4>${escapeHtml(a.title)}</h4><div class="academy-grid">${atlas.badges.filter(r=>r.chapter===a.chapter).map(r=>`<button type="button" class="psychology-room-list-item academy-module" data-atlas-badge="${escapeHtml(r.id)}" data-atlas-earned="${r.passed}" ${r.unlocked?"":"disabled"}>${academyAtlasInsignia(r.areaIndex,r.rank,r.passed)}<strong>${r.rank} · ${escapeHtml(r.levelTitle)}</strong><span>${r.passed?"Oppnådd":r.unlocked?"Tilgjengelig":"Låst"}</span><span>${r.total} spørsmål${r.unlocked?" · Åpne prøve →":""}</span></button>`).join("")}</div></section>`).join("")+`<section class="psychology-room-section"><h4>Fagområdebevis</h4><div class="academy-grid">${atlas.areas.map(a=>cert(a,"area")).join("")}</div></section><section class="psychology-room-section"><h4>Overordnede nivåbevis</h4><div class="academy-grid">${atlas.levels.map(a=>cert(a,"level")).join("")}</div></section>`:""}${renderAcademyAtlasSpecializations()}`));
    bindBack();
    document.querySelectorAll("[data-atlas-specialization]").forEach(button=>button.addEventListener("click",()=>renderAcademySpecialization(button.dataset.atlasSpecialization)));
    document.querySelectorAll("[data-atlas-badge]").forEach(button=>button.addEventListener("click",()=>{
      const id=button.dataset.atlasBadge;
      const exam=findById(academyLevelExams(dataCache?.academyStudy,dataCache?.academyModules||[]),id);
      if(exam&&getAcademyLevelStatus().some(r=>r.id===id&&r.unlocked))renderAcademyExam(exam,"competency-atlas");
    }));
  }


  // The main proof is an additive curriculum achievement, not a new stored credential.
  function academyEducationJourney(atlas){
    const valid=atlas?.available===true&&atlas.badges.length===24&&atlas.areas.length===6&&atlas.levels.length===4;
    const badges=valid?atlas.badges:[],areas=valid?atlas.areas:[],levels=valid?atlas.levels:[];
    const earned=badges.filter(b=>b.passed).length;
    const areaCount=areas.filter(a=>a.passed).length,levelCount=levels.filter(l=>l.passed).length;
    const eligible=valid&&earned===24&&areaCount===6&&levelCount===4;
    const next=areas.flatMap(a=>badges.filter(b=>b.chapter===a.chapter&&!b.passed&&b.unlocked&&b.available).slice(0,1));
    return {available:valid,earned,total:24,areaCount,levelCount,eligible,next,areas,levels,questions:badges.reduce((n,b)=>n+b.total,0),passedQuestions:badges.filter(b=>b.passed).reduce((n,b)=>n+b.total,0)};
  }
  function getAcademyEducationJourney(){return academyEducationJourney(getAcademyCompetencyAtlas());}
  function renderAcademyEducationJourney(){
    setActiveSection("academy","academy");
    const state=getAcademyEducationJourney();
    const examButton=r=>`<button type="button" class="psychology-room-back" data-journey-next="${escapeHtml(r.id)}">${escapeHtml(r.chapterTitle)} · ${r.rank}. ${escapeHtml(r.levelTitle)} →</button>`;
    const progress=(title,earned,total)=>`<article class="psychology-room-list-item"><strong>${escapeHtml(title)}</strong><span>${earned} av ${total} bestått</span><progress aria-label="${escapeHtml(title)}" max="${total}" value="${earned}"></progress></article>`;
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro" data-education-journey><h3>Min faglige utdanningsreise</h3><p>Følg dine registrerte faglige resultater fra begrepsforståelse til teorisammenligning. Dette er et internt selvstudium; ingen formell utdanning, autorisasjon eller identitetsverifisert kvalifikasjon.</p>${state.available?`<p data-journey-count>${state.earned} av 24 nivåprøver bestått</p><progress aria-label="Beståtte nivåprøver" max="24" value="${state.earned}"></progress><p data-journey-questions>${state.passedQuestions} av ${state.questions} oppgaver i beståtte nivåprøver</p><p>${state.areaCount} av 6 fagområder · ${state.levelCount} av 4 overordnede nivåer</p>`:"<p>Faglige progresjonsdata er ikke tilgjengelige.</p>"}</section>${state.available?`<section class="psychology-room-section" data-journey-main><h4>Samlet akademisk hovedbevis</h4>${academyAtlasInsignia(-1,0,state.eligible)}<p data-journey-main-status>${state.eligible?"Hovedbevis oppnådd":"Hovedbevis ikke oppnådd – bestå alle 24 nivåprøvene"}</p>${state.eligible?`<details data-journey-proof><summary>Vis samlet internt hovedbevis</summary><h5>PsykoAkademiet · fullført faglig nivåprogram</h5><p>Alle 24 gjeldende nivåprøver i seks fagområder og fire læringsnivåer er bestått på denne enheten, med ${state.questions} flervalgsoppgaver totalt.</p><ul>${state.areas.map(a=>`<li>${escapeHtml(a.title)} – fire nivåer bestått</li>`).join("")}</ul><p>Lokalt, egenregistrert og ikke identitetsverifisert. Ikke en akademisk grad, offentlig godkjent utdanning eller klinisk kvalifikasjon.</p></details>`:""}<p class="psychology-room-muted">Hovedbeviset beregnes fra gjeldende prøveresultater. Tidligere kapittelbevis og fordypningsmerker beholdes uendret.</p></section><section class="psychology-room-section"><h4>Neste faglige steg</h4>${state.next.length?state.next.map(examButton).join(""):state.eligible?"<p>Alle nivåprøver er bestått. Du kan fortsatt repetere fagstoffet.</p>":"<p>Ingen nye prøver er tilgjengelige akkurat nå.</p>"}</section><section class="psychology-room-section"><h4>Fagområder</h4><div class="academy-grid">${state.areas.map(a=>progress(a.title,a.earned,a.total)).join("")}</div></section><section class="psychology-room-section"><h4>Læringsnivåer</h4><div class="academy-grid">${state.levels.map(l=>progress(l.title,l.earned,l.total)).join("")}</div></section>`:""}<button type="button" class="psychology-room-back" data-journey-atlas>Åpne kompetanseatlas →</button>`));
    bindBack();
    document.querySelector("[data-journey-atlas]")?.addEventListener("click",renderAcademyCompetencyAtlas);
    document.querySelectorAll("[data-journey-next]").forEach(button=>button.addEventListener("click",()=>{
      const id=button.dataset.journeyNext;
      const exam=findById(academyLevelExams(dataCache?.academyStudy,dataCache?.academyModules||[]),id);
      if(exam&&getAcademyLevelStatus().some(r=>r.id===id&&r.unlocked))renderAcademyExam(exam,"education-journey");
    }));
  }

  function renderAcademyLevelSummary(){
    const rows=getAcademyLevelStatus();
    if(!rows.length)return "";
    const earned=rows.filter(r=>r.passed).length;
    return `<section class="psychology-room-section" data-level-certification><h4>Faglige nivåmerker</h4><p data-level-count>${earned} av ${rows.length} nivåmerker oppnådd</p><progress aria-label="Nivåmerker oppnådd" max="${rows.length}" value="${earned}"></progress><p>Fire nivåprøver per fagområde. Bestå alle oppgaver på ett nivå for å åpne neste. Dette er interne, lokale læringsmerker, ikke en formell kvalifikasjon. Tidligere kapittelmerker påvirkes ikke.</p><button type="button" class="psychology-room-primary" data-open-level-exams>Åpne nivåprøver →</button><button type="button" class="psychology-room-back" data-open-competency-atlas>Åpne kompetanseatlas →</button><button type="button" class="psychology-room-back" data-open-education-journey>Min faglige utdanningsreise →</button></section>`;
  }
  function renderAcademyLevelExams(){
    setActiveSection("academy","academy");
    const exams=academyLevelExams(dataCache?.academyStudy,dataCache?.academyModules||[]),rows=getAcademyLevelStatus();
    const chapters=dataCache?.academyStudy?.chapters||[];
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Faglige nivåprøver</h3><p>Besvar alle spørsmål riktig for å oppnå et internt nivåmerke og åpne neste nivå i samme fagområde. Prøvene bruker oppgaver fra pensum; dette er ikke en uavhengig eksamen. Bare beståttstatus lagres lokalt. Tidligere kapittelprøver beholdes.</p></section>${chapters.map(ch=>`<section class="psychology-room-section"><h4>${escapeHtml(ch.title)}</h4><div class="academy-grid">${rows.filter(r=>r.chapter===ch.chapter).map(r=>`<button type="button" class="psychology-room-list-item academy-module" data-level-exam="${escapeHtml(r.id)}" ${r.unlocked?"":"disabled"}><strong>${r.rank} · ${escapeHtml(r.levelTitle)}</strong><span>${r.total} spørsmål · ${r.passed?"Bestått":r.unlocked?"Klar":r.available?"Låst – bestå forrige nivå":"Ikke tilgjengelig"}</span><span>${r.passed?"Repeter prøve →":r.unlocked?"Start prøve →":""}</span></button>`).join("")}</div></section>`).join("")}`));
    bindBack();
    document.querySelectorAll("[data-level-exam]").forEach(button=>button.addEventListener("click",()=>{
      const exam=findById(exams,button.dataset.levelExam);
      if(exam&&getAcademyLevelStatus().some(r=>r.id===exam.id&&r.unlocked))renderAcademyExam(exam,"level-exams");
    }));
  }

  // Voluntary practice successes live only in memory until the page reloads.
  const academyPracticeSuccess=new Set();
  function academyCompetencyProfile(modules,areas,advanced,spaced,success){
    const fields=[["recall","Begrepsforståelse","questions"],["transfer","Anvendelse","transfer_questions"],["critical","Kritisk analyse","critical_questions"],["comparison","Teorisammenligning","comparison_questions"]];
    const levels=fields.map(([mode,title,field])=>{
      let available=0,practiced=0;
      for(const m of modules){
        const qs=Array.isArray(m[field])?m[field]:[];
        available+=qs.length;
        qs.forEach((q,i)=>{if(success.has(JSON.stringify([mode,m.id,i,q.prompt,q.options,q.correct])))practiced++;});
      }
      return {mode,title,available,practiced};
    });
    const byArea=areas.map(a=>{
      const ids=new Set(modules.filter(m=>m.chapter===a.chapter).map(m=>m.id));
      const reviews=spaced.filter(p=>ids.has(p.id));
      return {chapter:a.chapter,title:a.title,modules:a.count,moduleTotal:a.total,passed:a.passed,mastered:a.mastered,reviewStages:reviews.reduce((n,p)=>n+p.stage,0),reviewTotal:reviews.reduce((n,p)=>n+p.total,0)};
    });
    return {areas:byArea,levels,advanced:{earned:advanced.filter(a=>a.mastered).length,total:advanced.length},review:{done:spaced.reduce((n,p)=>n+p.stage,0),total:spaced.reduce((n,p)=>n+p.total,0)}};
  }
  function getAcademyCompetencyProfile(){
    return academyCompetencyProfile(dataCache?.academyModules||[],getAcademyMastery(),getAcademyAdvancedMastery(),getAcademySpacedReview(),academyPracticeSuccess);
  }
  function academyTopicProfile(modules,theories,phenomena,completed,spaced,success){
    const theoryIndex=new Map(theories.map(t=>[t.id,t])),phenomenonIndex=new Map(phenomena.map(p=>[p.id,p])),reviewIndex=new Map(spaced.map(r=>[r.id,r]));
    return modules.map(m=>{
      const theory=theoryIndex.get(m.theory),phenomenon=phenomenonIndex.get(m.phenomenon),review=reviewIndex.get(m.id);
      const levels=[["recall","questions"],["transfer","transfer_questions"],["critical","critical_questions"],["comparison","comparison_questions"]].map(([mode,field])=>{
        const qs=Array.isArray(m[field])?m[field]:[];
        return {mode,available:qs.length,practiced:qs.filter((q,i)=>success.has(JSON.stringify([mode,m.id,i,q.prompt,q.options,q.correct]))).length};
      });
      return {id:m.id,chapter:m.chapter,title:m.title,theory:theory?{id:theory.id,title:theory.title}:null,phenomenon:phenomenon?{id:phenomenon.id,title:phenomenon.title}:null,completed:completed.has(m.id),levels,reviewStage:review?.stage??0,reviewTotal:review?.total??0};
    });
  }
  function getAcademyTopicProfile(){
    return academyTopicProfile(dataCache?.academyModules||[],dataCache?.theories||[],dataCache?.phenomena||[],academyCompleted(),getAcademySpacedReview(),academyPracticeSuccess);
  }
  function renderAcademyTopicProfile(){
    const topics=getAcademyTopicProfile(),chapters=dataCache?.academyStudy?.chapters||[];
    return `<section class="psychology-room-section" data-topic-profile><h4>Min faglige emneprofil</h4><p>Fagmoduler og tilhørende teorier fra akademiets pensum. Bare registrerte fagresultater vises; dette er ikke en vurdering av personlighet eller helse.</p><p data-topic-count>${topics.filter(t=>t.completed).length} av ${topics.length} fagmoduler fullført</p><label>Vis faglig progresjon<select data-topic-filter><option value="all">Alle emner</option><option value="completed">Fullførte moduler</option><option value="remaining">Ikke fullførte moduler</option></select></label><p data-topic-visible role="status">${topics.length} av ${topics.length} emner</p>${chapters.map(c=>`<details data-topic-chapter="${escapeHtml(c.chapter)}"><summary>${escapeHtml(c.title)} · ${topics.filter(t=>t.chapter===c.chapter&&t.completed).length}/${topics.filter(t=>t.chapter===c.chapter).length} moduler</summary><div class="academy-grid">${topics.filter(t=>t.chapter===c.chapter).map(t=>`<article class="psychology-room-list-item" data-topic-id="${escapeHtml(t.id)}" data-topic-completed="${t.completed}"><strong>${escapeHtml(t.title)}</strong><span>${t.completed?"Modul fullført":"Modul ikke fullført"}</span>${t.theory?`<span>Teori eller fagperspektiv: ${escapeHtml(t.theory.title)}</span><button type="button" class="psychology-room-back" data-topic-theory="${escapeHtml(t.theory.id)}">Les teori →</button>`:""}${t.phenomenon?`<span>Tilknyttet fenomen: ${escapeHtml(t.phenomenon.title)}</span>`:""}<span>Fri øving i denne økten: ${t.levels.reduce((n,l)=>n+l.practiced,0)}/${t.levels.reduce((n,l)=>n+l.available,0)} oppgaver</span><span>Repetisjon: ${t.reviewTotal?t.reviewStage+"/"+t.reviewTotal+" trinn":"Ikke planlagt"}</span><button type="button" class="psychology-room-back" data-topic-open="${escapeHtml(t.id)}">Åpne fagmodul →</button></article>`).join("")}</div></details>`).join("")}<p class="psychology-room-muted">Frivillig øving nullstilles ved ny innlasting. Private refleksjoner og personlige egenskaper brukes ikke.</p></section>`;
  }
  function renderAcademyCompetencyProfile(){
    const p=getAcademyCompetencyProfile();
    return `<section class="psychology-room-section" data-competency-profile><h4>Min faglige kompetanseprofil</h4><p>Lokalt registrert studieprogresjon, ikke formell kvalifikasjon. Frivillig øving og beståtte fagkrav vises hver for seg.</p><h5>Øvingsnivåer i denne økten</h5><p>Antall forskjellige oppgaver besvart riktig i fri øving. Nullstilles ved ny innlasting; sier ikke hvor mye du kan.</p><div class="academy-grid">${p.levels.map(l=>`<article class="psychology-room-list-item" data-profile-level="${l.mode}"><strong>${escapeHtml(l.title)}</strong><span data-profile-level-count>${l.practiced} av ${l.available} oppgaver</span><progress aria-label="${escapeHtml(l.title)}: riktig besvarte øvingsoppgaver" max="${l.available||1}" value="${l.practiced}"></progress></article>`).join("")}</div><h5>Registrerte fagresultater</h5><p data-profile-advanced>${p.advanced.earned} av ${p.advanced.total} fordypningsmerker</p><p data-profile-review>${p.review.done} av ${p.review.total} repetisjonstrinn for fullførte moduler</p><details data-profile-areas><summary>Vis progresjon i de seks fagområdene</summary><div class="academy-grid">${p.areas.map(a=>`<article class="psychology-room-list-item" data-profile-area="${escapeHtml(a.chapter)}"><strong>${escapeHtml(a.title)}</strong><span>${a.modules} av ${a.moduleTotal} moduler · ${a.passed?"Prøve bestått":"Prøve ikke bestått"}</span><span>${a.mastered?"Kompetansemerke oppnådd":"Under arbeid"}</span><span>${a.reviewStages} av ${a.reviewTotal} repetisjonstrinn</span></article>`).join("")}</div></details><p class="psychology-room-muted">Øvingssvar og fritekst lagres ikke. Øvingsaktiviteten endrer ikke kravene til kompetansemerker.</p></section>`;
  }
  function renderAcademyMasterySummary() {
    const areas = getAcademyMastery();
    if (!areas.length) return "";
    return `<section class="psychology-room-section" data-academy-mastery><h4>Faglig kompetanse</h4><p data-mastery-count>${areas.filter(a=>a.mastered).length} av ${areas.length} fagområder mestret</p><p>Et internt kompetansemerke krever alle fagmoduler fullført og alle svar riktige på gjeldende kapittelprøve. Dette er egenvurdert faglig progresjon, ikke akkreditert utdanning, klinisk kvalifikasjon eller identitetsverifisert sertifikat.</p><div class="academy-grid">${areas.map(a=>`<article class="psychology-room-list-item" data-mastery-area="${escapeHtml(a.chapter)}"><strong>${escapeHtml(a.title)}</strong><span>${a.count} av ${a.total} moduler · ${a.passed?"Prøve bestått":"Prøve ikke bestått"}</span><span>${a.mastered?"Kompetansemerke oppnådd":"Under arbeid"}</span></article>`).join("")}</div></section>`;
  }

  // Current page lifetime only: missed topics are not saved, exported or transmitted.
  const academyReviewTopics = new Map();
  function academyLearningPlan(program, modules, exams, completed, mastery, reviewTopics) {
    const validModules=new Map(modules.map(m=>[m.id,m]));
    const validExams=new Map(exams.map(e=>[e.id,e]));
    const actions=[],seen=new Set();
    function add(kind,id,title,reason){
      const key=kind+":"+id;
      if(!seen.has(key)){seen.add(key);actions.push({kind,id,title,reason});}
    }
    for(const [examId,ids] of reviewTopics){
      const exam=validExams.get(examId);
      if(!exam)continue;
      for(const id of ids){
        const m=validModules.get(id);
        if(m&&exam.questions.some(q=>q.module_id===id))add("review",id,m.title,"Repetisjon etter siste kapittelprøve i denne økten.");
      }
    }
    for(const c of program?.chapters||[]){
      const area=mastery.find(a=>a.chapter===c.chapter);
      const exam=validExams.get(c.exam_id);
      if(area&&area.total>0&&area.count===area.total&&!area.passed&&exam&&exam.chapter===c.chapter)
        add("exam",exam.id,c.title,"Alle fagmoduler er fullført. Kapittelprøven gjenstår.");
    }
    for(const c of program?.chapters||[]){
      const m=c.module_ids.map(id=>validModules.get(id)).find(m=>m&&!completed.has(m.id));
      if(m&&!seen.has("review:"+m.id))add("module",m.id,m.title,"Neste ikke fullførte fagmodul i studieprogrammet.");
    }
    return actions.slice(0,4);
  }
  function getAcademyLearningPlan(){
    return academyLearningPlan(dataCache?.academyStudy,dataCache?.academyModules||[],dataCache?.academyExams||[],academyCompleted(),getAcademyMastery(),academyReviewTopics);
  }
  // Suggested intervals, not a claim of measured long-term retention.
  function academySpacedReview(modules,sessions,now){
    const rows=Array.isArray(sessions)?sessions:[];
    const intervals=[1,3,7,14,30],day=86400000;
    const current=Number(now);
    if(!Number.isFinite(current))return [];
    return modules.flatMap(m=>{
      const questions=academySpacedQuestions(m);
      if(questions.length!==intervals.length)return [];
      const dates=rows.filter(e=>e?.type==="academy_lesson"&&e.source_id===m.id).map(e=>Date.parse(e.created_at)).filter(t=>Number.isFinite(t)&&t<=current);
      if(!dates.length)return [];
      const legacySignature=academyReviewSignature(questions[0]);
      let previous=Math.min(...dates),stage=0;
      for(let i=0;i<intervals.length;i++){
        const eligible=rows.filter(e=>e?.type==="academy_spaced_review"&&e.source_id===m.id&&(e.review_signature===academyReviewSignature(questions[i])||e.review_signature===legacySignature)&&e.stage===i+1).map(e=>Date.parse(e.created_at)).filter(t=>Number.isFinite(t)&&t>=previous+intervals[i]*day&&t<=current);
        if(!eligible.length)break;
        previous=Math.min(...eligible);stage++;
      }
      const dueAt=stage<intervals.length?previous+intervals[stage]*day:null;
      return [{id:m.id,title:m.title,stage,total:intervals.length,dueAt,due:dueAt!==null&&current>=dueAt,signature:stage<intervals.length?academyReviewSignature(questions[stage]):null,question:questions[stage]||null}];
    }).sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.id.localeCompare(b.id));
  }
  function academyReviewSignature(q){
    return JSON.stringify([q.id,q.prompt,q.options,q.correct]);
  }
  function academySpacedQuestions(m){
    const p=m.practice?.stages?.[0];
    const recall=i=>m.questions?.[i]?{...m.questions[i],id:m.id+"_recall_"+(i+1)}:null;
    const caseQuestion=p?{id:m.id+"_review_case_01",prompt:p.evidence+" "+p.prompt,options:p.options?.map(o=>o.label),correct:p.best,feedback:p.options?.map(o=>o.feedback)}:null;
    const pool=[m.transfer_questions?.[0],recall(0),m.critical_questions?.[0],recall(1),caseQuestion];
    return pool.every(q=>q?.id&&q.prompt&&Array.isArray(q.options)&&q.options.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length&&q.feedback?.length===3)&&new Set(pool.map(q=>q.prompt)).size===5?pool:[];
  }
  function getAcademySpacedReview(){
    return academySpacedReview(dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),Date.now());
  }
  function recordAcademySpacedReview(module,answer){
    if(!module||!Number.isInteger(answer))return false;
    try{
      const raw=localStorage.getItem(STORAGE_KEYS.sessions);
      const rows=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(rows)||rows.some(e=>!e||typeof e!=="object"||Array.isArray(e)))return false;
      const now=Date.now(),state=academySpacedReview([module],rows,now)[0];
      if(!state?.due||answer!==state.question?.correct)return false;
      rows.push({id:"academy_spaced_review_"+module.id+"_"+(state.stage+1)+"_"+now,type:"academy_spaced_review",source_id:module.id,title:"Gjennomført faglig repetisjon",reflection:"",insight_points:0,stage:state.stage+1,review_signature:state.signature,created_at:new Date(now).toISOString()});
      localStorage.setItem(STORAGE_KEYS.sessions,JSON.stringify(rows));return true;
    }catch{return false;}
  }
  function renderAcademySpacedReview(){
    const plan=getAcademySpacedReview(),due=plan.filter(p=>p.due),upcoming=plan.filter(p=>p.dueAt!==null&&!p.due),finished=plan.filter(p=>p.stage===p.total);
    const stages=plan.reduce((n,p)=>n+p.stage,0),total=plan.reduce((n,p)=>n+p.total,0);
    const date=p=>escapeHtml(new Date(p.dueAt).toLocaleDateString("nb-NO"));
    const reviewButton=p=>`<button type="button" class="psychology-room-back" data-spaced-module="${escapeHtml(p.id)}">Repeter ${escapeHtml(p.title)} · trinn ${p.stage+1}/${p.total} →</button>`;
    return `<section class="psychology-room-section" data-spaced-review><h4>Repetisjon over tid</h4><p>Frivillig øving etter 1, 3, 7, 14 og 30 døgn fra forrige fullføring eller repetisjon. Intervallene er forslag, ikke en garanti for varig læring.</p><p data-spaced-count>${due.length} fagmoduler klare for repetisjon</p><p data-spaced-progress>${stages} av ${total} repetisjonstrinn gjennomført for fullførte fagmoduler</p><progress aria-label="Gjennomførte repetisjonstrinn" max="${total||1}" value="${stages}"></progress>${due.slice(0,4).map(reviewButton).join("")}${due.length>4?`<details data-spaced-more><summary>Vis alle ${due.length-4} øvrige repetisjoner</summary>${due.slice(4).map(reviewButton).join("")}</details>`:""}${upcoming.length?`<details data-spaced-upcoming><summary>${upcoming.length} kommende fagmoduler · neste anbefalte repetisjon ${date(upcoming[0])}</summary><ul>${upcoming.map(p=>`<li data-spaced-upcoming-id="${escapeHtml(p.id)}"><strong>${escapeHtml(p.title)}</strong> · trinn ${p.stage+1}/${p.total} · ${date(p)}</li>`).join("")}</ul></details>`:""}<p>${finished.length} av ${plan.length} fullførte fagmoduler har gjennomført repetisjonsrekken.</p>${finished.length?`<details data-spaced-finished><summary>Vis fullførte repetisjonsrekker</summary><ul>${finished.map(p=>`<li>${escapeHtml(p.title)} · ${p.total}/${p.total}</li>`).join("")}</ul></details>`:""}${!plan.length?"<p>Fullfør en fagmodul for å få din første repetisjonsdato.</p>":""}<p class="psychology-room-muted">Bare bestått repetisjonstrinn og tidspunkt lagres lokalt. Ingen svar eller utdypinger lagres. Kompetansemerkene påvirkes ikke.</p></section>`;
  }
  function renderAcademyLearningPlan(){
    const plan=getAcademyLearningPlan();
    const modules=dataCache?.academyModules||[];
    return `<section class="psychology-room-section" data-academy-learning-plan><h4>Din neste læringsaktivitet</h4><p>Forslag basert på faglig progresjon og eventuelle temaer fra siste kapittelprøve i denne økten. Ufullført betyr ikke manglende kunnskap. Private refleksjoner brukes ikke.</p>${plan.length?`<div class="academy-grid">${plan.map(p=>`<div class="psychology-room-section"><button type="button" class="psychology-room-list-item academy-module" data-learning-kind="${p.kind}" data-learning-id="${escapeHtml(p.id)}"><strong>${escapeHtml(p.title)}</strong><span>${escapeHtml(p.reason)}</span><span>${p.kind==="exam"?"Ta kapittelprøven":p.kind==="review"?"Repeter fagstoff":"Åpne fagmodul"} →</span></button>${p.kind==="review"&&findById(modules,p.id)?.transfer_questions?.length?`<button type="button" class="psychology-room-back" data-learning-application="${escapeHtml(p.id)}">Øv med ny anvendelsesoppgave →</button>`:""}</div>`).join("")}</div>`:"<p>Ingen utestående aktiviteter i det ordinære studieprogrammet. Velg frivillig repetisjon eller fordypning.</p>"}<p class="psychology-room-muted">Repetisjonstips fra prøvesvar lagres ikke og forsvinner når siden lastes på nytt.</p></section>`;
  }
  function renderAcademy() {
    setActiveSection("academy", "academy");
    const modules = dataCache?.academyModules || [];
    if (dataCache?.errors?.academy) {
      setContent(shell(backButton() + '<h3>PsykoAkademiet</h3>' + catalogFailure("academy", "Ingen fagmoduler funnet.")));
      bindBack();
      return;
    }
    const completed = academyCompleted();
    const chapters=dataCache?.theoryChapters||[];
    const ordered=(dataCache?.academyStudy?.chapters||[]).flatMap(c=>c.module_ids).map(id=>findById(modules,id)).filter(Boolean);
    const next=(ordered.length?ordered:modules).find(m=>!completed.has(m.id));
    const studySummary=academyProgressSummary(dataCache?.academyStudy,modules,completed,readJson(STORAGE_KEYS.sessions,[]));
    const upcomingChapter=chapters.find(ch=>ch.id===next?.chapter);
    setContent(shell(backButton()+`<div class="psyko-academy-hub"><section class="psychology-room-section academy-intro">
      <div class="psychology-room-eyebrow">PSYKOAKADEMIET · GRUNN- OG FORDYPNINGSMODULER</div>
      <h3>Psykologi som fag</h3><p>Selvstudium gjennom fagstoff, fiktive eksempler og kunnskapskontroll. Dette er ikke en formell utdanning eller klinisk vurdering.</p>
      <div class="psyko-study-summary" aria-label="Min studieprogresjon"><div><strong data-study-percent>${studySummary.percent} %</strong><span>Fagmoduler fullført</span></div><div><strong data-study-remaining>${studySummary.remaining}</strong><span>Moduler igjen</span></div><div><strong data-study-areas>${studySummary.completedChapters} / ${studySummary.chapterCount}</strong><span>Fagområder med alle moduler fullført</span></div></div>
      <label>Fullførte fagmoduler: ${completed.size} av ${modules.length}<progress max="${modules.length || 1}" value="${completed.size}"></progress></label>
      ${next&&upcomingChapter?`<p data-study-upcoming>Aktuelt fagområde: ${escapeHtml(upcomingChapter.title)}</p>`:""}
      ${next?`<button type="button" class="psychology-room-primary" data-academy-continue="${escapeHtml(next.id)}">Fortsett: ${escapeHtml(next.title)} →</button>`:""}
      <p class="psychology-room-muted psyko-academy-privacy">Fullførte moduler og beståtte kapittelprøver lagres lokalt, ikke individuelle svar. Beståtte fordypningsstudier lagres på samme måte. Læringshistorikken inngår i komplett kryptert arkiv.</p></section>
      ${studySummary.recent.length?`<section class="psyko-study-history"><h4>Sist registrerte fagmoduler</h4><div>${studySummary.recent.map(m=>`<button type="button" class="psychology-room-back" data-study-review="${escapeHtml(m.id)}"><span aria-hidden="true">✓</span><strong>${escapeHtml(m.title)}</strong><span>Repeter →</span></button>`).join("")}</div></section>`:""}
      ${renderAcademyLearningPlan()}${renderAcademySpacedReview()}${renderAcademyCompetencyProfile()}${renderAcademyLevelSummary()}${renderAcademyTopicProfile()}${renderAcademyMasterySummary()}${renderAcademyProgramCompetency(getAcademyMastery())}<h4 class="psyko-academy-area-heading">Velg fagområde</h4>
      <section class="psyko-academy-chapters" aria-label="Fagområder">${chapters.map((ch,i)=>{const list=modules.filter(m=>m.chapter===ch.id),done=list.filter(m=>completed.has(m.id)).length;return `<button type="button" data-academy-chapter="${escapeHtml(ch.id)}" aria-pressed="false"><span class="psyko-chapter-number">${i+1}</span><strong>${escapeHtml(ch.title)}</strong><small>${done} / ${list.length}</small><progress aria-label="Fullførte moduler" max="${list.length||1}" value="${done}"></progress></button>`;}).join("")}</section>
      <div class="academy-entry-actions" aria-label="Velg læringsaktivitet">
      ${dataCache?.academyStudy?`<button type="button" class="psychology-room-primary" data-open-study="1"><span class="psyko-activity-mark" aria-hidden="true">${workspaceMark("academy")}</span><span>Start eller fortsett studieprogrammet →</span></button>`:""}
      <button type="button" class="psychology-room-back" data-open-research-academy>Psykologisk forskningsakademi →</button>
      ${dataCache?.academyAdvanced?.length?`<button type="button" class="psychology-room-back" data-open-specializations>Faglige spesialiseringsløp →</button>`:""}
      ${dataCache?.academyAdvanced?.length?`<button type="button" class="psychology-room-back" data-open-advanced="1"><span class="psyko-activity-mark" aria-hidden="true">${workspaceMark("theories")}</span><span>Videregående fordypningsstudier →</span></button>`:""}
      ${modules.length?`<button type="button" class="psychology-room-back" data-open-tutor="1"><span class="psyko-activity-mark" aria-hidden="true">${workspaceMark("knowledge")}</span><span>PsykoAI · faglig læringsassistent →</span></button>`:""}
      <button type="button" class="psychology-room-back" data-open-lab="1"><span class="psyko-activity-mark" aria-hidden="true">${workspaceMark("lab")}</span><span>Psykologilaboratoriet →</span></button>
      ${dataCache?.academyExams?.length?`<button type="button" class="psychology-room-back" data-open-exams="1"><span class="psyko-activity-mark" aria-hidden="true">${workspaceMark("tests")}</span><span>Kapittelprøver →</span></button>`:""}
      </div>
      <section class="academy-directory" aria-label="Finn en fagmodul"><h4>Finn en fagmodul</h4><div class="research-filters"><label>Fagområde<select id="academy-chapter-filter"><option value="">Alle seks fagområder</option>${(dataCache?.theoryChapters||[]).map(ch=>`<option value="${escapeHtml(ch.id)}">${escapeHtml(ch.title)}</option>`).join("")}</select></label><label>Progresjon<select id="academy-status-filter"><option value="">Alle moduler</option><option value="remaining">Ikke fullført</option><option value="completed">Fullført</option></select></label></div><p data-academy-filter-count role="status"></p>
      <section class="academy-grid psyko-academy-module-list" aria-label="Fagmoduler">${modules.map((m,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-academy-module="${escapeHtml(m.id)}"><span>${m.level==="advanced"?"FORDYPNING":"GRUNNMODUL"} ${String(i+1).padStart(2,"0")} · ${completed.has(m.id)?"Fullført":"Ikke fullført"}</span><strong>${escapeHtml(m.title)}</strong><span>${escapeHtml(m.goal)}</span><span>Åpne modul →</span></button>`).join("") || '<p>Fagmodulene kunne ikke lastes. Prøv igjen senere.</p>'}</section><p data-academy-empty hidden>Ingen moduler samsvarer med filteret.</p></section></div>`));
    bindBack();
    document.querySelectorAll("[data-topic-open]").forEach(button=>button.addEventListener("click",()=>{
      const m=findById(modules,button.dataset.topicOpen);if(m)renderAcademyModule(m,"academy");
    }));
    document.querySelectorAll("[data-topic-theory]").forEach(button=>button.addEventListener("click",()=>{
      const theory=findById(dataCache?.theories||[],button.dataset.topicTheory);if(theory)renderTheoryDetail(theory,"academy");
    }));
    document.querySelector("[data-topic-filter]")?.addEventListener("change",event=>{
      const mode=event.target.value;
      let visible=0,total=0;
      document.querySelectorAll("[data-topic-chapter]").forEach(section=>{
        let count=0;
        section.querySelectorAll("[data-topic-id]").forEach(row=>{
          total++;
          const show=mode==="all"||(mode==="completed"?row.dataset.topicCompleted==="true":row.dataset.topicCompleted==="false");
          row.hidden=!show;if(show){visible++;count++;}
        });
        section.hidden=count===0;
      });
      document.querySelector("[data-topic-visible]").textContent=visible+" av "+total+" emner";
    });
    document.querySelectorAll("[data-learning-kind]").forEach(button=>button.addEventListener("click",()=>{
      const id=button.dataset.learningId;
      if(button.dataset.learningKind==="exam"){
        const exam=findById(dataCache?.academyExams||[],id);
        if(exam)renderAcademyExam(exam);
      }else{
        const module=findById(modules,id);
        if(module)renderAcademyModule(module);
      }
    }));
    document.querySelectorAll("[data-spaced-module]").forEach(button=>button.addEventListener("click",()=>{
      const m=findById(modules,button.dataset.spacedModule);
      if(m&&getAcademySpacedReview().some(p=>p.id===m.id&&p.due))renderAcademyTutor(m.id,"transfer",true);
    }));
    document.querySelectorAll("[data-learning-application]").forEach(button=>button.addEventListener("click",()=>{
      const m=findById(modules,button.dataset.learningApplication);
      if(m?.transfer_questions?.length)renderAcademyTutor(m.id,"transfer");
    }));
    document.querySelector("[data-academy-continue]")?.addEventListener("click",()=>{if(next)renderAcademyModule(next);});
    document.querySelectorAll("[data-study-review]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.studyReview);if(m)renderAcademyModule(m,"academy");}));
    document.querySelector("[data-open-lab]")?.addEventListener("click", renderLaboratory);
    document.querySelector("[data-open-level-exams]")?.addEventListener("click",renderAcademyLevelExams);
    document.querySelector("[data-open-competency-atlas]")?.addEventListener("click",renderAcademyCompetencyAtlas);
    document.querySelector("[data-open-education-journey]")?.addEventListener("click",renderAcademyEducationJourney);
    document.querySelector("[data-open-exams]")?.addEventListener("click",renderAcademyExams);
    document.querySelector("[data-open-study]")?.addEventListener("click",renderAcademyStudy);
    document.querySelector("[data-open-advanced]")?.addEventListener("click",renderAcademyAdvanced);
    document.querySelector("[data-open-specializations]")?.addEventListener("click",renderAcademySpecializations);
    document.querySelector("[data-open-research-academy]")?.addEventListener("click",renderAcademyResearch);
    document.querySelector("[data-open-tutor]")?.addEventListener("click",()=>renderAcademyTutor());
    const chapterFilter=document.getElementById("academy-chapter-filter"),statusFilter=document.getElementById("academy-status-filter");
    const updateDirectory=()=>{
      let visible=0;
      document.querySelectorAll("[data-academy-chapter]").forEach(button=>button.setAttribute("aria-pressed",String(chapterFilter.value===button.dataset.academyChapter)));
      document.querySelectorAll("[data-academy-module]").forEach(button=>{
        const m=findById(modules,button.dataset.academyModule),done=m&&completed.has(m.id);
        const matches=m&&(!chapterFilter.value||m.chapter===chapterFilter.value)&&(!statusFilter.value||(statusFilter.value==="completed"?done:!done));
        button.hidden=!matches;if(matches)visible++;
      });
      document.querySelector("[data-academy-filter-count]").textContent=visible+" av "+modules.length+" fagmoduler";
      document.querySelector("[data-academy-empty]").hidden=visible>0||modules.length===0;
    };
    document.querySelectorAll("[data-academy-chapter]").forEach(button=>button.addEventListener("click",()=>{chapterFilter.value=chapterFilter.value===button.dataset.academyChapter?"":button.dataset.academyChapter;updateDirectory();}));
    chapterFilter.addEventListener("change",updateDirectory);statusFilter.addEventListener("change",updateDirectory);updateDirectory();
    document.querySelectorAll("[data-academy-module]").forEach(button=>button.addEventListener("click",()=>{
      const module=modules.find(m=>m.id===button.dataset.academyModule);
      if(module) renderAcademyModule(module);
    }));
  }

  function academyProgressSummary(program,modules,completed,sessions){
    const route=academyStudyRoute(program,modules,completed);
    const valid=new Set(modules.map(m=>m.id));
    const done=Array.from(completed).filter(id=>valid.has(id)).length;
    const recent=[],seen=new Set();
    for(const entry of (Array.isArray(sessions)?sessions:[]).slice().reverse()){
      if(entry?.type!=="academy_lesson"||!valid.has(entry.source_id)||!completed.has(entry.source_id)||seen.has(entry.source_id))continue;
      seen.add(entry.source_id);
      recent.push(findById(modules,entry.source_id));
      if(recent.length===3)break;
    }
    return {percent:modules.length?Math.round(100*done/modules.length):0,remaining:modules.length-done,
      completedChapters:route.chapters.filter(ch=>ch.entries.length>0&&ch.done===ch.entries.length).length,
      chapterCount:route.chapters.length,recent};
  }

  function academyStudyRoute(program, modules, completed) {
    const seen = new Set();
    const chapters = (program?.chapters || []).map(chapter => {
      const entries = (chapter.module_ids || []).map(id => findById(modules, id)).filter(m => {
        if (!m || seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      });
      return {chapter, entries, done: entries.filter(m => completed.has(m.id)).length};
    });
    const ordered = chapters.flatMap(c => c.entries);
    return {chapters, ordered, done: ordered.filter(m => completed.has(m.id)).length,
      next: ordered.find(m => !completed.has(m.id)) || null};
  }

  function renderAcademyStudy(){
    const program=dataCache?.academyStudy;
    if(!program){renderAcademy();return;}
    setActiveSection("academy", "academy");
    const modules=dataCache?.academyModules||[],exams=dataCache?.academyExams||[],completed=academyCompleted();
    const route=academyStudyRoute(program,modules,completed);
    const {ordered,done,next}=route;
    const chapters=route.chapters.map(item=>item.chapter);
    const nextChapter=route.chapters.find(item=>item.entries.some(m=>m.id===next?.id));
    const routeMap=`<nav class="psyko-study-route" aria-label="Studieprogrammets fagområder">${route.chapters.map(({chapter,entries,done},i)=>`<button type="button" data-study-jump="${escapeHtml(chapter.chapter)}" ${nextChapter?.chapter===chapter?'aria-current="step"':""}><span class="psyko-study-number">${i+1}</span><span><strong>${escapeHtml(chapter.title)}</strong><small>${done} av ${entries.length} fullført</small><progress aria-label="Moduler fullført" max="${entries.length||1}" value="${done}"></progress></span></button>`).join("")}</nav>`;
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><div class="psychology-room-eyebrow">PSYKOAKADEMIET · STUDIEPROGRAM</div><h3>${escapeHtml(program.title)}</h3><p>En anbefalt rekkefølge gjennom seks fagområder. Les undervisningsteksten, sammenlign teoriene, gjennomfør kasusverkstedet og svar på modulens kunnskapskontroll. Ta kapittelprøven etterpå.</p><p>Selvstudium, ikke en formell utdanning. Undervisningsinnholdet er ikke uavhengig fagvurdert.</p><label data-study-progress>Fullførte moduler: ${done} av ${ordered.length}<progress max="${ordered.length||1}" value="${done}"></progress></label>${next?`<button type="button" class="psychology-room-primary" data-study-next="${escapeHtml(next.id)}">Fortsett: ${escapeHtml(next.title)} →</button>`:"<p>Alle fagmodulene er registrert som fullført. Bruk kapittelprøvene og repetisjonsoppgavene videre.</p>"}<p>Du kan åpne alle fagmoduler i valgfri rekkefølge. Fullførte moduler og beståtte kapittelprøver lagres lokalt. Kasusvalg og individuelle prøvesvar lagres ikke.</p></section>
      ${routeMap}${chapters.map(c=>{const item=route.chapters.find(item=>item.chapter===c),ms=item.entries,count=item.done,e=findById(exams,c.exam_id);return `<section class="psychology-room-section" data-study-chapter="${escapeHtml(c.chapter)}"><h4>${c.order}. ${escapeHtml(c.title)}</h4><p>${escapeHtml(c.introduction)}</p><p data-study-chapter-progress>${count} av ${ms.length} moduler fullført</p><progress max="${ms.length||1}" value="${count}"></progress><details><summary>Læringsmål og modulrekkefølge</summary><ul>${c.outcomes.map(o=>`<li>${escapeHtml(o)}</li>`).join("")}</ul><div class="academy-grid">${ms.map((m,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-study-module="${escapeHtml(m.id)}"><span>${i+1}. ${completed.has(m.id)?"Fullført":"Ikke fullført"}</span><strong>${escapeHtml(m.title)}</strong></button>`).join("")}</div><h5>Avsluttende refleksjon</h5>${c.reflection_choice?`<form class="psychology-room-form" data-chapter-choice="${escapeHtml(c.chapter)}"><fieldset class="psychology-room-question"><legend>${escapeHtml(c.reflection_choice.prompt)}</legend>${c.reflection_choice.options.map((o,i)=>`<label><input type="radio" name="chapter_answer" value="${i}" required> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset><details><summary>Utdyp frivillig (lagres ikke)</summary><p>${escapeHtml(c.reflection)}</p><label class="psychology-room-textarea-label">Din utdyping<textarea rows="3" maxlength="2400" placeholder="Du trenger ikke skrive noe"></textarea></label></details><button type="submit" class="psychology-room-primary">Sjekk svar</button><p data-chapter-feedback role="status"></p></form>`:`<p>${escapeHtml(c.reflection)}</p>`}${e?`<button type="button" class="psychology-room-back" data-study-exam="${escapeHtml(e.id)}">Ta kapittelprøven →</button>`:""}</details></section>`;}).join("")}`));
    bindBack();
    document.querySelectorAll("[data-chapter-choice]").forEach(form=>form.addEventListener("submit",event=>{
      event.preventDefault();
      const task=chapters.find(c=>c.chapter===form.dataset.chapterChoice)?.reflection_choice;
      const selected=form.querySelector('input[name="chapter_answer"]:checked');
      if(!task||!selected||!task.options[Number(selected.value)])return;
      const correct=Number(selected.value)===task.correct;
      form.querySelector("[data-chapter-feedback]").textContent=(correct?"Riktig. ":"Repeter. Best begrunnede svar: "+task.options[task.correct]+". ")+task.feedback;
    }));
    const openModule=id=>{const m=findById(modules,id);if(m)renderAcademyModule(m,"study");};
    document.querySelector("[data-study-next]")?.addEventListener("click",e=>openModule(e.currentTarget.dataset.studyNext));
    const chapterSections=Array.from(document.querySelectorAll("[data-study-chapter]"));
    document.querySelectorAll("[data-study-jump]").forEach(button=>button.addEventListener("click",()=>{
      const section=chapterSections.find(el=>el.dataset.studyChapter===button.dataset.studyJump);
      if(!section)return;
      chapterSections.forEach(el=>{const details=el.querySelector("details");if(details)details.open=el===section;});
      section.querySelector("summary")?.focus({preventScroll:true});
      section.scrollIntoView({block:"start"});
    }));
    document.querySelectorAll("[data-study-module]").forEach(button=>button.addEventListener("click",()=>openModule(button.dataset.studyModule)));
    document.querySelectorAll("[data-study-exam]").forEach(button=>button.addEventListener("click",()=>{const exam=findById(exams,button.dataset.studyExam);if(exam)renderAcademyExam(exam,"study");}));
  }

  // Advanced badges use only authored knowledge checks and linked module completions.
  function advancedStudySignature(project) {
    return JSON.stringify([project.scenario,project.module_ids,project.tasks.map(t=>[t.choice_prompt||t.prompt,t.options,t.correct])]);
  }
  function academyAdvancedMastery(projects, completed, sessions) {
    const records=Array.isArray(sessions)?sessions:[];
    return projects.map(p=>{
      const ids=Array.isArray(p.module_ids)?p.module_ids:[];
      const tasks=Array.isArray(p.tasks)?p.tasks:[];
      const valid=ids.length>0&&new Set(ids).size===ids.length&&tasks.length>0&&tasks.every(t=>Array.isArray(t.options)&&Number.isInteger(t.correct)&&t.correct>=0&&t.correct<t.options.length);
      const count=ids.filter(id=>completed.has(id)).length;
      const passed=valid&&records.some(e=>e?.type==="academy_advanced_pass"&&e.source_id===p.id&&e.study_signature===advancedStudySignature(p)&&e.score===tasks.length&&e.total===tasks.length);
      return {id:p.id,title:p.title,count,total:ids.length,passed,mastered:passed&&count===ids.length};
    });
  }
  function getAcademyAdvancedMastery() {
    return academyAdvancedMastery(dataCache?.academyAdvanced||[],academyCompleted(),readJson(STORAGE_KEYS.sessions,[]));
  }
  function recordAdvancedStudyPass(project,answers) {
    const tasks=project?.tasks;
    if(!Array.isArray(tasks)||!tasks.length||!Array.isArray(project.module_ids)||!project.module_ids.length||answers.length!==tasks.length||!tasks.every((t,i)=>Number.isInteger(answers[i])&&answers[i]>=0&&answers[i]<t.options.length&&answers[i]===t.correct))return false;
    try{
      const raw=localStorage.getItem(STORAGE_KEYS.sessions);
      const rows=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(rows)||rows.some(e=>!e||typeof e!=="object"||Array.isArray(e)))return false;
      const signature=advancedStudySignature(project);
      if(!rows.some(e=>e.type==="academy_advanced_pass"&&e.source_id===project.id&&e.study_signature===signature&&e.score===tasks.length&&e.total===tasks.length)){
        rows.push({id:"academy_advanced_pass_"+project.id+"_"+Date.now(),type:"academy_advanced_pass",source_id:project.id,title:"Bestått fordypningsstudium",reflection:"",insight_points:0,score:tasks.length,total:tasks.length,study_signature:signature,created_at:new Date().toISOString()});
        localStorage.setItem(STORAGE_KEYS.sessions,JSON.stringify(rows));
      }
      return true;
    }catch{return false;}
  }

  // Curated paths reference canonical curriculum; no duplicated lessons or personal storage.

  // Research curriculum uses fictional exercises, not participant data.
  function academyResearchCurriculum(){
    return [
  {
    "id": "design",
    "title": "Forskningsdesign og hypotesedannelse",
    "rank": 1,
    "modules": [
      "metode",
      "fordypning_trekk",
      "fordypning_attribusjon"
    ],
    "lesson": [
      "En forskbar problemstilling avgrenser populasjon, fenomen og sammenheng. En hypotese er en presis, etterprøvbar forventning. Operasjonalisering knytter teoretiske begreper til observerbare indikatorer; reliabilitet gjelder målingens konsistens, mens validitet gjelder begrunnelsen for tolkningen.",
      "En observasjon kan være forenlig med flere teorier. Angi konkurrerende forklaringer før datainnsamlingen. Et design må passe spørsmålet: observasjonsstudier kan belyse mønstre, mens tilfeldig tildeling til kontrollerte betingelser kan styrke årsaksslutninger. Tilfeldig utvalg og tilfeldig tildeling har forskjellige formål.",
      "Definer primært utfall, inklusjonskriterier og analyse før datainnsamling når det er mulig. Merk utforskende analyser som utforskende. Fiktive øvelser her er ikke forskning på virkelige deltakere."
    ],
    "exercise": {
      "scenario": "En oppdiktet lesestudie sammenligner to grupper. Gruppe A får fem minutter øving og gruppe B får ti. Hypotesen gjelder øvingsmetode, ikke øvingstid.",
      "choices": [
        "Behold opplegget og tilskriv alle forskjeller metoden.",
        "Fordel deltakerne tilfeldig, gi begge grupper samme øvingstid og varier bare metoden.",
        "Gi gruppe B enda mer øving."
      ],
      "outcomes": [
        "Metode og tid er sammenblandet. En eventuell forskjell kan ikke isoleres til metoden.",
        "Opplegget gir bedre grunnlag for å isolere metodeeffekten. Det garanterer ikke at en effekt oppstår.",
        "Ytterligere forskjell i øvingstid forsterker sammenblandingen."
      ]
    },
    "exam": {
      "id": "research_final_design",
      "research": "design",
      "title": "Forskningsdesign og hypotesedannelse",
      "questions": [
        {
          "id": "research_design_1",
          "module_id": "metode",
          "prompt": "En forsker vil undersøke om planlagt repetisjon påvirker senere hukommelse. Hvilken hypotese er mest etterprøvbar?",
          "options": [
            "Deltakere med planlagt repetisjon vil i gjennomsnitt huske flere av de samme ordene etter én uke enn deltakere med like lang samlet øving uten planen.",
            "Repetisjon har en positiv betydning for alle mennesker i alle sammenhenger.",
            "Hukommelse er et viktig og interessant fenomen."
          ],
          "correct": 0,
          "feedback": [
            "En avgrenset hypotese angir sammenligning, utfall og tidsrom.",
            "En universell påstand uten definerte mål er dårlig avgrenset.",
            "Interesse for et fenomen er ikke en testbar prediksjon."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_design_2",
          "module_id": "fordypning_trekk",
          "prompt": "Et prosjekt vil måle en relativt stabil sosial tendens. Hva er en begrunnet operasjonalisering?",
          "options": [
            "Bruke én samtales varighet som fullstendig trekkmål.",
            "Bruke et begrunnet trekkmål sammen med gjentatte observasjoner i flere relevante situasjoner.",
            "Velge en personlighetsetikett ut fra forskerens førsteinntrykk."
          ],
          "correct": 1,
          "feedback": [
            "Én situasjon kan påvirkes av kontekst.",
            "Flere relevante indikatorer kan belyse en tendens og dens målebegrensninger.",
            "Et førsteinntrykk er ikke et systematisk validert mål."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_design_3",
          "module_id": "fordypning_attribusjon",
          "prompt": "En forsker vil vite om situasjonsinformasjon endrer årsaksforklaringer. Hvilket primært utfall passer best?",
          "options": [
            "Forskerens vurdering av hva som egentlig forårsaket hendelsen.",
            "Antall ord i instruksjonen.",
            "Deltakernes registrerte tilskrivning av årsaker til den samme hendelsen."
          ],
          "correct": 2,
          "feedback": [
            "Faktisk årsak er ikke identisk med tilskrevet årsak.",
            "Instruksjonslengde måler ikke deltakernes forklaring.",
            "Utfallet må svare på hypotesen om deltakernes attribusjoner."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_design_4",
          "module_id": "metode",
          "prompt": "En undersøkelse trekker tilfeldig 300 personer fra en definert liste, men lar dem selv velge tiltak. Hva er det viktig å skille?",
          "options": [
            "Tilfeldig utvalg kan støtte representativitet for listen; selvvalg av tiltak kan skape systematiske gruppeforskjeller.",
            "Tilfeldig utvalg betyr automatisk tilfeldig tildeling av tiltak.",
            "Selvvalg av tiltak gjør alle årsaksslutninger like sterke som i et kontrollert forsøk."
          ],
          "correct": 0,
          "feedback": [
            "Utvalg og tildeling løser ulike metodiske problemer.",
            "De to randomiseringsprosessene er forskjellige.",
            "Selvseleksjon kan sammenblande tiltak og deltakerkjennetegn."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_design_5",
          "module_id": "metode",
          "prompt": "En analyse finner et uventet mønster etter at mange ulike utfall er undersøkt. Hvordan bør det rapporteres?",
          "options": [
            "Som en forhåndsdefinert primærhypotese selv om den ble formulert etterpå.",
            "Som et utforskende funn med tydelig beskrivelse av analysene og forslag til en uavhengig bekreftende undersøkelse.",
            "Bare rapportere mønsteret uten å opplyse om de andre analysene."
          ],
          "correct": 1,
          "feedback": [
            "Hypotesens faktiske tidspunkt må ikke omskrives.",
            "Åpenhet om utforskning skiller hypotesegenerering fra bekreftelse.",
            "Selektiv rapportering kan gi et skjevt evidensgrunnlag."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  },
  {
    "id": "experiment",
    "title": "Eksperimentell psykologi",
    "rank": 2,
    "modules": [
      "kognisjon",
      "fordypning_arbeidsminne",
      "fordypning_persepsjon",
      "laring"
    ],
    "lesson": [
      "Eksperimenter varierer en eller flere uavhengige variabler og registrerer definerte utfall. En kontrollbetingelse, standardiserte instrukser og tilfeldig tildeling kan redusere alternative forklaringer. En manipulasjonskontroll undersøker om den planlagte forskjellen faktisk ble etablert.",
      "I faktorielle design kombineres nivåer av flere faktorer. En hovedvirkning gjelder gjennomsnittlig forskjell over den andre faktoren; en interaksjon gjelder om virkningen av én faktor avhenger av den andre. Forskjeller i observerte tall er ikke i seg selv statistisk evidens.",
      "Ved gjentatte målinger kan rekkefølge, tretthet og øving påvirke resultatet. Motbalansering og passende pauser kan redusere slike problemer. Replikasjon, tydelig rapportering og avgrensning av generaliserbarhet styrker kunnskapsgrunnlaget."
    ],
    "exercise": {
      "scenario": "Et fiktivt 2 × 2-forsøk måler antall riktige (av 20): enkel oppgave uten belastning 18, enkel med belastning 16, krevende uten belastning 15, krevende med belastning 9.",
      "choices": [
        "Belastningen har like stor observert virkning på begge oppgavetyper.",
        "Belastningen reduserer treff med 2 på enkel og 6 på krevende oppgave; dette er et illustrativt samspill på 4 poeng.",
        "Tallene alene viser statistisk signifikans."
      ],
      "outcomes": [
        "Forskjellene er 2 og 6, ikke like.",
        "Riktig beskrivelse av de fiktive cellegjennomsnittene. Utvalgsstørrelse og variasjon trengs for inferens.",
        "Signifikans kan ikke avgjøres fra fire gjennomsnitt alene."
      ]
    },
    "exam": {
      "id": "research_final_experiment",
      "research": "experiment",
      "title": "Eksperimentell psykologi",
      "questions": [
        {
          "id": "research_experiment_1",
          "module_id": "kognisjon",
          "prompt": "Et ankerforsøk lar gruppene bruke ulike kalkulatorer i tillegg til ulike starttall. Hvilket design isolerer ankervariabelen bedre?",
          "options": [
            "Beholde ulike kalkulatorer og bare øke antallet deltakere.",
            "La hver deltaker velge både starttall og utstyr.",
            "Gi gruppene samme utstyr og instruksjon, varier starttallet ved tilfeldig tildeling."
          ],
          "correct": 2,
          "feedback": [
            "Et større utvalg fjerner ikke en systematisk designforskjell.",
            "Selvvalg kan introdusere ytterligere gruppeforskjeller.",
            "Standardisering reduserer sammenblanding av anker og utstyr."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_experiment_2",
          "module_id": "fordypning_arbeidsminne",
          "prompt": "Alle deltakere utfører først en oppgave uten belastning og deretter med belastning. Hvordan kan rekkefølgeeffekter undersøkes?",
          "options": [
            "Motbalansere rekkefølgen mellom deltakerne og registrere resultater i begge betingelser.",
            "Alltid øke belastningen i siste forsøk for å fremheve forskjellen.",
            "Bare beholde målingen i siste betingelse."
          ],
          "correct": 0,
          "feedback": [
            "Motbalansering kan redusere systematisk sammenblanding med øving eller tretthet.",
            "En fast rekkefølge gir fortsatt alternative forklaringer.",
            "Én betingelse er ikke nok til å undersøke forskjellen."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_experiment_3",
          "module_id": "fordypning_persepsjon",
          "prompt": "Et forventningssignal skal påvirke tolkningen av et bilde. Hvorfor kan en manipulasjonskontroll være relevant?",
          "options": [
            "Den kan erstatte registreringen av bildetolkning.",
            "Den kan undersøke om signalet faktisk endret forventningen slik forsøket forutsatte.",
            "Den beviser i seg selv hvilken persepsjonsteori som er korrekt."
          ],
          "correct": 1,
          "feedback": [
            "Det primære utfallet må fortsatt måles.",
            "Kontrollen undersøker om manipulasjonen virker som planlagt, ikke hele teorien.",
            "En etablert forventningsforskjell avgjør ikke alene mekanismen."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_experiment_4",
          "module_id": "laring",
          "prompt": "I et fiktivt forsøk gir øving A fire poeng høyere forsinket resultat enn B ved lav belastning, men bare ett poeng ved høy belastning. Hva beskriver tallene?",
          "options": [
            "Identiske observerte øvingseffekter i begge betingelser.",
            "Et sikkert bevis på statistisk signifikans.",
            "En observert forskjell i øvingseffekt mellom belastningsnivåene, som kan undersøkes som en interaksjon."
          ],
          "correct": 2,
          "feedback": [
            "Fire og ett poeng er ikke samme forskjell.",
            "Inferens krever blant annet informasjon om variasjon og utvalg.",
            "Interaksjonen gjelder forskjell mellom forskjeller."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_experiment_5",
          "module_id": "fordypning_persepsjon",
          "prompt": "Et kontrollert visuelt forsøk finner en effekt hos et avgrenset studentutvalg. Hvordan bør en påstand om generalisering håndteres?",
          "options": [
            "Avgrense slutningen til undersøkte oppgaver og utvalg, og undersøke replikasjon i relevante andre grupper og situasjoner.",
            "Anta at alle perseptuelle prosesser hos alle mennesker påvirkes identisk.",
            "Forkaste forsøket fordi deltakerne ikke representerer hele befolkningen."
          ],
          "correct": 0,
          "feedback": [
            "Intern kontroll og generaliserbarhet er ulike egenskaper ved evidens.",
            "En avgrenset studie etablerer ikke universell virkning.",
            "Avgrensede utvalg kan likevel gi informativ evidens."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  },
  {
    "id": "quantitative",
    "title": "Kvantitativ metode og statistikk",
    "rank": 3,
    "modules": [
      "metode",
      "kognisjon",
      "laring",
      "fordypning_trekk"
    ],
    "lesson": [
      "Kvantitative data beskriver målbare egenskaper ved observasjoner. Gjennomsnitt og median belyser ulike sider av sentraltendens; spredning viser hvor forskjellige observasjonene er. Et gruppesnitt alene beskriver ikke alle deltakerne. Undersøk skala, fordeling, manglende data og ekstreme observasjoner før du velger sammendrag.",
      "En effektstørrelse uttrykker størrelsen på en forskjell eller sammenheng. Et konfidensintervall uttrykker statistisk usikkerhet under modellens forutsetninger; et 95 prosent konfidensintervall er konstruert med en prosedyre som ved gjentatte forsøk dekker den sanne parameteren i 95 prosent av tilfellene under forutsetningene. En p-verdi er sannsynligheten, gitt nullhypotesen og modellforutsetningene, for et testresultat minst like ekstremt som det observerte. Den er ikke sannsynligheten for at nullhypotesen er sann.",
      "Korrelasjon kan skyldes flere mekanismer, inkludert felles årsaker og seleksjon. Statistisk signifikans er heller ikke det samme som praktisk betydning. Rapporter effekt, usikkerhet, design og analysevalg sammen. Flere tester øker risikoen for minst ett falskt positivt funn dersom man ikke tar hensyn til testfamilien. Skille mellom bekreftende og utforskende analyser."
    ],
    "exercise": {
      "scenario": "I en fiktiv studie er gjennomsnittet på en 20-poengs prøve 12 i kontrollgruppen og 15 i tiltaksgruppen. Det beregnede 95 prosent konfidensintervallet for differansen er −1 til 7 poeng. Anta at modellforutsetningene er oppfylt.",
      "choices": [
        "Tiltaket har sikkert ingen effekt fordi intervallet inkluderer null.",
        "Den estimerte differansen er 3 poeng, men intervallet viser betydelig usikkerhet og omfatter null.",
        "Det er 95 prosent sannsynlighet for at den faste sanne differansen ligger i akkurat dette intervallet."
      ],
      "outcomes": [
        "Intervallet utelukker ikke en relevant effekt; manglende statistisk sikkerhet er ikke bevis på fravær.",
        "Riktig. Resultatet må tolkes sammen med design, usikkerhet og praktisk betydning.",
        "Denne frekventistiske intervalltolkningen er feil; 95 prosent viser til prosedyren ved gjentatte forsøk."
      ]
    },
    "exam": {
      "id": "research_final_quantitative",
      "research": "quantitative",
      "title": "Kvantitativ metode og statistikk",
      "questions": [
        {
          "id": "research_quantitative_1",
          "module_id": "metode",
          "prompt": "Fem fiktive responstider er 200, 210, 220, 230 og 900 millisekunder. Hva er medianen?",
          "options": [
            "352 millisekunder.",
            "220 millisekunder.",
            "900 millisekunder."
          ],
          "correct": 1,
          "feedback": [
            "352 er gjennomsnittet, ikke medianen.",
            "Medianen er den midterste sorterte observasjonen.",
            "900 er den største observasjonen."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_quantitative_2",
          "module_id": "laring",
          "prompt": "En fiktiv studie estimerer en forskjell på 2 poeng med et 95 prosent konfidensintervall fra −2 til 6. Hva er en forsvarlig konklusjon?",
          "options": [
            "Tiltaket er bevist virkningsløst.",
            "Den sanne effekten er med sikkerhet 2 poeng.",
            "Estimert effekt er 2 poeng; dataene gir under modellforutsetningene betydelig usikkerhet, også om retningen."
          ],
          "correct": 2,
          "feedback": [
            "Usikker evidens er ikke bevis for ingen effekt.",
            "Punktestimatet er usikkert.",
            "Intervallet inkluderer både negative og positive differanser."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_quantitative_3",
          "module_id": "metode",
          "prompt": "En test av en forhåndsdefinert nullhypotese gir p = 0,03. Hva uttrykker denne verdien under testens forutsetninger?",
          "options": [
            "Sannsynligheten under nullhypotesen for et testresultat minst like ekstremt som det observerte.",
            "Tre prosent sannsynlighet for at nullhypotesen er sann.",
            "Nittisju prosent sannsynlighet for at forsøket vil replikere."
          ],
          "correct": 0,
          "feedback": [
            "P-verdien er betinget av nullhypotesen og modellen.",
            "P-verdien gir ikke sannsynligheten for hypotesen.",
            "Replikasjonssannsynlighet avhenger av flere forhold."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_quantitative_4",
          "module_id": "kognisjon",
          "prompt": "Et datasett viser positiv korrelasjon mellom øvingstid og testscore. Hvilken opplysning er spesielt relevant før en årsakspåstand fremmes?",
          "options": [
            "Om korrelasjonen er skrevet med to eller tre desimaler.",
            "Om tidligere ferdigheter, motivasjon eller andre forhold påvirker både øvingstid og testscore.",
            "Om begge variablene har fått samme navn i datasettet."
          ],
          "correct": 1,
          "feedback": [
            "Flere desimaler løser ikke årsaksproblemet.",
            "Felles årsaker kan forklare en sammenheng uten at den ene variabelen forårsaker den andre.",
            "Variabelnavn endrer ikke evidensgrunnlaget."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_quantitative_5",
          "module_id": "fordypning_trekk",
          "prompt": "En svært stor studie finner en statistisk signifikant, men svært liten forskjell i gjennomsnittlig trekkskår. Hva bør forskeren rapportere?",
          "options": [
            "Bare at p-verdien er under terskelen.",
            "At forskjellen nødvendigvis er viktig for hvert individ.",
            "Effektstørrelse, usikkerhet, målekvalitet og betydning for den aktuelle anvendelsen."
          ],
          "correct": 2,
          "feedback": [
            "En terskel alene beskriver ikke forskjellens størrelse.",
            "En gruppeforskjell avgjør ikke enkeltpersoners egenskaper.",
            "Statistisk signifikans og praktisk betydning er forskjellige spørsmål."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  },
  {
    "id": "qualitative",
    "title": "Kvalitativ metode",
    "rank": 4,
    "modules": [
      "metode",
      "fordypning_humanisme",
      "fordypning_identitet",
      "fordypning_medvirkning"
    ],
    "lesson": [
      "Kvalitativ forskning undersøker erfaringer, mening, praksiser og kontekst gjennom eksempelvis intervju, observasjon og dokumentanalyse. Utvalget begrunnes ut fra forskningsspørsmålet og den relevante variasjonen i erfaringer. Et strategisk utvalg har ikke automatisk statistisk representativitet.",
      "I tematisk analyse kan forskeren arbeide med nærlesning, koding, utvikling og revisjon av temaer. Koder er analytiske merkelapper; temaer organiserer meningsmønstre i materialet. Ulike metodetradisjoner har ulike kriterier for kvalitet. Refleksivitet innebærer å synliggjøre hvordan forskerens posisjon og fortolkning påvirker kunnskapsproduksjonen.",
      "Et transparent analyseforløp gjør det mulig å forstå hvordan konklusjonene er utviklet. Undersøk også materiale som utfordrer en foreløpig fortolkning. Sitater kan illustrere temaer, men antall sitater er ikke uten videre et prevalensmål. Bruk informert samtykke, dataminimering og beskyttelse av konfidensialitet; øvelsene her inneholder bare oppdiktet materiale."
    ],
    "exercise": {
      "scenario": "Tre oppdiktede intervjusitater fra et kurs: A: «Jeg fikk velge oppgave, men skjønte ikke instruksjonen.» B: «Læreren forklarte godt, men alle måtte følge samme plan.» C: «Jeg kunne velge og fikk god forklaring.»",
      "choices": [
        "Kode alle tre som tilfredse fordi kurset tilbød valg.",
        "Kode valgmulighet og forståelig informasjon separat, og undersøke hvordan dimensjonene kombineres.",
        "Konkludere med at nøyaktig to tredeler av alle kursdeltakere opplever dårlig medvirkning."
      ],
      "outcomes": [
        "En slik kode skjuler relevante forskjeller mellom utsagnene.",
        "Riktig. De to dimensjonene kan skilles analytisk, og variasjon mellom utsagnene kan undersøkes.",
        "Tre konstruerte utsagn gir ikke et representativt prevalensestimat."
      ]
    },
    "exam": {
      "id": "research_final_qualitative",
      "research": "qualitative",
      "title": "Kvalitativ metode",
      "questions": [
        {
          "id": "research_qualitative_1",
          "module_id": "fordypning_humanisme",
          "prompt": "En studie spør hvordan voksne opplever mening i en ny arbeidssituasjon. Hva er en hensiktsmessig intervjustrategi?",
          "options": [
            "Åpne spørsmål om konkrete erfaringer og oppfølgingsspørsmål som gir rom for deltakernes egne beskrivelser.",
            "Stille bare ledende spørsmål som bekrefter forskerens teori om mening.",
            "Registrere utelukkende hvor mange timer hver deltaker arbeider."
          ],
          "correct": 0,
          "feedback": [
            "Åpne spørsmål kan gi tilgang til deltakernes egne meningsfortolkninger.",
            "Ledende spørsmål kan begrense materialets variasjon.",
            "Arbeidstid alene beskriver ikke opplevd mening."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_qualitative_2",
          "module_id": "fordypning_identitet",
          "prompt": "I et intervju sier en deltaker at hun har valgt studium, men fortsatt undersøker ulike yrkesmuligheter. Hvilken kodebruk er mest presis?",
          "options": [
            "Kode hele utsagnet som fravær av identitet.",
            "Skille utsagn om forpliktelse til studium fra utsagn om videre utforskning.",
            "Bruke en fast personlighetsetikett som erstatning for sitatets innhold."
          ],
          "correct": 1,
          "feedback": [
            "Utsagnet dokumenterer ikke fravær av identitet.",
            "Separate koder bevarer ulike sider ved erfaringen.",
            "En etikett kan skjule mening og kontekst."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_qualitative_3",
          "module_id": "metode",
          "prompt": "En kvalitativ forsker merker at egne erfaringer påvirker hvilke intervjuspørsmål som følges opp. Hva er et godt refleksivt grep?",
          "options": [
            "Påstå at forskeren er uten perspektiv fordi intervjuene er skrevet ut.",
            "Utelate alle intervjusvar som ikke samsvarer med forskerens forventninger.",
            "Dokumentere egen posisjon, valg og antakelser, og undersøke alternative fortolkninger i materialet."
          ],
          "correct": 2,
          "feedback": [
            "Transkripsjon fjerner ikke forskerens perspektiv.",
            "Selektiv utelatelse kan svekke analysens troverdighet.",
            "Refleksivitet synliggjør forskerens bidrag til analyseprosessen."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_qualitative_4",
          "module_id": "fordypning_medvirkning",
          "prompt": "Et foreløpig tema i en studie er at god informasjon gir opplevd innflytelse. Ett intervju beskriver tydelig informasjon, men ingen reell valgmulighet. Hva bør forskeren gjøre?",
          "options": [
            "Undersøke hvordan dette utsagnet utfordrer temaet og eventuelt skille informasjon fra innflytelse.",
            "Fjerne utsagnet fordi det passer dårlig med det foreløpige temaet.",
            "Konkludere med at de øvrige intervjuene er falske."
          ],
          "correct": 0,
          "feedback": [
            "Avvikende materiale kan skjerpe eller endre en analytisk fortolkning.",
            "Å utelate moteksempler kan gi en for ensidig analyse.",
            "Ulike erfaringer trenger ikke innebære at noen utsagn er falske."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_qualitative_5",
          "module_id": "metode",
          "prompt": "En intervjustudie bruker et strategisk utvalg på tolv personer med ulike erfaringer. Hva kan forskeren mest forsvarlig hevde?",
          "options": [
            "Prosentandelen som nevner et tema, er automatisk et befolkningsestimat.",
            "Studien kan belyse meningsmønstre og relevant variasjon i materialet, med en begrunnet drøfting av overførbarhet.",
            "Et lite kvalitativt utvalg kan aldri gi noen faglig kunnskap."
          ],
          "correct": 1,
          "feedback": [
            "Uten egnet sannsynlighetsutvalg er et slikt estimat ikke automatisk gyldig.",
            "Strategisk utvalg og analytisk overførbarhet har andre formål enn statistisk representativitet.",
            "Kvalitative studier kan gi dybdekunnskap om erfaringer og prosesser."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  }
,
  {
    "id": "ethics",
    "title": "Vitenskapsteori og forskningsetikk",
    "rank": 5,
    "modules": [
      "metode",
      "fordypning_medvirkning",
      "fordypning_humanisme"
    ],
    "lesson": [
      "Vitenskapsteori undersøker hva kunnskap er og hvordan den begrunnes. En hypotetisk-deduktiv tilnærming utleder testbare forventninger fra teorier. Motstridende resultater kan utfordre teorien, målingen eller hjelpeantakelsene. Empirisk støtte er ikke endelig bevis. Fortolkende tilnærminger undersøker mening og kontekst; metodens egnethet avhenger av spørsmålet.",
      "Forskningsetikk omfatter redelighet, respekt for deltakere, vurdering av belastning og ansvarlig behandling av informasjon. Informert og frivillig deltakelse krever særlig oppmerksomhet ved avhengighetsforhold. Pseudonymisering er ikke anonymisering når en kobling fortsatt kan identifisere personer. Forskningsetiske hensyn må vurderes i tillegg til rettslige krav.",
      "Dokumenter analysevalg, relevante avvik og usikkerhet. Forhåndsregistrering synliggjør planlagte analyser; senere utforskning er legitim når den merkes tydelig. Åpenhet må avveies mot konfidensialitet. Kildegrunnlag: De nasjonale forskningsetiske komiteenes generelle retningslinjer og NESHs retningslinjer (forskningsetikk.no)."
    ],
    "exercise": {
      "scenario": "En fiktiv lærer vil undersøke stress blant egne studenter og gi ekstrapoeng bare til dem som deltar. Hva bør endres?",
      "choices": [
        "Beholde ordningen fordi studentene kan si nei.",
        "Redusere avhengighetspress, sikre reell frivillighet, tilby et tilsvarende alternativ og avklare etiske og rettslige krav.",
        "Fjerne all informasjon om studien."
      ],
      "outcomes": [
        "Formell valgfrihet er ikke nok ved press.",
        "Riktig. Frivillighet og informasjon må ivaretas før rekruttering.",
        "Manglende informasjon svekker informert deltakelse."
      ]
    },
    "exam": {
      "id": "research_final_ethics",
      "research": "ethics",
      "title": "Vitenskapsteori og forskningsetikk",
      "questions": [
        {
          "id": "research_ethics_1",
          "module_id": "metode",
          "prompt": "En teori forutsier bedre hukommelse etter en øvingsform, men studien finner ingen forskjell. Hva bør forskeren gjøre?",
          "options": [
            "Erklære teorien endelig sann.",
            "Forkaste all hukommelsesforskning.",
            "Undersøke prediksjonen, målekvaliteten og forsøksforutsetningene."
          ],
          "correct": 2,
          "feedback": [
            "Mulige målefeil beviser ikke teorien.",
            "Ett funn avgjør ikke hele feltet.",
            "Motstridende funn må vurderes mot teori og testforutsetninger."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_ethics_2",
          "module_id": "fordypning_medvirkning",
          "prompt": "En veileder rekrutterer egne studenter. Hva styrker reell frivillighet?",
          "options": [
            "Uavhengig rekruttering og klar informasjon om at avslag ikke påvirker vurderingen.",
            "Offentlig håndsopprekning.",
            "Deltakelse som vilkår for veiledning."
          ],
          "correct": 0,
          "feedback": [
            "Dette kan redusere avhengighetspress.",
            "Offentlige svar kan skape sosialt press.",
            "Koblingen kan undergrave frivillighet."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_ethics_3",
          "module_id": "metode",
          "prompt": "Intervjudata har koder, men forskeren har en separat nøkkel til navn. Hvordan bør materialet beskrives?",
          "options": [
            "Fullstendig anonymt.",
            "Pseudonymisert.",
            "Offentlig."
          ],
          "correct": 1,
          "feedback": [
            "Koblingsnøkkelen muliggjør identifikasjon.",
            "Pseudonymisering reduserer risiko, men fjerner ikke nødvendigvis personopplysningsstatus.",
            "Fjerning av navn gjør ikke data offentlige."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_ethics_4",
          "module_id": "metode",
          "prompt": "En interessant sammenheng ble oppdaget etter datainnsamlingen og var ikke forhåndsregistrert. Hvordan bør den rapporteres?",
          "options": [
            "Som den opprinnelige hypotesen.",
            "Bare dersom den bekrefter teorien.",
            "Som utforskende, med relevante analysevalg og usikkerhet."
          ],
          "correct": 2,
          "feedback": [
            "Dette skjuler tidspunktet for hypotesedannelsen.",
            "Selektiv rapportering kan villede.",
            "Åpen merking skiller utforskning fra planlagt hypotesetesting."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_ethics_5",
          "module_id": "fordypning_humanisme",
          "prompt": "En fortolkende studie undersøker opplevd mening etter et livsskifte. Hva er et relevant kvalitetskriterium?",
          "options": [
            "Transparent, kontekstfølsom fortolkning og drøfting av alternative lesninger.",
            "At alle erfaringer reduseres til én årsakslov.",
            "At fortolkningen ikke trenger begrunnelse."
          ],
          "correct": 0,
          "feedback": [
            "Fortolkningen må begrunnes i materialet.",
            "Dette er ikke et krav til fortolkende forskning.",
            "Fortolkning krever faglig begrunnelse."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  },
  {
    "id": "critical_reading",
    "title": "Kritisk lesning av forskningsartikler",
    "rank": 6,
    "modules": [
      "metode",
      "kognisjon",
      "laring"
    ],
    "lesson": [
      "Skill mellom problemstilling, tidligere kunnskap, metode, resultater og diskusjon. Identifiser hva som faktisk er målt, hvem som deltok, sammenligningsgrunnlaget og hvilke slutninger designet tillater. Sammendrag erstatter ikke en vurdering av metode og resultater.",
      "Undersøk utvalgsseleksjon, frafall, målekvalitet, alternative forklaringer og usikkerhet. En statistisk signifikant effekt kan være liten i praksis. Kontroller at data støtter konklusjonen og at generaliseringer er begrunnet. Kvalitative artikler krever også vurdering av kontekst, analyseforløp og fortolkning.",
      "Se etter analyseplan, avvik, finansiering, interessekonflikter og tilgjengelig dokumentasjon. Fagfellevurdering er en kvalitetskontroll, ikke en garanti. Sammenlign med uavhengige studier. APA Journal Article Reporting Standards (apastyle.apa.org/jars/) gir veiledning om transparent rapportering av kvantitative, kvalitative og kombinerte studier."
    ],
    "exercise": {
      "scenario": "Fiktiv artikkel: 80 frivillige valgte digital eller papirbasert øving. Digitalgruppen fikk to poeng mer på en 100-poengs prøve. Ingen usikkerhetsmål rapporteres. Overskriften hevder årsakssammenheng.",
      "choices": [
        "Godta årsakspåstanden fordi studien har 80 deltakere.",
        "Vurdere selvseleksjon, manglende usikkerhetsmål og praktisk relevans før en begrenset konklusjon.",
        "Avvise at gruppene kan ha forskjellige resultater."
      ],
      "outcomes": [
        "Utvalgsstørrelse fjerner ikke alternative forklaringer.",
        "Riktig. Forskjellen gir ikke alene grunnlag for årsakspåstanden.",
        "Observasjonsdata kan belyse forskjeller."
      ]
    },
    "exam": {
      "id": "research_final_critical_reading",
      "research": "critical_reading",
      "title": "Kritisk lesning av forskningsartikler",
      "questions": [
        {
          "id": "research_critical_reading_1",
          "module_id": "laring",
          "prompt": "En studie sammenligner selvvalgte grupper og hevder at lesing forårsaker høyere prøveskår. Hva bør undersøkes først?",
          "options": [
            "Overskriftens lengde.",
            "Om gruppene skilte seg på forhånd og om designet utelukker relevante alternative forklaringer.",
            "Antall referanser."
          ],
          "correct": 1,
          "feedback": [
            "Lengden sier lite om kausalitet.",
            "Selvseleksjon kan skape forskjeller uavhengig av lesing.",
            "Referanseantall etablerer ikke kausalitet."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_critical_reading_2",
          "module_id": "metode",
          "prompt": "En artikkel rapporterer p = 0,01 for en forskjell på 0,2 poeng på en 100-poengs skala. Hva bør etterspørres?",
          "options": [
            "En garanti for at hypotesen er sann.",
            "Kun en ny p-verdi.",
            "Konfidensintervall, målekvalitet og praktisk relevans."
          ],
          "correct": 2,
          "feedback": [
            "P-verdien gir ingen garanti.",
            "En ny p-verdi beskriver ikke relevansen.",
            "Effekt og usikkerhet må tolkes i kontekst."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_critical_reading_3",
          "module_id": "kognisjon",
          "prompt": "En hukommelsesstudie med universitetsstudenter konkluderer med at funnet gjelder alle aldersgrupper. Hvilken begrensning er viktig?",
          "options": [
            "Utvalget og konteksten begrenser generalisering.",
            "Funnet er automatisk usant.",
            "Alder kan aldri være relevant."
          ],
          "correct": 0,
          "feedback": [
            "Bredere generalisering må begrunnes.",
            "Et avgrenset utvalg kan gi gyldig kunnskap.",
            "Alder kan påvirke hukommelsesprosesser."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_critical_reading_4",
          "module_id": "metode",
          "prompt": "En randomisert studie har langt større frafall i tiltaksgruppen enn i kontrollgruppen. Hva bør leseren undersøke?",
          "options": [
            "Ingenting fordi tildelingen var tilfeldig.",
            "Frafallsårsaker, håndtering av manglende data og følsomhetsanalyser.",
            "Om kontrollgruppen kan fjernes."
          ],
          "correct": 1,
          "feedback": [
            "Differensielt frafall kan svekke sammenlignbarheten.",
            "Dette belyser risiko for skjevhet.",
            "Kontrollgruppen er et viktig sammenligningsgrunnlag."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_critical_reading_5",
          "module_id": "metode",
          "prompt": "En fagfellevurdert studie finansiert av produsenten av tiltaket viser lovende resultater. Hvordan bør den vurderes?",
          "options": [
            "Godtas uten videre.",
            "Avvises utelukkende på grunn av finansieringen.",
            "Vurdere interessekonflikter, uavhengighet, metode og uavhengig replikasjon."
          ],
          "correct": 2,
          "feedback": [
            "Fagfellevurdering er ingen garanti.",
            "Finansiering alene avgjør ikke gyldighet.",
            "Interessekonflikter må vurderes sammen med metodisk kvalitet."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  }
,
  {
    "id": "systematic_review",
    "title": "Systematiske litteraturstudier og metaanalyse",
    "rank": 7,
    "modules": [
      "metode",
      "laring",
      "fordypning_arbeidsminne"
    ],
    "lesson": [
      "En systematisk litteraturstudie besvarer et avgrenset spørsmål gjennom eksplisitte metoder for søk, utvalg, kvalitetsvurdering og syntese. For tiltaksstudier kan PICO (populasjon, tiltak, sammenligning og utfall) strukturere spørsmålet. Utarbeid en protokoll, dokumenter databaser, søkestrenger og datoer, fjern dubletter, vurder titler og sammendrag, og dokumenter fulltekstutvalg og eksklusjonsgrunner. Flere rapporter kan beskrive samme studie. PRISMA 2020 er en rapporteringsstandard, ikke i seg selv en garanti for metodisk kvalitet. Kilde: Page mfl. (2021), https://doi.org/10.1136/bmj.n160.",
      "Metaanalyse er statistisk sammenstilling av tilstrekkelig sammenlignbare effektestimater. Kontroller effektmål, retning, måleenheter, usikkerhet og avhengighet mellom estimater. Ved invers-variansvekting får mer presise estimater vanligvis større vekt. Heterogenitet er variasjon mellom studienes resultater; kliniske, metodiske og statistiske forskjeller må vurderes. Et forest plot viser estimater og intervaller; et samlet estimat er ikke en garanti for samme effekt i alle kontekster. En systematisk oversikt kan være nyttig uten metaanalyse.",
      "Vurder risiko for systematiske skjevheter, manglende resultater, upresise estimater og hvor direkte studiene belyser spørsmålet. En følsomhetsanalyse undersøker om konklusjonen endres ved forsvarlige alternative valg. Publikasjonsskjevhet kan oppstå når sannsynligheten for publisering avhenger av resultatet. Asymmetri i et traktplott er ikke alene bevis på slik skjevhet. Kilder: Cochrane Handbook, kapittel 10 og 15, https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-10 og https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-15."
    ],
    "exercise": {
      "scenario": "Fiktiv litteraturstudie om øvingsmetoder: 120 treff, 20 dubletter, 100 unike poster, 70 utelatt ved tittel/sammendrag, alle 30 fulltekster vurdert, 18 utelatt med begrunnelse, 12 inkluderte rapporter fra 10 studier. Tre studier måler vesentlig forskjellige utfall. Hva er en god neste handling?",
      "choices": [
        "Slå sammen alle tolv rapporter som uavhengige effekter.",
        "Kartlegge rapporter mot studier, vurdere sammenlignbarhet og skjevhetsrisiko, og begrunne eventuell kvantitativ syntese.",
        "Bare ta med studier med signifikante resultater."
      ],
      "outcomes": [
        "Flere rapporter kan beskrive samme deltakere og gi dobbelttelling.",
        "Riktig. Syntesen må ta hensyn til avhengighet og sammenlignbarhet.",
        "Signifikansbasert seleksjon kan gi en skjev oversikt."
      ]
    },
    "exam": {
      "id": "research_final_systematic_review",
      "research": "systematic_review",
      "title": "Systematiske litteraturstudier og metaanalyse",
      "questions": [
        {
          "id": "research_systematic_review_1",
          "module_id": "metode",
          "prompt": "Hva er den viktigste funksjonen til en protokoll før en systematisk litteraturstudie?",
          "options": [
            "Dokumentere planlagte spørsmål, inklusjonskriterier, søk og analyser før resultatene påvirker valgene.",
            "Garantere at alle inkluderte studier har lav risiko for skjevhet.",
            "Erstatte selve søket og kvalitetsvurderingen."
          ],
          "correct": 0,
          "feedback": [
            "Protokollen gjør planlagte valg og senere avvik synlige.",
            "En protokoll kan ikke garantere kvaliteten på primærstudiene.",
            "Søk og vurdering må faktisk gjennomføres."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_systematic_review_2",
          "module_id": "laring",
          "prompt": "To artikler beskriver samme forsøksgruppe og samme utfall ved samme tidspunkt. Hva bør forskeren gjøre?",
          "options": [
            "Telle dem som to uavhengige studier.",
            "Koble rapportene til samme studie og unngå dobbeltelling av deltakere og effekter.",
            "Utelate begge uavhengig av innhold."
          ],
          "correct": 1,
          "feedback": [
            "Dobbelttelling kan gi misvisende vekt og presisjon.",
            "Rapport og studie er ikke nødvendigvis samme analyseenhet.",
            "Rapportene kan inneholde utfyllende informasjon."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_systematic_review_3",
          "module_id": "metode",
          "prompt": "To uavhengige studier bruker samme effektmål og en invers-variansvektet modell uten mellomstudievarians. A har estimat 2 og varians 1; B har estimat 6 og varians 4. Hva er det vektede gjennomsnittet?",
          "options": [
            "4,0.",
            "5,2.",
            "2,8."
          ],
          "correct": 2,
          "feedback": [
            "4 er det uvektede gjennomsnittet.",
            "5,2 ville favorisere den mindre presise studien.",
            "Vektene 1 og 0,25 gir (2 + 1,5) / 1,25 = 2,8."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_systematic_review_4",
          "module_id": "fordypning_arbeidsminne",
          "prompt": "Studier av arbeidsminnetrening bruker ulike aldersgrupper, oppgaver og måletidspunkter. Hva bør vurderes før metaanalyse?",
          "options": [
            "Om studiene belyser et sammenlignbart spørsmål og om ulikhetene krever separat syntese.",
            "Bare om alle bruker ordet arbeidsminne.",
            "Om et samlet estimat kan fjerne alle metodiske forskjeller."
          ],
          "correct": 0,
          "feedback": [
            "Populasjon, måling og tidspunkt påvirker meningen med syntesen.",
            "Felles terminologi sikrer ikke sammenlignbarhet.",
            "En statistisk modell fjerner ikke metodiske forskjeller."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_systematic_review_5",
          "module_id": "metode",
          "prompt": "En oversikt finner flere registrerte studier uten tilgjengelige resultater. Hva er en forsvarlig reaksjon?",
          "options": [
            "Anta at alle har null effekt.",
            "Undersøke risiko for manglende resultater og betydningen for evidensstyrken, uten å dikte opp effekter.",
            "Ignorere registreringene fordi bare publiserte artikler teller."
          ],
          "correct": 1,
          "feedback": [
            "Manglende resultater gir ikke et kjent effektestimat.",
            "Selektiv tilgjengelighet kan gi skjevhet i syntesen.",
            "Manglende resultater er relevante for skjevhetsvurderingen."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  },
  {
    "id": "scientific_argument",
    "title": "Vitenskapelig argumentasjon",
    "rank": 8,
    "modules": [
      "metode",
      "fordypning_attribusjon",
      "fordypning_kognisjon"
    ],
    "lesson": [
      "Et vitenskapelig argument knytter en avgrenset påstand til relevant evidens gjennom en eksplisitt begrunnelse. Skill mellom observasjon, fortolkning og konklusjon. En deduktiv slutning er gyldig når konklusjonen følger av premissene; premissene må også vurderes. Induktive slutninger støttes i varierende grad av evidensen, og abduksjon vurderer mulige forklaringer. At en teori forutsier et observert resultat, gjør ikke teorien til den eneste mulige forklaringen.",
      "Formuler konkurrerende hypoteser, vurder alternative forklaringer og undersøk moteksempler. Vær oppmerksom på bekreftelsesskjevhet, selektiv evidensbruk, personangrep og falske dikotomier. Kildekritikk vurderer datagrunnlaget og metoden; forskerens autoritet kan ikke erstatte evidens. Revider konklusjonen når bedre begrunnet kunnskap foreligger.",
      "Tilpass styrken i språket til evidensens kvalitet, presisjon, konsistens og relevans. En enkelt studie kan gi støtte uten å etablere sikker kunnskap. Fravær av overbevisende evidens er ikke nødvendigvis evidens for fravær; presise estimater som utelukker relevante effekter kan støtte en avgrenset ekvivalenskonklusjon når design og analyse tillater det. Skill normative anbefalinger fra empiriske funn og synliggjør verdipremissene. For tolkning av synteser: Cochrane Handbook, kapittel 15, https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-15."
    ],
    "exercise": {
      "scenario": "Fiktiv diskusjon: En liten observasjonsstudie finner sammenheng mellom søvn og konsentrasjon. En student hevder at sammenhengen beviser én bestemt årsaksteori, mens en annen hevder at studien derfor er verdiløs. Velg det best begrunnede argumentet.",
      "choices": [
        "Den første studenten har rett fordi teorien forutsier resultatet.",
        "Funnet er forenlig med teorien, men andre forklaringer må undersøkes; studien gir begrenset evidens uten å avgjøre kausalitet.",
        "Den andre studenten har rett fordi observasjonsstudier aldri gir kunnskap."
      ],
      "outcomes": [
        "Et forventet resultat kan følge av flere teorier.",
        "Riktig. Påstanden avgrenses til evidensens styrke og designets muligheter.",
        "Observasjonsstudier kan gi relevant evidens om mønstre."
      ]
    },
    "exam": {
      "id": "research_final_scientific_argument",
      "research": "scientific_argument",
      "title": "Vitenskapelig argumentasjon",
      "questions": [
        {
          "id": "research_scientific_argument_1",
          "module_id": "metode",
          "prompt": "En teori sier at et fenomen vil føre til et bestemt resultat. Resultatet observeres. Hva kan konkluderes rent logisk?",
          "options": [
            "Teorien er nødvendigvis sann.",
            "Alle konkurrerende teorier er falske.",
            "Resultatet er forenlig med teorien, men beviser den ikke alene."
          ],
          "correct": 2,
          "feedback": [
            "Dette er en ugyldig slutning som bekrefter konsekventen.",
            "Andre teorier kan forutsi samme resultat.",
            "Flere forklaringer kan være forenlige med observasjonen."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_scientific_argument_2",
          "module_id": "fordypning_attribusjon",
          "prompt": "En forsker forklarer svake prøveresultater med manglende motivasjon, men elevene fikk også ulike instruksjoner. Hva styrker argumentet?",
          "options": [
            "Undersøke instruksjonene som konkurrerende forklaring og utforme en test som kan skille hypotesene.",
            "Ignorere instruksjonene fordi motivasjon er en kjent teori.",
            "Bruke forskerens status som bevis."
          ],
          "correct": 0,
          "feedback": [
            "Konkurrerende forklaringer bør gjøres etterprøvbare.",
            "En kjent teori utelukker ikke situasjonelle forklaringer.",
            "Autoritet erstatter ikke empirisk evidens."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_scientific_argument_3",
          "module_id": "fordypning_kognisjon",
          "prompt": "En litteraturdrøfting siterer bare studier som støtter hypotesen, selv om relevante motfunn finnes. Hva er hovedproblemet?",
          "options": [
            "Alle støttende studier er nødvendigvis falske.",
            "Selektiv evidensbruk kan gi et misvisende bilde av kunnskapen.",
            "En hypotese bør aldri ha støtte."
          ],
          "correct": 1,
          "feedback": [
            "Ensidig utvalg gjør ikke hvert enkelt funn falskt.",
            "Relevant motevidens må vurderes sammen med støttende evidens.",
            "Hypoteser kan få empirisk støtte."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_scientific_argument_4",
          "module_id": "metode",
          "prompt": "En liten studie gir et bredt konfidensintervall som inkluderer null og en viktig positiv effekt. Hvilken konklusjon er best begrunnet?",
          "options": [
            "Tiltaket har ingen effekt.",
            "Tiltaket har sikkert en viktig effekt.",
            "Dataene er for upresise til å avgjøre om effekten er neglisjerbar eller viktig."
          ],
          "correct": 2,
          "feedback": [
            "Intervallet utelukker ikke en viktig effekt.",
            "Intervallet utelukker ikke null.",
            "Konklusjonen uttrykker relevant usikkerhet."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        },
        {
          "id": "research_scientific_argument_5",
          "module_id": "metode",
          "prompt": "En studie finner en liten forbedring i prøveskår. En politisk anbefaling hevder at alle skoler derfor må innføre tiltaket. Hvilken argumentasjon er mest fullstendig?",
          "options": [
            "Skille funnet fra anbefalingen og drøfte usikkerhet, kostnader, alternativer og verdipremisser.",
            "Trekke anbefalingen direkte fra p-verdien.",
            "Avvise at forskning kan informere praktiske beslutninger."
          ],
          "correct": 0,
          "feedback": [
            "Normative anbefalinger krever flere premisser enn et effektestimat.",
            "Statistiske mål avgjør ikke alene hva som bør gjøres.",
            "Forskning kan informere valg uten å avgjøre dem alene."
          ],
          "editorial_state": "draft_not_independently_reviewed"
        }
      ]
    }
  }
];
  }
  function academyResearchStatus(courses,modules,sessions){
    const ids=new Set(modules.map(m=>m.id)),records=Array.isArray(sessions)?sessions:[];
    if(new Set(courses.map(c=>c.id)).size!==courses.length||ids.size!==modules.length)return [];
    let previous=true;
    return courses.map((c,i)=>{
      const e=c.exam,qs=e?.questions||[];
      const available=c.rank===i+1&&c.modules.length>0&&c.modules.every(id=>ids.has(id))&&e?.id==="research_final_"+c.id&&e.research===c.id&&qs.length===5&&new Set(qs.map(q=>q.id)).size===5&&qs.every(q=>c.modules.includes(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
      const unlocked=available&&previous;
      const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
      const passed=unlocked&&records.some(r=>r?.type==="academy_exam_pass"&&r.source_id===e.id&&r.exam_signature===signature&&r.score===qs.length&&r.total===qs.length);
      previous=passed;
      return {id:c.id,title:c.title,rank:c.rank,examId:e?.id,available,unlocked,passed,total:qs.length};
    });
  }
  function academyResearchCapstone(){
    return {
  "id": "research_capstone_v1",
  "research": "capstone",
  "title": "Avsluttende forskningsprosjekt",
  "questions": [
    {
      "id": "research_capstone_1",
      "course": "design",
      "module_id": "metode",
      "stage": "Problemstilling",
      "prompt": "Problemstilling – Hvilken primærhypotese om aktiv gjenhenting sammenlignet med gjenlesing er mest etterprøvbar?",
      "options": [
        "Gjenhentingsgruppen får høyere gjennomsnitt på en forhåndsdefinert 20-poengs prøve etter én uke.",
        "Gjenhenting er alltid best.",
        "Studentene blir mer intelligente."
      ],
      "correct": 0,
      "feedback": [
        "Grupper, utfall og tidspunkt er avgrenset.",
        "Påstanden er uavgrenset.",
        "Intelligens er ikke planlagt utfall."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_2",
      "course": "experiment",
      "module_id": "laring",
      "stage": "Forsøksdesign",
      "prompt": "Forsøksdesign – Hvilket design styrker en årsaksslutning om øvingsmetoden?",
      "options": [
        "Selvvalg av metode og ulike tekster.",
        "Tilfeldig tildeling, samme tekst, øvingstid og prøve, blind vurdering der mulig.",
        "Test bare tiltaksgruppen."
      ],
      "correct": 1,
      "feedback": [
        "Selvseleksjon og ulik tekst gir alternative forklaringer.",
        "Designet reduserer systematiske forskjeller og vurderingsskjevhet.",
        "Sammenligningsgrunnlag mangler."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_3",
      "course": "ethics",
      "module_id": "fordypning_medvirkning",
      "stage": "Forskningsetikk",
      "prompt": "Forskningsetikk – En lærer vil rekruttere egne studenter. Hva bør planlegges?",
      "options": [
        "Obligatorisk deltakelse.",
        "Bedre karakterer ved deltakelse.",
        "Uavhengig rekruttering, tydelig informasjon, frivillighet og alternativ uten negative konsekvenser samt avklaring av personvern og etiske krav."
      ],
      "correct": 2,
      "feedback": [
        "Tvang undergraver frivillighet.",
        "Karakterinsentiver kan skape press.",
        "Planen reduserer press og ivaretar deltakernes rettigheter."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_4",
      "course": "design",
      "module_id": "metode",
      "stage": "Analyseprotokoll",
      "prompt": "Analyseprotokoll – Hva bør registreres før datainnsamlingen?",
      "options": [
        "Primært utfall etter én uke, analyse av gruppedifferanse og plan for manglende data.",
        "Bare analyser som blir signifikante.",
        "Utfall valgt etter resultatene uten opplysning om endringen."
      ],
      "correct": 0,
      "feedback": [
        "Planen skiller bekreftende fra utforskende analyser.",
        "Resultatavhengig seleksjon kan skjeve rapporteringen.",
        "Avvik må dokumenteres."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_5",
      "course": "experiment",
      "module_id": "laring",
      "stage": "Datainnsamling",
      "prompt": "Datainnsamling – I den fiktive studien randomiseres 40 voksne til hver gruppe. Ved ukesprøven mangler 2 kontroller og 8 i tiltaksgruppen. Hva må undersøkes?",
      "options": [
        "Ingenting fordi studien var randomisert.",
        "Frafallsårsaker, gruppeforskjeller og følsomhet for antakelser om manglende data.",
        "Slett seks kontroller for å utligne antallet."
      ],
      "correct": 1,
      "feedback": [
        "Differensielt frafall kan svekke sammenlignbarhet.",
        "Frafallet må vurderes og rapporteres.",
        "Vilkårlig sletting kan gi mer skjevhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_6",
      "course": "quantitative",
      "module_id": "metode",
      "stage": "Kvantitativ analyse",
      "prompt": "Kvantitativ analyse – Blant dem som tok prøven, er gjennomsnittet 12 i kontrollgruppen og 15 i tiltaksgruppen. Hva er den ujusterte observerte differansen?",
      "options": [
        "27 poeng.",
        "25 prosentpoeng.",
        "3 poeng i favør av tiltaket."
      ],
      "correct": 2,
      "feedback": [
        "27 er summen.",
        "25 prosent er relativ økning, ikke prosentpoeng.",
        "15 minus 12 er 3; estimatet gjelder observerte utfall."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_7",
      "course": "quantitative",
      "module_id": "metode",
      "stage": "Statistisk usikkerhet",
      "prompt": "Statistisk usikkerhet – En fiktiv analyse av de observerte resultatene gir differanse 3 og 95 prosent konfidensintervall −1 til 7 poeng. Hva er riktig?",
      "options": [
        "Intervallet omfatter null og relevante positive effekter; usikkerhet og frafall må vurderes.",
        "Effekten er bevist fordi differansen er positiv.",
        "Tiltaket har sikkert ingen effekt."
      ],
      "correct": 0,
      "feedback": [
        "Estimatet må tolkes sammen med design og frafall.",
        "Et positivt estimat er ikke sikkert bevis.",
        "En relevant positiv effekt er ikke utelukket."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_8",
      "course": "qualitative",
      "module_id": "fordypning_humanisme",
      "stage": "Kvalitativ analyse",
      "prompt": "Kvalitativ analyse – Tre oppdiktede intervjusvar beskriver gjenhenting som krevende, nyttig eller begge deler. Hva er en god strategi?",
      "options": [
        "Generaliser prosentfordelingen til alle voksne.",
        "Kode vanskelighetsgrad og nytte separat, undersøk variasjon og reflekter over fortolkningen.",
        "Fjern utsagn som motsier hypotesen."
      ],
      "correct": 1,
      "feedback": [
        "Tre utsagn gir ikke et befolkningsestimat.",
        "Strategien bevarer variasjon og moteksempler.",
        "Selektiv utelatelse svekker troverdighet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_9",
      "course": "systematic_review",
      "module_id": "metode",
      "stage": "Litteratursyntese",
      "prompt": "Litteratursyntese – To tidligere artikler beskriver samme deltakere og utfall. En tredje undersøker barn med en annen prøve. Hvordan brukes de?",
      "options": [
        "Tell alle som tre uavhengige direkte replikasjoner.",
        "Utelat alle fordi de er forskjellige.",
        "Koble overlappende rapporter til samme studie, vurder sammenlignbarhet og drøft indirekte evidens."
      ],
      "correct": 2,
      "feedback": [
        "Dette kan dobbelttelle og overse ulikheter.",
        "Forskjellene kan være informative.",
        "Dette unngår å overdrive uavhengighet og relevans."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_10",
      "course": "critical_reading",
      "module_id": "metode",
      "stage": "Fagfellekritikk",
      "prompt": "Fagfellekritikk – En fagfelle spør om det differensielle frafallet kan forklare resultatet. Hva er et godt svar?",
      "options": [
        "Anerkjenn begrensningen, rapporter frafall per gruppe og gjennomfør eller begrunn relevante følsomhetsanalyser.",
        "Avvis innvendingen fordi studien var randomisert.",
        "Fjern omtalen av frafallet."
      ],
      "correct": 0,
      "feedback": [
        "Responsen synliggjør og undersøker usikkerhet.",
        "Randomisering fjerner ikke alle frafallsproblemer.",
        "Å skjule frafall svekker rapporteringen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_11",
      "course": "scientific_argument",
      "module_id": "fordypning_attribusjon",
      "stage": "Konklusjon",
      "prompt": "Konklusjon – Hva er den best begrunnede konklusjonen i den simulerte studien?",
      "options": [
        "Gjenhenting virker alltid bedre.",
        "Observert forskjell favoriserer gjenhenting, men usikkerhet og frafall begrenser slutningen; videre forskning trengs.",
        "Alle læringsteorier er falske."
      ],
      "correct": 1,
      "feedback": [
        "Dataene støtter ikke en universell påstand.",
        "Konklusjonen samsvarer med data og begrensninger.",
        "Ett upresist funn avgjør ikke alle teorier."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_capstone_12",
      "course": "ethics",
      "module_id": "metode",
      "stage": "Rapportering",
      "prompt": "Rapportering – Hvordan bør sluttprosjektet presenteres?",
      "options": [
        "Som en faktisk studie med virkelige deltakere.",
        "Som en fagfellevurdert artikkel fordi eleven har bestått.",
        "Som en eksplisitt simulering med fiktive data, dokumenterte valg og begrensninger, uten påstand om faktisk publisering."
      ],
      "correct": 2,
      "feedback": [
        "Deltakerne og tallene er konstruerte.",
        "En intern prøve er ikke ekstern fagfellevurdering.",
        "Dette skiller læringsarbeid fra faktisk forskning."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};
  }
  function academyResearchCapstoneStatus(courses,modules,sessions,exam){
    const rows=academyResearchStatus(courses,modules,sessions),qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const courseIds=new Set(courses.map(c=>c.id));
    const available=rows.length===8&&rows.every(r=>r.available)&&exam?.id==="research_capstone_v1"&&exam.research==="capstone"&&qs.length===12&&new Set(qs.map(q=>q.id)).size===12&&new Set(qs.map(q=>q.course)).size===8&&qs.every(q=>courseIds.has(q.course)&&ids.has(q.module_id)&&courses.some(c=>c.id===q.course&&c.modules.includes(q.module_id))&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&rows.every(r=>r.passed);
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===12&&r.total===12);
    return {id:exam?.id,available,unlocked,passed,total:qs.length,completedCourses:rows.filter(r=>r.passed).length};
  }
  function getAcademyResearchCapstoneStatus(){return academyResearchCapstoneStatus(academyResearchCurriculum(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchCapstone());}
  // Pedagogical model: independent normal draws generated with a reproducible PRNG.
  function researchLabModel(n,effect,sigma,offset,seed){
    if(![20,40,80].includes(n)||![0,2,4].includes(effect)||![2,4,6].includes(sigma)||![0,2].includes(offset)||!Number.isInteger(seed)||seed<1||seed>9999)return null;
    let state=seed>>>0;
    const uniform=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+0.5)/4294967296;};
    const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
    const control=Array.from({length:n},()=>12+sigma*normal());
    const treatment=Array.from({length:n},()=>12+effect+offset+sigma*normal());
    const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
    const controlMean=mean(control),treatmentMean=mean(treatment),difference=treatmentMean-controlMean;
    const se=sigma*Math.sqrt(2/n),margin=1.959963984540054*se;
    return {n,effect,sigma,offset,seed,control,treatment,controlMean,treatmentMean,difference,se,lower:difference-margin,upper:difference+margin,target:effect+offset};
  }
  function academyResearchLabExam(){return {
  "id": "research_lab_v1",
  "research": "advanced_lab",
  "title": "Avansert forskningslaboratorium",
  "questions": [
    {
      "id": "research_lab_1",
      "module_id": "metode",
      "stage": "Utvalgsstørrelse",
      "prompt": "Utvalgsstørrelse – To uavhengige grupper har samme kjente standardavvik 4. Hva skjer med differansens modellbaserte standardfeil når antallet per gruppe økes fra 20 til 80?",
      "options": [
        "Den halveres.",
        "Den firedobles.",
        "Den er uendret."
      ],
      "correct": 0,
      "feedback": [
        "Standardfeilen er 4 × kvadratroten av (2/n); firedoblet n halverer den.",
        "Større n gir mindre, ikke større, standardfeil.",
        "Standardfeilen avhenger av n."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_lab_2",
      "module_id": "metode",
      "stage": "Spredning",
      "prompt": "Spredning – Begge gruppenes kjente standardavvik økes fra 2 til 4, mens n holdes fast. Hva skjer med bredden på det modellbaserte 95 prosent-intervallet?",
      "options": [
        "Den halveres.",
        "Den dobles.",
        "Den er uendret."
      ],
      "correct": 1,
      "feedback": [
        "Større spredning gir større standardfeil.",
        "Intervallbredden er proporsjonal med standardavviket i denne modellen.",
        "Spredningen inngår i standardfeilen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_lab_3",
      "module_id": "metode",
      "stage": "Konfundering",
      "prompt": "Konfundering – I modellen er den direkte tiltakseffekten 0, men tiltaksgruppen har en systematisk grunnforskjell på +2. Hvilken forventet gruppedifferanse har modellen?",
      "options": [
        "0, fordi det ikke finnes en tiltakseffekt.",
        "−2.",
        "+2, selv om den direkte tiltakseffekten er null."
      ],
      "correct": 2,
      "feedback": [
        "Grunnforskjellen påvirker den observerte kontrasten.",
        "Grunnforskjellen er positiv.",
        "Gruppekontrasten summerer effekt og grunnforskjell."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_lab_4",
      "module_id": "metode",
      "stage": "Replikasjon",
      "prompt": "Replikasjon – Du beholder alle modellparametere, men velger et nytt tilfeldig starttall (seed). Hva illustrerer forskjellen mellom de to simulerte estimatene?",
      "options": [
        "Utvalgsvariasjon under samme modell.",
        "At den sanne effekten nødvendigvis har endret seg.",
        "At alle reelle studier har samme data."
      ],
      "correct": 0,
      "feedback": [
        "Nye pseudotilfeldige trekk illustrerer variasjon i utvalgsestimater.",
        "Parametrene er holdt faste.",
        "Simuleringene er ikke observerte studier."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_lab_5",
      "module_id": "metode",
      "stage": "Intervalltolkning",
      "prompt": "Intervalltolkning – Modellen bruker kjente standardavvik og uavhengige normalfordelte observasjoner. Hvilken parameter er 95 prosent-intervallet konstruert for?",
      "options": [
        "Sannsynligheten for at en enkelt deltaker får et bestemt resultat.",
        "Forskjellen mellom gruppenes forventede verdier, inkludert en eventuell grunnforskjell.",
        "Alltid den direkte årsakseffekten alene, også med konfundering."
      ],
      "correct": 1,
      "feedback": [
        "Intervallet gjelder gruppedifferansen, ikke enkeltutfall.",
        "Dette er parameteren som estimeres; dekningen er en egenskap ved intervallprosedyren under modellen.",
        "En grunnforskjell inngår også i kontrasten."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_lab_6",
      "module_id": "metode",
      "stage": "Vitenskapelig dokumentasjon",
      "prompt": "Vitenskapelig dokumentasjon – Hva kan et simuleringslaboratorium med oppdiktede data dokumentere?",
      "options": [
        "At tiltaket faktisk virker hos pasienter.",
        "At en statistisk modell alltid passer virkelige data.",
        "Hvordan utvalgsvariasjon, antakelser og analysemetoder virker i den konstruerte modellen."
      ],
      "correct": 2,
      "feedback": [
        "Ingen virkelige deltakere eller behandlingsutfall inngår.",
        "Virkelige data kan avvike fra modellen.",
        "Simulering kan belyse metodeegenskaper, men er ikke empirisk evidens for tiltaket."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchLabStatus(capstone,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_lab_v1"&&exam.research==="advanced_lab"&&qs.length===6&&new Set(qs.map(q=>q.id)).size===6&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&capstone?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===6&&r.total===6);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchLabStatus(){return academyResearchLabStatus(getAcademyResearchCapstoneStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchLabExam());}
  function renderAcademyResearchLab(){
    const status=getAcademyResearchLabStatus();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-lab-detail><h3>Avansert psykologisk forskningslaboratorium</h3><p>Undervisningsutkast. Fiktive normalfordelte målinger i vilkårlige enheter, ikke faktiske deltakerdata. Modellen antar uavhengige observasjoner og kjent likt standardavvik. Ingen kliniske slutninger.</p><div class="psyko-lab-workspace"><section><h4>Forsøksvariabler</h4><div class="lab-controls"><label>Antall per gruppe<select data-rl-n><option>20</option><option selected>40</option><option>80</option></select></label><label>Direkte effekt i modellen<select data-rl-effect><option>0</option><option selected>2</option><option>4</option></select></label><label>Kjent standardavvik<select data-rl-sigma><option>2</option><option selected>4</option><option>6</option></select></label><label>Systematisk grunnforskjell<select data-rl-offset><option selected>0</option><option>2</option></select></label><label>Replikasjon (starttall)<select data-rl-seed><option selected>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label></div></section><section><h4>Modellresultater</h4><div data-rl-summary aria-live="polite"></div></section></div><details><summary>Vis hele det simulerte datasettet</summary><div data-rl-data></div></details><p>Standardfeil = kjent standardavvik × √(2/n). Modellbasert 95 % z-intervall = observert differanse ± 1,96 × standardfeilen. Intervallet gjelder gruppekontrasten, ikke nødvendigvis årsakseffekten. Dekningen gjelder ved gjentatte uavhengige utvalg under modellantakelsene, ikke en garanti for fem viste replikasjoner.</p><p>Prøv samme starttall med større n eller spredning, eller bytt starttall med faste parametere. Med grunnforskjell 2 er modellens forventede gruppekontrast 2 større enn den direkte effekten. Alle innstillinger og datasett forsvinner når du forlater laboratoriet.</p><button type="button" class="psychology-room-primary" data-rl-exam>${status.passed?"Repeter laboratorieprøven →":"Start laboratorieprøven →"}</button>${status.passed?`<p data-rl-proof>Laboratoriemerke oppnådd · 6 av 6 riktige. Internt læringsmerke, ikke akkreditert.</p>`:""}</article>`));
    bindBack();
    const get=name=>Number(document.querySelector("[data-rl-"+name+"]").value);
    const fmt=n=>n.toFixed(2).replace(".",",");
    function update(){
      const r=researchLabModel(get("n"),get("effect"),get("sigma"),get("offset"),get("seed"));
      if(!r)return;
      document.querySelector("[data-rl-summary]").innerHTML=`<p>Kontroll: <strong data-rl-control>${fmt(r.controlMean)}</strong> · Tiltak: <strong data-rl-treatment>${fmt(r.treatmentMean)}</strong></p><p>Observert differanse: <strong data-rl-difference>${fmt(r.difference)}</strong></p><p>Standardfeil: <strong data-rl-se>${fmt(r.se)}</strong></p><p>95 % intervall: <strong data-rl-interval>${fmt(r.lower)} til ${fmt(r.upper)}</strong></p><p>Forventet gruppekontrast: <strong data-rl-target>${fmt(r.target)}</strong> · direkte effekt: ${fmt(r.effect)}</p><p>${r.offset?"Grunnforskjellen bidrar til kontrasten; den er ikke et rent estimat av den direkte effekten.":"Ingen systematisk grunnforskjell i modellen."}</p>`;
      document.querySelector("[data-rl-data]").innerHTML=`<p>Kontroll (${r.n}): ${r.control.map(fmt).join("; ")}</p><p>Tiltak (${r.n}): ${r.treatment.map(fmt).join("; ")}</p><p>Visningen er avrundet; beregninger bruker uavrundede verdier.</p>`;
    }
    document.querySelectorAll("[data-research-lab-detail] select").forEach(s=>s.addEventListener("change",update));
    document.querySelector("[data-rl-exam]")?.addEventListener("click",()=>renderAcademyExam(academyResearchLabExam(),"research-lab"));
    update();
  }
  function researchAnalysisDescribe(values){
    if(!Array.isArray(values)||values.length<2||!values.every(Number.isFinite))return null;
    const n=values.length,mean=values.reduce((s,v)=>s+v,0)/n,ss=values.reduce((s,v)=>s+(v-mean)**2,0),sorted=[...values].sort((a,b)=>a-b);
    return {n,mean,sd:Math.sqrt(ss/(n-1)),median:n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2,ss};
  }
  function researchAnalysisRegression(x,y){
    const a=researchAnalysisDescribe(x),b=researchAnalysisDescribe(y);
    if(!a||!b||a.n!==b.n||a.ss<=0||b.ss<=0)return null;
    const cross=x.reduce((s,v,i)=>s+(v-a.mean)*(y[i]-b.mean),0);
    const slope=cross/a.ss,intercept=b.mean-slope*a.mean,r=Math.max(-1,Math.min(1,cross/Math.sqrt(a.ss*b.ss)));
    return {slope,intercept,r,r2:r*r};
  }
  function researchAnalysisPairs(n,slope,noise,seed){
    if(![20,40,80].includes(n)||![-1,0,1].includes(slope)||![0,1,3].includes(noise)||![1,2,3,4,5].includes(seed))return null;
    let state=seed>>>0;
    const uniform=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};
    const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
    const x=Array.from({length:n},(_,i)=>-3+6*i/(n-1)),y=x.map(v=>10+slope*v+noise*normal());
    return {x,y,fit:researchAnalysisRegression(x,y)};
  }
  function researchAnalysisTwoSidedP(z){
    if(!Number.isFinite(z))return null;
    // Standard normal tail approximation (absolute error below 1e-7).
    const x=Math.abs(z),t=1/(1+0.2316419*x),poly=t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
    return Math.min(1,Math.max(0,2*Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*poly));
  }
  function researchAnalysisGroups(a,b,sigma){
    const x=researchAnalysisDescribe(a),y=researchAnalysisDescribe(b);
    if(!x||!y||!Number.isFinite(sigma)||sigma<=0)return null;
    const difference=y.mean-x.mean,pooledSD=Math.sqrt((x.ss+y.ss)/(x.n+y.n-2)),se=sigma*Math.sqrt(1/x.n+1/y.n),z=difference/se;
    return {x,y,difference,pooledSD,d:pooledSD>0?difference/pooledSD:null,z,p:researchAnalysisTwoSidedP(z),lower:difference-1.959963984540054*se,upper:difference+1.959963984540054*se};
  }
  function researchAnalysisHistogram(a,b){
    if(!researchAnalysisDescribe(a)||!researchAnalysisDescribe(b))return null;
    const min=Math.min(...a,...b),max=Math.max(...a,...b),lo=min===max?min-.5:min,hi=min===max?max+.5:max,width=(hi-lo)/8;
    const counts=values=>{const bins=Array(8).fill(0);values.forEach(v=>bins[Math.min(7,Math.max(0,Math.floor((v-lo)/width)))]++);return bins;};
    return {lo,hi,width,a:counts(a),b:counts(b)};
  }
  function academyResearchAnalysisExam(){return {
  "id": "research_analysis_v1",
  "research": "analysis_workshop",
  "title": "Statistisk analyseverksted",
  "questions": [
    {
      "id": "research_analysis_1",
      "module_id": "metode",
      "stage": "Korrelasjon",
      "prompt": "Korrelasjon – Hva betyr Pearsons r = −0,8 i et datasett?",
      "options": [
        "En sterk negativ lineær sammenheng i materialet.",
        "En reduksjon på nøyaktig 80 prosent.",
        "At X nødvendigvis forårsaker Y."
      ],
      "correct": 0,
      "feedback": [
        "r beskriver retning og styrke av lineær samvariasjon.",
        "r er en enhetsløs korrelasjon, ikke prosentvis endring.",
        "Korrelasjon etablerer ikke årsak."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_2",
      "module_id": "metode",
      "stage": "Regresjon",
      "prompt": "Regresjon – En enkel regresjon gir y = 10 + 2x. Hva betyr helningen?",
      "options": [
        "Hvert observert y er nøyaktig dobbelt så stort som x.",
        "Predikert y øker med to enheter når x øker med én enhet.",
        "Korrelasjonen er 2."
      ],
      "correct": 1,
      "feedback": [
        "Regresjonen beskriver prediksjoner, ikke nødvendigvis alle observasjoner.",
        "Helningen uttrykker endring i predikert y per x-enhet.",
        "Pearsons r ligger mellom −1 og 1."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_3",
      "module_id": "metode",
      "stage": "Forklaringsgrad",
      "prompt": "Forklaringsgrad – I en enkel lineær regresjon med konstantledd er r = −0,5. Hva er R²?",
      "options": [
        "−0,25.",
        "0,50.",
        "0,25."
      ],
      "correct": 2,
      "feedback": [
        "R² er ikke negativ i denne modellen.",
        "r er ikke R².",
        "Kvadrering gir 0,25, andelen observert variasjon som modellen beskriver."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_4",
      "module_id": "metode",
      "stage": "Effektstørrelse",
      "prompt": "Effektstørrelse – To grupper har gjennomsnitt 12 og 15 og samlet standardavvik 4. Hva er Cohens d for tiltak minus kontroll?",
      "options": [
        "3,0.",
        "0,75.",
        "1,33."
      ],
      "correct": 1,
      "feedback": [
        "3 er den ustandardiserte differansen.",
        "(15 − 12)/4 = 0,75.",
        "Dette er omtrent den omvendte brøken."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_5",
      "module_id": "metode",
      "stage": "Hypotesetesting",
      "prompt": "Hypotesetesting – En forhåndsdefinert tosidig z-test med gyldige modellantakelser gir p = 0,03. Hva betyr dette?",
      "options": [
        "Nullhypotesen har 3 prosent sannsynlighet for å være sann.",
        "Tiltaket er praktisk viktig.",
        "Under nullhypotesen er sannsynligheten for en minst like ekstrem absolutt z-verdi 0,03."
      ],
      "correct": 2,
      "feedback": [
        "p er ikke sannsynligheten for hypotesen.",
        "Praktisk betydning krever vurdering av effekt og kontekst.",
        "Dette er den tosidige p-verdiens definisjon."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_6",
      "module_id": "metode",
      "stage": "Fordeling",
      "prompt": "Fordeling – Hvorfor bør to histogrammer bruke felles intervallgrenser når gruppenes fordelinger sammenlignes?",
      "options": [
        "For å gjøre frekvenser ved samme verdier sammenlignbare.",
        "For å tvinge gruppene til å få samme gjennomsnitt.",
        "For å bevise normalfordeling."
      ],
      "correct": 0,
      "feedback": [
        "Felles klasser gjør direkte sammenligning mulig; ulikt n krever også oppmerksomhet på relative frekvenser.",
        "Binning endrer ikke rådataenes gjennomsnitt.",
        "Et histogram kan ikke bevise en fordelingsmodell."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_7",
      "module_id": "metode",
      "stage": "Konstante data",
      "prompt": "Konstante data – Alle observerte y-verdier er 10, mens x varierer. Hvordan bør Pearson-korrelasjonen rapporteres?",
      "options": [
        "Som +1.",
        "Som 0 med sikkerhet.",
        "Som udefinert fordi y mangler variasjon."
      ],
      "correct": 2,
      "feedback": [
        "Ingen positiv perfekt lineær samvariasjon kan beregnes.",
        "Null korrelasjon og udefinert korrelasjon er forskjellige.",
        "Standardavviket til y er null, så korrelasjonens nevner er null."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_8",
      "module_id": "metode",
      "stage": "Nullhypotese",
      "prompt": "Nullhypotese – En tosidig test gir p = 0,20. Hva er korrekt når alfa = 0,05?",
      "options": [
        "Nullhypotesen er bevist.",
        "Nullhypotesen forkastes ikke; effektestimat og usikkerhet bør fortsatt vurderes.",
        "Studien viser at effekten er praktisk stor."
      ],
      "correct": 1,
      "feedback": [
        "Manglende forkastning er ikke bevis for null.",
        "Beslutningen må skilles fra effekten og evidensstyrken.",
        "p alene angir ikke praktisk betydning."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_analysis_9",
      "module_id": "metode",
      "stage": "Modellantakelser",
      "prompt": "Modellantakelser – Analyseverkstedets z-test bruker kjent standardavvik. Hvordan bør metoden overføres til en virkelig studie der standardavviket er ukjent?",
      "options": [
        "Vurder design og antakelser og bruk en egnet metode som tar høyde for estimert varians, for eksempel Welchs t-test ved uavhengige grupper.",
        "Bruk alltid den samme z-testen og sett standardavviket til 4.",
        "Erstatt alle analyser med korrelasjon."
      ],
      "correct": 0,
      "feedback": [
        "Valg av metode må passe data, design og usikkerhet.",
        "Et vilkårlig kjent standardavvik gir feil inferens.",
        "Korrelasjon besvarer ikke nødvendigvis spørsmålet om gruppedifferanse."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchAnalysisStatus(lab,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_analysis_v1"&&exam.research==="analysis_workshop"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&lab?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchAnalysisStatus(){return academyResearchAnalysisStatus(getAcademyResearchLabStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchAnalysisExam());}
  function renderAcademyResearchAnalysis(){
    const status=getAcademyResearchAnalysisStatus();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-analysis-detail><h3>Statistisk analyseverksted</h3><p>To separate, fiktive datasett i vilkårlige enheter. Ingen empiriske resultater eller personlige målinger. Undervisningsutkast.</p><div class="lab-controls"><label>Antall observasjoner per gruppe og i pardatasettet<select data-ra-n><option>20</option><option selected>40</option><option>80</option></select></label><label>Replikasjon<select data-ra-seed><option selected>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label></div><section><h4>Korrelasjon og regresjon</h4><div class="lab-controls"><label>Helning i modellen<select data-ra-slope><option>-1</option><option>0</option><option selected>1</option></select></label><label>Støyens standardavvik<select data-ra-noise><option>0</option><option selected>1</option><option>3</option></select></label></div><p data-ra-fit aria-live="polite"></p><div data-ra-scatter></div><p>X er fast fordelt fra −3 til 3. Y = 10 + helning × X + normalfordelt støy. r og R² beskriver det genererte materialet; korrelasjon alene etablerer ikke årsak. Ved konstant Y er r og R² udefinert; verkstedet viser da ingen regresjonsresultater.</p></section><section><h4>Gruppeanalyse og hypotesetesting</h4><div class="lab-controls"><label>Direkte effekt<select data-ra-effect><option>0</option><option selected>2</option><option>4</option></select></label><label>Kjent standardavvik<select data-ra-sigma><option>2</option><option selected>4</option><option>6</option></select></label><label>Signifikansnivå<select data-ra-alpha><option selected>0.05</option><option>0.01</option></select></label></div><p data-ra-stats aria-live="polite"></p><div data-ra-hist></div><p>Cohens d = observert differanse / samlet estimert standardavvik. Tosidig z-test av lik forventning bruker modellens kjente standardavvik og uavhengige normalfordelte observasjoner. 95 % intervall er fast uansett valgt alfa. Ved ukjent varians kreves en annen egnet metode. p er ikke sannsynligheten for at nullhypotesen er sann. Histogrammet bruker felles klassegrenser og like gruppestørrelser.</p></section><details><summary>Vis simulerte rådata</summary><p data-ra-pairs></p><p data-ra-groups></p></details><p>Ingen rådata eller innstillinger lagres.</p><button type="button" class="psychology-room-primary" data-ra-exam>${status.passed?"Repeter analyseprøven →":"Start analyseprøven →"}</button>${status.passed?'<p data-ra-proof>Analysemerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</article>`));
    bindBack();
    const get=k=>Number(document.querySelector("[data-ra-"+k+"]").value);
    const f=v=>v===null?"udefinert":v.toFixed(3).replace(".",",");
    const pv=v=>v<.001?"under 0,001":f(v);
    function update(){
      const n=get("n"),seed=get("seed"),p=researchAnalysisPairs(n,get("slope"),get("noise"),seed),raw=researchLabModel(n,get("effect"),get("sigma"),0,seed),g=researchAnalysisGroups(raw.control,raw.treatment,raw.sigma),h=researchAnalysisHistogram(raw.control,raw.treatment);
      document.querySelector("[data-ra-fit]").textContent=p.fit?"r = "+f(p.fit.r)+" · R² = "+f(p.fit.r2)+" · helning = "+f(p.fit.slope)+" · konstantledd = "+f(p.fit.intercept):"Konstant Y: korrelasjon og R² udefinert.";
      const yl=Math.min(...p.y)-.5,yh=Math.max(...p.y)+.5,px=x=>35+(x+3)/6*265,py=y=>145-(y-yl)/(yh-yl)*125;
      document.querySelector("[data-ra-scatter]").innerHTML=`<svg viewBox="0 0 340 180" style="width:100%;max-width:520px" role="img" aria-label="Punktdiagram av fiktive X og Y verdier"><path d="M35 20 V145 H300" stroke="currentColor" fill="none"/><text x="35" y="163" font-size="11" fill="currentColor">−3</text><text x="290" y="163" font-size="11" fill="currentColor">3</text><text x="308" y="145" font-size="11" fill="currentColor">X</text><text x="18" y="15" font-size="11" fill="currentColor">Y</text>${p.x.map((x,i)=>`<circle cx="${px(x)}" cy="${py(p.y[i])}" r="2.5" fill="#548ac9"/>`).join("")}${p.fit?`<line x1="35" y1="${py(p.fit.intercept-3*p.fit.slope)}" x2="300" y2="${py(p.fit.intercept+3*p.fit.slope)}" stroke="#b77928" stroke-width="2"/>`:""}</svg>`;
      document.querySelector("[data-ra-stats]").textContent="Kontroll M = "+f(g.x.mean)+", SD = "+f(g.x.sd)+" · Tiltak M = "+f(g.y.mean)+", SD = "+f(g.y.sd)+" · Differanse = "+f(g.difference)+" · d = "+f(g.d)+" · z = "+f(g.z)+" · p = "+pv(g.p)+" · 95 % KI "+f(g.lower)+" til "+f(g.upper)+" · "+(g.p<get("alpha")?"Forkast H₀":"Ikke forkast H₀");
      const top=Math.max(1,...h.a,...h.b);
      document.querySelector("[data-ra-hist]").innerHTML=`<svg viewBox="0 0 340 170" style="width:100%;max-width:520px" role="img" aria-label="Histogram, felles intervaller, kontroll og tiltak"><path d="M30 20 V125 H318" stroke="currentColor" fill="none"/>${h.a.map((v,i)=>`<rect x="${31+i*36}" y="${125-v/top*100}" width="16" height="${v/top*100}" fill="#548ac9"/><rect x="${47+i*36}" y="${125-h.b[i]/top*100}" width="16" height="${h.b[i]/top*100}" fill="#b77928"/>`).join("")}<text x="30" y="142" font-size="10" fill="currentColor">${f(h.lo)}</text><text x="318" y="142" text-anchor="end" font-size="10" fill="currentColor">${f(h.hi)}</text><text x="30" y="12" font-size="10" fill="currentColor">${top}</text><rect x="30" y="153" width="10" height="10" fill="#548ac9"/><text x="44" y="162" font-size="10" fill="currentColor">Kontroll</text><rect x="130" y="153" width="10" height="10" fill="#b77928"/><text x="144" y="162" font-size="10" fill="currentColor">Tiltak</text></svg>`;
      document.querySelector("[data-ra-pairs]").textContent=p.x.map((x,i)=>"("+f(x)+"; "+f(p.y[i])+")").join(" ");
      document.querySelector("[data-ra-groups]").textContent="Kontroll: "+raw.control.map(f).join("; ")+" · Tiltak: "+raw.treatment.map(f).join("; ");
    }
    document.querySelectorAll("[data-research-analysis-detail] select").forEach(s=>s.addEventListener("change",update));
    document.querySelector("[data-ra-exam]")?.addEventListener("click",()=>renderAcademyExam(academyResearchAnalysisExam(),"research-analysis"));
    update();
  }
  function academyResearchQualitativeData(){return {
  "question": "Hvordan beskriver voksne studenter erfaringene med å øve ved gjenhenting og gjenlesing?",
  "codes": [
    {
      "id": "effort",
      "title": "Opplevd anstrengelse",
      "description": "Krevende gjenhenting, frustrasjon eller mental innsats."
    },
    {
      "id": "insight",
      "title": "Synliggjøring av kunnskapshull",
      "description": "Å oppdage hva en kan eller ikke kan."
    },
    {
      "id": "security",
      "title": "Trygghet og vurderingspress",
      "description": "Frykt for feil, eksponering eller rom for å prøve."
    },
    {
      "id": "agency",
      "title": "Selvbestemmelse og tilpasning",
      "description": "Å regulere egen øving, tempo og strategi."
    },
    {
      "id": "context",
      "title": "Praktiske rammer",
      "description": "Tid, sted, ressurser og andre situasjonsbetingelser."
    },
    {
      "id": "familiarity",
      "title": "Gjenkjennelse og mestringsopplevelse",
      "description": "Opplevd flyt, fortrolighet eller tro på egen mestring."
    }
  ],
  "excerpts": [
    {
      "id": "q01",
      "speaker": "A",
      "quote": "Da jeg lukket boka, merket jeg hvor mye jeg egentlig ikke kunne. Det var frustrerende, men da visste jeg hva jeg måtte øve på.",
      "examples": {
        "effort": "Frustrasjonen er eksplisitt.",
        "insight": "Kunnskapshullene blir synlige.",
        "agency": "Utsagnet beskriver også hvordan innsikten kan styre videre øving."
      },
      "alternative": "Anstrengelsen kan fortolkes som nyttig tilbakemelding, men også som en belastning."
    },
    {
      "id": "q02",
      "speaker": "B",
      "quote": "Når vi måtte svare foran alle, tenkte jeg mer på å unngå feil enn på stoffet. Alene hjemme fungerte det bedre.",
      "examples": {
        "security": "Frykt for offentlig feil er sentral.",
        "context": "Sted og sosial situasjon varierer."
      },
      "alternative": "Forskjellen kan handle om vurderingspress eller andre forskjeller mellom øvingsmiljøene."
    },
    {
      "id": "q03",
      "speaker": "C",
      "quote": "Jeg liker å lese teksten flere ganger. Da kjennes alt kjent, selv om jeg noen ganger står fast når jeg skal forklare den.",
      "examples": {
        "familiarity": "Gjenkjennelse beskrives direkte.",
        "insight": "Utsagnet skiller opplevd fortrolighet fra evnen til å forklare."
      },
      "alternative": "Fortrolighet kan gi motivasjon, men er ikke nødvendigvis et sikkert tegn på varig læring."
    },
    {
      "id": "q04",
      "speaker": "D",
      "quote": "Etter jobb har jeg bare tjue minutter. Da velger jeg det jeg rekker, selv om det ikke alltid er den metoden jeg helst vil bruke.",
      "examples": {
        "context": "Tid er en uttrykt begrensning.",
        "agency": "Metodevalg tilpasses tilgjengelig tid."
      },
      "alternative": "Valget kan handle om praktisk gjennomførbarhet fremfor vurdering av metodens kvalitet."
    },
    {
      "id": "q05",
      "speaker": "A",
      "quote": "Da vi fikk velge spørsmål selv, ble det lettere å starte. Jeg begynte med de enkle og tok de vanskelige etterpå.",
      "examples": {
        "agency": "Deltakeren velger rekkefølge og vanskelighetsgrad.",
        "effort": "Anstrengelse reguleres gjennom gradvis øving."
      },
      "alternative": "Selvbestemmelse kan understøtte deltakelse, men strategien kan også utsette krevende materiale."
    },
    {
      "id": "q06",
      "speaker": "E",
      "quote": "Jeg syntes gjenhenting var morsomt med en gang. Det var ikke frustrerende for meg, selv når jeg svarte feil.",
      "examples": {
        "familiarity": "Utsagnet uttrykker en positiv mestringsnær opplevelse, men ikke målt læring.",
        "security": "Feil beskrives uten uttrykt frykt.",
        "effort": "Utsagnet nyanserer antakelsen om at anstrengelse alltid oppleves negativt."
      },
      "alternative": "Dette er et viktig moteksempel til en fortolkning om at gjenhenting nødvendigvis oppleves frustrerende."
    }
  ],
  "themes": [
    {
      "id": "productive",
      "title": "Å gjøre usikkerhet produktiv",
      "interpretation": "Vansker kan gi informasjon om hva som bør øves videre, men verdien avhenger av hvordan feil oppleves.",
      "evidence": [
        "q01",
        "q03",
        "q05",
        "q06"
      ],
      "tension": "E opplever ikke frustrasjon; anstrengelse og ubehag er ikke det samme."
    },
    {
      "id": "conditions",
      "title": "Læringsstrategier formes av handlingsrom",
      "interpretation": "Tid, sosial trygghet og kontroll over øvingen kan forme hvilke strategier som er gjennomførbare.",
      "evidence": [
        "q02",
        "q04",
        "q05"
      ],
      "tension": "Utsagnene gir ikke grunnlag for å rangere betydningen av tid, trygghet og selvbestemmelse."
    },
    {
      "id": "mastery",
      "title": "Mestringsfølelse og faktisk kunnskap kan skille lag",
      "interpretation": "Opplevd fortrolighet og motivasjon kan stå i et spenningsforhold til evnen til selvstendig gjenhenting.",
      "evidence": [
        "q01",
        "q03",
        "q06"
      ],
      "tension": "Ingen prestasjonsdata inngår; en kan ikke konkludere om faktisk læringsutbytte."
    }
  ]
};}
  function researchQualitativeSelection(dataset,selected){
 const codeIds=new Set(dataset.codes.map(c=>c.id)),ids=new Set(dataset.excerpts.map(e=>e.id));
 if(!selected||typeof selected!=="object"||Array.isArray(selected)||Object.keys(selected).some(id=>!ids.has(id)))return null;
 const rows=dataset.excerpts.map(e=>{
   const chosen=selected[e.id]||[];
   if(!Array.isArray(chosen)||new Set(chosen).size!==chosen.length||chosen.some(c=>!codeIds.has(c)))return null;
   return {id:e.id,chosen:[...chosen],notes:chosen.map(c=>({code:c,example:e.examples[c]||"Denne koblingen er ikke belyst av eksempelanalysen. Undersøk om du kan begrunne den i utdraget og forskningsspørsmålet."}))};
 });
 if(rows.some(r=>!r))return null;
 return {rows,covered:rows.filter(r=>r.chosen.length).length,counts:dataset.codes.map(c=>({id:c.id,count:rows.filter(r=>r.chosen.includes(c.id)).length}))};
}
  function academyResearchQualitativeExam(){return {
  "id": "research_qualitative_lab_v1",
  "research": "qualitative_lab",
  "title": "Kvalitativt forskningslaboratorium",
  "questions": [
    {
      "id": "research_qualitative_lab_1",
      "module_id": "metode",
      "stage": "Koding",
      "prompt": "Koding – Hva skiller en kode fra et analytisk tema i refleksiv tematisk analyse?",
      "options": [
        "En kode betegner et relevant meningsaspekt, mens et tema organiserer et bredere mønster rundt en samlende idé.",
        "Et tema er alltid bare den mest brukte koden.",
        "En kode og et tema må ha samme ordlyd."
      ],
      "correct": 0,
      "feedback": [
        "Koder kan inngå i utviklingen av flere temaer.",
        "Hyppighet alene avgjør ikke analytisk betydning.",
        "De har ulike analytiske funksjoner."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_2",
      "module_id": "metode",
      "stage": "Semantisk nivå",
      "prompt": "Semantisk nivå – Utsagnet «Etter jobb har jeg bare tjue minutter» får koden «begrenset øvingstid». Hvilket nivå er dette hovedsakelig?",
      "options": [
        "En klinisk diagnose.",
        "En semantisk kode nær det uttrykte innholdet.",
        "En statistisk årsaksmodell."
      ],
      "correct": 1,
      "feedback": [
        "Utsagnet er ikke diagnostisk informasjon.",
        "Koden ligger tett på utsagnets eksplisitte betydning.",
        "Det er kvalitativ fortolkning, ikke statistisk modellering."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_3",
      "module_id": "metode",
      "stage": "Latent fortolkning",
      "prompt": "Latent fortolkning – En forsker tolker frykt for å svare foran andre som uttrykk for vurderingsnormer. Hva bør forskeren gjøre?",
      "options": [
        "Presentere fortolkningen som deltakerens direkte utsagn.",
        "Behandle fortolkningen som en bevist årsak.",
        "Begrunne fortolkningen i materialet og teorien, og skille den fra det som eksplisitt ble sagt."
      ],
      "correct": 2,
      "feedback": [
        "Forskerens slutning er ikke et direkte sitat.",
        "Materialet etablerer ikke en kausal mekanisme.",
        "Latent fortolkning krever eksplisitt analytisk begrunnelse."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_4",
      "module_id": "metode",
      "stage": "Flertydighet",
      "prompt": "Flertydighet – Ett utsagn beskriver både frustrasjon og oppdagelse av kunnskapshull. Hvordan kan det kodes?",
      "options": [
        "Med flere begrunnede koder dersom de er relevante for spørsmålet.",
        "Med nøyaktig én kode i all tematisk analyse.",
        "Bare med en kode som støtter forskerens forventning."
      ],
      "correct": 0,
      "feedback": [
        "Samme utdrag kan bære flere meningsaspekter.",
        "Én universell koderegel finnes ikke.",
        "Selektiv koding kan snevre inn fortolkningen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_5",
      "module_id": "metode",
      "stage": "Moteksempel",
      "prompt": "Moteksempel – En student beskriver gjenhenting som morsomt, ikke frustrerende. Hvordan bør dette håndteres i et tema om opplevd anstrengelse?",
      "options": [
        "Fjern utsagnet slik at temaet blir mer ensartet.",
        "Undersøk hvordan utsagnet nyanserer eller utfordrer temaets avgrensning.",
        "Regn det som en målefeil."
      ],
      "correct": 1,
      "feedback": [
        "Uventede utsagn kan være analytisk viktige.",
        "Temaet bør vurderes mot variasjon i materialet.",
        "Avvik er ikke automatisk feil."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_6",
      "module_id": "metode",
      "stage": "Refleksivitet",
      "prompt": "Refleksivitet – Forskeren foretrekker selv aktiv gjenhenting. Hva er et godt refleksivt grep?",
      "options": [
        "Anta at preferansen ikke har betydning.",
        "Erstatt all fortolkning med frekvenstelling.",
        "Synliggjør forventningen, vurder dens betydning for kodingen og undersøk alternative lesninger."
      ],
      "correct": 2,
      "feedback": [
        "Forskerens posisjon kan forme analysen.",
        "Frekvens alene løser ikke fortolkningsspørsmålet.",
        "Refleksivitet undersøker forskerens rolle i kunnskapsproduksjonen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_7",
      "module_id": "metode",
      "stage": "Temautvikling",
      "prompt": "Temautvikling – Tre koder gjelder tid, offentlig feil og mulighet til å velge spørsmål. Hvilken tematisk syntese har en samlende idé?",
      "options": [
        "Handlingsrom former hvilke læringsstrategier som er mulige.",
        "Tre ting deltakerne nevnte.",
        "Alle læringsstrategier er identiske."
      ],
      "correct": 0,
      "feedback": [
        "Temaet knytter kodene til en felles meningsdimensjon.",
        "En emneliste er ikke nødvendigvis et analytisk tema.",
        "Materialet støtter ikke en slik universell påstand."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_8",
      "module_id": "metode",
      "stage": "Metodekonsistens",
      "prompt": "Metodekonsistens – I refleksiv tematisk analyse etter Braun og Clarke, hva er rollen til en annen analytiker?",
      "options": [
        "Alltid beregne Cohen's kappa og kreve enighet.",
        "Bruke dialog til å undersøke antakelser og utvikle fortolkninger, uten å kreve én objektivt riktig koding.",
        "Bare kopiere første analytikers koder."
      ],
      "correct": 1,
      "feedback": [
        "Enighetsmåling er ikke et generelt kvalitetskrav i denne tilnærmingen.",
        "Dialog kan utvide og utfordre analysen.",
        "Kopiering erstatter ikke refleksjon."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_qualitative_lab_9",
      "module_id": "metode",
      "stage": "Overførbarhet",
      "prompt": "Overførbarhet – Hva kan seks konstruerte intervjuutdrag fra fem fiktive personer brukes til?",
      "options": [
        "Beregne andelen voksne som foretrekker gjenhenting.",
        "Dokumentere at en metode gir bedre læring.",
        "Øve på analytiske valg og begrunnelse, uten å presentere materialet som empirisk evidens."
      ],
      "correct": 2,
      "feedback": [
        "Materialet er ikke et representativt utvalg.",
        "Ingen faktiske læringsresultater er målt.",
        "Simuleringen trener metode, ikke empiriske slutninger."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchQualitativeStatus(analysis,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_qualitative_lab_v1"&&exam.research==="qualitative_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&analysis?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchQualitativeStatus(){return academyResearchQualitativeStatus(getAcademyResearchAnalysisStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchQualitativeExam());}
  function renderAcademyResearchQualitative(){
    const status=getAcademyResearchQualitativeStatus(),d=academyResearchQualitativeData();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-qualitative-detail><h3>Kvalitativt forskningslaboratorium</h3><p>Fiktive intervjuutdrag fra fem oppdiktede personer. Ingen faktiske forskningsdata. Undervisningsutkast inspirert av refleksiv tematisk analyse.</p><h4>Forskningsspørsmål</h4><p>${escapeHtml(d.question)}</p><p>Les alle utdragene før du koder. Velg én eller flere mulige koder per utdrag. Kodelisten er et pedagogisk stillas, ikke en uttømmende kodebok eller en fasit. En virkelig refleksiv analyse kan utvikle og revidere egne koder og temaer.</p><details><summary>Eksempler på kodebetydninger</summary>${d.codes.map(c=>`<p><strong>${escapeHtml(c.title)}</strong> – ${escapeHtml(c.description)}</p>`).join("")}</details><section><h4>Intervjuverksted</h4>${d.excerpts.map(e=>`<fieldset class="psychology-room-question" data-rq-excerpt="${e.id}"><legend>Utdrag ${e.id} · person ${e.speaker}</legend><blockquote>${escapeHtml(e.quote)}</blockquote>${d.codes.map(c=>`<label><input type="checkbox" data-rq-code="${c.id}"> ${escapeHtml(c.title)}</label>`).join("")}<div data-rq-feedback aria-live="polite"></div></fieldset>`).join("")}</section><section><h4>Kodingsoversikt</h4><p data-rq-progress role="status"></p><div data-rq-counts></div><p>Antall kodede utdrag beskriver bare egne valg. Frekvens avgjør ikke tematisk betydning.</p><button type="button" class="psychology-room-back" data-rq-reset>Nullstill øvingskoding</button></section><section><h4>Temautvikling og konkurrerende fortolkninger</h4><p>Tre mulige, ikke uttømmende tematiske synteser. Undersøk sammenheng og moteksempler.</p><label>Velg eksempeltema<select data-rq-theme>${d.themes.map(t=>`<option value="${t.id}">${escapeHtml(t.title)}</option>`).join("")}</select></label><div data-rq-theme-result aria-live="polite"></div><label>Vis refleksivt perspektiv<select data-rq-lens><option value="learning">Læring og kunnskap</option><option value="social">Sosiale rammer og makt</option><option value="agency">Selvbestemmelse</option></select></label><p data-rq-reflection></p><p>Reflekter over hvilke antakelser som styrer din analyse og hvilke utdrag som utfordrer den. Ingen notater, valg eller data lagres.</p></section><p>Metodegrunnlag: Braun og Clarke, <a href="https://www.thematicanalysis.net/faqs/" target="_blank" rel="noopener noreferrer">Thematic Analysis FAQ</a>; Byrne (2022), <a href="https://doi.org/10.1007/s11135-021-01182-y" target="_blank" rel="noopener noreferrer">eksempel på refleksiv tematisk analyse</a>.</p><button type="button" class="psychology-room-primary" data-rq-exam>${status.passed?"Repeter kvalitativ prøve →":"Start kvalitativ prøve →"}</button>${status.passed?'<p data-rq-proof>Kvalitativt forskningsmerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</article>`));
    bindBack();
    function update(){
      const fields=[...document.querySelectorAll("[data-rq-excerpt]")],selection=Object.fromEntries(fields.map(f=>[f.dataset.rqExcerpt,[...f.querySelectorAll("[data-rq-code]:checked")].map(c=>c.dataset.rqCode)])),r=researchQualitativeSelection(d,selection);
      if(!r)return;
      fields.forEach((field,i)=>{const e=d.excerpts[i],row=r.rows[i];field.querySelector("[data-rq-feedback]").innerHTML=row.chosen.length?`<p>${row.notes.map(n=>escapeHtml(d.codes.find(c=>c.id===n.code).title+": "+n.example)).join(" · ")}</p><p>Alternativ lesning: ${escapeHtml(e.alternative)}</p>`:"";});
      document.querySelector("[data-rq-progress]").textContent=r.covered+" av "+d.excerpts.length+" utdrag kodet";
      document.querySelector("[data-rq-counts]").innerHTML=r.counts.map(c=>`<p>${escapeHtml(d.codes.find(x=>x.id===c.id).title)}: ${c.count}</p>`).join("");
    }
    function theme(){
      const t=d.themes.find(t=>t.id===document.querySelector("[data-rq-theme]").value);
      document.querySelector("[data-rq-theme-result]").innerHTML=`<p>${escapeHtml(t.interpretation)}</p>${t.evidence.map(id=>{const e=d.excerpts.find(x=>x.id===id);return `<blockquote>${id} · ${escapeHtml(e.quote)}</blockquote>`;}).join("")}<p><strong>Nyansering:</strong> ${escapeHtml(t.tension)}</p>`;
      const lens=document.querySelector("[data-rq-lens]").value;
      document.querySelector("[data-rq-reflection]").textContent={learning:"En læringsteoretisk lesning kan fremheve kunnskapshull og fortrolighet. Hva kan den overse om tid og sosial trygghet?",social:"En sosial lesning kan fremheve vurderingspress og praktiske vilkår. Hva kan den overse om opplevd mestring?",agency:"En selvbestemmelseslesning kan fremheve valgmuligheter. Hva kan den overse om institusjonelle og tidsmessige begrensninger?"}[lens];
    }
    document.querySelectorAll("[data-rq-code]").forEach(c=>c.addEventListener("change",update));
    document.querySelector("[data-rq-reset]").addEventListener("click",()=>{document.querySelectorAll("[data-rq-code]").forEach(c=>c.checked=false);update();});
    document.querySelector("[data-rq-theme]").addEventListener("change",theme);
    document.querySelector("[data-rq-lens]").addEventListener("change",theme);
    document.querySelector("[data-rq-exam]").addEventListener("click",()=>renderAcademyExam(academyResearchQualitativeExam(),"research-qualitative"));
    update();theme();
  }
  function academyResearchMixedData(){return {
  "designs": [
    {
      "id": "convergent",
      "title": "Konvergent design",
      "order": "KVANT + KVAL → integrasjon",
      "description": "Samle og analysere kvantitative og kvalitative data i samme overordnede fase, og sammenstill resultatene etter separate analyser.",
      "question": "Hvordan stemmer målte resultater og erfaringer overens?"
    },
    {
      "id": "explanatory",
      "title": "Forklarende sekvensielt design",
      "order": "KVANT → kval → integrasjon",
      "description": "Start med kvantitative resultater. Bruk dem til å velge relevante oppfølgingsspørsmål og deltakere for en kvalitativ utdyping.",
      "question": "Hvordan kan oppfølgingsintervjuer belyse et uventet statistisk mønster?"
    },
    {
      "id": "exploratory",
      "title": "Utforskende sekvensielt design",
      "order": "KVAL → kvant → integrasjon",
      "description": "Utvikle begreper eller hypoteser fra kvalitativt materiale, og undersøk dem i en etterfølgende kvantitativ fase.",
      "question": "Hvordan kan foreløpige temaer informere utvikling og utprøving av et måleinstrument?"
    }
  ],
  "relations": [
    {
      "id": "convergence",
      "title": "Sammenfall",
      "description": "Funnene peker i lignende retning om et sammenlignbart fenomen."
    },
    {
      "id": "complementarity",
      "title": "Komplementaritet",
      "description": "Funnene belyser ulike sider ved fenomenet og kan utdype hverandre."
    },
    {
      "id": "dissonance",
      "title": "Motstrid",
      "description": "Funnene trekker tilsynelatende i ulike retninger; undersøk måling, utvalg, tidspunkt og kontekst."
    },
    {
      "id": "silence",
      "title": "Manglende dekning",
      "description": "En datakilde belyser ikke påstanden; fravær av informasjon er ikke et motfunn."
    }
  ],
  "rows": [
    {
      "id": "m01",
      "topic": "Kunnskapshull",
      "quant": "I et fiktivt spørreskjema oppgir 28 av 40 studenter at gjenhenting gjør kunnskapshull synlige.",
      "qual": "«Da jeg lukket boka, oppdaget jeg hva jeg ikke kunne.»",
      "relation": "convergence",
      "why": "Begge funnene gjelder opplevd synliggjøring av kunnskapshull. De beviser ikke bedre prøveresultater.",
      "limit": "Et konstruert spørreskjema og ett utdrag gir ikke grunnlag for generalisering."
    },
    {
      "id": "m02",
      "topic": "Læring og gjennomførbarhet",
      "quant": "I et fiktivt eksperiment er observert differanse etter én uke +3 poeng, 95 % KI −1 til 7.",
      "qual": "«Etter jobb har jeg bare tjue minutter. Jeg velger det jeg rekker.»",
      "relation": "complementarity",
      "why": "Resultatet gjelder prestasjon, mens intervjuet belyser praktiske vilkår for metodevalg.",
      "limit": "Intervjuet forklarer ikke nødvendigvis differansen; intervallet viser usikkerhet."
    },
    {
      "id": "m03",
      "topic": "Vurderingspress",
      "quant": "På en fiktiv fempunktsskala (høyere = mer press) rapporterer den samme gruppen gjennomsnitt 2 etter muntlig øving og 3 etter individuell øving.",
      "qual": "To oppdiktede deltakere fra gruppen beskriver mer press ved muntlig øving enn alene.",
      "relation": "dissonance",
      "why": "Gruppens gjennomsnitt og disse individuelle erfaringene peker i ulike retninger. Variasjon kan forklare forskjellen uten at noen datakilde er feil.",
      "limit": "Undersøk individuelle forskjeller, måletidspunkt, formuleringer og hvem som ble intervjuet."
    },
    {
      "id": "m04",
      "topic": "Varig læring",
      "quant": "Et fiktivt eksperiment måler kunnskap etter én uke, men ikke etter seks måneder.",
      "qual": "Intervjuene inneholder ingen beskrivelser av kunnskap etter seks måneder.",
      "relation": "silence",
      "why": "Ingen av datakildene belyser varig læring etter seks måneder.",
      "limit": "Det er ikke grunnlag for å konkludere om effekt eller fravær av effekt på dette tidspunktet."
    }
  ]
};}
  function researchMixedSelection(dataset,selected){
 const ids=new Set(dataset.rows.map(r=>r.id)),relations=new Set(dataset.relations.map(r=>r.id));
 if(!selected||typeof selected!=="object"||Array.isArray(selected)||Object.keys(selected).some(k=>!ids.has(k)))return null;
 const rows=dataset.rows.map(r=>{const chosen=selected[r.id]||"";if(chosen&&!relations.has(chosen))return null;return {id:r.id,chosen,match:chosen?chosen===r.relation:null,why:r.why,limit:r.limit};});
 if(rows.some(r=>!r))return null;
 return {rows,covered:rows.filter(r=>r.chosen).length,matched:rows.filter(r=>r.match===true).length};
}
  function academyResearchMixedExam(){return {
  "id": "research_mixed_v1",
  "research": "mixed_methods",
  "title": "Mixed Methods-laboratorium",
  "questions": [
    {
      "id": "research_mixed_1",
      "module_id": "metode",
      "stage": "Integrasjon",
      "prompt": "Integrasjon – Hva kjennetegner et Mixed Methods-design?",
      "options": [
        "Kvantitative og kvalitative tilnærminger integreres for å besvare et forskningsspørsmål.",
        "Det holder å bruke to statistiske tester.",
        "Intervjuer må alltid komme før spørreskjema."
      ],
      "correct": 0,
      "feedback": [
        "Integrasjon er sentral; det er ikke nok å samle ulike datatyper.",
        "To kvantitative analyser gir ikke alene Mixed Methods.",
        "Rekkefølgen avhenger av designet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_2",
      "module_id": "metode",
      "stage": "Konvergent design",
      "prompt": "Konvergent design – En studie analyserer spørreskjema og intervjuer i samme fase og sammenstiller dem etterpå. Hvilket design passer best?",
      "options": [
        "Utforskende sekvensielt.",
        "Konvergent.",
        "Bare et randomisert eksperiment."
      ],
      "correct": 1,
      "feedback": [
        "Utforskende sekvensielt begynner med kvalitativ utforsking som informerer kvantitativ fase.",
        "Parallelle faser med integrasjon er typisk konvergent.",
        "Randomisering beskriver et annet designaspekt."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_3",
      "module_id": "metode",
      "stage": "Forklarende sekvens",
      "prompt": "Forklarende sekvens – En uventet gruppedifferanse fører til målrettede oppfølgingsintervjuer. Hva beskriver dette best?",
      "options": [
        "En ren fenomenologisk studie.",
        "Utforskende sekvensielt design.",
        "Forklarende sekvensielt design."
      ],
      "correct": 2,
      "feedback": [
        "En kvantitativ fase inngår også.",
        "Her begynner forskeren med kvantitative resultater.",
        "Intervjuene utdyper resultatene fra første fase."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_4",
      "module_id": "metode",
      "stage": "Utforskende sekvens",
      "prompt": "Utforskende sekvens – Et prosjekt bruker intervjutemaer til å utvikle og deretter undersøke et spørreskjema. Hva er designet?",
      "options": [
        "Utforskende sekvensielt.",
        "Konvergent med uavhengige analyser.",
        "Forklarende sekvensielt."
      ],
      "correct": 0,
      "feedback": [
        "Kvalitativ utforsking informerer den kvantitative fasen.",
        "Fasene bygger her direkte på hverandre.",
        "Forklarende sekvens begynner vanligvis kvantitativt."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_5",
      "module_id": "metode",
      "stage": "Sammenstillingsmatrise",
      "prompt": "Sammenstillingsmatrise – Hva er hovedformålet med en joint display?",
      "options": [
        "Erstatte alle primæranalyser.",
        "Koble relevante kvalitative og kvantitative funn slik at sammenfall, ulikheter og integrerte slutninger blir synlige.",
        "Tvinge datakildene til å gi samme resultat."
      ],
      "correct": 1,
      "feedback": [
        "Matrisen bygger på, ikke erstatter, primæranalysene.",
        "Sammenstillingen støtter integrasjon.",
        "Motstrid kan gi viktig ny innsikt."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_6",
      "module_id": "metode",
      "stage": "Komplementaritet",
      "prompt": "Komplementaritet – En prøve måler hukommelse, mens intervjuer belyser tidsbegrensninger ved øving. Hva er den best begrunnede relasjonen?",
      "options": [
        "Direkte motstrid.",
        "Full bekreftelse av samme påstand.",
        "Komplementaritet, fordi kildene belyser ulike sider."
      ],
      "correct": 2,
      "feedback": [
        "Funnene sier ikke det motsatte om samme utfall.",
        "De måler ikke samme fenomen direkte.",
        "De kan utdype et bredere forskningsspørsmål."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_7",
      "module_id": "metode",
      "stage": "Motstrid",
      "prompt": "Motstrid – Gjennomsnitt og enkelte individuelle utsagn peker i ulike retninger om vurderingspress. Hva er et godt neste steg?",
      "options": [
        "Undersøke variasjon, sammenlignbarhet og mulige forklaringer, og rapportere spenningen.",
        "Fjerne intervjuene.",
        "Gjennomsnittliggjøre intervjusitatene uten kodingsgrunnlag."
      ],
      "correct": 0,
      "feedback": [
        "Motstrid krever metodisk undersøkelse, ikke automatisk avvisning.",
        "Selektiv utelatelse gir et misvisende bilde.",
        "Ulike datatyper kan ikke slås sammen vilkårlig."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_8",
      "module_id": "metode",
      "stage": "Manglende dekning",
      "prompt": "Manglende dekning – Verken spørreskjema eller intervjuer inneholder informasjon om et seksmånedersutfall. Hva er riktig?",
      "options": [
        "Begge kilder beviser null effekt.",
        "Konkludere med at dette utfallet ikke er belyst.",
        "Intervjuene motsier spørreskjemaet."
      ],
      "correct": 1,
      "feedback": [
        "Ingen måling er ikke bevis for null effekt.",
        "Manglende dekning må rapporteres som begrensning.",
        "Det foreligger ikke motstridende funn."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_mixed_9",
      "module_id": "metode",
      "stage": "Integrert slutning",
      "prompt": "Integrert slutning – En studie har upresis kvantitativ effekt og intervjuer om opplevd nytte. Hva er forsvarlig?",
      "options": [
        "Intervjuene gjør effekten statistisk signifikant.",
        "Opplevd nytte beviser årsakssammenheng.",
        "Beholde usikkerheten i effektestimatet og bruke intervjuene til å belyse erfaringer og mulige hypoteser."
      ],
      "correct": 2,
      "feedback": [
        "Kvalitative funn endrer ikke p-verdien.",
        "Opplevelser alene etablerer ikke effekt.",
        "Integrasjonen bør bevare begge datakildenes begrensninger."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchMixedStatus(qualitative,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_mixed_v1"&&exam.research==="mixed_methods"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&qualitative?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchMixedStatus(){return academyResearchMixedStatus(getAcademyResearchQualitativeStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchMixedExam());}
  function renderAcademyResearchMixed(){
    const status=getAcademyResearchMixedStatus(),d=academyResearchMixedData();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-mixed-detail><h3>Mixed Methods-laboratorium</h3><p>Undervisningsutkast. Alle tall og intervjuer er konstruerte. Radene illustrerer forskjellige delspørsmål i et fiktivt læringsprosjekt, ikke faktiske empiriske resultater.</p><section><h4>Velg forskningsdesign</h4><label>Metoderekkefølge<select data-rm-design>${d.designs.map(x=>`<option value="${x.id}">${escapeHtml(x.title)}</option>`).join("")}</select></label><div data-rm-design-result aria-live="polite"></div><p>Designvalget endrer den pedagogiske beskrivelsen, ikke de faste eksempeldataene nedenfor.</p></section><section><h4>Sammenstillingsmatrise (joint display)</h4><p>Sammenlign datakildene innen hvert delspørsmål. Klassifiseringen er et undervisningseksempel: i faktisk forskning må integrerte fortolkninger begrunnes og kan være flertydige.</p><details><summary>Integrasjonskategorier</summary>${d.relations.map(r=>`<p><strong>${escapeHtml(r.title)}</strong> – ${escapeHtml(r.description)}</p>`).join("")}</details><div style="display:grid;gap:12px;min-width:0">${d.rows.map(r=>`<fieldset class="psychology-room-question" data-rm-row="${r.id}" style="min-width:0;overflow-wrap:anywhere"><legend>${escapeHtml(r.topic)}</legend><p><strong>Kvantitativt funn:</strong> ${escapeHtml(r.quant)}</p><p><strong>Kvalitativt funn:</strong> ${escapeHtml(r.qual)}</p><label>Relasjon for ${escapeHtml(r.topic)}<select data-rm-relation style="max-width:100%"><option value="">Velg</option>${d.relations.map(x=>`<option value="${x.id}">${escapeHtml(x.title)}</option>`).join("")}</select></label><div data-rm-feedback aria-live="polite"></div></fieldset>`).join("")}</div><p data-rm-progress role="status"></p><button type="button" class="psychology-room-back" data-rm-reset>Nullstill matrisen</button></section><section><h4>Integrert slutning</h4><p data-rm-synthesis>Velg en relasjon i alle fire rader for å vise eksempel på en samlet fortolkning.</p><p>Ingen enkelt datakilde får automatisk forrang. Integrasjonen må ta hensyn til både kvantitativ usikkerhet og kvalitativ kontekst. Ingen øvingssvar eller data lagres.</p></section><section style="min-width:0"><h4>Metodeprøve</h4><button type="button" class="psychology-room-primary" data-rm-exam>${status.passed?"Repeter metodeprøven →":"Start metodeprøven →"}</button>${status.passed?'<p data-rm-proof>Mixed Methods-merke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</section></article>`));
    bindBack();
    function design(){const v=d.designs.find(x=>x.id===document.querySelector("[data-rm-design]").value);document.querySelector("[data-rm-design-result]").innerHTML=`<p><strong>${escapeHtml(v.order)}</strong></p><p>${escapeHtml(v.description)}</p><p>${escapeHtml(v.question)}</p>`;}
    function update(){
      const fields=[...document.querySelectorAll("[data-rm-row]")],selected=Object.fromEntries(fields.map(f=>[f.dataset.rmRow,f.querySelector("[data-rm-relation]").value])),v=researchMixedSelection(d,selected);
      if(!v)return;
      fields.forEach((field,i)=>{const row=v.rows[i],r=d.rows[i];field.querySelector("[data-rm-feedback]").innerHTML=row.chosen?`<p>${row.match?"Samsvarer med eksempelanalysen.":"Eksempelanalysen velger "+escapeHtml(d.relations.find(x=>x.id===r.relation).title)+"."} ${escapeHtml(row.why)}</p><p><strong>Begrensning:</strong> ${escapeHtml(row.limit)}</p>`:"";});
      document.querySelector("[data-rm-progress]").textContent=v.covered+" av "+d.rows.length+" rader vurdert";
      document.querySelector("[data-rm-synthesis]").textContent=v.covered===d.rows.length?"Eksempel: Gjenhenting kan synliggjøre kunnskapshull, men det observerte prestasjonsestimatet er usikkert. Tid og vurderingspress varierer og kan belyse gjennomførbarheten. Motstridende erfaringer bør undersøkes, og seksmånedersutfall er ikke belyst. Dette er en fortolkning av fiktive data, ikke empirisk evidens.":"Velg en relasjon i alle fire rader for å vise eksempel på en samlet fortolkning.";
    }
    document.querySelector("[data-rm-design]").addEventListener("change",design);
    document.querySelectorAll("[data-rm-relation]").forEach(s=>s.addEventListener("change",update));
    document.querySelector("[data-rm-reset]").addEventListener("click",()=>{document.querySelectorAll("[data-rm-relation]").forEach(s=>s.value="");update();});
    document.querySelector("[data-rm-exam]").addEventListener("click",()=>renderAcademyExam(academyResearchMixedExam(),"research-mixed"));
    design();update();
  }
  function researchPsychometricModel(reverse,weak,omit){
 if(typeof reverse!=="boolean"||typeof weak!=="boolean"||typeof omit!=="boolean")return null;
 const raw=[[1,1,5,2],[1,2,4,1],[2,2,4,2],[2,3,3,3],[3,3,3,3],[4,3,2,4],[4,5,1,4],[5,5,1,5]];
 const unrelated=[4,1,5,2,4,1,5,2];
 const active=omit?[0,1,2]:[0,1,2,3];
 const scored=raw.map((row,i)=>active.map(j=>j===2&&reverse?6-row[j]:j===3&&weak?unrelated[i]:row[j]));
 const variance=a=>{const m=a.reduce((s,v)=>s+v,0)/a.length;return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1);};
 const corr=(a,b)=>{const ma=a.reduce((s,v)=>s+v,0)/a.length,mb=b.reduce((s,v)=>s+v,0)/b.length,sa=variance(a),sb=variance(b);return sa>0&&sb>0?Math.max(-1,Math.min(1,a.reduce((s,v,i)=>s+(v-ma)*(b[i]-mb),0)/(a.length-1)/Math.sqrt(sa*sb))):null;};
 const totals=scored.map(row=>row.reduce((s,v)=>s+v,0)),k=active.length,totalVariance=variance(totals);
 const itemVariance=active.map((_,j)=>variance(scored.map(row=>row[j])));
 const alpha=totalVariance>0?k/(k-1)*(1-itemVariance.reduce((s,v)=>s+v,0)/totalVariance):null;
 const itemTotal=active.map((id,j)=>({id,r:corr(scored.map(row=>row[j]),scored.map((row,i)=>totals[i]-row[j]))}));
 return {raw:raw.map((row,i)=>row.map((v,j)=>j===3&&weak?unrelated[i]:v)),active,scored,totals,alpha,itemTotal};
}
  function academyResearchPsychometricsExam(){return {
  "id": "research_psychometrics_v1",
  "research": "psychometrics_lab",
  "title": "Psykometrisk forskningslaboratorium",
  "questions": [
    {
      "id": "research_psychometrics_1",
      "module_id": "metode",
      "stage": "Operasjonalisering",
      "prompt": "Operasjonalisering – Hvordan kan selvregulert øving operasjonaliseres uten å påstå at én enkelt indikator dekker hele fenomenet?",
      "options": [
        "Definere fenomenet, velge flere relevante indikatorer og vurdere deres begrensninger.",
        "Spørre om favorittfarge og kalle svaret selvregulering.",
        "Bruke begrepet uten målbare indikatorer."
      ],
      "correct": 0,
      "feedback": [
        "Operasjonalisering knytter begrep til observerbare indikatorer.",
        "Indikatoren mangler en faglig begrunnelse.",
        "Da blir empirisk undersøkelse vanskelig."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_2",
      "module_id": "metode",
      "stage": "Reversert skåring",
      "prompt": "Reversert skåring – Et negativt formulert ledd skåres fra 1 til 5. Hvilken transformasjon snur retningen?",
      "options": [
        "5 minus råskåren.",
        "6 minus råskåren.",
        "Råskåren pluss 1."
      ],
      "correct": 1,
      "feedback": [
        "Da blir skalaen 0 til 4.",
        "1 blir 5 og 5 blir 1.",
        "Dette forskyver skalaen uten å snu den."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_3",
      "module_id": "metode",
      "stage": "Intern konsistens",
      "prompt": "Intern konsistens – Hva beskriver Cronbachs alfa primært?",
      "options": [
        "Om en test sikkert måler akkurat ett fenomen.",
        "Om et instrument er klinisk godkjent.",
        "Intern konsistens knyttet til samvariasjon mellom ledd og antall ledd."
      ],
      "correct": 2,
      "feedback": [
        "Alfa etablerer ikke endimensjonalitet.",
        "Alfa gir ingen klinisk godkjenning.",
        "Alfa beregnes fra leddvarians og totalskårvarians; tolkning av reliabilitet krever antakelser."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_4",
      "module_id": "metode",
      "stage": "Validitet",
      "prompt": "Validitet – Et spørreskjema får høy alfa, men alle spørsmål handler om det samme snevre aspektet. Hva bør vurderes?",
      "options": [
        "Om innhold og annen validitetsevidens støtter den tiltenkte fortolkningen og bruken.",
        "Ingenting, høy alfa beviser validitet.",
        "Om spørreskjemaet kan brukes til å diagnostisere alle respondenter."
      ],
      "correct": 0,
      "feedback": [
        "Intern konsistens er ikke nok til å støtte en bred fortolkning.",
        "Reliabilitet og validitet må skilles.",
        "Ingen klinisk bruk følger av alfa."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_5",
      "module_id": "metode",
      "stage": "Leddanalyse",
      "prompt": "Leddanalyse – Hva viser korrigert ledd–total-korrelasjon?",
      "options": [
        "Korrelasjonen mellom leddet og totalen som inkluderer leddet selv.",
        "Korrelasjonen mellom leddet og summen av de øvrige leddene.",
        "Sannsynligheten for at respondenten svarer sant."
      ],
      "correct": 1,
      "feedback": [
        "Dette kan blåse opp korrelasjonen gjennom del–helhet-overlapp.",
        "Ved å utelate leddet fra totalen unngås denne mekaniske overlappingen.",
        "Korrelasjonen måler ikke sannferdighet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_6",
      "module_id": "metode",
      "stage": "Målefeil",
      "prompt": "Målefeil – I klassisk testteori, hva uttrykker standard målefeil når modellens antakelser holder?",
      "options": [
        "At den observerte skåren alltid er lik sann skår.",
        "At alle målinger avviker i samme retning.",
        "Typisk spredning av målefeil, ofte estimert som SD × √(1 − reliabilitet)."
      ],
      "correct": 2,
      "feedback": [
        "Målefeil kan gi avvik.",
        "Feil trenger ikke være systematisk i denne modellen.",
        "Formelen forutsetter et relevant reliabilitetsestimat."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_7",
      "module_id": "metode",
      "stage": "Test–retest",
      "prompt": "Test–retest – Hva undersøkes med gjentatt administrasjon av samme instrument?",
      "options": [
        "Stabilitet over tid, tolket i lys av reell endring og måleforhold.",
        "Bare hvor mange ledd instrumentet har.",
        "Automatisk innholdsvaliditet."
      ],
      "correct": 0,
      "feedback": [
        "Tidspunkt, øving og endring kan påvirke resultatet.",
        "Antall ledd er ikke en stabilitetsanalyse.",
        "Stabilitet beviser ikke innholdsdekning."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_8",
      "module_id": "metode",
      "stage": "Spørreskjema",
      "prompt": "Spørreskjema – Hvilket ledd er mest egnet dersom ett spørsmål skal måle planlegging av øving?",
      "options": [
        "Jeg planlegger og er alltid motivert og presterer godt.",
        "Jeg bestemmer på forhånd når jeg skal øve.",
        "Alle flinke studenter planlegger vel øvingen sin?"
      ],
      "correct": 1,
      "feedback": [
        "Flere begreper blandes i ett ledd.",
        "Leddet er avgrenset til planlegging.",
        "Formuleringen er ledende."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_psychometrics_9",
      "module_id": "metode",
      "stage": "Leddseleksjon",
      "prompt": "Leddseleksjon – Alfa øker når et ledd fjernes. Hva er en forsvarlig beslutning?",
      "options": [
        "Fjerne leddet automatisk i alle fremtidige studier.",
        "Konkludere med at instrumentet nå er validert.",
        "Vurdere innhold, dimensjonalitet og konsekvenser for fortolkningen før leddet eventuelt fjernes."
      ],
      "correct": 2,
      "feedback": [
        "Alfa alene bør ikke styre innholdsdekningen.",
        "Validitet krever mer evidens.",
        "Statistikk og faglig begrunnelse må vurderes sammen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchPsychometricsStatus(mixed,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_psychometrics_v1"&&exam.research==="psychometrics_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&mixed?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchPsychometricsStatus(){return academyResearchPsychometricsStatus(getAcademyResearchMixedStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchPsychometricsExam());}
  function renderAcademyResearchPsychometrics(){
    const status=getAcademyResearchPsychometricsStatus(),items=["Jeg planlegger når jeg skal øve.","Jeg følger opp det jeg har planlagt.","Jeg utsetter øving selv når jeg har tid.","Jeg justerer øvingen når planen ikke fungerer."];
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-psychometrics-detail><h3>Psykometrisk forskningslaboratorium</h3><p>Undervisningsutkast. Et konstruert instrument om selvregulert øving, med åtte oppdiktede respondenter. Ikke et validert spørreskjema, en selvtest eller et klinisk instrument.</p><h4>Operasjonalisering</h4><p>Planlegging, gjennomføring og tilpasning er mulige indikatorer på selvregulert øving. De dekker ikke nødvendigvis hele begrepet. Råskår 1–5 (helt uenig til helt enig).</p><ol data-rp-items></ol><div class="lab-controls"><label><input type="checkbox" data-rp-reverse checked> Reverser negativt ledd 3 (6 − råskår)</label><label><input type="checkbox" data-rp-weak> Erstatt ledd 4 med et irrelevant ledd om pennefarge</label><label><input type="checkbox" data-rp-omit> Utelat ledd 4 fra analysen</label></div><h4>Reliabilitetsanalyse</h4><p data-rp-alpha aria-live="polite"></p><div data-rp-correlations></div><details><summary>Vis råskår og analysematrise</summary><div data-rp-matrix style="overflow-x:auto"></div></details><p>Cronbachs alfa = k/(k − 1) × (1 − summen av leddvariansene / totalskårvariansen). Korrigert ledd–total-korrelasjon utelater det aktuelle leddet fra totalen. Negativ alfa kan forekomme; den er ikke en meningsfull positiv reliabilitet. Høy alfa beviser ikke endimensjonalitet eller validitet. Åtte fiktive svar er utilstrekkelig for reell instrumentvalidering.</p><h4>Validitet og målefeil</h4><p>Vurder innholdsdekning, responsprosesser, intern struktur, relasjoner til andre variabler og konsekvenser av bruk. Test–retest kan belyse stabilitet, men reell endring og øving kan påvirke målingene. Klassisk standard målefeil kan anslås som SD × √(1 − reliabilitet) under relevante antakelser. Ikke bruk denne øvelsens alfa som en validert reliabilitet for et individ.</p><h4>Spørreskjemakonstruksjon</h4><p>Eksempel på dobbeltspørsmål: «Jeg planlegger og er alltid motivert». Skill planlegging fra motivasjon, bruk tydelige svarkategorier og undersøk hvordan respondenter forstår leddene. Ingen øvingsdata lagres.</p><button type="button" class="psychology-room-primary" data-rp-exam>${status.passed?"Repeter psykometriprøven →":"Start psykometriprøven →"}</button>${status.passed?'<p data-rp-proof>Psykometrimerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</article>`));
    bindBack();
    const checked=k=>document.querySelector("[data-rp-"+k+"]").checked;
    const f=v=>v===null?"udefinert":v.toFixed(3).replace(".",",");
    function update(){
      const r=researchPsychometricModel(checked("reverse"),checked("weak"),checked("omit"));
      document.querySelector("[data-rp-items]").innerHTML=items.map((x,i)=>`<li>${escapeHtml(i===3&&checked("weak")?"Jeg foretrekker blå penner.":x)}${i===3&&checked("omit")?" (utelatt fra analyse)":""}</li>`).join("");
      document.querySelector("[data-rp-alpha]").textContent="Cronbachs alfa = "+f(r.alpha)+" · "+r.active.length+" ledd · 8 fiktive respondenter";
      document.querySelector("[data-rp-correlations]").innerHTML=r.itemTotal.map(x=>`<p>Ledd ${x.id+1}: korrigert ledd–total-r = ${f(x.r)}</p>`).join("");
      document.querySelector("[data-rp-matrix]").innerHTML=`<table><thead><tr><th>Respondent</th><th>Råskår (alle fire)</th><th>Analyserte ledd</th><th>Sum</th></tr></thead><tbody>${r.raw.map((row,i)=>`<tr><th>${i+1}</th><td>${row.join(", ")}</td><td>${r.scored[i].join(", ")}</td><td>${r.totals[i]}</td></tr>`).join("")}</tbody></table>`;
    }
    document.querySelectorAll("[data-research-psychometrics-detail] input").forEach(x=>x.addEventListener("change",update));
    document.querySelector("[data-rp-exam]").addEventListener("click",()=>renderAcademyExam(academyResearchPsychometricsExam(),"research-psychometrics"));
    update();
  }
  function researchCausalModel(kind,strength,adjust){
 if(!["confound","mediation","moderation","collider"].includes(kind)||![0,1,2].includes(strength)||typeof adjust!=="boolean")return null;
 // Explicit population-level toy models, not estimates from real observations.
 if(kind==="confound"){
   // Z binary, equally frequent. P(X=1|Z=1)=.5+.15s, P(X=1|Z=0)=.5-.15s. Y=10+2X+3Z.
   const imbalance=.3*strength;
   return {kind,observed:2+3*imbalance,comparison:adjust?2:2+3*imbalance,target:2,label:adjust?"Standardisert over Z":"Ujustert gruppeforskjell"};
 }
 if(kind==="mediation"){
   // M=sX; Y=10+2X+1.5M. Deterministic mediator, direct effect defined by intervention, not fitted regression.
   return {kind,observed:2+1.5*strength,comparison:adjust?2:2+1.5*strength,target:2+1.5*strength,label:adjust?"Kontrollert direkte effekt ved fast M":"Total effekt"};
 }
 if(kind==="moderation"){
   // Y=10+2X+sXZ; Z binary equally frequent. Display conditional contrast, not adjustment for confounding.
   return {kind,observed:2+strength/2,comparison:adjust?2+strength:2,target:2+strength/2,label:adjust?"Effekt ved Z=1":"Effekt ved Z=0"};
 }
 // Independent binary X and Y, each Bernoulli(.5); selection S with probability 1 if either=1, otherwise 1-.4s.
 const w=1-.4*strength;
 const selected=0.5-1/(1+w);
 return {kind,observed:0,comparison:adjust?selected:0,target:0,label:adjust?"Differanse blant selekterte (S=1)":"Differanse i hele populasjonen"};
}
  function academyResearchCausalData(){return [
  {
    "id": "confound",
    "title": "Konfundering",
    "description": "En felles årsak Z påvirker både eksponering X og utfall Y. Y = 10 + 2X + 3Z. Z har to like store grupper. Sannsynligheten for X=1 er 0,5 ± 0,15 × styrke, avhengig av Z.",
    "nodes": [
      "Z: forkunnskap",
      "X: øvingsmetode",
      "Y: resultat"
    ],
    "edges": [
      [
        0,
        1
      ],
      [
        0,
        2
      ],
      [
        1,
        2
      ]
    ],
    "control": "Standardiser over Z",
    "interpretation": "I denne modellen identifiserer standardisering over den observerte felles årsaken den totale effekten. Det forutsetter korrekt kausal struktur og positiv sannsynlighet for begge eksponeringer innen hvert Z-nivå."
  },
  {
    "id": "mediation",
    "title": "Mediering",
    "description": "X er tilfeldig tildelt (0 eller 1 med lik sannsynlighet) og påvirker M, som påvirker Y. M = styrke × X; Y = 10 + 2X + 1,5M.",
    "nodes": [
      "X: øvingsmetode",
      "M: øvingsinnsats",
      "Y: resultat"
    ],
    "edges": [
      [
        0,
        1
      ],
      [
        1,
        2
      ],
      [
        0,
        2
      ]
    ],
    "control": "Hold M fast ved intervensjon",
    "interpretation": "Total effekt inkluderer den indirekte banen gjennom M. Kontrollert direkte effekt er her 2 ved en hypotetisk intervensjon på M. Det er ikke det samme som å estimere effekten ved vanlig regresjonsjustering; i denne deterministiske modellen er M og X kollineære når styrken er positiv."
  },
  {
    "id": "moderation",
    "title": "Moderering / effektmodifikasjon",
    "description": "Z har to like store grupper (0 og 1). X er tilfeldig tildelt uavhengig av Z med lik sannsynlighet for 0 og 1. Y = 10 + 2X + styrke × X × Z. Effekten av X avhenger av Z.",
    "nodes": [
      "X: øvingsmetode",
      "Z: kontekst",
      "Y: resultat"
    ],
    "edges": [
      [
        0,
        2
      ],
      [
        1,
        2
      ]
    ],
    "control": "Vis effekt ved Z=1 (ellers Z=0)",
    "interpretation": "Interaksjonsleddet X × Z i ligningen angir effektmodifikasjon på differanseskalaen. DAG-pilene alene viser ikke interaksjonens størrelse eller form. Effekten varierer med konteksten."
  },
  {
    "id": "collider",
    "title": "Seleksjonsskjevhet / kollider",
    "description": "X og Y er uavhengige binære variabler, begge med sannsynlighet 0,5. S=1 med sannsynlighet 1 dersom X eller Y er 1, ellers 1 − 0,4 × styrke.",
    "nodes": [
      "X: øvingsvalg",
      "S: deltakelse",
      "Y: resultat"
    ],
    "edges": [
      [
        0,
        1
      ],
      [
        2,
        1
      ]
    ],
    "control": "Begrens analysen til S=1",
    "interpretation": "S er en felles virkning (kollider). Seleksjon på S kan skape en negativ statistisk sammenheng mellom uavhengige X og Y. Ingen kausal effekt fra X til Y finnes i modellen."
  }
];}
  function academyResearchCausalExam(){return {
  "id": "research_causal_v1",
  "research": "causal_lab",
  "title": "Kausalitet og vitenskapelige forklaringsmodeller",
  "questions": [
    {
      "id": "research_causal_1",
      "module_id": "metode",
      "stage": "Årsaksdiagram",
      "prompt": "Årsaksdiagram – Hva representerer en rettet pil X → Y i et kausalt diagram?",
      "options": [
        "En antatt direkte årsaksrelasjon i den spesifiserte modellen.",
        "En bevist korrelasjon på 1.",
        "En garanti for at effekten er positiv."
      ],
      "correct": 0,
      "feedback": [
        "Pilen uttrykker en strukturell antakelse.",
        "Diagrammet angir ikke en bestemt korrelasjon.",
        "Fortegn og størrelse må spesifiseres separat."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_2",
      "module_id": "metode",
      "stage": "Konfundering",
      "prompt": "Konfundering – Z påvirker både X og Y før eksponeringen. Hva kan en ujustert sammenheng mellom X og Y inneholde?",
      "options": [
        "Bare den direkte effekten av X.",
        "Både en eventuell årsakseffekt og bidrag fra den åpne bakdørsbanen via Z.",
        "Bare tilfeldig målefeil."
      ],
      "correct": 1,
      "feedback": [
        "En felles årsak kan gi systematisk skjevhet.",
        "Z kan åpne en ikke-kausal sti mellom X og Y.",
        "Konfundering er ikke bare tilfeldig målefeil."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_3",
      "module_id": "metode",
      "stage": "Mediering",
      "prompt": "Mediering – X påvirker M som igjen påvirker Y. Hvilken effekt inkluderer banen gjennom M?",
      "options": [
        "Bare kontrollert direkte effekt.",
        "Ingen kausal effekt.",
        "Total effekt av X på Y."
      ],
      "correct": 2,
      "feedback": [
        "En direkte effekt holder medierende mekanismer fast på en definert måte.",
        "M kan formidle en årsakseffekt.",
        "Total effekt inkluderer direkte og indirekte mekanismer."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_4",
      "module_id": "metode",
      "stage": "Effektmodifikasjon",
      "prompt": "Effektmodifikasjon – Effekten av et tiltak er +2 i én kontekst og +5 i en annen, på samme differanseskala. Hva illustrerer dette?",
      "options": [
        "Effektmodifikasjon på differanseskalaen.",
        "At tiltaket nødvendigvis er konfundert.",
        "At de to utfallene må være feil."
      ],
      "correct": 0,
      "feedback": [
        "Effekten avhenger av konteksten på den angitte skalaen.",
        "Effektvariasjon er ikke det samme som konfundering.",
        "Heterogene effekter kan være reelle i en modell."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_5",
      "module_id": "metode",
      "stage": "Kollider",
      "prompt": "Kollider – X og Y påvirker begge S, men er ellers uavhengige. Hva kan skje ved å begrense analysen til S=1?",
      "options": [
        "Alle skjevheter forsvinner.",
        "En ikke-kausal sammenheng mellom X og Y kan oppstå.",
        "X blir automatisk en årsak til Y."
      ],
      "correct": 1,
      "feedback": [
        "Seleksjon på felles virkning kan introdusere skjevhet.",
        "Kondisjonering på kollideren kan åpne en ellers blokkert sti.",
        "En assosiasjon er ikke en ny årsakseffekt."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_6",
      "module_id": "metode",
      "stage": "Intervensjon",
      "prompt": "Intervensjon – Hva skiller en hypotetisk intervensjon do(X=x) fra å observere at X=x?",
      "options": [
        "De er alltid identiske.",
        "Intervensjon betyr å fjerne alle deltakere med andre verdier.",
        "Intervensjonen setter X til x og bryter innkommende årsaksbaner i den spesifiserte modellen."
      ],
      "correct": 2,
      "feedback": [
        "Ved konfundering kan observasjon og intervensjon gi ulike forventninger.",
        "Seleksjon er ikke det samme som intervensjon.",
        "Dette er den strukturelle betydningen av do-operasjonen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_7",
      "module_id": "metode",
      "stage": "Bakdørsjustering",
      "prompt": "Bakdørsjustering – Hvorfor bør ikke alle tilgjengelige variabler automatisk inngå som kontrollvariabler?",
      "options": [
        "Noen kan være mediatorer eller kollidere; variabelvalg må begrunnes ut fra målparameter og årsaksstruktur.",
        "Flere variabler gjør alltid estimatet identisk med null.",
        "Kontrollvariabler er aldri nyttige."
      ],
      "correct": 0,
      "feedback": [
        "Justering kan endre målparameteren eller innføre skjevhet.",
        "Dette følger ikke matematisk.",
        "Riktig justering kan redusere konfundering."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_8",
      "module_id": "metode",
      "stage": "Positivitet",
      "prompt": "Positivitet – For ett nivå av Z finnes bare personer med X=1 og ingen med X=0. Hvilken antakelse er truet ved standardisering?",
      "options": [
        "At alle utfall har samme verdi.",
        "Positivitet: relevante eksponeringsalternativer må ha positiv sannsynlighet innen justeringsstrata.",
        "At alle variabler må være normalfordelte."
      ],
      "correct": 1,
      "feedback": [
        "Positivitet gjelder eksponeringsmuligheter, ikke konstante utfall.",
        "Uten overlapp kreves ekstrapolasjon eller annen identifikasjon.",
        "Normalfordeling er ikke definisjonen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_causal_9",
      "module_id": "metode",
      "stage": "Kausal evidens",
      "prompt": "Kausal evidens – En simulering viser at justering for Z gjenfinner den innlagte effekten. Hva kan dette dokumentere?",
      "options": [
        "At Z er den eneste konfunderende variabelen i virkelige studier.",
        "At modellen beviser behandlingseffekt hos mennesker.",
        "At metoden fungerer i den spesifiserte modellen; virkelige slutninger krever evidens for antakelsene."
      ],
      "correct": 2,
      "feedback": [
        "Simuleringen fastsetter strukturen, men verifiserer ikke virkeligheten.",
        "Ingen reelle deltakere inngår.",
        "Modellresultater må skilles fra empiriske årsaksslutninger."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchCausalStatus(psychometrics,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_causal_v1"&&exam.research==="causal_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&psychometrics?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchCausalStatus(){return academyResearchCausalStatus(getAcademyResearchPsychometricsStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchCausalExam());}
  function renderAcademyResearchCausal(){
    const status=getAcademyResearchCausalStatus(),models=academyResearchCausalData();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-causal-detail><h3>Kausalitet og vitenskapelige forklaringsmodeller</h3><p>Undervisningsutkast. Fire konstruerte årsaksmodeller. Tallene følger eksplisitte modellantakelser, ikke data om virkelige deltakere.</p><section><label>Årsaksstruktur<select data-rc-kind>${models.map(m=>`<option value="${m.id}">${escapeHtml(m.title)}</option>`).join("")}</select></label><label>Styrke på modellmekanismen<select data-rc-strength><option>0</option><option selected>1</option><option>2</option></select></label><label><input type="checkbox" data-rc-adjust> <span data-rc-control></span></label><div data-rc-diagram></div><p data-rc-edges></p><p data-rc-description></p></section><section><h4>Modellberegninger</h4><p data-rc-observed></p><p data-rc-target></p><p data-rc-comparison aria-live="polite"></p><p data-rc-interpretation></p><p>Årsaksdiagrammer er hypoteser om struktur. Å identifisere en effekt fra observerte data krever ytterligere antakelser, blant annet om uobserverte årsaker, måling, konsistens og positivitet. Ingen innstillinger lagres.</p></section><section><h4>Kausalitetsprøve</h4><button type="button" class="psychology-room-primary" data-rc-exam>${status.passed?"Repeter kausalitetsprøven →":"Start kausalitetsprøven →"}</button>${status.passed?'<p data-rc-proof>Kausalitetsmerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</section></article>`));
    bindBack();
    const get=k=>document.querySelector("[data-rc-"+k+"]");
    const f=v=>v.toFixed(3).replace(".",",");
    function update(){
      const m=models.find(m=>m.id===get("kind").value),r=researchCausalModel(m.id,Number(get("strength").value),get("adjust").checked);
      const pos=[[70,32],[70,115],[235,115]];
      if(m.id==="mediation"){pos[0]=[50,115];pos[1]=[150,32];pos[2]=[250,115];}
      if(m.id==="collider"){pos[0]=[50,32];pos[1]=[150,115];pos[2]=[250,32];}
      get("diagram").innerHTML=`<svg viewBox="0 0 310 158" style="width:100%;max-width:470px" role="img" aria-label="${escapeHtml(m.title)}"><defs><marker id="rc-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="currentColor"/></marker></defs>${m.edges.map(([a,b])=>{const [x,y]=pos[a],[u,v]=pos[b],d=Math.hypot(u-x,v-y);return `<line x1="${x+(u-x)*23/d}" y1="${y+(v-y)*23/d}" x2="${u-(u-x)*26/d}" y2="${v-(v-y)*26/d}" stroke="currentColor" stroke-width="1.7" marker-end="url(#rc-arrow)"/>`;}).join("")}${pos.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="21" fill="#1a2530" stroke="#709efa" stroke-width="2"/><text x="${x}" y="${y+5}" font-size="15" text-anchor="middle" fill="currentColor">${escapeHtml(m.nodes[i].split(":")[0])}</text><text x="${x}" y="${y+36}" font-size="10" text-anchor="middle" fill="currentColor">${escapeHtml(m.nodes[i].split(": ")[1])}</text>`).join("")}</svg>`;
      get("edges").textContent=m.edges.map(([a,b])=>m.nodes[a]+" → "+m.nodes[b]).join(" · ");
      get("control").textContent=m.control;get("description").textContent=m.description;
      get("observed").textContent="Ujustert marginal differanse: "+f(r.observed);
      get("target").textContent="Total kausal effekt (populasjonsgjennomsnitt): "+f(r.target);
      get("comparison").textContent=r.label+": "+f(r.comparison);
      get("interpretation").textContent=m.interpretation;
    }
    get("kind").addEventListener("change",()=>{get("adjust").checked=false;update();});
    get("strength").addEventListener("change",update);get("adjust").addEventListener("change",update);
    get("exam").addEventListener("click",()=>renderAcademyExam(academyResearchCausalExam(),"research-causal"));update();
  }
  function researchReplicationModel(n,effect,alpha,seed){
 if(![20,50,100,200].includes(n)||![0,.2,.5,.8].includes(effect)||![.05,.01].includes(alpha)||![1,2,3,4,5].includes(seed))return null;
 const critical=alpha===.05?1.959963984540054:2.5758293035489004,se=Math.sqrt(2/n),shift=effect/se;
 // Two-sided z-test for independent equal groups with known population SD = 1.
 const tail=x=>{const a=Math.abs(x),t=1/(1+.2316419*a),q=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?q:1-q;};
 const power=effect===0?alpha:tail(critical-shift)+tail(critical+shift);
 let state=seed>>>0;
 const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};
 const normal=()=>Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random());
 const trials=1000,estimates=Array.from({length:trials},()=>effect+se*normal()),significant=estimates.filter(x=>Math.abs(x/se)>critical),positive=significant.filter(x=>x>0);
 const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 return {n,effect,alpha,seed,trials,se,power,significant:significant.length,positive:positive.length,allMean:mean(estimates),selectedMean:mean(positive),falsePositiveAny:1-(1-alpha)**20};
}
  function academyResearchReplicationExam(){return {
  "id": "research_replication_v1",
  "research": "replication_lab",
  "title": "Replikasjon og åpen vitenskap",
  "questions": [
    {
      "id": "research_replication_1",
      "module_id": "metode",
      "stage": "Reproduserbarhet",
      "prompt": "Reproduserbarhet – Hva skiller beregningsmessig reproduserbarhet fra direkte replikasjon?",
      "options": [
        "Reproduserbarhet undersøker om samme data og analyse gir samme resultat; replikasjon undersøker resultatet med nye data.",
        "Begge krever alltid samme deltakere.",
        "Replikasjon betyr å kopiere teksten i en artikkel."
      ],
      "correct": 0,
      "feedback": [
        "Dette skiller gjenkjøring fra ny datainnsamling.",
        "Nye data er sentrale i replikasjon.",
        "Tekstkopiering er ikke en forskningskontroll."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_2",
      "module_id": "metode",
      "stage": "Statistisk styrke",
      "prompt": "Statistisk styrke – Hva er statistisk styrke for en spesifisert alternativ hypotese?",
      "options": [
        "Sannsynligheten for at hypotesen er sann.",
        "Sannsynligheten for å forkaste nullhypotesen når den spesifiserte alternative modellen gjelder.",
        "Andelen publiserte studier som er korrekte."
      ],
      "correct": 1,
      "feedback": [
        "Styrke er en egenskap ved testprosedyren under antakelser.",
        "Styrke avhenger blant annet av effekt, utvalg og signifikansnivå.",
        "Publiserte resultater kan være selektert."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_3",
      "module_id": "metode",
      "stage": "Type I-feil",
      "prompt": "Type I-feil – En gyldig test har alfa 0,05 og nullhypotesen er sann. Hva betyr dette i gjentatte uavhengige forsøk?",
      "options": [
        "At 95 prosent av alle forskningshypoteser er sanne.",
        "At enhver signifikant konklusjon har 5 prosent sannsynlighet for å være feil.",
        "Testen forkaster nullhypotesen med sannsynlighet 0,05 under nullmodellen."
      ],
      "correct": 2,
      "feedback": [
        "Alfa angir ikke andelen sanne hypoteser.",
        "Sannsynlighet for feil gitt signifikans avhenger av flere forhold.",
        "Dette er testens type I-feilsannsynlighet under de oppgitte antakelsene."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_4",
      "module_id": "metode",
      "stage": "Multippel testing",
      "prompt": "Multippel testing – Tjue uavhengige tester har hver alfa 0,05, og alle nullhypotesene er sanne. Hva er sannsynligheten for minst ett falskt positivt funn?",
      "options": [
        "Omtrent 64 prosent: 1 − 0,95²⁰.",
        "Nøyaktig 5 prosent.",
        "Nøyaktig 100 prosent."
      ],
      "correct": 0,
      "feedback": [
        "Komplementet er sannsynligheten for ingen forkastninger.",
        "5 prosent gjelder hver enkelt test.",
        "Risikoen er høy, men ikke 1."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_5",
      "module_id": "metode",
      "stage": "Forhåndsregistrering",
      "prompt": "Forhåndsregistrering – Hva er en viktig funksjon ved å forhåndsregistrere en studie?",
      "options": [
        "Å garantere signifikante resultater.",
        "Å dokumentere hypoteser og analysevalg før utfallet er kjent, slik at senere avvik kan synliggjøres.",
        "Å forby alle utforskende analyser."
      ],
      "correct": 1,
      "feedback": [
        "Forhåndsregistrering garanterer ingen effekt.",
        "Den gjør skillet mellom planlagt og senere analyse tydeligere.",
        "Utforskende analyser kan være verdifulle hvis de merkes som slike."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_6",
      "module_id": "metode",
      "stage": "Selektiv publisering",
      "prompt": "Selektiv publisering – Bare studier med positiv og statistisk signifikant effekt blir vist. Hva kan dette gjøre med det viste gjennomsnittet?",
      "options": [
        "Det blir alltid identisk med den sanne effekten.",
        "Det blir automatisk mindre enn alle enkeltresultatene.",
        "Det kan bli oppad skjevt fordi studier velges ut etter resultatet."
      ],
      "correct": 2,
      "feedback": [
        "Seleksjon endrer fordelingen av viste estimater.",
        "Et gjennomsnitt ligger ikke nødvendigvis under alle verdier.",
        "Positive, store estimater får uforholdsmessig plass."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_7",
      "module_id": "metode",
      "stage": "Registrert rapport",
      "prompt": "Registrert rapport – Hva kjennetegner en Registered Report?",
      "options": [
        "Fagfellevurdering av spørsmål og metode før resultatene foreligger, med prinsipiell aksept på angitte vilkår.",
        "Artikkelen godkjennes automatisk uten fagfellevurdering.",
        "Bare signifikante resultater kan publiseres."
      ],
      "correct": 0,
      "feedback": [
        "Dette kan redusere resultatavhengig publiseringsseleksjon.",
        "Metoden vurderes faglig.",
        "Prinsipiell aksept skal ikke avhenge av ønsket resultat."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_8",
      "module_id": "metode",
      "stage": "Åpne data",
      "prompt": "Åpne data – Hva bør forskeren gjøre dersom rådata inneholder identifiserbare opplysninger fra deltakere?",
      "options": [
        "Publisere alt uredigert for å oppnå åpenhet.",
        "Avklare samtykke, rettslig grunnlag og risiko, og eventuelt dele aggregater, syntetiske data eller bruke kontrollert tilgang.",
        "Slette all metodedokumentasjon."
      ],
      "correct": 1,
      "feedback": [
        "Åpenhet opphever ikke personvernforpliktelser.",
        "Deling må tilpasses etiske og rettslige rammer.",
        "Metodedokumentasjon kan ofte deles uten personopplysninger."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_replication_9",
      "module_id": "metode",
      "stage": "Replikasjonsresultat",
      "prompt": "Replikasjonsresultat – En replikasjon gir et upresist estimat nær null. Hva er faglig forsvarlig?",
      "options": [
        "Erklære originalstudien uredelig.",
        "Telle bare om begge studier har p under 0,05.",
        "Sammenligne estimater, usikkerhet, design og kontekst, og vurdere hva evidensen samlet støtter."
      ],
      "correct": 2,
      "feedback": [
        "En forskjell alene dokumenterer ikke uredelighet.",
        "Signifikansstatus alene er utilstrekkelig.",
        "Effektstørrelser og usikkerhet må vurderes sammen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchReplicationStatus(causal,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_replication_v1"&&exam.research==="replication_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&causal?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchReplicationStatus(){return academyResearchReplicationStatus(getAcademyResearchCausalStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchReplicationExam());}
  function renderAcademyResearchReplication(){
    const status=getAcademyResearchReplicationStatus();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-replication-detail><h3>Replikasjon og åpen vitenskap</h3><p>Undervisningsutkast. 1000 konstruerte, uavhengige forsøksestimater per kjøring. Tosidig z-test, like store grupper, kjent felles populasjonsstandardavvik 1, normalfordelte observasjoner. Ingen faktiske deltakere.</p><section><h4>Statistisk styrke og replikasjon</h4><div class="lab-controls"><label>Antall per gruppe<select data-rr-n><option>20</option><option selected>50</option><option>100</option><option>200</option></select></label><label>Effekt i modellen<select data-rr-effect><option>0</option><option>0.2</option><option selected>0.5</option><option>0.8</option></select></label><label>Alfa<select data-rr-alpha><option selected>0.05</option><option>0.01</option></select></label><label>Replikasjon av simuleringen<select data-rr-seed><option selected>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label></div><p data-rr-power></p><p data-rr-rejections aria-live="polite"></p><p data-rr-multiple></p><p>Styrke er sannsynligheten for forkastning under en bestemt alternativ modell. Ved effekt 0 er forkastningssannsynligheten alfa. Simulerte andeler varierer mellom kjøringer. Risiko for minst én type I-feil ved 20 tester forutsetter uavhengige tester og at alle nullhypoteser er sanne.</p></section><section><h4>Publiseringsseleksjon</h4><label><input type="checkbox" data-rr-select> Vis bare positive signifikante estimater</label><p data-rr-count></p><p data-rr-mean></p><p>Ved å velge resultater etter fortegn og signifikans endres hvilke estimater som vises. Dette er en illustrasjon av selektiv rapportering, ikke et estimat av omfanget i forskningslitteraturen.</p></section><section><h4>Forhåndsregistrering og transparens</h4><p>Velg hva en forskningsprotokoll skal dokumentere før dataene undersøkes. Dette er en lokal øvelse, ikke en registrering i et eksternt register.</p><label><input type="checkbox" data-rr-plan="outcome"> Primærutfall, hypotese og planlagt test</label><label><input type="checkbox" data-rr-plan="sample"> Utvalgsstørrelse, inklusjon og stoppregel</label><label><input type="checkbox" data-rr-plan="analysis"> Analysevalg, manglende data og plan for avvik</label><p data-rr-plan-status role="status"></p><p>Utforskende analyser er tillatt, men bør merkes tydelig. En Registered Report vurderer metode før resultatet foreligger. Åpen kode og dokumentasjon støtter reproduserbarhet; deling av data krever vurdering av samtykke, personvern og risiko. Ingen øvingsdata lagres.</p></section><section><h4>Metodeprøve</h4><button type="button" class="psychology-room-primary" data-rr-exam>${status.passed?"Repeter replikasjonsprøven →":"Start replikasjonsprøven →"}</button>${status.passed?'<p data-rr-proof>Replikasjonsmerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</section></article>`));
    bindBack();
    const get=k=>document.querySelector("[data-rr-"+k+"]");
    const percent=v=>(100*v).toFixed(1).replace(".",",")+" %",fmt=v=>v===null?"udefinert (ingen viste funn)":v.toFixed(3).replace(".",",");
    function update(){
      const r=researchReplicationModel(Number(get("n").value),Number(get("effect").value),Number(get("alpha").value),Number(get("seed").value)),selected=get("select").checked;
      get("power").textContent=(r.effect===0?"Teoretisk type I-feil: ":"Teoretisk statistisk styrke: ")+percent(r.power);
      get("rejections").textContent="Simulerte forkastninger: "+r.significant+" av "+r.trials+" ("+percent(r.significant/r.trials)+")";
      get("multiple").textContent="Minst én falsk positiv ved 20 uavhengige nulltester: "+percent(r.falsePositiveAny);
      get("count").textContent="Viste estimater: "+(selected?r.positive:r.trials)+" av "+r.trials;
      get("mean").textContent="Gjennomsnitt av viste estimater: "+fmt(selected?r.selectedMean:r.allMean)+" · sann effekt i modellen: "+fmt(r.effect);
    }
    function plan(){const n=document.querySelectorAll("[data-rr-plan]:checked").length;get("plan-status").textContent=n+" av 3 protokollområder valgt"+(n===3?" – eksempelprotokollen dekker alle tre områder.":"");}
    document.querySelectorAll("[data-research-replication-detail] select,[data-rr-select]").forEach(x=>x.addEventListener("change",update));
    document.querySelectorAll("[data-rr-plan]").forEach(x=>x.addEventListener("change",plan));
    get("exam").addEventListener("click",()=>renderAcademyExam(academyResearchReplicationExam(),"research-replication"));update();plan();
  }
  function researchBayesCDF(x,a,b){
 if(x<=0)return 0;if(x>=1)return 1;
 const n=a+b-1;let term=(1-x)**n,sum=0;
 for(let j=0;j<=n;j++){if(j>=a)sum+=term;term*=((n-j)/(j+1))*x/(1-x);}
 return Math.max(0,Math.min(1,sum));
}
  function researchBayesQuantile(q,a,b){
 let lo=0,hi=1;for(let i=0;i<55;i++){const mid=(lo+hi)/2;if(researchBayesCDF(mid,a,b)<q)lo=mid;else hi=mid;}return (lo+hi)/2;
}
  function researchBayesDensity(x,a,b){
 const n=a+b-1;let coefficient=n;for(let i=1;i<a;i++)coefficient*= (n-i)/i;
 return coefficient*x**(a-1)*(1-x)**(b-1);
}
  function researchBayesModel(prior,n,k){
 const priors={uniform:[1,1],skeptical:[4,8],optimistic:[8,4]};
 if(!Object.prototype.hasOwnProperty.call(priors,prior)||![0,10,20,40].includes(n)||!Number.isInteger(k)||k<0||k>n)return null;
 const [a,b]=priors[prior],ap=a+k,bp=b+n-k;
 const mean=ap/(ap+bp),lower=researchBayesQuantile(.025,ap,bp),upper=researchBayesQuantile(.975,ap,bp),above=1-researchBayesCDF(.5,ap,bp);
 const grid=Array.from({length:101},(_,i)=>{const x=i/100;return {x,prior:researchBayesDensity(x,a,b),posterior:researchBayesDensity(x,ap,bp),likelihood:x**k*(1-x)**(n-k)};});
 const peak=Math.max(...grid.map(p=>p.likelihood));grid.forEach(p=>p.likelihood/=peak);
 return {prior:[a,b],posterior:[ap,bp],n,k,mean,lower,upper,above,grid};
}
  function academyResearchBayesExam(){return {
  "id": "research_bayes_v1",
  "research": "bayes_lab",
  "title": "Bayesiansk forskningslaboratorium",
  "questions": [
    {
      "id": "research_bayes_1",
      "module_id": "metode",
      "stage": "Prior",
      "prompt": "Prior – Hva beskriver en priorfordeling i en bayesiansk analyse?",
      "options": [
        "Den observerte utvalgsandelen alene.",
        "En garanti for at hypotesen er sann.",
        "Usikkerhet om parameteren før de aktuelle dataene brukes."
      ],
      "correct": 2,
      "feedback": [
        "Utvalgsandelen kommer fra data.",
        "En prior uttrykker ikke sikkerhet uten særskilte antakelser.",
        "Prioren er en modell for forhåndsusikkerhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_2",
      "module_id": "metode",
      "stage": "Likelihood",
      "prompt": "Likelihood – Hva beskriver likelihood som funksjon av parameteren p når de observerte dataene er faste?",
      "options": [
        "Hvor godt ulike p-verdier støtter de observerte dataene under modellen.",
        "Andelen feil i en hypoteseprøve.",
        "Sannsynlighetsfordelingen til p gitt data, uten prior."
      ],
      "correct": 0,
      "feedback": [
        "Den er proporsjonal med sannsynligheten for data gitt p.",
        "Type I-feil er et annet begrep.",
        "Likelihood er ikke i seg selv en posteriorfordeling."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_3",
      "module_id": "metode",
      "stage": "Oppdatering",
      "prompt": "Oppdatering – En Beta(2,3)-prior kombineres med 7 suksesser og 3 øvrige utfall i uavhengige Bernoulli-forsøk. Hva er posteriorfordelingen?",
      "options": [
        "Beta(5,10).",
        "Beta(9,6).",
        "Beta(7,3)."
      ],
      "correct": 1,
      "feedback": [
        "Suksesser og øvrige utfall legges til hver sin parameter.",
        "Beta(a+k,b+n-k) gir Beta(9,6).",
        "Priorens parametere må inkluderes."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_4",
      "module_id": "metode",
      "stage": "Kredibilitetsintervall",
      "prompt": "Kredibilitetsintervall – Hva betyr et 95 prosent likhalet kredibilitetsintervall i denne modellen?",
      "options": [
        "95 prosent av alle andre studiers intervaller må inneholde samme parameter.",
        "Posterior sannsynlighetsmasse i intervallet er 0,95, gitt prior, likelihood og data.",
        "95 prosent av framtidige enkeltutfall ligger der."
      ],
      "correct": 1,
      "feedback": [
        "Dette er ikke definisjonen av et bayesiansk intervall.",
        "Dette er en betinget posterior sannsynlighet.",
        "Intervallet gjelder parameteren, ikke enkeltutfall."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_5",
      "module_id": "metode",
      "stage": "Sensitivitetsanalyse",
      "prompt": "Sensitivitetsanalyse – To faglig plausible priorer gir ulike posteriorer ved få observasjoner. Hva bør forskeren gjøre?",
      "options": [
        "Velge prior ut fra hvilken posterior som er mest signifikant.",
        "Skjule prioren som gir det minst ønskede resultatet.",
        "Rapportere priorvalgene og undersøke hvor følsom slutningen er for dem."
      ],
      "correct": 2,
      "feedback": [
        "Prioren bør begrunnes uavhengig av ønsket konklusjon.",
        "Selektiv rapportering skjuler modellavhengighet.",
        "Sensitivitetsanalyse synliggjør avhengigheten av priorantakelser."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_6",
      "module_id": "metode",
      "stage": "Prediksjon",
      "prompt": "Prediksjon – Hva er posterior prediktiv sannsynlighet for suksess i ett nytt Bernoulli-forsøk under samme modell?",
      "options": [
        "Posterior forventning av p.",
        "Alltid 0,5.",
        "Alltid den siste observasjonen."
      ],
      "correct": 0,
      "feedback": [
        "Integrasjon over posterioren gir E[p|data].",
        "Data og prior påvirker prediksjonen.",
        "En enkelt observasjon bestemmer ikke prediksjonen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_7",
      "module_id": "metode",
      "stage": "Ingen nye data",
      "prompt": "Ingen nye data – Hva skjer med Beta(4,8)-prioren hvis n=0?",
      "options": [
        "Posterioren er fortsatt Beta(4,8).",
        "Posterioren blir Beta(0,0).",
        "Posterioren blir alltid uniform."
      ],
      "correct": 0,
      "feedback": [
        "Ingen nye data betyr ingen oppdatering i modellen.",
        "Ingen parametere trekkes fra.",
        "Prioren beholdes."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_8",
      "module_id": "metode",
      "stage": "Modellantakelser",
      "prompt": "Modellantakelser – Hvorfor er uavhengige Bernoulli-forsøk med en felles p en viktig antakelse i denne øvelsen?",
      "options": [
        "Fordi modellen automatisk etablerer kausalitet.",
        "Fordi alle psykologiske data er binære.",
        "Fordi avhengighet eller ulike individuelle sannsynligheter kan kreve en annen likelihood."
      ],
      "correct": 2,
      "feedback": [
        "Oppdatering alene etablerer ikke årsak.",
        "Psykologiske data kan ha mange former.",
        "Likelihood må samsvare med datagenereringen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_bayes_9",
      "module_id": "metode",
      "stage": "Evidens",
      "prompt": "Evidens – Posterior P(p>0,5) er 0,98. Hvilken slutning er forsvarlig?",
      "options": [
        "Studien viser at tiltaket virker hos alle.",
        "Under den spesifiserte modellen og prioren ligger 98 prosent av posterior sannsynlighet over 0,5.",
        "Nullhypotesen p=0,5 har automatisk sannsynlighet 0,02."
      ],
      "correct": 1,
      "feedback": [
        "Dette gjelder en modellparameter, ikke alle personer eller en årsakseffekt.",
        "Tolkningen er betinget av modellen og dataene.",
        "Restmassen omfatter p≤0,5, ikke bare punktnull."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchBayesStatus(replication,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_bayes_v1"&&exam.research==="bayes_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&replication?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchBayesStatus(){return academyResearchBayesStatus(getAcademyResearchReplicationStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchBayesExam());}
  function renderAcademyResearchBayes(){
    const status=getAcademyResearchBayesStatus();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-bayes-detail><h3>Bayesiansk forskningslaboratorium</h3><p>Undervisningsutkast. Fiktiv undersøkelse av sannsynligheten p for å fullføre en øvingsoppgave. Ingen reelle deltakere, personmålinger eller kausal slutning.</p><section><h4>Fra prior til posterior</h4><div class="lab-controls"><label>Prior<select data-rb-prior><option value="uniform">Uniform Beta(1,1)</option><option value="skeptical">Lavere forventning Beta(4,8)</option><option value="optimistic">Høyere forventning Beta(8,4)</option></select></label><label>Antall observasjoner<select data-rb-n><option>0</option><option selected>10</option><option>20</option><option>40</option></select></label><label>Antall fullførte oppgaver <select data-rb-k></select></label></div><p data-rb-summary aria-live="polite"></p><div data-rb-density></div><div data-rb-likelihood></div><p>Prior og posterior er sannsynlighetstettheter over p, tegnet på samme vertikale skala. Likelihood vises separat relativt til sitt maksimum (ikke en sannsynlighetstetthet). Beta(a,b) oppdateres til Beta(a+k,b+n−k) ved k suksesser i n uavhengige Bernoulli-forsøk med felles p.</p></section><section><h4>Posterior og prediksjon</h4><p data-rb-mean></p><p data-rb-interval></p><p data-rb-above></p><p>Et 95 % likhalet kredibilitetsintervall inneholder 95 % av posterior sannsynlighetsmasse. Sannsynligheten for p &gt; 0,5 er ikke sannsynligheten for en punktnullhypotese. Posterior forventning er også prediktiv sannsynlighet for én ny fullføring under samme modell.</p><p>Prøv forskjellige priorer ved identiske data. Med n=0 forblir prior og posterior like. Tolk resultatene betinget av prior og likelihood; avhengige eller heterogene utfall kan kreve andre modeller. Ingen innstillinger lagres.</p></section><section><h4>Bayesiansk kompetanseprøve</h4><button type="button" class="psychology-room-primary" data-rb-exam>${status.passed?"Repeter Bayes-prøven →":"Start Bayes-prøven →"}</button>${status.passed?'<p data-rb-proof>Bayes-merke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</section></article>`));
    bindBack();
    const get=k=>document.querySelector("[data-rb-"+k+"]");
    const fmt=v=>v.toFixed(3).replace(".",","),percent=v=>(100*v).toFixed(1).replace(".",",")+" %";
    function update(){
      const r=researchBayesModel(get("prior").value,Number(get("n").value),Number(get("k").value)),max=Math.max(...r.grid.flatMap(p=>[p.prior,p.posterior]));
      const curve=(key,scale)=>r.grid.map((p,i)=>(i?"L":"M")+(20+p.x*280)+" "+(125-p[key]/scale*105)).join(" ");
      const axes='<path d="M20 14 V125 H300" stroke="currentColor" fill="none"/><text x="20" y="141" font-size="10" fill="currentColor">0</text><text x="160" y="141" text-anchor="middle" font-size="10" fill="currentColor">0,5</text><text x="300" y="141" text-anchor="end" font-size="10" fill="currentColor">1</text>';
      get("summary").textContent="Prior Beta("+r.prior.join(", ")+") → posterior Beta("+r.posterior.join(", ")+")";
      get("density").innerHTML=`<svg viewBox="0 0 320 150" style="width:100%;max-width:500px" role="img" aria-label="Prior og posterior på felles tetthetsskala">${axes}<path d="${curve("prior",max)}" stroke="#b77928" stroke-width="2" fill="none" stroke-dasharray="5 3"/><path d="${curve("posterior",max)}" stroke="#709efa" stroke-width="2" fill="none"/></svg><p>Stiplet: prior · heltrukket: posterior</p>`;
      get("likelihood").innerHTML=`<svg viewBox="0 0 320 150" style="width:100%;max-width:500px" role="img" aria-label="Relativ likelihood">${axes}<path d="${curve("likelihood",1)}" stroke="#7bab91" stroke-width="2" fill="none"/></svg><p>Relativ likelihood (maksimum = 1)</p>`;
      get("mean").textContent="Posterior forventning og prediktiv sannsynlighet: "+fmt(r.mean);
      get("interval").textContent="95 % kredibilitetsintervall: "+fmt(r.lower)+" til "+fmt(r.upper);
      get("above").textContent="Posterior P(p > 0,5): "+percent(r.above);
    }
    function sync(k){const n=Number(get("n").value);get("k").innerHTML=Array.from({length:n+1},(_,i)=>`<option value="${i}">${i}</option>`).join("");get("k").value=String(Math.min(n,k));update();}
    get("prior").addEventListener("change",update);get("k").addEventListener("change",update);get("n").addEventListener("change",()=>sync(Number(get("k").value)));
    get("exam").addEventListener("click",()=>renderAcademyExam(academyResearchBayesExam(),"research-bayes"));sync(7);
  }
  function researchMetaModel(heterogeneity,method,omit){
 if(![0,1,2].includes(heterogeneity)||!["common","random"].includes(method)||!Number.isInteger(omit)||omit<0||omit>6)return null;
 // Fictional comparable mean differences, known standard errors. DL moment estimator for tau squared.
 const offsets=[-.12,.10,-.06,.08,.02,-.02],spread=[-.5,.3,-.4,.7,-.25,.5],ses=[.12,.18,.24,.15,.30,.20];
 const studies=offsets.map((v,i)=>({id:i+1,effect:.4+v+heterogeneity*spread[i],se:ses[i]})).filter(s=>s.id!==omit);
 const sum=a=>a.reduce((s,v)=>s+v,0),weights=studies.map(s=>1/s.se**2),sw=sum(weights);
 const common=sum(studies.map((s,i)=>s.effect*weights[i]))/sw,Q=sum(studies.map((s,i)=>weights[i]*(s.effect-common)**2)),df=studies.length-1,C=sw-sum(weights.map(w=>w*w))/sw,tau2=Math.max(0,(Q-df)/C),i2=Q>0?Math.max(0,(Q-df)/Q):0;
 const w=studies.map(s=>1/(s.se**2+(method==="random"?tau2:0))),total=sum(w),mean=sum(studies.map((s,i)=>s.effect*w[i]))/total,se=Math.sqrt(1/total),z=1.959963984540054;
 return {studies:studies.map((s,i)=>({...s,weight:w[i]/total,lower:s.effect-z*s.se,upper:s.effect+z*s.se})),mean,se,lower:mean-z*se,upper:mean+z*se,Q,df,tau2,i2,method};
}
  function academyResearchMetaExam(){return {
  "id": "research_meta_v1",
  "research": "meta_lab",
  "title": "Metaanalytisk forskningslaboratorium",
  "questions": [
    {
      "id": "research_meta_1",
      "module_id": "metode",
      "stage": "Invers-variansvekting",
      "prompt": "Invers-variansvekting – To uavhengige studier estimerer samme effekt. Standardfeilene er 0,10 og 0,20. Hva er forholdet mellom vektene i en felles-effekt-modell?",
      "options": [
        "Begge får samme vekt.",
        "Den første får fire ganger vekten til den andre.",
        "Den første får dobbelt så stor vekt."
      ],
      "correct": 1,
      "feedback": [
        "Presisjonen er forskjellig.",
        "Vekten er 1/SE², altså 100 mot 25.",
        "Standardfeilen kvadreres før inversen beregnes."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_2",
      "module_id": "metode",
      "stage": "Forest plot",
      "prompt": "Forest plot – Hva representerer en vannrett linje omkring et studieestimat i dette laboratoriet?",
      "options": [
        "Sannsynligheten for at studien er uredelig.",
        "Studiepopulasjonens individuelle minimum og maksimum.",
        "Et 95 prosent konfidensintervall for studieeffekten."
      ],
      "correct": 2,
      "feedback": [
        "Dette kan ikke leses av intervallet.",
        "Linjen beskriver usikkerhet i estimatet.",
        "Intervallene beregnes her som estimat ± 1,96 × standardfeil."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_3",
      "module_id": "metode",
      "stage": "Felles effekt",
      "prompt": "Felles effekt – Hvilken antakelse kjennetegner den klassiske felles-effekt-modellen i øvelsen?",
      "options": [
        "Studiene estimerer én felles underliggende effekt; avvik skyldes utvalgsvariasjon under modellen.",
        "Studiene må ha identiske observerte estimater.",
        "Alle studiene har nødvendigvis samme utvalgsstørrelse."
      ],
      "correct": 0,
      "feedback": [
        "Antakelsen gjelder underliggende effekt, ikke identiske observerte tall.",
        "Observerte estimater kan variere.",
        "Ulike presisjoner håndteres gjennom vekter."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_4",
      "module_id": "metode",
      "stage": "Varierende effekter",
      "prompt": "Varierende effekter – Hva uttrykker tau² i en modell med varierende effekter?",
      "options": [
        "Andelen studier som er statistisk signifikante.",
        "Standardfeilen til den største enkeltstudien.",
        "Estimert varians mellom underliggende studieeffekter."
      ],
      "correct": 2,
      "feedback": [
        "Signifikansstatus er ikke et heterogenitetsmål.",
        "Det gjelder variasjon mellom studieeffekter.",
        "Tau² har enhet lik effektmålets kvadrat."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_5",
      "module_id": "metode",
      "stage": "Heterogenitet",
      "prompt": "Heterogenitet – Hva beskriver I² i vanlig Q-basert metaanalyse?",
      "options": [
        "Et estimat av andelen observert variasjon i studieestimater knyttet til heterogenitet fremfor utvalgsvariasjon.",
        "Sannsynligheten for at alle studieeffekter har samme fortegn.",
        "Prosentandelen av deltakere som responderer på tiltaket."
      ],
      "correct": 0,
      "feedback": [
        "I² beregnes her som maks(0,(Q−df)/Q); tolkningen avhenger av presisjon og modell.",
        "I² forteller ikke direkte om fortegn.",
        "I² er ikke et responsmål."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_6",
      "module_id": "metode",
      "stage": "Sensitivitetsanalyse",
      "prompt": "Sensitivitetsanalyse – Det samlede estimatet endres mye når én studie utelates. Hva er en god fremgangsmåte?",
      "options": [
        "Erklære at metaanalysen beviser at studien er feil.",
        "Undersøke studiens kvalitet, vekt, kontekst og betydning, og rapportere sensitiviteten.",
        "Fjerne studien permanent bare fordi resultatet blir mer ønskelig."
      ],
      "correct": 1,
      "feedback": [
        "Innflytelse er ikke bevis på feil.",
        "Sensitivitet bør rapporteres og faglig begrunnes.",
        "Resultatstyrt eksklusjon kan gi skjevhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_7",
      "module_id": "metode",
      "stage": "Sammenlignbarhet",
      "prompt": "Sammenlignbarhet – Hvorfor bør man undersøke om studiene har sammenlignbare utfall og effektmål før sammenstilling?",
      "options": [
        "Et presist samlet tall kan være misvisende dersom estimatene ikke besvarer et meningsfullt felles spørsmål.",
        "Fordi alle studier må bruke nøyaktig samme ordlyd.",
        "Fordi heterogenitet automatisk korrigerer alle måleforskjeller."
      ],
      "correct": 0,
      "feedback": [
        "En syntese trenger en fortolkbar målparameter.",
        "Sammenlignbarhet krever ikke alltid identiske ord.",
        "En random-effects-modell løser ikke konseptuell inkompatibilitet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_8",
      "module_id": "metode",
      "stage": "Publiseringsskjevhet",
      "prompt": "Publiseringsskjevhet – En metaanalyse har seks små studier med positive funn. Hvilken vurdering er forsvarlig?",
      "options": [
        "Seks studier er alltid nok til å utelukke publiseringsskjevhet.",
        "Selektiv tilgjengelighet kan skape skjevhet, og en liten studiebank gir begrenset grunnlag for diagnostikk.",
        "Et smalt konfidensintervall beviser at manglende studier ikke finnes."
      ],
      "correct": 1,
      "feedback": [
        "Et lite antall studier gir ikke slik garanti.",
        "Søkestrategi, registrering og seleksjon må vurderes.",
        "Konfidensintervallet beskriver ikke nødvendigvis seleksjonsskjevhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_meta_9",
      "module_id": "metode",
      "stage": "Intervallfortolkning",
      "prompt": "Intervallfortolkning – Hva bør man skille mellom ved en modell for varierende effekter?",
      "options": [
        "Samlet konfidensintervall og individuell deltakers skår er alltid identiske.",
        "Et konfidensintervall for gjennomsnittseffekten viser nødvendigvis alle fremtidige studieeffekter.",
        "Usikkerhet om gjennomsnittseffekten og variasjon i underliggende effekter mellom studier."
      ],
      "correct": 2,
      "feedback": [
        "Intervallene gjelder ulike størrelser.",
        "Et prediksjonsintervall for en ny studieeffekt krever en egen beregning og antakelser.",
        "Gjennomsnitt og heterogenitet er forskjellige størrelser."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchMetaStatus(bayes,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_meta_v1"&&exam.research==="meta_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&bayes?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchMetaStatus(){return academyResearchMetaStatus(getAcademyResearchBayesStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchMetaExam());}
  function renderAcademyResearchMeta(){
    const status=getAcademyResearchMetaStatus();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-meta-detail><h3>Metaanalytisk forskningslaboratorium</h3><p>Undervisningsutkast. Seks fiktive, uavhengige studier av samme læringsutfall med sammenlignbare gjennomsnittsdifferanser og gitte standardfeil. Ingen faktiske forskningsresultater.</p><section><h4>Metaanalyse og forest plot</h4><div class="lab-controls"><label>Variasjon mellom studieestimater<select data-rma-heterogeneity><option value="0">Lav</option><option value="1" selected>Moderat</option><option value="2">Høy</option></select></label><label>Modell<select data-rma-method><option value="common">Felles effekt</option><option value="random" selected>Varierende effekter (random effects)</option></select></label><label>Sensitivitet – utelat én studie<select data-rma-omit><option value="0">Ingen</option>${Array.from({length:6},(_,i)=>`<option value="${i+1}">Studie ${i+1}</option>`).join("")}</select></label></div><p data-rma-summary aria-live="polite"></p><div data-rma-forest></div><p>Firkantenes areal er proporsjonalt med studienes relative vekt; linjene er 95 % konfidensintervaller. Diamanten viser det samlede estimatet og dets intervall. Den vertikale stiplede linjen viser null effekt.</p><details><summary>Studier og vekter</summary><div data-rma-weights></div></details></section><section><h4>Heterogenitet og tolkning</h4><p data-rma-hetero></p><p>Q beregnes med invers-variansvekter. I² = maks(0,(Q−df)/Q), med 0 ved Q=0. Tau² estimeres med DerSimonian–Laird og inngår i random-effects-vektene 1/(SE²+tau²). En felles-effekt-modell bruker 1/SE².</p><p>Dette er en forenklet undervisningsmodell med normalbaserte intervaller. Ved få studier kan tau² være svært usikker og slike intervaller underdekke; mer robuste metoder som REML og Hartung–Knapp kan vurderes. Intervallet er for samlet effekt, ikke et prediksjonsintervall for en ny studie. Ingen automatisk eksklusjon eller konklusjon om publiseringsskjevhet. Ingen innstillinger lagres.</p></section><section><h4>Metaanalytisk kompetanseprøve</h4><button type="button" class="psychology-room-primary" data-rma-exam>${status.passed?"Repeter metaanalyseprøven →":"Start metaanalyseprøven →"}</button>${status.passed?'<p data-rma-proof>Metaanalysemerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</section></article>`));
    bindBack();
    const get=k=>document.querySelector("[data-rma-"+k+"]"),fmt=v=>v.toFixed(3).replace(".",",");
    function update(){
      const r=researchMetaModel(Number(get("heterogeneity").value),get("method").value,Number(get("omit").value));
      const left=Math.min(0,r.lower,...r.studies.map(s=>s.lower))-.15,right=Math.max(0,r.upper,...r.studies.map(s=>s.upper))+.15,x=v=>78+(v-left)/(right-left)*232,sy=i=>22+30*i,py=sy(r.studies.length),h=py+40;
      get("summary").textContent="Samlet effekt: "+fmt(r.mean)+" · 95 % KI "+fmt(r.lower)+" til "+fmt(r.upper)+" · "+r.studies.length+" studier";
      get("forest").innerHTML=`<svg viewBox="0 0 330 ${h}" style="width:100%;max-width:540px" role="img" aria-label="Forest plot med studieestimater, intervaller og samlet effekt"><line x1="${x(0)}" x2="${x(0)}" y1="8" y2="${py+12}" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>${r.studies.map((s,i)=>{const y=sy(i),size=19*Math.sqrt(s.weight);return `<text x="3" y="${y+4}" font-size="11" fill="currentColor">Studie ${s.id}</text><line x1="${x(s.lower)}" x2="${x(s.upper)}" y1="${y}" y2="${y}" stroke="#709efa" stroke-width="1.8"/><rect x="${x(s.effect)-size/2}" y="${y-size/2}" width="${size}" height="${size}" fill="#709efa"/>`;}).join("")}<text x="3" y="${py+4}" font-size="11" fill="currentColor">Samlet</text><polygon points="${x(r.lower)},${py} ${x(r.mean)},${py-9} ${x(r.upper)},${py} ${x(r.mean)},${py+9}" fill="#7bab91"/><line x1="78" x2="310" y1="${py+19}" y2="${py+19}" stroke="currentColor"/><text x="78" y="${py+33}" font-size="10" fill="currentColor">${fmt(left)}</text><text x="310" y="${py+33}" text-anchor="end" font-size="10" fill="currentColor">${fmt(right)}</text></svg>`;
      get("weights").innerHTML=r.studies.map(s=>`<p>Studie ${s.id}: effekt ${fmt(s.effect)} · SE ${fmt(s.se)} · 95 % KI ${fmt(s.lower)} til ${fmt(s.upper)} · vekt ${(100*s.weight).toFixed(1)} %</p>`).join("");
      get("hetero").textContent="Q = "+fmt(r.Q)+" · df = "+r.df+" · I² = "+(100*r.i2).toFixed(1)+" % · tau² (DL) = "+fmt(r.tau2);
    }
    document.querySelectorAll("[data-research-meta-detail] select").forEach(s=>s.addEventListener("change",update));
    get("exam").addEventListener("click",()=>renderAcademyExam(academyResearchMetaExam(),"research-meta"));update();
  }
  function academyResearchPublicationData(){return {
  "title": "Gjenhentingsøving og kunnskap etter én uke",
  "facts": "Konstruert studie: 80 fiktive voksne studenter, tilfeldig fordelt 40/40. Primærutfall: poeng på en kunnskapsprøve etter én uke. Estimert differanse (gjenhenting minus gjenlesing): +3 poeng; 95 % KI −1 til 7. Ett måletidspunkt. Ingen virkelige data eller personer.",
  "sections": [
    {
      "id": "intro",
      "title": "Innledning",
      "draft": "Gjenhenting er alltid bedre enn gjenlesing, derfor undersøker vi læring.",
      "revised": "Vi undersøker om gjenhentingsøving, sammenlignet med gjenlesing, påvirker kunnskap målt etter én uke.",
      "why": "Formuler et avgrenset spørsmål uten å forutsette resultatet."
    },
    {
      "id": "method",
      "title": "Metode",
      "draft": "Vi delte studentene i grupper og målte læringen.",
      "revised": "I den konstruerte studien ble 80 voksne studenter tilfeldig fordelt til gjenhenting eller gjenlesing, 40 per gruppe. Primærutfallet var poeng på en kunnskapsprøve etter én uke.",
      "why": "Rapporter design, grupper og måletidspunkt. En virkelig artikkel må også dokumentere rekruttering, randomiseringsprosedyre, instrument, frafall, analyseplan og etikk."
    },
    {
      "id": "results",
      "title": "Resultater",
      "draft": "Gjenhenting virket klart bedre.",
      "revised": "Estimert gjennomsnittsdifferanse var +3 poeng (gjenhenting minus gjenlesing), med 95 % konfidensintervall fra −1 til 7.",
      "why": "Rapporter estimat og usikkerhet. Intervallet omfatter null; resultatet er ikke entydig."
    },
    {
      "id": "discussion",
      "title": "Diskusjon",
      "draft": "Studien viser at alle bør bruke gjenhenting og at effekten varer i årevis.",
      "revised": "Estimatet peker mot en positiv forskjell, men intervallet er også forenlig med null og en liten negativ forskjell. Studien sier ikke noe om utfall utover én uke. Videre forskning bør undersøke presisjon, generaliserbarhet og lengre oppfølging.",
      "why": "Skille funn, tolkning, begrensninger og videre forskning. Unngå generalisering utover designet."
    }
  ],
  "reviews": [
    {
      "id": "r1",
      "review": "Fagfelle 1: Konklusjonen er sterkere enn estimatet og intervallet tillater.",
      "choices": [
        "Behold konklusjonen fordi punktestimatet er positivt.",
        "Revider konklusjonen og rapporter både estimat og usikkerhet.",
        "Fjern intervallet for å gjøre teksten tydeligere."
      ],
      "correct": 1,
      "feedback": [
        "Positivt punktestimat alene gir ikke sikker evidens.",
        "Svar til fagfellen: Vi har endret resultat- og diskusjonsavsnittene slik at usikkerheten kommer tydelig frem.",
        "Usikkerhet må ikke skjules."
      ]
    },
    {
      "id": "r2",
      "review": "Fagfelle 2: Beskriv randomiseringsprosedyren nærmere.",
      "choices": [
        "Oppgi at prosedyren ikke er spesifisert i øvingsgrunnlaget; i en reell artikkel må den dokumenteres fra protokollen.",
        "Oppfinn et tilfeldig tallgeneratorfrø og kall det originalprosedyren.",
        "Avvis kommentaren fordi gruppene er like store."
      ],
      "correct": 0,
      "feedback": [
        "Svar til fagfellen: Grunnlaget angir tilfeldig fordeling, men ikke prosedyren. Vi markerer denne begrensningen fremfor å konstruere dokumentasjon.",
        "Å oppfinne metodeopplysninger er fabrikkering.",
        "Like grupper dokumenterer ikke randomiseringsprosessen."
      ]
    },
    {
      "id": "r3",
      "review": "Fagfelle 3: Vis at læringseffekten varer i seks måneder.",
      "choices": [
        "Endre måletidspunktet i resultatdelen.",
        "Skriv at det positive estimatet sannsynligvis gjelder i seks måneder.",
        "Forklar at utfallet ikke er målt etter seks måneder; foreslå videre forskning."
      ],
      "correct": 2,
      "feedback": [
        "Det ville forfalske studiegrunnlaget.",
        "En slik generalisering støttes ikke av dataene.",
        "Svar til fagfellen: Vi har presisert at oppfølgingen er begrenset til én uke. Lengre oppfølging må undersøkes i en ny studie."
      ]
    },
    {
      "id": "r4",
      "review": "Redaktøren ber om rådata. Tenk deg at en virkelig studie inneholder identifiserbare opplysninger.",
      "choices": [
        "Last opp alle rådata offentlig uten vurdering.",
        "Avklar personvern, tillatelser og egnede delingsformer; opplys hva som kan deles.",
        "Påstå at dataene er åpne selv om ingen har tilgang."
      ],
      "correct": 1,
      "feedback": [
        "Åpenhet opphever ikke personvernansvar.",
        "Svar: Vi beskriver tilgjengelighet og begrensninger, og vurderer aggregater, syntetiske data eller kontrollert tilgang når det er forsvarlig.",
        "En tilgjengelighetserklæring må være korrekt."
      ]
    }
  ]
};}
  function researchPublicationReview(manuscript,selected){
 if(!selected||typeof selected!=="object"||Array.isArray(selected)||Object.keys(selected).some(k=>!manuscript.reviews.some(r=>r.id===k)))return null;
 const rows=manuscript.reviews.map(r=>{const answer=Object.prototype.hasOwnProperty.call(selected,r.id)?selected[r.id]:null;if(answer!==null&&(!Number.isInteger(answer)||answer<0||answer>=r.choices.length))return null;return {id:r.id,answer,match:answer===null?null:answer===r.correct,feedback:answer===null?"":r.feedback[answer]};});
 if(rows.some(r=>!r))return null;
 return {rows,answered:rows.filter(r=>r.answer!==null).length,matched:rows.filter(r=>r.match===true).length};
}
  function academyResearchPublicationExam(){return {
  "id": "research_publication_v1",
  "research": "publication_lab",
  "title": "Vitenskapelig publiseringsakademi",
  "questions": [
    {
      "id": "research_publication_1",
      "module_id": "metode",
      "stage": "IMRaD",
      "prompt": "IMRaD – Hvor hører en detaljert beskrivelse av utvalg, måleinstrument og analyseplan vanligvis hjemme i en empirisk IMRaD-artikkel?",
      "options": [
        "Diskusjon.",
        "Metode.",
        "Resultater."
      ],
      "correct": 1,
      "feedback": [
        "Diskusjonen fortolker funnene.",
        "Metodedelen gir grunnlag for å vurdere og gjenta undersøkelsen.",
        "Resultater presenterer funnene."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_2",
      "module_id": "metode",
      "stage": "Resultatrapportering",
      "prompt": "Resultatrapportering – Et estimat er +3 poeng med 95 % KI −1 til 7. Hvilken formulering er mest presis?",
      "options": [
        "Estimert differanse er +3 poeng; intervallet omfatter null og viser usikkerhet.",
        "Tiltaket virker definitivt hos alle.",
        "Tiltaket har definitivt ingen effekt."
      ],
      "correct": 0,
      "feedback": [
        "Rapporter både estimatet og usikkerheten.",
        "Resultatet begrunner ikke en universell effekt.",
        "Intervallet beviser ikke eksakt null effekt."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_3",
      "module_id": "metode",
      "stage": "Diskusjon",
      "prompt": "Diskusjon – En studie måler kunnskap etter én uke. Hva kan diskusjonen si om seks måneders effekt?",
      "options": [
        "At effekten må vare minst seks måneder.",
        "At effekten må ha forsvunnet etter seks måneder.",
        "At lengre oppfølging ikke er undersøkt og krever ytterligere evidens."
      ],
      "correct": 2,
      "feedback": [
        "Utfall etter seks måneder er ikke målt.",
        "Fravær av måling er ikke bevis for fravær av effekt.",
        "Avgrens slutningen til faktisk undersøkt tidsrom."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_4",
      "module_id": "metode",
      "stage": "Fagfellevurdering",
      "prompt": "Fagfellevurdering – En fagfelle påpeker at konklusjonen overdriver funnene. Hva er en god respons?",
      "options": [
        "Avvis alltid innvendinger som gjelder fortolkningen.",
        "Endre rådata slik at konklusjonen blir sann.",
        "Vurder innvendingen, revider teksten når den er berettiget, og forklar endringen konkret."
      ],
      "correct": 2,
      "feedback": [
        "Kritikk bør vurderes saklig.",
        "Endring av data for å oppnå ønsket resultat er uakseptabelt.",
        "Faglig begrunnede revisjoner kan forbedre manuskriptet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_5",
      "module_id": "metode",
      "stage": "Revisjonsbrev",
      "prompt": "Revisjonsbrev – Hvordan bør et svarbrev til fagfellene organiseres?",
      "options": [
        "Bare med en generell takk, uten å angi endringer.",
        "Punktvis, med kommentar, begrunnet respons og henvisning til endringer eller forklaring på uenighet.",
        "Med personkarakteristikker av fagfellene."
      ],
      "correct": 1,
      "feedback": [
        "En generell takk dokumenterer ikke revisjonene.",
        "Et punktvis svar gjør endringene etterprøvbare.",
        "Svar på faglig innhold, ikke person."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_6",
      "module_id": "metode",
      "stage": "Forfatterskap",
      "prompt": "Forfatterskap – En kollega har ikke bidratt faglig, men har høy status. Hva er forsvarlig?",
      "options": [
        "Avklar relevante forfatterskapskriterier og dokumenter faktiske bidrag; ikke gi æresforfatterskap.",
        "Gi automatisk forfatterskap på grunn av status.",
        "Skjul hvem som faktisk gjorde analysen."
      ],
      "correct": 0,
      "feedback": [
        "Forfatterskap må følge relevante kriterier og reelle bidrag.",
        "Status alene er ikke grunnlag for forfatterskap.",
        "Åpenhet om bidrag styrker ansvarliggjøring."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_7",
      "module_id": "metode",
      "stage": "Interessekonflikt",
      "prompt": "Interessekonflikt – En finansieringskilde har økonomisk interesse i resultatet. Hva bør forskeren gjøre?",
      "options": [
        "Anta at finansiering automatisk beviser uredelighet.",
        "Opplyse om finansiering, relevante interesser og finansieringskildens rolle.",
        "Skjule finansieringen dersom resultatet er signifikant."
      ],
      "correct": 1,
      "feedback": [
        "En interessekonflikt er ikke i seg selv bevis på uredelighet.",
        "Transparens gjør det mulig å vurdere påvirkning.",
        "Signifikans endrer ikke behovet for åpenhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_8",
      "module_id": "metode",
      "stage": "Kildebruk",
      "prompt": "Kildebruk – Hvordan bør en forsker håndtere en annen artikkels idé som gjenfortelles med egne ord?",
      "options": [
        "Føre opp en tilfeldig kilde som ligner.",
        "Unngå kildehenvisning fordi ordlyden er ny.",
        "Henvise til den relevante kilden og gjengi idéen presist."
      ],
      "correct": 2,
      "feedback": [
        "En irrelevant kilde gir misvisende dokumentasjon.",
        "Parafraser av andres idéer krever også kildehenvisning.",
        "Kilden skal være reell, relevant og etterprøvbar."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_publication_9",
      "module_id": "metode",
      "stage": "Rettelser",
      "prompt": "Rettelser – Et publisert resultat inneholder en vesentlig regnefeil. Hva er en forsvarlig første reaksjon?",
      "options": [
        "Undersøke konsekvensene, dokumentere feilen og kontakte tidsskriftet for egnet åpen rettelse eller annen oppfølging.",
        "Skjule feilen dersom ingen har oppdaget den.",
        "Endre den offentlige teksten i hemmelighet."
      ],
      "correct": 0,
      "feedback": [
        "Rettelse eller tilbaketrekking avhenger av feilens omfang og tidsskriftets prosedyre.",
        "Feil bør ikke skjules.",
        "Åpen dokumentasjon er viktig."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchPublicationStatus(meta,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_publication_v1"&&exam.research==="publication_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&meta?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchPublicationStatus(){return academyResearchPublicationStatus(getAcademyResearchMetaStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchPublicationExam());}
  function renderAcademyResearchPublication(){
    const status=getAcademyResearchPublicationStatus(),d=academyResearchPublicationData();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-publication-detail><h3>Vitenskapelig publiseringsakademi</h3><p>Undervisningsutkast. Fiktivt manuskript og simulerte fagfeller. Ingen faktisk innsending, fagfellevurdering eller publisering.</p><section><h4>${escapeHtml(d.title)}</h4><p>${escapeHtml(d.facts)}</p><p>IMRaD (Introduction, Methods, Results and Discussion) er en vanlig struktur for empiriske artikler, men ikke et universelt krav. Sammendrag, referanser, bidrag, finansiering og data-/kodeerklæringer tilpasses tidsskriftet og studietypen.</p><h4>Manuskriptverksted</h4>${d.sections.map(s=>`<fieldset class="psychology-room-question" data-rpu-section="${s.id}" style="min-width:0"><legend>${escapeHtml(s.title)}</legend><p data-rpu-text>${escapeHtml(s.draft)}</p><label><input type="checkbox" data-rpu-revise> Vis revidert avsnitt</label><p data-rpu-reason aria-live="polite"></p></fieldset>`).join("")}<p data-rpu-revision-status role="status"></p></section><section><h4>Fagfellevurdering og revisjonsbrev</h4><p>Velg den faglig best begrunnede responsen. En simulert respons er ikke et faktisk svarbrev eller en endelig godkjenning.</p>${d.reviews.map(r=>`<fieldset class="psychology-room-question" data-rpu-review="${r.id}" style="min-width:0"><legend>${escapeHtml(r.review)}</legend>${r.choices.map((c,i)=>`<label><input type="radio" name="rpu_${r.id}" value="${i}"> ${escapeHtml(c)}</label>`).join("")}<p data-rpu-feedback aria-live="polite"></p></fieldset>`).join("")}<p data-rpu-review-status role="status"></p><details><summary>Eksempel på punktvis revisjonsbrev</summary><div data-rpu-letter></div></details><button type="button" class="psychology-room-back" data-rpu-reset>Nullstill øvelsen</button></section><section><h4>Publiseringsetikk</h4><p>Oppgi faktiske forfatterbidrag, finansiering og relevante interessekonflikter. Henvis til kilder også ved parafrasering. Del data og kode bare når det er forsvarlig, og rapporter tilgjengelighet korrekt. Ved feil i publisert forskning må konsekvensene undersøkes og egnet åpen rettelse vurderes.</p><p>Manuskriptøvelsen mangler detaljer som ville vært nødvendige i en faktisk forskningsartikkel. Ikke oppfinn protokollopplysninger, referanser eller data. Ingen øvingssvar lagres.</p></section><section><h4>Publiseringsprøve</h4><button type="button" class="psychology-room-primary" data-rpu-exam>${status.passed?"Repeter publiseringsprøven →":"Start publiseringsprøven →"}</button>${status.passed?'<p data-rpu-proof>Publiseringsmerke oppnådd · 9 av 9 riktige. Internt læringsmerke, ikke akkreditert.</p>':""}</section></article>`));
    bindBack();
    const get=k=>document.querySelector("[data-rpu-"+k+"]");
    function update(){
      let revised=0;
      document.querySelectorAll("[data-rpu-section]").forEach((field,i)=>{const s=d.sections[i],checked=field.querySelector("[data-rpu-revise]").checked;revised+=Number(checked);field.querySelector("[data-rpu-text]").textContent=checked?s.revised:s.draft;field.querySelector("[data-rpu-reason]").textContent=checked?s.why:"";});
      get("revision-status").textContent=revised+" av "+d.sections.length+" avsnitt revidert";
      const fields=[...document.querySelectorAll("[data-rpu-review]")],selected=Object.fromEntries(fields.map(f=>{const c=f.querySelector("input:checked");return [f.dataset.rpuReview,c?Number(c.value):null];})),r=researchPublicationReview(d,selected);
      fields.forEach((f,i)=>{const row=r.rows[i];f.querySelector("[data-rpu-feedback]").textContent=row.feedback;});
      get("review-status").textContent=r.answered+" av "+d.reviews.length+" kommentarer vurdert · "+r.matched+" samsvarer med eksempelresponsen";
      get("letter").innerHTML=r.rows.filter(row=>row.match===true).map(row=>`<p><strong>${escapeHtml(d.reviews.find(x=>x.id===row.id).review)}</strong></p><p>${escapeHtml(row.feedback)}</p>`).join("")||"<p>Velg begrunnede svar for å bygge eksempelbrevet.</p>";
    }
    document.querySelectorAll("[data-research-publication-detail] input").forEach(x=>x.addEventListener("change",update));
    get("reset").addEventListener("click",()=>{document.querySelectorAll("[data-research-publication-detail] input").forEach(x=>x.checked=false);update();});
    get("exam").addEventListener("click",()=>renderAcademyExam(academyResearchPublicationExam(),"research-publication"));update();
  }
  function academyResearchStudioData(){return {
  "title": "Aktiv gjenhenting eller gjenlesing?",
  "groups": {
    "retrieval": [
      8,
      10,
      12,
      13,
      14,
      16,
      18,
      19
    ],
    "reread": [
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15
    ]
  },
  "stages": [
    {
      "id": "question",
      "title": "Problemstilling",
      "prompt": "Hvilket spørsmål kan forsøket besvare?",
      "options": [
        "Er gjenhenting best for alle?",
        "Hva er forskjellen i gjennomsnittlig kunnskapsprøveskår etter én uke mellom metodene?",
        "Hvordan har hukommelsen utviklet seg historisk?"
      ],
      "correct": 1,
      "feedback": [
        "For bredt.",
        "Spørsmålet avgrenser sammenligning, utfall og tidspunkt.",
        "Krever et annet design."
      ],
      "record": "Sammenlign gjennomsnittlig kunnskapsprøveskår etter én uke."
    },
    {
      "id": "protocol",
      "title": "Protokoll og design",
      "prompt": "Velg analyseplan før dataene vises.",
      "options": [
        "Planlegg tilfeldig fordeling, like øvingsvilkår, åtte per gruppe, kunnskapsprøve etter én uke og tosidig Welch-analyse.",
        "Stopp datainnsamlingen når p < 0,05.",
        "Velg primærutfall etter resultatene."
      ],
      "correct": 0,
      "feedback": [
        "En avgrenset undervisningsprotokoll. Reelt utvalg må begrunnes separat.",
        "Resultatavhengig stopp kan øke feilraten.",
        "Skill planlagte og utforskende analyser."
      ],
      "record": "Simulert randomisert design, 8 per gruppe, ett primærutfall, Welch-analyse."
    },
    {
      "id": "ethics",
      "title": "Forskningsetikk",
      "prompt": "Hva må avklares før en virkelig studie?",
      "options": [
        "Studentstatus erstatter samtykke.",
        "Innhent tillatelser etter datainnsamling.",
        "Avklar risiko, frivillighet, informasjon, personvern og nødvendige tillatelser."
      ],
      "correct": 2,
      "feedback": [
        "Studentstatus opphever ikke krav.",
        "Avklar før rekruttering.",
        "Dette er en etikkplan, ikke faktisk godkjenning."
      ],
      "record": "Etikkplan: risiko, frivillighet, informasjon, personvern og nødvendige tillatelser."
    },
    {
      "id": "data",
      "title": "Datakontroll",
      "prompt": "En skår er uventet lav. Hva gjør du?",
      "options": [
        "Fjern skåren hvis den svekker effekten.",
        "Kontroller kilden og forhåndsbestemte regler; behold gyldige skårer.",
        "Erstatt skåren med ønsket verdi."
      ],
      "correct": 1,
      "feedback": [
        "Resultatstyrt eksklusjon kan skape skjevhet.",
        "Gyldige observasjoner beholdes.",
        "Dette forvrenger data."
      ],
      "record": "Datakontroll: 16 komplette fiktive observasjoner; ingen eksklusjoner."
    },
    {
      "id": "analysis",
      "title": "Analyse",
      "prompt": "Hvordan gjennomføres planlagt analyse?",
      "options": [
        "Beregn middelverdier, differanse og Welch-intervall.",
        "Analyser bare gruppen med høyest skår.",
        "Velg ensidig test etter å ha sett resultatet."
      ],
      "correct": 0,
      "feedback": [
        "Følger protokollen.",
        "Mangler sammenligning.",
        "Retningen må ikke velges resultatstyrt."
      ],
      "record": "Analyse: differanse i middelverdier, Welch t og 95 % konfidensintervall."
    },
    {
      "id": "interpretation",
      "title": "Fortolkning",
      "prompt": "Et 95 % konfidensintervall omfatter null. Hva kan du si?",
      "options": [
        "Metodene er bevist identiske.",
        "Alle får positiv effekt.",
        "Punktestimatet kan være positivt, men intervallet er også forenlig med null og negative forskjeller."
      ],
      "correct": 2,
      "feedback": [
        "Ikke-signifikans beviser ikke ekvivalens.",
        "Gjennomsnitt er ikke individuelle effekter.",
        "Behold estimat og usikkerhet."
      ],
      "record": "Fortolkning: usikkert positivt estimat, ingen slutning om ekvivalens eller langtidseffekt."
    },
    {
      "id": "review",
      "title": "Manuskript og fagfellekritikk",
      "prompt": "Fagfellen ber om seksmånedersdata som ikke finnes.",
      "options": [
        "Avgrens konklusjonen og forklar behovet for lengre oppfølging.",
        "Endre måletidspunktet i teksten.",
        "Oppfinn en referanse."
      ],
      "correct": 0,
      "feedback": [
        "Begrunn uenighet faglig.",
        "Dette forfalsker grunnlaget.",
        "Kilder må være reelle."
      ],
      "record": "Revisjonsnotat: kun én ukes oppfølging; nye data kreves for langtidsslutninger."
    }
  ]
};}
  function researchStudioProgress(d,answers){
 if(!Array.isArray(answers)||answers.length>d.stages.length||answers.some((v,i)=>!Number.isInteger(v)||v<0||v>=d.stages[i].options.length)||answers.slice(0,-1).some((v,i)=>v!==d.stages[i].correct))return null;
 const complete=answers.filter((v,i)=>v===d.stages[i].correct).length;
 return {complete,finished:complete===d.stages.length,records:d.stages.slice(0,complete).map(s=>s.record),feedback:answers.length?d.stages[answers.length-1].feedback[answers[answers.length-1]]:""};
}
  function researchStudioAnalysis(groups){
 const a=groups.retrieval,b=groups.reread;
 if(!Array.isArray(a)||!Array.isArray(b)||a.length!==8||b.length!==8||![...a,...b].every(Number.isFinite))return null;
 const stats=v=>{const mean=v.reduce((s,x)=>s+x,0)/v.length;return {mean,variance:v.reduce((s,x)=>s+(x-mean)**2,0)/(v.length-1)};};
 const x=stats(a),y=stats(b),v1=x.variance/8,v2=y.variance/8,se=Math.sqrt(v1+v2);
 if(!se)return null;
 const df=(v1+v2)**2/(v1*v1/7+v2*v2/7);
 const critical=[null,12.706204736,4.30265273,3.182446305,2.776445105,2.570581836,2.446911851,2.364624252,2.306004135,2.262157163,2.228138852,2.20098516,2.17881283,2.160368656,2.144786688][Math.floor(df+1e-10)];
 if(!critical)return null;
 const difference=x.mean-y.mean;
 return {x,y,difference,se,df,t:difference/se,lower:difference-critical*se,upper:difference+critical*se};
}
  function researchStudioAuditQuestions(){return [
  {
    "id": "studio_audit_1",
    "title": "Samme data og kode",
    "prompt": "En kollega gjentar beregningen med de samme dataene og metoden. Hva undersøkes?",
    "options": [
      "Beregningsmessig reproduserbarhet.",
      "Replikasjon med nye data.",
      "Utvalgets representativitet."
    ],
    "correct": 0,
    "feedback": [
      "Riktig: samme inngangsdata og beregningssteg.",
      "Replikasjon krever her nye data.",
      "Dette krever egen undersøkelse av utvalg."
    ]
  },
  {
    "id": "studio_audit_2",
    "title": "Nye data",
    "prompt": "Hva krever en uavhengig replikasjon av øvingsprosjektets spørsmål?",
    "options": [
      "Å kopiere den fiktive tabellen.",
      "En ny undersøkelse med egne data og beskrevet metode.",
      "Å endre den første analysen til den blir signifikant."
    ],
    "correct": 1,
    "feedback": [
      "Samme tabell gir ingen nye data.",
      "Riktig: nye data og en relevant metode.",
      "Resultatstyrte endringer er ikke replikasjon."
    ]
  },
  {
    "id": "studio_audit_3",
    "title": "Versjonering",
    "prompt": "Hva må dokumenteres når en beregning endres etter første analyse?",
    "options": [
      "Bare den nye konklusjonen.",
      "Ingenting hvis endringen er liten.",
      "Hva som ble endret, hvorfor, og hvilken versjon som ga hvilke resultater."
    ],
    "correct": 2,
    "feedback": [
      "Da forsvinner historikken.",
      "Små endringer kan påvirke resultatet.",
      "Riktig: dette gir sporbarhet."
    ]
  },
  {
    "id": "studio_audit_4",
    "title": "Intervall",
    "prompt": "Hvorfor oppgir rapporten at frihetsgradene rundes ned ved tabelloppslag?",
    "options": [
      "Fordi intervallet da er en uttrykkelig konservativ tilnærming.",
      "Fordi Welch alltid har heltallige frihetsgrader.",
      "Fordi avrunding gjør estimatet større."
    ],
    "correct": 0,
    "feedback": [
      "Riktig: lavere frihetsgrader gir bredere intervall her.",
      "Welch-frihetsgrader kan være desimaltall.",
      "Punktestimatet endres ikke."
    ]
  },
  {
    "id": "studio_audit_5",
    "title": "Tilgang",
    "prompt": "Hva er forsvarlig når reelle rådata inneholder identifiserbare opplysninger?",
    "options": [
      "Publiser alt uten vurdering.",
      "Vurder lovlig og etisk tilgang, minimer opplysninger og dokumenter begrensninger.",
      "Erstatt data i hemmelighet."
    ],
    "correct": 1,
    "feedback": [
      "Åpenhet opphever ikke personvern.",
      "Riktig: etterprøvbarhet må forenes med forsvarlig tilgang.",
      "Udokumenterte endringer bryter sporbarheten."
    ]
  },
  {
    "id": "studio_audit_6",
    "title": "Evidens",
    "prompt": "Hva dokumenterer rapporten med konstruerte skårer?",
    "options": [
      "At gjenhenting virker for alle.",
      "At en reell studie har blitt godkjent.",
      "En demonstrasjon av analyse og dokumentasjon, ikke empirisk evidens."
    ],
    "correct": 2,
    "feedback": [
      "Konstruerte tall kan ikke fastslå virkelige effekter.",
      "Ingen virkelig studie er gjennomført.",
      "Riktig: øvelsen viser metode, ikke et empirisk funn."
    ]
  }
];}
  function researchStudioReport(d,answers){
    const progress=researchStudioProgress(d,answers);
    if(!progress?.finished)return null;
    const a=researchStudioAnalysis(d.groups);
    if(!a)return null;
    return {schema:"psyko.research-studio.report.v1",status:"synthetic_teaching_example",title:d.title,protocol:{comparison:"Aktiv gjenhenting mot gjenlesing",outcome:"Kunnskapsprøveskår etter én uke",design:"Simulert randomisert togruppedesign",samplePerGroup:8,exclusions:0,analysis:"Tosidig Welch-analyse"},data:{retrieval:[...d.groups.retrieval],reread:[...d.groups.reread]},results:{means:[a.x.mean,a.y.mean],sampleVariances:[a.x.variance,a.y.variance],difference:a.difference,standardError:a.se,t:a.t,df:a.df,criticalDf:Math.floor(a.df+1e-10),confidenceLevel:0.95,confidenceInterval:[a.lower,a.upper],intervalMethod:"Konservativ t-kritisk verdi ved nedrundet frihetsgrad"},decisions:[...progress.records],limitations:["Konstruerte data; ingen faktisk datainnsamling eller empirisk evidens.","Ingen slutning om individuelle effekter, ekvivalens eller langtidsvirkning.","Reell studie krever egen dimensjonering og etiske og rettslige avklaringer."],methodReferences:["https://apastyle.apa.org/jars/quantitative.html","https://www.nationalacademies.org/read/25303/chapter/4","https://help.osf.io/article/330-registrations"]};
  }
  function academyResearchStudioExam(){return {
  "id": "research_studio_v1",
  "research": "studio_lab",
  "title": "Forskerstudioet – integrert forskningsprøve",
  "questions": [
    {
      "id": "research_studio_1",
      "module_id": "metode",
      "stage": "Problemstilling",
      "prompt": "Problemstilling – Hva gjør et forskningsspørsmål empirisk avgrenset?",
      "options": [
        "Bare stor datamengde.",
        "Et ønske om et bestemt resultat.",
        "Klart tiltak, sammenligning, utfall og tidspunkt."
      ],
      "correct": 2,
      "feedback": [
        "Datamengde er ikke avgrensning.",
        "Ønsket resultat definerer ikke en metode.",
        "Dette angir målparameteren."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_2",
      "module_id": "metode",
      "stage": "Protokoll",
      "prompt": "Protokoll – Hvorfor dokumentere stoppregelen før forsøket?",
      "options": [
        "For å gjøre analysevalget etterprøvbart og unngå uplanlagt resultatstyrt stopp.",
        "For å hindre all utforskning.",
        "For å garantere signifikans."
      ],
      "correct": 0,
      "feedback": [
        "Stoppregelen påvirker inferens.",
        "Utforskning kan merkes som sådan.",
        "Ingen garanti."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_3",
      "module_id": "metode",
      "stage": "Utvalg",
      "prompt": "Utvalg – Hva sier åtte fiktive skårer per gruppe om nødvendig utvalg i virkeligheten?",
      "options": [
        "Utvalg trenger aldri begrunnelse.",
        "Reell dimensjonering krever egne antakelser om presisjon, effekt og design.",
        "Åtte er alltid nok."
      ],
      "correct": 1,
      "feedback": [
        "Utvalg bør begrunnes.",
        "Dette er en didaktisk størrelse.",
        "Øvingsdata er ikke dimensjonering."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_4",
      "module_id": "metode",
      "stage": "Etikk",
      "prompt": "Etikk – Hva må skje før rekruttering til virkelig forskning?",
      "options": [
        "Avklar etiske og rettslige krav, risiko og personvern.",
        "Bestå et lokalt merke.",
        "Samle persondata før formålet er bestemt."
      ],
      "correct": 0,
      "feedback": [
        "Avklar før innsamling.",
        "Merket gir ingen forskningstillatelse.",
        "Formålet må avklares først."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_5",
      "module_id": "metode",
      "stage": "Datakvalitet",
      "prompt": "Datakvalitet – Hva gjør du med en gyldig observasjon som svekker effekten?",
      "options": [
        "Erstatt den med gjennomsnittet.",
        "Slett den.",
        "Behold den og følg dokumenterte regler."
      ],
      "correct": 2,
      "feedback": [
        "Ubegrunnet imputasjon forvrenger data.",
        "Resultatstyrt sletting er skjev.",
        "Dette ivaretar dataintegritet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_6",
      "module_id": "metode",
      "stage": "Welch",
      "prompt": "Welch – Hva skiller Welch-test fra en togruppetest med felles variansestimat?",
      "options": [
        "Den eliminerer konfundering.",
        "Den bruker separate variansestimater og forutsetter ikke lik populasjonsvarians.",
        "Den garanterer signifikans."
      ],
      "correct": 1,
      "feedback": [
        "Designproblemer består.",
        "Andre modellantakelser gjelder fortsatt.",
        "Ingen garanti."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_7",
      "module_id": "metode",
      "stage": "Konklusjon",
      "prompt": "Konklusjon – Hva er forsvarlig ved positivt estimat og intervall som omfatter null?",
      "options": [
        "Erklær bevist null effekt.",
        "Rapporter estimat og usikkerhet uten å hevde sikker effekt eller ekvivalens.",
        "Erklær bevist positiv effekt."
      ],
      "correct": 1,
      "feedback": [
        "Ikke-signifikans beviser ikke null.",
        "Begge deler rapporteres.",
        "Usikkerheten utelukker slik sikkerhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_8",
      "module_id": "metode",
      "stage": "Integrasjon",
      "prompt": "Integrasjon – Hvordan kan intervjuer bidra til en kvantitativ studie?",
      "options": [
        "Belyse erfaringer og kontekst uten å fjerne statistisk usikkerhet.",
        "Alltid bekrefte samme resultat.",
        "Gjøre p-verdien signifikant."
      ],
      "correct": 0,
      "feedback": [
        "Datakildene har ulike bidrag.",
        "Motstrid kan være informativ.",
        "Intervjuer endrer ikke testens p-verdi."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_9",
      "module_id": "metode",
      "stage": "Manuskript",
      "prompt": "Manuskript – Randomiseringsprosedyren mangler dokumentasjon. Hva gjør du?",
      "options": [
        "Oppfinn prosedyren.",
        "Skjul begrensningen.",
        "Undersøk original dokumentasjon og oppgi det som ikke kan verifiseres."
      ],
      "correct": 2,
      "feedback": [
        "Ikke fabrikkér.",
        "Begrensninger skal fremgå.",
        "Dette gir etterprøvbarhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_10",
      "module_id": "metode",
      "stage": "Fagfellekritikk",
      "prompt": "Fagfellekritikk – Fagfellen ber om en konklusjon uten datagrunnlag.",
      "options": [
        "Trekk alltid manuskriptet.",
        "Begrunn uenigheten og avgrens slutningen.",
        "Endre data."
      ],
      "correct": 1,
      "feedback": [
        "Tilbaketrekking er ikke alltid nødvendig.",
        "Faglig dialog kan inneholde begrunnet uenighet.",
        "Ikke manipuler data."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_11",
      "module_id": "metode",
      "stage": "Reproduserbarhet",
      "prompt": "Reproduserbarhet – Hva kreves for beregningsmessig etterprøvbarhet?",
      "options": [
        "Bare forfatterens navn.",
        "Bare skjermbilde.",
        "Dokumenterte data, kode, analysevalg og miljø med forsvarlig tilgang."
      ],
      "correct": 2,
      "feedback": [
        "Identitet erstatter ikke dokumentasjon.",
        "Ikke nok.",
        "Dette støtter gjenkjøring."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_studio_12",
      "module_id": "metode",
      "stage": "Kompetansebevis",
      "prompt": "Kompetansebevis – Hva dokumenterer studioets lokale bevis?",
      "options": [
        "Bestått intern kunnskapsprøve, ikke formell kvalifikasjon.",
        "Klinisk forskningsgodkjenning.",
        "En akkreditert forskergrad."
      ],
      "correct": 0,
      "feedback": [
        "Beviset har avgrenset omfang.",
        "Ingen slik godkjenning.",
        "Ingen akkreditert grad."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchStudioStatus(publication,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_studio_v1"&&exam.research==="studio_lab"&&qs.length===12&&new Set(qs.map(q=>q.id)).size===12&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&publication?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===12&&r.total===12);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchStudioStatus(){return academyResearchStudioStatus(getAcademyResearchPublicationStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchStudioExam());}
  function renderAcademyResearchStudio(){
    const status=getAcademyResearchStudioStatus(),d=academyResearchStudioData();
    if(!status.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    let answers=[],auditAnswers={};
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-studio-detail><h3>Forskerstudioet</h3><p>Undervisningsutkast. Fiktivt prosjekt uten faktiske deltakere, godkjenning eller innsending.</p><h4>${escapeHtml(d.title)}</h4><section><h4>Prosjektforløp</h4><p data-rst-progress role="status"></p><progress data-rst-bar max="7" value="0" aria-label="Fullførte prosjekttrinn"></progress><div data-rst-stage></div><div data-rst-data></div><p data-rst-feedback aria-live="polite"></p><button type="button" class="psychology-room-back" data-rst-reset>Start øvingsprosjektet på nytt</button></section><section><h4>Forskningsmappe</h4><div data-rst-portfolio></div><p>En lokal, midlertidig undervisningsmappe. Ingen øvingsvalg lagres.</p></section><section data-rst-audit hidden></section><section><h4>Integrert forskningsprøve</h4><p>Fullfør sju trinn for å åpne prøven i dette besøket. Kun bestått prøve lagres i eksisterende arkiv.</p><button type="button" class="psychology-room-primary" data-rst-exam disabled>${status.passed?"Repeter forskningsprøven →":"Start forskningsprøven →"}</button>${status.passed?'<p data-rst-proof>Forskerstudioets interne kompetansebevis oppnådd · 12 av 12 riktige. Ikke akkreditert eller en forskningsgodkjenning.</p>':""}</section></article>`));
    bindBack();
    const get=k=>document.querySelector("[data-rst-"+k+"]"),fmt=v=>v.toFixed(3).replace(".",",");
    function update(){
      const r=researchStudioProgress(d,answers),s=d.stages[r.complete],a=researchStudioAnalysis(d.groups);
      get("progress").textContent=r.complete+" av 7 trinn fullført";get("bar").value=r.complete;
      get("stage").innerHTML=s?`<fieldset class="psychology-room-question" style="min-width:0"><legend>${r.complete+1}. ${escapeHtml(s.title)}</legend><p>${escapeHtml(s.prompt)}</p><div class="academy-grid">${s.options.map((o,i)=>`<button type="button" class="psychology-room-list-item" data-rst-choice="${i}">${escapeHtml(o)}</button>`).join("")}</div></fieldset>`:"<p>Alle prosjekttrinn er fullført.</p>";
      get("data").innerHTML=r.complete>=3?`<details open><summary>Konstruert datasett</summary><p>Gjenhenting: ${d.groups.retrieval.join(", ")}</p><p>Gjenlesing: ${d.groups.reread.join(", ")}</p></details>`:"";
      if(r.complete>=5)get("data").innerHTML+=`<p>Gjennomsnitt: ${fmt(a.x.mean)} mot ${fmt(a.y.mean)}. Differanse: ${fmt(a.difference)}. Welch t = ${fmt(a.t)}, df = ${fmt(a.df)}. Konservativt 95 % KI (t-kritisk verdi ved nedrundet df): ${fmt(a.lower)} til ${fmt(a.upper)}.</p>`;
      get("feedback").textContent=r.feedback;
      get("portfolio").innerHTML=r.records.map(t=>`<p>${escapeHtml(t)}</p>`).join("")||"<p>Mappen bygges trinnvis.</p>";
      if(r.finished)get("portfolio").innerHTML+=`<h4>Simulert IMRaD-sammendrag</h4><p><strong>Innledning:</strong> Sammenligne læringsmetoder etter én uke.</p><p><strong>Metode:</strong> Simulert togruppedesign, åtte per gruppe, Welch-analyse.</p><p><strong>Resultat:</strong> Differanse ${fmt(a.difference)}, konservativt 95 % KI ${fmt(a.lower)} til ${fmt(a.upper)}.</p><p><strong>Diskusjon:</strong> Positivt estimat, men intervallet omfatter null. Ingen empirisk evidens følger av øvelsen.</p>`;
      const audit=get("audit"),report=researchStudioReport(d,answers),questions=researchStudioAuditQuestions();
      audit.hidden=!report;
      audit.innerHTML=report?`<h4>Etterprøvbar forskningsmappe</h4><p>Rapporten viser samme konstruerte inngangsdata, protokoll, beregningsvalg og begrensninger. Kopier JSON-teksten for å kunne kontrollere beregningen. Ingen innsending eller ny lagring.</p><details><summary>Vis maskinlesbar rapport</summary><label for="rst-report">Forskningsrapport (JSON)</label><textarea id="rst-report" data-rst-report readonly rows="10" style="width:100%;box-sizing:border-box">${escapeHtml(JSON.stringify(report,null,2))}</textarea></details><h4>Etterprøvbarhetsprøve</h4><p data-rst-audit-score role="status">${questions.filter(q=>auditAnswers[q.id]===q.correct).length} av ${questions.length} riktige · frivillig trening</p>${questions.map(q=>`<fieldset class="psychology-room-question" style="min-width:0"><legend>${escapeHtml(q.title)}</legend><p>${escapeHtml(q.prompt)}</p><div class="academy-grid">${q.options.map((o,i)=>`<button type="button" class="psychology-room-list-item" data-rst-audit-id="${q.id}" data-rst-audit-choice="${i}" aria-pressed="${auditAnswers[q.id]===i}">${escapeHtml(o)}</button>`).join("")}</div><p aria-live="polite">${Object.hasOwn(auditAnswers,q.id)?escapeHtml(q.feedback[auditAnswers[q.id]]):""}</p></fieldset>`).join("")}`:"";
      audit.querySelectorAll("[data-rst-audit-choice]").forEach(b=>b.addEventListener("click",()=>{auditAnswers[b.dataset.rstAuditId]=Number(b.dataset.rstAuditChoice);update();}));
      get("exam").disabled=!r.finished;
      document.querySelectorAll("[data-rst-choice]").forEach(b=>b.addEventListener("click",()=>{answers=[...answers.slice(0,r.complete),Number(b.dataset.rstChoice)];update();}));
    }
    get("reset").addEventListener("click",()=>{answers=[];auditAnswers={};update();});
    get("exam").addEventListener("click",()=>{if(researchStudioProgress(d,answers).finished)renderAcademyExam(academyResearchStudioExam(),"research-studio");});
    update();
  }
  function academyResearchDesignProjects(){return [
  {
    "id": "attention",
    "title": "Oppmerksomhet og varsler",
    "question": "Påvirker standardiserte, simulerte varsler prestasjonen i en kort oppmerksomhetsoppgave?",
    "steps": [
      {
        "title": "Hypotese",
        "prompt": "Velg en testbar, på forhånd formulert hypotese.",
        "options": [
          "Varsler kan endre gjennomsnittlig oppgaveskår sammenlignet med ingen varsler.",
          "Alle mennesker blir avhengige av varsler.",
          "Hypotesen bestemmes etter analysen."
        ],
        "correct": 0,
        "feedback": [
          "Avgrenser tiltak, sammenligning og utfall.",
          "For bredt og måler ikke avhengighet.",
          "Skill bekreftende og utforskende analyse."
        ]
      },
      {
        "title": "Design",
        "prompt": "Hvilket design passer en hypotese om en umiddelbar effekt?",
        "options": [
          "Intervju bare den gruppen med dårligst skår.",
          "Tilfeldig fordeling til varsler eller ingen varsler med like oppgavevilkår.",
          "Sammenlign selvvalgte mobilvaner uten kontroll."
        ],
        "correct": 1,
        "feedback": [
          "Seleksjon etter utfall gir skjevhet.",
          "Randomisering støtter kausal inferens gitt forsvarlig gjennomføring.",
          "Observasjonsdata alene gir svakere kausal identifikasjon."
        ]
      },
      {
        "title": "Måling",
        "prompt": "Velg primærutfall.",
        "options": [
          "Deltakerens navn.",
          "Endre utfallet etter resultatet.",
          "Antall korrekte svar innen fast tid, med forhåndsdefinert skåring."
        ],
        "correct": 2,
        "feedback": [
          "Ikke et relevant prestasjonsmål.",
          "Resultatstyrt utfallsvalg øker risiko for skjevhet.",
          "Et konkret, reproduserbart prestasjonsmål."
        ]
      },
      {
        "title": "Analyse",
        "prompt": "Velg en analyseplan for uavhengige grupper.",
        "options": [
          "Tosidig Welch-analyse av gjennomsnittsforskjell med intervall; begrunn utvalg og håndtering av manglende data før start.",
          "Parvis test uten par.",
          "Velg analysen med lavest p-verdi."
        ],
        "correct": 0,
        "feedback": [
          "Planen angir målparameter, usikkerhet og sentrale valg.",
          "Gruppene er ikke parede.",
          "Dette er resultatstyrt analysevalg."
        ]
      },
      {
        "title": "Etikk",
        "prompt": "Hva må avklares før reell rekruttering?",
        "options": [
          "Samle varslingshistorikk fra telefonen uten grunn.",
          "Frivillighet, lav belastning, dataminimering, informasjon og nødvendige tillatelser.",
          "Et lokalt kursmerke er nok."
        ],
        "correct": 1,
        "feedback": [
          "Unødvendige persondata må unngås.",
          "Planlegg etisk og rettslig før datainnsamling.",
          "Merket gir ingen tillatelse."
        ]
      }
    ]
  },
  {
    "id": "sleep",
    "title": "Søvn og selvrapportert konsentrasjon",
    "question": "Hvordan varierer selvrapportert søvnlengde og konsentrasjon sammen i et tenkt tverrsnittsutvalg?",
    "steps": [
      {
        "title": "Hypotese",
        "prompt": "Velg en hypotese som passer observasjonsdata.",
        "options": [
          "Søvn er bevist å være den eneste årsaken.",
          "Lengre selvrapportert søvn er assosiert med høyere konsentrasjonsskår.",
          "Alle sover like lenge."
        ],
        "correct": 1,
        "feedback": [
          "Designet identifiserer ikke dette.",
          "Dette er en testbar assosiasjon.",
          "Ikke en hypotese om samvariasjon."
        ]
      },
      {
        "title": "Design",
        "prompt": "Velg et design uten manipulering av søvn.",
        "options": [
          "Påfør søvnmangel uten vurdering.",
          "Velg bare personer med høy konsentrasjon.",
          "Tverrsnittsundersøkelse med forhåndsdefinerte inklusjonsregler og målinger."
        ],
        "correct": 2,
        "feedback": [
          "Ikke nødvendig og kan innebære risiko.",
          "Utvalg etter utfall kan fordreie sammenhengen.",
          "Passer et avgrenset observasjonsspørsmål."
        ]
      },
      {
        "title": "Måling",
        "prompt": "Hva bør registreres i protokollen?",
        "options": [
          "Samme avgrensede tidsperiode for søvnlengde og standardisert konsentrasjonsskår; vurder målefeil.",
          "Bare ønskede observasjoner.",
          "Identitet som primærutfall."
        ],
        "correct": 0,
        "feedback": [
          "Tidsvindu og målemetode blir eksplisitte.",
          "Selektiv registrering skaper skjevhet.",
          "Identitet er ikke målet."
        ]
      },
      {
        "title": "Analyse",
        "prompt": "Hvordan vurderes sammenhengen?",
        "options": [
          "Erklær kausalitet fra korrelasjon.",
          "Forhåndsdefinert regresjon med relevant kovariatplan, estimat og intervall; vurder modellantakelser.",
          "Fjern alle avvik fra ønsket trend."
        ],
        "correct": 1,
        "feedback": [
          "Assosiasjon alene viser ikke årsak.",
          "Planen støtter en avgrenset assosiasjonsanalyse.",
          "Resultatstyrt eksklusjon er skjev."
        ]
      },
      {
        "title": "Etikk",
        "prompt": "Hvilken datapraksis er egnet?",
        "options": [
          "Krev hele deltakerens helsejournal.",
          "Publiser identifiserbare rådata.",
          "Minimer sensitive opplysninger, avklar frivillighet, formål og forsvarlig tilgang."
        ],
        "correct": 2,
        "feedback": [
          "Unødvendig for dette spørsmålet.",
          "Åpenhet opphever ikke personvern.",
          "Relevant og proporsjonal plan."
        ]
      }
    ]
  },
  {
    "id": "belonging",
    "title": "Tilhørighet i læringsmiljø",
    "question": "Hvordan beskriver deltakere erfaringer med tilhørighet i et tenkt læringsmiljø?",
    "steps": [
      {
        "title": "Problemstilling",
        "prompt": "Velg en kvalitativ problemstilling.",
        "options": [
          "Hvor mange prosent vil alltid føle tilhørighet?",
          "Hvilken behandling virker best?",
          "Hvordan beskriver deltakere situasjoner som styrker eller svekker tilhørighet?"
        ],
        "correct": 2,
        "feedback": [
          "Krever representativt kvantitativt grunnlag.",
          "Krever et annet design.",
          "Åpent og erfaringsorientert spørsmål."
        ]
      },
      {
        "title": "Design",
        "prompt": "Velg et design til erfaringer og meningsdannelse.",
        "options": [
          "Strategisk utvalg med relevante variasjoner og semistrukturerte intervjuer.",
          "Tilfeldig fordeling til to medisiner.",
          "Bare én ledende ja/nei-oppgave."
        ],
        "correct": 0,
        "feedback": [
          "Gir informasjonsrike beskrivelser; begrunn omfang.",
          "Ikke tilpasset problemstillingen.",
          "Gir lite rom for erfaringer."
        ]
      },
      {
        "title": "Datagrunnlag",
        "prompt": "Velg intervjustrategi.",
        "options": [
          "Spør bare om eksempler som bekrefter forventningen.",
          "Bruk åpne spørsmål, oppfølgingsspørsmål og refleksjonsnotater om forskerrollen.",
          "Skriv svarene før intervjuet."
        ],
        "correct": 1,
        "feedback": [
          "Bekreftelsesstyrt spørsmål begrenser materialet.",
          "Støtter nyanser og refleksivitet.",
          "Det ville forfalske data."
        ]
      },
      {
        "title": "Analyse",
        "prompt": "Velg en kvalitativ analyseplan.",
        "options": [
          "Tell ord og kall det automatisk tematisk analyse.",
          "Bruk t-test på transkripsjoner.",
          "Beskriv en konsistent tematisk analyse med koding, temautvikling og refleksivitet."
        ],
        "correct": 2,
        "feedback": [
          "Ordhyppighet erstatter ikke fortolkning.",
          "Ikke egnet til dette materialet.",
          "Analysen kan spore temaer til tekst og metodiske valg."
        ]
      },
      {
        "title": "Etikk",
        "prompt": "Hvordan håndteres gjenkjennelige fortellinger?",
        "options": [
          "Informert frivillighet, vurder gjenkjenningsrisiko og begrens tilgang; avklar nødvendig godkjenning.",
          "Publiser alle navn for transparens.",
          "Lov full anonymitet uten å vurdere konteksten."
        ],
        "correct": 0,
        "feedback": [
          "Godt utgangspunkt for reell etikkplan.",
          "Kan påføre skade.",
          "Anonymitet kan ikke garanteres uten vurdering."
        ]
      }
    ]
  }
];}
  function academyResearchDesignExam(){return {
  "id": "research_design_v1",
  "research": "design_lab",
  "title": "Selvstendig forskningsdesign",
  "questions": [
    {
      "title": "Design",
      "prompt": "Hvilket design passer best for å undersøke den umiddelbare effekten av en manipulert varsling?",
      "options": [
        "Randomisert sammenligning med standardiserte vilkår.",
        "Kun åpne intervjuer.",
        "Utvalg basert på ønsket resultat."
      ],
      "correct": 0,
      "feedback": [
        "Passer avgrenset kausalt spørsmål.",
        "Intervju kan belyse erfaringer, ikke alene identifisere effekten.",
        "Seleksjonen skaper skjevhet."
      ],
      "id": "research_design_1",
      "module_id": "metode",
      "stage": "Design",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Observasjon",
      "prompt": "Hva kan en tverrsnittsregresjon av søvn og konsentrasjon normalt ikke alene vise?",
      "options": [
        "Et statistisk estimat.",
        "At søvn forårsaker endringen i konsentrasjon.",
        "En usikkerhetsvurdering."
      ],
      "correct": 1,
      "feedback": [
        "Et estimat kan beregnes.",
        "Kausal identifikasjon krever ytterligere design eller antakelser.",
        "Usikkerhet kan rapporteres."
      ],
      "id": "research_design_2",
      "module_id": "metode",
      "stage": "Observasjon",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Kvalitativt utvalg",
      "prompt": "Hva er formålet med et strategisk utvalg i en kvalitativ studie?",
      "options": [
        "Garantere populasjonsrepresentativitet.",
        "Sikre signifikans.",
        "Søke relevante, informasjonsrike erfaringer og variasjon."
      ],
      "correct": 2,
      "feedback": [
        "Ikke en generell garanti.",
        "Ikke formålet med strategisk utvalg.",
        "Utvalget knyttes til problemstillingen."
      ],
      "id": "research_design_3",
      "module_id": "metode",
      "stage": "Kvalitativt utvalg",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Operasjonalisering",
      "prompt": "Hva gjør et primærutfall etterprøvbart?",
      "options": [
        "Klar definisjon av måling, tidspunkt og skåring.",
        "At forskeren liker resultatet.",
        "At utfallet kan byttes i skjul."
      ],
      "correct": 0,
      "feedback": [
        "Dette gir en konkret operasjonalisering.",
        "Preferanse definerer ikke utfallet.",
        "Skjult endring undergraver sporbarhet."
      ],
      "id": "research_design_4",
      "module_id": "metode",
      "stage": "Operasjonalisering",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Utvalgsplan",
      "prompt": "Hva kreves ved dimensjonering av en kvantitativ studie?",
      "options": [
        "Alltid 30 personer.",
        "Begrunnelse basert på målparameter, presisjon eller styrke og design.",
        "Valg av størrelse etter ønsket p-verdi."
      ],
      "correct": 1,
      "feedback": [
        "Ingen universell størrelse.",
        "Begrunnelse må tilpasses undersøkelsen.",
        "Uplanlagt resultatstyrt stopp kan påvirke feilrater."
      ],
      "id": "research_design_5",
      "module_id": "metode",
      "stage": "Utvalgsplan",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Tematisk analyse",
      "prompt": "Hva er et relevant dokumentasjonskrav ved kvalitativ analyse?",
      "options": [
        "Kun antall ord.",
        "Ingen refleksjon over forskerrollen.",
        "Sporbar beskrivelse av koding, temautvikling og fortolkning."
      ],
      "correct": 2,
      "feedback": [
        "Dette erstatter ikke analyse.",
        "Forskerrollen kan påvirke fortolkningen.",
        "Dette støtter faglig etterprøving."
      ],
      "id": "research_design_6",
      "module_id": "metode",
      "stage": "Tematisk analyse",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Protokollendring",
      "prompt": "Hva gjør du når den planlagte analysen må endres?",
      "options": [
        "Dokumenter endring, begrunnelse og tidspunkt; skill planlagt fra utforskende.",
        "Slett opprinnelig plan.",
        "Lat som endringen var planlagt."
      ],
      "correct": 0,
      "feedback": [
        "Sporbarhet bevares.",
        "Historikken forsvinner.",
        "Feilaktig rapportering."
      ],
      "id": "research_design_7",
      "module_id": "metode",
      "stage": "Protokollendring",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Personvern",
      "prompt": "Hvilken praksis støtter etisk forskningsdesign?",
      "options": [
        "Samle alt i tilfelle det blir nyttig.",
        "Avklar formål, nødvendige data, risiko og tilgang før innsamling.",
        "Del identifiserbare data automatisk."
      ],
      "correct": 1,
      "feedback": [
        "Dataminimering er viktig.",
        "Dette er sentrale planleggingsspørsmål.",
        "Åpenhet krever forsvarlige begrensninger."
      ],
      "id": "research_design_8",
      "module_id": "metode",
      "stage": "Personvern",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Evidens",
      "prompt": "Hva viser en godkjent protokoll i dette simulerte verkstedet?",
      "options": [
        "Empirisk støtte til hypotesen.",
        "Formell forskningstillatelse.",
        "At studenten har valgt en sammenhengende øvingsplan; ingen data er samlet."
      ],
      "correct": 2,
      "feedback": [
        "Ingen empiriske data finnes.",
        "Ingen formell tillatelse gis.",
        "Dette er en avgrenset undervisningsprestasjon."
      ],
      "id": "research_design_9",
      "module_id": "metode",
      "stage": "Evidens",
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function researchDesignPlan(project,answers){
    if(!project||!Array.isArray(answers)||answers.length!==project.steps.length||Array.from(answers).some((v,i)=>!Number.isInteger(v)||v<0||v>=project.steps[i].options.length))return null;
    const correct=project.steps.map((s,i)=>answers[i]===s.correct);
    return {correct,score:correct.filter(Boolean).length,ready:correct.every(Boolean),protocol:{status:"synthetic_protocol_no_data",project:project.id,question:project.question,decisions:project.steps.map((s,i)=>({title:s.title,selection:s.options[answers[i]]})),limitations:"Kun undervisningsprotokoll. Ingen faktisk rekruttering, datainnsamling, analyse, godkjenning eller empirisk evidens."}};
  }
  function academyResearchDesignStatus(studio,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_design_v1"&&exam.research==="design_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&studio?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchDesignStatus(){return academyResearchDesignStatus(getAcademyResearchStudioStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchDesignExam());}
  function renderAcademyResearchDesign(){
    const state=getAcademyResearchDesignStatus(),projects=academyResearchDesignProjects();
    if(!state.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    let project=projects[0],answers=Array(project.steps.length).fill(-1);
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-design-detail><h3>Selvstendig forskningsdesign</h3><p>Velg et av tre fiktive forskningsspørsmål. Utform en protokoll ved å begrunne sammenhengende valg. Ingen faktisk forskning eller lagring av øvingsvalg.</p><label for="research-design-project">Forskningsprosjekt</label><select id="research-design-project" data-rsd-project>${projects.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`).join("")}</select><div data-rsd-steps></div><p data-rsd-result role="status"></p><div data-rsd-report></div><button type="button" class="psychology-room-primary" data-rsd-exam disabled>Start metodeprøven →</button>${state.passed?'<p data-rsd-proof>Internt forskningsdesignmerke oppnådd · 9 av 9 riktige. Ikke akkreditert.</p>':""}</article>`));
    bindBack();const get=k=>document.querySelector("[data-rsd-"+k+"]");
    function update(){
      get("steps").innerHTML=`<h4>${escapeHtml(project.question)}</h4>${project.steps.map((s,i)=>`<fieldset class="psychology-room-question" style="min-width:0"><legend>${escapeHtml(s.title)}</legend><p>${escapeHtml(s.prompt)}</p><div class="academy-grid">${s.options.map((o,j)=>`<button type="button" class="psychology-room-list-item" data-rsd-step="${i}" data-rsd-choice="${j}" aria-pressed="${answers[i]===j}">${escapeHtml(o)}</button>`).join("")}</div><p aria-live="polite">${answers[i]>=0?escapeHtml(s.feedback[answers[i]]):""}</p></fieldset>`).join("")}`;
      const p=researchDesignPlan(project,answers),score=project.steps.filter((s,i)=>answers[i]===s.correct).length;
      get("result").textContent=score+" av "+project.steps.length+" metodiske valg samsvarer med øvingsprotokollen.";
      get("report").innerHTML=p?.ready?`<h4>Ferdig øvingsprotokoll</h4><p>${escapeHtml(p.protocol.limitations)}</p><label for="rsd-json">Maskinlesbar protokoll</label><textarea id="rsd-json" data-rsd-json readonly rows="10" style="width:100%;box-sizing:border-box">${escapeHtml(JSON.stringify(p.protocol,null,2))}</textarea>`:"";
      get("exam").disabled=!p?.ready;
      get("steps").querySelectorAll("[data-rsd-choice]").forEach(b=>b.addEventListener("click",()=>{answers[Number(b.dataset.rsdStep)]=Number(b.dataset.rsdChoice);update();}));
    }
    get("project").addEventListener("change",()=>{project=projects.find(p=>p.id===get("project").value)||projects[0];answers=Array(project.steps.length).fill(-1);update();});
    get("exam").addEventListener("click",()=>{if(researchDesignPlan(project,answers)?.ready)renderAcademyExam(academyResearchDesignExam(),"research-design");});update();
  }
  function researchSimulationCdf(x){
    const z=Math.abs(x),t=1/(1+0.2316419*z);
    const tail=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
    return x>=0?1-tail:tail;
  }
  function researchSimulationModel(n,effect,noise){
    if(![10,25,50,100,200].includes(n)||![0,0.2,0.5,0.8].includes(effect)||![0,0.5,1,2].includes(noise))return null;
    const variance=1+noise*noise,se=Math.sqrt(2*variance/n),critical=1.959963984540054,shift=effect/se;
    const theoreticalPower=researchSimulationCdf(-critical-shift)+researchSimulationCdf(shift-critical);
    let seed=20261213,rejected=0,covered=0,sum=0;
    const trials=2000;
    function uniform(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed+0.5)/4294967296;}
    for(let i=0;i<trials;i++){
      const z=Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
      const estimate=effect+se*z;
      sum+=estimate;
      if(Math.abs(estimate/se)>critical)rejected++;
      if(Math.abs(estimate-effect)<=critical*se)covered++;
    }
    return {n,effect,noise,variance,se,critical,theoreticalPower,trials,rejected,covered,simulatedPower:rejected/trials,coverage:covered/trials,meanEstimate:sum/trials,mcse:Math.sqrt(theoreticalPower*(1-theoreticalPower)/trials),seed:20261213};
  }
  function academyResearchSimulationExam(){return {
  "id": "research_simulation_v1",
  "research": "simulation_lab",
  "title": "Statistisk simuleringslaboratorium",
  "questions": [
    {
      "id": "research_simulation_1",
      "module_id": "metode",
      "stage": "Statistisk styrke",
      "prompt": "Hva betyr statistisk styrke ved en bestemt sann effekt?",
      "options": [
        "Sannsynligheten for å forkaste nullhypotesen under den angitte alternative modellen.",
        "Sannsynligheten for at hypotesen er sann etter forsøket.",
        "Andelen deltakere som opplever en effekt."
      ],
      "correct": 0,
      "feedback": [
        "Riktig, gitt modell, utvalg og testregel.",
        "Styrke er ikke en posterior sannsynlighet.",
        "Styrke gjelder testens beslutning, ikke individuelle effekter."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_2",
      "module_id": "metode",
      "stage": "Utvalgsstørrelse",
      "prompt": "Hva skjer med standardfeilen når gruppestørrelsen firedobles i denne modellen?",
      "options": [
        "Den firedobles.",
        "Den halveres.",
        "Den er uendret."
      ],
      "correct": 1,
      "feedback": [
        "Standardfeilen avtar med kvadratroten av n.",
        "Riktig: 1/√4 = 1/2.",
        "Større utvalg gir mindre standardfeil."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_3",
      "module_id": "metode",
      "stage": "Målefeil",
      "prompt": "Hva gjør uavhengig additiv målefeil med denne modellens gjennomsnittsforskjell og varians?",
      "options": [
        "Den garanterer at forskjellen blir null.",
        "Den øker alltid den sanne forskjellen.",
        "Den bevarer forventet rå forskjell, men øker variansen."
      ],
      "correct": 2,
      "feedback": [
        "Feilen har forventning null, men utsletter ikke forventet differanse.",
        "Den endrer ikke den forventede rå differansen.",
        "Riktig, under antakelsen om uavhengig nullsentrert feil."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_4",
      "module_id": "metode",
      "stage": "Type I-feil",
      "prompt": "Ved sann null og en korrekt kalibrert test med alfa 0,05, hva er sannsynligheten for forkastning?",
      "options": [
        "Omtrent 5 prosent.",
        "Alltid null.",
        "95 prosent."
      ],
      "correct": 0,
      "feedback": [
        "Riktig: nominell type I-feil.",
        "Tilfeldig variasjon kan gi forkastning.",
        "95 prosent er komplementet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_5",
      "module_id": "metode",
      "stage": "Simuleringsusikkerhet",
      "prompt": "Hvorfor kan simulert forkastningsandel avvike fra teoretisk styrke?",
      "options": [
        "Teori er alltid feil.",
        "Et endelig antall simulerte forsøk gir Monte Carlo-variasjon.",
        "Ethvert avvik beviser målefeil."
      ],
      "correct": 1,
      "feedback": [
        "Modellen kan være korrekt selv ved avvik.",
        "Riktig; flere simuleringer reduserer Monte Carlo-usikkerheten.",
        "Avvik kan skyldes tilfeldig variasjon."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_6",
      "module_id": "metode",
      "stage": "Konfidensintervall",
      "prompt": "Hva betyr 95 % dekning ved gjentatte forsøk under modellen?",
      "options": [
        "95 % av enkeltpersonene ligger i hvert intervall.",
        "Sann effekt trekkes på nytt i hvert forsøk.",
        "Omtrent 95 % av intervallene vil inneholde den faste sanne forskjellen."
      ],
      "correct": 2,
      "feedback": [
        "Intervallet gjelder parameteren, ikke enkeltpersoner.",
        "Den sanne parameteren holdes fast.",
        "Riktig: dekning er en egenskap ved fremgangsmåten."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_7",
      "module_id": "metode",
      "stage": "Reproduserbarhet",
      "prompt": "Hva oppnås med samme pseudotilfeldige startverdi og algoritme?",
      "options": [
        "Samme simuleringssekvens ved samme innstillinger.",
        "Uavhengig empirisk replikasjon.",
        "Bevis for at modellen beskriver virkeligheten."
      ],
      "correct": 0,
      "feedback": [
        "Riktig: beregningsmessig reproduserbarhet.",
        "Det krever nye empiriske data.",
        "Modellantakelser må vurderes separat."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_8",
      "module_id": "metode",
      "stage": "Modellbegrensning",
      "prompt": "Hva kan man ikke uten videre gjøre med dette laboratoriets styrkeanslag?",
      "options": [
        "Sammenligne to utvalgsstørrelser under samme modell.",
        "Bruke dem som eksakt styrke for en studie med ukjent varians, frafall og klynger.",
        "Undersøke hvordan målefeil påvirker standardfeilen."
      ],
      "correct": 1,
      "feedback": [
        "Dette er et relevant formål.",
        "Riktig: realistisk dimensjonering krever riktig design og analyse.",
        "Dette er en del av modellen."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_simulation_9",
      "module_id": "metode",
      "stage": "Effektstørrelse",
      "prompt": "Hvordan påvirker en større absolutt sann forskjell forkastningssannsynligheten i den tosidige testen, alt annet likt?",
      "options": [
        "Den må reduseres.",
        "Den forblir 5 % uansett effekt.",
        "Den øker."
      ],
      "correct": 2,
      "feedback": [
        "Større avstand fra null gjør forkastning mer sannsynlig.",
        "5 % gjelder den sanne nullhypotesen.",
        "Riktig under modellens antakelser."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchSimulationStatus(design,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_simulation_v1"&&exam.research==="simulation_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&design?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchSimulationStatus(){return academyResearchSimulationStatus(getAcademyResearchDesignStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchSimulationExam());}
  function renderAcademyResearchSimulation(){
    const state=getAcademyResearchSimulationStatus();
    if(!state.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    let baseline=null,current=null;
    const select=(id,label,values,initial)=>`<label for="rsm-${id}">${label}</label><select id="rsm-${id}" data-rsm-${id}>${values.map(v=>`<option value="${v}" ${v===initial?"selected":""}>${String(v).replace(".",",")}</option>`).join("")}</select>`;
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-simulation-detail><h3>Statistisk simuleringslaboratorium</h3><p>Undersøk en tenkt togruppestudie med like store uavhengige normalfordelte grupper, kjent latent varians 1 og uavhengig nullsentrert normal målefeil. Effekt er sann forskjell i latente standardavvik; observert varians er 1 + målefeilens varians. Tosidig z-test, alfa 0,05. Vi simulerer middelverdiforskjellens utvalgsfordeling direkte, ikke individuelle deltakere.</p>${select("n","Antall per gruppe",[10,25,50,100,200],25)}${select("effect","Sann forskjell (latente standardavvik)",[0,0.2,0.5,0.8],0.5)}${select("noise","Målefeilens standardavvik",[0,0.5,1,2],0)}<button type="button" class="psychology-room-primary" data-rsm-run>Kjør 2 000 simulerte forsøk</button><p data-rsm-output role="status"></p><div data-rsm-bars></div><button type="button" class="psychology-room-back" data-rsm-pin disabled>Fest som sammenligningsgrunnlag</button><div data-rsm-compare></div><button type="button" class="psychology-room-primary" data-rsm-exam disabled>Start simuleringsprøven →</button><p>Fast startverdi gir samme tilfeldige tallsekvens ved alle innstillinger, slik at sammenligninger bruker felles tilfeldige tall. Simulert andel har Monte Carlo-usikkerhet. Modellen forutsetter kjent varians, ingen frafall eller klynger og er ikke en generell dimensjoneringskalkulator. Ingen faktiske deltakere, data eller lagring av simuleringer.</p>${state.passed?'<p data-rsm-proof>Internt simuleringsmerke oppnådd · 9 av 9 riktige. Ikke akkreditert.</p>':""}</article>`));
    bindBack();const get=k=>document.querySelector("[data-rsm-"+k+"]"),pct=x=>(100*x).toFixed(1).replace(".",",")+" %",num=x=>x.toFixed(3).replace(".",",");
    const values=()=>[Number(get("n").value),Number(get("effect").value),Number(get("noise").value)];
    const bar=(label,v)=>`<p>${label}: ${pct(v)}</p><progress max="1" value="${v}" aria-label="${label}"></progress>`;
    function update(){
      get("output").textContent=current?"Standardfeil "+num(current.se)+" · Gjennomsnittlig simulert differanse "+num(current.meanEstimate)+" · Monte Carlo-standardfeil for forkastningsandel "+pct(current.mcse):"Kjør simuleringen for valgte innstillinger.";
      get("bars").innerHTML=current?bar(current.effect===0?"Teoretisk type I-feil":"Teoretisk statistisk styrke",current.theoreticalPower)+bar("Simulert forkastningsandel",current.simulatedPower)+bar("Simulert 95 % intervalldekning",current.coverage):"";
      get("pin").disabled=!current;
      get("compare").innerHTML=baseline?`<h4>Festet sammenligningsgrunnlag</h4><p>n = ${baseline.n} per gruppe · effekt ${num(baseline.effect)} · målefeil ${num(baseline.noise)} · teoretisk forkastningsandel ${pct(baseline.theoreticalPower)}</p>${current?`<p>Endring fra grunnlaget: ${num(100*(current.theoreticalPower-baseline.theoreticalPower))} prosentpoeng.</p>`:""}`:"";
      get("exam").disabled=!(current&&baseline&&(current.n!==baseline.n||current.effect!==baseline.effect||current.noise!==baseline.noise));
    }
    ["n","effect","noise"].forEach(k=>get(k).addEventListener("change",()=>{current=null;update();}));
    get("run").addEventListener("click",()=>{current=researchSimulationModel(...values());update();});
    get("pin").addEventListener("click",()=>{baseline=current;update();});
    get("exam").addEventListener("click",()=>{if(!get("exam").disabled)renderAcademyExam(academyResearchSimulationExam(),"research-simulation");});update();
  }
  function researchCriticalModel(m,alpha,policy){
    if(![1,5,10,20,50].includes(m)||![0.01,0.05].includes(alpha)||!["all","positive"].includes(policy))return null;
    const trials=4000,threshold=alpha/m;
    let seed=20261214,uncorrected=0,corrected=0,shown=0,shownSum=0,allSum=0;
    function uniform(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed+0.5)/4294967296;}
    for(let i=0;i<trials;i++){
      let raw=false,adjusted=false;
      for(let j=0;j<m;j++){
        const z=Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
        const p=2*researchSimulationCdf(-Math.abs(z));
        if(p<alpha)raw=true;
        if(p<threshold)adjusted=true;
        allSum+=z;
        if(policy==="all"||(z>0&&p<alpha)){shown++;shownSum+=z;}
      }
      if(raw)uncorrected++;if(adjusted)corrected++;
    }
    return {m,alpha,policy,trials,tests:trials*m,threshold,rawRisk:1-(1-alpha)**m,adjustedRisk:1-(1-threshold)**m,rawSim:uncorrected/trials,adjustedSim:corrected/trials,shown,allMean:allSum/(trials*m),shownMean:shown?shownSum/shown:null};
  }
  function researchCriticalCases(){return [
  {
    "id": "critical_case_1",
    "title": "Selektiv rapportering",
    "prompt": "En protokoll angir tre primærutfall. Manuskriptet omtaler bare det signifikante utfallet uten forklaring. Hva er din vurdering?",
    "options": [
      "Rapporten er komplett fordi ett utfall er signifikant.",
      "Sammenhold protokoll og manuskript; be om alle planlagte utfall og begrunnelse for avvik.",
      "Konkluder automatisk med fabrikkering av data."
    ],
    "correct": 1,
    "feedback": [
      "Signifikans erstatter ikke fullstendig rapportering.",
      "Riktig: avviket er en konkret indikasjon på mulig selektiv rapportering.",
      "Avvik alene beviser ikke fabrikkering."
    ]
  },
  {
    "id": "critical_case_2",
    "title": "HARKing",
    "prompt": "Etter å ha sett data formulerer forskeren en ny hypotese, som i artikkelen presenteres som formulert før datainnsamlingen.",
    "options": [
      "Det er uproblematisk fordi hypotesen er interessant.",
      "Alle etterfølgende hypoteser er forbudt.",
      "Skill hypotesegenerering fra bekreftende testing og merk hypotesen som etterfølgende."
    ],
    "correct": 2,
    "feedback": [
      "Tidspunktet har betydning for evidensens fortolkning.",
      "Utforskende hypoteser kan være verdifulle.",
      "Riktig: dokumenter tidspunktet og test gjerne hypotesen i nye data."
    ]
  },
  {
    "id": "critical_case_3",
    "title": "Resultatavhengige analysevalg",
    "prompt": "En artikkel oppgir bare én av mange prøvde kovariatmodeller, valgt fordi p-verdien ble lavest.",
    "options": [
      "Be om analysehistorikk, forhåndsplan og relevante sensitivitetsanalyser.",
      "Anta at minste p-verdi alltid er den mest presise.",
      "Fjern alle kovariater i alle studier."
    ],
    "correct": 0,
    "feedback": [
      "Riktig: undersøk robusthet og seleksjon før slutning.",
      "Seleksjon etter p-verdi kan fordreie inferens.",
      "Kovariater kan være metodisk relevante."
    ]
  },
  {
    "id": "critical_case_4",
    "title": "Publiseringsskjevhet",
    "prompt": "Et fagfelt viser nesten bare positive funn, mens et forsøksregister inneholder mange avsluttede, upubliserte studier.",
    "options": [
      "Det beviser at effekten er universell.",
      "Kartlegg upubliserte studier, protokoller og resultater før evidensen vurderes samlet.",
      "Anta at alle upubliserte studier har effekt nøyaktig null."
    ],
    "correct": 1,
    "feedback": [
      "Publiserte studier kan være selektert.",
      "Riktig: manglende evidens kan påvirke syntesen.",
      "Manglende resultater har ukjent verdi."
    ]
  },
  {
    "id": "critical_case_5",
    "title": "Resultatstyrt stopp",
    "prompt": "En forsker ser på en ordinær p-verdi etter hver ny deltaker og avslutter straks p < 0,05, uten en sekvensiell testplan.",
    "options": [
      "Det er det samme som forhåndsbestemt utvalg.",
      "Det er alltid tillatt hvis forskeren har god hensikt.",
      "Undersøk stoppregelen; nominell feilrate er ikke nødvendigvis bevart."
    ],
    "correct": 2,
    "feedback": [
      "Stoppregelen er forskjellig.",
      "Hensikt erstatter ikke statistisk kalibrering.",
      "Riktig: gyldige sekvensielle metoder krever tilpasset inferens."
    ]
  },
  {
    "id": "critical_case_6",
    "title": "Forskningsintegritet",
    "prompt": "En fagfelle oppdager en uventet inkonsistens mellom tabell og resultattekst.",
    "options": [
      "Be om presisering og sporbar kontroll; skill feil, mistanke og dokumentert uredelighet.",
      "Anklag for svindel offentlig uten nærmere undersøkelse.",
      "Ignorer inkonsistensen fordi artikkelen er publisert."
    ],
    "correct": 0,
    "feedback": [
      "Riktig: proporsjonal og etterprøvbar fagkritikk.",
      "En inkonsistens alene beviser ikke uredelighet.",
      "Publisering garanterer ikke feilfrihet."
    ]
  }
];}
  function researchCriticalScore(answers,cases){
    if(!Array.isArray(answers)||answers.length!==cases.length||Array.from(answers).some(v=>!Number.isInteger(v)||v<0||v>2))return null;
    const score=cases.filter((c,i)=>answers[i]===c.correct).length;return {score,ready:score===cases.length};
  }
  function academyResearchCriticalExam(){return {
  "id": "research_critical_v1",
  "research": "critical_lab",
  "title": "Forskningskritisk laboratorium",
  "questions": [
    {
      "id": "research_critical_1",
      "module_id": "metode",
      "stage": "Testfamilie",
      "prompt": "Ti uavhengige sanne nullhypoteser testes ved alfa 0,05. Hva er sannsynligheten for minst én falsk forkastning?",
      "options": [
        "1 − 0,95¹⁰, omtrent 40,1 %.",
        "Nøyaktig 5 %.",
        "Nøyaktig 50 %."
      ],
      "correct": 0,
      "feedback": [
        "Bruk komplementet til ingen forkastninger.",
        "Dette er per test, ikke per familie.",
        "Summen er en øvre grense, ikke den eksakte sannsynligheten."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_2",
      "module_id": "metode",
      "stage": "Bonferroni",
      "prompt": "Hva garanterer Bonferroni ved 20 gyldige tester og familiealfa 0,05?",
      "options": [
        "At alle hypoteser er sanne.",
        "Familievis type I-feil høyst 0,05 ved terskel 0,0025 per test, også ved avhengighet.",
        "At falske negative funn forsvinner."
      ],
      "correct": 1,
      "feedback": [
        "Metoden sier ikke hvilke hypoteser som er sanne.",
        "Union bound gir kontroll uavhengig av testenes avhengighet.",
        "Strengere terskel kan redusere styrke."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_3",
      "module_id": "metode",
      "stage": "Seleksjon",
      "prompt": "Hvorfor blir et gjennomsnitt beregnet bare blant positive signifikante resultater skjevt i en symmetrisk nullmodell?",
      "options": [
        "Utvalget av deltakere er nødvendigvis feil.",
        "Alle publiserte effekter blir identiske.",
        "Resultatbasert seleksjon fjerner andre deler av estimatfordelingen."
      ],
      "correct": 2,
      "feedback": [
        "Skjevheten kan oppstå selv ved korrekte enkeltstudier.",
        "De utvalgte estimatene varierer.",
        "Riktig: betinget fordeling er ikke den opprinnelige."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_4",
      "module_id": "metode",
      "stage": "HARKing",
      "prompt": "Hvordan kan en ny hypotese etter datainspeksjon rapporteres faglig forsvarlig?",
      "options": [
        "Som utforskende, med åpent angitt tidspunkt og eventuell bekreftelse i nye data.",
        "Som forhåndsregistrert når den ikke var det.",
        "Bare dersom den er signifikant."
      ],
      "correct": 0,
      "feedback": [
        "Skillet mellom generering og bekreftelse beholdes.",
        "Det ville gi feil inntrykk av evidensen.",
        "Signifikans avgjør ikke rapporteringsetikken."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_5",
      "module_id": "metode",
      "stage": "Analysefleksibilitet",
      "prompt": "Hva er en sentral funksjon ved en sensitivitetsanalyse?",
      "options": [
        "Å velge bare modellen som gir ønsket svar.",
        "Å vise hvordan slutningen påvirkes av forsvarlige alternative analysevalg.",
        "Å erstatte begrunnet forskningsdesign."
      ],
      "correct": 1,
      "feedback": [
        "Det ville være selektiv rapportering.",
        "Riktig: robusthet og begrensninger blir tydeligere.",
        "Designproblemer forsvinner ikke automatisk."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_6",
      "module_id": "metode",
      "stage": "Manglende studier",
      "prompt": "Hva kan en asymmetrisk traktfigur alene fastslå?",
      "options": [
        "At det er dokumentert uredelighet.",
        "At alle upubliserte studier har null effekt.",
        "At asymmetri bør undersøkes; flere mekanismer enn publiseringsskjevhet kan gi den."
      ],
      "correct": 2,
      "feedback": [
        "Asymmetri beviser ikke uredelighet.",
        "Uobserverte estimater er ukjente.",
        "Eksempelvis heterogenitet og småstudieeffekter kan bidra."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_7",
      "module_id": "metode",
      "stage": "Sekvensiell testing",
      "prompt": "Hvorfor må gjentatte interimanalyser planlegges eller analyseres med en gyldig sekvensiell metode?",
      "options": [
        "Fordi beslutningsregelen kan påvirke feilraten.",
        "Fordi enhver interimkontroll er forbudt.",
        "Fordi den sanne effekten endres hver gang."
      ],
      "correct": 0,
      "feedback": [
        "Kalibrering gjelder hele prosedyren.",
        "Gyldige sekvensielle design finnes.",
        "Det er testprosedyren som endres."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_8",
      "module_id": "metode",
      "stage": "Protokollavvik",
      "prompt": "Hvordan håndteres et faglig begrunnet avvik fra en analyseplan?",
      "options": [
        "Ved å overskrive originalen uten spor.",
        "Dokumenter avvik, begrunnelse og tidspunkt; merk hva som var forhåndsplanlagt.",
        "Ved å skjule avviket hvis det er lite."
      ],
      "correct": 1,
      "feedback": [
        "Originalplanen må kunne etterprøves.",
        "Riktig: transparens gir grunnlag for vurdering.",
        "Også små avvik kan ha betydning."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_critical_9",
      "module_id": "metode",
      "stage": "Faglig integritet",
      "prompt": "Hva er riktig når en studie har flere risikofaktorer for skjevhet, men ingen dokumentasjon på fabrikkering?",
      "options": [
        "Påstå at uredelighet er bevist.",
        "Forkast all forskning i fagfeltet.",
        "Beskriv dokumenterte svakheter, usikkerhet og behov for videre kontroll uten grunnløse anklager."
      ],
      "correct": 2,
      "feedback": [
        "Risiko og dokumentert uredelighet er ulike ting.",
        "Vurder evidensen systematisk.",
        "Riktig: kritikk må være proporsjonal og etterprøvbar."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchCriticalStatus(simulation,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_critical_v1"&&exam.research==="critical_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&simulation?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchCriticalStatus(){return academyResearchCriticalStatus(getAcademyResearchSimulationStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchCriticalExam());}
  function renderAcademyResearchCritical(){
    const state=getAcademyResearchCriticalStatus();
    if(!state.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    const cases=researchCriticalCases(),answers=Array(cases.length).fill(-1);
    let current=null,seen=new Set();
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-critical-detail><h3>Forskningskritisk laboratorium</h3><p>Fiktiv undervisning: undersøk hvordan seleksjon og multiple tester påvirker evidens. Alle nullhypoteser er sanne; uavhengige standardnormalfordelte z-verdier. Ingen faktiske studier eller deltakere.</p><h4>Laboratorium for testfamilier</h4><label for="rcl-m">Tester per familie</label><select id="rcl-m" data-rcl-m>${[1,5,10,20,50].map(v=>`<option value="${v}" ${v===20?"selected":""}>${v}</option>`).join("")}</select><label for="rcl-alpha">Familiealfa</label><select id="rcl-alpha" data-rcl-alpha><option value="0.05">0,05</option><option value="0.01">0,01</option></select><label for="rcl-policy">Visningsregel for enkeltresultater</label><select id="rcl-policy" data-rcl-policy><option value="all">Vis alle</option><option value="positive">Vis bare positive signifikante</option></select><button type="button" class="psychology-room-primary" data-rcl-run>Kjør 4 000 testfamilier</button><div data-rcl-output aria-live="polite"></div><p data-rcl-seen role="status"></p><p>Bonferroni bruker alfa delt på antall tester. Den viste eksakte familierisikoen gjelder uavhengige tester; Bonferroni-grensen gjelder også avhengige gyldige tester. Visningsregelen endrer ikke selve testene, bare hvilke enkeltresultater som vises. Samme startverdi gir sammenlignbare simulerte tall ved samme innstillinger.</p><h4>Fagfelleverksted</h4><div data-rcl-cases></div><p data-rcl-score role="status"></p><button type="button" class="psychology-room-primary" data-rcl-exam disabled>Start forskningskritisk prøve →</button><p>Ingen øvingsvalg lagres. Bestått prøve lagres lokalt. Indikasjoner på skjevhet er ikke i seg selv bevis på uredelighet.</p>${state.passed?'<p data-rcl-proof>Internt forskningskritisk merke oppnådd · 9 av 9 riktige. Ikke akkreditert.</p>':""}</article>`));
    bindBack();const get=k=>document.querySelector("[data-rcl-"+k+"]"),pct=x=>(100*x).toFixed(1).replace(".",",")+" %",num=x=>x.toFixed(3).replace(".",",");
    function gate(){get("seen").textContent="Visningsregler undersøkt: "+seen.size+" av 2.";get("exam").disabled=!(seen.size===2&&researchCriticalScore(answers,cases)?.ready);}
    function show(){
      const bar=(label,v)=>`<p>${label}: ${pct(v)}</p><progress max="1" value="${v}" aria-label="${label}"></progress>`;
      get("output").innerHTML=current?bar("Teoretisk risiko uten korreksjon",current.rawRisk)+bar("Simulert risiko uten korreksjon",current.rawSim)+bar("Teoretisk risiko med Bonferroni",current.adjustedRisk)+bar("Simulert risiko med Bonferroni",current.adjustedSim)+`<p>Bonferroni-terskel: ${current.threshold.toPrecision(3)}. Gjennomsnittlig z for alle: ${num(current.allMean)}. Gjennomsnittlig z for viste resultater: ${current.shownMean===null?"Ingen viste resultater":num(current.shownMean)}. Vist: ${current.shown} av ${current.tests} enkeltresultater.</p>`:"Kjør simuleringen for valgte innstillinger.";gate();
    }
    function renderCases(){
      get("cases").innerHTML=cases.map((c,i)=>`<fieldset class="psychology-room-question" style="min-width:0"><legend>${escapeHtml(c.title)}</legend><p>${escapeHtml(c.prompt)}</p><div class="academy-grid">${c.options.map((o,j)=>`<button type="button" class="psychology-room-list-item" data-rcl-case="${i}" data-rcl-choice="${j}" aria-pressed="${answers[i]===j}">${escapeHtml(o)}</button>`).join("")}</div><p aria-live="polite">${answers[i]>=0?escapeHtml(c.feedback[answers[i]]):""}</p></fieldset>`).join("");
      get("score").textContent=cases.filter((c,i)=>answers[i]===c.correct).length+" av "+cases.length+" fagfellevurderinger riktige.";
      get("cases").querySelectorAll("[data-rcl-choice]").forEach(b=>b.addEventListener("click",()=>{answers[Number(b.dataset.rclCase)]=Number(b.dataset.rclChoice);renderCases();}));gate();
    }
    ["m","alpha","policy"].forEach(k=>get(k).addEventListener("change",()=>{current=null;show();}));
    get("run").addEventListener("click",()=>{current=researchCriticalModel(Number(get("m").value),Number(get("alpha").value),get("policy").value);if(current)seen.add(current.policy);show();});
    get("exam").addEventListener("click",()=>{if(!get("exam").disabled)renderAcademyExam(academyResearchCriticalExam(),"research-critical");});show();renderCases();
  }
  function researchPhilosophyLessons(){return [
  {
    "title": "Popper – falsifikasjon",
    "body": "En empirisk teori må kunne komme i konflikt med mulige observasjoner. At en teori består en streng prøve er ikke et endelig sannhetsbevis. Praktisk kritikk må også vurdere målinger og hjelpeantakelser.",
    "source": "https://plato.stanford.edu/entries/popper/"
  },
  {
    "title": "Kuhn – paradigmer og normalvitenskap",
    "body": "Fagfellesskap kan arbeide innenfor delte eksempler, standarder og metoder. Vedvarende alvorlige anomalier kan utløse krise og omorganisering av forskningen, men én uventet observasjon utgjør ikke automatisk et paradigmeskifte.",
    "source": "https://plato.stanford.edu/entries/thomas-kuhn/"
  },
  {
    "title": "Lakatos – forskningsprogrammer",
    "body": "Vurder en serie teorier over tid: en stabil kjerne og reviderbare hjelpehypoteser. Nye empiriske forutsigelser som får støtte, taler for et progressivt program; gjentatte ettertilpasninger uten nye bekreftede forutsigelser kan tyde på degenerasjon.",
    "source": "https://plato.stanford.edu/entries/lakatos/"
  },
  {
    "title": "Vitenskapelig realisme",
    "body": "Realistiske posisjoner forsvarer i ulike former at godt underbygde teorier kan gi kunnskap også om ikke direkte observerbare forhold. Det følger ikke at alle vellykkede modeller er bokstavelig sanne.",
    "source": "https://plato.stanford.edu/entries/scientific-realism/"
  },
  {
    "title": "Underbestemmelse",
    "body": "Det samme observasjonsmaterialet kan passe flere konkurrerende teorier. Nye diskriminerende observasjoner og begrunnede hjelpeantakelser kan bidra til å skille dem; empirisk samsvar alene avgjør ikke nødvendigvis mekanismen.",
    "source": "https://plato.stanford.edu/entries/scientific-underdetermination/"
  }
];}
  function researchPhilosophyCases(){return [
  {
    "id": "philosophy_case_1",
    "title": "Falsifiserbar prediksjon",
    "prompt": "En teori om læring hevder at enhver mulig skår, også motsatt av forventningen, bekrefter teorien. Hva bør forskeren gjøre?",
    "options": [
      "Presiser hvilke mulige observasjoner som ville tale mot teorien.",
      "Godta alle utfall som bekreftelse.",
      "Forkast all læringsforskning."
    ],
    "correct": 0,
    "feedback": [
      "Dette skaper empirisk risiko.",
      "Ingen utfall teller da mot påstanden.",
      "Kritikken gjelder denne formuleringen."
    ]
  },
  {
    "id": "philosophy_case_2",
    "title": "Anomali",
    "prompt": "Et laboratorium får et avvikende resultat i en etablert forskningstradisjon.",
    "options": [
      "Dette er automatisk en vitenskapelig revolusjon.",
      "Undersøk avviket, hjelpeantakelser og om det utfordrer sentrale praksiser ved gjentakelse.",
      "Skjul resultatet."
    ],
    "correct": 1,
    "feedback": [
      "Kuhn skiller anomalier fra kriser og revolusjoner.",
      "En anomali kan være et forskningsproblem før en eventuell krise.",
      "Det hindrer faglig etterprøving."
    ]
  },
  {
    "id": "philosophy_case_3",
    "title": "Forskningsprogram",
    "prompt": "To programmer justerer teoriene. Det ene forutsier nye resultater som får støtte, det andre forklarer bare allerede kjente avvik.",
    "options": [
      "Begge er nødvendigvis like progressive.",
      "Alle teorirevisjoner er uredelige.",
      "Det første viser tegn på et progressivt program i Lakatos' forstand."
    ],
    "correct": 2,
    "feedback": [
      "Forskjellen gjelder ny empirisk støtte.",
      "Revisjon er legitim; vurder konsekvensene.",
      "Nye støttede forutsigelser er sentrale."
    ]
  },
  {
    "id": "philosophy_case_4",
    "title": "Realisme",
    "prompt": "En latent hukommelsesmodell forutsier skårer godt.",
    "options": [
      "Skjelne prediktiv suksess fra en begrunnet påstand om den faktiske mekanismen.",
      "Modellen beviser at hver latent variabel er en egen fysisk gjenstand.",
      "God prediksjon har ingen faglig verdi."
    ],
    "correct": 0,
    "feedback": [
      "Suksess er relevant, men kan ha flere forklaringer.",
      "Dette går utover evidensen.",
      "Prediktiv suksess er nyttig."
    ]
  },
  {
    "id": "philosophy_case_5",
    "title": "Underbestemmelse",
    "prompt": "To modeller for oppmerksomhet forutsier samme resultat i den eneste utførte oppgaven.",
    "options": [
      "Velg modellen med flest begreper.",
      "Utform en ny, kontrollert oppgave der modellene gir ulike prediksjoner.",
      "Påstå at de alltid er empirisk like."
    ],
    "correct": 1,
    "feedback": [
      "Kompleksitet alene avgjør ikke.",
      "Dette kan skille modellene empirisk.",
      "Likhet i én situasjon er ikke generell ekvivalens."
    ]
  },
  {
    "id": "philosophy_case_6",
    "title": "Teori og måling",
    "prompt": "En hypotese om sosial tilhørighet ser ut til å mislykkes, men måleinstrumentet kan være lite pålitelig.",
    "options": [
      "Erklær teorien sann uten videre.",
      "Erklær forskeren uredelig.",
      "Kontroller måleegenskapene og hjelpeantakelsene, og dokumenter hvordan dette påvirker teoriprøven."
    ],
    "correct": 2,
    "feedback": [
      "Svak måling beviser ikke teoriens sannhet.",
      "Dette gir ikke grunnlag for en slik anklage.",
      "Et testresultat avhenger av flere antakelser."
    ]
  }
];}
  function researchPhilosophyModel(){return {
  "title": "Konkurrerende modeller for oppmerksomhet",
  "description": "Konstruerte, deterministiske punktprediksjoner for en skår fra 0 til 100. Modell A antar at avbrudd er viktigst, modell B at oppgavebelastning er viktigst. Tallene er didaktiske, ikke empiriske estimater.",
  "conditions": [
    {
      "id": "baseline",
      "title": "Lav belastning, ingen avbrudd",
      "a": 80,
      "b": 80,
      "observed": 80
    },
    {
      "id": "interrupt",
      "title": "Lav belastning, avbrudd",
      "a": 55,
      "b": 75,
      "observed": 57
    },
    {
      "id": "load",
      "title": "Høy belastning, ingen avbrudd",
      "a": 75,
      "b": 55,
      "observed": 73
    }
  ]
};}
  function researchPhilosophyCompare(ids){
    const d=researchPhilosophyModel();
    if(!Array.isArray(ids)||new Set(ids).size!==ids.length||Array.from(ids).some(id=>!d.conditions.some(c=>c.id===id)))return null;
    const rows=d.conditions.filter(c=>ids.includes(c.id));
    const a=rows.reduce((sum,c)=>sum+(c.a-c.observed)**2,0),b=rows.reduce((sum,c)=>sum+(c.b-c.observed)**2,0);
    return {rows,a,b,preferred:rows.length===0?null:a===b?"tie":a<b?"a":"b",complete:rows.length===d.conditions.length};
  }
  function researchPhilosophyScore(answers,cases){
    if(!Array.isArray(answers)||answers.length!==cases.length||Array.from(answers).some(v=>!Number.isInteger(v)||v<0||v>2))return null;
    const score=cases.filter((c,i)=>answers[i]===c.correct).length;return {score,ready:score===cases.length};
  }
  function academyResearchPhilosophyExam(){return {
  "id": "research_philosophy_v1",
  "research": "philosophy_lab",
  "title": "Vitenskapsteoretisk forskningslaboratorium",
  "questions": [
    {
      "id": "research_philosophy_1",
      "module_id": "metode",
      "stage": "Falsifikasjon",
      "prompt": "Hvilken formulering gjør en psykologisk hypotese empirisk risikabel?",
      "options": [
        "Den angir observerbare utfall som er uforenlige med prediksjonen under spesifiserte antakelser.",
        "Den bekreftes av ethvert tenkelig utfall.",
        "Den er formulert med et vitenskapelig ord."
      ],
      "correct": 0,
      "feedback": [
        "Dette åpner for reell kritisk prøving.",
        "Da kan intet utfall tale mot påstanden.",
        "Ordvalg er ikke et testkriterium."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_2",
      "module_id": "metode",
      "stage": "Korroborrering",
      "prompt": "Hva innebærer det at en teori består en krevende empirisk prøve hos Popper?",
      "options": [
        "At teorien er endelig bevist.",
        "At teorien har motstått denne prøven, men fortsatt kan utfordres.",
        "At ingen annen teori kan passe dataene."
      ],
      "correct": 1,
      "feedback": [
        "Endelig verifikasjon følger ikke.",
        "Korrekt: prøven er foreløpig støtte.",
        "Alternative teorier kan fortsatt finnes."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_3",
      "module_id": "metode",
      "stage": "Normalvitenskap",
      "prompt": "Hvordan beskriver Kuhn typisk normalvitenskap?",
      "options": [
        "Kontinuerlig forkastning av alle delte rammer.",
        "Forskning uten teorier.",
        "Problemløsning innenfor en etablert faglig ramme."
      ],
      "correct": 2,
      "feedback": [
        "Dette er ikke hans beskrivelse av normalfasen.",
        "Rammen gir teorier og redskaper.",
        "Delte eksempler og standarder organiserer arbeidet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_4",
      "module_id": "metode",
      "stage": "Paradigmeskifte",
      "prompt": "Hva kan en alvorlig vedvarende anomali føre til i Kuhns modell?",
      "options": [
        "Krise og mulig konkurranse mellom faglige rammer.",
        "Nødvendigvis umiddelbar revolusjon.",
        "At all vitenskapelig fremgang opphører."
      ],
      "correct": 0,
      "feedback": [
        "Det er mulig, ikke automatisk.",
        "Enkeltavvik trenger ikke utløse krise.",
        "Ingen slik generell følge."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_5",
      "module_id": "metode",
      "stage": "Lakatos",
      "prompt": "Hva er en sentral vurderingsenhet hos Lakatos?",
      "options": [
        "En isolert p-verdi.",
        "Et forskningsprogram med en serie teorier og endrede hjelpehypoteser.",
        "Forskerens popularitet."
      ],
      "correct": 1,
      "feedback": [
        "Enkeltresultatet er ikke vurderingsenheten.",
        "Programmet vurderes over tid.",
        "Popularitet erstatter ikke empirisk vurdering."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_6",
      "module_id": "metode",
      "stage": "Progressivt program",
      "prompt": "Hvilket forhold støtter vurderingen av et program som empirisk progressivt?",
      "options": [
        "Bare omformulering av gamle resultater.",
        "Skjuling av anomalier.",
        "Nye forutsigelser som får empirisk støtte."
      ],
      "correct": 2,
      "feedback": [
        "Ettertilpasning alene er utilstrekkelig.",
        "Skjuling er ikke progresjon.",
        "Dette er sentralt i Lakatos' rammeverk."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_7",
      "module_id": "metode",
      "stage": "Realisme",
      "prompt": "Hva er en sentral påstand i vitenskapelig realisme?",
      "options": [
        "Godt underbygde teorier kan gi kunnskap om ikke direkte observerbare forhold.",
        "Bare direkte synlige objekter kan omtales vitenskapelig.",
        "Enhver matematisk modell er sann."
      ],
      "correct": 0,
      "feedback": [
        "Realistiske posisjoner varierer, men dette er sentralt.",
        "Dette er ikke realismens generelle påstand.",
        "Realismen garanterer ikke alle modellers sannhet."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_8",
      "module_id": "metode",
      "stage": "Underbestemmelse",
      "prompt": "To ulike mekanismer gir samme prediksjon i én undersøkelse. Hva følger?",
      "options": [
        "De er nødvendigvis identiske mekanismer.",
        "Denne undersøkelsen alene skiller dem ikke.",
        "Ingen ytterligere undersøkelser kan noen gang skille dem."
      ],
      "correct": 1,
      "feedback": [
        "Lik prediksjon gir ikke mekanismeidentitet.",
        "Ny evidens kan være diskriminerende.",
        "Lokal likhet innebærer ikke generell ekvivalens."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "id": "research_philosophy_9",
      "module_id": "metode",
      "stage": "Hjelpeantakelser",
      "prompt": "Hvorfor er målevaliditet relevant ved kritisk teoriprøving?",
      "options": [
        "Målinger kan aldri være feil.",
        "En p-verdi fjerner alle måleproblemer.",
        "Avvik kan skyldes både teorien og antakelser om hvordan den er testet."
      ],
      "correct": 2,
      "feedback": [
        "Målefeil er mulige.",
        "Statistisk signifikans sikrer ikke validitet.",
        "Testens tolkning avhenger av måling og design."
      ],
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchPhilosophyStatus(critical,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_philosophy_v1"&&exam.research==="philosophy_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&critical?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchPhilosophyStatus(){return academyResearchPhilosophyStatus(getAcademyResearchCriticalStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchPhilosophyExam());}
  function renderAcademyResearchPhilosophy(){
    const state=getAcademyResearchPhilosophyStatus();if(!state.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    const lessons=researchPhilosophyLessons(),cases=researchPhilosophyCases(),model=researchPhilosophyModel(),answers=Array(cases.length).fill(-1),seen=new Set();
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-philosophy-detail><h3>Vitenskapsteoretisk forskningslaboratorium</h3><p>Faglig undervisningsutkast. Ulike vitenskapsteorier belyser ulike sider ved forskningspraksis; ingen av dem er en automatisk fasit for all psykologi.</p><h4>Fem fagperspektiver</h4>${lessons.map(l=>`<details><summary>${escapeHtml(l.title)}</summary><p>${escapeHtml(l.body)}</p><p><a href="${escapeHtml(l.source)}" target="_blank" rel="noopener noreferrer">Fagkilde: Stanford Encyclopedia of Philosophy</a></p></details>`).join("")}<h4>${escapeHtml(model.title)}</h4><p>${escapeHtml(model.description)}</p><p>Se først prediksjonene, åpne deretter konstruerte observasjoner. Lavere sum av kvadrerte avvik betyr bedre samsvar i akkurat disse valgte oppgavene.</p><div data-rph-model></div><p data-rph-result role="status"></p><h4>Vitenskapsteoretiske beslutninger</h4><div data-rph-cases></div><p data-rph-score role="status"></p><button type="button" class="psychology-room-primary" data-rph-exam disabled>Start vitenskapsteoretisk prøve →</button><p>Ingen faktisk undersøkelse eller lagring av øvingsvalg. Bare bestått prøve lagres i eksisterende arkiv.</p>${state.passed?'<p data-rph-proof>Internt vitenskapsteorimerke oppnådd · 9 av 9 riktige. Ikke akkreditert.</p>':""}</article>`));
    bindBack();const get=k=>document.querySelector("[data-rph-"+k+"]");
    function gate(){get("exam").disabled=!(researchPhilosophyCompare([...seen]).complete&&researchPhilosophyScore(answers,cases)?.ready);}
    function show(){
      const r=researchPhilosophyCompare([...seen]);
      get("model").innerHTML=model.conditions.map(c=>`<section><h5>${escapeHtml(c.title)}</h5><p>Prediksjon A: ${c.a} · prediksjon B: ${c.b}</p>${seen.has(c.id)?`<p>Konstruert observasjon: ${c.observed}</p>`:`<button type="button" class="psychology-room-back" data-rph-reveal="${c.id}">Vis observasjonen</button>`}</section>`).join("");
      get("result").textContent=!r.rows.length?"Ingen observasjoner åpnet.":"Kvadrerte avvik: A = "+r.a+", B = "+r.b+". "+(r.preferred==="tie"?"Like godt samsvar i valgte oppgaver.":"Modell "+r.preferred.toUpperCase()+" passer bedre i valgte oppgaver; dette beviser ikke mekanismen.");
      get("model").querySelectorAll("[data-rph-reveal]").forEach(b=>b.addEventListener("click",()=>{seen.add(b.dataset.rphReveal);show();}));gate();
    }
    function showCases(){
      get("cases").innerHTML=cases.map((c,i)=>`<fieldset class="psychology-room-question" style="min-width:0"><legend>${escapeHtml(c.title)}</legend><p>${escapeHtml(c.prompt)}</p><div class="academy-grid">${c.options.map((o,j)=>`<button type="button" class="psychology-room-list-item" data-rph-case="${i}" data-rph-choice="${j}" aria-pressed="${answers[i]===j}">${escapeHtml(o)}</button>`).join("")}</div><p aria-live="polite">${answers[i]>=0?escapeHtml(c.feedback[answers[i]]):""}</p></fieldset>`).join("");
      get("score").textContent=cases.filter((c,i)=>answers[i]===c.correct).length+" av "+cases.length+" vurderinger riktige.";
      get("cases").querySelectorAll("[data-rph-choice]").forEach(b=>b.addEventListener("click",()=>{answers[Number(b.dataset.rphCase)]=Number(b.dataset.rphChoice);showCases();}));gate();
    }
    get("exam").addEventListener("click",()=>{if(!get("exam").disabled)renderAcademyExam(academyResearchPhilosophyExam(),"research-philosophy");});show();showCases();
  }
  function researchTheoryTopics(){return [
  {
    "id": "memory",
    "title": "Gjenhenting og hukommelse",
    "cause": "Gjenhentingsøving",
    "mediator": "Tilgang til minnespor",
    "outcome": "Forsinket gjenkalling",
    "rival": "Ekstra studietid",
    "steps": [
      {
        "title": "Mekanisme",
        "prompt": "Velg en hypotetisk prosess som forklarer effekten.",
        "options": [
          "Gjenhentingsøving kan styrke senere tilgang til minnespor.",
          "Hukommelse er god fordi hukommelsen er god.",
          "Alle som øver vil huske alt."
        ],
        "correct": 0,
        "feedback": [
          "En prosess forbinder øving med senere gjenkalling.",
          "Sirkeldefinisjon forklarer ikke hvordan.",
          "Påstanden er for absolutt."
        ]
      },
      {
        "title": "Operasjonalisering",
        "prompt": "Hvordan skille mekanismeindikatoren fra utfallsmålet?",
        "options": [
          "Bruk samme sluttskår som begge variablene uten begrunnelse.",
          "Mål tilgjengelighet med en separat forhåndsdefinert oppgave før forsinket gjenkalling.",
          "Velg mekanismen etter sluttresultatet."
        ],
        "correct": 1,
        "feedback": [
          "Samme mål kan skape kunstig sammenheng.",
          "Separat tidsordnet indikator er nyttig, men beviser ikke mediering.",
          "Resultatstyrt teoriutvikling bør merkes som utforskende."
        ]
      },
      {
        "title": "Rival",
        "prompt": "Hva er en konkurrerende forklaring på bedre gjenkalling?",
        "options": [
          "Ingen forklaring kan konkurrere.",
          "At deltakerne liker forskeren, uten ytterligere mekanisme.",
          "Gruppene kan ha brukt ulik samlet studietid."
        ],
        "correct": 2,
        "feedback": [
          "Rivaler bør vurderes.",
          "Dette er ikke en tilstrekkelig spesifisert rival her.",
          "En konkret rival kan kontrolleres eksperimentelt."
        ]
      },
      {
        "title": "Diskriminerende test",
        "prompt": "Hvilken prøve kan skille studietid fra gjenhentingsprosessen?",
        "options": [
          "Tilfeldig tildel øvingsmetode, hold tid og materiale like, mål forsinket gjenkalling.",
          "La gruppene velge tid og metode selv.",
          "Mål bare umiddelbar tilfredshet."
        ],
        "correct": 0,
        "feedback": [
          "Like vilkår svekker studietid som rival; mekanismen krever ytterligere evidens.",
          "Selvseleksjon kan forstyrre sammenligningen.",
          "Dette er ikke det primære utfallet."
        ]
      },
      {
        "title": "Revisjon",
        "prompt": "Hvis tidskontrollert øving ikke gir predikert forskjell, hva gjør du?",
        "options": [
          "Endre hypotesen i hemmelighet.",
          "Vurder presisjon, måling, implementering og om hypotesen bør revideres; dokumenter avvik.",
          "Erklær alle teorier om hukommelse falske."
        ],
        "correct": 1,
        "feedback": [
          "Revisjoner må være sporbare.",
          "Et avvik må tolkes med hjelpeantakelser.",
          "Ett resultat avgjør ikke hele fagfeltet."
        ]
      }
    ]
  },
  {
    "id": "social",
    "title": "Tilhørighet og deltakelse",
    "cause": "Inkluderende invitasjon",
    "mediator": "Opplevd sosial trygghet",
    "outcome": "Frivillig deltakelse",
    "rival": "Praktisk tilgjengelighet",
    "steps": [
      {
        "title": "Mekanisme",
        "prompt": "Hvilken hypotetisk prosess forbinder invitasjon med deltakelse?",
        "options": [
          "Alle personer reagerer identisk.",
          "En inkluderende invitasjon kan øke opplevd trygghet og dermed deltakelse.",
          "Deltakelse forklares med deltakelse."
        ],
        "correct": 1,
        "feedback": [
          "Individuelle forskjeller er mulige.",
          "Dette angir en mulig mekanisme.",
          "Dette er sirkulært."
        ]
      },
      {
        "title": "Operasjonalisering",
        "prompt": "Hvordan undersøke trygghet uten å definere den som deltakelse?",
        "options": [
          "Bruk bare oppmøtet som trygghetsskår.",
          "Anta trygghet fra personens navn.",
          "Bruk en separat, begrunnet måling av opplevd trygghet før tilbud om deltakelse."
        ],
        "correct": 2,
        "feedback": [
          "Indikator og utfall bør skilles.",
          "Navn gir ikke gyldig mål på trygghet.",
          "Tidsorden og separat måling styrker prøvbarhet."
        ]
      },
      {
        "title": "Rival",
        "prompt": "Hva kan forklare oppmøte uavhengig av sosial trygghet?",
        "options": [
          "Forskjeller i tidspunkt, transport eller andre praktiske vilkår.",
          "At alle funn er tilfeldige per definisjon.",
          "En teori uten observerbare konsekvenser."
        ],
        "correct": 0,
        "feedback": [
          "Praktisk tilgjengelighet er en konkret rival.",
          "Tilfeldighet bør modelleres, ikke antas uten vurdering.",
          "Rivalen bør gi prøvbare prediksjoner."
        ]
      },
      {
        "title": "Diskriminerende test",
        "prompt": "Hvordan svekke tilgjengelighetsforklaringen?",
        "options": [
          "Gi gruppene ulike tidspunkter og ulik transport.",
          "Hold praktiske vilkår like, varier invitasjonsform på en forsvarlig måte og mål frivillig oppmøte.",
          "Tving alle til å møte."
        ],
        "correct": 1,
        "feedback": [
          "Dette blander forklaringene.",
          "Kontroll av tilgjengelighet gjør sammenligningen mer informativ.",
          "Tvang er uetisk og endrer utfallet."
        ]
      },
      {
        "title": "Revisjon",
        "prompt": "Invitasjonen endrer oppmøtet, men ikke trygghetsindikatoren. Hva følger?",
        "options": [
          "Trygghetsmekanismen er bevist.",
          "Alle mål på trygghet er ugyldige.",
          "Det er støtte til en utfallsforskjell, men ikke den predikerte mekanismekjeden; vurder måling og rivaler."
        ],
        "correct": 2,
        "feedback": [
          "Utfallsforskjell er ikke mekanismebevis.",
          "Dette følger ikke.",
          "Skiller effekt fra mekanisme."
        ]
      }
    ]
  },
  {
    "id": "attention",
    "title": "Avbrudd og oppmerksomhet",
    "cause": "Oppgaveavbrudd",
    "mediator": "Kostnad ved oppgavebytte",
    "outcome": "Prestasjon",
    "rival": "Generell tretthet",
    "steps": [
      {
        "title": "Mekanisme",
        "prompt": "Velg en forklaring på at avbrudd kan redusere prestasjonen.",
        "options": [
          "Prestasjonen faller fordi den faller.",
          "Alle avbrudd gir permanent skade.",
          "Omstilling ved oppgavebytte kan kreve tid og kognitive ressurser."
        ],
        "correct": 2,
        "feedback": [
          "Sirkelargument.",
          "Påstanden er for sterk og uten grunnlag.",
          "En konkret, prøvbar prosess."
        ]
      },
      {
        "title": "Operasjonalisering",
        "prompt": "Hvilket separat mål kan indikere omstillingskostnad?",
        "options": [
          "Forhåndsdefinert reaksjonstidsforskjell mellom bytte- og gjentakelsesforsøk.",
          "Personens identitet.",
          "Velg det største avviket etter datainspeksjon."
        ],
        "correct": 0,
        "feedback": [
          "Indikatoren er operasjonell, men trenger validering.",
          "Dette måler ikke omstilling.",
          "Resultatstyrt valg svekker bekreftende tolkning."
        ]
      },
      {
        "title": "Rival",
        "prompt": "Hva kan gi dårligere prestasjon også uten mange oppgavebytter?",
        "options": [
          "Ingen andre faktorer er mulige.",
          "Generell tretthet over tid.",
          "At målingen har et navn."
        ],
        "correct": 1,
        "feedback": [
          "Flere forklaringer er plausible.",
          "Tretthet gir en alternativ prosess.",
          "Navn er ikke en mekanisme."
        ]
      },
      {
        "title": "Diskriminerende test",
        "prompt": "Hvordan kan du skille omstilling fra tretthet?",
        "options": [
          "Sammenlign helt ulike oppgaver uten kontroll.",
          "Mål bare det siste forsøket.",
          "Varier byttefrekvens og tid på oppgaven separat, med forhåndsdefinerte prediksjoner."
        ],
        "correct": 2,
        "feedback": [
          "Forskjeller kan skyldes flere forhold.",
          "Lite grunnlag for å skille mekanismene.",
          "Separat variasjon kan gi diskriminerende evidens."
        ]
      },
      {
        "title": "Revisjon",
        "prompt": "Hva gjør du hvis begge modellene fortsatt passer?",
        "options": [
          "Behold usikkerheten og utvikle en ny prøve med forskjellige prediksjoner.",
          "Velg automatisk den nyeste modellen.",
          "Erklær begge mekanismer bevist."
        ],
        "correct": 0,
        "feedback": [
          "Underbestemmelsen er foreløpig ikke løst.",
          "Nyhet avgjør ikke empirisk støtte.",
          "Lik prediksjon beviser ikke mekanisme."
        ]
      }
    ]
  }
];}
  function researchTheoryPrediction(a,b,x){
    if(![0,0.25,0.5,0.75,1].includes(a)||![0,0.25,0.5,0.75,1].includes(b)||![0,1,2].includes(x))return null;
    return {a,b,x,mediator:a*x,indirect:a*b*x,alternative:b*x};
  }
  function researchTheoryPlan(topic,answers){
    if(!topic||!Array.isArray(answers)||answers.length!==topic.steps.length||Array.from(answers).some(v=>!Number.isInteger(v)||v<0||v>2))return null;
    const score=topic.steps.filter((s,i)=>answers[i]===s.correct).length;
    return {score,ready:score===topic.steps.length,protocol:{status:"hypothetical_teaching_model",topic:topic.id,chain:[topic.cause,topic.mediator,topic.outcome],rival:topic.rival,decisions:topic.steps.map((s,i)=>({title:s.title,selection:s.options[answers[i]]})),limitations:"Kun en teoretisk øvingsmodell. Ingen faktiske data, mekanismeidentifikasjon eller empirisk evidens."}};
  }
  function academyResearchTheoryExam(){return {
  "id": "research_theory_v1",
  "research": "theory_lab",
  "title": "Psykologisk teoriutviklingslaboratorium",
  "questions": [
    {
      "title": "Mekanisme",
      "prompt": "Hva skiller en mekanismehypotese fra en beskrivende regularitet?",
      "options": [
        "Den angir en mulig prosess som forbinder betingelser og utfall.",
        "Den gjentar bare korrelasjonen.",
        "Den trenger ingen empiriske konsekvenser."
      ],
      "correct": 0,
      "feedback": [
        "Prosessen må fortsatt prøves.",
        "Beskrivelse er ikke alene mekanisme.",
        "Mekanismehypoteser bør gi prøvbare konsekvenser."
      ],
      "id": "research_theory_1",
      "module_id": "metode",
      "stage": "Mekanisme",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Konstrukt",
      "prompt": "Hva krever operasjonalisering av et latent psykologisk begrep?",
      "options": [
        "At begrepet er et fysisk objekt.",
        "Begrunnede observerbare indikatorer og vurdering av målevaliditet.",
        "At indikatoren alltid er lik utfallet."
      ],
      "correct": 1,
      "feedback": [
        "Latente begreper kan undersøkes indirekte.",
        "Dette forbinder teori og måling.",
        "Sammenfall kan gjøre prøven sirkulær."
      ],
      "id": "research_theory_2",
      "module_id": "metode",
      "stage": "Konstrukt",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Mediering",
      "prompt": "Hva viser en statistisk indirekte sammenheng alene?",
      "options": [
        "At mekanismen er bevist.",
        "At rivaler er umulige.",
        "Et mønster som kan være forenlig med mediering, men ikke alene identifiserer kausal mekanisme."
      ],
      "correct": 2,
      "feedback": [
        "Kausal tolkning krever ytterligere antakelser og design.",
        "Alternative forklaringer kan bestå.",
        "Skiller statistisk mønster fra årsaksprosess."
      ],
      "id": "research_theory_3",
      "module_id": "metode",
      "stage": "Mediering",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Moderator",
      "prompt": "Hva er en moderatoreffekt?",
      "options": [
        "En sammenheng eller effekt som varierer med en annen variabel.",
        "Et obligatorisk mellomledd i årsakskjeden.",
        "En variabel som alltid er irrelevant."
      ],
      "correct": 0,
      "feedback": [
        "Moderering gjelder variasjon i sammenhengen.",
        "Dette beskriver mulig mediering.",
        "Moderatoren er relevant for effektvariasjon."
      ],
      "id": "research_theory_4",
      "module_id": "metode",
      "stage": "Moderator",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Rival",
      "prompt": "Hva gjør en alternativ hypotese vitenskapelig nyttig?",
      "options": [
        "At den kan tilpasses ethvert resultat.",
        "At den gir presise, potensielt forskjellige prediksjoner.",
        "At den aldri kan utfordres."
      ],
      "correct": 1,
      "feedback": [
        "Ubegrenset fleksibilitet svekker prøvbarhet.",
        "Forskjellige prediksjoner kan skille modeller.",
        "Rivalen bør også kunne prøves."
      ],
      "id": "research_theory_5",
      "module_id": "metode",
      "stage": "Rival",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Prediksjon",
      "prompt": "Hvordan skille en prediksjon fra en etterforklaring?",
      "options": [
        "Bruk samme navn på begge.",
        "Ignorer tidspunktet.",
        "Dokumenter prediksjonen før utfallet er kjent og merk senere hypoteser."
      ],
      "correct": 2,
      "feedback": [
        "Navn endrer ikke evidensgrunnlaget.",
        "Tidspunktet er sentralt.",
        "Dette støtter etterprøvbar teoriprøving."
      ],
      "id": "research_theory_6",
      "module_id": "metode",
      "stage": "Prediksjon",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Grensebetingelse",
      "prompt": "Hva er en teoretisk grensebetingelse?",
      "options": [
        "En spesifisert situasjon eller populasjon hvor en påstand forventes å gjelde eller endre seg.",
        "Et forbud mot all generalisering.",
        "Et krav om at alle effekter er identiske."
      ],
      "correct": 0,
      "feedback": [
        "Avgrenser forventet gyldighetsområde.",
        "Generaliserbarhet kan undersøkes.",
        "Effekter kan variere."
      ],
      "id": "research_theory_7",
      "module_id": "metode",
      "stage": "Grensebetingelse",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Modellrevisjon",
      "prompt": "Hvordan håndteres en teori som ikke passer nye data?",
      "options": [
        "Endre data.",
        "Vurder måling og hjelpeantakelser, dokumenter revisjon og prøv nye prediksjoner.",
        "Gjør teorien immun mot alle utfall."
      ],
      "correct": 1,
      "feedback": [
        "Dette er ikke legitim revisjon.",
        "Teorirevisjon må være transparent og prøvbar.",
        "Empirisk risiko forsvinner."
      ],
      "id": "research_theory_8",
      "module_id": "metode",
      "stage": "Modellrevisjon",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "title": "Generalisering",
      "prompt": "Hva kan den konstruerte modellen i verkstedet dokumentere?",
      "options": [
        "Effekt i en virkelig befolkning.",
        "At én teori er endelig sann.",
        "Sammenhengen mellom eksplisitte antakelser og modellens prediksjoner, ikke empirisk evidens."
      ],
      "correct": 2,
      "feedback": [
        "Det finnes ingen reelle observasjoner.",
        "Modellen er didaktisk.",
        "Riktig avgrensning."
      ],
      "id": "research_theory_9",
      "module_id": "metode",
      "stage": "Generalisering",
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchTheoryStatus(philosophy,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_theory_v1"&&exam.research==="theory_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&philosophy?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchTheoryStatus(){return academyResearchTheoryStatus(getAcademyResearchPhilosophyStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchTheoryExam());}
  function renderAcademyResearchTheory(){
    const state=getAcademyResearchTheoryStatus();if(!state.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    const topics=researchTheoryTopics();let topic=topics[0],answers=Array(5).fill(-1);const seen=new Set();
    const select=(id,label,values,initial)=>`<label for="rth-${id}">${label}</label><select id="rth-${id}" data-rth-${id}>${values.map(v=>`<option value="${v}" ${v===initial?"selected":""}>${String(v).replace(".",",")}</option>`).join("")}</select>`;
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-theory-detail><h3>Psykologisk teoriutviklingslaboratorium</h3><p>Utform en teoretisk forklaringsmodell med en mulig mekanisme, en alternativ forklaring og en diskriminerende prøve. Alle eksemplene er hypotetiske.</p><label for="rth-topic">Tema</label><select id="rth-topic" data-rth-topic>${topics.map(t=>`<option value="${t.id}">${escapeHtml(t.title)}</option>`).join("")}</select><div data-rth-chain></div><div data-rth-steps></div><p data-rth-score role="status"></p><div data-rth-protocol></div><h4>Formelt prediksjonsverksted</h4><p>Separat, abstrakt lineær øvingsmodell: M = a × X og Y = b × M. Sammenlign med rivalen Y = b × X, som ikke forutsetter mellomleddet. Ingen støy, direkte tilleggseffekt eller empirisk kalibrering. Koeffisientene er illustrasjoner, ikke estimerte psykologiske effekter.</p>${select("a","Koeffisient a (X → M)",[0,.25,.5,.75,1],.5)}${select("b","Koeffisient b (M → Y / rival X → Y)",[0,.25,.5,.75,1],.5)}${select("x","Abstrakt inngangsverdi X",[0,1,2],2)}<button type="button" class="psychology-room-primary" data-rth-run>Beregn prediksjoner</button><div data-rth-prediction aria-live="polite"></div><p data-rth-seen role="status"></p><button type="button" class="psychology-room-primary" data-rth-exam disabled>Start teoriutviklingsprøven →</button><p>Ingen øvingsdata lagres. Bestått eksamen lagres lokalt i eksisterende arkiv.</p>${state.passed?'<p data-rth-proof>Internt teoriutviklingsmerke oppnådd · 9 av 9 riktige. Ikke akkreditert.</p>':""}</article>`));
    bindBack();const get=k=>document.querySelector("[data-rth-"+k+"]"),fmt=x=>x.toFixed(3).replace(".",",");
    function gate(){get("seen").textContent="Ulike prediksjonsinnstillinger undersøkt: "+seen.size+" (minst 2 kreves).";get("exam").disabled=!(researchTheoryPlan(topic,answers)?.ready&&seen.size>=2);}
    function show(){
      get("chain").innerHTML=`<h4>Hypotetisk forklaringskjede</h4><p>${escapeHtml(topic.cause)} → ${escapeHtml(topic.mediator)} → ${escapeHtml(topic.outcome)}</p><p>Rival: ${escapeHtml(topic.rival)}</p>`;
      get("steps").innerHTML=topic.steps.map((s,i)=>`<fieldset class="psychology-room-question" style="min-width:0"><legend>${escapeHtml(s.title)}</legend><p>${escapeHtml(s.prompt)}</p><div class="academy-grid">${s.options.map((o,j)=>`<button type="button" class="psychology-room-list-item" data-rth-step="${i}" data-rth-choice="${j}" aria-pressed="${answers[i]===j}">${escapeHtml(o)}</button>`).join("")}</div><p aria-live="polite">${answers[i]>=0?escapeHtml(s.feedback[answers[i]]):""}</p></fieldset>`).join("");
      const r=researchTheoryPlan(topic,answers);get("score").textContent=topic.steps.filter((s,i)=>answers[i]===s.correct).length+" av 5 teoretiske valg riktige.";
      get("protocol").innerHTML=r?.ready?`<h4>Teoriprotokoll</h4><label for="rth-json">Maskinlesbar modellbeskrivelse</label><textarea id="rth-json" data-rth-json readonly rows="10" style="width:100%;box-sizing:border-box">${escapeHtml(JSON.stringify(r.protocol,null,2))}</textarea>`:"";
      get("steps").querySelectorAll("[data-rth-choice]").forEach(b=>b.addEventListener("click",()=>{answers[Number(b.dataset.rthStep)]=Number(b.dataset.rthChoice);show();}));gate();
    }
    get("topic").addEventListener("change",()=>{topic=topics.find(t=>t.id===get("topic").value)||topics[0];answers=Array(5).fill(-1);show();});
    ["a","b","x"].forEach(k=>get(k).addEventListener("change",()=>{get("prediction").textContent="Beregn prediksjoner for nye innstillinger.";gate();}));
    get("run").addEventListener("click",()=>{const r=researchTheoryPrediction(...["a","b","x"].map(k=>Number(get(k).value)));if(!r)return;seen.add([r.a,r.b,r.x].join(":"));get("prediction").innerHTML=`<p>M = ${fmt(r.mediator)}</p><p>Modell med mellomledd: Y = ${fmt(r.indirect)}</p><p>Rival: Y = ${fmt(r.alternative)}</p><p>${r.indirect===r.alternative?"Like prediksjoner i denne innstillingen.":"Forskjellige prediksjoner i denne innstillingen."} Modellberegning, ikke en observert effekt.</p>`;gate();});
    get("exam").addEventListener("click",()=>{if(!get("exam").disabled)renderAcademyExam(academyResearchTheoryExam(),"research-theory");});show();
  }
  function researchLibraryEntries(){return [
  {
    "id": "asch1956",
    "authors": "Solomon E. Asch",
    "year": 1956,
    "title": "Studies of independence and conformity: I. A minority of one against a unanimous majority",
    "field": "Sosialpsykologi",
    "journal": "Psychological Monographs: General and Applied, 70(9), 1–70",
    "doi": "10.1037/h0093718",
    "source": "https://doi.org/10.1037/h0093718",
    "verification": "Bibliografisk kilde og senere replikeringsoversikt",
    "question": "Hvordan påvirker et enstemmig flertall en persons offentlige vurdering?",
    "method": "Kontrollerte linjesammenligningsoppgaver med en gruppe som i kritiske forsøk gir et samordnet feilaktig svar.",
    "finding": "Flertallspress kunne påvirke offentlige svar, men deltakerne viste også uavhengighet.",
    "limits": "Oppgaven og den historiske deltakergruppen avgrenser generalisering. Offentlig tilslutning er ikke nødvendigvis privat overbevisning. Senere replikasjoner må vurderes separat.",
    "quiz": {
      "prompt": "Hva kan et feilaktig offentlig svar under flertallspress alene ikke etablere?",
      "options": [
        "At privat overbevisning faktisk er endret.",
        "At det offentlige svaret avviker fra fasiten.",
        "At deltakeren har vært eksponert for gruppens svar."
      ],
      "correct": 0,
      "feedback": [
        "Offentlig svar og privat tro er ulike utfall.",
        "Dette kan registreres direkte.",
        "Eksponeringen inngår i forsøket."
      ]
    }
  },
  {
    "id": "tversky1974",
    "authors": "Amos Tversky og Daniel Kahneman",
    "year": 1974,
    "title": "Judgment under Uncertainty: Heuristics and Biases",
    "field": "Beslutningspsykologi",
    "journal": "Science, 185(4157), 1124–1131",
    "doi": "10.1126/science.185.4157.1124",
    "source": "https://pubmed.ncbi.nlm.nih.gov/17835457/",
    "verification": "Bibliografisk post og artikkeloversikt",
    "question": "Hvordan former kognitive snarveier vurderinger under usikkerhet?",
    "method": "Forskningssyntese med oppgaver om representativitet, tilgjengelighet og forankring/justering.",
    "finding": "Heuristikker kan forenkle vurderinger, men i bestemte oppgaver oppstår systematiske avvik fra normative referansemodeller.",
    "limits": "Avvik fra en normativ modell innebærer ikke at enhver heuristikk er irrasjonell i alle kontekster. Oppgavetype og informasjonsmiljø må vurderes.",
    "quiz": {
      "prompt": "Hva er en rimelig slutning fra artikkelens heuristikkperspektiv?",
      "options": [
        "Alle intuitive vurderinger er feil.",
        "Snarveier kan være nyttige, men gi systematiske avvik i bestemte oppgaver.",
        "Heuristikker må alltid være bevisst valgte."
      ],
      "correct": 1,
      "feedback": [
        "Påstanden er for generell.",
        "Dette bevarer både nytte og mulige skjevheter.",
        "Snarveier trenger ikke være bevisste."
      ]
    }
  },
  {
    "id": "loftus1974",
    "authors": "Elizabeth F. Loftus og John C. Palmer",
    "year": 1974,
    "title": "Reconstruction of automobile destruction: An example of the interaction between language and memory",
    "field": "Hukommelsespsykologi",
    "journal": "Journal of Verbal Learning and Verbal Behavior, 13(5), 585–589",
    "doi": "10.1016/S0022-5371(74)80011-3",
    "source": "https://doi.org/10.1016/S0022-5371(74)80011-3",
    "verification": "Tidsskriftets bibliografiske post og replikeringsoversikt",
    "question": "Kan formuleringen av spørsmål etter en hendelse påvirke rapportert hukommelse?",
    "method": "Deltakere så filmer av trafikkhendelser og fikk spørsmål med ulik ordlyd.",
    "finding": "Ordvalget påvirket rapporterte fartsvurderinger; studien undersøkte også senere rapportering av detaljer.",
    "limits": "Svarforskjeller kan reflektere både rekonstruksjon og responsprosesser. Ikke alle vitneutsagn kan vurderes ut fra denne oppgaven alene. Senere replikeringsresultater bør vurderes.",
    "quiz": {
      "prompt": "Hvilken metodisk forskjell er sentral når svar endres etter et ledende spørsmål?",
      "options": [
        "Alle minner er nødvendigvis falske.",
        "Ordlyd kan ikke påvirke svar.",
        "Svarskjevhet og endring av selve minnet må skilles empirisk."
      ],
      "correct": 2,
      "feedback": [
        "Dette følger ikke av forsøket.",
        "Ordlyden er nettopp en forsøksfaktor.",
        "Samme observerte svar kan ha ulike mekanismer."
      ]
    }
  },
  {
    "id": "roediger2006",
    "authors": "Henry L. Roediger III og Jeffrey D. Karpicke",
    "year": 2006,
    "title": "Test-enhanced learning: Taking memory tests improves long-term retention",
    "field": "Hukommelsespsykologi",
    "journal": "Psychological Science, 17(3), 249–255",
    "doi": "10.1111/j.1467-9280.2006.01693.x",
    "source": "https://pubmed.ncbi.nlm.nih.gov/16507066/",
    "verification": "Originalartikkelens sammendrag",
    "question": "Hvordan påvirker gjenhentingsøving senere gjenkalling sammenlignet med gjenlesing?",
    "method": "To eksperimenter med tekstmateriale; gjenhenting uten tilbakemelding eller gjentatt lesing, med sluttprøve etter ulike tidsintervaller.",
    "finding": "Gjenlesing ga bedre umiddelbar gjenkalling, mens tidligere gjenhenting ga bedre gjenkalling på forsinkede prøver.",
    "limits": "Resultatene gjelder det undersøkte materialet og de konkrete øvings- og prøvebetingelsene. De fastslår ikke at gjenhenting alltid er best for alle læringsmål.",
    "quiz": {
      "prompt": "Hvorfor er forsinkede sluttprøver viktige i denne studien?",
      "options": [
        "De kan vise læringsbevaring som en umiddelbar prøve ikke fanger.",
        "De garanterer overføring til alle nye oppgaver.",
        "De fjerner alle individuelle forskjeller."
      ],
      "correct": 0,
      "feedback": [
        "Tidspunktet endrer hva som måles.",
        "Overføring krever egen evidens.",
        "Forsinkelse fjerner ikke variasjon."
      ]
    }
  },
  {
    "id": "osc2015",
    "authors": "Open Science Collaboration",
    "year": 2015,
    "title": "Estimating the reproducibility of psychological science",
    "field": "Metaforskning",
    "journal": "Science, 349(6251), aac4716",
    "doi": "10.1126/science.aac4716",
    "source": "https://pubmed.ncbi.nlm.nih.gov/26315443/",
    "verification": "Originalartikkelens sammendrag",
    "question": "Hvordan samsvarer nye undersøkelser med tidligere publiserte psykologiske resultater?",
    "method": "100 replikasjoner av eksperimentelle og korrelasjonelle studier fra tre tidsskrifter; flere kriterier for replikeringssamsvar.",
    "finding": "97 % av originalresultatene var statistisk signifikante mot 36 % av replikasjonene. Gjennomsnittlig effektstørrelse var omtrent halvert i replikasjonene.",
    "limits": "Dette er et avgrenset studieutvalg. Statistisk signifikans er bare ett kriterium for replikasjon; ikke-signifikans beviser ikke at et originalfunn er falskt.",
    "quiz": {
      "prompt": "Hva betyr at 36 % av replikasjonene var statistisk signifikante?",
      "options": [
        "At nøyaktig 64 % av all psykologi er falsk.",
        "At denne andelen nådde signifikanskriteriet i det undersøkte utvalget; andre replikeringskriterier er også relevante.",
        "At alle opprinnelige forskere var uredelige."
      ],
      "correct": 1,
      "feedback": [
        "Utvalget og kriteriet avgrenser slutningen.",
        "Dette er en korrekt avgrensning.",
        "Studien etablerer ikke uredelighet."
      ]
    }
  },
  {
    "id": "stroop1935",
    "authors": "J. Ridley Stroop",
    "year": 1935,
    "title": "Studies of interference in serial verbal reactions",
    "field": "Kognitiv psykologi",
    "journal": "Journal of Experimental Psychology, 18(6), 643–662",
    "doi": "10.1037/h0054651",
    "source": "https://psychclassics.yorku.ca/Stroop/",
    "verification": "Originaltekst i Classics in the History of Psychology; DOI kontrollert mot institusjonell bibliografi",
    "question": "Hvordan påvirker konflikt mellom ord og trykkfarge hastigheten på en verbal respons?",
    "method": "Sammenligning av ordlesing og fargenavngivning under ulike betingelser, inkludert fargeord skrevet med en annen blekkfarge.",
    "finding": "Motstridende ordinformasjon bremset særlig navngivning av trykkfargen; interferensen var asymmetrisk.",
    "limits": "Oppgaveforskjeller alene identifiserer ikke én bestemt kognitiv mekanisme. Testprestasjon er ikke et selvstendig klinisk diagnosegrunnlag.",
    "quiz": {
      "prompt": "Hvilken sammenligning undersøker interferens i Stroops fargenavngivningsoppgave?",
      "options": [
        "Navngivning av trykkfarge med og uten motstridende ordinformasjon.",
        "Høyde mot vekt.",
        "Selvrapportert hukommelse uten oppgave."
      ],
      "correct": 0,
      "feedback": [
        "Dette isolerer den relevante oppgavekonflikten i øvingsbeskrivelsen.",
        "Dette er ikke en Stroop-betingelse.",
        "Det kreves en relevant prestasjonsoppgave."
      ]
    }
  },
  {
    "id": "bandura1961",
    "authors": "Albert Bandura, Dorothea Ross og Sheila A. Ross",
    "year": 1961,
    "title": "Transmission of aggression through imitation of aggressive models",
    "field": "Utviklingspsykologi",
    "journal": "Journal of Abnormal and Social Psychology, 63(3), 575–582",
    "doi": "10.1037/h0045925",
    "source": "https://psychclassics.yorku.ca/Bandura/bobo.htm",
    "verification": "Originaltekst i Classics in the History of Psychology; DOI kontrollert mot PubMed",
    "question": "Kan observasjon av en voksens atferd påvirke barns etterfølgende imitasjon?",
    "method": "Barn ble eksponert for ulike modeller eller kontrollbetingelse, og etterfølgende atferd ble observert i en laboratoriesituasjon.",
    "finding": "Barn som observerte aggressive modeller, viste mer imitasjon av slik atferd i forsøket.",
    "limits": "Kortvarig, situasjonsavgrenset atferd er ikke det samme som varig aggresjon eller vold. Forskningsetikk og generaliserbarhet må vurderes.",
    "quiz": {
      "prompt": "Hva kan kortvarig imitasjon i laboratoriet ikke alene dokumentere?",
      "options": [
        "At observert atferd kan kodes.",
        "At barna utvikler varig voldelig atferd.",
        "At studien har forskjellige betingelser."
      ],
      "correct": 1,
      "feedback": [
        "Atferd kan observeres og registreres.",
        "Langtidseffekter krever ytterligere undersøkelser.",
        "Betingelsene er del av designet."
      ]
    }
  },
  {
    "id": "darley1968",
    "authors": "John M. Darley og Bibb Latané",
    "year": 1968,
    "title": "Bystander intervention in emergencies: diffusion of responsibility",
    "field": "Sosialpsykologi",
    "journal": "Journal of Personality and Social Psychology, 8(4), 377–383",
    "doi": "10.1037/h0025589",
    "source": "https://openalex.org/W2171602877",
    "verification": "Artikkelsammendrag i OpenAlex; DOI kontrollert mot PubMed",
    "question": "Hvordan påvirker antatt tilstedeværelse av andre tilskuere en persons tilbøyelighet til å reagere?",
    "method": "Deltakere hørte en simulert nødsituasjon og trodde at et varierende antall andre kunne høre den samme hendelsen.",
    "finding": "Når flere andre ble antatt å være til stede, reagerte den enkelte langsommere i denne forsøksbetingelsen.",
    "limits": "Simulert situasjon og gruppens sammensetning avgrenser resultatet. Effekten kan variere med fare, relasjoner og situasjon; den beviser ikke generell likegyldighet.",
    "quiz": {
      "prompt": "Hvorfor bør man ikke slutte fra langsommere reaksjon til moralsk likegyldighet?",
      "options": [
        "Fordi ingen atferd kan observeres.",
        "Fordi alle reagerer likt.",
        "Fordi situasjon og opplevd ansvar kan påvirke atferden uten at holdningen er målt."
      ],
      "correct": 2,
      "feedback": [
        "Atferd ble registrert.",
        "Forsøket undersøkte variasjon.",
        "Atferd og indre holdning må skilles empirisk."
      ]
    }
  },
  {
    "id": "mischel1989",
    "authors": "Walter Mischel, Yuichi Shoda og M. I. Rodriguez",
    "year": 1989,
    "title": "Delay of gratification in children",
    "field": "Utviklingspsykologi",
    "journal": "Science, 244(4907), 933–938",
    "doi": "10.1126/science.2658056",
    "source": "https://pubmed.ncbi.nlm.nih.gov/2658056/",
    "verification": "Originalpublikasjonens sammendrag i PubMed",
    "question": "Hvilke prosesser støtter utsatt behovstilfredsstillelse, og hvordan henger tidlige forskjeller sammen med senere utfall?",
    "method": "Syntese av forskningsprogram med eksperimentelle venteoppgaver, kognitive strategier og longitudinelle sammenhenger.",
    "finding": "Visse tidlige venteoppgaver hang sammen med senere kompetanseutfall; forskningsprogrammet identifiserte også strategier for selvregulering.",
    "limits": "Sammenheng over tid dokumenterer ikke i seg selv kausal effekt av venting. Utvalg, familiesituasjon og tidlige ferdigheter kan påvirke sammenhengen. Se også Watts, Duncan og Quan (2018).",
    "quiz": {
      "prompt": "Hvorfor kan sammenhengen mellom ventetid og senere utfall ikke alene tolkes kausalt?",
      "options": [
        "Andre faktorer kan påvirke både ventetid og senere utfall.",
        "Fordi longitudinelle data aldri kan undersøkes.",
        "Fordi all selvregulering er identisk."
      ],
      "correct": 0,
      "feedback": [
        "Dette er en mulig konfundering.",
        "Longitudinelle data er relevante, men krever design og antakelser.",
        "Individuelle forskjeller kan forekomme."
      ]
    }
  },
  {
    "id": "watts2018",
    "authors": "Tyler W. Watts, Greg J. Duncan og Haonan Quan",
    "year": 2018,
    "title": "Revisiting the Marshmallow Test: A Conceptual Replication Investigating Links Between Early Delay of Gratification and Later Outcomes",
    "field": "Utviklingspsykologi",
    "journal": "Psychological Science, 29(7), 1159–1177",
    "doi": "10.1177/0956797618761661",
    "source": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6050075/",
    "verification": "Originalpublikasjonens sammendrag og tilgjengelig fulltekstside",
    "question": "Hvor robuste er sammenhengene mellom tidlig ventetid og senere utfall ved et annet utvalg og flere kontrollvariabler?",
    "method": "Konseptuell replikasjon med longitudinelle data og modeller som inkluderer bakgrunnsforhold, tidlige kognitive ferdigheter og hjemmemiljø.",
    "finding": "Sammenhengen med senere prestasjon var svakere enn i tidligere studier og ble ytterligere redusert etter justering for bakgrunnsvariabler.",
    "limits": "Konseptuell replikasjon er ikke identisk med originalprotokollen. Statistisk justering av observasjonsdata etablerer ikke automatisk kausalitet. Resultatet er ikke et bevis på at selvregulering er irrelevant.",
    "quiz": {
      "prompt": "Hva lærer den justerte analysen oss om tolkning av den opprinnelige sammenhengen?",
      "options": [
        "At alle opprinnelige funn var fabrikkert.",
        "At sammenhengen kan være følsom for bakgrunnsfaktorer og modellvalg.",
        "At alle tiltak for selvregulering er virkningsløse."
      ],
      "correct": 1,
      "feedback": [
        "Replikasjonsforskjeller dokumenterer ikke fabrikkering.",
        "Dette er en avgrenset metodisk slutning.",
        "Intervensjonseffekter krever egen evidens."
      ]
    }
  },
  {
    "id": "ainsworth1970",
    "authors": "Mary D. Salter Ainsworth og Silvia M. Bell",
    "year": 1970,
    "title": "Attachment, exploration, and separation: Illustrated by the behavior of one-year-olds in a strange situation",
    "field": "Tilknytningspsykologi",
    "journal": "Child Development, 41(1), 49–67",
    "doi": "10.2307/1127388",
    "source": "https://doi.org/10.2307/1127388",
    "verification": "Bibliografisk post i PubMed (5490680), DOI og tilgjengelig sammendragsbeskrivelse kontrollert; fulltekst ikke gjennomgått",
    "question": "Hvordan varierer ettåringers utforsking og nærhetssøking med omsorgspersonens nærvær, fravær og tilbakekomst?",
    "method": "Strukturerte observasjoner i en fremmed situasjon med episoder som varierer omsorgspersonens og en fremmed voksens nærvær.",
    "finding": "Gjenforeningsepisoder var forbundet med økt nærhetssøking og kontaktopprettholdende atferd. Utforsking og tilknytningsatferd må forstås i situasjonell sammenheng.",
    "limits": "En strukturert observasjon er ikke alene et mål på hele omsorgsrelasjonen. Kulturell kontekst, måleprotokoll og andre observasjoner er relevante; funnene er ikke et individuelt diagnostisk verktøy.",
    "quiz": {
      "prompt": "Hvorfor er gjenforeningen relevant i en strukturert tilknytningsobservasjon?",
      "options": [
        "Den kan belyse hvordan barnet søker nærhet og kontakt etter separasjon.",
        "Den beviser automatisk hvem som er den beste omsorgspersonen.",
        "Den måler barnets fremtidige personlighet direkte."
      ],
      "correct": 0,
      "feedback": [
        "Atferd i en definert situasjon gir avgrenset evidens.",
        "En slik konklusjon krever langt bredere vurdering.",
        "Observasjonen identifiserer ikke fremtidig personlighet."
      ]
    }
  },
  {
    "id": "hazan1987",
    "authors": "Cindy Hazan og Phillip R. Shaver",
    "year": 1987,
    "title": "Romantic love conceptualized as an attachment process",
    "field": "Tilknytningspsykologi",
    "journal": "Journal of Personality and Social Psychology, 52(3), 511–524",
    "doi": "10.1037/0022-3514.52.3.511",
    "source": "https://pubmed.ncbi.nlm.nih.gov/3572722/",
    "verification": "Bibliografisk post og sammendragsopplysninger kontrollert; fulltekst ikke gjennomgått",
    "question": "Kan tilknytningsteoretiske begreper bidra til å forstå voksnes romantiske relasjoner?",
    "method": "Spørreskjemaundersøkelser av selvrapporterte tilknytningsmønstre og erfaringer med kjærlighetsrelasjoner.",
    "finding": "Selvrapporterte tilknytningsmønstre hang sammen med ulike relasjonserfaringer. Artikkelen anvendte tilknytningsperspektivet på romantisk kjærlighet.",
    "limits": "Selvrapport og korrelasjon identifiserer ikke årsaksretning eller uforanderlige personlighetstyper. Senere dimensjonale modeller og målinger må vurderes separat.",
    "quiz": {
      "prompt": "Hva kan sammenhenger mellom selvrapportert tilknytning og kjærlighetserfaringer ikke alene etablere?",
      "options": [
        "At relasjonserfaringer kan beskrives.",
        "At tilknytningsmønsteret nødvendigvis er en uforanderlig årsak til alle relasjonsutfall.",
        "At tilknytningsperspektivet kan undersøkes empirisk."
      ],
      "correct": 1,
      "feedback": [
        "Selvrapport kan beskrive erfaringer.",
        "Korrelasjon viser ikke nødvendig årsak eller uforanderlighet.",
        "Spørreskjema kan inngå i empiriske studier."
      ]
    }
  },
  {
    "id": "gross1998",
    "authors": "James J. Gross",
    "year": 1998,
    "title": "Antecedent- and response-focused emotion regulation: Divergent consequences for experience, expression, and physiology",
    "field": "Emosjonspsykologi",
    "journal": "Journal of Personality and Social Psychology, 74(1), 224–237",
    "doi": "10.1037/0022-3514.74.1.224",
    "source": "https://pubmed.ncbi.nlm.nih.gov/9457784/",
    "verification": "Originalpublikasjonens bibliografiske post og sammendragsopplysninger kontrollert",
    "question": "Har kognitiv revurdering og undertrykking av emosjonsuttrykk ulike konsekvenser?",
    "method": "Filmoppgave med instruksjoner om kognitiv revurdering, undertrykking av synlig emosjonsuttrykk eller ordinær filmvisning; flere responsmål.",
    "finding": "Revurdering og undertrykking hadde forskjellige konsekvenser for følelsesopplevelse, uttrykk og fysiologisk respons.",
    "limits": "En kort laboratorieoppgave fastslår ikke hvilken reguleringsstrategi som alltid er best. Situasjon, mål, kultur og langsiktige konsekvenser krever ytterligere evidens.",
    "quiz": {
      "prompt": "Hvorfor skiller studien mellom følelsesopplevelse og synlig uttrykk?",
      "options": [
        "De er alltid identiske.",
        "Undertrykking fjerner nødvendigvis følelsen.",
        "En strategi kan påvirke uttrykket annerledes enn selve opplevelsen."
      ],
      "correct": 2,
      "feedback": [
        "Dette er ulike responsdimensjoner.",
        "Uttrykk og opplevelse kan endres forskjellig.",
        "Skillet er sentralt for å vurdere reguleringsstrategier."
      ]
    }
  },
  {
    "id": "mccrae1987",
    "authors": "Robert R. McCrae og Paul T. Costa Jr.",
    "year": 1987,
    "title": "Validation of the five-factor model of personality across instruments and observers",
    "field": "Personlighetspsykologi",
    "journal": "Journal of Personality and Social Psychology, 52(1), 81–90",
    "doi": "10.1037/0022-3514.52.1.81",
    "source": "https://pubmed.ncbi.nlm.nih.gov/3820081/",
    "verification": "Originalartikkelens sammendrag og DOI kontrollert",
    "question": "Kan femfaktormodellen gjenfinnes på tvers av måleinstrumenter og observatører?",
    "method": "Faktoranalyse av 738 medpersonvurderinger av 275 voksne, med sammenligning mot selvrapport.",
    "finding": "Fem brede trekkdimensjoner ble gjenfunnet, og selvrapport og observatørvurderinger viste samsvar på alle fem, med varierende styrke.",
    "limits": "Faktorstruktur beskriver samvariasjon, ikke nødvendigvis underliggende kausale mekanismer. Resultatet er ikke bevis for fem uforanderlige personlighetstyper.",
    "quiz": {
      "prompt": "Hva gir samsvar mellom selvrapport og observatørvurderinger særlig støtte til?",
      "options": [
        "Målemodellens konvergente validitet i det undersøkte utvalget.",
        "At hvert trekk har én kjent biologisk årsak.",
        "At alle observatører vurderer hver person identisk."
      ],
      "correct": 0,
      "feedback": [
        "Samsvar mellom målemetoder er relevant valideringsevidens.",
        "Faktoranalysen etablerer ikke en biologisk årsak.",
        "Samsvar betyr ikke perfekt enighet."
      ]
    }
  },
  {
    "id": "deci1999",
    "authors": "Edward L. Deci, Richard Koestner og Richard M. Ryan",
    "year": 1999,
    "title": "A meta-analytic review of experiments examining the effects of extrinsic rewards on intrinsic motivation",
    "field": "Motivasjonspsykologi",
    "journal": "Psychological Bulletin, 125(6), 627–668",
    "doi": "10.1037/0033-2909.125.6.627",
    "source": "https://pubmed.ncbi.nlm.nih.gov/10589297/",
    "verification": "Originalartikkelens sammendrag og bibliografi kontrollert i PubMed",
    "question": "Hvordan påvirker ulike former for ytre belønning indre motivasjon?",
    "method": "Metaanalyse av 128 eksperimentelle studier med ulike belønningsbetingelser og motivasjonsmål, blant annet frivillig videre aktivitet og selvrapportert interesse.",
    "finding": "Flere former for forventede, betingede belønninger reduserte frivillig videre aktivitet, mens positiv tilbakemelding økte frivillig aktivitet og rapportert interesse i syntesen.",
    "limits": "Belønningstype, opprinnelig interesse, alder, kontekst og operasjonalisering er viktige. Metaanalysen er ikke grunnlag for at all belønning skader all motivasjon; senere synteser og faglige innvendinger må undersøkes.",
    "quiz": {
      "prompt": "Hvorfor må belønningstype skilles når indre motivasjon vurderes?",
      "options": [
        "Fordi alle belønninger har samme virkning.",
        "Fordi ulike belønninger og tilbakemeldinger kan ha forskjellige konsekvenser.",
        "Fordi metaanalyser aldri kan sammenligne studier."
      ],
      "correct": 1,
      "feedback": [
        "Syntesen fant forskjeller mellom betingelser.",
        "Riktig: belønningens karakter og kontekst er viktig.",
        "Sammenligning av studier er en sentral metaanalytisk oppgave."
      ]
    }
  },
  {
    "id": "scoville1957",
    "authors": "William B. Scoville og Brenda Milner",
    "year": 1957,
    "title": "Loss of recent memory after bilateral hippocampal lesions",
    "field": "Nevropsykologi",
    "journal": "Journal of Neurology, Neurosurgery & Psychiatry, 20(1), 11–21",
    "doi": "10.1136/jnnp.20.1.11",
    "source": "https://pubmed.ncbi.nlm.nih.gov/13406589/",
    "verification": "Bibliografi kontrollert i PubMed; funn kontrollert mot tidsskriftets retrospektive fagartikkel (2016). Ikke fulltekstgjennomgang.",
    "question": "Hvilken betydning har mediale temporallappsstrukturer for hukommelse etter kirurgiske lesjoner?",
    "method": "Kliniske kasus med nevropsykologiske observasjoner etter kirurgiske inngrep med ulik utbredelse i mediale temporallapper.",
    "finding": "Omfattende bilaterale inngrep som berørte hippocampusregionen var forbundet med alvorlig og vedvarende hukommelsessvikt.",
    "limits": "Lesjonene omfattet flere strukturer, og en klinisk kasusserie kan ikke isolere virkningen av hver struktur som i et kontrollert eksperiment. Funnene innebærer ikke at all hukommelse har ett enkelt anatomisk sete.",
    "quiz": {
      "prompt": "Hvorfor kan kasusserien ikke alene fastslå at hippocampus er eneste årsak til hukommelsessvikten?",
      "options": [
        "Inngrepene berørte flere strukturer, og skadens utbredelse varierte.",
        "Nevropsykologiske observasjoner er alltid ugyldige.",
        "Hukommelse er nødvendigvis uavhengig av hjernen."
      ],
      "correct": 0,
      "feedback": [
        "Lesjonsutbredelse er sentral for anatomisk inferens.",
        "Kliniske observasjoner kan gi verdifull evidens.",
        "Dette strider mot forskningsgrunnlaget."
      ]
    }
  },
  {
    "id": "owen2006",
    "authors": "Adrian M. Owen, Martin R. Coleman, Melanie Boly, Matthew H. Davis, Steven Laureys og John D. Pickard",
    "year": 2006,
    "title": "Detecting awareness in the vegetative state",
    "field": "Bevissthetsforskning",
    "journal": "Science, 313(5792), 1402",
    "doi": "10.1126/science.1130197",
    "source": "https://pubmed.ncbi.nlm.nih.gov/16959998/",
    "verification": "Bibliografisk post og DOI kontrollert; tolkningsgrunnlag supplert med Owens fagoversikt fra 2008 (PMID 18591475). Ikke fulltekstgjennomgang.",
    "question": "Kan oppgaver med mental forestilling avdekke tegn på viljestyrt kognitiv aktivitet hos en pasient uten observerbar respons ved vanlig klinisk vurdering?",
    "method": "Funksjonell MR under instruksjoner om ulike mentale forestillingsoppgaver hos én pasient, med sammenligning mot mønstre hos friske forsøkspersoner.",
    "finding": "Oppgaverelaterte aktiveringsmønstre ga evidens som var forenlig med forståelse av instruksjoner og viljestyrt mental aktivitet i det aktuelle tilfellet.",
    "limits": "Ett kasus fastslår ikke hvor utbredt fenomenet er. Fravær av påvist oppgaverelatert aktivitet er heller ikke alene bevis på fravær av bevissthet. Klinisk diagnostikk krever kvalifisert helhetsvurdering.",
    "quiz": {
      "prompt": "Hva er en forsvarlig tolkning av et negativt resultat på en slik forestillingsoppgave?",
      "options": [
        "Det beviser at bevissthet mangler.",
        "Det kan ha flere forklaringer, blant annet oppgaveforståelse, funksjonsnivå eller måling; fravær av bevissthet er ikke etablert.",
        "Det viser at alle pasienter reagerer identisk."
      ],
      "correct": 1,
      "feedback": [
        "Testens sensitivitet er begrenset.",
        "Dette skiller et negativt måleresultat fra en konklusjon om bevissthet.",
        "Individuelle forskjeller er viktige."
      ]
    }
  },
  {
    "id": "simons1999",
    "authors": "Daniel J. Simons og Christopher F. Chabris",
    "year": 1999,
    "title": "Gorillas in our midst: Sustained inattentional blindness for dynamic events",
    "field": "Persepsjonspsykologi",
    "journal": "Perception, 28(9), 1059–1074",
    "doi": "10.1068/p281059",
    "source": "https://pubmed.ncbi.nlm.nih.gov/10694957/",
    "verification": "Bibliografisk post og originalartikkelens sammendrag kontrollert i PubMed.",
    "question": "Når kan en uventet hendelse i en dynamisk scene forbli ubemerket under en oppmerksomhetskrevende oppgave?",
    "method": "Deltakere fulgte bestemte visuelle hendelser i en dynamisk scene mens en uventet hendelse ble introdusert. Oppgaven og egenskapene ved den uventede hendelsen ble variert.",
    "finding": "Oppdagelse av den uventede hendelsen hang sammen med oppgavevanskelighet og hvor lik hendelsen var det deltakerne fulgte med på.",
    "limits": "Ikke-rapportering fastslår ikke alle detaljer om ubevisst informasjonsbearbeiding. Resultatene avhenger av stimuli, instruksjoner og målemetode.",
    "quiz": {
      "prompt": "Hva viser oppmerksomhetsblindhet i denne typen oppgave?",
      "options": [
        "At synet alltid er feilfritt.",
        "At alle uventede hendelser nødvendigvis oppdages.",
        "At en synlig, uventet hendelse kan forbli ubemerket når oppmerksomheten er rettet mot noe annet."
      ],
      "correct": 2,
      "feedback": [
        "Synlig informasjon kan overses.",
        "Studien viser nettopp at oppdagelse varierer.",
        "Dette er en avgrenset tolkning av fenomenet."
      ]
    }
  },
  {
    "id": "mcgurk1976",
    "authors": "Harry McGurk og John MacDonald",
    "year": 1976,
    "title": "Hearing lips and seeing voices",
    "field": "Språkpsykologi",
    "journal": "Nature, 264(5588), 746–748",
    "doi": "10.1038/264746a0",
    "source": "https://www.nature.com/articles/264746a0",
    "verification": "Bibliografi kontrollert mot Nature og PubMed (PMID 1012311); artikkelens sammendrag i bibliografisk database kontrollert.",
    "question": "Kan visuell informasjon om munnbevegelser endre hvilken talelyd en lytter oppfatter?",
    "method": "Audiovisuelle taleopptak der lyd og synlige munnbevegelser kan uttrykke ulike stavelser.",
    "finding": "I visse inkongruente betingelser rapporterte lyttere en talelyd som avvek fra det auditive signalet, et eksempel på multisensorisk integrasjon i talepersepsjon.",
    "limits": "Illusjonens styrke kan variere med person, stimulus, språk og forsøksoppsett. Den demonstrerer ikke at synet alltid overstyrer hørselen.",
    "quiz": {
      "prompt": "Hva støtter McGurk-effekten i bestemte audiovisuelle betingelser?",
      "options": [
        "Visuell taleinformasjon kan påvirke oppfattet talelyd.",
        "Alle talelyder bestemmes utelukkende av syn.",
        "Lyttere oppfatter alltid den fysiske lydstimulusen uendret."
      ],
      "correct": 0,
      "feedback": [
        "Resultatet støtter multisensorisk talepersepsjon.",
        "Hørsel er også sentral.",
        "Effekten viser at oppfatning kan avvike fra lydsignal."
      ]
    }
  },
  {
    "id": "draganski2004",
    "authors": "Bogdan Draganski mfl.",
    "year": 2004,
    "title": "Changes in grey matter induced by training",
    "field": "Nevroplastisitet",
    "journal": "Nature, 427, 311–312",
    "doi": "10.1038/427311a",
    "source": "https://www.nature.com/articles/427311a",
    "verification": "Bibliografi og originalpublikasjonens tilgjengelige sammendrag kontrollert mot Nature og PubMed (PMID 14737157).",
    "question": "Er tilegnelse av en ny visuomotorisk ferdighet forbundet med målbare strukturelle endringer i hjernen?",
    "method": "Strukturelle MR-målinger over tid i forbindelse med trening i sjonglering og en sammenligningsbetingelse.",
    "finding": "Forskerne rapporterte forbigående, regionsspesifikke endringer i MR-baserte mål på grå substans i områder knyttet til kompleks visuell bevegelse.",
    "limits": "MR-baserte mål identifiserer ikke direkte de cellulære prosessene bak endringene. Resultatet gir ikke grunnlag for å påstå generell intelligensøkning eller varig vekst i hele hjernen.",
    "quiz": {
      "prompt": "Hva kan en endring i et MR-basert mål på grå substans ikke alene fastslå?",
      "options": [
        "At et bildemål har endret seg.",
        "Hvilken bestemt cellulær mekanisme som forårsaket endringen.",
        "At treningen kan undersøkes med hjernemålinger."
      ],
      "correct": 1,
      "feedback": [
        "Dette er det målte fenomenet.",
        "Bildemålet kan reflektere flere biologiske prosesser.",
        "Designet undersøker nettopp trening og bildemål."
      ]
    }
  },
  {
    "id": "smith1977",
    "authors": "Mary L. Smith og Gene V. Glass",
    "year": 1977,
    "title": "Meta-analysis of psychotherapy outcome studies",
    "field": "Psykoterapiforskning",
    "journal": "American Psychologist, 32(9), 752–760",
    "doi": "10.1037/0003-066X.32.9.752",
    "source": "https://pubmed.ncbi.nlm.nih.gov/921048/",
    "verification": "Bibliografisk post i PubMed; DOI normalisert fra eldre dobbelskråstrekformat. Sammendragsnivå.",
    "question": "Hva viser en kvantitativ syntese av undersøkelser av psykoterapi?",
    "method": "Metaanalyse av kontrollerte studier av psykoterapi og rådgivning med standardisering av utfallsmål.",
    "finding": "Syntesen rapporterte samlet bedre utfall for terapigrupper enn kontrollgrupper og illustrerte nytten av metaanalyse for behandlingsforskning.",
    "limits": "Historiske behandlinger, kontrollbetingelser, studievariasjon og metodisk kvalitet begrenser direkte overføring til dagens praksis. Et samlet estimat er ikke en individuell behandlingsprognose.",
    "quiz": {
      "prompt": "Hvorfor er det viktig å undersøke kontrollbetingelsene i en metaanalyse av terapi?",
      "options": [
        "Fordi sammenligningsgrunnlaget påvirker tolkningen av effektstørrelsen.",
        "Fordi alle kontrollgrupper er identiske.",
        "Fordi kontrollgrupper erstatter utfallsmåling."
      ],
      "correct": 0,
      "feedback": [
        "Effekten er relativ til sammenligningsbetingelsen.",
        "Kontrollbetingelser kan variere betydelig.",
        "Utfall må fortsatt måles."
      ]
    }
  },
  {
    "id": "cohen1991",
    "authors": "Sheldon Cohen, David A. J. Tyrrell og Andrew P. Smith",
    "year": 1991,
    "title": "Psychological Stress and Susceptibility to the Common Cold",
    "field": "Helsepsykologi",
    "journal": "New England Journal of Medicine, 325(9), 606–612",
    "doi": "10.1056/NEJM199108293250903",
    "source": "https://www.nejm.org/doi/full/10.1056/nejm199108293250903/",
    "verification": "Tidsskriftets bibliografi og sammendrag kontrollert.",
    "question": "Er psykologisk stress forbundet med mottakelighet for forkjølelse etter kontrollert viruseksponering?",
    "method": "Prospektiv undersøkelse med stressmåling før standardisert eksponering for luftveisvirus eller saltvann, og etterfølgende registrering av infeksjon og symptomer.",
    "finding": "Høyere stressnivå var forbundet med større mottakelighet for forkjølelse i forsøket.",
    "limits": "Stress ble målt, ikke tilfeldig tildelt. Designet reduserer variasjon i eksponering, men eliminerer ikke alle alternative forklaringer på stressrelaterte forskjeller.",
    "quiz": {
      "prompt": "Hvorfor etablerer kontrollert viruseksponering ikke alene en kausal effekt av stress?",
      "options": [
        "Fordi infeksjon ikke kan registreres.",
        "Fordi stressnivået ikke ble randomisert.",
        "Fordi alle deltakerne hadde samme stressnivå."
      ],
      "correct": 1,
      "feedback": [
        "Infeksjon kan undersøkes empirisk.",
        "Randomisering av eksponering er ikke randomisering av stress.",
        "Stressnivåene varierte."
      ]
    }
  },
  {
    "id": "kroenke2001",
    "authors": "Kurt Kroenke, Robert L. Spitzer og Janet B. W. Williams",
    "year": 2001,
    "title": "The PHQ-9: Validity of a Brief Depression Severity Measure",
    "field": "Klinisk psykologi",
    "journal": "Journal of General Internal Medicine, 16(9), 606–613",
    "doi": "10.1046/j.1525-1497.2001.016009606.x",
    "source": "https://pmc.ncbi.nlm.nih.gov/articles/PMC1495268/",
    "verification": "Originalpublikasjonens sammendrag og bibliografi kontrollert i PubMed Central.",
    "question": "Kan et kort selvrapporteringsinstrument gi pålitelig og valid informasjon om depressive symptomers alvorlighetsgrad?",
    "method": "Valideringsundersøkelse med spørreskjemadata fra kliniske pasientutvalg, funksjonsmål og sammenligning med diagnostiske intervjuer i et delutvalg.",
    "finding": "PHQ-9 viste støtte for reliabilitet og validitet som mål på depressive symptomer.",
    "limits": "En symptomskår alene erstatter ikke klinisk vurdering. Måleegenskaper og terskler kan variere med utvalg og kontekst. Biblioteket gir ikke selvdiagnostikk.",
    "quiz": {
      "prompt": "Hva skiller et validert symptommål fra en fullstendig klinisk vurdering?",
      "options": [
        "De er alltid identiske.",
        "En spørreskjemaskår gir sikker diagnose hos alle.",
        "Symptomskåren er én informasjonskilde og må fortolkes i klinisk sammenheng."
      ],
      "correct": 2,
      "feedback": [
        "Klinisk vurdering omfatter bredere informasjon.",
        "Målefeil og alternative forklaringer forekommer.",
        "Validitet betyr ikke feilfri individuell klassifikasjon."
      ]
    }
  },
  {
    "id": "kessler2005",
    "authors": "Ronald C. Kessler, Patricia Berglund, Olga Demler, Robert Jin, Kathleen R. Merikangas og Ellen E. Walters",
    "year": 2005,
    "title": "Lifetime Prevalence and Age-of-Onset Distributions of DSM-IV Disorders in the National Comorbidity Survey Replication",
    "field": "Psykiatrisk epidemiologi",
    "journal": "Archives of General Psychiatry, 62(6), 593–602",
    "doi": "10.1001/archpsyc.62.6.593",
    "source": "https://jamanetwork.com/journals/jamapsychiatry/fullarticle/208678",
    "verification": "Originalpublikasjonens bibliografi og sammendragsopplysninger kontrollert hos JAMA; riktig DOI skilt fra erratum og lederartikkel.",
    "question": "Hvordan fordeler livstidsprevalens og debutalder for utvalgte DSM-IV-lidelser seg i en amerikansk befolkningsundersøkelse?",
    "method": "Representativ amerikansk intervjuundersøkelse med standardiserte diagnostiske intervjuer og retrospektive opplysninger om debutalder.",
    "finding": "Studien viste at mange av de undersøkte lidelsene hadde relativt tidlig debut, med betydelig variasjon mellom lidelseskategorier.",
    "limits": "Retrospektiv debutalder kan påvirkes av hukommelsesfeil. Estimatene gjelder historisk amerikansk kontekst og DSM-IV, ikke automatisk dagens norske befolkning eller andre diagnosesystemer.",
    "quiz": {
      "prompt": "Hvorfor bør amerikanske livstidsprevalenstall fra 2005 ikke brukes direkte som dagens norske tall?",
      "options": [
        "Befolkning, tidsperiode, målemetode og diagnostiske kriterier kan være forskjellige.",
        "Prevalens måler alltid samme andel i alle land.",
        "Et stort utvalg fjerner enhver kontekstforskjell."
      ],
      "correct": 0,
      "feedback": [
        "Generaliserbarhet må vurderes eksplisitt.",
        "Forekomst kan variere mellom kontekster.",
        "Utvalgsstørrelse løser ikke overførbarhet alene."
      ]
    }
  },
  {
    "id": "cuijpers2023",
    "authors": "Pim Cuijpers, Clara Miguel, Mathias Harrer, Clara Y. Plessen, Marketa Ciharova, David D. Ebert og Eirini Karyotaki",
    "year": 2023,
    "title": "Cognitive behavior therapy vs. control conditions, other psychotherapies, pharmacotherapies and combined treatment for depression: a comprehensive meta-analysis including 409 trials with 52,702 patients",
    "field": "Psykoterapiforskning",
    "journal": "World Psychiatry, 22(1), 105–115",
    "doi": "10.1002/wps.21069",
    "source": "https://onlinelibrary.wiley.com/doi/10.1002/wps.21069",
    "verification": "Tidsskriftets bibliografi og PubMed-sammendrag (36640411) kontrollert.",
    "question": "Hvordan sammenlignes kognitiv atferdsterapi for depresjon med kontrollbetingelser og andre behandlingsformer?",
    "method": "Omfattende metaanalyse av 409 randomiserte studier med 52 702 deltakere og flere sammenligningsbetingelser.",
    "finding": "Syntesen fant støtte for kognitiv atferdsterapi sammenlignet med kontrollbetingelser. Sammenligninger med andre aktive behandlinger må fortolkes separat.",
    "limits": "Heterogenitet, risiko for skjevhet, sammenligningsbetingelser og oppfølgingstid påvirker tolkningen. Gjennomsnittlige gruppeeffekter er ikke individuelle behandlingsanbefalinger.",
    "quiz": {
      "prompt": "Hvorfor må sammenligning med kontrollbetingelser skilles fra sammenligning med annen aktiv behandling?",
      "options": [
        "De gir alltid identisk effektstørrelse.",
        "De besvarer forskjellige forskningsspørsmål om relativ effekt.",
        "Aktive behandlinger kan ikke undersøkes i randomiserte studier."
      ],
      "correct": 1,
      "feedback": [
        "Effektstørrelsen avhenger av sammenligningen.",
        "Riktig: referansebetingelsen definerer kontrasten.",
        "Aktive behandlinger kan sammenlignes eksperimentelt."
      ]
    }
  },
  {
    "id": "karasek1979",
    "authors": "Robert A. Karasek Jr.",
    "year": 1979,
    "title": "Job Demands, Job Decision Latitude, and Mental Strain: Implications for Job Redesign",
    "field": "Arbeidspsykologi",
    "journal": "Administrative Science Quarterly, 24(2), 285–308",
    "doi": "10.2307/2392498",
    "source": "https://eric.ed.gov/?id=EJ201358",
    "verification": "ERIC-sammendrag og EBSCO-bibliografisk DOI-post kontrollert; fulltekst ikke gjennomgått.",
    "question": "Hvordan henger arbeidskrav og mulighet for å påvirke egne arbeidsbeslutninger sammen med psykisk belastning?",
    "method": "Analyse av nasjonale spørreundersøkelsesdata fra Sverige og USA; sammenstilling av arbeidskrav, beslutningsrom og belastningsmål.",
    "finding": "Kombinasjonen av krevende arbeid og begrenset beslutningsrom var forbundet med høyere psykisk belastning og jobbmisnøye.",
    "limits": "Observasjonsdata kan ikke alene etablere effekten av å endre en arbeidsplass. Måling, yrke, seleksjon og historisk kontekst må vurderes.",
    "quiz": {
      "prompt": "Hva kan man ikke slutte direkte fra sammenhengen mellom beslutningsrom og belastning?",
      "options": [
        "At en konkret omorganisering nødvendigvis vil redusere belastning med en bestemt størrelse.",
        "At arbeidsforhold kan undersøkes empirisk.",
        "At jobbkrav og beslutningsrom kan behandles som ulike begreper."
      ],
      "correct": 0,
      "feedback": [
        "Intervensjonseffekten krever ytterligere design og evidens.",
        "Arbeidsforhold kan måles.",
        "Begrepene har ulike roller i modellen."
      ]
    }
  },
  {
    "id": "edmondson1999",
    "authors": "Amy C. Edmondson",
    "year": 1999,
    "title": "Psychological Safety and Learning Behavior in Work Teams",
    "field": "Organisasjonspsykologi",
    "journal": "Administrative Science Quarterly, 44(2), 350–383",
    "doi": "10.2307/2666999",
    "source": "https://dash.harvard.edu/entities/publication/13a7b031-0fdd-45ec-a7e0-2b80e2bc679f",
    "verification": "Harvard-repositoriets sammendrag og tidsskriftets DOI-post kontrollert.",
    "question": "Hvordan henger teamets psykologiske trygghet sammen med læringsatferd?",
    "method": "Feltundersøkelse av 51 arbeidslag i én industribedrift med mål på teamforhold, læringsatferd og prestasjon.",
    "finding": "Psykologisk trygghet var forbundet med læringsatferd, også når tro på teamets effektivitet ble tatt med i analysen.",
    "limits": "Feltstudien gir kontekstavhengig evidens. Trygghet for mellommenneskelig risikotaking betyr ikke fravær av faglige krav eller konflikt; kausalitet krever ytterligere støtte.",
    "quiz": {
      "prompt": "Hva er en relevant indikator på psykologisk trygghet i et team?",
      "options": [
        "At alle alltid er enige.",
        "At medlemmer opplever at de kan stille spørsmål og erkjenne feil uten urimelig sosial risiko.",
        "At prestasjonskravene er fjernet."
      ],
      "correct": 1,
      "feedback": [
        "Enighet er ikke definisjonen av trygghet.",
        "Dette uttrykker mellommenneskelig risikotaking.",
        "Trygghet og faglige krav kan sameksistere."
      ]
    }
  },
  {
    "id": "latane1979",
    "authors": "Bibb Latané, Kipling Williams og Stephen Harkins",
    "year": 1979,
    "title": "Many hands make light the work: The causes and consequences of social loafing",
    "field": "Gruppepsykologi",
    "journal": "Journal of Personality and Social Psychology, 37(6), 822–832",
    "doi": "10.1037/0022-3514.37.6.822",
    "source": "https://openurl.ebsco.com/contentitem/pdh%3A1980-30335-001",
    "verification": "Bibliografisk post og tilgjengelig sammendragsinformasjon kontrollert; fulltekst ikke gjennomgått.",
    "question": "Hvordan påvirker kollektiv oppgaveløsning den enkeltes innsats?",
    "method": "To eksperimenter med totalt 84 studenter i klappe- og ropeoppgaver, med betingelser som gjorde det mulig å undersøke individuell innsats i grupper.",
    "finding": "Den individuelle innsatsen kunne avta ved kollektiv oppgaveløsning sammenlignet med individuell utførelse.",
    "limits": "Enkle laboratorieoppgaver kan ikke representere alle former for samarbeid. Koordineringstap og motivasjonstap må skilles, og oppgavens mening og individuelle ansvar kan ha betydning.",
    "quiz": {
      "prompt": "Hva skiller sosial loffing fra koordineringstap?",
      "options": [
        "Begge betyr nødvendigvis at gruppemedlemmene er late.",
        "Koordineringstap er et mål på personlighet.",
        "Sosial loffing gjelder redusert individuell innsats, mens koordineringstap kan oppstå selv ved uendret innsats."
      ],
      "correct": 2,
      "feedback": [
        "Gruppen kan ha flere årsaker til prestasjonstap.",
        "Det gjelder samordning av bidrag.",
        "Skillet gjør mekanismene empirisk prøvbare."
      ]
    }
  },
  {
    "id": "tajfel1971",
    "authors": "Henri Tajfel, Michael G. Billig, Robert P. Bundy og Claude Flament",
    "year": 1971,
    "title": "Social categorization and intergroup behaviour",
    "field": "Sosial identitet",
    "journal": "European Journal of Social Psychology, 1(2), 149–178",
    "doi": "10.1002/ejsp.2420010202",
    "source": "https://onlinelibrary.wiley.com/doi/10.1002/ejsp.2420010202",
    "verification": "Tidsskriftets bibliografi og sammendrag kontrollert.",
    "question": "Kan enkel gruppekategorisering påvirke fordeling av belønninger uten etablert fiendtlighet?",
    "method": "Eksperimenter der deltakerne ble kategorisert i grupper og fordelte belønninger mellom medlemmer av egen og annen gruppe.",
    "finding": "Forsøkene viste favorisering av egen gruppe selv ved relativt trivielle gruppeinndelinger.",
    "limits": "Fordelingsoppgaven må ikke likestilles med alle former for diskriminering eller sosial identitet. Gruppefavorisering betyr ikke nødvendigvis aktiv fiendtlighet.",
    "quiz": {
      "prompt": "Hva viser en favorisering av egen gruppe i minimalgruppeforsøket?",
      "options": [
        "At enkel kategorisering under bestemte betingelser kan påvirke ressursfordeling.",
        "At alle mennesker alltid diskriminerer andre grupper.",
        "At fiendtlighet er en nødvendig forutsetning for enhver gruppefavorisering."
      ],
      "correct": 0,
      "feedback": [
        "Dette er en avgrenset slutning fra designet.",
        "Universell generalisering følger ikke.",
        "Forsøket undersøker nettopp kategorisering uten etablert fiendtlighet."
      ]
    }
  },
  {
    "id": "markus1991",
    "authors": "Hazel Rose Markus og Shinobu Kitayama",
    "year": 1991,
    "title": "Culture and the self: Implications for cognition, emotion, and motivation",
    "field": "Kulturpsykologi",
    "journal": "Psychological Review, 98(2), 224–253",
    "doi": "10.1037/0033-295X.98.2.224",
    "source": "https://eric.ed.gov/?id=EJ495676",
    "verification": "ERIC-bibliografi og EBSCO DOI-post med sammendragsbeskrivelse kontrollert.",
    "question": "Hvordan kan kulturelt formede selvforståelser bidra til variasjon i kognisjon, emosjoner og motivasjon?",
    "method": "Teoretisk oversiktsartikkel som utvikler uavhengige og gjensidig avhengige selvforståelser og drøfter relevant empirisk litteratur.",
    "finding": "Artikkelen foreslår at ulike selvforståelser har betydning for psykologiske prosesser, og utfordrer antakelser om kulturuniverselle mønstre.",
    "limits": "Teoretisk syntese, ikke ett enkelt kontrollert eksperiment. Innenkulturell variasjon, måleekvivalens og kontekst må undersøkes; nasjonalitet er ikke en sikker indikator på en persons selvforståelse.",
    "quiz": {
      "prompt": "Hvordan bør skillet mellom uavhengig og gjensidig avhengig selvforståelse brukes empirisk?",
      "options": [
        "Som en fast klassifikasjon av alle personer etter nasjonalitet.",
        "Som teoretiske dimensjoner som må undersøkes med relevante mål og kontekst.",
        "Som bevis på at alle psykologiske prosesser er forskjellige på tvers av kulturer."
      ],
      "correct": 1,
      "feedback": [
        "Det ville ignorere individuell og innenkulturell variasjon.",
        "Begrepene kan gi prøvbare hypoteser uten stereotype antakelser.",
        "Artikkelen etablerer ikke universell forskjell."
      ]
    }
  },
  {
    "id": "greene2001",
    "authors": "Joshua D. Greene, R. Brian Sommerville, Leigh E. Nystrom, John M. Darley og Jonathan D. Cohen",
    "year": 2001,
    "title": "An fMRI investigation of emotional engagement in moral judgment",
    "field": "Moralpsykologi",
    "journal": "Science, 293(5537), 2105–2108",
    "doi": "10.1126/science.1062872",
    "source": "https://pubmed.ncbi.nlm.nih.gov/11557895/",
    "verification": "PubMed-sammendrag og institusjonell bibliografisk post; ikke fulltekstgjennomgått.",
    "question": "Hvordan varierer emosjonelt engasjement og hjerneaktivitet mellom ulike typer moralske dilemmaer?",
    "method": "To fMRI-studier med hypotetiske moralske dilemmaer som varierer blant annet graden av personlig involvering.",
    "finding": "Ulike typer dilemmaer var forbundet med forskjellige aktiveringsmønstre og responsmønstre, forenlig med at emosjonelle prosesser kan ha betydning for moralske vurderinger.",
    "limits": "fMRI måler indirekte nevral aktivitet; aktiveringsforskjeller etablerer ikke alene årsaksmekanismer eller hvilke moralske valg som er riktige. Dilemmaenes konstruksjon og generaliserbarhet må vurderes.",
    "quiz": {
      "prompt": "Hva kan forskjeller i fMRI-aktivitet under moralske dilemmaer ikke alene avgjøre?",
      "options": [
        "Hvilken moralsk vurdering som normativt er riktig.",
        "Om registrerte aktiveringsmønstre varierer mellom betingelser.",
        "Om deltakerne har fått ulike dilemmaer."
      ],
      "correct": 0,
      "feedback": [
        "Deskriptiv hjerneforskning avgjør ikke normative spørsmål.",
        "Dette kan undersøkes i designet.",
        "Dilemmavariasjon inngår i forsøket."
      ]
    }
  },
  {
    "id": "singer2004",
    "authors": "Tania Singer, Ben Seymour, John O'Doherty, Holger Kaube, Raymond J. Dolan og Chris D. Frith",
    "year": 2004,
    "title": "Empathy for pain involves the affective but not sensory components of pain",
    "field": "Empatiforskning",
    "journal": "Science, 303(5661), 1157–1162",
    "doi": "10.1126/science.1093535",
    "source": "https://pubmed.ncbi.nlm.nih.gov/14976305/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke deler av hjernens smerterelaterte respons overlapper når man selv opplever smerte og når en nær person har smerte?",
    "method": "fMRI-sammenligning av egen smertestimulering og signaler om at en nærstående mottok tilsvarende stimulering.",
    "finding": "Overlapp ble funnet i blant annet fremre insula og fremre cingulate cortex, mens flere områder knyttet til sensorisk smertebearbeiding var mer spesifikke for egen smerte.",
    "limits": "Nevral overlapping betyr ikke identisk subjektiv opplevelse. Én oppgave med nærstående personer dekker ikke alle former for empati, og aktiveringsmønstre alene identifiserer ikke en kausal mekanisme.",
    "quiz": {
      "prompt": "Hva er den mest avgrensede tolkningen av overlappende hjerneaktivitet?",
      "options": [
        "At man alltid føler nøyaktig samme smerte som en annen.",
        "At enkelte prosesser kan være felles ved egen og andres smerte i denne oppgaven.",
        "At alle empatiske handlinger krever identiske aktiveringsmønstre."
      ],
      "correct": 1,
      "feedback": [
        "Identisk subjektiv opplevelse følger ikke.",
        "Dette samsvarer med det avgrensede funnet.",
        "Empati er bredere enn denne oppgaven."
      ]
    }
  },
  {
    "id": "batson1981",
    "authors": "C. Daniel Batson, Bruce D. Duncan, Paula Ackerman, Terese Buckley og Kimberly Birch",
    "year": 1981,
    "title": "Is empathic emotion a source of altruistic motivation?",
    "field": "Altruismeforskning",
    "journal": "Journal of Personality and Social Psychology, 40(2), 290–302",
    "doi": "10.1037/0022-3514.40.2.290",
    "source": "https://doi.org/10.1037/0022-3514.40.2.290",
    "verification": "PsycINFO-bibliografi og sammendrag via EBSCO kontrollert; ikke fulltekstgjennomgått.",
    "question": "Kan empatisk bekymring motivere hjelp også når man enkelt kan unngå å være vitne til andres ubehag?",
    "method": "To eksperimenter varierte empatisk engasjement og hvor enkelt det var å forlate situasjonen uten å hjelpe.",
    "finding": "Ved høy empati ble hjelp gitt også når det var lett å forlate situasjonen, et mønster som støttet empati-altruisme-hypotesen.",
    "limits": "Hjelpeatferd er et indirekte mål på motivasjon. Alternative egoistiske forklaringer og generalisering utover forsøksutvalget må vurderes; et eksperiment avgjør ikke alle spørsmål om altruisme.",
    "quiz": {
      "prompt": "Hvorfor var muligheten til å forlate situasjonen viktig i forsøket?",
      "options": [
        "Den gjorde alle hjelpevalg identiske.",
        "Den målte deltakernes moralske verdi.",
        "Den ga en måte å skille prediksjoner om hjelp motivert av egen lettelse fra hjelp rettet mot andres velferd."
      ],
      "correct": 2,
      "feedback": [
        "Betingelsene var ment å gi ulike prediksjoner.",
        "Studien gir ikke grunnlag for moralsk rangering av personer.",
        "Dette er den sentrale metodiske kontrasten."
      ]
    }
  },
  {
    "id": "guth1982",
    "authors": "Werner Güth, Rolf Schmittberger og Bernd Schwarze",
    "year": 1982,
    "title": "An experimental analysis of ultimatum bargaining",
    "field": "Rettferdighetspsykologi",
    "journal": "Journal of Economic Behavior & Organization, 3(4), 367–388",
    "doi": "10.1016/0167-2681(82)90011-7",
    "source": "https://ideas.repec.org/a/eee/jeborg/v3y1982i4p367-388.html",
    "verification": "RePEc-bibliografi, DOI-post og tilgjengelig artikkelbeskrivelse kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan oppfører mennesker seg i en forhandlingssituasjon der den ene kan avvise en foreslått fordeling?",
    "method": "Laboratorieeksperimenter med ultimatumforhandling: én foreslår en fordeling, den andre aksepterer eller avviser; avvisning gir ingen utbetaling.",
    "finding": "Atferd i forsøket avvek fra en enkel modell der deltakerne bare maksimerer egen umiddelbar pengebelønning.",
    "limits": "Avvik kan skyldes flere mekanismer, inkludert rettferdighetsnormer, forventninger og strategisk atferd. Spillet må ikke likestilles med alle virkelige fordelingssituasjoner.",
    "quiz": {
      "prompt": "Hva kan avvisning av et positivt, skjevt tilbud vise i ultimatumspillet?",
      "options": [
        "At valget ikke nødvendigvis maksimerer egen umiddelbar pengebelønning.",
        "At rettferdighet er den eneste mulige motivasjonen.",
        "At alle mennesker avviser samme tilbud."
      ],
      "correct": 0,
      "feedback": [
        "Avvisning kan koste respondenten penger.",
        "Flere motiver kan forklare avvisning.",
        "Atferd varierer mellom personer og situasjoner."
      ]
    }
  },
  {
    "id": "jost2003",
    "authors": "John T. Jost, Jack Glaser, Arie W. Kruglanski og Frank J. Sulloway",
    "year": 2003,
    "title": "Political conservatism as motivated social cognition",
    "field": "Politisk psykologi",
    "journal": "Psychological Bulletin, 129(3), 339–375",
    "doi": "10.1037/0033-2909.129.3.339",
    "source": "https://pubmed.ncbi.nlm.nih.gov/12784934/",
    "verification": "PubMed-bibliografi og sammendrag samt Stanford-repositorium kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan henger psykologiske disposisjoner og motivasjon for å håndtere usikkerhet og trussel sammen med politisk konservatisme i den undersøkte litteraturen?",
    "method": "Teoretisk syntese og metaanalyse av 88 utvalg fra 12 land, totalt 22 818 observasjoner.",
    "finding": "Flere mål knyttet til blant annet åpenhet, behov for orden og toleranse for usikkerhet viste statistiske sammenhenger med konservatisme i det undersøkte materialet.",
    "limits": "Sammenhengene etablerer ikke årsaksretning, individuell klassifikasjon eller moralsk verdi. Ideologibegreper, kontekster og mål varierer; nyere forskning og alternative modeller, også om motivasjon på tvers av ideologier, må vurderes separat.",
    "quiz": {
      "prompt": "Hvordan bør en gruppekorrelasjon mellom psykologiske trekk og politiske holdninger tolkes?",
      "options": [
        "Som en sikker personlighetstest for alle med samme politiske syn.",
        "Som et statistisk mønster i det undersøkte materialet, med usikkerhet og individuelle forskjeller.",
        "Som bevis på at ett politisk standpunkt er moralsk bedre."
      ],
      "correct": 1,
      "feedback": [
        "Gruppekorrelasjoner avgjør ikke enkeltpersoners trekk.",
        "Dette respekterer evidensens nivå og kontekst.",
        "Deskriptive funn avgjør ikke normative spørsmål."
      ]
    }
  },
  {
    "id": "vos2015",
    "authors": "Joël Vos, Meghan Craig og Mick Cooper",
    "year": 2015,
    "title": "Existential therapies: A meta-analysis of their effects on psychological outcomes",
    "field": "Eksistensiell psykologi",
    "journal": "Journal of Consulting and Clinical Psychology, 83(1), 115–128",
    "doi": "10.1037/a0037167",
    "source": "https://pubmed.ncbi.nlm.nih.gov/25045907/",
    "verification": "PubMed-bibliografi og tilgjengelige sammendragsopplysninger; ikke fulltekstgjennomgått.",
    "question": "Hvilken empirisk støtte finnes for ulike eksistensielt orienterte terapiformer?",
    "method": "Metaanalyse av psykologiske intervensjoner som tar utgangspunkt i eksistensielle temaer hos voksne; ulike terapiformer og utfall vurderes separat.",
    "finding": "Syntesen rapporterte forskjeller i resultater mellom terapiformene; meningsorienterte intervensjoner viste lovende resultater på enkelte utfall.",
    "limits": "Intervensjoner og kontrollbetingelser varierer. Samlede effekter kan ikke overføres til enhver eksistensiell terapi eller enkeltperson. Studiekvalitet og oppfølgingstid må vurderes.",
    "quiz": {
      "prompt": "Hvorfor er det viktig å skille mellom ulike eksistensielle terapiformer i en metaanalyse?",
      "options": [
        "Fordi deres innhold, mål og effektgrunnlag kan være forskjellige.",
        "Fordi alle eksistensielle terapier har identiske effekter.",
        "Fordi en filosofisk teori i seg selv er et randomisert forsøk."
      ],
      "correct": 0,
      "feedback": [
        "Separate estimater kan gi mer presis evidens.",
        "Lik effekt kan ikke forutsettes.",
        "Empiriske intervensjonsstudier er noe annet enn filosofisk argumentasjon."
      ]
    }
  },
  {
    "id": "seligman2005",
    "authors": "Martin E. P. Seligman, Tracy A. Steen, Nansook Park og Christopher Peterson",
    "year": 2005,
    "title": "Positive psychology progress: Empirical validation of interventions",
    "field": "Positiv psykologi",
    "journal": "American Psychologist, 60(5), 410–421",
    "doi": "10.1037/0003-066X.60.5.410",
    "source": "https://pubmed.ncbi.nlm.nih.gov/16045394/",
    "verification": "PubMed-bibliografi og originalartikkelens sammendrag kontrollert; replikeringsoversikt i FORRT viser blandede resultater.",
    "question": "Kan korte psykologiske øvelser forbedre selvrapportert velvære?",
    "method": "Randomisert nettstudie med fem aktive øvelser og én kontrolløvelse, med måling av lykke og depressive symptomer over tid; artikkelen drøfter også fagfeltets utvikling.",
    "finding": "Forfatterne rapporterte mer vedvarende forbedring på de undersøkte velværemålene for enkelte øvelser.",
    "limits": "Selvrekruttert nettutvalg, selvrapport, frafall og variasjon i etterlevelse kan påvirke tolkningen. Senere replikasjoner gir blandede resultater. Studien erstatter ikke klinisk behandling.",
    "quiz": {
      "prompt": "Hva er en viktig begrensning ved en randomisert nettstudie med selvrekrutterte deltakere?",
      "options": [
        "Randomisering garanterer representativitet i hele befolkningen.",
        "Randomisering styrker intern sammenligning, men utvalget kan begrense generaliserbarhet.",
        "Selvrapport kan aldri brukes i psykologi."
      ],
      "correct": 1,
      "feedback": [
        "Randomisering av betingelse er ikke tilfeldig befolkningsutvalg.",
        "Intern validitet og generaliserbarhet må vurderes separat.",
        "Selvrapport kan være informativt med passende validering."
      ]
    }
  },
  {
    "id": "diener1985",
    "authors": "Ed Diener, Robert A. Emmons, Randy J. Larsen og Sharon Griffin",
    "year": 1985,
    "title": "The Satisfaction With Life Scale",
    "field": "Livstilfredshetsforskning",
    "journal": "Journal of Personality Assessment, 49(1), 71–75",
    "doi": "10.1207/s15327752jpa4901_13",
    "source": "https://pubmed.ncbi.nlm.nih.gov/16367493/",
    "verification": "PubMed og tidsskriftets bibliografi samt sammendrag kontrollert.",
    "question": "Hvordan kan en generell, kognitiv vurdering av egen livstilfredshet måles?",
    "method": "Utvikling og psykometrisk validering av en kort skala for global livstilfredshet, med reliabilitetsundersøkelser og sammenligning med beslektede mål.",
    "finding": "Skalaen viste god intern konsistens og stabilitet i de undersøkte utvalgene og meningsfulle sammenhenger med andre velværemål.",
    "limits": "Global livstilfredshet er ikke identisk med positiv affekt, ensomhet eller psykisk helse. Kulturell måleekvivalens og kontekst må vurderes ved nye anvendelser.",
    "quiz": {
      "prompt": "Hvilket konstrukt er SWLS primært utviklet for å måle?",
      "options": [
        "Hyppigheten av alle positive følelser.",
        "Fravær av psykiske lidelser.",
        "En overordnet vurdering av tilfredshet med eget liv."
      ],
      "correct": 2,
      "feedback": [
        "Affekt er en beslektet, men separat dimensjon.",
        "Skalaen er ikke et diagnostisk instrument.",
        "Dette er skalaens spesifiserte konstrukt."
      ]
    }
  },
  {
    "id": "steger2006",
    "authors": "Michael F. Steger, Patricia Frazier, Shigehiro Oishi og Matthew Kaler",
    "year": 2006,
    "title": "The Meaning in Life Questionnaire: Assessing the presence of and search for meaning in life",
    "field": "Meningsforskning",
    "journal": "Journal of Counseling Psychology, 53(1), 80–93",
    "doi": "10.1037/0022-0167.53.1.80",
    "source": "https://ppc.sas.upenn.edu/node/213",
    "verification": "APA-bibliografisk DOI-post, universitetsregister og tilgjengelige sammendragsopplysninger kontrollert.",
    "question": "Kan opplevelsen av mening og aktiv søken etter mening måles som forskjellige dimensjoner?",
    "method": "Tre valideringsstudier av et spørreskjema med ti ledd, med analyse av faktorstruktur, reliabilitet og sammenhenger med andre mål.",
    "finding": "Resultatene støttet to målbare dimensjoner: opplevd mening og søken etter mening, med tilfredsstillende psykometriske egenskaper i undersøkte utvalg.",
    "limits": "Selvrapportert mening er ikke en objektiv vurdering av et livs verdi. Faktorstruktur og sammenhenger må undersøkes i nye språk og populasjoner; søken er ikke nødvendigvis tegn på mistrivsel.",
    "quiz": {
      "prompt": "Hvorfor skille mellom opplevd mening og søken etter mening?",
      "options": [
        "De kan variere uavhengig av hverandre og ha ulike sammenhenger med andre mål.",
        "De er nødvendigvis motpoler på én skala.",
        "Søken etter mening er i seg selv en diagnose."
      ],
      "correct": 0,
      "feedback": [
        "To dimensjoner kan gi mer presis beskrivelse.",
        "Høy verdi på én dimensjon tvinger ikke fram lav verdi på den andre.",
        "Skalaen etablerer ikke diagnoser."
      ]
    }
  },
  {
    "id": "bonanno2004",
    "authors": "George A. Bonanno",
    "year": 2004,
    "title": "Loss, trauma, and human resilience: Have we underestimated the human capacity to thrive after extremely aversive events?",
    "field": "Resiliensforskning",
    "journal": "American Psychologist, 59(1), 20–28",
    "doi": "10.1037/0003-066X.59.1.20",
    "source": "https://pubmed.ncbi.nlm.nih.gov/14736317/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; oversiktsartikkel, ikke ny enkeltstudie.",
    "question": "Er vedvarende relativt god fungering etter tap eller potensielt traumatiske hendelser mer vanlig enn tidligere kliniske beskrivelser antydet?",
    "method": "Teoretisk og empirisk oversiktsartikkel om variasjon i tilpasning etter belastende hendelser og begrensninger ved å generalisere fra kliniske utvalg.",
    "finding": "Artikkelen argumenterer for at mange opprettholder relativt stabil fungering etter belastende hendelser, og skiller resiliens fra gradvis bedring etter større funksjonsfall.",
    "limits": "Resiliens avhenger av definisjon, målinger og observasjonstidspunkt. Ulike forløp er mulige, og gruppebeskrivelser kan ikke brukes til å forutsi en enkeltpersons sorg eller behov for hjelp.",
    "quiz": {
      "prompt": "Hvorfor kan studier av behandlingssøkende personer undervurdere forekomsten av resiliens i befolkningen?",
      "options": [
        "Fordi personer som søker behandling aldri opplever bedring.",
        "Fordi utvalget kan være selektert mot personer med større belastning eller hjelpebehov.",
        "Fordi tap aldri påvirker fungering."
      ],
      "correct": 1,
      "feedback": [
        "Mange behandlingsforløp kan innebære bedring.",
        "Seleksjon kan begrense representativiteten.",
        "Belastning kan påvirke personer på ulike måter."
      ]
    }
  },
  {
    "id": "amabile1982",
    "authors": "Teresa M. Amabile",
    "year": 1982,
    "title": "Social psychology of creativity: A consensual assessment technique",
    "field": "Kreativitetspsykologi",
    "journal": "Journal of Personality and Social Psychology, 43(5), 997–1013",
    "doi": "10.1037/0022-3514.43.5.997",
    "source": "https://doi.org/10.1037/0022-3514.43.5.997",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan kan kreativiteten i et produkt vurderes systematisk uten én uttømmende objektiv definisjon?",
    "method": "Åtte metodestudier med elever og studenter innen kunstneriske og språklige oppgaver. Uavhengige vurderinger av kreative produkter danner grunnlag for en konsensusbasert målemetode.",
    "finding": "Studiene ga støtte til at relevante bedømmere kan oppnå tilfredsstillende samsvar ved vurdering av kreativitet i bestemte oppgaver.",
    "limits": "Samsvar mellom bedømmere er ikke i seg selv bevis på universell validitet. Bedømmerkompetanse, oppgavens domene og kulturelle normer kan påvirke vurderingene.",
    "quiz": {
      "prompt": "Hva er en sentral forutsetning for konsensusbasert vurdering av kreative produkter?",
      "options": [
        "Uavhengige bedømmere med relevant domenekompetanse.",
        "At alle produkter har samme form.",
        "At én bedømmer kjenner forsøksbetingelsene og bestemmer fasiten."
      ],
      "correct": 0,
      "feedback": [
        "Dette gir grunnlag for meningsfull vurdering av bedømmersamsvar.",
        "Variasjon i produktene er relevant for målingen.",
        "Én vurderer alene gir ikke konsensus, og kjennskap til betingelser kan gi skjevhet."
      ]
    }
  },
  {
    "id": "deary2007",
    "authors": "Ian J. Deary, Steve Strand, Pauline Smith og Cres Fernandes",
    "year": 2007,
    "title": "Intelligence and educational achievement",
    "field": "Intelligensforskning",
    "journal": "Intelligence, 35(1), 13–21",
    "doi": "10.1016/j.intell.2006.02.001",
    "source": "https://www.research.ed.ac.uk/en/publications/intelligence-and-educational-achievement/",
    "verification": "Tidsskriftets sammendrag og University of Edinburghs bibliografi kontrollert.",
    "question": "Hvordan henger kognitive evnemål ved 11 års alder sammen med senere skoleprestasjoner?",
    "method": "Prospektiv femårig longitudinell undersøkelse av over 70 000 engelske skolebarn, med evnetester ved 11 år og nasjonale eksamensresultater ved 16 år.",
    "finding": "De latente målene for generell kognitiv evne og skoleprestasjon hadde en korrelasjon på 0,81. Sammenhengene varierte mellom skolefag.",
    "limits": "Korrelasjonen mellom latente variabler er ikke en individuell prognose eller en årsakseffekt. Undervisning, ressurser, motivasjon og andre forhold kan også bidra til prestasjoner.",
    "quiz": {
      "prompt": "Hvordan bør korrelasjonen på 0,81 i denne undersøkelsen tolkes?",
      "options": [
        "Som bevis på at skoleprestasjon er uforanderlig.",
        "Som en sterk statistisk sammenheng mellom de spesifiserte latente målene i utvalget.",
        "Som at 81 prosent av elevene får samme karakter."
      ],
      "correct": 1,
      "feedback": [
        "Studien etablerer ikke uforanderlighet.",
        "Korrekt: sammenheng må skilles fra kausalitet og individuell prediksjon.",
        "En korrelasjon er ikke en prosentandel elever."
      ]
    }
  },
  {
    "id": "gick1980",
    "authors": "Mary L. Gick og Keith J. Holyoak",
    "year": 1980,
    "title": "Analogical problem solving",
    "field": "Problemløsningspsykologi",
    "journal": "Cognitive Psychology, 12(3), 306–355",
    "doi": "10.1016/0010-0285(80)90013-4",
    "source": "https://www.sciencedirect.com/science/article/abs/pii/0010028580900134",
    "verification": "Originalartikkelens tidsskriftpost og sammendrag kontrollert.",
    "question": "Hvordan kan en løsning fra ett problemområde overføres til et strukturelt lignende problem i et annet område?",
    "method": "Fem eksperimenter undersøkte overføring fra en fortelling med en løsningsstruktur til en medisinsk problemoppgave, med variasjon i blant annet hint og analogiens likhet.",
    "finding": "Deltakere kunne bruke den tidligere løsningens struktur i et nytt problem, særlig når de fikk et hint om analogien. Overføring var følsom for strukturelle forskjeller.",
    "limits": "Oppgavene er avgrensede og konstruerte. Suksess med hint er ikke det samme som spontan overføring i hverdagen, og resultatet alene identifiserer ikke alle kognitive mekanismer.",
    "quiz": {
      "prompt": "Hvorfor er forskjellen mellom spontan og hintstøttet analogisk overføring viktig?",
      "options": [
        "Fordi et hint gjør alle problemene identiske.",
        "Fordi analogier bare handler om overflatelikhet.",
        "Fordi tilgang til relevant kunnskap ikke nødvendigvis betyr at man spontant gjenkjenner når den kan brukes."
      ],
      "correct": 2,
      "feedback": [
        "Et hint endrer tilgang til en mulig løsning, ikke problemets identitet.",
        "Underliggende struktur kan være viktigere enn overflate.",
        "Dette skiller tilgjengelig kunnskap fra spontan anvendelse."
      ]
    }
  },
  {
    "id": "koriat1997",
    "authors": "Asher Koriat",
    "year": 1997,
    "title": "Monitoring one's own knowledge during study: A cue-utilization approach to judgments of learning",
    "field": "Metakognisjon",
    "journal": "Journal of Experimental Psychology: General, 126(4), 349–370",
    "doi": "10.1037/0096-3445.126.4.349",
    "source": "https://doi.org/10.1037/0096-3445.126.4.349",
    "verification": "Bibliografisk post og tilgjengelig sammendragsbeskrivelse kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke signaler bruker mennesker når de anslår hvor godt de har lært noe?",
    "method": "Teoretisk signalbasert rammeverk og eksperimentelle læringsoppgaver som undersøker forholdet mellom læringsvurderinger, oppgavebetingelser og senere hukommelse.",
    "finding": "Rammeverket skiller mellom signaler fra selve materialet, læringsbetingelsene og den subjektive erfaringen med å lære. Slike signaler kan være ulikt informative om senere hukommelse.",
    "limits": "En subjektiv læringsvurdering er ikke et direkte mål på kunnskap. Resultatene må tolkes i lys av oppgavetype og tidsintervall; de gir ikke en generell personlighetsklassifikasjon.",
    "quiz": {
      "prompt": "Hvorfor kan lett bearbeiding under lesing gi en misvisende læringsvurdering?",
      "options": [
        "Bearbeidingsletthet kan oppleves som kunnskap uten å forutsi senere selvstendig gjenkalling godt nok.",
        "Lett bearbeiding betyr alltid null læring.",
        "Metakognisjon er identisk med hukommelseskapasitet."
      ],
      "correct": 0,
      "feedback": [
        "Signalets prediktive validitet må undersøkes.",
        "Lett bearbeiding kan også være informativt.",
        "Vurdering av kunnskap og faktisk prestasjon er ulike konstrukt."
      ]
    }
  },
  {
    "id": "macnamara2014",
    "authors": "Brooke N. Macnamara, David Z. Hambrick og Frederick L. Oswald",
    "year": 2014,
    "title": "Deliberate practice and performance in music, games, sports, education, and professions: A meta-analysis",
    "field": "Ekspertiseutvikling",
    "journal": "Psychological Science, 25(8), 1608–1618",
    "doi": "10.1177/0956797614535810",
    "source": "https://pubmed.ncbi.nlm.nih.gov/24986855/",
    "verification": "PubMed-sammendrag og tidsskriftets DOI-post kontrollert.",
    "question": "Hvor stor del av prestasjonsvariasjonen er statistisk forbundet med målrettet øving på tvers av prestasjonsområder?",
    "method": "Metaanalyse av studier av målrettet øving og prestasjon innen spill, musikk, idrett, utdanning og profesjoner.",
    "finding": "Den forklarte variansen varierte mellom områdene: 26 prosent i spill, 21 prosent i musikk, 18 prosent i idrett, 4 prosent i utdanning og under 1 prosent i profesjoner.",
    "limits": "Forklart varians er ikke andelen av en enkeltpersons ferdighet som skyldes øving. Operasjonalisering av målrettet øving, målefeil, seleksjon og variasjon mellom studier er viktige; definisjonen og syntesen har vært faglig omdiskutert.",
    "quiz": {
      "prompt": "Hva betyr 21 prosent forklart varians for musikk i metaanalysen?",
      "options": [
        "At en bestemt musiker har fått nøyaktig 21 prosent av ferdigheten sin gjennom øving.",
        "At øvingsmålet statistisk forklarte denne andelen av prestasjonsvariasjonen i den undersøkte syntesen.",
        "At øving ikke kan påvirke musikalske ferdigheter."
      ],
      "correct": 1,
      "feedback": [
        "Varians mellom personer kan ikke deles opp i en enkeltpersons årsaker.",
        "Dette er en avgrenset statistisk fortolkning.",
        "En statistisk sammenheng utelukker ikke en kausal effekt."
      ]
    }
  },
  {
    "id": "buss1989",
    "authors": "David M. Buss",
    "year": 1989,
    "title": "Sex differences in human mate preferences: Evolutionary hypotheses tested in 37 cultures",
    "field": "Evolusjonspsykologi",
    "journal": "Behavioral and Brain Sciences, 12(1), 1–14",
    "doi": "10.1017/S0140525X00023992",
    "source": "https://doi.org/10.1017/S0140525X00023992",
    "verification": "Cambridge University Press, bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke prediksjoner om partnerpreferanser fra evolusjonære teorier samsvarer med rapporterte preferanser på tvers av samfunn?",
    "method": "Sammenligning av spørreskjemadata fra 37 utvalg i 33 land med til sammen 10 047 deltakere; demografiske data om ekteskapsalder ga en separat kontroll i 27 land.",
    "finding": "Studien rapporterte gjennomsnittlige forskjeller mellom kjønn i vektleggingen av blant annet ressurspotensial og egenskaper knyttet til reproduktiv kapasitet.",
    "limits": "Selvrapporterte preferanser er ikke identiske med faktiske partnervalg. Tverrkulturelle forskjeller og likheter alene identifiserer ikke evolusjonær årsak, og sosiale roller, økonomiske vilkår og måleforskjeller kan bidra. Gruppegjennomsnitt beskriver ikke nødvendigvis enkeltpersoner.",
    "quiz": {
      "prompt": "Hva kan tverrkulturelt gjentatte forskjeller i rapporterte partnerpreferanser ikke alene etablere?",
      "options": [
        "At forskjellene nødvendigvis skyldes en bestemt evolusjonær mekanisme.",
        "At forskerne kan sammenligne gruppegjennomsnitt.",
        "At preferanser kan undersøkes med spørreskjema."
      ],
      "correct": 0,
      "feedback": [
        "Alternative forklaringer krever egne diskriminerende undersøkelser.",
        "Dette er mulig med relevante måleforutsetninger.",
        "Spørreskjema er én mulig metode."
      ]
    }
  },
  {
    "id": "polderman2015",
    "authors": "Tinca J. C. Polderman, Beben Benyamin, Christiaan A. de Leeuw, Patrick F. Sullivan, Arjen van Bochoven, Peter M. Visscher og Danielle Posthuma",
    "year": 2015,
    "title": "Meta-analysis of the heritability of human traits based on fifty years of twin studies",
    "field": "Atferdsgenetikk",
    "journal": "Nature Genetics, 47(7), 702–709",
    "doi": "10.1038/ng.3285",
    "source": "https://pubmed.ncbi.nlm.nih.gov/25985137/",
    "verification": "PubMed-sammendrag og Nature Genetics-bibliografi kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvor mye varierer arvelighetsestimater mellom menneskelige egenskaper i publiserte tvillingstudier?",
    "method": "Metaanalyse av tvillingkorrelasjoner og varianskomponenter for 17 804 egenskaper fra 2 748 publikasjoner; omfatter både psykologiske og andre menneskelige egenskaper.",
    "finding": "Gjennomsnittlig rapportert arvelighet på tvers av alle inkluderte egenskaper var 49 prosent, med betydelig variasjon mellom funksjonsområder.",
    "limits": "Arvelighet angir en andel av variansen i en bestemt populasjon og kontekst, ikke en andel av enkeltpersonens egenskap. Estimatene avhenger av modellantakelser, miljøvariasjon, måling og utvalg. Høy arvelighet betyr ikke uforanderlighet.",
    "quiz": {
      "prompt": "Hva er en korrekt fortolkning av et arvelighetsestimat?",
      "options": [
        "At en bestemt persons egenskap kan deles i en genetisk og en ikke-genetisk prosentandel.",
        "At estimatet beskriver genetisk relatert variasjon mellom personer under spesifiserte populasjons- og modellbetingelser.",
        "At miljøtiltak ikke kan påvirke egenskapen."
      ],
      "correct": 1,
      "feedback": [
        "Varians mellom personer kan ikke deles opp på denne måten hos individet.",
        "Arvelighet er en populasjonsstatistikk med modellforutsetninger.",
        "Arvelighet utelukker ikke miljøpåvirkning eller endring."
      ]
    }
  },
  {
    "id": "kagan1988",
    "authors": "Jerome Kagan, J. Steven Reznick og Nancy Snidman",
    "year": 1988,
    "title": "Biological bases of childhood shyness",
    "field": "Temperamentsforskning",
    "journal": "Science, 240(4849), 167–171",
    "doi": "10.1126/science.3353713",
    "source": "https://pubmed.ncbi.nlm.nih.gov/3353713/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvor stabile er tidlige forskjeller i atferdshemming overfor ukjente situasjoner, og hvilke fysiologiske kjennetegn følger dem?",
    "method": "To longitudinelle studier fulgte barn som ved to års alder viste særlig sterk tilbakeholdenhet eller spontanitet i ukjente situasjoner, med atferds- og fysiologiske mål.",
    "finding": "Ved sju års alder hadde et flertall i de to yttergruppene fortsatt atferdsmønstre som samsvarte med deres tidlige gruppetilhørighet. Fysiologiske gruppeforskjeller ga grunnlag for biologiske hypoteser.",
    "limits": "Utvalg av yttergrupper begrenser generalisering. Stabilitet på gruppenivå betyr ikke at barnets utvikling er forutbestemt. Fysiologiske sammenhenger alene identifiserer ikke arvelighet eller årsak.",
    "quiz": {
      "prompt": "Hvorfor betyr kontinuitet i atferdsmønstre ikke at temperament er uforanderlig?",
      "options": [
        "Fordi longitudinelle studier aldri kan måle stabilitet.",
        "Fordi fysiologiske mål alltid er irrelevante.",
        "Fordi gruppemønstre kan være relativt stabile samtidig som enkeltbarn utvikler seg forskjellig."
      ],
      "correct": 2,
      "feedback": [
        "Longitudinelle undersøkelser kan nettopp belyse stabilitet.",
        "Fysiologiske mål kan bidra til hypoteser.",
        "Relativ stabilitet og individuell endring er forenlige."
      ]
    }
  },
  {
    "id": "brosnan2003",
    "authors": "Sarah F. Brosnan og Frans B. M. de Waal",
    "year": 2003,
    "title": "Monkeys reject unequal pay",
    "field": "Komparativ psykologi",
    "journal": "Nature, 425(6955), 297–299",
    "doi": "10.1038/nature01963",
    "source": "https://www.nature.com/articles/nature01963",
    "verification": "Nature og PubMed-sammendrag kontrollert, samt kritisk oppfølgingsstudie https://pmc.ncbi.nlm.nih.gov/articles/PMC1560285/.",
    "question": "Endres kapusinapers villighet til å akseptere belønning når de observerer at en annen ape mottar en mer attraktiv belønning?",
    "method": "Kontrollerte bytteoppgaver med forskjellige matbelønninger og variasjon i hva en annen ape mottok og måtte gjøre for belønningen.",
    "finding": "Apene avviste oftere den mindre attraktive belønningen under enkelte betingelser der en annen ape mottok en bedre belønning.",
    "limits": "Avvisning beviser ikke en menneskelignende rettferdighetsnorm. Senere studier har utfordret ulikhetsfortolkningen og foreslått frustrasjon eller forventning om foretrukket mat som alternative forklaringer.",
    "quiz": {
      "prompt": "Hvilken kontroll kan bidra til å skille sosial ulikhetsreaksjon fra frustrasjon over manglende matbelønning?",
      "options": [
        "En betingelse der den bedre belønningen er synlig uten at en annen ape mottar den.",
        "En betingelse der alle målinger fjernes.",
        "En sammenligning der både sosial situasjon og belønning endres uten separat kontroll."
      ],
      "correct": 0,
      "feedback": [
        "Dette kan bidra til å undersøke om synlig foretrukket mat alene påvirker reaksjonen.",
        "Uten måling kan hypotesene ikke sammenlignes.",
        "Sammenblanding av faktorene gjør tolkningen vanskeligere."
      ]
    }
  },
  {
    "id": "salthouse2009",
    "authors": "Timothy A. Salthouse",
    "year": 2009,
    "title": "When does age-related cognitive decline begin?",
    "field": "Aldringspsykologi",
    "journal": "Neurobiology of Aging, 30(4), 507–514",
    "doi": "10.1016/j.neurobiolaging.2008.09.023",
    "source": "https://pubmed.ncbi.nlm.nih.gov/19231028/",
    "verification": "PubMed og ScienceDirect, bibliografi og sammendrag kontrollert; DOI skilt fra kommentarer til artikkelen.",
    "question": "Hvorfor kan tverrsnitts- og longitudinelle undersøkelser gi forskjellige bilder av kognitive aldersendringer?",
    "method": "Sammenligning av tverrsnittsdata, longitudinelle data og estimater av effekten av tidligere testerfaring.",
    "finding": "Forfatteren argumenterte for at øvingseffekter ved gjentatt testing kan skjule nedgang i noen kognitive funksjoner, og at enkelte aldersrelaterte endringer kan begynne tidlig i voksenlivet.",
    "limits": "Aldersforskjeller mellom grupper er ikke det samme som endring innen individet. Kohortforskjeller, seleksjon, måleinstrumenter og retesteffekter må vurderes. Konklusjonen gjelder bestemte kognitive mål og er ikke en generell diagnose eller et presist individuelt tidspunkt.",
    "quiz": {
      "prompt": "Hvordan kan gjentatt testing påvirke en longitudinell undersøkelse av kognitiv aldring?",
      "options": [
        "Den fjerner nødvendigvis all målefeil.",
        "Øvingseffekter kan delvis maskere en reell aldersrelatert prestasjonsnedgang.",
        "Den gjør alder til en tilfeldig tildelt variabel."
      ],
      "correct": 1,
      "feedback": [
        "Gjentatt testing kan selv påvirke prestasjonen.",
        "Derfor er det relevant å estimere retesteffekter.",
        "Alder kan ikke randomiseres i dette designet."
      ]
    }
  },
  {
    "id": "rasch2013",
    "authors": "Björn Rasch og Jan Born",
    "year": 2013,
    "title": "About sleep's role in memory",
    "field": "Søvnpsykologi",
    "journal": "Physiological Reviews, 93(2), 681–766",
    "doi": "10.1152/physrev.00032.2012",
    "source": "https://pubmed.ncbi.nlm.nih.gov/23589831/",
    "verification": "PubMed-bibliografi og tidsskriftets oversikt kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilken rolle spiller søvn i stabilisering og omorganisering av minner?",
    "method": "Omfattende forskningsoversikt over studier av søvn, hukommelse, søvnstadier og nevrale prosesser hos mennesker og dyr.",
    "finding": "Forfatterne sammenfatter evidens for søvnens bidrag til minnekonsolidering, blant annet hypoteser om reaktivering av minner under langsombølgesøvn.",
    "limits": "Oversikten er ikke ett enkelt eksperiment. Resultater varierer med hukommelsestype, søvnmanipulasjon og oppgavemål. Den etablerer ikke at alle minner forbedres av alle søvnstadier.",
    "quiz": {
      "prompt": "Hva skiller minnekonsolidering fra innkoding?",
      "options": [
        "Konsolidering omfatter prosesser som stabiliserer eller omorganiserer allerede innkodede minner.",
        "Konsolidering er alltid den første eksponeringen for nytt materiale.",
        "Konsolidering og søvnlengde er identiske mål."
      ],
      "correct": 0,
      "feedback": [
        "Dette beskriver skillet mellom prosessene.",
        "Første tilegnelse hører til innkoding.",
        "Søvn kan påvirke konsolidering, men er ikke samme konstrukt."
      ]
    }
  },
  {
    "id": "siclari2017",
    "authors": "Francesca Siclari, Benjamin Baird, Lampros Perogamvros, Giulio Bernardi, Joshua J. LaRocque, Brady Riedner, Melanie Boly, Bradley R. Postle og Giulio Tononi",
    "year": 2017,
    "title": "The neural correlates of dreaming",
    "field": "Drømmeforskning",
    "journal": "Nature Neuroscience, 20(6), 872–878",
    "doi": "10.1038/nn.4545",
    "source": "https://pubmed.ncbi.nlm.nih.gov/28394322/",
    "verification": "PubMed-bibliografi, sammendrag og Nature-artikkelbeskrivelse kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke elektrofysiologiske mønstre er forbundet med rapportert drømmeopplevelse?",
    "method": "Høytetthets-EEG kombinert med oppvåkninger og rapporter om drømmeopplevelse under både REM- og NREM-søvn.",
    "finding": "Rapporterte drømmer i begge søvnstadier var forbundet med redusert lavfrekvent aktivitet i bakre kortikale områder. Mønstre i dette området bidro også til å predikere drømmerapporter under NREM-søvn.",
    "limits": "EEG-korrelater og etterfølgende rapporter er ikke direkte tilgang til hele den subjektive opplevelsen. Assosiasjon etablerer ikke alene nødvendighet eller tilstrekkelighet som årsaksmekanisme.",
    "quiz": {
      "prompt": "Hva viser sammenhengen mellom EEG-mønstre og drømmerapporter?",
      "options": [
        "At drømmer bare forekommer i REM-søvn.",
        "At bestemte nevrale mønstre kan være forbundet med rapportert drømmeopplevelse også i NREM-søvn.",
        "At EEG uten videre gir en fullstendig avlesning av alle drømmer."
      ],
      "correct": 1,
      "feedback": [
        "Studien undersøkte drømmer i begge søvnstadier.",
        "Dette er en avgrenset fortolkning av resultatene.",
        "En prediktiv sammenheng er ikke fullstendig avlesning av subjektivt innhold."
      ]
    }
  },
  {
    "id": "czeisler1999",
    "authors": "Charles A. Czeisler mfl.",
    "year": 1999,
    "title": "Stability, precision, and near-24-hour period of the human circadian pacemaker",
    "field": "Døgnrytmeforskning",
    "journal": "Science, 284(5423), 2177–2181",
    "doi": "10.1126/science.284.5423.2177",
    "source": "https://pubmed.ncbi.nlm.nih.gov/10381883/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hva er den indre døgnrytmens periode når lysforhold kontrolleres for å redusere påvirkning utenfra?",
    "method": "Målinger av melatonin, kroppstemperatur og kortisol hos friske yngre og eldre personer under nøye kontrollerte lysforhold.",
    "finding": "Den estimerte indre perioden var i gjennomsnitt 24,18 timer i begge aldersgrupper i undersøkelsen.",
    "limits": "Gjennomsnittet er ikke identisk med alle enkeltpersoners døgnrytme. Søvntider i hverdagen påvirkes også av lys, atferd og sosiale forhold. Måleprotokollen og utvalget avgrenser resultatet.",
    "quiz": {
      "prompt": "Hvorfor er kontrollerte lysforhold viktige ved estimering av den indre døgnrytmen?",
      "options": [
        "Fordi lys aldri påvirker biologiske rytmer.",
        "Fordi alle mennesker har nøyaktig samme søvnbehov.",
        "Fordi lys kan påvirke rytmen og dermed forstyrre estimering av dens indre periode."
      ],
      "correct": 2,
      "feedback": [
        "Lys er en viktig tidsgiver.",
        "Søvnbehov og døgnrytmeperiode er forskjellige egenskaper.",
        "Kontroll av ytre påvirkning støtter estimeringen av den indre perioden."
      ]
    }
  },
  {
    "id": "kirschbaum1993",
    "authors": "Clemens Kirschbaum, Karl-Martin Pirke og Dirk H. Hellhammer",
    "year": 1993,
    "title": "The 'Trier Social Stress Test'--a tool for investigating psychobiological stress responses in a laboratory setting",
    "field": "Stressforskning",
    "journal": "Neuropsychobiology, 28(1–2), 76–81",
    "doi": "10.1159/000119004",
    "source": "https://pubmed.ncbi.nlm.nih.gov/8255414/",
    "verification": "PubMed-bibliografi og originalpublikasjonens sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Kan en standardisert sosialt evaluerende laboratoriesituasjon fremkalle målbare akutte stressresponser?",
    "method": "Metodeartikkel med resultater fra seks undersøkelser av en standardisert prestasjonssituasjon og fysiologiske mål, blant annet hormoner og hjertefrekvens.",
    "finding": "Protokollen var forbundet med økt hjertefrekvens og hormonrespons. I de rapporterte undersøkelsene økte spyttkortisol typisk til to–fire ganger utgangsnivået.",
    "limits": "Akutt laboratoriestress er ikke det samme som langvarig belastning eller klinisk lidelse. Responsen varierer med personer, tidspunkt og kontekst. Faktiske stressforsøk krever forskningsetiske rammer; dette er kun teoriundervisning.",
    "quiz": {
      "prompt": "Hvorfor må tidspunktet for kortisolmåling standardiseres i stressforskning?",
      "options": [
        "Kortisol varierer over døgnet og har en tidsavhengig respons på belastning.",
        "Kortisol er alltid konstant uten laboratoriestress.",
        "En enkelt kortisolmåling fastslår en persons psykiske helse."
      ],
      "correct": 0,
      "feedback": [
        "Tidspunkt og tidsforløp er viktige for fortolkningen.",
        "Kortisol har naturlig tidsvariasjon.",
        "En biomarkør alene gir ikke grunnlag for en slik vurdering."
      ]
    }
  },
  {
    "id": "kreibig2010",
    "authors": "Sylvia D. Kreibig",
    "year": 2010,
    "title": "Autonomic nervous system activity in emotion: A review",
    "field": "Psykofysiologi",
    "journal": "Biological Psychology, 84(3), 394–421",
    "doi": "10.1016/j.biopsycho.2010.03.010",
    "source": "https://pubmed.ncbi.nlm.nih.gov/20371374/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "I hvilken grad kan forskjellige emosjoner være forbundet med forskjellige mønstre i det autonome nervesystemet?",
    "method": "Forskningsoversikt over 134 publikasjoner med eksperimentelle undersøkelser av emosjoner og perifer fysiologisk respons hos friske personer.",
    "finding": "Oversikten fant støtte for differensierte autonome responsmønstre når undergrupper av emosjoner og valg av fysiologiske mål ble tatt i betraktning.",
    "limits": "Fysiologiske mønstre varierer med oppgave, kontekst, måling og individ. En enkelt puls- eller hudledningsmåling kan ikke entydig identifisere en bestemt emosjon.",
    "quiz": {
      "prompt": "Hva er en metodisk forsvarlig tolkning av økt hjertefrekvens?",
      "options": [
        "At den alltid identifiserer frykt.",
        "At den kan inngå i et fysiologisk responsmønster, men må fortolkes sammen med kontekst og andre mål.",
        "At den beviser at en person skjuler en bestemt følelse."
      ],
      "correct": 1,
      "feedback": [
        "Hjertefrekvens kan endres av mange årsaker.",
        "Dette tar hensyn til målingens begrensede spesifisitet.",
        "En slik individuell slutning er ikke dokumentert av pulsmålet alene."
      ]
    }
  },
  {
    "id": "dunlosky2013",
    "authors": "John Dunlosky, Katherine A. Rawson, Elizabeth J. Marsh, Mitchell J. Nathan og Daniel T. Willingham",
    "year": 2013,
    "title": "Improving Students' Learning With Effective Learning Techniques: Promising Directions From Cognitive and Educational Psychology",
    "field": "Læringspsykologi",
    "journal": "Psychological Science in the Public Interest, 14(1), 4–58",
    "doi": "10.1177/1529100612453266",
    "source": "https://pubmed.ncbi.nlm.nih.gov/26173288/",
    "verification": "PubMed-bibliografi og tidsskriftets artikkelbeskrivelse kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke studieteknikker har støtte på tvers av læringsbetingelser og elevgrupper?",
    "method": "Forskningsoversikt som vurderer ti læringsteknikker etter evidens og generaliserbarhet på tvers av oppgaver, læringsbetingelser og utfall.",
    "finding": "Øvingsprøver og fordelt øving fikk høy vurdering av anvendelighet; flere andre teknikker hadde mer avgrenset eller usikkert evidensgrunnlag.",
    "limits": "En høy vurdering av anvendelighet betyr ikke at teknikken er best for alle mål. Tidspunkt, forkunnskaper, kvalitet på oppgavene og kontekst har betydning.",
    "quiz": {
      "prompt": "Hvorfor vurderes en læringsteknikks generaliserbarhet, ikke bare resultatet i ett eksperiment?",
      "options": [
        "Fordi læringsmål, oppgaver og elever kan variere.",
        "Fordi ett eksperiment alltid er ugyldig.",
        "Fordi alle læringsteknikker har samme effekt."
      ],
      "correct": 0,
      "feedback": [
        "Effekt og anvendelighet avhenger av kontekst.",
        "Et enkelt eksperiment kan gi avgrenset evidens.",
        "Teknikkene har ulike evidensgrunnlag."
      ]
    }
  },
  {
    "id": "black1998",
    "authors": "Paul Black og Dylan Wiliam",
    "year": 1998,
    "title": "Assessment and Classroom Learning",
    "field": "Pedagogisk psykologi",
    "journal": "Assessment in Education: Principles, Policy & Practice, 5(1), 7–74",
    "doi": "10.1080/0969595980050102",
    "source": "https://doi.org/10.1080/0969595980050102",
    "verification": "Tidsskriftets bibliografiske post og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan kan vurdering i klasserommet bidra til videre læring?",
    "method": "Litteraturgjennomgang av formativ vurdering, elevens selvvurdering, lærerens tilbakemeldingsstrategier og undervisningspraksis.",
    "finding": "Oversikten fant støtte for at vurderingsinformasjon brukt til å tilpasse undervisning og læring kan fremme læringsutbytte.",
    "limits": "Intervensjonene er heterogene. Formativ vurdering kan ikke reduseres til hyppig testing, og effekten avhenger av hvordan informasjon faktisk brukes.",
    "quiz": {
      "prompt": "Hva gjør en vurdering formativ i denne sammenhengen?",
      "options": [
        "At den alltid gir en tallkarakter.",
        "At informasjon fra vurderingen brukes til å forbedre videre undervisning eller læring.",
        "At den bare gis på slutten av semesteret."
      ],
      "correct": 1,
      "feedback": [
        "Karakteren alene er ikke det avgjørende.",
        "Dette er den sentrale funksjonen.",
        "Tidspunktet alene definerer ikke funksjonen."
      ]
    }
  },
  {
    "id": "ehri2001",
    "authors": "Linnea C. Ehri, Simone R. Nunes, Steven A. Stahl og Dale M. Willows",
    "year": 2001,
    "title": "Systematic Phonics Instruction Helps Students Learn to Read: Evidence from the National Reading Panel’s Meta-Analysis",
    "field": "Leseutvikling",
    "journal": "Review of Educational Research, 71(3), 393–447",
    "doi": "10.3102/00346543071003393",
    "source": "https://journals.sagepub.com/doi/abs/10.3102/00346543071003393",
    "verification": "Tidsskriftets sammendrag, ERIC EJ648242 og National Reading Panel kontrollert.",
    "question": "Hvordan påvirker systematisk undervisning i bokstav–lyd-forbindelser tidlig leseutvikling?",
    "method": "Metaanalyse av 66 sammenligninger mellom tiltak og kontroll fra 38 eksperimenter, med systematisk lydmetode sammenlignet med usystematisk eller ingen slik undervisning.",
    "finding": "Systematisk undervisning ga bedre resultater i flere leserelaterte ferdigheter enn kontrollbetingelsene; resultatene varierte med alder og utfall.",
    "limits": "Mye av evidensen gjelder engelskspråklig lesing. Avkoding er ikke identisk med leseforståelse; ordforråd, språkforståelse, tekstarbeid og språkets ortografi må også vurderes.",
    "quiz": {
      "prompt": "Hvorfor bør avkoding og leseforståelse vurderes separat?",
      "options": [
        "Fordi avkoding aldri er relevant for forståelse.",
        "Fordi metaanalysen viser at alle språk har identisk ortografi.",
        "Fordi de er beslektede, men forskjellige ferdigheter som kan påvirkes ulikt av undervisningen."
      ],
      "correct": 2,
      "feedback": [
        "Avkoding er relevant, men ikke tilstrekkelig.",
        "Språksystemer varierer.",
        "Separate mål gir mer presise slutninger."
      ]
    }
  },
  {
    "id": "ashcraft2001",
    "authors": "Mark H. Ashcraft og Elizabeth P. Kirk",
    "year": 2001,
    "title": "The relationships among working memory, math anxiety, and performance",
    "field": "Matematikkangst",
    "journal": "Journal of Experimental Psychology: General, 130(2), 224–237",
    "doi": "10.1037/0096-3445.130.2.224",
    "source": "https://pubmed.ncbi.nlm.nih.gov/11409101/",
    "verification": "PubMed-sammendrag og OpenAIRE-bibliografi kontrollert; eldre dobbelskråstrek-DOI normalisert.",
    "question": "Hvordan henger matematikkangst sammen med arbeidsminne og prestasjon under regneoppgaver?",
    "method": "Eksperimentelle oppgaver sammenlignet personer med ulik grad av matematikkangst, blant annet hoderegning under samtidig minnebelastning.",
    "finding": "Høy matematikkangst var forbundet med lavere arbeidsminnespenn i relevante oppgaver og flere feil og langsommere svar under samtidig belastning.",
    "limits": "Angstnivå ble ikke tilfeldig tildelt. Sammenhenger kan påvirkes av ferdigheter, tidligere erfaringer og andre faktorer. Resultatene innebærer ikke at en person med matematikkangst har varig lav arbeidsminnekapasitet.",
    "quiz": {
      "prompt": "Hva kan langsommere regning under samtidig minnebelastning bidra til å undersøke?",
      "options": [
        "Om matematikkangst henger sammen med situasjonsavhengig belastning av arbeidsminnet.",
        "Om alle personer med matematikkangst har en permanent kognitiv svikt.",
        "Om matematikkferdigheter er uforanderlige."
      ],
      "correct": 0,
      "feedback": [
        "Oppgaven belyser prestasjon under spesifikke betingelser.",
        "En slik individuell diagnose følger ikke.",
        "Ferdigheter kan utvikles."
      ]
    }
  },
  {
    "id": "zimmerman2002",
    "authors": "Barry J. Zimmerman",
    "year": 2002,
    "title": "Becoming a Self-Regulated Learner: An Overview",
    "field": "Selvregulert læring",
    "journal": "Theory Into Practice, 41(2), 64–70",
    "doi": "10.1207/s15430421tip4102_2",
    "source": "https://eric.ed.gov/?id=EJ656632",
    "verification": "ERIC-sammendrag og tidsskriftets DOI-post kontrollert; teoretisk oversikt, ikke en enkelt intervensjonsstudie.",
    "question": "Hvordan kan elever styre egen læring gjennom mål, strategier, overvåking og refleksjon?",
    "method": "Teoretisk forskningsoversikt over selvreguleringsprosesser og pedagogiske måter å støtte selvstendig læring.",
    "finding": "Modellen beskriver selvregulering som en dynamisk prosess med forberedelse, utførelse og refleksjon som kan informere neste læringssyklus.",
    "limits": "En oversiktsmodell etablerer ikke i seg selv en bestemt tiltakseffekt. Strategienes egnethet varierer med oppgaven, læringsmiljøet og elevens forutsetninger.",
    "quiz": {
      "prompt": "Hva skiller en syklisk selvreguleringsmodell fra en fast læringsplan?",
      "options": [
        "At mål ikke kan endres etter erfaring.",
        "At erfaringer og evaluering kan brukes til å justere neste læringsforsøk.",
        "At refleksjon erstatter all faglig øving."
      ],
      "correct": 1,
      "feedback": [
        "Selvregulering innebærer nettopp justering.",
        "Dette beskriver tilbakekoblingen i modellen.",
        "Refleksjon støtter, men erstatter ikke, øving."
      ]
    }
  },
  {
    "id": "wixted2017",
    "authors": "John T. Wixted og Gary L. Wells",
    "year": 2017,
    "title": "The Relationship Between Eyewitness Confidence and Identification Accuracy: A New Synthesis",
    "field": "Vitnepsykologi",
    "journal": "Psychological Science in the Public Interest, 18(1), 10–65",
    "doi": "10.1177/1529100616686966",
    "source": "https://pubmed.ncbi.nlm.nih.gov/28395650/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Når kan et vitnes uttrykte sikkerhet informere vurderingen av identifikasjonens treffsikkerhet?",
    "method": "Forskningssyntese av laboratorie- og feltstudier av personidentifikasjon.",
    "finding": "For voksne kan sikkerhet ved første identifikasjon være informativ når prosedyren er rettferdig og uten påvirkning.",
    "limits": "Senere sikkerhet, ledende tilbakemelding og skjeve identifikasjonsprosedyrer kan endre sammenhengen. Sikkerhet alene beviser ikke identitet.",
    "quiz": {
      "prompt": "Hvilken opplysning er særlig relevant når et vitnes sikkerhet skal tolkes?",
      "options": [
        "Sikkerheten ved første identifikasjon under en upåvirket prosedyre.",
        "Hvor sikkert vitnet uttrykker seg mange måneder senere, uansett prosedyre.",
        "Om vitnet har høy selvtillit generelt."
      ],
      "correct": 0,
      "feedback": [
        "Tidspunkt og prosedyrekvalitet har betydning.",
        "Senere sikkerhet kan være påvirket.",
        "Generell selvtillit er ikke et mål på identifikasjonens riktighet."
      ]
    }
  },
  {
    "id": "kassin2008",
    "authors": "Saul M. Kassin",
    "year": 2008,
    "title": "False Confessions: Causes, Consequences, and Implications for Reform",
    "field": "Rettspsykologi",
    "journal": "Current Directions in Psychological Science, 17(4), 249–253",
    "doi": "10.1111/j.1467-8721.2008.00584.x",
    "source": "https://journals.sagepub.com/doi/10.1111/j.1467-8721.2008.00584.x",
    "verification": "Tidsskriftets bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke psykologiske mekanismer kan bidra til falske tilståelser og feilaktig bevisvurdering?",
    "method": "Forskningsoversikt som skiller frivillige, ettergivende og internaliserte falske tilståelser.",
    "finding": "Feilaktige mistanker, avhørsbetingelser og individuell sårbarhet kan bidra til falske tilståelser; beslutningstakere kan overvurdere tilståelsesbevis.",
    "limits": "Oversikten gir ikke en generell prevalens for alle straffesaker og avgjør ikke om en bestemt tilståelse er falsk.",
    "quiz": {
      "prompt": "Hva følger av forskningen om falske tilståelser?",
      "options": [
        "Alle tilståelser under avhør er falske.",
        "En tilståelse må vurderes sammen med uavhengig bevis og omstendighetene rundt den.",
        "En tilståelse er alltid tilstrekkelig til å fastslå skyld."
      ],
      "correct": 1,
      "feedback": [
        "Forskningen viser mulighet for feil, ikke at alle tilståelser er feil.",
        "Uavhengig kontroll reduserer risikoen for feilslutninger.",
        "Tilståelser kan være uriktige."
      ]
    }
  },
  {
    "id": "meissner2014",
    "authors": "Christian A. Meissner, Allison D. Redlich, Stephen W. Michael, Jacqueline R. Evans, Catherine R. Camilletti, Sujeeta Bhatt og Susan Brandon",
    "year": 2014,
    "title": "Accusatorial and information-gathering interrogation methods and their effects on true and false confessions: a meta-analytic review",
    "field": "Avhørspsykologi",
    "journal": "Journal of Experimental Criminology, 10, 459–486",
    "doi": "10.1007/s11292-014-9207-6",
    "source": "https://link.springer.com/article/10.1007/s11292-014-9207-6",
    "verification": "Springer-sammendrag og bibliografi kontrollert; senere oversikt fra 2024 konsultert som kontekst, ikke fulltekstgjennomgått.",
    "question": "Hvordan påvirker ulike avhørstilnærminger sanne og falske tilståelser?",
    "method": "To metaanalyser: fem observasjonelle feltstudier og tolv laboratoriestudier der faktisk skyld eller uskyld var kjent.",
    "finding": "Informasjonsinnhentende metoder reduserte falske tilståelser i eksperimentene, samtidig som muligheten for sanne tilståelser ble bevart eller økt.",
    "limits": "Få uavhengige utvalg og forskjeller mellom laboratorier og reelle saker begrenser generalisering; feltstudier kan ikke alltid fastslå sannheten.",
    "quiz": {
      "prompt": "Hvorfor er det nyttig å skille laboratoriestudier med kjent faktisk hendelse fra feltstudier?",
      "options": [
        "Fordi feltstudier alltid er verdiløse.",
        "Fordi laboratoriefunn automatisk gjelder alle virkelige avhør.",
        "Fordi det i laboratoriet kan være mulig å skille sanne fra falske tilståelser med en kjent fasit."
      ],
      "correct": 2,
      "feedback": [
        "Feltstudier bidrar med praksisnær kunnskap.",
        "Overførbarhet må undersøkes særskilt.",
        "Kjent fasit gir grunnlag for å måle begge utfall."
      ]
    }
  },
  {
    "id": "bonta1998",
    "authors": "James Bonta, Moira Law og Karl Hanson",
    "year": 1998,
    "title": "The prediction of criminal and violent recidivism among mentally disordered offenders: a meta-analysis",
    "field": "Kriminalpsykologi",
    "journal": "Psychological Bulletin, 123(2), 123–142",
    "doi": "10.1037/0033-2909.123.2.123",
    "source": "https://pubmed.ncbi.nlm.nih.gov/9522681/",
    "verification": "PubMed-bibliografi og sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilke faktorer var knyttet til tilbakefall blant lovbrytere med psykiske lidelser i de undersøkte utvalgene?",
    "method": "Metaanalyse av 64 unike utvalg med 35 prediktorer for generelt tilbakefall og 27 for voldelig tilbakefall.",
    "finding": "Kriminalhistoriske variabler hadde sterkest sammenheng med tilbakefall i analysen; kliniske variabler hadde mindre effektstørrelser.",
    "limits": "Utvalgene består av lovbrytere. Funnene gir ikke grunnlag for å anta at personer med psykiske lidelser generelt er farlige, og prediksjon er ikke årsaksforklaring.",
    "quiz": {
      "prompt": "Hva er en forsvarlig tolkning av metaanalysen?",
      "options": [
        "I de undersøkte lovbryterutvalgene var kriminalhistoriske variabler mer informative enn kliniske variabler alene.",
        "En psykisk lidelse innebærer i seg selv at personen vil begå lovbrudd.",
        "En statistisk prediktor beviser årsaken til tilbakefall."
      ],
      "correct": 0,
      "feedback": [
        "Dette avgrenser konklusjonen til undersøkte utvalg.",
        "Det følger ikke av studien.",
        "Prediksjon og kausalitet er forskjellige."
      ]
    }
  },
  {
    "id": "fazel2012",
    "authors": "Seena Fazel, Jay P. Singh, Helen Doll og Martin Grann",
    "year": 2012,
    "title": "Use of risk assessment instruments to predict violence and antisocial behaviour in 73 samples involving 24 827 people: systematic review and meta-analysis",
    "field": "Risikovurderingsforskning",
    "journal": "BMJ, 345, e4692",
    "doi": "10.1136/bmj.e4692",
    "source": "https://pubmed.ncbi.nlm.nih.gov/22833604/",
    "verification": "PubMed og BMJ-sammendrag kontrollert; tittelen oppgir 24 827, resultatavsnittet 24 847. Utvalgsstørrelse derfor ikke harmonisert uten videre kontroll.",
    "question": "Hvor presist klassifiserer risikovurderingsinstrumenter senere lovbrudd?",
    "method": "Systematisk oversikt og metaanalyse av 73 utvalg; blant annet positive og negative prediktive verdier.",
    "finding": "For voldelig tilbakefall var median positiv prediktiv verdi 41 % og negativ prediktiv verdi 91 % i de undersøkte utvalgene.",
    "limits": "Prediktive verdier varierer med grunnrater, terskler og kontekst. Instrumentene kan ikke alene begrunne frihetsberøvelse eller fastslå en bestemt persons fremtidige atferd.",
    "quiz": {
      "prompt": "Hva betyr en positiv prediktiv verdi på 41 % i denne sammenhengen?",
      "options": [
        "At enhver person har 41 % risiko for vold.",
        "At omtrent 41 % av dem som ble klassifisert med moderat eller høy risiko i et typisk undersøkt utvalg, senere hadde et registrert voldelig utfall.",
        "At verktøyet har 41 % sensitivitet."
      ],
      "correct": 1,
      "feedback": [
        "Verdien gjelder en bestemt klassifisert gruppe, ikke alle personer.",
        "Dette er den betingede andelen for den aktuelle klassifiseringen.",
        "Sensitivitet bruker en annen nevner."
      ]
    }
  },
  {
    "id": "berman2008",
    "authors": "Marc G. Berman, John Jonides og Stephen Kaplan",
    "year": 2008,
    "title": "The Cognitive Benefits of Interacting With Nature",
    "field": "Miljøpsykologi",
    "journal": "Psychological Science, 19(12), 1207–1212",
    "doi": "10.1111/j.1467-9280.2008.02225.x",
    "source": "https://pubmed.ncbi.nlm.nih.gov/19121124/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Kan kontakt med naturmiljøer bidra til å gjenopprette styrt oppmerksomhet?",
    "method": "To eksperimenter sammenlignet natur- og bymiljøer ved hjelp av gåturer eller bilder og kognitive oppmerksomhetsoppgaver.",
    "finding": "Naturbetingelsene ga forbedringer i mål på styrt oppmerksomhet sammenlignet med bybetingelsene, i tråd med teorien om oppmerksomhetsrestaurering.",
    "limits": "Avgrensede eksperimenter og kognitive mål etablerer ikke langtidseffekter eller klinisk behandlingseffekt. Naturmiljøer varierer.",
    "quiz": {
      "prompt": "Hva undersøkte eksperimentene direkte?",
      "options": [
        "Om kontakt med natur påvirket prestasjoner på bestemte oppmerksomhetsoppgaver.",
        "Om alle psykiske lidelser kan behandles med natur.",
        "Om bymiljøer alltid gir varig kognitiv skade."
      ],
      "correct": 0,
      "feedback": [
        "Dette er utfallene undersøkelsene belyser.",
        "Klinisk behandling ble ikke etablert.",
        "En slik generell og varig skade er ikke dokumentert."
      ]
    }
  },
  {
    "id": "ulrich1984",
    "authors": "Roger S. Ulrich",
    "year": 1984,
    "title": "View through a window may influence recovery from surgery",
    "field": "Arkitekturpsykologi",
    "journal": "Science, 224(4647), 420–421",
    "doi": "10.1126/science.6143402",
    "source": "https://pubmed.ncbi.nlm.nih.gov/6143402/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Henger utsikten fra et sykehusrom sammen med postoperativ restitusjon?",
    "method": "Retrospektiv sammenligning av journaler fra 23 pasienter med naturutsikt og 23 matchede pasienter med utsikt mot en murvegg etter galleblæreoperasjon.",
    "finding": "Gruppen med naturutsikt hadde kortere sykehusopphold etter operasjon, færre negative vurderinger i sykepleiernotater og brukte færre sterke smertestillende midler.",
    "limits": "Lite, retrospektivt, matchet utvalg fra ett sykehus; ikke randomisert. Restkonfundering og begrenset generaliserbarhet må vurderes.",
    "quiz": {
      "prompt": "Hvorfor etablerer ikke undersøkelsen sikkert at utsikten forårsaket forskjellen?",
      "options": [
        "Fordi journaldata aldri kan gi forskningskunnskap.",
        "Fordi retrospektiv matching ikke utelukker alle andre forklaringer.",
        "Fordi alle pasienter hadde samme utsikt."
      ],
      "correct": 1,
      "feedback": [
        "Journaldata kan gi verdifull observasjonell evidens.",
        "Uobserverte forskjeller kan fortsatt påvirke resultatet.",
        "Gruppene hadde forskjellige utsiktsbetingelser."
      ]
    }
  },
  {
    "id": "strayer2001",
    "authors": "David L. Strayer og William A. Johnston",
    "year": 2001,
    "title": "Driven to Distraction: Dual-Task Studies of Simulated Driving and Conversing on a Cellular Telephone",
    "field": "Trafikkpsykologi",
    "journal": "Psychological Science, 12(6), 462–466",
    "doi": "10.1111/1467-9280.00386",
    "source": "https://pubmed.ncbi.nlm.nih.gov/11760132/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Kan telefonsamtaler svekke oppmerksomheten under kjøring selv uten håndholdt telefon?",
    "method": "Eksperimenter med simulert kjøring og samtidige oppgaver, inkludert håndholdte og håndfrie samtaler.",
    "finding": "Frie telefonsamtaler i begge telefonbetingelser ga omtrent dobbelt så hyppige oversette simulerte trafikksignaler og langsommere reaksjoner på oppdagede signaler.",
    "limits": "Simulatorutfall er ikke direkte estimater av ulykkesrisiko. Samtalens krav, trafikkforhold og teknologisk kontekst kan påvirke effekten.",
    "quiz": {
      "prompt": "Hva viser sammenligningen av håndholdte og håndfrie samtaler i disse forsøkene?",
      "options": [
        "At håndfrie samtaler alltid er risikofrie.",
        "At effekten bare skyldes håndbevegelser.",
        "At kognitiv distraksjon kan forekomme selv når føreren ikke holder telefonen."
      ],
      "correct": 2,
      "feedback": [
        "Håndfri samtale var også forbundet med svekket prestasjon.",
        "Resultatene taler mot en rent manuell forklaring.",
        "Samtalens mentale krav kan konkurrere med kjøreoppgaven."
      ]
    }
  },
  {
    "id": "endsley1995",
    "authors": "Mica R. Endsley",
    "year": 1995,
    "title": "Toward a Theory of Situation Awareness in Dynamic Systems",
    "field": "Human factors",
    "journal": "Human Factors, 37(1), 32–64",
    "doi": "10.1518/001872095779049543",
    "source": "https://journals.sagepub.com/doi/10.1518/001872095779049543",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Teoretisk arbeid.",
    "question": "Hvordan kan situasjonsforståelse beskrives i dynamiske menneske–system-interaksjoner?",
    "method": "Teoretisk modell som sammenfatter faktorer og mekanismer for situasjonsforståelse i dynamisk beslutningstaking, med en taksonomi over feil.",
    "finding": "Modellen skiller mellom persepsjon av relevante elementer, forståelse av deres betydning og projeksjon av fremtidige tilstander. Arbeidsbelastning, design og automatisering kan påvirke prosessen.",
    "limits": "En teoretisk modell er ikke i seg selv en effektstudie. Måling og anvendelse må valideres i den konkrete oppgaven og konteksten.",
    "quiz": {
      "prompt": "En operatør har oppdaget et signal og forstått betydningen. Hvilket nivå gjelder vurdering av hvordan situasjonen kan utvikle seg?",
      "options": [
        "Projeksjon av fremtidig tilstand.",
        "Persepsjon alene.",
        "Ren motorisk utførelse."
      ],
      "correct": 0,
      "feedback": [
        "Dette er modellens tredje nivå.",
        "Persepsjon er modellens første nivå.",
        "Utførelse av handling er ikke det samme som projeksjon."
      ]
    }
  },
  {
    "id": "robertson2013",
    "authors": "Michelle M. Robertson, Vincent M. Ciriello og Angela M. Garabet",
    "year": 2013,
    "title": "Office ergonomics training and a sit-stand workstation: effects on musculoskeletal and visual symptoms and performance of office workers",
    "field": "Ergonomisk psykologi",
    "journal": "Applied Ergonomics, 44(1), 73–85",
    "doi": "10.1016/j.apergo.2012.05.001",
    "source": "https://pubmed.ncbi.nlm.nih.gov/22727324/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hva kan ergonomisk opplæring bidra med ved bruk av hev–senk-arbeidsstasjoner?",
    "method": "Randomisert laboratoriestudie med 22 deltakere fordelt på omfattende eller minimal ergonomisk opplæring, med åtte timers simulert kontorarbeid daglig i 15 dager.",
    "finding": "Gruppen med mer omfattende opplæring rapporterte mindre ubehag, varierte arbeidsstilling og presterte bedre enn gruppen med minimal opplæring.",
    "limits": "Små grupper, kort varighet og simulert arbeid. Effekten av arbeidsstasjonen alene ble ikke isolert fra opplæringen i denne sammenligningen.",
    "quiz": {
      "prompt": "Hva kan sammenligningen mellom opplæringsgruppene belyse?",
      "options": [
        "At hev–senk-bord alene forebygger alle muskel- og skjelettplager.",
        "At ergonomisk opplæring kan bidra til bedre bruk av arbeidsstasjonen.",
        "At resultatene dokumenterer livslang effekt."
      ],
      "correct": 1,
      "feedback": [
        "Studien isolerer ikke bordets selvstendige effekt.",
        "Dette samsvarer med forsøksdesignet og utfallene.",
        "Oppfølgingen var 15 dager."
      ]
    }
  },
  {
    "id": "valkenburg2013",
    "authors": "Patti M. Valkenburg og Jochen Peter",
    "year": 2013,
    "title": "The Differential Susceptibility to Media Effects Model",
    "field": "Mediepsykologi",
    "journal": "Journal of Communication, 63(2), 221–243",
    "doi": "10.1111/jcom.12024",
    "source": "https://academic.oup.com/joc/article-abstract/63/2/221/4085964",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Teoretisk arbeid.",
    "question": "Hvorfor påvirkes mennesker ulikt av de samme mediene?",
    "method": "Teoretisk syntese og videreutvikling av tidligere teorier om medieeffekter.",
    "finding": "Modellen skiller mellom disposisjonell, utviklingsmessig og sosial mottakelighet, og foreslår kognitive, emosjonelle og aktiveringsrelaterte responsprosesser som mellomledd.",
    "limits": "Modellen angir hypoteser om betingede effekter, ikke universelle effektstørrelser. De enkelte sammenhengene krever empirisk testing.",
    "quiz": {
      "prompt": "Hvorfor er det ifølge modellen utilstrekkelig å kjenne bare medieinnholdet?",
      "options": [
        "Mottakeligheten og responsprosessene varierer mellom personer og situasjoner.",
        "Medier har aldri noen psykologisk effekt.",
        "Alle mottakere reagerer likt."
      ],
      "correct": 0,
      "feedback": [
        "Modellen beskriver nettopp slike forskjeller.",
        "Modellen undersøker betingelsene for effekter.",
        "Lik eksponering innebærer ikke nødvendigvis lik respons."
      ]
    }
  },
  {
    "id": "suler2004",
    "authors": "John Suler",
    "year": 2004,
    "title": "The online disinhibition effect",
    "field": "Cyberpsykologi",
    "journal": "CyberPsychology & Behavior, 7(3), 321–326",
    "doi": "10.1089/1094931041291295",
    "source": "https://pubmed.ncbi.nlm.nih.gov/15257832/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Teoretisk arbeid.",
    "question": "Hvilke forhold kan gjøre mennesker mindre hemmet i digital kommunikasjon?",
    "method": "Teoretisk analyse av seks samvirkende faktorer, blant annet anonymitet, usynlighet og asynkronitet.",
    "finding": "Modellen forklarer hvordan digitale forhold kan fremme både åpen selvavsløring og mer fiendtlig atferd. Personlighet kan påvirke graden av hemningsreduksjon.",
    "limits": "Artikkelen etablerer ikke kausale effektstørrelser for hver faktor. Digitale plattformer og normer varierer.",
    "quiz": {
      "prompt": "Hva innebærer asynkronitet i denne modellen?",
      "options": [
        "At brukere alltid er anonyme.",
        "At kommunikasjonen ikke krever umiddelbar respons fra samtalepartneren.",
        "At all digital kommunikasjon skjer i sanntid."
      ],
      "correct": 1,
      "feedback": [
        "Anonymitet er en separat faktor.",
        "Tidsforskyvning kan endre opplevelsen av sosial respons.",
        "Det beskriver synkron kommunikasjon."
      ]
    }
  },
  {
    "id": "schmidt2015",
    "authors": "Susanne Schmidt og Martin Eisend",
    "year": 2015,
    "title": "Advertising Repetition: A Meta-Analysis on Effective Frequency in Advertising",
    "field": "Reklamepsykologi",
    "journal": "Journal of Advertising, 44(4), 415–428",
    "doi": "10.1080/00913367.2015.1018460",
    "source": "https://ucrisportal.univie.ac.at/en/publications/advertising-repetition-a-meta-analysis-on-effective-frequency-in-/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan varierer responsen på reklame med gjentatt eksponering?",
    "method": "Metaanalyse av studier om reklamegjentakelse og forbrukerrespons, inkludert hukommelse og holdninger.",
    "finding": "Gjentakelse kan styrke hukommelse og holdninger, men responsforløpet varierer etter utfallsmål og betingelser; mer eksponering gir ikke nødvendigvis proporsjonalt bedre respons.",
    "limits": "Resultatene avhenger av eksponeringsmåte, kontekst og utfall. Eksperimentelle gjennomsnitt kan ikke brukes som universelle regler for kampanjer eller kjøpsatferd.",
    "quiz": {
      "prompt": "Hvorfor bør reklamens hukommelseseffekt og holdningseffekt vurderes separat?",
      "options": [
        "Fordi hukommelse alltid er identisk med kjøpsatferd.",
        "Fordi reklame aldri påvirker holdninger.",
        "Fordi gjentakelse kan påvirke de to utfallene forskjellig."
      ],
      "correct": 2,
      "feedback": [
        "Hukommelse og kjøp er forskjellige utfall.",
        "Det er en ubegrunnet generalisering.",
        "Separate utfallsmål gir en mer presis tolkning."
      ]
    }
  },
  {
    "id": "scheibehenne2010",
    "authors": "Benjamin Scheibehenne, Rainer Greifeneder og Peter M. Todd",
    "year": 2010,
    "title": "Can There Ever Be Too Many Options? A Meta-Analytic Review of Choice Overload",
    "field": "Forbrukerpsykologi",
    "journal": "Journal of Consumer Research, 37(3), 409–425",
    "doi": "10.1086/651235",
    "source": "https://academic.oup.com/jcr/article-abstract/37/3/409/1827647",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Gir flere valgmuligheter generelt mindre beslutningsmotivasjon eller tilfredshet?",
    "method": "Metaanalyse av 63 betingelser fra 50 publiserte og upubliserte eksperimenter, med til sammen 5036 deltakere.",
    "finding": "Gjennomsnittseffekten var nær null, med betydelig variasjon mellom studiene. Ingen tilstrekkelig betingelse for valgoverbelastning ble identifisert.",
    "limits": "En nær null gjennomsnittseffekt utelukker ikke effekter i bestemte kontekster. Moderatoranalyser og utfallsmål krever særskilt vurdering.",
    "quiz": {
      "prompt": "Hvordan bør en gjennomsnittseffekt nær null med betydelig variasjon tolkes?",
      "options": [
        "Som grunn til å undersøke hvilke betingelser som kan forklare variasjonen.",
        "Som bevis på at valgoverbelastning aldri forekommer.",
        "Som bevis på at store utvalg alltid er skadelige."
      ],
      "correct": 0,
      "feedback": [
        "Gjennomsnittet kan skjule kontekstavhengige forskjeller.",
        "Enkelte studier kan vise effekter selv om gjennomsnittet er nær null.",
        "Studiene gir ikke grunnlag for en universell negativ effekt."
      ]
    }
  },
  {
    "id": "kahneman1990",
    "authors": "Daniel Kahneman, Jack L. Knetsch og Richard H. Thaler",
    "year": 1990,
    "title": "Experimental Tests of the Endowment Effect and the Coase Theorem",
    "field": "Økonomisk psykologi",
    "journal": "Journal of Political Economy, 98(6), 1325–1348",
    "doi": "10.1086/261737",
    "source": "https://www.journals.uchicago.edu/doi/10.1086/261737",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Kan eierskap påvirke hvor mye mennesker krever for å gi fra seg en gjenstand sammenlignet med betalingsvilligheten?",
    "method": "Kontrollerte markedseksperimenter med tildelte forbruksgoder og muligheter for handel og læring.",
    "finding": "Eierskapseffekten vedvarte i flere av de undersøkte markedssituasjonene: selgeres kompensasjonskrav kunne overstige kjøperes betalingsvillighet.",
    "limits": "Eksperimentelle gjenstander, markedsregler og erfaring kan påvirke resultatene. Effekten er ikke en universell verdsettingsregel og identifiserer ikke alene alle underliggende mekanismer.",
    "quiz": {
      "prompt": "Hva beskriver eierskapseffekten i disse forsøkene?",
      "options": [
        "At selgere alltid kjenner markedsprisen bedre enn kjøpere.",
        "At eierskap kan påvirke verdsettingen av et gode, slik at kompensasjonskravet overstiger betalingsvilligheten.",
        "At alle goder har identisk subjektiv verdi."
      ],
      "correct": 1,
      "feedback": [
        "Dette følger ikke av verdsettingsforskjellen.",
        "Dette beskriver den observerte forskjellen mellom eier og kjøper.",
        "Subjektiv verdsetting kan variere."
      ]
    }
  },
  {
    "id": "cox1997",
    "authors": "Martha J. Cox og Blair Paley",
    "year": 1997,
    "title": "Families as Systems",
    "field": "Familiepsykologi",
    "journal": "Annual Review of Psychology, 48, 243–267",
    "doi": "10.1146/annurev.psych.48.1.243",
    "source": "https://pubmed.ncbi.nlm.nih.gov/9046561/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan kan systemteori bidra til å forstå utvikling og tilpasning i familier?",
    "method": "Teoretisk og narrativ forskningsoversikt over dynamiske systemmodeller anvendt på familier og relevante empiriske undersøkelser.",
    "finding": "Systemperspektivet organiserer kunnskap om hvordan gjensidige reguleringsprosesser og flere samtidige påvirkninger former utvikling og nære relasjoner.",
    "limits": "Oversikten er ikke uttømmende og gir ikke en samlet effektstørrelse eller en kausal test av alle systemteoretiske antakelser.",
    "quiz": {
      "prompt": "Hva skiller et dynamisk familiesystemperspektiv fra en rent individuell forklaring?",
      "options": [
        "Relasjoner og gjensidige påvirkninger inngår i forklaringen.",
        "Individuelle forskjeller kan aldri ha betydning.",
        "Alle familiemedlemmer påvirkes alltid identisk."
      ],
      "correct": 0,
      "feedback": [
        "Systemperspektivet vektlegger samspill.",
        "Individuelle og relasjonelle forhold kan begge være relevante.",
        "Gjensidig påvirkning innebærer ikke identiske reaksjoner."
      ]
    }
  },
  {
    "id": "karney1995",
    "authors": "Benjamin R. Karney og Thomas N. Bradbury",
    "year": 1995,
    "title": "The longitudinal course of marital quality and stability: A review of theory, method, and research",
    "field": "Parpsykologi",
    "journal": "Psychological Bulletin, 118(1), 3–34",
    "doi": "10.1037/0033-2909.118.1.3",
    "source": "https://pubmed.ncbi.nlm.nih.gov/7644604/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan kan endringer i ekteskapets kvalitet og stabilitet forstås over tid?",
    "method": "Forskningsoversikt over teori, metode og resultater fra 115 longitudinelle studier som omfattet mer enn 45 000 ekteskap.",
    "finding": "Oversikten integrerer eksisterende teorier og longitudinell forskning i en modell for endring i samlivskvalitet og stabilitet, og identifiserer behov for bedre forskningsmetoder.",
    "limits": "Studiene varierer i målinger og utvalg. Historiske ekteskapsutvalg kan ikke uten videre representere alle moderne samlivsformer. Longitudinelle sammenhenger etablerer ikke automatisk årsak.",
    "quiz": {
      "prompt": "Hvorfor er longitudinelle data særlig relevante når samlivskvalitet undersøkes?",
      "options": [
        "De eliminerer automatisk all konfundering.",
        "De gjør det mulig å undersøke endring i samlivskvalitet over tid.",
        "De forutsetter at parforhold ikke endrer seg."
      ],
      "correct": 1,
      "feedback": [
        "Konfundering kan også forekomme i longitudinelle studier.",
        "Gjentatte observasjoner kan belyse utviklingsforløp.",
        "Endring er nettopp et sentralt forskningsspørsmål."
      ]
    }
  },
  {
    "id": "pinquart2017",
    "authors": "Martin Pinquart",
    "year": 2017,
    "title": "Associations of parenting dimensions and styles with externalizing problems of children and adolescents: An updated meta-analysis",
    "field": "Foreldrepsykologi",
    "journal": "Developmental Psychology, 53(5), 873–932",
    "doi": "10.1037/dev0000295",
    "source": "https://pubmed.ncbi.nlm.nih.gov/28459276/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan henger ulike foreldredimensjoner og foreldrestiler sammen med eksternaliserende problemer hos barn og ungdom?",
    "method": "Metaanalyse av 1 435 studier med samtidige og longitudinelle sammenhenger og undersøkelser av moderatorer.",
    "finding": "Varme, atferdsregulering og autonomistøtte viste små eller svært små negative sammenhenger med eksternaliserende problemer. Hard og psykologisk kontroll viste sterkere positive sammenhenger. Flere longitudinelle sammenhenger var toveis.",
    "limits": "Sammenhenger varierer med målemetoder og utvalg. Observasjonsdata gir ikke grunnlag for å fastslå årsak eller trekke sikre slutninger om enkeltfamilier.",
    "quiz": {
      "prompt": "Hva innebærer en toveis sammenheng mellom foreldreatferd og barnets atferd?",
      "options": [
        "At foreldreatferd er irrelevant.",
        "At barns atferd alltid er foreldrenes skyld.",
        "At foreldreatferd og barns atferd kan påvirke hverandre over tid."
      ],
      "correct": 2,
      "feedback": [
        "Foreldreatferd kan fortsatt være relevant.",
        "Sammenhenger kan ikke reduseres til ensidig skyld.",
        "Dette uttrykker gjensidig påvirkning, uten å etablere alle kausale mekanismer."
      ]
    }
  },
  {
    "id": "mchale2012",
    "authors": "Susan M. McHale, Kimberly A. Updegraff og Shawn D. Whiteman",
    "year": 2012,
    "title": "Sibling Relationships and Influences in Childhood and Adolescence",
    "field": "Søskenpsykologi",
    "journal": "Journal of Marriage and Family, 74(5), 913–930",
    "doi": "10.1111/j.1741-3737.2012.01011.x",
    "source": "https://pubmed.ncbi.nlm.nih.gov/24653527/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvilken betydning kan søskenrelasjoner ha for barns og ungdommers utvikling?",
    "method": "Narrativ forskningsoversikt over sentrale teorier og empirisk forskning fra de foregående to tiårene.",
    "finding": "Forskningen beskriver søsken som sentrale aktører i familielivet og viser variasjon i relasjonskvalitet og sammenhenger med utvikling og tilpasning, blant annet gjennom støtte, konflikt og læring.",
    "limits": "Søskenroller varierer med kultur, alder og familiekontekst. Oversikten gir ikke en universell kausal effekt eller et fast mønster for fødselsrekkefølge.",
    "quiz": {
      "prompt": "Hvorfor bør søskenrelasjoner undersøkes som en del av barnets utviklingsmiljø?",
      "options": [
        "De kan innebære både støtte, konflikt og læring som varierer mellom familier.",
        "Fordi alle søskenrelasjoner har samme virkning.",
        "Fordi søsken alltid er viktigere enn alle andre relasjoner."
      ],
      "correct": 0,
      "feedback": [
        "Dette gjenspeiler variasjonen i forskningen.",
        "Relasjonskvalitet og kontekst varierer.",
        "Oversikten fastslår ikke en universell rangering av relasjoners betydning."
      ]
    }
  },
  {
    "id": "verhage2016",
    "authors": "Marije L. Verhage, Carlo Schuengel, Sheri Madigan, R. M. Pasco Fearon, Mirjam Oosterman, Rosalinda Cassibba, Marian J. Bakermans-Kranenburg og Marinus H. van IJzendoorn",
    "year": 2016,
    "title": "Narrowing the transmission gap: A synthesis of three decades of research on intergenerational transmission of attachment",
    "field": "Intergenerasjonell psykologi",
    "journal": "Psychological Bulletin, 142(4), 337–366",
    "doi": "10.1037/bul0000038",
    "source": "https://pubmed.ncbi.nlm.nih.gov/26653864/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Publisert rettelse fra 2018 (DOI 10.1037/bul0000149; https://pubmed.ncbi.nlm.nih.gov/29595300/) kontrollert: prosentfordeling i tabell 7 er korrigert.",
    "question": "Hvor sterk er sammenhengen mellom omsorgspersoners tilknytningsrepresentasjoner og barnets tilknytning til omsorgspersonen?",
    "method": "Metaanalyse av 95 utvalg med totalt 4 819 deltakere, moderatoranalyser og stianalyser av omsorgspersonens sensitivitet.",
    "finding": "Korrelasjonen for trygg/autonom overføring var 0,31 og for uforløst overføring 0,21, svakere enn tidligere rapportert. Sensitivitet forklarte bare deler av sammenhengen, og effektstørrelser varierte mellom utvalg.",
    "limits": "Korrelasjoner er ikke deterministiske eller tilstrekkelige til individuell prediksjon. Moderatoreffekter og mulige publikasjonsforskjeller begrenser generalisering. Korrigert tabell 7 må brukes ved videre talluttrekk.",
    "quiz": {
      "prompt": "Hva betyr det at omsorgspersonens sensitivitet ikke forklarte hele sammenhengen mellom generasjonenes tilknytningsmønstre?",
      "options": [
        "At sensitivitet ikke har noen betydning.",
        "At flere mekanismer kan være relevante, og at den observerte sammenhengen ikke er fullstendig forklart.",
        "At barnets tilknytning er genetisk forutbestemt."
      ],
      "correct": 1,
      "feedback": [
        "Delvis forklaring er ikke det samme som fravær av sammenheng.",
        "Dette beskriver det gjenværende forklaringsgapet.",
        "Studien etablerer ikke genetisk determinisme."
      ]
    }
  },
  {
    "id": "brown2017",
    "authors": "Daniel J. Brown og David Fletcher",
    "year": 2017,
    "title": "Effects of Psychological and Psychosocial Interventions on Sport Performance: A Meta-Analysis",
    "field": "Idrettspsykologi",
    "journal": "Sports Medicine, 47(1), 77–99",
    "doi": "10.1007/s40279-016-0552-7",
    "source": "https://pubmed.ncbi.nlm.nih.gov/27241124/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan påvirker psykologiske og psykososiale intervensjoner idrettsprestasjoner?",
    "method": "Metaanalyse av randomiserte kontrollerte studier; 35 studier med 997 deltakere ved avsluttet tiltak og åtte med 189 deltakere ved oppfølging.",
    "finding": "Ved avsluttet tiltak var Hedges' g 0,57 (95 % KI 0,22–0,92). Ved oppfølging etter én til fire uker var estimatet 1,16 (95 % KI 0,25–2,08).",
    "limits": "Tiltak og prestasjonsmål varierer. Det brede intervallet og færre oppfølgingsstudier gir usikkerhet om varighet. Ingen rent sosiale intervensjoner inngikk.",
    "quiz": {
      "prompt": "Hvorfor bør den større effektstørrelsen ved oppfølging tolkes forsiktig?",
      "options": [
        "Oppfølgingsgrunnlaget var mindre og konfidensintervallet bredere.",
        "Alle randomiserte studier er ugyldige.",
        "En standardisert effektstørrelse er alltid en prosentandel."
      ],
      "correct": 0,
      "feedback": [
        "Færre studier gir et mer usikkert estimat.",
        "Randomisering er en styrke, men eliminerer ikke all usikkerhet.",
        "Hedges' g uttrykker en standardisert forskjell."
      ]
    }
  },
  {
    "id": "hatzigeorgiadis2011",
    "authors": "Antonis Hatzigeorgiadis, Nikos Zourbanos, Evangelos Galanis og Yiannis Theodorakis",
    "year": 2011,
    "title": "Self-Talk and Sports Performance: A Meta-Analysis",
    "field": "Prestasjonspsykologi",
    "journal": "Perspectives on Psychological Science, 6(4), 348–356",
    "doi": "10.1177/1745691611413136",
    "source": "https://pubmed.ncbi.nlm.nih.gov/26167788/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Kan strukturert indre dialog forbedre utførelsen av idrettsoppgaver?",
    "method": "Metaanalyse av 32 studier med 62 effektstørrelser og moderatoranalyser av oppgavetype og intervensjon.",
    "finding": "Gjennomsnittlig standardisert effektstørrelse var 0,48. Effektene var blant annet større for nye oppgaver og oppgaver med finmotoriske krav.",
    "limits": "Gjennomsnittet sier ikke hvilken strategi som er best for enhver utøver. Oppgaver, tiltak og målemetoder varierer; moderatorfunn bør etterprøves.",
    "quiz": {
      "prompt": "Hva tilsier forskjellene mellom oppgavetyper i metaanalysen?",
      "options": [
        "Samme indre dialog er alltid optimal.",
        "Mentale strategier bør vurderes i lys av oppgavens krav.",
        "Indre dialog erstatter fysisk øving."
      ],
      "correct": 1,
      "feedback": [
        "Effekten varierer med oppgaven.",
        "Oppgavespesifikke forskjeller er relevante for valg av strategi.",
        "Studien etablerer ikke at fysisk øving er overflødig."
      ]
    }
  },
  {
    "id": "lochbaum2026",
    "authors": "Marc Lochbaum og Fanny Arendt",
    "year": 2026,
    "title": "A Meta-Analysis of the CSAI-2 and CSAI-2R with Objective Sport Performance from 1985–2026",
    "field": "Konkurransepsykologi",
    "journal": "Sports, 14(8), 334",
    "doi": "10.3390/sports14080334",
    "source": "https://pubmed.ncbi.nlm.nih.gov/42646872/",
    "verification": "PubMed, tidsskriftets bibliografi og sammendrag samt utvalgte metode- og resultatavsnitt kontrollert; ikke systematisk fulltekstgjennomgått.",
    "question": "Hvordan henger kognitiv angst, somatisk angst og selvtillit før konkurranse sammen med objektive idrettsprestasjoner?",
    "method": "Systematisk oversikt og metaanalyse med tilfeldige effekter av 48 studier med 3 659 utøvere; standardiserte gruppeforskjeller og korrelasjoner.",
    "finding": "Samlede sammenhenger var små til moderate i forventet retning, men prediksjonsintervallene var brede. Noen idrettsspesifikke undergrupper viste mer konsistente mønstre.",
    "limits": "Studiene omfattet hovedsakelig individuelle idretter og brukte oftest det opprinnelige måleinstrumentet. Brede prediksjonsintervaller og observasjonelle sammenhenger begrenser individuell og kausal tolkning.",
    "quiz": {
      "prompt": "Hva viser et bredt prediksjonsintervall i en metaanalyse?",
      "options": [
        "At alle enkeltstudier gir samme resultat.",
        "At den samlede sammenhengen nødvendigvis er kausal.",
        "At resultater fra fremtidige sammenlignbare studier kan variere betydelig."
      ],
      "correct": 2,
      "feedback": [
        "Et bredt intervall uttrykker tvert imot variasjon.",
        "Prediksjonsintervaller etablerer ikke årsakssammenheng.",
        "Dette er relevant når et gjennomsnittsresultat overføres til nye utvalg."
      ]
    }
  },
  {
    "id": "rhodes2015",
    "authors": "Ryan E. Rhodes og Andrew Kates",
    "year": 2015,
    "title": "Can the Affective Response to Exercise Predict Future Motives and Physical Activity Behavior? A Systematic Review of Published Evidence",
    "field": "Treningspsykologi",
    "journal": "Annals of Behavioral Medicine, 49(5), 715–731",
    "doi": "10.1007/s12160-015-9704-5",
    "source": "https://pubmed.ncbi.nlm.nih.gov/25921307/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Henger følelsesmessige reaksjoner under og etter trening sammen med senere fysisk aktivitet?",
    "method": "Systematisk litteraturoversikt etter PRISMA med 24 inkluderte studier.",
    "finding": "Mer positiv følelsesmessig endring under moderat intensitet hang sammen med senere fysisk aktivitet, mens følelsesrespons etter trening ikke viste tilsvarende sammenheng.",
    "limits": "Sammenhenger er ikke bevis på at endring av følelsesrespons alene gir varig aktivitetsøkning. Intensitet, måletidspunkt og utvalg varierer.",
    "quiz": {
      "prompt": "Hvilket skille er sentralt i oversikten?",
      "options": [
        "Følelsesrespons under trening versus etter trening.",
        "Fysisk aktivitet versus all annen atferd, uten måling av følelser.",
        "At alle følelser måles identisk uansett tidspunkt."
      ],
      "correct": 0,
      "feedback": [
        "Måletidspunktet var relevant for sammenhengene.",
        "Følelsesrespons var et sentralt mål.",
        "Responsen under og etter aktivitet kan ha ulik sammenheng med senere atferd."
      ]
    }
  },
  {
    "id": "kellmann2018",
    "authors": "Michael Kellmann, Maurizio Bertollo, Laurent Bosquet, Michel Brink, Aaron J. Coutts, Rob Duffield, Daniel Erlacher, Shona L. Halson, Anne Hecksteden, Jahan Heidari, K. Wolfgang Kallus, Romain Meeusen, Iñigo Mujika, Claudio Robazza, Sabrina Skorski, Ranel Venter og Jürgen Beckmann",
    "year": 2018,
    "title": "Recovery and Performance in Sport: Consensus Statement",
    "field": "Restitusjonspsykologi",
    "journal": "International Journal of Sports Physiology and Performance, 13(2), 240–245",
    "doi": "10.1123/ijspp.2017-0759",
    "source": "https://pubmed.ncbi.nlm.nih.gov/29345524/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Konsensusuttalelse, ikke en enkelt effektstudie.",
    "question": "Hvordan kan fysisk og psykisk belastning og restitusjon forstås samlet i idrett?",
    "method": "Tverrfaglig ekspertkonsensus etter et symposium i 2016, med definisjoner, teoretiske rammer og praktiske implikasjoner fra forskningen.",
    "finding": "Konsensus fremhever at treningsbelastning, konkurranse og øvrige livskrav må vurderes sammen med restitusjon, og at responsen varierer mellom og innen individer.",
    "limits": "Konsensusuttalelsen gir ikke en samlet kausal effektstørrelse eller en universell restitusjonsplan. Praktiske tiltak må vurderes ut fra utøver og kontekst.",
    "quiz": {
      "prompt": "Hvorfor bør restitusjon vurderes sammen med øvrige livsbelastninger?",
      "options": [
        "Fordi bare treningsmengden påvirker restitusjon.",
        "Fordi belastninger utenfor idretten også kan påvirke balansen mellom belastning og restitusjon.",
        "Fordi alle utøvere trenger identisk hviletid."
      ],
      "correct": 1,
      "feedback": [
        "Konsensus omfatter også belastning utenfor trening.",
        "Samlet belastning er sentral i rammeverket.",
        "Restitusjonsbehov kan variere."
      ]
    }
  },
  {
    "id": "pargament1998",
    "authors": "Kenneth I. Pargament, Bruce W. Smith, Harold G. Koenig og Lisa Perez",
    "year": 1998,
    "title": "Patterns of Positive and Negative Religious Coping with Major Life Stressors",
    "field": "Religionspsykologi",
    "journal": "Journal for the Scientific Study of Religion, 37(4), 710–724",
    "doi": "10.2307/1388152",
    "source": "https://scholars.duke.edu/publication/752176",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått.",
    "question": "Hvordan kan ulike former for religiøs mestring skilles empirisk?",
    "method": "Eksplorative og konfirmatoriske faktoranalyser i tre utvalg med betydelige livsbelastninger; utvikling av Brief RCOPE med 14 ledd.",
    "finding": "Forskerne identifiserte mønstre av positiv religiøs mestring, som å søke åndelig støtte, og negativ religiøs mestring, som å oppleve åndelig konflikt. Mønstrene hadde ulike sammenhenger med helse og tilpasning.",
    "limits": "Faktoranalyser og sammenhenger dokumenterer ikke kausalitet. Utvalgenes religiøse og kulturelle kontekst begrenser generalisering til andre trosretninger og livssyn.",
    "quiz": {
      "prompt": "Hva er hovedbegrunnelsen for å skille positiv og negativ religiøs mestring?",
      "options": [
        "Ulike religiøse mestringsmønstre kan ha forskjellige sammenhenger med tilpasning.",
        "All religiøs mestring har identisk virkning.",
        "Religiøs tilhørighet alene forklarer alle mestringsstrategier."
      ],
      "correct": 0,
      "feedback": [
        "Dette samsvarer med de empirisk identifiserte mønstrene.",
        "Studien skiller nettopp mellom ulike mønstre.",
        "Tilhørighet alene beskriver ikke hvordan en person håndterer belastning."
      ]
    }
  },
  {
    "id": "garssen2021",
    "authors": "Bert Garssen, Anja Visser og Grieteke Pool",
    "year": 2021,
    "title": "Does Spirituality or Religion Positively Affect Mental Health? Meta-analysis of Longitudinal Studies",
    "field": "Spiritualitetsforskning",
    "journal": "International Journal for the Psychology of Religion, 31(1), 4–20",
    "doi": "10.1080/10508619.2020.1729570",
    "source": "https://doi.org/10.1080/10508619.2020.1729570",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Universitetets forskningsregister og tidsskriftets sammendrag kontrollert.",
    "question": "Hvordan henger religiøsitet og spiritualitet sammen med senere psykisk helse?",
    "method": "Metaanalyse med tilfeldige effekter av 48 longitudinelle studier og 59 uavhengige utvalg, med flere mål på psykisk helse.",
    "finding": "Den samlede sammenhengen var liten: r = 0,08 (95 % KI 0,06–0,10). Blant åtte kategorier av religiøsitet og spiritualitet var offentlig religiøs deltakelse og religionens betydning signifikant forbundet med utfallet.",
    "limits": "Longitudinelle observasjoner etablerer ikke alene årsak. Analysen fokuserte på positive aspekter ved religiøsitet og spiritualitet, ikke religiøs konflikt eller negative mestringsmønstre.",
    "quiz": {
      "prompt": "Hva er en forsvarlig tolkning av r = 0,08?",
      "options": [
        "Spiritualitet forklarer 8 prosent av all psykisk helse.",
        "Det ble funnet en liten gjennomsnittlig positiv sammenheng, uten sikker kausal konklusjon.",
        "Alle religiøse personer har bedre psykisk helse."
      ],
      "correct": 1,
      "feedback": [
        "En korrelasjonskoeffisient kan ikke tolkes slik.",
        "Dette skiller effektens størrelse fra kausalitet.",
        "Gjennomsnittlige sammenhenger gjelder ikke alle individer."
      ]
    }
  },
  {
    "id": "chen2025",
    "authors": "Lihan Chen, Rachele Benjamin, Yingchi Guo, Addison Lai og Steven J. Heine",
    "year": 2025,
    "title": "Managing the terror of publication bias: A systematic review of the mortality salience hypothesis",
    "field": "Dødspsykologi",
    "journal": "Journal of Personality and Social Psychology, 129(1), 20–41",
    "doi": "10.1037/pspa0000438",
    "source": "https://pubmed.ncbi.nlm.nih.gov/40193452/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Nyere replikasjonsstudier fra 2022 og 2023 kontrollert som kontekst.",
    "question": "Hvor robust er den empiriske støtten for hypotesen om virkninger av påminnelser om egen dødelighet?",
    "method": "Systematisk forskningsoversikt og metaanalyser med flere metoder for vurdering og korreksjon av publikasjonsbias; 643–825 studier avhengig av analyse.",
    "finding": "Analysemetodene ga delvis motstridende resultater. Syntesen tyder på at enkelte effekter kan være reelle, men variasjonen var stor, mange studier hadde lav statistisk styrke, og flere funn kan være tilfeldige.",
    "limits": "Biasjusteringer bygger på ulike antakelser. Funnene gir ikke grunnlag for å anta at påminnelser om dødelighet alltid fører til verdensbildeforsvar. Replikasjoner med tilstrekkelig statistisk styrke er nødvendige.",
    "quiz": {
      "prompt": "Hvorfor brukte forskerne flere metoder for å vurdere publikasjonsbias?",
      "options": [
        "Fordi alle metodene nødvendigvis gir samme resultat.",
        "Fordi publikasjonsbias alltid kan fjernes fullstendig.",
        "Fordi metodene bygger på ulike antakelser og kan gi forskjellige konklusjoner."
      ],
      "correct": 2,
      "feedback": [
        "Resultatene var delvis motstridende.",
        "Ingen enkeltmetode garanterer full korreksjon.",
        "Flere metoder kan synliggjøre usikkerhet og følsomhet for antakelser."
      ]
    }
  },
  {
    "id": "stroebe1999",
    "authors": "Margaret Stroebe og Henk Schut",
    "year": 1999,
    "title": "The dual process model of coping with bereavement: rationale and description",
    "field": "Sorgpsykologi",
    "journal": "Death Studies, 23(3), 197–224",
    "doi": "10.1080/074811899201046",
    "source": "https://pubmed.ncbi.nlm.nih.gov/10848151/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Teoretisk modell.",
    "question": "Hvordan kan mestring av sorg forstås som en dynamisk prosess?",
    "method": "Teoretisk modellutvikling med drøfting av tidligere sorgteorier og relevant empirisk forskning.",
    "finding": "Modellen skiller mellom tapsorienterte og gjenoppbyggingsorienterte belastninger og beskriver veksling mellom å møte og midlertidig unngå disse. Pauser kan inngå i adaptiv mestring.",
    "limits": "Modellen er ikke en universell tidsplan eller en direkte effektstudie. Sorgforløp varierer mellom individer og kulturelle kontekster.",
    "quiz": {
      "prompt": "Hva er et sentralt kjennetegn ved den tosporede sorgmodellen?",
      "options": [
        "Veksling mellom å forholde seg til tapet og å håndtere hverdagens nye krav.",
        "Alle sørgende gjennomgår identiske stadier i samme rekkefølge.",
        "Enhver pause fra sorgbearbeiding er skadelig."
      ],
      "correct": 0,
      "feedback": [
        "Modellen beskriver en dynamisk reguleringsprosess.",
        "Den forutsetter ikke en fast stadiesekvens.",
        "Pauser kan være en del av mestringen."
      ]
    }
  },
  {
    "id": "hobfoll2007",
    "authors": "Stevan E. Hobfoll, Patricia Watson, Carl C. Bell, Richard A. Bryant, Melissa J. Brymer, Matthew J. Friedman, Merle Friedman, Berthold P. R. Gersons, Joop T. V. M. de Jong, Christopher M. Layne, Shira Maguen, Yuval Neria, Ann E. Norwood, Robert S. Pynoos, Dori Reissman, Josef I. Ruzek, Arieh Y. Shalev, Zahava Solomon, Alan M. Steinberg og Robert J. Ursano",
    "year": 2007,
    "title": "Five essential elements of immediate and mid-term mass trauma intervention: empirical evidence",
    "field": "Krisepsykologi",
    "journal": "Psychiatry, 70(4), 283–315; discussion 316–369",
    "doi": "10.1521/psyc.2007.70.4.283",
    "source": "https://pubmed.ncbi.nlm.nih.gov/18181708/",
    "verification": "Bibliografisk post og tilgjengelig sammendrag kontrollert; ikke fulltekstgjennomgått. Ekspertkonsensus og forskningsoversikt, ikke en enkelt effektstudie.",
    "question": "Hvilke overordnede prinsipper kan veilede tidlig og mellomlangsiktig psykososial støtte etter katastrofer?",
    "method": "Internasjonalt ekspertpanel som sammenfattet og ekstrapolerte forskning fra relevante fagområder for å utvikle konsensus om støtteprinsipper.",
    "finding": "Panelet fremhevet trygghet, ro, individuell og kollektiv mestringstro, sosial tilknytning og håp som fem sentrale prinsipper.",
    "limits": "Rammeverket er ikke en randomisert test av en samlet intervensjon. Tiltak må tilpasses lokale forhold, behov og tilgjengelige ressurser.",
    "quiz": {
      "prompt": "Hvordan bør de fem prinsippene forstås?",
      "options": [
        "Som en identisk behandlingsprotokoll for alle kriser.",
        "Som overordnede, forskningsinformerte prinsipper for kontekstsensitiv støtte.",
        "Som bevis på at spesialisert behandling aldri trengs."
      ],
      "correct": 1,
      "feedback": [
        "Rammeverket må tilpasses situasjonen.",
        "Dette gjenspeiler konsensusarbeidets formål.",
        "Noen personer kan ha behov for ytterligere faglig hjelp."
      ]
    }
  },
  {
    "id": "brewin2000",
    "authors": "Chris R. Brewin, Bernice Andrews og John D. Valentine",
    "year": 2000,
    "title": "Meta-analysis of risk factors for posttraumatic stress disorder in trauma-exposed adults",
    "field": "Traumepsykologi",
    "journal": "Journal of Consulting and Clinical Psychology, 68(5), 748–766",
    "doi": "10.1037/0022-006X.68.5.748",
    "source": "https://pubmed.ncbi.nlm.nih.gov/11068961/",
    "verification": "Bibliografi og tilgjengelig sammendrag kontrollert; ikke systematisk fulltekstgjennomgått. Eldre dobbelskråstrek i DOI normalisert.",
    "question": "Hvilke forhold er forbundet med PTSD etter traumatiske hendelser?",
    "method": "Metaanalyser av 14 risikofaktorer med undersøkelser av variasjon mellom utvalg og studiemetoder.",
    "finding": "De enkelte risikofaktorene hadde beskjedne effektstørrelser. Hendelsens alvorlighet, manglende sosial støtte og ytterligere belastninger hadde noe sterkere sammenhenger enn forhold før traumet.",
    "limits": "Statistiske sammenhenger fastslår ikke individuelle utfall eller årsak. Målemetoder, utvalg og tidspunkt varierer.",
    "quiz": {
      "prompt": "Hvorfor er en enkelt risikofaktor utilstrekkelig til å forutsi PTSD hos en bestemt person?",
      "options": [
        "Effektene var beskjedne og flere kontekstuelle forhold kan bidra.",
        "Alle personer reagerer identisk på traumer.",
        "Risikofaktorer er det samme som diagnostiske kriterier."
      ],
      "correct": 0,
      "feedback": [
        "Dette gjenspeiler usikkerheten og variasjonen i funnene.",
        "Reaksjoner varierer mellom personer.",
        "Prediktorer og diagnostiske kriterier er forskjellige."
      ]
    }
  },
  {
    "id": "wade2014",
    "authors": "Nathaniel G. Wade, William T. Hoyt, Julia E. M. Kidwell og Everett L. Worthington Jr.",
    "year": 2014,
    "title": "Efficacy of psychotherapeutic interventions to promote forgiveness: A meta-analysis",
    "field": "Tilgivelsespsykologi",
    "journal": "Journal of Consulting and Clinical Psychology, 82(1), 154–170",
    "doi": "10.1037/a0035268",
    "source": "https://pubmed.ncbi.nlm.nih.gov/24364794/",
    "verification": "Bibliografi og tilgjengelig sammendrag kontrollert; ikke systematisk fulltekstgjennomgått.",
    "question": "Kan psykoterapeutiske intervensjoner utformet for å fremme tilgivelse påvirke selvrapportert tilgivelse?",
    "method": "Metaanalyse med tilfeldige effekter av 54 forskningsrapporter, med 53 effektstørrelser etter tiltak (N = 2323) og 41 ved oppfølging.",
    "finding": "Tiltakene ga større rapportert tilgivelse enn ingen behandling (standardisert effekt 0,56; 95 % KI 0,43–0,68) og alternative tiltak (0,45; 95 % KI 0,21–0,69).",
    "limits": "Tiltak, krenkelser og mål varierer. Tilgivelse innebærer ikke nødvendigvis forsoning, kontakt, tillit eller opphevelse av ansvar; ingen skal presses til å tilgi.",
    "quiz": {
      "prompt": "Hva kan man slutte av at et tiltak øker selvrapportert tilgivelse?",
      "options": [
        "At alle deltakere bør gjenoppta kontakt med den som krenket dem.",
        "At tiltaket kan påvirke tilgivelse uten at forsoning eller gjenopptatt kontakt følger av det.",
        "At krenkelsen ikke lenger har betydning."
      ],
      "correct": 1,
      "feedback": [
        "Kontakt er et separat valg, blant annet avhengig av trygghet.",
        "Tilgivelse og relasjonell forsoning er forskjellige utfall.",
        "Et endret psykologisk utfall opphever ikke hendelsen eller ansvar."
      ]
    }
  },
  {
    "id": "dedreu2003",
    "authors": "Carsten K. W. De Dreu og Laurie R. Weingart",
    "year": 2003,
    "title": "Task versus relationship conflict, team performance, and team member satisfaction: A meta-analysis",
    "field": "Konfliktpsykologi",
    "journal": "Journal of Applied Psychology, 88(4), 741–749",
    "doi": "10.1037/0021-9010.88.4.741",
    "source": "https://pubmed.ncbi.nlm.nih.gov/12940412/",
    "verification": "Bibliografi og tilgjengelig sammendrag kontrollert; ikke systematisk fulltekstgjennomgått.",
    "question": "Hvordan henger oppgavekonflikt og relasjonskonflikt sammen med gruppers prestasjon og tilfredshet?",
    "method": "Metaanalyse av sammenhenger mellom to konflikttyper og mål på teamprestasjon og tilfredshet; moderatorer omfattet oppgavekompleksitet og samvariasjon mellom konflikttypene.",
    "finding": "Begge konflikttypene hadde negative gjennomsnittlige sammenhenger med prestasjon og tilfredshet. Oppgavekonflikt hadde svakere negativ sammenheng med prestasjon når den i mindre grad hang sammen med relasjonskonflikt.",
    "limits": "Korrelasjoner fastslår ikke årsak. Resultatene viser ikke at all faglig uenighet er skadelig; konflikttype, intensitet og kontekst må skilles.",
    "quiz": {
      "prompt": "Hva utfordrer metaanalysen ved den enkle antakelsen om at oppgavekonflikt alltid er gunstig?",
      "options": [
        "At faglig uenighet aldri forekommer.",
        "At oppgavekonflikt og relasjonskonflikt er identiske.",
        "At også oppgavekonflikt hadde negative gjennomsnittlige sammenhenger med prestasjon og tilfredshet."
      ],
      "correct": 2,
      "feedback": [
        "Uenighet inngår i fenomenet som undersøkes.",
        "Analysen skiller mellom konflikttypene.",
        "Dette er et sentralt resultat, uten at all uenighet dermed er skadelig."
      ]
    }
  },
  {
    "id": "pettigrew2006",
    "authors": "Thomas F. Pettigrew og Linda R. Tropp",
    "year": 2006,
    "title": "A meta-analytic test of intergroup contact theory",
    "field": "Fredspsykologi",
    "journal": "Journal of Personality and Social Psychology, 90(5), 751–783",
    "doi": "10.1037/0022-3514.90.5.751",
    "source": "https://pubmed.ncbi.nlm.nih.gov/16737372/",
    "verification": "Bibliografi og tilgjengelig sammendrag kontrollert; ikke systematisk fulltekstgjennomgått. Nyere forskningskritikk: Paluck, Green og Green (2019), DOI 10.1017/bpp.2018.25, kontrollert som kontekst.",
    "question": "Hvordan henger kontakt mellom grupper sammen med fordommer?",
    "method": "Metaanalyse av 713 uavhengige utvalg fra 515 studier, med undersøkelser av metodisk kvalitet og kontaktbetingelser.",
    "finding": "Kontakt var vanligvis forbundet med mindre fordommer. Gunstige kontaktbetingelser som likeverdig status, samarbeid, felles mål og institusjonell støtte samlet var knyttet til sterkere reduksjon.",
    "limits": "Forskningsdesign og grupper varierer. En nyere oversikt over 27 randomiserte studier med forsinkede utfall påpeker særlig mangel på forskning om voksnes etniske fordommer og usikkerhet om virkningsbetingelser.",
    "quiz": {
      "prompt": "Hvorfor bør kontakthypotesen ikke tolkes som at enhver kontakt automatisk reduserer fordommer?",
      "options": [
        "Effekten varierer med betingelser, grupper og forskningsdesign.",
        "Kontakt har aldri noen effekt.",
        "Metaanalysen fastslår at alle grupper reagerer identisk."
      ],
      "correct": 0,
      "feedback": [
        "Dette er i tråd med variasjon og begrensninger i evidensen.",
        "Gjennomsnittsfunnene støtter hypotesen.",
        "Gjennomsnittsfunn er ikke universelle individuelle regler."
      ]
    }
  },
  {
    "id": "paluck2009",
    "authors": "Elizabeth Levy Paluck",
    "year": 2009,
    "title": "Reducing intergroup prejudice and conflict using the media: A field experiment in Rwanda",
    "field": "Forsoningspsykologi",
    "journal": "Journal of Personality and Social Psychology, 96(3), 574–587",
    "doi": "10.1037/a0011989",
    "source": "https://pubmed.ncbi.nlm.nih.gov/19254104/",
    "verification": "Bibliografi og sammendrag kontrollert mot Princeton Universitys forskningsregister og PubMed-indeksering; ikke fulltekstgjennomgått.",
    "question": "Kan et radiodrama om konflikt og forsoning påvirke opplevde sosiale normer og atferd?",
    "method": "Ettårig felteksperiment i Rwanda som sammenlignet et forsoningsorientert radiodrama med et helserelatert program.",
    "finding": "Intervensjonen påvirket opplevde normer og enkelte former for sosial atferd, men ga lite endring i personlige overbevisninger. Studien skiller dermed mellom sosial normendring og privat holdningsendring.",
    "limits": "Resultatene er kontekstavhengige og fastslår ikke at medieintervensjoner alene skaper varig fred eller endrer alle holdninger. Normer, atferd og overbevisninger må måles separat.",
    "quiz": {
      "prompt": "Hva illustrerer forskjellen mellom endring i sosiale normer og personlige overbevisninger?",
      "options": [
        "At sosial atferd alltid er identisk med private holdninger.",
        "At atferd og opplevde forventninger kan endres uten tilsvarende endring i private overbevisninger.",
        "At forsoning automatisk følger av medieeksponering."
      ],
      "correct": 1,
      "feedback": [
        "Studien viser at disse utfallene kan være forskjellige.",
        "Dette er en sentral implikasjon av forsøket.",
        "En slik generell slutning er ikke dokumentert."
      ]
    }
  }
];}
  function researchLibraryCoreEntries(entries){return entries.filter(e=>["asch1956","tversky1974","loftus1974","roediger2006","osc2015"].includes(e.id));}
  function researchLibraryFilter(entries,query,field){
    const term=String(query||"").trim().toLocaleLowerCase("nb");
    return entries.filter(e=>(field==="all"||e.field===field)&&(!term||[e.title,e.authors,e.year,e.field,e.doi,e.question].join(" ").toLocaleLowerCase("nb").includes(term)));
  }
  function researchLibraryProgress(entries,answers){
    const score=entries.filter(e=>Object.hasOwn(answers,e.id)&&answers[e.id]===e.quiz.correct).length;
    return {score,total:entries.length,ready:entries.length>0&&score===entries.length};
  }
  function academyResearchLibraryExam(){return {
  "id": "research_library_v1",
  "research": "library_lab",
  "title": "Psykologisk forskningsbibliotek – grunnprøve",
  "questions": [
    {
      "prompt": "Hva undersøkte Asch i sine linjesammenligningsoppgaver?",
      "options": [
        "Sosial påvirkning på offentlige vurderinger.",
        "Effekten av søvn på hukommelse.",
        "Klinisk behandling av angst."
      ],
      "correct": 0,
      "feedback": [
        "Oppgaven var en sosial vurderingssituasjon.",
        "Det var ikke søvnforskning.",
        "Det var ikke en behandlingsstudie."
      ],
      "id": "research_library_1",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hva bør man undersøke før en offentlig tilpasning til flertallet tolkes som endret privat tro?",
      "options": [
        "Bare deltakerens alder.",
        "Et separat mål på privat vurdering.",
        "Om artikkelen er gammel."
      ],
      "correct": 1,
      "feedback": [
        "Alder avgjør ikke dette skillet.",
        "Det trengs relevant evidens for privat overbevisning.",
        "Alder på artikkelen løser ikke måleproblemet."
      ],
      "id": "research_library_2",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hva er representativitet, tilgjengelighet og forankring i Tversky og Kahnemans artikkel?",
      "options": [
        "Tre kliniske diagnoser.",
        "Tre former for randomisering.",
        "Heuristikker brukt i vurderinger under usikkerhet."
      ],
      "correct": 2,
      "feedback": [
        "Begrepene er ikke diagnoser.",
        "De beskriver vurderingsprosesser.",
        "Dette er riktig faglig kategori."
      ],
      "id": "research_library_3",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hva var den sentrale variasjonen i Loftus og Palmers spørsmål etter filmvisning?",
      "options": [
        "Spørsmålets ordlyd.",
        "Deltakerens diagnose.",
        "Forskerens alder."
      ],
      "correct": 0,
      "feedback": [
        "Ordlyden ble variert.",
        "Dette var ikke en diagnoseoppgave.",
        "Alder var ikke den sentrale manipulasjonen."
      ],
      "id": "research_library_4",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hvorfor kan man ikke automatisk tolke enhver ordlydseffekt som endring av et minnespor?",
      "options": [
        "Fordi ord aldri påvirker rapportering.",
        "Fordi ulike respons- og hukommelsesprosesser kan gi samme observerte svar.",
        "Fordi minnet ikke kan undersøkes empirisk."
      ],
      "correct": 1,
      "feedback": [
        "Ordlyd kan påvirke rapporten.",
        "Mekanismen trenger diskriminerende evidens.",
        "Hukommelse kan undersøkes med ulike metoder."
      ],
      "id": "research_library_5",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hva kjennetegnet resultatet hos Roediger og Karpicke på de forsinkede prøvene?",
      "options": [
        "Gjenlesing var best i alle betingelser.",
        "Det ble ikke gjort forsinkede prøver.",
        "Tidligere gjenhentingsøving ga bedre gjenkalling enn gjenlesing i de undersøkte betingelsene."
      ],
      "correct": 2,
      "feedback": [
        "Resultatet var tidsavhengig.",
        "Forsinkelse inngikk i designet.",
        "Dette beskriver hovedfunnet uten universalisering."
      ],
      "id": "research_library_6",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hva var en sentral del av Open Science Collaborations prosjekt i 2015?",
      "options": [
        "Replikere 100 tidligere studier fra tre psykologitidsskrifter.",
        "Undersøke alle publiserte studier i psykologi.",
        "Måle individuelle kliniske diagnoser."
      ],
      "correct": 0,
      "feedback": [
        "Prosjektet hadde et avgrenset studieutvalg.",
        "Det var ikke en fullstendig telling av all forskning.",
        "Studier var analyseenheten."
      ],
      "id": "research_library_7",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hvorfor bør et forskningsbibliotek skille hovedfunn fra metodiske begrensninger?",
      "options": [
        "For å erstatte originalartiklene.",
        "For å unngå at et avgrenset funn generaliseres utover evidensen.",
        "For å velge bare positive funn."
      ],
      "correct": 1,
      "feedback": [
        "Biblioteket er en inngang til kilden.",
        "Dette er et sentralt prinsipp for evidensvurdering.",
        "Seleksjon etter resultat gir skjevhet."
      ],
      "id": "research_library_8",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    },
    {
      "prompt": "Hva gir en DOI for en forskningsartikkel?",
      "options": [
        "Garanti for at resultatet er sant.",
        "Bevis på vellykket replikasjon.",
        "En vedvarende identifikator for det registrerte forskningsobjektet."
      ],
      "correct": 2,
      "feedback": [
        "Identifikasjon er ikke sannhetsgaranti.",
        "Replikasjon må undersøkes separat.",
        "DOI støtter entydig referanse."
      ],
      "id": "research_library_9",
      "module_id": "metode",
      "stage": "Forskningsbibliotek",
      "editorial_state": "draft_not_independently_reviewed"
    }
  ]
};}
  function academyResearchLibraryStatus(theory,modules,sessions,exam){
    const qs=exam?.questions||[],ids=new Set(modules.map(m=>m.id));
    const available=exam?.id==="research_library_v1"&&exam.research==="library_lab"&&qs.length===9&&new Set(qs.map(q=>q.id)).size===9&&qs.every(q=>ids.has(q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
    const unlocked=available&&theory?.passed===true;
    const signature=JSON.stringify(qs.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
    const passed=unlocked&&Array.isArray(sessions)&&sessions.some(r=>r?.type==="academy_exam_pass"&&r.source_id===exam.id&&r.exam_signature===signature&&r.score===9&&r.total===9);
    return {available,unlocked,passed,total:qs.length};
  }
  function getAcademyResearchLibraryStatus(){return academyResearchLibraryStatus(getAcademyResearchTheoryStatus(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]),academyResearchLibraryExam());}
  function renderAcademyResearchLibrary(){
    const state=getAcademyResearchLibraryStatus(),entries=researchLibraryEntries(),core=researchLibraryCoreEntries(entries);
    setActiveSection("academy","academy");
    const answers=Object.create(null),fields=[...new Set(entries.map(e=>e.field))];
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-library-detail><h3>Psykologisk forskningsbibliotek</h3><p>Åpent fagbibliotek med historiske forskningsarbeider og metodekritikk. Referatene er faglige undervisningsutkast basert på tilgjengelige kildeopplysninger, ikke en systematisk litteraturgjennomgang eller fulltekstverifisering.</p><label for="rlb-query">Søk etter forsker, studie, tema, år eller DOI</label><input type="search" id="rlb-query" data-rlb-query><label for="rlb-field">Fagområde</label><select id="rlb-field" data-rlb-field><option value="all">Alle fagområder</option>${fields.map(f=>`<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join("")}</select><p data-rlb-count role="status"></p><div data-rlb-entries></div><p data-rlb-progress role="status"></p><button type="button" class="psychology-room-primary" data-rlb-exam disabled>Start bibliotekets grunnprøve →</button><p>${state.unlocked?"De fem opprinnelige grunnartiklenes oppgaver må besvares riktig i dette besøket. Nye bibliotekoppgaver er frivillig fordypning.":"Biblioteket er åpent; grunnprøven låses opp etter teoriutviklingsprøven."} Ingen øvingsvalg lagres.</p>${state.passed?'<p data-rlb-proof>Internt forskningsbibliotekmerke oppnådd · 9 av 9 riktige. Ikke akkreditert.</p>':""}</article>`));
    bindBack();const get=k=>document.querySelector("[data-rlb-"+k+"]"),open=new Set();
    function gate(){const r=researchLibraryProgress(entries,answers),base=researchLibraryProgress(core,answers);get("progress").textContent=r.score+" av "+r.total+" artikkeloppgaver riktige. Grunnprøvens forberedelse: "+base.score+" av "+base.total+" grunnartikler.";get("exam").disabled=!(state.unlocked&&base.total===5&&base.ready);}
    function show(){
      const rows=researchLibraryFilter(entries,get("query").value,get("field").value);
      get("count").textContent=rows.length+" av "+entries.length+" forskningsarbeider.";
      get("entries").innerHTML=rows.map(e=>`<details data-rlb-entry="${e.id}" ${open.has(e.id)?"open":""}><summary><strong>${escapeHtml(e.authors)} (${e.year})</strong> · ${escapeHtml(e.field)}</summary><h4>${escapeHtml(e.title)}</h4><p>${escapeHtml(e.journal)} · DOI: ${escapeHtml(e.doi)}</p><p><strong>Forskningsspørsmål:</strong> ${escapeHtml(e.question)}</p><p><strong>Metode:</strong> ${escapeHtml(e.method)}</p><p><strong>Hovedfunn:</strong> ${escapeHtml(e.finding)}</p><p><strong>Begrensninger:</strong> ${escapeHtml(e.limits)}</p><p><a href="${escapeHtml(e.source)}" target="_blank" rel="noopener noreferrer">Originalreferanse / kildepost</a> · ${escapeHtml(e.verification)}</p><fieldset class="psychology-room-question" style="min-width:0"><legend>Artikkeloppgave</legend><p>${escapeHtml(e.quiz.prompt)}</p><div class="academy-grid">${e.quiz.options.map((o,i)=>`<button type="button" class="psychology-room-list-item" data-rlb-id="${e.id}" data-rlb-choice="${i}" aria-pressed="${answers[e.id]===i}">${escapeHtml(o)}</button>`).join("")}</div><p aria-live="polite">${Object.hasOwn(answers,e.id)?escapeHtml(e.quiz.feedback[answers[e.id]]):""}</p></fieldset></details>`).join("")||"<p>Ingen treff. Prøv et annet søk.</p>";
      get("entries").querySelectorAll("[data-rlb-entry]").forEach(d=>d.addEventListener("toggle",()=>{if(d.open)open.add(d.dataset.rlbEntry);else open.delete(d.dataset.rlbEntry);}));
      get("entries").querySelectorAll("[data-rlb-choice]").forEach(b=>b.addEventListener("click",()=>{answers[b.dataset.rlbId]=Number(b.dataset.rlbChoice);open.add(b.dataset.rlbId);show();}));gate();
    }
    get("query").addEventListener("input",show);get("field").addEventListener("change",show);
    get("exam").addEventListener("click",()=>{if(!get("exam").disabled)renderAcademyExam(academyResearchLibraryExam(),"research-library");});show();
  }
  function researchExamUnlocked(exam){
    if(exam.research==="library_lab")return exam.id===academyResearchLibraryExam().id&&getAcademyResearchLibraryStatus().unlocked;
    if(exam.research==="theory_lab")return exam.id===academyResearchTheoryExam().id&&getAcademyResearchTheoryStatus().unlocked;
    if(exam.research==="philosophy_lab")return exam.id===academyResearchPhilosophyExam().id&&getAcademyResearchPhilosophyStatus().unlocked;
    if(exam.research==="critical_lab")return exam.id===academyResearchCriticalExam().id&&getAcademyResearchCriticalStatus().unlocked;
    if(exam.research==="simulation_lab")return exam.id===academyResearchSimulationExam().id&&getAcademyResearchSimulationStatus().unlocked;
    if(exam.research==="design_lab")return exam.id===academyResearchDesignExam().id&&getAcademyResearchDesignStatus().unlocked;
    if(exam.research==="studio_lab")return exam.id===academyResearchStudioExam().id&&getAcademyResearchStudioStatus().unlocked;
    if(exam.research==="publication_lab")return exam.id===academyResearchPublicationExam().id&&getAcademyResearchPublicationStatus().unlocked;
    if(exam.research==="meta_lab")return exam.id===academyResearchMetaExam().id&&getAcademyResearchMetaStatus().unlocked;
    if(exam.research==="bayes_lab")return exam.id===academyResearchBayesExam().id&&getAcademyResearchBayesStatus().unlocked;
    if(exam.research==="replication_lab")return exam.id===academyResearchReplicationExam().id&&getAcademyResearchReplicationStatus().unlocked;
    if(exam.research==="causal_lab")return exam.id===academyResearchCausalExam().id&&getAcademyResearchCausalStatus().unlocked;
    if(exam.research==="psychometrics_lab")return exam.id===academyResearchPsychometricsExam().id&&getAcademyResearchPsychometricsStatus().unlocked;
    if(exam.research==="mixed_methods")return exam.id===academyResearchMixedExam().id&&getAcademyResearchMixedStatus().unlocked;
    if(exam.research==="qualitative_lab")return exam.id===academyResearchQualitativeExam().id&&getAcademyResearchQualitativeStatus().unlocked;
    if(exam.research==="analysis_workshop")return exam.id===academyResearchAnalysisExam().id&&getAcademyResearchAnalysisStatus().unlocked;
    if(exam.research==="advanced_lab")return exam.id===academyResearchLabExam().id&&getAcademyResearchLabStatus().unlocked;
    if(exam.research==="capstone")return exam.id===academyResearchCapstone().id&&getAcademyResearchCapstoneStatus().unlocked;
    return getAcademyResearchStatus().some(r=>r.examId===exam.id&&r.unlocked);
  }
  function renderAcademyResearchCapstone(){
    const state=getAcademyResearchCapstoneStatus(),exam=academyResearchCapstone();
    if(!state.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-capstone-detail><h3>Avsluttende forskningsprosjekt</h3><p>Undervisningsutkast. Alle deltakere, data og resultater er oppdiktet; ingen faktisk datainnsamling eller publisering.</p><h4>Prosjekt: aktiv gjenhenting og hukommelse</h4><p>Du følger en sammenhengende simulering fra problemstilling, design og etikk til analyse, litteratursyntese, fagfellekritikk og rapportering. Tallene er konstruerte og endres ikke av valgene dine.</p><h4>Prosjektets 12 beslutninger</h4><ol>${exam.questions.map(q=>`<li>${escapeHtml(q.stage)}</li>`).join("")}</ol><p>12 av 12 riktige kreves. Bare beståttstatus lagres i det eksisterende prøvearkivet.</p><button type="button" class="psychology-room-primary" data-research-capstone-start>${state.passed?"Repeter sluttprosjekt →":"Start sluttprosjekt →"}</button>${state.passed?`<details data-research-capstone-proof><summary>Vis samlet forskningskompetansebevis</summary><p>8 av 8 emneprøver (40 riktige) og sluttprosjektet (12 av 12 riktige). Internt lokalt læringsbevis, ikke identitetsverifisert eller akkreditert, ingen forskergrad eller klinisk kvalifikasjon.</p></details>`:""}</article>`));
    bindBack();
    document.querySelector("[data-research-capstone-start]")?.addEventListener("click",()=>renderAcademyExam(exam,"research-capstone"));
  }
  function getAcademyResearchStatus(){return academyResearchStatus(academyResearchCurriculum(),dataCache?.academyModules||[],readJson(STORAGE_KEYS.sessions,[]));}
  function renderAcademyResearch(){
    setActiveSection("academy","academy");
    const rows=getAcademyResearchStatus(),capstone=getAcademyResearchCapstoneStatus(),lab=getAcademyResearchLabStatus(),analysis=getAcademyResearchAnalysisStatus(),qualitative=getAcademyResearchQualitativeStatus(),mixed=getAcademyResearchMixedStatus(),psychometrics=getAcademyResearchPsychometricsStatus(),causal=getAcademyResearchCausalStatus(),replication=getAcademyResearchReplicationStatus(),bayes=getAcademyResearchBayesStatus(),meta=getAcademyResearchMetaStatus(),publication=getAcademyResearchPublicationStatus(),studio=getAcademyResearchStudioStatus(),design=getAcademyResearchDesignStatus(),simulation=getAcademyResearchSimulationStatus(),critical=getAcademyResearchCriticalStatus(),philosophy=getAcademyResearchPhilosophyStatus(),theory=getAcademyResearchTheoryStatus(),library=getAcademyResearchLibraryStatus();
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro" data-research-academy><h3>Psykologisk forskningsakademi</h3><p>Lær å formulere, undersøke og kritisk vurdere forskningsspørsmål. Øvelsene bruker bare konstruerte situasjoner og tall. Dette er et internt selvstudium, ikke en forskergrad eller klinisk kvalifikasjon.</p><p data-research-progress>${rows.filter(r=>r.passed).length} av ${rows.length} pilotemner bestått</p><progress aria-label="Forskningsmerker" max="${rows.length||1}" value="${rows.filter(r=>r.passed).length}"></progress><p>Alle åtte planlagte emner inngår i piloten. Bestå emneprøvene i rekkefølge for å oppnå alle åtte interne forskningsmerker.</p></section><div class="academy-grid">${rows.map(r=>`<button type="button" class="psychology-room-list-item academy-module" data-research-course="${escapeHtml(r.id)}" ${r.unlocked?"":"disabled"}>${academyAtlasInsignia(0,r.rank,r.passed)}<strong>${r.rank} · ${escapeHtml(r.title)}</strong><span>${r.passed?"Forskningsmerke oppnådd":r.unlocked?"Tilgjengelig":"Låst – bestå forrige emne"}</span></button>`).join("")}</div><section class="psychology-room-section" data-research-capstone><h4>Avsluttende forskningsprosjekt</h4><p>${capstone.passed?"Samlet kompetansebevis oppnådd":capstone.unlocked?"Alle åtte emner bestått – sluttprosjektet er tilgjengelig":"Låst – bestå alle åtte emneprøver først"}</p><button type="button" class="psychology-room-primary" data-open-research-capstone ${capstone.unlocked?"":"disabled"}>${capstone.passed?"Vis sluttprosjekt og kompetansebevis →":"Åpne sluttprosjekt →"}</button></section><section class="psychology-room-section" data-research-lab><h4>Avansert forskningslaboratorium</h4><p>${lab.passed?"Laboratoriemerke oppnådd":lab.unlocked?"Tilgjengelig som frivillig videre fordypning":"Låst – bestå sluttprosjektet først"}</p><button type="button" class="psychology-room-primary" data-open-research-lab ${lab.unlocked?"":"disabled"}>Åpne forskningslaboratoriet →</button></section><section class="psychology-room-section" data-research-analysis><h4>Statistisk analyseverksted</h4><p>${analysis.passed?"Analysemerke oppnådd":analysis.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå laboratorieprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-analysis ${analysis.unlocked?"":"disabled"}>Åpne analyseverkstedet →</button></section><section class="psychology-room-section" data-research-qualitative><h4>Kvalitativt forskningslaboratorium</h4><p>${qualitative.passed?"Kvalitativt forskningsmerke oppnådd":qualitative.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå analyseprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-qualitative ${qualitative.unlocked?"":"disabled"}>Åpne kvalitativt laboratorium →</button></section><section class="psychology-room-section" data-research-mixed><h4>Mixed Methods-laboratorium</h4><p>${mixed.passed?"Mixed Methods-merke oppnådd":mixed.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå kvalitativ metodeprøve først"}</p><button type="button" class="psychology-room-primary" data-open-research-mixed ${mixed.unlocked?"":"disabled"}>Åpne Mixed Methods →</button></section><section class="psychology-room-section" data-research-psychometrics><h4>Psykometrisk forskningslaboratorium</h4><p>${psychometrics.passed?"Psykometrimerke oppnådd":psychometrics.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå Mixed Methods-prøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-psychometrics ${psychometrics.unlocked?"":"disabled"}>Åpne psykometrilaboratoriet →</button></section><section class="psychology-room-section" data-research-causal><h4>Kausalitet og vitenskapelige forklaringsmodeller</h4><p>${causal.passed?"Kausalitetsmerke oppnådd":causal.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå psykometriprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-causal ${causal.unlocked?"":"disabled"}>Åpne kausalitetslaboratoriet →</button></section><section class="psychology-room-section" data-research-replication><h4>Replikasjon og åpen vitenskap</h4><p>${replication.passed?"Replikasjonsmerke oppnådd":replication.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå kausalitetsprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-replication ${replication.unlocked?"":"disabled"}>Åpne replikasjonslaboratoriet →</button></section><section class="psychology-room-section" data-research-bayes><h4>Bayesiansk forskningslaboratorium</h4><p>${bayes.passed?"Bayes-merke oppnådd":bayes.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå replikasjonsprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-bayes ${bayes.unlocked?"":"disabled"}>Åpne Bayes-laboratoriet →</button></section><section class="psychology-room-section" data-research-meta><h4>Metaanalytisk forskningslaboratorium</h4><p>${meta.passed?"Metaanalysemerke oppnådd":meta.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå Bayes-prøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-meta ${meta.unlocked?"":"disabled"}>Åpne metaanalyselaboratoriet →</button></section><section class="psychology-room-section" data-research-publication><h4>Vitenskapelig publiseringsakademi</h4><p>${publication.passed?"Publiseringsmerke oppnådd":publication.unlocked?"Tilgjengelig som videre fordypning":"Låst – bestå metaanalyseprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-publication ${publication.unlocked?"":"disabled"}>Åpne publiseringsakademiet →</button></section><section class="psychology-room-section" data-research-studio><h4>Forskerstudioet</h4><p>${studio.passed?"Forskerstudioets kompetansebevis oppnådd":studio.unlocked?"Tilgjengelig som integrert forskningsprosjekt":"Låst – bestå publiseringsprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-studio ${studio.unlocked?"":"disabled"}>Åpne Forskerstudioet →</button></section><section class="psychology-room-section" data-research-design><h4>Selvstendig forskningsdesign</h4><p>${design.passed?"Forskningsdesignmerke oppnådd":design.unlocked?"Tilgjengelig – velg egen øvingsprotokoll":"Låst – bestå Forskerstudioets prøve først"}</p><button type="button" class="psychology-room-primary" data-open-research-design ${design.unlocked?"":"disabled"}>Åpne forskningsdesign →</button></section><section class="psychology-room-section" data-research-simulation><h4>Statistisk simuleringslaboratorium</h4><p>${simulation.passed?"Simuleringsmerke oppnådd":simulation.unlocked?"Tilgjengelig – sammenlign statistisk styrke":"Låst – bestå forskningsdesignprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-simulation ${simulation.unlocked?"":"disabled"}>Åpne simuleringslaboratoriet →</button></section><section class="psychology-room-section" data-research-critical><h4>Forskningskritisk laboratorium</h4><p>${critical.passed?"Forskningskritisk merke oppnådd":critical.unlocked?"Tilgjengelig – undersøk seleksjon og fagfellekritikk":"Låst – bestå simuleringsprøven først"}</p><button type="button" class="psychology-room-primary" data-open-research-critical ${critical.unlocked?"":"disabled"}>Åpne forskningskritisk laboratorium →</button></section><section class="psychology-room-section" data-research-philosophy><h4>Vitenskapsteoretisk forskningslaboratorium</h4><p>${philosophy.passed?"Vitenskapsteorimerke oppnådd":philosophy.unlocked?"Tilgjengelig – prøv konkurrerende forklaringsmodeller":"Låst – bestå forskningskritisk prøve først"}</p><button type="button" class="psychology-room-primary" data-open-research-philosophy ${philosophy.unlocked?"":"disabled"}>Åpne vitenskapsteoretisk laboratorium →</button></section><section class="psychology-room-section" data-research-theory><h4>Psykologisk teoriutviklingslaboratorium</h4><p>${theory.passed?"Teoriutviklingsmerke oppnådd":theory.unlocked?"Tilgjengelig – bygg og prøv teoretiske modeller":"Låst – bestå vitenskapsteoretisk prøve først"}</p><button type="button" class="psychology-room-primary" data-open-research-theory ${theory.unlocked?"":"disabled"}>Åpne teoriutviklingslaboratorium →</button></section><section class="psychology-room-section" data-research-library><h4>Psykologisk forskningsbibliotek</h4><p>${library.passed?"Forskningsbibliotekmerke oppnådd":library.unlocked?"Åpent bibliotek og tilgjengelig grunnprøve":"Åpent bibliotek – grunnprøven krever teoriutviklingsmerket"}</p><button type="button" class="psychology-room-primary" data-open-research-library>Åpne forskningsbiblioteket →</button></section>`));
    bindBack();
    document.querySelector("[data-open-research-library]")?.addEventListener("click",renderAcademyResearchLibrary);
    document.querySelector("[data-open-research-theory]")?.addEventListener("click",renderAcademyResearchTheory);
    document.querySelector("[data-open-research-philosophy]")?.addEventListener("click",renderAcademyResearchPhilosophy);
    document.querySelector("[data-open-research-critical]")?.addEventListener("click",renderAcademyResearchCritical);
    document.querySelector("[data-open-research-simulation]")?.addEventListener("click",renderAcademyResearchSimulation);
    document.querySelector("[data-open-research-design]")?.addEventListener("click",renderAcademyResearchDesign);
    document.querySelector("[data-open-research-studio]")?.addEventListener("click",renderAcademyResearchStudio);
    document.querySelector("[data-open-research-publication]")?.addEventListener("click",renderAcademyResearchPublication);
    document.querySelector("[data-open-research-meta]")?.addEventListener("click",renderAcademyResearchMeta);
    document.querySelector("[data-open-research-bayes]")?.addEventListener("click",renderAcademyResearchBayes);
    document.querySelector("[data-open-research-replication]")?.addEventListener("click",renderAcademyResearchReplication);
    document.querySelector("[data-open-research-causal]")?.addEventListener("click",renderAcademyResearchCausal);
    document.querySelector("[data-open-research-psychometrics]")?.addEventListener("click",renderAcademyResearchPsychometrics);
    document.querySelector("[data-open-research-mixed]")?.addEventListener("click",renderAcademyResearchMixed);
    document.querySelector("[data-open-research-qualitative]")?.addEventListener("click",renderAcademyResearchQualitative);
    document.querySelector("[data-open-research-analysis]")?.addEventListener("click",renderAcademyResearchAnalysis);
    document.querySelector("[data-open-research-lab]")?.addEventListener("click",renderAcademyResearchLab);
    document.querySelector("[data-open-research-capstone]")?.addEventListener("click",renderAcademyResearchCapstone);
    document.querySelectorAll("[data-research-course]").forEach(b=>b.addEventListener("click",()=>renderAcademyResearchCourse(b.dataset.researchCourse)));
  }
  function renderAcademyResearchCourse(id){
    const c=academyResearchCurriculum().find(c=>c.id===id),state=getAcademyResearchStatus().find(r=>r.id===id);
    if(!c||!state?.unlocked){renderAcademyResearch();return;}
    setActiveSection("academy","academy");
    const route="research-course:"+id;
    const modules=c.modules.map(id=>findById(dataCache?.academyModules||[],id)).filter(Boolean);
    setContent(shell(backButton("research-academy")+`<article class="academy-lesson psychology-room-detail" data-research-course-detail><h3>${escapeHtml(c.title)}</h3><p>Undervisningsutkast – ikke uavhengig fagvurdert.</p><section><h4>Faglig innføring</h4>${c.lesson.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</section><section data-research-exercise><h4>Simulert forskningsøvelse</h4><p>${escapeHtml(c.exercise.scenario)}</p><div class="academy-grid">${c.exercise.choices.map((o,i)=>`<button type="button" class="psychology-room-list-item" data-research-choice="${i}" aria-pressed="false">${escapeHtml(o)}</button>`).join("")}</div><p data-research-outcome role="status"></p><p>Øvelsen lagrer ingen svar eller opplysninger.</p></section><section><h4>Tilknyttet pensum</h4>${modules.map(m=>`<button type="button" class="psychology-room-back" data-research-module="${escapeHtml(m.id)}">${escapeHtml(m.title)} →</button>`).join("")}</section><section><h4>Emneprøve</h4><p>Fem flervalgsoppgaver. Alle må være riktige for å åpne neste emne.</p><button type="button" class="psychology-room-primary" data-research-final>${state.passed?"Repeter bestått prøve →":"Start emneprøve →"}</button>${state.passed?`<details data-research-proof><summary>Vis internt forskningsmerke</summary><p>${escapeHtml(c.title)} · 5 av 5 riktige. Lokalt, ikke identitetsverifisert eller akkreditert.</p></details>`:""}</section></article>`));
    bindBack();
    document.querySelectorAll("[data-research-choice]").forEach(b=>b.addEventListener("click",()=>{
      const i=Number(b.dataset.researchChoice);document.querySelectorAll("[data-research-choice]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
      document.querySelector("[data-research-outcome]").textContent=c.exercise.outcomes[i]||"";
    }));
    document.querySelectorAll("[data-research-module]").forEach(b=>b.addEventListener("click",()=>{const m=findById(modules,b.dataset.researchModule);if(m)renderAcademyModule(m,route);}));
    document.querySelector("[data-research-final]")?.addEventListener("click",()=>renderAcademyExam(c.exam,route));
  }

  function academySpecializationDefinitions(){
    return [
  {
    "id": "cognitive",
    "title": "Kognitiv psykologi",
    "description": "Undersøk oppmerksomhet, arbeidsminne, persepsjon, beslutninger og bevissthet. Skille oppgaveprestasjon fra forklaringer om mentale prosesser.",
    "modules": [
      "fordypning_bevissthet",
      "fordypning_atferd",
      "fordypning_attribusjon"
    ],
    "projects": [
      "decision_lab",
      "mind_models"
    ]
  },
  {
    "id": "development",
    "title": "Utviklingspsykologi",
    "description": "Undersøk læring, motivasjon, tilknytning og identitetsutvikling over tid, med tydelig skille mellom utviklingsforløp og enkeltobservasjoner.",
    "modules": [
      "laring",
      "fordypning_tilknytning",
      "fordypning_identitet"
    ],
    "projects": [
      "learning_design",
      "development_paths"
    ]
  },
  {
    "id": "social",
    "title": "Sosialpsykologi",
    "description": "Analyser gruppeidentitet, konformitet, stigma, ensomhet og institusjonelle betingelser. Skill holdninger fra observerte handlinger og strukturelle konsekvenser.",
    "modules": [
      "fordypning_attribusjon",
      "sosial"
    ],
    "projects": [
      "group_dynamics",
      "access_belonging"
    ]
  },
  {
    "id": "personality",
    "title": "Personlighetspsykologi",
    "description": "Undersøk trekk, målemodeller, personlighetsfortolkninger og situasjonsavhengige handlinger. Skill valide trekkmålinger fra kategorisering og teorifortolkning.",
    "modules": [
      "fordypning_trekk",
      "fordypning_humanisme",
      "fordypning_identitet"
    ],
    "projects": [
      "measurement",
      "group_dynamics"
    ]
  },
  {
    "id": "clinical",
    "title": "Klinisk psykologi – akademisk fag",
    "description": "Analyser behandlingsmodeller, relasjon, forskningsbelegg, krisehjelp og organisering av tjenester. Løpet gir ingen klinisk kompetanse eller autorisasjon.",
    "modules": [
      "fordypning_klassifikasjon",
      "krise",
      "fordypning_sorg"
    ],
    "projects": [
      "therapy_evidence",
      "services_history",
      "safety_evidence",
      "recovery_study"
    ]
  },
  {
    "id": "methods",
    "title": "Forskningsmetode og vitenskapsteori",
    "description": "Undersøk måling, hypoteser, forsøksdesign, alternative forklaringer og teoriutvikling. Vurder hva data faktisk gir grunnlag for å konkludere om.",
    "modules": [
      "metode",
      "fordypning_psykoanalyse"
    ],
    "projects": [
      "measurement",
      "decision_lab",
      "learning_design",
      "daily_explanations"
    ]
  }
];
  }
  function academySpecializationStatus(definitions,modules,projects,completed,mastery){
    const moduleMap=new Map(modules.map(m=>[m.id,m])),projectMap=new Map(projects.map(p=>[p.id,p]));
    const valid=moduleMap.size===modules.length&&projectMap.size===projects.length&&new Set(definitions.map(d=>d.id)).size===definitions.length;
    if(!valid)return [];
    return definitions.map(d=>{
      const studies=d.projects.map(id=>projectMap.get(id));
      const moduleIds=[...new Set([...d.modules,...studies.flatMap(p=>p?.module_ids||[])])];
      const available=d.projects.length>0&&new Set(d.projects).size===d.projects.length&&studies.every(p=>p&&Array.isArray(p.module_ids)&&p.module_ids.length>0)&&moduleIds.length>0&&moduleIds.every(id=>moduleMap.has(id));
      const moduleRows=available?moduleIds.map(id=>({id,title:moduleMap.get(id).title,completed:completed.has(id)})):[];
      const studyRows=available?studies.map(p=>({id:p.id,title:p.title,mastered:mastery.some(m=>m.id===p.id&&m.mastered===true&&m.passed===true&&m.count===m.total&&m.total===p.module_ids.length)&&p.module_ids.every(id=>completed.has(id))})):[];
      const moduleCount=moduleRows.filter(m=>m.completed).length,studyCount=studyRows.filter(p=>p.mastered).length;
      return {id:d.id,title:d.title,description:d.description,available,modules:moduleRows,studies:studyRows,moduleCount,studyCount,eligible:available&&moduleCount===moduleRows.length&&studyCount===studyRows.length};
    });
  }
  function getAcademySpecializations(){
    return academySpecializationStatus(academySpecializationDefinitions(),dataCache?.academyModules||[],dataCache?.academyAdvanced||[],academyCompleted(),getAcademyAdvancedMastery());
  }

  function academySpecializationFinalExams(){
    return [
  {
    "id": "specialization_final_cognitive",
    "specialization": "cognitive",
    "title": "Kognitiv psykologi",
    "questions": [
      {
        "id": "cognitive_final_01",
        "module_id": "fordypning_arbeidsminne",
        "prompt": "Deltakere husker færre ord under samtidig muntlig telling enn under en like lang stille pause. Hvilken oppfølgingsbetingelse er mest informativ?",
        "options": [
          "Sammenlign muntlig telling med en oppgave som belaster visuospatial bearbeiding, og kontroller generell vanskelighetsgrad.",
          "Øk bare antall ord i tellebetingelsen.",
          "Bytt til en helt annen deltakergruppe uten sammenligningsbetingelse."
        ],
        "correct": 0,
        "feedback": [
          "Ulike typer samtidige oppgaver kan gi mer spesifikk evidens for arbeidsminnemodellen.",
          "Endret ordmengde sammenblander belastning og minnekrav.",
          "Gruppeskifte uten kontroll gir alternative forklaringer."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_02",
        "module_id": "fordypning_persepsjon",
        "prompt": "Et signal gjør én tolkning av et tvetydig bilde mer sannsynlig. Hvordan kan forskeren skille endret persepsjon fra endret svarstrategi?",
        "options": [
          "Tolke enhver endring i svarfordeling som endring i sanseinntrykk.",
          "Bruke flere responsmål og kontrollere hvordan forventningssignalet påvirker svarterskelen.",
          "Fjerne alle tvetydige stimuli og bare spørre om preferanse."
        ],
        "correct": 1,
        "feedback": [
          "Svarfordeling alene skiller ikke prosessene.",
          "Oppgaven kan påvirke både bearbeiding og valg av respons; flere indikatorer gir bedre grunnlag.",
          "Preferanse måler ikke nødvendigvis perseptuell tolkning."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_03",
        "module_id": "kognisjon",
        "prompt": "To grupper får ulike tilfeldige starttall før de anslår en ukjent størrelse. Gruppene svarer ulikt. Hva bør en replikasjon kontrollere?",
        "options": [
          "La hver gruppe velge sin egen informasjonskilde.",
          "Gi gruppen med høyere starttall mer tid og flere opplysninger.",
          "Identiske instrukser, tilfeldig fordeling og sammenlignbar informasjon om størrelsen, bortsett fra starttallet."
        ],
        "correct": 2,
        "feedback": [
          "Ulike informasjonskilder kan forklare anslagene.",
          "Tidsbruk og informasjonsmengde sammenblandes med starttallet.",
          "Kontroll av alternative forskjeller gjør ankervirkningen mer etterprøvbar."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_04",
        "module_id": "fordypning_bevissthet",
        "prompt": "En stimulus påvirker ordvalg, men deltakere kan ikke bruke informasjonen i en ny oppgave. Hva er den mest avgrensede slutningen?",
        "options": [
          "En oppgavespesifikk påvirkning er påvist, mens bred tilgjengelighet ikke er dokumentert.",
          "Global tilgjengelighet er bevist fordi ordvalget endres.",
          "Ingen bearbeiding har skjedd fordi overføring mangler."
        ],
        "correct": 0,
        "feedback": [
          "Lokal påvirkning og fleksibel bruk er ulike indikatorer.",
          "En enkelt effekt etablerer ikke bred tilgang.",
          "Ordvalgets endring er evidens for en form for bearbeiding."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_05",
        "module_id": "fordypning_atferd",
        "prompt": "Et tidligere belønnet valg vedvarer en stund etter at belønningen er fjernet. Hva bør undersøkes før det forklares med en ny mental mekanisme?",
        "options": [
          "Bare deltakerens forklaring etter forsøket.",
          "Læringshistorien, nåværende konsekvensbetingelser og separate prediksjoner om forventning.",
          "Anta at tidligere konsekvenser blir irrelevante umiddelbart."
        ],
        "correct": 1,
        "feedback": [
          "Selvrapport alene identifiserer ikke mekanismen.",
          "Tidligere læring og kognitive hypoteser kan gi konkurrerende eller utfyllende forklaringer.",
          "Fravær av ny belønning opphever ikke automatisk tidligere læring."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_06",
        "module_id": "fordypning_kognisjon",
        "prompt": "To modeller for problemløsning forutsier samme gjennomsnittlige treffrate. Hva kan gjøre en ny test mer diskriminerende?",
        "options": [
          "Samle flere data bare i betingelsen der modellene er enige.",
          "Velge modell etter hvor lett den er å forklare muntlig.",
          "Velge oppgaver der modellene på forhånd forutsier ulike feilprofiler eller responstider."
        ],
        "correct": 2,
        "feedback": [
          "Flere like prediksjoner gir ikke nødvendigvis skille.",
          "Formidlingsvennlighet er ikke empirisk evidens.",
          "Ulike prediksjoner gjør en reell sammenligning mulig."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_07",
        "module_id": "fordypning_attribusjon",
        "prompt": "Et team får vite at en kollega har oversett en beskjed. Noen får også vite at systemet varslet feil. Hva må måles for å undersøke attribusjon?",
        "options": [
          "Hvilken årsak deltakerne tilskriver hendelsen, separat fra den faktiske årsaken og vurderingen av kollegaen.",
          "Bare om deltakerne liker kollegaen.",
          "Antall tekniske feil på en annen arbeidsplass."
        ],
        "correct": 0,
        "feedback": [
          "Attribusjon gjelder årsaksforklaringer, ikke automatisk holdning eller faktiske årsaker.",
          "Sympati er ikke et direkte årsaksmål.",
          "Andre arbeidsplassdata sier ikke hvilke forklaringer deltakerne gir."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_08",
        "module_id": "fordypning_emosjoner",
        "prompt": "En instruksjon om revurdering endrer selvrapportert uro, men ikke synlig uttrykk. Hva er best begrunnet?",
        "options": [
          "Uroen kan ikke ha endret seg når uttrykket er likt.",
          "Ulike emosjonsindikatorer kan endres forskjellig; strategiens virkning må avgrenses til de målte utfallene.",
          "Alle emosjonsprosesser er endret fordi selvrapporten endres."
        ],
        "correct": 1,
        "feedback": [
          "Uendret uttrykk motbeviser ikke endret opplevelse.",
          "Selvrapport og uttrykk må ikke likestilles.",
          "En enkelt indikator gir ikke dekning for alle prosesser."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_09",
        "module_id": "fordypning_humanisme",
        "prompt": "En oppgave utføres oftere etter endret tilbakemelding. Intervjuer viser at noen opplever større mening, andre ikke. Hvordan kan studien syntetiseres?",
        "options": [
          "Bruk deltakelsesfrekvens som fullstendig mål på opplevd mening.",
          "Avvis observerbar atferd fordi intervjuene er forskjellige.",
          "Undersøk handlingsfrekvens, betingelser og opplevd mening separat, og test hvordan de henger sammen."
        ],
        "correct": 2,
        "feedback": [
          "Deltakelse kan øke uten økt mening.",
          "Ulike erfaringer gjør ikke atferdsdata ugyldige.",
          "Atferds- og erfaringsdata kan belyse ulike nivåer av samme situasjon."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "cognitive_final_10",
        "module_id": "fordypning_psykoanalyse",
        "prompt": "En fortolkning av glemt materiale foreslår ubevisst konflikt. En konkurrerende forklaring viser til tidspress. Hva kreves for å sammenligne dem?",
        "options": [
          "Spesifisere etterprøvbare prediksjoner for begge forklaringer og kontrollere oppmerksomhetskrav.",
          "Bruke glemselen som bekreftelse på begge forklaringer uten videre testing.",
          "Velge forklaring ut fra forskerens personlige preferanse."
        ],
        "correct": 0,
        "feedback": [
          "Konkurrerende mekanismer trenger selvstendig evidens.",
          "Samme observasjon kan passe flere forklaringer.",
          "Preferanse kan ikke avgjøre empiriske spørsmål."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      }
    ]
  },
  {
    "id": "specialization_final_development",
    "specialization": "development",
    "title": "Utviklingspsykologi",
    "questions": [
      {
        "id": "development_final_01",
        "module_id": "laring",
        "prompt": "Elever får enten gjenhentingsøving eller gjenlesing. Begge presterer likt straks etter undervisning. Hva er en relevant ny måling?",
        "options": [
          "Bare elevenes vurdering av hvor lett undervisningen føltes.",
          "En forsinket kunnskapsprøve med sammenlignbare oppgaver og lik tilgang til ekstra øving.",
          "En umiddelbar prøve med helt andre læringsmål."
        ],
        "correct": 1,
        "feedback": [
          "Opplevd letthet måler ikke alene retensjon.",
          "Forsinket prestasjon kan skille retensjon fra umiddelbar prestasjon.",
          "Andre læringsmål gjør sammenligningen uklar."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_02",
        "module_id": "fordypning_sosial_laring",
        "prompt": "En elev kan beskrive en demonstrert strategi, men velger en kjent strategi når oppgaven blir vanskelig. Hva bør forskeren skille?",
        "options": [
          "Anta at strategien ikke er lært fordi den ikke velges.",
          "Tolke den kjente strategien som bevis på lav generell intelligens.",
          "Tilegnet kunnskap, mestringsforventning og faktisk strategivalg."
        ],
        "correct": 2,
        "feedback": [
          "Manglende bruk er ikke alene evidens for manglende læring.",
          "Enkeltvalg gir ikke grunnlag for en generell evnevurdering.",
          "Tilegnelse og utførelse kan avvike under ulike betingelser."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_03",
        "module_id": "fordypning_motivasjon",
        "prompt": "To kurs gir like høye resultater. I det ene får deltakerne velge fremgangsmåte. Hvordan undersøkes en hypotese om autonomi?",
        "options": [
          "Måle opplevd valgfrihet og eierskap, samt senere frivillig engasjement, separat fra testresultatet.",
          "Bruke lik testscore som bevis på lik motivasjon.",
          "Anta at ethvert valg oppleves autonomt."
        ],
        "correct": 0,
        "feedback": [
          "Autonomistøtte og prestasjon er ulike konstruksjoner.",
          "Lik prestasjon kan skjule ulik motivasjon.",
          "Et formelt valg garanterer ikke opplevd autonomi."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_04",
        "module_id": "fordypning_tilknytning",
        "prompt": "I flere naturlige lekesituasjoner varierer barns utforskning med hvor tilgjengelig en kjent voksen er. Hva bør studien unngå?",
        "options": [
          "Å registrere utforskning og nærhetssøking separat.",
          "Å tilordne en stabil tilknytningskategori ut fra isolerte lekesituasjoner.",
          "Å vurdere om leken er kjent eller ny."
        ],
        "correct": 1,
        "feedback": [
          "Separate indikatorer er faglig relevante.",
          "Tilknytningsklassifikasjon krever mer enn enkeltobservasjoner.",
          "Situasjonens nyhet kan være en relevant betingelse."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_05",
        "module_id": "fordypning_identitet",
        "prompt": "En ung voksen har valgt utdanningsretning, men undersøker fortsatt alternative livssyn. Hva er en presis tolkning i et identitetsutviklingsperspektiv?",
        "options": [
          "Én forpliktelse bestemmer automatisk identitetsstatus i alle livsområder.",
          "Utforskning i ett område opphever enhver tidligere forpliktelse.",
          "Utforskning og forpliktelse kan variere mellom livsområder."
        ],
        "correct": 2,
        "feedback": [
          "Utdanningsvalg avgjør ikke alle identitetsspørsmål.",
          "Utforskning og forpliktelse kan eksistere samtidig i ulike områder.",
          "Identitetsutvikling kan være domenespesifikk."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_06",
        "module_id": "fordypning_grupper",
        "prompt": "En student begynner i en ny forening og endrer samtidig utdanningsønsker. Hvordan testes en hypotese om gruppens betydning?",
        "options": [
          "Følge identifikasjon, nye relasjoner og utdanningsvalg over tid, med kontroll for relevante samtidige endringer.",
          "Anta årsak fordi begge endringer skjedde samme måned.",
          "Bruke medlemslisten som eneste mål på personlig identitetsutvikling."
        ],
        "correct": 0,
        "feedback": [
          "Tidsrekkefølge og alternative forklaringer må undersøkes.",
          "Samtidighet dokumenterer ikke årsak.",
          "Medlemskap måler ikke alene utforskning eller forpliktelse."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_07",
        "module_id": "laring",
        "prompt": "I en langtidsstudie faller flere deltakere med svake tidlige resultater fra. Hva betyr dette for tolkningen av senere gjennomsnitt?",
        "options": [
          "Det senere gjennomsnittet viser nødvendigvis individuell fremgang.",
          "Gjennomsnittet kan være påvirket av selektivt frafall; undersøk hvem som ble igjen.",
          "Frafall er irrelevant så lenge de gjenværende svarer på alle spørsmål."
        ],
        "correct": 1,
        "feedback": [
          "Et gruppesnitt viser ikke automatisk endring hos enkeltpersoner.",
          "Endret sammensetning kan gi et misvisende utviklingsmønster.",
          "Komplette svar fra gjenværende løser ikke selektivt frafall."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_08",
        "module_id": "fordypning_sosial_laring",
        "prompt": "Et kurs kombinerer en rollemodell med konsekvenser for egen utførelse. Hvordan kan bidragene skilles?",
        "options": [
          "Gi demonstrasjon og konsekvens bare samlet til én gruppe.",
          "Måle bare hvor fornøyde deltakerne var med kurset.",
          "Variere demonstrasjon og konsekvensbetingelser uavhengig og måle både tilegnelse og utførelse."
        ],
        "correct": 2,
        "feedback": [
          "Samlet variasjon identifiserer ikke hver komponent.",
          "Tilfredshet er ikke et mål på alle læringsprosesser.",
          "Uavhengig variasjon gjør bidrag og samspill etterprøvbart."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_09",
        "module_id": "fordypning_motivasjon",
        "prompt": "En lærer øker både valgfrihet og faglig støtte. Deltakerne blir mer utholdende. Hvilken konklusjon er best?",
        "options": [
          "Resultatet gjelder det samlede opplegget; separate bidrag krever egne sammenligninger.",
          "Valgfrihet alene er bevist som eneste årsak.",
          "Faglig støtte er irrelevant fordi valgfriheten økte."
        ],
        "correct": 0,
        "feedback": [
          "Samtidig endring gjør det vanskelig å isolere mekanismer.",
          "Ingen separat manipulasjon av valgfrihet er beskrevet.",
          "Støtte kan ha bidratt til utfallet."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "development_final_10",
        "module_id": "fordypning_tilknytning",
        "prompt": "Et forskningsopplegg skal undersøke hvordan trygg utforskning og observasjonslæring henger sammen. Hva er faglig og etisk egnet?",
        "options": [
          "Behandle enhver imitert handling som et tilknytningsmål.",
          "Observere vanlige, trygge lekesituasjoner og måle voksnes tilgjengelighet, demonstrasjoner og barnas handlinger særskilt.",
          "Bruke én kort observasjon til å klassifisere barn og forutsi hele utviklingen."
        ],
        "correct": 1,
        "feedback": [
          "Imitasjon og tilknytning er ikke samme begrep.",
          "Separate mål i etisk forsvarlige situasjoner kan belyse samspill.",
          "En kort observasjon kan ikke begrunne en omfattende utviklingsprognose."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      }
    ]
  },
  {
    "id": "specialization_final_social",
    "specialization": "social",
    "title": "Sosialpsykologi",
    "questions": [
      {
        "id": "social_final_01",
        "module_id": "sosial",
        "prompt": "I et forsøk følger 18 av 30 deltakere flertallet offentlig, men bare 8 av 30 når svarene er anonyme. Gruppene er tilfeldig fordelt. Hva er den mest avgrensede tolkningen?",
        "options": [
          "Alle som fulgte flertallet offentlig, endret sin private oppfatning.",
          "Anonyme svar er nødvendigvis upåvirket av gruppen.",
          "Svarenes offentlighet kan påvirke konformitet; forskjellen alene viser ikke om privat overbevisning har endret seg."
        ],
        "correct": 2,
        "feedback": [
          "Offentlig tilslutning er ikke et direkte mål på privat overbevisning.",
          "Sosial påvirkning kan forekomme også ved private svar.",
          "Resultatet belyser en situasjonsbetingelse, ikke hver enkelt deltakers motiv."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_02",
        "module_id": "fordypning_grupper",
        "prompt": "Et forsøk varierer både gruppetilhørighet og flertallsstørrelse. Flertallets størrelse har større virkning når det tilhører egen gruppe. Hva viser dette mønsteret?",
        "options": [
          "En mulig interaksjon mellom gruppetilhørighet og flertallsstørrelse i den undersøkte situasjonen.",
          "Flertallsstørrelsen har samme virkning uavhengig av gruppetilhørighet.",
          "Alle deltakerne har fått en ny varig personlighetsegenskap."
        ],
        "correct": 0,
        "feedback": [
          "Et samspill innebærer at virkningen av én betingelse varierer med den andre.",
          "Det beskrevne mønsteret er nettopp en forskjell i virkningen.",
          "En situasjonseffekt etablerer ikke varig trekkendring."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_03",
        "module_id": "fordypning_stigma",
        "prompt": "Et fiktivt opptakssystem krever ett ekstra dokument fra én sosial kategori. Ansatte rapporterer ingen negative holdninger. Hvilken undersøkelse er mest relevant for strukturelt stigma?",
        "options": [
          "Avslutte undersøkelsen fordi ansatte rapporterer nøytrale holdninger.",
          "Kartlegge hvordan regelen praktiseres, hvilke grupper den berører, og om den skaper dokumenterte forskjeller i adgang.",
          "Bruke ansattes gruppesympati som eneste mål på faktisk opptak."
        ],
        "correct": 1,
        "feedback": [
          "Fravær av negative utsagn utelukker ikke systematiske hindringer.",
          "Institusjonelle hindringer kan undersøkes uavhengig av uttrykte holdninger.",
          "Sympatimål kan ikke erstatte data om faktiske beslutninger."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_04",
        "module_id": "fordypning_ensomhet",
        "prompt": "En forening får dobbelt så mange ukentlige møteplasser, men deltakernes opplevde fortrolighet er uendret. Hvilken konklusjon er best?",
        "options": [
          "Alle deltakerne har blitt mindre ensomme fordi møteplassene er flere.",
          "Uendret fortrolighet beviser at ingen nye kontakter ble etablert.",
          "Kontaktmulighetene har økt, men det er ikke dokumentert bedring i den målte relasjonelle erfaringen."
        ],
        "correct": 2,
        "feedback": [
          "Antall møteplasser kan ikke erstatte ensomhetsmål.",
          "Uendret subjektiv erfaring utelukker ikke nye kontakter.",
          "Nettverksmuligheter og opplevd nærhet er forskjellige størrelser."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_05",
        "module_id": "fordypning_attribusjon",
        "prompt": "Observatører vurderer en medarbeiders feil etter å ha sett enten en kort eller en utfyllende situasjonsbeskrivelse. Hva må forskerne registrere for å skille attribusjon fra moralsk vurdering?",
        "options": [
          "Separate svar om tilskrevet årsak og om vurdering av handlingen eller personen.",
          "Bare en samlet skår for hvor negativt medarbeideren vurderes.",
          "Bare hvor mange ord situasjonsbeskrivelsen inneholder."
        ],
        "correct": 0,
        "feedback": [
          "Årsakstilskrivning og evaluering er forskjellige forskningsutfall.",
          "En samlet negativitetsskår skiller ikke forklaring fra vurdering.",
          "Tekstlengde viser ikke hvordan observatørene fortolker hendelsen."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_06",
        "module_id": "fordypning_medvirkning",
        "prompt": "En organisasjon registrerer at alle nye medlemmer har signert en deltakeravtale. Hvordan kan forskeren vurdere om medlemmene faktisk har innflytelse?",
        "options": [
          "Telle underskrifter og bruke antallet som fullstendig mål på medvirkning.",
          "Undersøke tilgjengelige alternativer, forståelse av informasjonen og dokumenterte spor av innflytelse over beslutninger.",
          "Spørre bare organisasjonens ledelse om hvor godt systemet fungerer."
        ],
        "correct": 1,
        "feedback": [
          "Underskrift dokumenterer ikke alene innflytelse eller forståelse.",
          "Reell deltakelse må undersøkes utover formell registrering.",
          "Ledelsens erfaringer kan ikke erstatte deltakernes perspektiver."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_07",
        "module_id": "fordypning_trekk",
        "prompt": "Personer med lignende skårer på et trekkmål endrer samarbeidsvalg etter tilfeldig gruppeinndeling. Hva er mest forsvarlig?",
        "options": [
          "Trekkmålet har dermed ingen validitet til noe formål.",
          "Gruppeinndelingen må ha endret deltakernes personlighet permanent.",
          "De målte trekkene er ikke en uttømmende forklaring; gruppesituasjonen kan bidra til variasjonen i valgene."
        ],
        "correct": 2,
        "feedback": [
          "Et situasjonsfunn avviser ikke all mulig bruk av et trekkmål.",
          "Endret valg dokumenterer ikke en permanent trekkendring.",
          "Individuelle forskjeller og situasjonsvirkninger kan eksistere samtidig."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_08",
        "module_id": "sosial",
        "prompt": "En forsker vil skille tilpasning til flertallet fra læring av informasjon som flertallet faktisk har. Hvilken sammenligning er mest informativ?",
        "options": [
          "Variere flertallets informasjonsgrunnlag og sosialt svarpress uavhengig, og undersøke senere private vurderinger.",
          "Gi alle grupper identisk svarpress og ulike helt uvedkommende oppgaver.",
          "Registrere bare hvor mange som gjentar flertallets svar."
        ],
        "correct": 0,
        "feedback": [
          "Uavhengig variasjon og private vurderinger kan belyse konkurrerende påvirkningsprosesser.",
          "Oppgaveforskjeller kan gjøre resultatene lite sammenlignbare.",
          "Samme offentlige svar kan ha ulike begrunnelser."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_09",
        "module_id": "fordypning_stigma",
        "prompt": "En undersøkelse av en ny møteplass intervjuer bare medlemmer som fullførte en krevende registrering. Hvilket problem er særlig viktig?",
        "options": [
          "Alle som ikke ble intervjuet, må ha opplevd nøyaktig samme stigma.",
          "Personer som ble hindret av registreringen kan være utelatt, slik at studien undervurderer barrierer for adgang.",
          "Utvalget er nødvendigvis representativt fordi medlemmene ble intervjuet grundig."
        ],
        "correct": 1,
        "feedback": [
          "Manglende data gir ikke grunnlag for å fastsette alle utelattes erfaringer.",
          "Seleksjon ved adgang kan begrense hvilke erfaringer datamaterialet representerer.",
          "Grundige intervjuer opphever ikke selektiv rekruttering."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "social_final_10",
        "module_id": "fordypning_grupper",
        "prompt": "Et inkluderingsprosjekt reduserer negative holdninger mellom to grupper, men forskjeller i tildelte verv vedvarer. Hva bør en videre studie undersøke?",
        "options": [
          "Bare den nye holdningsskåren, som bevis på at alle forskjeller er borte.",
          "Bare hvem som har verv, som direkte mål på hver enkelt persons holdninger.",
          "Både endringer i gruppeidentifikasjon og holdninger samt prosedyrer, beslutninger og faktiske muligheter for verv."
        ],
        "correct": 2,
        "feedback": [
          "Holdningsbedring dokumenterer ikke lik tilgang.",
          "Fordeling av verv identifiserer ikke uten videre individuelle holdninger.",
          "En syntese må holde psykologiske prosesser og institusjonelle konsekvenser analytisk atskilt."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      }
    ]
  },
  {
    "id": "specialization_final_personality",
    "specialization": "personality",
    "title": "Personlighetspsykologi",
    "questions": [
      {
        "id": "personality_final_01",
        "module_id": "fordypning_trekk",
        "prompt": "To personer skårer henholdsvis 49 og 51 på en kontinuerlig trekkdimensjon. Et skjema deler dem i hver sin kategori ved 50. Hva bør forskeren være særlig oppmerksom på?",
        "options": [
          "Kategorigrensen kan overdrive en liten forskjell; måleusikkerhet og begrunnelse for grensen må undersøkes.",
          "Personene tilhører nødvendigvis to naturlig atskilte personlighetstyper.",
          "En forskjell på to poeng har alltid samme praktiske betydning i alle sammenhenger."
        ],
        "correct": 0,
        "feedback": [
          "Kontinuerlige dimensjoner blir ikke naturlige kategorier bare ved at en grense innføres.",
          "Et administrativt skille dokumenterer ikke to naturlige typer.",
          "Betydningen av forskjellen avhenger av måling og formål."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_02",
        "module_id": "metode",
        "prompt": "Et nytt trekkspørreskjema gir svært like skårer ved gjentakelse, men skårene følger leseforståelsen tettere enn relevante trekkmål. Hva bør undersøkes?",
        "options": [
          "Om stabiliteten alene er nok til å bekrefte trekkfortolkningen.",
          "Om den tilsiktede tolkningen av skårene har validitetsproblemer til tross for stabilitet.",
          "Om instrumentet bør få høyere skårgrense for å gjøre validitet unødvendig."
        ],
        "correct": 1,
        "feedback": [
          "Stabile skårer er ikke tilstrekkelig validitetsevidens.",
          "Reliabilitet utelukker ikke at instrumentet systematisk måler noe annet enn tilsiktet.",
          "En grenseverdi løser ikke nødvendigvis et problem med måleinnhold."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_03",
        "module_id": "fordypning_klassifikasjon",
        "prompt": "To vurderere er enige om en personkategori, mens det underliggende trekkmålet viser stor variasjon innen kategorien. Hvilket skille er vesentlig?",
        "options": [
          "Høy enighet betyr at alle innen kategorien må ha identiske trekk.",
          "Variasjon innen gruppen beviser at vurdererne ikke fulgte samme regler.",
          "Enighet om kategoriregler sier ikke alene at kategorien representerer en homogen trekkgruppe."
        ],
        "correct": 2,
        "feedback": [
          "Kategorisamsvar innebærer ikke likhet på alle trekk.",
          "Vurderere kan være enige selv om gruppen er heterogen.",
          "Klassifikasjon og dimensjonsmåling besvarer ulike spørsmål."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_04",
        "module_id": "fordypning_trekk",
        "prompt": "En person viser et forholdsvis stabilt mønster i sosial aktivitet over mange uker, men er stille i et ukjent møte. Hvordan kan dette forstås i et trekkperspektiv?",
        "options": [
          "Trekk beskriver relativt stabile tendenser på tvers av observasjoner, ikke identisk handling i hver situasjon.",
          "Det stille møtet motbeviser hele det tidligere mønsteret.",
          "Den tidligere skåren gjør situasjonsinformasjonen overflødig."
        ],
        "correct": 0,
        "feedback": [
          "Stabilitet i en tendens er forenlig med situasjonsvariasjon.",
          "En enkelt observasjon kan ikke oppheve et helt observasjonsgrunnlag.",
          "Situasjonen kan bidra til å forklare den konkrete handlingen."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_05",
        "module_id": "fordypning_grupper",
        "prompt": "En forsker ønsker å vite om sammenhengen mellom ekstraversjon og deltakelse varierer med gruppens normer. Hvilket opplegg er best?",
        "options": [
          "Måle trekk bare etter oppgaven og anta at gruppen ikke påvirker svarene.",
          "Måle trekk før oppgaven, variere gruppenormer og analysere om sammenhengen med deltakelse endres mellom betingelser.",
          "Slå normer og trekk sammen til én skår før analysen."
        ],
        "correct": 1,
        "feedback": [
          "Tidsrekkefølgen blir uklar ved bare en etterfølgende måling.",
          "Separate mål og sammenlignbare situasjoner gjør en interaksjon etterprøvbar.",
          "En samleskår skjuler hvilke bidrag som undersøkes."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_06",
        "module_id": "fordypning_humanisme",
        "prompt": "Et prosjekt undersøker hvordan deltakere beskriver egne verdier og opplevd mening, samtidig som det registrerer trekkprofiler. Hvorfor kan begge datatypene være nyttige?",
        "options": [
          "Trekkprofiler gjør subjektive erfaringer metodisk irrelevante.",
          "Opplevd mening gir automatisk en fullstendig femfaktorprofil.",
          "Trekkprofiler kan beskrive individuelle tendenser, mens erfaringsdata belyser hvordan deltakerne forstår sitt eget liv."
        ],
        "correct": 2,
        "feedback": [
          "Trekkmåling er ikke en uttømmende beskrivelse av erfaring.",
          "Mening kan ikke uten videre oversettes til fem trekkdimensjoner.",
          "Perspektivene har ulike begreper og kan gi utfyllende kunnskap."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_07",
        "module_id": "fordypning_identitet",
        "prompt": "En person beskriver stabile interesser, men endrer utdanningsmessige forpliktelser etter langvarig utforskning. Hvilket skille er relevant?",
        "options": [
          "Relativt stabile personlighetstendenser og endring i identitetsforpliktelser må undersøkes med ulike mål.",
          "Enhver endret forpliktelse dokumenterer endring i alle personlighetstrekk.",
          "Stabile interesser innebærer at identitetsutviklingen har opphørt."
        ],
        "correct": 0,
        "feedback": [
          "Identitet og trekk er ikke samme konstruksjon.",
          "Et utdanningsvalg etablerer ikke en fullstendig trekkendring.",
          "Stabilitet på ett område utelukker ikke utvikling på et annet."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_08",
        "module_id": "sosial",
        "prompt": "Deltakere med ulike trekkprofiler viser like stor økning i offentlig tilslutning når svarene blir synlige for gruppen. Hva er best begrunnet?",
        "options": [
          "Trekkprofiler er identiske fordi svarendringen er like stor.",
          "En situasjonsvirkning er forenlig med individuelle forskjeller, selv om den målte økningen er lik mellom trekkgruppene.",
          "Offentlig svarendring beviser at privat overbevisning er lik hos alle."
        ],
        "correct": 1,
        "feedback": [
          "Lik endring kan oppstå fra ulike utgangsnivåer.",
          "Like situasjonsvirkninger innebærer ikke identiske personer eller utgangspunkt.",
          "Offentlig respons gir ikke fullstendig informasjon om privat vurdering."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_09",
        "module_id": "metode",
        "prompt": "Et trekkmål skal sammenlignes mellom to språkgrupper. Ett spørsmål forstås forskjellig i gruppene. Hva er den mest relevante metodiske oppfølgingen?",
        "options": [
          "Tolke alle skårforskjeller som reelle trekkforskjeller.",
          "Fjerne språkopplysninger fra datasettet slik at problemet forsvinner.",
          "Undersøke om spørsmålene og skårenes betydning er tilstrekkelig sammenlignbare før gruppesnitt tolkes."
        ],
        "correct": 2,
        "feedback": [
          "Språklige forskjeller kan påvirke skårene uavhengig av trekket.",
          "Å fjerne variabelen løser ikke et problem med instrumentet.",
          "Målesammenlignbarhet er nødvendig for en begrunnet sammenligning av trekk."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "personality_final_10",
        "module_id": "fordypning_trekk",
        "prompt": "Et forskningsprogram vil forene trekkperspektiver, gruppeprosesser og subjektiv selvforståelse. Hvilken strategi gir den mest etterprøvbare syntesen?",
        "options": [
          "Definere separate mål for trekk, situasjon og erfaring, og teste på forhånd spesifiserte sammenhenger på tvers av flere situasjoner.",
          "Tolke alle observasjoner gjennom én samlet personlighetsetikett.",
          "Bruke én selvbeskrivelse som bevis for alle tre forklaringsnivåer."
        ],
        "correct": 0,
        "feedback": [
          "En syntese beholder begrepsskiller og gjør forbindelser mellom dem testbare.",
          "En etikett kan skjule alternative forklaringer.",
          "En enkelt selvbeskrivelse gir ikke evidens for alle mekanismer."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      }
    ]
  },
  {
    "id": "specialization_final_clinical",
    "specialization": "clinical",
    "title": "Klinisk psykologi – akademisk fag",
    "questions": [
      {
        "id": "clinical_final_01",
        "module_id": "helse",
        "prompt": "En fiktiv studie finner at søvn, arbeidsvilkår og opplevd mening samvarierer med en helseskår. Hva gir den biopsykososiale modellen grunnlag for å gjøre videre?",
        "options": [
          "Fastslå en bestemt årsak til helseutfallet hos hver deltaker.",
          "Formulere og teste avgrensede hypoteser om sammenhenger mellom de tre forklaringsnivåene.",
          "Slå alle variablene sammen og behandle dem som én klinisk diagnose."
        ],
        "correct": 1,
        "feedback": [
          "Samvariasjon alene fastslår ikke individuell årsak.",
          "Rammeverket organiserer flere forklaringsnivåer; data og design må underbygge hver hypotese.",
          "Ulike mål kan ikke uten videre gjøres til én diagnose."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_02",
        "module_id": "fordypning_kognitiv_terapi",
        "prompt": "To fiktive behandlingsgrupper får samme gjennomsnittlige bedring, men svært ulike frafallsrater. Hva må undersøkes før forskeren hevder at metodene er like effektive?",
        "options": [
          "Bare gjennomsnittet blant dem som fullførte, fordi likt gjennomsnitt beviser likeverdighet.",
          "Hvilken teori som er eldst, fordi dette avgjør behandlingseffekten.",
          "Usikkerheten rundt forskjellen, frafallets betydning og om analysen faktisk kan underbygge en påstand om likeverdighet."
        ],
        "correct": 2,
        "feedback": [
          "En sammenligning av fullførere kan være skjev.",
          "Teoriens alder fastslår ikke effekten.",
          "Lik observert bedring er ikke tilstrekkelig til å etablere likeverdighet; selektivt frafall kan påvirke resultatet."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_03",
        "module_id": "fordypning_allianse",
        "prompt": "I en studie blir samarbeidskvaliteten målt etter siste behandlingsøkt og samvarierer med bedring. Hvorfor er det vanskelig å fastslå at alliansen forårsaket bedringen?",
        "options": [
          "Bedring kan også påvirke vurderingen av alliansen; målinger underveis og alternative forklaringer må undersøkes.",
          "Allianse er uten betydning dersom den måles etter behandling.",
          "En positiv sammenheng beviser at samarbeidet var årsaken."
        ],
        "correct": 0,
        "feedback": [
          "Tidsrekkefølge og alternative mekanismer er avgjørende for en årsakspåstand.",
          "Sen måling kan være informativ, men har begrensninger.",
          "Korrelasjon fastslår ikke årsaksretningen."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_04",
        "module_id": "fordypning_klassifikasjon",
        "prompt": "To fiktive vurderere bruker samme regelverk og er enige i 95 prosent av tilfellene. Hva er den mest presise konklusjonen?",
        "options": [
          "Alle kategoriene er dermed vitenskapelig valide.",
          "Resultatet viser høy observert enighet i utvalget, men ikke alene at kategoriene eller slutningene er gyldige.",
          "De to vurdererne må ha brukt ulike definisjoner."
        ],
        "correct": 1,
        "feedback": [
          "Høy enighet kan også oppstå ved konsistent bruk av en mangelfull regel.",
          "Enighet og validitet er forskjellige kvalitetsdimensjoner.",
          "Resultatet gir ikke grunnlag for å fastslå at definisjonene er ulike."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_05",
        "module_id": "fordypning_sorg",
        "prompt": "En fiktiv deltaker gjenopptar hverdagsaktiviteter, men beskriver fortsatt savn. Hvordan kan dobbelprosessmodellen belyse dette?",
        "options": [
          "Savn beviser at gjenoppbyggingen ikke har startet.",
          "Hverdagsaktivitet viser at sorgen er avsluttet for godt.",
          "Tapsorienterte og gjenoppbyggingsorienterte prosesser kan eksistere side om side og variere over tid."
        ],
        "correct": 2,
        "feedback": [
          "Savn er forenlig med praktisk tilpasning.",
          "Aktivitet alene fastslår ikke at sorgen er slutt.",
          "Modellen åpner for veksling mellom ulike orienteringer uten obligatoriske faser."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_06",
        "module_id": "fordypning_kollektiv_krise",
        "prompt": "Etter en oppdiktet flom gjenåpnes tjenester, men enkelte berørte grupper deltar ikke i oppfølgingsundersøkelsen. Hva er særlig viktig i analysen?",
        "options": [
          "Skille organisatorisk gjenoppretting fra individuelle utfall, og vurdere hvem oppfølgingsdataene mangler.",
          "Bruke antall gjenåpnede tjenester som eneste mål på alle innbyggernes tilpasning.",
          "Anta at personer som ikke svarte, hadde samme forløp som dem som svarte."
        ],
        "correct": 0,
        "feedback": [
          "Samfunnsnivå, individnivå og selektivt frafall må behandles særskilt.",
          "Tjenestetilgang er ikke et fullstendig individmål.",
          "Manglende svar kan være systematisk og begrense generalisering."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_07",
        "module_id": "fordypning_tvangskontroll",
        "prompt": "En fiktiv tjenesteevaluering viser lavere rapportert stress etter praktisk støtte. Data om skadelige handlinger og faktisk sikkerhet mangler. Hva kan forskeren konkludere med?",
        "options": [
          "Redusert stress dokumenterer at alle skadelige handlinger har opphørt.",
          "Det målte stressutfallet er endret; det foreligger ikke tilstrekkelig grunnlag for en slutning om faktisk sikkerhet.",
          "Stressmålet fastslår hvem som har ansvar for handlingene."
        ],
        "correct": 1,
        "feedback": [
          "Lavere rapportert stress kan ikke erstatte sikkerhetsopplysninger.",
          "Subjektiv belastning, faktisk beskyttelse og ansvar er forskjellige spørsmål.",
          "En stressmåling avgjør ikke ansvar."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_08",
        "module_id": "fordypning_medvirkning",
        "prompt": "En tjeneste har høy andel gjennomførte oppfølgingsplaner. Brukerne forteller likevel at de sjelden fikk velge mellom alternativer. Hvilken slutning er best?",
        "options": [
          "Gjennomføring beviser at brukerne hadde full innflytelse.",
          "Brukernes erfaring viser at ingen plan ble gjennomført.",
          "Gjennomføringsgrad og reell medvirkning kan utvikle seg forskjellig og bør måles separat."
        ],
        "correct": 2,
        "feedback": [
          "En gjennomført plan dokumenterer ikke alene medvirkning.",
          "Erfaring med manglende innflytelse utelukker ikke gjennomføring.",
          "Kontinuitet og beslutningsinnflytelse er separate kvalitetsmål."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_09",
        "module_id": "fordypning_institusjoner",
        "prompt": "Et historisk arkiv inneholder en reformplan som lover verdig omsorg. Hvilke kilder kan styrke en undersøkelse av om idealet ble praktisert?",
        "options": [
          "Daterte praksisopplysninger, samtidige brukerberetninger og dokumentasjon av faktisk organisering, vurdert kildekritisk.",
          "Bare flere eksemplarer av den samme reformplanen.",
          "En moderne fagbok brukt som direkte dokumentasjon på tidligere erfaringer."
        ],
        "correct": 0,
        "feedback": [
          "Kilder til idealer må suppleres med kilder til praksis og erfaring.",
          "Gjengivelse av samme plan gir ikke uavhengig praksisevidens.",
          "En moderne fagbok dokumenterer ikke automatisk historiske forhold."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "clinical_final_10",
        "module_id": "fordypning_kriseintervensjon",
        "prompt": "En kommune innfører ett kontaktpunkt for krisehjelp. Ventetiden går ned, men videre oppfølging er uendret. Hvordan bør tiltaket vurderes?",
        "options": [
          "Som dokumentert bedring i alle dimensjoner av hjelpen.",
          "Som en endring i målt tilgjengelighet, med behov for separate vurderinger av sikkerhet, erfaring og tjenestekontinuitet.",
          "Som et tiltak uten noen virkning fordi oppfølgingen er uendret."
        ],
        "correct": 1,
        "feedback": [
          "Kortere ventetid fastslår ikke alle andre utfall.",
          "En tjenesteevaluering trenger flere tydelig avgrensede utfall.",
          "Uendret oppfølging opphever ikke en observert tilgjengelighetsendring."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      }
    ]
  },
  {
    "id": "specialization_final_methods",
    "specialization": "methods",
    "title": "Forskningsmetode og vitenskapsteori",
    "questions": [
      {
        "id": "methods_final_01",
        "module_id": "metode",
        "prompt": "Et instrument gir en stabil skår for hvert individ, men skåren avspeiler hovedsakelig en uvedkommende språkferdighet. Hvilken endring gir mest relevant validitetsevidens?",
        "options": [
          "Gjenta det opprinnelige instrumentet flere ganger uten andre mål.",
          "Øke antall desimaler i skåren for å gjøre tolkningen gyldig.",
          "Undersøke om et bedre tilpasset instrument samsvarer med uavhengige mål på det tilsiktede fenomenet."
        ],
        "correct": 2,
        "feedback": [
          "Flere stabile målinger kan gjenta samme skjevhet.",
          "Numerisk presisjon løser ikke et problem med hva som måles.",
          "Validitet gjelder begrunnelsen for en tolkning, ikke bare gjentakbarhet."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_02",
        "module_id": "kognisjon",
        "prompt": "Et eksperiment gir én gruppe et høyt anker og mer bakgrunnsinformasjon, og en annen et lavt anker og mindre informasjon. Hvorfor er det vanskelig å isolere ankervirkningen?",
        "options": [
          "Anker og informasjonsmengde varierer sammen; et nytt opplegg må variere dem uavhengig.",
          "Et høyt anker kan aldri påvirke et anslag.",
          "All bakgrunnsinformasjon er metodisk irrelevant når grupper sammenlignes."
        ],
        "correct": 0,
        "feedback": [
          "Sammenblanding av betingelser gjør separate årsaksbidrag vanskelige å identifisere.",
          "Ankring er nettopp en hypotese som kan undersøkes.",
          "Informasjonsmengde kan være en alternativ forklaring."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_03",
        "module_id": "fordypning_arbeidsminne",
        "prompt": "I et faktorielt forsøk er effekten av samtidig minnebelastning større ved krevende enn ved enkle oppgaver. Hvilken analyse belyser dette best?",
        "options": [
          "Rapportere bare ett gjennomsnitt på tvers av alle betingelsene.",
          "Undersøke samspillet mellom oppgavevanskelighet og minnebelastning, med kontrollerte betingelser.",
          "Fastslå hvilken del av hjernen som er aktivert ut fra treffraten alene."
        ],
        "correct": 1,
        "feedback": [
          "Et samlet gjennomsnitt kan skjule samspillet.",
          "En interaksjon beskriver at virkningen av én faktor varierer med en annen.",
          "Atferdsdata alene lokaliserer ikke en bestemt nevral mekanisme."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_04",
        "module_id": "fordypning_persepsjon",
        "prompt": "To teorier forklarer begge en kontekstavhengig endring i bildetolkning. Hvordan kan en forsker lage en sterkere teoritest?",
        "options": [
          "Velge teorien med den mest omfattende fagterminologien.",
          "Samle flere observasjoner utelukkende der teoriene har identiske prediksjoner.",
          "Utlede ulike prediksjoner fra teoriene og utforme en kontrollert betingelse der prediksjonene kan sammenlignes."
        ],
        "correct": 2,
        "feedback": [
          "Terminologi er ikke empirisk evidens.",
          "Flere sammenfallende prediksjoner skiller ikke nødvendigvis teoriene.",
          "En informativ teoritest undersøker hvor konkurrerende prediksjoner skiller lag."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_05",
        "module_id": "laring",
        "prompt": "Et undervisningsforsøk gir høyere umiddelbar testskår etter én metode. Forskerne vil hevde bedre langtidshukommelse. Hvilken tilleggsundersøkelse er nødvendig?",
        "options": [
          "En sammenlignbar forsinket prøve med kontroll for øving og relevante frafallsmønstre.",
          "En spørreundersøkelse om hvilken metode læreren likte.",
          "En ny umiddelbar prøve som eneste grunnlag for langtidseffekten."
        ],
        "correct": 0,
        "feedback": [
          "Forsinket retensjon må undersøkes på et tidspunkt som passer hypotesen.",
          "Lærerens preferanse er ikke et retensjonsmål.",
          "Umiddelbar prestasjon kan ikke alene dokumentere langtidshukommelse."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_06",
        "module_id": "fordypning_motivasjon",
        "prompt": "En studie av valgfrihet bruker bare antall riktige svar som mål på motivasjon. Hva er den metodiske hovedinnvendingen?",
        "options": [
          "Antall riktige svar måler aldri noe faglig relevant.",
          "Oppgaveprestasjon kan påvirkes av flere forhold; opplevd autonomi og motivasjon trenger egne begrunnede mål.",
          "Valgfrihet og motivasjon er per definisjon identiske."
        ],
        "correct": 1,
        "feedback": [
          "Prestasjon kan være relevant uten å være et fullstendig motivasjonsmål.",
          "Operasjonalisering må skille prestasjon fra konstruksjonen som undersøkes.",
          "Formelle valg garanterer ikke opplevd autonomi."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_07",
        "module_id": "fordypning_klassifikasjon",
        "prompt": "To måleinstrumenter gir svært like kategoriseringer fordi de bruker samme beslutningsregel. Hva bør forskerne unngå å hevde?",
        "options": [
          "At instrumentene kan undersøkes for konsistens.",
          "At beslutningsreglene kan beskrives presist.",
          "At samsvar alene utgjør uavhengig evidens for at kategoriene er gyldige."
        ],
        "correct": 2,
        "feedback": [
          "Konsistens er fortsatt et relevant, men avgrenset spørsmål.",
          "Beskrivelse av reglene er nødvendig for en etterprøvbar analyse.",
          "Felles regler kan gi enighet uten selvstendig støtte for gyldigheten."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_08",
        "module_id": "fordypning_psykoanalyse",
        "prompt": "En fortolkende teori gir en forklaring i etterkant av nesten alle observerte resultater. Hva kan øke dens empiriske etterprøvbarhet?",
        "options": [
          "Presisere på forhånd hvilke observasjoner som taler for eller imot en avgrenset hypotese.",
          "Tilpasse forklaringen etter hvert resultat uten å angi mulige motbevis.",
          "Forkaste alle observerbare mål fordi teorien gjelder indirekte prosesser."
        ],
        "correct": 0,
        "feedback": [
          "Tydelige prediksjoner gjør det mulig å undersøke teoriens empiriske begrensninger.",
          "Etterrasjonalisering alene skiller dårlig mellom konkurrerende forklaringer.",
          "Indirekte prosesser kan undersøkes med begrunnede indikatorer."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_09",
        "module_id": "fordypning_stress",
        "prompt": "Et arbeidsmiljøtiltak endrer bemanning, tidsfrister og opplevd handlingsrom samtidig. Forskeren hevder at redusert stress utelukkende skyldes endret vurdering. Hva kreves for å undersøke mekanismen?",
        "options": [
          "Utelate de faktiske arbeidsbetingelsene fra analysen.",
          "Måle faktiske arbeidsbetingelser og vurderinger separat over tid, og vurdere alternative årsaksveier.",
          "Bruke den observerte stressreduksjonen som eneste bevis for mekanismen."
        ],
        "correct": 1,
        "feedback": [
          "Utelatte relevante betingelser kan gi misvisende slutninger.",
          "En mekanismestudie må skille samtidige endringer og undersøke tidsrekkefølge.",
          "Samme utfall kan oppstå gjennom ulike mekanismer."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      },
      {
        "id": "methods_final_10",
        "module_id": "fordypning_emosjoner",
        "prompt": "En studie finner at selvrapportert følelse, fysiologiske mål og synlig uttrykk utvikler seg ulikt etter en instruksjon. Hvilken vitenskapelig strategi er best?",
        "options": [
          "Velge bare indikatoren som best støtter ønsket konklusjon etter at dataene er samlet inn.",
          "Anta at alle indikatorer må være identiske dersom teorien har noen verdi.",
          "Beholde indikatorene som separate utfall og teste presise hypoteser om deres sammenheng og begrensninger."
        ],
        "correct": 2,
        "feedback": [
          "Selektiv rapportering kan gi et skjevt evidensgrunnlag.",
          "En teori kan forutsi forskjeller mellom indikatorene.",
          "Ulike indikatorer kan belyse forskjellige prosesser; hypoteser og analyse må begrunnes."
        ],
        "editorial_state": "draft_not_independently_reviewed"
      }
    ]
  }
];
  }
  function academySpecializationFinalStatus(exams,paths,sessions){
    const records=Array.isArray(sessions)?sessions:[];
    if(new Set(exams.map(e=>e.id)).size!==exams.length)return [];
    return exams.map(e=>{
      const path=paths.find(p=>p.id===e.specialization);
      const questions=e.questions||[];
      const valid=path?.available===true&&e.id==="specialization_final_"+e.specialization&&questions.length===10&&new Set(questions.map(q=>q.id)).size===10&&questions.every(q=>path.modules.some(m=>m.id===q.module_id)&&q.options?.length===3&&new Set(q.options).size===3&&q.feedback?.length===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);
      const unlocked=valid&&path.eligible===true;
      const signature=JSON.stringify(questions.map(q=>[q.prompt,q.options,q.correct,q.module_id]));
      const passed=unlocked&&records.some(r=>r?.type==="academy_exam_pass"&&r.source_id===e.id&&r.exam_signature===signature&&r.score===questions.length&&r.total===questions.length);
      return {id:e.id,specialization:e.specialization,total:questions.length,available:valid,unlocked,passed};
    });
  }
  function getAcademySpecializationFinalStatus(){return academySpecializationFinalStatus(academySpecializationFinalExams(),getAcademySpecializations(),readJson(STORAGE_KEYS.sessions,[]));}
  function renderSpecializationFinal(id){
    const exam=academySpecializationFinalExams().find(e=>e.specialization===id);
    if(exam&&getAcademySpecializationFinalStatus().some(r=>r.id===exam.id&&r.unlocked))renderAcademyExam(exam,"specialization:"+id);
    else renderAcademySpecialization(id);
  }


  // Final specialization awards are derived; preparatory records and older awards stay unchanged.
  function academySpecializationAwards(paths,finals){
    const canonical=["cognitive","development","social","personality","clinical","methods"];
    return canonical.map((id,index)=>{
      const path=paths.filter(p=>p.id===id),exam=finals.filter(f=>f.specialization===id&&f.id==="specialization_final_"+id);
      const available=path.length===1&&exam.length===1&&path[0].available===true&&exam[0].available===true&&exam[0].total===10;
      const prepared=available&&path[0].eligible===true;
      const passed=prepared&&exam[0].unlocked===true&&exam[0].passed===true;
      return {id:"atlas_specialization_"+id,specialization:id,index,title:path[0]?.title||id,available,prepared,passed};
    });
  }
  function getAcademySpecializationAwards(){return academySpecializationAwards(getAcademySpecializations(),getAcademySpecializationFinalStatus());}
  function academySpecializationInsignia(index,passed){
    const colors=["#0369a1","#0f766e","#7e22ce","#9f1239","#b45309","#475569"];
    const symbols=[
      '<path d="M25 20a8 8 0 0 0-8 8v6a8 8 0 0 0 8 8h7V20zM39 20a8 8 0 0 1 8 8v6a8 8 0 0 1-8 8h-7V20zM22 30h10m0 4h10"/>',
      '<path d="M32 45V25M32 33c-13 0-14-12-14-12 12 0 14 12 14 12zm0 4c13 0 14-12 14-12-12 0-14 12-14 12z"/>',
      '<circle cx="32" cy="23" r="5"/><circle cx="20" cy="36" r="5"/><circle cx="44" cy="36" r="5"/><path d="M28 27l-5 5m13-5 5 5m-16 4h14"/>',
      '<path d="M23 21c-9 7-8 20 0 25m3-21c-6 5-5 14 0 19m6-19c7 0 10 5 10 12v6m-10-21c10 0 15 8 15 17m-15-9c4 0 5 4 5 9v5m-5-11v13"/>',
      '<path d="M32 44L18 30c-9-11 7-18 14-7 7-11 23-4 14 7zM21 32h6l3-5 4 10 3-5h6"/>',
      '<path d="M25 19h9v6l-5 8-6-3 6-11M20 44h26M32 35c10 0 12-12 5-16M21 35h13M26 35v9"/>'
    ];
    const color=passed?(colors[index]||"#334155"):"#64748b";
    return `<svg data-specialization-insignia aria-hidden="true" width="68" height="76" viewBox="0 0 64 72" xmlns="http://www.w3.org/2000/svg"><path d="M18 44l-4 25 18-8 18 8-4-25" fill="${color}"/><path d="M32 2l25 15v30L32 62 7 47V17z" fill="${color}" stroke="#e2e8f0" stroke-width="2"/><path d="M32 8l20 12v24L32 56 12 44V20z" fill="none" stroke="white" opacity=".8"/><g fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbols[index]||""}</g><circle cx="49" cy="53" r="10" fill="${color}" stroke="white" stroke-width="2"/><text x="49" y="57" fill="white" text-anchor="middle" font-size="12" font-weight="bold">${passed?"✓":"–"}</text></svg>`;
  }
  function renderAcademyAtlasSpecializations(){
    const awards=getAcademySpecializationAwards();
    return `<section class="psychology-room-section" data-atlas-specializations><h4>Spesialiseringsmerker</h4><p data-atlas-specialization-count>${awards.filter(a=>a.passed).length} av 6 avsluttende spesialiseringsbevis</p><progress aria-label="Spesialiseringsbevis" max="6" value="${awards.filter(a=>a.passed).length}"></progress><div class="academy-grid">${awards.map(a=>`<button type="button" class="psychology-room-list-item academy-module" data-atlas-specialization="${escapeHtml(a.specialization)}" data-atlas-specialization-earned="${a.passed}" ${a.available?"":"disabled"}>${academySpecializationInsignia(a.index,a.passed)}<strong>${escapeHtml(a.title)}</strong><span>${a.passed?"Oppnådd":a.prepared?"Sluttprøve tilgjengelig":"Faglig grunnlag gjenstår"}</span><span>Åpne spesialiseringsløp →</span></button>`).join("")}</div></section>`;
  }

  function renderAcademySpecializations(){
    setActiveSection("academy","academy");
    const rows=getAcademySpecializations(),awards=getAcademySpecializationAwards();
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro" data-specializations><h3>Faglige spesialiseringsløp</h3><p>Bygg videre på akademiets eksisterende undervisning og fordypningsstudier. Alle løp er interne selvstudier, ikke offentlig godkjent spesialistutdanning, klinisk kvalifikasjon eller autorisasjon.</p><p data-specialization-count>${awards.filter(a=>a.passed).length} av ${rows.length} avsluttende spesialiseringsbevis oppnådd</p><progress aria-label="Spesialiseringsbevis" max="${rows.length||1}" value="${awards.filter(a=>a.passed).length}"></progress></section><section class="academy-grid">${rows.map(r=>`<button type="button" class="psychology-room-list-item academy-module" data-specialization="${escapeHtml(r.id)}" ${r.available?"":"disabled"}><strong>${escapeHtml(r.title)}</strong><span>${escapeHtml(r.description)}</span><span>${r.available?r.moduleCount+" av "+r.modules.length+" moduler · "+r.studyCount+" av "+r.studies.length+" fordypningsstudier":"Ikke tilgjengelig"}</span><span>${awards.find(a=>a.specialization===r.id)?.passed?"Avsluttende bevis oppnådd":r.eligible?"Faglig grunnlag fullført · sluttprøve klar":"Åpne fagløp →"}</span></button>`).join("")}</section>`));
    bindBack();
    document.querySelectorAll("[data-specialization]").forEach(button=>button.addEventListener("click",()=>renderAcademySpecialization(button.dataset.specialization)));
  }
  function renderAcademySpecialization(id){
    const r=getAcademySpecializations().find(x=>x.id===id&&x.available);
    if(!r){renderAcademySpecializations();return;}
    setActiveSection("academy","academy");
    const route="specialization:"+r.id;
    const final=getAcademySpecializationFinalStatus().find(f=>f.specialization===r.id);
    const award=getAcademySpecializationAwards().find(a=>a.specialization===r.id);
    setContent(shell(backButton("specializations")+`<article class="academy-lesson psychology-room-detail" data-specialization-detail><div class="psychology-room-eyebrow">PSYKOAKADEMIET · FAGLIG SPESIALISERING</div><h3>${escapeHtml(r.title)}</h3><p>${escapeHtml(r.description)}</p><p>Fullfør de tilknyttede modulene og oppnå fordypningsmerkene gjennom flervalgsoppgaver. Tidligere registrerte resultater teller automatisk.</p><p data-specialization-status>${r.eligible?"Faglig grunnlag fullført":"Faglig grunnlag ikke fullført ennå"}</p>${r.eligible?`<details data-specialization-proof><summary>Vis internt grunnlagsbevis</summary><h4>PsykoAkademiet · ${escapeHtml(r.title)}</h4><p>${r.modules.length} moduler fullført og ${r.studies.length} fordypningsstudier mestret.</p><p>Lokalt og ikke identitetsverifisert. Dette er ikke en offentlig godkjent spesialistutdanning, akademisk grad, klinisk kvalifikasjon eller autorisasjon.</p></details>`:""}<section><h4>Fagmoduler · ${r.moduleCount}/${r.modules.length}</h4><div class="academy-grid">${r.modules.map(m=>`<button type="button" class="psychology-room-list-item" data-specialization-module="${escapeHtml(m.id)}"><strong>${escapeHtml(m.title)}</strong><span>${m.completed?"Fullført":"Ikke fullført"}</span></button>`).join("")}</div></section><section><h4>Fordypningsstudier · ${r.studyCount}/${r.studies.length}</h4><div class="academy-grid">${r.studies.map(p=>`<button type="button" class="psychology-room-list-item" data-specialization-study="${escapeHtml(p.id)}"><strong>${escapeHtml(p.title)}</strong><span>${p.mastered?"Fordypningsmerke oppnådd":"Ikke mestret ennå"}</span></button>`).join("")}</div></section><section data-specialization-final><h4>Avsluttende spesialiseringsprøve</h4>${award?academySpecializationInsignia(award.index,award.passed):""}${final?.available?`<p>${final.total} selvstendige flervalgsoppgaver. Alle må besvares riktig. Fullfør grunnlaget først.</p><button type="button" class="psychology-room-primary" data-specialization-final-start ${final.unlocked?"":"disabled"}>${final.passed?"Repeter bestått prøve →":final.unlocked?"Start avsluttende prøve →":"Låst – fullfør moduler og fordypningsstudier"}</button>${award?.passed?`<details data-specialization-final-proof><summary>Vis avsluttende spesialiseringsbevis</summary><p>${escapeHtml(r.title)} · ${final.total} av ${final.total} riktige. Lokalt, ikke identitetsverifisert eller offentlig akkreditert.</p></details>`:""}`:"<p>Avsluttende prøve er under utvikling.</p>"}</section></article>`));
    bindBack();
    document.querySelector("[data-specialization-final-start]")?.addEventListener("click",()=>renderSpecializationFinal(r.id));
    document.querySelectorAll("[data-specialization-module]").forEach(button=>button.addEventListener("click",()=>{
      const m=findById(dataCache?.academyModules||[],button.dataset.specializationModule);if(m)renderAcademyModule(m,route);
    }));
    document.querySelectorAll("[data-specialization-study]").forEach(button=>button.addEventListener("click",()=>{
      const p=findById(dataCache?.academyAdvanced||[],button.dataset.specializationStudy);if(p)renderAcademyProject(p,route);
    }));
  }

  function renderAcademyAdvanced(){
    setActiveSection("academy", "academy");
    const projects=dataCache?.academyAdvanced||[],chapters=dataCache?.theoryChapters||[];
    const mastery=getAcademyAdvancedMastery();
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Videregående fordypningsstudier</h3><p>Velg det best begrunnede svaret på hvert fiktive forskningsspørsmål. Sammenlign deretter med vurderingskriteriene og et eksempel på syntese. Dette er ikke formell utdanning eller individuell helsevurdering.</p><p>Bare beståttstatus lagres lokalt, aldri individuelle svar eller utdyping. Undervisningsutkastene er ikke uavhengig fagvurdert.</p><p data-advanced-mastery-count>${mastery.filter(m=>m.mastered).length} av ${mastery.length} fordypningsmerker oppnådd</p><progress aria-label="Fordypningsmerker oppnådd" max="${mastery.length||1}" value="${mastery.filter(m=>m.mastered).length}"></progress><p>Merket krever alle tilknyttede fagmoduler fullført og alle spørsmål riktig. Det er et internt læringsmerke, ikke en formell kvalifikasjon.</p></section>${chapters.map(ch=>`<section class="psychology-room-section"><h4>${escapeHtml(ch.title)}</h4><div class="academy-grid">${projects.filter(p=>p.chapter===ch.id).map(p=>`<button type="button" class="psychology-room-list-item academy-module" data-advanced-project="${escapeHtml(p.id)}"><strong>${escapeHtml(p.title)}</strong><span>${p.tasks.length} faglige oppgaver · ${p.module_ids.length} tilknyttede moduler</span><span data-advanced-badge>${mastery.find(m=>m.id===p.id)?.mastered?"Fordypningsmerke oppnådd":mastery.find(m=>m.id===p.id)?.passed?"Prøve bestått · moduler gjenstår":"Ikke bestått"}</span><span>Åpne fordypningsstudium →</span></button>`).join("")}</div></section>`).join("")}`));
    bindBack();
    document.querySelectorAll("[data-advanced-project]").forEach(button=>button.addEventListener("click",()=>{const p=findById(projects,button.dataset.advancedProject);if(p)renderAcademyProject(p);}));
  }
  function renderAcademyProject(project,returnTo="advanced"){
    setActiveSection("academy", "academy");
    const modules=(project.module_ids||[]).map(id=>findById(dataCache?.academyModules||[],id)).filter(Boolean);
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail"><div class="psychology-room-eyebrow">PSYKOAKADEMIET · FORDYPNINGSSTUDIUM</div><h3>${escapeHtml(project.title)}</h3><p>Fiktiv fagoppgave – ikke uavhengig fagvurdert. Velg svaralternativer. Du kan utdype frivillig, men trenger ikke skrive. Individuelle svar og utdyping lagres ikke. Bare beståttstatus lagres når alle svar er riktige.</p><section><h4>Forskningssituasjon</h4><p>${escapeHtml(project.scenario)}</p></section><section><h4>Flervalgsoppgaver og vurderingskriterier</h4><form id="advanced-choice-form" class="psychology-room-form">${academyQuestionPagerMarkup()}${project.tasks.map((t,i)=>`<section data-advanced-task><fieldset class="psychology-room-question"><legend>${i+1}. ${escapeHtml(t.choice_prompt || t.prompt)}</legend><div style="display:grid;gap:.6rem">${(t.options||[]).map((option,k)=>`<label style="display:flex;align-items:center;gap:.65rem"><input type="radio" name="advanced_${i}" value="${k}" required><span>${escapeHtml(option)}</span></label>`).join("")}</div></fieldset><p data-advanced-feedback="${i}" role="status"></p><details data-advanced-criterion><summary>Vis faglig vurderingskriterium</summary><p>${escapeHtml(t.criterion)}</p></details></section>`).join("")}<details><summary>Utdyp med egne ord (valgfritt)</summary><label class="psychology-room-textarea-label">Din faglige utdyping (lagres ikke)<textarea rows="3" maxlength="2400" placeholder="Du trenger ikke skrive noe"></textarea></label></details>${academyQuestionPagerNavigation()}<button type="submit" class="psychology-room-primary">Sjekk svar</button><p data-advanced-score role="status" aria-live="polite"></p><p data-advanced-pass role="status"></p></form></section><section><h4>Faglig syntese</h4><details data-advanced-model><summary>Vis eksempel på sammenhengende analyse</summary><p>${escapeHtml(project.model)}</p></details></section><section><h4>Les videre og kontroller kildene</h4><p>Modulene inneholder registrerte forskningsreferanser. Disse er ikke kontrollert på nytt for fordypningsoppgaven.</p><div class="academy-grid">${modules.map(m=>`<button type="button" class="psychology-room-list-item" data-advanced-module="${escapeHtml(m.id)}">${escapeHtml(m.title)} →</button>`).join("")}</div></section></article>`));
    bindBack();
    const form = document.getElementById("advanced-choice-form");
    const pager=form?bindAcademyQuestionPager(form,"[data-advanced-task]"):null;
    form?.addEventListener("submit", event => {
      event.preventDefault();
      const answers = project.tasks.map((task,i) => form.querySelector(`input[name="advanced_${i}"]:checked`));
      if (!project.tasks.length || answers.some((answer,i) => !answer || !project.tasks[i].options?.[Number(answer.value)])) return;
      let score = 0;
      project.tasks.forEach((task,i) => {
        const correct = Number(answers[i].value) === task.correct;
        if (correct) score++;
        form.querySelector(`[data-advanced-feedback="${i}"]`).textContent = `${correct ? "Riktig." : "Repeter. Best begrunnede svar: " + task.options[task.correct] + "."} ${task.feedback || task.criterion}`;
      });
      form.querySelector("[data-advanced-score]").textContent = `${score} av ${project.tasks.length} riktige`;
      const saved=score===project.tasks.length&&recordAdvancedStudyPass(project,answers.map(a=>Number(a.value)));
      const state=getAcademyAdvancedMastery().find(m=>m.id===project.id);
      form.querySelector("[data-advanced-pass]").textContent=saved?(state?.mastered?"Fordypningsmerke oppnådd.":"Bestått og lagret. Fullfør tilknyttede fagmoduler for merket."):score===project.tasks.length?"Beståttstatus kunne ikke lagres.":"Ikke bestått ennå. Repeter og prøv igjen.";
      pager?.review();
    });
    document.querySelectorAll("[data-advanced-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.advancedModule);if(m)renderAcademyModule(m,"project:"+project.id+(returnTo==="advanced"?"":"|"+returnTo));}));
  }

  // Local study guide: only authored curriculum content. No generative model, transmission or new storage.
  function renderAcademyTutor(preferredId,preferredMode,spaced=false){
    setActiveSection("academy", "knowledge");
    const modules=dataCache?.academyModules||[],chapters=dataCache?.theoryChapters||[];
    const completed=academyCompleted();
    const order=(dataCache?.academyStudy?.chapters||[]).flatMap(c=>c.module_ids).map(id=>findById(modules,id)).filter(Boolean);
    const recommended=(order.length?order:modules).find(m=>!completed.has(m.id));
    const initial=findById(modules,preferredId)||recommended||modules[0];
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><div class="psychology-room-eyebrow">PSYKOAI · LOKAL LÆRINGSASSISTENT</div><h3>Hva vil du lære i dag?</h3><p>Velg en fagmodul og hvordan du vil arbeide. Assistenten viser ferdigskrevet fagstoff fra PsykoAkademiet, ikke genererte svar eller personlig helsehjelp. Ingen fritekst eller individuelle svar lagres eller sendes til en ekstern tjeneste. Ved planlagt repetisjon kan du frivillig lagre bestått repetisjonstrinn lokalt.</p>${recommended?`<p data-tutor-recommendation>Anbefalt neste modul: ${escapeHtml(recommended.title)}</p>`:"<p>Alle fagmodulene er registrert som fullført. Repeter et tema du ønsker å fordype deg i.</p>"}<label>Fagmodul<select id="tutor-module">${chapters.map(ch=>`<optgroup label="${escapeHtml(ch.title)}">${modules.filter(m=>m.chapter===ch.id).map(m=>`<option value="${escapeHtml(m.id)}" ${m.id===initial?.id?"selected":""}>${escapeHtml(m.title)}</option>`).join("")}</optgroup>`).join("")}</select></label><div class="life-actions" aria-label="Læringsmåte">${[["explain","Forklar"],["compare","Sammenlign"],["practice","Øv på kasus"],["recall","1 · Begrepsforståelse"],["transfer","2 · Anvend kunnskapen"],["critical","3 · Kritisk analyse"],["comparison","4 · Teorisammenligning"],["deepen","Fordyp deg"]].map(([id,label])=>`<button type="button" class="psychology-room-back" data-tutor-mode="${id}" aria-pressed="${id==="explain"}">${label}</button>`).join("")}</div></section><section id="tutor-content" class="psychology-room-detail" aria-label="Veiledet fagstoff"></section>`));
    bindBack();
    const select=document.getElementById("tutor-module"),host=document.getElementById("tutor-content");
    let mode=["explain","compare","practice","recall","transfer","critical","comparison","deepen"].includes(preferredMode)?preferredMode:"explain",qIndex=0;
    document.querySelectorAll("[data-tutor-mode]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.tutorMode===mode)));
    const draw=()=>{
      const m=findById(modules,select.value);
      if(!m){host.textContent="Velg en tilgjengelig fagmodul.";return;}
      const theory=findById(dataCache?.theories||[],m.theory),reading=theory?.teaching_view||theory,c=m.comparison;
      const paired=modules.find(n=>n.theory===c?.target_theory);
      const sources=(theory?.reference_links||[]).filter(r=>r?.title&&r.supports&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))&&(m.lesson?.source_urls||[]).includes(r.url));
      const section=(title,value)=>`<section><h5>${title}</h5><p>${escapeHtml(value)}</p></section>`;
      const projects=(dataCache?.academyAdvanced||[]).filter(p=>p.module_ids.includes(m.id));
      const scheduled=spaced&&mode==="transfer"&&m.id===preferredId?getAcademySpacedReview().find(p=>p.id===m.id&&p.due):null;
      const practiceQuestions=scheduled?[scheduled.question]:mode==="comparison"?(m.comparison_questions||[]):mode==="critical"?(m.critical_questions||[]):mode==="transfer"?(m.transfer_questions||[]):(m.questions||[]);
      const question=practiceQuestions[qIndex];
      const review=Boolean(scheduled&&qIndex===0);
      let body="";
      if(mode==="explain")body=section("Læringsmål",m.goal)+section("Kjerneidé",reading?.idea||"")+section("Hvordan undersøkes dette?",reading?.method||"")+section("Hva kan vi ikke konkludere med?",reading?.limit||"")+(m.lesson?.sections||[]).map(s=>`<details><summary>${escapeHtml(s.title)}</summary>${s.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</details>`).join("");
      else if(mode==="compare"&&c)body=section("Likheter",c.shared)+section("Forskjeller",c.difference)+section("Mulig faglig syntese",c.synthesis)+section("Tenk selv",c.question)+`<details><summary>Vis faglig svarforslag</summary><p>${escapeHtml(c.model_answer)}</p></details>`+(paired?`<button type="button" class="psychology-room-back" data-tutor-paired="${escapeHtml(paired.id)}">Bytt til: ${escapeHtml(paired.title)} →</button>`:"");
      else if(mode==="practice"&&m.practice)body=`<p>${escapeHtml(m.practice.title)}</p><div data-practice-content></div>`;
      else if(["recall","transfer","critical","comparison"].includes(mode)&&question)body=`${review?`<p data-spaced-stage>Planlagt repetisjon · trinn ${scheduled.stage+1}/${scheduled.total} · ${["Anvendelse","Begrepsforståelse","Kritisk analyse","Begrepsforståelse","Kasus"][scheduled.stage]}</p>`:""}<p data-tutor-question-count>Spørsmål ${qIndex+1} av ${practiceQuestions.length}</p><fieldset class="psychology-room-question"><legend>${escapeHtml(question.prompt)}</legend>${question.options.map((o,i)=>`<label><input type="radio" name="tutor_answer" value="${i}"> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset><p role="status" data-tutor-feedback></p>${review?'<button type="button" class="psychology-room-primary" data-spaced-save disabled>Registrer fullført repetisjon</button><p role="status" data-spaced-result></p>':""}<details data-tutor-elaboration><summary>Utdyp med egne ord (valgfritt)</summary><label class="psychology-room-textarea-label">Frivillig faglig utdyping<textarea rows="3" maxlength="2400" placeholder="Du trenger ikke skrive noe"></textarea></label><p class="psychology-room-muted">Teksten lagres ikke og forsvinner når du går videre eller bytter oppgave.</p></details><button type="button" class="psychology-room-back" data-tutor-next-question disabled>${qIndex+1===practiceQuestions.length?"Start repetisjon på nytt":"Neste spørsmål"}</button>`;
      else if(mode==="comparison")body="<p>Flervalgsoppgaver i teorisammenligning er ennå ikke tilgjengelige for denne modulen. Velg Sammenlign for å lese fagstoffet.</p>";
      else if(mode==="deepen")body=`<h5>Videregående studier</h5>${projects.map(p=>`<section><h5>${escapeHtml(p.title)}</h5><p>${escapeHtml(p.scenario)}</p><button type="button" class="psychology-room-back" data-tutor-project="${escapeHtml(p.id)}">Åpne fordypningsstudium →</button></section>`).join("")||"<p>Ingen fordypningsstudier er koblet til denne modulen.</p>"}`;
      else body="<p>Dette fagstoffet er ikke tilgjengelig i den valgte modulen.</p>";
      host.innerHTML=`<h4>${escapeHtml(m.title)}</h4><p>Redaksjonelt undervisningsutkast – ikke uavhengig fagvurdert.</p>${body}<details data-tutor-sources><summary>Vis registrerte kilder og begrensninger</summary><p>Fagstoff fra PsykoAkademiet og Psykoteori. Referansene er ikke kontrollert på nytt.</p><ul>${sources.map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul></details><button type="button" class="psychology-room-back" data-tutor-full-module>Åpne hele undervisningsmodulen →</button>`;
      if(mode==="practice"&&m.practice)bindAcademyPractice(m.practice);
      if(["recall","transfer","critical","comparison"].includes(mode)&&question){
        const next=host.querySelector("[data-tutor-next-question]");
        host.querySelectorAll('input[name="tutor_answer"]').forEach(input=>input.addEventListener("change",()=>{const i=Number(input.value);if(!spaced&&i===question.correct)academyPracticeSuccess.add(JSON.stringify([mode,m.id,qIndex,question.prompt,question.options,question.correct]));host.querySelector("[data-tutor-feedback]").textContent=(i===question.correct?"Riktig. ":"Vurder dette videre. ")+question.feedback[i];next.disabled=false;const save=host.querySelector("[data-spaced-save]");if(save)save.disabled=i!==question.correct;}));
        host.querySelector("[data-spaced-save]")?.addEventListener("click",()=>{const input=host.querySelector('input[name="tutor_answer"]:checked');const saved=input&&recordAcademySpacedReview(m,Number(input.value));host.querySelector("[data-spaced-result]").textContent=saved?"Repetisjonstrinn lagret.":"Repetisjonstrinn kunne ikke registreres.";if(saved)host.querySelector("[data-spaced-save]").remove();});
        next.addEventListener("click",()=>{qIndex=(qIndex+1)%practiceQuestions.length;draw();});
      }
      host.querySelector("[data-tutor-full-module]").addEventListener("click",()=>renderAcademyModule(m,"tutor:"+m.id+":"+mode));
      host.querySelector("[data-tutor-paired]")?.addEventListener("click",()=>{if(paired){select.value=paired.id;qIndex=0;draw();}});
      host.querySelectorAll("[data-tutor-project]").forEach(button=>button.addEventListener("click",()=>{const p=findById(projects,button.dataset.tutorProject);if(p)renderAcademyProject(p,"tutor:"+m.id+":"+mode);}));
    };
    select.addEventListener("change",()=>{qIndex=0;draw();});
    document.querySelectorAll("[data-tutor-mode]").forEach(button=>button.addEventListener("click",()=>{mode=button.dataset.tutorMode;qIndex=0;document.querySelectorAll("[data-tutor-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));draw();}));
    draw();
  }

  function renderAcademyExams(){
    setActiveSection("academy", "academy");
    const exams=dataCache?.academyExams||[];
    const title=e=>findById(dataCache?.theoryChapters||[],e.chapter)?.title||e.chapter;
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Kapittelprøver</h3><p>Velg fagområde. Du får faglige forklaringer og forslag til repetisjon etter innsending. Prøvene er frivillige, ikke formell vurdering. Alle svar må være riktige for beståttstatus. Bare beståttstatus lagres lokalt.</p></section><section class="academy-grid">${exams.map(e=>`<button type="button" class="psychology-room-list-item academy-module" data-academy-exam="${escapeHtml(e.id)}"><strong>${escapeHtml(title(e))}</strong><span>${e.questions.length} spørsmål</span><span>Start prøve →</span></button>`).join("")}</section>`));
    bindBack();
    document.querySelectorAll("[data-academy-exam]").forEach(button=>button.addEventListener("click",()=>{const e=findById(exams,button.dataset.academyExam);if(e)renderAcademyExam(e);}));
  }

  function academyQuestionPagerMarkup(){
    return '<div class="psyko-question-pager"><p data-question-position role="status"></p><progress aria-label="Besvarte oppgaver" value="0" max="1"></progress><button type="button" class="psychology-room-back" data-question-all aria-pressed="false">Vis alle oppgaver</button></div>';
  }

  function academyQuestionPagerNavigation(){
    return '<div class="psyko-question-nav"><button type="button" class="psychology-room-back" data-question-prev>← Forrige</button><button type="button" class="psychology-room-primary" data-question-next>Neste oppgave →</button></div>';
  }

  function bindAcademyQuestionPager(form,selector){
    const items=Array.from(form.querySelectorAll(selector));
    if(!items.length)return null;
    let active=0,all=false;
    const prev=form.querySelector("[data-question-prev]"),next=form.querySelector("[data-question-next]"),toggle=form.querySelector("[data-question-all]"),status=form.querySelector("[data-question-position]"),meter=form.querySelector("progress"),submit=form.querySelector('button[type="submit"]');
    const answered=item=>Boolean(item.querySelector('input[type="radio"]:checked'));
    form.classList.add("psyko-paged-questions");
    function update(focus=false){
      const count=items.filter(answered).length;
      items.forEach((item,i)=>{item.hidden=!all&&i!==active;});
      status.textContent=(all?"Alle oppgaver":"Oppgave "+(active+1)+" av "+items.length)+" · "+count+" besvart";
      meter.max=items.length;meter.value=count;
      prev.hidden=all;prev.disabled=active===0;
      next.hidden=all||active===items.length-1;next.disabled=!answered(items[active]);
      submit.hidden=!all&&active!==items.length-1;
      submit.disabled=count!==items.length;
      toggle.setAttribute("aria-pressed",String(all));toggle.textContent=all?"Vis én oppgave om gangen":"Vis alle oppgaver";
      if(focus){const legend=items[active].querySelector("legend");if(legend){legend.tabIndex=-1;legend.focus({preventScroll:true});legend.scrollIntoView({block:"start"});}}
    }
    prev.addEventListener("click",()=>{if(active>0){active--;update(true);}});
    next.addEventListener("click",()=>{if(active<items.length-1&&answered(items[active])){active++;update(true);}});
    toggle.addEventListener("click",()=>{all=!all;update();});
    form.addEventListener("change",()=>update());
    update();
    return {review(){all=true;update();}};
  }

  function renderAcademyExam(exam,returnTo="academy"){
    const isLevel=Boolean(exam.level),isSpecial=Boolean(exam.specialization),isResearch=Boolean(exam.research);
    if(isResearch&&!researchExamUnlocked(exam)){renderAcademyResearch();return;}
    if(isSpecial&&!getAcademySpecializationFinalStatus().some(r=>r.id===exam.id&&r.unlocked)){renderAcademySpecialization(exam.specialization);return;}
    if(isLevel&&!getAcademyLevelStatus().some(r=>r.id===exam.id&&r.unlocked)){renderAcademyLevelExams();return;}
    setActiveSection("academy", "academy");
    const title=isResearch?exam.title+" · forskningsprøve":isSpecial?exam.title+" · avsluttende prøve":isLevel?exam.chapterTitle+" · "+exam.rank+" · "+exam.levelTitle:findById(dataCache?.theoryChapters||[],exam.chapter)?.title||exam.chapter;
    const questions=exam.questions||[];
    const modules=dataCache?.academyModules||[];
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail"><button type="button" class="psychology-room-back" data-exam-list>${isResearch?(exam.research==="library_lab"?"Til forskningsbiblioteket":exam.research==="theory_lab"?"Til teoriutviklingslaboratorium":exam.research==="philosophy_lab"?"Til vitenskapsteoretisk laboratorium":exam.research==="critical_lab"?"Til forskningskritisk laboratorium":exam.research==="simulation_lab"?"Til simuleringslaboratoriet":exam.research==="design_lab"?"Til forskningsdesign":exam.research==="studio_lab"?"Til Forskerstudioet":exam.research==="publication_lab"?"Til publiseringsakademiet":exam.research==="meta_lab"?"Til metaanalyselaboratoriet":exam.research==="bayes_lab"?"Til Bayes-laboratoriet":exam.research==="replication_lab"?"Til replikasjonslaboratoriet":exam.research==="causal_lab"?"Til kausalitetslaboratoriet":exam.research==="psychometrics_lab"?"Til psykometrilaboratoriet":exam.research==="mixed_methods"?"Til Mixed Methods":exam.research==="qualitative_lab"?"Til kvalitativt laboratorium":exam.research==="analysis_workshop"?"Til analyseverkstedet":exam.research==="advanced_lab"?"Til forskningslaboratoriet":exam.research==="capstone"?"Til sluttprosjektet":"Til forskningsemnet"):isSpecial?"Til spesialiseringsløpet":isLevel?"Alle nivåprøver":"Alle kapittelprøver"}</button><h3>${escapeHtml(title)}</h3><p>Faglig undervisningsutkast – ikke uavhengig fagvurdert. Beståttstatus lagres lokalt ved alle svar riktige; øvrige resultater og individuelle svar lagres ikke.</p><form id="academy-exam-form" class="psychology-room-form">${academyQuestionPagerMarkup()}${questions.map((q,i)=>`<fieldset class="psychology-room-question" data-exam-question><legend>${i+1}. ${escapeHtml(q.prompt)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="exam_${i}" value="${j}" required> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset>`).join("")}${academyQuestionPagerNavigation()}<button class="psychology-room-primary" type="submit">Lever prøve</button></form><section id="academy-exam-result" aria-live="polite"></section></article>`));
    bindBack();
    document.querySelector("[data-exam-list]")?.addEventListener("click",isResearch?()=>exam.research==="library_lab"?renderAcademyResearchLibrary():exam.research==="theory_lab"?renderAcademyResearchTheory():exam.research==="philosophy_lab"?renderAcademyResearchPhilosophy():exam.research==="critical_lab"?renderAcademyResearchCritical():exam.research==="simulation_lab"?renderAcademyResearchSimulation():exam.research==="design_lab"?renderAcademyResearchDesign():exam.research==="studio_lab"?renderAcademyResearchStudio():exam.research==="publication_lab"?renderAcademyResearchPublication():exam.research==="meta_lab"?renderAcademyResearchMeta():exam.research==="bayes_lab"?renderAcademyResearchBayes():exam.research==="replication_lab"?renderAcademyResearchReplication():exam.research==="causal_lab"?renderAcademyResearchCausal():exam.research==="psychometrics_lab"?renderAcademyResearchPsychometrics():exam.research==="mixed_methods"?renderAcademyResearchMixed():exam.research==="qualitative_lab"?renderAcademyResearchQualitative():exam.research==="analysis_workshop"?renderAcademyResearchAnalysis():exam.research==="advanced_lab"?renderAcademyResearchLab():exam.research==="capstone"?renderAcademyResearchCapstone():renderAcademyResearchCourse(exam.research):isSpecial?()=>renderAcademySpecialization(exam.specialization):isLevel?renderAcademyLevelExams:renderAcademyExams);
    const form=document.getElementById("academy-exam-form");
    if(form)bindAcademyQuestionPager(form,"[data-exam-question]");
    form?.addEventListener("submit",event=>{
      event.preventDefault();
      const answers=questions.map((q,i)=>{const input=form.querySelector('input[name="exam_'+i+'"]:checked');return input?Number(input.value):-1;});
      if(answers.some(a=>a<0)||!questions.length)return;
      const score=questions.filter((q,i)=>q.correct===answers[i]).length;
      const passed=score===questions.length && (!isLevel||getAcademyLevelStatus().some(r=>r.id===exam.id&&r.unlocked)) && (!isSpecial||getAcademySpecializationFinalStatus().some(r=>r.id===exam.id&&r.unlocked)) && (!isResearch||researchExamUnlocked(exam)) && recordAcademyExamPass(exam,answers);
      const missed=[...new Set(questions.filter((q,i)=>q.correct!==answers[i]).map(q=>q.module_id).filter(id=>modules.some(m=>m.id===id)))];
      if(!isLevel&&!isSpecial&&!isResearch){if(missed.length)academyReviewTopics.set(exam.id,missed);else academyReviewTopics.delete(exam.id);}
      const result=document.getElementById("academy-exam-result");
      result.innerHTML=`<h4 tabindex="-1" data-exam-score>${score} av ${questions.length} riktige</h4><p data-exam-pass>${passed?(isResearch?"Forskningsprøven er bestått og lagret.":isSpecial?"Spesialiseringsprøven er bestått og lagret.":isLevel?"Nivåprøven er bestått og lagret.":"Kapittelprøven er bestått og lagret."):score===questions.length?"Alle svar er riktige, men beståttstatus kunne ikke lagres.":"Ikke bestått ennå. Repeter og prøv på nytt."}</p><p>Bruk forklaringene til å repetere. Dette resultatet er ikke en formell karakter eller et mål på psykisk helse.</p>${questions.map((q,i)=>{const m=findById(modules,q.module_id),ok=q.correct===answers[i];return `<section data-exam-review><h5>${i+1}. ${ok?"Riktig":"Repeter temaet"}</h5><p>${escapeHtml(q.feedback[answers[i]])}</p>${ok?"":`<p>Best begrunnede svar: ${escapeHtml(q.options[q.correct])}. ${escapeHtml(q.feedback[q.correct])}</p>`}${m&&!ok?`<button type="button" class="psychology-room-back" data-exam-module="${escapeHtml(m.id)}">Repeter: ${escapeHtml(m.title)} →</button>`:""}</section>`;}).join("")}<button type="button" class="psychology-room-back" data-exam-retry>Ta prøven på nytt</button>`;
      form.hidden=true;
      result.querySelector("[data-exam-score]")?.focus();
      result.querySelector("[data-exam-retry]")?.addEventListener("click",()=>renderAcademyExam(exam,returnTo));
      result.querySelectorAll("[data-exam-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.examModule);if(m)renderAcademyModule(m,returnTo);}));
    });
  }

  // All laboratory numbers are illustrative, generated from explicit toy models.
  // No actual participants, assessment of the user, storage or network requests.
  const LAB_EXPERIMENTS = [
    {id:"anchor",title:"Ankereffekt",theory:"heuristikker",question:"Hvordan kan en startverdi påvirke en vurdering?",description:"Sammenlign to fiktive grupper som får ulike referanseverdier."},
    {id:"recall",title:"Læring og hukommelse",theory:"hukommelse_gjenhenting",question:"Hvorfor måler vi læring også etter en forsinkelse?",description:"Sammenlign to oppdiktede øvingsgrupper på ulike tidspunkter."},
    {id:"confound",title:"Sammenheng eller årsak?",theory:"psykometri_validitet",question:"Kan et samlet gjennomsnitt skjule viktige forskjeller?",description:"Undersøk hvordan ulik fordeling av forkunnskaper påvirker en sammenligning."}
  ];
  function renderLaboratory() {
    setActiveSection("academy", "lab");
    setContent(shell(backButton("academy")+`<section class="academy-intro psychology-room-section">
      <div class="psychology-room-eyebrow">PSYKOLOGILABORATORIET · METODEVERKSTED</div><h3>Undersøk, varier, sammenlign</h3>
      <p>Her kan du manipulere variabler og undersøke hvordan resultatene endrer seg. Alle tall er konstruerte undervisningsdata, ikke resultater fra virkelige forskningsstudier. Ingen personlige svar lagres.</p></section>
      <section class="academy-grid">${LAB_EXPERIMENTS.map((lab,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-lab-id="${lab.id}"><span>EKSPERIMENT ${i+1}</span><strong>${lab.title}</strong><span>${lab.description}</span><span>Start simulering →</span></button>`).join("")}</section>`));
    bindBack();
    document.querySelectorAll("[data-lab-id]").forEach(button=>button.addEventListener("click",()=>{
      const lab=LAB_EXPERIMENTS.find(e=>e.id===button.dataset.labId);if(lab)renderLabExperiment(lab);
    }));
  }
  function renderLabExperiment(lab) {
    setActiveSection("academy", "lab");
    const theory=findById(dataCache?.theories||[],lab.theory);
    const controls=lab.id==="anchor"?
      '<label>Lav referanseverdi<select id="lab-low"><option value="20">20</option><option value="40">40</option></select></label><label>Høy referanseverdi<select id="lab-high"><option value="80">80</option><option value="100">100</option></select></label><label>Antatt påvirkning i modellen<select id="lab-weight"><option value="0">Ingen</option><option value="0.25" selected>25 %</option><option value="0.5">50 %</option></select></label>':
      lab.id==="recall"?
      '<label>Tidspunkt for kunnskapstest<select id="lab-delay"><option value="immediate">Rett etter øving</option><option value="week">Etter én uke</option></select></label>':
      '<label>Fordeling av forkunnskaper<select id="lab-balance"><option value="unequal">Ulik fordeling</option><option value="equal">Lik fordeling</option></select></label>';
    setContent(shell(backButton("lab")+`<article class="academy-lesson psychology-room-detail lab-lesson"><div class="psychology-room-eyebrow">SIMULERT EKSPERIMENT</div><h3>${lab.title}</h3><p>${lab.question}</p>
      <p class="psychology-room-safety-note">Illustrasjon med oppdiktede tall. Ikke en måling av deg, og ikke empiriske effektstørrelser.</p>
      <div class="psyko-lab-workspace"><section><h4>Endre forsøksoppsettet</h4><div class="lab-controls">${controls}</div></section>
      <section><h4>Resultater i modellen</h4><div id="lab-result" class="lab-results" aria-live="polite"></div></section></div>
      <section><h4>Hva kan vi lære?</h4><p id="lab-explanation"></p><h4>Hva kan vi ikke konkludere med?</h4><p id="lab-limit"></p></section>
      ${theory?`<button type="button" class="psychology-room-primary" data-lab-theory="1">Les teorien: ${escapeHtml(theory.title)} →</button>`:""}
      </article>`));
    bindBack();
    document.querySelector("[data-lab-theory]")?.addEventListener("click",()=>{if(theory)renderTheoryDetail(theory);});
    const result=document.getElementById("lab-result"),explanation=document.getElementById("lab-explanation"),limit=document.getElementById("lab-limit");
    const get=id=>document.getElementById(id)?.value;
    const bar=(title,value)=>`<div class="lab-bar"><div><strong>${title}</strong><span>${value}</span></div><meter min="0" max="100" value="${value}">${value} av 100</meter></div>`;
    function update(){
      if(lab.id==="anchor"){
        const low=Number(get("lab-low")),high=Number(get("lab-high")),weight=Number(get("lab-weight"));
        const a=Math.round(50*(1-weight)+low*weight),b=Math.round(50*(1-weight)+high*weight);
        result.innerHTML=bar("Gruppe A",a)+bar("Gruppe B",b)+`<p class="lab-difference">Forskjell: ${b-a} poeng</p>`;
        explanation.textContent="Modellen begynner med samme grunnverdi (50) i begge grupper. Hvert gjennomsnitt = 50 × (1 − påvirkning) + referanseverdi × påvirkning, avrundet. Endre påvirkningen og se om gruppene nærmer seg hverandre.";
        limit.textContent="Den valgte påvirkningen er en antakelse, ikke en målt ankereffekt. Et virkelig forsøk krever kontrollert oppsett og data fra deltakere.";
      }else if(lab.id==="recall"){
        const delayed=get("lab-delay")==="week",a=delayed?45:85,b=delayed?70:78;
        result.innerHTML=bar("Gruppe A – gjenlesing",a)+bar("Gruppe B – aktiv gjenhenting",b)+`<p class="lab-difference">Forskjell B − A: ${b-a} poeng</p>`;
        explanation.textContent="I dette konstruerte eksempelet er resultatene ulike rett etter øving og etter én uke. Tallene er valgt for å illustrere forskjellen mellom umiddelbar prestasjon og senere gjenhenting.";
        limit.textContent="Disse tallene er ikke hentet fra en studie og sier ikke hvor stor en virkelig læringseffekt er. Tidspunkt, forkunnskaper, oppgaver og tilbakemelding må undersøkes.";
      }else{
        const equal=get("lab-balance")==="equal";
        // Group A: 40/80; group B: 50/90, with low/high prior knowledge.
        const aLow=equal?50:20,bLow=equal?50:80;
        const a=(40*aLow+80*(100-aLow))/100,b=(50*bLow+90*(100-bLow))/100;
        result.innerHTML=`<table class="lab-table"><caption>Konstruerte gruppedata, 100 deltakere i hver gruppe</caption><thead><tr><th>Forkunnskap</th><th>A: antall / snitt</th><th>B: antall / snitt</th></tr></thead><tbody><tr><th>Lav</th><td>${aLow} / 40</td><td>${bLow} / 50</td></tr><tr><th>Høy</th><td>${100-aLow} / 80</td><td>${100-bLow} / 90</td></tr></tbody></table>`+bar("A – samlet snitt",a)+bar("B – samlet snitt",b)+`<p class="lab-difference">Forskjell B − A: ${b-a} poeng</p>`;
        explanation.textContent="B har 10 poeng høyere gjennomsnitt innen begge forkunnskapsnivåene. Likevel kan det samlede resultatet snu når gruppene har ulik sammensetning. Sammenlign med lik fordeling.";
        limit.textContent="Et gruppesnitt alene beviser ikke årsak. En virkelig studie må undersøke relevante bakgrunnsvariabler og forskningsdesignet. Denne tabellen er et matematisk eksempel.";
      }
    }
    document.querySelectorAll(".lab-controls select").forEach(el=>el.addEventListener("change",update));
    update();
  }

  function renderAcademyModule(module,returnTo="academy") {
    setActiveSection("academy", "academy");
    const theory=findById(dataCache?.theories || [],module.theory);
    const reading=theory?.teaching_view || theory;
    const comparison=module.comparison;
    const comparisonTheory=findById(dataCache?.theories || [],comparison?.target_theory);
    const comparisonModule=(dataCache?.academyModules || []).find(m=>m.theory===comparison?.target_theory);
    const related=(dataCache?.theories || []).filter(t=>t.chapter_id===module.chapter);
    const questions=module.questions || [];
    const phenomenon=findById(dataCache?.phenomena || [],module.phenomenon);
    const tool=findById(dataCache?.tools || [],module.tool);
    const guided=returnTo==="study";
    const phases=["Forstå","Fordyp","Sammenlign","Anvend","Mestre"];
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail${guided?" psyko-guided-lesson":""}" data-lesson-root>
      <div class="psychology-room-eyebrow">PSYKOAKADEMIET · ${module.level==="advanced"?"FORDYPNING":"GRUNNMODUL"}</div><h3>${escapeHtml(module.title)}</h3>
      ${renderChapterIllustration(module.chapter)}
      <p>${escapeHtml(module.goal)}</p>
      ${guided?`<nav class="psyko-lesson-phases" aria-label="Leksjonsfaser">${phases.map((name,index)=>`<button type="button" data-lesson-phase="${index}" ${index===0?'aria-current="step"':""}><span>${index+1}</span>${name}</button>`).join("")}</nav><p data-lesson-progress role="status">1 av 5 · Forstå</p><button type="button" class="psychology-room-back" data-lesson-all aria-pressed="false">Vis hele leksjonen</button>`:""}
      ${guided?"":`      <div class="psyko-lesson-navigation" data-lesson-navigation>
        <div class="psyko-lesson-top"><button type="button" class="psychology-room-primary" data-lesson-mode aria-pressed="false">Start fagreise →</button><span data-lesson-position aria-live="polite" hidden></span></div>
        <div data-lesson-controls hidden><progress data-lesson-progress aria-label="Posisjon i fagreisen" max="1" value="1"></progress><div class="psyko-lesson-controls"><button type="button" data-lesson-prev>← Forrige</button><label>Gå til steg<select data-lesson-select></select></label><button type="button" data-lesson-next>Neste →</button></div></div>
      </div>`}
      ${guided?`<div data-lesson-section="0">`:""}
      ${reading ? [["Kjerneidé",reading.idea],["Hvordan undersøkes dette?",reading.method],["Begrensninger",reading.limit]].map(([title,value])=>`<section><h4>${title}</h4><p>${escapeHtml(value)}</p></section>`).join("") : "<p>Fagstoffet kunne ikke lastes.</p>"}
      ${guided?`</div><div data-lesson-section="1">`:""}
      ${module.lesson?.sections?.length?`<section class="academy-teaching-text" data-academy-reading><h4>Undervisningstekst</h4><p>Redaksjonelt undervisningsutkast – ikke uavhengig fagvurdert.</p>${module.lesson.sections.map(s=>`<section><h5>${escapeHtml(s.title)}</h5>${s.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</section>`).join("")}<details><summary>Kildegrunnlag for undervisningsteksten</summary><p>Referanser fra tilknyttet Psykoteori, ikke kontrollert på nytt for denne teksten.</p><ul>${(theory?.reference_links||[]).filter(r=>module.lesson.source_urls.includes(r.url)&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))).map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul></details></section>`:""}
      ${guided?`</div><div data-lesson-section="2">`:""}
      ${comparison&&comparisonTheory&&comparisonModule?`<section data-academy-comparison class="academy-comparison"><h4>Sammenlign teoriene</h4><p><strong>${escapeHtml(theory?.title||module.title)}</strong> ↔ <strong>${escapeHtml(comparisonTheory.title)}</strong></p><p>Faglig undervisningsutkast basert på Psykoteori – ikke uavhengig fagvurdert.</p>${[["Likheter",comparison.shared],["Forskjeller",comparison.difference],["Hvordan perspektivene kan utfylle hverandre",comparison.synthesis]].map(([label,value])=>`<section><h5>${label}</h5><p>${escapeHtml(value)}</p></section>`).join("")}<section><h5>Tenk selv</h5><p>${escapeHtml(comparison.question)}</p><details data-comparison-answer><summary>Vis forslag til faglig svar</summary><p>${escapeHtml(comparison.model_answer)}</p></details></section><p>Kildegrunnlag: de to tilknyttede undervisningsmodulene og deres registrerte referanser, ikke kontrollert på nytt.</p><button type="button" class="psychology-room-back" data-comparison-module="${escapeHtml(comparisonModule.id)}">Les undervisningsmodulen: ${escapeHtml(comparisonModule.title)} →</button></section>`:""}
      ${guided?`</div><div data-lesson-section="3">`:""}
      <section><h4>Fiktivt undervisningseksempel</h4><p>${escapeHtml(module.case)}</p></section>
      ${module.practice?`<section class="academy-practice" data-academy-practice><h4>Praktisk kasusverksted</h4><p>Fiktiv fagøvelse med to beslutninger. Valgene påvirker ikke quizresultatet eller lagret progresjon. Ikke uavhengig fagvurdert.</p><details data-practice-workshop><summary>${escapeHtml(module.practice.title)} – start kasus</summary><div data-practice-content></div></details></section>`:""}
      ${guided?`</div><div data-lesson-section="4">`:""}
      <form id="academy-quiz" class="psychology-room-form"><h4>Kunnskapskontroll</h4>${guided?`<div class="psyko-quiz-progress"><p data-quiz-progress role="status"></p><progress aria-label="Mestrede spørsmål" max="${questions.length||1}" value="0"></progress></div><p data-quiz-round></p>`:""}
      ${questions.map((q,i)=>`<fieldset class="psychology-room-question academy-question" ${guided?`data-quiz-question="${i}"`:""}><legend>${escapeHtml(q.prompt)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="academy_${i}" value="${j}" ${guided?"":"required"}> <span>${escapeHtml(o)}</span></label>`).join("")}<p data-academy-feedback="${i}" role="status"></p></fieldset>`).join("")}
      <button class="psychology-room-primary" type="submit" ${!reading||!questions.length?"disabled":""}>Kontroller svar</button>${guided?`<button type="button" class="psychology-room-primary" data-quiz-next hidden>Neste spørsmål →</button><button type="button" class="psychology-room-back" data-quiz-retry hidden>Prøv igjen</button>`:""}<p id="academy-result" role="status"></p>${returnTo==="study"?`<div data-study-completion hidden><button type="button" class="psychology-room-primary" data-study-continue>Fortsett studieprogrammet →</button><button type="button" class="psychology-room-back" data-study-overview>Studiekart</button></div>`:""}</form>
      <section><h4>Les videre i fagkapittelet</h4><div class="psychology-room-list">${related.map(t=>`<button type="button" class="psychology-room-list-item" data-academy-theory="${escapeHtml(t.id)}">${escapeHtml(t.title)} →</button>`).join("")}</div></section>
      ${phenomenon||tool?`<section><h4>Fra teori til anvendelse</h4><p>Frivillige fordypninger, ikke en del av kunnskapskontrollen.</p>${phenomenon?'<button type="button" class="psychology-room-back" data-academy-phenomenon="1">'+escapeHtml(phenomenon.title)+' →</button>':""} ${tool?'<button type="button" class="psychology-room-back" data-academy-tool="1">'+escapeHtml(tool.title)+' →</button>':""}</section>`:""}
      ${guided?"</div>":""}${guided?`<div class="psyko-lesson-nav"><button type="button" class="psychology-room-back" data-lesson-prev>← Forrige</button><button type="button" class="psychology-room-primary" data-lesson-next>Neste fase →</button></div>`:""}
      </article>`));
    bindBack();
    if(guided)bindStudyAcademyLesson(phases);else bindGuidedAcademyLesson();
    document.querySelectorAll("[data-academy-theory]").forEach(button=>button.addEventListener("click",()=>{
      const item=findById(related,button.dataset.academyTheory);if(item)renderTheoryDetail(item);
    }));
    document.querySelector("[data-comparison-module]")?.addEventListener("click",()=>{if(comparisonModule)renderAcademyModule(comparisonModule,returnTo);});
    document.querySelector("[data-academy-phenomenon]")?.addEventListener("click",()=>{if(phenomenon)renderPhenomenonDetail(phenomenon);});
    document.querySelector("[data-academy-tool]")?.addEventListener("click",()=>{if(tool)renderToolDetail(tool);});
    if(module.practice)bindAcademyPractice(module.practice);
    const form=document.getElementById("academy-quiz");
    const completion=form?.querySelector("[data-study-completion]");
    form?.querySelector("[data-study-overview]")?.addEventListener("click",renderAcademyStudy);
    form?.querySelector("[data-study-continue]")?.addEventListener("click",()=>{
      const route=academyStudyRoute(dataCache?.academyStudy,dataCache?.academyModules||[],academyCompleted());
      if(route.next)renderAcademyModule(route.next,"study");else renderAcademyStudy();
    });
    if(guided&&form&&reading&&questions.length){
      bindGuidedAcademyQuiz(form,questions,()=>{
        const saved=completeAcademyModule(module);
        if(completion){completion.hidden=!saved;if(saved){const route=academyStudyRoute(dataCache?.academyStudy,dataCache?.academyModules||[],academyCompleted());completion.querySelector("[data-study-continue]").textContent=route.next?"Fortsett: "+route.next.title+" →":"Tilbake til studiekartet →";}}
        return saved;
      });
      return;
    }
    form?.addEventListener("submit",event=>{
      event.preventDefault();
      if(!reading||!questions.length)return;
      let correct=0;
      questions.forEach((q,i)=>{
        const selected=form.querySelector('input[name="academy_'+i+'"]:checked');
        const value=selected?Number(selected.value):-1;
        if(value===q.correct)correct++;
        const feedback=form.querySelector('[data-academy-feedback="'+i+'"]');
        if(feedback)feedback.textContent=(value===q.correct?"Riktig. ":"Undersøk videre. ")+(q.feedback[value]||"Velg et svar.");
      });
      const result=document.getElementById("academy-result");
      if(!result)return;
      if(correct===questions.length){
        const saved=completeAcademyModule(module);
        result.textContent=saved?"Modulen er fullført. Du kan gå videre til neste fagmodul.":"Alle svar er riktige, men fremdriften kunne ikke lagres.";
        if(completion){completion.hidden=!saved;if(saved){const route=academyStudyRoute(dataCache?.academyStudy,dataCache?.academyModules||[],academyCompleted());completion.querySelector("[data-study-continue]").textContent=route.next?"Fortsett: "+route.next.title+" →":"Tilbake til studiekartet →";}}
      }else {if(completion)completion.hidden=true;result.textContent=correct+" av "+questions.length+" riktige. Les forklaringene og prøv på nytt.";}
    });
  }



  // Ephemeral mastery: a correct answer removes a question from the next round.
  // Nothing is written until every question has been answered correctly.
  function createAcademyQuizState(questions) {
    const mastered=new Set();
    let queue=questions.map((_,index)=>index),round=1,cursor=0,answered=false;
    return {
      snapshot:()=>({index:queue[cursor]??null,round,position:cursor+1,length:queue.length,mastered:mastered.size,total:questions.length,answered,done:mastered.size===questions.length}),
      answer(value){
        const index=queue[cursor],q=questions[index];
        if(answered||!q||!Number.isInteger(value)||value<0||value>=q.options.length)return null;
        answered=true;
        const correct=value===q.correct;
        if(correct)mastered.add(index);
        return {correct,feedback:q.feedback[value]||""};
      },
      advance(){
        if(!answered||mastered.size===questions.length)return false;
        cursor++;answered=false;
        if(cursor>=queue.length){queue=questions.map((_,i)=>i).filter(i=>!mastered.has(i));cursor=0;round++;}
        return true;
      }
    };
  }

  function bindGuidedAcademyQuiz(form,questions,onComplete) {
    const state=createAcademyQuizState(questions);
    const fields=Array.from(form.querySelectorAll("[data-quiz-question]"));
    const submit=form.querySelector('button[type="submit"]'),next=form.querySelector("[data-quiz-next]"),retry=form.querySelector("[data-quiz-retry]");
    const result=form.querySelector("#academy-result"),progress=form.querySelector("[data-quiz-progress]"),round=form.querySelector("[data-quiz-round]");
    const meter=form.querySelector("progress");
    function finish(){
      const saved=onComplete();
      result.textContent=saved?"Modulen er fullført. Du kan gå videre til neste fagmodul.":"Alle svar er riktige, men fremdriften kunne ikke lagres.";
      retry.hidden=saved;
    }
    function draw(moveFocus=false){
      const s=state.snapshot();
      fields.forEach((field,i)=>{
        field.hidden=s.done||i!==s.index;
        field.disabled=field.hidden||s.answered;
        if(i===s.index&&!s.answered){field.querySelectorAll("input").forEach(input=>{input.checked=false;});field.querySelector("[data-academy-feedback]").textContent="";}
      });
      progress.textContent=s.mastered+" av "+s.total+" mestret";
      meter.value=s.mastered;
      round.textContent=s.done?"Alle spørsmål mestret":(s.round===1?"Første runde":"Repetisjon "+(s.round-1))+" · Spørsmål "+s.position+" av "+s.length;
      submit.hidden=s.done||s.answered;submit.disabled=!fields[s.index]?.querySelector("input:checked");
      next.hidden=s.done||!s.answered;
      if(moveFocus&&!s.done){const legend=fields[s.index]?.querySelector("legend");if(legend){legend.tabIndex=-1;legend.focus({preventScroll:true});}}
    }
    form.addEventListener("change",()=>{const s=state.snapshot();if(!s.answered&&!s.done)submit.disabled=!fields[s.index]?.querySelector("input:checked");});
    form.addEventListener("submit",event=>{
      event.preventDefault();
      const s=state.snapshot(),selected=fields[s.index]?.querySelector("input:checked");
      if(!selected)return;
      const answer=state.answer(Number(selected.value));if(!answer)return;
      const feedback=fields[s.index].querySelector("[data-academy-feedback]");
      feedback.textContent=(answer.correct?"Riktig. ":"Undersøk videre. ")+answer.feedback;
      const after=state.snapshot();
      progress.textContent=after.mastered+" av "+after.total+" mestret";meter.value=after.mastered;
      fields[s.index].disabled=true;submit.hidden=true;
      next.hidden=after.done;
      if(after.done){round.textContent="Alle spørsmål mestret";finish();}
    });
    next.addEventListener("click",()=>{if(state.advance())draw(true);});
    retry.addEventListener("click",finish);
    draw();
  }

  function bindStudyAcademyLesson(phases) {
    const lesson=document.querySelector(".psyko-guided-lesson");
    if(!lesson)return;
    let active=0,all=false;
    const sections=Array.from(lesson.querySelectorAll("[data-lesson-section]"));
    const buttons=Array.from(lesson.querySelectorAll("[data-lesson-phase]"));
    const previous=lesson.querySelector("[data-lesson-prev]"),next=lesson.querySelector("[data-lesson-next]");
    const toggle=lesson.querySelector("[data-lesson-all]"),status=lesson.querySelector("[data-lesson-progress]");
    const show=(index,focus=false)=>{
      active=Math.max(0,Math.min(phases.length-1,index));
      sections.forEach(section=>{section.hidden=!all&&Number(section.dataset.lessonSection)!==active;});
      buttons.forEach(button=>{if(!all&&Number(button.dataset.lessonPhase)===active)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");});
      previous.hidden=all;next.hidden=all||active===phases.length-1;previous.disabled=active===0;
      status.textContent=all?"Hele leksjonen":(active+1)+" av "+phases.length+" · "+phases[active];
      toggle.setAttribute("aria-pressed",String(all));toggle.textContent=all?"Vis én fase om gangen":"Vis hele leksjonen";
      if(focus){const heading=sections[active]?.querySelector("h4");if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:"start"});}}
    };
    buttons.forEach(button=>button.addEventListener("click",()=>{all=false;show(Number(button.dataset.lessonPhase),true);}));
    previous.addEventListener("click",()=>show(active-1,true));
    next.addEventListener("click",()=>show(active+1,true));
    toggle.addEventListener("click",()=>{all=!all;show(active);});
    show(0);
  }

  function bindGuidedAcademyLesson() {
    const root=document.querySelector("[data-lesson-root]");
    if(!root)return;
    const nav=root.querySelector("[data-lesson-navigation]");
    if(!nav)return;
    const panels=Array.from(root.children).filter(el=>el.matches("section,form"));
    if(!panels.length)return;
    const steps=panels.map((panel,index)=>({panel,title:panel.querySelector("h4")?.textContent?.trim()||"Fagsteg "+(index+1)}));
    const toggle=nav.querySelector("[data-lesson-mode]"),controls=nav.querySelector("[data-lesson-controls]");
    const position=nav.querySelector("[data-lesson-position]"),progress=nav.querySelector("[data-lesson-progress]");
    const select=nav.querySelector("[data-lesson-select]"),prev=nav.querySelector("[data-lesson-prev]"),next=nav.querySelector("[data-lesson-next]");
    let guided=false,index=0;
    select.replaceChildren(...steps.map((step,i)=>{const option=document.createElement("option");option.value=String(i);option.textContent=(i+1)+". "+step.title;return option;}));
    function draw(focus=false){
      root.classList.toggle("psyko-lesson-guided",guided);
      controls.hidden=!guided;position.hidden=!guided;
      toggle.setAttribute("aria-pressed",String(guided));
      toggle.textContent=guided?"Vis hele fagmodulen":"Start fagreise →";
      steps.forEach((step,i)=>{step.panel.hidden=guided&&i!==index;});
      position.textContent=(index+1)+" av "+steps.length+" · "+steps[index].title;
      progress.max=steps.length;progress.value=index+1;select.value=String(index);
      prev.disabled=index===0;next.disabled=index===steps.length-1;
      if(focus&&guided){
        const heading=steps[index].panel.querySelector("h4");
        if(heading){heading.setAttribute("tabindex","-1");heading.focus({preventScroll:true});}
        nav.scrollIntoView({block:"start",behavior:"instant"});
      }
    }
    function move(value){if(!Number.isInteger(value)||value<0||value>=steps.length)return;index=value;draw(true);}
    toggle.addEventListener("click",()=>{guided=!guided;draw(guided);});
    select.addEventListener("change",()=>move(Number(select.value)));
    prev.addEventListener("click",()=>move(index-1));
    next.addEventListener("click",()=>move(index+1));
    draw();
  }

  function bindAcademyPractice(practice) {
    const host=document.querySelector("[data-practice-content]");
    if(!host||!Array.isArray(practice.stages)||!practice.stages.length)return;
    let step=0,selected=null,finished=false;
    const draw=(moveFocus=false)=>{
      if(finished){
        host.innerHTML='<h5 tabindex="-1" data-practice-heading>Kasuset er gjennomført</h5><p>Du har vurdert begge beslutningene. Gå gjerne tilbake til teorisammenligningen og begrunn valgene med egne ord.</p><button type="button" class="psychology-room-back" data-practice-reset>Prøv på nytt</button>';
        host.querySelector("[data-practice-reset]").addEventListener("click",()=>{step=0;selected=null;finished=false;draw(true);});
      }else{
        const stage=practice.stages[step];
        host.innerHTML=`<h5 tabindex="-1" data-practice-heading data-practice-step>Beslutning ${step+1} av ${practice.stages.length}</h5><p>${escapeHtml(stage.evidence)}</p><fieldset class="psychology-room-question"><legend>${escapeHtml(stage.prompt)}</legend>${stage.options.map((option,i)=>`<label><input type="radio" name="academy_practice_choice" value="${i}" ${selected===i?"checked":""}> <span>${escapeHtml(option.label)}</span></label>`).join("")}</fieldset><p data-practice-feedback role="status">${selected===null?"":escapeHtml((selected===stage.best?"Godt begrunnet valg. ":"Vurder dette videre. ")+stage.options[selected].feedback)}</p><button type="button" class="psychology-room-primary" data-practice-next ${selected===null?"disabled":""}>${step+1===practice.stages.length?"Avslutt kasus":"Neste beslutning"}</button>`;
        host.querySelectorAll('input[name="academy_practice_choice"]').forEach(input=>input.addEventListener("change",()=>{
          selected=Number(input.value);
          host.querySelector("[data-practice-feedback]").textContent=(selected===stage.best?"Godt begrunnet valg. ":"Vurder dette videre. ")+stage.options[selected].feedback;
          host.querySelector("[data-practice-next]").disabled=false;
        }));
        host.querySelector("[data-practice-next]").addEventListener("click",()=>{
          if(selected===null)return;
          if(step+1===practice.stages.length)finished=true;else step++;
          selected=null;draw(true);
        });
      }
      if(moveFocus)host.querySelector("[data-practice-heading]")?.focus();
    };
    draw();
  }

  // Deduplicate exact URLs while preserving every theory-specific source annotation.
  function researchCatalog() {
    const grouped = new Map();
    for (const theory of dataCache?.theories || []) {
      for (const source of theory.reference_links || []) {
        if (!source?.title || !source.supports || !/^https:\/\/[^\s"'<>]+$/.test(String(source.url || ""))) continue;
        let parsed;
        try { parsed = new URL(source.url); } catch { continue; }
        if (parsed.protocol !== "https:" || parsed.username || parsed.password) continue;
        if (!grouped.has(source.url)) grouped.set(source.url,{url:source.url,title:source.title,host:parsed.hostname,uses:[]});
        grouped.get(source.url).uses.push({theoryId:theory.id,theoryTitle:theory.title,chapterId:theory.chapter_id,
          sourceTitle:source.title,supports:source.supports});
      }
    }
    return [...grouped.values()].sort((a,b)=>a.title.localeCompare(b.title,"nb"));
  }
  // First local retrieval adapter. It only reads public teaching catalogs.
  // No generated advice, model inference, session storage or query transmission.
  function knowledgeIndex() {
    const catalog=dataCache||{};
    return [
      ...(catalog.theories||[]).map(t=>({id:t.id,kind:"theory",title:t.title,
        summary:t.teaching_view?.idea||t.idea||"",limit:t.teaching_view?.limit||t.limit||"",
        terms:[t.founders,t.chapter_id,t.id],catalogPath:"data/psychology/psychology_theories.json",source:t})),
      ...(catalog.phenomena||[]).map(t=>({id:t.id,kind:"phenomenon",title:t.title,
        summary:t.short||"",limit:"Faglig begrep, ikke en vurdering av en person.",terms:[t.id,t.category,t.description],catalogPath:"data/psychology/psychology_phenomena.json",source:t})),
      ...(catalog.tools||[]).map(t=>({id:t.id,kind:"tool",title:t.title,
        summary:t.short||"",limit:"Frivillig refleksjonsverktøy. Ikke behandling eller en individuell anbefaling.",terms:[t.id,...(t.when_to_use||[])],catalogPath:"data/psychology/cbt_tools.json",source:t})),
      ...(catalog.academyModules||[]).map(t=>({id:t.id,kind:"academy",title:t.title,summary:t.goal||"",limit:"Introduksjon til fagstoff, ikke formell utdanning.",terms:[t.id,t.theory,t.chapter,t.goal],catalogPath:"data/psychology/psykoakademiet.json",source:t}))
    ];
  }
  function renderKnowledge(restore = false) {
    const previous = restore === true ? knowledgeReturn : null;
    knowledgeReturn = null;
    setActiveSection("theories", "knowledge");
    const index=knowledgeIndex(),labels={theory:"Psykoteori",phenomenon:"Fenomen",tool:"Refleksjonsverktøy",academy:"PsykoAkademiet"};
    setContent(shell(backButton()+`<section class="academy-intro psychology-room-section"><div class="psychology-room-eyebrow">PSYKOAI · LOKALT FAGOPPSLAG 0.2</div><h3>Søk i fagkunnskapen</h3>
      <p>Søk etter fagord, forskere eller tema. Du kan også skrive «Hva er tilknytning?» eller «Forklar konformitet». Dette er et kildebasert oppslag, ikke en språkmodell eller en samtalepartner. Du får eksisterende fagtekst, ikke et generert svar.</p>
      <p class="psychology-room-muted">Ingen private notater, screeningdata eller mål leses. Søket kjøres lokalt og lagres ikke. Bruk fagord fremfor personlige helseopplysninger.</p>
      <button type="button" class="psychology-room-back" data-knowledge-tutor>PsykoAI · lær med akademiet →</button>
      <div class="research-filters"><label>Fagord<input id="knowledge-query" type="search" maxlength="120" autocomplete="off" placeholder="For eksempel hukommelse"></label>
      <label>Innholdstype<select id="knowledge-kind"><option value="">Alle typer</option><option value="theory">Teori</option><option value="phenomenon">Fenomen</option><option value="tool">Verktøy</option><option value="academy">Fagmodul</option></select></label></div>
      <div class="life-actions">${["hukommelse","tilknytning","konformitet","bekreftelsesbias"].map(q=>`<button type="button" class="psychology-room-back" data-knowledge-topic="${q}">${q}</button>`).join("")}</div></section>
      <p id="knowledge-count" role="status"></p><section class="research-results" id="knowledge-results" aria-label="Faglige treff"></section>`));
    bindBack();
    document.querySelector("[data-knowledge-tutor]")?.addEventListener("click",()=>renderAcademyTutor());
    const query=document.getElementById("knowledge-query"),kind=document.getElementById("knowledge-kind"),results=document.getElementById("knowledge-results"),count=document.getElementById("knowledge-count");
    const normalize=v=>String(v||"").toLocaleLowerCase("nb").replace(/[_-]/g," ");
    function update(){
      const cleaned=normalize(query.value).trim().replace(/^(hva (er|betyr)|forklar|definer|hva menes med)\s+/u,"");
      const terms=cleaned.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      if(!terms.length){count.textContent=index.length+" fagoppføringer tilgjengelig";results.innerHTML="<p>Velg et tema eller skriv et fagord for å begynne.</p>";return;}
      const matches=index.filter(e=>!kind.value||e.kind===kind.value).map(e=>{
        const title=normalize(e.title),body=normalize([e.summary,...e.terms].join(" "));
        const score=terms.every(t=>title.includes(t)||body.includes(t))?terms.reduce((n,t)=>n+(title.includes(t)?5:1),0):0;
        return {e,score};
      }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.e.title.localeCompare(b.e.title,"nb"));
      count.textContent=matches.length+" faglige treff"+(matches.length>12?" · viser de 12 første":"");
      const registeredSources=e=>{const theory=e.kind==="theory"?e.source:e.kind==="academy"?findById(dataCache?.theories||[],e.source.theory):null;return (theory?.reference_links||[]).filter(r=>r?.title&&r.supports&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))).slice(0,3);};
      results.innerHTML=matches.slice(0,12).map(({e})=>`<article class="research-source"><p class="research-host">${labels[e.kind]} · ${escapeHtml(e.id)}</p><h4>${escapeHtml(e.title)}</h4><p>${escapeHtml(e.summary)}</p><p class="psychology-room-muted">${escapeHtml(e.limit)}</p>
        <details class="knowledge-provenance"><summary>Kildegrunnlag og oppførings-ID</summary><p class="research-host">${escapeHtml(e.catalogPath)} · ${escapeHtml(e.id)}</p>${registeredSources(e).length?`<p>Registrerte referanser ${e.kind==="academy"?"for tilknyttet teori":"for teorien"} (ikke kontrollert på nytt):</p><ul>${registeredSources(e).map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul>`:"<p>Ingen direkte forskningsreferanser vises for denne oppføringen. Les originaloppføringen og eventuelt relatert fagstoff.</p>"}</details><button type="button" class="psychology-room-back" data-knowledge-open="${escapeHtml(e.kind+":"+e.id)}">Åpne original fagoppføring${e.kind==="theory"?" og kilder":""} →</button></article>`).join("")||"<p>Ingen fagoppføringer samsvarer med søket. Prøv et kortere fagord. Oppslaget gir ikke personlig helsehjelp.</p>";
      results.querySelectorAll("[data-knowledge-open]").forEach(b=>b.addEventListener("click",()=>{
        const e=index.find(x=>x.kind+":"+x.id===b.dataset.knowledgeOpen);if(!e)return;
        knowledgeReturn = { query: query.value, kind: kind.value };
        if(e.kind==="theory")renderTheoryDetail(e.source, "knowledge-result");
        else if(e.kind==="phenomenon")renderPhenomenonDetail(e.source, {type:"knowledge"});
        else if(e.kind==="academy")renderAcademyModule(e.source, "knowledge-result");
        else renderToolDetail(e.source, {type:"knowledge"});
      }));
    }
    if(previous){query.value=previous.query;kind.value=previous.kind;}
    query.addEventListener("input",update);kind.addEventListener("change",update);
    document.querySelectorAll("[data-knowledge-topic]").forEach(b=>b.addEventListener("click",()=>{query.value=b.dataset.knowledgeTopic;kind.value="";update();}));
    update();
  }

  function renderResearchLibrary() {
    setActiveSection("theories", "library");
    const catalog=researchCatalog();
    const chapters=dataCache?.theoryChapters || [];
    setContent(shell(backButton("theories")+`<section class="academy-intro psychology-room-section">
      <div class="psychology-room-eyebrow">FORSKNINGSBIBLIOTEKET</div>
      <h3>Fra teori til kilde</h3><p>Søk i kildene som allerede er registrert i Psykoteori. Se hva hver referanse underbygger, og hvilke teorier den er knyttet til.</p>
      <p class="psychology-room-muted">${catalog.length} unike nettadresser · ${catalog.reduce((n,r)=>n+r.uses.length,0)} faglige kildekoblinger. Registeret inneholder blant annet forskningsartikler, bøker, arkiver og institusjonskilder. Tilgjengelighet, fagfellevurdering og fulltekst er ikke kontrollert på nytt.</p>
      <div class="research-filters"><label>Søk i kilder<input id="research-search" type="search" placeholder="Tittel, teori eller faglig tema" autocomplete="off"></label>
      <label>Fagkapittel<select id="research-chapter"><option value="">Alle fagkapitler</option>${chapters.map(ch=>`<option value="${escapeHtml(ch.id)}">${escapeHtml(ch.title)}</option>`).join("")}</select></label></div></section>
      <p id="research-count" role="status"></p><section id="research-results" class="research-results" aria-label="Kilder"></section>
      <button type="button" class="psychology-room-back" id="research-more">Vis flere kilder</button>`));
    bindBack();
    const search=document.getElementById("research-search"),chapter=document.getElementById("research-chapter");
    const result=document.getElementById("research-results"),count=document.getElementById("research-count"),more=document.getElementById("research-more");
    let limit=20;
    function renderResults(){
      const terms=String(search.value||"").toLocaleLowerCase("nb").trim().split(/\s+/).filter(Boolean);
      const filtered=catalog.filter(r=>{
        const uses=r.uses.filter(u=>!chapter.value||u.chapterId===chapter.value);
        const hay=[r.title,r.host,...uses.flatMap(u=>[u.theoryTitle,u.sourceTitle,u.supports])].join(" ").toLocaleLowerCase("nb");
        return uses.length&&terms.every(term=>hay.includes(term));
      });
      count.textContent=filtered.length+" av "+catalog.length+" kilder";
      result.innerHTML=filtered.slice(0,limit).map(r=>`<article class="research-source"><p class="research-host">${escapeHtml(r.host)}</p><h4><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a></h4>
        <h5>Faglig bruk</h5><ul>${r.uses.filter(u=>!chapter.value||u.chapterId===chapter.value).map(u=>`<li><button type="button" class="research-theory-link" data-library-theory="${escapeHtml(u.theoryId)}">${escapeHtml(u.theoryTitle)} →</button><p>${escapeHtml(u.supports)}</p></li>`).join("")}</ul></article>`).join("")||"<p>Ingen kilder passer søket.</p>";
      more.hidden=filtered.length<=limit;
      result.querySelectorAll("[data-library-theory]").forEach(button=>button.addEventListener("click",()=>{
        const theory=findById(dataCache?.theories||[],button.dataset.libraryTheory);
        if(theory)renderTheoryDetail(theory);
      }));
    }
    for(const input of [search,chapter])input.addEventListener(input===search?"input":"change",()=>{limit=20;renderResults();});
    more.addEventListener("click",()=>{limit+=20;renderResults();});
    renderResults();
  }

  function directorySearch(labelText) {
    return `<div class="psyko-directory-search"><label for="psyko-directory-query">${escapeHtml(labelText)}</label><input id="psyko-directory-query" type="search" placeholder="Skriv for å søke" autocomplete="off"><p id="psyko-directory-count" role="status"></p></div>`;
  }

  function bindDirectorySearch(itemSelector, groupSelector = null) {
    const input = document.getElementById("psyko-directory-query");
    const count = document.getElementById("psyko-directory-count");
    if (!input || !count) return;
    const items = Array.from(document.querySelectorAll(itemSelector));
    const groups = groupSelector ? Array.from(document.querySelectorAll(groupSelector)) : [];
    const normalize = text => String(text || "").toLocaleLowerCase("nb").trim();
    const filter = () => {
      const query = normalize(input.value);
      let visible = 0;
      for (const item of items) {
        item.hidden = !normalize(item.textContent).includes(query);
        if (!item.hidden) visible++;
      }
      for (const group of groups) group.hidden = !Array.from(group.querySelectorAll(itemSelector)).some(item => !item.hidden);
      count.textContent = visible + " av " + items.length + " treff";
    };
    input.addEventListener("input", filter);
    filter();
  }

  function renderTheoryList() {
    setActiveSection("theories", "theories");
    const chapters = dataCache?.theoryChapters || [];
    const theories = dataCache?.theories || [];
    const sections = chapters.map((chapter) => {
      const grouped = theories.filter((item) => item.chapter_id === chapter.id);
      if (!grouped.length) return "";
      return '<section class="psychology-room-theory-group"><div class="psychology-room-theory-head"><h4>' +
        escapeHtml(chapter.title) + '</h4><a href="' + escapeHtml(theoryChapterLink(chapter.id)) +
        '">Les fagverkskapittelet ↗</a></div><div class="psychology-room-list">' +
        grouped.map((item) => '<button class="psychology-room-list-item psychology-room-card" type="button" data-theory-id="' +
          escapeHtml(item.id) + '"><strong>' + escapeHtml(item.title) + '</strong><span>' +
          escapeHtml(item.teaching_view?.idea || item.idea) + '</span></button>').join("") + '</div></section>';
    }).join("");
    setContent(shell(backButton() + '<section class="psychology-room-section"><h3>Psykoteori</h3><p class="psychology-room-muted">' +
      escapeHtml(dataCache?.theoryIntroduction || "Innføring i psykologiske teorier.") +
      '</p><button type="button" class="psychology-room-primary" data-open-library="1">Åpne Forskningsbiblioteket →</button><p><a class="psychology-room-fagverk-link" href="https://paradispartiet.github.io/History-Go/fagverk.html?subject=psykologi">Åpne hele psykologifagverket ↗</a></p></section>' +
      (dataCache?.errors?.theories ? "" : directorySearch("Søk i teoriene")) + '<div class="psyko-compact-directory">' + (sections || catalogFailure("theories", "Ingen teorier funnet.")) + '</div>' + 
      (dataCache?.theorySafetyNote ? '<p class="psychology-room-safety-note">' + escapeHtml(dataCache.theorySafetyNote) + '</p>' : '')));
    bindBack();
    bindDirectorySearch("[data-theory-id]", ".psychology-room-theory-group");
    document.querySelector("[data-open-library]")?.addEventListener("click", renderResearchLibrary);
    document.querySelectorAll("[data-theory-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(theories, button.dataset.theoryId);
        if (theory) renderTheoryDetail(theory);
      });
    });
  }

  function renderTheoryDetail(theory, returnTo = "theories") {
    setActiveSection("theories", "theories");
    const theories = dataCache?.theories || [];
    const chapter = (dataCache?.theoryChapters || []).find((item) => item.id === theory.chapter_id);
    const comparison = findById(theories, theory.compare_with);
    const related = (theory.related_phenomena || []).map((id) =>
      findById(dataCache?.phenomena || [], id)).filter(Boolean);
    const reading = theory.teaching_view || theory;
    const information = [
      ["Kjerneidé", reading.idea],
      ["Hvordan undersøkes dette?", reading.method],
      ["Begrensninger og kritikk", reading.limit],
      ["Undervisningseksempel 1 (hypotetisk)", theory.example],
      ["Undervisningseksempel 2 (hypotetisk)", theory.example_secondary]
    ].map(([heading, value]) => '<section><h4>' + escapeHtml(heading) + '</h4><p>' +
      escapeHtml(value || "") + '</p></section>').join("");
    const comparisonHtml = comparison
      ? '<section class="psychology-room-theory-compare"><h4>Sammenlign teoriene</h4><p>' +
        escapeHtml(theory.contrast || "") + '</p><button type="button" class="psychology-room-mini-action" data-theory-compare="' +
        escapeHtml(comparison.id) + '">Se ' + escapeHtml(comparison.title) + ' →</button></section>'
      : '';
    const phenomenaHtml = related.length
      ? '<section class="psychology-room-section"><h4>Beslektede fenomener</h4><div class="psychology-room-theory-links">' +
        related.map((item) => '<button type="button" class="psychology-room-mini-action" data-theory-phenomenon="' +
          escapeHtml(item.id) + '">' + escapeHtml(item.title) + ' →</button>').join("") + '</div></section>'
      : '';
    const additionalEmnes = Array.isArray(theory.related_emne_links)
      ? theory.related_emne_links.filter((item) => item?.emne_id && item.title && item.why && item.emne_id !== theory.emne_id)
      : [];
    const extraEmneHtml = additionalEmnes.length
      ? '<div class="psychology-room-theory-related-emner"><h5>Også relevant for</h5>' +
        additionalEmnes.map((item) => '<p><a class="psychology-room-fagverk-link" href="' +
          escapeHtml(theoryEmneLink(item.emne_id)) + '">' + escapeHtml(item.title) +
          ' ↗</a><span> ' + escapeHtml(item.why) + '</span></p>').join("") + '</div>'
      : '';
    const references = Array.isArray(theory.reference_links) ? theory.reference_links.filter((item) =>
      item && /^https:\/\/[^\s"'<>]+$/.test(String(item.url || "")) && item.title && item.supports) : [];
    const featuredUrls = Array.isArray(reading.featured_reference_urls)
      ? reading.featured_reference_urls : [];
    const featured = featuredUrls.length
      ? featuredUrls.map((url) => references.find((item) => item.url === url)).filter(Boolean)
      : references;
    const preferred = featuredUrls.length ? featured.slice(0, 4) : references;
    const remaining = featuredUrls.length
      ? references.filter((item) => !preferred.some((selected) => selected.url === item.url))
      : [];
    const referenceItems = (items) => '<ul class="psychology-room-theory-references">' +
      items.map((item) => '<li><a href="' + escapeHtml(item.url) +
        '" target="_blank" rel="noopener noreferrer">' + escapeHtml(item.title) +
        ' ↗</a><span>' + escapeHtml(item.supports) + '</span></li>').join("") + '</ul>';
    const sourcesHtml = references.length
      ? '<section class="psychology-room-theory-source"><h4>Kilder og videre lesning</h4>' +
        '<p>Kildene viser den historiske bakgrunnen og forskningen bak kortet. For fordypning, se psykologifagverket.</p>' +
        referenceItems(preferred) +
        (remaining.length ? '<details><summary>Vis flere kilder (' + remaining.length +
          ')</summary>' + referenceItems(remaining) + '</details>' : '') +
        '</section>'
      : '';
    setContent(shell(backButton(returnTo) + '<article class="psychology-room-detail psychology-room-theory-detail">' +
      '<div class="psychology-room-kicker">Psykoteori · ' + escapeHtml(chapter?.title || "Psykologi") + '</div>' +
      '<h3>' + escapeHtml(theory.title) + '</h3><p class="psychology-room-muted">' +
      escapeHtml(theory.founders || "") + ' · ' + escapeHtml(reading.period || theory.period || "") + '</p>' +
      renderChapterIllustration(theory.chapter_id) + information + comparisonHtml + phenomenaHtml + sourcesHtml +
      '<section class="psychology-room-theory-source"><h4>Fordypning i psykologifagverket</h4>' +
      '<p>Kortet er en innføring. Les hele fagkapittelet for forskning, historikk og kildegrunnlag.</p>' +
      '<div class="psychology-room-theory-links"><a class="psychology-room-fagverk-link" href="' +
      escapeHtml(theoryChapterLink(theory.chapter_id)) + '">Les ' + escapeHtml(chapter?.title || "kapittelet") +
      ' ↗</a><a class="psychology-room-fagverk-link" href="' + escapeHtml(theoryEmneLink(theory.emne_id)) +
      '">Åpne tilknyttet fagverksemne ↗</a></div>' + extraEmneHtml + '</section>' +
      (dataCache?.theorySafetyNote ? '<p class="psychology-room-safety-note">' + escapeHtml(dataCache.theorySafetyNote) + '</p>' : '') +
      '</article>'));
    bindBack();
    document.querySelector("[data-theory-compare]")?.addEventListener("click", () => {
      if (comparison) renderTheoryDetail(comparison, returnTo);
    });
    document.querySelectorAll("[data-theory-phenomenon]").forEach((button) => {
      button.addEventListener("click", () => {
        const phenomenon = findById(dataCache?.phenomena || [], button.dataset.theoryPhenomenon);
        if (phenomenon) renderPhenomenonDetail(phenomenon, { type: "theory", theoryId: theory.id });
      });
    });
  }

  function renderTheoryCrossLinks(phenomenon) {
    const theories = (dataCache?.theories || []).filter((item) =>
      Array.isArray(item.related_phenomena) && item.related_phenomena.includes(phenomenon.id));
    if (!theories.length) return "";
    return '<section class="psychology-room-section"><h4>Teoretisk bakgrunn</h4><div class="psychology-room-theory-links">' +
      theories.map((item) => '<button type="button" class="psychology-room-mini-action" data-phenomenon-theory="' +
        escapeHtml(item.id) + '">' + escapeHtml(item.title) + ' →</button>').join("") + '</div></section>';
  }


  // Fictional situations for education; choices are never scored or stored.
  const RELATIONSHIP_SCENARIOS = [
  {
    "id": "naerhet",
    "title": "Nærhet og trygghet",
    "theory": "tilknytning",
    "scene": "En venn ønsker mer kontakt enn vanlig, mens den andre trenger tid alene. Begge er usikre på hva forskjellen betyr.",
    "question": "Hvilken tilnærming gir plass til begge behov?",
    "options": [
      [
        "Bestem hvilken tilknytningstype vennen har.",
        "En enkelt situasjon kan ikke fastslå en tilknytningstype. Slike merkelapper kan skjule hva som faktisk skjer."
      ],
      [
        "Spør hva slags kontakt hver av dem ønsker, uten å anta motiv.",
        "Dette åpner for at behov og forventninger kan uttrykkes, uten at en person må endre seg for å passe en kategori."
      ],
      [
        "Anta at ønsket om alenetid betyr avvisning.",
        "Det er én mulig tolkning, men ikke et observert faktum."
      ]
    ],
    "reflection": "Hva er observert, og hva er antatt? Hvilke behov har blitt uttrykt direkte?"
  },
  {
    "id": "kommunikasjon",
    "title": "Kommunikasjon og misforståelser",
    "theory": "hverdagsattribusjon_og_vaner",
    "scene": "En kollega svarer kort på en melding. Mottakeren tolker det som irritasjon, men kjenner ikke omstendighetene.",
    "question": "Hva kan skille observasjon fra tolkning?",
    "options": [
      [
        "Beskriv det korte svaret og spør om tidspunktet passer.",
        "Dette skiller det observerbare fra mulige forklaringer og åpner for avklaring."
      ],
      [
        "Konkluder med at kollegaen er respektløs.",
        "Atferden alene gir ikke sikker informasjon om personlighet eller motiv."
      ],
      [
        "Søk bare etter tidligere eksempler som støtter tolkningen.",
        "Det kan gjøre andre forklaringer vanskeligere å få øye på."
      ]
    ],
    "reflection": "Hvilke alternative forklaringer finnes? Hva kan avklares uten anklager?"
  },
  {
    "id": "grenser",
    "title": "Grenser og selvbestemmelse",
    "theory": "selvbestemmelsesteori",
    "scene": "En person blir invitert til en sosial aktivitet, men ønsker å avslå. Gruppen argumenterer for at alle bør delta.",
    "question": "Hvordan kan valgfrihet ivaretas?",
    "options": [
      [
        "Krev at personen forklarer private grunner.",
        "Et nei kan respekteres uten at personen må utlevere seg."
      ],
      [
        "Avtal at personen må delta for å bevise lojalitet.",
        "Dette gjør tilhørighet betinget av ettergivenhet."
      ],
      [
        "Respekter avslaget og la en ny invitasjon være frivillig.",
        "Det gir rom for selvbestemmelse samtidig som kontakten kan fortsette."
      ]
    ],
    "reflection": "Hvilke valg er faktisk frivillige? Hvordan kan et nei mottas respektfullt?"
  },
  {
    "id": "konflikt",
    "title": "Følelser i en uenighet",
    "theory": "emosjonsregulering",
    "scene": "To venner blir frustrerte under en diskusjon. Den ene ønsker en kort pause, den andre vil fortsette.",
    "question": "Hvilken mulighet kan vurderes dersom begge føler seg trygge?",
    "options": [
      [
        "Krev at begge skjuler følelsene.",
        "Å skjule uttrykk er ikke det samme som å endre følelsene eller løse uenigheten."
      ],
      [
        "Avtal en pause og et frivillig tidspunkt for å fortsette.",
        "En pause kan gi rom for å samle seg, uten at det er en garanti for enighet."
      ],
      [
        "Anta at den roligste har rett.",
        "Synlig ro viser ikke nødvendigvis følelsen eller kvaliteten på argumentet."
      ]
    ],
    "reflection": "Hva trenger hver person for å kunne delta frivillig og respektfullt?"
  },
  {
    "id": "tilhorighet",
    "title": "Tilhørighet og sosialt press",
    "theory": "konformitet",
    "scene": "En vennegruppe er enige om et valg. En person har en annen mening, men vurderer å tie for å passe inn.",
    "question": "Hvordan kan gruppen åpne for flere syn?",
    "options": [
      [
        "Be alle skrive sin egen mening før gruppediskusjonen.",
        "Det kan redusere direkte svarpress i denne situasjonen og gjøre ulike syn synlige."
      ],
      [
        "Tolke stillhet som full enighet.",
        "Stillhet kan ha flere forklaringer og beviser ikke enighet."
      ],
      [
        "Anta at flertallet alltid vet best.",
        "Flertallet kan ta feil. Antall personer er ikke i seg selv bevis."
      ]
    ],
    "reflection": "Hva gjør det lettere eller vanskeligere å uttrykke et avvikende syn?"
  },
  {
    "id": "trygghet",
    "title": "Trygghet og handlefrihet",
    "theory": "vold_belastning_tvangskontroll",
    "scene": "En fiktiv person forteller at en nærstående overvåker kontaktene deres og truer dem når de ønsker å møte venner.",
    "question": "Hva bør prioriteres i en slik situasjon?",
    "options": [
      [
        "Be personen konfrontere den nærstående alene.",
        "Konfrontasjon kan øke risikoen. Trygghet og tilgang til hjelp kommer først."
      ],
      [
        "Gjør det til et spørsmål om å kommunisere bedre.",
        "Trusler og begrensning av handlefrihet er ikke bare en vanlig misforståelse."
      ],
      [
        "Ta bekymringen på alvor og støtt personens egne valg om trygg hjelp.",
        "Trygghet og selvbestemmelse er viktig. Ved akutt fare i Norge: ring 112. Krisesenter eller andre hjelpetjenester kan gi støtte."
      ]
    ],
    "reflection": "Hvilke trygge støttemuligheter finnes? Ingen må dele erfaringer eller konfrontere noen for å gjennomføre denne øvelsen."
  }
];
  function renderRelationships() {
    setActiveSection("home", "relationships");
    setContent(shell(backButton()+`<section class="academy-intro psychology-room-section"><div class="psychology-room-eyebrow">RELASJONSROMMET · FAG OG REFLEKSJON</div><h3>Forstå samspill</h3><p>Utforsk fiktive situasjoner og ulike handlingsmuligheter. Ingen personlighetstyper, partneranalyser eller vurderinger av dine relasjoner. Valgene lagres ikke.</p></section>
      <section class="academy-grid">${RELATIONSHIP_SCENARIOS.map((r,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-relationship-id="${r.id}"><span>TEMA ${i+1}</span><strong>${escapeHtml(r.title)}</strong><span>${escapeHtml(r.scene)}</span><span>Utforsk situasjonen →</span></button>`).join("")}</section>
      <section class="psychology-room-section"><h4>Arbeid videre med egne erfaringer</h4><button type="button" class="psychology-room-primary" data-relationship-workbench>Åpne Tankeverkstedet</button><button type="button" class="psychology-room-back" data-relationship-map>Mitt indre kart →</button><button type="button" class="psychology-room-back" data-relationship-library>Forskningsbiblioteket →</button></section>`));
    bindBack();
    document.querySelectorAll("[data-relationship-id]").forEach(button=>button.addEventListener("click",()=>{
      const scenario=RELATIONSHIP_SCENARIOS.find(r=>r.id===button.dataset.relationshipId);if(scenario)renderRelationshipScenario(scenario);
    }));
    document.querySelector("[data-relationship-workbench]")?.addEventListener("click",renderWorkbench);
    document.querySelector("[data-relationship-map]")?.addEventListener("click",renderInnerMap);
    document.querySelector("[data-relationship-library]")?.addEventListener("click",renderResearchLibrary);
  }
  function renderRelationshipScenario(r) {
    setActiveSection("home", "relationships");
    const theory=findById(dataCache?.theories||[],r.theory);
    const reading=theory?.teaching_view||theory;
    setContent(shell(backButton("relationships")+`<article class="academy-lesson psychology-room-detail relationship-lesson"><div class="psychology-room-eyebrow">RELASJONSROMMET · FIKTIV SITUASJON</div><h3>${escapeHtml(r.title)}</h3><p>${escapeHtml(r.scene)}</p>
      <section class="psyko-scenario-choice"><h4>${escapeHtml(r.question)}</h4><div class="relationship-options">${r.options.map(([choice],i)=>`<button type="button" aria-pressed="false" class="psychology-room-list-item" data-relationship-choice="${i}">${escapeHtml(choice)}</button>`).join("")}</div><p id="relationship-feedback" role="status">Velg en tilnærming for å utforske hva den kan innebære.</p></section>
      <section data-relationship-reveal hidden><h4>Refleksjon</h4><p>${escapeHtml(r.reflection)}</p></section>
      ${reading?`<section data-relationship-reveal hidden><h4>Faglig perspektiv: ${escapeHtml(theory.title)}</h4><p>${escapeHtml(reading.idea)}</p><h4>Begrensninger</h4><p>${escapeHtml(reading.limit)}</p><button type="button" class="psychology-room-back" data-relationship-theory>Les teorien og kildene →</button></section>`:""}
      <section><p>Du kan utforske alle alternativene. Valgene blir ikke lagret eller brukt til å analysere deg.</p><button type="button" class="psychology-room-primary" data-relationship-workbench>Reflekter frivillig i Tankeverkstedet →</button></section></article>`));
    bindBack();
    const buttons=document.querySelectorAll("[data-relationship-choice]");
    buttons.forEach(button=>button.addEventListener("click",()=>{
      const option=r.options[Number(button.dataset.relationshipChoice)];if(!option)return;
      buttons.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
      const feedback=document.getElementById("relationship-feedback");if(feedback)feedback.textContent=option[1];
      document.querySelectorAll("[data-relationship-reveal]").forEach(el=>{el.hidden=false;});
    }));
    document.querySelector("[data-relationship-theory]")?.addEventListener("click",()=>{if(theory)renderTheoryDetail(theory);});
    document.querySelector("[data-relationship-workbench]")?.addEventListener("click",renderWorkbench);
  }

  // The start page is a directory of actual destinations, not a collection
  // of disconnected promotional panels. Keep the six established footer tabs.
  function renderHome() { renderRoomPreview(); }

  function renderFunctionDirectory() {
    setActiveSection("home", "home");
    const groups=[
      {title:"Fag og læring",items:[
        {id:"academy",title:"PsykoAkademiet",text:"Lær gjennom fagmoduler og kunnskapskontroll.",icon:"academy",meta:dataCache?.errors?.academy?"Ikke lastet":academyCompleted().size+" av "+(dataCache?.academyModules||[]).length+" fullført"},
        {id:"theories",title:"Psykoteori",text:"Teorier, forskere og faglige begrensninger.",icon:"theories",meta:dataCache?.errors?.theories?"Ikke lastet":(dataCache?.theories||[]).length+" teorier"},
        {id:"phenomena",title:"Fenomenleksikon",text:"Utforsk psykologiske fenomener.",icon:"phenomena",meta:dataCache?.errors?.phenomena?"Ikke lastet":(dataCache?.phenomena||[]).length+" begreper"},
        {id:"library",title:"Forskningsbiblioteket",text:"Undersøk kilder og hva de underbygger.",icon:"library",meta:researchCatalog().length+" kilder"},
        {id:"knowledge",title:"PsykoAI · fagoppslag",text:"Søk lokalt i eksisterende faginnhold.",icon:"knowledge",meta:knowledgeIndex().length+" fagoppføringer"},
        {id:"lab",title:"Psykologilaboratoriet",text:"Utforsk forskningsmetoder med simulerte data.",icon:"lab",meta:LAB_EXPERIMENTS.length+" eksperimenter"}
      ]},
      {title:"Verksteder",items:[
        {id:"workbench",title:"Tankeverkstedet",text:"Skill observasjoner fra tanker og tolkninger.",icon:"workbench"},
        {id:"relationships",title:"Relasjonsrommet",text:"Utforsk fiktive situasjoner og mulige perspektiver.",icon:"relationships",meta:RELATIONSHIP_SCENARIOS.length+" verksteder"},
        {id:"tools",title:"Refleksjonsverktøy",text:"Strukturerte, frivillige verktøy.",icon:"practice"},
        {id:"exercises",title:"Øvelser",text:"Finn korte øvelser i fagrommet.",icon:"practice"}
      ]},
      {title:"Egen praksis",items:[
        {id:"journal",title:"Fri refleksjon",text:"Velg svar og utdyp med egne ord hvis du vil.",icon:"journal"},
        {id:"paths",title:"7-dagersløp",text:"Velg et tema du ønsker å fordype deg i.",icon:"paths"},
        {id:"tests",title:"Frivillig innsjekk",icon:"practice"}
      ]},
      {title:"Mitt Psyko",items:[
        {id:"profile",title:"Min oversikt",text:"Dine refleksjoner og sikkerhetskopier.",icon:"profile"},
        {id:"inner-map",title:"Mitt indre kart",text:"Lag dine egne forbindelser mellom refleksjoner.",icon:"map"},
        {id:"life",title:"Min livshistorie",text:"Bygg en tidslinje med selvvalgte hendelser.",icon:"life"},
        {id:"development",title:"Min utvikling",text:"Følg faglig læring og egne mål.",icon:"development"}
      ]}
    ];
    const special={knowledge:"data-open-knowledge",relationships:"data-open-relationships",lab:"data-open-lab"};
    const renderTile=item=>`<button type="button" class="psyko-workspace-tile" data-workspace-id="${item.id}" ${special[item.id]||'data-psych-action="'+item.id+'"'}><span class="psyko-workspace-icon" aria-hidden="true">${workspaceMark(item.id)}</span><span class="psyko-workspace-copy"><strong>${escapeHtml(item.title)}</strong>${item.meta?`<small>${escapeHtml(item.meta)}</small>`:""}</span></button>`;
    const firstError = Object.keys(dataCache?.errors || {})[0];
    setContent(shell(`${firstError ? catalogFailure(firstError, "", "home") : ""}<button type="button" class="psychology-room-primary psyko-preview-entry" data-open-room-preview>Til romvisning →</button><div class="psyko-workspace-groups psyko-home-directory">${groups.map((group,i)=>`<section class="psyko-workspace-group" data-workspace-group-size="${group.items.length}" aria-labelledby="workspace-group-${i}"><header><h3 id="workspace-group-${i}">${group.title}</h3></header><div class="psyko-workspace-grid">${group.items.map(renderTile).join("")}</div></section>`).join("")}</div>
      <p class="psychology-room-safety-inline">Faglig informasjon og frivillig refleksjon – ikke diagnostikk eller behandling. Private notater og mål lagres lokalt, ukryptert i nettleseren. Bruk kryptert sikkerhetskopi ved behov.</p>`));
    document.querySelector("[data-open-room-preview]")?.addEventListener("click",()=>renderRoomPreview());
    const actions={workbench:renderWorkbench,tests:renderTestList,phenomena:()=>renderPhenomenaList(),theories:renderTheoryList,academy:renderAcademy,library:renderResearchLibrary,knowledge:renderKnowledge,lab:renderLaboratory,relationships:renderRelationships,tools:renderToolsList,exercises:renderExerciseList,paths:renderPathsList,journal:renderJournal,profile:renderProfile,"inner-map":renderInnerMap,life:()=>renderLifeHistory(),development:()=>renderDevelopment()};
    document.querySelectorAll("[data-workspace-id]").forEach(button=>{
      const action=actions[button.dataset.workspaceId];if(action)button.addEventListener("click",()=>action());
    });
  }

  function renderRoomPreview(room = -1, activity = 0, focusActivity = false) {
    setActiveSection("home", "home");
    const groups=[
      {title:"Forstå",subtitle:"Fagkunnskap, forskning og læring",items:[
        {id:"phenomena",title:"Fenomenleksikon",text:"Utforsk psykologiske fenomener.",icon:"phenomena",meta:dataCache?.errors?.phenomena?"Ikke lastet":(dataCache?.phenomena||[]).length+" begreper"},
        {id:"theories",title:"Psykoteori",text:"Teorier, forskere og faglige begrensninger.",icon:"theories",meta:dataCache?.errors?.theories?"Ikke lastet":(dataCache?.theories||[]).length+" teorier"},
        {id:"academy",title:"PsykoAkademiet",text:"Lær gjennom fagmoduler og kunnskapskontroll.",icon:"academy",meta:dataCache?.errors?.academy?"Ikke lastet":academyCompleted().size+" av "+(dataCache?.academyModules||[]).length+" fullført"},
        {id:"library",title:"Forskningsbiblioteket",text:"Undersøk kilder og hva de underbygger.",icon:"library",meta:researchCatalog().length+" kilder"},
        {id:"knowledge",title:"PsykoAI · fagoppslag",text:"Søk lokalt i eksisterende faginnhold.",icon:"knowledge",meta:knowledgeIndex().length+" fagoppføringer"},
        {id:"lab",title:"Psykologilaboratoriet",text:"Utforsk forskningsmetoder med simulerte data.",icon:"lab",meta:LAB_EXPERIMENTS.length+" eksperimenter"}
      ]},
      {title:"Utforsk og reflekter",subtitle:"Praktisk arbeid på dine egne premisser",items:[
        {id:"workbench",title:"Tankeverkstedet",text:"Skill observasjoner fra tanker og tolkninger.",icon:"workbench"},
        {id:"relationships",title:"Relasjonsrommet",text:"Utforsk fiktive situasjoner og mulige perspektiver.",icon:"relationships",meta:RELATIONSHIP_SCENARIOS.length+" verksteder"},
        {id:"tools",title:"Refleksjonsverktøy",text:"Strukturerte, frivillige verktøy.",icon:"practice"},
        {id:"exercises",title:"Øvelser",text:"Finn korte øvelser i fagrommet.",icon:"practice"},
        {id:"paths",title:"7-dagersløp",text:"Velg et tema du ønsker å fordype deg i.",icon:"paths"},
        {id:"journal",title:"Fri refleksjon",text:"Velg svar og utdyp med egne ord hvis du vil.",icon:"journal"}
      ]},
      {title:"Mitt Psyko",subtitle:"Din private arbeidsflate",items:[
        {id:"profile",title:"Min oversikt",text:"Dine refleksjoner og sikkerhetskopier.",icon:"profile"},
        {id:"inner-map",title:"Mitt indre kart",text:"Lag dine egne forbindelser mellom refleksjoner.",icon:"map"},
        {id:"life",title:"Min livshistorie",text:"Bygg en tidslinje med selvvalgte hendelser.",icon:"life"},
        {id:"development",title:"Min utvikling",text:"Følg faglig læring og egne mål.",icon:"development"}
      ]}
    ];
    const special={knowledge:"data-open-knowledge",relationships:"data-open-relationships",lab:"data-open-lab"};
    const renderTile=item=>`<button type="button" class="psyko-workspace-tile" data-workspace-id="${item.id}" ${special[item.id]||'data-psych-action="'+item.id+'"'}><span class="psyko-workspace-icon" aria-hidden="true">${workspaceMark(item.id)}</span><span class="psyko-workspace-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.text)}</span>${item.meta?`<small>${escapeHtml(item.meta)}</small>`:""}</span><span aria-hidden="true" class="psyko-workspace-arrow">→</span></button>`;
    // Only the selected activity is expanded. Selection is transient UI state, not personal data.
    const activities = groups[1].items;
    const selected = Math.max(0, Math.min(activities.length - 1, Number.isInteger(activity) ? activity : 0));
    const activityDescriptions = [
      "Ta utgangspunkt i en situasjon du selv velger. Skill det du observerte fra hvordan du tolket det.",
      "Prøv forskjellige svar i en fiktiv samtale og undersøk hva perspektivene kan bety.",
      "Velg et strukturert verktøy og utforsk tanker eller handlinger trinn for trinn.",
      "Velg en kort øvelse. Du trenger ikke skrive noe for å delta.",
      "Velg et tema og utforsk én dag om gangen, i ditt eget tempo.",
      "Velg et svar eller utdyp med egne ord. Du bestemmer selv hva du vil dele med denne enheten."
    ];
    const renderActivity = () => {
      const item = activities[selected];
      return `<section class="psyko-activity" aria-label="Velg aktivitet">
        <div class="psyko-activity-select" role="group" aria-label="Aktiviteter">
          ${activities.map((entry,i)=>`<button type="button" data-activity-select="${i}" data-activity-id="${entry.id}" aria-pressed="${i===selected}">${workspaceMark(entry.id)}<span>${escapeHtml(entry.title)}</span></button>`).join("")}
        </div>
        <div class="psyko-activity-stage" data-activity-stage="${item.id}" style="--activity-index:${selected}">
          <div class="psyko-activity-art" aria-hidden="true">${workspaceMark(item.id)}<i></i><i></i><i></i></div>
          <div class="psyko-activity-copy"><p class="psyko-activity-index">AKTIVITET ${selected+1} / ${activities.length}</p><h3 tabindex="-1" data-activity-heading>${escapeHtml(item.title)}</h3><p>${escapeHtml(activityDescriptions[selected])}</p><button type="button" class="psyko-activity-start" data-workspace-id="${item.id}" ${special[item.id]||'data-psych-action="'+item.id+'"'}>Åpne ${escapeHtml(item.title)} <span aria-hidden="true">→</span></button></div>
        </div>
        <div class="psyko-activity-controls"><button type="button" data-activity-select="${selected-1}" ${selected===0?"disabled":""} aria-label="Forrige aktivitet">← Forrige</button><span aria-live="polite">${selected+1} av ${activities.length}</span><button type="button" data-activity-select="${selected+1}" ${selected===activities.length-1?"disabled":""} aria-label="Neste aktivitet">Neste →</button></div>
      </section>`;
    };
    const names=["Forstå","Utforsk","Mitt Psyko"];
    // A read-only preview of connections explicitly chosen by the user.
    // No note text, group labels or inferred associations appear on the landing screen.
    const renderPersonal = () => {
      const points = getInnerMapPositions();
      const links = getInnerMapLinks();
      const notes = getWorkbenchEntries();
      const themes = getInnerMapGroups();
      const assignments = getInnerMapAssignments();
      const byId = new Map(points.map(p=>[p.id,p]));
      const colors = ["#e5b4cd","#c4b4e7","#9ac5bd","#d8c292","#b1c8e8","#e0a3a3"];
      const color = id => colors[themes.findIndex(group=>group.id===assignments[id])] || "#d9c9df";
      const mapArt = points.length ? links.map(link=>{
        const from=byId.get(link.from),to=byId.get(link.to);
        return from&&to?`<line x1="${from.x*280}" y1="${from.y*170}" x2="${to.x*280}" y2="${to.y*170}" stroke="#d8b5d4" stroke-opacity=".65" stroke-width="1.5"/>`:"";
      }).join("")+points.map(p=>`<circle cx="${p.x*280}" cy="${p.y*170}" r="5" fill="${color(p.id)}" stroke="#fff" stroke-opacity=".4"/>`).join("") : '<ellipse cx="140" cy="85" rx="82" ry="48" fill="none" stroke="#d9b8d5" stroke-opacity=".22" transform="rotate(-20 140 85)"/><ellipse cx="140" cy="85" rx="82" ry="48" fill="none" stroke="#d9b8d5" stroke-opacity=".22" transform="rotate(45 140 85)"/><circle cx="140" cy="85" r="16" fill="none" stroke="#e5b4cd" stroke-opacity=".7"/>';
      const counts=[notes.length,points.length,getLifeHistory().length,getDevelopmentGoals().filter(goal=>goal.goal_status==="active").length];
      const labels=["Refleksjoner","Valgte kartpunkter","Livshendelser","Aktive mål"];
      return `<section class="psyko-personal-hub" aria-label="Mitt personlige univers">
        <div class="psyko-personal-stage">
          <svg class="psyko-personal-graph" aria-hidden="true" viewBox="0 0 280 170">${mapArt}</svg>
          <div class="psyko-personal-copy"><p class="psyko-activity-index">MINE VALGTE FORBINDELSER</p><h3>${points.length?"Ditt indre kart":"Begynn med en refleksjon"}</h3><p>${points.length?`${points.length} kartpunkter · ${links.length} forbindelser du selv har valgt.`:"Kartet får form når du selv velger refleksjoner og forbindelser."}</p><button type="button" class="psyko-activity-start" data-personal-action="${points.length?"inner-map":"workbench"}">${points.length?"Utforsk kartet":"Ny refleksjon"} →</button></div>
        </div>
        <div class="psyko-personal-stats" aria-label="Lokale aktivitetstall">${counts.map((value,i)=>`<div><strong data-personal-stat="${i}">${value}</strong><span>${labels[i]}</span></div>`).join("")}</div>
        <div class="psyko-personal-destinations">${groups[2].items.map(renderTile).join("")}</div>
        <div class="psyko-personal-actions" aria-label="Fortsett eget arbeid">
          <button type="button" data-personal-action="themes">${workspaceMark("paths")}<span>Mine temaløp <small>${themes.length} valgte grupper</small></span><span aria-hidden="true">→</span></button>
          <button type="button" data-personal-action="archive">${workspaceMark("library")}<span>Refleksjonsarkiv</span><span aria-hidden="true">→</span></button>
          <button type="button" data-personal-action="followups">${workspaceMark("journal")}<span>Ta opp igjen en tråd</span><span aria-hidden="true">→</span></button>
        </div>
        <p class="psyko-disclaimer">Kun lokale, selvvalgte opplysninger. Aktivitetstallene er ikke en vurdering av psykisk helse. Selve refleksjonsteksten vises først når du åpner den.</p>
      </section>`;
    };

    const safety='<p class="psyko-disclaimer">Faglig informasjon og frivillig refleksjon – ikke diagnostikk eller behandling. Private notater og mål lagres lokalt, ukryptert i nettleseren. Bruk kryptert sikkerhetskopi ved behov.</p>';
    const firstError = Object.keys(dataCache?.errors || {})[0];
    setContent(shell((firstError && room<0 ? catalogFailure(firstError, "", "home") : "") + (room<0?`<div class="psyko-home-v2"><div class="psyko-home-top"><h2>Velg rom</h2><button type="button" class="psychology-room-back" data-room-directory>Alle funksjoner</button></div><section class="psyko-portals" aria-label="Rom i Psyko">${names.map((name,i)=>`<button type="button" data-psyko-room="${i}"><span aria-hidden="true">${workspaceMark(["knowledge","relationships","inner-map"][i])}</span><strong>${name}</strong><small>${["Fenomener, teori og forskning","Øvelser og perspektiver","Dine tanker og forbindelser"][i]}</small></button>`).join("")}<button type="button" data-workspace-id="academy"><span aria-hidden="true">${workspaceMark("academy")}</span><strong>PsykoAkademiet</strong><small>${dataCache?.errors?.academy?"Ikke lastet":academyCompleted().size+" av "+(dataCache?.academyModules||[]).length+" fullført"}</small></button></section><div class="psyko-quick"><button type="button" data-workspace-id="workbench">Tankeverkstedet →</button><button type="button" data-workspace-id="tests">Frivillig innsjekk →</button></div>${safety}</div>`:`<div class="psyko-room-v2" data-theme="${room}"><button type="button" data-psyko-room="-1" class="psyko-room-back" aria-label="Tilbake til Psyko">←</button><h2>${names[room]}</h2><p>${groups[room].subtitle}</p>${room===0?`<div class="psyko-knowledge-map"><div class="psyko-knowledge-center" aria-hidden="true"><span>Ψ</span><small>PSYKOLOGI</small></div>${groups[room].items.map(renderTile).join("")}</div>`:room===1?renderActivity():renderPersonal()}${safety}</div>`)));
    document.querySelector("[data-room-directory]")?.addEventListener("click",renderFunctionDirectory);
    document.querySelectorAll("[data-psyko-room]").forEach(button=>button.addEventListener("click",()=>renderRoomPreview(Number(button.dataset.psykoRoom))));
    document.querySelectorAll("[data-activity-select]").forEach(button=>button.addEventListener("click",()=>renderRoomPreview(1,Number(button.dataset.activitySelect),true)));
    if (room===1 && focusActivity) document.querySelector("[data-activity-heading]")?.focus({preventScroll:true});
    const actions={workbench:renderWorkbench,tests:renderTestList,phenomena:()=>renderPhenomenaList(),theories:renderTheoryList,academy:renderAcademy,library:renderResearchLibrary,knowledge:renderKnowledge,lab:renderLaboratory,relationships:renderRelationships,tools:renderToolsList,exercises:renderExerciseList,paths:renderPathsList,journal:renderJournal,profile:renderProfile,"inner-map":renderInnerMap,life:()=>renderLifeHistory(),development:()=>renderDevelopment()};
    const personalActions={workbench:renderWorkbench,"inner-map":renderInnerMap,themes:renderThemeJourneys,archive:renderReflectionArchive,followups:renderReflectionFollowUps};
    document.querySelectorAll("[data-personal-action]").forEach(button=>{
      const action=personalActions[button.dataset.personalAction];if(action)button.addEventListener("click",()=>action());
    });
    document.querySelectorAll("[data-workspace-id]").forEach(button=>{
      const action=actions[button.dataset.workspaceId];if(action)button.addEventListener("click",()=>action());
    });
  }

  function reflectionHistoryEntries(raw) {
    if (!Array.isArray(raw)) return [];
    const ids = new Map();
    for (const entry of raw) {
      if (entry?.type !== "screening" || typeof entry.id !== "string") continue;
      ids.set(entry.id,(ids.get(entry.id)||0)+1);
    }
    return raw.filter(entry => entry?.type === "screening" &&
      typeof entry.id === "string" && ids.get(entry.id) === 1 &&
      typeof entry.source_id === "string" && typeof entry.title === "string")
      .slice().reverse();
  }

  function isHistoricalResponseItem(item) {
    const labels = ["Stemmer ikke","Stemmer litt","Stemmer delvis","Stemmer godt","Stemmer svært godt"];
    return item && typeof item.id === "string" && typeof item.text === "string" &&
      item.text.trim() && Number.isInteger(item.value) && item.value >= 1 && item.value <= 5 &&
      item.label === labels[item.value-1];
  }

  function comparableReflectionItems(first,second) {
    if (!first || !second || first.id === second.id || first.source_id !== second.source_id ||
        first.test_revision !== second.test_revision || !Number.isInteger(first.test_revision) ||
        first.test_revision < 2 || typeof first.reference_period !== "string" || !first.reference_period.trim() || first.reference_period !== second.reference_period ||
        !Array.isArray(first.response_items) || !Array.isArray(second.response_items)) return [];
    const unique = items => items.every(isHistoricalResponseItem) && new Set(items.map(item => item.id)).size === items.length;
    if (!unique(first.response_items) || !unique(second.response_items)) return [];
    return first.response_items.flatMap(a => {
      const b = second.response_items.find(item => item.id === a.id && item.text === a.text);
      return b && (a.value !== b.value || a.label === b.label) ? [{text:a.text,first:a.label,second:b.label}] : [];
    });
  }

  function renderTestHistory(sourceId = "") {
    setActiveSection("profile");
    const entries = reflectionHistoryEntries(readJson(STORAGE_KEYS.sessions, []));
    const groups = Array.from(new Map(entries.map(entry => [entry.source_id,entry.title])).entries());
    const shown = entries.filter(entry => !sourceId || entry.source_id === sourceId);
    const date = entry => typeof entry.created_at === "string" && Number.isFinite(Date.parse(entry.created_at)) ? entry.created_at.slice(0,10) : "Ukjent dato";
    const selected = new Set();
    setContent(shell(`${backButton("profile")}<section class="psychology-room-section psychology-room-test-history"><h3>Mine refleksjoner over tid</h3><p>Åpne tidligere svar eller velg to økter fra samme tema. Svarene beskriver ulike perioder, ikke hvor godt du har utviklet deg.</p><label>Velg tema<select data-test-history-filter><option value="">Alle temaer</option>${groups.map(([id,title])=>`<option value="${escapeHtml(id)}" ${id===sourceId?"selected":""}>${escapeHtml(title)}</option>`).join("")}</select></label><div class="psychology-room-test-history-list">${shown.map((entry,i)=>`<article class="psychology-room-insight"><strong>${escapeHtml(entry.title)}</strong><p>${escapeHtml(date(entry))} · versjon ${Number.isInteger(entry.test_revision)?escapeHtml(entry.test_revision):"1"}</p>${Array.isArray(entry.response_items)&&entry.response_items.length&&entry.response_items.every(isHistoricalResponseItem)&&entry.test_revision>=2?`<label><input type="checkbox" data-test-history-select="${i}"> Velg for sammenligning</label><details><summary>Se egne svar</summary>${renderReflectionAnswers(entry)}</details><button type="button" class="psychology-room-back" data-test-history-reopen="${i}">Utforsk svarene igjen →</button>`:`<p>Historisk resultat fra tidligere poengmodell. Kan ikke sammenlignes direkte.</p><p>${escapeHtml(entry.result_text||"")}</p>`}</article>`).join("")||"<p>Ingen lagrede refleksjoner i dette temaet.</p>"}</div><div class="psychology-room-journey-actions"><button type="button" class="psychology-room-back" data-test-history-reset>Nullstill valg</button><button type="button" class="psychology-room-primary" data-test-history-compare disabled>Sammenlign to økter</button></div><div data-test-history-message role="status" aria-live="polite"></div><section data-test-history-result hidden></section></section>`));
    bindBack();
    const checks=Array.from(document.querySelectorAll("[data-test-history-select]"));
    const compare=document.querySelector("[data-test-history-compare]");
    const message=document.querySelector("[data-test-history-message]");
    const panel=document.querySelector("[data-test-history-result]");
    const refresh=()=>{
      panel.hidden=true;panel.innerHTML="";
      compare.disabled=selected.size!==2;
      checks.forEach(input=>{const index=Number(input.dataset.testHistorySelect);input.checked=selected.has(index);input.disabled=selected.size===2&&!input.checked;});
      message.textContent=selected.size+" av 2 valgt";
    };
    document.querySelector("[data-test-history-filter]")?.addEventListener("change",event=>renderTestHistory(event.target.value));
    checks.forEach(input=>input.addEventListener("change",()=>{const i=Number(input.dataset.testHistorySelect);if(input.checked&&selected.size<2)selected.add(i);else selected.delete(i);refresh();}));
    document.querySelector("[data-test-history-reset]")?.addEventListener("click",()=>{selected.clear();refresh();});
    document.querySelectorAll("[data-test-history-reopen]").forEach(button=>button.addEventListener("click",()=>{
      const entry=shown[Number(button.dataset.testHistoryReopen)];
      const test=findById(dataCache?.tests||[],entry?.source_id);
      if(!test||!entry||test.revision!==entry.test_revision){message.textContent="Denne versjonen kan bare leses i arkivet.";return;}
      renderScreeningResult(test,entry,true);
    }));
    compare?.addEventListener("click",()=>{
      const pair=Array.from(selected).map(i=>shown[i]).sort((a,b)=>String(a.created_at||"").localeCompare(String(b.created_at||"")));
      const items=comparableReflectionItems(pair[0],pair[1]);
      if(!items.length){message.textContent="Velg to økter fra samme tema og spørsmålsversjon med sammenlignbare svar.";return;}
      panel.innerHTML=`<h4>To refleksjoner</h4><p>${escapeHtml(date(pair[0]))} og ${escapeHtml(date(pair[1]))}</p>${items.map(item=>`<article class="psychology-room-insight"><strong>${escapeHtml(item.text)}</strong><div class="psychology-room-dialogue-answers"><div><p>${escapeHtml(date(pair[0]))}</p><strong>${escapeHtml(item.first)}</strong></div><div><p>${escapeHtml(date(pair[1]))}</p><strong>${escapeHtml(item.second)}</strong></div></div></article>`).join("")}<h4>Hva kan forskjellene bety for deg?</h4><p>Hva var likt eller ulikt ved livssituasjonene da du svarte?</p><p>Har måten du forstår spørsmålene på endret seg?</p><p>Hva vil du undersøke videre, uten å trekke en forhastet konklusjon?</p>${renderTestInsightForm()}`;
      panel.hidden=false;message.textContent=items.length+" spørsmål med identisk ordlyd. Ingen utviklingsscore er beregnet.";
      bindTestInsightForm();
    });
  }

  function renderTestList() {
    setActiveSection("home", "tests");
    const tests = dataCache?.tests || [];
    setContent(shell(`${backButton()}<section class="psychology-room-list">${tests.map(test => `<button class="psychology-room-list-item psychology-room-card" type="button" data-test-id="${escapeHtml(test.id)}"><strong>${escapeHtml(test.title)}</strong><span>${escapeHtml(test.description)}</span></button>`).join("") || catalogFailure("tests", "Ingen tester funnet.")}</section>`));
    bindBack();
    document.querySelectorAll("[data-test-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const test = tests.find(item => item.id === button.dataset.testId);
        if (test) renderTest(test);
      });
    });
  }

  function createReflectionJourney(test) {
    const questions = test.questions || [];
    const answers = Object.create(null);
    let index = 0, saved = false;
    const valid = value => Number.isInteger(value) && value >= Number(test.scale.min) && value <= Number(test.scale.max);
    return {
      get index() { return index; },
      get count() { return questions.length; },
      get question() { return questions[index] || null; },
      get answered() { return questions.filter(q => valid(answers[q.id])).length; },
      get value() { return answers[questions[index]?.id]; },
      answerFor(id) { return answers[id]; },
      select(value) { if (!saved && questions[index] && valid(value)) { answers[questions[index].id] = value; return true; } return false; },
      next() { if (!saved && questions[index] && valid(answers[questions[index].id])) { index++; return true; } return false; },
      previous() { if (!saved && index > 0) index--; },
      edit(i) { if (!saved && Number.isInteger(i) && i >= 0 && i < questions.length) index = i; },
      finish() {
        if (saved || index !== questions.length || !questions.length) return null;
        const result = recordReflectionTest(test,{elements:Object.fromEntries(questions.map(q => [q.id,{value:answers[q.id]}]))});
        if (result) saved = true;
        return result;
      }
    };
  }

  function renderReflectionJourney(test) {
    const journey = createReflectionJourney(test);
    const draw = () => {
      setActiveSection("home", "tests");
      const q = journey.question;
      const values = Object.entries(test.scale.labels);
      const content = q
        ? `<form id="psychologyRoomTestForm" class="psychology-room-journey-form"><fieldset class="psychology-room-journey-question"><legend tabindex="-1" data-journey-focus>${escapeHtml(q.text)}</legend><div class="psychology-room-journey-options">${values.map(([value,label]) => `<label><input type="radio" name="journey-answer" value="${escapeHtml(value)}" ${journey.value === Number(value) ? "checked" : ""} required><span>${escapeHtml(label)}</span></label>`).join("")}</div></fieldset><div class="psychology-room-journey-actions"><button type="button" class="psychology-room-back" data-journey-prev ${journey.index === 0 ? "disabled" : ""}>Forrige</button><button type="submit" class="psychology-room-primary" data-journey-next ${journey.value === undefined ? "disabled" : ""}>${journey.index + 1 === journey.count ? "Se over svarene" : "Neste →"}</button></div></form>`
        : `<section class="psychology-room-journey-review"><h4 tabindex="-1" data-journey-focus>Se over svarene dine</h4><p>Ingenting er lagret ennå. Du kan endre hvert svar før du lagrer.</p>${test.questions.map((item,i) => `<button type="button" class="psychology-room-list-item" data-journey-edit="${i}"><strong>${escapeHtml(item.text)}</strong><span>${escapeHtml(test.scale.labels[String(journey.answerFor(item.id))])} · Endre svar →</span></button>`).join("")}<div class="psychology-room-journey-actions"><button type="button" class="psychology-room-back" data-journey-prev>Forrige</button><button type="button" class="psychology-room-primary" data-journey-save>Lagre refleksjon</button></div></section>`;
      setContent(shell(`<section class="psychology-room-journey"><div class="psychology-room-journey-top"><span class="psychology-room-eyebrow">${escapeHtml(test.title)} · ${q ? journey.index + 1 + " / " + journey.count : "Oppsummering"}</span><button type="button" class="psychology-room-back" data-journey-exit>Avslutt uten å lagre</button></div><progress aria-label="Besvarte spørsmål" value="${journey.answered}" max="${journey.count}"></progress><p class="psychology-room-muted">${escapeHtml(test.reference_period)}</p>${content}<p class="psychology-room-muted">Svarene lagres lokalt på denne enheten først når du velger å lagre.</p></section>`));
      const form = document.getElementById("psychologyRoomTestForm");
      form?.addEventListener("change", event => {
        if (event.target?.name !== "journey-answer") return;
        if (journey.select(Number(event.target.value))) {
          const next = form.querySelector("[data-journey-next]");
          if (next) next.disabled = false;
        }
      });
      form?.addEventListener("submit", event => {
        event.preventDefault();
        if (journey.next()) draw();
      });
      document.querySelector("[data-journey-prev]")?.addEventListener("click", () => { journey.previous(); draw(); });
      document.querySelectorAll("[data-journey-edit]").forEach(button => button.addEventListener("click", () => { journey.edit(Number(button.dataset.journeyEdit)); draw(); }));
      document.querySelector("[data-journey-exit]")?.addEventListener("click", () => renderTestList());
      document.querySelector("[data-journey-save]")?.addEventListener("click", () => {
        const result = journey.finish();
        if (!result) return;
        completeSession("screening", test.id, test.title, 10, "", result);
        renderScreeningResult(test,result);
      });
      document.querySelector("[data-journey-focus]")?.focus();
    };
    draw();
  }

  function renderTest(test) {
    if (Number(test.revision) >= 2) return renderReflectionJourney(test);
    setActiveSection("home", "tests");
    setContent(shell(`${backButton()}<form id="psychologyRoomTestForm" class="psychology-room-form"><h3>${escapeHtml(test.title)}</h3><p class="psychology-room-muted">${escapeHtml(test.description)}</p>${test.reference_period ? `<p>${escapeHtml(test.reference_period)}</p>` : ""}<p class="psychology-room-muted">Svarskala: ${Object.entries(test.scale?.labels || {}).map(([value,label]) => `${escapeHtml(value)} – ${escapeHtml(label)}`).join(" · ")}</p>${(test.questions || []).map(question => `<fieldset class="psychology-room-question"><legend>${escapeHtml(question.text)}</legend><div class="psychology-room-scale">${[1,2,3,4,5].map(value => `<label><input type="radio" name="${escapeHtml(question.id)}" value="${value}" required><span>${value}</span><span>${escapeHtml(test.scale?.labels?.[String(value)] || "")}</span></label>`).join("")}</div></fieldset>`).join("")}<button class="psychology-room-primary" type="submit">Lagre test</button></form>`));
    bindBack();
    document.getElementById("psychologyRoomTestForm")?.addEventListener("submit", event => {
      event.preventDefault();
      const results = scoreTest(test, event.currentTarget);
      if (!results) return;
      completeSession("screening", test.id, test.title, 10, "", results);
      renderScreeningResult(test, results);
    });
  }

  function renderScreeningResult(test, result, fromHistory = false) {
    setActiveSection(fromHistory ? "profile" : "home", fromHistory ? "profile" : "tests");
    if (Number(result.test_revision) >= 2) {
      const phenomenon = findById(dataCache?.phenomena || [], test.learning_links?.phenomenon_id);
      const theory = findById(dataCache?.theories || [], test.learning_links?.theory_id);
      setContent(shell(`${backButton(fromHistory ? "test-history" : "home")}<section class="psychology-room-result"><h3>${escapeHtml(test.title)}</h3>${fromHistory ? `<p>Tidligere refleksjon · ${escapeHtml(typeof result.created_at === "string" ? result.created_at.slice(0,10) : "Ukjent dato")}. Svarene gjelder perioden før denne datoen.</p>` : `<p>${escapeHtml(result.result_text)}</p>`}${renderReflectionAnswers(result)}${renderTestAnswerFollowUps(test,result)}${renderTestAnswerDialogues(test,result)}${renderTestInsightForm()}<section class="psychology-room-section"><h4>Spørsmål til videre refleksjon</h4>${(Array.isArray(result.reflection_prompts) ? result.reflection_prompts : []).map(prompt => `<p>${escapeHtml(prompt)}</p>`).join("")}</section><section class="psychology-room-section"><h4>Utforsk temaet videre</h4><p>Disse fagressursene hører til temaet, uavhengig av svarene dine. Du velger selv hva som er relevant.</p>${phenomenon ? `<button type="button" class="psychology-room-list-item" data-journey-phenomenon>Fenomen: ${escapeHtml(phenomenon.title)} →</button>` : ""}${theory ? `<button type="button" class="psychology-room-list-item" data-journey-theory>Teori: ${escapeHtml(theory.title)} →</button>` : ""}<button type="button" class="psychology-room-primary" data-journey-workbench>Åpne Tankeverksted →</button></section><p class="psychology-room-guidance">Dette er ikke en klinisk validert test. Ved vedvarende plager som påvirker hverdagen kan det være nyttig å kontakte helsepersonell.</p></section>`));
      bindBack();
      bindReflectionFollowUps(test,result);
      bindTestAnswerDialogues(test,result);
      bindTestInsightForm();
      document.querySelector("[data-journey-phenomenon]")?.addEventListener("click", () => { if (phenomenon) renderPhenomenonDetail(phenomenon); });
      document.querySelector("[data-journey-theory]")?.addEventListener("click", () => { if (theory) renderTheoryDetail(theory); });
      document.querySelector("[data-journey-workbench]")?.addEventListener("click", renderWorkbench);
      return;
    }
    const exercise = (dataCache?.exercises || []).find((item) => item.id === result.recommended_exercise_id);
    const highGuidance = Number(result.top_score) >= 70;
    const followUpText = getFollowUpText();
    const terms = getScreeningTerms();
    setContent(shell(`${backButton()}<section class="psychology-room-result"><h3>${escapeHtml(test.title)}</h3><p class="psychology-room-kicker">${escapeHtml(result.result_title)}</p><p>${escapeHtml(result.result_text)}</p>${terms.length ? `<p class="psychology-room-muted"><strong>Faglige nøkkelord:</strong> ${escapeHtml(terms.join(", "))}</p>` : ""}<p class="psychology-room-guidance">Dette er screening og selvinnsikt, ikke en endelig klinisk vurdering.</p>${highGuidance && followUpText ? `<p class="psychology-room-guidance">${escapeHtml(followUpText)}</p>` : ""}<section class="psychology-room-section"><h4>Dimensjonsscorer</h4>${Object.entries(result.dimensions || {}).map(([dim, score]) => `<div class="psychology-room-score"><span>${escapeHtml(dim)}</span><strong>${escapeHtml(score)}</strong></div>`).join("")}</section>${exercise ? `<button class="psychology-room-primary" type="button" data-open-exercise="${escapeHtml(exercise.id)}">Anbefalt øvelse: ${escapeHtml(exercise.title)}</button>` : ""}</section>`));
    bindBack();
    document.querySelector("[data-open-exercise]")?.addEventListener("click", () => { if (exercise) renderExercise(exercise); });
  }

  function renderExerciseList() {
    setActiveSection("practice", "exercises");
    const exercises = dataCache?.exercises || [];
    setContent(shell(`${backButton()}<section class="psychology-room-list">${exercises.map(exercise => `<button class="psychology-room-list-item psychology-room-card" type="button" data-exercise-id="${escapeHtml(exercise.id)}"><strong>${escapeHtml(exercise.title)}</strong><span>${escapeHtml(exercise.description)}</span></button>`).join("") || catalogFailure("exercises", "Ingen øvelser funnet.")}</section>`));
    bindBack();
    document.querySelectorAll("[data-exercise-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const exercise = exercises.find(item => item.id === button.dataset.exerciseId);
        if (exercise) renderExercise(exercise);
      });
    });
  }

  // Choice-based self-reflection: answers are not graded or interpreted as a diagnosis.
  function renderPracticeChoice(step, name) {
    const choices = Array.isArray(step.choices) && step.choices.length ? step.choices : ["Gjennomført", "Delvis gjennomført", "Ønsker ikke å svare"];
    return `<fieldset class="psychology-room-question"><legend>${escapeHtml(step.text || step)}</legend><div style="display:grid;gap:.6rem">${choices.map(choice => `<label style="display:flex;align-items:center;gap:.65rem;padding:.65rem;border:1px solid var(--psych-border, #405063);border-radius:.5rem"><input type="radio" name="${escapeHtml(name)}" value="${escapeHtml(choice)}" required><span>${escapeHtml(choice)}</span></label>`).join("")}</div></fieldset>`;
  }

  function renderOptionalPracticeNote(name = "reflection") {
    return `<details><summary>Utdyp med egne ord (valgfritt)</summary><label class="psychology-room-textarea-label">Din utdyping (valgfritt)<textarea name="${escapeHtml(name)}" rows="3" maxlength="2400" placeholder="Du trenger ikke skrive noe"></textarea></label></details>`;
  }

  function renderExercise(exercise, context = null) {
    setActiveSection("practice", "exercises");
    const isPathContext = context?.type === "path";
    const path = isPathContext ? findById(dataCache?.paths || [], context.pathId) : null;
    const contextText = path ? `Denne øvelsen hører til: ${path.title} – dag ${Number(context.dayNumber || 1)}` : "";
    const back = path ? pathBackButton(path.id) : context?.type === "phenomenon" ? backButton("phenomenon:" + context.phenomenonId) : backButton();
    setContent(shell(`${back}<form id="psychologyRoomExerciseForm" class="psychology-room-form"><h3>${escapeHtml(exercise.title)}</h3>${contextText ? `<p class="psychology-room-path-context">${escapeHtml(contextText)}</p>` : ""}<p class="psychology-room-muted">${escapeHtml(exercise.description)}</p><p class="psychology-room-muted">Velg det som passer best. Du kan også velge å ikke svare. Du trenger ikke skrive noe.</p>${(exercise.steps || []).map((step, index) => renderPracticeChoice(step, `step_${index}`)).join("")}${renderOptionalPracticeNote()}<button class="psychology-room-primary" type="submit">Fullfør øvelse</button></form>`));
    bindBack();
    document.getElementById("psychologyRoomExerciseForm")?.addEventListener("submit", event => {
      event.preventDefault();
      const elements = /** @type {any} */ (event.currentTarget).elements;
      const answers = (exercise.steps || []).map((step, index) => String(elements[`step_${index}`]?.value || ""));
      if (answers.some((answer, index) => !answer || (Array.isArray(exercise.steps[index].choices) && !exercise.steps[index].choices.includes(answer)))) return;
      const note = String(elements.reflection?.value || "").trim();
      const reflection = [...answers.map((answer, index) => `${exercise.steps[index].text} → ${answer}`), ...(note ? [`Frivillig utdyping: ${note}`] : [])].join("\n");
      completeSession("exercise", exercise.id, exercise.title, Number(exercise.reward?.insight_points || 5), reflection, null, { returnPathId: path?.id || null, returnPhenomenonId: context?.type === "phenomenon" ? context.phenomenonId : null });
    });
  }

  function renderPhenomenaList(fromWorkbench = false) {
    fromWorkbench = fromWorkbench === true;
    setActiveSection("phenomena", "phenomena");
    const phenomena = dataCache?.phenomena || [];
    const workbenchNotice = fromWorkbench ? '<div class="psychology-room-workbench-next"><span>TRINN 02 / FORSTÅ</span><strong>Velg selv et fenomen å undersøke</strong><p>Dette er begreper fra psykologien, ikke en automatisk tolkning av refleksjonen din.</p></div>' : "";
    setContent(shell(`${backButton(fromWorkbench ? "workbench" : "home")}${workbenchNotice}<section class="psychology-room-section"><h3>Fenomenleksikon</h3><p class="psychology-room-muted">Psykologiske fenomener og kognitive mønstre som kan hjelpe deg å forstå egne reaksjoner.</p></section>${dataCache?.errors?.phenomena ? "" : directorySearch("Søk i fenomenene")}<section class="psychology-room-list psyko-compact-directory">${phenomena.map((item) => `<button class="psychology-room-list-item psychology-room-card" type="button" data-phenomenon-id="${escapeHtml(item.id)}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.short || "")}</span>${renderTags(item.appears_when)}</button>`).join("") || catalogFailure("phenomena", "Ingen fenomener funnet.", fromWorkbench ? "phenomena-workbench" : "phenomena")}</section>`));
    bindBack();
    bindDirectorySearch("[data-phenomenon-id]");
    document.querySelectorAll("[data-phenomenon-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = findById(phenomena, button.dataset.phenomenonId);
        if (item) renderPhenomenonDetail(item, fromWorkbench ? { type: "workbench" } : null);
      });
    });
  }


  // Editorial vectors: symbolic chapter identities, not evidence or clinical models.
  function renderChapterIllustration(id) {
    const illustrations={
      "fagtradisjoner-teori-og-sinnet":["#cbb8ef","<circle cx='160' cy='72' r='36'/><circle cx='116' cy='72' r='36'/><circle cx='204' cy='72' r='36'/><path d='M68 125h184' stroke-dasharray='3 7'/>"],
      "kognisjon-folelser-og-atferd":["#9ddbd1","<path d='M80 105L160 30L240 105Z'/><circle cx='80' cy='105' r='20'/><circle cx='160' cy='30' r='20'/><circle cx='240' cy='105' r='20'/><circle cx='160' cy='80' r='12'/>"],
      "utvikling-oppvekst-og-laring":["#e2c391","<path d='M55 115Q100 115 100 88T160 65T225 35H265'/><circle cx='55' cy='115' r='10'/><circle cx='100' cy='88' r='13'/><circle cx='160' cy='65' r='16'/><circle cx='225' cy='35' r='19'/>"],
      "sosialpsykologi-normalitet-og-stigma":["#e5b4cd","<path d='M80 40L160 115L240 40M80 40H240M80 40L75 115H245L240 40'/><circle cx='80' cy='40' r='18'/><circle cx='240' cy='40' r='18'/><circle cx='160' cy='115' r='18'/><circle cx='75' cy='115' r='10'/><circle cx='245' cy='115' r='10'/>"],
      "traume-krise-resiliens-og-omsorg":["#adc8ed","<path d='M45 92Q85 20 125 92T205 92T275 92'/><path d='M45 112Q85 40 125 112T205 112T275 112' opacity='.35'/><path d='M45 60H275M45 125H275' stroke-dasharray='4 7' opacity='.35'/>"],
      "psykisk-helse-institusjoner-og-behandling":["#b8d7a4","<path d='M80 115V65L160 28L240 65V115Z'/><path d='M125 115V80H195V115M145 49H175M160 34V64'/><circle cx='160' cy='80' r='10'/>"]
    };
    if(!Object.hasOwn(illustrations,id))return "";
    const [color,art]=illustrations[id];
    return `<div class="psyko-chapter-art" data-chapter-art="${id}" style="--psyko-art-color:${color}" aria-hidden="true"><svg viewBox="0 0 320 150" focusable="false"><g class="psyko-art-orbit" fill="none" stroke="currentColor" stroke-width="1" opacity=".2"><ellipse cx="160" cy="75" rx="125" ry="56"/><ellipse cx="160" cy="75" rx="105" ry="45" transform="rotate(-14 160 75)"/></g><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${art}</g></svg></div>`;
  }

  // These diagrams summarize the existing phenomenon entries; they are schematic,
  // not measurements, causal claims, or assessments of the person viewing them.
  function renderPhenomenonIllustration(id) {
    const diagrams={
      tankelesing:{labels:["Det som ble sagt","Min tolkning"],caption:"En tolkning er ikke det samme som det som faktisk ble sagt.",art:"<rect x='30' y='32' width='100' height='56' rx='14'/><path d='M48 88v12l18-12M57 52h46M57 66h33'/><path d='M145 60h30' stroke-dasharray='4 5'/><ellipse cx='240' cy='60' rx='50' ry='30'/><text x='240' y='69' text-anchor='middle' fill='currentColor' stroke='none' font-size='26'>?</text>"},
      alt_eller_ingenting_tenkning:{labels:["Total fiasko","Full suksess"],caption:"Mellom ytterpunktene finnes nyanser som lett kan falle bort.",art:"<path d='M42 62H278' opacity='.45'/><circle cx='42' cy='62' r='17' fill='currentColor'/><circle cx='278' cy='62' r='17' fill='currentColor'/><circle cx='101' cy='62' r='7' opacity='.5'/><circle cx='160' cy='62' r='7' opacity='.5'/><circle cx='219' cy='62' r='7' opacity='.5'/>"},
      bekreftelsesbias:{labels:["Tegn som støtter","Tegn som utfordrer"],caption:"Se etter både støtte og motbevis, ikke bare det som passer med den første tolkningen.",art:"<circle cx='80' cy='58' r='40'/><path d='M60 58l12 12 26-28' stroke-width='4'/><circle cx='240' cy='58' r='40' stroke-dasharray='5 5'/><path d='M230 47l20 22m0-22-20 22'/><path d='M130 58h60' opacity='.4'/>"},
      ruminasjon:{labels:["Samme tema","Mulig neste steg"],caption:"Grubling kan gjenta det samme temaet uten at det fører til problemløsning.",art:"<path d='M105 22a40 40 0 1 1-29 12m0 0v18m0-18h18'/><path d='M160 64h100m-14-12 14 12-14 12' stroke-dasharray='5 5'/><circle cx='274' cy='64' r='10'/>"},
      spotlight_effekten:{labels:["Min opplevelse","Andres oppmerksomhet"],caption:"Opplevelsen av å bli lagt merke til kan være sterkere enn oppmerksomheten andre faktisk gir.",art:"<path d='M48 12L17 106H143L112 12Z' fill='currentColor' opacity='.15'/><circle cx='80' cy='60' r='15'/><circle cx='210' cy='38' r='13'/><circle cx='260' cy='64' r='13'/><circle cx='195' cy='90' r='13'/><path d='M210 38l-18-15m68 41 18 3m-83 23-8 18' opacity='.65'/>"},
      arbeidsminne:{labels:["Informasjon i øyeblikket","Ytre støtte"],caption:"Arbeidsminnet holder og bruker informasjon i øyeblikket. Ytre støtte kan avlaste.",art:"<rect x='25' y='25' width='100' height='70' rx='16'/><circle cx='50' cy='60' r='9'/><circle cx='75' cy='60' r='9'/><circle cx='100' cy='60' r='9'/><path d='M140 60h40' stroke-dasharray='4 5'/><rect x='195' y='20' width='100' height='80' rx='10'/><path d='M215 42h60m-60 18h60m-60 18h40'/>"}
    };
    if(!Object.hasOwn(diagrams,id))return "";
    const d=diagrams[id];
    return `<figure class="psyko-phenomenon-art" data-phenomenon-art="${id}"><svg viewBox="0 0 320 120" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${d.art}</g></svg><div class="psyko-phenomenon-labels"><span>${escapeHtml(d.labels[0])}</span><span>${escapeHtml(d.labels[1])}</span></div><figcaption><small>Prinsippskisse</small> ${escapeHtml(d.caption)}</figcaption></figure>`;
  }

  function renderPhenomenonDetail(item, context = null) {
    setActiveSection("phenomena", "phenomena");
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    const back = path ? pathBackButton(path.id) : context?.type === "theory" ? backButton("theory:" + context.theoryId) : backButton(context?.type === "knowledge" ? "knowledge-result" : "phenomena");
    setContent(shell(`${back}<article class="psychology-room-detail psychology-room-phenomenon-detail">
      <div class="psychology-room-kicker">${escapeHtml(item.category || "fenomen")}</div>
      <h3>${escapeHtml(item.title)}</h3>
      ${context?.type === "workbench" ? '<p class="psychology-room-privacy">Du har valgt dette fenomenet selv etter å ha skrevet en refleksjon. Ingen automatisk analyse er gjort.</p>' : ""}
      <p class="psychology-room-lead">${escapeHtml(item.short || "")}</p>
      <p>${escapeHtml(item.description || "")}</p>
      ${renderPhenomenonIllustration(item.id)}
      ${renderTags(item.appears_when)}
      ${renderLinkedList("Vanlige tegn", item.common_signs, [])}
      ${renderLinkedList("Spørsmål å undersøke", item.helpful_questions, [])}
      <section class="psychology-room-next"><div class="psychology-room-eyebrow">FRA BEGREP TIL HANDLING</div><h3>Hva vil du gjøre videre?</h3>
      ${renderRelatedActions("Prøv et refleksjonsverktøy", item.related_tools, dataCache?.tools || [], "tool")}
      ${renderRelatedActions("Prøv en kort øvelse", item.related_exercises, dataCache?.exercises || [], "exercise")}
      ${renderRelatedActions("Undersøk en innsjekk", item.related_tests, dataCache?.tests || [], "test")}
      </section>
      ${item.history_go_angle ? `<p class="psychology-room-guidance">${escapeHtml(item.history_go_angle)}</p>` : ""}
      ${renderTheoryCrossLinks(item)}
      ${dataCache?.phenomenaSafetyNote ? `<p class="psychology-room-safety-note">${escapeHtml(dataCache.phenomenaSafetyNote)}</p>` : ""}
      </article>`));
    bindBack();
    document.querySelectorAll("[data-psych-related]").forEach((button) => {
      button.addEventListener("click", () => {
        const kind = button.dataset.psychRelated;
        const id = button.dataset.psychRelatedId;
        if (kind === "tool") {
          const tool = findById(dataCache?.tools || [], id);
          if (tool) renderToolDetail(tool, path ? { type: "path", pathId: path.id } : { type: "phenomenon", phenomenonId: item.id });
        } else if (kind === "exercise") {
          const exercise = findById(dataCache?.exercises || [], id);
          if (exercise) renderExercise(exercise, path ? { type: "path", pathId: path.id } : { type: "phenomenon", phenomenonId: item.id });
        } else if (kind === "test") {
          const test = findById(dataCache?.tests || [], id);
          if (test) renderTest(test);
        }
      });
    });
    document.querySelectorAll("[data-phenomenon-theory]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(dataCache?.theories || [], button.dataset.phenomenonTheory);
        if (theory) renderTheoryDetail(theory);
      });
    });
  }

  function getToolCompletions(toolId) {
    const sessions = readJson(STORAGE_KEYS.sessions, []);
    return (Array.isArray(sessions) ? sessions : []).filter((entry) => entry && entry.type === "tool" && String(entry.source_id || "") === String(toolId || ""));
  }

  // Builds the stored worksheet text from the player's step and reflection answers.
  // Shared by the interactive form and the programmatic completeTool API.
  function buildToolReflection(tool, stepValues, reflectionValues) {
    const steps = Array.isArray(tool?.steps) ? tool.steps : [];
    const questions = Array.isArray(tool?.reflection_questions) ? tool.reflection_questions : [];
    const stepAnswers = steps
      .map((step, index) => {
        const value = String((Array.isArray(stepValues) ? stepValues[index] : "") || "").trim();
        return value ? `${step.text || step} → ${value}` : "";
      })
      .filter(Boolean);
    const reflectionAnswers = questions
      .map((question, index) => {
        const value = String((Array.isArray(reflectionValues) ? reflectionValues[index] : "") || "").trim();
        return value ? `${question} ${value}` : "";
      })
      .filter(Boolean);
    return [...stepAnswers, ...reflectionAnswers].join("\n").trim();
  }

  // Applies the concrete player effect for finishing a CBT tool: logs the session,
  // adds insight points and (anti-farmed) psychology competence via completeSession.
  function runToolCompletion(tool, combinedReflection, context) {
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    completeSession("tool", tool.id, tool.title, Number(tool.reward?.insight_points || 0), combinedReflection, null, {
      returnPathId: path?.id || null,
      returnPhenomenonId: context?.type === "phenomenon" ? context.phenomenonId : null
    });
  }

  // Programmatic completion (used by tests / future automation). Returns a result
  // object instead of rendering; the concrete psyche effect still runs.
  function completeTool(toolId, answers = {}) {
    const tool = findById(dataCache?.tools || [], toolId);
    if (!tool) return { completed: false, reason: "unknown_tool" };
    const combined = buildToolReflection(tool, answers.steps, answers.reflections);
    if (!combined) return { completed: false, reason: "empty" };
    runToolCompletion(tool, combined, answers.pathId ? { type: "path", pathId: answers.pathId } : null);
    return { completed: true, tool_id: tool.id, insight_points: Number(tool.reward?.insight_points || 0) };
  }

  function renderToolsList() {
    setActiveSection("practice", "tools");
    const tools = dataCache?.tools || [];
    setContent(shell(`${backButton()}<section class="psychology-room-section"><h3>CBT-verktøy</h3><p class="psychology-room-muted">Kognitive og atferdsbaserte verktøy for strukturert selvhjelp. Fyll ut verktøyet steg for steg. Refleksjonene dine blir ikke brukt som psykologiske målinger eller Civication-poeng.</p></section><section class="psychology-room-list">${tools.map((tool) => {
      const done = getToolCompletions(tool.id).length;
      return `<button class="psychology-room-list-item psychology-room-card" type="button" data-tool-id="${escapeHtml(tool.id)}"><strong>${escapeHtml(tool.title)}</strong><span>${escapeHtml(tool.short || "")}</span>${renderTags([label(tool.type), `${Number(tool.duration_minutes || 0)} min`, ...(done ? [`Utfylt ${done}×`] : [])])}</button>`;
    }).join("") || catalogFailure("tools", "Ingen verktøy funnet.")}</section>`));
    bindBack();
    document.querySelectorAll("[data-tool-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const tool = findById(tools, button.dataset.toolId);
        if (tool) renderToolDetail(tool);
      });
    });
  }

  function renderToolDetail(tool, context = null) {
    setActiveSection("practice", "tools");
    const reward = tool.reward || {};
    const points = Number(reward.insight_points || 0);
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    const back = path ? pathBackButton(path.id) : context?.type === "phenomenon" ? backButton("phenomenon:" + context.phenomenonId) : backButton(context?.type === "knowledge" ? "knowledge-result" : "tools");
    const steps = Array.isArray(tool.steps) ? tool.steps : [];
    const questions = Array.isArray(tool.reflection_questions) ? tool.reflection_questions : [];
    const priorCompletions = getToolCompletions(tool.id).length;

    setContent(shell(`${back}<form id="psychologyRoomToolForm" class="psychology-room-form"><div class="psychology-room-kicker">${escapeHtml(label(tool.type || "verktøy"))}</div><h3>${escapeHtml(tool.title)}</h3><p>${escapeHtml(tool.short || "")}</p>${renderTags([`${Number(tool.duration_minutes || 0)} min`, ...(priorCompletions ? [`Utfylt ${priorCompletions}×`] : [])])}${renderLinkedList("Når brukes det", tool.when_to_use, [])}<section class="psychology-room-section"><h4>Velg svar</h4><p class="psychology-room-muted">Ingen fritekst er nødvendig.</p>${steps.map((step, index) => renderPracticeChoice(step, `step_${index}`)).join("")}</section>${questions.length ? `<section class="psychology-room-section"><h4>Refleksjonsspørsmål</h4>${questions.map((question, index) => renderPracticeChoice({text: question, choices: tool.reflection_choices?.[index]}, `reflection_${index}`)).join("")}</section>` : ""}${renderOptionalPracticeNote("practice_note")}${renderLinkedList("Relaterte fenomener", tool.related_phenomena, dataCache?.phenomena || [])}${renderLinkedList("Relaterte øvelser", tool.related_exercises, dataCache?.exercises || [])}<button class="psychology-room-primary" type="submit">Fullfør verktøy${points ? ` (+${escapeHtml(points)} innsikt)` : ""}</button>${dataCache?.toolsSafetyNote ? `<p class="psychology-room-safety-note">${escapeHtml(dataCache.toolsSafetyNote)}</p>` : ""}</form>`));
    bindBack();
    document.getElementById("psychologyRoomToolForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const elements = /** @type {any} */ (event.currentTarget).elements;
      const stepValues = steps.map((step, index) => String(elements[`step_${index}`]?.value || ""));
      const reflectionValues = questions.map((question, index) => String(elements[`reflection_${index}`]?.value || ""));
      if ([...stepValues, ...reflectionValues].some(answer => !answer)) return;
      if (stepValues.some((answer, index) => Array.isArray(steps[index].choices) && !steps[index].choices.includes(answer))) return;
      if (reflectionValues.some((answer, index) => Array.isArray(tool.reflection_choices?.[index]) && !tool.reflection_choices[index].includes(answer))) return;
      const note = String(elements.practice_note?.value || "").trim();
      const combined = [buildToolReflection(tool, stepValues, reflectionValues), ...(note ? [`Frivillig utdyping: ${note}`] : [])].filter(Boolean).join("\n");
      runToolCompletion(tool, combined, context);
    });
  }

  function renderPathsList(workbenchEntryId = null) {
    setActiveSection("practice", "paths");
    const paths = dataCache?.paths || [];
    const selectedEntry = getWorkbenchEntries().find((item) => item.id === workbenchEntryId);
    const contextHtml = selectedEntry ?
      '<section class="psychology-room-path-link"><span class="psychology-room-note-meta">DIN SITUASJON</span><strong>' +
        escapeHtml(selectedEntry.situation.slice(0, 220)) +
        '</strong><p>Velg selv hvilket av de seks løpene du ønsker å knytte til denne situasjonen.</p>' +
        '<button type="button" class="psychology-room-back" data-psych-return-workbench="1">Tilbake til situasjonen</button></section>' : "";
    setContent(shell(`${backButton()}${contextHtml}<section class="psychology-room-section"><h3>7-dagersløp</h3><p class="psychology-room-muted">Velg et løp som passer temaet du vil arbeide med. Du bestemmer selv om du vil lese fagstoffet og prøve øvelsene. Velg et svar for å fullføre hver dag. Du kan utdype frivillig.</p></section><section class="psychology-room-list">${paths.map((path) => {
      const progress = getPathProgress(path.id);
      const completed = progress?.completed_days?.length || 0;
      const total = Array.isArray(path.days) ? path.days.length : Number(path.duration_days || 7);
      const status = progress?.completed_at ? "Fullført" : progress?.started_at ? `${completed}/${total} dager` : "Ikke startet";
      return `<button class="psychology-room-list-item psychology-room-card" type="button" data-path-id="${escapeHtml(path.id)}"><strong>${escapeHtml(path.title)}</strong><span>${escapeHtml(path.description || "")}</span>${renderTags([`${total} dager`, status, ...(path.focus || [])])}</button>`;
    }).join("") || catalogFailure("paths", "Ingen løp funnet.")}</section>`));
    bindBack();
    document.querySelector("[data-psych-return-workbench]")?.addEventListener("click", () => {
      if (selectedEntry) renderWorkbenchEntry(selectedEntry.id);
    });
    document.querySelectorAll("[data-path-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const path = findById(paths, button.dataset.pathId);
        if (path) renderPathDetail(path, selectedEntry?.id || null);
      });
    });
  }

  function renderPathDayAction(kind, title, buttonText, datasetName, idValue) {
    const hasItem = Boolean(idValue);
    const dataAttr = hasItem ? ` data-${datasetName}="${escapeHtml(idValue)}"` : " disabled";
    return `<button class="psychology-room-mini-action" type="button"${dataAttr}><strong>${escapeHtml(buttonText)}</strong><span>${escapeHtml(title || "Ikke satt opp for denne dagen")}</span></button>`;
  }

  function renderActivePathDay(path, day, currentDay) {
    if (!day) return "";
    const phenomenon = findById(dataCache?.phenomena || [], day.phenomenon_id);
    const tool = findById(dataCache?.tools || [], day.tool_id);
    const exercise = findById(dataCache?.exercises || [], day.exercise_id);
    const saved = getDayReflection(path.id, currentDay).reflection || "";
    const choices = Array.isArray(day.choices) && day.choices.length ? day.choices : ["Jeg fikk mer oversikt", "Jeg vil undersøke temaet videre", "Jeg merket ingen tydelig endring", "Ønsker ikke å svare"];
    const [firstLine, ...rest] = saved.split("\n");
    const savedChoice = choices.includes(firstLine) ? firstLine : "";
    const savedNote = savedChoice ? rest.join("\n") : saved;

    return `<section class="psychology-room-active-day"><div class="psychology-room-kicker">Dagens steg</div><h4>Dag ${escapeHtml(currentDay)}: ${escapeHtml(day.title || "")}</h4><ul class="psychology-room-link-list"><li>Fenomen: ${escapeHtml(phenomenon?.title || day.phenomenon_id || "Ikke satt")}</li><li>Verktøy: ${escapeHtml(tool?.title || day.tool_id || "Ikke satt")}</li><li>Øvelse: ${escapeHtml(exercise?.title || day.exercise_id || "Ikke satt")}</li></ul><div class="psychology-room-day-actions">${renderPathDayAction("phenomenon", phenomenon?.title || day.phenomenon_id || "", "Les fenomen", "path-phenomenon-id", phenomenon?.id || "")}${renderPathDayAction("tool", tool?.title || day.tool_id || "", "Bruk verktøy", "path-tool-id", tool?.id || "")}${renderPathDayAction("exercise", exercise?.title || day.exercise_id || "", "Gjør øvelse", "path-exercise-id", exercise?.id || "")}</div><p class="psychology-room-muted">Fenomen, verktøy og øvelse er frivillige. Velg et svar for å fullføre dagen uten å skrive.</p><div class="psychology-room-day-reflection"><label for="psychologyRoomDayChoice">${escapeHtml(day.choice_question || "Hva sitter du igjen med etter dagens tema?")}</label><select id="psychologyRoomDayChoice"><option value="">Velg svar</option>${choices.map(choice => `<option value="${escapeHtml(choice)}"${choice === savedChoice ? " selected" : ""}>${escapeHtml(choice)}</option>`).join("")}</select><details${savedNote ? " open" : ""}><summary>Utdyp med egne ord (valgfritt)</summary><label class="psychology-room-textarea-label">Dagens utdyping (valgfritt)<textarea id="psychologyRoomDayReflection" rows="4" placeholder="Du trenger ikke skrive noe">${escapeHtml(savedNote)}</textarea></label></details><button class="psychology-room-primary" type="button" data-save-day-reflection="${escapeHtml(currentDay)}">Lagre refleksjon</button></div><button class="psychology-room-primary" type="button" data-complete-path-day="${escapeHtml(currentDay)}">Fullfør dag</button></section>`;
  }

  function renderPathDetail(path, workbenchEntryId = null) {
    setActiveSection("practice", "paths");
    if (!path?.id) return renderPathsList();
    const progress = getPathProgress(path.id);
    const days = Array.isArray(path.days) ? path.days : [];
    const completedDays = new Set(progress?.completed_days || []);
    const total = days.length || Number(path.duration_days || 7);
    const currentDay = progress?.current_day || 1;
    const isStarted = Boolean(progress?.started_at);
    const isCompleted = Boolean(progress?.completed_at);
    const reward = path.completion_reward || {};
    const activeDay = days.find((day) => Number(day.day || 0) === Number(currentDay)) || days[Math.max(0, Number(currentDay) - 1)] || null;
    const activeDayHtml = isStarted && !isCompleted ? renderActivePathDay(path, activeDay, currentDay) : "";
    const workbenchEntries = getWorkbenchEntries();
    const linkedEntry = workbenchEntries.find((item) => item.id === progress?.workbench_entry_id);
    const candidateEntry = workbenchEntries.find((item) => item.id === workbenchEntryId);
    const entryOptions = workbenchEntries.slice().reverse().map((item) =>
      '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.situation.slice(0, 110)) + '</option>').join("");
    const linkContent = linkedEntry ?
      '<strong>' + escapeHtml(linkedEntry.situation.slice(0, 220)) + '</strong>' +
      '<p>Dagrefleksjonene vises også i denne situasjonen, uten å endre den opprinnelige beskrivelsen.</p>' +
      '<button class="psychology-room-back" type="button" data-psych-open-linked-note="' +
        escapeHtml(linkedEntry.id) + '">Åpne situasjonen</button>' :
      isCompleted ? '<p>Løpet ble fullført uten en bevart kobling til et Tankeverksted-notat.</p>' :
      candidateEntry ?
        '<strong>' + escapeHtml(candidateEntry.situation.slice(0, 220)) + '</strong>' +
        (isStarted ? '<button class="psychology-room-primary" type="button" data-psych-link-path="' +
          escapeHtml(candidateEntry.id) + '">Knytt løpet til denne situasjonen</button>' :
          '<p>Når du starter løpet, knyttes det til denne situasjonen. Du kan følge dagene fra begge steder.</p>') :
      isStarted && workbenchEntries.length ?
        '<p>Vil du følge løpet gjennom en tidligere refleksjon? Velg en situasjon selv.</p>' +
        '<label for="psychologyRoomPathWorkbenchPicker">Situasjon</label>' +
        '<select id="psychologyRoomPathWorkbenchPicker"><option value="">Velg en situasjon</option>' +
          entryOptions + '</select>' +
        '<button class="psychology-room-primary" type="button" data-psych-link-path="">Knytt valgt situasjon</button>' :
      '<p>Du kan bruke løpet selvstendig eller knytte det til en refleksjon fra Tankeverkstedet senere.</p>';
    const pathLinkHtml = '<section class="psychology-room-path-link"><h4>Din situasjon</h4>' +
      linkContent + '</section>';

    setContent(shell(`${backButton("paths")}<article class="psychology-room-detail"><div class="psychology-room-kicker">7-dagersløp</div><h3>${escapeHtml(path.title)}</h3><p>${escapeHtml(path.description || "")}</p>${renderTags([`${total} dager`, ...(path.focus || [])])}<section class="psychology-room-section"><h4>Status</h4><div class="psychology-room-score"><span>Progresjon</span><strong>${escapeHtml(completedDays.size)}/${escapeHtml(total)}</strong></div>${isCompleted ? `<p class="psychology-room-guidance">Løpet er fullført.</p>` : isStarted ? `<p class="psychology-room-guidance">Dagens steg: dag ${escapeHtml(currentDay)}.</p>` : `<p class="psychology-room-muted">Dette løpet er ikke startet ennå.</p>`}${reward.insight_points ? `<p class="psychology-room-muted">Fullføring: ${escapeHtml(reward.insight_points)} innsiktspoeng${reward.badge_hint ? ` · ${escapeHtml(reward.badge_hint)}` : ""}</p>` : ""}</section>${!isStarted ? `<button class="psychology-room-primary" type="button" data-start-path="${escapeHtml(path.id)}">Start løp</button>` : ""}${pathLinkHtml}${activeDayHtml}<section class="psychology-room-section"><details class="psychology-room-days-disclosure"><summary>Se hele 7-dagersplanen</summary>${days.length ? days.map((day) => {
      const dayNo = Number(day.day || 0);
      const done = completedDays.has(dayNo);
      const isToday = dayNo === Number(currentDay) && isStarted && !isCompleted;
      return `<article class="psychology-room-day${done ? " is-done" : ""}${isToday ? " is-active" : ""}"><div class="psychology-room-day-head"><strong>Dag ${escapeHtml(dayNo)}: ${escapeHtml(day.title || "")}</strong><span>${done ? "Fullført" : isToday ? "Dagens steg" : ""}</span></div><p>${escapeHtml(day.choice_question || day.reflection_prompt || "")}</p><ul class="psychology-room-link-list"><li>Fenomen: ${escapeHtml(titleFor(dataCache?.phenomena || [], day.phenomenon_id) || "Ikke satt")}</li><li>Verktøy: ${escapeHtml(titleFor(dataCache?.tools || [], day.tool_id) || "Ikke satt")}</li><li>Øvelse: ${escapeHtml(titleFor(dataCache?.exercises || [], day.exercise_id) || "Ikke satt")}</li></ul></article>`;
    }).join("") : `<p class="psychology-room-muted">Ingen dager er satt opp for dette løpet.</p>`}</details></section>${dataCache?.pathsSafetyNote ? `<p class="psychology-room-safety-note">${escapeHtml(dataCache.pathsSafetyNote)}</p>` : ""}</article>`));

    bindBack();
    document.querySelector("[data-start-path]")?.addEventListener("click", () => startPath(path, candidateEntry?.id || null));
    document.querySelector("[data-psych-open-linked-note]")?.addEventListener("click", () => {
      if (linkedEntry) renderWorkbenchEntry(linkedEntry.id);
    });
    document.querySelector("[data-psych-link-path]")?.addEventListener("click", (event) => {
      const requestedId = /** @type {HTMLElement} */ (event.currentTarget)?.dataset.psychLinkPath ||
        /** @type {HTMLSelectElement|null} */ (document.getElementById("psychologyRoomPathWorkbenchPicker"))?.value || "";
      if (!requestedId) {
        window.showToast?.("Velg først en situasjon");
        return;
      }
      const result = linkPathToWorkbench(path.id, requestedId);
      if (!result.linked) {
        window.showToast?.("Kunne ikke knytte løpet til denne situasjonen");
        return;
      }
      window.showToast?.("Løpet er knyttet til situasjonen");
      renderPathDetail(path);
    });
    function readDayChoiceReflection() {
      const choice = String(/** @type {HTMLSelectElement|null} */ (document.getElementById("psychologyRoomDayChoice"))?.value || "");
      const note = String(/** @type {HTMLTextAreaElement|null} */ (document.getElementById("psychologyRoomDayReflection"))?.value || "").trim();
      return { choice, reflection: [choice, note].filter(Boolean).join("\n") };
    }
    document.querySelector("[data-save-day-reflection]")?.addEventListener("click", () => {
      const dayNo = Number(/** @type {HTMLElement|null} */ (document.querySelector("[data-save-day-reflection]"))?.dataset.saveDayReflection || currentDay);
      const {reflection} = readDayChoiceReflection();
      if (!saveDayReflection(path.id, dayNo, reflection)) {
        window.showToast?.("Refleksjonen kunne ikke lagres på denne enheten");
        return;
      }
      window.showToast?.("Dagens refleksjon er lagret");
      renderPathDetail(path);
    });
    document.querySelectorAll("[data-complete-path-day]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const {choice, reflection} = readDayChoiceReflection();
        if (!choice) { window.showToast?.("Velg et svar før du fullfører dagen"); return; }
        completePathDay(path, Number(button.dataset.completePathDay), reflection);
      });
    });
    document.querySelector("[data-path-phenomenon-id]")?.addEventListener("click", (event) => {
      const item = findById(dataCache?.phenomena || [], /** @type {HTMLElement} */ (event.currentTarget).dataset.pathPhenomenonId);
      if (item) renderPhenomenonDetail(item, { type: "path", pathId: path.id });
    });
    document.querySelector("[data-path-tool-id]")?.addEventListener("click", (event) => {
      const tool = findById(dataCache?.tools || [], /** @type {HTMLElement} */ (event.currentTarget).dataset.pathToolId);
      if (tool) renderToolDetail(tool, { type: "path", pathId: path.id });
    });
    document.querySelector("[data-path-exercise-id]")?.addEventListener("click", (event) => {
      const exercise = findById(dataCache?.exercises || [], /** @type {HTMLElement} */ (event.currentTarget).dataset.pathExerciseId);
      if (exercise) renderExercise(exercise, { type: "path", pathId: path.id, dayNumber: currentDay });
    });
  }

  function renderJournal() {
    setActiveSection("home", "journal");
    setContent(shell(`${backButton()}<form id="psychologyRoomJournalForm" class="psychology-room-form"><h3>Refleksjonsrom</h3>${renderReflectionChoice("journal")}<button class="psychology-room-primary" type="submit">Lagre refleksjon</button></form>`));
    bindBack();
    document.getElementById("psychologyRoomJournalForm")?.addEventListener("submit", event => {
      event.preventDefault();
      const reflection = readReflectionChoice(event.currentTarget, "journal");
      if (!reflection) { window.showToast?.("Velg et svar eller velg å avstå."); return; }
      completeSession("journal", "reflection_room", "Refleksjonsrom", 4, reflection);
    });
  }

  function renderJourneyNext(phenomenon, completedTitle) {
    setActiveSection("practice", "exercises");
    const related = (dataCache?.theories || []).filter((theory) =>
      Array.isArray(theory.related_phenomena) && theory.related_phenomena.includes(phenomenon.id));
    setContent(shell(`${backButton("phenomenon:" + phenomenon.id)}
      <section class="psychology-room-journey-finish">
        <div class="psychology-room-eyebrow">TRINN 03 AVSLUTTET / VIDERE TIL KUNNSKAP</div>
        <h3>Du har gjennomført en øvelse</h3>
        <p>«${escapeHtml(completedTitle)}» er lagret i Psyko. Det gir ingen vurdering av deg eller din psykiske helse.</p>
        <div class="psychology-room-journey-context"><span>Fenomenet du valgte</span><strong>${escapeHtml(phenomenon.title)}</strong></div>
        <h4>Trinn 04: Utforsk forskningen</h4>
        <div class="psychology-room-related-grid">
          ${related.map((theory) => '<button type="button" class="psychology-room-related-action" data-psych-next-theory="' +
            escapeHtml(theory.id) + '"><strong>' + escapeHtml(theory.title) + '</strong><span aria-hidden="true">↗</span></button>').join("") ||
            '<button type="button" class="psychology-room-related-action" data-psych-show-theories="1">Se alle teorier <span aria-hidden="true">↗</span></button>'}
        </div>
        <button type="button" class="psychology-room-back" data-psych-next-workbench="1">Undersøk en ny situasjon →</button>
      </section>
    `));
    bindBack();
    document.querySelectorAll("[data-psych-next-theory]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(dataCache?.theories || [], button.dataset.psychNextTheory);
        if (theory) renderTheoryDetail(theory);
      });
    });
    document.querySelector("[data-psych-show-theories]")?.addEventListener("click", renderTheoryList);
    document.querySelector("[data-psych-next-workbench]")?.addEventListener("click", renderWorkbench);
  }

  function completeSession(type, sourceId, title, points, reflection = "", screeningResult = null, options = null) {
    const now = new Date().toISOString();
    const entry = {
      id: `psych_${type}_${Date.now()}`,
      type,
      source_id: sourceId,
      title,
      reflection,
      insight_points: points,
      created_at: now,
      ...(screeningResult || {})
    };

    appendList(STORAGE_KEYS.sessions, entry);
    if (reflection || screeningResult) appendList(STORAGE_KEYS.insights, entry);

    const profile = getProfile();
    profile.insight_points += points;
    profile.completed_sessions += 1;
    profile.last_session_at = now;
    if (screeningResult?.dimensions) {
      profile.screening = mergeScreening(profile.screening, screeningResult.dimensions);
    }
    saveProfile(profile);

    window.showToast?.(`Psyko: refleksjon lagret · +${points} innsikt`);
    if (options?.returnPathId) {
      const path = findById(dataCache?.paths || [], options.returnPathId);
      if (path) {
        renderPathDetail(path);
        return;
      }
    }
    if (options?.returnPhenomenonId) {
      const phenomenon = findById(dataCache?.phenomena || [], options.returnPhenomenonId);
      if (phenomenon) {
        renderJourneyNext(phenomenon, title);
        return;
      }
    }
    if (!screeningResult) renderHome();
  }

  function getLatestPathReflection(pathId, completedDays = []) {
    const pathReflections = readPathReflections()[pathId];
    if (!pathReflections || typeof pathReflections !== "object") return "";
    const preferredDays = Array.isArray(completedDays) ? completedDays.map(Number).filter(Boolean).sort((a, b) => b - a) : [];
    const fallbackDays = Object.keys(pathReflections).map(Number).filter(Boolean).sort((a, b) => b - a);
    const days = preferredDays.length ? preferredDays : fallbackDays;
    const foundDay = days.find((day) => String(pathReflections[String(day)]?.reflection || "").trim());
    return foundDay ? String(pathReflections[String(foundDay)]?.reflection || "").trim() : "";
  }


  let privateBackupScriptPromise = null;
  function loadPrivateBackupScript() {
    if (window.HGPsychologyPrivateBackup) return Promise.resolve(window.HGPsychologyPrivateBackup);
    if (privateBackupScriptPromise) return privateBackupScriptPromise;
    privateBackupScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "js/psychologyPrivateBackup.js?v=20261120-psychology-crypto-v1";
      script.async = true;
      script.onload = () => window.HGPsychologyPrivateBackup ?
        resolve(window.HGPsychologyPrivateBackup) : reject(new Error("backup module unavailable"));
      script.onerror = () => reject(new Error("backup module load failed"));
      document.head.appendChild(script);
    }).catch((error) => {
      privateBackupScriptPromise = null;
      throw error;
    });
    return privateBackupScriptPromise;
  }

  function backupErrorMessage(code, restoring = false) {
    const messages = {
      invalid_password: "Velg et passord på minst 12 tegn.",
      crypto_unavailable: "Denne nettleseren støtter ikke sikker kryptering her.",
      invalid_file: "Filen er ikke en gyldig kryptert sikkerhetskopi.",
      invalid_backup: "Sikkerhetskopien inneholder ugyldige data.",
      invalid_stored_data: "Lokale notater kan ikke leses trygt. Ingen sikkerhetskopi ble laget.",
      too_large: "Sikkerhetskopien er for stor for denne løsningen.",
      archive_not_empty: "Denne nettleseren har allerede et arkiv. Gjenoppretting erstatter aldri eksisterende notater.",
      cannot_decrypt: "Passordet er feil eller sikkerhetskopien er skadet.",
      rollback_failed: "Gjenopprettingen feilet og oppryddingen kunne ikke bekreftes. Undersøk lokale data før nytt forsøk.",
      storage_failed: "Nettleseren avviste lagring. Ingen vellykket gjenoppretting er bekreftet."
    };
    return messages[code] || (restoring ?
      "Gjenoppretting mislyktes. Ingen vellykket lagring er bekreftet." :
      "Sikkerhetskopien ble ikke opprettet. Kontroller nettleseren og prøv igjen.");
  }

  function renderPrivateBackupSection() {
    return '<section class="psychology-room-section psychology-room-private-backup" ' +
      'aria-labelledby="psychologyPrivateBackupHeading">' +
      '<h3 id="psychologyPrivateBackupHeading">Min krypterte sikkerhetskopi</h3>' +
      '<p class="psychology-room-muted">Lagre Tankeverksted-notater og Mitt indre kart i én passordkryptert fil. ' +
      'Du velger selv når du laster den ned. Standardfilen inneholder ikke screening, profil eller sjudagersløp. Velg komplett lokalt arkiv for å inkludere disse. Komplett arkiv skal ikke lastes opp i AHA-kontohvelvet.</p><p class="psychology-room-privacy">Har du fagkoblinger? Bruk alltid den nyeste Psyko-versjonen for både eksport og gjenoppretting. Lukk eldre faner før sikkerhetskopiering. En standardfil eksportert fra eldre kode kan mangle fagkoblinger selv om notatene er med.</p>' +
      '<form id="psychologyPrivateBackupExport" class="psychology-room-form">' +
      '<label>Velg passord (minst 12 tegn)<input type="password" name="password" minlength="12" ' +
      'maxlength="512" autocomplete="new-password" required></label>' +
      '<label>Gjenta passordet<input type="password" name="confirm_password" minlength="12" ' +
      'maxlength="512" autocomplete="new-password" required></label>' +
      '<label><input type="checkbox" name="full_archive"> Inkluder hele den lokale historikken (også screening og profil)</label>' +
      '<button type="submit" class="psychology-room-primary">Lag kryptert sikkerhetskopi</button>' +
      '<p role="status" aria-live="polite" class="psychology-room-muted"></p>' +
      '<div class="psychology-room-backup-download"></div></form>' +
      '<details class="psychology-room-backup-restore"><summary>Gjenopprett fra kryptert fil</summary>' +
      '<p class="psychology-room-privacy">Av sikkerhetshensyn er gjenoppretting bare tilgjengelig ' +
      'når denne nettleseren ikke har noen lagrede Tankeverksted-notater eller kartdata. ' +
      'Ingen eksisterende notater overskrives. Komplett arkiv krever at alle sju lokale datalagre er tomme. Lukk andre faner av Psyko før gjenoppretting.</p>' +
      '<form id="psychologyPrivateBackupRestore" class="psychology-room-form">' +
      '<label>Kryptert fil<input type="file" name="file" accept=".json,application/json" required></label>' +
      '<label>Passord<input type="password" name="password" minlength="12" ' +
      'maxlength="512" autocomplete="off" required></label>' +
      '<label><input type="checkbox" name="full_archive"> Filen er et komplett Psyko-arkiv</label>' +
      '<label class="psychology-room-backup-consent"><input type="checkbox" name="confirm" required> ' +
      'Jeg vil gjenopprette denne filen i et tomt lokalt arkiv.</label>' +
      '<button type="submit" class="psychology-room-primary">Gjenopprett lokalt</button>' +
      '<p role="status" aria-live="polite" class="psychology-room-muted"></p></form></details>' +
      '<p class="psychology-room-privacy">Kryptering skjer på denne enheten. ' +
      'Passordet sendes ikke til AHA eller History GO. AHA-kontoen lagrer eller ' +
      'synkroniserer ikke denne filen automatisk. Mister du passordet, kan ikke filen åpnes. ' +
      'Notatene som allerede ligger i nettleseren, er fortsatt ukrypterte.</p>' +
      '<div class="psychology-room-insight" id="psychologyAccountVaultPilot">' +
      '<h4>Kryptert kontohvelv i AHA – begrenset pilot</h4>' +
      '<p>Ordinær kontolagring er ikke åpnet. Bare godkjente pilotkontoer kan laste opp, og da kun syntetiske testfiler. Ikke bruk ekte private refleksjoner.</p>' +
      '<p>Åpne AHA separat. Ingen fil, tekst eller passord følger med lenken. Du velger selv filen i AHA.</p>' +
      '<a href="https://echonetaha.github.io/AHA-EchoNet/psykologi-vault.html" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Åpne kontohvelvets testpilot (ny fane)</a>' +
      '</div></section>';
  }

  function bindPrivateBackup() {
    document.getElementById("psychologyPrivateBackupExport")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const input = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="password"]'));
      const confirmInput = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="confirm_password"]'));
      const status = form.querySelector('[role="status"]');
      const downloadArea = form.querySelector(".psychology-room-backup-download");
      if (!input || !confirmInput || !status || !downloadArea) return;
      if (input.value !== confirmInput.value) {
        status.textContent = "Passordene er forskjellige. Sikkerhetskopien ble ikke opprettet.";
        return;
      }
      status.textContent = "Krypterer på denne enheten …";
      downloadArea.replaceChildren();
      try {
        const backup = await loadPrivateBackupScript();
        const full = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="full_archive"]'))?.checked === true;
        const result = full ? await backup.exportFullEncrypted(localStorage, input.value) : await backup.exportEncrypted(localStorage, input.value);
        const blob = new Blob([result.text], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = (full ? "psykorom-komplett-" : "psykorom-kryptert-") + new Date().toISOString().slice(0, 10) + ".json";
        link.className = "psychology-room-inner-open";
        link.textContent = "Last ned kryptert fil (" + result.count + (full ? " datalagre)" : " refleksjoner)");
        downloadArea.appendChild(link);
        link.addEventListener("click", () => window.setTimeout(() => URL.revokeObjectURL(url), 60000),
          { once: true });
        status.textContent = "Sikkerhetskopien er kryptert og klar. Trykk på nedlastingslenken og oppbevar filen trygt.";
      } catch (error) {
        status.textContent = backupErrorMessage(error?.code);
      } finally {
        input.value = "";
        confirmInput.value = "";
      }
    });
    document.getElementById("psychologyPrivateBackupRestore")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const file = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="file"]'))?.files?.[0];
      const passwordField = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="password"]'));
      const consent = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="confirm"]'));
      const status = form.querySelector('[role="status"]');
      if (!file || !passwordField || !consent?.checked || !status) return;
      status.textContent = "Kontrollerer kryptert fil …";
      try {
        const backup = await loadPrivateBackupScript();
        if (file.size > backup.maxFileBytes) throw Object.assign(new Error("too large"), { code: "too_large" });
        const full = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="full_archive"]'))?.checked === true;
        const text = await file.text();
        const restored = full ? await backup.restoreFullEncrypted(localStorage, text, passwordField.value) : await backup.restoreEncrypted(localStorage, text, passwordField.value);
        window.showToast?.("Gjenopprettet " + restored.count + (full ? " datalagre lokalt." : " refleksjoner lokalt."));
        renderProfile();
      } catch (error) {
        status.textContent = backupErrorMessage(error?.code, true);
      } finally {
        passwordField.value = "";
      }
    });
  }

  // User-curated timeline; original reflection text remains in the workbench.
  function getLifeHistory() {
    return getWorkbenchEntries().filter(e=>e.life_event && Number.isInteger(e.life_event.year) &&
      e.life_event.year>=1000 && e.life_event.year<=9999 && typeof e.life_event.title==="string" && e.life_event.title.trim())
      .sort((a,b)=>a.life_event.year-b.life_event.year||a.life_event.title.localeCompare(b.life_event.title,"nb"));
  }
  function setLifeEvent(id, event) {
    const current=readWorkbenchForWrite();
    if(!current.ok)return current;
    const index=current.entries.findIndex(e=>e.id===id);
    if(index<0)return {ok:false,reason:"not_found"};
    const entry={...current.entries[index]};
    if(event===null)delete entry.life_event;
    else {
      const year=Number(event.year),title=String(event.title||"").trim();
      if(!Number.isInteger(year)||year<1000||year>new Date().getFullYear()||!title||title.length>120)return {ok:false,reason:"invalid_event"};
      entry.life_event={year,title};
    }
    current.entries[index]=entry;
    try {localStorage.setItem(STORAGE_KEYS.workbench,JSON.stringify(current.entries));return {ok:true};}
    catch{return {ok:false,reason:"storage_failed"};}
  }
  function renderLifeHistory(editId=null) {
    setActiveSection("profile", "life");
    const entries=getWorkbenchEntries(),events=getLifeHistory(),edit=entries.find(e=>e.id===editId);
    setContent(shell(backButton("profile")+`<section class="academy-intro psychology-room-section">
      <div class="psychology-room-eyebrow">MIN LIVSHISTORIE</div><h3>En tidslinje du selv former</h3>
      <p>Velg hvilke refleksjoner fra Tankeverkstedet du vil knytte til et år og en overskrift. Du bestemmer betydningen selv. Du trenger ikke beskrive belastende erfaringer.</p>
      <p class="psychology-room-muted">Tidslinjen lagres på denne enheten i vanlig, ukryptert nettleserlagring. Bruk kryptert sikkerhetskopi ved behov. Ingen automatisk analyse eller opplasting.</p>
      <button type="button" class="psychology-room-primary" data-life-new>Ny refleksjon i Tankeverkstedet →</button></section>
      <section class="psychology-room-section"><h4>${edit?"Rediger tidslinjepunkt":"Legg en refleksjon på tidslinjen"}</h4>
      ${entries.length?`<form class="psychology-room-form life-form" id="life-form">
      <label>Refleksjon<select name="entry" required><option value="">Velg refleksjon</option>${entries.map(e=>`<option value="${escapeHtml(e.id)}"${e.id===editId?" selected":""}>${escapeHtml(e.situation.slice(0,100))}</option>`).join("")}</select></label>
      <label>År (kan være omtrentlig)<input type="number" name="year" min="1000" max="${new Date().getFullYear()}" step="1" value="${edit?.life_event?.year||""}" required></label>
      <label>Din egen overskrift<input name="title" maxlength="120" value="${escapeHtml(edit?.life_event?.title||"")}" required></label>
      <button type="submit" class="psychology-room-primary">Lagre tidslinjepunkt</button><p id="life-status" role="status"></p></form>`:"<p>Lag først en refleksjon i Tankeverkstedet.</p>"}</section>
      <section class="psychology-room-section"><h4>Mine valgte livshendelser · ${events.length}</h4>
      <ol class="life-timeline">${events.map(e=>`<li><span class="life-year">${e.life_event.year}</span><article><h4>${escapeHtml(e.life_event.title)}</h4><p>${escapeHtml(e.situation.slice(0,240))}</p>
      <div class="life-actions"><button type="button" class="psychology-room-back" data-life-open="${escapeHtml(e.id)}">Åpne refleksjon</button><button type="button" class="psychology-room-back" data-life-edit="${escapeHtml(e.id)}">Rediger</button><button type="button" class="psychology-room-back" data-life-remove="${escapeHtml(e.id)}">Fjern fra tidslinjen</button></div></article></li>`).join("")||"<li>Ingen valgte livshendelser ennå.</li>"}</ol>
      <p class="psychology-room-muted">Å fjerne et tidslinjepunkt sletter ikke den opprinnelige refleksjonen eller kartforbindelsene.</p><button type="button" class="psychology-room-back" data-life-map>Mitt indre kart →</button></section>`));
    bindBack();
    document.querySelector("[data-life-new]")?.addEventListener("click",renderWorkbench);
    document.querySelector("[data-life-map]")?.addEventListener("click",renderInnerMap);
    document.querySelectorAll("[data-life-open]").forEach(b=>b.addEventListener("click",()=>renderWorkbenchEntry(b.dataset.lifeOpen)));
    document.querySelectorAll("[data-life-edit]").forEach(b=>b.addEventListener("click",()=>renderLifeHistory(b.dataset.lifeEdit)));
    document.querySelectorAll("[data-life-remove]").forEach(b=>b.addEventListener("click",()=>{
      if(setLifeEvent(b.dataset.lifeRemove,null).ok)renderLifeHistory();
      else window.showToast?.("Kunne ikke endre tidslinjen");
    }));
    const form=document.getElementById("life-form");
    form?.addEventListener("submit",e=>{
      e.preventDefault();const fields=new FormData(form);
      const result=setLifeEvent(fields.get("entry"),{year:fields.get("year"),title:fields.get("title")});
      if(result.ok)renderLifeHistory();else document.getElementById("life-status").textContent="Kunne ikke lagre. Kontroller år og overskrift.";
    });
  }

  // Activity counts describe use of Psyko, not mental health or personal worth.
  // Explicitly chosen goals, stored in the existing full-archive session store.
  function getDevelopmentGoals() {
    const raw=readJson(STORAGE_KEYS.sessions,[]);
    return Array.isArray(raw)?raw.filter(e=>e?.type==="development_goal"&&typeof e.id==="string"&&typeof e.title==="string"&&["active","done"].includes(e.goal_status)):[];
  }
  function changeDevelopmentGoal(id, action, title="") {
    try {
      const raw=localStorage.getItem(STORAGE_KEYS.sessions);
      const records=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(records)||records.some(e=>!e||typeof e!=="object"||Array.isArray(e)))return false;
      const clean=String(title).trim();
      const index=records.findIndex(e=>e.type==="development_goal"&&e.id===id);
      if(action==="add"){
        if(!clean||clean.length>160||records.filter(e=>e.type==="development_goal").length>=100)return false;
        let next="development_goal_"+Date.now(),n=1;
        while(records.some(e=>e.id===next))next="development_goal_"+Date.now()+"_"+n++;
        records.push({id:next,type:"development_goal",title:clean,goal_status:"active",created_at:new Date().toISOString(),insight_points:0});
      }else{
        if(index<0)return false;
        if(action==="remove")records.splice(index,1);
        else if(action==="toggle")records[index]={...records[index],goal_status:records[index].goal_status==="done"?"active":"done"};
        else if(action==="rename"&&clean&&clean.length<=160)records[index]={...records[index],title:clean};
        else return false;
      }
      localStorage.setItem(STORAGE_KEYS.sessions,JSON.stringify(records));
      return true;
    }catch{return false;}
  }
  function renderDevelopment(editGoalId=null) {
    setActiveSection("profile", "development");
    const modules=dataCache?.academyModules||[],completed=academyCompleted(),notes=getWorkbenchEntries();
    const raw=readJson(STORAGE_KEYS.sessions,[]),sessions=Array.isArray(raw)?raw:[];
    const practices=sessions.filter(e=>e&&["exercise","tool","journal"].includes(e.type));
    const paths=(dataCache?.paths||[]).map(p=>({path:p,progress:getPathProgress(p.id)})).filter(p=>p.progress);
    const done=paths.filter(p=>p.progress.completed_at),active=paths.filter(p=>!p.progress.completed_at);
    const followUps=notes.reduce((n,e)=>n+(Array.isArray(e.follow_ups)?e.follow_ups.length:0),0);
    const stats=[["Refleksjoner",notes.length],["Oppfølginger",followUps],["Øvelser og verktøy",practices.length],["Fullførte 7-dagersløp",done.length]];
    // Aggregate dates only; never display sensitive note text or screening scores here.
    const dates=new Map();
    function add(date,key){
      if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}/.test(date)||!Number.isFinite(Date.parse(date)))return;
      const day=date.slice(0,10),item=dates.get(day)||{learning:0,reflection:0,practice:0};
      item[key]++;dates.set(day,item);
    }
    const seen=new Set();
    for(const e of sessions){
      if(e?.type==="academy_lesson"&&completed.has(e.source_id)&&!seen.has(e.source_id)){seen.add(e.source_id);add(e.created_at,"learning");}
      else if(e&&["exercise","tool","journal"].includes(e.type))add(e.created_at,"practice");
    }
    for(const e of notes){add(e.created_at,"reflection");for(const f of Array.isArray(e.follow_ups)?e.follow_ups:[])add(f?.created_at,"reflection");}
    const days=[...dates.entries()].sort(([a],[b])=>b.localeCompare(a)).slice(0,14);
    const goals=getDevelopmentGoals(),editing=goals.find(g=>g.id===editGoalId);
    setContent(shell(backButton("profile")+`<section class="academy-intro psychology-room-section">
      <div class="psychology-room-eyebrow">MIN UTVIKLING</div><h3>Din faglige og personlige arbeidsprosess</h3>
      <p>Se hva du har arbeidet med. Du velger selv tempo, tema og neste steg. Aktivitetstallene er ikke et mål på psykisk helse, fremgang i behandling eller hvor godt du mestrer livet.</p></section>
      <section class="development-section"><h4>Faglig læring</h4><p id="development-academy">${completed.size} av ${modules.length} fagmoduler fullført</p><progress aria-label="Fullførte fagmoduler" max="${modules.length||1}" value="${completed.size}"></progress>
      <button type="button" class="psychology-room-primary" data-development-academy>Fortsett i PsykoAkademiet →</button></section>
      <section class="development-section"><h4>Frivillig refleksjonsaktivitet</h4><div class="development-stats">${stats.map(([label,value])=>`<div><strong>${value}</strong><span>${label}</span></div>`).join("")}</div>
      <div class="life-actions"><button type="button" class="psychology-room-back" data-development-workbench>Tankeverkstedet</button><button type="button" class="psychology-room-back" data-development-life>Min livshistorie</button><button type="button" class="psychology-room-back" data-development-map>Mitt indre kart</button></div></section>
      <section class="development-section"><h4>Mine egne mål</h4><p>Velg noe du ønsker å utforske, lære eller prøve. Du kan endre, avslutte eller fjerne et mål når du vil. Ingen poeng eller tidsfrister.</p>
      <form id="development-goal-form" class="psychology-room-form life-form"><label>${editing?"Endre målet":"Et mål jeg velger selv"}<input name="title" maxlength="160" required value="${escapeHtml(editing?.title||"")}" placeholder="For eksempel: lese om hukommelse"></label><button type="submit" class="psychology-room-primary">${editing?"Lagre endring":"Legg til mål"}</button>${editing?'<button type="button" class="psychology-room-back" data-goal-cancel>Avbryt redigering</button>':""}<p id="goal-status" role="status"></p></form>
      <div class="development-goals">${goals.map(g=>`<article class="development-path"><strong>${escapeHtml(g.title)}</strong><span>${g.goal_status==="done"?"Avsluttet av deg":"Aktivt mål"}</span><div class="life-actions"><button type="button" class="psychology-room-back" data-goal-toggle="${escapeHtml(g.id)}">${g.goal_status==="done"?"Gjenåpne":"Marker som avsluttet"}</button><button type="button" class="psychology-room-back" data-goal-edit="${escapeHtml(g.id)}">Rediger</button><button type="button" class="psychology-room-back" data-goal-remove="${escapeHtml(g.id)}">Fjern</button></div></article>`).join("")||"<p>Ingen egne mål ennå.</p>"}</div>
      <p class="psychology-room-muted">Mål lagres kun i denne nettleseren, ukryptert lokalt. De inngår i komplett kryptert arkiv, ikke standardarkivet. Ikke legg inn sensitive opplysninger du ikke ønsker lagret.</p></section>
      <section class="development-section"><h4>Mine valgte utviklingsløp</h4><p>${active.length} aktive · ${done.length} fullførte</p>
      ${active.map(({path,progress})=>`<div class="development-path"><strong>${escapeHtml(path.title)}</strong><span>${new Set(progress.completed_days.filter(d=>Number.isInteger(d)&&d>=1&&d<=7)).size} av 7 dager fullført</span><button type="button" class="psychology-room-back" data-development-path="${escapeHtml(path.id)}">Fortsett løpet →</button></div>`).join("")}
      <button type="button" class="psychology-room-back" data-development-paths>Se alle 7-dagersløp →</button></section>
      <section class="development-section"><h4>Seneste aktivitetsdager</h4><p>Opptil 14 dager med registrert aktivitet, ikke en daglig plikt eller en helseindikator.</p>
      ${days.length?`<table class="lab-table"><thead><tr><th>Dato</th><th>Fagmoduler</th><th>Refleksjon</th><th>Øving</th></tr></thead><tbody>${days.map(([date,item])=>`<tr><th>${escapeHtml(date)}</th><td>${item.learning}</td><td>${item.reflection}</td><td>${item.practice}</td></tr>`).join("")}</tbody></table>`:"<p>Ingen aktivitet registrert ennå.</p>"}
      <p class="psychology-room-muted">Aktivitetstall beregnes lokalt fra eksisterende opplysninger. Screeningresultater inngår ikke. Egne mål lagres bare når du velger å lagre dem.</p></section>`));
    bindBack();
    const goalForm=document.getElementById("development-goal-form");
    goalForm?.addEventListener("submit",e=>{
      e.preventDefault();
      const title=new FormData(goalForm).get("title");
      if(changeDevelopmentGoal(editing?.id,editing?"rename":"add",title))renderDevelopment();
      else document.getElementById("goal-status").textContent="Kunne ikke lagre målet. Kontroller teksten og lokal lagring.";
    });
    document.querySelector("[data-goal-cancel]")?.addEventListener("click",()=>renderDevelopment());
    document.querySelectorAll("[data-goal-edit]").forEach(b=>b.addEventListener("click",()=>renderDevelopment(b.dataset.goalEdit)));
    for(const action of ["toggle","remove"])document.querySelectorAll("[data-goal-"+action+"]").forEach(b=>b.addEventListener("click",()=>{
      if(action==="remove"&&!window.confirm("Fjerne dette målet fra denne enheten?"))return;
      if(changeDevelopmentGoal(b.getAttribute("data-goal-"+action),action))renderDevelopment();
      else document.getElementById("goal-status").textContent="Kunne ikke endre målet.";
    }));
    const actions={"academy":renderAcademy,"workbench":renderWorkbench,"life":()=>renderLifeHistory(),"map":renderInnerMap,"paths":renderPathsList};
    for(const [key,action] of Object.entries(actions))document.querySelector("[data-development-"+key+"]")?.addEventListener("click",action);
    document.querySelectorAll("[data-development-path]").forEach(button=>button.addEventListener("click",()=>{
      const p=findById(dataCache?.paths||[],button.dataset.developmentPath);if(p)renderPathDetail(p);
    }));
  }

  function renderProfile() {
    setActiveSection("profile", "profile");
    const profile = getProfile();
    const insights = readJson(STORAGE_KEYS.insights, []);
    const screenings = Array.isArray(insights) ? insights.filter((item) => item.type === "screening") : [];
    const pathProgress = readPathProgress();
    const pathEntries = Object.values(pathProgress).filter((item) => item && typeof item === "object");
    const workbenchEntries = getWorkbenchEntries();
    const mapCount = getInnerMapIds().length;
    const overviewHtml = '<section class="psychology-room-section psychology-room-personal-overview">' +
      '<div class="psychology-room-eyebrow">MITT PSYKO</div><h3>Min oversikt</h3>' +
      '<p class="psychology-room-muted">Samle trådene i egne refleksjoner, oppfølginger og løp. Ingen automatisk personanalyse.</p>' +
      '<div class="psychology-room-inner-stats"><div><strong>' + workbenchEntries.length +
      '</strong><span>situasjoner</span></div><div><strong>' + mapCount +
      '</strong><span>i kartet</span></div><div><strong>' +
      pathEntries.filter((item) => !item.completed_at).length +
      '</strong><span>aktive løp</span></div></div>' +
      '<div class="psychology-room-inner-actions">' +
      '<button type="button" class="psychology-room-primary" data-psych-overview-map="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("inner-map") + '</span><span>Åpne Mitt indre kart →</span></button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-new="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("workbench") + '</span><span>Ny refleksjon</span></button>' +
      '<button type="button" class="psychology-room-primary" data-open-theme-journeys="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("paths") + '</span><span>Mine temaløp →</span></button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-followups="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("journal") + '</span><span>Ta opp igjen en tråd →</span></button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-archive="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("library") + '</span><span>Refleksjonsarkiv →</span></button>' +
      '<button type="button" class="psychology-room-back" data-open-life-history="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("life") + '</span><span>Min livshistorie →</span></button>' +
      '<button type="button" class="psychology-room-back" data-open-development="1"><span class="psyko-activity-mark" aria-hidden="true">' + workspaceMark("development") + '</span><span>Min utvikling →</span></button>' +
      '</div></section>';
    const workbenchHtml = '<section class="psychology-room-section"><div class="psychology-room-section-heading"><h3>Tankeverkstedet mitt</h3></div>' +
      (workbenchEntries.length ? '<p class="psychology-room-muted">Åpne en tidligere situasjon for å se hele refleksjonen og legge til hva som skjedde etterpå.</p>' +
        workbenchEntries.slice().reverse().map((item) =>
          '<button type="button" class="psychology-room-workbench-entry" data-psych-open-workbench="' + escapeHtml(item.id) +
          '"><span class="psychology-room-note-meta">' + escapeHtml(String(item.created_at || "").slice(0, 10)) +
          ' · ' + (Array.isArray(item.follow_ups) ? item.follow_ups.length : 0) +
          ((Array.isArray(item.follow_ups) ? item.follow_ups.length : 0) === 1 ? ' oppfølging' : ' oppfølginger') +
          '</span><strong>' +
          escapeHtml(item.situation.slice(0, 180)) + '</strong><span class="psychology-room-workbench-entry-arrow">Åpne refleksjon →</span></button>').join("")
        : '<p class="psychology-room-muted">Ingen situasjoner lagret ennå.</p>') +
      '<p class="psychology-room-privacy">Disse notatene lagres bare på denne enheten. De brukes ikke til psykologisk vurdering eller Civication-progresjon.</p>' +
      (workbenchEntries.length ? '<button type="button" class="psychology-room-back" data-psych-clear-workbench="1">Slett lagrede tankeverksted-notater</button>' : '') +
      '</section>';

    const backupHtml = renderPrivateBackupSection();
    setContent(shell(`${backButton()}${overviewHtml}${workbenchHtml}${backupHtml}<section class="psychology-room-profile-card"><div><span>Innsiktspoeng</span><strong>${profile.insight_points}</strong></div><div><span>Økter</span><strong>${profile.completed_sessions}</strong></div><div><span>Lagrede situasjoner</span><strong>${getWorkbenchEntries().length}</strong></div></section><section class="psychology-room-section"><h3>Tidligere poengprofil (versjon 1)</h3><p class="psychology-room-muted">Historiske poeng fra eldre tester. Ikke direkte sammenlignbare med de nye refleksjonstestene.</p>${Object.keys(profile.screening || {}).length ? Object.entries(profile.screening).map(([dimension, score]) => `<div class="psychology-room-score"><span>${escapeHtml(dimension)}</span><strong>${escapeHtml(score)}</strong></div>`).join("") : `<p class="psychology-room-muted">Ingen screeningdata lagret ennå.</p>`}</section><section class="psychology-room-section"><h3>7-dagersløp</h3>${pathEntries.length ? pathEntries.map((item) => { const path = findById(dataCache?.paths || [], item.path_id); const total = path?.days?.length || path?.duration_days || 7; const completed = Array.isArray(item.completed_days) ? item.completed_days.map(Number).filter(Boolean) : []; const done = completed.length; const currentDay = Number(item.current_day || 1); const today = (path?.days || []).find((day) => Number(day.day || 0) === currentDay); const latestReflection = getLatestPathReflection(item.path_id, completed); return `<article class="psychology-room-insight"><strong>${escapeHtml(path?.title || item.path_id)} — ${item.completed_at ? "Fullført" : `Pågår: ${done}/${total} dager`}</strong>${!item.completed_at ? `<p>Dagens steg: dag ${escapeHtml(currentDay)}${today?.title ? ` – ${escapeHtml(today.title)}` : ""}</p>` : `<p>Fullført: ${escapeHtml(done)}/${escapeHtml(total)} dager</p>`}<p>Fullførte dager: ${escapeHtml(done)}/${escapeHtml(total)}</p>${latestReflection ? `<p>Siste refleksjon: ${escapeHtml(latestReflection)}</p>` : ""}</article>`; }).join("") : `<p class="psychology-room-muted">Ingen løp startet ennå.</p>`}</section><section class="psychology-room-section"><h3>Siste refleksjoner / screeningresultater</h3>${Array.isArray(insights) && insights.length ? insights.slice(-7).reverse().map(item => `<article class="psychology-room-insight"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.reflection || item.result_text || "")}</p></article>`).join("") : `<p class="psychology-room-muted">Ingen refleksjoner lagret ennå.</p>`}</section><section class="psychology-room-section"><h3>Siste refleksjonstester</h3><button type="button" class="psychology-room-primary" data-open-test-history>Mine refleksjoner over tid →</button>${screenings.length ? screenings.slice(-3).reverse().map(item => `<article class="psychology-room-insight"><strong>${escapeHtml(item.title)} · versjon ${Number.isInteger(item.test_revision) && item.test_revision >= 2 ? escapeHtml(item.test_revision) : "1"}</strong><p>${escapeHtml(item.created_at?.slice(0,10) || "")}</p><p>${escapeHtml(item.result_text || "")}</p>${Number(item.test_revision) >= 2 ? `<details><summary>Se egne svar</summary>${renderReflectionAnswers(item)}</details>` : `<p class="psychology-room-muted">Historisk resultat</p>`}</article>`).join("") : `<p class="psychology-room-muted">Ingen refleksjonstester lagret ennå.</p>`}</section>`));
    bindBack();
    bindPrivateBackup();
    document.querySelector("[data-psych-overview-map]")?.addEventListener("click", renderInnerMap);
    document.querySelector("[data-psych-overview-new]")?.addEventListener("click", renderWorkbench);
    document.querySelector("[data-psych-overview-archive]")?.addEventListener("click",renderReflectionArchive);
    document.querySelector("[data-open-test-history]")?.addEventListener("click",()=>renderTestHistory());
    document.querySelector("[data-psych-overview-followups]")?.addEventListener("click",renderReflectionFollowUps);
    document.querySelector("[data-open-theme-journeys]")?.addEventListener("click",renderThemeJourneys);
    document.querySelector("[data-open-life-history]")?.addEventListener("click",()=>renderLifeHistory());
    document.querySelector("[data-open-development]")?.addEventListener("click",()=>renderDevelopment());
    document.querySelectorAll("[data-psych-open-workbench]").forEach((button) => {
      button.addEventListener("click", () => renderWorkbenchEntry(button.dataset.psychOpenWorkbench));
    });
    document.querySelector("[data-psych-clear-workbench]")?.addEventListener("click", () => {
      if (typeof window.confirm !== "function" ||
          !window.confirm("Slette alle lagrede tankeverksted-notater på denne enheten?")) return;
      try {
        localStorage.removeItem(STORAGE_KEYS.workbench);
        localStorage.removeItem(STORAGE_KEYS.innerMap);
        window.showToast?.("Tankeverksted-notatene og kartvalgene er slettet fra denne enheten");
        renderProfile();
      } catch (err) {
        console.warn("[PsychologyRoom.clearWorkbench]", err);
      }
    });
  }

  async function open() {
    try {
      await loadData();
      renderHome();
    } catch (err) {
      console.warn("[PsychologyRoom.open]", err);
      window.showToast?.("Psyko kunne ikke lastes");
    }
  }

  window.PsychologyRoom = {
    open,
    getProfile,
    getAcademyMastery,
    getAcademyLevelStatus,
    getAcademyCompetencyAtlas,
    getAcademyEducationJourney,
    getAcademyProgramCompetency,
    getAcademyLearningPlan,
    getAcademySpacedReview,
    getAcademyCompetencyProfile,
    getAcademyTopicProfile,
    getAcademyAdvancedMastery,
    getAcademySpecializations,
    getAcademySpecializationFinalStatus,
    getAcademySpecializationAwards,
    getAcademyResearchStatus,
    getAcademyResearchCapstoneStatus,
    getAcademyResearchLabStatus,
    getAcademyResearchAnalysisStatus,
    getAcademyResearchQualitativeStatus,
    getAcademyResearchMixedStatus,
    getAcademyResearchPsychometricsStatus,
    getAcademyResearchCausalStatus,
    getAcademyResearchReplicationStatus,
    getAcademyResearchBayesStatus,
    getAcademyResearchMetaStatus,
    getAcademyResearchPublicationStatus,
    getAcademyResearchStudioStatus,
    getAcademyResearchDesignStatus,
    getAcademyResearchSimulationStatus,
    getAcademyResearchCriticalStatus,
    getAcademyResearchPhilosophyStatus,
    getAcademyResearchTheoryStatus,
    getAcademyResearchLibraryStatus,
    getPathProgress,
    getToolCompletions,
    getWorkbenchEntries,
    getLifeHistory,
    setLifeEvent,
    getInnerMapIds,
    getInnerMapModel,
    getInnerMapLinks,
    getInnerMapPositions,
    getInnerMapGroups,
    getInnerMapAssignments,
    getInnerMapTimeline,
    createInnerMapGroup,
    setInnerMapGroup,
    deleteInnerMapGroup,
    setInnerMapPosition,
    connectInnerMapEntries,
    disconnectInnerMapEntries,
    toggleInnerMap,
    saveWorkbench,
    saveWorkbenchFollowUp,
    linkPathToWorkbench,
    completeTool,
    storageKeys: STORAGE_KEYS
  };
})();
