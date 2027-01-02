/**
 * Life Board OS — Shared Navigation Component (STEP 04)
 * - PC Left Sidebar: 도또 profile, Search, Quick Add, Favorites, Active Modules
 *   (#main-tabs + #sub-tabs), and honest '준비 중' Planned OS Modules (#planned-tabs)
 * - Mobile 5-Slot Bottom Dock: Today · Plan · ＋ · Life · Me (with Bottom Sheet sub-menus
 *   giving 100% access to every implemented module + honest planned module notices)
 * - Preserves STEP 02/03 DOM hooks (#main-tabs, #sub-tabs, #tab-indicator, #bottom-dock)
 */

import { APP_VERSION, MODULE_DEFINITIONS, PLANNED_SIDEBAR_MODULES } from "../js/config.js";
import { store } from "../js/state.js";
import { esc } from "../js/utils.js";
import { closeBottomSheet, openBottomSheet } from "./overlay.js";
import { openQuickAddSheet } from "./quick-add.js";

const TAB_ICONS = {
  today: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>',
  me: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c-4-3-8-6-8-11a8 8 0 0 1 16 0c0 5-4 8-8 11z"/></svg>',
  mandalart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16"/></svg>',
  insights: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  yearbook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 0 2 2h14"/></svg>',
  reflection: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16 4l4 4L8 20H4v-4L16 4z"/></svg>',
  vision: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2 5 5 .7-3.6 3.5.9 5L12 14.8 7.7 17.2l.9-5L5 8.7 10 8z"/></svg>',
  office: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h8v18M14 9h4a2 2 0 0 1 2 2v10M2 21h20"/></svg>',
  productivity: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  planner: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM5 9h14M8 2v4M16 2v4"/></svg>',
  manage: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v12H3zM9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  projects: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h7l2 2h9v11H3z"/></svg>',
  health: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
  finance: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  style: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l6 4 6-4 3 4-4 3v11H7V10L3 7z"/></svg>',
  academic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 10L12 5 2 10l10 5 10-5zM6 12v5c0 2 3 3 6 3s6-1 6-3v-5"/></svg>',
  knowledge: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  plan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM5 9h14M8 2v4M16 2v4M9 14h6"/></svg>',
  life: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9-4.3-4.1 5.9-.9z"/></svg>',
};

const MOBILE_GROUP_META = {
  plan: { title: "📋 Plan · 계획 & 실행" },
  life: { title: "🌿 Life · 인사이트 & 확장 영역" },
  me: { title: "💚 Me · 나 기록 & 설정" },
};

let swipeBound = false;
let navCallback = () => {};

function closeDrawers() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.remove("sidebar-drawer-open", "right-panel-drawer-open");
  const bd = document.getElementById("drawer-backdrop");
  if (bd) {
    bd.classList.remove("open");
    bd.setAttribute("aria-hidden", "true");
  }
}

export function openPlannedNotice(plannedId) {
  const item = PLANNED_SIDEBAR_MODULES.find((p) => p.id === plannedId);
  if (!item) return;
  const altMod = MODULE_DEFINITIONS.find((m) => m.id === item.existingTab);
  const altHtml =
    altMod && store.isModuleEnabled(altMod.id)
      ? `<button type="button" class="btn btn-pri" onclick="closeBottomSheet();switchTab('${esc(altMod.id)}')">현재 ${esc(altMod.fullLabel || altMod.label)} 화면으로 이동 →</button>`
      : "";

  openBottomSheet({
    title: `🚧 ${item.label} · 준비 중`,
    bodyHtml: `
      <div class="state-box" style="text-align:left;margin-bottom:12px;">
        <div class="state-box-title">${esc(item.label)} 모듈은 아직 구현 전(준비 중)입니다.</div>
        <div style="margin-top:4px;line-height:1.6;">${esc(item.note)}</div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn" onclick="closeBottomSheet()">닫기</button>
        ${altHtml}
      </div>`,
  });
}

