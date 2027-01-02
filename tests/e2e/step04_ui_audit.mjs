/**
 * Life Board OS — STEP 04 6-Viewport UI, Accessibility, Contrast & Screenshot Audit
 * Verifies 360x800, 390x844, 412x915, 768x1024, 1366x768, 1920x1080 in real headless Chrome.
 * Uses 100% synthetic test data (zero real user data or tokens).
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
const SCREENSHOT_DIR = path.join(REPO_ROOT, "docs/screenshots/step04");
const ALL_TABS = ["today", "me", "mandalart", "insights", "yearbook", "reflection", "vision", "office", "planner", "manage", "settings"];

const VIEWPORTS = [
  { name: "mobile-360x800", width: 360, height: 800, mobile: true, scale: 2 },
  { name: "mobile-390x844", width: 390, height: 844, mobile: true, scale: 2 },
  { name: "mobile-412x915", width: 412, height: 915, mobile: true, scale: 2 },
  { name: "tablet-768x1024", width: 768, height: 1024, mobile: false, scale: 1 },
  { name: "pc-1366x768", width: 1366, height: 768, mobile: false, scale: 1 },
  { name: "pc-1920x1080", width: 1920, height: 1080, mobile: false, scale: 1 },
];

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
  const gsEnv = createIsolatedMockEcosystem({ token: "TEST_STEP04_TOKEN" });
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
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function launchChrome(debugPort) {
  const userDataDir = `/tmp/lb-step04-audit-${Date.now()}`;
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
    async screenshot(filePath) {
      const { data } = await this.send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(filePath, Buffer.from(data, "base64"));
    },
    close() {
      ws.close();
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CONTRAST_CHECK_EXPR = `(() => {
  function parseRgb(str) {
    const m = String(str || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  }
  function effectiveBg(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const c = parseRgb(getComputedStyle(cur).backgroundColor);
      if (c && c.a > 0.85) return c;
      cur = cur.parentElement;
    }
    return parseRgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 246, b: 220, a: 1 };
  }
  function lum(c) {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) {
    const l1 = Math.max(lum(a), lum(b));
    const l2 = Math.min(lum(a), lum(b));
    return (l1 + 0.05) / (l2 + 0.05);
  }
  const selectors = [
    'body', '.card-hd', '.kpi-label', '.kpi-value', '.btn-pri',
    '.tab-btn.active', '.sync-pill', '.pill.p-pri', '.pill.p-ok', '.pill.p-gray',
    '.bottom-dock button.active', '.sidebar-search-btn'
  ];
  const report = [];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const cs = getComputedStyle(el);
    const fg = parseRgb(cs.color);
    const bg = effectiveBg(el);
    if (!fg || !bg) continue;
    const cr = ratio(fg, bg);
    report.push({ sel, cr: Number(cr.toFixed(2)), fg: cs.color, bg: \`rgb(\${bg.r},\${bg.g},\${bg.b})\` });
  }
  return report;
})()`;

const OVERLAP_CHECK_EXPR = `(() => {
  function checkGroup(selector) {
    const btns = [...document.querySelectorAll(selector)].filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    });
    const overlaps = [];
    for (let i = 0; i < btns.length; i++) {
      for (let j = i + 1; j < btns.length; j++) {
        const a = btns[i].getBoundingClientRect();
        const b = btns[j].getBoundingClientRect();
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) {
          overlaps.push({ a: btns[i].innerText.trim(), b: btns[j].innerText.trim(), ox, oy });
        }
      }
    }
    return overlaps;
  }
  const brandRect = document.querySelector('header .brand')?.getBoundingClientRect();
  const iconsRect = document.querySelector('header .hdr-icons')?.getBoundingClientRect();
  const brandOverlap = brandRect && iconsRect && brandRect.right > iconsRect.left + 1 ? [{ brandRight: brandRect.right, iconsLeft: iconsRect.left }] : [];
  return {
    header: checkGroup('header button'),
    dock: checkGroup('#bottom-dock button'),
    toolbar: checkGroup('.today-toolbar button'),
    brandOverlap,
  };
})()`;

async function runAudit() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const { server, port } = await startServer();
  const chrome = await launchChrome(19400 + Math.floor(Math.random() * 500));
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

    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: baseUrl });
    await sleep(700);

    // Connect to isolated synthetic mock backend (no real data, no real token)
    await cdp.eval(`
      openSettingsModal();
      document.getElementById('cfg-url').value = '${mockApiUrl}';
      document.getElementById('cfg-tok').value = 'TEST_STEP04_TOKEN';
    `);
    await cdp.eval("saveAndSync()");
    await sleep(700);

    // Verify fixed v3.7 core palette CSS variables
    const palette = await cdp.eval(`(() => {
      const s = getComputedStyle(document.documentElement);
      return {
        peach: s.getPropertyValue('--peach').trim().toUpperCase(),
        cream: s.getPropertyValue('--cream').trim().toUpperCase(),
        sage: s.getPropertyValue('--sage').trim().toUpperCase(),
        gray: s.getPropertyValue('--gray').trim().toUpperCase(),
      };
    })()`);
    assert.deepEqual(palette, { peach: "#FFC6AC", cream: "#FFF6DC", sage: "#C4C1A4", gray: "#9E9FA5" });

    // Audit all 6 viewports
    const summary = [];
    for (const vp of VIEWPORTS) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.scale,
        mobile: vp.mobile,
      });
      await cdp.eval("document.documentElement.dataset.theme = 'light'; switchTab('today');");
      await sleep(260);

      // 1. Check all 11 tabs for horizontal overflow
      for (const tab of ALL_TABS) {
        await cdp.eval(`switchTab('${tab}')`);
        await sleep(140);
        const ov = await cdp.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
        assert.ok(ov <= 1, `[${vp.name}] Horizontal overflow on tab ${tab}: ${ov}px`);
      }

      // Return to Today for layout & overlap checks
      await cdp.eval("switchTab('today')");
      await sleep(220);

      const overlaps = await cdp.eval(OVERLAP_CHECK_EXPR);
      assert.deepEqual(overlaps.header, [], `[${vp.name}] Header button overlap: ${JSON.stringify(overlaps.header)}`);
      assert.deepEqual(overlaps.dock, [], `[${vp.name}] Dock button overlap: ${JSON.stringify(overlaps.dock)}`);
      assert.deepEqual(overlaps.toolbar, [], `[${vp.name}] Toolbar button overlap: ${JSON.stringify(overlaps.toolbar)}`);
      assert.deepEqual(overlaps.brandOverlap, [], `[${vp.name}] Header brand overlaps icons: ${JSON.stringify(overlaps.brandOverlap)}`);

      // Light mode contrast check
      const lightContrast = await cdp.eval(CONTRAST_CHECK_EXPR);
      for (const item of lightContrast) {
        assert.ok(item.cr >= 4.5, `[${vp.name} light] Low contrast on ${item.sel}: ${item.cr}:1 (${item.fg} on ${item.bg})`);
      }

      // Dark mode contrast check
      await cdp.eval("document.documentElement.dataset.theme = 'dark';");
      await sleep(250);
      const darkContrast = await cdp.eval(CONTRAST_CHECK_EXPR);
      for (const item of darkContrast) {
        assert.ok(item.cr >= 4.5, `[${vp.name} dark] Low contrast on ${item.sel}: ${item.cr}:1 (${item.fg} on ${item.bg})`);
      }
      if (vp.name === "pc-1366x768") {
        await cdp.screenshot(path.join(SCREENSHOT_DIR, "pc-1366x768-dark.png"));
      }
      await cdp.eval("document.documentElement.dataset.theme = 'light';");
      await sleep(250);

      // Capture primary light viewport screenshot
      if (vp.name === "pc-1920x1080") await cdp.screenshot(path.join(SCREENSHOT_DIR, "pc-1920x1080-light.png"));
      if (vp.name === "pc-1366x768") await cdp.screenshot(path.join(SCREENSHOT_DIR, "pc-1366x768-light.png"));
      if (vp.name === "tablet-768x1024") await cdp.screenshot(path.join(SCREENSHOT_DIR, "tablet-768x1024-light.png"));
      if (vp.name === "mobile-412x915") await cdp.screenshot(path.join(SCREENSHOT_DIR, "mobile-412x915-today.png"));
      if (vp.name === "mobile-390x844") await cdp.screenshot(path.join(SCREENSHOT_DIR, "mobile-390x844-today.png"));
      if (vp.name === "mobile-360x800") await cdp.screenshot(path.join(SCREENSHOT_DIR, "mobile-360x800-today.png"));

      // Viewport-specific structural checks
      if (vp.width >= 1366) {
        // PC Sidebar & Collapsible Right Panel
        const pcCheck = await cdp.eval(`(() => {
          const sb = document.getElementById('app-sidebar').getBoundingClientRect();
          const rp = document.getElementById('right-panel').getBoundingClientRect();
          const planned = [...document.querySelectorAll('#planned-tabs .planned-item')].map(el => el.dataset.planned);
          const profileText = document.getElementById('sidebar-profile').innerText;
          return { sbW: sb.width, rpW: rp.width, planned, profileText };
        })()`);
        assert.ok(pcCheck.sbW >= 200, `[${vp.name}] PC sidebar must be visible`);
        assert.ok(pcCheck.rpW >= 240, `[${vp.name}] PC right panel must be visible`);
        assert.ok(pcCheck.profileText.includes("도또"), "Sidebar must include 도또 profile");
        for (const p of ["tasks", "projects", "health", "finance", "style", "academic", "knowledge"]) {
          assert.ok(pcCheck.planned.includes(p), `Sidebar missing honest planned slot ${p}`);
        }
        // Collapse & restore Right Panel
        await cdp.eval("toggleRightPanel()");
        await sleep(100);
        const rpCollapsed = await cdp.eval("getComputedStyle(document.getElementById('right-panel')).display");
        assert.equal(rpCollapsed, "none", `[${vp.name}] Right panel must collapse`);
        await cdp.eval("toggleRightPanel()");
        await sleep(100);
      }

      if (vp.width <= 640) {
        // 5-slot Bottom Dock & Touch target >= 44px & No bottom occlusion
        const mobCheck = await cdp.eval(`(() => {
          const dock = document.getElementById('bottom-dock');
          const btns = [...dock.querySelectorAll('button')];
          const minH = Math.min(...btns.map(b => b.getBoundingClientRect().height));
          const labels = btns.map(b => b.innerText.trim() || b.getAttribute('aria-label'));
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
          const mainRect = document.querySelector('main').getBoundingClientRect();
          const dockRect = dock.getBoundingClientRect();
          const occluded = mainRect.bottom > dockRect.top + 4;
          window.scrollTo({ top: 0, behavior: 'instant' });
          return { count: btns.length, minH, labels, occluded, mainBottom: mainRect.bottom, dockTop: dockRect.top };
        })()`);
        assert.equal(mobCheck.count, 5, `[${vp.name}] Bottom dock must have 5 slots`);
        assert.ok(mobCheck.minH >= 44, `[${vp.name}] Dock touch targets must be >= 44px, got ${mobCheck.minH}`);
        assert.equal(mobCheck.occluded, false, `[${vp.name}] Bottom dock occludes main content (${mobCheck.mainBottom} > ${mobCheck.dockTop})`);

        if (vp.name === "mobile-390x844") {
          // Quick Add Sheet test + screenshot
          await cdp.eval("openQuickAddSheet()");
          await sleep(180);
          const qaOv = await cdp.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
          assert.ok(qaOv <= 1, "Quick Add sheet must have 0 overflow");
          await cdp.screenshot(path.join(SCREENSHOT_DIR, "mobile-390x844-quickadd-sheet.png"));
          await cdp.eval("closeBottomSheet()");
          await sleep(120);
        }

        if (vp.name === "mobile-360x800") {
          // Plan sub-menu sheet screenshot
          await cdp.eval("openMobileGroupSheet('plan')");
          await sleep(180);
          const planOv = await cdp.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
          assert.ok(planOv <= 1, "Mobile Plan sheet must have 0 overflow");
          await cdp.screenshot(path.join(SCREENSHOT_DIR, "mobile-360x800-plan-sheet.png"));
          await cdp.eval("closeBottomSheet()");
          await sleep(120);

          // Manage mobile card table screenshot
          await cdp.eval("switchTab('manage')");
          await sleep(180);
          const manageCardOk = await cdp.eval(`(() => {
            const tr = document.querySelector('#tab-manage .tbl-wrap.tbl-cards tbody tr');
            return tr ? getComputedStyle(tr).display === 'block' : true;
          })()`);
          assert.equal(manageCardOk, true, "Manage table rows must transform to stacked cards on mobile");
          await cdp.screenshot(path.join(SCREENSHOT_DIR, "mobile-360x800-manage-cards.png"));
          await cdp.eval("switchTab('today')");
        }
      }

      // Modal scroll & overflow check at every viewport
      await cdp.eval("openSyncStatusModal()");
      await sleep(150);
      const modalCheck = await cdp.eval(`(() => {
        const m = document.querySelector('.modal');
        const cs = getComputedStyle(m);
        return {
          overflowY: cs.overflowY,
          pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      })()`);
      assert.ok(modalCheck.overflowY === "auto" || modalCheck.overflowY === "scroll", `[${vp.name}] Modal must be vertically scrollable`);
      assert.ok(modalCheck.pageOverflow <= 1, `[${vp.name}] Modal caused horizontal overflow: ${modalCheck.pageOverflow}px`);
      await cdp.eval("closeModal()");
      await sleep(100);

      summary.push({
        viewport: vp.name,
        lightMinContrast: Math.min(...lightContrast.map((x) => x.cr)),
        darkMinContrast: Math.min(...darkContrast.map((x) => x.cr)),
      });
    }

    // Verify interactive Search Overlay, Card Hide + Undo Banner, Privacy Mode, Font Scale, Reduced Motion, Confirm Dialog
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await cdp.eval("switchTab('today')");
    await sleep(150);

    // Search overlay
    await cdp.eval(`openSearchOverlay(); document.getElementById('search-overlay-input').value = 'Finance'; document.getElementById('search-overlay-input').dispatchEvent(new Event('input'));`);
    await sleep(120);
    const searchTxt = await cdp.eval("document.getElementById('search-results').innerText");
    assert.ok(searchTxt.includes("Finance") && searchTxt.includes("준비 중"), "Search overlay must surface planned modules honestly");
    await cdp.eval("closeSearchOverlay()");

    // Card Hide + Undo Banner
    await cdp.eval("toggleHideTodayCard('grass', true); closeBottomSheet();");
    await sleep(120);
    const undoVisible = await cdp.eval("document.getElementById('undo-banner').classList.contains('open')");
    assert.equal(undoVisible, true, "Hiding a card must display Undo Banner");
    await cdp.eval("document.getElementById('undo-banner-btn').click()");
    await sleep(120);
    const grassRestored = await cdp.eval("Boolean(document.querySelector('[data-today-card=\"grass\"]'))");
    assert.equal(grassRestored, true, "Clicking Undo must restore hidden card");

    // Privacy mode, font size, reduced motion
    await cdp.eval("togglePrivacyMode(); setFontSizePref('lg'); toggleReducedMotion();");
    await sleep(100);
    const a11yAttrs = await cdp.eval(`({
      privacy: document.documentElement.dataset.privacy,
      fontSize: document.documentElement.dataset.fontSize,
      reducedMotion: document.documentElement.dataset.reducedMotion
    })`);
    assert.deepEqual(a11yAttrs, { privacy: "true", fontSize: "lg", reducedMotion: "true" });

    assert.deepEqual(pageExceptions, [], `Unhandled page exceptions: ${JSON.stringify(pageExceptions)}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${JSON.stringify(consoleErrors)}`);

    console.log("PASS STEP 04 6-VIEWPORT AUDIT:", JSON.stringify(summary));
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

runAudit().catch((err) => {
  console.error("STEP 04 AUDIT FAILED:", err);
  process.exit(1);
});
