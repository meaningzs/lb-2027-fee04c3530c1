/**
 * Life Board OS — Today Dashboard Pure Calculation & Aggregation Engine (STEP 05)
 *
 * Single source of calculation for:
 * 1. Time-of-day greeting, Korean weekday, Year / Month / Week progress
 * 2. Today's condition (health.body_condition + Emotions fallback, honest '미기록' distinction)
 * 3. 8 Core KPIs strictly separating `0` from `미기록` (`status: "ok" | "zero" | "unrecorded"`)
 * 4. Today TOP 3 Core Tasks (pinned + auto-candidates, structured metadata parsing)
 * 5. Cross-domain card selectors (schedule, workout, outfit, expenses, projects, research/reading, memos, daily reflection)
 *
 * Zero DOM dependencies — 100% deterministic & unit-testable.
 */

import { computeHabitDaySummary, isFocusSessionRow, normalizeTaskStatus } from "./productivity-engine.js";
import {
  formatCurrency,
  formatMinutes,
  getDateParts,
  localDateStr,
  nowTimeStr,
  pctOf,
} from "./utils.js";

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];

export function getKoreanWeekday(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return WEEKDAYS_KO[dt.getUTCDay()] || "";
}

export function getTimeGreeting(now = new Date(), timeZone = "Asia/Seoul") {
  const parts = getDateParts(now, timeZone);
  const hour = Number(parts.hour);
  if (hour >= 5 && hour < 12) return { greeting: "좋은 아침이에요", icon: "🌅", period: "morning" };
  if (hour >= 12 && hour < 18) return { greeting: "좋은 오후예요", icon: "☀️", period: "afternoon" };
  if (hour >= 18 && hour < 22) return { greeting: "수고 많은 저녁이에요", icon: "🌇", period: "evening" };
  return { greeting: "편안한 밤이에요", icon: "🌙", period: "night" };
}

/**
 * Computes Year, Month, and ISO-Week (Mon–Sun) progress percentages for targetDate
 * in the configured timezone.
 */
export function computeCalendarProgress(targetDate, now = new Date(), timeZone = "Asia/Seoul") {
  const todayStr = localDateStr(now, timeZone);
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(targetDate || "")) ? targetDate : todayStr;
  const [y, mo, d] = dateStr.split("-").map(Number);

  const isToday = dateStr === todayStr;
  const isPast = dateStr < todayStr;
  const parts = getDateParts(now, timeZone);
  const dayFraction = isToday
    ? (Number(parts.hour) * 60 + Number(parts.minute)) / 1440
    : isPast
      ? 1
      : 0;

  // Year progress
  const yearStartUtc = Date.UTC(y, 0, 1);
  const yearEndUtc = Date.UTC(y + 1, 0, 1);
  const curDayUtc = Date.UTC(y, mo - 1, d);
  const daysInYear = Math.round((yearEndUtc - yearStartUtc) / 86400000);
  const dayOfYearIndex = Math.round((curDayUtc - yearStartUtc) / 86400000); // 0-based
  const yearPct = Math.max(0, Math.min(100, ((dayOfYearIndex + dayFraction) / daysInYear) * 100));

  // Month progress
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const monthPct = Math.max(0, Math.min(100, ((d - 1 + dayFraction) / daysInMonth) * 100));

  // Week progress (ISO Monday = 0 .. Sunday = 6)
  const jsDow = new Date(curDayUtc).getUTCDay(); // Sun=0..Sat=6
  const isoWeekIdx = (jsDow + 6) % 7; // Mon=0..Sun=6
  const weekPct = Math.max(0, Math.min(100, ((isoWeekIdx + dayFraction) / 7) * 100));

  return {
    dateStr,
    todayStr,
    isToday,
    year: y,
    month: mo,
    day: d,
    weekdayKo: WEEKDAYS_KO[jsDow],
    dayOfYear: dayOfYearIndex + 1,
    daysInYear,
    daysInMonth,
    isoWeekDay: isoWeekIdx + 1,
    yearPct: Number(yearPct.toFixed(1)),
    monthPct: Number(monthPct.toFixed(1)),
    weekPct: Number(weekPct.toFixed(1)),
  };
}

