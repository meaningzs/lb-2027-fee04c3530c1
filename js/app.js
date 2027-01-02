/**
 * Life Board OS — Main Application Entry Point (ES Module, STEP 04)
 * Orchestrates state, routing, API/sync, 18 shared UI components, PC 3-column layout,
 * 5-slot mobile dock, keyboard shortcuts, accessibility & personalization preferences.
 */

import { APP_FONTS, APP_VERSION, FONT_SIZE_OPTIONS, LS_FONT, LS_THEME } from "./config.js";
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
import {
  bindMobileSwipe,
  openMobileGroupSheet,
  openPlannedNotice,
  renderNavigation,
  updateActiveNav,
} from "../components/navigation.js";
import {
  closeBottomSheet,
  dismissUndoBanner,
  initOverlays,
  openBottomSheet,
  openConfirmDialog,
  showUndoBanner,
} from "../components/overlay.js";
import {
  applyQuickAddRecent,
  configureQuickAddHooks,
  openQuickAddSheet,
  setQuickAddCategory,
  setQuickAddTheme,
  submitQuickAddSheet,
} from "../components/quick-add.js";
import {
  renderRightPanel,
  selectRightCalendarDate,
  shiftRightCalendarMonth,
} from "../components/right-panel.js";
import {
  closeSearchOverlay,
  initSearchOverlay,
  isSearchOverlayOpen,
  openSearchOverlay,
  setSearchOverlayFilter,
} from "../components/search-overlay.js";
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
  link.onerror = () => link.remove();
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
  if (!t) t = "light"; // Fixed v3.7 warm cream default unless user chose dark
  document.documentElement.dataset.theme = t;
}

export function toggleTheme() {
  if (typeof document === "undefined") return;
  const cur = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = cur;
  setRaw(LS_THEME, cur);
  toast(cur === "dark" ? "🌙 다크 모드로 전환했습니다." : "☀️ 라이트 모드로 전환했습니다.", "info");
}

export function applyAccessibilityPrefs(prefs = store.getState().prefs) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.fontSize = FONT_SIZE_OPTIONS.some((o) => o.value === prefs.fontSize) ? prefs.fontSize : "md";
  root.dataset.privacy = prefs.privacyMode ? "true" : "false";
  root.dataset.reducedMotion = prefs.reducedMotion ? "true" : "false";

  const isWide = typeof window === "undefined" || window.innerWidth >= 1280;
  if (isWide) {
    root.classList.toggle("right-panel-collapsed", prefs.rightPanelOpen === false);
    root.classList.remove("right-panel-drawer-open");
  }

  const privBtn = document.getElementById("privacy-toggle-btn");
  if (privBtn) {
    privBtn.setAttribute("aria-pressed", prefs.privacyMode ? "true" : "false");
    privBtn.classList.toggle("btn-pri", Boolean(prefs.privacyMode));
  }
  const sidePrivBtn = document.getElementById("sidebar-privacy-btn");
  if (sidePrivBtn) {
    sidePrivBtn.classList.toggle("btn-pri", Boolean(prefs.privacyMode));
  }
  const rpBtn = document.getElementById("right-panel-toggle-btn");
  if (rpBtn) {
    const openNow = isWide ? prefs.rightPanelOpen !== false : root.classList.contains("right-panel-drawer-open");
    rpBtn.setAttribute("aria-expanded", openNow ? "true" : "false");
  }
}

export function setFontSizePref(size) {
  if (!FONT_SIZE_OPTIONS.some((o) => o.value === size)) return;
  store.savePrefs({ fontSize: size });
  applyAccessibilityPrefs();
  const opt = FONT_SIZE_OPTIONS.find((o) => o.value === size);
  toast(`🔠 글자 크기: ${opt ? opt.label : size}`, "info");
}

export function cycleFontSize() {
  const cur = store.getState().prefs.fontSize || "md";
  const idx = FONT_SIZE_OPTIONS.findIndex((o) => o.value === cur);
  const next = FONT_SIZE_OPTIONS[(idx + 1) % FONT_SIZE_OPTIONS.length];
  setFontSizePref(next.value);
}

