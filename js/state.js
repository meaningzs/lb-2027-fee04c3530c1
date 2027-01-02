/**
 * Life Board OS — Centralized Application State Management (STEP 04)
 * Preserves full compatibility with existing storage keys while adding
 * STEP 04 personalization (card order/hide, favorites, recent inputs,
 * font size, privacy mode, reduced motion, right panel state).
 */

import {
  DEFAULT_THEMES,
  LS_CACHE,
  LS_CFG,
  LS_CONFLICTS,
  LS_MODULES,
  LS_MOODS,
  LS_PREFS,
  LS_QUAD,
  LS_QUEUE,
  LS_QUICK,
  LS_RECENT_INPUTS,
  LS_SYNC_META,
  LS_UI_STATE,
  LS_UNIFIED_CACHE,
  LS_UNIFIED_QUEUE,
  MODULE_DEFINITIONS,
  TODAY_CONTEXT_MODES,
  TODAY_DEFAULT_CARD_ORDER,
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

function normalizeRecentInputs(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === "object" && String(item.text || "").trim())
    .slice(0, 8)
    .map((item) => ({
      text: String(item.text).trim().slice(0, 120),
      theme: String(item.theme || "").trim(),
      at: String(item.at || ""),
    }));
}

function normalizeCardOrder(order) {
  const valid = new Set(TODAY_DEFAULT_CARD_ORDER);
  const cleaned = Array.isArray(order) ? order.filter((id) => valid.has(id)) : [];
  for (const id of TODAY_DEFAULT_CARD_ORDER) {
    if (!cleaned.includes(id)) cleaned.push(id);
  }
  return cleaned;
}

function getModeDefinition(modeId) {
  return TODAY_CONTEXT_MODES.find((m) => m.id === modeId) || TODAY_CONTEXT_MODES[0];
}

function normalizeModeProfiles(rawProfiles) {
  const out = {};
  const src = rawProfiles && typeof rawProfiles === "object" ? rawProfiles : {};
  for (const def of TODAY_CONTEXT_MODES) {
    const saved = src[def.id];
    if (saved && typeof saved === "object") {
      out[def.id] = {
        cardOrder: normalizeCardOrder(saved.cardOrder || def.cardOrder),
        hiddenCards: Array.isArray(saved.hiddenCards)
          ? [...new Set(saved.hiddenCards.filter((id) => TODAY_DEFAULT_CARD_ORDER.includes(id)))]
          : [...def.hiddenCards],
        favorites: Array.isArray(saved.favorites) ? [...new Set(saved.favorites)] : [...def.favorites],
      };
    }
  }
  return out;
}