/**
 * Structured task metadata stored safely inside Activities.Environment without adding sheet columns.
 * Format example: "role:개인|project:Life Board OS|priority:높음" (or plain environment text).
 */
export function encodeTaskEnvironment({ role = "", project = "", priority = "보통", location = "" } = {}) {
  const tokens = [];
  if (role) tokens.push(`role:${String(role).replace(/\|/g, "/").trim()}`);
  if (project) tokens.push(`project:${String(project).replace(/\|/g, "/").trim()}`);
  if (priority) tokens.push(`priority:${String(priority).replace(/\|/g, "/").trim()}`);
  if (location) tokens.push(`loc:${String(location).replace(/\|/g, "/").trim()}`);
  return tokens.join("|");
}

export function parseTaskEnvironment(rawEnv = "", fallbackTheme = "") {
  const str = String(rawEnv || "").trim();
  const out = { role: fallbackTheme || "미지정", project: "미지정", priority: "보통", location: "" };
  if (!str) return out;
  if (!str.includes(":")) {
    out.location = str;
    return out;
  }
  for (const part of str.split("|")) {
    const idx = part.indexOf(":");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!v) continue;
    if (k === "role") out.role = v;
    else if (k === "project") out.project = v;
    else if (k === "priority") out.priority = v;
    else if (k === "loc") out.location = v;
  }
  return out;
}

export function isActivityCompleted(act) {
  if (!act) return false;
  const st = String(act.Status || "").trim().toLowerCase();
  if (!st) return true; // Legacy activities without Status were logged upon completion
  return st === "completed" || st === "done" || st === "완료";
}

export function isActivityIncompleteTask(act) {
  if (!act) return false;
  const st = String(act.Status || "").trim().toLowerCase();
  return st === "todo" || st === "planned" || st === "scheduled" || st === "in_progress" || st === "deferred" || st === "진행 중";
}

export function isMoodOnlyActivity(act) {
  if (!act) return false;
  return String(act.Source || "") === "QuickMood" || String(act.Action || "").startsWith("지금 기분:");
}

function getUnifiedRecords(state, sourceKey) {
  const list = state && state.unifiedCache ? state.unifiedCache[sourceKey] : undefined;
  return Array.isArray(list) ? list : null;
}

function normalizeDateKey(val) {
  return String(val || "").trim().slice(0, 10);
}

/**
 * Today's Condition summary from health.body_condition (primary) or Emotions (secondary).
 */
export function computeTodayCondition(state, targetDate) {
  const bodyRecs = getUnifiedRecords(state, "health.body_condition");
  const bodyForDay = (bodyRecs || []).filter((r) => normalizeDateKey(r.data && r.data.date) === targetDate);
  const latestBody = bodyForDay.length ? bodyForDay[bodyForDay.length - 1] : null;

  const emosForDay = (state.cache && state.cache.Emotions ? state.cache.Emotions : []).filter(
    (e) => normalizeDateKey(e.Date) === targetDate
  );
  const latestEmo = emosForDay.length ? emosForDay[emosForDay.length - 1] : null;

  if (latestBody) {
    const d = latestBody.data || {};
    const parts = [];
    if (d.kneeCondition) parts.push(`무릎 ${d.kneeCondition}`);
    if (d.weightKg !== "" && d.weightKg !== null && d.weightKg !== undefined && Number.isFinite(Number(d.weightKg))) {
      parts.push(`${Number(d.weightKg)}kg`);
    }
    if (latestEmo && latestEmo.MoodAfter) parts.push(String(latestEmo.MoodAfter));
    return {
      recorded: true,
      source: "health.body_condition",
      summary: parts.join(" · ") || (d.memo ? String(d.memo).slice(0, 28) : "컨디션 기록됨"),
      weightKg: d.weightKg === "" || d.weightKg === null || d.weightKg === undefined ? null : Number(d.weightKg),
      kneeCondition: String(d.kneeCondition || ""),
      memo: String(d.memo || ""),
      mood: latestEmo ? String(latestEmo.MoodAfter || "") : "",
    };
  }

  if (latestEmo) {
    return {
      recorded: true,
      source: "emotions",
      summary: `${latestEmo.MoodAfter || "감정 기록"}${latestEmo.Satisfaction ? ` · ★${latestEmo.Satisfaction}` : ""}`,
      weightKg: null,
      kneeCondition: "",
      memo: String(latestEmo.Thought || ""),
      mood: String(latestEmo.MoodAfter || ""),
    };
  }

  return {
    recorded: false,
    source: null,
    summary: "미기록",
    weightKg: null,
    kneeCondition: "",
    memo: "",
    mood: "",
  };
}