export function openMobileGroupSheet(groupKey) {
  const meta = MOBILE_GROUP_META[groupKey];
  if (!meta) return;
  const enabled = store.getEnabledModules();
  const activeTab = store.getState().currentTab;
  const activeMods = enabled.filter((m) => m.mobileGroup === groupKey);
  const plannedMods = PLANNED_SIDEBAR_MODULES.filter((p) => p.mobileGroup === groupKey);

  const quickToolsHtml =
    groupKey === "me"
      ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <button type="button" class="btn" style="justify-content:center;" onclick="closeBottomSheet();openSearchOverlay()">🔍 통합 검색</button>
          <button type="button" class="btn" style="justify-content:center;" onclick="closeBottomSheet();openSyncStatusModal()">🔄 동기화 상태</button>
          <button type="button" class="btn" style="justify-content:center;" onclick="togglePrivacyMode();openMobileGroupSheet('me')">👁️ 개인정보 ${store.getState().prefs.privacyMode ? "켜짐" : "꺼짐"}</button>
          <button type="button" class="btn" style="justify-content:center;" onclick="toggleTheme()">◐ 다크/라이트</button>
        </div>`
      : "";

  const plannedHtml = plannedMods.length
    ? `<div style="margin-top:14px;">
        <div style="font-size:.73rem;font-weight:800;color:var(--muted);margin-bottom:6px;">준비 중 확장 모듈</div>
        <div class="mobile-menu-grid">
          ${plannedMods
            .map(
              (p) =>
                `<button type="button" class="mobile-menu-tile is-planned" aria-disabled="true" onclick="openPlannedNotice('${esc(p.id)}')">
                  <span>${esc(p.label)}</span>
                  <small>준비 중 (STEP 05+)</small>
                </button>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  openBottomSheet({
    title: meta.title,
    bodyHtml: `
      <div class="mobile-menu-grid">
        ${activeMods
          .map(
            (m) => `<button type="button" class="mobile-menu-tile ${m.id === activeTab ? "active" : ""}" data-tab="${esc(m.id)}" onclick="closeBottomSheet();switchTab('${esc(m.id)}')">
              <span>${esc(m.fullLabel || m.label)}</span>
              <small style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${esc(m.description)}</small>
            </button>`
          )
          .join("")}
      </div>
      ${plannedHtml}
      ${quickToolsHtml}`,
  });
}

function renderSidebarRow(mod) {
  const starred = store.isFavorite(mod.id);
  return `<div class="sidebar-item-row">
    <button type="button" class="tab-btn" data-tab="${mod.id}">${TAB_ICONS[mod.id] || ""}<span>${esc(mod.fullLabel || mod.label)}</span></button>
    <button type="button" class="fav-star-btn ${starred ? "starred" : ""}" aria-label="${esc(mod.label)} 즐겨찾기 ${starred ? "해제" : "추가"}" aria-pressed="${starred ? "true" : "false"}" onclick="toggleFavoriteModule('${esc(mod.id)}')">${starred ? "★" : "☆"}</button>
  </div>`;
}

export function renderNavigation(onNavigate) {
  if (typeof onNavigate === "function") navCallback = onNavigate;
  if (typeof document === "undefined") return;

  const enabled = store.getEnabledModules();
  const mainMods = enabled.filter((m) => m.group === "main");
  const subMods = enabled.filter((m) => m.group === "sub");

  // Favorites section
  const favIds = (store.getState().prefs.favorites || []).filter((id) => store.isModuleEnabled(id));
  const favSec = document.getElementById("favorites-section");
  const favNav = document.getElementById("favorites-nav");
  if (favSec && favNav) {
    if (favIds.length) {
      favSec.style.display = "flex";
      favNav.innerHTML = favIds
        .map((id) => MODULE_DEFINITIONS.find((m) => m.id === id))
        .filter(Boolean)
        .map(
          (m) =>
            `<button type="button" class="tab-btn" data-tab="${m.id}" style="width:100%;justify-content:flex-start;">${TAB_ICONS[m.id] || ""}<span>${esc(m.fullLabel || m.label)}</span></button>`
        )
        .join("");
    } else {
      favSec.style.display = "none";
      favNav.innerHTML = "";
    }
  }

  // Primary tabs (#main-tabs)
  const mainNav = document.getElementById("main-tabs");
  if (mainNav) {
    mainNav.innerHTML = mainMods.map(renderSidebarRow).join("") + '<span id="tab-indicator"></span>';
  }

  // Secondary tabs (#sub-tabs)
  const subNav = document.getElementById("sub-tabs");
  if (subNav) {
    subNav.innerHTML = subMods.map(renderSidebarRow).join("");
  }

  // Honest Planned OS Modules (#planned-tabs)
  const plannedNav = document.getElementById("planned-tabs");
  if (plannedNav) {
    plannedNav.innerHTML = PLANNED_SIDEBAR_MODULES.map(
      (p) => `<button type="button" class="planned-item" data-planned="${esc(p.id)}" aria-disabled="true" onclick="openPlannedNotice('${esc(p.id)}')">
        <span class="planned-item-left">${TAB_ICONS[p.id] || ""}<span>${esc(p.label)}</span></span>
        <span class="planned-badge">준비 중</span>
      </button>`
    ).join("");
  }

  // 5-Slot Mobile Fixed Bottom Dock: Today · Plan · ＋ · Life · Me
  const dock = document.getElementById("bottom-dock");
  if (dock) {
    dock.innerHTML = `
      <button type="button" data-dock-slot="today" data-tab="today">${TAB_ICONS.today}<span>Today</span></button>
      <button type="button" data-dock-slot="plan" id="dock-plan-btn">${TAB_ICONS.plan}<span>Plan</span></button>
      <button type="button" data-dock-slot="add" id="dock-add-btn" class="dock-add-btn" aria-label="빠른 기록 열기">＋</button>
      <button type="button" data-dock-slot="life" id="dock-life-btn">${TAB_ICONS.life}<span>Life</span></button>
      <button type="button" data-dock-slot="me" id="dock-me-btn">${TAB_ICONS.me}<span>Me</span></button>
    `;
  }

  document.querySelectorAll("#favorites-nav .tab-btn, #main-tabs .tab-btn, #sub-tabs .tab-btn, #bottom-dock button[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeDrawers();
      navCallback(btn.dataset.tab);
    });
  });

  const planBtn = document.getElementById("dock-plan-btn");
  if (planBtn) planBtn.addEventListener("click", () => openMobileGroupSheet("plan"));

  const addBtn = document.getElementById("dock-add-btn");
  if (addBtn) addBtn.addEventListener("click", () => openQuickAddSheet());

  const lifeBtn = document.getElementById("dock-life-btn");
  if (lifeBtn) lifeBtn.addEventListener("click", () => openMobileGroupSheet("life"));

  const meBtn = document.getElementById("dock-me-btn");
  if (meBtn) meBtn.addEventListener("click", () => openMobileGroupSheet("me"));

  updateActiveNav(store.getState().currentTab);
}

export function updateActiveNav(activeTab) {
  if (typeof document === "undefined") return;
  const state = store.getState();

  document.querySelectorAll(".tab-btn").forEach((b) => {
    const isAct = b.dataset.tab === activeTab;
    b.classList.toggle("active", isAct);
    b.setAttribute("aria-current", isAct ? "page" : "false");
  });

  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${activeTab}`));

  // Update topbar page title
  const activeDef = MODULE_DEFINITIONS.find((m) => m.id === activeTab);
  const topTitle = document.getElementById("topbar-page-title");
  if (topTitle && activeDef) {
    topTitle.textContent = activeDef.fullLabel || activeDef.label;
  }

  // Update 5-slot mobile dock active slot based on mobileGroup
  const activeMobileGroup = activeDef ? activeDef.mobileGroup : "today";
  document.querySelectorAll("#bottom-dock button[data-dock-slot]").forEach((btn) => {
    const slot = btn.dataset.dockSlot;
    btn.classList.toggle("active", slot === activeMobileGroup);
  });

  // Update #tab-indicator cleanly (visible for #main-tabs, opacity 0 for #sub-tabs)
  const mainTabs = document.getElementById("main-tabs");
  const ind = document.getElementById("tab-indicator");
  const actMain = mainTabs ? mainTabs.querySelector(".tab-btn.active") : null;
  if (ind) {
    if (actMain) {
      const row = actMain.closest(".sidebar-item-row") || actMain;
      ind.style.opacity = "1";
      ind.style.top = row.offsetTop + 6 + "px";
      ind.style.height = Math.max(18, row.offsetHeight - 12) + "px";
    } else {
      ind.style.opacity = "0";
      ind.style.height = "0px";
    }
  }

  // Update online status dots & connection pill
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  ["status-dot", "sidebar-status-dot"].forEach((id) => {
    const dot = document.getElementById(id);
    if (dot) {
      dot.className = "status-dot" + (online ? "" : " off");
      if (dot.parentElement) dot.parentElement.title = `${APP_VERSION} · ${online ? "온라인" : "오프라인"}`;
    }
  });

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
      if (e.target && e.target.closest && e.target.closest(".tbl-wrap, .hm-wrap, .grass, .kanban, .quad, .bottom-sheet, .modal, .search-dialog")) {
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
      if (Math.abs(dx) < 75 || Math.abs(dy) > Math.abs(dx) * 0.7) return;

      const order = MODULE_DEFINITIONS.filter((m) => store.isModuleEnabled(m.id)).map((m) => m.id);
      if (!order.length) return;
      const curIdx = order.indexOf(store.getState().currentTab);
      if (curIdx < 0) return;
      const nextIdx = dx < 0 ? Math.min(order.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
      if (nextIdx !== curIdx) onNavigate(order[nextIdx]);
    },
    { passive: true }
  );

  swipeBound = true;
}
