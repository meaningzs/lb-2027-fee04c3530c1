import test from "node:test";
import assert from "node:assert/strict";

import { TODAY_CONTEXT_MODES } from "../../js/config.js";
import { createStore } from "../../js/state.js";
import {
  computeCalendarProgress,
  computeTodayCondition,
  computeTodayMetrics,
  computeTop3Tasks,
  encodeTaskEnvironment,
  getKoreanWeekday,
  getTimeGreeting,
  parseTaskEnvironment,
  selectTodayCardsData,
} from "../../js/today-engine.js";
import {
  QUICK_ADD_CATEGORIES,
  buildQuickAddPayload,
  executeQuickAdd,
} from "../../js/quick-add-catalog.js";
import { buildSearchIndex } from "../../components/search-overlay.js";
import { createIsolatedMockEcosystem } from "../helpers/mock_apps_script_runtime.mjs";

function createMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

function makeMockFetch(gsEnv) {
  return async (_url, init) => {
    const out = gsEnv.invokeDoPost(init.body);
    return {
      ok: !(out && out.ok === false && out.status >= 400),
      status: out && out.ok === false && out.status >= 400 ? out.status : 200,
      text: async () => JSON.stringify(out),
    };
  };
}

test("STEP 05 Header: time greetings, Korean weekday, and Year/Month/Week progress", () => {
  assert.equal(getTimeGreeting(new Date("2027-01-02T00:00:00Z"), "Asia/Seoul").period, "morning"); // 09:00 KST
  assert.equal(getTimeGreeting(new Date("2027-01-02T05:00:00Z"), "Asia/Seoul").period, "afternoon"); // 14:00 KST
  assert.equal(getTimeGreeting(new Date("2027-01-02T10:30:00Z"), "Asia/Seoul").period, "evening"); // 19:30 KST
  assert.equal(getTimeGreeting(new Date("2027-01-02T14:30:00Z"), "Asia/Seoul").period, "night"); // 23:30 KST

  assert.equal(getKoreanWeekday("2027-01-02"), "토");
  assert.equal(getKoreanWeekday("2027-01-04"), "월");

  const cal = computeCalendarProgress("2027-01-02", new Date("2027-01-02T03:00:00Z"), "Asia/Seoul"); // 12:00 KST Sat
  assert.equal(cal.weekdayKo, "토");
  assert.equal(cal.isToday, true);
  assert.equal(cal.dayOfYear, 2);
  assert.equal(cal.daysInYear, 365);
  assert.equal(cal.isoWeekDay, 6); // Saturday = 6th day of ISO week
  assert.ok(cal.yearPct > 0 && cal.yearPct < 1);
  assert.ok(cal.monthPct > 4 && cal.monthPct < 6);
  assert.ok(cal.weekPct > 75 && cal.weekPct < 85);

  const pastCal = computeCalendarProgress("2027-01-01", new Date("2027-01-02T03:00:00Z"), "Asia/Seoul");
  assert.equal(pastCal.isToday, false);
  assert.equal(pastCal.weekdayKo, "금");
});

