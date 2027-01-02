/**
 * Life Board OS — Local Storage Abstraction & Compatible Data Migration
 * Safely migrates legacy v2.1–v3.7 localStorage keys without losing user data
 * or breaking widget.html / rollback compatibility.
 */

import {
  ALL_SHEETS,
  DEFAULT_PREFS,
  LS_CACHE,
  LS_CFG,
  LS_FONT,
  LS_ME_CHECKS,
  LS_ME_PENDING,
  LS_ME_PLAN,
  LS_ME_REWARD,
  LS_MIGRATION_BACKUP,
  LS_MODULES,
  LS_MOODS,
  LS_NORTH_STAR,
  LS_OFFICE_KANBAN,
  LS_PREFS,
  LS_QUAD,
  LS_QUEUE,
  LS_QUICK,
  LS_STORAGE_VERSION,
  LS_THEME,
  LS_UI_STATE,
  MODULE_DEFINITIONS,
  MOODS,
  QUAD_WORDS,
  STORAGE_SCHEMA_VERSION,
  createDefaultModuleFlags,
  createEmptyCache,
} from "./config.js";
import { genUUID } from "./utils.js";

function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function getRaw(key, customStorage) {
  const s = resolveStorage(customStorage);
  if (!s) return null;
  try {
    return s.getItem(key);
  } catch {
    return null;
  }
}

