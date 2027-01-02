/**
 * Life Board OS — Collapsible PC Right Panel Component (STEP 04)
 * Displays Mini Calendar, Progress Card, Today's Habits, Upcoming Schedule,
 * and a Contextual Summary Card using real live store data (zero fake data).
 */

import { DATA_SOURCES } from "../js/data-registry.js";
import { computeHabitDaySummary, computeVaultSummary } from "../js/productivity-engine.js";
import { store } from "../js/state.js";
import { computeSyncStatus } from "../js/sync-state.js";
import { esc, formatDate, formatMinutes, getDateParts, localDateStr, pctOf } from "../js/utils.js";
import { renderMiniCalendar } from "./calendar.js";
import { renderProgressCard } from "./cards.js";

function buildMarkedDates(state) {
  const map = {};
  [...(state.cache.Activities || []), ...(state.cache.Emotions || [])].forEach((r) => {
    const d = String((r && r.Date) || "").slice(0, 10);
    if (d) map[d] = (map[d] || 0) + 1;
  });
  return map;
}

function buildContextSummary(state, today) {
  const tab = state.currentTab;
  const goals = state.cache.Goals || [];
  const acts = state.cache.Activities || [];
  const emos = state.cache.Emotions || [];
  const syncSnap = computeSyncStatus(state);

  if (tab === "productivity") {
    const v = computeVaultSummary(state, today);
    return {
      title: "🗃️ Productivity 요약",
      body: `<div style="font-size:.78rem;line-height:1.6;">오늘 업무 <strong>${v.tasks.completed}/${v.tasks.total}</strong> · 지연 <strong>${v.overdue}건</strong><br/>오늘 습관 <strong>${v.habits.done}/${v.habits.total}</strong> · 집중 <strong>${formatMinutes(v.focusMinutes) || "0분"}</strong> · 활성 프로젝트 <strong>${v.activeProjects}개</strong></div>`,
    };
  }
  if (tab === "mandalart") {
    const done = goals.filter((g) => pctOf(g) >= 100).length;
    return {
      title: "🎯 목표 요약",
      body: `<div style="font-size:.78rem;line-height:1.6;">전체 목표 <strong>${goals.length}개</strong> 중 완료 <strong>${done}개</strong><br/>평균 달성률 <strong>${goals.length ? Math.round(goals.reduce((s, g) => s + pctOf(g), 0) / goals.length) : 0}%</strong></div>`,
    };
  }
  if (tab === "settings") {
    return {
      title: "📚 통합 데이터 원본",
      body: `<div style="font-size:.78rem;line-height:1.6;">등록 원본 <strong>${DATA_SOURCES.length}개</strong> · 동기화 <strong>${esc(syncSnap.label)}</strong><br/>대기열 ${syncSnap.pendingCount}건 · 충돌 ${syncSnap.conflictCount}건</div>`,
    };
  }
  if (tab === "me") {
    return {
      title: "💚 Me 요약",
      body: `<div style="font-size:.78rem;line-height:1.6;">활동 로그 <strong>${acts.length}건</strong> · 감정 로그 <strong>${emos.length}건</strong><br/>최근 선택 기분: <span data-sensitive="true">${esc((state.selectedMoods || []).slice(0, 2).join(", "))}</span></div>`,
    };
  }
  return {
    title: "📌 관련 요약",
    body: `<div style="font-size:.78rem;line-height:1.6;">
      동기화: <strong>${esc(syncSnap.label)}</strong> · 대기열 <strong>${syncSnap.pendingCount}건</strong><br/>
      누적 활동 <strong>${acts.length}건</strong> · 감정 <strong>${emos.length}건</strong>
    </div>`,
  };
}

