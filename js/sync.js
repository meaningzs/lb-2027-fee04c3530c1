/**
 * Life Board OS — Data Synchronization, Capture Queue & Sheet Actions
 */

import {
  ALL_SHEETS,
  LS_ME_CHECKS,
  LS_ME_PENDING,
  LS_ME_PLAN,
  LS_ME_REWARD,
} from "./config.js";
import { apiPost, normalizeError, readSheet } from "./api.js";
import { resolveLegacySheetToSourceKey } from "./data-registry.js";
import { loadJson, removeKey, saveJson, setRaw, getRaw } from "./storage.js";
import { store } from "./state.js";
import { unifiedBatchRead } from "./unified-client.js";
import { formatDateTime, genUUID, localDateStr, nowTimeStr } from "./utils.js";

export const TODAY_UNIFIED_SOURCES = [
  "activities",
  "projects",
  "inbox",
  "reflection",
  "health.habits",
  "health.checkins",
  "health.workouts",
  "health.split_routines",
  "health.workout_auto_check",
  "productivity.habit_settings",
  "health.body_condition",
  "finance.salary_settings",
  "finance.budgets",
  "finance.savings_goals",
  "finance.expenses",
  "style.wardrobe",
  "style.outfit_7day",
];

let uiHooks = {
  render: () => {},
  renderTab: () => {},
  toast: () => {},
  openSettingsModal: () => {},
  showSkeleton: () => {},
  openGoalModal: () => {},
  updateSyncUi: () => {},
};

export function configureSyncHooks(hooks = {}) {
  uiHooks = { ...uiHooks, ...hooks };
}

export async function mePushToSheet(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  if (!storeInstance.isConfigured()) {
    state.meSheetState = "local";
    return false;
  }
  const plan = loadJson(LS_ME_PLAN, null);
  try {
    await apiPost(
      {
        mode: "save_me_tracking",
        week: (plan && plan.week) || state.meWeek || 1,
        plan: (plan && plan.items) || [],
        checks: loadJson(LS_ME_CHECKS, {}),
        reward: loadJson(LS_ME_REWARD, ""),
      },
      { ...opts, openModalOnMissing: false }
    );
    removeKey(LS_ME_PENDING);
    state.meSheetState = "sheet";
    return true;
  } catch {
    setRaw(LS_ME_PENDING, "1");
    state.meSheetState = "local";
    return false;
  }
}

export async function meMergeFromSheet(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  const rows = (state.cache.MeTracking || []).filter((r) => r.Week !== "" && r.Week != null);
  const hasLocal = Boolean(
    loadJson(LS_ME_PLAN, null) ||
      Object.keys(loadJson(LS_ME_CHECKS, {})).length ||
      loadJson(LS_ME_REWARD, "")
  );

  if (getRaw(LS_ME_PENDING)) {
    await mePushToSheet(opts);
    return;
  }
  if (!rows.length) {
    if (hasLocal) await mePushToSheet(opts);
    return;
  }

  const sorted = [...rows].sort((a, b) => String(a.UpdatedAt).localeCompare(String(b.UpdatedAt)));
  const checks = loadJson(LS_ME_CHECKS, {});
  sorted.forEach((r) => {
    try {
      const c = JSON.parse(r.ChecksJSON || "{}");
      Object.keys(c).forEach((d) => {
        checks[d] = { ...(checks[d] || {}), ...c[d] };
      });
    } catch {
      // Ignore malformed row JSON
    }
  });
  saveJson(LS_ME_CHECKS, checks);

  const latest = sorted[sorted.length - 1];
  try {
    const items = JSON.parse(latest.PlanJSON || "[]");
    if (Array.isArray(items) && items.length) {
      saveJson(LS_ME_PLAN, {
        week: Number(latest.Week),
        items,
        savedAt: String(latest.UpdatedAt || ""),
      });
    }
  } catch {
    // Ignore malformed plan JSON
  }

  const rewardRow = [...sorted].reverse().find((r) => String(r.Reward || "").trim());
  if (rewardRow) saveJson(LS_ME_REWARD, String(rewardRow.Reward));
  state.meSheetState = "sheet";
}

export async function loadHabits(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  if (!storeInstance.isConfigured()) return;
  state.habitState.loading = true;
  try {
    const [l, h] = await Promise.all([
      apiPost({ mode: "habit_list" }, { ...opts, openModalOnMissing: false }),
      apiPost({ mode: "habit_history", limit: 200 }, { ...opts, openModalOnMissing: false }),
    ]);
    state.habitState.habits = l.habits || [];
    state.habitState.history = h.history || [];
    state.habitState.loaded = true;
    state.habitState.error = "";
  } catch (e) {
    state.habitState.error = normalizeError(e).message;
  } finally {
    state.habitState.loading = false;
  }
}