export function togglePrivacyMode() {
  const next = !store.getState().prefs.privacyMode;
  store.savePrefs({ privacyMode: next });
  applyAccessibilityPrefs();
  toast(next ? "👁️ 개인정보 가리기를 켰습니다." : "👁️ 개인정보 가리기를 껐습니다.", "info");
}

export function toggleReducedMotion() {
  const next = !store.getState().prefs.reducedMotion;
  store.savePrefs({ reducedMotion: next });
  applyAccessibilityPrefs();
  toast(next ? "🧘 애니메이션 감소를 켰습니다." : "✨ 기본 애니메이션을 켰습니다.", "info");
}

export function toggleFavoriteModule(moduleId) {
  store.toggleFavorite(moduleId);
  renderNavigation((tab, opts) => switchTab(tab, opts));
}

function setDrawerBackdrop(open) {
  const bd = document.getElementById("drawer-backdrop");
  if (!bd) return;
  bd.classList.toggle("open", open);
  bd.setAttribute("aria-hidden", open ? "false" : "true");
}

export function closeSideDrawers() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.remove("sidebar-drawer-open", "right-panel-drawer-open");
  setDrawerBackdrop(false);
}

export function toggleMenu() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const willOpen = !root.classList.contains("sidebar-drawer-open");
  root.classList.remove("right-panel-drawer-open");
  root.classList.toggle("sidebar-drawer-open", willOpen);
  setDrawerBackdrop(willOpen);
}

export function toggleRightPanel() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isWide = typeof window !== "undefined" && window.innerWidth >= 1280;
  if (isWide) {
    const nextOpen = store.getState().prefs.rightPanelOpen === false;
    store.savePrefs({ rightPanelOpen: nextOpen });
    applyAccessibilityPrefs();
  } else {
    const willOpen = !root.classList.contains("right-panel-drawer-open");
    root.classList.remove("sidebar-drawer-open");
    root.classList.toggle("right-panel-drawer-open", willOpen);
    setDrawerBackdrop(willOpen);
    applyAccessibilityPrefs();
  }
}

export function updateOnlineBar() {
  if (typeof document === "undefined") return;
  const bar = document.getElementById("offline-bar");
  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (bar) bar.classList.toggle("show", isOffline);
  ["status-dot", "sidebar-status-dot"].forEach((id) => {
    const dot = document.getElementById(id);
    if (dot) {
      dot.className = "status-dot" + (isOffline ? " off" : "");
      if (dot.parentElement) dot.parentElement.title = `${APP_VERSION} · ${isOffline ? "오프라인" : "온라인"}`;
    }
  });
  renderHeaderSyncStatus(store);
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
  renderRightPanel();
  updateOnlineBar();
}

