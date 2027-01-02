import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_PREFS,
  FONT_SIZE_OPTIONS,
  MODULE_DEFINITIONS,
  PLANNED_SIDEBAR_MODULES,
  TODAY_DEFAULT_CARD_ORDER,
} from "../../js/config.js";
import { createStore } from "../../js/state.js";
import {
  renderChartCard,
  renderEmptyState,
  renderErrorState,
  renderFilterChips,
  renderGenericTable,
  renderKpiCard,
  renderProgressCard,
  renderSkeletonLoader,
} from "../../components/cards.js";
import { renderHabitGrid, renderMiniCalendar, renderWeeklyTimeline } from "../../components/calendar.js";
import { renderKanbanBoard } from "../../components/kanban.js";
import { buildSearchIndex } from "../../components/search-overlay.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function createMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

test("Fixed v3.7 4-color palette is preserved in css/tokens.css without indigo default override", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/tokens.css"), "utf8");
  assert.ok(css.includes("--peach: #FFC6AC;"), "Must preserve #FFC6AC");
  assert.ok(css.includes("--cream: #FFF6DC;"), "Must preserve #FFF6DC");
  assert.ok(css.includes("--sage: #C4C1A4;"), "Must preserve #C4C1A4");
  assert.ok(css.includes("--gray: #9E9FA5;"), "Must preserve #9E9FA5");
  assert.ok(!css.includes("#4f46e5") && !css.includes("#6366f1"), "Default tokens must not use indigo");
  assert.equal(DEFAULT_PREFS.moodDynamicTheme, false, "Fixed v3.7 theme must be active by default");
});

test("Shared UI components render accessible markup (KPI, Progress, Chart, Filter Chips, Skeleton, Empty, Error, Mobile Table)", () => {
  const kpi = renderKpiCard({ label: "오늘 기록", value: "3건", sub: "누적 10건", sensitive: true });
  assert.ok(kpi.includes("kpi-card") && kpi.includes('data-sensitive="true"') && kpi.includes("3건"));

  const prog = renderProgressCard({ title: "연간 진행률", value: 42, max: 100 });
  assert.ok(prog.includes('role="progressbar"') && prog.includes('aria-valuenow="42"'));

  const chart = renderChartCard({ title: "주간 차트", period: "7일", chartHtml: "<svg></svg>", legendItems: [{ label: "Me", value: 10 }] });
  assert.ok(chart.includes("chart-card") && chart.includes("주간 차트") && chart.includes("Me"));

  const chips = renderFilterChips({
    items: [
      { id: "all", label: "전체", count: 5 },
      { id: "health", label: "건강", count: 2 },
    ],
    activeId: "health",
    onClickBuilder: (id) => `setFilter('${id}')`,
  });
  assert.ok(chips.includes('aria-pressed="true"') && chips.includes("filter-chip active"));

  const skel = renderSkeletonLoader({ rows: 3 });
  assert.equal((skel.match(/class="skel"/g) || []).length, 3);

  const empty = renderEmptyState({ title: "비어 있음", description: "기록을 추가하세요" });
  assert.ok(empty.includes("state-empty") && empty.includes("비어 있음"));

  const err = renderErrorState({ title: "오류", message: "네트워크 실패", retryOnClick: "retry()" });
  assert.ok(err.includes('role="alert"') && err.includes("다시 시도"));

  const tbl = renderGenericTable([{ ProjectName: "테스트", Status: "진행 중" }]);
  assert.ok(tbl.includes("tbl-cards") && tbl.includes('data-label="ProjectName"'));
});