/**
 * Computes all 8 Today Core KPIs with strict separation of `0` vs `미기록`.
 */
export function computeTodayMetrics(state, targetDate, now = new Date()) {
  const tz = (state.prefs && state.prefs.timezone) || "Asia/Seoul";
  const todayStr = localDateStr(now, tz);
  const currentTime = nowTimeStr(now, tz);
  const dateStr = normalizeDateKey(targetDate) || todayStr;
  const monthKey = dateStr.slice(0, 7);

  const activities = (state.cache && state.cache.Activities) || [];
  const goals = (state.cache && state.cache.Goals) || [];

  // 1. 완료 업무 / 전체 업무 (source: activities for targetDate, excluding mood-only checkins)
  // STEP 06: archived/cancelled tasks and Pomodoro session rows are not tasks (sessions still count as focus time).
  const dayAll = activities.filter((a) => {
    if (normalizeDateKey(a.Date) !== dateStr || isMoodOnlyActivity(a)) return false;
    const st = normalizeTaskStatus(a.Status);
    return st !== "archived" && st !== "cancelled";
  });
  const dayTasks = dayAll.filter((a) => !isFocusSessionRow(a));
  const completedTasks = dayTasks.filter(isActivityCompleted).length;
  const totalTasks = dayTasks.length;
  const tasksMetric =
    totalTasks === 0
      ? {
          id: "tasks",
          label: "완료 / 전체 업무",
          value: null,
          completed: 0,
          total: 0,
          displayValue: "미기록",
          sub: "선택 날짜 업무·활동 없음",
          status: "unrecorded",
          sourceKey: "activities",
        }
      : {
          id: "tasks",
          label: "완료 / 전체 업무",
          value: completedTasks / totalTasks,
          completed: completedTasks,
          total: totalTasks,
          displayValue: `${completedTasks}/${totalTasks}`,
          sub: `완료율 ${Math.round((completedTasks / totalTasks) * 100)}%`,
          status: completedTasks === 0 ? "zero" : "ok",
          sourceKey: "activities",
        };

  // 2. 완료 습관 / 예정 습관 (STEP 06: shared Productivity engine — schedule/rest/auto-complete aware)
  const habitsLoaded = Boolean(
    (state.habitState && state.habitState.loaded) || getUnifiedRecords(state, "health.habits") !== null
  );
  const habitSummary = computeHabitDaySummary(state, dateStr);
  const activeHabits = { length: habitSummary.total };
  const doneHabits = habitSummary.done;
  const habitsMetric =
    !habitsLoaded || activeHabits.length === 0
      ? {
          id: "habits",
          label: "완료 / 예정 습관",
          value: null,
          completed: 0,
          total: 0,
          displayValue: "미기록",
          sub: habitsLoaded ? "오늘 예정된 습관 없음" : "습관 트래커 미동기화",
          status: "unrecorded",
          sourceKey: "health.habits + health.checkins",
        }
      : {
          id: "habits",
          label: "완료 / 예정 습관",
          value: doneHabits / activeHabits.length,
          completed: doneHabits,
          total: activeHabits.length,
          displayValue: `${doneHabits}/${activeHabits.length}`,
          sub: `달성률 ${Math.round((doneHabits / activeHabits.length) * 100)}%`,
          status: doneHabits === 0 ? "zero" : "ok",
          sourceKey: "health.habits + health.checkins",
        };

  // 3. 집중 시간 (source: activities completed non-mood DurationMin — matches Insights weeklyTimeReport)
  const completedNonMood = dayAll.filter(isActivityCompleted);
  const focusMinutes = completedNonMood.reduce((sum, a) => sum + (Number(a.DurationMin) || 0), 0);
  const focusMetric =
    dayAll.length === 0
      ? {
          id: "focus",
          label: "집중 시간",
          value: null,
          minutes: 0,
          displayValue: "미기록",
          sub: "오늘 활동 기록 없음",
          status: "unrecorded",
          sourceKey: "activities.DurationMin",
        }
      : focusMinutes === 0
        ? {
            id: "focus",
            label: "집중 시간",
            value: 0,
            minutes: 0,
            displayValue: "0분",
            sub: `완료 ${completedNonMood.length}건 · 소요시간 미입력`,
            status: "zero",
            sourceKey: "activities.DurationMin",
          }
        : {
            id: "focus",
            label: "집중 시간",
            value: focusMinutes,
            minutes: focusMinutes,
            displayValue: formatMinutes(focusMinutes),
            sub: `완료 활동 ${completedNonMood.length}건 합산`,
            status: "ok",
            sourceKey: "activities.DurationMin",
          };

  // 4. 운동 여부 (source: unifiedCache["health.workouts"])
  const workoutRecs = getUnifiedRecords(state, "health.workouts");
  const dayWorkouts = (workoutRecs || []).filter((r) => normalizeDateKey(r.data && r.data.date) === dateStr);
  const workoutMetric =
    workoutRecs === null
      ? {
          id: "workout",
          label: "운동 여부",
          value: null,
          done: false,
          setCount: 0,
          displayValue: "미기록",
          sub: "운동 원본 미동기화",
          status: "unrecorded",
          sourceKey: "health.workouts",
        }
      : dayWorkouts.length === 0
        ? {
            id: "workout",
            label: "운동 여부",
            value: 0,
            done: false,
            setCount: 0,
            displayValue: "미실시 (0)",
            sub: "오늘 운동 세트 0건",
            status: "zero",
            sourceKey: "health.workouts",
          }
        : {
            id: "workout",
            label: "운동 여부",
            value: dayWorkouts.length,
            done: true,
            setCount: dayWorkouts.length,
            displayValue: "완료",
            sub: `${dayWorkouts.length}세트 · ${[...new Set(dayWorkouts.map((w) => w.data.exerciseName).filter(Boolean))].slice(0, 2).join(", ") || "운동 기록"}`,
            status: "ok",
            sourceKey: "health.workouts",
          };

  // 5. 이번 달 예산 사용률 (source: finance.budgets + finance.expenses)
  const budgetRecs = getUnifiedRecords(state, "finance.budgets");
  const expenseRecs = getUnifiedRecords(state, "finance.expenses");
  const totalAvailableBudget = (budgetRecs || []).reduce((sum, r) => {
    const d = r.data || {};
    const avail = Number(d.totalAvailable);
    if (Number.isFinite(avail) && avail > 0) return sum + avail;
    return sum + (Number(d.carryoverBalance) || 0) + (Number(d.monthlyAllocation) || 0);
  }, 0);
  const monthExpenseSum =
    expenseRecs !== null
      ? expenseRecs
          .filter((r) => normalizeDateKey(r.data && r.data.date).startsWith(monthKey))
          .reduce((sum, r) => sum + (Number(r.data && r.data.amount) || 0), 0)
      : (budgetRecs || []).reduce((sum, r) => sum + (Number(r.data && r.data.monthlySpent) || 0), 0);

  const budgetMetric =
    budgetRecs === null || totalAvailableBudget <= 0
      ? {
          id: "budget",
          label: "이번 달 예산 사용률",
          value: null,
          ratePct: null,
          spent: 0,
          available: 0,
          displayValue: "미기록",
          sub: budgetRecs === null ? "예산 원본 미동기화" : "가용 예산 미설정",
          status: "unrecorded",
          sourceKey: "finance.budgets + finance.expenses",
          sensitive: true,
        }
      : {
          id: "budget",
          label: "이번 달 예산 사용률",
          value: monthExpenseSum / totalAvailableBudget,
          ratePct: Number(((monthExpenseSum / totalAvailableBudget) * 100).toFixed(1)),
          spent: monthExpenseSum,
          available: totalAvailableBudget,
          displayValue: `${((monthExpenseSum / totalAvailableBudget) * 100).toFixed(1)}%`,
          sub: `${formatCurrency(monthExpenseSum)} / ${formatCurrency(totalAvailableBudget)}`,
          status: monthExpenseSum === 0 ? "zero" : "ok",
          sourceKey: "finance.budgets + finance.expenses",
          sensitive: true,
        };

  // 6. 오늘 지출 (source: finance.expenses for targetDate)
  const dayExpenses = (expenseRecs || []).filter((r) => normalizeDateKey(r.data && r.data.date) === dateStr);
  const dayExpenseSum = dayExpenses.reduce((sum, r) => sum + (Number(r.data && r.data.amount) || 0), 0);
  const expenseMetric =
    expenseRecs === null
      ? {
          id: "todayExpense",
          label: "오늘 지출",
          value: null,
          amount: 0,
          count: 0,
          displayValue: "미기록",
          sub: "지출 원본 미동기화",
          status: "unrecorded",
          sourceKey: "finance.expenses",
          sensitive: true,
        }
      : dayExpenses.length === 0
        ? {
            id: "todayExpense",
            label: "오늘 지출",
            value: 0,
            amount: 0,
            count: 0,
            displayValue: formatCurrency(0),
            sub: "오늘 지출 0건",
            status: "zero",
            sourceKey: "finance.expenses",
            sensitive: true,
          }
        : {
            id: "todayExpense",
            label: "오늘 지출",
            value: dayExpenseSum,
            amount: dayExpenseSum,
            count: dayExpenses.length,
            displayValue: formatCurrency(dayExpenseSum),
            sub: `오늘 ${dayExpenses.length}건`,
            status: "ok",
            sourceKey: "finance.expenses",
            sensitive: true,
          };

  // 7. 다음 일정 (source: activities scheduled on targetDate >= currentTime OR future dates)
  const upcomingSchedules = activities
    .filter((a) => {
      if (isMoodOnlyActivity(a)) return false;
      const d = normalizeDateKey(a.Date);
      if (!d) return false;
      const st = String(a.Status || "").toLowerCase();
      const isSched = st === "scheduled" || st === "planned" || a.Category === "일정" || d > todayStr;
      if (!isSched) return false;
      if (d > dateStr) return true;
      if (d === dateStr) {
        if (dateStr !== todayStr) return true;
        const t = String(a.Time || "23:59");
        return t >= currentTime || st === "scheduled" || st === "planned";
      }
      return false;
    })
    .sort((a, b) => `${normalizeDateKey(a.Date)} ${a.Time || "99:99"}`.localeCompare(`${normalizeDateKey(b.Date)} ${b.Time || "99:99"}`));

  const nextSchedule = upcomingSchedules[0] || null;
  const scheduleMetric = nextSchedule
    ? {
        id: "nextSchedule",
        label: "다음 일정",
        value: nextSchedule.Action || "",
        displayValue: `${normalizeDateKey(nextSchedule.Date) === dateStr ? (nextSchedule.Time || "오늘") : normalizeDateKey(nextSchedule.Date).slice(5)} ${String(nextSchedule.Action || "").slice(0, 12)}`,
        sub: `${normalizeDateKey(nextSchedule.Date)} ${nextSchedule.Time || ""} · 예정 ${upcomingSchedules.length}건`,
        status: "ok",
        sourceKey: "activities (Status=scheduled / 미래 날짜)",
        sensitive: true,
      }
    : {
        id: "nextSchedule",
        label: "다음 일정",
        value: null,
        displayValue: "미기록",
        sub: "예정된 일정 없음",
        status: "unrecorded",
        sourceKey: "activities (Status=scheduled / 미래 날짜)",
      };

  // 8. 현재 목표 진행률 (source: cache.Goals — exact same formula as Mandalart & Right Panel)
  const goalAvg = goals.length
    ? Math.round(goals.reduce((sum, g) => sum + pctOf(g), 0) / goals.length)
    : null;
  const goalMetric =
    goals.length === 0
      ? {
          id: "goalProgress",
          label: "현재 목표 진행률",
          value: null,
          avgPct: null,
          displayValue: "미기록",
          sub: "등록된 목표 없음",
          status: "unrecorded",
          sourceKey: "goals.Progress",
        }
      : {
          id: "goalProgress",
          label: "현재 목표 진행률",
          value: goalAvg,
          avgPct: goalAvg,
          displayValue: `${goalAvg}%`,
          sub: `목표 ${goals.length}개 평균`,
          status: goalAvg === 0 ? "zero" : "ok",
          sourceKey: "goals.Progress",
        };

  return {
    dateStr,
    tasks: tasksMetric,
    habits: habitsMetric,
    focus: focusMetric,
    workout: workoutMetric,
    budget: budgetMetric,
    todayExpense: expenseMetric,
    nextSchedule: scheduleMetric,
    goalProgress: goalMetric,
    list: [
      tasksMetric,
      habitsMetric,
      focusMetric,
      workoutMetric,
      budgetMetric,
      expenseMetric,
      scheduleMetric,
      goalMetric,
    ],
  };
}