export function setRaw(key, value, customStorage) {
  const s = resolveStorage(customStorage);
  if (!s) return false;
  try {
    s.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key, customStorage) {
  const s = resolveStorage(customStorage);
  if (!s) return false;
  try {
    s.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function loadJson(key, fallback, customStorage) {
  const raw = getRaw(key, customStorage);
  if (raw == null || raw === "") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function saveJson(key, value, customStorage) {
  try {
    return setRaw(key, JSON.stringify(value), customStorage);
  } catch {
    return false;
  }
}

export function normalizeCache(rawCache) {
  const base = createEmptyCache();
  if (rawCache && typeof rawCache === "object" && !Array.isArray(rawCache)) {
    for (const [k, v] of Object.entries(rawCache)) {
      base[k] = Array.isArray(v) ? v : base[k] || [];
    }
  }
  for (const sheet of ALL_SHEETS) {
    if (!Array.isArray(base[sheet])) base[sheet] = [];
  }
  return base;
}

export function normalizePendingQueue(rawQueue) {
  if (!Array.isArray(rawQueue)) return [];
  return rawQueue
    .filter((item) => item && typeof item === "object" && String(item.rawText || "").trim())
    .map((item) => ({
      requestId: item.requestId || genUUID(),
      rawText: String(item.rawText || "").trim(),
      source: item.source || "PWA",
      meta: item.meta && typeof item.meta === "object" ? item.meta : null,
      error: item.error || "",
      time: item.time || "",
      createdAt: item.createdAt || new Date().toISOString(),
    }));
}

export function normalizeMoods(rawMoods) {
  const arr = Array.isArray(rawMoods) ? rawMoods : ["😊 뿌듯·행복"];
  const filtered = arr.filter((m) => MOODS.includes(m) || QUAD_WORDS.some((w) => w[0] === m));
  return filtered.length ? filtered : ["😊 뿌듯·행복"];
}

export function normalizeQuickDefault(rawQuick) {
  const base = rawQuick && typeof rawQuick === "object" ? rawQuick : {};
  return {
    mood: MOODS.includes(base.mood) ? base.mood : "😌 잔잔·평온",
    sat: Math.min(5, Math.max(1, Number(base.sat) || 3)),
  };
}

export function normalizeQuadState(rawQuad) {
  if (!rawQuad || typeof rawQuad !== "object") return { point: null, autoWords: [] };
  const point =
    rawQuad.point &&
    typeof rawQuad.point === "object" &&
    Number.isFinite(Number(rawQuad.point.v)) &&
    Number.isFinite(Number(rawQuad.point.a))
      ? {
          v: Math.max(-1, Math.min(1, Number(rawQuad.point.v))),
          a: Math.max(-1, Math.min(1, Number(rawQuad.point.a))),
        }
      : null;
  return {
    point,
    autoWords: Array.isArray(rawQuad.autoWords) ? rawQuad.autoWords : [],
  };
}

export function normalizeKanban(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item === "object" && String(item.t || "").trim())
    .map((item) => ({
      t: String(item.t).trim(),
      s: Math.max(0, Math.min(4, Math.round(Number(item.s) || 0))),
    }));
}

export function normalizeModuleFlags(rawFlags) {
  const defaults = createDefaultModuleFlags();
  const merged = { ...defaults, ...(rawFlags && typeof rawFlags === "object" ? rawFlags : {}) };
  for (const mod of MODULE_DEFINITIONS) {
    if (mod.locked) merged[mod.id] = true;
    else merged[mod.id] = Boolean(merged[mod.id]);
  }
  return merged;
}

export function normalizePrefs(rawPrefs) {
  return {
    ...DEFAULT_PREFS,
    ...(rawPrefs && typeof rawPrefs === "object" ? rawPrefs : {}),
  };
}

/**
 * Runs idempotent, backward-compatible localStorage migrations.
 * Preserves all v2.1–v3.7 keys so widget.html and rollbacks remain 100% compatible.
 */
export function runStorageMigrations(customStorage) {
  const s = resolveStorage(customStorage);
  if (!s) {
    return { migrated: false, fromVersion: 0, toVersion: STORAGE_SCHEMA_VERSION, steps: [] };
  }

  const fromVersion = Number(getRaw(LS_STORAGE_VERSION, s) || "0") || 0;
  const steps = [];

  if (fromVersion < 2) {
    // 1. Capture non-sensitive pre-migration snapshot (never duplicate raw token)
    if (!getRaw(LS_MIGRATION_BACKUP, s)) {
      const legacyCfg = loadJson(LS_CFG, null, s);
      const snapshot = {
        capturedAt: new Date().toISOString(),
        fromVersion,
        hasConfig: Boolean(legacyCfg && legacyCfg.apiUrl),
        keysPresent: [
          LS_CFG, LS_CACHE, LS_QUEUE, LS_MOODS, LS_QUICK, LS_QUAD,
          LS_FONT, LS_THEME, LS_ME_PLAN, LS_ME_CHECKS, LS_ME_REWARD,
          LS_ME_PENDING, LS_NORTH_STAR, LS_OFFICE_KANBAN,
        ].filter((k) => getRaw(k, s) !== null),
      };
      saveJson(LS_MIGRATION_BACKUP, snapshot, s);
      steps.push("snapshot_legacy_metadata");
    }

    // 2. Normalize existing config structure (preserving apiUrl, token, lastSync)
    const cfg = loadJson(LS_CFG, null, s);
    if (cfg && typeof cfg === "object") {
      saveJson(LS_CFG, {
        apiUrl: String(cfg.apiUrl || "").trim(),
        token: String(cfg.token || "").trim(),
        lastSync: String(cfg.lastSync || ""),
      }, s);
      steps.push("normalize_config");
    }

    // 3. Normalize cache to ensure all 15 sheet keys exist without deleting unknown keys
    const rawCache = loadJson(LS_CACHE, null, s);
    if (rawCache !== null) {
      saveJson(LS_CACHE, normalizeCache(rawCache), s);
      steps.push("normalize_cache");
    }

    // 4. Normalize pending queue
    const rawQueue = loadJson(LS_QUEUE, null, s);
    if (rawQueue !== null) {
      saveJson(LS_QUEUE, normalizePendingQueue(rawQueue), s);
      steps.push("normalize_pending_queue");
    }

    // 5. Normalize mood/quad/quick/kanban
    if (getRaw(LS_MOODS, s) !== null) {
      saveJson(LS_MOODS, normalizeMoods(loadJson(LS_MOODS, [], s)), s);
      steps.push("normalize_moods");
    }
    if (getRaw(LS_QUICK, s) !== null) {
      saveJson(LS_QUICK, normalizeQuickDefault(loadJson(LS_QUICK, {}, s)), s);
      steps.push("normalize_quick_default");
    }
    if (getRaw(LS_QUAD, s) !== null) {
      saveJson(LS_QUAD, normalizeQuadState(loadJson(LS_QUAD, {}, s)), s);
      steps.push("normalize_quad_state");
    }
    if (getRaw(LS_OFFICE_KANBAN, s) !== null) {
      saveJson(LS_OFFICE_KANBAN, normalizeKanban(loadJson(LS_OFFICE_KANBAN, [], s)), s);
      steps.push("normalize_office_kanban");
    }

    // 6. Ensure new STEP 02 preference and module flag stores exist
    const prefs = normalizePrefs(loadJson(LS_PREFS, null, s));
    saveJson(LS_PREFS, prefs, s);
    steps.push("init_prefs");

    const modFlags = normalizeModuleFlags(loadJson(LS_MODULES, null, s));
    saveJson(LS_MODULES, modFlags, s);
    steps.push("init_module_flags");

    // 7. Ensure UI state store exists for mobile/PC restoration
    const uiState = loadJson(LS_UI_STATE, null, s);
    if (!uiState || typeof uiState !== "object") {
      saveJson(LS_UI_STATE, {
        currentTab: "today",
        meSubTab: "Integrated",
        mandalartSubTab: "heatmap",
        manageSubTab: "Projects",
        showRecentLog: false,
        heatZoom: -1,
        scrollByTab: {},
      }, s);
      steps.push("init_ui_state");
    }

    setRaw(LS_STORAGE_VERSION, String(STORAGE_SCHEMA_VERSION), s);
    steps.push(`set_schema_v${STORAGE_SCHEMA_VERSION}`);
  }

  return {
    migrated: fromVersion < STORAGE_SCHEMA_VERSION,
    fromVersion,
    toVersion: STORAGE_SCHEMA_VERSION,
    steps,
  };
}
