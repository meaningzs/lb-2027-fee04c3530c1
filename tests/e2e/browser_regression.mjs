/**
 * Life Board OS — End-to-End Browser Regression Suite (Desktop + Mobile 390x844)
 * Uses Node.js built-in http + native WebSocket + headless Chrome CDP (zero npm deps).
 * Serves the app under the real GitHub Pages project subpath `/lb-2027-fee04c3530c1/`
 * and provides an isolated mock Apps Script endpoint for full CRUD & reload testing.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

function createMockDb() {
  return {
    Goals: [
      ["GoalID", "Theme", "InitialGoal_2027", "Action25", "Quarter", "TargetCount", "ActualCount", "Progress", "ProgressMode", "Reward", "ActualLifeNote", "AvgSatisfaction", "LastEmotion"],
      ["G-01", "건강", "주 3회 30분 산책", "10분 걷기", "Q1", 10, 4, 40, "AUTO", "새 운동화", "꾸준히 실천 중", "4.5", "평온"],
      ["G-02", "직업", "석사 논문 초안 완성", "서론 정리", "Q1", 8, 6, 75, "AUTO", "카페 투어", "문헌 검토 진행", "4.2", "몰입"],
    ],
    Activities: [
      ["ActID", "EmoID", "Date", "Time", "Action", "Theme", "Category", "GoalID", "DurationMin", "Status", "TimeSlot", "MoodAfter", "Satisfaction"],
      ["ACT-1", "EMO-1", "2027-01-02", "09:15", "저녁 30분 산책 완료", "건강", "건강", "G-01", 30, "completed", "아침(06~12)", "😊 뿌듯·행복", 5],
    ],
    Emotions: [
      ["EmoID", "ActID", "Date", "Time", "Thought", "ActivityAction", "Theme", "GoalID", "MoodAfter", "Satisfaction"],
      ["EMO-1", "ACT-1", "2027-01-02", "09:15", "상쾌하게 하루를 시작했다", "저녁 30분 산책 완료", "건강", "G-01", "😊 뿌듯·행복", 5],
      ["EMO-0", "", "2026-06-10", "20:00", "작년 여름 기록", "산책", "건강", "", "😌 잔잔·평온", 4],
    ],
    Interests: [["IntID", "Date", "Title"], ["INT-1", "2027-01-02", "우디 향수 시향"]],
    Projects: [["ProjID", "Name", "Status"], ["PRJ-1", "Life Board OS", "Active"]],
    Evidence: [["EvID", "GoalID", "Date", "EvidenceType", "Note"], ["EV-1", "G-01", "2027-01-02", "Log", "산책 인증"]],
    Insights: [["PeriodType", "PeriodLabel", "Summary"], ["Weekly", "2027-W01", "건강과 직업 축이 균형 있게 진행 중"]],
    Yearbook: [["Year", "Section", "Key", "Value", "ComparisonNote"], ["2027", "Highlight", "Top Theme", "건강", "전년 대비 증가"]],
    Inbox: [["InboxID", "Date", "RawText"], ["INB-1", "2027-01-02", "저녁 30분 산책 완료"]],
    Routing: [["Rule", "Target"], ["산책", "건강"]],
    "Sync Log": [["Timestamp", "Action"], ["2027-01-02 09:15", "capture"]],
    Reflection: [["RefID", "Year", "EntryType", "Key", "Kw1", "Kw2", "Kw3", "EventTitle", "Emotion", "Category", "Note", "StorySentence"], ["R-1", "2027", "MONTHLY", "1", "시작", "건강", "집중", "새해 계획 수립", "기대", "성장", "", ""]],
    VisionBoard: [["Year", "Version", "IsLatest", "KeepMe", "NewMe", "TasteKeywordsJSON", "ReverseRoutinesJSON", "NextHabitJSON", "ChangeSummary", "ChangeReason", "NextFocus"], ["2027", 1, "TRUE", "꾸준한 기록", "더 건강한 나", '["미니멀","우디","차분"]', '["야식 대신 산책"]', '{"title":"아침 물 한 잔"}', "", "", "체력 회복"]],
    VisionPhotos: [["Year", "ItemType", "SlotOrDate", "TitleOrDesc", "Reason", "RepeatElement", "URLOrHabitDone", "DriveFileID"], ["2027", "DAILY_LOG", "2027-01-02", "오늘도 건강하게 시작해서 감사하다", "물 마시기", "", "TRUE", ""]],
    MeTracking: [],
    habits: [{ id: "H-1", name: "물 마시기", cycle: "매일", target: 30, anchor: "기상 직후", total: 12, streak: 4, status: "진행 중" }],
    habitHistory: [{ date: "2027-01-02", habit: "물 마시기", status: "달성" }],
    planner: {
      title: "유민의 의상 플래너",
      tab: "7일 코디 플래너",
      values: [["요일", "상의", "하의", "아우터"], ["월", "니트", "슬랙스", "코트"], ["화", "셔츠", "데님", "자켓"]],
      merges: [],
      columnWidths: [80, 120, 120, 120],
      backgrounds: [["#f3f4f6", "#f3f4f6", "#f3f4f6", "#f3f4f6"], ["#ffffff", "#ffffff", "#ffffff", "#ffffff"], ["#ffffff", "#ffffff", "#ffffff", "#ffffff"]],
      fontColors: [[], [], []],
      fontWeights: [["bold", "bold", "bold", "bold"], [], []],
      alignments: [["center", "left", "left", "left"], [], []],
    },
  };
}

function startServer() {
  const db = createMockDb();
  const capturedIds = new Set();

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, "http://127.0.0.1");

    // Isolated mock Apps Script endpoint
    if (reqUrl.pathname === "/mock-apps-script/exec" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Access-Control-Allow-Origin", "*");
        let payload;
        try {
          payload = JSON.parse(body);
        } catch {
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
          return;
        }
        if (payload.token !== "TEST_MOCK_TOKEN") {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "Unauthorized token" }));
          return;
        }
        const mode = payload.mode;
        if (mode === "read") {
          res.end(JSON.stringify({ ok: true, rows: db[payload.sheet] || [] }));
          return;
        }
        if (mode === "habit_list") {
          res.end(JSON.stringify({ ok: true, habits: db.habits }));
          return;
        }
        if (mode === "habit_history") {
          res.end(JSON.stringify({ ok: true, history: db.habitHistory }));
          return;
        }
        if (mode === "planner_read") {
          res.end(JSON.stringify({ ok: true, ...db.planner }));
          return;
        }
        if (mode === "mandalart_years") {
          res.end(JSON.stringify({ ok: true, currentYear: "2027", years: ["2026", "2027"] }));
          return;
        }
        if (mode === "capture") {
          if (payload.requestId && capturedIds.has(payload.requestId)) {
            res.end(JSON.stringify({ ok: true, duplicated: true }));
            return;
          }
          if (payload.requestId) capturedIds.add(payload.requestId);
          const idNum = db.Activities.length;
          const actId = `ACT-${idNum + 1}`;
          const emoId = `EMO-${idNum + 1}`;
          const dt = (payload.meta && payload.meta.date) || "2027-01-02";
          const tm = (payload.meta && payload.meta.time) || "10:30";
          const theme = (payload.meta && payload.meta.theme) || "직업";
          db.Activities.push([actId, emoId, dt, tm, payload.rawText, theme, theme, (payload.meta && payload.meta.goalId) || "", (payload.meta && payload.meta.durationMin) || 30, "completed", "아침(06~12)", (payload.meta && payload.meta.moodAfter) || "😊 뿌듯·행복", (payload.meta && payload.meta.satisfaction) || 4]);
          db.Emotions.push([emoId, actId, dt, tm, (payload.meta && payload.meta.thought) || payload.rawText, payload.rawText, theme, "", (payload.meta && payload.meta.moodAfter) || "😊 뿌듯·행복", (payload.meta && payload.meta.satisfaction) || 4]);
          res.end(JSON.stringify({ ok: true, inboxId: `INB-${idNum + 1}`, routes: ["Activities", "Emotions"] }));
          return;
        }
        if (mode === "save_daily_log") {
          db.VisionPhotos.push([payload.year || "2027", "DAILY_LOG", payload.date, payload.oneLine, payload.habitTitle || "", "", payload.habitDone ? "TRUE" : "FALSE", ""]);
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }

    // Serve static files ONLY under GitHub Pages subpath `/lb-2027-fee04c3530c1/`
    if (!reqUrl.pathname.startsWith(SUBPATH)) {
      res.statusCode = 404;
      res.end("Not found outside subpath");
      return;
    }
    let relPath = reqUrl.pathname.slice(SUBPATH.length) || "/";
    if (relPath === "/") relPath = "/index.html";
    const fullPath = path.join(REPO_ROOT, decodeURIComponent(relPath));
    if (!fullPath.startsWith(REPO_ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.statusCode = 404;
      res.end("404 Not Found: " + relPath);
      return;
    }
    const ext = path.extname(fullPath);
    res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
    res.end(fs.readFileSync(fullPath));
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port, db });
    });
  });
}

async function launchChrome(debugPort) {
  const userDataDir = `/tmp/lb-e2e-chrome-${Date.now()}`;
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
        if (page && page.webSocketDebuggerUrl) {
          return { proc, wsUrl: page.webSocketDebuggerUrl, userDataDir };
        }
      }
    } catch {
      // Wait for Chrome CDP
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill("SIGKILL");
  throw new Error("Failed to launch headless Chrome CDP");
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
      if (res.exceptionDetails) {
        throw new Error(`JS Exception: ${JSON.stringify(res.exceptionDetails)}`);
      }
      return res.result ? res.result.value : undefined;
    },
    close() {
      ws.close();
    },
  };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runE2E() {
  const { server, port } = await startServer();
  const debugPort = 19222 + Math.floor(Math.random() * 1000);
  const chrome = await launchChrome(debugPort);
  const cdp = createCdpClient(chrome.wsUrl);
  const consoleErrors = [];
  const pageExceptions = [];
  const failedRequests = [];

  try {
    await cdp.ready;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    cdp.on("Runtime.exceptionThrown", (p) => pageExceptions.push(p.exceptionDetails?.text || JSON.stringify(p)));
    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") consoleErrors.push(p.args.map((a) => a.value || a.description).join(" "));
    });
    cdp.on("Network.responseReceived", (p) => {
      if (p.response.status >= 400 && !p.response.url.includes("fonts.googleapis")) {
        failedRequests.push(`${p.response.status} ${p.response.url}`);
      }
    });

    const baseUrl = `http://127.0.0.1:${port}${SUBPATH}/`;
    const mockApiUrl = `http://127.0.0.1:${port}/mock-apps-script/exec`;

    // 1. Desktop viewport (1280x800) under GitHub Pages subpath
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: baseUrl });
    await sleep(800);

    const title = await cdp.eval("document.title");
    assert.equal(title, "Life Board 2027");

    // 2. Verify SW registration
    const swStatus = await cdp.eval(`navigator.serviceWorker.getRegistrations().then(r => r.map(x => x.scope))`);
    assert.ok(swStatus.some((s) => s.includes(SUBPATH)), `SW should register under ${SUBPATH}, got ${JSON.stringify(swStatus)}`);

    // 3. Verify all 11 tabs exist in desktop navigation (including Manage & Settings!)
    const desktopTabs = await cdp.eval(`[...document.querySelectorAll('#main-tabs .tab-btn, #sub-tabs .tab-btn')].map(b => b.dataset.tab)`);
    for (const tab of ["today", "me", "mandalart", "insights", "yearbook", "reflection", "vision", "office", "planner", "manage", "settings"]) {
      assert.ok(desktopTabs.includes(tab), `Desktop nav missing tab: ${tab}`);
    }

    // 4. Configure mock API via Settings modal & verify form validation first
    await cdp.eval("openSettingsModal()");
    await sleep(150);
    await cdp.eval(`document.getElementById('cfg-url').value = 'bad-url'; document.getElementById('cfg-tok').value = '12';`);
    const invalidSave = await cdp.eval("saveAndSync()");
    assert.equal(invalidSave, false, "Invalid config should be rejected by validation");

    await cdp.eval(`document.getElementById('cfg-url').value = '${mockApiUrl}'; document.getElementById('cfg-tok').value = 'TEST_MOCK_TOKEN';`);
    const validSave = await cdp.eval("saveAndSync()");
    assert.equal(validSave, true, "Valid mock API config should save and sync");
    await sleep(700);

    const syncedGoals = await cdp.eval("window.__lifeBoardStore.getState().cache.Goals.length");
    assert.equal(syncedGoals, 2, "Mock sync should load 2 goals");

    // 5. Capture input -> save -> verify persisted in mock backend & visible after reload
    await cdp.eval(`document.getElementById('cap-input').value = 'E2E 회귀 테스트 기록'; submitCapture();`);
    await sleep(700);
    const actCountBeforeReload = await cdp.eval("window.__lifeBoardStore.getState().cache.Activities.length");
    assert.equal(actCountBeforeReload, 2, "Capture should increment Activities to 2");

    // 6. Visit every single screen on Desktop & verify zero errors + specific STEP 01 bug fixes
    for (const tab of ["today", "me", "mandalart", "insights", "yearbook", "reflection", "vision", "office", "planner", "manage", "settings"]) {
      await cdp.eval(`switchTab('${tab}')`);
      await sleep(260);
      const activeId = await cdp.eval(`document.querySelector('.panel.active')?.id`);
      assert.equal(activeId, `tab-${tab}`, `Expected active panel tab-${tab}`);
      const hasContent = await cdp.eval(`document.getElementById('tab-${tab}').innerText.trim().length > 10`);
      assert.ok(hasContent, `Panel tab-${tab} should render non-empty content`);

      // Verify #tab-indicator hides on sub-tabs (STEP 01 TM-03 fix)
      if (!["today", "me", "mandalart"].includes(tab)) {
        const indOpacity = await cdp.eval(`getComputedStyle(document.getElementById('tab-indicator')).opacity`);
        assert.equal(indOpacity, "0", `#tab-indicator must hide on sub-tab ${tab}`);
      }

      // Verify Insights 3-axis radar SVG text is not clipped (STEP 01 TM-07 fix)
      if (tab === "insights") {
        const radarCheck = await cdp.eval(`(() => {
          const svg = document.querySelector('#tab-insights svg[role="img"]');
          const texts = [...svg.querySelectorAll('text')].map(t => {
            const b = t.getBBox();
            return { text: t.textContent, bbox: { x: b.x, y: b.y, width: b.width, height: b.height } };
          });
          const vb = svg.viewBox.baseVal;
          return { vbWidth: vb.width, vbHeight: vb.height, texts };
        })()`);
        const mandaText = radarCheck.texts.find((t) => t.text.includes("Mandalart"));
        assert.ok(mandaText, "Radar must contain Mandalart label");
        assert.ok(mandaText.bbox.width > 0, "Mandalart label bbox must have positive width");
        assert.ok(mandaText.bbox.x >= 0 && mandaText.bbox.x + mandaText.bbox.width <= radarCheck.vbWidth + 1, `Mandalart label clipped: ${JSON.stringify(mandaText)} vs vb ${radarCheck.vbWidth}`);
      }

      // Verify Yearbook monthly poster filters by yearbookYear (STEP 01 TM-08 fix)
      if (tab === "yearbook") {
        const posterJun = await cdp.eval(`document.querySelectorAll('#tab-yearbook .poster')[5].innerText`);
        assert.ok(posterJun.includes("기록 0건"), `2027 Yearbook June poster should exclude 2026 emotion: ${posterJun}`);
      }
    }

    // 7. Test Module Enable/Disable toggle in Settings
    await cdp.eval(`switchTab('settings')`);
    await sleep(150);
    await cdp.eval(`toggleModuleFlag('office', false)`);
    await sleep(150);
    const tabsWithoutOffice = await cdp.eval(`[...document.querySelectorAll('#sub-tabs .tab-btn')].map(b => b.dataset.tab)`);
    assert.ok(!tabsWithoutOffice.includes("office"), "Disabled office module should be hidden from nav");
    await cdp.eval(`toggleModuleFlag('office', true)`);
    await sleep(150);

    // 8. Test Offline bar visibility (STEP 01 TM-06 fix)
    await cdp.eval(`document.getElementById('offline-bar').classList.add('show')`);
    const offlineDisplay = await cdp.eval(`getComputedStyle(document.getElementById('offline-bar')).display`);
    assert.equal(offlineDisplay, "block", "#offline-bar.show must render display:block");
    await cdp.eval(`document.getElementById('offline-bar').classList.remove('show')`);

    // 9. Test Browser Back/Forward + Reload persistence
    await cdp.eval(`switchTab('me'); switchTab('vision');`);
    await sleep(150);
    assert.equal(await cdp.eval("location.hash"), "#vision");
    await cdp.eval("history.back()");
    await sleep(250);
    assert.equal(await cdp.eval("location.hash"), "#me");
    assert.equal(await cdp.eval("document.querySelector('.panel.active').id"), "tab-me");

    // Reload page and confirm tab + captured record persist
    await cdp.send("Page.reload", { ignoreCache: false });
    await sleep(700);
    assert.equal(await cdp.eval("document.querySelector('.panel.active').id"), "tab-me", "Reload should keep active #me tab");
    const hasCapturedInMe = await cdp.eval(`document.getElementById('tab-me').innerText.includes('E2E 회귀 테스트 기록')`);
    assert.ok(hasCapturedInMe, "Captured record should persist after reload and appear in Me tab");

    // 10. Test widget.html -> ./#vision deep link (STEP 01 TM-05 fix)
    await cdp.send("Page.navigate", { url: `${baseUrl}widget.html` });
    await sleep(500);
    const widgetTitle = await cdp.eval("document.title");
    assert.ok(widgetTitle.includes("하루 한 줄"));
    await cdp.eval(`document.getElementById('vision-link').click()`);
    await sleep(700);
    assert.equal(await cdp.eval("location.hash"), "#vision");
    assert.equal(await cdp.eval("document.querySelector('.panel.active').id"), "tab-vision", "widget.html ./#vision link must land directly on Vision tab");

    // 11. Mobile Viewport (390x844) verification: no horizontal overflow, bottom dock + more menu + all 11 tabs
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(250);
    const dockDisplay = await cdp.eval(`getComputedStyle(document.getElementById('bottom-dock')).display`);
    assert.equal(dockDisplay, "grid", "Mobile bottom dock must be visible");

    for (const tab of ["today", "me", "mandalart", "insights", "yearbook", "reflection", "vision", "office", "planner", "manage", "settings"]) {
      await cdp.eval(`switchTab('${tab}')`);
      await sleep(150);
      const overflow = await cdp.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      assert.ok(overflow <= 1, `Mobile horizontal overflow on tab ${tab}: ${overflow}px`);
    }

    assert.deepEqual(pageExceptions, [], `Unhandled page exceptions: ${JSON.stringify(pageExceptions)}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${JSON.stringify(consoleErrors)}`);
    assert.deepEqual(failedRequests, [], `Failed network requests: ${JSON.stringify(failedRequests)}`);

    console.log("PASS: All Desktop (1280x800), Mobile (390x844), Subpath, PWA SW, Router Back/Reload, Widget Deeplink, Mock API CRUD, and STEP 01 Bug Regression checks passed with 0 console errors!");
  } finally {
    cdp.close();
    chrome.proc.kill("SIGKILL");
    server.close();
    await sleep(150);
    try {
      fs.rmSync(chrome.userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Best-effort temp profile cleanup
    }
  }
}

runE2E().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
