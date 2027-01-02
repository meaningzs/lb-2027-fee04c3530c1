/**
 * Life Board OS — Main Application Entry Point (ES Module)
 * Orchestrates state, routing, API/sync, shared UI components, and all screen modules.
 */

import { APP_FONTS, APP_VERSION, LS_FONT, LS_THEME } from "./config.js";
import { configureApiHooks, normalizeError } from "./api.js";
import { getRaw, setRaw } from "./storage.js";
import { store } from "./state.js";
import {
  configureSyncHooks,
  dropPending,
  flushPendingQueue,
  importScorecard,
  linkActivityToGoal,
  retryPending,
  sendCapture,
  setAutoProgress,
  setManualProgress,
  syncAllSheets,
  triggerBackgroundSync,
} from "./sync.js";
import { createRouter } from "./router.js";
import { showSkeleton } from "../components/cards.js";
import { closeModal, initModal } from "../components/modal.js";
import { bindMobileSwipe, renderNavigation, updateActiveNav } from "../components/navigation.js";
import { openSyncStatusModal, renderHeaderSyncStatus } from "../components/sync-status.js";
import { toast } from "../components/toast.js";
import {
  flushUnifiedQueue,
  resolveConflictByServer,
  unifiedArchiveRecord,
  unifiedBatchRead,
  unifiedBatchWrite,
  unifiedBootstrap,
  unifiedCreateRecord,
  unifiedGetChanges,
  unifiedGetDashboardSummary,
  unifiedGetRecord,
  unifiedGetSyncStatus,
  unifiedListRecords,
  unifiedRestoreRecord,
  unifiedUpdateRecord,
} from "./unified-client.js";
import { bindAllModuleGlobals, renderScreen } from "../modules/registry.js";
import { applyMoodTheme } from "../modules/today/index.js";
import { openGoalModal } from "../modules/mandalart/index.js";
import { configureSettingsHooks, openSettingsModal } from "../modules/settings/index.js";

const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=IBM+Plex+Sans+KR:wght@400;500;700&family=Jua&family=Nanum+Myeongjo:wght@400;700;800&family=Noto+Serif+KR:wght@400;600;900&display=swap";

function ensureExternalFontStylesheet() {
  if (typeof document === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (document.getElementById("lb-google-fonts")) return;
  const link = document.createElement("link");
  link.id = "lb-google-fonts";
  link.rel = "stylesheet";
  link.href = GOOGLE_FONTS_HREF;
  link.onerror = () => {
    // Graceful fallback to local/system fonts without breaking UI
    link.remove();
  };
  document.head.appendChild(link);
}

export function setAppFont(key) {
  const safeKey = APP_FONTS[key] ? key : "default";
  if (safeKey !== "default") ensureExternalFontStylesheet();
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--app-font", APP_FONTS[safeKey]);
    const sel = document.getElementById("font-sel");
    if (sel) sel.value = safeKey;
  }
  setRaw(LS_FONT, safeKey);
}

export function initTheme() {
  if (typeof document === "undefined") return;
  let t = getRaw(LS_THEME);
  if (!t) {
    const h = new Date().getHours();
    t = h >= 19 || h < 6 ? "dark" : "light";
  }
  document.documentElement.dataset.theme = t;
}

export function toggleTheme() {
  if (typeof document === "undefined") return;
  const cur = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = cur;
  setRaw(LS_THEME, cur);
}

export function updateOnlineBar() {
  if (typeof document === "undefined") return;
  const bar = document.getElementById("offline-bar");
  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (bar) bar.classList.toggle("show", isOffline);
  const dot = document.getElementById("status-dot");
  if (dot) {
    dot.className = "status-dot" + (isOffline ? " off" : "");
    if (dot.parentElement) dot.parentElement.title = `${APP_VERSION} · ${isOffline ? "오프라인" : "온라인"}`;
  }
  renderHeaderSyncStatus(store);
}

export function toggleMenu() {
  const el = document.getElementById("main-tabs");
  if (el) el.classList.toggle("open");
}

export async function promptInstall() {
  const state = store.getState();
  if (!state.deferredInstallPrompt) return;
  state.deferredInstallPrompt.prompt();
  await state.deferredInstallPrompt.userChoice;
  state.deferredInstallPrompt = null;
  const btn = document.getElementById("install-btn");
  if (btn) btn.style.display = "none";
}

function renderCurrent() {
  const state = store.getState();
  updateActiveNav(state.currentTab);
  renderScreen(state.currentTab);
  updateOnlineBar();
}

const router = createRouter({
  storeInstance: store,
  onRouteChange: (tab, { silentSync }) => {
    updateActiveNav(tab);
    renderScreen(tab);
    if (!silentSync) triggerBackgroundSync();
  },
});

export function switchTab(tab, opts = {}) {
  return router.navigate(tab, opts);
}

