/**
 * Life Board OS — Today Dashboard Module (STEP 05)
 *
 * Mobile-first 10-second status overview & 2-tap action hub:
 * - Today Top Header: time-of-day greeting, user name (도또), date & weekday + date switcher,
 *   Year / Month / Week progress, sync status, today's condition, 도또 profile, 6 context modes
 * - 8 Core KPIs strictly separating `0` vs `미기록`
 * - Core Tasks TOP 3: user pinning (max 3), due date, role, project, priority, estimated time,
 *   complete (real write + Undo), postpone (+1d real write + Undo), detail modal
 * - 11 Required Today Cards + preserved STEP 01–04 cards (captureHero, heroFocus, quickActions,
 *   recentLog, grass), all toggleable & reorderable per context mode with Undo Banner.
 */

import { computeHabitDaySummary, encodeTaskMeta, parseTaskMeta } from "../../js/productivity-engine.js";
import {
  EXTERNAL_LINKS,
  MOODS,
  MOOD_THEMES,
  QUAD_THEMES,
  QUAD_WORDS,
  TODAY_CARD_META,
  TODAY_CONTEXT_MODES,
  TODAY_DEFAULT_CARD_ORDER,
} from "../../js/config.js";
import { executeQuickAdd } from "../../js/quick-add-catalog.js";
import { store } from "../../js/state.js";
import { computeSyncStatus } from "../../js/sync-state.js";
import {
  computeCalendarProgress,
  computeTodayCondition,
  computeTodayMetrics,
  computeTop3Tasks,
  selectTodayCardsData,
  getTimeGreeting,
} from "../../js/today-engine.js";
import { unifiedArchiveRecord, unifiedListRecords, unifiedUpdateRecord } from "../../js/unified-client.js";
import {
  addDaysToDateStr,
  esc,
  formatCurrency,
  formatDate,
  formatMinutes,
  genUUID,
  getDateParts,
  localDateStr,
  nowTimeStr,
  offsetTodayStr,
  pctOf,
} from "../../js/utils.js";
import { validateCaptureForm } from "../../js/validation.js";
import { habitCheckin, postAndRefresh, sendCapture } from "../../js/sync.js";
import {
  renderEmptyState,
  renderErrorState,
  renderKpiCard,
  renderLoadingState,
} from "../../components/cards.js";
import { grassHtml, last7Counts, renderHabitGrid, streakChainHtml } from "../../components/calendar.js";
import { ringsHtml, sparkSvg } from "../../components/charts.js";
import { closeModal, openModal } from "../../components/modal.js";
import { closeBottomSheet, openBottomSheet, showUndoBanner } from "../../components/overlay.js";
import { openQuickAddSheet } from "../../components/quick-add.js";
import { confetti, toast } from "../../components/toast.js";

let quickMemoBusy = false;
let dailyReflectionBusy = false;
let top3ActionBusy = false;

export function quadKey(pt) {
  return (pt.a >= 0 ? "T" : "B") + (pt.v >= 0 ? "R" : "L");
}

export function nearestQuadWords(v, a) {
  const sorted = QUAD_WORDS.map((w) => ({ word: w[0], d: Math.hypot(w[1] - v, w[2] - a) })).sort((x, y) => x.d - y.d);
  const picked = sorted.slice(0, 2);
  if (sorted[2] && sorted[2].d <= sorted[1].d * 1.15 + 0.03) picked.push(sorted[2]);
  return picked.map((x) => x.word);
}

export function moodAfterString(state = store.getState()) {
  const base = (state.selectedMoods || []).join(", ");
  if (!state.quadState || !state.quadState.point) return base;
  const f = (n) => (n >= 0 ? "+" : "") + Number(n).toFixed(2);
  return `${base} (쾌감 ${f(state.quadState.point.v)} · 각성 ${f(state.quadState.point.a)})`;
}

export function applyMoodTheme(state = store.getState()) {
  if (typeof document === "undefined") return;
  const r = document.documentElement.style;
  if (!state.prefs || state.prefs.moodDynamicTheme !== true) {
    ["--pri", "--accent", "--acc", "--hero1", "--hero2", "--hero3"].forEach((prop) => r.removeProperty(prop));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", "#75533E");
    return;
  }
  const t =
    (state.quadState && state.quadState.point && QUAD_THEMES[quadKey(state.quadState.point)]) ||
    MOOD_THEMES[state.selectedMoods[0]] ||
    MOOD_THEMES["😌 잔잔·평온"];
  r.setProperty("--pri", t.pri);
  r.setProperty("--accent", t.pri);
  r.setProperty("--acc", t.acc);
  r.setProperty("--hero1", t.hero[0]);
  r.setProperty("--hero2", t.hero[1]);
  r.setProperty("--hero3", t.hero[2]);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t.hero[1]);
}

export function captureDateStr(offset = store.getState().captureDayOffset) {
  return offsetTodayStr(offset, store.getState().prefs.timezone);
}

export function captureTimeStr() {
  const ct = store.getState().captureTime;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(ct) ? ct : nowTimeStr();
}

export function captureDateTimeMeta() {
  return { date: captureDateStr(), time: captureTimeStr() };
}

export function captureIsFuture() {
  return `${captureDateStr()} ${captureTimeStr()}` > `${localDateStr()} ${nowTimeStr()}`;
}

export function captureWhenLabel() {
  const state = store.getState();
  const ds = captureDateStr(state.captureDayOffset);
  const [, mo, da] = ds.split("-");
  const day =
    state.captureDayOffset === 0
      ? "오늘"
      : state.captureDayOffset === -1
        ? "어제"
        : state.captureDayOffset === 1
          ? "내일"
          : state.captureDayOffset > 0
            ? `+${state.captureDayOffset}일`
            : `${state.captureDayOffset}일`;
  return `${day} ${Number(mo)}/${Number(da)} ${captureTimeStr()}`;
}

export function effectiveDurationMin(state = store.getState()) {
  const custom = Math.round(Number(state.customDurationMin) || 0);
  if (custom > 0) return Math.min(1440, Math.max(1, custom));
  return state.selectedDurationMin > 0 ? state.selectedDurationMin : 0;
}

export function validTheme(t) {
  return store.getThemeNames().includes(t) ? t : "";
}

export function setQuadPoint(v, a) {
  const state = store.getState();
  const words = nearestQuadWords(v, a);
  state.selectedMoods = state.selectedMoods.filter((m) => !state.quadState.autoWords.includes(m) && !words.includes(m));
  state.selectedMoods = [...words, ...state.selectedMoods];
  state.quadState = { point: { v, a }, autoWords: words };
  store.saveMoodState();
  applyMoodTheme(state);
  renderToday();
}

export function pickQuadPoint(ev) {
  const rect = ev.currentTarget.getBoundingClientRect();
  const v = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
  const a = Math.max(-1, Math.min(1, 1 - ((ev.clientY - rect.top) / rect.height) * 2));
  setQuadPoint(v, a);
}

export function toggleQuadWord(word) {
  const state = store.getState();
  if (state.selectedMoods.includes(word)) {
    if (state.selectedMoods.length > 1) state.selectedMoods = state.selectedMoods.filter((m) => m !== word);
    state.quadState.autoWords = state.quadState.autoWords.filter((m) => m !== word);
    store.saveMoodState();
    applyMoodTheme(state);
    renderToday();
  } else {
    const w = QUAD_WORDS.find((x) => x[0] === word);
    if (w) setQuadPoint(w[1], w[2]);
  }
}

export function clearQuad() {
  const state = store.getState();
  state.selectedMoods = state.selectedMoods.filter((m) => !state.quadState.autoWords.includes(m));
  if (!state.selectedMoods.length) state.selectedMoods = ["😌 잔잔·평온"];
  state.quadState = { point: null, autoWords: [] };
  store.saveMoodState();
  applyMoodTheme(state);
  renderToday();
}

export function toggleMood(m) {
  const state = store.getState();
  if (state.selectedMoods.includes(m)) {
    if (state.selectedMoods.length > 1) state.selectedMoods = state.selectedMoods.filter((x) => x !== m);
  } else {
    state.selectedMoods = [m, ...state.selectedMoods];
  }
  store.saveMoodState();
  applyMoodTheme(state);
  renderToday();
}

export function setQuickMood(m) {
  const state = store.getState();
  state.quickDefault.mood = m;
  store.saveQuickDefault();
  renderToday();
}

export function setQuickSat(n) {
  const state = store.getState();
  state.quickDefault.sat = n;
  store.saveQuickDefault();
  renderToday();
}

export function setCaptureDayOffset(n) {
  store.getState().captureDayOffset = Math.max(-3, Math.min(3, Number(n) || 0));
  renderToday();
}

export function onCaptureTime(v) {
  store.getState().captureTime = v || "";
  renderToday();
}

export function resetCaptureWhen() {
  const state = store.getState();
  state.captureDayOffset = 0;
  state.captureTime = "";
  renderToday();
}

export function setDurationChip(n) {
  const state = store.getState();
  state.selectedDurationMin = Number(n) || 0;
  state.customDurationMin = "";
  renderToday();
}

export function onCustomDuration(v) {
  store.getState().customDurationMin = v;
  if (typeof document !== "undefined") {
    document.querySelectorAll(".dur-chip").forEach((c) => c.classList.remove("on"));
  }
}

export function sendCaptureWithDuration(rawText, source, metaBase) {
  const state = store.getState();
  const original = String(rawText || "").trim();
  const validation = validateCaptureForm({
    text: original,
    durationMin: state.customDurationMin || state.selectedDurationMin,
    date: metaBase && metaBase.date,
    time: metaBase && metaBase.time,
    satisfaction: metaBase && metaBase.satisfaction,
  });
  if (!validation.valid) {
    toast(validation.firstMessage, "warn");
    return null;
  }

  store.addRecentInput(original, (metaBase && metaBase.theme) || "");
  const dur = effectiveDurationMin(state);
  const meta = { ...metaBase, thought: original };
  let text = original;
  if (dur > 0 && !/\d+\s*분/.test(original)) {
    meta.durationMin = dur;
    text = `${original} ${dur}분`;
  }
  state.selectedDurationMin = 0;
  state.customDurationMin = "";
  return sendCapture(text, source, meta);
}

