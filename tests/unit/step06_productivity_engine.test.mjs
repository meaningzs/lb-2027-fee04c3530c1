import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  buildCheckinMemoSafe,
  buildCycleText,
  buildReviewPatch,
  buildReviewQueue,
  buildTaskPatch,
  classifyMatrix,
  computeFocusMinutes,
  computeHabitCards,
  computeHabitDaySummary,
  computeProjectStats,
  computeTaskDaySummary,
  computeTaskTabCounts,
  computeVaultSummary,
  createIdleTimer,
  elapsedMs,
  encodeCheckinMemo,
  encodeTaskMeta,
  finalizeTimer,
  isTimerDue,
  nextRecurrenceDate,
  normalizeTasks,
  parseCheckinMemo,
  parseCycle,
  parseTaskMeta,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
  taskInTab,
  weekStartOf,
} from "../../js/productivity-engine.js";
import { computeTodayMetrics } from "../../js/today-engine.js";
import { buildSearchIndex } from "../../components/search-overlay.js";
import { createIsolatedMockEcosystem } from "../helpers/mock_apps_script_runtime.mjs";

// 2027-01-06 is a Wednesday. Week = Mon 01-04 … Sun 01-10.
const TODAY = "2027-01-06";

function mkState({ habits = [], history = [], settings, acts = [], projects = [], goals = [], unified = {} } = {}) {
  const unifiedCache = { ...unified };
  if (settings) unifiedCache["productivity.habit_settings"] = settings.map((d, i) => ({ recordId: `S${i}`, data: d }));
  return {
    habitState: { habits, history, loaded: true },
    unifiedCache,
    cache: { Activities: acts, Projects: projects, Goals: goals },
  };
}
const ck = (date, habit, status = "달성", memo = "") => ({ date, habit, status, memo });

test("parseCycle understands daily / weekdays / weekly N / monthly N and builds source text", () => {
  assert.deepEqual(parseCycle("매일"), { freq: "daily", weekdays: [], n: 0 });
  assert.deepEqual(parseCycle("월,수,금"), { freq: "weekdays", weekdays: [1, 3, 5], n: 0 });
  assert.deepEqual(parseCycle("주 3회"), { freq: "weekly_n", weekdays: [], n: 3 });
  assert.deepEqual(parseCycle("월 8회"), { freq: "monthly_n", weekdays: [], n: 8 });
  assert.equal(buildCycleText({ freq: "weekly_n", n: 4 }), "주 4회");
  assert.equal(buildCycleText({ freq: "weekdays", weekdays: [5, 1] }), "월,금");
  assert.equal(weekStartOf(TODAY), "2027-01-04");
  assert.equal(weekStartOf("2027-01-10"), "2027-01-04");
});

test("daily habit: distinguishes done / rest / skipped / unrecorded / scheduled / missed / outside", () => {
  const habits = [{ id: "H1", name: "물 마시기", cycle: "매일", status: "진행 중" }];
  const history = [
    ck("2027-01-06", "물 마시기"),
    ck("2027-01-05", "물 마시기", "건강"), // unknown status treated as not-done
    ck("2027-01-04", "물 마시기", "건너뜀"),
    ck("2027-01-03", "물 마시기", "미달성"),
  ];
  const state = mkState({
    habits,
    history,
    settings: [{ HabitName: "물 마시기", StartDate: "2027-01-01", RestWeekdays: "일", FreqType: "daily" }],
  });
  const card = computeHabitCards(state, TODAY)[0];
  const byDate = Object.fromEntries(card.heatmap.map((c) => [c.date, c.state]));
  assert.equal(byDate["2027-01-06"], "done");
  assert.equal(byDate["2027-01-05"], "unrecorded");
  assert.equal(byDate["2027-01-04"], "skipped");
  assert.equal(byDate["2027-01-03"], "rest"); // Sunday rest day beats explicit missed? rest wins → 휴식일
  assert.equal(byDate["2027-01-07"], "scheduled");
  assert.equal(card.today.state, "done");
  assert.equal(card.today.entryCount, 1);
  const earlier = computeHabitCards(mkState({ habits, history, settings: [{ HabitName: "물 마시기", StartDate: "2027-01-05" }] }), TODAY)[0];
  assert.equal(earlier.heatmap.find((c) => c.date === "2027-01-01").state, "outside");
  assert.equal(earlier.heatmap.find((c) => c.date === "2027-01-03").state, "outside");
  const missedCard = computeHabitCards(mkState({ habits, history: [ck("2027-01-05", "물 마시기", "미달성")] }), TODAY)[0];
  assert.equal(missedCard.heatmap.find((c) => c.date === "2027-01-05").state, "missed");
  assert.equal(missedCard.today.state, "scheduled");
});