function initGlobalErrorHandling() {
  if (typeof window === "undefined") return;
  window.addEventListener("error", (event) => {
    const err = normalizeError(event.error || event.message);
    if (typeof console !== "undefined" && console.error) {
      console.error("[LifeBoard Global Error]", err);
    }
    toast(`⚠️ 오류가 발생했습니다: ${err.message}`, "error");
  });

  window.addEventListener("unhandledrejection", (event) => {
    const err = normalizeError(event.reason);
    if (typeof console !== "undefined" && console.error) {
      console.error("[LifeBoard Unhandled Rejection]", err);
    }
    toast(`⚠️ 처리되지 않은 요청 오류: ${err.message}`, "error");
  });
}

function bindPwaAndConnectivity() {
  if (typeof window === "undefined") return;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    });
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    store.getState().deferredInstallPrompt = e;
    const btn = document.getElementById("install-btn");
    if (btn) btn.style.display = "inline-flex";
  });

  window.addEventListener("appinstalled", () => {
    store.getState().deferredInstallPrompt = null;
    const btn = document.getElementById("install-btn");
    if (btn) btn.style.display = "none";
    toast("🎉 앱이 설치되었습니다!", "ok");
  });

  window.addEventListener("online", async () => {
    updateOnlineBar();
    await flushPendingQueue();
    await flushUnifiedQueue();
    renderHeaderSyncStatus(store);
  });

  window.addEventListener("offline", () => {
    updateOnlineBar();
  });

  document.addEventListener("click", (e) => {
    const g = document.getElementById("gear-menu");
    if (g && g.classList.contains("open") && !e.target.closest(".gear-wrap")) {
      g.classList.remove("open");
    }
  });

  window.addEventListener("resize", () => {
    updateActiveNav(store.getState().currentTab);
  });
}

function exposeCompatibilityGlobals() {
  const w = globalThis;
  w.__lifeBoardStore = store;
  w.__lifeBoardRouter = router;
  w.__lifeBoardUnifiedClient = {
    bootstrap: unifiedBootstrap,
    listRecords: unifiedListRecords,
    getRecord: unifiedGetRecord,
    createRecord: unifiedCreateRecord,
    updateRecord: unifiedUpdateRecord,
    archiveRecord: unifiedArchiveRecord,
    restoreRecord: unifiedRestoreRecord,
    getChanges: unifiedGetChanges,
    getDashboardSummary: unifiedGetDashboardSummary,
    batchRead: unifiedBatchRead,
    batchWrite: unifiedBatchWrite,
    getSyncStatus: unifiedGetSyncStatus,
    flushUnifiedQueue,
    resolveConflictByServer,
  };
  w.switchTab = switchTab;
  w.render = renderCurrent;
  w.renderHeaderSyncStatus = () => renderHeaderSyncStatus(store);
  w.openSyncStatusModal = () => openSyncStatusModal(store);
  w.acceptServerConflict = (sourceKey, recordId) => {
    resolveConflictByServer(sourceKey, recordId);
    renderCurrent();
    openSyncStatusModal(store);
    toast("✅ 서버 최신 레코드를 반영했습니다.", "ok");
  };
  w.retryAllPendingSync = async () => {
    await flushPendingQueue();
    await flushUnifiedQueue();
    renderCurrent();
    openSyncStatusModal(store);
  };
  w.syncAllSheets = syncAllSheets;
  w.importScorecard = importScorecard;
  w.sendCapture = sendCapture;
  w.retryPending = retryPending;
  w.dropPending = dropPending;
  w.linkActivityToGoal = linkActivityToGoal;
  w.setAutoProgress = setAutoProgress;
  w.setManualProgress = setManualProgress;
  w.toggleTheme = toggleTheme;
  w.setAppFont = setAppFont;
  w.promptInstall = promptInstall;
  w.toggleMenu = toggleMenu;
  w.closeModal = closeModal;
  w.toast = toast;
  bindAllModuleGlobals(w);
}

export function bootApp() {
  initGlobalErrorHandling();
  initTheme();
  setAppFont(getRaw(LS_FONT) || "default");
  initModal();

  configureApiHooks({
    onMissingConfig: () => openSettingsModal(),
  });

  configureSyncHooks({
    render: renderCurrent,
    renderTab: (tabId) => {
      if (store.getState().currentTab === tabId) renderScreen(tabId);
    },
    toast,
    openSettingsModal,
    showSkeleton: () => showSkeleton(store.getState().currentTab),
    openGoalModal,
    updateSyncUi: () => renderHeaderSyncStatus(store),
  });

  configureSettingsHooks({
    onNavRefresh: () => renderNavigation((tab) => switchTab(tab)),
    onAppRender: renderCurrent,
  });

  exposeCompatibilityGlobals();
  renderNavigation((tab) => switchTab(tab));
  bindMobileSwipe((tab) => switchTab(tab));
  bindPwaAndConnectivity();

  applyMoodTheme(store.getState());
  updateOnlineBar();
  router.start();

  if (store.isConfigured()) {
    syncAllSheets(true);
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootApp);
  } else {
    bootApp();
  }
}