export async function habitCheckin(habitId, status, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  if (state.habitState.busyId) return;
  state.habitState.busyId = habitId;
  uiHooks.renderTab("today");
  try {
    const targetDate = opts.date || (typeof storeInstance.getTodayDate === "function" ? storeInstance.getTodayDate() : localDateStr());
    const r = await apiPost(
      { mode: "habit_checkin", habitId, date: targetDate, status },
      opts
    );
    await loadHabits(opts);
    uiHooks.toast((status === "달성" ? "✅ " : "⏭️ ") + r.habit + " " + status + " 기록 (습관 트래커 시트)", "ok");
  } catch (e) {
    uiHooks.toast("❌ 습관 체크 실패: " + normalizeError(e).message + " (백엔드 v3.4 적용이 필요할 수 있어요)", "error");
  } finally {
    state.habitState.busyId = "";
    uiHooks.renderTab("today");
  }
}

export async function syncUnifiedTodaySources(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  if (!storeInstance.isConfigured()) return null;
  try {
    return await unifiedBatchRead(
      TODAY_UNIFIED_SOURCES.map((sourceKey) => ({ sourceKey })),
      { ...opts, openModalOnMissing: false, preserveFailedSheets: true }
    );
  } catch {
    // Graceful fallback when connected to legacy v3.5 backend without v4.0 batchRead
    return null;
  }
}

export async function loadPlanner(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  if (!storeInstance.isConfigured() || state.plannerState.loading) return;
  state.plannerState.loading = true;
  if (state.currentTab === "planner") uiHooks.renderTab("planner");
  try {
    state.plannerState.data = await apiPost({ mode: "planner_read" }, { ...opts, openModalOnMissing: false });
    state.plannerState.loaded = true;
    state.plannerState.error = "";
  } catch (e) {
    state.plannerState.error = normalizeError(e).message;
  } finally {
    state.plannerState.loading = false;
    if (state.currentTab === "planner") uiHooks.renderTab("planner");
    if (state.currentTab === "office") uiHooks.renderTab("office");
  }
}

export async function loadMandalartYears(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  try {
    const r = await apiPost({ mode: "mandalart_years" }, { ...opts, openModalOnMissing: false });
    if (r && r.currentYear) {
      state.mandalartInfo = {
        currentYear: String(r.currentYear),
        years: [
          ...new Set([
            ...storeInstance.dynamicYears(),
            ...(r.years || []).map(String),
            String(r.currentYear),
          ]),
        ].sort(),
        loaded: true,
      };
    }
  } catch {
    // v2.8 backend optional fallback
  }
  return state.mandalartInfo;
}