test("daily streak: skipped/rest are neutral, unrecorded breaks; longest is tracked", () => {
  const habits = [{ id: "H1", name: "독서", cycle: "매일", status: "진행 중" }];
  const history = [
    ck("2027-01-01", "독서"),
    ck("2027-01-02", "독서"),
    ck("2027-01-03", "독서"),
    // 01-04 unrecorded -> breaks
    ck("2027-01-05", "독서"),
    ck("2027-01-06", "독서"),
  ];
  let card = computeHabitCards(mkState({ habits, history, settings: [{ HabitName: "독서", StartDate: "2027-01-01" }] }), TODAY)[0];
  assert.equal(card.streak.longest, 3);
  assert.equal(card.streak.current, 2);
  // Skip on 01-04 is neutral: streak continues across it
  const history2 = [...history, ck("2027-01-04", "독서", "건너뜀")];
  card = computeHabitCards(mkState({ habits, history: history2, settings: [{ HabitName: "독서", StartDate: "2027-01-01" }] }), TODAY)[0];
  assert.equal(card.streak.current, 5);
  assert.equal(card.streak.longest, 5);
  // Today still open does not break the streak
  card = computeHabitCards(mkState({ habits, history: history2.filter((h) => h.date !== TODAY), settings: [{ HabitName: "독서", StartDate: "2027-01-01" }] }), TODAY)[0];
  assert.equal(card.today.state, "scheduled");
  assert.equal(card.streak.current, 4);
});

test("weekdays habit: off days are 해당 없음 and required counts follow the weekdays", () => {
  const habits = [{ id: "H2", name: "러닝", cycle: "월,수,금", status: "진행 중" }];
  const history = [ck("2027-01-04", "러닝"), ck("2027-01-06", "러닝")];
  const card = computeHabitCards(mkState({ habits, history }), TODAY)[0];
  assert.equal(card.heatmap.find((c) => c.date === "2027-01-05").state, "off");
  assert.equal(card.week.required, 3);
  assert.equal(card.week.done, 2);
  assert.equal(Math.round(card.week.ratio * 100), 67);
  assert.equal(card.today.state, "done");
  // January 2027: Mon 4 Wed 6 Fri 8 ... = 13 scheduled days
  assert.equal(card.month.required, 13);
  assert.equal(card.yearTotal, 2);
});

