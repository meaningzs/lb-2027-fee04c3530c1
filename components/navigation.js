/**
 * Life Board OS — Shared Navigation Component (Desktop + Mobile Dock + More Menu + Swipe)
 * STEP 02 fixes:
 * - Restores desktop Manage & Settings navigation entries
 * - Hides #tab-indicator cleanly when a sub-nav tab is active (no lingering underline)
 * - Respects per-module feature flags (enabled/disabled)
 * - Includes office & manage in mobile swipe navigation order
 */

import { APP_VERSION, MODULE_DEFINITIONS } from "../js/config.js";
import { store } from "../js/state.js";

const TAB_ICONS = {
  today: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>',
  me: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c-4-3-8-6-8-11a8 8 0 0 1 16 0c0 5-4 8-8 11z"/></svg>',
  mandalart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16"/></svg>',
  insights: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  yearbook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 0 2 2h14"/></svg>',
  reflection: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16 4l4 4L8 20H4v-4L16 4z"/></svg>',
  vision: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2 5 5 .7-3.6 3.5.9 5L12 14.8 7.7 17.2l.9-5L5 8.7 10 8z"/></svg>',
  office: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h8v18M14 9h4a2 2 0 0 1 2 2v10M2 21h20"/></svg>',
  planner: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM5 9h14M8 2v4M16 2v4"/></svg>',
  manage: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v12H3zM9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>',
};

let swipeBound = false;

export function renderNavigation(onNavigate) {
  if (typeof document === "undefined") return;
  const enabled = store.getEnabledModules();
  const mainMods = enabled.filter((m) => m.group === "main");
  const subMods = enabled.filter((m) => m.group === "sub");
  const dockMods = enabled.filter((m) => m.dock).slice(0, 4);

  const mainNav = document.getElementById("main-tabs");
  if (mainNav) {
    mainNav.innerHTML =
      mainMods
        .map(
          (m) =>
            `<button type="button" class="tab-btn" data-tab="${m.id}">${TAB_ICONS[m.id] || ""} ${m.label}</button>`
        )
        .join("") + '<span id="tab-indicator"></span>';
  }

  const subNav = document.getElementById("sub-tabs");
  if (subNav) {
    subNav.innerHTML = subMods
      .map(
        (m) =>
          `<button type="button" class="tab-btn" data-tab="${m.id}">${TAB_ICONS[m.id] || ""} ${m.label}</button>`
      )
      .join("");
  }

  const dock = document.getElementById("bottom-dock");
  if (dock) {
    dock.innerHTML =
      dockMods
        .map(
          (m) =>
            `<button type="button" data-tab="${m.id}">${TAB_ICONS[m.id] || ""}${m.label}</button>`
        )
        .join("") +
      `<button type="button" id="more-btn" aria-label="더보기 메뉴"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>더보기</button>`;
  }

  const moreMenu = document.getElementById("more-menu");
  if (moreMenu) {
    moreMenu.innerHTML = enabled
      .map((m) => `<button type="button" data-tab="${m.id}">${m.label}</button>`)
      .join("");
  }

  document.querySelectorAll("#main-tabs .tab-btn, #sub-tabs .tab-btn, #bottom-dock button[data-tab], #more-menu button[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onNavigate(btn.dataset.tab);
    });
  });

  const moreBtn = document.getElementById("more-btn");
  if (moreBtn) {
    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const mm = document.getElementById("more-menu");
      if (mm) mm.classList.toggle("open");
    });
  }

  updateActiveNav(store.getState().currentTab);
}

export function updateActiveNav(activeTab) {
  if (typeof document === "undefined") return;
  const state = store.getState();

  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === activeTab));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${activeTab}`));

  const mainTabs = document.getElementById("main-tabs");
  if (mainTabs) mainTabs.classList.remove("open");

  const mm = document.getElementById("more-menu");
  if (mm) {
    mm.classList.remove("open");
    mm.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.tab === activeTab));
  }

  const dockTabs = [];
  document.querySelectorAll(".bottom-dock button[data-tab]").forEach((b) => {
    dockTabs.push(b.dataset.tab);
    b.classList.toggle("active", b.dataset.tab === activeTab);
  });

  const mb = document.getElementById("more-btn");
  if (mb) mb.classList.toggle("active", !dockTabs.includes(activeTab));

  // Update #tab-indicator cleanly (hide when active tab is in sub-nav)
  const ind = document.getElementById("tab-indicator");
  const actMain = mainTabs ? mainTabs.querySelector(".tab-btn.active") : null;
  if (ind) {
    if (actMain) {
      ind.style.opacity = "1";
      ind.style.left = actMain.offsetLeft + "px";
      ind.style.width = actMain.offsetWidth + "px";
    } else {
      ind.style.opacity = "0";
      ind.style.width = "0px";
    }
  }

  // Update online status dot & connection pill
  const dot = document.getElementById("status-dot");
  if (dot) {
    const online = typeof navigator === "undefined" || navigator.onLine !== false;
    dot.className = "status-dot" + (online ? "" : " off");
    if (dot.parentElement) dot.parentElement.title = `${APP_VERSION} · ${online ? "온라인" : "오프라인"}`;
  }

  const pill = document.getElementById("conn-pill");
  if (pill) {
    if (store.isConfigured()) {
      pill.className = "conn-pill ok";
      pill.textContent = `연결됨 (${(state.cache.Goals || []).length})`;
    } else {
      pill.className = "conn-pill need";
      pill.textContent = "연결 설정";
    }
  }
}

export function bindMobileSwipe(onNavigate) {
  if (typeof document === "undefined" || swipeBound) return;
  let tx = null;
  let ty = null;

  document.addEventListener(
    "touchstart",
    (e) => {
      if (!e.touches || !e.touches[0]) return;
      // Avoid interfering with horizontal scrollable containers
      if (e.target && e.target.closest && e.target.closest(".tbl-wrap, .hm-wrap, .grass, .kanban, .quad")) {
        tx = null;
        return;
      }
      tx = e.touches[0].clientX;
      ty = e.touches[0].clientY;
    },
    { passive: true }
  );

  document.addEventListener(
    "touchend",
    (e) => {
      if (tx === null || typeof window === "undefined" || window.innerWidth > 640) return;
      const touch = e.changedTouches && e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - tx;
      const dy = touch.clientY - (ty ?? touch.clientY);
      tx = null;
      ty = null;
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.75) return;

      const order = MODULE_DEFINITIONS.filter((m) => store.isModuleEnabled(m.id)).map((m) => m.id);
      if (!order.length) return;
      const curIdx = order.indexOf(store.getState().currentTab);
      if (curIdx < 0) return;
      const nextIdx = dx < 0 ? Math.min(order.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
      if (nextIdx !== curIdx) onNavigate(order[nextIdx]);
    },
    { passive: true }
  );

  // Close mobile more-menu when clicking outside
  document.addEventListener("click", (e) => {
    const mm = document.getElementById("more-menu");
    if (mm && mm.classList.contains("open") && !e.target.closest("#more-menu") && !e.target.closest("#more-btn")) {
      mm.classList.remove("open");
    }
  });

  swipeBound = true;
}
