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
  let dataCache = null;
  let pendingLoad = null;
  let activeSection = "home";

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
    try {
      const res = await fetch(dataRoot ? new URL(url, dataRoot).href : url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const value = await res.json();
      if (!Array.isArray(value?.[catalogFields[key]]) || !value[catalogFields[key]].length ||
          (key === "theories" && (!Array.isArray(value.chapters) || !value.chapters.length))) {
        throw new Error("Invalid or empty catalog");
      }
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

  function mountApp() {
    let overlay = document.getElementById("psychologyRoomOverlay");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "psychologyRoomOverlay";
    overlay.className = "psychology-room-overlay psykorom-app";
    overlay.innerHTML = `
      <div class="psychology-room-panel">
        <header class="psychology-room-header">
          <div class="psychology-room-header-logo" aria-hidden="true">Ψ</div>
          <div class="psychology-room-header-copy">
            <div class="psychology-room-kicker">AHA <span aria-hidden="true">/</span> Fagrom</div>
            <h1 id="psychologyRoomTitle">Psyko</h1>
          </div>
        </header>
        <main class="psychology-room-content" id="psykorom-content"></main>
        <nav class="psychology-room-footer" aria-label="Navigasjon i Psyko">
          <button type="button" data-psych-nav="home" aria-label="Hjem">${navigationIcon("home")}<span>Hjem</span></button>
          <button type="button" data-psych-nav="practice" aria-label="Utforsk">${navigationIcon("practice")}<span>Utforsk</span></button>
          <button type="button" data-psych-nav="academy" aria-label="PsykoAkademiet">${navigationIcon("academy")}<span>Akademi</span></button>
          <button type="button" data-psych-nav="profile" aria-label="Mitt Psyko">${navigationIcon("profile")}<span>Mitt Psyko</span></button>
        </nav>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById("start")?.remove();
    const navigation = {
      home: () => renderHome(),
      phenomena: renderPhenomenaList,
      practice: () => renderHome(1),
      theories: renderTheoryList,
      academy: renderAcademy,
      profile: () => renderHome(2)
    };
    Object.entries(navigation).forEach(([section, action]) => {
      overlay.querySelector('[data-psych-nav="' + section + '"]')?.addEventListener("click", () => action());
    });
    return overlay;
  }

  function setActiveSection(section) {
    activeSection = section;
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
      content.scrollTop = 0;
      window.scrollTo?.(0, 0);
    }
    overlay.dataset.activeSection = activeSection;
    for (const section of ["home", "phenomena", "practice", "theories", "academy", "profile"]) {
      const button = overlay.querySelector('[data-psych-nav="' + section + '"]');
      if ((["phenomena","theories"].includes(activeSection) ? "home" : activeSection) === section) button?.setAttribute("aria-current", "page");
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
        else if (target === "knowledge") renderKnowledge();
        else if (target === "library") renderResearchLibrary();
        else if (target === "lab") renderLaboratory();
        else if (target.startsWith("project:")) {const [id,returnTo="advanced"]=target.slice(8).split("|");const p=findById(dataCache?.academyAdvanced||[],id);if(p)renderAcademyProject(p,returnTo);else renderAcademyAdvanced();}
        else if (target.startsWith("tutor:")) {const [id,mode]=target.slice(6).split(":");renderAcademyTutor(id,mode);}
        else if (target === "tutor") renderAcademyTutor();
        else if (target === "advanced") renderAcademyAdvanced();
        else if (target === "study") renderAcademyStudy();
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
        else if (target === "theme-journeys") renderThemeJourneys();
        else if(target.startsWith("theme:")){const [group,stage="experience",id=""]=target.slice(6).split("|").map(decodeURIComponent);renderThemeJourney(group,stage,id);}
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


  function bindInnerMapCanvas() {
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
        if (current.moved && !setInnerMapPosition(id, current.x, current.y).ok) {
          window.showToast?.("Kunne ikke lagre plasseringen.");
          renderInnerMap();
        }
      });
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
        renderWorkbenchEntry(button.getAttribute("data-psych-map-timeline-open")));
    });
  }

  function renderInnerMap() {
    setActiveSection("profile");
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
    setContent(shell(backButton("profile") +
      '<section class="psychology-room-section psychology-room-inner-map">' +
      '<div class="psychology-room-eyebrow">MITT PERSONLIGE KART</div>' +
      '<h3>Mitt indre kart</h3>' +
      '<p class="psychology-room-muted">Du velger hvilke refleksjoner som skal vises. Kartet følger bare det du selv skrev: hendelse, tanke, følelse, kropp, handling og neste steg. Det tolker deg ikke.</p>' +
      '<div class="psychology-room-inner-overview"><strong>' + selected.length +
      '</strong><span>av 16 mulige refleksjoner i kartet</span></div>' +
      renderInnerMapCanvas(selected, links, caseTitle) +
      renderInnerMapGroups(selected, caseTitle) +
      renderInnerMapTimeline() +
      (cards || '<div class="psychology-room-inner-empty"><strong>Et tomt kart er også et godt utgangspunkt.</strong><p>Ingen refleksjoner legges inn automatisk. Velg en lagret situasjon eller opprett en ny.</p></div>') +
      '<section class="psychology-room-note-section psychology-room-inner-links" aria-labelledby="psychologyMapLinksHeading">' +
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
      '</section>' +
      '<section class="psychology-room-note-section"><h4>Legg til en refleksjon</h4>' +
      (picker || '<p class="psychology-room-muted">Ingen flere lagrede situasjoner å legge til.</p>') +
      '<button type="button" class="psychology-room-primary" data-psych-map-new="1">Start en ny refleksjon</button></section>' +
      '<p class="psychology-room-privacy">Kartet lagrer bare ID-er til notater i denne nettleseren. Ingen AI, AHA-overføring eller database. GitHub Pages deler nettleserlagring med andre apper på samme domene, og den er ikke kryptert. Ikke lagre sensitive opplysninger her.</p>' +
      '</section>'));
    bindBack();
    bindInnerMapCanvas();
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
      button.addEventListener("click", () => renderWorkbenchEntry(button.dataset.psychMapOpen)));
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
    setActiveSection("profile");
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
    document.querySelector("[data-psych-open-map]")?.addEventListener("click", renderInnerMap);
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
    setActiveSection("profile");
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
    setActiveSection("profile");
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
    setActiveSection("profile");
    const groups=getInnerMapGroups();
    setContent(shell(backButton("profile")+`<section class="theme-journey"><div class="psychology-room-eyebrow">MITT PSYKO · TEMALØP</div><h3>Hva vil du forstå bedre?</h3><p>Velg en temagruppe du selv har laget i Mitt indre kart. Refleksjoner, fagkoblinger og oppfølginger samles i ett temaløp. Du kan gå inn og ut av alle deler, uten krav om å fullføre.</p><div class="theme-directory">${groups.map(g=>{const notes=themeNotes(g.id);return `<button type="button" class="theme-choice" data-theme-group="${escapeHtml(g.id)}"><strong>${escapeHtml(g.label)}</strong><span>${notes.length} refleksjoner · ${notes.filter(n=>reflectionTheoryIds(n).length).length} med fagkobling</span><span aria-hidden="true">→</span></button>`;}).join("")||"<p>Du har ikke laget temagrupper ennå. Opprett en gruppe i Mitt indre kart og velg hvilke refleksjoner som skal tilhøre den.</p>"}</div><button type="button" class="psychology-room-back" data-theme-map>Åpne Mitt indre kart →</button><p class="psychology-room-privacy">Ingen automatisk gruppering, analyse, skår eller deling. Temaløpet viser eksisterende lokale opplysninger; ingen ny lagring.</p></section>`));
    bindBack();
    document.querySelectorAll("[data-theme-group]").forEach(button=>button.addEventListener("click",()=>renderThemeJourney(button.dataset.themeGroup)));
    document.querySelector("[data-theme-map]")?.addEventListener("click",renderInnerMap);
  }
  function renderThemeJourney(groupId,stage="experience",selectedId=""){
    const group=getInnerMapGroups().find(g=>g.id===groupId);
    if(!group){renderThemeJourneys();return;}
    setActiveSection("profile");
    const notes=themeNotes(groupId),modules=dataCache?.academyModules||[];
    const current=THEME_STAGES.find(s=>s[0]===stage)||THEME_STAGES[0];
    const index=THEME_STAGES.indexOf(current);
    const entry=notes.find(n=>n.id===selectedId)||notes[0];
    const back=themeReturn(groupId,current[0],entry?.id||"");
    const count=notes.length;
    const links=[...new Set(notes.flatMap(reflectionTheoryIds))];
    const followCount=notes.reduce((n,e)=>n+reflectionContinuation(e).count,0);
    const noteLabel=n=>n.situation.slice(0,100)||"Refleksjon";
    const date=n=>{const d=Date.parse(n.created_at||"");return Number.isFinite(d)?String(n.created_at).slice(0,10):"Ukjent dato";};
    const noteSelect=entry?`<label for="theme-note">Velg refleksjon (${notes.findIndex(n=>n.id===entry.id)+1} av ${count})</label><select id="theme-note">${notes.map(n=>`<option value="${escapeHtml(n.id)}" ${n.id===entry.id?"selected":""}>${escapeHtml(date(n)+" · "+noteLabel(n))}</option>`).join("")}</select>`:"";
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
      content=noteSelect+paragraph("Første forståelse",entry.thoughts)+paragraph("Sist skrevne nye forståelse",c.newView)+`<h4>Undersøk din egen forståelse</h4><p>Hva har endret seg? Hva taler imot den første forståelsen? Hva mangler du opplysninger om? Du kan la en motsetning stå åpen.</p><button type="button" class="psychology-room-primary" data-theme-followup>Skriv dine egne tanker i en oppfølging →</button><button type="button" class="psychology-room-back" data-theme-open>Les alle tidligere oppfølginger</button>`;
    }
    setContent(shell(backButton("theme-journeys")+`<section class="theme-journey"><div class="psychology-room-eyebrow">MITT PSYKO · TEMALØP</div><h3>${escapeHtml(group.label)}</h3><p class="psychology-room-muted" data-theme-summary>${count} refleksjoner · ${links.length} fagperspektiver · ${followCount} oppfølginger</p><nav class="theme-stages" aria-label="Velg del av temaløpet">${THEME_STAGES.map(([id,label],i)=>`<button type="button" data-theme-stage="${id}" aria-current="${id===current[0]?"step":"false"}"><span>${i+1}</span>${label}</button>`).join("")}</nav><section class="theme-focus" aria-labelledby="theme-stage-title"><p class="psychology-room-eyebrow">Del ${index+1} av 4 · valgfri rekkefølge</p><h4 id="theme-stage-title" tabindex="-1">${current[2]}</h4>${content}</section><div class="theme-navigation">${index>0?`<button type="button" class="psychology-room-back" data-theme-stage="${THEME_STAGES[index-1][0]}">← Forrige</button>`:""}${index<3?`<button type="button" class="psychology-room-primary" data-theme-stage="${THEME_STAGES[index+1][0]}">Neste perspektiv →</button>`:'<button type="button" class="psychology-room-back" data-theme-list>Til alle temaløp</button>'}</div><p class="psychology-room-privacy">Ingen ny lagring eller automatisk deling. Refleksjonene tilhører fortsatt Tankeverkstedet.</p></section>`));
    bindBack();
    document.querySelectorAll("[data-theme-stage]").forEach(button=>button.addEventListener("click",()=>{renderThemeJourney(groupId,button.dataset.themeStage,entry?.id);document.getElementById("theme-stage-title")?.focus();}));
    document.getElementById("theme-note")?.addEventListener("change",event=>renderThemeJourney(groupId,current[0],event.target.value));
    document.querySelectorAll("[data-theme-open]").forEach(button=>button.addEventListener("click",()=>renderWorkbenchEntry(entry.id,back)));
    document.querySelector("[data-theme-followup]")?.addEventListener("click",()=>renderWorkbenchEntry(entry.id,back,true));
    document.querySelector("[data-theme-lenses]")?.addEventListener("click",()=>{const ids=reflectionTheoryIds(entry).map(id=>modules.find(m=>m.theory===id)?.id).filter(Boolean);renderReflectionLenses(entry.id,back,ids[0]||"",ids[1]||"");});
    document.querySelectorAll("[data-theme-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.themeModule);if(m)renderAcademyModule(m,back);}));
    document.querySelector("[data-theme-map]")?.addEventListener("click",renderInnerMap);
    document.querySelector("[data-theme-list]")?.addEventListener("click",renderThemeJourneys);
  }

  // Archive reads the existing local workbench records. No secondary index, storage or network.
  function renderReflectionArchive(){
    setActiveSection("profile");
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
    setActiveSection("home");
    const recent = getWorkbenchEntries().slice(-1)[0] || null;
    setContent(shell(`${backButton()}
      <section class="psychology-room-workbench">
        <div class="psychology-room-eyebrow">TRINN 01 / OBSERVER</div>
        <h3>Tankeverksted</h3>
        <p class="psychology-room-lead">Utforsk én situasjon uten å sette merkelapp på deg selv.</p>
        <p class="psychology-room-muted">Skill det som skjedde fra tolkningen din. Du velger selv hvilket fenomen du vil lese om etterpå.</p>
        <form id="psychologyRoomWorkbenchForm" class="psychology-room-form">
          <p class="psychology-room-muted">Velg svar eller utdyp frivillig. Du trenger ikke skrive noe. Velg «Ønsker ikke å svare» hvis du vil avstå.</p>
          ${["situation", "thoughts", "feelings", "body", "actions", "next_step"].map(field => renderReflectionChoice(field)).join("")}
          <p class="psychology-room-privacy">Lagring skjer bare lokalt i nettleseren på denne enheten. Ingen svar sendes til Civication, brukes til diagnostikk eller gir kompetansepoeng.</p>
          <button class="psychology-room-primary" type="submit">Lagre og utforsk fenomener →</button>
        </form>
        ${recent ? '<div class="psychology-room-workbench-recent"><span>Sist lagret refleksjon</span><strong>' +
          escapeHtml(recent.situation.slice(0, 180)) + '</strong></div>' : ""}
      </section>
    `));
    bindBack();
    document.getElementById("psychologyRoomWorkbenchForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const values = Object.fromEntries(["situation", "thoughts", "feelings", "body", "actions", "next_step"]
        .map((field) => [field, readReflectionChoice(form, field)]));
      const result = saveWorkbench(values);
      if (!result.saved) {
        window.showToast?.(result.reason === "situation_required"
          ? "Velg først hva slags situasjon du vil reflektere over."
          : "Refleksjonen ble IKKE lagret. Kontroller ledig plass og nettleserlagring før du prøver igjen.");
        return;
      }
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
  function renderAcademy() {
    setActiveSection("academy");
    const modules = dataCache?.academyModules || [];
    if (dataCache?.errors?.academy) {
      setContent(shell(backButton() + '<h3>PsykoAkademiet</h3>' + catalogFailure("academy", "Ingen fagmoduler funnet.")));
      bindBack();
    document.querySelector("[data-academy-continue]")?.addEventListener("click",()=>{if(next)renderAcademyModule(next);});
      return;
    }
    const completed = academyCompleted();
    const chapters = dataCache?.theoryChapters || [];
    const ordered = (dataCache?.academyStudy?.chapters || []).flatMap(c=>c.module_ids).map(id=>findById(modules,id)).filter(Boolean);
    const next = (ordered.length ? ordered : modules).find(m=>!completed.has(m.id));
    const nextChapter = next && chapters.find(ch=>ch.id===next.chapter);
    setContent(shell(backButton()+`<div class="psyko-academy-hub"><section class="psyko-academy-stage">
      <div class="psyko-academy-art" aria-hidden="true"><i></i><i></i><i></i>${navigationIcon("academy")}</div>
      <div class="psyko-academy-copy"><p class="psyko-activity-index">PSYKOAKADEMIET</p><h3>Psykologi som fag.</h3><p>Selvstudium gjennom teori, fiktive kasus og kunnskapskontroll.</p>
      <label>Fullførte fagmoduler: ${completed.size} av ${modules.length}<progress max="${modules.length || 1}" value="${completed.size}"></progress></label>
      ${next?`<div class="psyko-academy-next"><small>${escapeHtml(nextChapter?.title || "Neste fagmodul")}</small><strong>${escapeHtml(next.title)}</strong><button type="button" class="psyko-activity-start" data-academy-continue="${escapeHtml(next.id)}">Fortsett læringen →</button></div>`:"<p>Alle tilgjengelige moduler er fullført. Velg et tema for repetisjon.</p>"}</div></section>
      <div class="psyko-academy-actions academy-entry-actions" aria-label="Velg læringsaktivitet">
      ${dataCache?.academyStudy?`<button type="button" data-open-study="1">${navigationIcon("paths")}<span>Studieprogram</span></button>`:""}
      ${dataCache?.academyAdvanced?.length?`<button type="button" data-open-advanced="1">${navigationIcon("theories")}<span>Fordypning</span></button>`:""}
      ${modules.length?`<button type="button" data-open-tutor="1">${navigationIcon("knowledge")}<span>PsykoAI</span></button>`:""}
      <button type="button" data-open-lab="1">${navigationIcon("lab")}<span>Laboratoriet</span></button>
      ${dataCache?.academyExams?.length?`<button type="button" data-open-exams="1">${navigationIcon("practice")}<span>Kapittelprøver</span></button>`:""}
      </div><p class="psychology-room-muted psyko-academy-note">Selvstudium, ikke formell utdanning eller klinisk vurdering. Bare fullførte moduler lagres lokalt, ikke svaralternativene dine. Læringshistorikken inngår i komplett kryptert arkiv.</p>
      <section class="psyko-academy-chapters" aria-label="Fagområder">${chapters.map((ch,i)=>{const list=modules.filter(m=>m.chapter===ch.id),done=list.filter(m=>completed.has(m.id)).length;return `<button type="button" data-academy-chapter="${escapeHtml(ch.id)}" aria-pressed="false"><span class="psyko-chapter-number">${String(i+1).padStart(2,"0")}</span><strong>${escapeHtml(ch.title)}</strong><progress aria-label="Fullførte moduler" max="${list.length||1}" value="${done}"></progress><small>${done} / ${list.length}</small></button>`;}).join("")}</section>
      <section class="academy-directory" aria-label="Finn en fagmodul"><h4>Finn en fagmodul</h4><div class="research-filters"><label>Fagområde<select id="academy-chapter-filter"><option value="">Alle seks fagområder</option>${(dataCache?.theoryChapters||[]).map(ch=>`<option value="${escapeHtml(ch.id)}">${escapeHtml(ch.title)}</option>`).join("")}</select></label><label>Progresjon<select id="academy-status-filter"><option value="">Alle moduler</option><option value="remaining">Ikke fullført</option><option value="completed">Fullført</option></select></label></div><p data-academy-filter-count role="status"></p>
      <section class="academy-grid">${modules.map((m,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-academy-module="${escapeHtml(m.id)}"><span>${m.level==="advanced"?"FORDYPNING":"GRUNNMODUL"} ${String(i+1).padStart(2,"0")} · ${completed.has(m.id)?"Fullført":"Ikke fullført"}</span><strong>${escapeHtml(m.title)}</strong><span>${escapeHtml(m.goal)}</span><span>Åpne modul →</span></button>`).join("") || '<p>Fagmodulene kunne ikke lastes. Prøv igjen senere.</p>'}</section><p data-academy-empty hidden>Ingen moduler samsvarer med filteret.</p></section></div>`));
    bindBack();
    document.querySelector("[data-open-lab]")?.addEventListener("click", renderLaboratory);
    document.querySelector("[data-open-exams]")?.addEventListener("click",renderAcademyExams);
    document.querySelector("[data-open-study]")?.addEventListener("click",renderAcademyStudy);
    document.querySelector("[data-open-advanced]")?.addEventListener("click",renderAcademyAdvanced);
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

  function renderAcademyStudy(){
    const program=dataCache?.academyStudy;
    if(!program){renderAcademy();return;}
    setActiveSection("academy");
    const modules=dataCache?.academyModules||[],exams=dataCache?.academyExams||[],completed=academyCompleted();
    const chapters=program.chapters;
    const ordered=chapters.flatMap(c=>c.module_ids.map(id=>findById(modules,id)).filter(Boolean));
    const done=ordered.filter(m=>completed.has(m.id)).length;
    const next=ordered.find(m=>!completed.has(m.id));
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><div class="psychology-room-eyebrow">PSYKOAKADEMIET · STUDIEPROGRAM</div><h3>${escapeHtml(program.title)}</h3><p>En anbefalt rekkefølge gjennom seks fagområder. Les undervisningsteksten, sammenlign teoriene, gjennomfør kasusverkstedet og svar på modulens kunnskapskontroll. Ta kapittelprøven etterpå.</p><p>Selvstudium, ikke en formell utdanning. Undervisningsinnholdet er ikke uavhengig fagvurdert.</p><label data-study-progress>Fullførte moduler: ${done} av ${ordered.length}<progress max="${ordered.length||1}" value="${done}"></progress></label>${next?`<button type="button" class="psychology-room-primary" data-study-next="${escapeHtml(next.id)}">Fortsett: ${escapeHtml(next.title)} →</button>`:"<p>Alle fagmodulene er registrert som fullført. Bruk kapittelprøvene og repetisjonsoppgavene videre.</p>"}<p>Du kan åpne alle fagmoduler i valgfri rekkefølge. Bare eksisterende modulfullføring lagres; kapittelprøver og kasusvalg lagres ikke.</p></section>
      ${chapters.map(c=>{const ms=c.module_ids.map(id=>findById(modules,id)).filter(Boolean),count=ms.filter(m=>completed.has(m.id)).length,e=findById(exams,c.exam_id);return `<section class="psychology-room-section" data-study-chapter="${escapeHtml(c.chapter)}"><h4>${c.order}. ${escapeHtml(c.title)}</h4><p>${escapeHtml(c.introduction)}</p><p data-study-chapter-progress>${count} av ${ms.length} moduler fullført</p><progress max="${ms.length||1}" value="${count}"></progress><details><summary>Læringsmål og modulrekkefølge</summary><ul>${c.outcomes.map(o=>`<li>${escapeHtml(o)}</li>`).join("")}</ul><div class="academy-grid">${ms.map((m,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-study-module="${escapeHtml(m.id)}"><span>${i+1}. ${completed.has(m.id)?"Fullført":"Ikke fullført"}</span><strong>${escapeHtml(m.title)}</strong></button>`).join("")}</div><h5>Avsluttende refleksjon</h5><p>${escapeHtml(c.reflection)}</p>${e?`<button type="button" class="psychology-room-back" data-study-exam="${escapeHtml(e.id)}">Ta kapittelprøven →</button>`:""}</details></section>`;}).join("")}`));
    bindBack();
    const openModule=id=>{const m=findById(modules,id);if(m)renderAcademyModule(m,"study");};
    document.querySelector("[data-study-next]")?.addEventListener("click",e=>openModule(e.currentTarget.dataset.studyNext));
    document.querySelectorAll("[data-study-module]").forEach(button=>button.addEventListener("click",()=>openModule(button.dataset.studyModule)));
    document.querySelectorAll("[data-study-exam]").forEach(button=>button.addEventListener("click",()=>{const exam=findById(exams,button.dataset.studyExam);if(exam)renderAcademyExam(exam,"study");}));
  }

  function renderAcademyAdvanced(){
    setActiveSection("academy");
    const projects=dataCache?.academyAdvanced||[],chapters=dataCache?.theoryChapters||[];
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Videregående fordypningsstudier</h3><p>Velg det best begrunnede svaret på hvert fiktive forskningsspørsmål. Sammenlign deretter med vurderingskriteriene og et eksempel på syntese. Dette er ikke formell utdanning eller individuell helsevurdering.</p><p>Ingen personlige svar etterspørres eller lagres. Undervisningsutkastene er ikke uavhengig fagvurdert.</p></section>${chapters.map(ch=>`<section class="psychology-room-section"><h4>${escapeHtml(ch.title)}</h4><div class="academy-grid">${projects.filter(p=>p.chapter===ch.id).map(p=>`<button type="button" class="psychology-room-list-item academy-module" data-advanced-project="${escapeHtml(p.id)}"><strong>${escapeHtml(p.title)}</strong><span>${p.tasks.length} faglige oppgaver · ${p.module_ids.length} tilknyttede moduler</span><span>Åpne fordypningsstudium →</span></button>`).join("")}</div></section>`).join("")}`));
    bindBack();
    document.querySelectorAll("[data-advanced-project]").forEach(button=>button.addEventListener("click",()=>{const p=findById(projects,button.dataset.advancedProject);if(p)renderAcademyProject(p);}));
  }
  function renderAcademyProject(project,returnTo="advanced"){
    setActiveSection("academy");
    const modules=(project.module_ids||[]).map(id=>findById(dataCache?.academyModules||[],id)).filter(Boolean);
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail"><div class="psychology-room-eyebrow">PSYKOAKADEMIET · FORDYPNINGSSTUDIUM</div><h3>${escapeHtml(project.title)}</h3><p>Fiktiv fagoppgave – ikke uavhengig fagvurdert. Velg svaralternativer. Du kan utdype frivillig, men trenger ikke skrive. Svar og utdyping lagres ikke.</p><section><h4>Forskningssituasjon</h4><p>${escapeHtml(project.scenario)}</p></section><section><h4>Flervalgsoppgaver og vurderingskriterier</h4><form id="advanced-choice-form" class="psychology-room-form">${project.tasks.map((t,i)=>`<section data-advanced-task><fieldset class="psychology-room-question"><legend>${i+1}. ${escapeHtml(t.choice_prompt || t.prompt)}</legend><div style="display:grid;gap:.6rem">${(t.options||[]).map((option,k)=>`<label style="display:flex;align-items:center;gap:.65rem"><input type="radio" name="advanced_${i}" value="${k}" required><span>${escapeHtml(option)}</span></label>`).join("")}</div></fieldset><p data-advanced-feedback="${i}" role="status"></p><details data-advanced-criterion><summary>Vis faglig vurderingskriterium</summary><p>${escapeHtml(t.criterion)}</p></details></section>`).join("")}<details><summary>Utdyp med egne ord (valgfritt)</summary><label class="psychology-room-textarea-label">Din faglige utdyping (lagres ikke)<textarea rows="3" maxlength="2400" placeholder="Du trenger ikke skrive noe"></textarea></label></details><button type="submit" class="psychology-room-primary">Sjekk svar</button><p data-advanced-score role="status" aria-live="polite"></p></form></section><section><h4>Faglig syntese</h4><details data-advanced-model><summary>Vis eksempel på sammenhengende analyse</summary><p>${escapeHtml(project.model)}</p></details></section><section><h4>Les videre og kontroller kildene</h4><p>Modulene inneholder registrerte forskningsreferanser. Disse er ikke kontrollert på nytt for fordypningsoppgaven.</p><div class="academy-grid">${modules.map(m=>`<button type="button" class="psychology-room-list-item" data-advanced-module="${escapeHtml(m.id)}">${escapeHtml(m.title)} →</button>`).join("")}</div></section></article>`));
    bindBack();
    const form = document.getElementById("advanced-choice-form");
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
    });
    document.querySelectorAll("[data-advanced-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.advancedModule);if(m)renderAcademyModule(m,"project:"+project.id+(returnTo==="advanced"?"":"|"+returnTo));}));
  }

  // Local study guide: only authored curriculum content. No generative model, transmission or new storage.
  function renderAcademyTutor(preferredId,preferredMode){
    setActiveSection("academy");
    const modules=dataCache?.academyModules||[],chapters=dataCache?.theoryChapters||[];
    const completed=academyCompleted();
    const order=(dataCache?.academyStudy?.chapters||[]).flatMap(c=>c.module_ids).map(id=>findById(modules,id)).filter(Boolean);
    const recommended=(order.length?order:modules).find(m=>!completed.has(m.id));
    const initial=findById(modules,preferredId)||recommended||modules[0];
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><div class="psychology-room-eyebrow">PSYKOAI · LOKAL LÆRINGSASSISTENT</div><h3>Hva vil du lære i dag?</h3><p>Velg en fagmodul og hvordan du vil arbeide. Assistenten viser ferdigskrevet fagstoff fra PsykoAkademiet, ikke genererte svar eller personlig helsehjelp. Ingen fritekst, svar eller resultater lagres eller sendes til en ekstern tjeneste.</p>${recommended?`<p data-tutor-recommendation>Anbefalt neste modul: ${escapeHtml(recommended.title)}</p>`:"<p>Alle fagmodulene er registrert som fullført. Repeter et tema du ønsker å fordype deg i.</p>"}<label>Fagmodul<select id="tutor-module">${chapters.map(ch=>`<optgroup label="${escapeHtml(ch.title)}">${modules.filter(m=>m.chapter===ch.id).map(m=>`<option value="${escapeHtml(m.id)}" ${m.id===initial?.id?"selected":""}>${escapeHtml(m.title)}</option>`).join("")}</optgroup>`).join("")}</select></label><div class="life-actions" aria-label="Læringsmåte">${[["explain","Forklar"],["compare","Sammenlign"],["practice","Øv på kasus"],["recall","Test deg selv"],["deepen","Fordyp deg"]].map(([id,label])=>`<button type="button" class="psychology-room-back" data-tutor-mode="${id}" aria-pressed="${id==="explain"}">${label}</button>`).join("")}</div></section><section id="tutor-content" class="psychology-room-detail" aria-label="Veiledet fagstoff"></section>`));
    bindBack();
    const select=document.getElementById("tutor-module"),host=document.getElementById("tutor-content");
    let mode=["explain","compare","practice","recall","deepen"].includes(preferredMode)?preferredMode:"explain",qIndex=0;
    document.querySelectorAll("[data-tutor-mode]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.tutorMode===mode)));
    const draw=()=>{
      const m=findById(modules,select.value);
      if(!m){host.textContent="Velg en tilgjengelig fagmodul.";return;}
      const theory=findById(dataCache?.theories||[],m.theory),reading=theory?.teaching_view||theory,c=m.comparison;
      const paired=modules.find(n=>n.theory===c?.target_theory);
      const sources=(theory?.reference_links||[]).filter(r=>r?.title&&r.supports&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))&&(m.lesson?.source_urls||[]).includes(r.url));
      const section=(title,value)=>`<section><h5>${title}</h5><p>${escapeHtml(value)}</p></section>`;
      const projects=(dataCache?.academyAdvanced||[]).filter(p=>p.module_ids.includes(m.id));
      const question=(m.questions||[])[qIndex];
      let body="";
      if(mode==="explain")body=section("Læringsmål",m.goal)+section("Kjerneidé",reading?.idea||"")+section("Hvordan undersøkes dette?",reading?.method||"")+section("Hva kan vi ikke konkludere med?",reading?.limit||"")+(m.lesson?.sections||[]).map(s=>`<details><summary>${escapeHtml(s.title)}</summary>${s.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</details>`).join("");
      else if(mode==="compare"&&c)body=section("Likheter",c.shared)+section("Forskjeller",c.difference)+section("Mulig faglig syntese",c.synthesis)+section("Tenk selv",c.question)+`<details><summary>Vis faglig svarforslag</summary><p>${escapeHtml(c.model_answer)}</p></details>`+(paired?`<button type="button" class="psychology-room-back" data-tutor-paired="${escapeHtml(paired.id)}">Bytt til: ${escapeHtml(paired.title)} →</button>`:"");
      else if(mode==="practice"&&m.practice)body=`<p>${escapeHtml(m.practice.title)}</p><div data-practice-content></div>`;
      else if(mode==="recall"&&question)body=`<p data-tutor-question-count>Spørsmål ${qIndex+1} av ${m.questions.length}</p><fieldset class="psychology-room-question"><legend>${escapeHtml(question.prompt)}</legend>${question.options.map((o,i)=>`<label><input type="radio" name="tutor_answer" value="${i}"> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset><p role="status" data-tutor-feedback></p><button type="button" class="psychology-room-back" data-tutor-next-question disabled>${qIndex+1===m.questions.length?"Start repetisjon på nytt":"Neste spørsmål"}</button>`;
      else if(mode==="deepen")body=`<h5>Videregående studier</h5>${projects.map(p=>`<section><h5>${escapeHtml(p.title)}</h5><p>${escapeHtml(p.scenario)}</p><button type="button" class="psychology-room-back" data-tutor-project="${escapeHtml(p.id)}">Åpne fordypningsstudium →</button></section>`).join("")||"<p>Ingen fordypningsstudier er koblet til denne modulen.</p>"}`;
      else body="<p>Dette fagstoffet er ikke tilgjengelig i den valgte modulen.</p>";
      host.innerHTML=`<h4>${escapeHtml(m.title)}</h4><p>Redaksjonelt undervisningsutkast – ikke uavhengig fagvurdert.</p>${body}<details data-tutor-sources><summary>Vis registrerte kilder og begrensninger</summary><p>Fagstoff fra PsykoAkademiet og Psykoteori. Referansene er ikke kontrollert på nytt.</p><ul>${sources.map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul></details><button type="button" class="psychology-room-back" data-tutor-full-module>Åpne hele undervisningsmodulen →</button>`;
      if(mode==="practice"&&m.practice)bindAcademyPractice(m.practice);
      if(mode==="recall"&&question){
        const next=host.querySelector("[data-tutor-next-question]");
        host.querySelectorAll('input[name="tutor_answer"]').forEach(input=>input.addEventListener("change",()=>{const i=Number(input.value);host.querySelector("[data-tutor-feedback]").textContent=(i===question.correct?"Riktig. ":"Vurder dette videre. ")+question.feedback[i];next.disabled=false;}));
        next.addEventListener("click",()=>{qIndex=(qIndex+1)%m.questions.length;draw();});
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
    setActiveSection("academy");
    const exams=dataCache?.academyExams||[];
    const title=e=>findById(dataCache?.theoryChapters||[],e.chapter)?.title||e.chapter;
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Kapittelprøver</h3><p>Velg fagområde. Du får faglige forklaringer og forslag til repetisjon etter innsending. Prøvene er frivillige, ikke formell vurdering. Svar og resultat lagres ikke.</p></section><section class="academy-grid">${exams.map(e=>`<button type="button" class="psychology-room-list-item academy-module" data-academy-exam="${escapeHtml(e.id)}"><strong>${escapeHtml(title(e))}</strong><span>${e.questions.length} spørsmål</span><span>Start prøve →</span></button>`).join("")}</section>`));
    bindBack();
    document.querySelectorAll("[data-academy-exam]").forEach(button=>button.addEventListener("click",()=>{const e=findById(exams,button.dataset.academyExam);if(e)renderAcademyExam(e);}));
  }
  function renderAcademyExam(exam,returnTo="academy"){
    setActiveSection("academy");
    const title=findById(dataCache?.theoryChapters||[],exam.chapter)?.title||exam.chapter;
    const questions=exam.questions||[];
    const modules=dataCache?.academyModules||[];
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail"><button type="button" class="psychology-room-back" data-exam-list>Alle kapittelprøver</button><h3>${escapeHtml(title)}</h3><p>Faglig undervisningsutkast – ikke uavhengig fagvurdert. Ingen resultater lagres.</p><form id="academy-exam-form" class="psychology-room-form">${questions.map((q,i)=>`<fieldset class="psychology-room-question" data-exam-question><legend>${i+1}. ${escapeHtml(q.prompt)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="exam_${i}" value="${j}" required> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset>`).join("")}<button class="psychology-room-primary" type="submit">Lever prøve</button></form><section id="academy-exam-result" aria-live="polite"></section></article>`));
    bindBack();
    document.querySelector("[data-exam-list]")?.addEventListener("click",renderAcademyExams);
    const form=document.getElementById("academy-exam-form");
    form?.addEventListener("submit",event=>{
      event.preventDefault();
      const answers=questions.map((q,i)=>{const input=form.querySelector('input[name="exam_'+i+'"]:checked');return input?Number(input.value):-1;});
      if(answers.some(a=>a<0)||!questions.length)return;
      const score=questions.filter((q,i)=>q.correct===answers[i]).length;
      const result=document.getElementById("academy-exam-result");
      result.innerHTML=`<h4 tabindex="-1" data-exam-score>${score} av ${questions.length} riktige</h4><p>Bruk forklaringene til å repetere. Dette resultatet er ikke en formell karakter eller et mål på psykisk helse.</p>${questions.map((q,i)=>{const m=findById(modules,q.module_id),ok=q.correct===answers[i];return `<section data-exam-review><h5>${i+1}. ${ok?"Riktig":"Repeter temaet"}</h5><p>${escapeHtml(q.feedback[answers[i]])}</p>${ok?"":`<p>Best begrunnede svar: ${escapeHtml(q.options[q.correct])}. ${escapeHtml(q.feedback[q.correct])}</p>`}${m&&!ok?`<button type="button" class="psychology-room-back" data-exam-module="${escapeHtml(m.id)}">Repeter: ${escapeHtml(m.title)} →</button>`:""}</section>`;}).join("")}<button type="button" class="psychology-room-back" data-exam-retry>Ta prøven på nytt</button>`;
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
    setActiveSection("academy");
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
    setActiveSection("academy");
    const theory=findById(dataCache?.theories||[],lab.theory);
    const controls=lab.id==="anchor"?
      '<label>Lav referanseverdi<select id="lab-low"><option value="20">20</option><option value="40">40</option></select></label><label>Høy referanseverdi<select id="lab-high"><option value="80">80</option><option value="100">100</option></select></label><label>Antatt påvirkning i modellen<select id="lab-weight"><option value="0">Ingen</option><option value="0.25" selected>25 %</option><option value="0.5">50 %</option></select></label>':
      lab.id==="recall"?
      '<label>Tidspunkt for kunnskapstest<select id="lab-delay"><option value="immediate">Rett etter øving</option><option value="week">Etter én uke</option></select></label>':
      '<label>Fordeling av forkunnskaper<select id="lab-balance"><option value="unequal">Ulik fordeling</option><option value="equal">Lik fordeling</option></select></label>';
    setContent(shell(backButton("lab")+`<article class="academy-lesson psychology-room-detail lab-lesson"><div class="psychology-room-eyebrow">SIMULERT EKSPERIMENT</div><h3>${lab.title}</h3><p>${lab.question}</p>
      <p class="psychology-room-safety-note">Illustrasjon med oppdiktede tall. Ikke en måling av deg, og ikke empiriske effektstørrelser.</p>
      <section><h4>Endre forsøksoppsettet</h4><div class="lab-controls">${controls}</div></section>
      <section><h4>Resultater i modellen</h4><div id="lab-result" class="lab-results" aria-live="polite"></div></section>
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
    setActiveSection("academy");
    const theory=findById(dataCache?.theories || [],module.theory);
    const reading=theory?.teaching_view || theory;
    const comparison=module.comparison;
    const comparisonTheory=findById(dataCache?.theories || [],comparison?.target_theory);
    const comparisonModule=(dataCache?.academyModules || []).find(m=>m.theory===comparison?.target_theory);
    const related=(dataCache?.theories || []).filter(t=>t.chapter_id===module.chapter);
    const questions=module.questions || [];
    const phenomenon=findById(dataCache?.phenomena || [],module.phenomenon);
    const tool=findById(dataCache?.tools || [],module.tool);
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail">
      <div class="psychology-room-eyebrow">PSYKOAKADEMIET · ${module.level==="advanced"?"FORDYPNING":"GRUNNMODUL"}</div><h3>${escapeHtml(module.title)}</h3>
      <p>${escapeHtml(module.goal)}</p>
      ${reading ? [["Kjerneidé",reading.idea],["Hvordan undersøkes dette?",reading.method],["Begrensninger",reading.limit]].map(([title,value])=>`<section><h4>${title}</h4><p>${escapeHtml(value)}</p></section>`).join("") : "<p>Fagstoffet kunne ikke lastes.</p>"}
      ${module.lesson?.sections?.length?`<section class="academy-teaching-text" data-academy-reading><h4>Undervisningstekst</h4><p>Redaksjonelt undervisningsutkast – ikke uavhengig fagvurdert.</p>${module.lesson.sections.map(s=>`<section><h5>${escapeHtml(s.title)}</h5>${s.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</section>`).join("")}<details><summary>Kildegrunnlag for undervisningsteksten</summary><p>Referanser fra tilknyttet Psykoteori, ikke kontrollert på nytt for denne teksten.</p><ul>${(theory?.reference_links||[]).filter(r=>module.lesson.source_urls.includes(r.url)&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))).map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul></details></section>`:""}
      ${comparison&&comparisonTheory&&comparisonModule?`<section data-academy-comparison class="academy-comparison"><h4>Sammenlign teoriene</h4><p><strong>${escapeHtml(theory?.title||module.title)}</strong> ↔ <strong>${escapeHtml(comparisonTheory.title)}</strong></p><p>Faglig undervisningsutkast basert på Psykoteori – ikke uavhengig fagvurdert.</p>${[["Likheter",comparison.shared],["Forskjeller",comparison.difference],["Hvordan perspektivene kan utfylle hverandre",comparison.synthesis]].map(([label,value])=>`<section><h5>${label}</h5><p>${escapeHtml(value)}</p></section>`).join("")}<section><h5>Tenk selv</h5><p>${escapeHtml(comparison.question)}</p><details data-comparison-answer><summary>Vis forslag til faglig svar</summary><p>${escapeHtml(comparison.model_answer)}</p></details></section><p>Kildegrunnlag: de to tilknyttede undervisningsmodulene og deres registrerte referanser, ikke kontrollert på nytt.</p><button type="button" class="psychology-room-back" data-comparison-module="${escapeHtml(comparisonModule.id)}">Les undervisningsmodulen: ${escapeHtml(comparisonModule.title)} →</button></section>`:""}
      <section><h4>Fiktivt undervisningseksempel</h4><p>${escapeHtml(module.case)}</p></section>
      ${module.practice?`<section class="academy-practice" data-academy-practice><h4>Praktisk kasusverksted</h4><p>Fiktiv fagøvelse med to beslutninger. Valgene påvirker ikke quizresultatet eller lagret progresjon. Ikke uavhengig fagvurdert.</p><details data-practice-workshop><summary>${escapeHtml(module.practice.title)} – start kasus</summary><div data-practice-content></div></details></section>`:""}
      <form id="academy-quiz" class="psychology-room-form"><h4>Kunnskapskontroll</h4>
      ${questions.map((q,i)=>`<fieldset class="psychology-room-question academy-question"><legend>${escapeHtml(q.prompt)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="academy_${i}" value="${j}" required> <span>${escapeHtml(o)}</span></label>`).join("")}<p data-academy-feedback="${i}" role="status"></p></fieldset>`).join("")}
      <button class="psychology-room-primary" type="submit" ${!reading||!questions.length?"disabled":""}>Kontroller svar</button><p id="academy-result" role="status"></p></form>
      <section><h4>Les videre i fagkapittelet</h4><div class="psychology-room-list">${related.map(t=>`<button type="button" class="psychology-room-list-item" data-academy-theory="${escapeHtml(t.id)}">${escapeHtml(t.title)} →</button>`).join("")}</div></section>
      ${phenomenon||tool?`<section><h4>Fra teori til anvendelse</h4><p>Frivillige fordypninger, ikke en del av kunnskapskontrollen.</p>${phenomenon?'<button type="button" class="psychology-room-back" data-academy-phenomenon="1">'+escapeHtml(phenomenon.title)+' →</button>':""} ${tool?'<button type="button" class="psychology-room-back" data-academy-tool="1">'+escapeHtml(tool.title)+' →</button>':""}</section>`:""}
      </article>`));
    bindBack();
    document.querySelectorAll("[data-academy-theory]").forEach(button=>button.addEventListener("click",()=>{
      const item=findById(related,button.dataset.academyTheory);if(item)renderTheoryDetail(item);
    }));
    document.querySelector("[data-comparison-module]")?.addEventListener("click",()=>{if(comparisonModule)renderAcademyModule(comparisonModule,returnTo);});
    document.querySelector("[data-academy-phenomenon]")?.addEventListener("click",()=>{if(phenomenon)renderPhenomenonDetail(phenomenon);});
    document.querySelector("[data-academy-tool]")?.addEventListener("click",()=>{if(tool)renderToolDetail(tool);});
    if(module.practice)bindAcademyPractice(module.practice);
    const form=document.getElementById("academy-quiz");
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
        result.textContent=completeAcademyModule(module)?"Modulen er fullført. Du kan gå videre til neste fagmodul.":"Alle svar er riktige, men fremdriften kunne ikke lagres.";
      }else result.textContent=correct+" av "+questions.length+" riktige. Les forklaringene og prøv på nytt.";
    });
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
  function renderKnowledge() {
    setActiveSection("theories");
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
        if(e.kind==="theory")renderTheoryDetail(e.source);
        else if(e.kind==="phenomenon")renderPhenomenonDetail(e.source);
        else if(e.kind==="academy")renderAcademyModule(e.source);
        else renderToolDetail(e.source);
      }));
    }
    query.addEventListener("input",update);kind.addEventListener("change",update);
    document.querySelectorAll("[data-knowledge-topic]").forEach(b=>b.addEventListener("click",()=>{query.value=b.dataset.knowledgeTopic;kind.value="";update();}));
    update();
  }

  function renderResearchLibrary() {
    setActiveSection("theories");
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

  function renderTheoryList() {
    setActiveSection("theories");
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
      (sections || catalogFailure("theories", "Ingen teorier funnet.")) + 
      (dataCache?.theorySafetyNote ? '<p class="psychology-room-safety-note">' + escapeHtml(dataCache.theorySafetyNote) + '</p>' : '')));
    bindBack();
    document.querySelector("[data-open-library]")?.addEventListener("click", renderResearchLibrary);
    document.querySelectorAll("[data-theory-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(theories, button.dataset.theoryId);
        if (theory) renderTheoryDetail(theory);
      });
    });
  }

  function renderTheoryDetail(theory) {
    setActiveSection("theories");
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
    setContent(shell(backButton("theories") + '<article class="psychology-room-detail psychology-room-theory-detail">' +
      '<div class="psychology-room-kicker">Psykoteori · ' + escapeHtml(chapter?.title || "Psykologi") + '</div>' +
      '<h3>' + escapeHtml(theory.title) + '</h3><p class="psychology-room-muted">' +
      escapeHtml(theory.founders || "") + ' · ' + escapeHtml(reading.period || theory.period || "") + '</p>' +
      information + comparisonHtml + phenomenaHtml + sourcesHtml +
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
      if (comparison) renderTheoryDetail(comparison);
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
    setActiveSection("home");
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
    setActiveSection("home");
    const theory=findById(dataCache?.theories||[],r.theory);
    const reading=theory?.teaching_view||theory;
    setContent(shell(backButton("relationships")+`<article class="academy-lesson psychology-room-detail relationship-lesson"><div class="psychology-room-eyebrow">RELASJONSROMMET · FIKTIV SITUASJON</div><h3>${escapeHtml(r.title)}</h3><p>${escapeHtml(r.scene)}</p>
      <section><h4>${escapeHtml(r.question)}</h4><div class="relationship-options">${r.options.map(([choice],i)=>`<button type="button" aria-pressed="false" class="psychology-room-list-item" data-relationship-choice="${i}">${escapeHtml(choice)}</button>`).join("")}</div><p id="relationship-feedback" role="status">Velg en tilnærming for å utforske hva den kan innebære.</p></section>
      <section><h4>Refleksjon</h4><p>${escapeHtml(r.reflection)}</p></section>
      ${reading?`<section><h4>Faglig perspektiv: ${escapeHtml(theory.title)}</h4><p>${escapeHtml(reading.idea)}</p><h4>Begrensninger</h4><p>${escapeHtml(reading.limit)}</p><button type="button" class="psychology-room-back" data-relationship-theory>Les teorien og kildene →</button></section>`:""}
      <section><p>Du kan utforske alle alternativene. Valgene blir ikke lagret eller brukt til å analysere deg.</p><button type="button" class="psychology-room-primary" data-relationship-workbench>Reflekter frivillig i Tankeverkstedet →</button></section></article>`));
    bindBack();
    const buttons=document.querySelectorAll("[data-relationship-choice]");
    buttons.forEach(button=>button.addEventListener("click",()=>{
      const option=r.options[Number(button.dataset.relationshipChoice)];if(!option)return;
      buttons.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
      const feedback=document.getElementById("relationship-feedback");if(feedback)feedback.textContent=option[1];
    }));
    document.querySelector("[data-relationship-theory]")?.addEventListener("click",()=>{if(theory)renderTheoryDetail(theory);});
    document.querySelector("[data-relationship-workbench]")?.addEventListener("click",renderWorkbench);
  }

  // The start page is a directory of actual destinations, not a collection
  // of disconnected promotional panels. Keep the six established footer tabs.
  function renderHome(room = -1, activity = 0, focusActivity = false) {
    setActiveSection(room === 1 ? "practice" : room === 2 ? "profile" : "home");
    const groups=getInnerMapGroups();
    setContent(shell(backButton("profile")+`<section class="theme-journey"><div class="psychology-room-eyebrow">MITT PSYKO · TEMALØP</div><h3>Hva vil du forstå bedre?</h3><p>Velg en temagruppe du selv har laget i Mitt indre kart. Refleksjoner, fagkoblinger og oppfølginger samles i ett temaløp. Du kan gå inn og ut av alle deler, uten krav om å fullføre.</p><div class="theme-directory">${groups.map(g=>{const notes=themeNotes(g.id);return `<button type="button" class="theme-choice" data-theme-group="${escapeHtml(g.id)}"><strong>${escapeHtml(g.label)}</strong><span>${notes.length} refleksjoner · ${notes.filter(n=>reflectionTheoryIds(n).length).length} med fagkobling</span><span aria-hidden="true">→</span></button>`;}).join("")||"<p>Du har ikke laget temagrupper ennå. Opprett en gruppe i Mitt indre kart og velg hvilke refleksjoner som skal tilhøre den.</p>"}</div><button type="button" class="psychology-room-back" data-theme-map>Åpne Mitt indre kart →</button><p class="psychology-room-privacy">Ingen automatisk gruppering, analyse, skår eller deling. Temaløpet viser eksisterende lokale opplysninger; ingen ny lagring.</p></section>`));
    bindBack();
    document.querySelectorAll("[data-theme-group]").forEach(button=>button.addEventListener("click",()=>renderThemeJourney(button.dataset.themeGroup)));
    document.querySelector("[data-theme-map]")?.addEventListener("click",renderInnerMap);
  }
  function renderThemeJourney(groupId,stage="experience",selectedId=""){
    const group=getInnerMapGroups().find(g=>g.id===groupId);
    if(!group){renderThemeJourneys();return;}
    setActiveSection("profile");
    const notes=themeNotes(groupId),modules=dataCache?.academyModules||[];
    const current=THEME_STAGES.find(s=>s[0]===stage)||THEME_STAGES[0];
    const index=THEME_STAGES.indexOf(current);
    const entry=notes.find(n=>n.id===selectedId)||notes[0];
    const back=themeReturn(groupId,current[0],entry?.id||"");
    const count=notes.length;
    const links=[...new Set(notes.flatMap(reflectionTheoryIds))];
    const followCount=notes.reduce((n,e)=>n+reflectionContinuation(e).count,0);
    const noteLabel=n=>n.situation.slice(0,100)||"Refleksjon";
    const date=n=>{const d=Date.parse(n.created_at||"");return Number.isFinite(d)?String(n.created_at).slice(0,10):"Ukjent dato";};
    const noteSelect=entry?`<label for="theme-note">Velg refleksjon (${notes.findIndex(n=>n.id===entry.id)+1} av ${count})</label><select id="theme-note">${notes.map(n=>`<option value="${escapeHtml(n.id)}" ${n.id===entry.id?"selected":""}>${escapeHtml(date(n)+" · "+noteLabel(n))}</option>`).join("")}</select>`:"";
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
      content=noteSelect+paragraph("Første forståelse",entry.thoughts)+paragraph("Sist skrevne nye forståelse",c.newView)+`<h4>Undersøk din egen forståelse</h4><p>Hva har endret seg? Hva taler imot den første forståelsen? Hva mangler du opplysninger om? Du kan la en motsetning stå åpen.</p><button type="button" class="psychology-room-primary" data-theme-followup>Skriv dine egne tanker i en oppfølging →</button><button type="button" class="psychology-room-back" data-theme-open>Les alle tidligere oppfølginger</button>`;
    }
    setContent(shell(backButton("theme-journeys")+`<section class="theme-journey"><div class="psychology-room-eyebrow">MITT PSYKO · TEMALØP</div><h3>${escapeHtml(group.label)}</h3><p class="psychology-room-muted" data-theme-summary>${count} refleksjoner · ${links.length} fagperspektiver · ${followCount} oppfølginger</p><nav class="theme-stages" aria-label="Velg del av temaløpet">${THEME_STAGES.map(([id,label],i)=>`<button type="button" data-theme-stage="${id}" aria-current="${id===current[0]?"step":"false"}"><span>${i+1}</span>${label}</button>`).join("")}</nav><section class="theme-focus" aria-labelledby="theme-stage-title"><p class="psychology-room-eyebrow">Del ${index+1} av 4 · valgfri rekkefølge</p><h4 id="theme-stage-title" tabindex="-1">${current[2]}</h4>${content}</section><div class="theme-navigation">${index>0?`<button type="button" class="psychology-room-back" data-theme-stage="${THEME_STAGES[index-1][0]}">← Forrige</button>`:""}${index<3?`<button type="button" class="psychology-room-primary" data-theme-stage="${THEME_STAGES[index+1][0]}">Neste perspektiv →</button>`:'<button type="button" class="psychology-room-back" data-theme-list>Til alle temaløp</button>'}</div><p class="psychology-room-privacy">Ingen ny lagring eller automatisk deling. Refleksjonene tilhører fortsatt Tankeverkstedet.</p></section>`));
    bindBack();
    document.querySelectorAll("[data-theme-stage]").forEach(button=>button.addEventListener("click",()=>{renderThemeJourney(groupId,button.dataset.themeStage,entry?.id);document.getElementById("theme-stage-title")?.focus();}));
    document.getElementById("theme-note")?.addEventListener("change",event=>renderThemeJourney(groupId,current[0],event.target.value));
    document.querySelectorAll("[data-theme-open]").forEach(button=>button.addEventListener("click",()=>renderWorkbenchEntry(entry.id,back)));
    document.querySelector("[data-theme-followup]")?.addEventListener("click",()=>renderWorkbenchEntry(entry.id,back,true));
    document.querySelector("[data-theme-lenses]")?.addEventListener("click",()=>{const ids=reflectionTheoryIds(entry).map(id=>modules.find(m=>m.theory===id)?.id).filter(Boolean);renderReflectionLenses(entry.id,back,ids[0]||"",ids[1]||"");});
    document.querySelectorAll("[data-theme-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.themeModule);if(m)renderAcademyModule(m,back);}));
    document.querySelector("[data-theme-map]")?.addEventListener("click",renderInnerMap);
    document.querySelector("[data-theme-list]")?.addEventListener("click",renderThemeJourneys);
  }

  // Archive reads the existing local workbench records. No secondary index, storage or network.
  function renderReflectionArchive(){
    setActiveSection("profile");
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
    setActiveSection("home");
    const recent = getWorkbenchEntries().slice(-1)[0] || null;
    setContent(shell(`${backButton()}
      <section class="psychology-room-workbench">
        <div class="psychology-room-eyebrow">TRINN 01 / OBSERVER</div>
        <h3>Tankeverksted</h3>
        <p class="psychology-room-lead">Utforsk én situasjon uten å sette merkelapp på deg selv.</p>
        <p class="psychology-room-muted">Skill det som skjedde fra tolkningen din. Du velger selv hvilket fenomen du vil lese om etterpå.</p>
        <form id="psychologyRoomWorkbenchForm" class="psychology-room-form">
          <p class="psychology-room-muted">Velg svar eller utdyp frivillig. Du trenger ikke skrive noe. Velg «Ønsker ikke å svare» hvis du vil avstå.</p>
          ${["situation", "thoughts", "feelings", "body", "actions", "next_step"].map(field => renderReflectionChoice(field)).join("")}
          <p class="psychology-room-privacy">Lagring skjer bare lokalt i nettleseren på denne enheten. Ingen svar sendes til Civication, brukes til diagnostikk eller gir kompetansepoeng.</p>
          <button class="psychology-room-primary" type="submit">Lagre og utforsk fenomener →</button>
        </form>
        ${recent ? '<div class="psychology-room-workbench-recent"><span>Sist lagret refleksjon</span><strong>' +
          escapeHtml(recent.situation.slice(0, 180)) + '</strong></div>' : ""}
      </section>
    `));
    bindBack();
    document.getElementById("psychologyRoomWorkbenchForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const values = Object.fromEntries(["situation", "thoughts", "feelings", "body", "actions", "next_step"]
        .map((field) => [field, readReflectionChoice(form, field)]));
      const result = saveWorkbench(values);
      if (!result.saved) {
        window.showToast?.(result.reason === "situation_required"
          ? "Velg først hva slags situasjon du vil reflektere over."
          : "Refleksjonen ble IKKE lagret. Kontroller ledig plass og nettleserlagring før du prøver igjen.");
        return;
      }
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
  function renderAcademy() {
    setActiveSection("academy");
    const modules = dataCache?.academyModules || [];
    if (dataCache?.errors?.academy) {
      setContent(shell(backButton() + '<h3>PsykoAkademiet</h3>' + catalogFailure("academy", "Ingen fagmoduler funnet.")));
      bindBack();
      return;
    }
    const completed = academyCompleted();
    setContent(shell(backButton()+`<section class="psychology-room-section academy-intro">
      <div class="psychology-room-eyebrow">PSYKOAKADEMIET · GRUNN- OG FORDYPNINGSMODULER</div>
      <h3>Psykologi som fag</h3><p>Selvstudium gjennom fagstoff, fiktive eksempler og kunnskapskontroll. Dette er ikke en formell utdanning eller klinisk vurdering.</p>
      <label>Fullførte fagmoduler: ${completed.size} av ${modules.length}<progress max="${modules.length || 1}" value="${completed.size}"></progress></label>
      <p class="psychology-room-muted">Bare fullførte moduler lagres lokalt, ikke svaralternativene dine. Læringshistorikken inngår i komplett kryptert arkiv.</p></section>
      <div class="academy-entry-actions" aria-label="Velg læringsaktivitet">
      ${dataCache?.academyStudy?`<button type="button" class="psychology-room-primary" data-open-study="1">Start eller fortsett studieprogrammet →</button>`:""}
      ${dataCache?.academyAdvanced?.length?`<button type="button" class="psychology-room-back" data-open-advanced="1">Videregående fordypningsstudier →</button>`:""}
      ${modules.length?`<button type="button" class="psychology-room-back" data-open-tutor="1">PsykoAI · faglig læringsassistent →</button>`:""}
      <button type="button" class="psychology-room-back" data-open-lab="1">Psykologilaboratoriet →</button>
      ${dataCache?.academyExams?.length?`<button type="button" class="psychology-room-back" data-open-exams="1">Kapittelprøver →</button>`:""}
      </div>
      <section class="academy-directory" aria-label="Finn en fagmodul"><h4>Finn en fagmodul</h4><div class="research-filters"><label>Fagområde<select id="academy-chapter-filter"><option value="">Alle seks fagområder</option>${(dataCache?.theoryChapters||[]).map(ch=>`<option value="${escapeHtml(ch.id)}">${escapeHtml(ch.title)}</option>`).join("")}</select></label><label>Progresjon<select id="academy-status-filter"><option value="">Alle moduler</option><option value="remaining">Ikke fullført</option><option value="completed">Fullført</option></select></label></div><p data-academy-filter-count role="status"></p>
      <section class="academy-grid">${modules.map((m,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-academy-module="${escapeHtml(m.id)}"><span>${m.level==="advanced"?"FORDYPNING":"GRUNNMODUL"} ${String(i+1).padStart(2,"0")} · ${completed.has(m.id)?"Fullført":"Ikke fullført"}</span><strong>${escapeHtml(m.title)}</strong><span>${escapeHtml(m.goal)}</span><span>Åpne modul →</span></button>`).join("") || '<p>Fagmodulene kunne ikke lastes. Prøv igjen senere.</p>'}</section><p data-academy-empty hidden>Ingen moduler samsvarer med filteret.</p></section>`));
    bindBack();
    document.querySelector("[data-open-lab]")?.addEventListener("click", renderLaboratory);
    document.querySelector("[data-open-exams]")?.addEventListener("click",renderAcademyExams);
    document.querySelector("[data-open-study]")?.addEventListener("click",renderAcademyStudy);
    document.querySelector("[data-open-advanced]")?.addEventListener("click",renderAcademyAdvanced);
    document.querySelector("[data-open-tutor]")?.addEventListener("click",()=>renderAcademyTutor());
    const chapterFilter=document.getElementById("academy-chapter-filter"),statusFilter=document.getElementById("academy-status-filter");
    const updateDirectory=()=>{
      let visible=0;
      document.querySelectorAll("[data-academy-module]").forEach(button=>{
        const m=findById(modules,button.dataset.academyModule),done=m&&completed.has(m.id);
        const matches=m&&(!chapterFilter.value||m.chapter===chapterFilter.value)&&(!statusFilter.value||(statusFilter.value==="completed"?done:!done));
        button.hidden=!matches;if(matches)visible++;
      });
      document.querySelector("[data-academy-filter-count]").textContent=visible+" av "+modules.length+" fagmoduler";
      document.querySelector("[data-academy-empty]").hidden=visible>0||modules.length===0;
    };
    chapterFilter.addEventListener("change",updateDirectory);statusFilter.addEventListener("change",updateDirectory);updateDirectory();
    document.querySelectorAll("[data-academy-module]").forEach(button=>button.addEventListener("click",()=>{
      const module=modules.find(m=>m.id===button.dataset.academyModule);
      if(module) renderAcademyModule(module);
    }));
  }

  function renderAcademyStudy(){
    const program=dataCache?.academyStudy;
    if(!program){renderAcademy();return;}
    setActiveSection("academy");
    const modules=dataCache?.academyModules||[],exams=dataCache?.academyExams||[],completed=academyCompleted();
    const chapters=program.chapters;
    const ordered=chapters.flatMap(c=>c.module_ids.map(id=>findById(modules,id)).filter(Boolean));
    const done=ordered.filter(m=>completed.has(m.id)).length;
    const next=ordered.find(m=>!completed.has(m.id));
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><div class="psychology-room-eyebrow">PSYKOAKADEMIET · STUDIEPROGRAM</div><h3>${escapeHtml(program.title)}</h3><p>En anbefalt rekkefølge gjennom seks fagområder. Les undervisningsteksten, sammenlign teoriene, gjennomfør kasusverkstedet og svar på modulens kunnskapskontroll. Ta kapittelprøven etterpå.</p><p>Selvstudium, ikke en formell utdanning. Undervisningsinnholdet er ikke uavhengig fagvurdert.</p><label data-study-progress>Fullførte moduler: ${done} av ${ordered.length}<progress max="${ordered.length||1}" value="${done}"></progress></label>${next?`<button type="button" class="psychology-room-primary" data-study-next="${escapeHtml(next.id)}">Fortsett: ${escapeHtml(next.title)} →</button>`:"<p>Alle fagmodulene er registrert som fullført. Bruk kapittelprøvene og repetisjonsoppgavene videre.</p>"}<p>Du kan åpne alle fagmoduler i valgfri rekkefølge. Bare eksisterende modulfullføring lagres; kapittelprøver og kasusvalg lagres ikke.</p></section>
      ${chapters.map(c=>{const ms=c.module_ids.map(id=>findById(modules,id)).filter(Boolean),count=ms.filter(m=>completed.has(m.id)).length,e=findById(exams,c.exam_id);return `<section class="psychology-room-section" data-study-chapter="${escapeHtml(c.chapter)}"><h4>${c.order}. ${escapeHtml(c.title)}</h4><p>${escapeHtml(c.introduction)}</p><p data-study-chapter-progress>${count} av ${ms.length} moduler fullført</p><progress max="${ms.length||1}" value="${count}"></progress><details><summary>Læringsmål og modulrekkefølge</summary><ul>${c.outcomes.map(o=>`<li>${escapeHtml(o)}</li>`).join("")}</ul><div class="academy-grid">${ms.map((m,i)=>`<button type="button" class="psychology-room-list-item academy-module" data-study-module="${escapeHtml(m.id)}"><span>${i+1}. ${completed.has(m.id)?"Fullført":"Ikke fullført"}</span><strong>${escapeHtml(m.title)}</strong></button>`).join("")}</div><h5>Avsluttende refleksjon</h5><p>${escapeHtml(c.reflection)}</p>${e?`<button type="button" class="psychology-room-back" data-study-exam="${escapeHtml(e.id)}">Ta kapittelprøven →</button>`:""}</details></section>`;}).join("")}`));
    bindBack();
    const openModule=id=>{const m=findById(modules,id);if(m)renderAcademyModule(m,"study");};
    document.querySelector("[data-study-next]")?.addEventListener("click",e=>openModule(e.currentTarget.dataset.studyNext));
    document.querySelectorAll("[data-study-module]").forEach(button=>button.addEventListener("click",()=>openModule(button.dataset.studyModule)));
    document.querySelectorAll("[data-study-exam]").forEach(button=>button.addEventListener("click",()=>{const exam=findById(exams,button.dataset.studyExam);if(exam)renderAcademyExam(exam,"study");}));
  }

  function renderAcademyAdvanced(){
    setActiveSection("academy");
    const projects=dataCache?.academyAdvanced||[],chapters=dataCache?.theoryChapters||[];
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Videregående fordypningsstudier</h3><p>Velg det best begrunnede svaret på hvert fiktive forskningsspørsmål. Sammenlign deretter med vurderingskriteriene og et eksempel på syntese. Dette er ikke formell utdanning eller individuell helsevurdering.</p><p>Ingen personlige svar etterspørres eller lagres. Undervisningsutkastene er ikke uavhengig fagvurdert.</p></section>${chapters.map(ch=>`<section class="psychology-room-section"><h4>${escapeHtml(ch.title)}</h4><div class="academy-grid">${projects.filter(p=>p.chapter===ch.id).map(p=>`<button type="button" class="psychology-room-list-item academy-module" data-advanced-project="${escapeHtml(p.id)}"><strong>${escapeHtml(p.title)}</strong><span>${p.tasks.length} faglige oppgaver · ${p.module_ids.length} tilknyttede moduler</span><span>Åpne fordypningsstudium →</span></button>`).join("")}</div></section>`).join("")}`));
    bindBack();
    document.querySelectorAll("[data-advanced-project]").forEach(button=>button.addEventListener("click",()=>{const p=findById(projects,button.dataset.advancedProject);if(p)renderAcademyProject(p);}));
  }
  function renderAcademyProject(project,returnTo="advanced"){
    setActiveSection("academy");
    const modules=(project.module_ids||[]).map(id=>findById(dataCache?.academyModules||[],id)).filter(Boolean);
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail"><div class="psychology-room-eyebrow">PSYKOAKADEMIET · FORDYPNINGSSTUDIUM</div><h3>${escapeHtml(project.title)}</h3><p>Fiktiv fagoppgave – ikke uavhengig fagvurdert. Velg svaralternativer. Du kan utdype frivillig, men trenger ikke skrive. Svar og utdyping lagres ikke.</p><section><h4>Forskningssituasjon</h4><p>${escapeHtml(project.scenario)}</p></section><section><h4>Flervalgsoppgaver og vurderingskriterier</h4><form id="advanced-choice-form" class="psychology-room-form">${project.tasks.map((t,i)=>`<section data-advanced-task><fieldset class="psychology-room-question"><legend>${i+1}. ${escapeHtml(t.choice_prompt || t.prompt)}</legend><div style="display:grid;gap:.6rem">${(t.options||[]).map((option,k)=>`<label style="display:flex;align-items:center;gap:.65rem"><input type="radio" name="advanced_${i}" value="${k}" required><span>${escapeHtml(option)}</span></label>`).join("")}</div></fieldset><p data-advanced-feedback="${i}" role="status"></p><details data-advanced-criterion><summary>Vis faglig vurderingskriterium</summary><p>${escapeHtml(t.criterion)}</p></details></section>`).join("")}<details><summary>Utdyp med egne ord (valgfritt)</summary><label class="psychology-room-textarea-label">Din faglige utdyping (lagres ikke)<textarea rows="3" maxlength="2400" placeholder="Du trenger ikke skrive noe"></textarea></label></details><button type="submit" class="psychology-room-primary">Sjekk svar</button><p data-advanced-score role="status" aria-live="polite"></p></form></section><section><h4>Faglig syntese</h4><details data-advanced-model><summary>Vis eksempel på sammenhengende analyse</summary><p>${escapeHtml(project.model)}</p></details></section><section><h4>Les videre og kontroller kildene</h4><p>Modulene inneholder registrerte forskningsreferanser. Disse er ikke kontrollert på nytt for fordypningsoppgaven.</p><div class="academy-grid">${modules.map(m=>`<button type="button" class="psychology-room-list-item" data-advanced-module="${escapeHtml(m.id)}">${escapeHtml(m.title)} →</button>`).join("")}</div></section></article>`));
    bindBack();
    const form = document.getElementById("advanced-choice-form");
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
    });
    document.querySelectorAll("[data-advanced-module]").forEach(button=>button.addEventListener("click",()=>{const m=findById(modules,button.dataset.advancedModule);if(m)renderAcademyModule(m,"project:"+project.id+(returnTo==="advanced"?"":"|"+returnTo));}));
  }

  // Local study guide: only authored curriculum content. No generative model, transmission or new storage.
  function renderAcademyTutor(preferredId,preferredMode){
    setActiveSection("academy");
    const modules=dataCache?.academyModules||[],chapters=dataCache?.theoryChapters||[];
    const completed=academyCompleted();
    const order=(dataCache?.academyStudy?.chapters||[]).flatMap(c=>c.module_ids).map(id=>findById(modules,id)).filter(Boolean);
    const recommended=(order.length?order:modules).find(m=>!completed.has(m.id));
    const initial=findById(modules,preferredId)||recommended||modules[0];
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><div class="psychology-room-eyebrow">PSYKOAI · LOKAL LÆRINGSASSISTENT</div><h3>Hva vil du lære i dag?</h3><p>Velg en fagmodul og hvordan du vil arbeide. Assistenten viser ferdigskrevet fagstoff fra PsykoAkademiet, ikke genererte svar eller personlig helsehjelp. Ingen fritekst, svar eller resultater lagres eller sendes til en ekstern tjeneste.</p>${recommended?`<p data-tutor-recommendation>Anbefalt neste modul: ${escapeHtml(recommended.title)}</p>`:"<p>Alle fagmodulene er registrert som fullført. Repeter et tema du ønsker å fordype deg i.</p>"}<label>Fagmodul<select id="tutor-module">${chapters.map(ch=>`<optgroup label="${escapeHtml(ch.title)}">${modules.filter(m=>m.chapter===ch.id).map(m=>`<option value="${escapeHtml(m.id)}" ${m.id===initial?.id?"selected":""}>${escapeHtml(m.title)}</option>`).join("")}</optgroup>`).join("")}</select></label><div class="life-actions" aria-label="Læringsmåte">${[["explain","Forklar"],["compare","Sammenlign"],["practice","Øv på kasus"],["recall","Test deg selv"],["deepen","Fordyp deg"]].map(([id,label])=>`<button type="button" class="psychology-room-back" data-tutor-mode="${id}" aria-pressed="${id==="explain"}">${label}</button>`).join("")}</div></section><section id="tutor-content" class="psychology-room-detail" aria-label="Veiledet fagstoff"></section>`));
    bindBack();
    const select=document.getElementById("tutor-module"),host=document.getElementById("tutor-content");
    let mode=["explain","compare","practice","recall","deepen"].includes(preferredMode)?preferredMode:"explain",qIndex=0;
    document.querySelectorAll("[data-tutor-mode]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.tutorMode===mode)));
    const draw=()=>{
      const m=findById(modules,select.value);
      if(!m){host.textContent="Velg en tilgjengelig fagmodul.";return;}
      const theory=findById(dataCache?.theories||[],m.theory),reading=theory?.teaching_view||theory,c=m.comparison;
      const paired=modules.find(n=>n.theory===c?.target_theory);
      const sources=(theory?.reference_links||[]).filter(r=>r?.title&&r.supports&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))&&(m.lesson?.source_urls||[]).includes(r.url));
      const section=(title,value)=>`<section><h5>${title}</h5><p>${escapeHtml(value)}</p></section>`;
      const projects=(dataCache?.academyAdvanced||[]).filter(p=>p.module_ids.includes(m.id));
      const question=(m.questions||[])[qIndex];
      let body="";
      if(mode==="explain")body=section("Læringsmål",m.goal)+section("Kjerneidé",reading?.idea||"")+section("Hvordan undersøkes dette?",reading?.method||"")+section("Hva kan vi ikke konkludere med?",reading?.limit||"")+(m.lesson?.sections||[]).map(s=>`<details><summary>${escapeHtml(s.title)}</summary>${s.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</details>`).join("");
      else if(mode==="compare"&&c)body=section("Likheter",c.shared)+section("Forskjeller",c.difference)+section("Mulig faglig syntese",c.synthesis)+section("Tenk selv",c.question)+`<details><summary>Vis faglig svarforslag</summary><p>${escapeHtml(c.model_answer)}</p></details>`+(paired?`<button type="button" class="psychology-room-back" data-tutor-paired="${escapeHtml(paired.id)}">Bytt til: ${escapeHtml(paired.title)} →</button>`:"");
      else if(mode==="practice"&&m.practice)body=`<p>${escapeHtml(m.practice.title)}</p><div data-practice-content></div>`;
      else if(mode==="recall"&&question)body=`<p data-tutor-question-count>Spørsmål ${qIndex+1} av ${m.questions.length}</p><fieldset class="psychology-room-question"><legend>${escapeHtml(question.prompt)}</legend>${question.options.map((o,i)=>`<label><input type="radio" name="tutor_answer" value="${i}"> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset><p role="status" data-tutor-feedback></p><button type="button" class="psychology-room-back" data-tutor-next-question disabled>${qIndex+1===m.questions.length?"Start repetisjon på nytt":"Neste spørsmål"}</button>`;
      else if(mode==="deepen")body=`<h5>Videregående studier</h5>${projects.map(p=>`<section><h5>${escapeHtml(p.title)}</h5><p>${escapeHtml(p.scenario)}</p><button type="button" class="psychology-room-back" data-tutor-project="${escapeHtml(p.id)}">Åpne fordypningsstudium →</button></section>`).join("")||"<p>Ingen fordypningsstudier er koblet til denne modulen.</p>"}`;
      else body="<p>Dette fagstoffet er ikke tilgjengelig i den valgte modulen.</p>";
      host.innerHTML=`<h4>${escapeHtml(m.title)}</h4><p>Redaksjonelt undervisningsutkast – ikke uavhengig fagvurdert.</p>${body}<details data-tutor-sources><summary>Vis registrerte kilder og begrensninger</summary><p>Fagstoff fra PsykoAkademiet og Psykoteori. Referansene er ikke kontrollert på nytt.</p><ul>${sources.map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul></details><button type="button" class="psychology-room-back" data-tutor-full-module>Åpne hele undervisningsmodulen →</button>`;
      if(mode==="practice"&&m.practice)bindAcademyPractice(m.practice);
      if(mode==="recall"&&question){
        const next=host.querySelector("[data-tutor-next-question]");
        host.querySelectorAll('input[name="tutor_answer"]').forEach(input=>input.addEventListener("change",()=>{const i=Number(input.value);host.querySelector("[data-tutor-feedback]").textContent=(i===question.correct?"Riktig. ":"Vurder dette videre. ")+question.feedback[i];next.disabled=false;}));
        next.addEventListener("click",()=>{qIndex=(qIndex+1)%m.questions.length;draw();});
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
    setActiveSection("academy");
    const exams=dataCache?.academyExams||[];
    const title=e=>findById(dataCache?.theoryChapters||[],e.chapter)?.title||e.chapter;
    setContent(shell(backButton("academy")+`<section class="psychology-room-section academy-intro"><h3>Kapittelprøver</h3><p>Velg fagområde. Du får faglige forklaringer og forslag til repetisjon etter innsending. Prøvene er frivillige, ikke formell vurdering. Svar og resultat lagres ikke.</p></section><section class="academy-grid">${exams.map(e=>`<button type="button" class="psychology-room-list-item academy-module" data-academy-exam="${escapeHtml(e.id)}"><strong>${escapeHtml(title(e))}</strong><span>${e.questions.length} spørsmål</span><span>Start prøve →</span></button>`).join("")}</section>`));
    bindBack();
    document.querySelectorAll("[data-academy-exam]").forEach(button=>button.addEventListener("click",()=>{const e=findById(exams,button.dataset.academyExam);if(e)renderAcademyExam(e);}));
  }
  function renderAcademyExam(exam,returnTo="academy"){
    setActiveSection("academy");
    const title=findById(dataCache?.theoryChapters||[],exam.chapter)?.title||exam.chapter;
    const questions=exam.questions||[];
    const modules=dataCache?.academyModules||[];
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail"><button type="button" class="psychology-room-back" data-exam-list>Alle kapittelprøver</button><h3>${escapeHtml(title)}</h3><p>Faglig undervisningsutkast – ikke uavhengig fagvurdert. Ingen resultater lagres.</p><form id="academy-exam-form" class="psychology-room-form">${questions.map((q,i)=>`<fieldset class="psychology-room-question" data-exam-question><legend>${i+1}. ${escapeHtml(q.prompt)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="exam_${i}" value="${j}" required> <span>${escapeHtml(o)}</span></label>`).join("")}</fieldset>`).join("")}<button class="psychology-room-primary" type="submit">Lever prøve</button></form><section id="academy-exam-result" aria-live="polite"></section></article>`));
    bindBack();
    document.querySelector("[data-exam-list]")?.addEventListener("click",renderAcademyExams);
    const form=document.getElementById("academy-exam-form");
    form?.addEventListener("submit",event=>{
      event.preventDefault();
      const answers=questions.map((q,i)=>{const input=form.querySelector('input[name="exam_'+i+'"]:checked');return input?Number(input.value):-1;});
      if(answers.some(a=>a<0)||!questions.length)return;
      const score=questions.filter((q,i)=>q.correct===answers[i]).length;
      const result=document.getElementById("academy-exam-result");
      result.innerHTML=`<h4 tabindex="-1" data-exam-score>${score} av ${questions.length} riktige</h4><p>Bruk forklaringene til å repetere. Dette resultatet er ikke en formell karakter eller et mål på psykisk helse.</p>${questions.map((q,i)=>{const m=findById(modules,q.module_id),ok=q.correct===answers[i];return `<section data-exam-review><h5>${i+1}. ${ok?"Riktig":"Repeter temaet"}</h5><p>${escapeHtml(q.feedback[answers[i]])}</p>${ok?"":`<p>Best begrunnede svar: ${escapeHtml(q.options[q.correct])}. ${escapeHtml(q.feedback[q.correct])}</p>`}${m&&!ok?`<button type="button" class="psychology-room-back" data-exam-module="${escapeHtml(m.id)}">Repeter: ${escapeHtml(m.title)} →</button>`:""}</section>`;}).join("")}<button type="button" class="psychology-room-back" data-exam-retry>Ta prøven på nytt</button>`;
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
    setActiveSection("academy");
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
    setActiveSection("academy");
    const theory=findById(dataCache?.theories||[],lab.theory);
    const controls=lab.id==="anchor"?
      '<label>Lav referanseverdi<select id="lab-low"><option value="20">20</option><option value="40">40</option></select></label><label>Høy referanseverdi<select id="lab-high"><option value="80">80</option><option value="100">100</option></select></label><label>Antatt påvirkning i modellen<select id="lab-weight"><option value="0">Ingen</option><option value="0.25" selected>25 %</option><option value="0.5">50 %</option></select></label>':
      lab.id==="recall"?
      '<label>Tidspunkt for kunnskapstest<select id="lab-delay"><option value="immediate">Rett etter øving</option><option value="week">Etter én uke</option></select></label>':
      '<label>Fordeling av forkunnskaper<select id="lab-balance"><option value="unequal">Ulik fordeling</option><option value="equal">Lik fordeling</option></select></label>';
    setContent(shell(backButton("lab")+`<article class="academy-lesson psychology-room-detail lab-lesson"><div class="psychology-room-eyebrow">SIMULERT EKSPERIMENT</div><h3>${lab.title}</h3><p>${lab.question}</p>
      <p class="psychology-room-safety-note">Illustrasjon med oppdiktede tall. Ikke en måling av deg, og ikke empiriske effektstørrelser.</p>
      <section><h4>Endre forsøksoppsettet</h4><div class="lab-controls">${controls}</div></section>
      <section><h4>Resultater i modellen</h4><div id="lab-result" class="lab-results" aria-live="polite"></div></section>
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
    setActiveSection("academy");
    const theory=findById(dataCache?.theories || [],module.theory);
    const reading=theory?.teaching_view || theory;
    const comparison=module.comparison;
    const comparisonTheory=findById(dataCache?.theories || [],comparison?.target_theory);
    const comparisonModule=(dataCache?.academyModules || []).find(m=>m.theory===comparison?.target_theory);
    const related=(dataCache?.theories || []).filter(t=>t.chapter_id===module.chapter);
    const questions=module.questions || [];
    const phenomenon=findById(dataCache?.phenomena || [],module.phenomenon);
    const tool=findById(dataCache?.tools || [],module.tool);
    setContent(shell(backButton(returnTo)+`<article class="academy-lesson psychology-room-detail">
      <div class="psychology-room-eyebrow">PSYKOAKADEMIET · ${module.level==="advanced"?"FORDYPNING":"GRUNNMODUL"}</div><h3>${escapeHtml(module.title)}</h3>
      <p>${escapeHtml(module.goal)}</p>
      ${reading ? [["Kjerneidé",reading.idea],["Hvordan undersøkes dette?",reading.method],["Begrensninger",reading.limit]].map(([title,value])=>`<section><h4>${title}</h4><p>${escapeHtml(value)}</p></section>`).join("") : "<p>Fagstoffet kunne ikke lastes.</p>"}
      ${module.lesson?.sections?.length?`<section class="academy-teaching-text" data-academy-reading><h4>Undervisningstekst</h4><p>Redaksjonelt undervisningsutkast – ikke uavhengig fagvurdert.</p>${module.lesson.sections.map(s=>`<section><h5>${escapeHtml(s.title)}</h5>${s.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}</section>`).join("")}<details><summary>Kildegrunnlag for undervisningsteksten</summary><p>Referanser fra tilknyttet Psykoteori, ikke kontrollert på nytt for denne teksten.</p><ul>${(theory?.reference_links||[]).filter(r=>module.lesson.source_urls.includes(r.url)&&/^https:\/\/[^\s"'<>]+$/.test(String(r.url||""))).map(r=>`<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title)} ↗</a><p>${escapeHtml(r.supports)}</p></li>`).join("")}</ul></details></section>`:""}
      ${comparison&&comparisonTheory&&comparisonModule?`<section data-academy-comparison class="academy-comparison"><h4>Sammenlign teoriene</h4><p><strong>${escapeHtml(theory?.title||module.title)}</strong> ↔ <strong>${escapeHtml(comparisonTheory.title)}</strong></p><p>Faglig undervisningsutkast basert på Psykoteori – ikke uavhengig fagvurdert.</p>${[["Likheter",comparison.shared],["Forskjeller",comparison.difference],["Hvordan perspektivene kan utfylle hverandre",comparison.synthesis]].map(([label,value])=>`<section><h5>${label}</h5><p>${escapeHtml(value)}</p></section>`).join("")}<section><h5>Tenk selv</h5><p>${escapeHtml(comparison.question)}</p><details data-comparison-answer><summary>Vis forslag til faglig svar</summary><p>${escapeHtml(comparison.model_answer)}</p></details></section><p>Kildegrunnlag: de to tilknyttede undervisningsmodulene og deres registrerte referanser, ikke kontrollert på nytt.</p><button type="button" class="psychology-room-back" data-comparison-module="${escapeHtml(comparisonModule.id)}">Les undervisningsmodulen: ${escapeHtml(comparisonModule.title)} →</button></section>`:""}
      <section><h4>Fiktivt undervisningseksempel</h4><p>${escapeHtml(module.case)}</p></section>
      ${module.practice?`<section class="academy-practice" data-academy-practice><h4>Praktisk kasusverksted</h4><p>Fiktiv fagøvelse med to beslutninger. Valgene påvirker ikke quizresultatet eller lagret progresjon. Ikke uavhengig fagvurdert.</p><details data-practice-workshop><summary>${escapeHtml(module.practice.title)} – start kasus</summary><div data-practice-content></div></details></section>`:""}
      <form id="academy-quiz" class="psychology-room-form"><h4>Kunnskapskontroll</h4>
      ${questions.map((q,i)=>`<fieldset class="psychology-room-question academy-question"><legend>${escapeHtml(q.prompt)}</legend>${q.options.map((o,j)=>`<label><input type="radio" name="academy_${i}" value="${j}" required> <span>${escapeHtml(o)}</span></label>`).join("")}<p data-academy-feedback="${i}" role="status"></p></fieldset>`).join("")}
      <button class="psychology-room-primary" type="submit" ${!reading||!questions.length?"disabled":""}>Kontroller svar</button><p id="academy-result" role="status"></p></form>
      <section><h4>Les videre i fagkapittelet</h4><div class="psychology-room-list">${related.map(t=>`<button type="button" class="psychology-room-list-item" data-academy-theory="${escapeHtml(t.id)}">${escapeHtml(t.title)} →</button>`).join("")}</div></section>
      ${phenomenon||tool?`<section><h4>Fra teori til anvendelse</h4><p>Frivillige fordypninger, ikke en del av kunnskapskontrollen.</p>${phenomenon?'<button type="button" class="psychology-room-back" data-academy-phenomenon="1">'+escapeHtml(phenomenon.title)+' →</button>':""} ${tool?'<button type="button" class="psychology-room-back" data-academy-tool="1">'+escapeHtml(tool.title)+' →</button>':""}</section>`:""}
      </article>`));
    bindBack();
    document.querySelectorAll("[data-academy-theory]").forEach(button=>button.addEventListener("click",()=>{
      const item=findById(related,button.dataset.academyTheory);if(item)renderTheoryDetail(item);
    }));
    document.querySelector("[data-comparison-module]")?.addEventListener("click",()=>{if(comparisonModule)renderAcademyModule(comparisonModule,returnTo);});
    document.querySelector("[data-academy-phenomenon]")?.addEventListener("click",()=>{if(phenomenon)renderPhenomenonDetail(phenomenon);});
    document.querySelector("[data-academy-tool]")?.addEventListener("click",()=>{if(tool)renderToolDetail(tool);});
    if(module.practice)bindAcademyPractice(module.practice);
    const form=document.getElementById("academy-quiz");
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
        result.textContent=completeAcademyModule(module)?"Modulen er fullført. Du kan gå videre til neste fagmodul.":"Alle svar er riktige, men fremdriften kunne ikke lagres.";
      }else result.textContent=correct+" av "+questions.length+" riktige. Les forklaringene og prøv på nytt.";
    });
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
  function renderKnowledge() {
    setActiveSection("theories");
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
        if(e.kind==="theory")renderTheoryDetail(e.source);
        else if(e.kind==="phenomenon")renderPhenomenonDetail(e.source);
        else if(e.kind==="academy")renderAcademyModule(e.source);
        else renderToolDetail(e.source);
      }));
    }
    query.addEventListener("input",update);kind.addEventListener("change",update);
    document.querySelectorAll("[data-knowledge-topic]").forEach(b=>b.addEventListener("click",()=>{query.value=b.dataset.knowledgeTopic;kind.value="";update();}));
    update();
  }

  function renderResearchLibrary() {
    setActiveSection("theories");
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

  function renderTheoryList() {
    setActiveSection("theories");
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
      (sections || catalogFailure("theories", "Ingen teorier funnet.")) + 
      (dataCache?.theorySafetyNote ? '<p class="psychology-room-safety-note">' + escapeHtml(dataCache.theorySafetyNote) + '</p>' : '')));
    bindBack();
    document.querySelector("[data-open-library]")?.addEventListener("click", renderResearchLibrary);
    document.querySelectorAll("[data-theory-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(theories, button.dataset.theoryId);
        if (theory) renderTheoryDetail(theory);
      });
    });
  }

  function renderTheoryDetail(theory) {
    setActiveSection("theories");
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
    setContent(shell(backButton("theories") + '<article class="psychology-room-detail psychology-room-theory-detail">' +
      '<div class="psychology-room-kicker">Psykoteori · ' + escapeHtml(chapter?.title || "Psykologi") + '</div>' +
      '<h3>' + escapeHtml(theory.title) + '</h3><p class="psychology-room-muted">' +
      escapeHtml(theory.founders || "") + ' · ' + escapeHtml(reading.period || theory.period || "") + '</p>' +
      information + comparisonHtml + phenomenaHtml + sourcesHtml +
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
      if (comparison) renderTheoryDetail(comparison);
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
    setActiveSection("home");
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
    setActiveSection("home");
    const theory=findById(dataCache?.theories||[],r.theory);
    const reading=theory?.teaching_view||theory;
    setContent(shell(backButton("relationships")+`<article class="academy-lesson psychology-room-detail relationship-lesson"><div class="psychology-room-eyebrow">RELASJONSROMMET · FIKTIV SITUASJON</div><h3>${escapeHtml(r.title)}</h3><p>${escapeHtml(r.scene)}</p>
      <section><h4>${escapeHtml(r.question)}</h4><div class="relationship-options">${r.options.map(([choice],i)=>`<button type="button" aria-pressed="false" class="psychology-room-list-item" data-relationship-choice="${i}">${escapeHtml(choice)}</button>`).join("")}</div><p id="relationship-feedback" role="status">Velg en tilnærming for å utforske hva den kan innebære.</p></section>
      <section><h4>Refleksjon</h4><p>${escapeHtml(r.reflection)}</p></section>
      ${reading?`<section><h4>Faglig perspektiv: ${escapeHtml(theory.title)}</h4><p>${escapeHtml(reading.idea)}</p><h4>Begrensninger</h4><p>${escapeHtml(reading.limit)}</p><button type="button" class="psychology-room-back" data-relationship-theory>Les teorien og kildene →</button></section>`:""}
      <section><p>Du kan utforske alle alternativene. Valgene blir ikke lagret eller brukt til å analysere deg.</p><button type="button" class="psychology-room-primary" data-relationship-workbench>Reflekter frivillig i Tankeverkstedet →</button></section></article>`));
    bindBack();
    const buttons=document.querySelectorAll("[data-relationship-choice]");
    buttons.forEach(button=>button.addEventListener("click",()=>{
      const option=r.options[Number(button.dataset.relationshipChoice)];if(!option)return;
      buttons.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
      const feedback=document.getElementById("relationship-feedback");if(feedback)feedback.textContent=option[1];
    }));
    document.querySelector("[data-relationship-theory]")?.addEventListener("click",()=>{if(theory)renderTheoryDetail(theory);});
    document.querySelector("[data-relationship-workbench]")?.addEventListener("click",renderWorkbench);
  }

  // The start page is a directory of actual destinations, not a collection
  // of disconnected promotional panels. Keep the six established footer tabs.
  function renderHome() {
    setActiveSection("home");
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
    const renderTile=item=>`<button type="button" class="psyko-workspace-tile" data-workspace-id="${item.id}" ${special[item.id]||'data-psych-action="'+item.id+'"'}><span class="psyko-workspace-icon" aria-hidden="true">${navigationIcon(item.icon)}</span><span class="psyko-workspace-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.text)}</span>${item.meta?`<small>${escapeHtml(item.meta)}</small>`:""}</span><span aria-hidden="true" class="psyko-workspace-arrow">→</span></button>`;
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
          ${activities.map((entry,i)=>`<button type="button" data-activity-select="${i}" data-activity-id="${entry.id}" aria-pressed="${i===selected}">${navigationIcon(entry.icon)}<span>${escapeHtml(entry.title)}</span></button>`).join("")}
        </div>
        <div class="psyko-activity-stage" data-activity-stage="${item.id}" style="--activity-index:${selected}">
          <div class="psyko-activity-art" aria-hidden="true">${navigationIcon(item.icon)}<i></i><i></i><i></i></div>
          <div class="psyko-activity-copy"><p class="psyko-activity-index">AKTIVITET ${selected+1} / ${activities.length}</p><h3 tabindex="-1" data-activity-heading>${escapeHtml(item.title)}</h3><p>${escapeHtml(activityDescriptions[selected])}</p><button type="button" class="psyko-activity-start" data-workspace-id="${item.id}" ${special[item.id]||'data-psych-action="'+item.id+'"'}>Åpne ${escapeHtml(item.title)} <span aria-hidden="true">→</span></button></div>
        </div>
        <div class="psyko-activity-controls"><button type="button" data-activity-select="${selected-1}" ${selected===0?"disabled":""} aria-label="Forrige aktivitet">← Forrige</button><span aria-live="polite">${selected+1} av ${activities.length}</span><button type="button" data-activity-select="${selected+1}" ${selected===activities.length-1?"disabled":""} aria-label="Neste aktivitet">Neste →</button></div>
      </section>`;
    };
    const names=["Forstå","Utforsk","Mitt Psyko"];
    const safety='<p class="psyko-disclaimer">Faglig informasjon og frivillig refleksjon – ikke diagnostikk eller behandling. Private notater og mål lagres lokalt, ukryptert i nettleseren. Bruk kryptert sikkerhetskopi ved behov.</p>';
    const firstError = Object.keys(dataCache?.errors || {})[0];
    setContent(shell((firstError && room<0 ? catalogFailure(firstError, "", "home") : "") + (room<0?`<div class="psyko-home-v2"><section class="psyko-stage"><div class="psyko-art" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="psyko-stage-copy"><p>PSYKO / DITT UNIVERS</p><h2>Forstå<br>mennesket.</h2><p>Utforsk psykologi, tanker og sammenhenger.</p><button type="button" data-psyko-room="0">Oppdag kunnskapsuniverset →</button></div></section><section class="psyko-portals" aria-label="Rom i Psyko">${names.map((name,i)=>`<button type="button" data-psyko-room="${i}"><span aria-hidden="true">${navigationIcon(["knowledge","relationships","map"][i])}</span><strong>${name}</strong><small>${["Fenomener, teori og forskning","Øvelser og perspektiver","Dine tanker og forbindelser"][i]}</small></button>`).join("")}<button type="button" data-workspace-id="academy"><span aria-hidden="true">${navigationIcon("academy")}</span><strong>PsykoAkademiet</strong><small>${dataCache?.errors?.academy?"Ikke lastet":academyCompleted().size+" av "+(dataCache?.academyModules||[]).length+" fullført"}</small></button></section><div class="psyko-quick"><button type="button" data-workspace-id="workbench">Tankeverkstedet →</button><button type="button" data-workspace-id="tests">Frivillig innsjekk →</button></div>${safety}</div>`:`<div class="psyko-room-v2" data-theme="${room}"><button type="button" data-psyko-room="-1" class="psyko-room-back" aria-label="Tilbake til Psyko">←</button><h2>${names[room]}</h2><p>${groups[room].subtitle}</p>${room===0?`<div class="psyko-knowledge-map"><div class="psyko-knowledge-center" aria-hidden="true"><span>Ψ</span><small>PSYKOLOGI</small></div>${groups[room].items.map(renderTile).join("")}</div>`:room===1?renderActivity():`<div class="psyko-room-directory">${groups[room].items.map(renderTile).join("")}</div>`}${safety}</div>`)));
    document.querySelectorAll("[data-psyko-room]").forEach(button=>button.addEventListener("click",()=>renderHome(Number(button.dataset.psykoRoom))));
    document.querySelectorAll("[data-activity-select]").forEach(button=>button.addEventListener("click",()=>renderHome(1,Number(button.dataset.activitySelect),true)));
    if (room===1 && focusActivity) document.querySelector("[data-activity-heading]")?.focus({preventScroll:true});
    const actions={workbench:renderWorkbench,tests:renderTestList,phenomena:()=>renderPhenomenaList(),theories:renderTheoryList,academy:renderAcademy,library:renderResearchLibrary,knowledge:renderKnowledge,lab:renderLaboratory,relationships:renderRelationships,tools:renderToolsList,exercises:renderExerciseList,paths:renderPathsList,journal:renderJournal,profile:renderProfile,"inner-map":renderInnerMap,life:()=>renderLifeHistory(),development:()=>renderDevelopment()};
    document.querySelectorAll("[data-workspace-id]").forEach(button=>{
      const action=actions[button.dataset.workspaceId];if(action)button.addEventListener("click",()=>action());
    });
  }

  function renderTestList() {
    setActiveSection("home");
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
      setActiveSection("home");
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
    setActiveSection("home");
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

  function renderScreeningResult(test, result) {
    setActiveSection("home");
    if (Number(result.test_revision) >= 2) {
      const phenomenon = findById(dataCache?.phenomena || [], test.learning_links?.phenomenon_id);
      const theory = findById(dataCache?.theories || [], test.learning_links?.theory_id);
      setContent(shell(`${backButton()}<section class="psychology-room-result"><h3>${escapeHtml(test.title)}</h3><p>${escapeHtml(result.result_text)}</p>${renderReflectionAnswers(result)}<section class="psychology-room-section"><h4>Spørsmål til videre refleksjon</h4>${result.reflection_prompts.map(prompt => `<p>${escapeHtml(prompt)}</p>`).join("")}</section><section class="psychology-room-section"><h4>Utforsk temaet videre</h4><p>Disse fagressursene hører til temaet, uavhengig av svarene dine. Du velger selv hva som er relevant.</p>${phenomenon ? `<button type="button" class="psychology-room-list-item" data-journey-phenomenon>Fenomen: ${escapeHtml(phenomenon.title)} →</button>` : ""}${theory ? `<button type="button" class="psychology-room-list-item" data-journey-theory>Teori: ${escapeHtml(theory.title)} →</button>` : ""}<button type="button" class="psychology-room-primary" data-journey-workbench>Åpne Tankeverksted →</button></section><p class="psychology-room-guidance">Dette er ikke en klinisk validert test. Ved vedvarende plager som påvirker hverdagen kan det være nyttig å kontakte helsepersonell.</p></section>`));
      bindBack();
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
    setActiveSection("practice");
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
    setActiveSection("practice");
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
    setActiveSection("phenomena");
    const phenomena = dataCache?.phenomena || [];
    const workbenchNotice = fromWorkbench ? '<div class="psychology-room-workbench-next"><span>TRINN 02 / FORSTÅ</span><strong>Velg selv et fenomen å undersøke</strong><p>Dette er begreper fra psykologien, ikke en automatisk tolkning av refleksjonen din.</p></div>' : "";
    setContent(shell(`${backButton(fromWorkbench ? "workbench" : "home")}${workbenchNotice}<section class="psychology-room-section"><h3>Fenomenleksikon</h3><p class="psychology-room-muted">Psykologiske fenomener og kognitive mønstre som kan hjelpe deg å forstå egne reaksjoner.</p></section><section class="psychology-room-list">${phenomena.map((item) => `<button class="psychology-room-list-item psychology-room-card" type="button" data-phenomenon-id="${escapeHtml(item.id)}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.short || "")}</span>${renderTags(item.appears_when)}</button>`).join("") || catalogFailure("phenomena", "Ingen fenomener funnet.", fromWorkbench ? "phenomena-workbench" : "phenomena")}</section>`));
    bindBack();
    document.querySelectorAll("[data-phenomenon-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = findById(phenomena, button.dataset.phenomenonId);
        if (item) renderPhenomenonDetail(item, fromWorkbench ? { type: "workbench" } : null);
      });
    });
  }

  function renderPhenomenonDetail(item, context = null) {
    setActiveSection("phenomena");
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    const back = path ? pathBackButton(path.id) : context?.type === "theory" ? backButton("theory:" + context.theoryId) : backButton("phenomena");
    setContent(shell(`${back}<article class="psychology-room-detail psychology-room-phenomenon-detail">
      <div class="psychology-room-kicker">${escapeHtml(item.category || "fenomen")}</div>
      <h3>${escapeHtml(item.title)}</h3>
      ${context?.type === "workbench" ? '<p class="psychology-room-privacy">Du har valgt dette fenomenet selv etter å ha skrevet en refleksjon. Ingen automatisk analyse er gjort.</p>' : ""}
      <p class="psychology-room-lead">${escapeHtml(item.short || "")}</p>
      <p>${escapeHtml(item.description || "")}</p>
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
    setActiveSection("practice");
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
    setActiveSection("practice");
    const reward = tool.reward || {};
    const points = Number(reward.insight_points || 0);
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    const back = path ? pathBackButton(path.id) : context?.type === "phenomenon" ? backButton("phenomenon:" + context.phenomenonId) : backButton("tools");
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
    setActiveSection("practice");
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
    setActiveSection("practice");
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
    setActiveSection("home");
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
    setActiveSection("practice");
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
    setActiveSection("profile");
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
    setActiveSection("profile");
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
    setActiveSection("profile");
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
      '<button type="button" class="psychology-room-primary" data-psych-overview-map="1">Åpne Mitt indre kart →</button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-new="1">Ny refleksjon</button>' +
      '<button type="button" class="psychology-room-primary" data-open-theme-journeys="1">Mine temaløp →</button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-followups="1">Ta opp igjen en tråd →</button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-archive="1">Refleksjonsarkiv →</button>' +
      '<button type="button" class="psychology-room-back" data-open-life-history="1">Min livshistorie →</button>' +
      '<button type="button" class="psychology-room-back" data-open-development="1">Min utvikling →</button>' +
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
    setContent(shell(`${backButton()}${overviewHtml}${workbenchHtml}${backupHtml}<section class="psychology-room-profile-card"><div><span>Innsiktspoeng</span><strong>${profile.insight_points}</strong></div><div><span>Økter</span><strong>${profile.completed_sessions}</strong></div><div><span>Lagrede situasjoner</span><strong>${getWorkbenchEntries().length}</strong></div></section><section class="psychology-room-section"><h3>Tidligere poengprofil (versjon 1)</h3><p class="psychology-room-muted">Historiske poeng fra eldre tester. Ikke direkte sammenlignbare med de nye refleksjonstestene.</p>${Object.keys(profile.screening || {}).length ? Object.entries(profile.screening).map(([dimension, score]) => `<div class="psychology-room-score"><span>${escapeHtml(dimension)}</span><strong>${escapeHtml(score)}</strong></div>`).join("") : `<p class="psychology-room-muted">Ingen screeningdata lagret ennå.</p>`}</section><section class="psychology-room-section"><h3>7-dagersløp</h3>${pathEntries.length ? pathEntries.map((item) => { const path = findById(dataCache?.paths || [], item.path_id); const total = path?.days?.length || path?.duration_days || 7; const completed = Array.isArray(item.completed_days) ? item.completed_days.map(Number).filter(Boolean) : []; const done = completed.length; const currentDay = Number(item.current_day || 1); const today = (path?.days || []).find((day) => Number(day.day || 0) === currentDay); const latestReflection = getLatestPathReflection(item.path_id, completed); return `<article class="psychology-room-insight"><strong>${escapeHtml(path?.title || item.path_id)} — ${item.completed_at ? "Fullført" : `Pågår: ${done}/${total} dager`}</strong>${!item.completed_at ? `<p>Dagens steg: dag ${escapeHtml(currentDay)}${today?.title ? ` – ${escapeHtml(today.title)}` : ""}</p>` : `<p>Fullført: ${escapeHtml(done)}/${escapeHtml(total)} dager</p>`}<p>Fullførte dager: ${escapeHtml(done)}/${escapeHtml(total)}</p>${latestReflection ? `<p>Siste refleksjon: ${escapeHtml(latestReflection)}</p>` : ""}</article>`; }).join("") : `<p class="psychology-room-muted">Ingen løp startet ennå.</p>`}</section><section class="psychology-room-section"><h3>Siste refleksjoner / screeningresultater</h3>${Array.isArray(insights) && insights.length ? insights.slice(-7).reverse().map(item => `<article class="psychology-room-insight"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.reflection || item.result_text || "")}</p></article>`).join("") : `<p class="psychology-room-muted">Ingen refleksjoner lagret ennå.</p>`}</section><section class="psychology-room-section"><h3>Siste refleksjonstester</h3>${screenings.length ? screenings.slice(-3).reverse().map(item => `<article class="psychology-room-insight"><strong>${escapeHtml(item.title)} · versjon ${Number(item.test_revision) >= 2 ? "2" : "1"}</strong><p>${escapeHtml(item.created_at?.slice(0,10) || "")}</p><p>${escapeHtml(item.result_text || "")}</p>${Number(item.test_revision) >= 2 ? `<details><summary>Se egne svar</summary>${renderReflectionAnswers(item)}</details>` : `<p class="psychology-room-muted">Historisk resultat</p>`}</article>`).join("") : `<p class="psychology-room-muted">Ingen refleksjonstester lagret ennå.</p>`}</section>`));
    bindBack();
    bindPrivateBackup();
    document.querySelector("[data-psych-overview-map]")?.addEventListener("click", renderInnerMap);
    document.querySelector("[data-psych-overview-new]")?.addEventListener("click", renderWorkbench);
    document.querySelector("[data-psych-overview-archive]")?.addEventListener("click",renderReflectionArchive);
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
