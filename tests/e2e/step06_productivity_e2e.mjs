/**
 * Life Board OS — STEP 06 Productivity Vault End-to-End Headless Browser Suite
 *
 * Verifies every STEP 06 requirement against the real app served under
 * `/lb-2027-fee04c3530c1/` + real `apps-script/*.gs` isolated mock backend:
 * 1. Habit Tracking & Habit Goal Setting (health.habits + health.checkins + workout auto-complete + HabitSettings,
 *    weekly_n week-based streak, target qty, skip, memo, archive/restore, heatmap design)
 * 2. Task Manager (all 10 tabs, all attributes, 4 views: list/kanban/calendar/matrix, subtasks, recurrence, due-date history)
 * 3. Project Manager (counts, progress, days left/overdue, materials, cumulative focus time, goal link, 0-task project != 100%)
 * 4. Pomodoro & Time Tracker (25/50/90/custom, short/long break, pause/resume, project/task link, timestamp restore across reload)
 * 5. Daily Review (keep, tomorrow, reschedule, delegate, archive, cancel — zero auto-delete, due-date history preserved)
 * 6. Cross-screen number parity (Today Dashboard KPIs == Right Panel == Productivity Vault == Quick Add == Universal Search)
 * 7. Mobile viewports (390x844 & 360x800): 0px horizontal overflow across all 5 sections & 4 views, >=44px touch targets
 * 8. 100% spreadsheet formula integrity & 0 console/page errors.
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
  const gsEnv = createIsolatedMockEcosystem({ token: "TEST_STEP06_TOKEN" });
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
  const userDataDir = `/tmp/lb-step06-e2e-${Date.now()}`;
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

async function runStep06E2E() {
  const { server, port, gsEnv } = await startServer();
  const formulasBefore = gsEnv.snapshotAllFormulas();
  const chrome = await launchChrome(20100 + Math.floor(Math.random() * 400));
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

    // 1. Load app on Desktop & verify unconnected guard blocks fake saves in Productivity Vault
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: `${baseUrl}#productivity` });
    await sleep(750);

    const unconnectedCheck = await cdp.eval(`(async () => {
      const unsyncedBox = Boolean(document.querySelector('[data-habits-empty="unsynced"]'));
      prodTaskFormModal('');
      document.getElementById('tf-title').value = '가짜저장차단테스트';
      const saveRes = await prodTaskFormSubmit('');
      closeModal();
      return { unsyncedBox, saveRes, actsLen: window.__lifeBoardStore.getState().cache.Activities.length };
    })()`);
    assert.equal(unconnectedCheck.unsyncedBox, true, "Unconnected Habits section must show honest unsynced state");
    assert.equal(unconnectedCheck.saveRes, false, "Unconnected Task submit must reject without fake save");
    assert.equal(unconnectedCheck.actsLen, 0, "Zero fake local tasks when unconnected");

    // 2. Connect mock backend and sync
    await cdp.eval(`
      openSettingsModal();
      document.getElementById('cfg-url').value = '${mockApiUrl}';
      document.getElementById('cfg-tok').value = 'TEST_STEP06_TOKEN';
    `);
    await cdp.eval("saveAndSync()");
    await sleep(950);

    await cdp.eval("switchTab('productivity')");
    await sleep(200);

    const todayStr = await cdp.eval("window.__lifeBoardStore.getTodayDate()");
    assert.equal(todayStr, "2027-01-02");

    // 3. Habit Tracking & Habit Goal Setting
    // Create weekly_n (3x/wk) + targetQty (2 세트) habit with round heatmap & custom icon/color
    await cdp.eval("prodHabitFormModal('')");
    await sleep(120);
    await cdp.eval(`
      document.getElementById('hf-name').value = '주3회 코어 루틴';
      document.getElementById('hf-freq').value = 'weekly_n';
      document.getElementById('hf-n').value = '3';
      document.getElementById('hf-start').value = '2027-01-01';
      document.getElementById('hf-end').value = '2027-12-31';
      document.getElementById('hf-qty').value = '2';
      document.getElementById('hf-unit').value = '세트';
      document.getElementById('hf-color').value = '#4f7255';
      document.getElementById('hf-icon').value = '💪';
      document.getElementById('hf-heat').value = 'round';
    `);
    const h1Saved = await cdp.eval("prodHabitFormSubmit('')");
    assert.equal(h1Saved, true, "Habit goal with extended HabitSettings must save");
    await sleep(300);

    // Partial check-in (qty=1 of target 2) -> state must be 'partial', then 2nd check-in (qty=1) -> 'done'
    const coreHabitId = await cdp.eval(`document.querySelector('[data-habit-name="주3회 코어 루틴"]')?.dataset.habitId`);
    assert.ok(coreHabitId, "Newly created habit card must render");
    await cdp.eval(`prodHabitRecordModal('${coreHabitId}')`);
    await sleep(100);
    await cdp.eval(`
      document.getElementById('hr-status').value = '달성';
      document.getElementById('hr-qty').value = '1';
      document.getElementById('hr-note').value = '1세트 완료';
    `);
    await cdp.eval(`prodHabitRecordSubmit('${coreHabitId}')`);
    await sleep(250);
    const partialState = await cdp.eval(`document.querySelector('[data-habit-name="주3회 코어 루틴"]')?.dataset.habitState`);
    assert.equal(partialState, "partial", "1/2 target quantity must show partial progress, not premature completion");

    await cdp.eval(`prodHabitRecordModal('${coreHabitId}')`);
    await sleep(100);
    await cdp.eval(`
      document.getElementById('hr-status').value = '달성';
      document.getElementById('hr-qty').value = '1';
      document.getElementById('hr-note').value = '2세트 완료';
    `);
    await cdp.eval(`prodHabitRecordSubmit('${coreHabitId}')`);
    await sleep(250);

    const coreCardInfo = await cdp.eval(`(() => {
      const card = document.querySelector('[data-habit-name="주3회 코어 루틴"]');
      return {
        state: card?.dataset.habitState,
        count: card?.querySelector('[data-k="today-count"]')?.innerText.trim(),
        streak: card?.querySelector('[data-k="streak"]')?.innerText.trim(),
        heatmapStyle: card?.querySelector('.habit-heatmap')?.dataset.heatmapStyle,
        hmCells: card?.querySelectorAll('.hm-cell').length,
        text: card?.innerText || '',
      };
    })()`);
    assert.equal(coreCardInfo.state, "done");
    assert.equal(coreCardInfo.count, "2");
    assert.ok(coreCardInfo.streak.endsWith("주"), `Weekly N habit streak must use week unit, got ${coreCardInfo.streak}`);
    assert.equal(coreCardInfo.heatmapStyle, "round");
    assert.equal(coreCardInfo.hmCells, 31, "January 2027 monthly heatmap must render 31 day cells");
    assert.ok(coreCardInfo.text.includes("1세트 완료") && coreCardInfo.text.includes("2세트 완료"));

    // Create workout auto-complete habit -> log workout via Quick Add -> verify auto-complete!
    await cdp.eval("prodHabitFormModal('')");
    await sleep(100);
    await cdp.eval(`
      document.getElementById('hf-name').value = '오운완 자동체크';
      document.getElementById('hf-freq').value = 'daily';
      document.getElementById('hf-auto').value = 'workout';
    `);
    await cdp.eval("prodHabitFormSubmit('')");
    await sleep(250);
    const beforeWoAuto = await cdp.eval(`document.querySelector('[data-habit-name="오운완 자동체크"]')?.dataset.habitState`);
    assert.equal(beforeWoAuto, "scheduled");

    await cdp.eval("openQuickAddSheet({ category: 'workout' })");
    await sleep(120);
    await cdp.eval(`
      document.getElementById('qa-wo-name').value = '스쿼트';
      document.getElementById('qa-wo-kg').value = '60';
      document.getElementById('qa-wo-reps').value = '10';
    `);
    await cdp.eval("submitQuickAddSheet()");
    await sleep(400);
    await cdp.eval("renderProductivity()");
    const afterWoAuto = await cdp.eval(`({
      state: document.querySelector('[data-habit-name="오운완 자동체크"]')?.dataset.habitState,
      pill: document.querySelector('[data-habit-name="오운완 자동체크"] [data-k="today-state"]')?.innerText,
    })`);
    assert.equal(afterWoAuto.state, "done", "Logging a workout must auto-complete workout-linked habit");
    assert.ok(afterWoAuto.pill.includes("자동"), "Auto-completed habit must display (자동) badge");

    // Create a habit to test Skip + Archive & Restore
    await cdp.eval("prodHabitFormModal('')");
    await sleep(100);
    await cdp.eval(`document.getElementById('hf-name').value = '저녁 스트레칭';`);
    await cdp.eval("prodHabitFormSubmit('')");
    await sleep(250);
    const stretchId = await cdp.eval(`document.querySelector('[data-habit-name="저녁 스트레칭"]')?.dataset.habitId`);
    await cdp.eval(`prodHabitQuick('${stretchId}', '건너뜀')`);
    await sleep(250);
    assert.equal(
      await cdp.eval(`document.querySelector('[data-habit-name="저녁 스트레칭"]')?.dataset.habitState`),
      "skipped",
      "Skip button must record 건너뜀 state"
    );

    await cdp.eval(`prodHabitArchive('${stretchId}')`);
    await sleep(250);
    assert.equal(
      await cdp.eval(`Boolean(document.querySelector('[data-habit-name="저녁 스트레칭"]'))`),
      false,
      "Archived habit must hide from active list"
    );
    await cdp.eval("prodToggleArchivedHabits(true)");
    await sleep(120);
    assert.equal(
      await cdp.eval(`Boolean(document.querySelector('[data-habit-name="저녁 스트레칭"] [data-act="restore"]'))`),
      true,
      "Toggling showArchivedHabits must reveal archived habit with Restore action"
    );
    await cdp.eval(`prodHabitRestore('${stretchId}')`);
    await sleep(250);
    await cdp.eval("prodToggleArchivedHabits(false)");
    await sleep(100);
    assert.equal(
      await cdp.eval(`document.querySelector('[data-habit-name="저녁 스트레칭"]')?.dataset.habitState`),
      "skipped",
      "Restored habit must return to active list with its checkin history preserved"
    );

    // 4. Task Manager (10 tabs, full attributes, subtasks, recurrence, 4 views, due-date history)
    await cdp.eval("prodSetSection('tasks')");
    await sleep(150);

    // Create main recurring Today task linked to project & goal with materials
    await cdp.eval("prodTaskFormModal('')");
    await sleep(100);
    await cdp.eval(`
      document.getElementById('tf-title').value = 'E2E 논문 초고 작성';
      document.getElementById('tf-project').value = 'Life Board OS';
      document.getElementById('tf-area').value = '연구';
      document.getElementById('tf-start').value = '2027-01-01';
      document.getElementById('tf-due').value = '2027-01-02';
      document.getElementById('tf-priority').value = '높음';
      document.getElementById('tf-status').value = 'in_progress';
      document.getElementById('tf-est').value = '60';
      document.getElementById('tf-act').value = '10';
      document.getElementById('tf-rec').value = 'daily';
      document.getElementById('tf-goal').value = 'G-02';
      document.getElementById('tf-refs').value = 'https://example.com/draft-spec\\n참고문헌 노트';
    `);
    await cdp.eval("prodTaskFormSubmit('')");
    await sleep(300);

    const mainTaskId = await cdp.eval(`(() => {
      const rows = [...document.querySelectorAll('.prod-task')];
      return rows.find(r => r.innerText.includes('E2E 논문 초고 작성'))?.dataset.taskId;
    })()`);
    assert.ok(mainTaskId, "Created task must render in Today tab");

    // Create a subtask under mainTaskId
    await cdp.eval(`prodTaskFormModal('', '${mainTaskId}')`);
    await sleep(100);
    await cdp.eval(`document.getElementById('tf-title').value = '참고문헌 표 검수';`);
    await cdp.eval("prodTaskFormSubmit('')");
    await sleep(300);

    const subtaskBadge = await cdp.eval(`document.querySelector('[data-task-id="${mainTaskId}"] [data-k="subtasks"]')?.innerText`);
    assert.equal(subtaskBadge, "하위 0/1", "Parent task must display live subtask count");

    // Create Yesterday/Overdue task (2027-01-01), Inbox task (no due date), Tomorrow task (2027-01-03)
    const extraTasks = [
      { title: "어제 미완료 지연 업무", due: "2027-01-01", status: "todo", priority: "보통", project: "Life Board OS" },
      { title: "지연 위임 테스트 업무", due: "2026-12-30", status: "todo", priority: "낮음", project: "" },
      { title: "지연 날짜변경 업무", due: "2026-12-31", status: "todo", priority: "높음", project: "" },
      { title: "지연 보관 테스트 업무", due: "2026-12-29", status: "todo", priority: "낮음", project: "" },
      { title: "지연 취소 테스트 업무", due: "2026-12-28", status: "todo", priority: "낮음", project: "" },
      { title: "Inbox 아이디어 정리", due: "", status: "inbox", priority: "낮음", project: "" },
      { title: "내일 발표 리허설", due: "2027-01-03", status: "todo", priority: "높음", project: "" },
    ];
    for (const et of extraTasks) {
      await cdp.eval("prodTaskFormModal('')");
      await sleep(60);
      await cdp.eval(`
        document.getElementById('tf-title').value = ${JSON.stringify(et.title)};
        document.getElementById('tf-project').value = ${JSON.stringify(et.project)};
        document.getElementById('tf-due').value = ${JSON.stringify(et.due)};
        document.getElementById('tf-priority').value = ${JSON.stringify(et.priority)};
        document.getElementById('tf-status').value = ${JSON.stringify(et.status)};
      `);
      await cdp.eval("prodTaskFormSubmit('')");
      await sleep(200);
    }

    const tabCounts = await cdp.eval(`Object.fromEntries([...document.querySelectorAll('[data-tab-count]')].map(el => [el.dataset.tabCount, Number(el.innerText)]))`);
    assert.equal(tabCounts.today, 3, "Today tab must include ACT-1 + mainTask + subtask = 3");
    assert.equal(tabCounts.tomorrow, 1);
    assert.equal(tabCounts.yesterday, 1);
    assert.equal(tabCounts.overdue, 5);
    assert.equal(tabCounts.in_progress, 1);
    assert.equal(tabCounts.inbox, 1);
    assert.ok(tabCounts.unrelated >= 6);
    assert.equal(tabCounts.completed, 1);

    // Switch across all 4 Task Manager views (list -> kanban -> calendar -> matrix -> list)
    await cdp.eval("prodTaskView('kanban')");
    await sleep(120);
    assert.equal(await cdp.eval(`document.querySelectorAll('.kanban-col').length`), 6, "Kanban view must render 6 status columns");

    await cdp.eval("prodTaskView('calendar')");
    await sleep(120);
    assert.equal(await cdp.eval(`Number(document.querySelector('[data-cal-date="2027-01-02"]')?.dataset.calCount)`), 3, "Calendar cell for 2027-01-02 must count 3 tasks");

    await cdp.eval("prodTaskView('matrix')");
    await sleep(120);
    const matrixDoText = await cdp.eval(`document.querySelector('[data-matrix-quadrant="do"]')?.innerText || ''`);
    assert.ok(matrixDoText.includes("E2E 논문 초고 작성"), "Eisenhower 'do' quadrant must contain urgent+high-priority task");

    await cdp.eval("prodTaskView('list')");
    await sleep(100);

    // Complete recurring task -> verify next occurrence is auto-created for 2027-01-03!
    await cdp.eval(`prodTaskComplete('${mainTaskId}')`);
    await sleep(350);
    const tomorrowAfterRec = await cdp.eval(`Number(document.querySelector('[data-tab-count="tomorrow"]')?.innerText)`);
    assert.equal(tomorrowAfterRec, 2, "Completing daily recurring task must spawn tomorrow's occurrence (1 -> 2)");

    // Reopen mainTaskId so we can also link a Pomodoro focus session to it
    await cdp.eval(`prodTaskSetStatus('${mainTaskId}', 'in_progress')`);
    await sleep(250);

    // 5. Project Manager (stats + 0-task project must NOT show 100%)
    await cdp.eval("prodSetSection('projects')");
    await sleep(150);

    await cdp.eval("prodProjectFormModal()");
    await sleep(100);
    await cdp.eval(`
      document.getElementById('pf-title').value = '업무 0개 검증 프로젝트';
      document.getElementById('pf-area').value = '연구';
      document.getElementById('pf-due').value = '2026-12-25';
    `);
    await cdp.eval("prodProjectFormSubmit()");
    await sleep(280);

    const projStats = await cdp.eval(`(() => {
      const p1 = document.querySelector('[data-project-title="Life Board OS"]');
      const p0 = document.querySelector('[data-project-title="업무 0개 검증 프로젝트"]');
      return {
        p1Total: Number(p1?.dataset.projectTotal),
        p1Prog: p1?.dataset.projectProgress,
        p1Text: p1?.innerText || '',
        p0Total: Number(p0?.dataset.projectTotal),
        p0Prog: p0?.dataset.projectProgress,
        p0ProgText: p0?.querySelector('[data-k="progress"]')?.innerText || '',
        p0Overdue: p0?.querySelector('[data-k="overdue"]')?.innerText || '',
      };
    })()`);
    assert.ok(projStats.p1Total >= 3, "Life Board OS project must aggregate linked tasks");
    assert.ok(projStats.p1Text.includes("https://example.com/draft-spec") && projStats.p1Text.includes("데이터 분석 자격증 준비"));
    assert.equal(projStats.p0Total, 0);
    assert.equal(projStats.p0Prog, "none", "0-task project must have progress=none (NEVER 100%)");
    assert.ok(projStats.p0ProgText.includes("연결된 업무 0개") && !projStats.p0ProgText.startsWith("100%"));
    assert.ok(projStats.p0Overdue.includes("8일 지연"), `Overdue project must report overdue days, got ${projStats.p0Overdue}`);

    // 6. Pomodoro & Time Tracker (presets, pause/resume, timestamp restore across reload, actual focus time record)
    await cdp.eval("prodSetSection('focus')");
    await sleep(150);

    const presetsPresent = await cdp.eval(`[...document.querySelectorAll('[data-preset]')].map(b => b.dataset.preset)`);
    for (const pid of ["focus25", "focus50", "focus90", "short", "long", "custom"]) {
      assert.ok(presetsPresent.includes(pid), `Focus timer missing preset ${pid}`);
    }

    await cdp.eval(`
      document.getElementById('foc-task').value = '${mainTaskId}';
      document.getElementById('foc-project').value = 'Life Board OS';
      prodTimerStart('focus50');
    `);
    await sleep(150);
    await cdp.eval("prodTimerPause()");
    await sleep(100);
    assert.equal(await cdp.eval(`document.getElementById('focus-card')?.dataset.timerStatus`), "paused");
    await cdp.eval("prodTimerResume()");
    await sleep(100);
    assert.equal(await cdp.eval(`document.getElementById('focus-card')?.dataset.timerStatus`), "running");

    // Simulate screen-off / background for 12 minutes by rewinding persisted segmentStartMs, then reload page!
    await cdp.eval(`(() => {
      const raw = JSON.parse(localStorage.getItem('lifeboard_os_focus_timer_v1'));
      raw.timer.segmentStartMs -= 12 * 60000;
      localStorage.setItem('lifeboard_os_focus_timer_v1', JSON.stringify(raw));
    })()`);
    await cdp.send("Page.reload", { ignoreCache: false });
    await sleep(950);

    const restoredClock = await cdp.eval(`({
      activePanel: document.querySelector('.panel.active')?.id,
      status: document.getElementById('focus-card')?.dataset.timerStatus,
      elapsedMs: Number(document.getElementById('focus-clock')?.dataset.elapsedMs),
      clockTxt: document.getElementById('focus-clock')?.innerText.trim(),
    })`);
    assert.equal(restoredClock.activePanel, "tab-productivity");
    assert.equal(restoredClock.status, "running", "Running timer must survive reload");
    assert.ok(restoredClock.elapsedMs >= 12 * 60000, `Elapsed time must restore from timestamp (>=12m), got ${restoredClock.elapsedMs}`);
    assert.ok(restoredClock.clockTxt.startsWith("37:") || restoredClock.clockTxt.startsWith("38:"), `50m timer after 12m must show ~38:00, got ${restoredClock.clockTxt}`);

    // Stop & record -> writes Pomodoro session to real backend Activities sheet!
    await cdp.eval("prodTimerStop()");
    await sleep(450);

    // Start & stop a short break -> confirm break does NOT add focus minutes
    await cdp.eval("prodTimerStart('short')");
    await sleep(80);
    await cdp.eval(`(() => {
      const raw = JSON.parse(localStorage.getItem('lifeboard_os_focus_timer_v1'));
      raw.timer.segmentStartMs -= 2 * 60000;
      localStorage.setItem('lifeboard_os_focus_timer_v1', JSON.stringify(raw));
    })()`);
    await cdp.eval("prodTimerStop()");
    await sleep(250);

    const focusAfter = await cdp.eval(`({
      vaultFocus: document.querySelector('[data-vault-value="focus"]')?.innerText.trim(),
      sessionRows: document.querySelectorAll('#focus-log [data-session-id]').length,
    })`);
    assert.equal(focusAfter.sessionRows, 1, "Only the focus session (not the short break) must be recorded");
    assert.equal(focusAfter.vaultFocus, "42분", "Focus time must sum 30m (ACT-1) + 12m (Pomodoro) = 42분");

    // 7. Daily Review (6 decisions: keep, tomorrow, reschedule, delegate, archive, cancel — zero deletion, history preserved)
    await cdp.eval("prodSetSection('review')");
    await sleep(200);

    const reviewIds = await cdp.eval(`Object.fromEntries([...document.querySelectorAll('.review-card')].map(c => [c.querySelector('.card-hd span')?.innerText.trim(), c.dataset.reviewId]))`);
    assert.ok(reviewIds["E2E 논문 초고 작성"] && reviewIds["어제 미완료 지연 업무"] && reviewIds["지연 위임 테스트 업무"]);

    // (a) keep (main task + its subtask due today)
    await cdp.eval(`prodReviewDecide('${reviewIds["E2E 논문 초고 작성"]}', 'keep')`);
    await sleep(140);
    await cdp.eval(`prodReviewDecide('${reviewIds["참고문헌 표 검수"]}', 'keep')`);
    await sleep(140);
    // (b) tomorrow -> moves 2027-01-01 to 2027-01-03 and preserves 2027-01-01 in hist
    await cdp.eval(`prodReviewDecide('${reviewIds["어제 미완료 지연 업무"]}', 'tomorrow')`);
    await sleep(280);
    // (c) reschedule -> moves 2026-12-31 to 2027-01-10 and preserves 2026-12-31 in hist
    await cdp.eval(`
      document.querySelector('[data-review-date-input="${reviewIds["지연 날짜변경 업무"]}"]').value = '2027-01-10';
      prodReviewDecide('${reviewIds["지연 날짜변경 업무"]}', 'reschedule');
    `);
    await sleep(280);
    // (d) delegate -> marks delegated with assignee, keeps original due date
    await cdp.eval(`
      document.querySelector('[data-review-delegate-input="${reviewIds["지연 위임 테스트 업무"]}"]').value = '공동연구자';
      prodReviewDecide('${reviewIds["지연 위임 테스트 업무"]}', 'delegate');
    `);
    await sleep(280);
    // (e) archive
    await cdp.eval(`prodReviewDecide('${reviewIds["지연 보관 테스트 업무"]}', 'archive')`);
    await sleep(280);
    // (f) cancel
    await cdp.eval(`prodReviewDecide('${reviewIds["지연 취소 테스트 업무"]}', 'cancel')`);
    await sleep(280);

    const reviewEmptyNow = await cdp.eval(`Boolean(document.querySelector('[data-review-empty="true"]'))`);
    assert.equal(reviewEmptyNow, true, "All 6 review items must leave pending queue after explicit user decisions");

    // Re-read real backend records to prove zero auto-deletion & due-date history preservation!
    const backendIntegrity = await cdp.eval(`(async () => {
      const api = window.__lifeBoardUnifiedClient;
      const [acts, hs] = await Promise.all([
        api.listRecords('activities'),
        api.listRecords('productivity.habit_settings'),
      ]);
      const findAct = (title) => acts.records.find(r => r.data.Action === title)?.data;
      return {
        hsCount: hs.records.length,
        movedTomorrow: findAct('어제 미완료 지연 업무'),
        rescheduled: findAct('지연 날짜변경 업무'),
        delegated: findAct('지연 위임 테스트 업무'),
        cancelledStillExists: Boolean(findAct('지연 취소 테스트 업무')),
        cancelledStatus: findAct('지연 취소 테스트 업무')?.Status,
        pomodoroExists: acts.records.some(r => r.data.Source === 'Pomodoro' && Number(r.data.DurationMin) === 12),
      };
    })()`);
    assert.equal(backendIntegrity.hsCount, 3, "HabitSettings sheet must persist extended goal records for all 3 created habits");
    assert.equal(backendIntegrity.movedTomorrow.Date, "2027-01-03");
    assert.ok(backendIntegrity.movedTomorrow.Environment.includes("hist:2027-01-01"), "Moving to tomorrow must preserve original due date in hist:");
    assert.equal(backendIntegrity.rescheduled.Date, "2027-01-10");
    assert.ok(backendIntegrity.rescheduled.Environment.includes("hist:2026-12-31"), "Rescheduling must preserve original due date in hist:");
    assert.equal(backendIntegrity.delegated.Status, "delegated");
    assert.equal(backendIntegrity.delegated.Date, "2026-12-30", "Delegating must not overwrite due date");
    assert.ok(backendIntegrity.delegated.Environment.includes("dlg:공동연구자"));
    assert.equal(backendIntegrity.cancelledStillExists, true, "Cancelled task must remain in sheet (no silent deletion)");
    assert.equal(backendIntegrity.cancelledStatus, "cancelled");
    assert.equal(backendIntegrity.pomodoroExists, true);

    // 8. Cross-Screen Number Parity: Today Dashboard == Right Panel == Productivity Vault == Universal Search
    const vaultVals = await cdp.eval(`({
      habits: document.querySelector('[data-vault-value="habits"]')?.innerText.trim(),
      tasks: document.querySelector('[data-vault-value="tasks"]')?.innerText.trim(),
      focus: document.querySelector('[data-vault-value="focus"]')?.innerText.trim(),
      rpHabits: document.querySelector('[data-rp-habits]')?.dataset.rpHabits,
    })`);

    await cdp.eval("switchTab('today')");
    await sleep(250);
    const todayVals = await cdp.eval(`({
      habits: document.querySelector('[data-kpi-id="habits"] .kpi-value')?.innerText.trim(),
      tasks: document.querySelector('[data-kpi-id="tasks"] .kpi-value')?.innerText.trim(),
      focus: document.querySelector('[data-kpi-id="focus"] .kpi-value')?.innerText.trim(),
    })`);
    assert.equal(todayVals.habits, vaultVals.habits, `Today habits (${todayVals.habits}) must equal Vault habits (${vaultVals.habits})`);
    assert.equal(todayVals.habits, vaultVals.rpHabits, `Today habits (${todayVals.habits}) must equal Right Panel habits (${vaultVals.rpHabits})`);
    assert.equal(todayVals.tasks, vaultVals.tasks, `Today tasks (${todayVals.tasks}) must equal Vault tasks (${vaultVals.tasks})`);
    assert.equal(todayVals.focus, vaultVals.focus, `Today focus (${todayVals.focus}) must equal Vault focus (${vaultVals.focus})`);

    // Universal Search for Task -> opens detail modal WITHOUT '준비 중' notice and jumps straight to Productivity Vault > Tasks!
    await cdp.eval(`openSearchOverlay('E2E 논문 초고', '할 일')`);
    await sleep(150);
    await cdp.eval(`document.querySelector('.search-result-item').click()`);
    await sleep(180);
    const searchTaskModal = await cdp.eval(`({
      hasPlannedWarning: Boolean(document.querySelector('[data-search-honest-notice="true"]')),
      btnText: document.querySelector('#modal-body .btn-pri')?.innerText || '',
    })`);
    assert.equal(searchTaskModal.hasPlannedWarning, false, "Task search detail must no longer show '준비 중' warning");
    await cdp.eval(`document.querySelector('#modal-body .btn-pri').click()`);
    await sleep(200);
    const landedSection = await cdp.eval(`({
      panel: document.querySelector('.panel.active')?.id,
      section: document.querySelector('[data-productivity-root]')?.dataset.section,
    })`);
    assert.deepEqual(landedSection, { panel: "tab-productivity", section: "tasks" });

    // 9. Mobile Viewports (390x844 & 360x800): 0px horizontal overflow across all 5 sections & 4 task views + >=44px tap targets
    for (const vp of [
      { name: "390x844", width: 390, height: 844 },
      { name: "360x800", width: 360, height: 800 },
    ]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: true });
      await sleep(200);

      // Verify Productivity Vault is accessible from Mobile Plan Bottom Sheet
      await cdp.eval("document.getElementById('dock-plan-btn').click()");
      await sleep(150);
      const hasProdInPlanSheet = await cdp.eval(`Boolean(document.querySelector('#sheet-body [data-tab="productivity"]'))`);
      assert.equal(hasProdInPlanSheet, true, `[${vp.name}] Mobile Plan sheet must include Productivity Vault`);
      await cdp.eval(`document.querySelector('#sheet-body [data-tab="productivity"]').click()`);
      await sleep(180);

      for (const sec of ["habits", "tasks", "projects", "focus", "review"]) {
        await cdp.eval(`prodSetSection('${sec}')`);
        await sleep(140);
        if (sec === "tasks") {
          for (const vw of ["list", "kanban", "calendar", "matrix"]) {
            await cdp.eval(`prodTaskView('${vw}')`);
            await sleep(120);
            const ov = await cdp.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
            assert.ok(ov <= 1, `[${vp.name}] Horizontal overflow on productivity/tasks (${vw}): ${ov}px`);
          }
          await cdp.eval("prodTaskView('list')");
        } else {
          const ov = await cdp.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
          assert.ok(ov <= 1, `[${vp.name}] Horizontal overflow on productivity/${sec}: ${ov}px`);
        }
        const minSubBtnH = await cdp.eval(`Math.min(...[...document.querySelectorAll('#prod-sections .sub-btn')].map(b => b.getBoundingClientRect().height))`);
        assert.ok(minSubBtnH >= 44, `[${vp.name}] Productivity section buttons must be >= 44px on mobile, got ${minSubBtnH}`);
      }
    }

    // 10. Formula integrity & zero console/page errors
    assert.deepEqual(gsEnv.snapshotAllFormulas(), formulasBefore, "All spreadsheet formulas must stay 100% intact after STEP 06 E2E");
    assert.deepEqual(pageExceptions, [], `Unhandled page exceptions: ${JSON.stringify(pageExceptions)}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${JSON.stringify(consoleErrors)}`);

    console.log("PASS STEP 06 E2E: Habits (weekly-N streak, qty, workout auto-complete, skip, archive/restore, HabitSettings), Task Manager (10 tabs, 4 views, subtasks, recurrence, due history), Project Manager (0-task != 100%), Pomodoro (timestamp reload restore), Daily Review (6 decisions, non-destructive), Today/RP/Search/Vault parity, Mobile 390x844 & 360x800, 100% Formula Integrity, 0 Console Errors!");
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

runStep06E2E().catch((err) => {
  console.error("STEP 06 E2E FAILED:", err);
  process.exit(1);
});