export function renderRightPanel() {
  if (typeof document === "undefined") return;
  const host = document.getElementById("right-panel-body");
  if (!host) return;

  const state = store.getState();
  const tz = state.prefs.timezone || "Asia/Seoul";
  const today = localDateStr(new Date(), tz);
  const parts = getDateParts(new Date(), tz);
  const curYear = Number(parts.year);
  const y0 = Date.UTC(curYear, 0, 1);
  const y1 = Date.UTC(curYear + 1, 0, 1);
  const nowUtc = Date.UTC(curYear, Number(parts.month) - 1, Number(parts.day));
  const yearPct = Math.max(0, Math.min(100, Math.round(((nowUtc - y0) / (y1 - y0)) * 100)));

  const markedDates = buildMarkedDates(state);
  const selectedDate = state.rightSelectedDate || today;
  const selectedRecords = [...(state.cache.Activities || []), ...(state.cache.Emotions || [])]
    .filter((r) => String(r.Date || "").slice(0, 10) === selectedDate)
    .slice(0, 3);

  const goals = state.cache.Goals || [];
  const mandaAvg = goals.length ? Math.round(goals.reduce((s, g) => s + pctOf(g), 0) / goals.length) : 0;

  // STEP 06: shared Productivity engine → identical numbers to Today KPI / Productivity Vault
  const habitSummary = computeHabitDaySummary(state, today);
  const activeHabits = habitSummary.rows.filter((r) => r.relevant);
  const todayDoneHabits = activeHabits.filter((r) => r.state === "done");

  // Upcoming scheduled entries (future-dated activities)
  const upcoming = (state.cache.Activities || [])
    .filter((a) => String(a.Date || "").slice(0, 10) > today)
    .sort((a, b) => String(a.Date).localeCompare(String(b.Date)))
    .slice(0, 4);

  const ctx = buildContextSummary(state, today);

  host.innerHTML = `
    <div class="rp-card">
      <div class="rp-card-hd">
        <span>📅 미니 캘린더</span>
        <button type="button" class="btn btn-sm" style="min-height:26px;padding:2px 7px;font-size:.69rem;" onclick="selectRightCalendarDate('${today}')">오늘</button>
      </div>
      ${renderMiniCalendar({
        yearMonth: state.rightCalendarMonth || today.slice(0, 7),
        selectedDate,
        markedDates,
        timeZone: tz,
      })}
      <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);font-size:.74rem;">
        <div style="font-weight:800;color:var(--muted);margin-bottom:4px;">${esc(formatDate(selectedDate))} 기록 (${markedDates[selectedDate] || 0}건)</div>
        ${
          selectedRecords.length
            ? selectedRecords
                .map(
                  (r) =>
                    `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:2px;" data-sensitive="true">• ${esc(r.Action || r.MoodAfter || r.Thought || "기록")}</div>`
                )
                .join("")
            : '<div style="color:var(--muted);">선택한 날짜에 기록이 없습니다.</div>'
        }
      </div>
    </div>

    <div class="rp-card" style="padding:0;border:none;background:transparent;">
      ${renderProgressCard({
        title: `📊 ${curYear} 진행률 · 만다라트`,
        value: mandaAvg,
        max: 100,
        metaText: `목표 ${mandaAvg}%`,
        sub: `${curYear}년 경과 ${yearPct}% · 목표 ${goals.length}개`,
      })}
    </div>

    <div class="rp-card">
      <div class="rp-card-hd">
        <span>🌱 오늘의 습관</span>
        <span class="badge" data-rp-habits="${habitSummary.done}/${habitSummary.total}">${habitSummary.done}/${habitSummary.total}</span>
      </div>
      ${
        activeHabits.length
          ? activeHabits
              .slice(0, 4)
              .map((h) => {
                const done = h.state === "done";
                return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 0;font-size:.77rem;border-top:1px dashed var(--border);">
                  <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${done ? "✅" : "○"} ${esc(h.name)}</span>
                  <button type="button" class="btn btn-sm ${done ? "btn-pri" : ""}" style="min-height:26px;padding:2px 7px;font-size:.69rem;" onclick="habitCheckin('${esc(h.id)}','달성')">${done ? "완료" : "체크"}</button>
                </div>`;
              })
              .join("")
          : '<div style="font-size:.75rem;color:var(--muted);">동기화 후 진행 중인 습관이 표시됩니다.</div>'
      }
    </div>

    <div class="rp-card">
      <div class="rp-card-hd">
        <span>🗓 예정 일정</span>
        <button type="button" class="btn btn-sm" style="min-height:26px;padding:2px 7px;font-size:.69rem;" onclick="openQuickAddSheet()">＋</button>
      </div>
      ${
        upcoming.length
          ? upcoming
              .map(
                (u) => `<div style="padding:5px 0;border-top:1px dashed var(--border);font-size:.76rem;">
                  <div style="font-weight:800;color:var(--pri);font-size:.7rem;">${esc(formatDate(String(u.Date).slice(0, 10)))} ${esc(u.Time || "")}</div>
                  <div data-sensitive="true">${esc(u.Action || "")}</div>
                </div>`
              )
              .join("")
          : '<div style="font-size:.75rem;color:var(--muted);">예정된 기록이 없습니다. Quick Add에서 미래 날짜를 선택하면 여기에 표시됩니다.</div>'
      }
    </div>

    <div class="rp-card">
      <div class="rp-card-hd"><span>${ctx.title}</span></div>
      ${ctx.body}
    </div>`;
}

export function shiftRightCalendarMonth(delta) {
  const state = store.getState();
  const base = state.rightCalendarMonth || localDateStr().slice(0, 7);
  const [y, m] = base.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  state.rightCalendarMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  store.persistUiState();
  renderRightPanel();
}

export function selectRightCalendarDate(dateStr) {
  const state = store.getState();
  state.rightSelectedDate = dateStr;
  state.rightCalendarMonth = String(dateStr).slice(0, 7);
  store.persistUiState();
  renderRightPanel();
}
