/**
 * Life Board OS — Unified Search Overlay (Command Palette, STEP 04)
 * Searches across active modules, planned modules (honestly labeled), Goals,
 * Activities, Emotions, Reflections, Projects, Vision, and Habits.
 */

import { MODULE_DEFINITIONS, PLANNED_SIDEBAR_MODULES } from "../js/config.js";
import { store } from "../js/state.js";
import { esc } from "../js/utils.js";
import { toast } from "./toast.js";

let bound = false;
let currentResults = [];
let activeIdx = 0;
let onNavigateCallback = () => {};
let lastFocusEl = null;

export function buildSearchIndex(query = "", state = store.getState()) {
  const q = String(query || "").trim().toLowerCase();
  const hits = [];

  // 1. Active Modules
  for (const mod of MODULE_DEFINITIONS) {
    if (!store.isModuleEnabled(mod.id)) continue;
    const hay = `${mod.label} ${mod.fullLabel || ""} ${mod.id} ${mod.description}`.toLowerCase();
    if (!q || hay.includes(q)) {
      hits.push({
        type: "화면",
        title: mod.fullLabel || mod.label,
        subtitle: mod.description,
        action: { kind: "tab", tab: mod.id },
      });
    }
  }

  // 2. Planned Modules (honestly tagged as 준비 중)
  for (const p of PLANNED_SIDEBAR_MODULES) {
    const hay = `${p.label} ${p.id} ${p.note} 준비 중`.toLowerCase();
    if (q && hay.includes(q)) {
      hits.push({
        type: "준비 중",
        title: `${p.label} (준비 중)`,
        subtitle: p.note,
        action: { kind: "planned", id: p.id, label: p.label, note: p.note, existingTab: p.existingTab },
      });
    }
  }

  if (!q) return hits.slice(0, 12);

  // 3. Goals
  (state.cache.Goals || []).forEach((g) => {
    const title = String(g.InitialGoal_2027 || g.GoalID || "");
    const theme = String(g.Theme || "");
    if (`${title} ${theme}`.toLowerCase().includes(q)) {
      hits.push({
        type: "목표",
        title,
        subtitle: `${theme} · 진행률 ${Math.round(Number(g.Progress || 0))}%`,
        sensitive: true,
        action: { kind: "tab", tab: "mandalart" },
      });
    }
  });

  // 4. Activities
  (state.cache.Activities || []).forEach((a) => {
    const title = String(a.Action || "");
    const date = String(a.Date || "").slice(0, 10);
    if (`${title} ${a.Theme || ""} ${date}`.toLowerCase().includes(q)) {
      hits.push({
        type: "활동",
        title,
        subtitle: `${date} ${a.Time || ""} · ${a.Theme || a.Category || "미분류"}`,
        sensitive: true,
        action: { kind: "tab", tab: "me", sub: "Activities" },
      });
    }
  });

  // 5. Emotions
  (state.cache.Emotions || []).forEach((e) => {
    const title = String(e.MoodAfter || e.Thought || "");
    const date = String(e.Date || "").slice(0, 10);
    if (`${title} ${e.Thought || ""} ${date}`.toLowerCase().includes(q)) {
      hits.push({
        type: "감정",
        title: title || "감정 기록",
        subtitle: `${date} · 만족도 ★${e.Satisfaction || "-"}`,
        sensitive: true,
        action: { kind: "tab", tab: "me", sub: "Emotions" },
      });
    }
  });

  // 6. Habits
  (state.habitState.habits || []).forEach((h) => {
    if (`${h.name || ""} ${h.cycle || ""}`.toLowerCase().includes(q)) {
      hits.push({
        type: "습관",
        title: h.name,
        subtitle: `${h.cycle || "매일"} · 연속 ${h.streak || 0}일`,
        action: { kind: "tab", tab: "today" },
      });
    }
  });

  // 7. Projects
  (state.cache.Projects || []).forEach((p) => {
    const txt = Object.values(p || {}).join(" ");
    if (txt.toLowerCase().includes(q)) {
      hits.push({
        type: "프로젝트",
        title: String(p.ProjectName || p.Name || p.Title || Object.values(p)[0] || "프로젝트"),
        subtitle: "Manage > Projects",
        sensitive: true,
        action: { kind: "tab", tab: "manage", sub: "Projects" },
      });
    }
  });

  return hits.slice(0, 20);
}

