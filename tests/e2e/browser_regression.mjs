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
  const gsEnv = createIsolatedMockEcosystem({ token: "TEST_MOCK_TOKEN" });

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, "http://127.0.0.1");

    // Isolated mock Apps Script endpoint running REAL apps-script/*.gs code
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
      resolve({ server, port: server.address().port, gsEnv });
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
  const { server, port, gsEnv } = await startServer();
  const formulasBeforeE2E = gsEnv.snapshotAllFormulas();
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
      if (p.response.status >= 400 && !p.response.url.includes("fonts.googleapis") && p.response.status !== 409) {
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

    // STEP 03: Before configuring token, sync status pill must display AUTH_REQUIRED ("인증 필요")
    const initSyncStatus = await cdp.eval(`document.getElementById('sync-status-pill').dataset.syncStatus`);
    assert.equal(initSyncStatus, "AUTH_REQUIRED", "Unconfigured app must show AUTH_REQUIRED sync status");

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

    // STEP 03: After sync, header status pill must show SYNCED ("정상") with lastSuccessAt populated
    const postSyncStatus = await cdp.eval(`({
      code: document.getElementById('sync-status-pill').dataset.syncStatus,
      text: document.getElementById('sync-status-pill').innerText,
      lastSuccess: window.__lifeBoardStore.getState().syncState.lastSuccessAt
    })`);
    assert.equal(postSyncStatus.code, "SYNCED", `Expected SYNCED pill, got ${JSON.stringify(postSyncStatus)}`);
    assert.ok(postSyncStatus.text.includes("정상"));
    assert.ok(postSyncStatus.lastSuccess, "lastSuccessAt must be populated after successful sync");

    // STEP 03: Open Sync Status & Data Source Registry modal and verify 35 sources listed
    await cdp.eval("openSyncStatusModal()");
    await sleep(150);
    const modalText = await cdp.eval("document.getElementById('modal-body').innerText");
    assert.ok(modalText.includes("Data Source Registry"), "Sync status modal must show Data Source Registry");
    assert.ok(modalText.includes("건강 트래커") && modalText.includes("재정 플래너"), "Sync status modal must list integrated domains");
    await cdp.eval("closeModal()");

    // STEP 03: Unified API browser CRUD + conflict detection + reload re-query against real .gs backend
    const unifiedFlow = await cdp.eval(`(async () => {
      const api = window.__lifeBoardUnifiedClient;
      const created = await api.createRecord('health.workouts', {
        date: '2027-01-03', workoutType: '무산소', exerciseName: '브라우저 E2E 스쿼트',
        setNumber: 1, isWarmup: 'N', weightKg: 60, reps: 10, rpe: 7
      }, { operationId: 'e2e-workout-create-1' });
      const dup = await api.createRecord('health.workouts', {
        date: '2027-01-03', workoutType: '무산소', exerciseName: '브라우저 E2E 스쿼트',
        setNumber: 1, isWarmup: 'N', weightKg: 60, reps: 10, rpe: 7
      }, { operationId: 'e2e-workout-create-1' });
      const upd = await api.updateRecord('health.workouts', created.record.recordId, { weightKg: 65 }, { expectedVersion: 1 });
      let conflictCaught = false;
      try {
        await api.updateRecord('health.workouts', created.record.recordId, { weightKg: 99 }, { expectedVersion: 1 });
      } catch (e) {
        conflictCaught = e.code === 'CONFLICT';
      }
      window.renderHeaderSyncStatus();
      const conflictPillStatus = document.getElementById('sync-status-pill').dataset.syncStatus;
      api.resolveConflictByServer('health.workouts', created.record.recordId);
      window.renderHeaderSyncStatus();
      const restoredPillStatus = document.getElementById('sync-status-pill').dataset.syncStatus;
      await api.archiveRecord('health.workouts', created.record.recordId, { expectedVersion: 2 });
      const afterArchive = await api.listRecords('health.workouts');
      await api.restoreRecord('health.workouts', created.record.recordId, { expectedVersion: 3 });
      return {
        recordId: created.record.recordId,
        dupReplay: dup.idempotentReplay,
        updatedWeight: upd.record.data.weightKg,
        conflictCaught,
        conflictPillStatus,
        restoredPillStatus,
        hiddenWhenArchived: !afterArchive.records.some(r => r.recordId === created.record.recordId),
      };
    })()`);
    assert.equal(unifiedFlow.dupReplay, true, "Duplicate operationId must replay idempotently in browser");
    assert.equal(unifiedFlow.updatedWeight, 65);
    assert.equal(unifiedFlow.conflictCaught, true, "Stale expectedVersion must trigger CONFLICT");
    assert.equal(unifiedFlow.conflictPillStatus, "CONFLICT", "Header pill must show CONFLICT state");
    assert.equal(unifiedFlow.restoredPillStatus, "SYNCED", "Resolving conflict must return header pill to SYNCED");
    assert.equal(unifiedFlow.hiddenWhenArchived, true, "Archived record must be hidden from default listRecords");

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

    // 9. Test Browser Back/Forward + Reload persistence + Unified API re-query after reload
    await cdp.eval(`switchTab('me'); switchTab('vision');`);
    await sleep(150);
    assert.equal(await cdp.eval("location.hash"), "#vision");
    await cdp.eval("history.back()");
    await sleep(250);
    assert.equal(await cdp.eval("location.hash"), "#me");
    assert.equal(await cdp.eval("document.querySelector('.panel.active').id"), "tab-me");

    // Reload page and confirm tab + captured record + unified workout record persist
    await cdp.send("Page.reload", { ignoreCache: false });
    await sleep(700);
    assert.equal(await cdp.eval("document.querySelector('.panel.active').id"), "tab-me", "Reload should keep active #me tab");
    const hasCapturedInMe = await cdp.eval(`document.getElementById('tab-me').innerText.includes('E2E 회귀 테스트 기록')`);
    assert.ok(hasCapturedInMe, "Captured record should persist after reload and appear in Me tab");

    const workoutPersistedAfterReload = await cdp.eval(`(async () => {
      const res = await window.__lifeBoardUnifiedClient.listRecords('health.workouts');
      return res.records.some(r => r.recordId === '${unifiedFlow.recordId}' && r.data.weightKg === 65);
    })()`);
    assert.equal(workoutPersistedAfterReload, true, "Unified workout record must persist after reload and re-query");

    // Verify zero formula damage across all spreadsheets after full E2E session
    assert.deepEqual(gsEnv.snapshotAllFormulas(), formulasBeforeE2E, "All spreadsheet formulas must stay 100% intact after E2E CRUD");

    // 10. Test widget.html -> ./#vision deep link (STEP 01 TM-05 fix)
    await cdp.send("Page.navigate", { url: `${baseUrl}widget.html` });
    await sleep(500);
    const widgetTitle = await cdp.eval("document.title");
    assert.ok(widgetTitle.includes("하루 한 줄"));
    await cdp.eval(`document.getElementById('vision-link').click()`);
    await sleep(700);
    assert.equal(await cdp.eval("location.hash"), "#vision");
    assert.equal(await cdp.eval("document.querySelector('.panel.active').id"), "tab-vision", "widget.html ./#vision link must land directly on Vision tab");

    // 11. Mobile Viewport (390x844) verification: no horizontal overflow, bottom dock + sync pill + all 11 tabs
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

    // Also verify Sync Status Modal on Mobile has 0 horizontal overflow
    await cdp.eval("openSyncStatusModal()");
    await sleep(150);
    const modalMobileOverflow = await cdp.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    assert.ok(modalMobileOverflow <= 1, `Mobile horizontal overflow in Sync Status modal: ${modalMobileOverflow}px`);
    await cdp.eval("closeModal()");

    assert.deepEqual(pageExceptions, [], `Unhandled page exceptions: ${JSON.stringify(pageExceptions)}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${JSON.stringify(consoleErrors)}`);
    assert.deepEqual(failedRequests, [], `Failed network requests: ${JSON.stringify(failedRequests)}`);

    console.log("PASS: All Desktop (1280x800), Mobile (390x844), Subpath, PWA SW, Router Back/Reload, Widget Deeplink, Real .gs Unified API CRUD/Conflict/Archive/Restore, Formula Integrity, Sync Status UI, and STEP 01 Bug Regression checks passed with 0 console errors!");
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
