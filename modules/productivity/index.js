/**
 * Life Board OS — Productivity Vault (STEP 06)
 * Habits · Task Manager · Project Manager · Pomodoro/Time Tracker · Daily Review
 *
 * Every write goes to real Data Source Registry sources through the unified API
 * (health.habits / health.checkins / productivity.habit_settings / activities / projects).
 * Nothing is faked: failures are reported and never shown as saved.
 */

import { LS_FOCUS_TIMER, LS_PRODUCTIVITY_UI, LS_REVIEWED } from "../../js/config.js";
import {
  HABIT_DAY_LABEL,
  HEATMAP_STYLES,
  KANBAN_COLUMNS,
  LIFE_AREAS,
  MATRIX_QUADRANTS,
  PRIORITIES,
  RECURRENCE_OPTIONS,
  REVIEW_DECISIONS,
  TASK_STATUS_LABEL,
  TASK_TABS,
  TIMER_PRESETS,
  addDays,
  buildCheckinMemoSafe,
  buildCycleText,
  buildReviewPatch,
  buildReviewQueue,
  buildTaskPatch,
  classifyMatrix,
  computeFocusMinutes,
  computeHabitCards,
  computeProjectStats,
  computeTaskTabCounts,
  computeVaultSummary,
  createIdleTimer,
  daysInMonth,
  diffDays,
  elapsedMs,
  encodeSessionEnv,
  encodeTaskMeta,
  finalizeTimer,
  formatClock,
  habitSettingRecords,
  isFocusSessionRow,
  isIncompleteStatus,
  isTaskOverdue,
  isTimerDue,
  monthKeyOf,
  nextRecurrenceDate,
  normalizeTasks,
  parseTaskMeta,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
  taskInTab,
  weekdayKo,
  weekdayOf,
} from "../../js/productivity-engine.js";
import { loadJson, saveJson } from "../../js/storage.js";
import { store } from "../../js/state.js";
import { unifiedArchiveRecord, unifiedCreateRecord, unifiedListRecords, unifiedUpdateRecord } from "../../js/unified-client.js";
import { esc, formatMinutes, genUUID, localDateStr, nowTimeStr } from "../../js/utils.js";
import { closeModal, openModal } from "../../components/modal.js";
import { showUndoBanner } from "../../components/overlay.js";
import { toast } from "../../components/toast.js";

const SECTIONS = [
  { id: "habits", label: "🌱 Habits" },
  { id: "tasks", label: "✅ Tasks" },
  { id: "projects", label: "📁 Projects" },
  { id: "focus", label: "⏱ Focus" },
  { id: "review", label: "🌙 Daily Review" },
];
const WEEK_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
const HEX = /^#[0-9a-fA-F]{6}$/;
const HABIT_ICONS = ["🌱", "💧", "🏃", "📚", "🧘", "💪", "🍎", "😴", "✍️", "🦵"];

let busy = false;

/* ------------------------------------------------------------------ */
/* UI state                                                            */
/* ------------------------------------------------------------------ */

function uiState() {
  return {
    section: "habits",
    taskTab: "today",
    taskView: "list",
    showArchivedHabits: false,
    calMonth: "",
    ...(loadJson(LS_PRODUCTIVITY_UI, {}) || {}),
  };
}

function saveUi(patch) {
  saveJson(LS_PRODUCTIVITY_UI, { ...uiState(), ...patch });
}

function currentSection() {
  const st = store.getState();
  const sub = st.productivitySubTab;
  if (sub && SECTIONS.some((s) => s.id === sub)) {
    if (uiState().section !== sub) saveUi({ section: sub });
    return sub;
  }
  return uiState().section;
}

function tz() {
  const prefs = store.getState().prefs;
  return (prefs && prefs.timezone) || "Asia/Seoul";
}

function dateToday() {
  return store.getTodayDate();
}

function refreshOthers() {
  if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
}

function rerender() {
  renderProductivity();
  refreshOthers();
}

function requireConnection() {
  if (!store.isConfigured()) {
    toast("🔌 백엔드 연결 후 저장할 수 있습니다. (가짜 저장은 하지 않습니다)", "warn");
    return false;
  }
  return true;
}

async function guarded(fn) {
  if (busy) return false;
  busy = true;
  try {
    return await fn();
  } catch (err) {
    toast(`❌ 저장 실패: ${(err && err.message) || err}`, "error");
    return false;
  } finally {
    busy = false;
  }
}