const router = createRouter({
  storeInstance: store,
  onRouteChange: (tab, { silentSync }) => {
    closeSideDrawers();
    updateActiveNav(tab);
    renderScreen(tab);
    renderRightPanel();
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

function bindKeyboardShortcuts() {
  if (typeof document === "undefined") return;
  document.addEventListener("keydown", (e) => {
    const key = String(e.key || "").toLowerCase();
    const isMeta = e.metaKey || e.ctrlKey;
    if (isMeta && key === "k") {
      e.preventDefault();
      if (isSearchOverlayOpen()) closeSearchOverlay();
      else openSearchOverlay();
      return;
    }
    if (e.altKey && !isMeta && key === "n") {
      e.preventDefault();
      openQuickAddSheet();
      return;
    }
    if (e.altKey && !isMeta && key === "p") {
      e.preventDefault();
      togglePrivacyMode();
      return;
    }
    if (e.altKey && !isMeta && key === "d") {
      e.preventDefault();
      toggleTheme();
      return;
    }
    if (e.key === "Escape") {
      if (isSearchOverlayOpen()) closeSearchOverlay();
      const g = document.getElementById("gear-menu");
      if (g && g.classList.contains("open")) g.classList.remove("open");
      closeSideDrawers();
    }
  });
}

function bindViewportAndKeyboardSafety() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const updateViewport = () => {
    const vv = window.visualViewport;
    if (vv) {
      document.documentElement.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      const isKb = window.innerWidth <= 640 && vv.height < window.innerHeight * 0.75;
      document.documentElement.classList.toggle("kb-open", isKb);
    } else {
      document.documentElement.style.setProperty("--vvh", "100dvh");
      document.documentElement.classList.remove("kb-open");
    }
    applyAccessibilityPrefs();
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", updateViewport);
  }
  window.addEventListener("resize", () => {
    updateViewport();
    updateActiveNav(store.getState().currentTab);
  });
  updateViewport();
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
    renderRightPanel();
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

  const bd = document.getElementById("drawer-backdrop");
  if (bd) {
    bd.addEventListener("click", closeSideDrawers);
  }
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
  w.renderRightPanel = renderRightPanel;
  w.shiftRightCalendarMonth = shiftRightCalendarMonth;
  w.selectRightCalendarDate = selectRightCalendarDate;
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
  w.setFontSizePref = setFontSizePref;
  w.cycleFontSize = cycleFontSize;
  w.togglePrivacyMode = togglePrivacyMode;
  w.toggleReducedMotion = toggleReducedMotion;
  w.toggleFavoriteModule = toggleFavoriteModule;
  w.toggleRightPanel = toggleRightPanel;
  w.promptInstall = promptInstall;
  w.toggleMenu = toggleMenu;
  w.closeModal = closeModal;
  w.openBottomSheet = openBottomSheet;
  w.closeBottomSheet = closeBottomSheet;
  w.openConfirmDialog = openConfirmDialog;
  w.showUndoBanner = showUndoBanner;
  w.dismissUndoBanner = dismissUndoBanner;
  w.openQuickAddSheet = openQuickAddSheet;
  w.setQuickAddCategory = setQuickAddCategory;
  w.setQuickAddTheme = setQuickAddTheme;
  w.applyQuickAddRecent = applyQuickAddRecent;
  w.submitQuickAddSheet = submitQuickAddSheet;
  w.openSearchOverlay = openSearchOverlay;
  w.closeSearchOverlay = closeSearchOverlay;
  w.setSearchOverlayFilter = setSearchOverlayFilter;
  w.refreshNavigation = () => renderNavigation((tab, opts) => switchTab(tab, opts));
  w.openPlannedNotice = openPlannedNotice;
  w.openMobileGroupSheet = openMobileGroupSheet;
  w.toast = toast;
  bindAllModuleGlobals(w);
}

export function bootApp() {
  initGlobalErrorHandling();
  initTheme();
  setAppFont(getRaw(LS_FONT) || "default");
  applyAccessibilityPrefs();
  initModal();
  initOverlays();
  initSearchOverlay((tab, opts) => switchTab(tab, opts), { onOpenGoal: openGoalModal });
  configureQuickAddHooks({ onSaved: () => renderCurrent() });

  configureApiHooks({
    onMissingConfig: () => openSettingsModal(),
  });

  configureSyncHooks({
    render: renderCurrent,
    renderTab: (tabId) => {
      if (store.getState().currentTab === tabId) renderScreen(tabId);
      renderRightPanel();
    },
    toast,
    openSettingsModal,
    showSkeleton: () => showSkeleton(store.getState().currentTab),
    openGoalModal,
    updateSyncUi: () => renderHeaderSyncStatus(store),
  });

  configureSettingsHooks({
    onNavRefresh: () => renderNavigation((tab, opts) => switchTab(tab, opts)),
    onAppRender: renderCurrent,
  });

  exposeCompatibilityGlobals();
  renderNavigation((tab, opts) => switchTab(tab, opts));
  bindMobileSwipe((tab, opts) => switchTab(tab, opts));
  bindKeyboardShortcuts();
  bindViewportAndKeyboardSafety();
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