test("Calendar, Habit Grid, Weekly Timeline, and Kanban components render cleanly", () => {
  const cal = renderMiniCalendar({
    yearMonth: "2027-01",
    selectedDate: "2027-01-02",
    markedDates: { "2027-01-02": 3 },
    now: new Date("2027-01-02T03:00:00Z"),
  });
  assert.ok(cal.includes("2027년 1월") && cal.includes("mini-cal-dot") && cal.includes("is-selected"));

  const grid = renderHabitGrid({
    habits: [{ id: "h1", name: "물 마시기", cycle: "매일", streak: 3, total: 10 }],
    history: [{ date: "2027-01-02", habit: "물 마시기", status: "달성" }],
    now: new Date("2027-01-02T03:00:00Z"),
  });
  assert.ok(grid.includes("habit-grid-row") && grid.includes("habit-day-cell done") && grid.includes("물 마시기"));

  const tl = renderWeeklyTimeline({
    items: [{ date: "2027-01-02", time: "09:30", title: "아침 산책" }],
    now: new Date("2027-01-02T03:00:00Z"),
  });
  assert.ok(tl.includes("weekly-tl") && tl.includes("아침 산책"));

  const kb = renderKanbanBoard({
    stages: ["Ideas", "In the works", "Your review"],
    items: [{ t: "테스트 포스트", s: 0 }],
    highlightStageIndex: 2,
  });
  assert.ok(kb.includes("kanban-col") && kb.includes("테스트 포스트") && kb.includes("kanban-col review"));
});

test("Store personalization: card reorder, card hide/restore, favorites, recent inputs, font/privacy/reducedMotion", () => {
  const mem = createMemStorage();
  const s = createStore(mem);

  // Card reorder
  const initialOrder = [...s.getState().prefs.todayCardOrder];
  assert.deepEqual(initialOrder, TODAY_DEFAULT_CARD_ORDER);
  s.moveTodayCard(initialOrder[1], -1);
  assert.equal(s.getState().prefs.todayCardOrder[0], initialOrder[1]);

  // Card hide & restore
  s.setTodayCardHidden("grass", true);
  assert.ok(s.getState().prefs.hiddenTodayCards.includes("grass"));
  s.setTodayCardHidden("grass", false);
  assert.ok(!s.getState().prefs.hiddenTodayCards.includes("grass"));

  // Favorites
  s.toggleFavorite("insights");
  assert.equal(s.isFavorite("insights"), true);
  s.toggleFavorite("insights");
  assert.equal(s.isFavorite("insights"), false);

  // Recent inputs (dedup + max 8 + clear on reset)
  s.addRecentInput("산책 30분", "건강");
  s.addRecentInput("논문 읽기", "직업");
  s.addRecentInput("산책 30분", "건강");
  assert.equal(s.getState().recentInputs.length, 2);
  assert.equal(s.getState().recentInputs[0].text, "산책 30분");
  s.resetLocalData();
  assert.equal(s.getState().recentInputs.length, 0);

  // Accessibility prefs persist across reload
  s.savePrefs({ fontSize: "lg", privacyMode: true, reducedMotion: true, rightPanelOpen: false });
  const reloaded = createStore(mem);
  assert.equal(reloaded.getState().prefs.fontSize, "lg");
  assert.equal(reloaded.getState().prefs.privacyMode, true);
  assert.equal(reloaded.getState().prefs.reducedMotion, true);
  assert.equal(reloaded.getState().prefs.rightPanelOpen, false);
  assert.equal(FONT_SIZE_OPTIONS.length, 4);
});

test("All 11 existing modules map cleanly to 5-slot mobile groups and planned modules stay honestly marked", () => {
  const validGroups = new Set(["today", "plan", "life", "me"]);
  assert.equal(MODULE_DEFINITIONS.length, 11);
  for (const mod of MODULE_DEFINITIONS) {
    assert.ok(validGroups.has(mod.mobileGroup), `Module ${mod.id} missing valid mobileGroup`);
  }
  const plannedIds = PLANNED_SIDEBAR_MODULES.map((p) => p.id);
  for (const reqId of ["tasks", "projects", "health", "finance", "style", "academic", "knowledge"]) {
    assert.ok(plannedIds.includes(reqId), `Sidebar missing planned module: ${reqId}`);
  }
  for (const p of PLANNED_SIDEBAR_MODULES) {
    assert.equal(p.status, "planned");
  }

  const hits = buildSearchIndex("Finance", {
    cache: { Goals: [], Activities: [], Emotions: [], Projects: [] },
    habitState: { habits: [] },
  });
  assert.ok(hits.some((h) => h.type === "준비 중" && h.title.includes("Finance")));
});