export function submitCapture() {
  const state = store.getState();
  const inp = typeof document !== "undefined" ? document.getElementById("cap-input") : null;
  const original = inp ? inp.value : state.captureText;
  return sendCaptureWithDuration(original, "PWA", {
    theme: state.selectedTheme,
    goalId: state.selectedGoalId,
    moodAfter: moodAfterString(state),
    satisfaction: state.selectedSat,
    ...captureDateTimeMeta(),
  });
}

export function todayDailyLog(state = store.getState(), targetDate = store.getTodayDate()) {
  const rows = (state.cache.VisionPhotos || []).filter(
    (r) => String(r.ItemType) === "DAILY_LOG" && String(r.SlotOrDate).slice(0, 10) === targetDate
  );
  return rows.find((r) => String(r.Year) === state.visionYear) || rows[0] || null;
}

export async function saveGratitude() {
  const state = store.getState();
  const targetDate = store.getTodayDate();
  const existing = todayDailyLog(state, targetDate);
  const oneLine = [state.gratitude.l1.trim(), state.gratitude.l2.trim()].filter(Boolean).join("\n");
  if (!oneLine) {
    toast("감사일기를 한 줄이라도 적어주세요.", "warn");
    return;
  }
  const r = await postAndRefresh(
    {
      mode: "save_daily_log",
      year: targetDate.slice(0, 4),
      date: targetDate,
      oneLine,
      habitDone: existing ? String(existing.URLOrHabitDone) === "TRUE" : false,
      habitTitle: existing ? String(existing.Reason || "") : "",
    },
    "VisionPhotos",
    "🙏 오늘 감사일기 저장"
  );
  if (r) {
    state.gratitude.dirty = false;
    renderToday();
  }
}

/* === STEP 05 Date Switching & Context Modes === */
export function setTodayDashboardDate(dateStr) {
  store.setTodayDate(dateStr);
  renderToday();
  if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
}

export function shiftTodayDashboardDate(deltaDays) {
  const cur = store.getTodayDate();
  setTodayDashboardDate(addDaysToDateStr(cur, deltaDays));
}

export function resetTodayDashboardDate() {
  store.setTodayDate("");
  renderToday();
  if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
}

export function switchTodayContextMode(modeId) {
  store.setActiveMode(modeId);
  const def = store.getActiveMode();
  renderToday();
  if (typeof globalThis.refreshNavigation === "function") globalThis.refreshNavigation();
  toast(`${def.icon} '${def.label}' 모드로 전환했습니다. (위젯 순서·즐겨찾기 저장됨)`, "info");
}

/* === STEP 05 Core Tasks TOP 3 Actions (Pin, Complete, Postpone, Detail) === */
async function ensureActivityUnifiedRecord(actItem) {
  const state = store.getState();
  let list = state.unifiedCache.activities || [];
  let found = list.find(
    (r) =>
      (actItem.recordId && r.recordId === actItem.recordId) ||
      (actItem.nativeId && r.data && String(r.data.ActID) === String(actItem.nativeId))
  );
  if (!found && store.isConfigured()) {
    const res = await unifiedListRecords("activities", {}, { openModalOnMissing: false });
    list = res.records || [];
    found = list.find((r) => actItem.nativeId && r.data && String(r.data.ActID) === String(actItem.nativeId));
  }
  return found || null;
}

export function togglePinTop3Action(itemId) {
  const res = store.togglePinTop3(itemId);
  if (res.full) {
    toast("📌 핵심 업무 TOP 3는 최대 3개까지 고정할 수 있습니다. 기존 고정을 해제해 주세요.", "warn");
    return false;
  }
  renderToday();
  toast(res.pinned ? "📌 오늘의 핵심 업무 TOP 3에 고정했습니다." : "📌 TOP 3 고정을 해제했습니다.", "ok");
  return true;
}

export async function completeTop3Task(itemId) {
  if (top3ActionBusy) return false;
  const targetDate = store.getTodayDate();
  const { allCandidates } = computeTop3Tasks(store.getState(), targetDate);
  const item = allCandidates.find((c) => c.id === itemId);
  if (!item) return false;

  if (item.kind === "goal") {
    if (typeof globalThis.openGoalModal === "function") {
      globalThis.openGoalModal(item.goalId, "logs");
    }
    toast("🎯 목표 완료는 만다라트 상세 모달에서 근거와 함께 기록할 수 있습니다.", "info");
    return true;
  }

  top3ActionBusy = true;
  try {
    const rec = await ensureActivityUnifiedRecord(item);
    if (!rec) {
      toast("❌ 원본 레코드(activities)를 찾지 못했습니다. 동기화 후 다시 시도해 주세요.", "error");
      return false;
    }
    const prevStatus = rec.data.Status || "todo";
    const nextStatus = item.completed ? "todo" : "completed";
    const upd = await unifiedUpdateRecord(
      "activities",
      rec.recordId,
      { Status: nextStatus },
      { expectedVersion: rec.version, operationId: genUUID() }
    );
    renderToday();
    if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
    toast(nextStatus === "completed" ? `✅ '${item.title}' 완료 처리되었습니다.` : `↩️ '${item.title}' 미완료로 되돌렸습니다.`, "ok");

    if (upd && upd.record) {
      showUndoBanner({
        message: nextStatus === "completed" ? `'${item.title.slice(0, 20)}' 완료 처리됨` : `'${item.title.slice(0, 20)}' 상태 변경됨`,
        actionLabel: "실행 취소",
        onUndo: async () => {
          try {
            await unifiedUpdateRecord(
              "activities",
              upd.record.recordId,
              { Status: prevStatus },
              { expectedVersion: upd.record.version, operationId: genUUID() }
            );
            renderToday();
            if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
            toast("↩️ 완료 상태를 되돌렸습니다.", "ok");
          } catch (e) {
            toast(`❌ 실행 취소 실패: ${e.message || e}`, "error");
          }
        },
      });
    }
    return true;
  } catch (err) {
    toast(`❌ 상태 변경 실패: ${err.message || err}`, "error");
    return false;
  } finally {
    top3ActionBusy = false;
  }
}

export async function postponeTop3Task(itemId, days = 1) {
  if (top3ActionBusy) return false;
  const targetDate = store.getTodayDate();
  const { allCandidates } = computeTop3Tasks(store.getState(), targetDate);
  const item = allCandidates.find((c) => c.id === itemId);
  if (!item) return false;
  if (item.kind !== "activity") {
    toast("🎯 목표 항목은 기한 연기 대신 만다라트 상세에서 분기를 조정할 수 있습니다.", "info");
    return false;
  }

  top3ActionBusy = true;
  try {
    const rec = await ensureActivityUnifiedRecord(item);
    if (!rec) {
      toast("❌ 원본 레코드(activities)를 찾지 못했습니다.", "error");
      return false;
    }
    const prevDate = String(rec.data.Date || targetDate).slice(0, 10);
    const nextDate = addDaysToDateStr(prevDate, days);
    const prevStatus = rec.data.Status || "todo";
    const prevEnv = rec.data.Environment === undefined ? "" : String(rec.data.Environment);
    const meta = parseTaskMeta(prevEnv, rec.data.Theme || "");
    if (prevDate && !meta.hist.includes(prevDate)) meta.hist.push(prevDate);
    const nextEnv = encodeTaskMeta(meta);
    const upd = await unifiedUpdateRecord(
      "activities",
      rec.recordId,
      { Date: nextDate, Status: "deferred", Environment: nextEnv },
      { expectedVersion: rec.version, operationId: genUUID() }
    );
    renderToday();
    if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
    toast(`⏭️ '${item.title}'을(를) ${nextDate}로 연기했습니다. (이전 마감일 이력 보존)`, "ok");

    if (upd && upd.record) {
      showUndoBanner({
        message: `'${item.title.slice(0, 18)}' → ${nextDate}로 연기됨`,
        actionLabel: "실행 취소",
        onUndo: async () => {
          try {
            await unifiedUpdateRecord(
              "activities",
              upd.record.recordId,
              { Date: prevDate, Status: prevStatus, Environment: prevEnv },
              { expectedVersion: upd.record.version, operationId: genUUID() }
            );
            renderToday();
            if (typeof globalThis.renderRightPanel === "function") globalThis.renderRightPanel();
            toast(`↩️ 일정을 ${prevDate}로 되돌렸습니다.`, "ok");
          } catch (e) {
            toast(`❌ 실행 취소 실패: ${e.message || e}`, "error");
          }
        },
      });
    }
    return true;
  } catch (err) {
    toast(`❌ 연기 실패: ${err.message || err}`, "error");
    return false;
  } finally {
    top3ActionBusy = false;
  }
}

export function openTop3DetailModal(itemId) {
  const targetDate = store.getTodayDate();
  const { allCandidates } = computeTop3Tasks(store.getState(), targetDate);
  const item = allCandidates.find((c) => c.id === itemId);
  if (!item) return;

  if (item.kind === "goal" && typeof globalThis.openGoalModal === "function") {
    globalThis.openGoalModal(item.goalId, "logs");
    return;
  }

  openModal({
    title: "🎯 핵심 업무 상세",
    bodyHtml: `
      <div style="margin-bottom:12px;">
        <div style="font-size:1.05rem;font-weight:900;margin-bottom:6px;" data-sensitive="true">${esc(item.title)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          <span class="pill ${item.pinned ? "p-pri" : "p-gray"}">${item.pinned ? "📌 TOP 3 고정됨" : "자동 후보"}</span>
          <span class="pill ${item.completed ? "p-ok" : "p-warn"}">${item.completed ? "완료" : esc(item.status)}</span>
          <span class="pill p-gray">우선순위: ${esc(item.priority)}</span>
        </div>
        <div class="item-row"><span style="color:var(--muted);">기한</span><strong>${esc(item.dueDate)}${item.time ? ` ${esc(item.time)}` : ""}</strong></div>
        <div class="item-row"><span style="color:var(--muted);">역할</span><strong>${esc(item.role)}</strong></div>
        <div class="item-row"><span style="color:var(--muted);">프로젝트</span><strong data-sensitive="true">${esc(item.project)}</strong></div>
        <div class="item-row"><span style="color:var(--muted);">예상 소요 시간</span><strong>${item.estimatedMin > 0 ? formatMinutes(item.estimatedMin) : "미입력"}</strong></div>
        <div class="item-row"><span style="color:var(--muted);">데이터 원본</span><strong>${esc(item.sourceKey)} (${esc(item.nativeId || "-")})</strong></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
        <button type="button" class="btn btn-sm" onclick="togglePinTop3Action('${esc(item.id)}');openTop3DetailModal('${esc(item.id)}')">${item.pinned ? "📌 고정 해제" : "📌 TOP 3 고정"}</button>
        <button type="button" class="btn btn-sm" onclick="closeModal();postponeTop3Task('${esc(item.id)}', 1)">⏭️ 내일로 연기</button>
        <button type="button" class="btn btn-pri btn-sm" onclick="closeModal();completeTop3Task('${esc(item.id)}')">${item.completed ? "↩️ 미완료로" : "✅ 완료 체크"}</button>
      </div>`,
  });
}

