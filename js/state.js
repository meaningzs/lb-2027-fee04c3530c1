/**
 * Life Board OS — Centralized Application State Management
 * Replaces ad-hoc global variables from monolithic index.html while keeping
 * full compatibility with existing storage keys and screen state persistence.
 */

import {
  ALL_SHEETS,
  DEFAULT_THEMES,
  LS_CACHE,
  LS_CFG,
  LS_MODULES,
  LS_MOODS,
  LS_PREFS,
  LS_QUAD,
  LS_QUEUE,
  LS_QUICK,
  LS_UI_STATE,
  MODULE_DEFINITIONS,
  createEmptyCache,
} from "./config.js";
import {
  loadJson,
  normalizeCache,
  normalizeModuleFlags,
  normalizeMoods,
  normalizePendingQueue,
  normalizePrefs,
  normalizeQuadState,
  normalizeQuickDefault,
  removeKey,
  runStorageMigrations,
  saveJson,
} from "./storage.js";
import { bindPrefsProvider, getDateParts, localDateStr, planYearFor } from "./utils.js";

function createInitialState(storage) {
  const migrationReport = runStorageMigrations(storage);

  const prefs = normalizePrefs(loadJson(LS_PREFS, null, storage));
  const moduleFlags = normalizeModuleFlags(loadJson(LS_MODULES, null, storage));
  const uiState = loadJson(LS_UI_STATE, {}, storage) || {};

  const cfgRaw = loadJson(LS_CFG, { apiUrl: "", token: "", lastSync: "" }, storage);
  const cfg = {
    apiUrl: String(cfgRaw.apiUrl || "").trim(),
    token: String(cfgRaw.token || "").trim(),
    lastSync: String(cfgRaw.lastSync || ""),
  };

  const cache = normalizeCache(loadJson(LS_CACHE, createEmptyCache(), storage));
  const pendingQueue = normalizePendingQueue(loadJson(LS_QUEUE, [], storage));
  const selectedMoods = normalizeMoods(loadJson(LS_MOODS, ["😊 뿌듯·행복"], storage));
  const quickDefault = normalizeQuickDefault(loadJson(LS_QUICK, { mood: "😌 잔잔·평온", sat: 3 }, storage));
  const quadState = normalizeQuadState(loadJson(LS_QUAD, { point: null, autoWords: [] }, storage));

  const today = localDateStr(new Date(), prefs.timezone);
  const nowParts = getDateParts(new Date(), prefs.timezone);
  const planYear = planYearFor(today);

  const savedTab = typeof uiState.currentTab === "string" && moduleFlags[uiState.currentTab] ? uiState.currentTab : "today";

  const state = {
    migrationReport,
    prefs,
    moduleFlags,
    cfg,
    cache,
    pendingQueue,

    // Navigation & mobile/PC screen state
    currentTab: savedTab,
    meSubTab: uiState.meSubTab || "Integrated",
    mandalartSubTab: uiState.mandalartSubTab || "heatmap",
    manageSubTab: uiState.manageSubTab || "Projects",
    showRecentLog: Boolean(uiState.showRecentLog),
    heatZoom: Number.isInteger(uiState.heatZoom) ? uiState.heatZoom : -1,
    scrollByTab: uiState.scrollByTab && typeof uiState.scrollByTab === "object" ? { ...uiState.scrollByTab } : {},

    // Mood & Capture input state
    selectedMoods,
    quickDefault,
    quadState,
    selectedSat: 4,
    selectedTheme: "",
    selectedGoalId: "",
    captureText: "",
    lastCaptureResult: null,
    isBusy: false,
    selectedDurationMin: 0,
    customDurationMin: "",
    captureDayOffset: 0,
    captureTime: "",
    gratitude: { date: "", l1: "", l2: "", dirty: false },

    // Module-specific states
    habitState: { habits: [], history: [], loaded: false, loading: false, error: "", busyId: "" },
    plannerState: { data: null, loaded: false, error: "", loading: false },
    goalFilter: { theme: "ALL", search: "" },

    planYear,
    refYear: nowParts.year,
    visionYear: planYear,
    visionViewVer: null,
    yearbookYear: planYear,
    mandalartInfo: { currentYear: planYear, years: [], loaded: false },
    archiveThemes: {},
    archiveThemesLoading: {},
    photoDataCache: {},
    pendingPhoto: {},

    // Me-tracking runtime state
    meSheetState: "",
    meDetail: "",
    meWeek: 1,

    // Office runtime state
    officeTimer: { left: 1500, id: null },

    // Sync & PWA runtime state
    deferredInstallPrompt: null,
    lastBgSync: 0,
    syncState: { syncing: false, lastError: "", failedSheets: [] },
    confettiDone: false,
  };

  return state;
}