export async function syncAllSheets(silent = false, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  if (!storeInstance.isConfigured()) {
    if (!silent) uiHooks.openSettingsModal();
    return { ok: false, reason: "CONFIG_MISSING" };
  }

  const btn = typeof document !== "undefined" ? document.getElementById("sync-all-btn") : null;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spin">↻</span> 동기화 중';
  }
  state.syncState.syncing = true;
  state.syncState.lastError = "";
  state.syncState.failedSheets = [];
  state.syncState.partialSuccess = false;
  uiHooks.updateSyncUi();
  uiHooks.showSkeleton();

  try {
    const results = await Promise.allSettled(
      ALL_SHEETS.map((s) => readSheet(s, { ...opts, openModalOnMissing: false }))
    );

    const nowIso = new Date().toISOString();
    const failedSheets = [];
    let authErrorSeen = false;
    let succeededCount = 0;

    results.forEach((res, idx) => {
      const sheetName = ALL_SHEETS[idx];
      const sk = resolveLegacySheetToSourceKey(sheetName) || sheetName;
      if (res.status === "rejected") {
        const norm = normalizeError(res.reason);
        if (norm.code === "AUTH_ERROR" || norm.status === 401 || norm.status === 403) {
          authErrorSeen = true;
        }
        failedSheets.push({ sheet: sheetName, code: norm.code, error: norm.message });
        state.sourceSyncMap[sk] = {
          ...(state.sourceSyncMap[sk] || {}),
          status: "SYNC_FAILED",
          error: norm.message,
        };
      } else {
        succeededCount += 1;
        state.sourceSyncMap[sk] = {
          ...(state.sourceSyncMap[sk] || {}),
          lastSyncAt: nowIso,
          status: "SYNCED",
          count: Array.isArray(res.value) ? res.value.length : 0,
          error: "",
        };
      }
    });
    state.syncState.failedSheets = failedSheets;
    state.syncState.authRequired = authErrorSeen;

    await meMergeFromSheet(opts).catch(() => {});
    await loadHabits(opts).catch(() => {});
    await loadPlanner(opts).catch(() => {});
    await loadMandalartYears(opts).catch(() => {});
    await syncUnifiedTodaySources(opts).catch(() => {});

    const coreFailed = results[0].status === "rejected";
    if (succeededCount > 0 && !coreFailed) {
      state.syncState.lastSuccessAt = nowIso;
      state.cfg.lastSync = formatDateTime(new Date(nowIso));
      storeInstance.saveCfg();
    }
    state.syncState.partialSuccess = !coreFailed && failedSheets.length > 0;
    storeInstance.saveSyncMeta();

    if (coreFailed) {
      const errNorm = normalizeError(results[0].reason);
      state.syncState.lastError = errNorm.message;
      storeInstance.saveSyncMeta();
      uiHooks.render();
      if (!silent) uiHooks.toast("❌ 동기화 실패: " + errNorm.message, "error");
      return { ok: false, failedSheets };
    }

    if (failedSheets.length > 0 && !silent) {
      uiHooks.toast(`⚠️ 일부 시트(${failedSheets.length}개)를 제외하고 동기화되었습니다.`, "warn");
    } else if (!silent) {
      uiHooks.toast(
        `✅ 동기화 완료 (목표 ${state.cache.Goals.length}, 활동 ${state.cache.Activities.length}, 감정 ${state.cache.Emotions.length})`,
        "ok"
      );
    }
    uiHooks.render();
    return { ok: true, failedSheets };
  } catch (err) {
    const normalized = normalizeError(err);
    state.syncState.lastError = normalized.message;
    if (normalized.code === "AUTH_ERROR" || normalized.status === 401 || normalized.status === 403) {
      state.syncState.authRequired = true;
    }
    storeInstance.saveSyncMeta();
    if (!silent) uiHooks.toast("❌ 동기화 실패: " + normalized.message, "error");
    return { ok: false, error: normalized.message };
  } finally {
    state.syncState.syncing = false;
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span id="sync-ic">↻</span>';
      btn.title = state.cfg.lastSync ? "동기화 · 방금 동기화됨 " + state.cfg.lastSync : "동기화";
    }
    const sa = typeof document !== "undefined" ? document.getElementById("sync-at") : null;
    if (sa) sa.textContent = state.cfg.lastSync ? state.cfg.lastSync.slice(-8) : "";
    uiHooks.updateSyncUi();
  }
}

export function triggerBackgroundSync(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  const now = Date.now();
  if (now - state.lastBgSync < 5000) return;
  if (!storeInstance.isConfigured() || state.isBusy) return;
  state.lastBgSync = now;
  syncAllSheets(true, opts);
}

export async function importScorecard(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  if (!storeInstance.isConfigured()) {
    uiHooks.openSettingsModal();
    return;
  }
  if (
    typeof confirm === "function" &&
    !confirm(
      "채점표 탭의 진행률·증거·보상을 Goals로 가져올까요?\n진행률은 큰 쪽만 유지되고, 실제 누적 횟수와 삶 메모는 덮어쓰지 않습니다.\n테마나 목표명을 바꿨다면 새 목표로 추가될 수 있습니다."
    )
  ) {
    return;
  }

  const btn = typeof document !== "undefined" ? document.getElementById("import-btn") : null;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳...";
  }
  try {
    const res = await apiPost({ mode: "import_goals" }, opts);
    await syncAllSheets(true, opts);
    uiHooks.toast(
      `✅ 채점표 가져오기 완료 (새 목표 ${res.created || 0}개, 갱신 ${res.updated || 0}개, 증거 ${res.evidenceAdded || 0}건)`,
      "ok"
    );
  } catch (err) {
    uiHooks.toast("❌ 가져오기 실패: " + normalizeError(err).message, "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "📥 채점표 가져오기";
    }
  }
}