export function openTop3PickerSheet() {
  const targetDate = store.getTodayDate();
  const { allCandidates } = computeTop3Tasks(store.getState(), targetDate);
  const pinnedIds = store.getState().prefs.pinnedTop3Ids || [];

  const rowsHtml = allCandidates
    .slice(0, 20)
    .map((c) => {
      const isPinned = pinnedIds.includes(c.id);
      return `<div class="item-row">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:800;font-size:.84rem;" data-sensitive="true">${esc(c.title)}</div>
          <div style="font-size:.72rem;color:var(--muted);">${esc(c.kind === "goal" ? "목표" : "업무")} · ${esc(c.dueDate)} · ${esc(c.role)} · ${esc(c.priority)}</div>
        </div>
        <button type="button" class="btn btn-sm ${isPinned ? "btn-pri" : ""}" onclick="togglePinTop3Action('${esc(c.id)}');openTop3PickerSheet()">${isPinned ? "📌 고정됨" : "고정"}</button>
      </div>`;
    })
    .join("");

  openBottomSheet({
    title: `📌 핵심 업무 TOP 3 고정 선택 (${pinnedIds.length}/3)`,
    bodyHtml: `
      <div style="font-size:.78rem;color:var(--muted);margin-bottom:10px;">최대 3개까지 직접 고정할 수 있습니다. 새로고침 후에도 유지됩니다.</div>
      ${rowsHtml || renderEmptyState({ title: "선택할 업무·목표가 없습니다.", description: "할 일을 먼저 추가해보세요." })}
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" onclick="closeBottomSheet();openQuickAddSheet({ category: 'task', pinToTop3: true })">＋ 새 할 일 추가·고정</button>
        <button type="button" class="btn btn-pri btn-sm" onclick="closeBottomSheet()">완료</button>
      </div>`,
  });
}

/* === STEP 05 Inline Quick Memo & Daily Reflection Savers === */
export async function submitInlineQuickMemo() {
  if (quickMemoBusy || typeof document === "undefined") return false;
  const inp = document.getElementById("today-quick-memo-input");
  const text = (inp?.value || "").trim();
  if (!text) {
    toast("메모 내용을 입력해주세요.", "warn");
    return false;
  }
  quickMemoBusy = true;
  try {
    const res = await executeQuickAdd("memo", { rawText: text }, { operationId: genUUID() });
    if (!res.ok) {
      toast(res.error || "메모 저장 실패", "warn");
      return false;
    }
    if (inp) inp.value = "";
    renderToday();
    toast("📝 빠른 메모를 Inbox 원본에 저장했습니다.", "ok");
    if (res.canUndo && res.undo) {
      showUndoBanner({
        message: "빠른 메모가 저장되었습니다.",
        actionLabel: "실행 취소",
        onUndo: async () => {
          await res.undo();
          renderToday();
          toast("↩️ 메모 저장을 취소했습니다.", "ok");
        },
      });
    }
    return true;
  } catch (err) {
    toast(`❌ 메모 저장 실패: ${err.message || err}`, "error");
    return false;
  } finally {
    quickMemoBusy = false;
  }
}

export async function saveInlineDailyReflection() {
  if (dailyReflectionBusy || typeof document === "undefined") return false;
  const targetDate = store.getTodayDate();
  const kw1 = (document.getElementById("today-ref-kw1")?.value || "").trim();
  const emotion = (document.getElementById("today-ref-emo")?.value || "").trim();
  const note = (document.getElementById("today-ref-note")?.value || "").trim();
  const sentence = (document.getElementById("today-ref-sentence")?.value || "").trim();

  if (!kw1 && !note && !sentence) {
    toast("키워드, 메모 또는 한 문장을 하나 이상 입력해주세요.", "warn");
    return false;
  }

  dailyReflectionBusy = true;
  try {
    const res = await executeQuickAdd(
      "reflection",
      { date: targetDate, kw1, emotion, note, storySentence: sentence },
      { operationId: genUUID() }
    );
    if (!res.ok) {
      toast(res.error || "하루 회고 저장 실패", "warn");
      return false;
    }
    renderToday();
    toast("🪞 하루 회고를 Reflection 원본에 저장했습니다.", "ok");
    if (res.canUndo && res.undo) {
      showUndoBanner({
        message: `${targetDate} 하루 회고가 저장되었습니다.`,
        actionLabel: "실행 취소",
        onUndo: async () => {
          await res.undo();
          renderToday();
          toast("↩️ 하루 회고 저장을 취소했습니다.", "ok");
        },
      });
    }
    return true;
  } catch (err) {
    toast(`❌ 하루 회고 저장 실패: ${err.message || err}`, "error");
    return false;
  } finally {
    dailyReflectionBusy = false;
  }
}

/* === Today Dashboard Card Reorder & Hide Customizer (Per-Mode) === */
export function openTodayCustomizer() {
  const state = store.getState();
  const mode = store.getActiveMode();
  const order = state.prefs.todayCardOrder || TODAY_DEFAULT_CARD_ORDER;
  const hidden = new Set(state.prefs.hiddenTodayCards || []);

  const rowsHtml = order
    .map((cardId, idx) => {
      const meta = TODAY_CARD_META[cardId] || { label: cardId, description: "" };
      const isHidden = hidden.has(cardId);
      return `<div class="item-row">
        <div style="min-width:0;flex:1;">
          <div><strong>${esc(meta.label)}</strong> ${isHidden ? '<span class="pill p-gray">숨김</span>' : '<span class="pill p-ok">표시</span>'}</div>
          <div style="font-size:.73rem;color:var(--muted);">${esc(meta.description)}</div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" aria-label="${esc(meta.label)} 위로 이동" ${idx === 0 ? "disabled" : ""} onclick="moveTodayCardAction('${esc(cardId)}',-1)">↑</button>
          <button type="button" class="btn btn-sm" aria-label="${esc(meta.label)} 아래로 이동" ${idx === order.length - 1 ? "disabled" : ""} onclick="moveTodayCardAction('${esc(cardId)}',1)">↓</button>
          <button type="button" class="btn btn-sm ${isHidden ? "btn-pri" : ""}" onclick="toggleHideTodayCard('${esc(cardId)}',${isHidden ? "false" : "true"})">${isHidden ? "표시" : "숨기기"}</button>
        </div>
      </div>`;
    })
    .join("");

  openBottomSheet({
    title: `🧩 카드 편집 · ${mode.icon} ${mode.label} 모드`,
    bodyHtml: `
      <div style="font-size:.8rem;color:var(--muted);margin-bottom:10px;">현재 <strong>${esc(mode.label)}</strong> 모드의 카드 표시·순서를 저장합니다. 모드를 바꿔도 각 모드 설정이 유지됩니다.</div>
      ${rowsHtml}
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" onclick="resetTodayCardLayout()">↺ 이 모드 기본값 복원</button>
        <button type="button" class="btn btn-pri btn-sm" onclick="closeBottomSheet()">완료</button>
      </div>`,
  });
}

export function moveTodayCardAction(cardId, delta) {
  store.moveTodayCard(cardId, delta);
  renderToday();
  openTodayCustomizer();
}

export function toggleHideTodayCard(cardId, hide) {
  store.setTodayCardHidden(cardId, hide);
  renderToday();
  openTodayCustomizer();
  const meta = TODAY_CARD_META[cardId];
  if (hide) {
    showUndoBanner({
      message: `'${meta ? meta.label : cardId}' 카드를 숨겼습니다.`,
      actionLabel: "되돌리기",
      onUndo: () => {
        store.setTodayCardHidden(cardId, false);
        renderToday();
        toast("✅ 카드를 다시 표시했습니다.", "ok");
      },
    });
  }
}

export function resetTodayCardLayout() {
  store.resetTodayLayout();
  renderToday();
  if (typeof globalThis.refreshNavigation === "function") globalThis.refreshNavigation();
  closeBottomSheet();
  toast("✅ 현재 모드의 카드 배치와 즐겨찾기를 기본값으로 복원했습니다.", "ok");
}