test("weekly N habit streak is week-based and ongoing week is neutral until achieved", () => {
  const habits = [{ id: "H3", name: "근력 운동", cycle: "주 3회", status: "진행 중" }];
  const history = [
    // week of 2026-12-21: 3 done
    ck("2026-12-21", "근력 운동"), ck("2026-12-23", "근력 운동"), ck("2026-12-25", "근력 운동"),
    // week of 2026-12-28: 4 done
    ck("2026-12-28", "근력 운동"), ck("2026-12-29", "근력 운동"), ck("2026-12-30", "근력 운동"), ck("2026-12-31", "근력 운동"),
    // current week (01-04..): 2 done so far → ongoing
    ck("2027-01-04", "근력 운동"), ck("2027-01-05", "근력 운동"),
  ];
  const settings = [{ HabitName: "근력 운동", StartDate: "2026-12-21" }];
  let card = computeHabitCards(mkState({ habits, history, settings }), TODAY)[0];
  assert.equal(card.streak.unit, "주");
  assert.equal(card.streak.current, 2, "ongoing unmet week must not break nor extend");
  assert.equal(card.week.required, 3);
  assert.equal(card.week.done, 2);
  assert.equal(card.today.state, "scheduled");
  // achieve this week
  card = computeHabitCards(mkState({ habits, history: [...history, ck("2027-01-06", "근력 운동")], settings }), TODAY)[0];
  assert.equal(card.streak.current, 3);
  assert.equal(card.today.state, "done");
  // a past week below N breaks the streak
  const broken = history.filter((h) => h.date !== "2026-12-25" && h.date !== "2026-12-23");
  card = computeHabitCards(mkState({ habits, history: broken, settings }), TODAY)[0];
  assert.equal(card.streak.longest, 1);
  // 3/3 achieved week: a non-done day becomes 자유일, not scheduled
  card = computeHabitCards(mkState({ habits, history: [...history, ck("2027-01-06", "근력 운동")], settings }), TODAY)[0];
  const futureCard = computeHabitCards(mkState({ habits, history: [...history, ck("2027-01-06", "근력 운동")], settings }), "2027-01-07")[0];
  assert.equal(futureCard.today.state, "free");
});

test("monthly N habit: month progress and month-based streak", () => {
  const habits = [{ id: "H4", name: "가족 통화", cycle: "월 2회", status: "진행 중" }];
  const history = [ck("2026-12-10", "가족 통화"), ck("2026-12-20", "가족 통화"), ck("2027-01-02", "가족 통화")];
  const card = computeHabitCards(mkState({ habits, history, settings: [{ HabitName: "가족 통화", StartDate: "2026-12-01" }] }), TODAY)[0];
  assert.equal(card.month.required, 2);
  assert.equal(card.month.done, 1);
  assert.equal(card.week.required, null);
  assert.equal(card.streak.unit, "개월");
  assert.equal(card.streak.current, 1);
});

test("target quantity / target time / conditional / auto-complete (workout)", () => {
  const habits = [
    { id: "H5", name: "물 2L", cycle: "매일", status: "진행 중" },
    { id: "H6", name: "스트레칭", cycle: "매일", status: "진행 중" },
    { id: "H7", name: "비 오는 날 실내 운동", cycle: "매일", status: "진행 중" },
    { id: "H8", name: "운동하기", cycle: "매일", status: "진행 중" },
  ];
  const history = [
    ck(TODAY, "물 2L", "달성", encodeCheckinMemo({ qty: 1, note: "오전" })),
    ck(TODAY, "스트레칭", "달성", encodeCheckinMemo({ minutes: 10 })),
    ck(TODAY, "스트레칭", "달성", encodeCheckinMemo({ minutes: 12 })),
  ];
  const settings = [
    { HabitName: "물 2L", TargetQty: 2, TargetUnit: "L", StartDate: "2027-01-01" },
    { HabitName: "스트레칭", TargetMinutes: 20, StartDate: "2027-01-01" },
    { HabitName: "비 오는 날 실내 운동", Condition: "비가 올 때", StartDate: "2027-01-01" },
    { HabitName: "운동하기", AutoRule: "workout", StartDate: "2027-01-01" },
  ];
  const unified = {
    "health.workouts": [{ recordId: "W1", data: { date: TODAY, exerciseName: "런지" } }],
    "health.workout_auto_check": [],
  };
  const cards = computeHabitCards(mkState({ habits, history, settings, unified }), TODAY);
  const by = Object.fromEntries(cards.map((c) => [c.name, c]));
  assert.equal(by["물 2L"].today.state, "partial");
  assert.equal(by["물 2L"].today.qty, 1);
  assert.equal(by["스트레칭"].today.state, "done", "10+12 minutes meets the 20 minute target");
  assert.equal(by["비 오는 날 실내 운동"].today.state, "scheduled");
  assert.equal(by["비 오는 날 실내 운동"].heatmap.find((c) => c.date === "2027-01-05").state, "free");
  assert.equal(by["운동하기"].today.state, "done");
  assert.equal(by["운동하기"].today.autoCompleted, true);
  assert.equal(by["운동하기"].today.entryCount, 0);
  const sum = computeHabitDaySummary(mkState({ habits, history, settings, unified }), TODAY);
  assert.equal(sum.total, 4);
  assert.equal(sum.done, 2);
  assert.deepEqual(parseCheckinMemo("[qty:2][min:5] 메모"), { qty: 2, minutes: 5, note: "메모" });
});