/**
 * Builds candidate pool and resolved TOP 3 Core Tasks (pinned first, then auto-filled up to 3).
 */
export function computeTop3Tasks(state, targetDate) {
  const dateStr = normalizeDateKey(targetDate) || localDateStr();
  const pinnedIds = (state.prefs && state.prefs.pinnedTop3Ids) || [];
  const projects = (state.cache && state.cache.Projects) || [];
  const unifiedActs = getUnifiedRecords(state, "activities") || [];
  const unifiedActByActId = new Map();
  for (const rec of unifiedActs) {
    if (rec.data && rec.data.ActID) unifiedActByActId.set(String(rec.data.ActID), rec);
    unifiedActByActId.set(String(rec.recordId), rec);
  }

  const projectByGoalId = new Map();
  for (const p of projects) {
    if (p.GoalID) projectByGoalId.set(String(p.GoalID), p.Title || p.Name || p.ProjID || "");
  }

  const allCandidates = [];

  // 1. Task/Activity candidates from Activities
  for (const act of (state.cache && state.cache.Activities) || []) {
    if (isMoodOnlyActivity(act) || isFocusSessionRow(act)) continue;
    {
      const st0 = normalizeTaskStatus(act.Status);
      if (st0 === "archived" || st0 === "cancelled") continue;
    }
    const actDate = normalizeDateKey(act.Date);
    const id = `act:${act.ActID || `${actDate}-${act.Time || ""}-${act.Action || ""}`}`;
    const envMeta = parseTaskEnvironment(act.Environment, act.Theme || act.Category);
    const linkedProj =
      envMeta.project !== "미지정"
        ? envMeta.project
        : (act.GoalID && projectByGoalId.get(String(act.GoalID))) || "미지정";
    const envRec = unifiedActByActId.get(String(act.ActID || "")) || null;
    const completed = isActivityCompleted(act);

    allCandidates.push({
      id,
      kind: "activity",
      sourceKey: "activities",
      recordId: envRec ? envRec.recordId : null,
      version: envRec ? envRec.version : null,
      nativeId: String(act.ActID || ""),
      title: String(act.Action || "제목 없음"),
      dueDate: actDate || "기한 미지정",
      time: String(act.Time || ""),
      role: envMeta.role || act.Theme || "미지정",
      project: linkedProj,
      priority: envMeta.priority || (act.Category === "할 일" ? "높음" : "보통"),
      estimatedMin: Number(act.DurationMin) || 0,
      completed,
      status: String(act.Status || (completed ? "completed" : "todo")),
      goalId: String(act.GoalID || ""),
      theme: String(act.Theme || ""),
      pinned: pinnedIds.includes(id),
      isForTargetDate: actDate === dateStr,
      isOverdue: Boolean(actDate && actDate < dateStr && !completed),
      raw: act,
    });
  }

  // 2. Incomplete Goals as fallback candidates (also pinnable)
  for (const g of (state.cache && state.cache.Goals) || []) {
    const pct = pctOf(g);
    const id = `goal:${g.GoalID}`;
    allCandidates.push({
      id,
      kind: "goal",
      sourceKey: "goals",
      recordId: null,
      version: null,
      nativeId: String(g.GoalID || ""),
      title: String(g.InitialGoal_2027 || g.GoalID || "목표"),
      dueDate: g.Quarter ? `${g.Quarter} 목표` : "연간 목표",
      time: "",
      role: String(g.Theme || "목표"),
      project: projectByGoalId.get(String(g.GoalID)) || "만다라트",
      priority: pct < 30 ? "높음" : "보통",
      estimatedMin: 30,
      completed: pct >= 100,
      status: pct >= 100 ? "completed" : "in_progress",
      goalId: String(g.GoalID || ""),
      theme: String(g.Theme || ""),
      progress: pct,
      pinned: pinnedIds.includes(id),
      isForTargetDate: false,
      isOverdue: false,
      raw: g,
    });
  }

  const byId = new Map(allCandidates.map((c) => [c.id, c]));
  const selected = [];

  // Pinned items first (in user's pin order)
  for (const pid of pinnedIds) {
    const found = byId.get(pid);
    if (found) selected.push(found);
  }

  // Auto-fill remaining slots up to 3: incomplete tasks for targetDate/overdue first, then incomplete goals
  const autoPool = allCandidates
    .filter((c) => !selected.some((s) => s.id === c.id) && !c.completed)
    .sort((a, b) => {
      const score = (x) =>
        (x.kind === "activity" && x.isForTargetDate ? 40 : 0) +
        (x.kind === "activity" && x.isOverdue ? 30 : 0) +
        (x.kind === "activity" ? 20 : 0) +
        (x.priority === "높음" ? 10 : x.priority === "보통" ? 5 : 0);
      return score(b) - score(a);
    });

  for (const cand of autoPool) {
    if (selected.length >= 3) break;
    selected.push(cand);
  }

  return {
    items: selected.slice(0, 3),
    pinnedCount: selected.filter((x) => x.pinned).length,
    allCandidates,
  };
}