/* === Section 1: Today Top Header (Greeting, Profile, Y/M/W Progress, Sync, Condition, Date Switcher, Context Modes) === */
function todayTopHeaderHtml(state, targetDate) {
  const tz = state.prefs.timezone || "Asia/Seoul";
  const now = new Date();
  const greet = getTimeGreeting(now, tz);
  const cal = computeCalendarProgress(targetDate, now, tz);
  const userName = state.prefs.userName || "도또";
  const syncSnap = computeSyncStatus(state);
  const cond = computeTodayCondition(state, targetDate);
  const activeMode = store.getActiveMode();
  const hiddenCount = (state.prefs.hiddenTodayCards || []).length;

  const modePills = TODAY_CONTEXT_MODES.map((m) => {
    const isAct = m.id === activeMode.id;
    return `<button type="button" class="filter-chip mode-pill ${isAct ? "active" : ""}" data-today-mode="${esc(m.id)}" aria-pressed="${isAct ? "true" : "false"}" onclick="switchTodayContextMode('${esc(m.id)}')">${esc(m.icon)} ${esc(m.label)}</button>`;
  }).join("");

  return `
    <section class="card today-header-card" id="today-top-header" aria-label="오늘 요약 헤더">
      <div class="today-header-top">
        <div class="today-profile-block">
          <div class="profile-avatar today-avatar" aria-hidden="true">${esc(userName.slice(0, 1))}</div>
          <div style="min-width:0;flex:1;">
            <div class="today-greeting-line">${esc(greet.icon)} ${esc(greet.greeting)}, <strong>${esc(userName)}</strong>님</div>
            <div class="today-date-line">
              <strong id="today-active-date-label">${esc(formatDate(targetDate))} (${esc(cal.weekdayKo)})</strong>
              ${cal.isToday ? '<span class="pill p-ok">오늘</span>' : '<span class="pill p-warn">날짜 조회</span>'}
              <span class="pill p-gray">${esc(activeMode.icon)} ${esc(activeMode.label)} 모드</span>
            </div>
          </div>
        </div>
        <div class="today-header-actions">
          <button type="button" class="sync-pill ${esc(syncSnap.tone)}" id="today-sync-pill" onclick="openSyncStatusModal()" title="동기화 상태 상세 보기">
            <span>${esc(syncSnap.icon)}</span><span>${esc(syncSnap.label)}</span>
          </button>
          <button type="button" class="btn btn-pri btn-sm" onclick="openQuickAddSheet()">＋ 빠른 기록</button>
          <button type="button" class="btn btn-sm" id="today-customize-btn" onclick="openTodayCustomizer()">🧩 카드 편집${hiddenCount ? ` (${hiddenCount})` : ""}</button>
        </div>
      </div>

      <div class="today-meta-strip">
        <div class="today-condition-box" id="today-condition-box">
          <span class="today-meta-label">🩺 오늘의 컨디션</span>
          <strong data-sensitive="true" data-condition-recorded="${cond.recorded ? "true" : "false"}">${esc(cond.summary)}</strong>
          <button type="button" class="btn btn-sm" style="min-height:30px;padding:3px 9px;font-size:.72rem;" onclick="openQuickAddSheet({ category: 'condition', date: '${esc(targetDate)}' })">${cond.recorded ? "갱신" : "+ 기록"}</button>
        </div>
        <div class="today-date-switcher" role="group" aria-label="기준 날짜 변경">
          <button type="button" class="btn btn-sm" aria-label="이전 날짜" onclick="shiftTodayDashboardDate(-1)">◀</button>
          <input id="today-date-picker" type="date" aria-label="조회 날짜 선택" value="${esc(targetDate)}" onchange="setTodayDashboardDate(this.value)" />
          <button type="button" class="btn btn-sm" aria-label="다음 날짜" onclick="shiftTodayDashboardDate(1)">▶</button>
          ${!cal.isToday ? `<button type="button" class="btn btn-pri btn-sm" onclick="resetTodayDashboardDate()">오늘로</button>` : ""}
        </div>
      </div>

      <div class="today-progress-trio" aria-label="올해·이번 달·이번 주 진행률">
        <div class="mini-prog-item">
          <div class="mini-prog-hd"><span>올해 (${cal.year})</span><strong>${cal.yearPct}%</strong></div>
          <div class="track"><div class="fill" style="width:${cal.yearPct}%;background:var(--manda);"></div></div>
        </div>
        <div class="mini-prog-item">
          <div class="mini-prog-hd"><span>이번 달 (${cal.month}월)</span><strong>${cal.monthPct}%</strong></div>
          <div class="track"><div class="fill" style="width:${cal.monthPct}%;background:var(--me);"></div></div>
        </div>
        <div class="mini-prog-item">
          <div class="mini-prog-hd"><span>이번 주 (${cal.isoWeekDay}/7일)</span><strong>${cal.weekPct}%</strong></div>
          <div class="track"><div class="fill" style="width:${cal.weekPct}%;background:var(--manage);"></div></div>
        </div>
      </div>

      <div class="today-mode-bar" role="group" aria-label="상황별 모드 선택">
        <span class="today-mode-label">모드</span>
        <div class="today-mode-scroll">${modePills}</div>
      </div>
    </section>`;
}

/* === Section 2: 8 Core KPIs (distinguishing 0 vs 미기록) === */
function kpiSummaryHtml(state, targetDate) {
  const m = computeTodayMetrics(state, targetDate);
  const accentMap = {
    tasks: "var(--me)",
    habits: "var(--domain-health)",
    focus: "var(--pri)",
    workout: "var(--domain-health)",
    budget: "var(--domain-finance)",
    todayExpense: "var(--domain-finance)",
    nextSchedule: "var(--domain-academic)",
    goalProgress: "var(--manda)",
  };
  const clickMap = {
    tasks: `openQuickAddSheet({ category: 'task', date: '${esc(targetDate)}' })`,
    habits: `openQuickAddSheet({ category: 'habit', date: '${esc(targetDate)}' })`,
    focus: "switchTab('insights')",
    workout: `openQuickAddSheet({ category: 'workout', date: '${esc(targetDate)}' })`,
    budget: `openQuickAddSheet({ category: 'expense', date: '${esc(targetDate)}' })`,
    todayExpense: `openQuickAddSheet({ category: 'expense', date: '${esc(targetDate)}' })`,
    nextSchedule: `openQuickAddSheet({ category: 'schedule', date: '${esc(targetDate)}' })`,
    goalProgress: "switchTab('mandalart')",
  };

  return `<div class="kpi-grid kpi-grid-8" id="today-kpi-grid" aria-label="오늘의 핵심 지표 8종">
    ${m.list
      .map((item) => {
        const badge =
          item.status === "unrecorded"
            ? '<span class="pill p-gray" style="font-size:.64rem;">미기록</span>'
            : item.status === "zero"
              ? '<span class="pill p-warn" style="font-size:.64rem;">0</span>'
              : "";
        return `<div class="kpi-wrap" data-kpi-id="${esc(item.id)}" data-kpi-status="${esc(item.status)}">
          ${renderKpiCard({
            label: item.label,
            value: item.displayValue,
            sub: item.sub,
            accent: accentMap[item.id] || "var(--peach)",
            sensitive: Boolean(item.sensitive),
            badgeHtml: badge,
            onClick: clickMap[item.id] || "",
          })}
        </div>`;
      })
      .join("")}
  </div>`;
}

/* === Section 3: Core Tasks TOP 3 === */
function top3CardHtml(state, targetDate) {
  const { items, pinnedCount } = computeTop3Tasks(state, targetDate);

  const rowsHtml = items.length
    ? items
        .map((t, idx) => {
          const priCls = t.priority === "높음" ? "p-dan" : t.priority === "낮음" ? "p-gray" : "p-warn";
          return `<div class="top3-row ${t.completed ? "is-done" : ""}" data-top3-id="${esc(t.id)}">
            <div class="top3-main">
              <div class="top3-title-line">
                <span class="top3-rank">${idx + 1}</span>
                <strong class="top3-title" data-sensitive="true">${esc(t.title)}</strong>
                ${t.pinned ? '<span class="pill p-pri">📌 고정</span>' : '<span class="pill p-gray">추천</span>'}
                <span class="pill ${priCls}">${esc(t.priority)}</span>
              </div>
              <div class="top3-meta">
                <span>🗓 ${esc(t.dueDate)}</span>
                <span>👤 ${esc(t.role)}</span>
                <span data-sensitive="true">🗂 ${esc(t.project)}</span>
                <span>⏱ ${t.estimatedMin > 0 ? formatMinutes(t.estimatedMin) : "미입력"}</span>
              </div>
            </div>
            <div class="top3-actions">
              <button type="button" class="btn btn-sm ${t.completed ? "btn-pri" : ""}" aria-label="${esc(t.title)} 완료 토글" onclick="completeTop3Task('${esc(t.id)}')">${t.completed ? "✅ 완료됨" : "☐ 완료"}</button>
              ${t.kind === "activity" ? `<button type="button" class="btn btn-sm" aria-label="${esc(t.title)} 내일로 연기" onclick="postponeTop3Task('${esc(t.id)}', 1)">⏭️ 연기</button>` : ""}
              <button type="button" class="btn btn-sm ${t.pinned ? "btn-pri" : ""}" aria-label="${esc(t.title)} 고정 토글" onclick="togglePinTop3Action('${esc(t.id)}')">${t.pinned ? "📌" : "고정"}</button>
              <button type="button" class="btn btn-sm" onclick="openTop3DetailModal('${esc(t.id)}')">상세</button>
            </div>
          </div>`;
        })
        .join("")
    : renderEmptyState({
        icon: "🎯",
        title: "오늘의 핵심 업무 TOP 3가 비어 있습니다.",
        description: "중요한 할 일을 추가하거나 기존 업무·목표를 고정해 보세요.",
        actionHtml: `<button type="button" class="btn btn-pri btn-sm" onclick="openQuickAddSheet({ category: 'task', pinToTop3: true, date: '${esc(targetDate)}' })">＋ 핵심 업무 추가</button>`,
      });

  return `<div class="card" id="today-top3-card">
    <div class="card-hd">
      <span>🎯 오늘의 핵심 업무 TOP 3 <span class="badge">고정 ${pinnedCount}/3</span></span>
      <span class="card-hd-actions">
        <button type="button" class="btn btn-sm" onclick="openTop3PickerSheet()">📌 고정 선택</button>
        <button type="button" class="btn btn-pri btn-sm" onclick="openQuickAddSheet({ category: 'task', pinToTop3: true, date: '${esc(targetDate)}' })">＋ 할 일</button>
      </span>
    </div>
    ${rowsHtml}
  </div>`;
}