test("health.workout_auto_check rows auto-complete the matching habit", () => {
  const habits = [{ id: "H9", name: "운동 루틴", cycle: "매일", status: "진행 중" }];
  const unified = {
    "health.workout_auto_check": [{ recordId: "A1", data: { date: TODAY, habitName: "운동 루틴", status: "달성" } }],
  };
  const card = computeHabitCards(mkState({ habits, unified }), TODAY)[0];
  assert.equal(card.today.state, "done");
  assert.equal(card.today.autoCompleted, true);
});

test("archived habits are excluded from Today summary but restorable via status", () => {
  const habits = [
    { id: "A", name: "활성", cycle: "매일", status: "진행 중" },
    { id: "B", name: "보관됨", cycle: "매일", status: "보관" },
  ];
  const state = mkState({ habits });
  assert.equal(computeHabitCards(state, TODAY).length, 1);
  assert.equal(computeHabitCards(state, TODAY, { includeArchived: true }).length, 2);
  assert.equal(computeHabitDaySummary(state, TODAY).total, 1);
});

test("task Environment meta round-trips, keeps unknown tokens and escapes separators", () => {
  const env = encodeTaskMeta({
    role: "연구", project: "Life Board OS", priority: "높음", start: "2027-01-05", est: 90, act: 15,
    rec: "weekly", parent: "TASK-1", refs: ["https://ex.com/a?x=1|2", "논문 메모"], hist: ["2027-01-03"], dlg: "",
    extra: ["custom:keep"],
  });
  const meta = parseTaskMeta(env);
  assert.equal(meta.project, "Life Board OS");
  assert.equal(meta.est, 90);
  assert.equal(meta.act, 15);
  assert.deepEqual(meta.refs, ["https://ex.com/a?x=1|2", "논문 메모"]);
  assert.deepEqual(meta.hist, ["2027-01-03"]);
  assert.ok(meta.extra.includes("custom:keep"));
  assert.equal(parseTaskMeta("공원").loc, "공원");
  // Legacy encoded tokens from Quick Add remain readable
  assert.equal(parseTaskMeta("role:개인|project:OS|priority:낮음").priority, "낮음");
});

