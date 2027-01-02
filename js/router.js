/**
 * Life Board OS — Hash-based SPA Router with Back/Forward & Subpath Support
 * Works cleanly under GitHub Pages subpaths (/lb-2027-fee04c3530c1/#vision)
 * and restores mobile/PC screen state on reload or browser back navigation.
 */

import { MODULE_DEFINITIONS } from "./config.js";
import { store } from "./state.js";

const VALID_TABS = new Set(MODULE_DEFINITIONS.map((m) => m.id));

/**
 * Parses a location.hash string like "#vision" or "#me/Activities".
 */
export function parseHashRoute(hashStr = "") {
  const clean = String(hashStr || "").replace(/^#\/?/, "").trim();
  if (!clean) return { tab: "", sub: "" };
  const [rawTab, rawSub = ""] = clean.split("/");
  const tab = rawTab.toLowerCase();
  if (!VALID_TABS.has(tab)) return { tab: "", sub: "" };
  return { tab, sub: decodeURIComponent(rawSub) };
}

export function buildHashRoute(tab, sub = "") {
  const safeTab = VALID_TABS.has(tab) ? tab : "today";
  return sub ? `#${safeTab}/${encodeURIComponent(sub)}` : `#${safeTab}`;
}

export function createRouter({
  storeInstance = store,
  onRouteChange = () => {},
  win = typeof window !== "undefined" ? window : null,
} = {}) {
  let bound = false;

  function resolveAllowedTab(candidateTab) {
    if (candidateTab && VALID_TABS.has(candidateTab) && storeInstance.isModuleEnabled(candidateTab)) {
      return candidateTab;
    }
    return "today";
  }

  function applySubTab(tab, sub) {
    if (!sub) return;
    const state = storeInstance.getState();
    if (tab === "me" && ["Integrated", "Activities", "Emotions", "Interests", "Evidence"].includes(sub)) {
      state.meSubTab = sub;
    } else if (tab === "mandalart" && ["heatmap", "summary", "table"].includes(sub)) {
      state.mandalartSubTab = sub;
    } else if (tab === "manage" && ["Projects", "Routing", "Inbox", "Sync Log"].includes(sub)) {
      state.manageSubTab = sub;
    } else if (tab === "productivity" && ["habits", "tasks", "projects", "focus", "review"].includes(sub)) {
      state.productivitySubTab = sub;
    }
  }

  function saveCurrentScroll() {
    if (!win) return;
    const state = storeInstance.getState();
    state.scrollByTab[state.currentTab] = win.scrollY || 0;
    storeInstance.persistUiState();
  }

  function restoreScrollFor(tab) {
    if (!win || typeof win.scrollTo !== "function") return;
    const y = Number(storeInstance.getState().scrollByTab[tab] || 0);
    if (typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => win.scrollTo(0, y));
    } else {
      win.scrollTo(0, y);
    }
  }

  function navigate(tab, { sub = "", pushHistory = true, silentSync = false, fromHashEvent = false } = {}) {
    const state = storeInstance.getState();
    const prevTab = state.currentTab;
    if (prevTab && !fromHashEvent) {
      saveCurrentScroll();
    }

    const resolvedTab = resolveAllowedTab(tab);
    applySubTab(resolvedTab, sub);
    state.currentTab = resolvedTab;
    storeInstance.persistUiState();

    if (win && !fromHashEvent) {
      const targetHash = buildHashRoute(resolvedTab, sub);
      if (win.location.hash !== targetHash) {
        if (pushHistory && win.history && typeof win.history.pushState === "function") {
          win.history.pushState({ tab: resolvedTab, sub }, "", targetHash);
        } else if (win.history && typeof win.history.replaceState === "function") {
          win.history.replaceState({ tab: resolvedTab, sub }, "", targetHash);
        } else {
          win.location.hash = targetHash;
        }
      }
    }

    onRouteChange(resolvedTab, { prevTab, sub, silentSync, fromHashEvent });
    restoreScrollFor(resolvedTab);
    return resolvedTab;
  }

  function handleHashOrPop() {
    if (!win) return;
    const parsed = parseHashRoute(win.location.hash);
    const nextTab = parsed.tab || storeInstance.getState().currentTab || "today";
    navigate(nextTab, { sub: parsed.sub, pushHistory: false, fromHashEvent: true });
  }

  function start() {
    if (!win) {
      const tab = resolveAllowedTab(storeInstance.getState().currentTab);
      storeInstance.getState().currentTab = tab;
      onRouteChange(tab, { prevTab: "", sub: "", silentSync: true, fromHashEvent: true });
      return tab;
    }

    if (!bound) {
      win.addEventListener("hashchange", handleHashOrPop);
      win.addEventListener("popstate", handleHashOrPop);
      win.addEventListener("pagehide", saveCurrentScroll);
      bound = true;
    }

    const parsed = parseHashRoute(win.location.hash);
    const initialTab = resolveAllowedTab(parsed.tab || storeInstance.getState().currentTab || "today");
    applySubTab(initialTab, parsed.sub);
    storeInstance.getState().currentTab = initialTab;
    storeInstance.persistUiState();

    const targetHash = buildHashRoute(initialTab, parsed.sub);
    if (win.history && typeof win.history.replaceState === "function") {
      win.history.replaceState({ tab: initialTab, sub: parsed.sub }, "", targetHash);
    }

    onRouteChange(initialTab, { prevTab: "", sub: parsed.sub, silentSync: true, fromHashEvent: true });
    restoreScrollFor(initialTab);
    return initialTab;
  }

  function destroy() {
    if (!win || !bound) return;
    win.removeEventListener("hashchange", handleHashOrPop);
    win.removeEventListener("popstate", handleHashOrPop);
    win.removeEventListener("pagehide", saveCurrentScroll);
    bound = false;
  }

  return {
    start,
    destroy,
    navigate,
    saveCurrentScroll,
    parseHashRoute,
    buildHashRoute,
  };
}