test("STEP 05 Core KPIs strictly separate unrecorded ('미기록') from zero ('0') and populated values", () => {
  const s = createStore(createMemStorage());

  // 1. Completely empty / unsynced state -> all 8 metrics must be 'unrecorded' (미기록)
  const emptyMetrics = computeTodayMetrics(s.getState(), "2027-01-02", new Date("2027-01-02T03:00:00Z"));
  assert.equal(emptyMetrics.list.length, 8);
  for (const m of emptyMetrics.list) {
    assert.equal(m.status, "unrecorded", `Metric ${m.id} must be unrecorded when empty`);
    assert.equal(m.displayValue, "미기록", `Metric ${m.id} must display 미기록 when empty`);
  }
  const emptyCond = computeTodayCondition(s.getState(), "2027-01-02");
  assert.equal(emptyCond.recorded, false);
  assert.equal(emptyCond.summary, "미기록");

  // 2. Synced but zero for the target date (0 tasks done, 0 habits done, 0 focus min, 0 workout sets, 0 expenses, 0% budget, 0% goals)
  const st = s.getState();
  st.cache.Activities = [
    { ActID: "T-1", Date: "2027-01-02", Time: "10:00", Action: "미완료 업무", DurationMin: 0, Status: "todo", Category: "할 일" },
  ];
  st.cache.Goals = [{ GoalID: "G-1", Theme: "건강", InitialGoal_2027: "걷기", Progress: 0 }];
  st.habitState = { loaded: true, habits: [{ id: "H-1", name: "물 마시기", status: "진행 중" }], history: [] };
  st.unifiedCache["health.workouts"] = [];
  st.unifiedCache["finance.budgets"] = [{ recordId: "b1", data: { budgetCategory: "식비", totalAvailable: 400000, monthlySpent: 0 } }];
  st.unifiedCache["finance.expenses"] = [];

  const zeroMetrics = computeTodayMetrics(st, "2027-01-02", new Date("2027-01-02T03:00:00Z"));
  assert.equal(zeroMetrics.tasks.status, "zero");
  assert.equal(zeroMetrics.tasks.displayValue, "0/1");
  assert.equal(zeroMetrics.habits.status, "zero");
  assert.equal(zeroMetrics.habits.displayValue, "0/1");
  assert.equal(zeroMetrics.focus.status, "zero");
  assert.equal(zeroMetrics.focus.displayValue, "0분");
  assert.equal(zeroMetrics.workout.status, "zero");
  assert.equal(zeroMetrics.workout.displayValue, "미실시 (0)");
  assert.equal(zeroMetrics.budget.status, "zero");
  assert.equal(zeroMetrics.budget.displayValue, "0.0%");
  assert.equal(zeroMetrics.todayExpense.status, "zero");
  assert.equal(zeroMetrics.goalProgress.status, "zero");
  assert.equal(zeroMetrics.goalProgress.displayValue, "0%");
  assert.equal(zeroMetrics.nextSchedule.status, "unrecorded");

  // 3. Populated values + date switching
  st.cache.Activities.push(
    { ActID: "A-2", Date: "2027-01-02", Time: "09:00", Action: "논문 정리", DurationMin: 45, Status: "completed", Theme: "연구" },
    { ActID: "S-1", Date: "2027-01-02", Time: "15:00", Action: "팀 미팅", DurationMin: 60, Status: "scheduled", Category: "일정" }
  );
  st.cache.Goals[0].Progress = 40;
  st.habitState.history = [{ date: "2027-01-02", habit: "물 마시기", status: "달성" }];
  st.unifiedCache["health.workouts"] = [{ recordId: "w1", data: { date: "2027-01-02", exerciseName: "스쿼트", setNumber: 1 } }];
  st.unifiedCache["health.body_condition"] = [{ recordId: "bc1", data: { date: "2027-01-02", weightKg: 60.2, kneeCondition: "양호" } }];
  st.unifiedCache["finance.expenses"] = [{ recordId: "e1", data: { date: "2027-01-02", merchant: "카페", amount: 20000, budgetCategory: "식비" } }];

  const popMetrics = computeTodayMetrics(st, "2027-01-02", new Date("2027-01-02T03:00:00Z"));
  assert.equal(popMetrics.tasks.displayValue, "1/3");
  assert.equal(popMetrics.habits.displayValue, "1/1");
  assert.equal(popMetrics.focus.displayValue, "45분");
  assert.equal(popMetrics.workout.displayValue, "완료");
  assert.equal(popMetrics.budget.displayValue, "5.0%");
  assert.equal(popMetrics.todayExpense.amount, 20000);
  assert.equal(popMetrics.nextSchedule.status, "ok");
  assert.ok(popMetrics.nextSchedule.displayValue.includes("팀 미팅"));
  assert.equal(popMetrics.goalProgress.displayValue, "40%");

  const popCond = computeTodayCondition(st, "2027-01-02");
  assert.equal(popCond.recorded, true);
  assert.ok(popCond.summary.includes("양호") && popCond.summary.includes("60.2kg"));

  // Date change to 2027-01-03 recalculates cleanly
  const nextDayMetrics = computeTodayMetrics(st, "2027-01-03", new Date("2027-01-02T03:00:00Z"));
  assert.equal(nextDayMetrics.tasks.status, "unrecorded");
  assert.equal(nextDayMetrics.todayExpense.amount, 0);
  assert.equal(nextDayMetrics.todayExpense.status, "zero");
});