export async function sendCapture(rawText, source = "PWA", customMeta = null, reuseReqId = null, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  const txt = String(rawText || "").trim();
  if (!txt) {
    uiHooks.toast("내용을 입력해주세요.", "warn");
    return { ok: false, reason: "EMPTY" };
  }
  if (state.isBusy) return { ok: false, reason: "BUSY" };

  state.isBusy = true;
  uiHooks.render();

  const requestId = reuseReqId || genUUID();
  const meta = customMeta || {
    theme: state.selectedTheme,
    goalId: state.selectedGoalId,
    moodAfter: state.selectedMoods.join(", "),
    satisfaction: state.selectedSat,
    thought: txt,
  };

  try {
    const res = await apiPost({ mode: "capture", rawText: txt, source, requestId, meta }, opts);
    state.pendingQueue = state.pendingQueue.filter((q) => q.requestId !== requestId);
    storeInstance.saveQueue();

    if (res.duplicated) {
      uiHooks.toast("ℹ️ 이미 저장된 기록입니다.");
    } else {
      state.lastCaptureResult = { rawText: txt, ...res };
      state.captureText = "";
      uiHooks.toast(`✅ 저장 완료! [${(res.routes || ["Inbox"]).join(", ")}]`, "ok");
      await Promise.allSettled(
        ["Goals", "Activities", "Emotions", "Interests", "Projects", "Evidence", "Inbox", "Sync Log"].map((s) =>
          readSheet(s, { ...opts, openModalOnMissing: false })
        )
      );
    }
    return { ok: true, res };
  } catch (err) {
    const normalized = normalizeError(err);
    if (!state.pendingQueue.some((q) => q.requestId === requestId)) {
      state.pendingQueue.unshift({
        requestId,
        rawText: txt,
        source,
        meta,
        error: normalized.message,
        time: nowTimeStr(),
        createdAt: new Date().toISOString(),
      });
      storeInstance.saveQueue();
    }
    uiHooks.toast("⚠️ 전송 실패(대기열 보관): " + normalized.message, "warn");
    return { ok: false, error: normalized.message, queued: true };
  } finally {
    state.isBusy = false;
    uiHooks.render();
  }
}

export async function flushPendingQueue(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const items = [...storeInstance.getState().pendingQueue];
  for (const q of items) {
    await sendCapture(q.rawText, q.source, q.meta || null, q.requestId, opts);
  }
}

export function retryPending(id, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const q = storeInstance.getState().pendingQueue.find((x) => x.requestId === id);
  if (q) return sendCapture(q.rawText, q.source, q.meta || null, q.requestId, opts);
  return null;
}

export function dropPending(id, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  state.pendingQueue = state.pendingQueue.filter((x) => x.requestId !== id);
  storeInstance.saveQueue();
  uiHooks.render();
}

export async function postAndRefresh(body, sheet, msg, opts = {}) {
  try {
    const r = await apiPost(body, opts);
    if (sheet) await readSheet(sheet, { ...opts, openModalOnMissing: false }).catch(() => {});
    uiHooks.render();
    if (msg) uiHooks.toast(msg, "ok");
    return r;
  } catch (e) {
    uiHooks.toast("❌ " + normalizeError(e).message, "error");
    return null;
  }
}

export async function linkActivityToGoal(actId, emoId, goalId, opts = {}) {
  if (!goalId) return;
  try {
    await apiPost({ mode: "link_goal", actId, emoId, goalId }, opts);
    await Promise.allSettled(
      ["Goals", "Activities", "Emotions"].map((s) => readSheet(s, { ...opts, openModalOnMissing: false }))
    );
    uiHooks.render();
    uiHooks.toast(`🎯 ${goalId} 만다라트 칸에 근거로 연결되었습니다!`, "ok");
  } catch (e) {
    uiHooks.toast("❌ 연결 실패: " + normalizeError(e).message, "error");
  }
}

export async function setAutoProgress(goalId, opts = {}) {
  try {
    const r = await apiPost({ mode: "set_goal_progress", goalId, progressMode: "AUTO" }, opts);
    await readSheet("Goals", { ...opts, openModalOnMissing: false });
    uiHooks.render();
    uiHooks.openGoalModal(goalId, "logs");
    uiHooks.toast(`✅ ${goalId} 자동 계산으로 복귀했습니다 (${r.progress}%).`, "ok");
  } catch (e) {
    uiHooks.toast("❌ 변경 실패: " + normalizeError(e).message, "error");
  }
}

export async function setManualProgress(goalId, pct, opts = {}) {
  try {
    await apiPost({ mode: "set_goal_progress", goalId, progress: pct }, opts);
    await readSheet("Goals", { ...opts, openModalOnMissing: false });
    uiHooks.render();
    uiHooks.openGoalModal(goalId, "logs");
    uiHooks.toast(`✅ ${goalId} 진행률을 ${pct}%로 직접 확정했습니다 (수동 모드).`, "ok");
  } catch (e) {
    uiHooks.toast("❌ 변경 실패: " + normalizeError(e).message, "error");
  }
}
