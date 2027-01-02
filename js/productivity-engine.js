/**
 * Life Board OS — Productivity Vault Engine (STEP 06)
 *
 * Pure, DOM-free domain logic shared by the Productivity screen, Today Dashboard KPIs,
 * Right Panel, Quick Add and Universal Search so every screen shows identical numbers.
 *
 * Data contracts (no production sheet column is added or changed):
 *  - Habits   : health.habits + health.checkins (+ health.workouts / health.workout_auto_check for auto-complete)
 *               + productivity.habit_settings (extended goal attributes; optional source)
 *  - Tasks    : activities (Status / Date=마감일 / DurationMin / Environment meta tokens)
 *  - Sessions : activities rows with Source="Pomodoro" (actual focus minutes)
 *  - Projects : projects (+ tasks linked by Environment `project:` token or GoalID)
 */

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];

export const TASK_STATUS = Object.freeze({
  TODO: "todo",
  IN_PROGRESS: "in_progress",
  DEFERRED: "deferred",
  DELEGATED: "delegated",
  INBOX: "inbox",
  COMPLETED: "completed",
  ARCHIVED: "archived",
  CANCELLED: "cancelled",
});

export const TASK_STATUS_LABEL = Object.freeze({
  todo: "할 일",
  in_progress: "진행 중",
  deferred: "보류·연기",
  delegated: "위임",
  inbox: "Inbox",
  completed: "완료",
  archived: "보관",
  cancelled: "취소",
});

export const PRIORITIES = Object.freeze(["높음", "보통", "낮음"]);
export const LIFE_AREAS = Object.freeze(["개인", "건강", "연구", "직장", "재정", "관계", "취미", "집"]);

/* ------------------------------------------------------------------ */
/* Date helpers (pure string arithmetic, timezone independent)         */
/* ------------------------------------------------------------------ */

export function dateKey(v) {
  return String(v || "").trim().slice(0, 10);
}