test("STEP 05 TOP 3 pinning (max 3 cap), structured metadata, and 6 Context Modes persistence across reload", () => {
  const mem = createMemStorage();
  const s = createStore(mem);
  const envStr = encodeTaskEnvironment({ role: "연구", project: "Life Board OS", priority: "높음" });
  assert.deepEqual(parseTaskEnvironment(envStr), { role: "연구", project: "Life Board OS", priority: "높음", location: "" });

  s.getState().cache.Activities = [
    { ActID: "A1", Date: "2027-01-02", Action: "핵심1", DurationMin: 30, Status: "todo", Environment: envStr, Category: "할 일" },
    { ActID: "A2", Date: "2027-01-02", Action: "핵심2", DurationMin: 20, Status: "todo", Category: "할 일" },
    { ActID: "A3", Date: "2027-01-02", Action: "핵심3", DurationMin: 15, Status: "todo", Category: "할 일" },
    { ActID: "A4", Date: "2027-01-02", Action: "핵심4", DurationMin: 10, Status: "todo", Category: "할 일" },
  ];

  assert.equal(s.togglePinTop3("act:A1").pinned, true);
  assert.equal(s.togglePinTop3("act:A2").pinned, true);
  assert.equal(s.togglePinTop3("act:A3").pinned, true);
  assert.equal(s.togglePinTop3("act:A4").full, true, "Cannot pin more than 3 TOP 3 tasks");

  const top3 = computeTop3Tasks(s.getState(), "2027-01-02");
  assert.equal(top3.items.length, 3);
  assert.equal(top3.pinnedCount, 3);
  assert.equal(top3.items[0].role, "연구");
  assert.equal(top3.items[0].project, "Life Board OS");
  assert.equal(top3.items[0].priority, "높음");

  // 6 Context Modes: customize 'commute' and 'workout', switch back and forth, and reload store
  assert.equal(TODAY_CONTEXT_MODES.length, 6);
  s.setActiveMode("commute");
  s.moveTodayCard("outfit", -1);
  s.toggleFavorite("yearbook");
  const commuteOrderBefore = [...s.getState().prefs.todayCardOrder];
  const commuteFavsBefore = [...s.getState().prefs.favorites];

  s.setActiveMode("workout");
  assert.equal(s.getState().prefs.activeMode, "workout");
  assert.equal(s.getState().prefs.todayCardOrder[1], "workout");

  s.setActiveMode("commute");
  assert.deepEqual(s.getState().prefs.todayCardOrder, commuteOrderBefore);
  assert.deepEqual(s.getState().prefs.favorites, commuteFavsBefore);

  // Reload from storage and verify persistence
  const reloaded = createStore(mem);
  assert.equal(reloaded.getState().prefs.activeMode, "commute");
  assert.deepEqual(reloaded.getState().prefs.todayCardOrder, commuteOrderBefore);
  assert.deepEqual(reloaded.getState().prefs.favorites, commuteFavsBefore);
  assert.deepEqual(reloaded.getState().prefs.pinnedTop3Ids, ["act:A1", "act:A2", "act:A3"]);
});