/* === Section 4: Today 11 Core Cards === */
function scheduleCardHtml(cardsData, targetDate) {
  const rows = cardsData.schedule
    .map(
      (s) => `<div class="item-row">
        <div style="min-width:0;flex:1;">
          <div><strong>${esc(s.Time || "종일")}</strong> · <span data-sensitive="true">${esc(s.Action || "")}</span></div>
          <div style="font-size:.73rem;color:var(--muted);">${esc(s.Category || s.Theme || "일정")} · ${s.DurationMin ? `${s.DurationMin}분` : "시간 미입력"} · ${esc(s.Status || "completed")}</div>
        </div>
        <span class="pill ${String(s.Status).toLowerCase() === "scheduled" ? "p-pri" : "p-ok"}">${String(s.Status).toLowerCase() === "scheduled" ? "예정" : "기록"}</span>
      </div>`
    )
    .join("");

  return `<div class="card">
    <div class="card-hd">
      <span>📅 오늘의 일정 (${cardsData.schedule.length}건)</span>
      <button type="button" class="btn btn-sm" onclick="openQuickAddSheet({ category: 'schedule', date: '${esc(targetDate)}' })">＋ 일정 추가</button>
    </div>
    ${
      rows ||
      renderEmptyState({
        icon: "📅",
        title: "등록된 일정이 없습니다.",
        description: "일정을 추가하면 오늘 타임라인과 다음 일정 지표에 바로 반영됩니다.",
      })
    }
  </div>`;
}

function workoutCardHtml(cardsData, targetDate) {
  let body = "";
  if (!cardsData.workoutsLoaded) {
    body = renderEmptyState({
      icon: "🏋️",
      title: "운동 원본 미동기화",
      description: "동기화하면 건강 트래커의 운동 기록과 요일별 분할 루틴이 표시됩니다.",
    });
  } else if (cardsData.todayWorkouts.length) {
    const setRows = cardsData.todayWorkouts
      .map((r) => {
        const d = r.data || {};
        return `<div class="item-row">
          <div><strong>${esc(d.exerciseName || "운동")}</strong> <span class="pill p-ok">${esc(d.workoutType || "")}</span></div>
          <div style="font-size:.78rem;color:var(--muted);">${d.setNumber ? `${d.setNumber}세트` : ""} ${d.weightKg ? `${d.weightKg}kg` : ""} ${d.reps ? `× ${d.reps}회` : ""} ${d.durationMin ? `${d.durationMin}분` : ""}</div>
        </div>`;
      })
      .join("");
    body = setRows;
  } else {
    body = renderEmptyState({
      icon: "🏋️",
      title: "오늘 운동 기록 0세트",
      description: "운동 세트를 기록하면 건강 트래커(health.workouts) 원본에 저장됩니다.",
    });
  }

  const routineHtml = cardsData.todayRoutines.length
    ? `<div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);">
        <div style="font-size:.74rem;font-weight:800;color:var(--muted);margin-bottom:4px;">📋 ${esc(cardsData.weekdayKo)}요일 분할 루틴 가이드</div>
        ${cardsData.todayRoutines
          .map(
            (r) =>
              `<div style="font-size:.78rem;margin:3px 0;">• <strong>${esc(r.data.exerciseName)}</strong> (${esc(r.data.bodyPart || "")} · ${esc(r.data.targetSetsReps || "")})</div>`
          )
          .join("")}
      </div>`
    : "";

  return `<div class="card">
    <div class="card-hd">
      <span>🏋️ 오늘 운동 (${cardsData.todayWorkouts.length}세트)</span>
      <button type="button" class="btn btn-sm" onclick="openQuickAddSheet({ category: 'workout', date: '${esc(targetDate)}' })">＋ 운동 기록</button>
    </div>
    ${body}
    ${routineHtml}
  </div>`;
}

function mealsCardHtml() {
  return `<div class="card" data-planned-card="meals">
    <div class="card-hd">
      <span>🍽️ 식사 요약</span>
      <span class="pill p-gray">준비 중</span>
    </div>
    <div class="state-box" style="text-align:left;padding:12px;">
      <div class="state-box-title">🚧 Nutrition Tracker (식단 원본) 준비 중</div>
      <div style="margin-top:4px;font-size:.8rem;line-height:1.5;">식사·칼로리·단백질 기록 원본 시트는 다음 단계에서 구축 예정입니다. 현재는 임의의 샘플 식사나 가짜 칼로리를 표시하지 않습니다.</div>
    </div>
  </div>`;
}

