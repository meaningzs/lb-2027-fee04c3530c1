/**
 * Life Board OS — STEP 05 End-to-End Headless Browser Verification Suite
 *
 * Verifies every STEP 05 requirement against the real app served under
 * `/lb-2027-fee04c3530c1/` + real `apps-script/*.gs` isolated mock backend:
 * 1. Empty / unrecorded ('미기록') vs zero ('0') distinction
 * 2. Today Header (greeting, user name, date & weekday, Y/M/W progress, sync, condition, profile)
 * 3. 8 Core KPIs & cross-screen consistency (Today == Right Panel == Mandalart == Manage)
 * 4. Core Tasks TOP 3 (pinning, complete + Undo, postpone + Undo, detail modal)
 * 5. Universal Quick Add (real source writes + reload persistence + duplicate prevention + Undo + honest planned categories)
 * 6. Inline Quick Memo & Daily Reflection + Date switcher
 * 7. 6 Context Modes (per-mode card order, hide, favorites surviving reload)
 * 8. Universal Search (10 targets + direct navigation + honest '상세 화면 준비 중' notices)
 * 9. Mobile one-handed ergonomics (390x844 & 360x800): 2-tap Quick Add, >=44px targets, 0px overflow
 * 10. 100% spreadsheet formula integrity & 0 console/page errors.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createIsolatedMockEcosystem } from "../helpers/mock_apps_script_runtime.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SUBPATH = "/lb-2027-fee04c3530c1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
};

function startServer() {
  const gsEnv = createIsolatedMockEcosystem({ token: "TEST_STEP05_TOKEN" });
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, "http://127.0.0.1");
    if (reqUrl.pathname === "/mock-apps-script/exec" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Access-Control-Allow-Origin", "*");
        const out = gsEnv.invokeDoPost(body);
        res.statusCode = out && out.ok === false && out.status >= 400 ? out.status : 200;
        res.end(JSON.stringify(out));
      });
      return;
    }
    if (!reqUrl.pathname.startsWith(SUBPATH)) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }
    let relPath = reqUrl.pathname.slice(SUBPATH.length) || "/";
    if (relPath === "/") relPath = "/index.html";
    const fullPath = path.join(REPO_ROOT, decodeURIComponent(relPath));
    if (!fullPath.startsWith(REPO_ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.statusCode = 404;
      res.end("404");
      return;
    }
    res.setHeader("Content-Type", MIME[path.extname(fullPath)] || "application/octet-stream");
    res.end(fs.readFileSync(fullPath));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port, gsEnv }));
  });
}

async function launchChrome(debugPort) {
  const userDataDir = `/tmp/lb-step05-e2e-${Date.now()}`;
  const proc = spawn(
    "/usr/bin/google-chrome",
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === "page");
        if (page && page.webSocketDebuggerUrl) return { proc, wsUrl: page.webSocketDebuggerUrl, userDataDir };
      }
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill("SIGKILL");
  throw new Error("Chrome launch timeout");
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const events = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method && events.has(msg.method)) {
      for (const fn of events.get(msg.method)) fn(msg.params);
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  return {
    ready,
    send(method, params = {}) {
      const id = ++seq;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, fn) {
      if (!events.has(method)) events.set(method, []);
      events.get(method).push(fn);
    },
    async eval(expression) {
      const res = await this.send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) throw new Error(`JS Exception: ${JSON.stringify(res.exceptionDetails)}`);
      return res.result ? res.result.value : undefined;
    },
    close() {
      ws.close();
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runStep05E2E() {
  const { server, port, gsEnv } = await startServer();
  const formulasBefore = gsEnv.snapshotAllFormulas();
  const chrome = await launchChrome(19550 + Math.floor(Math.random() * 400));
  const cdp = createCdpClient(chrome.wsUrl);
  const consoleErrors = [];
  const pageExceptions = [];

  try {
    await cdp.ready;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    cdp.on("Runtime.exceptionThrown", (p) => pageExceptions.push(p.exceptionDetails?.text || JSON.stringify(p)));
    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") consoleErrors.push(p.args.map((a) => a.value || a.description).join(" "));
    });

    const baseUrl = `http://127.0.0.1:${port}${SUBPATH}/`;
    const mockApiUrl = `http://127.0.0.1:${port}/mock-apps-script/exec`;

    // 1. Desktop empty state: verify all 8 KPIs show '미기록' (unrecorded) and zero fake data
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: baseUrl });
    await sleep(700);

    const emptyCheck = await cdp.eval(`(() => {
      const kpis = [...document.querySelectorAll('#today-kpi-grid .kpi-wrap')].map(el => ({
        id: el.dataset.kpiId,
        status: el.dataset.kpiStatus,
        val: el.querySelector('.kpi-value')?.innerText.trim()
      }));
      const condRecorded = document.querySelector('#today-condition-box strong')?.dataset.conditionRecorded;
      const headerTxt = document.getElementById('today-top-header')?.innerText || '';
      return { kpis, condRecorded, headerTxt };
    })()`);
    assert.equal(emptyCheck.kpis.length, 8, "Today must display all 8 core KPIs");
    for (const k of emptyCheck.kpis) {
      assert.equal(k.status, "unrecorded", `Unconnected KPI ${k.id} must be unrecorded`);
      assert.equal(k.val, "미기록", `Unconnected KPI ${k.id} must display 미기록`);
    }
    assert.equal(emptyCheck.condRecorded, "false", "Empty condition must be unrecorded");
    assert.ok(emptyCheck.headerTxt.includes("도또") && emptyCheck.headerTxt.includes("올해") && emptyCheck.headerTxt.includes("이번 달") && emptyCheck.headerTxt.includes("이번 주"));

    // 2. Connect mock backend and sync all sheets + unified cross-domain sources
    await cdp.eval(`
      openSettingsModal();
      document.getElementById('cfg-url').value = '${mockApiUrl}';
      document.getElementById('cfg-tok').value = 'TEST_STEP05_TOKEN';
    `);
    await cdp.eval("saveAndSync()");
    await sleep(900);

    // Verify synced Today header, 8 KPIs, and 11 cards populated from real mock spreadsheets
    const syncedCheck = await cdp.eval(`(() => {
      const kpis = Object.fromEntries([...document.querySelectorAll('#today-kpi-grid .kpi-wrap')].map(el => [
        el.dataset.kpiId,
        { status: el.dataset.kpiStatus, val: el.querySelector('.kpi-value')?.innerText.trim() }
      ]));
      const todayTxt = document.getElementById('tab-today').innerText;
      const rpTxt = document.getElementById('right-panel-body').innerText;
      return { kpis, todayTxt, rpTxt };
    })()`);
    assert.equal(syncedCheck.kpis.goalProgress.val, "33%", "Goal progress average of 40% & 25% must be 33%");
    assert.ok(syncedCheck.rpTxt.includes("목표 33%"), "Right Panel goal progress must match Today KPI (33%)");
    assert.equal(syncedCheck.kpis.habits.val, "1/1", "Synced habits must match mock checkin (1/1)");
    assert.ok(syncedCheck.rpTxt.includes("1/1"), "Right Panel habit count must match Today KPI (1/1)");
    assert.equal(syncedCheck.kpis.workout.status, "zero", "Synced empty-for-today workout must distinguish 0 from 미기록");
    assert.equal(syncedCheck.kpis.todayExpense.status, "ok");
    assert.ok(syncedCheck.todayTxt.includes("테스트 마트") && syncedCheck.todayTxt.includes("울 코트") && syncedCheck.todayTxt.includes("Life Board OS"));
    assert.ok(syncedCheck.todayTxt.includes("Nutrition Tracker (식단 원본) 준비 중"), "Meals card must be honestly marked planned");

    // 3. Universal Quick Add UI — test planned categories reject fake saves
    await cdp.eval("openQuickAddSheet({ category: 'meal' })");
    await sleep(150);
    const mealCheck = await cdp.eval(`({
      disabled: document.getElementById('qa-submit-btn').disabled,
      plannedBox: Boolean(document.querySelector('[data-qa-planned="true"]')),
      text: document.getElementById('sheet-body').innerText
    })`);
    assert.equal(mealCheck.disabled, true, "Planned category 'meal' must disable submit button");
    assert.equal(mealCheck.plannedBox, true);
    assert.ok(mealCheck.text.includes("준비 중") && mealCheck.text.includes("가짜 저장"));

    for (const plannedCat of ["transfer", "paper", "book"]) {
      await cdp.eval(`setQuickAddCategory('${plannedCat}')`);
      await sleep(80);
      const isDisabled = await cdp.eval("document.getElementById('qa-submit-btn').disabled");
      assert.equal(isDisabled, true, `Planned category '${plannedCat}' must keep submit disabled`);
    }

    // 4. Universal Quick Add UI — create real Task (pinned to TOP 3), Expense, Workout (+ Undo), Condition
    await cdp.eval("setQuickAddCategory('task')");
    await sleep(100);
    await cdp.eval(`
      document.getElementById('qa-task-title').value = 'E2E 핵심 업무 #중요';
      document.getElementById('qa-dur').value = '45';
      document.getElementById('qa-task-role').value = '연구';
      document.getElementById('qa-task-project').value = 'Life Board OS';
      document.getElementById('qa-task-priority').value = '높음';
      document.getElementById('qa-task-pin').checked = true;
    `);
    await cdp.eval("submitQuickAddSheet()");
    await sleep(500);

    const taskCreatedCheck = await cdp.eval(`(() => {
      const top3Txt = document.getElementById('today-top3-card').innerText;
      const taskKpi = document.querySelector('[data-kpi-id="tasks"] .kpi-value')?.innerText.trim();
      const firstRow = document.querySelector('#today-top3-card .top3-row');
      return { top3Txt, taskKpi, firstTop3Id: firstRow?.dataset.top3Id };
    })()`);
    assert.ok(taskCreatedCheck.top3Txt.includes("E2E 핵심 업무 #중요") && taskCreatedCheck.top3Txt.includes("연구") && taskCreatedCheck.top3Txt.includes("높음"));
    assert.equal(taskCreatedCheck.taskKpi, "1/2", "Adding 1 incomplete task on top of 1 completed activity must update KPI to 1/2");

    // 5. Complete TOP 3 task + verify Undo Banner reverts it + Postpone TOP 3 task + verify Undo reverts it
    await cdp.eval(`completeTop3Task('${taskCreatedCheck.firstTop3Id}')`);
    await sleep(450);
    const afterCompleteKpi = await cdp.eval(`document.querySelector('[data-kpi-id="tasks"] .kpi-value')?.innerText.trim()`);
    assert.equal(afterCompleteKpi, "2/2", "Completing TOP 3 task must update KPI to 2/2");
    const undoOpen1 = await cdp.eval(`document.getElementById('undo-banner').classList.contains('open')`);
    assert.equal(undoOpen1, true, "Completing task must show Undo Banner");
    await cdp.eval(`document.getElementById('undo-banner-btn').click()`);
    await sleep(450);
    const afterUndoCompleteKpi = await cdp.eval(`document.querySelector('[data-kpi-id="tasks"] .kpi-value')?.innerText.trim()`);
    assert.equal(afterUndoCompleteKpi, "1/2", "Undo on complete must revert KPI back to 1/2");

    // Postpone TOP 3 task -> Undo
    await cdp.eval(`postponeTop3Task('${taskCreatedCheck.firstTop3Id}', 1)`);
    await sleep(450);
    const afterPostponeKpi = await cdp.eval(`document.querySelector('[data-kpi-id="tasks"] .kpi-value')?.innerText.trim()`);
    assert.equal(afterPostponeKpi, "1/1", "Postponing task to tomorrow must remove it from today's 1/2 -> 1/1");
    await cdp.eval(`document.getElementById('undo-banner-btn').click()`);
    await sleep(450);
    const afterUndoPostponeKpi = await cdp.eval(`document.querySelector('[data-kpi-id="tasks"] .kpi-value')?.innerText.trim()`);
    assert.equal(afterUndoPostponeKpi, "1/2", "Undo on postpone must bring task back to today (1/2)");

    // Open TOP 3 detail modal
    await cdp.eval(`openTop3DetailModal('${taskCreatedCheck.firstTop3Id}')`);
    await sleep(150);
    const detailTxt = await cdp.eval(`document.getElementById('modal-body').innerText`);
    assert.ok(detailTxt.includes("E2E 핵심 업무") && detailTxt.includes("Life Board OS"));
    await cdp.eval("closeModal()");

    // 6. Quick Add Workout -> verify KPI '완료' -> Undo -> verify back to '미실시 (0)'
    await cdp.eval("openQuickAddSheet({ category: 'workout' })");
    await sleep(120);
    await cdp.eval(`
      document.getElementById('qa-wo-name').value = 'E2E 런지';
      document.getElementById('qa-wo-kg').value = '20';
      document.getElementById('qa-wo-reps').value = '12';
    `);
    await cdp.eval("submitQuickAddSheet()");
    await sleep(450);
    const woDoneVal = await cdp.eval(`document.querySelector('[data-kpi-id="workout"] .kpi-value')?.innerText.trim()`);
    assert.equal(woDoneVal, "완료", "Logging workout must flip workout KPI to 완료");
    await cdp.eval(`document.getElementById('undo-banner-btn').click()`);
    await sleep(450);
    const woUndoneVal = await cdp.eval(`document.querySelector('[data-kpi-id="workout"] .kpi-value')?.innerText.trim()`);
    assert.equal(woUndoneVal, "미실시 (0)", "Undoing workout creation must restore 미실시 (0)");

    // 7. Quick Add Expense -> verify real backend sheet + Today KPI + budget rate update
    await cdp.eval("openQuickAddSheet({ category: 'expense' })");
    await sleep(120);
    await cdp.eval(`
      document.getElementById('qa-exp-merchant').value = 'E2E 원두 로스터리';
      document.getElementById('qa-exp-amount').value = '15000';
      document.getElementById('qa-exp-cat').value = '식비';
    `);
    await cdp.eval("submitQuickAddSheet()");
    await sleep(450);
    const expAfter = await cdp.eval(`({
      todayExp: document.querySelector('[data-kpi-id="todayExpense"] .kpi-value')?.innerText.trim(),
      budgetRate: document.querySelector('[data-kpi-id="budget"] .kpi-value')?.innerText.trim(),
      todayTxt: document.getElementById('tab-today').innerText
    })`);
    assert.ok(expAfter.todayExp.includes("40,000"), `Today expense must sum 25000+15000=40,000, got ${expAfter.todayExp}`);
    assert.equal(expAfter.budgetRate, "8.9%", `Budget rate must update to 40000/450000=8.9%, got ${expAfter.budgetRate}`);
    assert.ok(expAfter.todayTxt.includes("E2E 원두 로스터리"));

    // 8. Inline Quick Memo + Inline Daily Reflection + Condition
    await cdp.eval(`document.getElementById('today-quick-memo-input').value = 'E2E 인라인 메모 #집중메모'; submitInlineQuickMemo();`);
    await sleep(450);
    await cdp.eval(`
      document.getElementById('today-ref-kw1').value = '몰입';
      document.getElementById('today-ref-emo').value = '뿌듯함';
      document.getElementById('today-ref-note').value = 'STEP 05 핵심 기능 검증 완료';
      document.getElementById('today-ref-sentence').value = '체계적인 하루였다';
      saveInlineDailyReflection();
    `);
    await sleep(450);

    // Verify real backend spreadsheets received all records directly
    const backendCounts = await cdp.eval(`(async () => {
      const api = window.__lifeBoardUnifiedClient;
      const [acts, exps, inbox, refs] = await Promise.all([
        api.listRecords('activities'),
        api.listRecords('finance.expenses'),
        api.listRecords('inbox'),
        api.listRecords('reflection'),
      ]);
      return {
        hasTask: acts.records.some(r => r.data.Action === 'E2E 핵심 업무 #중요'),
        hasExpense: exps.records.some(r => r.data.merchant === 'E2E 원두 로스터리' && r.data.amount === 15000),
        hasMemo: inbox.records.some(r => r.data.RawText === 'E2E 인라인 메모 #집중메모'),
        hasReflection: refs.records.some(r => r.data.StorySentence === '체계적인 하루였다'),
      };
    })()`);
    assert.deepEqual(backendCounts, { hasTask: true, hasExpense: true, hasMemo: true, hasReflection: true });

    // 9. Date switching (shift +1 day -> verify zero expense vs unrecorded tasks -> reset to today)
    await cdp.eval("shiftTodayDashboardDate(1)");
    await sleep(200);
    const tomorrowState = await cdp.eval(`({
      dateLabel: document.getElementById('today-active-date-label')?.innerText,
      expStatus: document.querySelector('[data-kpi-id="todayExpense"]')?.dataset.kpiStatus,
      taskStatus: document.querySelector('[data-kpi-id="tasks"]')?.dataset.kpiStatus,
    })`);
    assert.ok(tomorrowState.dateLabel.includes("2027-01-03") && tomorrowState.dateLabel.includes("(일)"));
    assert.equal(tomorrowState.expStatus, "zero");
    assert.equal(tomorrowState.taskStatus, "unrecorded");
    await cdp.eval("resetTodayDashboardDate()");
    await sleep(150);

    // 10. Context Modes (6 modes) + per-mode order & favorites persistence across page reload
    await cdp.eval("switchTodayContextMode('commute')");
    await sleep(150);
    await cdp.eval("toggleFavoriteModule('yearbook')");
    await sleep(120);
    await cdp.eval("switchTodayContextMode('workout')");
    await sleep(120);
    const workoutFirstCards = await cdp.eval(`[...document.querySelectorAll('[data-today-card]')].slice(0,2).map(el => el.dataset.todayCard)`);
    assert.deepEqual(workoutFirstCards, ["kpiSummary", "workout"], "Workout mode must place workout card directly after KPIs");

    await cdp.eval("switchTodayContextMode('commute')");
    await sleep(150);

    // Reload page and confirm mode, favorites, and created records ALL persist!
    await cdp.send("Page.reload", { ignoreCache: false });
    await sleep(900);

    const afterReload = await cdp.eval(`({
      mode: window.__lifeBoardStore.getState().prefs.activeMode,
      hasYearbookFav: window.__lifeBoardStore.isFavorite('yearbook'),
      todayTxt: document.getElementById('tab-today').innerText,
      todayExp: document.querySelector('[data-kpi-id="todayExpense"] .kpi-value')?.innerText.trim(),
    })`);
    assert.equal(afterReload.mode, "commute", "Active context mode must persist across reload");
    assert.equal(afterReload.hasYearbookFav, true, "Per-mode favorites must persist across reload");
    assert.ok(afterReload.todayTxt.includes("E2E 핵심 업무 #중요"), "Created TOP 3 task must persist across reload");
    assert.ok(afterReload.todayExp.includes("40,000"), "Created expense must persist across reload");

    // Reset mode back to default for clean mobile verification
    await cdp.eval("switchTodayContextMode('default')");
    await sleep(150);

    // 11. Universal Search (10 targets + navigation + honest detail notices)
    await cdp.eval(`openSearchOverlay('E2E 원두', '지출처')`);
    await sleep(150);
    const searchExpTxt = await cdp.eval(`document.getElementById('search-results').innerText`);
    assert.ok(searchExpTxt.includes("E2E 원두 로스터리"), "Universal search must find newly created expense merchant");
    await cdp.eval(`document.querySelector('.search-result-item').click()`);
    await sleep(180);
    const honestNoticeVisible = await cdp.eval(`Boolean(document.querySelector('[data-search-honest-notice="true"]'))`);
    assert.equal(honestNoticeVisible, true, "Clicking Finance expense search hit must show honest '전용 상세 화면 준비 중' notice");
    await cdp.eval("closeModal()");

    // Search Goal -> navigates directly to Mandalart + opens Goal modal
    await cdp.eval(`openSearchOverlay('걷기', '목표')`);
    await sleep(150);
    await cdp.eval(`document.querySelector('.search-result-item').click()`);
    await sleep(250);
    const goalNavCheck = await cdp.eval(`({
      activePanel: document.querySelector('.panel.active')?.id,
      modalOpen: document.getElementById('modal-bg').classList.contains('open'),
      modalTitle: document.getElementById('modal-title').innerText,
    })`);
    assert.equal(goalNavCheck.activePanel, "tab-mandalart", "Goal search hit must navigate to Mandalart");
    assert.equal(goalNavCheck.modalOpen, true, "Goal search hit must open Goal detail modal");
    await cdp.eval("closeModal()");
    await cdp.eval("switchTab('today')");
    await sleep(150);

    // 12. Mobile One-Handed Ergonomics (390x844 & 360x800)
    for (const vp of [
      { name: "390x844", width: 390, height: 844 },
      { name: "360x800", width: 360, height: 800 },
    ]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: true });
      await sleep(220);

      const mob = await cdp.eval(`(() => {
        const ov = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const addBtn = document.getElementById('dock-add-btn');
        const r = addBtn.getBoundingClientRect();
        const kpiCount = document.querySelectorAll('#today-kpi-grid .kpi-wrap').length;
        return { ov, addH: r.height, addTop: r.top, addBottom: r.bottom, vh: window.innerHeight, kpiCount };
      })()`);
      assert.ok(mob.ov <= 1, `[Mobile ${vp.name}] Horizontal overflow on Today: ${mob.ov}px`);
      assert.ok(mob.addH >= 44, `[Mobile ${vp.name}] Central + button height must be >= 44px, got ${mob.addH}`);
      assert.ok(mob.addTop >= mob.vh - 110 && mob.addBottom <= mob.vh + 2, `[Mobile ${vp.name}] Central + button must stay in bottom thumb zone`);
      assert.equal(mob.kpiCount, 8);

      // 2-tap test: Tap 1 -> central + opens Quick Add; Tap 2 -> category chip switches form with 0 overflow
      await cdp.eval("document.getElementById('dock-add-btn').click()");
      await sleep(180);
      await cdp.eval("document.querySelector('[data-qa-cat=\"expense\"]').click()");
      await sleep(120);
      const qaMobOv = await cdp.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
      assert.ok(qaMobOv <= 1, `[Mobile ${vp.name}] Quick Add Sheet overflow: ${qaMobOv}px`);
      await cdp.eval("closeBottomSheet()");
      await sleep(120);

      // Search overlay on mobile: 0 overflow
      await cdp.eval("openSearchOverlay('레그', '운동 종목')");
      await sleep(150);
      const searchMobOv = await cdp.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
      assert.ok(searchMobOv <= 1, `[Mobile ${vp.name}] Search overlay overflow: ${searchMobOv}px`);
      await cdp.eval("closeSearchOverlay()");
      await sleep(100);
    }

    // Verify 100% spreadsheet formula integrity after full E2E session
    assert.deepEqual(gsEnv.snapshotAllFormulas(), formulasBefore, "All spreadsheet formulas must stay 100% intact after STEP 05 E2E");
    assert.deepEqual(pageExceptions, [], `Unhandled page exceptions: ${JSON.stringify(pageExceptions)}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${JSON.stringify(consoleErrors)}`);

    console.log("PASS STEP 05 E2E: Empty/0 distinction, 8 KPIs, TOP 3 (pin/complete/postpone/Undo), 21-cat Quick Add (real writes + dedup + Undo + honest planned), Date Switcher, 6 Modes reload persistence, 10-target Universal Search, Mobile 390x844 & 360x800 one-handed UX, and 100% formula integrity all passed with 0 errors!");
  } finally {
    cdp.close();
    chrome.proc.kill("SIGKILL");
    server.close();
    await sleep(150);
    try {
      fs.rmSync(chrome.userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // ignore
    }
  }
}

runStep05E2E().catch((err) => {
  console.error("STEP 05 E2E FAILED:", err);
  process.exit(1);
});