const ACTS = [
  { ActID: "T1", Date: TODAY, Action: "오늘 할 일", Status: "todo", Environment: "role:연구|project:Life Board OS|priority:높음|est:60", Source: "QuickTask", Category: "할 일", Theme: "연구" },
  { ActID: "T2", Date: TODAY, Action: "오늘 완료", Status: "completed", Environment: "role:개인|project:Life Board OS", Source: "TaskManager" },
  { ActID: "T3", Date: "2027-01-07", Action: "내일 할 일", Status: "todo", Environment: "role:개인" },
  { ActID: "T4", Date: "2027-01-05", Action: "어제 할 일", Status: "todo", Environment: "role:개인|priority:낮음" },
  { ActID: "T5", Date: "2027-01-01", Action: "지연 진행 중", Status: "in_progress", Environment: "role:직장|project:Life Board OS", GoalID: "G-02" },
  { ActID: "T6", Date: "", Action: "Inbox 메모", Status: "inbox", Environment: "" },
  { ActID: "T7", Date: TODAY, Action: "보관된", Status: "archived", Environment: "" },
  { ActID: "T8", Date: TODAY, Action: "지금 기분: 평온", Status: "completed", Source: "QuickMood" },
  { ActID: "F1", Date: TODAY, Action: "집중: 오늘 할 일", Status: "completed", DurationMin: 25, Source: "Pomodoro", Environment: "project:Life Board OS|task:T1|kind:focus" },
  { ActID: "T9", Date: "2027-01-08", Action: "금요일 연결없음", Status: "todo", Environment: "priority:높음" },
];

test("Task Manager tabs classify tasks and Today tab equals Today KPI rule", () => {
  const state = mkState({ acts: ACTS });
  const tasks = normalizeTasks(state);
  assert.equal(tasks.find((t) => t.id === "F1"), undefined, "Pomodoro rows are never tasks");
  assert.equal(tasks.find((t) => t.id === "T8"), undefined, "Mood rows are never tasks");
  const counts = computeTaskTabCounts(tasks, TODAY);
  assert.equal(counts.today, 2);
  assert.equal(counts.tomorrow, 1);
  assert.equal(counts.yesterday, 1);
  assert.equal(counts.overdue, 2); // T4 (todo) + T5 (in_progress)
  assert.equal(counts.in_progress, 1);
  assert.equal(counts.inbox, 1);
  assert.equal(counts.completed, 1);
  assert.equal(counts.archive, 1);
  assert.equal(counts.week, 5); // T1 T2 T3 T4 T9 (01-04..01-10); archived excluded
  // Unrelated = incomplete without project and goal
  const unrelated = tasks.filter((t) => taskInTab(t, "unrelated", TODAY)).map((t) => t.id).sort();
  assert.deepEqual(unrelated, ["T3", "T4", "T6", "T9"]);
  const sum = computeTaskDaySummary(state, TODAY);
  assert.deepEqual(sum, { total: 2, completed: 1, incomplete: 1 });
  assert.equal(counts.today, sum.total);
  // actual time = sessions linked to the task
  assert.equal(tasks.find((t) => t.id === "T1").actualMin, 25);
  assert.equal(tasks.find((t) => t.id === "T1").estMin, 60);
  assert.equal(computeFocusMinutes(state, TODAY), 25, "focus = Pomodoro sessions (completed)");
});

test("Eisenhower matrix classification", () => {
  const state = mkState({ acts: ACTS });
  const tasks = normalizeTasks(state);
  const cls = (id) => classifyMatrix(tasks.find((t) => t.id === id), TODAY);
  assert.equal(cls("T1"), "do"); // today + 높음
  assert.equal(cls("T9"), "do"); // due in 2 days + 높음
  assert.equal(cls("T4"), "delegate"); // overdue + 낮음
  assert.equal(cls("T6"), "later");
});

test("buildTaskPatch preserves due-date history instead of overwriting it", () => {
  const tasks = normalizeTasks(mkState({ acts: ACTS }));
  const t1 = tasks.find((t) => t.id === "T1");
  const p1 = buildTaskPatch(t1, { date: "2027-01-09", status: "deferred" });
  assert.equal(p1.Date, "2027-01-09");
  assert.equal(parseTaskMeta(p1.Environment).hist.join(), TODAY);
  const moved = { ...t1, date: "2027-01-09", meta: parseTaskMeta(p1.Environment) };
  const p2 = buildTaskPatch(moved, { date: "2027-01-12" });
  assert.deepEqual(parseTaskMeta(p2.Environment).hist, [TODAY, "2027-01-09"]);
  // Non-date edits never touch Date or history
  const p3 = buildTaskPatch(t1, { priority: "낮음" });
  assert.equal(p3.Date, undefined);
  assert.equal(parseTaskMeta(p3.Environment).priority, "낮음");
  assert.equal(parseTaskMeta(p3.Environment).project, "Life Board OS");
});