function v(id) {
  const el = document.getElementById(id);
  return el ? String(el.value ?? "").trim() : "";
}
function chk(id) {
  const el = document.getElementById(id);
  return Boolean(el && el.checked);
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function pill(text, cls = "p-gray", extra = "") {
  return `<span class="pill ${cls}" ${extra}>${esc(text)}</span>`;
}

function pct(r) {
  return r === null || r === undefined ? "–" : `${Math.round(r * 100)}%`;
}

function progressText(p) {
  return p.required === null ? "해당 없음" : `${p.done}/${p.required} (${pct(p.ratio)})`;
}

function vaultHeader(state, date) {
  const s = computeVaultSummary(state, date);
  const cell = (k, label, val, sub = "") =>
    `<div class="stat" data-vault-kpi="${k}"><div class="stat-k">${label}</div><div class="stat-v" data-vault-value="${k}">${val}</div>${sub ? `<div class="stat-s">${sub}</div>` : ""}</div>`;
  const habitVal = s.habits.total ? `${s.habits.done}/${s.habits.total}` : "예정 없음";
  const taskVal = s.tasks.total ? `${s.tasks.completed}/${s.tasks.total}` : "없음";
  return `<div class="stat-grid" id="vault-summary" style="margin-bottom:12px;">
    ${cell("habits", "오늘 습관", habitVal, "완료/예정")}
    ${cell("tasks", "오늘 업무", taskVal, "완료/전체")}
    ${cell("focus", "집중 시간", formatMinutes(s.focusMinutes) || "0분", "Today와 동일 기준")}
    ${cell("overdue", "지연 업무", String(s.overdue), "마감 지남·미완료")}
    ${cell("projects", "진행 중 프로젝트", String(s.activeProjects), "")}
  </div>`;
}

function habitHeatmap(card) {
  const style = card.cfg.heatmapStyle;
  const color = HEX.test(card.cfg.color) ? card.cfg.color : "var(--ok)";
  const radius = style === "round" ? "50%" : style === "dot" ? "50%" : "3px";
  const size = style === "dot" ? 10 : 16;
  const firstWd = (weekdayOf(card.heatmap[0].date) + 6) % 7;
  const palette = {
    done: `background:${color};border:1px solid ${color};`,
    partial: "background:var(--warn-bg);border:1px solid var(--warn);",
    skipped: "background:var(--gray);border:1px solid var(--gray);opacity:.7;",
    rest: "background:var(--sage);border:1px solid var(--sage);opacity:.6;",
    scheduled: "background:var(--card);border:1px solid var(--pri);",
    unrecorded: "background:var(--dan-bg);border:1px dashed var(--dan);",
    missed: "background:var(--dan);border:1px solid var(--dan);",
    free: "background:transparent;border:1px dotted var(--border-strong);",
    off: "background:transparent;border:1px solid transparent;",
    outside: "background:transparent;border:1px solid transparent;opacity:.4;",
  };
  const blanks = Array.from({ length: firstWd }, () => `<span style="width:${size}px;height:${size}px;"></span>`).join("");
  const cells = card.heatmap
    .map(
      (c) =>
        `<span class="hm-cell" data-hm-date="${c.date}" data-hm-state="${c.state}" role="img" aria-label="${c.date} ${esc(HABIT_DAY_LABEL[c.state] || c.state)}" title="${c.date} · ${esc(HABIT_DAY_LABEL[c.state] || c.state)}" style="display:inline-block;width:${size}px;height:${size}px;border-radius:${radius};${palette[c.state] || ""}"></span>`
    )
    .join("");
  return `<div class="habit-heatmap" data-heatmap-style="${style}" style="display:grid;grid-template-columns:repeat(7,${size}px);gap:3px;margin:6px 0;">${blanks}${cells}</div>
    <div style="font-size:.66rem;color:var(--muted);display:grid;grid-template-columns:repeat(7,${size}px);gap:3px;">${WEEK_LABELS.map((w) => `<span style="text-align:center;">${w}</span>`).join("")}</div>`;
}

function habitCardHtml(card, today) {
  const st = card.today.state;
  const stCls = st === "done" ? "p-ok" : st === "missed" || st === "unrecorded" ? "p-warn" : st === "rest" || st === "skipped" ? "p-gray" : "p-pri";
  const icon = card.cfg.icon || "🌱";
  const accent = HEX.test(card.cfg.color) ? card.cfg.color : "var(--ok)";
  const freqText =
    card.cfg.freq === "weekly_n"
      ? `주 ${card.cfg.n}회`
      : card.cfg.freq === "monthly_n"
        ? `월 ${card.cfg.n}회`
        : card.cfg.freq === "weekdays"
          ? card.cfg.weekdays.map((d) => weekdayKo(addDays("2027-01-03", d))).join("·")
          : "매일";
  const goals = [];
  if (card.cfg.targetQty) goals.push(`목표 ${card.cfg.targetQty}${card.cfg.targetUnit || ""}`);
  if (card.cfg.targetMinutes) goals.push(`목표 ${card.cfg.targetMinutes}분`);
  if (card.cfg.condition) goals.push(`조건: ${card.cfg.condition}`);
  if (card.cfg.autoRule === "workout") goals.push("🏋️ 운동 기록 시 자동 완료");
  if (card.cfg.archived) goals.push("보관됨");
  const auto = card.today.autoCompleted;
  const doneDisabled = st === "done" && !(card.cfg.targetQty || card.cfg.targetMinutes);
  const idE = esc(card.id);
  return `<div class="card habit-card" data-habit-id="${idE}" data-habit-name="${esc(card.name)}" data-habit-state="${st}" style="border-left:4px solid ${accent};">
    <div class="card-hd">
      <span>${esc(icon)} ${esc(card.name)}</span>
      <span class="card-hd-actions">${pill(card.today.label + (auto ? " (자동)" : ""), stCls, 'data-k="today-state"')}</span>
    </div>
    <div style="font-size:.74rem;color:var(--muted);margin-bottom:6px;">${esc(freqText)}${goals.length ? " · " + goals.map(esc).join(" · ") : ""}${card.cfg.startDate ? ` · ${card.cfg.startDate}~${card.cfg.endDate || "계속"}` : ""}</div>
    <div class="stat-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(96px,100%),1fr));gap:6px;">
      <div class="stat"><div class="stat-k">오늘 기록</div><div class="stat-v" data-k="today-count">${card.today.entryCount}</div>${card.today.qty ? `<div class="stat-s">수량 ${card.today.qty}${esc(card.cfg.targetUnit)}</div>` : ""}</div>
      <div class="stat"><div class="stat-k">이번 주</div><div class="stat-v" data-k="week" style="font-size:.95rem;">${progressText(card.week)}</div></div>
      <div class="stat"><div class="stat-k">이번 달</div><div class="stat-v" data-k="month" style="font-size:.95rem;">${progressText(card.month)}</div></div>
      <div class="stat"><div class="stat-k">올해 누적</div><div class="stat-v" data-k="year">${card.yearTotal}</div></div>
      <div class="stat"><div class="stat-k">현재 연속</div><div class="stat-v" data-k="streak">${card.streak.current}${card.streak.unit}</div></div>
      <div class="stat"><div class="stat-k">최장 연속</div><div class="stat-v" data-k="longest">${card.streak.longest}${card.streak.unit}</div></div>
    </div>
    ${habitHeatmap(card)}
    ${card.today.memo ? `<div style="font-size:.74rem;color:var(--muted);">📝 ${esc(card.today.memo)}</div>` : ""}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
      ${
        card.cfg.archived
          ? `<button type="button" class="btn btn-sm" data-act="restore" onclick="prodHabitRestore('${idE}')">♻️ 복원</button>`
          : `<button type="button" class="btn btn-sm ${st === "done" ? "btn-pri" : ""}" data-act="done" ${doneDisabled || auto ? "disabled" : ""} onclick="prodHabitQuick('${idE}','달성')">${auto ? "🏋️ 자동 완료됨" : st === "done" ? "✅ 완료됨" : "✅ 완료"}</button>
         <button type="button" class="btn btn-sm" data-act="skip" onclick="prodHabitQuick('${idE}','건너뜀')">⏭ 건너뛰기</button>
         <button type="button" class="btn btn-sm" data-act="memo" onclick="prodHabitRecordModal('${idE}')">📝 메모·수량</button>
         <button type="button" class="btn btn-sm" data-act="edit" onclick="prodHabitFormModal('${idE}')">⚙️ 목표 설정</button>
         <button type="button" class="btn btn-sm" data-act="archive" onclick="prodHabitArchive('${idE}')">📦 보관</button>`
      }
    </div>
  </div>`;
}

function renderHabitsSection(state, today) {
  const ui = uiState();
  const cards = computeHabitCards(state, today, { includeArchived: ui.showArchivedHabits });
  const settingsOk = habitSettingRecords(state) !== null;
  const loaded = state.habitState.loaded;
  const notice = settingsOk
    ? ""
    : `<div class="state-box" data-settings-missing="true" style="margin-bottom:10px;text-align:left;"><div class="state-box-title">확장 목표 속성 원본(HabitSettings 탭) 미연결</div><div style="font-size:.78rem;">원본 습관 시트의 주기·목표 횟수만 사용합니다. 시작·종료일, 색상, 아이콘, 히트맵, 자동 완료 조건은 <b>HabitSettings</b> 시트 탭이 준비되고 동기화되기 전까지 저장하지 않습니다(가짜 저장 없음).</div></div>`;
  const head = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
      <button type="button" class="btn btn-sm btn-pri" id="prod-habit-new" onclick="prodHabitFormModal('')">＋ 새 습관 목표</button>
      <label style="font-size:.78rem;display:flex;gap:4px;align-items:center;"><input type="checkbox" id="prod-show-archived" ${ui.showArchivedHabits ? "checked" : ""} onchange="prodToggleArchivedHabits(this.checked)"> 보관된 습관 보기</label>
      <span style="font-size:.74rem;color:var(--muted);">원본: 습관 목록 · 체크인 기록 · 운동 자동 체크${settingsOk ? " · HabitSettings" : ""}</span>
    </div>`;
  if (!loaded) {
    return `${head}${notice}<div class="state-box" data-habits-empty="unsynced"><div class="state-box-title">동기화하면 습관이 표시됩니다.</div><div style="font-size:.78rem;">건강 되찾기 습관 트래커 시트와 연결한 뒤 동기화해 주세요.</div></div>`;
  }
  if (!cards.length) {
    return `${head}${notice}<div class="state-box" data-habits-empty="none"><div class="state-box-title">표시할 습관이 없습니다.</div></div>`;
  }
  return `${head}${notice}<div class="habit-card-grid prod-card-grid">${cards.map((c) => habitCardHtml(c, today)).join("")}</div>`;
}

/* ---------------- Tasks ---------------- */

function taskRowHtml(t, today, all, { nested = false } = {}) {
  const idE = esc(t.id);
  const overdue = isTaskOverdue(t, today);
  const children = all.filter((c) => c.parent === t.actId && t.actId);
  const childDone = children.filter((c) => c.status === "completed").length;
  const pills = [
    pill(TASK_STATUS_LABEL[t.status] || t.status, t.status === "completed" ? "p-ok" : t.status === "in_progress" ? "p-pri" : "p-gray", 'data-k="status"'),
    pill(`우선순위 ${t.priority}`, t.priority === "높음" ? "p-warn" : "p-gray"),
    t.project ? pill(`📁 ${t.project}`, "p-gray", 'data-k="project"') : "",
    t.area ? pill(t.area, "p-gray") : "",
    t.date ? pill(`마감 ${t.date}${overdue ? ` · ${diffDays(today, t.date)}일 지연` : ""}`, overdue ? "p-warn" : "p-gray", 'data-k="due"') : pill("마감 없음"),
    t.start ? pill(`시작 ${t.start}`) : "",
    t.estMin ? pill(`예상 ${t.estMin}분`) : "",
    t.actualMin ? pill(`실제 ${Math.round(t.actualMin * 10) / 10}분`, "p-ok", 'data-k="actual"') : "",
    t.recurrence ? pill(`🔁 ${(RECURRENCE_OPTIONS.find((o) => o.id === t.recurrence) || {}).label || t.recurrence}`) : "",
    t.goalId ? pill(`🎯 ${t.goalId}`) : "",
    t.refs.length ? pill(`📎 자료 ${t.refs.length}`) : "",
    children.length ? pill(`하위 ${childDone}/${children.length}`, "p-gray", 'data-k="subtasks"') : "",
    t.dueHistory.length ? pill(`이전 마감 ${t.dueHistory.join("→")}`, "p-gray", 'data-k="hist"') : "",
    t.delegate ? pill(`위임: ${t.delegate}`) : "",
  ].join(" ");
  const done = t.status === "completed";
  const archived = t.status === "archived" || t.status === "cancelled";
  return `<div class="item-row prod-task" data-task-id="${idE}" data-task-status="${t.status}" style="align-items:flex-start;${nested ? "margin-left:16px;" : ""}">
    <div style="flex:1;min-width:0;">
      <div><strong data-k="title">${nested ? "↳ " : ""}${esc(t.title)}</strong></div>
      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${pills}</div>
    </div>
    <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
      ${
        archived
          ? `<button type="button" class="btn btn-sm" data-act="unarchive" onclick="prodTaskSetStatus('${idE}','todo')">♻️ 복원</button>`
          : `${t.status !== "in_progress" && !done ? `<button type="button" class="btn btn-sm" data-act="start" onclick="prodTaskSetStatus('${idE}','in_progress')">▶ 시작</button>` : ""}
             ${done ? `<button type="button" class="btn btn-sm" data-act="reopen" onclick="prodTaskSetStatus('${idE}','todo')">↩ 되돌리기</button>` : `<button type="button" class="btn btn-sm btn-pri" data-act="complete" onclick="prodTaskComplete('${idE}')">✅ 완료</button>`}
             <button type="button" class="btn btn-sm" data-act="edit" onclick="prodTaskFormModal('${idE}')">✏️</button>
             <button type="button" class="btn btn-sm" data-act="subtask" onclick="prodTaskFormModal('', '${idE}')">＋하위</button>
             <button type="button" class="btn btn-sm" data-act="archive" onclick="prodTaskSetStatus('${idE}','archived')">📦</button>`
      }
    </div>
  </div>`;
}

function renderTaskList(list, today, all) {
  if (!list.length) return `<div class="state-box" data-tasks-empty="true"><div class="state-box-title">이 탭에 표시할 업무가 없습니다.</div></div>`;
  const ids = new Set(list.map((t) => t.actId).filter(Boolean));
  const roots = list.filter((t) => !t.parent || !ids.has(t.parent));
  const rows = [];
  for (const t of roots) {
    rows.push(taskRowHtml(t, today, all));
    for (const c of list.filter((x) => x.parent && x.parent === t.actId)) rows.push(taskRowHtml(c, today, all, { nested: true }));
  }
  return rows.join("");
}

function renderTaskKanban(list, today, all) {
  return `<div class="kanban prod-kanban" role="region" aria-label="업무 칸반">${KANBAN_COLUMNS.map((col, ci) => {
    const items = list.filter((t) => t.status === col.id);
    return `<div class="kanban-col" data-kanban-col="${col.id}"><div style="display:flex;justify-content:space-between;margin-bottom:8px;"><strong style="font-size:.8rem;">${col.label}</strong><span class="badge">${items.length}</span></div>${
      items.length
        ? items
            .map(
              (t) => `<div class="kanban-card" data-task-id="${esc(t.id)}" data-task-status="${t.status}"><div>${esc(t.title)}</div><div style="font-size:.7rem;color:var(--muted);margin:4px 0;">${esc(t.project || "프로젝트 없음")} · ${t.date || "마감 없음"} · ${t.priority}</div><div style="display:flex;gap:5px;">${ci > 0 ? `<button type="button" class="btn btn-sm" data-act="move-left" aria-label="이전 단계" onclick="prodTaskMove('${esc(t.id)}',-1)">←</button>` : ""}${ci < KANBAN_COLUMNS.length - 1 ? `<button type="button" class="btn btn-sm" data-act="move-right" aria-label="다음 단계" onclick="prodTaskMove('${esc(t.id)}',1)">→</button>` : ""}</div></div>`
            )
            .join("")
        : `<div style="font-size:.74rem;color:var(--muted);">항목 없음</div>`
    }</div>`;
  }).join("")}</div>`;
}

function renderTaskCalendar(tasks, today) {
  const ui = uiState();
  const mk = ui.calMonth || monthKeyOf(today);
  const total = daysInMonth(mk);
  const first = `${mk}-01`;
  const lead = (weekdayOf(first) + 6) % 7;
  const byDate = new Map();
  for (const t of tasks) {
    if (!t.date || t.status === "archived" || t.status === "cancelled" || !t.date.startsWith(mk)) continue;
    if (!byDate.has(t.date)) byDate.set(t.date, []);
    byDate.get(t.date).push(t);
  }
  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(`<div class="cal-cell" style="min-height:60px;"></div>`);
  for (let d = 1; d <= total; d += 1) {
    const ds = `${mk}-${String(d).padStart(2, "0")}`;
    const items = byDate.get(ds) || [];
    cells.push(
      `<div class="cal-cell" data-cal-date="${ds}" data-cal-count="${items.length}" style="min-height:60px;border:1px solid var(--border);border-radius:6px;padding:3px;font-size:.68rem;${ds === today ? "outline:2px solid var(--pri);" : ""}"><div style="font-weight:700;">${d}</div>${items
        .slice(0, 3)
        .map((t) => `<div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${t.status === "completed" ? "text-decoration:line-through;color:var(--muted);" : ""}">${esc(t.title)}</div>`)
        .join("")}${items.length > 3 ? `<div>+${items.length - 3}</div>` : ""}</div>`
    );
  }
  const prev = addMonthKey(mk, -1);
  const next = addMonthKey(mk, 1);
  return `<div data-task-calendar="${mk}"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;"><button type="button" class="btn btn-sm" onclick="prodCalMonth('${prev}')">◀</button><strong>${mk}</strong><button type="button" class="btn btn-sm" onclick="prodCalMonth('${next}')">▶</button><span style="font-size:.74rem;color:var(--muted);">마감일 기준 · 보관/취소 제외</span></div><div class="prod-cal-grid">${WEEK_LABELS.map((w) => `<div style="text-align:center;font-size:.7rem;color:var(--muted);">${w}</div>`).join("")}${cells.join("")}</div></div>`;
}

function addMonthKey(mk, n) {
  const [y, m] = mk.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

function renderTaskMatrix(list, today) {
  const open = list.filter((t) => isIncompleteStatus(t.status));
  return `<div class="prod-matrix-grid" data-task-matrix="true">${MATRIX_QUADRANTS.map((q) => {
    const items = open.filter((t) => classifyMatrix(t, today) === q.id);
    return `<div class="card" data-matrix-quadrant="${q.id}"><div class="card-hd"><span>${q.label}</span><span class="badge">${items.length}</span></div>${
      items.length
        ? items.map((t) => `<div class="item-row" data-task-id="${esc(t.id)}"><div style="flex:1;min-width:0;">${esc(t.title)}<div style="font-size:.7rem;color:var(--muted);">${t.date || "마감 없음"} · ${t.priority}</div></div></div>`).join("")
        : `<div style="font-size:.74rem;color:var(--muted);">없음</div>`
    }</div>`;
  }).join("")}</div>`;
}

function renderTasksSection(state, today) {
  const ui = uiState();
  const all = normalizeTasks(state);
  const counts = computeTaskTabCounts(all, today);
  const list = all.filter((t) => taskInTab(t, ui.taskTab, today));
  const views = [
    { id: "list", label: "목록" },
    { id: "kanban", label: "칸반" },
    { id: "calendar", label: "캘린더" },
    { id: "matrix", label: "우선순위 매트릭스" },
  ];
  const tabs = `<div class="filter-chips" role="tablist" aria-label="업무 탭" id="prod-task-tabs">${TASK_TABS.map(
    (tab) => `<button type="button" class="filter-chip ${tab.id === ui.taskTab ? "active" : ""}" data-task-tab="${tab.id}" aria-pressed="${tab.id === ui.taskTab}" onclick="prodTaskTab('${tab.id}')">${tab.label} <span class="badge" data-tab-count="${tab.id}">${counts[tab.id]}</span></button>`
  ).join("")}</div>`;
  const viewBar = `<div class="filter-chips" aria-label="보기 방식" id="prod-task-views">${views
    .map((vw) => `<button type="button" class="filter-chip ${vw.id === ui.taskView ? "active" : ""}" data-task-view="${vw.id}" aria-pressed="${vw.id === ui.taskView}" onclick="prodTaskView('${vw.id}')">${vw.label}</button>`)
    .join("")}<button type="button" class="btn btn-sm btn-pri" id="prod-task-new" onclick="prodTaskFormModal('')" style="margin-left:auto;">＋ 새 업무</button></div>`;
  let body;
  if (ui.taskView === "kanban") body = renderTaskKanban(list, today, all);
  else if (ui.taskView === "calendar") body = renderTaskCalendar(all, today);
  else if (ui.taskView === "matrix") body = renderTaskMatrix(list, today);
  else body = renderTaskList(list, today, all);
  return `${tabs}${viewBar}<div id="prod-task-body" data-view="${ui.taskView}" data-tab="${ui.taskTab}" data-count="${list.length}">${body}</div>`;
}

/* ---------------- Projects ---------------- */

function projectCardHtml(p) {
  const due = p.done
    ? pill("완료된 프로젝트", "p-ok")
    : p.dueDate
      ? p.overdueDays
        ? pill(`${p.overdueDays}일 지연 (마감 ${p.dueDate})`, "p-warn", 'data-k="overdue"')
        : pill(`D-${p.daysLeft} (마감 ${p.dueDate})`, "p-gray", 'data-k="daysleft"')
      : pill("마감 미지정");
  const bar =
    p.progress === null
      ? `<div style="font-size:.78rem;color:var(--muted);" data-k="progress">진행률 계산 불가 — 연결된 업무 0개 (자동 100% 처리하지 않음)</div>`
      : `<div class="progress" style="height:8px;background:var(--soft);border-radius:6px;overflow:hidden;"><div style="width:${Math.round(p.progress * 100)}%;height:100%;background:var(--ok);"></div></div><div data-k="progress" style="font-size:.78rem;margin-top:3px;">${p.progressLabel}</div>`;
  const idE = esc(p.projId);
  return `<div class="card project-card" data-project-id="${idE}" data-project-title="${esc(p.title)}" data-project-total="${p.total}" data-project-progress="${p.progress === null ? "none" : Math.round(p.progress * 100)}">
    <div class="card-hd"><span>📁 ${esc(p.title)}</span><span class="card-hd-actions">${pill(p.status, p.done ? "p-ok" : "p-pri")}</span></div>
    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;">${due}${p.goalId ? pill(`🎯 ${p.goalTitle || p.goalId}`, "p-gray", 'data-k="goal"') : pill("목표 미연결")}${p.area ? pill(p.area) : ""}</div>
    ${bar}
    <div class="stat-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(90px,100%),1fr));gap:6px;margin-top:8px;">
      <div class="stat"><div class="stat-k">전체 업무</div><div class="stat-v" data-k="total">${p.total}</div></div>
      <div class="stat"><div class="stat-k">완료</div><div class="stat-v" data-k="completed">${p.completed}</div></div>
      <div class="stat"><div class="stat-k">미완료</div><div class="stat-v" data-k="incomplete">${p.incomplete}</div></div>
      <div class="stat"><div class="stat-k">누적 작업</div><div class="stat-v" data-k="time" style="font-size:.95rem;">${p.actualMin ? formatMinutes(Math.round(p.actualMin)) : "0분"}</div></div>
    </div>
    <div style="font-size:.74rem;margin-top:6px;" data-k="materials">📎 관련 자료: ${p.materials.length ? p.materials.map((m) => (/^https?:\/\//.test(m) ? `<a href="${esc(m)}" target="_blank" rel="noopener">${esc(m)}</a>` : esc(m))).join(", ") : "없음"}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
      <button type="button" class="btn btn-sm" data-act="add-task" onclick="prodTaskFormModal('', '', '${esc(p.title)}')">＋ 업무 추가</button>
      ${p.done ? `<button type="button" class="btn btn-sm" data-act="reopen" onclick="prodProjectSetStatus('${idE}','Active')">↩ 다시 진행</button>` : `<button type="button" class="btn btn-sm" data-act="finish" onclick="prodProjectSetStatus('${idE}','Done')">🏁 완료 처리</button>`}
    </div>
  </div>`;
}

function renderProjectsSection(state, today) {
  const stats = computeProjectStats(state, today);
  const head = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center;"><button type="button" class="btn btn-sm btn-pri" id="prod-project-new" onclick="prodProjectFormModal()">＋ 새 프로젝트</button><span style="font-size:.74rem;color:var(--muted);">진행 중 ${stats.filter((p) => p.active).length}개 · 전체 ${stats.length}개 (Today 카드와 동일 기준)</span></div>`;
  if (!stats.length) return `${head}<div class="state-box"><div class="state-box-title">프로젝트가 없습니다.</div></div>`;
  return `${head}<div class="prod-card-grid">${stats.map(projectCardHtml).join("")}</div>`;
}

/* ---------------- Focus ---------------- */

function readTimerData() {
  const data = loadJson(LS_FOCUS_TIMER, null);
  if (!data || typeof data !== "object") return { timer: createIdleTimer(), pending: [] };
  return { timer: data.timer || createIdleTimer(), pending: Array.isArray(data.pending) ? data.pending : [] };
}
function writeTimerData(data) {
  saveJson(LS_FOCUS_TIMER, data);
}

function renderFocusSection(state, today) {
  const data = readTimerData();
  const t = data.timer;
  const now = Date.now();
  const tasks = normalizeTasks(state).filter((x) => isIncompleteStatus(x.status));
  const projects = (state.cache.Projects || []).map((p) => String(p.Title || p.ProjID || "")).filter(Boolean);
  const running = t.status === "running";
  const paused = t.status === "paused";
  const active = running || paused;
  const sessions = (state.cache.Activities || []).filter((a) => isFocusSessionRow(a) && String(a.Date || "").slice(0, 10) === today);
  const sessionMin = sessions.reduce((s, a) => s + (Number(a.DurationMin) || 0), 0);
  const kindLabel = t.kind === "focus" ? "집중" : t.kind === "short" ? "짧은 휴식" : "긴 휴식";
  const presetBtns = TIMER_PRESETS.map(
    (p) => `<button type="button" class="btn btn-sm ${p.kind === "focus" ? "btn-pri" : ""}" data-preset="${p.id}" ${active ? "disabled" : ""} onclick="prodTimerStart('${p.id}')">${p.label}</button>`
  ).join("");
  return `<div class="card" id="focus-card" data-timer-status="${t.status}" data-timer-kind="${t.kind}">
      <div class="card-hd"><span>⏱ Pomodoro · Time Tracker</span><span class="card-hd-actions">${pill(active ? `${kindLabel} ${running ? "진행 중" : "일시정지"}` : "대기", running ? "p-ok" : "p-gray", 'id="focus-status-pill"')}</span></div>
      <div id="focus-clock" data-remaining-ms="${active ? remainingMs(t, now) : 0}" data-elapsed-ms="${active ? elapsedMs(t, now) : 0}" data-status="${t.status}" style="font-size:3rem;font-weight:800;text-align:center;letter-spacing:.04em;" aria-live="off">${active ? formatClock(remainingMs(t, now)) : "00:00"}</div>
      ${active ? `<div style="text-align:center;font-size:.8rem;color:var(--muted);">${esc(t.taskTitle || "자유 집중")}${t.project ? " · 📁 " + esc(t.project) : ""} · 시작 ${esc((t.startedAtIso || "").slice(11, 16))}Z (타임스탬프 기반, 화면이 꺼져도 복원됩니다)</div>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:12px 0;">
        ${presetBtns}
        <span style="display:inline-flex;gap:4px;align-items:center;"><input id="foc-custom" type="number" min="1" max="600" value="30" style="width:70px;" aria-label="사용자 설정 분" ${active ? "disabled" : ""}><button type="button" class="btn btn-sm" data-preset="custom" ${active ? "disabled" : ""} onclick="prodTimerStart('custom')">사용자 설정 시작</button></span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:10px;">
        <label style="font-size:.78rem;">업무 <select id="foc-task" ${active ? "disabled" : ""}><option value="">(자유 집중)</option>${tasks.map((x) => `<option value="${esc(x.actId)}" ${x.actId === t.taskId ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>
        <label style="font-size:.78rem;">프로젝트 <select id="foc-project" ${active ? "disabled" : ""}><option value="">(연결 안 함)</option>${projects.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}</select></label>
      </div>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
        ${running ? `<button type="button" class="btn btn-sm" id="focus-pause" onclick="prodTimerPause()">⏸ 일시정지</button>` : ""}
        ${paused ? `<button type="button" class="btn btn-sm btn-pri" id="focus-resume" onclick="prodTimerResume()">▶ 재개</button>` : ""}
        ${active ? `<button type="button" class="btn btn-sm btn-pri" id="focus-stop" onclick="prodTimerStop()">⏹ 중지 · 기록</button><button type="button" class="btn btn-sm" id="focus-discard" onclick="prodTimerDiscard()">🗑 기록 없이 취소</button>` : ""}
      </div>
      ${data.pending.length ? `<div class="state-box" data-pending-sessions="${data.pending.length}" style="margin-top:10px;text-align:left;"><div class="state-box-title">저장 대기 중인 집중 세션 ${data.pending.length}건</div><div style="font-size:.78rem;">백엔드 연결 후 자동으로 기록됩니다. 저장 전에는 Today 집중 시간에 포함되지 않습니다.</div></div>` : ""}
    </div>
    <div class="card" id="focus-log" style="margin-top:12px;">
      <div class="card-hd"><span>오늘 집중 기록</span><span class="card-hd-actions"><span data-focus-total="${computeFocusMinutes(state, today)}">Today 집중 시간 ${formatMinutes(computeFocusMinutes(state, today)) || "0분"}</span></span></div>
      ${sessions.length ? sessions.map((a) => `<div class="item-row" data-session-id="${esc(a.ActID)}"><div style="flex:1;">${esc(a.Action)}<div style="font-size:.72rem;color:var(--muted);">${esc(String(a.Time || ""))} · ${esc(parseTaskMeta(a.Environment).project || "프로젝트 없음")}</div></div>${pill(`${a.DurationMin}분`, "p-ok")}</div>`).join("") : `<div style="font-size:.78rem;color:var(--muted);" data-focus-empty="true">오늘 기록된 집중 세션이 없습니다.</div>`}
      <div style="font-size:.74rem;color:var(--muted);margin-top:6px;">세션 합계 ${sessionMin}분 (Pomodoro 세션) · 실제 집중 시간만 기록하며 휴식은 기록하지 않습니다.</div>
    </div>`;
}

/* ---------------- Daily Review ---------------- */

function reviewedMap() {
  return loadJson(LS_REVIEWED, {}) || {};
}

function renderReviewSection(state, today) {
  const queue = buildReviewQueue(state, today);
  const reviewed = new Set(reviewedMap()[today] || []);
  const pending = queue.filter((t) => !reviewed.has(t.id));
  const head = `<div style="font-size:.8rem;color:var(--muted);margin-bottom:10px;">기준일 <b>${today}</b> · 처리 대기 <b data-review-pending="${pending.length}">${pending.length}</b>건 · 유지로 처리 <b>${queue.length - pending.length}</b>건. 항목은 <b>사용자가 직접 선택할 때만</b> 변경되며 삭제·자동 이동은 없습니다. 기존 마감일은 '이전 마감' 이력으로 보존됩니다.</div>`;
  if (!pending.length) {
    return `${head}<div class="state-box" data-review-empty="true"><div class="state-box-title">오늘 검토할 미완료 업무가 없습니다.</div></div>`;
  }
  return `${head}${pending
    .map((t) => {
      const idE = esc(t.id);
      return `<div class="card review-card" data-review-id="${idE}" data-review-date="${t.date}">
        <div class="card-hd"><span>${esc(t.title)}</span><span class="card-hd-actions">${pill(t.date < today ? `${diffDays(today, t.date)}일 지연` : "오늘 마감", t.date < today ? "p-warn" : "p-gray")} ${pill(TASK_STATUS_LABEL[t.status])}</span></div>
        <div style="font-size:.74rem;color:var(--muted);">${t.project ? "📁 " + esc(t.project) + " · " : ""}우선순위 ${t.priority}${t.dueHistory.length ? " · 이전 마감 " + t.dueHistory.join("→") : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center;">
          ${REVIEW_DECISIONS.map((d) => `<button type="button" class="btn btn-sm" data-decision="${d.id}" onclick="prodReviewDecide('${idE}','${d.id}')">${d.label}</button>`).join("")}
          <input type="date" data-review-date-input="${idE}" aria-label="새 날짜" value="${addDays(today, 2)}" style="max-width:150px;">
          <input type="text" data-review-delegate-input="${idE}" aria-label="위임 대상" placeholder="위임 대상" style="max-width:120px;">
        </div>
      </div>`;
    })
    .join("")}`;
}

/* ---------------- Main render ---------------- */

export function renderProductivity() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-productivity");
  if (!el) return;
  const state = store.getState();
  const today = dateToday();
  const section = currentSection();
  let body = "";
  if (section === "habits") body = renderHabitsSection(state, today);
  else if (section === "tasks") body = renderTasksSection(state, today);
  else if (section === "projects") body = renderProjectsSection(state, today);
  else if (section === "focus") body = renderFocusSection(state, today);
  else body = renderReviewSection(state, today);
  const subTabs = `<div class="sub-tabs" role="tablist" id="prod-sections">${SECTIONS.map(
    (s) => `<button type="button" role="tab" aria-selected="${s.id === section}" class="sub-btn ${s.id === section ? "active" : ""}" data-prod-section="${s.id}" onclick="prodSetSection('${s.id}')">${s.label}</button>`
  ).join("")}</div>`;
  el.innerHTML = `<div class="card" data-productivity-root="true" data-section="${section}" data-date="${today}">
    <div class="card-hd"><span>🗃️ Productivity Vault</span><span style="font-size:.74rem;color:var(--muted);">${today} (${weekdayKo(today)})</span></div>
    ${vaultHeader(state, today)}
    ${subTabs}
    <div id="prod-body">${body}</div>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Habit actions                                                       */
/* ------------------------------------------------------------------ */

function findHabit(id) {
  return (store.getState().habitState.habits || []).find((h) => String(h.id) === String(id) || String(h.recordId) === String(id)) || null;
}

function habitRecord(habit) {
  const list = store.getState().unifiedCache["health.habits"] || [];
  return list.find((r) => r.recordId === habit.recordId || (r.data && String(r.data.habitId) === String(habit.id))) || null;
}

async function writeCheckin(habit, status, { qty = null, minutes = null, note = "" } = {}) {
  const date = dateToday();
  const memo = buildCheckinMemoSafe({ qty, minutes, note });
  const res = await unifiedCreateRecord(
    "health.checkins",
    { date, habitName: habit.name, status, memo },
    { operationId: genUUID(), queueOnNetworkError: false }
  );
  const rec = res && res.record;
  rerender();
  toast(`${status === "달성" ? "✅" : status === "건너뜀" ? "⏭️" : "📝"} '${habit.name}' ${status} 기록 (체크인 기록 시트)`, "ok");
  if (rec) {
    showUndoBanner({
      message: `'${habit.name}' ${status} 기록됨`,
      actionLabel: "실행 취소",
      onUndo: async () => {
        try {
          await unifiedArchiveRecord("health.checkins", rec.recordId, { expectedVersion: rec.version, queueOnNetworkError: false });
          rerender();
          toast("↩️ 체크인을 취소했습니다.", "ok");
        } catch (e) {
          toast(`❌ 실행 취소 실패: ${e.message || e}`, "error");
        }
      },
    });
  }
  return true;
}

export async function prodHabitQuick(habitId, status) {
  const habit = findHabit(habitId);
  if (!habit || !requireConnection()) return false;
  const card = computeHabitCards(store.getState(), dateToday(), { includeArchived: true }).find((c) => String(c.id) === String(habit.id));
  if (status === "달성" && card && (card.cfg.targetQty || card.cfg.targetMinutes)) {
    return prodHabitRecordModal(habitId);
  }
  return guarded(() => writeCheckin(habit, status));
}

export function prodHabitRecordModal(habitId) {
  const habit = findHabit(habitId);
  if (!habit) return false;
  const card = computeHabitCards(store.getState(), dateToday(), { includeArchived: true }).find((c) => String(c.id) === String(habit.id));
  const cfg = card ? card.cfg : {};
  openModal({
    title: `📝 ${habit.name} 기록`,
    bodyHtml: `<div data-habit-record-form="${esc(habit.id)}" style="display:grid;gap:8px;">
      <label>상태 <select id="hr-status"><option value="달성">달성</option><option value="건너뜀">건너뜀</option><option value="미달성">미달성(실패 기록)</option></select></label>
      ${cfg.targetQty ? `<label>수량 (${esc(cfg.targetUnit || "")}, 목표 ${cfg.targetQty}) <input id="hr-qty" type="number" step="any" min="0"></label>` : `<input id="hr-qty" type="hidden" value="">`}
      ${cfg.targetMinutes ? `<label>시간(분, 목표 ${cfg.targetMinutes}) <input id="hr-min" type="number" step="any" min="0"></label>` : `<input id="hr-min" type="hidden" value="">`}
      <label>메모 <textarea id="hr-note" rows="2" maxlength="200"></textarea></label>
      <button type="button" class="btn btn-pri" id="hr-save" onclick="prodHabitRecordSubmit('${esc(habit.id)}')">저장</button>
    </div>`,
  });
  return true;
}

export async function prodHabitRecordSubmit(habitId) {
  const habit = findHabit(habitId);
  if (!habit || !requireConnection()) return false;
  const status = v("hr-status") || "달성";
  const qtyRaw = v("hr-qty");
  const minRaw = v("hr-min");
  const ok = await guarded(() =>
    writeCheckin(habit, status, {
      qty: qtyRaw === "" ? null : Number(qtyRaw),
      minutes: minRaw === "" ? null : Number(minRaw),
      note: v("hr-note"),
    })
  );
  if (ok) closeModal();
  return ok;
}

export function prodHabitFormModal(habitId = "") {
  const habit = habitId ? findHabit(habitId) : null;
  const state = store.getState();
  const card = habit ? computeHabitCards(state, dateToday(), { includeArchived: true }).find((c) => String(c.id) === String(habit.id)) : null;
  const cfg = card ? card.cfg : { freq: "daily", weekdays: [], n: 3, targetQty: 0, targetUnit: "", targetMinutes: 0, condition: "", autoRule: "none", startDate: dateToday(), endDate: "", restWeekdays: [], color: "#4F7255", icon: "🌱", heatmapStyle: "square" };
  const wdChk = (name, list) => WEEK_LABELS.map((w, i) => {
    const jsDay = (i + 1) % 7; // 월=1 … 일=0
    return `<label style="font-size:.78rem;"><input type="checkbox" name="${name}" value="${jsDay}" ${list.includes(jsDay) ? "checked" : ""}> ${w}</label>`;
  }).join(" ");
  const settingsOk = habitSettingRecords(state) !== null;
  openModal({
    title: habit ? `⚙️ ${habit.name} 목표 설정` : "＋ 새 습관 목표",
    bodyHtml: `<div data-habit-form="${esc(habit ? habit.id : "new")}" style="display:grid;gap:8px;">
      <label>습관명 <input id="hf-name" value="${esc(habit ? habit.name : "")}" ${habit ? "disabled" : ""} maxlength="60"></label>
      <label>유형 <input id="hf-type" value="${esc(habit ? habit.type : "건강")}" maxlength="30"></label>
      <label>목표 빈도 <select id="hf-freq">${[["daily", "매일"], ["weekdays", "지정 요일"], ["weekly_n", "주 N회"], ["monthly_n", "월 N회"]].map(([k, l]) => `<option value="${k}" ${cfg.freq === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <div>요일 ${wdChk("hf-wd", cfg.weekdays)}</div>
      <label>N회 <input id="hf-n" type="number" min="1" max="31" value="${cfg.n || 3}"></label>
      <label>시작일 <input id="hf-start" type="date" value="${esc(cfg.startDate)}"></label>
      <label>종료일 <input id="hf-end" type="date" value="${esc(cfg.endDate)}"></label>
      <label>목표 수량 <input id="hf-qty" type="number" min="0" step="any" value="${cfg.targetQty || ""}"> 단위 <input id="hf-unit" style="width:70px" value="${esc(cfg.targetUnit)}"></label>
      <label>목표 시간(분) <input id="hf-min" type="number" min="0" value="${cfg.targetMinutes || ""}"></label>
      <label>조건부 실행 조건 <input id="hf-cond" value="${esc(cfg.condition)}" placeholder="예: 비가 올 때" maxlength="60"></label>
      <label>자동 완료 <select id="hf-auto"><option value="none" ${cfg.autoRule !== "workout" ? "selected" : ""}>사용 안 함</option><option value="workout" ${cfg.autoRule === "workout" ? "selected" : ""}>운동 기록이 있으면 자동 완료</option></select></label>
      <div>휴식 요일 ${wdChk("hf-rest", cfg.restWeekdays)}</div>
      <label>색상 <input id="hf-color" type="color" value="${HEX.test(cfg.color) ? cfg.color : "#4F7255"}"></label>
      <label>아이콘 <select id="hf-icon">${HABIT_ICONS.map((i) => `<option value="${i}" ${cfg.icon === i ? "selected" : ""}>${i}</option>`).join("")}</select></label>
      <label>히트맵 디자인 <select id="hf-heat">${HEATMAP_STYLES.map((s) => `<option value="${s}" ${cfg.heatmapStyle === s ? "selected" : ""}>${{ square: "사각형", round: "원형", dot: "작은 점" }[s]}</option>`).join("")}</select></label>
      <label>정체성 <input id="hf-identity" value="${esc(habit ? habit.identity : "")}" maxlength="60"></label>
      <label>앵커 루틴 <input id="hf-anchor" value="${esc(habit ? habit.anchor : "")}" maxlength="60"></label>
      ${settingsOk ? "" : `<div class="state-box" style="text-align:left;" data-settings-missing="true"><div style="font-size:.76rem;">HabitSettings 탭이 연결되지 않아 <b>빈도·목표 횟수·정체성·앵커</b>만 원본 습관 목록에 저장됩니다. 나머지 확장 속성은 저장되지 않습니다.</div></div>`}
      <button type="button" class="btn btn-pri" id="hf-save" onclick="prodHabitFormSubmit('${esc(habit ? habit.id : "")}')">저장</button>
    </div>`,
  });
  return true;
}

function checkedDays(name) {
  return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map((el) => Number(el.value));
}

export async function prodHabitFormSubmit(habitId = "") {
  if (!requireConnection()) return false;
  const habit = habitId ? findHabit(habitId) : null;
  const name = habit ? habit.name : v("hf-name");
  if (!name) {
    toast("습관명을 입력해 주세요.", "warn");
    return false;
  }
  const freq = v("hf-freq") || "daily";
  const weekdays = checkedDays("hf-wd");
  const n = Math.max(1, Number(v("hf-n")) || 1);
  if (freq === "weekdays" && !weekdays.length) {
    toast("지정 요일 빈도는 요일을 1개 이상 선택해야 합니다.", "warn");
    return false;
  }
  const start = v("hf-start");
  const end = v("hf-end");
  if (start && end && end < start) {
    toast("종료일은 시작일 이후여야 합니다.", "warn");
    return false;
  }
  const ok = await guarded(async () => {
    const state = store.getState();
    const core = {
      habitType: v("hf-type") || "건강",
      cycle: buildCycleText({ freq, weekdays, n }),
      identity: v("hf-identity"),
      anchorRoutine: v("hf-anchor"),
    };
    if (freq === "weekly_n" || freq === "monthly_n") core.targetCount = n;
    let habitRec;
    let hId;
    if (habit) {
      const rec = habitRecord(habit);
      if (!rec) throw new Error("원본 습관 레코드를 찾지 못했습니다. 동기화 후 다시 시도해 주세요.");
      const res = await unifiedUpdateRecord("health.habits", rec.recordId, core, { expectedVersion: rec.version, operationId: genUUID(), queueOnNetworkError: false });
      habitRec = res.record;
      hId = habit.id;
    } else {
      const res = await unifiedCreateRecord("health.habits", { habitName: name, ...core, status: "진행 중" }, { operationId: genUUID(), queueOnNetworkError: false });
      habitRec = res.record;
      hId = (habitRec && habitRec.data && habitRec.data.habitId) || (habitRec && habitRec.recordId) || "";
    }
    let extNote = "";
    if (habitSettingRecords(state) !== null) {
      const settingData = {
        HabitID: String(hId),
        HabitName: name,
        StartDate: start,
        EndDate: end,
        FreqType: freq,
        Weekdays: freq === "weekdays" ? weekdays.map((d) => ["일", "월", "화", "수", "목", "금", "토"][d]).join(",") : "",
        TargetN: freq === "weekly_n" || freq === "monthly_n" ? n : "",
        TargetQty: v("hf-qty"),
        TargetUnit: v("hf-unit"),
        TargetMinutes: v("hf-min"),
        Condition: v("hf-cond"),
        AutoRule: v("hf-auto") || "none",
        RestWeekdays: checkedDays("hf-rest").map((d) => ["일", "월", "화", "수", "목", "금", "토"][d]).join(","),
        RestDates: "",
        Color: v("hf-color"),
        Icon: v("hf-icon"),
        HeatmapStyle: v("hf-heat") || "square",
        UpdatedAt: dateToday(),
      };
      const existing = (state.unifiedCache["productivity.habit_settings"] || []).find((r) => r.data && (String(r.data.HabitID) === String(hId) || r.data.HabitName === name));
      if (existing) {
        await unifiedUpdateRecord("productivity.habit_settings", existing.recordId, settingData, { expectedVersion: existing.version, operationId: genUUID(), queueOnNetworkError: false });
      } else {
        await unifiedCreateRecord("productivity.habit_settings", { SettingID: `HS-${genUUID().slice(0, 8)}`, ...settingData }, { operationId: genUUID(), queueOnNetworkError: false });
      }
    } else {
      extNote = " (확장 속성은 HabitSettings 탭 미연결로 저장되지 않음)";
    }
    closeModal();
    rerender();
    toast(`✅ '${name}' 습관 목표를 저장했습니다.${extNote}`, extNote ? "warn" : "ok");
    return true;
  });
  return ok;
}

async function setHabitStatus(habitId, status, label) {
  const habit = findHabit(habitId);
  if (!habit || !requireConnection()) return false;
  return guarded(async () => {
    const rec = habitRecord(habit);
    if (!rec) throw new Error("원본 습관 레코드를 찾지 못했습니다.");
    const prev = rec.data.status || "진행 중";
    const res = await unifiedUpdateRecord("health.habits", rec.recordId, { status }, { expectedVersion: rec.version, operationId: genUUID(), queueOnNetworkError: false });
    rerender();
    toast(`${label} '${habit.name}'`, "ok");
    showUndoBanner({
      message: `'${habit.name}' ${label}`,
      actionLabel: "실행 취소",
      onUndo: async () => {
        await unifiedUpdateRecord("health.habits", res.record.recordId, { status: prev }, { expectedVersion: res.record.version, operationId: genUUID(), queueOnNetworkError: false });
        rerender();
      },
    });
    return true;
  });
}

export const prodHabitArchive = (id) => setHabitStatus(id, "보관", "📦 보관됨:");
export const prodHabitRestore = (id) => setHabitStatus(id, "진행 중", "♻️ 복원됨:");

/* ------------------------------------------------------------------ */
/* Task actions                                                        */
/* ------------------------------------------------------------------ */

function findTask(id) {
  return normalizeTasks(store.getState()).find((t) => t.id === id || t.actId === id) || null;
}

async function activityRecordFor(task) {
  const state = store.getState();
  let rec = (state.unifiedCache.activities || []).find((r) => r.data && String(r.data.ActID) === String(task.actId));
  if (!rec && store.isConfigured()) {
    const res = await unifiedListRecords("activities", {}, { openModalOnMissing: false });
    rec = (res.records || []).find((r) => r.data && String(r.data.ActID) === String(task.actId));
  }
  return rec || null;
}

function snapshotKeys(rec, patch) {
  const prev = {};
  for (const k of Object.keys(patch)) prev[k] = rec.data[k] === undefined ? "" : rec.data[k];
  return prev;
}

async function applyTaskPatch(task, patch, { message, undo = true } = {}) {
  const rec = await activityRecordFor(task);
  if (!rec) throw new Error("원본 레코드(activities)를 찾지 못했습니다. 동기화 후 다시 시도해 주세요.");
  const prev = snapshotKeys(rec, patch);
  const res = await unifiedUpdateRecord("activities", rec.recordId, patch, { expectedVersion: rec.version, operationId: genUUID(), queueOnNetworkError: false });
  rerender();
  if (message && undo && res && res.record) {
    showUndoBanner({
      message,
      actionLabel: "실행 취소",
      onUndo: async () => {
        try {
          await unifiedUpdateRecord("activities", res.record.recordId, prev, { expectedVersion: res.record.version, operationId: genUUID(), queueOnNetworkError: false });
          rerender();
          toast("↩️ 변경을 되돌렸습니다.", "ok");
        } catch (e) {
          toast(`❌ 실행 취소 실패: ${e.message || e}`, "error");
        }
      },
    });
  }
  return res;
}

export async function prodTaskSetStatus(id, status) {
  const task = findTask(id);
  if (!task || !requireConnection()) return false;
  return guarded(async () => {
    await applyTaskPatch(task, buildTaskPatch(task, { status }), { message: `'${task.title.slice(0, 20)}' → ${TASK_STATUS_LABEL[status]}` });
    toast(`'${task.title}' → ${TASK_STATUS_LABEL[status]}`, "ok");
    return true;
  });
}

export async function prodTaskComplete(id) {
  const task = findTask(id);
  if (!task || !requireConnection()) return false;
  return guarded(async () => {
    await applyTaskPatch(task, buildTaskPatch(task, { status: "completed" }), { message: `'${task.title.slice(0, 20)}' 완료 처리됨` });
    // Recurrence: create the next occurrence (idempotent — skip when an identical open one exists)
    if (task.recurrence && task.date) {
      const nextDate = nextRecurrenceDate(task.date, task.recurrence);
      const dup = normalizeTasks(store.getState()).some((t) => t.title === task.title && t.date === nextDate && t.status !== "archived" && t.status !== "cancelled");
      if (nextDate && !dup) {
        const meta = { ...task.meta, hist: [], act: 0, start: task.start ? addDays(task.start, diffDays(nextDate, task.date)) : "" };
        await createTaskRecord({ title: task.title, date: nextDate, status: "todo", goalId: task.goalId, area: task.area, meta });
        rerender();
        toast(`🔁 다음 반복 업무를 ${nextDate}에 생성했습니다.`, "info");
      }
    }
    toast(`✅ '${task.title}' 완료`, "ok");
    return true;
  });
}

const MOVE_ORDER = KANBAN_COLUMNS.map((c) => c.id);
export async function prodTaskMove(id, delta) {
  const task = findTask(id);
  if (!task) return false;
  const idx = MOVE_ORDER.indexOf(task.status);
  const next = MOVE_ORDER[Math.max(0, Math.min(MOVE_ORDER.length - 1, idx + Number(delta)))];
  if (!next || next === task.status) return false;
  return next === "completed" ? prodTaskComplete(id) : prodTaskSetStatus(id, next);
}

async function createTaskRecord({ title, date, status, goalId = "", area = "", meta = {} }) {
  const actId = `TASK-${genUUID().slice(0, 8)}`;
  const tzName = tz();
  const res = await unifiedCreateRecord(
    "activities",
    {
      ActID: actId,
      Date: date || "",
      Time: nowTimeStr(new Date(), tzName),
      Action: title,
      DurationMin: 0,
      Environment: encodeTaskMeta({ ...meta, role: area || meta.role || "" }),
      Status: status,
      GoalID: goalId,
      Source: "TaskManager",
      Category: "할 일",
      Theme: area || "",
    },
    { operationId: genUUID(), queueOnNetworkError: false }
  );
  return { actId, res };
}

export function prodTaskFormModal(taskId = "", parentId = "", presetProject = "") {
  const state = store.getState();
  const task = taskId ? findTask(taskId) : null;
  const parent = parentId ? findTask(parentId) : null;
  const today = dateToday();
  const projects = (state.cache.Projects || []).map((p) => String(p.Title || "")).filter(Boolean);
  const goals = state.cache.Goals || [];
  const t = task || {
    title: "",
    project: presetProject || (parent ? parent.project : ""),
    area: parent ? parent.area : "개인",
    start: "",
    date: parent ? parent.date : today,
    priority: parent ? parent.priority : "보통",
    status: "todo",
    estMin: 0,
    manualActualMin: 0,
    recurrence: "",
    refs: [],
    goalId: parent ? parent.goalId : "",
  };
  openModal({
    title: task ? "✏️ 업무 수정" : parent ? `＋ 하위 업무 (상위: ${parent.title})` : "＋ 새 업무",
    bodyHtml: `<div data-task-form="${esc(task ? task.id : "new")}" style="display:grid;gap:8px;">
      <label>제목 <input id="tf-title" value="${esc(t.title)}" maxlength="120"></label>
      <label>프로젝트 <input id="tf-project" list="tf-project-list" value="${esc(t.project)}"><datalist id="tf-project-list">${projects.map((p) => `<option value="${esc(p)}">`).join("")}</datalist></label>
      <label>생활 영역 <select id="tf-area">${[...new Set([...LIFE_AREAS, t.area].filter(Boolean))].map((a) => `<option ${a === t.area ? "selected" : ""}>${esc(a)}</option>`).join("")}</select></label>
      <label>시작일 <input id="tf-start" type="date" value="${esc(t.start)}"></label>
      <label>마감일 <input id="tf-due" type="date" value="${esc(t.date)}"></label>
      <label>우선순위 <select id="tf-priority">${PRIORITIES.map((p) => `<option ${p === t.priority ? "selected" : ""}>${p}</option>`).join("")}</select></label>
      <label>상태 <select id="tf-status">${["inbox", "todo", "in_progress", "deferred", "delegated", "completed"].map((s) => `<option value="${s}" ${s === t.status ? "selected" : ""}>${TASK_STATUS_LABEL[s]}</option>`).join("")}</select></label>
      <label>예상 시간(분) <input id="tf-est" type="number" min="0" value="${t.estMin || ""}"></label>
      <label>실제 시간 수동 추가(분) <input id="tf-act" type="number" min="0" value="${t.manualActualMin || ""}"></label>
      <label>반복 조건 <select id="tf-rec">${RECURRENCE_OPTIONS.map((o) => `<option value="${o.id}" ${o.id === t.recurrence ? "selected" : ""}>${o.label}</option>`).join("")}</select></label>
      <label>목표 ID <select id="tf-goal"><option value="">(연결 안 함)</option>${goals.map((g) => `<option value="${esc(g.GoalID)}" ${String(g.GoalID) === String(t.goalId) ? "selected" : ""}>${esc(g.GoalID)} · ${esc(g.InitialGoal_2027 || "")}</option>`).join("")}</select></label>
      <label>관련 자료 (한 줄에 하나: URL 또는 메모) <textarea id="tf-refs" rows="2">${esc((t.refs || []).join("\n"))}</textarea></label>
      <input type="hidden" id="tf-parent" value="${esc(parent ? parent.actId : task ? task.parent : "")}">
      <button type="button" class="btn btn-pri" id="tf-save" onclick="prodTaskFormSubmit('${esc(task ? task.id : "")}')">저장</button>
    </div>`,
  });
  return true;
}

export async function prodTaskFormSubmit(taskId = "") {
  if (!requireConnection()) return false;
  const title = v("tf-title");
  if (!title) {
    toast("업무 제목을 입력해 주세요.", "warn");
    return false;
  }
  const due = v("tf-due");
  const start = v("tf-start");
  if (start && due && start > due) {
    toast("시작일은 마감일보다 늦을 수 없습니다.", "warn");
    return false;
  }
  const changes = {
    title,
    project: v("tf-project"),
    role: v("tf-area"),
    start,
    date: due,
    priority: v("tf-priority"),
    status: v("tf-status") || "todo",
    est: Number(v("tf-est")) || 0,
    act: Number(v("tf-act")) || 0,
    rec: v("tf-rec"),
    goalId: v("tf-goal"),
    refs: v("tf-refs").split("\n").map((s) => s.trim()).filter(Boolean),
    parent: v("tf-parent"),
  };
  const ok = await guarded(async () => {
    if (taskId) {
      const task = findTask(taskId);
      if (!task) throw new Error("업무를 찾지 못했습니다.");
      await applyTaskPatch(task, buildTaskPatch(task, changes), { message: `'${title.slice(0, 20)}' 수정됨` });
    } else {
      const meta = { priority: changes.priority, project: changes.project, start, est: changes.est, act: changes.act, rec: changes.rec, refs: changes.refs, parent: changes.parent, hist: [], extra: [] };
      await createTaskRecord({ title, date: due, status: changes.status, goalId: changes.goalId, area: changes.role, meta });
      rerender();
    }
    closeModal();
    toast(`✅ '${title}' 저장됨`, "ok");
    return true;
  });
  return ok;
}

/* ---------------- Projects actions ---------------- */

export function prodProjectFormModal() {
  const goals = store.getState().cache.Goals || [];
  openModal({
    title: "＋ 새 프로젝트",
    bodyHtml: `<div data-project-form="new" style="display:grid;gap:8px;">
      <label>프로젝트명 <input id="pf-title" maxlength="80"></label>
      <label>영역 <input id="pf-area" value="개인" maxlength="30"></label>
      <label>마감일 <input id="pf-due" type="date"></label>
      <label>목표 ID <select id="pf-goal"><option value="">(연결 안 함)</option>${goals.map((g) => `<option value="${esc(g.GoalID)}">${esc(g.GoalID)} · ${esc(g.InitialGoal_2027 || "")}</option>`).join("")}</select></label>
      <label>관련 자료 URL <input id="pf-url" type="url"></label>
      <button type="button" class="btn btn-pri" id="pf-save" onclick="prodProjectFormSubmit()">저장</button>
    </div>`,
  });
}

export async function prodProjectFormSubmit() {
  if (!requireConnection()) return false;
  const title = v("pf-title");
  if (!title) {
    toast("프로젝트명을 입력해 주세요.", "warn");
    return false;
  }
  return guarded(async () => {
    await unifiedCreateRecord(
      "projects",
      { ProjID: `PRJ-${genUUID().slice(0, 8)}`, Area: v("pf-area") || "개인", Title: title, Owner: "ME", Status: "Active", DueDate: v("pf-due"), GoalID: v("pf-goal"), OutputURL: v("pf-url"), UpdatedAt: dateToday() },
      { operationId: genUUID(), queueOnNetworkError: false }
    );
    closeModal();
    rerender();
    toast(`✅ 프로젝트 '${title}' 생성됨`, "ok");
    return true;
  });
}

export async function prodProjectSetStatus(projId, status) {
  if (!requireConnection()) return false;
  const state = store.getState();
  const rec = (state.unifiedCache.projects || []).find((r) => r.data && String(r.data.ProjID) === String(projId));
  if (!rec) {
    toast("원본 프로젝트 레코드를 찾지 못했습니다. 동기화 후 다시 시도해 주세요.", "error");
    return false;
  }
  return guarded(async () => {
    const prev = rec.data.Status;
    const res = await unifiedUpdateRecord("projects", rec.recordId, { Status: status, UpdatedAt: dateToday() }, { expectedVersion: rec.version, operationId: genUUID(), queueOnNetworkError: false });
    rerender();
    toast(`📁 '${rec.data.Title}' → ${status}`, "ok");
    showUndoBanner({
      message: `'${String(rec.data.Title).slice(0, 18)}' → ${status}`,
      actionLabel: "실행 취소",
      onUndo: async () => {
        await unifiedUpdateRecord("projects", res.record.recordId, { Status: prev }, { expectedVersion: res.record.version, operationId: genUUID(), queueOnNetworkError: false });
        rerender();
      },
    });
    return true;
  });
}

/* ---------------- Daily review actions ---------------- */

export async function prodReviewDecide(id, decision) {
  const task = findTask(id);
  if (!task) return false;
  const today = dateToday();
  if (decision === "keep") {
    const map = reviewedMap();
    map[today] = [...new Set([...(map[today] || []), task.id])];
    saveJson(LS_REVIEWED, map);
    rerender();
    toast(`📌 '${task.title}' 유지 (변경 없음)`, "ok");
    return true;
  }
  if (!requireConnection()) return false;
  const dateInput = document.querySelector(`[data-review-date-input="${CSS.escape(task.id)}"]`);
  const dlgInput = document.querySelector(`[data-review-delegate-input="${CSS.escape(task.id)}"]`);
  const patch = buildReviewPatch(task, decision, {
    reviewDate: today,
    newDate: dateInput ? dateInput.value : "",
    delegate: dlgInput ? dlgInput.value : "",
  });
  if (patch && patch.error) {
    toast(patch.error, "warn");
    return false;
  }
  const label = REVIEW_DECISIONS.find((d) => d.id === decision).label;
  return guarded(async () => {
    await applyTaskPatch(task, patch, { message: `'${task.title.slice(0, 18)}' ${label}` });
    toast(`🌙 '${task.title}' ${label}`, "ok");
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Pomodoro / Time tracker actions                                     */
/* ------------------------------------------------------------------ */

let flushing = false;

async function flushPending() {
  if (flushing) return;
  const data = readTimerData();
  if (!data.pending.length || !store.isConfigured()) return;
  flushing = true;
  try {
    for (const s of [...data.pending]) {
      const start = new Date(s.startedAtIso);
      const res = await unifiedCreateRecord(
        "activities",
        {
          ActID: `FOC-${String(s.sessionKey).replace(/[^A-Za-z0-9]/g, "").slice(-10)}`,
          Date: localDateStr(start, tz()),
          Time: nowTimeStr(start, tz()),
          Action: `집중: ${s.taskTitle || "자유 집중"}`,
          DurationMin: Math.max(1, Math.round(s.minutes)),
          Environment: encodeSessionEnv({ taskId: s.taskId, project: s.project, kind: "focus" }),
          Status: "completed",
          GoalID: "",
          Source: "Pomodoro",
          Category: "집중",
          Theme: "집중",
        },
        { operationId: `focus-${s.sessionKey}`, queueOnNetworkError: false }
      );
      if (res) {
        const cur = readTimerData();
        cur.pending = cur.pending.filter((x) => x.sessionKey !== s.sessionKey);
        writeTimerData(cur);
        toast(`⏱ 집중 ${Math.max(1, Math.round(s.minutes))}분 기록됨`, "ok");
      }
    }
  } catch (e) {
    toast(`⏱ 집중 기록 저장 실패(대기열에 보관): ${e.message || e}`, "warn");
  } finally {
    flushing = false;
    if (currentTabIsProductivity()) renderProductivity();
    refreshOthers();
  }
}

function currentTabIsProductivity() {
  return store.getState().currentTab === "productivity";
}

function finishTimer(reason) {
  const data = readTimerData();
  const t = data.timer;
  if (t.status === "idle") return null;
  const res = finalizeTimer(t, Date.now());
  data.timer = createIdleTimer();
  if (res.recordable) data.pending.push(res);
  writeTimerData(data);
  if (reason === "time") toast(res.kind === "focus" ? "⏰ 집중 시간이 끝났습니다!" : "☕ 휴식이 끝났습니다.", "ok");
  else if (res.kind === "focus" && !res.recordable) toast("30초 미만 세션은 기록하지 않습니다.", "info");
  return res;
}

export function prodTimerStart(presetId) {
  const data = readTimerData();
  if (data.timer.status !== "idle") return false;
  let kind = "focus";
  let minutes = 25;
  if (presetId === "custom") {
    minutes = Number(v("foc-custom"));
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) {
      toast("사용자 설정은 1~600분 사이로 입력해 주세요.", "warn");
      return false;
    }
  } else {
    const p = TIMER_PRESETS.find((x) => x.id === presetId);
    if (!p) return false;
    kind = p.kind;
    minutes = p.minutes;
  }
  const taskId = kind === "focus" ? v("foc-task") : "";
  const task = taskId ? findTask(taskId) : null;
  const project = kind === "focus" ? v("foc-project") || (task ? task.project : "") : "";
  data.timer = startTimer(data.timer, { kind, minutes, taskId, taskTitle: task ? task.title : "", project }, Date.now());
  writeTimerData(data);
  renderProductivity();
  return true;
}

export function prodTimerPause() {
  const data = readTimerData();
  data.timer = pauseTimer(data.timer, Date.now());
  writeTimerData(data);
  renderProductivity();
}

export function prodTimerResume() {
  const data = readTimerData();
  data.timer = resumeTimer(data.timer, Date.now());
  writeTimerData(data);
  renderProductivity();
}

export async function prodTimerStop() {
  const res = finishTimer("manual");
  renderProductivity();
  if (res && res.recordable) {
    if (!store.isConfigured()) toast("🔌 연결 전이라 대기열에 보관했습니다. 연결 후 자동 기록됩니다.", "warn");
    await flushPending();
  }
}

export function prodTimerDiscard() {
  const data = readTimerData();
  data.timer = createIdleTimer();
  writeTimerData(data);
  renderProductivity();
  toast("타이머를 기록 없이 취소했습니다.", "info");
}

export function productivityTimerTick() {
  if (typeof document === "undefined") return;
  const data = readTimerData();
  const t = data.timer;
  const now = Date.now();
  if (t.status === "running" && isTimerDue(t, now)) {
    finishTimer("time");
    if (currentTabIsProductivity()) renderProductivity();
    flushPending();
    return;
  }
  const clock = document.getElementById("focus-clock");
  if (clock && t.status !== "idle") {
    clock.textContent = formatClock(remainingMs(t, now));
    clock.dataset.remainingMs = String(remainingMs(t, now));
    clock.dataset.elapsedMs = String(elapsedMs(t, now));
  }
  if (data.pending.length) flushPending();
}

/* ------------------------------------------------------------------ */
/* Navigation / bind                                                   */
/* ------------------------------------------------------------------ */

let tickBound = false;

export function bindProductivityGlobals(target = globalThis) {
  target.prodSetSection = (id) => {
    store.getState().productivitySubTab = id;
    saveUi({ section: id });
    if (typeof window !== "undefined" && window.history && typeof window.history.replaceState === "function") {
      window.history.replaceState({ tab: "productivity", sub: id }, "", `#productivity/${encodeURIComponent(id)}`);
    }
    renderProductivity();
  };
  target.prodTaskTab = (id) => {
    saveUi({ taskTab: id });
    renderProductivity();
  };
  target.prodTaskView = (id) => {
    saveUi({ taskView: id });
    renderProductivity();
  };
  target.prodCalMonth = (mk) => {
    saveUi({ calMonth: mk });
    renderProductivity();
  };
  target.prodToggleArchivedHabits = (on) => {
    saveUi({ showArchivedHabits: Boolean(on) });
    renderProductivity();
  };
  Object.assign(target, {
    prodHabitQuick,
    prodHabitRecordModal,
    prodHabitRecordSubmit,
    prodHabitFormModal,
    prodHabitFormSubmit,
    prodHabitArchive,
    prodHabitRestore,
    prodTaskSetStatus,
    prodTaskComplete,
    prodTaskMove,
    prodTaskFormModal,
    prodTaskFormSubmit,
    prodProjectFormModal,
    prodProjectFormSubmit,
    prodProjectSetStatus,
    prodReviewDecide,
    prodTimerStart,
    prodTimerPause,
    prodTimerResume,
    prodTimerStop,
    prodTimerDiscard,
    productivityTimerTick,
    renderProductivity,
  });
  if (!tickBound && typeof window !== "undefined" && typeof document !== "undefined") {
    tickBound = true;
    // Clock is always recomputed from persisted timestamps (never decremented) → exact after background / screen-off.
    setInterval(productivityTimerTick, 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") productivityTimerTick();
    });
    window.addEventListener("pageshow", productivityTimerTick);
    setTimeout(productivityTimerTick, 300);
  }
}