function renderResults(query) {
  const listEl = document.getElementById("search-results");
  if (!listEl) return;
  currentResults = buildSearchIndex(query, store.getState());
  activeIdx = Math.min(activeIdx, Math.max(0, currentResults.length - 1));

  if (!currentResults.length) {
    listEl.innerHTML = `<div class="state-box" style="padding:18px;">
      <div class="state-box-title">검색 결과가 없습니다.</div>
      <div>다른 키워드로 검색해 보세요. (화면, 목표, 활동, 감정, 습관, 프로젝트)</div>
    </div>`;
    return;
  }

  listEl.innerHTML = currentResults
    .map(
      (item, idx) => `<button type="button" class="search-result-item ${idx === activeIdx ? "is-active" : ""}" data-search-idx="${idx}">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:800;font-size:.86rem;"${item.sensitive ? ' data-sensitive="true"' : ""}>${esc(item.title)}</div>
          <div style="font-size:.73rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"${item.sensitive ? ' data-sensitive="true"' : ""}>${esc(item.subtitle || "")}</div>
        </div>
        <span class="pill ${item.type === "준비 중" ? "p-gray" : "p-pri"}">${esc(item.type)}</span>
      </button>`
    )
    .join("");

  listEl.querySelectorAll(".search-result-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      executeResult(Number(btn.dataset.searchIdx));
    });
  });
}

function executeResult(idx) {
  const item = currentResults[idx];
  if (!item) return;
  closeSearchOverlay();
  if (item.action.kind === "tab") {
    onNavigateCallback(item.action.tab, { sub: item.action.sub || "" });
  } else if (item.action.kind === "planned") {
    toast(`🚧 ${item.action.label}: 준비 중입니다.`, "info");
  }
}

export function initSearchOverlay(onNavigate) {
  if (typeof onNavigate === "function") onNavigateCallback = onNavigate;
  if (typeof document === "undefined" || bound) return;

  const bg = document.getElementById("search-overlay-bg");
  const inp = document.getElementById("search-overlay-input");

  if (bg) {
    bg.addEventListener("click", (e) => {
      if (e.target === bg) closeSearchOverlay();
    });
  }

  if (inp) {
    inp.addEventListener("input", () => {
      activeIdx = 0;
      renderResults(inp.value);
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (currentResults.length) {
          activeIdx = (activeIdx + 1) % currentResults.length;
          renderResults(inp.value);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (currentResults.length) {
          activeIdx = (activeIdx - 1 + currentResults.length) % currentResults.length;
          renderResults(inp.value);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeResult(activeIdx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSearchOverlay();
      }
    });
  }

  bound = true;
}

export function isSearchOverlayOpen() {
  if (typeof document === "undefined") return false;
  const bg = document.getElementById("search-overlay-bg");
  return Boolean(bg && bg.classList.contains("open"));
}

export function openSearchOverlay() {
  if (typeof document === "undefined") return;
  lastFocusEl = document.activeElement;
  const bg = document.getElementById("search-overlay-bg");
  const inp = document.getElementById("search-overlay-input");
  if (!bg) return;
  bg.classList.add("open");
  bg.setAttribute("aria-hidden", "false");
  activeIdx = 0;
  if (inp) {
    inp.value = "";
    renderResults("");
    inp.focus();
  }
}

export function closeSearchOverlay() {
  if (typeof document === "undefined") return;
  const bg = document.getElementById("search-overlay-bg");
  if (bg) {
    bg.classList.remove("open");
    bg.setAttribute("aria-hidden", "true");
  }
  if (lastFocusEl && typeof lastFocusEl.focus === "function" && document.contains(lastFocusEl)) {
    lastFocusEl.focus();
    lastFocusEl = null;
  }
}