test("Daily Review: queue is explicit; each decision is non-destructive", () => {
  const state = mkState({ acts: ACTS });
  const queue = buildReviewQueue(state, TODAY);
  assert.deepEqual(queue.map((t) => t.id), ["T5", "T4", "T1"]);
  const t4 = queue.find((t) => t.id === "T4");
  assert.equal(buildReviewPatch(t4, "keep", { reviewDate: TODAY }), null);
  const tomorrow = buildReviewPatch(t4, "tomorrow", { reviewDate: TODAY });
  assert.equal(tomorrow.Date, "2027-01-07");
  assert.equal(tomorrow.Status, "deferred");
  assert.equal(parseTaskMeta(tomorrow.Environment).hist.join(), "2027-01-05");
  const resched = buildReviewPatch(t4, "reschedule", { reviewDate: TODAY, newDate: "2027-01-15" });
  assert.equal(resched.Date, "2027-01-15");
  assert.ok(buildReviewPatch(t4, "reschedule", { reviewDate: TODAY, newDate: "bad" }).error);
  const dlg = buildReviewPatch(t4, "delegate", { reviewDate: TODAY, delegate: "민수" });
  assert.equal(dlg.Status, "delegated");
  assert.equal(dlg.Date, undefined, "delegate keeps the due date");
  assert.equal(parseTaskMeta(dlg.Environment).dlg, "민수");
  assert.equal(buildReviewPatch(t4, "archive", { reviewDate: TODAY }).Status, "archived");
  assert.equal(buildReviewPatch(t4, "cancel", { reviewDate: TODAY }).Status, "cancelled");
  // no decision ever produces a delete: patches contain only Date/Status/Environment keys
  for (const d of ["tomorrow", "delegate", "archive", "cancel"]) {
    const keys = Object.keys(buildReviewPatch(t4, d, { reviewDate: TODAY }));
    assert.ok(keys.every((k) => ["Date", "Status", "Environment", "Theme", "Action", "GoalID"].includes(k)));
  }
});

test("recurrence next dates", () => {
  assert.equal(nextRecurrenceDate("2027-01-29", "daily"), "2027-01-30");
  assert.equal(nextRecurrenceDate("2027-01-08", "weekdays"), "2027-01-11");
  assert.equal(nextRecurrenceDate("2027-01-06", "weekly"), "2027-01-13");
  assert.equal(nextRecurrenceDate("2027-01-31", "monthly"), "2027-02-28");
  assert.equal(nextRecurrenceDate("2027-01-31", ""), "");
});

test("Project stats: counts, progress, days left / overdue, zero-task project is NOT 100%", () => {
  const projects = [
    { ProjID: "P1", Title: "Life Board OS", Status: "Active", DueDate: "2027-01-10", GoalID: "G-02", OutputURL: "https://ex.com/out" },
    { ProjID: "P2", Title: "빈 프로젝트", Status: "Active", DueDate: "2027-01-01" },
    { ProjID: "P3", Title: "끝난 프로젝트", Status: "Done", DueDate: "2026-12-01" },
  ];
  const goals = [{ GoalID: "G-02", InitialGoal_2027: "데이터 분석 자격증" }];
  const stats = computeProjectStats(mkState({ acts: ACTS, projects, goals }), TODAY);
  const p1 = stats.find((p) => p.projId === "P1");
  assert.equal(p1.total, 3); // T1 T2 T5
  assert.equal(p1.completed, 1);
  assert.equal(p1.incomplete, 2);
  assert.equal(Math.round(p1.progress * 100), 33);
  assert.equal(p1.daysLeft, 4);
  assert.equal(p1.actualMin, 25);
  assert.equal(p1.goalTitle, "데이터 분석 자격증");
  assert.ok(p1.materials.includes("https://ex.com/out"));
  const p2 = stats.find((p) => p.projId === "P2");
  assert.equal(p2.total, 0);
  assert.equal(p2.progress, null, "zero-task project must not auto-complete to 100%");
  assert.equal(p2.progressLabel, "업무 없음");
  assert.equal(p2.overdueDays, 5);
  const p3 = stats.find((p) => p.projId === "P3");
  assert.equal(p3.overdueDays, 0);
  assert.equal(p3.active, false);
});