function createInitialState(storage) {
  const migrationReport = runStorageMigrations(storage);

  const prefs = normalizePrefs(loadJson(LS_PREFS, null, storage));
  prefs.activeMode = TODAY_CONTEXT_MODES.some((m) => m.id === prefs.activeMode) ? prefs.activeMode : "default";
  prefs.modeProfiles = normalizeModeProfiles(prefs.modeProfiles);
  prefs.todayCardOrder = normalizeCardOrder(prefs.todayCardOrder);
  prefs.hiddenTodayCards = Array.isArray(prefs.hiddenTodayCards)
    ? [...new Set(prefs.hiddenTodayCards.filter((id) => TODAY_DEFAULT_CARD_ORDER.includes(id)))]
    : [];
  prefs.favorites = Array.isArray(prefs.favorites) ? prefs.favorites : ["today", "mandalart", "me"];
  prefs.pinnedTop3Ids = Array.isArray(prefs.pinnedTop3Ids)
    ? [...new Set(prefs.pinnedTop3Ids.map(String).filter(Boolean))].slice(0, 3)
    : [];
  prefs.userName = String(prefs.userName || "도또").trim() || "도또";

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
  const syncMetaRaw = loadJson(LS_SYNC_META, {}, storage) || {};
  const unifiedCacheRaw = loadJson(LS_UNIFIED_CACHE, {}, storage);
  const unifiedQueueRaw = loadJson(LS_UNIFIED_QUEUE, [], storage);
  const conflictsRaw = loadJson(LS_CONFLICTS, [], storage);
  const recentInputs = normalizeRecentInputs(loadJson(LS_RECENT_INPUTS, [], storage));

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
    unifiedCache: unifiedCacheRaw && typeof unifiedCacheRaw === "object" && !Array.isArray(unifiedCacheRaw) ? unifiedCacheRaw : {},
    unifiedPendingOps: Array.isArray(unifiedQueueRaw) ? unifiedQueueRaw : [],
    conflicts: Array.isArray(conflictsRaw) ? conflictsRaw : [],
    sourceSyncMap: syncMetaRaw.sourceSyncMap && typeof syncMetaRaw.sourceSyncMap === "object" ? syncMetaRaw.sourceSyncMap : {},
    recentInputs,

    // Navigation & mobile/PC screen state
    currentTab: savedTab,
    meSubTab: uiState.meSubTab || "Integrated",
    mandalartSubTab: uiState.mandalartSubTab || "heatmap",
    manageSubTab: uiState.manageSubTab || "Projects",
    showRecentLog: Boolean(uiState.showRecentLog),
    heatZoom: Number.isInteger(uiState.heatZoom) ? uiState.heatZoom : -1,
    scrollByTab: uiState.scrollByTab && typeof uiState.scrollByTab === "object" ? { ...uiState.scrollByTab } : {},
    rightCalendarMonth: uiState.rightCalendarMonth || today.slice(0, 7),
    rightSelectedDate: uiState.rightSelectedDate || today,
    todaySelectedDate: "",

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
    syncState: {
      syncing: false,
      lastError: "",
      failedSheets: [],
      lastSuccessAt: syncMetaRaw.lastSuccessAt || cfg.lastSync || null,
      authRequired: Boolean(syncMetaRaw.authRequired),
      partialSuccess: false,
    },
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

  function saveSyncMeta() {
    saveJson(
      LS_SYNC_META,
      {
        lastSuccessAt: state.syncState.lastSuccessAt || null,
        authRequired: Boolean(state.syncState.authRequired),
        sourceSyncMap: state.sourceSyncMap || {},
      },
      customStorage
    );
  }

  function saveUnifiedCache() {
    saveJson(LS_UNIFIED_CACHE, state.unifiedCache, customStorage);
  }

  function saveUnifiedQueue() {
    saveJson(LS_UNIFIED_QUEUE, state.unifiedPendingOps, customStorage);
  }

  function saveConflicts() {
    saveJson(LS_CONFLICTS, state.conflicts, customStorage);
  }

  function saveMoodState() {
    saveJson(LS_MOODS, state.selectedMoods, customStorage);
    saveJson(LS_QUAD, state.quadState, customStorage);
  }

  function saveQuickDefault() {
    saveJson(LS_QUICK, state.quickDefault, customStorage);
  }

  function syncActiveModeProfile(prefsObj) {
    const modeId = TODAY_CONTEXT_MODES.some((m) => m.id === prefsObj.activeMode) ? prefsObj.activeMode : "default";
    const profiles = normalizeModeProfiles(prefsObj.modeProfiles);
    profiles[modeId] = {
      cardOrder: normalizeCardOrder(prefsObj.todayCardOrder),
      hiddenCards: [...new Set((prefsObj.hiddenTodayCards || []).filter((id) => TODAY_DEFAULT_CARD_ORDER.includes(id)))],
      favorites: [...new Set(prefsObj.favorites || [])],
    };
    prefsObj.activeMode = modeId;
    prefsObj.modeProfiles = profiles;
    return prefsObj;
  }

  function savePrefs(nextPrefs) {
    const merged = normalizePrefs({ ...state.prefs, ...nextPrefs });
    merged.todayCardOrder = normalizeCardOrder(merged.todayCardOrder);
    merged.hiddenTodayCards = Array.isArray(merged.hiddenTodayCards)
      ? [...new Set(merged.hiddenTodayCards.filter((id) => TODAY_DEFAULT_CARD_ORDER.includes(id)))]
      : [];
    merged.favorites = Array.isArray(merged.favorites) ? [...new Set(merged.favorites)] : [];
    merged.pinnedTop3Ids = Array.isArray(merged.pinnedTop3Ids)
      ? [...new Set(merged.pinnedTop3Ids.map(String).filter(Boolean))].slice(0, 3)
      : [];
    merged.userName = String(merged.userName || "도또").trim() || "도또";
    syncActiveModeProfile(merged);
    state.prefs = merged;
    saveJson(LS_PREFS, state.prefs, customStorage);
    notify(["prefs"]);
    return state.prefs;
  }

  function getActiveMode() {
    const modeId = state.prefs.activeMode || "default";
    return getModeDefinition(modeId);
  }

  function setActiveMode(modeId) {
    const targetDef = getModeDefinition(modeId);
    const prevModeId = state.prefs.activeMode || "default";
    const profiles = normalizeModeProfiles(state.prefs.modeProfiles);

    // Save current mode's customized layout & favorites before switching
    profiles[prevModeId] = {
      cardOrder: normalizeCardOrder(state.prefs.todayCardOrder),
      hiddenCards: [...new Set((state.prefs.hiddenTodayCards || []).filter((id) => TODAY_DEFAULT_CARD_ORDER.includes(id)))],
      favorites: [...new Set(state.prefs.favorites || [])],
    };

    const nextProfile = profiles[targetDef.id] || {
      cardOrder: normalizeCardOrder(targetDef.cardOrder),
      hiddenCards: [...targetDef.hiddenCards],
      favorites: [...targetDef.favorites],
    };

    return savePrefs({
      activeMode: targetDef.id,
      modeProfiles: profiles,
      todayCardOrder: normalizeCardOrder(nextProfile.cardOrder),
      hiddenTodayCards: [...nextProfile.hiddenCards],
      favorites: [...nextProfile.favorites],
    });
  }

  function addRecentInput(text, theme = "") {
    const clean = String(text || "").trim().slice(0, 120);
    if (!clean) return state.recentInputs;
    const next = [
      { text: clean, theme: String(theme || "").trim(), at: new Date().toISOString() },
      ...(state.recentInputs || []).filter((x) => x.text !== clean),
    ].slice(0, 8);
    state.recentInputs = next;
    saveJson(LS_RECENT_INPUTS, next, customStorage);
    notify(["recentInputs"]);
    return next;
  }

  function clearRecentInputs() {
    state.recentInputs = [];
    removeKey(LS_RECENT_INPUTS, customStorage);
    notify(["recentInputs"]);
  }

  function isFavorite(moduleId) {
    return (state.prefs.favorites || []).includes(moduleId);
  }

  function toggleFavorite(moduleId) {
    const cur = new Set(state.prefs.favorites || []);
    if (cur.has(moduleId)) cur.delete(moduleId);
    else cur.add(moduleId);
    return savePrefs({ favorites: [...cur] });
  }

  function togglePinTop3(itemId) {
    const cleanId = String(itemId || "").trim();
    if (!cleanId) return { pinned: false, list: state.prefs.pinnedTop3Ids || [] };
    const cur = [...(state.prefs.pinnedTop3Ids || [])];
    const idx = cur.indexOf(cleanId);
    if (idx >= 0) {
      cur.splice(idx, 1);
      savePrefs({ pinnedTop3Ids: cur });
      return { pinned: false, list: cur };
    }
    if (cur.length >= 3) {
      return { pinned: false, full: true, list: cur };
    }
    cur.push(cleanId);
    savePrefs({ pinnedTop3Ids: cur });
    return { pinned: true, list: cur };
  }

  function setPinnedTop3(ids = []) {
    const cleaned = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean))].slice(0, 3);
    savePrefs({ pinnedTop3Ids: cleaned });
    return cleaned;
  }

  function getTodayDate() {
    return state.todaySelectedDate || localDateStr(new Date(), state.prefs.timezone);
  }

  function setTodayDate(dateStr) {
    const clean = String(dateStr || "").trim().slice(0, 10);
    state.todaySelectedDate = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : "";
    notify(["todaySelectedDate"]);
    return getTodayDate();
  }

  function moveTodayCard(cardId, direction) {
    const order = normalizeCardOrder(state.prefs.todayCardOrder);
    const idx = order.indexOf(cardId);
    if (idx < 0) return order;
    const nextIdx = Math.max(0, Math.min(order.length - 1, idx + (direction < 0 ? -1 : 1)));
    if (nextIdx === idx) return order;
    const copy = [...order];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    savePrefs({ todayCardOrder: copy });
    return copy;
  }

  function setTodayCardHidden(cardId, hidden) {
    const cur = new Set(state.prefs.hiddenTodayCards || []);
    if (hidden) cur.add(cardId);
    else cur.delete(cardId);
    savePrefs({ hiddenTodayCards: [...cur] });
    return [...cur];
  }

  function resetTodayLayout() {
    const def = getActiveMode();
    return savePrefs({
      todayCardOrder: normalizeCardOrder(def.cardOrder),
      hiddenTodayCards: [...def.hiddenCards],
      favorites: [...def.favorites],
    });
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
        rightCalendarMonth: state.rightCalendarMonth,
        rightSelectedDate: state.rightSelectedDate,
      },
      customStorage
    );
  }

  function resetLocalData() {
    removeKey(LS_CFG, customStorage);
    removeKey(LS_CACHE, customStorage);
    removeKey(LS_QUEUE, customStorage);
    removeKey(LS_SYNC_META, customStorage);
    removeKey(LS_UNIFIED_CACHE, customStorage);
    removeKey(LS_UNIFIED_QUEUE, customStorage);
    removeKey(LS_CONFLICTS, customStorage);
    removeKey(LS_RECENT_INPUTS, customStorage);
    state.cfg = { apiUrl: "", token: "", lastSync: "" };
    state.cache = createEmptyCache();
    state.pendingQueue = [];
    state.unifiedCache = {};
    state.unifiedPendingOps = [];
    state.conflicts = [];
    state.sourceSyncMap = {};
    state.recentInputs = [];
    state.habitState = { habits: [], history: [], loaded: false, loading: false, error: "", busyId: "" };
    state.plannerState = { data: null, loaded: false, error: "", loading: false };
    state.syncState = { syncing: false, lastError: "", failedSheets: [], lastSuccessAt: null, authRequired: false, partialSuccess: false };
    notify(["cfg", "cache", "pendingQueue", "recentInputs", "habitState", "plannerState", "syncState"]);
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
    saveSyncMeta,
    saveUnifiedCache,
    saveUnifiedQueue,
    saveConflicts,
    saveMoodState,
    saveQuickDefault,
    savePrefs,
    getActiveMode,
    setActiveMode,
    addRecentInput,
    clearRecentInputs,
    isFavorite,
    toggleFavorite,
    togglePinTop3,
    setPinnedTop3,
    getTodayDate,
    setTodayDate,
    moveTodayCard,
    setTodayCardHidden,
    resetTodayLayout,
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