test("STEP 05 Universal Quick Add (21 categories): 17 real-source writes + formula integrity + dedup + Undo, 4 planned reject fake saves", async () => {
  assert.equal(QUICK_ADD_CATEGORIES.length, 21);

  const gsEnv = createIsolatedMockEcosystem({ token: "STEP05_UNIT_TOK" });
  const formulasBefore = gsEnv.snapshotAllFormulas();
  const fetchImpl = makeMockFetch(gsEnv);
  const s = createStore(createMemStorage());
  s.getState().cfg = { apiUrl: "https://mock.local/exec", token: "STEP05_UNIT_TOK", lastSync: "" };

  // 1. All 4 planned categories MUST reject writes honestly without touching any sheet
  for (const plannedId of ["meal", "transfer", "paper", "book"]) {
    const built = buildQuickAddPayload(plannedId, { text: "테스트" });
    assert.equal(built.ok, false, `${plannedId} must not build a fake write payload`);
    assert.equal(built.planned, true, `${plannedId} must be marked planned`);
    const execRes = await executeQuickAdd(plannedId, { text: "테스트" }, { storeInstance: s, fetchImpl });
    assert.equal(execRes.ok, false);
    assert.equal(execRes.planned, true);
  }

  // 2. Real writes for representative categories across ALL integrated spreadsheets
  const cases = [
    ["task", { title: "단위테스트 할 일", date: "2027-01-02", durationMin: 25, role: "연구", project: "OS", priority: "높음", pinToTop3: true }],
    ["project", { title: "신규 프로젝트", area: "OS", dueDate: "2027-04-01" }],
    ["schedule", { title: "오후 미팅", date: "2027-01-02", time: "15:30", durationMin: 60 }],
    ["habit", { habitName: "물 마시기", date: "2027-01-02", status: "달성" }],
    ["workout", { date: "2027-01-02", workoutType: "무산소", exerciseName: "데드리프트", setNumber: 1, weightKg: 80, reps: 8, rpe: 8 }],
    ["weight", { date: "2027-01-02", weightKg: 59.8, kneeCondition: "양호" }],
    ["condition", { date: "2027-01-02", kneeCondition: "양호", memo: "컨디션 좋음" }],
    ["expense", { date: "2027-01-02", merchant: "단위테스트 서점", amount: 18000, budgetCategory: "자기계발", paymentMethod: "체크카드" }],
    ["income", { salaryMonth: "2027-02", netIncome: 3100000, payDay: "25일", allocationRule: "테스트" }],
    ["savings", { goalName: "유럽 여행", targetAmount: 4000000, currentSaved: 500000, date: "2027-01-02", targetDate: "2027-12-31" }],
    ["outfit", { date: "2027-01-03", occasion: "출근", outer: "코트", top: "니트", bottom: "슬랙스" }],
    ["memo", { rawText: "#테스트 빠른 메모 저장" }],
    ["emotion", { date: "2027-01-02", time: "14:00", mood: "😊 뿌듯·행복", sat: 5, fatigue: 2, thought: "잘 진행됨" }],
    ["photo", { date: "2027-01-02", title: "테스트 사진", url: "https://example.com/p.jpg", tag: "#기록" }],
    ["reflection", { date: "2027-01-02", kw1: "집중", emotion: "평온", note: "차분히 진행", storySentence: "꾸준한 하루" }],
    ["goal", { title: "신규 목표", theme: "건강", quarter: "Q1", targetCount: 12 }],
  ];

  const results = [];
  for (const [catId, payload] of cases) {
    const res = await executeQuickAdd(catId, payload, { storeInstance: s, fetchImpl });
    assert.equal(res.ok, true, `Quick Add ${catId} should succeed`);
    assert.ok(res.record && res.record.recordId, `Quick Add ${catId} must return real recordId`);
    results.push({ catId, res });
  }

  // 3. Duplicate save prevention via same operationId
  const dupOpId = "unit-dup-expense-001";
  const exp1 = await executeQuickAdd(
    "expense",
    { date: "2027-01-02", merchant: "중복 테스트 카페", amount: 5500, budgetCategory: "식비" },
    { storeInstance: s, fetchImpl, operationId: dupOpId }
  );
  const exp2 = await executeQuickAdd(
    "expense",
    { date: "2027-01-02", merchant: "중복 테스트 카페", amount: 5500, budgetCategory: "식비" },
    { storeInstance: s, fetchImpl, operationId: dupOpId }
  );
  assert.equal(exp1.duplicated, false);
  assert.equal(exp2.duplicated, true, "Re-submitting same operationId must replay idempotently without duplicate row");

  // 4. Undo (archive) removes created record from active list
  assert.equal(exp1.canUndo, true);
  await exp1.undo();
  const stillThere = (s.getState().unifiedCache["finance.expenses"] || []).some((r) => r.recordId === exp1.record.recordId);
  assert.equal(stillThere, false, "Undo must archive and remove record from active cache");

  // 5. All spreadsheet formulas remain 100% intact across all 6 spreadsheets!
  assert.deepEqual(gsEnv.snapshotAllFormulas(), formulasBefore, "All spreadsheet formulas must be 100% preserved");

  // 6. Verify Today card selectors see newly created records immediately
  const cards = selectTodayCardsData(s.getState(), "2027-01-02");
  assert.ok(cards.todayWorkouts.some((w) => w.data.exerciseName === "데드리프트"));
  assert.ok(cards.recentExpenses.some((e) => e.merchant === "단위테스트 서점"));
  assert.ok(cards.quickMemos.some((m) => String(m.RawText).includes("#테스트")));
  assert.ok(cards.dailyReflection && cards.dailyReflection.StorySentence === "꾸준한 하루");
});