test("Vault summary matches per-domain summaries", () => {
  const habits = [{ id: "H1", name: "물 마시기", cycle: "매일", status: "진행 중" }];
  const state = mkState({ habits, history: [ck(TODAY, "물 마시기")], acts: ACTS, projects: [{ ProjID: "P1", Title: "Life Board OS", Status: "Active" }] });
  const v = computeVaultSummary(state, TODAY);
  assert.deepEqual(v.habits.total, 1);
  assert.equal(v.habits.done, 1);
  assert.equal(v.tasks.total, 2);
  assert.equal(v.overdue, 2);
  assert.equal(v.focusMinutes, 25);
  assert.equal(v.activeProjects, 1);
});

test("Timer: timestamp based restore after screen-off / background, pause & resume, cap at target", () => {
  const t0 = 1_800_000_000_000;
  let t = startTimer(createIdleTimer(), { kind: "focus", minutes: 25, taskId: "T1", taskTitle: "오늘 할 일", project: "Life Board OS" }, t0);
  assert.equal(elapsedMs(t, t0 + 10 * 60000), 10 * 60000);
  // Simulated "app was killed and reopened 10 minutes later" → restored from persisted timestamps only
  const restored = JSON.parse(JSON.stringify(t));
  assert.equal(remainingMs(restored, t0 + 10 * 60000), 15 * 60000);
  assert.equal(isTimerDue(restored, t0 + 10 * 60000), false);
  // Pause at 10 min, stay paused for an hour → elapsed must not grow
  const paused = pauseTimer(restored, t0 + 10 * 60000);
  assert.equal(elapsedMs(paused, t0 + 70 * 60000), 10 * 60000);
  const resumed = resumeTimer(paused, t0 + 70 * 60000);
  assert.equal(elapsedMs(resumed, t0 + 75 * 60000), 15 * 60000);
  // Manual stop at 15 min → records 15 minutes exactly
  const fin = finalizeTimer(resumed, t0 + 75 * 60000);
  assert.equal(fin.minutes, 15);
  assert.equal(fin.recordable, true);
  assert.equal(fin.completedByTime, false);
  // Screen off for 3 hours after the 25 min target → due and capped at the target
  const late = finalizeTimer(t, t0 + 180 * 60000);
  assert.equal(isTimerDue(t, t0 + 180 * 60000), true);
  assert.equal(late.minutes, 25);
  assert.equal(late.completedByTime, true);
  // Breaks are never recorded as focus time; <30s is not recordable
  const brk = startTimer(createIdleTimer(), { kind: "short", minutes: 5 }, t0);
  assert.equal(finalizeTimer(brk, t0 + 5 * 60000).recordable, false);
  assert.equal(finalizeTimer(t, t0 + 10000).recordable, false);
  // custom minutes are honoured
  assert.equal(startTimer(createIdleTimer(), { minutes: 37 }, t0).targetMs, 37 * 60000);
  assert.equal(addDays("2027-01-31", 1), "2027-02-01");
  assert.equal(buildCheckinMemoSafe({ qty: 3, minutes: 15, note: "줄바꿈\n정리" }), "[qty:3][min:15] 줄바꿈 정리");
});