function outfitCardHtml(cardsData, targetDate) {
  const o = cardsData.todayOutfit;
  const body = o
    ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        ${o.occasion ? `<span class="pill p-pri">${esc(o.occasion)}</span>` : ""}
        ${o.weatherForecast || o.temperature ? `<span class="pill p-gray">🌤 ${esc([o.weatherForecast, o.temperature].filter(Boolean).join(" "))}</span>` : ""}
        ${o.outfitStatus ? `<span class="pill p-ok">${esc(o.outfitStatus)}</span>` : ""}
      </div>
      <div class="outfit-grid">
        ${[
          ["아우터", o.outer],
          ["상의", o.top],
          ["하의", o.bottom],
          ["신발", o.shoes],
          ["가방·소품", o.bagAccessories],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => `<div class="outfit-chip"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`)
          .join("")}
      </div>
      ${o.stylingPoint ? `<div style="font-size:.76rem;color:var(--muted);margin-top:8px;">💡 ${esc(o.stylingPoint)}</div>` : ""}`
    : renderEmptyState({
        icon: "👗",
        title: cardsData.outfitLoaded ? "선택 날짜에 등록된 코디가 없습니다." : "코디 플래너 미동기화",
        description: "7일 코디 플래너에 코디를 등록하거나 Planner 화면에서 확인하세요.",
      });

  return `<div class="card">
    <div class="card-hd">
      <span>👗 오늘의 코디</span>
      <span class="card-hd-actions">
        <button type="button" class="btn btn-sm" onclick="switchTab('planner')">Planner →</button>
        <button type="button" class="btn btn-sm" onclick="openQuickAddSheet({ category: 'outfit', date: '${esc(targetDate)}' })">＋ 코디 기록</button>
      </span>
    </div>
    ${body}
  </div>`;
}

function expensesCardHtml(cardsData, targetDate) {
  let body = "";
  if (!cardsData.expensesLoaded) {
    body = renderEmptyState({
      icon: "💸",
      title: "재정 원본 미동기화",
      description: "동기화하면 월급 관리 예산 플래너의 최근 지출 내역이 표시됩니다.",
    });
  } else if (cardsData.recentExpenses.length === 0) {
    body = renderEmptyState({
      icon: "💸",
      title: "기록된 지출 내역이 없습니다.",
      description: "지출을 기록하면 finance.expenses 원본에 즉시 반영됩니다.",
    });
  } else {
    body = cardsData.recentExpenses
      .map(
        (e) => `<div class="item-row">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:800;" data-sensitive="true">${esc(e.merchant || "사용처")} <span class="pill p-gray">${esc(e.budgetCategory || "")}</span></div>
            <div style="font-size:.73rem;color:var(--muted);">${esc(String(e.date || "").slice(0, 10))} · ${esc(e.paymentMethod || "")}${e.memo ? ` · ${esc(e.memo)}` : ""}</div>
          </div>
          <strong style="white-space:nowrap;" data-sensitive="true">${formatCurrency(e.amount)}</strong>
        </div>`
      )
      .join("");
  }

  return `<div class="card">
    <div class="card-hd">
      <span>💸 최근 지출 (오늘 ${cardsData.todayExpenses.length}건)</span>
      <button type="button" class="btn btn-sm" onclick="openQuickAddSheet({ category: 'expense', date: '${esc(targetDate)}' })">＋ 지출 기록</button>
    </div>
    ${body}
  </div>`;
}

function projectsCardHtml(cardsData, targetDate) {
  const rows = cardsData.activeProjects
    .slice(0, 5)
    .map(
      (p) => `<div class="item-row">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:800;" data-sensitive="true">${esc(p.Title || p.Name || p.ProjID || "프로젝트")} <span class="pill p-pri">${esc(p.Area || "일반")}</span></div>
          <div style="font-size:.73rem;color:var(--muted);">상태: ${esc(p.Status || "Active")}${p.DueDate ? ` · 마감 ${esc(String(p.DueDate).slice(0, 10))}` : ""}</div>
        </div>
        <button type="button" class="btn btn-sm" onclick="switchTab('manage', { sub: 'Projects' })">보기</button>
      </div>`
    )
    .join("");

  return `<div class="card">
    <div class="card-hd">
      <span>🗂️ 진행 중인 프로젝트 (${cardsData.activeProjects.length}개)</span>
      <span class="card-hd-actions">
        <button type="button" class="btn btn-sm" onclick="switchTab('manage', { sub: 'Projects' })">전체 →</button>
        <button type="button" class="btn btn-sm" onclick="openQuickAddSheet({ category: 'project', date: '${esc(targetDate)}' })">＋ 프로젝트</button>
      </span>
    </div>
    ${rows || renderEmptyState({ icon: "🗂️", title: "진행 중인 프로젝트가 없습니다." })}
  </div>`;
}

function researchReadingCardHtml(cardsData) {
  const rows = cardsData.researchItems
    .map(
      (it) => `<div class="item-row">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:800;" data-sensitive="true">${esc(it.title)} <span class="pill p-gray">${esc(it.kind)}</span></div>
          <div style="font-size:.73rem;color:var(--muted);">${esc(it.date)} · ${esc(it.source)}${it.note ? ` · ${esc(it.note)}` : ""}</div>
        </div>
      </div>`
    )
    .join("");

  return `<div class="card">
    <div class="card-hd">
      <span>📚 연구 및 독서 목록 (${cardsData.researchItems.length}건)</span>
      <span class="pill p-gray">전용 Academic/독서 DB 준비 중</span>
    </div>
    ${
      rows ||
      renderEmptyState({
        icon: "📚",
        title: "표시할 연구·독서 기록이 없습니다.",
        description: "전용 논문·도서 원본은 Academic OS / Knowledge OS 단계에서 추가됩니다. 현재는 Interests·Activities의 실제 논문/독서 기록만 표시합니다.",
      })
    }
  </div>`;
}

function quickMemoCardHtml(cardsData) {
  const rows = cardsData.quickMemos
    .map(
      (m) => `<div class="item-row">
        <div style="min-width:0;flex:1;" data-sensitive="true">${esc(String(m.RawText || "").slice(0, 80))}</div>
        <span style="font-size:.7rem;color:var(--muted);white-space:nowrap;">${esc(String(m.CreatedAt || "").slice(0, 10))}</span>
      </div>`
    )
    .join("");

  return `<div class="card">
    <div class="card-hd">
      <span>📝 빠른 메모 (Inbox)</span>
      <button type="button" class="btn btn-sm" onclick="switchTab('manage', { sub: 'Inbox' })">Inbox →</button>
    </div>
    <div style="display:flex;gap:6px;margin-bottom:10px;">
      <input id="today-quick-memo-input" type="text" placeholder="빠른 메모 입력 (#태그 가능)" style="flex:1;" onkeydown="if(event.key==='Enter')submitInlineQuickMemo()" />
      <button type="button" class="btn btn-pri btn-sm" onclick="submitInlineQuickMemo()">저장</button>
    </div>
    ${rows || '<div style="font-size:.78rem;color:var(--muted);">최근 Inbox 메모가 없습니다.</div>'}
  </div>`;
}

function gratitudeCardHtml(state, targetDate, dailyLog) {
  return `<div class="card">
    <div class="card-hd">
      <span>🙏 감사 기록 (${esc(formatDate(targetDate))})</span>
      ${dailyLog ? '<span class="pill p-ok">저장됨</span>' : '<span class="pill p-gray">미기록</span>'}
    </div>
    <div class="kw-col">
      <input id="grat-1" placeholder="감사한 일 첫째 줄" value="${esc(state.gratitude.l1)}" oninput="onGratitudeInput(1, this.value)">
      <input id="grat-2" placeholder="감사한 일 둘째 줄" value="${esc(state.gratitude.l2)}" oninput="onGratitudeInput(2, this.value)">
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap;">
      <span style="font-size:.73rem;color:var(--muted);">비전보드 매일 한 줄(VisionPhotos DAILY_LOG)과 동일한 원본입니다.</span>
      <span style="display:flex;gap:6px;">
        <a class="btn btn-sm" href="./widget.html" style="text-decoration:none;">✍️ 위젯</a>
        <button type="button" class="btn btn-pri btn-sm" onclick="saveGratitude()">저장</button>
      </span>
    </div>
  </div>`;
}

function dailyReflectionCardHtml(cardsData, targetDate) {
  const ref = cardsData.dailyReflection;
  return `<div class="card">
    <div class="card-hd">
      <span>🪞 하루 회고 (${esc(formatDate(targetDate))})</span>
      <span class="card-hd-actions">
        ${ref ? '<span class="pill p-ok">저장됨</span>' : '<span class="pill p-gray">미기록</span>'}
        <button type="button" class="btn btn-sm" onclick="switchTab('reflection')">회고 탭 →</button>
      </span>
    </div>
    <div class="form-grid" style="margin-bottom:8px;">
      <input id="today-ref-kw1" placeholder="오늘의 핵심 키워드" value="${esc(ref ? ref.Kw1 || "" : "")}" />
      <input id="today-ref-emo" placeholder="오늘 대표 감정" value="${esc(ref ? ref.Emotion || "" : "")}" />
    </div>
    <div class="f-row" style="margin-bottom:8px;">
      <textarea id="today-ref-note" rows="2" placeholder="오늘 잘한 점, 아쉬운 점, 내일 한 가지">${esc(ref ? ref.Note || "" : "")}</textarea>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <input id="today-ref-sentence" style="flex:1;min-width:160px;" placeholder="오늘을 한 문장으로 요약" value="${esc(ref ? ref.StorySentence || "" : "")}" />
      <button type="button" class="btn btn-pri btn-sm" onclick="saveInlineDailyReflection()">하루 회고 저장</button>
    </div>
  </div>`;
}

function heroFocusHtml(state) {
  const tz = state.prefs.timezone;
  const now = new Date();
  const parts = getDateParts(now, tz);
  const curYear = Number(parts.year);
  const y0 = Date.UTC(curYear, 0, 1);
  const y1 = Date.UTC(curYear + 1, 0, 1);
  const todayUtc = Date.UTC(curYear, Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  const yp = Math.max(0, Math.min(100, ((todayUtc - y0) / (y1 - y0)) * 100)).toFixed(1);
  const top = (state.cache.Goals || []).filter((g) => pctOf(g) < 100).slice(0, 3);

  return `<div class="hero-focus">
    <div style="font-size:.73rem;font-weight:800;color:var(--muted)">HERO FOCUS · ${curYear}년 ${yp}% 지남 (${esc(tz)})</div>
    <div class="track" style="margin:8px 0 12px"><div class="fill" style="width:${yp}%;background:linear-gradient(90deg,var(--me),var(--manda),var(--manage))"></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;align-items:center">
      <div>${
        top.length
          ? top
              .map(
                (g, i) =>
                  `<div style="font-weight:800;margin:6px 0" data-sensitive="true">${i + 1}. ${esc(g.InitialGoal_2027 || "")} <span class="pill p-pri">${esc(g.Theme || "")}</span></div>`
              )
              .join("")
          : "<b>오늘의 핵심을 정해보세요</b>"
      }</div>
      ${ringsHtml(state)}
    </div>
  </div>`;
}

function habitCardHtml(state, targetDate) {
  const habitState = state.habitState;
  const todayMap = {};
  (habitState.history || [])
    .filter((h) => String(h.date || "").slice(0, 10) === targetDate)
    .forEach((h) => {
      todayMap[h.habit] = h.status;
    });
  const active = (habitState.habits || []).filter((h) => !h.status || h.status === "진행 중");
  const habitSummary = computeHabitDaySummary(state, targetDate);

  let inner;
  if (habitState.loading && !habitState.loaded) {
    inner = renderLoadingState("건강 습관 목록을 불러오는 중…", 1);
  } else if (!habitState.loaded && habitState.error) {
    inner = renderErrorState({
      title: "습관 목록을 불러오지 못했어요",
      message: `${habitState.error} (백엔드 v3.4 적용 후 동기화하면 표시돼요)`,
      retryOnClick: "syncAllSheets()",
    });
  } else if (!habitState.loaded) {
    inner = renderEmptyState({
      icon: "🌱",
      title: "동기화하면 건강 습관 목록이 표시돼요.",
      description: "건강 되찾기 습관 트래커 시트와 연동됩니다.",
    });
  } else if (!active.length) {
    inner = renderEmptyState({ icon: "🌱", title: "진행 중인 습관이 없어요." });
  } else {
    const gridHtml = renderHabitGrid({
      habits: active,
      history: habitState.history || [],
      timeZone: state.prefs.timezone,
      busyId: habitState.busyId,
    });
    const detailRows = active
      .map((h) => {
        const st = todayMap[h.name] || "";
        const busy = habitState.busyId === h.id;
        const vals = last7Counts(
          (ds) =>
            (habitState.history || []).filter(
              (x) => String(x.date || "").slice(0, 10) === ds && x.habit === h.name && x.status === "달성"
            ).length,
          state.prefs.timezone
        );
        const streakHtml = streakChainHtml(vals, h.streak, sparkSvg(vals, "var(--me)"));
        return `<div class="item-row ${vals[6] ? "done-anim" : ""}" style="align-items:center;">
          <div style="flex:1;min-width:0;">
            <div><strong>${esc(h.name)}</strong> ${h.streak ? `<span class="pill p-ok">🔥 연속 ${h.streak}</span>` : ""} ${st ? `<span class="pill ${st === "달성" ? "p-ok" : "p-gray"}">${esc(st)}</span>` : ""}</div>
            <div style="font-size:.73rem;color:var(--muted);margin-top:2px;">${esc(h.cycle)}${h.target ? " · 목표 " + h.target + "회" : ""}${h.anchor ? " · " + esc(h.anchor) : ""} · 누적 ${h.total}회</div>
            ${streakHtml}
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm ${st === "달성" ? "btn-pri" : ""}" ${busy ? "disabled" : ""} onclick="habitCheckin('${esc(h.id)}','달성')">✅ 달성</button>
            <button type="button" class="btn btn-sm" ${busy ? "disabled" : ""} onclick="habitCheckin('${esc(h.id)}','건너뜀')">건너뜀</button>
          </div>
        </div>`;
      })
      .join("");
    inner = `${gridHtml}<details style="margin-top:10px;"><summary style="cursor:pointer;font-size:.78rem;font-weight:700;color:var(--muted);">상세 스트릭 · 건너뜀 기록 보기</summary><div style="margin-top:8px;">${detailRows}</div></details>`;
  }

  return `<div class="card">
    <div class="card-hd">
      <span>🌱 오늘의 습관</span>
      <span class="card-hd-actions">
        <a class="btn btn-sm" href="${EXTERNAL_LINKS.habitSheet}" target="_blank" rel="noopener" style="text-decoration:none;">📊 습관 시트</a>
        <span style="font-size:.75rem;color:var(--muted);">${habitState.loaded ? `달성 ${habitSummary.done}/${habitSummary.total}${habitSummary.total !== active.length ? " (휴식·해당 없음 제외)" : ""}` : "미동기화"}</span>
      </span>
    </div>
    ${inner}
  </div>`;
}

export function renderToday() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-today");
  if (!el) return;

  const state = store.getState();
  const targetDate = store.getTodayDate();
  const todayDisplay = formatDate(targetDate);
  const todayActs = (state.cache.Activities || []).filter((a) => String(a.Date || "").slice(0, 10) === targetDate);
  const themeNames = store.getThemeNames();
  const cardsData = selectTodayCardsData(state, targetDate);

  const samples = [
    { l: "📖 논문 30분", t: "논문 30분 읽고 핵심 정리함", th: "직업" },
    { l: "🚶 산책 30분", t: "저녁 30분 산책 완료", th: "건강" },
    { l: "🧴 향수 시향", t: "새로운 향수 시향하고 후기 기록함", th: "수집" },
    { l: "💻 블로그 검수", t: "창체 블로그 원고 검수 완료", th: "직업" },
    { l: "📅 가족 식사", t: "가족과 함께 저녁 식사함", th: "관계" },
  ];

  const dailyLog = todayDailyLog(state, targetDate);
  if (state.gratitude.date !== targetDate || !state.gratitude.dirty) {
    const lines = String(dailyLog ? dailyLog.TitleOrDesc || "" : "").split("\n");
    state.gratitude = { date: targetDate, l1: lines[0] || "", l2: lines.slice(1).join("\n"), dirty: false };
  }

  const recentChips = (state.recentInputs || []).length
    ? `<div style="margin-top:8px;font-size:.7rem;opacity:.88;">최근 입력값:</div>
       <div class="chip-row" style="margin-top:4px;">
         ${state.recentInputs
           .slice(0, 4)
           .map(
             (r) =>
               `<span class="sample-chip" onclick="applySampleCapture('${esc(r.text)}','${esc(r.theme || "")}')"><span class="recent-chip-text">🕒 ${esc(r.text.slice(0, 22))}</span></span>`
           )
           .join("")}
       </div>`
    : "";

  const captureHeroHtml = `
    <div class="hero">
      <div>
        <div style="font-size:.76rem;opacity:.9;font-weight:700;">MY LIFE · ${esc(todayDisplay)} · 활동 ↔ 감정 동시 기록</div>
        <h2 style="margin:5px 0 4px;font-size:1.22rem;font-weight:900;">지금 기분과 만족도를 함께 남기세요</h2>
        <div style="font-size:.74rem;opacity:.85;">사분면 한 점을 찍으면 가까운 감정이 골라져요. 단어를 직접 눌러도 돼요.</div>
        <div class="quad-wrap">
          <div class="quad-side"><span>↑ 높은 각성</span><span>불쾌 ←→ 쾌감</span></div>
          <div class="quad" onclick="pickQuadPoint(event)" role="button" aria-label="각성-쾌감 사분면에서 기분 선택">
            <div class="quad-bg"><div></div><div></div><div></div><div></div></div>
            <div class="quad-axis-x"></div><div class="quad-axis-y"></div>
            ${QUAD_WORDS.map(
              (w) =>
                `<button type="button" class="quad-word ${state.selectedMoods.includes(w[0]) ? "on" : ""}" style="left:${(((w[1] + 1) / 2) * 100).toFixed(1)}%;top:${(((1 - w[2]) / 2) * 100).toFixed(1)}%" onclick="event.stopPropagation();toggleQuadWord('${esc(w[0])}')">${esc(w[0])}</button>`
            ).join("")}
            ${
              state.quadState.point
                ? `<div class="quad-marker" style="left:${(((state.quadState.point.v + 1) / 2) * 100).toFixed(1)}%;top:${(((1 - state.quadState.point.a) / 2) * 100).toFixed(1)}%"></div>`
                : ""
            }
          </div>
          <div class="quad-labels"><span>← 불쾌</span><span>↓ 낮은 각성</span><span>쾌감 →</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap;font-size:.76rem;">
          <strong>선택:</strong><span data-sensitive="true">${esc(moodAfterString(state))}</span>
          ${state.quadState.point ? `<button type="button" class="t-chip" style="padding:3px 8px;" onclick="clearQuad()">점 지우기</button>` : ""}
        </div>
        <div style="font-size:.71rem;opacity:.85;margin-top:10px;">빠른 선택 (여러 개 가능)</div>
        <div class="chip-row">
          ${MOODS.map((m) => `<button type="button" class="t-chip ${state.selectedMoods.includes(m) ? "on" : ""}" onclick="toggleMood('${esc(m)}')">${esc(m)}</button>`).join("")}
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:10px;flex-wrap:wrap;">
          <span style="font-size:.76rem;opacity:.92;font-weight:700;">만족도:</span>
          ${[1, 2, 3, 4, 5]
            .map(
              (n) =>
                `<button type="button" class="t-chip ${state.selectedSat === n ? "on" : ""}" style="padding:4px 8px;" onclick="setSelectedSat(${n})">★${n}</button>`
            )
            .join("")}
          <button type="button" class="t-chip" style="background:rgba(196,193,164,.35);border-color:#FFF6DC;margin-left:auto;" onclick="quickMoodCheckin()">+ 기분만 체크인</button>
        </div>
      </div>

      <div class="cap-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;flex-wrap:wrap;">
          <strong style="font-size:.87rem;">📥 1. 테마 선택 → 2. 활동·생각 입력</strong>
          <span style="font-size:.71rem;opacity:.88;">세부 칸 자동매칭 또는 테마 근거 누적</span>
        </div>
        <div class="chip-row" style="margin-bottom:8px;">
          <button type="button" class="t-chip ${state.selectedTheme === "" ? "on" : ""}" onclick="setCaptureTheme('')">🤖 자동</button>
          ${themeNames
            .map(
              (t) =>
                `<button type="button" class="t-chip ${state.selectedTheme === t ? "on" : ""}" onclick="setCaptureTheme('${esc(t)}')">${esc(t)}</button>`
            )
            .join("")}
        </div>
        <textarea id="cap-input" rows="2" placeholder="무엇을 했고 어떤 생각이 들었나요? (테마만 고르면 세부 목표는 자동 탐색·보관됩니다)" oninput="onCaptureTextInput(this.value)">${esc(state.captureText)}</textarea>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <span style="font-size:.76rem;opacity:.92;font-weight:700;">🗓 기록 날짜·시간</span>
          ${[-3, -2, -1, 0, 1, 2, 3]
            .map((n) => {
              const ds = offsetTodayStr(n, state.prefs.timezone);
              const [, mo, da] = ds.split("-");
              const lbl = n === 0 ? "오늘" : n === -1 ? "어제" : n === 1 ? "내일" : n > 0 ? `+${n}` : `${n}`;
              return `<button type="button" class="t-chip ${state.captureDayOffset === n ? "on" : ""}" style="padding:4px 8px;" onclick="setCaptureDayOffset(${n})">${lbl} ${Number(mo)}/${Number(da)}</button>`;
            })
            .join("")}
          <input id="cap-time" type="time" value="${esc(captureTimeStr())}" onchange="onCaptureTime(this.value)" style="padding:4px 8px;font-size:.76rem;">
          ${state.captureDayOffset !== 0 || state.captureTime ? `<button type="button" class="t-chip" style="padding:4px 8px;" onclick="resetCaptureWhen()">지금으로</button>` : ""}
        </div>
        <div style="font-size:.7rem;opacity:.88;margin-top:4px;">
          ${
            captureIsFuture()
              ? `📌 <strong>${esc(captureWhenLabel())}</strong> 예정 기록으로 저장돼요.`
              : state.captureDayOffset !== 0 || state.captureTime
                ? `🕒 <strong>${esc(captureWhenLabel())}</strong> 기록으로 저장돼요. 1터치 빠른 기록은 현재 시각으로 저장돼요.`
                : "지나간 일은 날짜를 골라 그때 시간으로 남길 수 있어요."
          }
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <span style="font-size:.76rem;opacity:.92;font-weight:700;">⏱ 소요시간</span>
          ${[0, 15, 30, 60, 90, 120]
            .map(
              (n) =>
                `<button type="button" class="t-chip dur-chip ${state.selectedDurationMin === n && !state.customDurationMin ? "on" : ""}" style="padding:4px 8px;" onclick="setDurationChip(${n})">${n === 0 ? "미입력" : `${n}분`}</button>`
            )
            .join("")}
          <input id="cap-duration-custom" type="number" min="1" max="1440" inputmode="numeric" placeholder="직접(분)" value="${esc(state.customDurationMin)}" oninput="onCustomDuration(this.value)" style="width:92px;padding:4px 8px;font-size:.76rem;">
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap;">
          <select id="cap-goal" onchange="setSelectedGoalId(this.value)" style="max-width:260px;font-size:.76rem;">
            <option value="">🎯 세부 칸: ${state.selectedTheme ? `[${esc(state.selectedTheme)}] 내 자동 매칭` : "전체 자동 매칭"}</option>
            ${(state.cache.Goals || [])
              .filter((g) => !state.selectedTheme || g.Theme === state.selectedTheme)
              .map(
                (g) =>
                  `<option value="${esc(g.GoalID)}" ${state.selectedGoalId === g.GoalID ? "selected" : ""}>[${esc(g.Theme)}] ${esc(g.InitialGoal_2027)}</option>`
              )
              .join("")}
          </select>
          <button type="button" class="btn btn-pri" ${state.isBusy ? "disabled" : ""} onclick="submitCapture()">${state.isBusy ? "⏳ 전송 중..." : "✨ 함께 저장"}</button>
        </div>
        <div class="chip-row">${samples
          .map(
            (s) =>
              `<span class="sample-chip" onclick="applySampleCapture('${esc(s.t)}','${esc(s.th)}')">${s.l}</span>`
          )
          .join("")}</div>
        ${recentChips}
        <div class="quick-default">
          <span style="font-weight:700;opacity:.92;">⚡ 빠른 기록 기본 감정</span>
          <select onchange="setQuickMood(this.value)">${MOODS.map((m) => `<option ${state.quickDefault.mood === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
          ${[1, 2, 3, 4, 5]
            .map(
              (n) =>
                `<button type="button" class="t-chip ${state.quickDefault.sat === n ? "on" : ""}" style="padding:3px 7px;" onclick="setQuickSat(${n})">★${n}</button>`
            )
            .join("")}
        </div>
      </div>
    </div>`;

  const quickActionsHtml = `
    <div class="card">
      <div class="card-hd"><span>⚡ 1터치 빠른 기록 (기본: ${esc(state.quickDefault.mood)} ★${state.quickDefault.sat})</span><span style="font-size:.75rem;color:var(--muted);">${esc(formatDate(targetDate))} ${todayActs.length}건</span></div>
      <div class="g3">
        ${[
          { t: "💧 물 마시기", m: "물 마시기 루틴 완료", th: "건강" },
          { t: "🚶 30분 산책", m: "오늘 30분 산책 완료", th: "건강" },
          { t: "📖 논문/독서", m: "논문 30분 읽고 정리함", th: "직업" },
          { t: "🙏 하루 감사", m: "오늘 감사한 일 1가지 기록", th: "내면" },
          { t: "🧴 향수·취향", m: "새로운 향수 시향 경험", th: "수집" },
          { t: "🧹 책상 정리", m: "책상 정리 10분 완료", th: "루틴" },
        ]
          .map(
            (b) =>
              `<button type="button" class="btn" style="justify-content:center;padding:11px;" ${state.isBusy ? "disabled" : ""} onclick="quickRecordAction('${esc(b.m)}','${esc(b.th)}')">${b.t}</button>`
          )
          .join("")}
      </div>
    </div>`;

  const recentLogHtml = `
    <div>
      <button type="button" class="log-toggle" onclick="toggleRecentLog()">
        <span>🕒 최근 활동 &amp; 감정 로그</span><span>${state.showRecentLog ? "접기 ▲" : "펼치기 ▼"}</span>
      </button>
      ${
        state.showRecentLog
          ? `<div class="card">
              <div class="card-hd"><span>🕒 최근 활동 &amp; 감정 로그</span><button type="button" class="btn btn-sm" onclick="switchTab('me')">전체 보기 →</button></div>
              ${
                (state.cache.Activities || []).length === 0
                  ? renderEmptyState({ title: "아직 활동 기록이 없어요.", description: "상단 [↻ 동기화]를 눌러 데이터를 불러오세요." })
                  : [...state.cache.Activities]
                      .reverse()
                      .slice(0, 6)
                      .map((a) => {
                        const emo = store.getEmotionForActivity(a);
                        const moodTxt = a.MoodAfter || (emo ? emo.MoodAfter : "");
                        const gLbl = a.GoalID ? store.getGoalLabel(a.GoalID) : "";
                        return `<div class="tl-row">
                          <span style="min-width:86px;color:var(--muted);font-weight:700;">${esc(formatDate(String(a.Date).slice(0, 10)))} ${esc(a.Time)}</span>
                          <div style="flex:1;">
                            <div><strong>${esc(a.Action)}</strong> ${moodTxt ? `<span class="pill p-pink">${esc(moodTxt)}</span>` : ""}</div>
                            <div style="font-size:.73rem;margin-top:2px;">
                              ${a.Theme ? `<span class="pill p-pri">${esc(a.Theme)}</span>` : `<span class="pill p-gray">${esc(a.Category || "미분류")}</span>`}
                              ${gLbl ? `<span class="pill p-ok" style="margin-left:4px;">🎯 ${esc(gLbl)}</span>` : `<span style="color:var(--warn);margin-left:4px;">(테마 근거 대기)</span>`}
                            </div>
                          </div>
                        </div>`;
                      })
                      .join("")
              }
            </div>`
          : ""
      }
    </div>`;

  const cardBlocks = {
    kpiSummary: kpiSummaryHtml(state, targetDate),
    top3: top3CardHtml(state, targetDate),
    schedule: scheduleCardHtml(cardsData, targetDate),
    habits: habitCardHtml(state, targetDate),
    workout: workoutCardHtml(cardsData, targetDate),
    meals: mealsCardHtml(),
    outfit: outfitCardHtml(cardsData, targetDate),
    expenses: expensesCardHtml(cardsData, targetDate),
    projects: projectsCardHtml(cardsData, targetDate),
    researchReading: researchReadingCardHtml(cardsData),
    quickMemo: quickMemoCardHtml(cardsData),
    gratitude: gratitudeCardHtml(state, targetDate, dailyLog),
    dailyReflection: dailyReflectionCardHtml(cardsData, targetDate),
    captureHero: captureHeroHtml,
    heroFocus: heroFocusHtml(state),
    quickActions: quickActionsHtml,
    recentLog: recentLogHtml,
    grass: grassHtml(state),
  };

  const order = state.prefs.todayCardOrder || TODAY_DEFAULT_CARD_ORDER;
  const hiddenSet = new Set(state.prefs.hiddenTodayCards || []);

  el.innerHTML = `
    ${todayTopHeaderHtml(state, targetDate)}

    ${
      !store.isConfigured()
        ? `<div class="card" style="background:var(--dan-bg);border-color:var(--dan-border);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div><strong>🔑 백엔드 URL과 토큰을 설정해 주세요.</strong></div>
              <button type="button" class="btn btn-pri" onclick="openSettingsModal()">연결 설정 열기</button>
            </div>
          </div>`
        : ""
    }

    ${
      state.pendingQueue.length
        ? `<div class="card" style="border-color:var(--warn-border);background:var(--warn-bg);">
            <div class="card-hd"><span>⏳ 재시도 대기열 (${state.pendingQueue.length}건)</span></div>
            ${state.pendingQueue
              .map(
                (q) => `<div class="item-row">
                  <div><strong data-sensitive="true">${esc(q.rawText)}</strong><div style="font-size:.73rem;color:var(--warn);">${esc(q.time)} · ${esc(q.error)}</div></div>
                  <div style="display:flex;gap:6px;"><button type="button" class="btn btn-pri btn-sm" onclick="retryPending('${esc(q.requestId)}')">재시도</button><button type="button" class="btn btn-dan btn-sm" onclick="dropPending('${esc(q.requestId)}')">삭제</button></div>
                </div>`
              )
              .join("")}
          </div>`
        : ""
    }

    ${
      state.lastCaptureResult
        ? `<div class="card" style="border-color:var(--ok-border);background:var(--ok-bg);">
            <div class="card-hd"><span>✅ 저장 완료 (${esc(state.lastCaptureResult.inboxId || "")})</span><button type="button" class="btn btn-sm" onclick="dismissCaptureResult()">닫기</button></div>
            <div style="font-size:.82rem;"><strong>전달 결과:</strong> ${(state.lastCaptureResult.routes || []).map((r) => `<span class="pill p-ok">${esc(r)}</span>`).join(" ") || '<span class="pill p-gray">Inbox</span>'}</div>
          </div>`
        : ""
    }

    <div class="today-deck">
      ${order
        .filter((id) => !hiddenSet.has(id) && cardBlocks[id])
        .map((id) => `<div data-today-card="${esc(id)}">${cardBlocks[id]}</div>`)
        .join("")}
    </div>
  `;

  // All habits completed celebration (once per session)
  const habitDaySummary = computeHabitDaySummary(state, targetDate);
  if (habitDaySummary.total && habitDaySummary.done === habitDaySummary.total && !state.confettiDone) {
    state.confettiDone = true;
    confetti();
  }
}

export function bindTodayGlobals(target = globalThis) {
  target.pickQuadPoint = pickQuadPoint;
  target.toggleQuadWord = toggleQuadWord;
  target.clearQuad = clearQuad;
  target.toggleMood = toggleMood;
  target.setQuickMood = setQuickMood;
  target.setQuickSat = setQuickSat;
  target.setCaptureDayOffset = setCaptureDayOffset;
  target.onCaptureTime = onCaptureTime;
  target.resetCaptureWhen = resetCaptureWhen;
  target.setDurationChip = setDurationChip;
  target.onCustomDuration = onCustomDuration;
  target.sendCaptureWithDuration = sendCaptureWithDuration;
  target.submitCapture = submitCapture;
  target.saveGratitude = saveGratitude;
  target.habitCheckin = habitCheckin;
  target.openTodayCustomizer = openTodayCustomizer;
  target.moveTodayCardAction = moveTodayCardAction;
  target.toggleHideTodayCard = toggleHideTodayCard;
  target.resetTodayCardLayout = resetTodayCardLayout;
  target.setTodayDashboardDate = setTodayDashboardDate;
  target.shiftTodayDashboardDate = shiftTodayDashboardDate;
  target.resetTodayDashboardDate = resetTodayDashboardDate;
  target.switchTodayContextMode = switchTodayContextMode;
  target.togglePinTop3Action = togglePinTop3Action;
  target.completeTop3Task = completeTop3Task;
  target.postponeTop3Task = postponeTop3Task;
  target.openTop3DetailModal = openTop3DetailModal;
  target.openTop3PickerSheet = openTop3PickerSheet;
  target.submitInlineQuickMemo = submitInlineQuickMemo;
  target.saveInlineDailyReflection = saveInlineDailyReflection;
  target.moodAfterString = () => moodAfterString(store.getState());
  target.validTheme = validTheme;
  target.setSelectedSat = (n) => {
    store.getState().selectedSat = Number(n) || 4;
    renderToday();
  };
  target.setCaptureTheme = (th) => {
    const state = store.getState();
    state.selectedTheme = th;
    state.selectedGoalId = "";
    renderToday();
  };
  target.onCaptureTextInput = (v) => {
    store.getState().captureText = v;
  };
  target.setSelectedGoalId = (v) => {
    store.getState().selectedGoalId = v;
  };
  target.applySampleCapture = (text, theme) => {
    const state = store.getState();
    state.captureText = text;
    state.selectedTheme = validTheme(theme);
    renderToday();
  };
  target.quickMoodCheckin = () => {
    const state = store.getState();
    return sendCapture(`지금 기분: ${moodAfterString(state)}`, "QuickMood", {
      theme: state.selectedTheme,
      moodAfter: moodAfterString(state),
      satisfaction: state.selectedSat,
      thought: "기분 체크인",
      ...captureDateTimeMeta(),
    });
  };
  target.quickRecordAction = (msg, theme) => {
    const state = store.getState();
    return sendCaptureWithDuration(msg, "QuickBtn", {
      theme: validTheme(theme),
      moodAfter: state.quickDefault.mood,
      satisfaction: state.quickDefault.sat,
    });
  };
  target.onGratitudeInput = (lineNo, value) => {
    const state = store.getState();
    if (lineNo === 1) state.gratitude.l1 = value;
    else state.gratitude.l2 = value;
    state.gratitude.dirty = true;
  };
  target.toggleRecentLog = () => {
    const state = store.getState();
    state.showRecentLog = !state.showRecentLog;
    store.persistUiState();
    renderToday();
  };
  target.dismissCaptureResult = () => {
    store.getState().lastCaptureResult = null;
    renderToday();
  };
}