export function createStore(customStorage) {
  let state = createInitialState(customStorage);
  const listeners = new Set();

  bindPrefsProvider(() => state.prefs);

  function notify(changedKeys = []) {
    for (const listener of listeners) {
      try {
        listener(state, changedKeys);
      } catch (err) {
        if (typeof console !== "undefined" && console.error) {
          console.error("[LifeBoard State Listener Error]", err);
        }
      }
    }
  }

  function getState() {
    return state;
  }

  function setState(patch) {
    if (!patch || typeof patch !== "object") return state;
    const keys = Object.keys(patch);
    Object.assign(state, patch);
    notify(keys);
    return state;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function saveCfg() {
    saveJson(LS_CFG, state.cfg, customStorage);
  }

  function saveCache() {
    saveJson(LS_CACHE, state.cache, customStorage);
  }

  function saveQueue() {
    saveJson(LS_QUEUE, state.pendingQueue, customStorage);
  }

  function saveMoodState() {
    saveJson(LS_MOODS, state.selectedMoods, customStorage);
    saveJson(LS_QUAD, state.quadState, customStorage);
  }

  function saveQuickDefault() {
    saveJson(LS_QUICK, state.quickDefault, customStorage);
  }

  function savePrefs(nextPrefs) {
    state.prefs = normalizePrefs({ ...state.prefs, ...nextPrefs });
    saveJson(LS_PREFS, state.prefs, customStorage);
    notify(["prefs"]);
    return state.prefs;
  }

  function setModuleEnabled(moduleId, enabled) {
    const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
    if (!def) return state.moduleFlags;
    if (def.locked && !enabled) return state.moduleFlags;
    state.moduleFlags = normalizeModuleFlags({ ...state.moduleFlags, [moduleId]: Boolean(enabled) });
    saveJson(LS_MODULES, state.moduleFlags, customStorage);
    if (!state.moduleFlags[state.currentTab]) {
      state.currentTab = "today";
    }
    persistUiState();
    notify(["moduleFlags", "currentTab"]);
    return state.moduleFlags;
  }

  function persistUiState() {
    saveJson(
      LS_UI_STATE,
      {
        currentTab: state.currentTab,
        meSubTab: state.meSubTab,
        mandalartSubTab: state.mandalartSubTab,
        manageSubTab: state.manageSubTab,
        showRecentLog: state.showRecentLog,
        heatZoom: state.heatZoom,
        scrollByTab: state.scrollByTab,
      },
      customStorage
    );
  }

  function resetLocalData() {
    removeKey(LS_CFG, customStorage);
    removeKey(LS_CACHE, customStorage);
    removeKey(LS_QUEUE, customStorage);
    state.cfg = { apiUrl: "", token: "", lastSync: "" };
    state.cache = createEmptyCache();
    state.pendingQueue = [];
    state.habitState = { habits: [], history: [], loaded: false, loading: false, error: "", busyId: "" };
    state.plannerState = { data: null, loaded: false, error: "", loading: false };
    state.syncState = { syncing: false, lastError: "", failedSheets: [] };
    notify(["cfg", "cache", "pendingQueue", "habitState", "plannerState"]);
  }

  // Domain selectors
  function isConfigured() {
    return Boolean(state.cfg.apiUrl && state.cfg.token);
  }

  function isModuleEnabled(moduleId) {
    const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
    if (!def) return false;
    if (def.locked) return true;
    return state.moduleFlags[moduleId] !== false;
  }

  function getEnabledModules() {
    return MODULE_DEFINITIONS.filter((m) => isModuleEnabled(m.id));
  }

  function getThemeNames() {
    const set = [];
    (state.cache.Goals || []).forEach((g) => {
      const t = String(g.Theme || "").trim();
      if (t && !set.includes(t)) set.push(t);
    });
    return set.length ? set : [...DEFAULT_THEMES];
  }

  function getEmotionForActivity(act) {
    if (!act) return null;
    const emotions = state.cache.Emotions || [];
    if (act.EmoID) {
      const e = emotions.find((x) => String(x.EmoID) === String(act.EmoID));
      if (e) return e;
    }
    return emotions.find((x) => act.ActID && String(x.ActID) === String(act.ActID)) || null;
  }

  function getGoalLabel(goalId) {
    const g = (state.cache.Goals || []).find((x) => String(x.GoalID) === String(goalId));
    return g ? `[${g.Theme}] ${g.InitialGoal_2027}` : "";
  }

  function dynamicYears(extra = []) {
    const nowYear = Number(getDateParts(new Date(), state.prefs.timezone).year);
    const set = new Set();
    for (let i = nowYear - 3; i <= nowYear + 5; i++) set.add(String(i));
    (state.mandalartInfo.years || []).forEach((v) => {
      if (/^\d{4}$/.test(String(v))) set.add(String(v));
    });
    ["Reflection", "VisionBoard", "VisionPhotos", "Yearbook"].forEach((n) => {
      (state.cache[n] || []).forEach((r) => {
        const v = String((r && r.Year) || "");
        if (/^\d{4}$/.test(v)) set.add(v);
      });
    });
    (extra || []).forEach((v) => {
      if (/^\d{4}$/.test(String(v))) set.add(String(v));
    });
    return [...set].sort();
  }

  state.mandalartInfo.years = dynamicYears([state.planYear]);

  return {
    getState,
    setState,
    subscribe,
    saveCfg,
    saveCache,
    saveQueue,
    saveMoodState,
    saveQuickDefault,
    savePrefs,
    setModuleEnabled,
    persistUiState,
    resetLocalData,
    isConfigured,
    isModuleEnabled,
    getEnabledModules,
    getThemeNames,
    getEmotionForActivity,
    getGoalLabel,
    dynamicYears,
  };
}

export const store = createStore();