test("productivity.habit_settings CRUD works end-to-end in isolated Apps Script .gs VM without touching formulas", () => {
  const gsEnv = createIsolatedMockEcosystem({ token: "STEP06_VM_TOK" });
  const formulasBefore = gsEnv.snapshotAllFormulas();

  const created = gsEnv.invokeDoPost(
    JSON.stringify({
      token: "STEP06_VM_TOK",
      action: "createRecord",
      sourceKey: "productivity.habit_settings",
      operationId: "hs-op-1",
      data: {
        SettingID: "HS-01",
        HabitID: "H-01",
        HabitName: "물 마시기",
        StartDate: "2027-01-01",
        EndDate: "2027-12-31",
        FreqType: "daily",
        TargetQty: 2,
        TargetUnit: "L",
        AutoRule: "none",
        RestWeekdays: "일",
        Color: "#4F7255",
        Icon: "💧",
        HeatmapStyle: "round",
        UpdatedAt: "2027-01-02",
      },
    })
  );
  assert.equal(created.ok, true);
  assert.equal(created.record.data.HeatmapStyle, "round");

  const listed = gsEnv.invokeDoPost(
    JSON.stringify({
      token: "STEP06_VM_TOK",
      action: "listRecords",
      sourceKey: "productivity.habit_settings",
    })
  );
  assert.equal(listed.ok, true);
  assert.equal(listed.records.length, 1);
  assert.equal(listed.records[0].data.TargetQty, 2);
  assert.deepEqual(gsEnv.snapshotAllFormulas(), formulasBefore);
});

test("Cross-screen parity: Today KPIs, Vault Summary, and Universal Search routes stay 100% consistent", () => {
  const habits = [
    { id: "H1", name: "물 마시기", cycle: "매일", status: "진행 중" },
    { id: "H2", name: "일요일 휴식 루틴", cycle: "매일", status: "진행 중" },
  ];
  const state = mkState({
    habits,
    history: [ck(TODAY, "물 마시기")],
    settings: [{ HabitName: "일요일 휴식 루틴", RestWeekdays: "수", StartDate: "2027-01-01" }], // TODAY is Wed -> rest day
    acts: ACTS,
    projects: [{ ProjID: "P1", Title: "Life Board OS", Area: "OS", Status: "Active", DueDate: "2027-03-31" }],
    goals: [{ GoalID: "G-02", Theme: "자기계발", InitialGoal_2027: "자격증", Progress: 50 }],
  });

  const todayKpis = computeTodayMetrics(state, TODAY, new Date("2027-01-06T03:00:00Z"));
  const vault = computeVaultSummary(state, TODAY);

  assert.equal(todayKpis.tasks.displayValue, `${vault.tasks.completed}/${vault.tasks.total}`);
  assert.equal(todayKpis.habits.displayValue, `${vault.habits.done}/${vault.habits.total}`);
  assert.equal(vault.habits.total, 1, "Wednesday rest-day habit excluded identically on Today KPI and Vault");
  assert.equal(todayKpis.focus.minutes, vault.focusMinutes);

  // Universal Search routes tasks & projects directly to Productivity Vault (no longer '준비 중') and excludes Pomodoro/archived from '할 일'
  const projHit = buildSearchIndex("Life Board", state, "프로젝트")[0];
  assert.ok(projHit && projHit.action.tab === "productivity" && projHit.action.sub === "projects" && projHit.action.hasDedicatedScreen === true);

  const taskHits = buildSearchIndex("", state, "할 일");
  assert.ok(taskHits.some((h) => h.title === "오늘 할 일" && h.action.tab === "productivity" && h.action.sub === "tasks" && h.action.hasDedicatedScreen === true));
  assert.equal(taskHits.some((h) => h.title.includes("집중:")), false, "Pomodoro rows must not appear as 할 일 hits");
  assert.equal(taskHits.some((h) => h.title === "보관된"), false, "Archived tasks must not appear as active 할 일 hits");
});