function isDateStr(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function toUtc(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(dateStr, n) {
  const t = new Date(toUtc(dateStr) + n * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

export function diffDays(a, b) {
  return Math.round((toUtc(a) - toUtc(b)) / 86400000);
}

export function weekdayOf(dateStr) {
  return new Date(toUtc(dateStr)).getUTCDay();
}

export function weekdayKo(dateStr) {
  return WEEKDAYS_KO[weekdayOf(dateStr)];
}

/** Monday-based week start. */
export function weekStartOf(dateStr) {
  const wd = weekdayOf(dateStr);
  return addDays(dateStr, -((wd + 6) % 7));
}

export function monthKeyOf(dateStr) {
  return dateKey(dateStr).slice(0, 7);
}

export function daysInMonth(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addMonths(monthKey, n) {
  const [y, m] = monthKey.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

function datesInRange(from, to) {
  const out = [];
  if (!isDateStr(from) || !isDateStr(to) || from > to) return out;
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/* ------------------------------------------------------------------ */
/* Habit configuration                                                 */
/* ------------------------------------------------------------------ */

export const HABIT_FREQ = Object.freeze({
  daily: "매일",
  weekdays: "지정 요일",
  weekly_n: "주 N회",
  monthly_n: "월 N회",
});

export const HEATMAP_STYLES = Object.freeze(["square", "round", "dot"]);

function parseWeekdayList(text) {
  const out = [];
  for (const ch of String(text || "")) {
    const idx = WEEKDAYS_KO.indexOf(ch);
    if (idx >= 0 && !out.includes(idx)) out.push(idx);
  }
  return out.sort((a, b) => a - b);
}

export function formatWeekdayList(list = []) {
  return [...list].sort((a, b) => a - b).map((i) => WEEKDAYS_KO[i]).join(",");
}

/** Parses the original tracker's free-text "주기" (cycle) column. */
export function parseCycle(cycle) {
  const text = String(cycle || "").trim();
  if (!text || text === "매일" || /^daily$/i.test(text)) return { freq: "daily", weekdays: [], n: 0 };
  let m = text.match(/주\s*(\d+)\s*회/);
  if (m) return { freq: "weekly_n", weekdays: [], n: Math.max(1, Number(m[1])) };
  m = text.match(/월\s*(\d+)\s*회/);
  if (m) return { freq: "monthly_n", weekdays: [], n: Math.max(1, Number(m[1])) };
  const days = parseWeekdayList(text);
  if (days.length) return { freq: days.length === 7 ? "daily" : "weekdays", weekdays: days, n: 0 };
  return { freq: "daily", weekdays: [], n: 0 };
}

/** Builds the original tracker "주기" text from a structured frequency (keeps source readable). */
export function buildCycleText({ freq = "daily", weekdays = [], n = 0 } = {}) {
  if (freq === "weekdays" && weekdays.length) return formatWeekdayList(weekdays);
  if (freq === "weekly_n") return `주 ${Math.max(1, Number(n) || 1)}회`;
  if (freq === "monthly_n") return `월 ${Math.max(1, Number(n) || 1)}회`;
  return "매일";
}

function splitCsv(v) {
  return String(v || "")
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function num(v) {
  if (v === "" || v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Resolves a habit's effective goal configuration from the original tracker row + optional extended settings.
 * habit: { id, name, cycle, target, status } (habitState shape)
 * setting: data object of productivity.habit_settings (or null)
 */
export function resolveHabitConfig(habit = {}, setting = null) {
  const base = parseCycle(habit.cycle);
  const s = setting || {};
  const freq = ["daily", "weekdays", "weekly_n", "monthly_n"].includes(String(s.FreqType || "")) ? String(s.FreqType) : base.freq;
  let weekdays = s.Weekdays ? parseWeekdayList(s.Weekdays) : base.weekdays;
  let n = num(s.TargetN) || base.n || 0;
  if ((freq === "weekly_n" || freq === "monthly_n") && !n) n = num(habit.target) || 1;
  if (freq === "weekdays" && !weekdays.length) weekdays = [1, 2, 3, 4, 5];
  const statusText = String(habit.status || "진행 중");
  return {
    habitId: String(habit.id || ""),
    name: String(habit.name || ""),
    freq,
    weekdays,
    n,
    targetQty: num(s.TargetQty),
    targetUnit: String(s.TargetUnit || ""),
    targetMinutes: num(s.TargetMinutes),
    condition: String(s.Condition || "").trim(),
    autoRule: String(s.AutoRule || "none"),
    startDate: dateKey(s.StartDate),
    endDate: dateKey(s.EndDate),
    restWeekdays: parseWeekdayList(s.RestWeekdays),
    restDates: splitCsv(s.RestDates).map(dateKey).filter(isDateStr),
    color: String(s.Color || ""),
    icon: String(s.Icon || ""),
    heatmapStyle: HEATMAP_STYLES.includes(String(s.HeatmapStyle)) ? String(s.HeatmapStyle) : "square",
    archived: /보관|archiv/i.test(statusText),
    statusText,
    hasSettings: Boolean(setting),
  };
}

export function isHabitActiveStatus(status) {
  const st = String(status || "").trim();
  return !st || st === "진행 중";
}

/* ------------------------------------------------------------------ */
/* Check-in memo encoding: "[qty:30][min:25] 자유 메모"                */
/* ------------------------------------------------------------------ */

export function encodeCheckinMemo({ qty = null, minutes = null, note = "" } = {}) {
  let out = "";
  if (qty !== null && qty !== undefined && qty !== "" && Number.isFinite(Number(qty))) out += `[qty:${Number(qty)}]`;
  if (minutes !== null && minutes !== undefined && minutes !== "" && Number.isFinite(Number(minutes))) out += `[min:${Number(minutes)}]`;
  const n = String(note || "").replace(/[\r\n]+/g, " ").trim();
  return n ? `${out}${out ? " " : ""}${n}` : out;
}

export function buildCheckinMemoSafe(opts = {}) {
  return encodeCheckinMemo(opts);
}

export function parseCheckinMemo(memo) {
  let text = String(memo || "");
  let qty = null;
  let minutes = null;
  text = text.replace(/\[qty:(-?\d+(?:\.\d+)?)\]/g, (_, v) => {
    qty = (qty || 0) + Number(v);
    return "";
  });
  text = text.replace(/\[min:(-?\d+(?:\.\d+)?)\]/g, (_, v) => {
    minutes = (minutes || 0) + Number(v);
    return "";
  });
  return { qty, minutes, note: text.trim() };
}

/* ------------------------------------------------------------------ */
/* Habit day / period evaluation                                       */
/* ------------------------------------------------------------------ */

export const HABIT_DAY_LABEL = Object.freeze({
  done: "완료",
  partial: "진행 중(목표 미달)",
  skipped: "건너뜀",
  rest: "휴식일",
  scheduled: "예정",
  unrecorded: "미기록",
  missed: "미달성",
  free: "자유일",
  off: "해당 없음",
  outside: "기간 외",
});

function entriesFor(entriesByDate, date) {
  return entriesByDate.get(date) || [];
}

/**
 * Groups check-in history rows by date for one habit.
 */
export function groupHabitEntries(history = [], habitName = "") {
  const map = new Map();
  for (const h of history) {
    if (String(h.habit || "") !== habitName) continue;
    const d = dateKey(h.date);
    if (!isDateStr(d)) continue;
    if (!map.has(d)) map.set(d, []);
    map.get(d).push(h);
  }
  return map;
}

function dayGoalMet(cfg, entries) {
  const done = entries.filter((e) => e.status === "달성");
  if (!done.length) return { met: false, partial: false };
  let qty = 0;
  let min = 0;
  let hasQty = false;
  let hasMin = false;
  for (const e of done) {
    const p = parseCheckinMemo(e.memo);
    if (p.qty !== null) {
      qty += p.qty;
      hasQty = true;
    }
    if (p.minutes !== null) {
      min += p.minutes;
      hasMin = true;
    }
  }
  let met = true;
  if (cfg.targetQty > 0) met = met && hasQty && qty >= cfg.targetQty;
  if (cfg.targetMinutes > 0) met = met && hasMin && min >= cfg.targetMinutes;
  return { met, partial: !met, qty, minutes: min };
}

/**
 * Evaluates a single day for a habit.
 * ctx: { entriesByDate: Map, autoDates: Set<string>, today: string }
 */
export function evaluateHabitDay(cfg, date, ctx) {
  const { entriesByDate, autoDates, today } = ctx;
  if ((cfg.startDate && date < cfg.startDate) || (cfg.endDate && date > cfg.endDate)) return "outside";
  const entries = entriesFor(entriesByDate, date);
  const goal = dayGoalMet(cfg, entries);
  if (goal.met) return "done";
  if (autoDates && autoDates.has(date)) return "done";
  if (cfg.restWeekdays.includes(weekdayOf(date)) || cfg.restDates.includes(date)) return "rest";
  if (goal.partial) return date < today ? "missed" : "partial";
  if (entries.some((e) => e.status === "미달성")) return "missed";
  if (entries.some((e) => e.status === "건너뜀")) return "skipped";

  if (cfg.condition) return date === today ? "scheduled" : date > today ? "scheduled" : "free";
  if (cfg.freq === "weekly_n" || cfg.freq === "monthly_n") return date >= today ? "scheduled" : "free";
  if (cfg.freq === "weekdays" && !cfg.weekdays.includes(weekdayOf(date))) return "off";
  return date >= today ? "scheduled" : "unrecorded";
}

function buildCtx(entriesByDate, autoDates, today) {
  return { entriesByDate, autoDates: autoDates || new Set(), today };
}

function countDone(cfg, dates, ctx) {
  let c = 0;
  for (const d of dates) if (evaluateHabitDay(cfg, d, ctx) === "done") c += 1;
  return c;
}

/** Number of required completions in a range, given cfg (range must be inside one week or one month). */
function requiredInRange(cfg, dates, kind) {
  const eligible = dates.filter((d) => {
    if ((cfg.startDate && d < cfg.startDate) || (cfg.endDate && d > cfg.endDate)) return false;
    if (cfg.restWeekdays.includes(weekdayOf(d)) || cfg.restDates.includes(d)) return false;
    return true;
  });
  if (cfg.condition) return null;
  if (cfg.freq === "daily") return eligible.length;
  if (cfg.freq === "weekdays") return eligible.filter((d) => cfg.weekdays.includes(weekdayOf(d))).length;
  if (cfg.freq === "weekly_n") {
    if (kind === "week") return eligible.length ? Math.min(cfg.n, eligible.length) : 0;
    return Math.round((cfg.n * eligible.length) / 7);
  }
  if (cfg.freq === "monthly_n") return kind === "month" ? (eligible.length ? cfg.n : 0) : null;
  return null;
}

function ratio(done, required) {
  if (required === null || required === undefined) return null;
  if (required <= 0) return null;
  return Math.min(1, done / required);
}

/**
 * Streak calculation.
 * - daily / weekdays / conditional : consecutive completed scheduled days (rest, skipped, unscheduled, free days are neutral).
 * - weekly_n : consecutive weeks (Mon-Sun) with completions >= N (week based, per spec).
 * - monthly_n: consecutive months with completions >= N.
 */
export function computeStreaks(cfg, entriesByDate, autoDates, today) {
  const ctx = buildCtx(entriesByDate, autoDates, today);
  const anyDates = [...entriesByDate.keys(), ...(autoDates ? [...autoDates] : [])].filter(isDateStr).sort();
  const first = cfg.startDate || anyDates[0] || today;
  const unit = cfg.condition ? "일" : cfg.freq === "weekly_n" ? "주" : cfg.freq === "monthly_n" ? "개월" : "일";

  if (!cfg.condition && (cfg.freq === "weekly_n" || cfg.freq === "monthly_n")) {
    const periods = [];
    if (cfg.freq === "weekly_n") {
      for (let w = weekStartOf(first); w <= weekStartOf(today); w = addDays(w, 7)) {
        const dates = datesInRange(w, addDays(w, 6));
        periods.push({ key: w, count: countDone(cfg, dates, ctx), ended: addDays(w, 6) < today });
      }
    } else {
      for (let m = monthKeyOf(first); m <= monthKeyOf(today); m = addMonths(m, 1)) {
        const dates = datesInRange(`${m}-01`, `${m}-${String(daysInMonth(m)).padStart(2, "0")}`);
        periods.push({ key: m, count: countDone(cfg, dates, ctx), ended: `${m}-${String(daysInMonth(m)).padStart(2, "0")}` < today });
      }
    }
    let longest = 0;
    let run = 0;
    let current = 0;
    for (let i = 0; i < periods.length; i += 1) {
      const p = periods[i];
      const achieved = p.count >= cfg.n;
      if (achieved) run += 1;
      else if (p.ended) run = 0;
      // ongoing & not yet achieved: neutral (does not break nor extend)
      longest = Math.max(longest, run);
      if (i === periods.length - 1) current = run;
    }
    return { current, longest, unit };
  }

  let longest = 0;
  let run = 0;
  const dates = datesInRange(first, today);
  for (const d of dates) {
    const st = evaluateHabitDay(cfg, d, ctx);
    if (st === "done") run += 1;
    else if (st === "unrecorded" || st === "missed" || (st === "partial" && d !== today)) run = 0;
    longest = Math.max(longest, run);
  }
  // current: count backwards, today neutral when still open
  let current = 0;
  for (let i = dates.length - 1; i >= 0; i -= 1) {
    const st = evaluateHabitDay(cfg, dates[i], ctx);
    if (st === "done") current += 1;
    else if (st === "unrecorded" || st === "missed" || (st === "partial" && dates[i] !== today)) break;
  }
  return { current, longest, unit };
}

/**
 * Detects auto-completed dates from real workout data.
 * - health.workout_auto_check rows (habitName + 달성) always count for that habit
 * - cfg.autoRule === "workout": any health.workouts record on the date completes the habit
 */
export function computeAutoDates(state, cfg) {
  const out = new Set();
  const uni = (state && state.unifiedCache) || {};
  const autoRows = Array.isArray(uni["health.workout_auto_check"]) ? uni["health.workout_auto_check"] : [];
  for (const r of autoRows) {
    const d = r.data || {};
    if (String(d.habitName || "") === cfg.name && String(d.status || "") === "달성") {
      const dk = dateKey(d.date);
      if (isDateStr(dk)) out.add(dk);
    }
  }
  if (cfg.autoRule === "workout") {
    const workouts = Array.isArray(uni["health.workouts"]) ? uni["health.workouts"] : [];
    for (const r of workouts) {
      const dk = dateKey(r.data && r.data.date);
      if (isDateStr(dk)) out.add(dk);
    }
  }
  return out;
}

export function habitSettingRecords(state) {
  const list = state && state.unifiedCache ? state.unifiedCache["productivity.habit_settings"] : undefined;
  return Array.isArray(list) ? list : null;
}

function findSetting(settings, habit) {
  if (!Array.isArray(settings)) return null;
  const hit = settings.find((r) => {
    const d = r.data || {};
    return (d.HabitID && String(d.HabitID) === String(habit.id)) || (d.HabitName && String(d.HabitName) === String(habit.name));
  });
  return hit || null;
}

/**
 * Full habit card model.
 */
export function computeHabitCard(habit, setting, history, state, today) {
  const cfg = resolveHabitConfig(habit, setting ? setting.data || setting : null);
  const entriesByDate = groupHabitEntries(history, cfg.name);
  const autoDates = computeAutoDates(state, cfg);
  const ctx = buildCtx(entriesByDate, autoDates, today);

  const todayState = evaluateHabitDay(cfg, today, ctx);
  const todayEntries = entriesFor(entriesByDate, today);
  const goalToday = dayGoalMet(cfg, todayEntries);
  const weekDates = datesInRange(weekStartOf(today), addDays(weekStartOf(today), 6));
  const mk = monthKeyOf(today);
  const monthDates = datesInRange(`${mk}-01`, `${mk}-${String(daysInMonth(mk)).padStart(2, "0")}`);
  const year = today.slice(0, 4);
  const yearDates = datesInRange(`${year}-01-01`, today);

  const weekDone = countDone(cfg, weekDates, ctx);
  const monthDone = countDone(cfg, monthDates, ctx);
  const weekReq = requiredInRange(cfg, weekDates, "week");
  const monthReq = requiredInRange(cfg, monthDates, "month");
  const yearTotal = countDone(cfg, yearDates, ctx);
  const streak = computeStreaks(cfg, entriesByDate, autoDates, today);

  // Period achievement for n-type habits (drives today relevance)
  let periodAchieved = false;
  if (cfg.freq === "weekly_n" && !cfg.condition) periodAchieved = weekDone >= cfg.n;
  if (cfg.freq === "monthly_n" && !cfg.condition) periodAchieved = monthDone >= cfg.n;

  let effectiveToday = todayState;
  if (todayState === "scheduled" && periodAchieved) effectiveToday = "free";

  return {
    id: cfg.habitId || habit.id,
    recordId: habit.recordId || "",
    name: cfg.name,
    cfg,
    today: {
      state: effectiveToday,
      label: HABIT_DAY_LABEL[effectiveToday] || effectiveToday,
      entryCount: todayEntries.length,
      autoCompleted: todayState === "done" && !goalToday.met && autoDates.has(today),
      qty: goalToday.qty || 0,
      minutes: goalToday.minutes || 0,
      memo: todayEntries.map((e) => parseCheckinMemo(e.memo).note).filter(Boolean).join(" / "),
    },
    week: { done: weekDone, required: weekReq, ratio: ratio(weekDone, weekReq) },
    month: { done: monthDone, required: monthReq, ratio: ratio(monthDone, monthReq) },
    yearTotal,
    streak,
    periodAchieved,
    heatmap: monthDates.map((d) => ({ date: d, state: evaluateHabitDay(cfg, d, ctx), day: Number(d.slice(8)) })),
  };
}

/**
 * All habit cards (active or archived) for a date, with archived flag.
 */
export function computeHabitCards(state, today, { includeArchived = false } = {}) {
  const habits = (state.habitState && state.habitState.habits) || [];
  const history = (state.habitState && state.habitState.history) || [];
  const settings = habitSettingRecords(state);
  const cards = [];
  for (const h of habits) {
    const setting = findSetting(settings, h);
    const card = computeHabitCard(h, setting, history, state, today);
    if (card.cfg.archived && !includeArchived) continue;
    cards.push(card);
  }
  return cards;
}

const RELEVANT_TODAY = new Set(["done", "partial", "scheduled", "skipped", "missed", "unrecorded"]);

/**
 * Today-dashboard habit numbers — the SINGLE source for Today KPI, Right Panel, Vault header.
 * total  = habits expected/tracked for the date (rest days, 해당 없음, free days and achieved n-habits excluded
 *          unless already completed that day)
 * done   = habits completed that day (manual check-in or auto-complete)
 */
export function computeHabitDaySummary(state, date) {
  const today = date;
  const cards = computeHabitCards(state, today);
  let total = 0;
  let done = 0;
  const rows = [];
  for (const c of cards) {
    const st = c.today.state;
    const relevant = RELEVANT_TODAY.has(st);
    if (relevant) total += 1;
    if (st === "done") done += 1;
    rows.push({ id: c.id, name: c.name, state: st, relevant });
  }
  return { total, done, rows };
}

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

const META_KEYS = ["role", "project", "priority", "loc", "start", "est", "act", "rec", "parent", "ref", "hist", "dlg"];

function encVal(v) {
  return String(v).replace(/[|%]/g, (c) => (c === "|" ? "%7C" : "%25"));
}
function decVal(v) {
  return String(v).replace(/%7C/g, "|").replace(/%25/g, "%");
}

/**
 * Parses Activities.Environment into structured task meta while preserving unknown tokens.
 */
export function parseTaskMeta(rawEnv = "", fallbackRole = "") {
  const str = String(rawEnv || "").trim();
  const meta = {
    role: fallbackRole || "",
    project: "",
    priority: "보통",
    loc: "",
    start: "",
    est: null,
    act: 0,
    rec: "",
    parent: "",
    refs: [],
    hist: [],
    dlg: "",
    extra: [],
  };
  if (!str) return meta;
  if (!str.includes(":")) {
    meta.loc = str;
    return meta;
  }
  for (const part of str.split("|")) {
    const idx = part.indexOf(":");
    if (idx <= 0) {
      if (part.trim()) meta.extra.push(part.trim());
      continue;
    }
    const k = part.slice(0, idx).trim();
    const v = decVal(part.slice(idx + 1).trim());
    if (!META_KEYS.includes(k)) {
      meta.extra.push(part.trim());
      continue;
    }
    if (!v) continue;
    if (k === "role") meta.role = v;
    else if (k === "project") meta.project = v === "미지정" ? "" : v;
    else if (k === "priority") meta.priority = v;
    else if (k === "loc") meta.loc = v;
    else if (k === "start") meta.start = dateKey(v);
    else if (k === "est") meta.est = num(v);
    else if (k === "act") meta.act = num(v);
    else if (k === "rec") meta.rec = v;
    else if (k === "parent") meta.parent = v;
    else if (k === "ref") meta.refs = v.split("\u001f").filter(Boolean);
    else if (k === "hist") meta.hist = v.split(">").filter(Boolean);
    else if (k === "dlg") meta.dlg = v;
  }
  return meta;
}

export function encodeTaskMeta(meta = {}) {
  const t = [];
  const push = (k, v) => {
    if (v === "" || v === null || v === undefined) return;
    t.push(`${k}:${encVal(v)}`);
  };
  push("role", meta.role);
  push("project", meta.project);
  push("priority", meta.priority);
  push("loc", meta.loc);
  push("start", meta.start);
  if (meta.est !== null && meta.est !== undefined && Number(meta.est) > 0) push("est", Number(meta.est));
  if (Number(meta.act) > 0) push("act", Number(meta.act));
  push("rec", meta.rec);
  push("parent", meta.parent);
  if (meta.refs && meta.refs.length) push("ref", meta.refs.join("\u001f"));
  if (meta.hist && meta.hist.length) push("hist", meta.hist.join(">"));
  push("dlg", meta.dlg);
  for (const x of meta.extra || []) t.push(x);
  return t.join("|");
}

export function normalizeTaskStatus(raw) {
  const st = String(raw || "").trim().toLowerCase();
  if (!st || st === "completed" || st === "done" || st === "완료") return "completed";
  if (st === "todo" || st === "planned" || st === "scheduled") return "todo";
  if (st === "in_progress" || st === "진행 중") return "in_progress";
  if (st === "deferred") return "deferred";
  if (st === "delegated") return "delegated";
  if (st === "inbox") return "inbox";
  if (st === "archived" || st === "보관") return "archived";
  if (st === "cancelled" || st === "canceled" || st === "취소") return "cancelled";
  return "todo";
}

export function isMoodOnly(act) {
  if (!act) return false;
  return String(act.Source || "") === "QuickMood" || String(act.Action || "").startsWith("지금 기분:");
}

export function isFocusSessionRow(act) {
  return Boolean(act) && String(act.Source || "") === "Pomodoro";
}

const INCOMPLETE = new Set(["todo", "in_progress", "deferred", "delegated", "inbox"]);

export function isIncompleteStatus(status) {
  return INCOMPLETE.has(status);
}

/**
 * Normalizes all Activities rows into Task Manager tasks.
 * Mood check-ins and Pomodoro session rows are excluded (sessions feed focus time, not task counts).
 */
export function normalizeTasks(state) {
  const acts = (state.cache && state.cache.Activities) || [];
  const unified = (state.unifiedCache && state.unifiedCache.activities) || [];
  const recById = new Map();
  for (const r of unified) {
    if (r.data && r.data.ActID) recById.set(String(r.data.ActID), r);
  }
  const sessions = acts.filter(isFocusSessionRow);
  const sessionMin = new Map();
  for (const s of sessions) {
    const meta = parseSessionRef(s.Environment);
    if (meta.taskId) sessionMin.set(meta.taskId, (sessionMin.get(meta.taskId) || 0) + num(s.DurationMin));
  }
  const tasks = [];
  for (const a of acts) {
    if (isMoodOnly(a) || isFocusSessionRow(a)) continue;
    const meta = parseTaskMeta(a.Environment, a.Theme || "");
    const status = normalizeTaskStatus(a.Status);
    const actId = String(a.ActID || "");
    const rec = recById.get(actId) || null;
    const estimate = meta.est !== null ? meta.est : num(a.DurationMin) || 0;
    const sessMin = sessionMin.get(actId) || 0;
    tasks.push({
      id: actId || `${dateKey(a.Date)}-${a.Time || ""}-${a.Action || ""}`,
      actId,
      recordId: rec ? rec.recordId : "",
      version: rec ? rec.version : null,
      title: String(a.Action || "제목 없음"),
      date: dateKey(a.Date),
      start: meta.start,
      time: String(a.Time || ""),
      status,
      priority: PRIORITIES.includes(meta.priority) ? meta.priority : "보통",
      area: meta.role || String(a.Theme || "") || "",
      project: meta.project,
      goalId: String(a.GoalID || ""),
      estMin: estimate,
      actualMin: sessMin + meta.act,
      manualActualMin: meta.act,
      recurrence: meta.rec,
      parent: meta.parent,
      refs: meta.refs,
      dueHistory: meta.hist,
      delegate: meta.dlg,
      meta,
      source: String(a.Source || ""),
      raw: a,
    });
  }
  return tasks;
}

export function parseSessionRef(rawEnv) {
  const out = { taskId: "", project: "" };
  for (const part of String(rawEnv || "").split("|")) {
    const idx = part.indexOf(":");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = decVal(part.slice(idx + 1).trim());
    if (k === "task") out.taskId = v;
    else if (k === "project") out.project = v;
  }
  return out;
}

export function encodeSessionEnv({ taskId = "", project = "", kind = "focus" } = {}) {
  const t = [];
  if (project) t.push(`project:${encVal(project)}`);
  if (taskId) t.push(`task:${encVal(taskId)}`);
  t.push(`kind:${kind}`);
  return t.join("|");
}

export const TASK_TABS = Object.freeze([
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "This Week" },
  { id: "yesterday", label: "Yesterday" },
  { id: "overdue", label: "Overdue" },
  { id: "in_progress", label: "In Progress" },
  { id: "inbox", label: "Inbox" },
  { id: "unrelated", label: "Unrelated" },
  { id: "completed", label: "Completed" },
  { id: "archive", label: "Archive" },
]);

function isHidden(t) {
  return t.status === "archived" || t.status === "cancelled";
}

export function isTaskOverdue(t, today) {
  return Boolean(t.date) && t.date < today && ["todo", "in_progress", "deferred"].includes(t.status);
}

export function taskInTab(t, tab, today) {
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);
  const ws = weekStartOf(today);
  const we = addDays(ws, 6);
  switch (tab) {
    case "today":
      return !isHidden(t) && t.date === today;
    case "tomorrow":
      return !isHidden(t) && t.date === tomorrow;
    case "week":
      return !isHidden(t) && t.date >= ws && t.date <= we;
    case "yesterday":
      return !isHidden(t) && t.date === yesterday;
    case "overdue":
      return isTaskOverdue(t, today);
    case "in_progress":
      return t.status === "in_progress";
    case "inbox":
      return t.status === "inbox" || (isIncompleteStatus(t.status) && !t.date);
    case "unrelated":
      return isIncompleteStatus(t.status) && !t.project && !t.goalId;
    case "completed":
      return t.status === "completed";
    case "archive":
      return isHidden(t);
    default:
      return false;
  }
}

export function computeTaskTabCounts(tasks, today) {
  const out = {};
  for (const tab of TASK_TABS) out[tab.id] = tasks.filter((t) => taskInTab(t, tab.id, today)).length;
  return out;
}

/** Today KPI numbers for tasks — identical rule as Today Dashboard. */
export function computeTaskDaySummary(state, date) {
  const tasks = normalizeTasks(state).filter((t) => t.date === date && !isHidden(t));
  const completed = tasks.filter((t) => t.status === "completed").length;
  return { total: tasks.length, completed, incomplete: tasks.length - completed };
}

/** Focus minutes for a date = completed Pomodoro sessions + completed non-session activities with DurationMin. */
export function computeFocusMinutes(state, date) {
  const acts = (state.cache && state.cache.Activities) || [];
  let sum = 0;
  for (const a of acts) {
    if (isMoodOnly(a)) continue;
    if (dateKey(a.Date) !== date) continue;
    if (normalizeTaskStatus(a.Status) !== "completed") continue;
    sum += num(a.DurationMin);
  }
  return sum;
}

export function nextRecurrenceDate(date, rec) {
  const d = dateKey(date);
  if (!isDateStr(d)) return "";
  switch (rec) {
    case "daily":
      return addDays(d, 1);
    case "weekdays": {
      let n = addDays(d, 1);
      while ([0, 6].includes(weekdayOf(n))) n = addDays(n, 1);
      return n;
    }
    case "weekly":
      return addDays(d, 7);
    case "monthly": {
      const mk = addMonths(monthKeyOf(d), 1);
      const day = Math.min(Number(d.slice(8)), daysInMonth(mk));
      return `${mk}-${String(day).padStart(2, "0")}`;
    }
    default:
      return "";
  }
}

export const RECURRENCE_OPTIONS = Object.freeze([
  { id: "", label: "반복 없음" },
  { id: "daily", label: "매일" },
  { id: "weekdays", label: "평일" },
  { id: "weekly", label: "매주" },
  { id: "monthly", label: "매월" },
]);

/**
 * Builds an update patch (Date / Status / Environment) that NEVER overwrites due date history:
 * when the due date changes, the previous date is appended to Environment `hist:`.
 */
export function buildTaskPatch(task, changes = {}) {
  const meta = { ...task.meta, refs: [...(task.meta.refs || [])], hist: [...(task.meta.hist || [])], extra: [...(task.meta.extra || [])] };
  const patch = {};
  if (changes.date !== undefined && dateKey(changes.date) !== task.date) {
    if (task.date && !meta.hist.includes(task.date)) meta.hist.push(task.date);
    patch.Date = dateKey(changes.date);
  }
  if (changes.status !== undefined) patch.Status = changes.status;
  if (changes.title !== undefined) patch.Action = String(changes.title);
  if (changes.goalId !== undefined) patch.GoalID = String(changes.goalId);
  for (const k of ["role", "project", "priority", "start", "rec", "dlg"]) {
    if (changes[k] !== undefined) meta[k] = changes[k];
  }
  if (changes.est !== undefined) meta.est = num(changes.est) || null;
  if (changes.act !== undefined) meta.act = num(changes.act);
  if (changes.refs !== undefined) meta.refs = changes.refs;
  if (changes.parent !== undefined) meta.parent = changes.parent;
  patch.Environment = encodeTaskMeta(meta);
  if (changes.role !== undefined) patch.Theme = String(changes.role);
  return patch;
}

/** Eisenhower matrix classification: urgent = overdue or due within 2 days; important = 높음 priority or goal/project linked high. */
export function classifyMatrix(task, today) {
  const urgent = Boolean(task.date) && diffDays(task.date, today) <= 2;
  const important = task.priority === "높음";
  if (urgent && important) return "do";
  if (!urgent && important) return "plan";
  if (urgent && !important) return "delegate";
  return "later";
}

export const MATRIX_QUADRANTS = Object.freeze([
  { id: "do", label: "① 지금 하기 (긴급·중요)" },
  { id: "plan", label: "② 계획하기 (중요)" },
  { id: "delegate", label: "③ 위임·빠르게 (긴급)" },
  { id: "later", label: "④ 나중에·줄이기" },
]);

export const KANBAN_COLUMNS = Object.freeze([
  { id: "inbox", label: "Inbox" },
  { id: "todo", label: "할 일" },
  { id: "in_progress", label: "진행 중" },
  { id: "deferred", label: "보류·연기" },
  { id: "delegated", label: "위임" },
  { id: "completed", label: "완료" },
]);

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export function isProjectDone(p) {
  const st = String((p && p.Status) || "").toLowerCase();
  return st === "done" || st === "completed" || st === "완료";
}

/** Same predicate as the Today dashboard's "진행 중인 프로젝트" card. */
export function isProjectActive(p) {
  const st = String((p && p.Status) || "").toLowerCase();
  return st !== "done" && st !== "completed" && st !== "완료" && st !== "보관" && st !== "archived";
}

export function computeProjectStats(state, today) {
  const projects = (state.cache && state.cache.Projects) || [];
  const goals = (state.cache && state.cache.Goals) || [];
  const tasks = normalizeTasks(state).filter((t) => t.status !== "archived" && t.status !== "cancelled");
  const unifiedProjects = (state.unifiedCache && state.unifiedCache.projects) || [];
  const goalById = new Map(goals.map((g) => [String(g.GoalID), g]));
  const out = [];
  for (const p of projects) {
    const title = String(p.Title || p.Name || p.ProjID || "").trim();
    const titleKey = title.toLowerCase();
    const linked = tasks.filter((t) => {
      if (t.project) return t.project.trim().toLowerCase() === titleKey;
      return Boolean(p.GoalID) && Boolean(t.goalId) && String(t.goalId) === String(p.GoalID);
    });
    const total = linked.length;
    const completed = linked.filter((t) => t.status === "completed").length;
    const incomplete = total - completed;
    const done = isProjectDone(p);
    const due = dateKey(p.DueDate);
    let daysLeft = null;
    let overdueDays = 0;
    if (isDateStr(due) && !done) {
      const d = diffDays(due, today);
      if (d >= 0) daysLeft = d;
      else overdueDays = -d;
    }
    const materials = [];
    if (p.OutputURL) materials.push(String(p.OutputURL));
    for (const t of linked) for (const r of t.refs) if (!materials.includes(r)) materials.push(r);
    const goal = p.GoalID ? goalById.get(String(p.GoalID)) : null;
    const rec = unifiedProjects.find((r) => r.data && String(r.data.ProjID) === String(p.ProjID));
    out.push({
      projId: String(p.ProjID || ""),
      recordId: rec ? rec.recordId : "",
      title,
      area: String(p.Area || ""),
      status: String(p.Status || "Active"),
      done,
      active: isProjectActive(p),
      total,
      completed,
      incomplete,
      progress: total > 0 ? completed / total : null,
      progressLabel: total > 0 ? `${Math.round((completed / total) * 100)}%` : "업무 없음",
      dueDate: due,
      daysLeft,
      overdueDays,
      goalId: String(p.GoalID || ""),
      goalTitle: goal ? String(goal.InitialGoal_2027 || goal.GoalID) : "",
      materials,
      actualMin: linked.reduce((s, t) => s + t.actualMin, 0),
      taskIds: linked.map((t) => t.id),
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Pomodoro / Time Tracker (timestamp based)                           */
/* ------------------------------------------------------------------ */

export const TIMER_PRESETS = Object.freeze([
  { id: "focus25", kind: "focus", minutes: 25, label: "집중 25분" },
  { id: "focus50", kind: "focus", minutes: 50, label: "집중 50분" },
  { id: "focus90", kind: "focus", minutes: 90, label: "집중 90분" },
  { id: "short", kind: "short", minutes: 5, label: "짧은 휴식 5분" },
  { id: "long", kind: "long", minutes: 15, label: "긴 휴식 15분" },
]);

export function createIdleTimer() {
  return {
    v: 1,
    status: "idle",
    kind: "focus",
    targetMs: 25 * 60000,
    segmentStartMs: 0,
    accumMs: 0,
    startedAtIso: "",
    taskId: "",
    taskTitle: "",
    project: "",
    sessionKey: "",
  };
}

export function startTimer(prev, { kind = "focus", minutes = 25, taskId = "", taskTitle = "", project = "", sessionKey = "" } = {}, nowMs = Date.now()) {
  const mins = Math.max(1, Math.min(600, Math.round(Number(minutes) || 25)));
  return {
    ...createIdleTimer(),
    status: "running",
    kind,
    targetMs: mins * 60000,
    segmentStartMs: nowMs,
    accumMs: 0,
    startedAtIso: new Date(nowMs).toISOString(),
    taskId,
    taskTitle,
    project,
    sessionKey: sessionKey || `FOCUS-${nowMs.toString(36)}`,
    pending: prev && prev.pending ? prev.pending : undefined,
  };
}

export function elapsedMs(t, nowMs = Date.now()) {
  if (!t || t.status === "idle") return 0;
  const running = t.status === "running" ? Math.max(0, nowMs - t.segmentStartMs) : 0;
  return Math.max(0, t.accumMs + running);
}

export function remainingMs(t, nowMs = Date.now()) {
  return Math.max(0, t.targetMs - elapsedMs(t, nowMs));
}

export function isTimerDue(t, nowMs = Date.now()) {
  return Boolean(t) && t.status !== "idle" && elapsedMs(t, nowMs) >= t.targetMs;
}

export function pauseTimer(t, nowMs = Date.now()) {
  if (!t || t.status !== "running") return t;
  return { ...t, status: "paused", accumMs: elapsedMs(t, nowMs), segmentStartMs: 0 };
}

export function resumeTimer(t, nowMs = Date.now()) {
  if (!t || t.status !== "paused") return t;
  return { ...t, status: "running", segmentStartMs: nowMs };
}

/**
 * Finalizes a timer into a session result. Elapsed is capped at the target
 * (a timer that ran out while the screen was off only records its target duration).
 */
export function finalizeTimer(t, nowMs = Date.now()) {
  const actualMs = Math.min(elapsedMs(t, nowMs), t.targetMs);
  const minutes = Math.round((actualMs / 60000) * 10) / 10;
  return {
    kind: t.kind,
    actualMs,
    minutes,
    recordable: t.kind === "focus" && actualMs >= 30000,
    completedByTime: actualMs >= t.targetMs,
    startedAtIso: t.startedAtIso,
    taskId: t.taskId,
    taskTitle: t.taskTitle,
    project: t.project,
    sessionKey: t.sessionKey,
  };
}

export function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Daily Review                                                        */
/* ------------------------------------------------------------------ */

export const REVIEW_DECISIONS = Object.freeze([
  { id: "keep", label: "유지" },
  { id: "tomorrow", label: "내일로 이동" },
  { id: "reschedule", label: "날짜 변경" },
  { id: "delegate", label: "위임 표시" },
  { id: "archive", label: "보관" },
  { id: "cancel", label: "취소" },
]);

/** Incomplete tasks whose due date is on/before the review date (never auto-processed). */
export function buildReviewQueue(state, reviewDate) {
  return normalizeTasks(state)
    .filter((t) => ["todo", "in_progress", "deferred"].includes(t.status) && t.date && t.date <= reviewDate)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Converts one explicit user decision into an update patch.
 * Returns null for "keep" (no write required) — nothing is ever deleted and due-date history is preserved.
 */
export function buildReviewPatch(task, decision, { reviewDate, newDate = "", delegate = "" } = {}) {
  switch (decision) {
    case "keep":
      return null;
    case "tomorrow":
      return buildTaskPatch(task, { date: addDays(reviewDate, 1), status: "deferred" });
    case "reschedule":
      if (!isDateStr(dateKey(newDate))) return { error: "새 날짜를 YYYY-MM-DD 형식으로 입력해 주세요." };
      return buildTaskPatch(task, { date: dateKey(newDate), status: "deferred" });
    case "delegate":
      return buildTaskPatch(task, { status: "delegated", dlg: String(delegate || "").trim() || "미지정" });
    case "archive":
      return buildTaskPatch(task, { status: "archived" });
    case "cancel":
      return buildTaskPatch(task, { status: "cancelled" });
    default:
      return { error: "알 수 없는 처리 방식입니다." };
  }
}

/* ------------------------------------------------------------------ */
/* Vault header summary (shared by Today / Right panel / Vault screen) */
/* ------------------------------------------------------------------ */

export function computeVaultSummary(state, date) {
  const habits = computeHabitDaySummary(state, date);
  const tasks = computeTaskDaySummary(state, date);
  const all = normalizeTasks(state);
  const overdue = all.filter((t) => isTaskOverdue(t, date)).length;
  const projects = computeProjectStats(state, date);
  return {
    habits,
    tasks,
    focusMinutes: computeFocusMinutes(state, date),
    overdue,
    activeProjects: projects.filter((p) => p.active).length,
  };
}