test("STEP 05 Universal Search covers all 10 targets and honestly reports missing dedicated detail screens", () => {
  const s = createStore(createMemStorage());
  const st = s.getState();
  st.cache.Goals = [{ GoalID: "G-01", Theme: "건강", InitialGoal_2027: "주 3회 걷기", Progress: 40 }];
  st.cache.Projects = [{ ProjID: "P-1", Title: "Life Board OS", Area: "OS", Status: "Active", DueDate: "2027-03-31" }];
  st.cache.Activities = [
    { ActID: "T-1", Date: "2027-01-02", Action: "회고 작성 #집중", Status: "todo", Category: "할 일", Theme: "직업" },
  ];
  st.cache.Inbox = [{ InboxID: "M-1", CreatedAt: "2027-01-02", RawText: "빠른 아이디어 #설계", Source: "QuickMemo" }];
  st.cache.Interests = [{ IntID: "I-1", Date: "2027-01-02", Type: "논문", TopicOrItem: "AI 교육공학 논문", Memo: "요약" }];
  st.unifiedCache["health.workouts"] = [{ recordId: "w1", data: { date: "2027-01-02", exerciseName: "레그 프레스", workoutType: "무산소", weightKg: 60, reps: 12 } }];
  st.unifiedCache["style.wardrobe"] = [{ recordId: "c1", data: { itemName: "울 니트", brand: "테스트", category: "상의", color: "아이보리", wearStatus: "착용 가능" } }];
  st.unifiedCache["finance.expenses"] = [{ recordId: "e1", data: { date: "2027-01-02", merchant: "스타벅스", amount: 5500, budgetCategory: "식비", paymentMethod: "체크카드" } }];

  assert.ok(buildSearchIndex("걷기", st, "목표").some((h) => h.type === "목표" && h.action.kind === "goal"));
  assert.ok(buildSearchIndex("Life Board", st, "프로젝트").some((h) => h.type === "프로젝트"));
  assert.ok(buildSearchIndex("회고", st, "할 일").some((h) => h.type === "할 일"));
  assert.ok(buildSearchIndex("아이디어", st, "메모").some((h) => h.type === "메모"));
  assert.ok(buildSearchIndex("AI 교육공학", st, "논문").some((h) => h.type === "논문" && h.detailStatus === "planned"));
  assert.ok(buildSearchIndex("책", st, "책").some((h) => h.type === "책" && h.detailStatus === "planned"));
  const woHit = buildSearchIndex("레그 프레스", st, "운동 종목").find((h) => h.type === "운동 종목");
  assert.ok(woHit && woHit.action.hasDedicatedScreen === false && woHit.action.dedicatedNotice.includes("준비 중"));
  const clothHit = buildSearchIndex("울 니트", st, "의류").find((h) => h.type === "의류");
  assert.ok(clothHit && clothHit.action.hasDedicatedScreen === false && clothHit.action.dedicatedNotice.includes("준비 중"));
  const expHit = buildSearchIndex("스타벅스", st, "지출처").find((h) => h.type === "지출처");
  assert.ok(expHit && expHit.action.hasDedicatedScreen === false && expHit.action.dedicatedNotice.includes("준비 중"));
  assert.ok(buildSearchIndex("집중", st, "태그").some((h) => h.type === "태그" && h.title === "#집중"));
});