/**
 * Selectors for Today's 11 domain cards.
 */
export function selectTodayCardsData(state, targetDate) {
  const dateStr = normalizeDateKey(targetDate) || localDateStr();
  const weekdayKo = getKoreanWeekday(dateStr);
  const activities = (state.cache && state.cache.Activities) || [];
  const projects = (state.cache && state.cache.Projects) || [];
  const interests = (state.cache && state.cache.Interests) || [];
  const inbox = (state.cache && state.cache.Inbox) || [];
  const reflections = (state.cache && state.cache.Reflection) || [];

  // 1. 오늘의 일정
  const schedule = activities
    .filter((a) => !isMoodOnlyActivity(a) && normalizeDateKey(a.Date) === dateStr)
    .sort((a, b) => String(a.Time || "99:99").localeCompare(String(b.Time || "99:99")));

  // 2. 오늘 운동 + 요일별 분할 루틴
  const workoutRecs = getUnifiedRecords(state, "health.workouts");
  const todayWorkouts = (workoutRecs || []).filter((r) => normalizeDateKey(r.data && r.data.date) === dateStr);
  const routineRecs = getUnifiedRecords(state, "health.split_routines") || [];
  const todayRoutines = routineRecs.filter((r) => String((r.data && r.data.dayOfWeek) || "").includes(weekdayKo));

  // 3. 오늘의 코디 (unified style.outfit_7day, fallback to plannerState)
  const outfitRecs = getUnifiedRecords(state, "style.outfit_7day");
  let todayOutfit =
    (outfitRecs || []).find((r) => normalizeDateKey(r.data && r.data.date) === dateStr)?.data || null;
  if (!todayOutfit && state.plannerState && state.plannerState.data && Array.isArray(state.plannerState.data.values)) {
    const vals = state.plannerState.data.values;
    const hdr = vals[0] || [];
    const matchRow = vals.slice(1).find((row) => normalizeDateKey(row[0]) === dateStr);
    if (matchRow) {
      todayOutfit = {};
      hdr.forEach((h, i) => {
        if (h === "날짜") todayOutfit.date = matchRow[i];
        else if (h === "자리 구분") todayOutfit.occasion = matchRow[i];
        else if (h === "일정 및 활동") todayOutfit.scheduleActivity = matchRow[i];
        else if (h === "날씨 예보") todayOutfit.weatherForecast = matchRow[i];
        else if (h === "기온") todayOutfit.temperature = matchRow[i];
        else if (h === "아우터") todayOutfit.outer = matchRow[i];
        else if (h === "상의") todayOutfit.top = matchRow[i];
        else if (h === "하의") todayOutfit.bottom = matchRow[i];
        else if (h === "신발") todayOutfit.shoes = matchRow[i];
        else if (h === "가방 및 액세서리") todayOutfit.bagAccessories = matchRow[i];
        else if (h === "체형 및 날씨 코디 포인트") todayOutfit.stylingPoint = matchRow[i];
        else if (h === "코디 상태") todayOutfit.outfitStatus = matchRow[i];
      });
    }
  }

  // 4. 최근 지출
  const expenseRecs = getUnifiedRecords(state, "finance.expenses");
  const recentExpenses = (expenseRecs || [])
    .map((r) => ({ recordId: r.recordId, ...(r.data || {}) }))
    .sort((a, b) => normalizeDateKey(b.date).localeCompare(normalizeDateKey(a.date)))
    .slice(0, 5);
  const todayExpenses = (expenseRecs || [])
    .map((r) => ({ recordId: r.recordId, ...(r.data || {}) }))
    .filter((e) => normalizeDateKey(e.date) === dateStr);

  // 5. 진행 중인 프로젝트
  const activeProjects = projects.filter((p) => {
    const st = String(p.Status || "").toLowerCase();
    return st !== "done" && st !== "completed" && st !== "완료" && st !== "보관" && st !== "archived";
  });

  // 6. 연구 및 독서 목록 (honest real records from Interests + Activities)
  const RESEARCH_RE = /(논문|연구|학술|저널|아티클|책|독서|도서|서평|읽기|paper|book|study)/i;
  const researchItems = [
    ...interests
      .filter((it) => RESEARCH_RE.test(`${it.Type || ""} ${it.TopicOrItem || ""} ${it.Memo || ""}`))
      .map((it) => ({
        kind: String(it.Type || "연구/독서"),
        title: String(it.TopicOrItem || ""),
        date: normalizeDateKey(it.Date),
        note: String(it.Memo || it.PlaceOrPerson || ""),
        source: "Interests",
      })),
    ...activities
      .filter((a) => !isMoodOnlyActivity(a) && RESEARCH_RE.test(`${a.Action || ""} ${a.Category || ""}`))
      .map((a) => ({
        kind: /논문|연구/.test(String(a.Action || "")) ? "논문/연구" : "독서",
        title: String(a.Action || ""),
        date: normalizeDateKey(a.Date),
        note: a.DurationMin ? `${a.DurationMin}분 · ${a.Theme || ""}` : String(a.Theme || ""),
        source: "Activities",
      })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  // 7. 빠른 메모 (Inbox records)
  const quickMemos = [...inbox]
    .filter((m) => String(m.RawText || "").trim())
    .reverse()
    .slice(0, 5);

  // 8. 하루 회고 (Reflection EntryType === "DAILY" && Key === dateStr)
  const dailyReflection =
    reflections.find(
      (r) => String(r.EntryType || "").toUpperCase() === "DAILY" && normalizeDateKey(r.Key) === dateStr
    ) || null;

  return {
    dateStr,
    weekdayKo,
    schedule,
    workoutsLoaded: workoutRecs !== null,
    todayWorkouts,
    todayRoutines,
    outfitLoaded: outfitRecs !== null || Boolean(state.plannerState && state.plannerState.loaded),
    todayOutfit,
    expensesLoaded: expenseRecs !== null,
    todayExpenses,
    recentExpenses,
    activeProjects,
    researchItems,
    quickMemos,
    dailyReflection,
  };
}
