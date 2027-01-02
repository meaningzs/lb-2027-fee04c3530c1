import test from "node:test";
import assert from "node:assert/strict";
import { AppError, apiPost, readSheet, rowsToObjects } from "../../js/api.js";
import { createStore } from "../../js/state.js";
import { configureSyncHooks, sendCapture, syncAllSheets } from "../../js/sync.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("rowsToObjects converts Apps Script sheet matrix and skips blank rows", () => {
  const rows = [
    ["GoalID", "Theme", "Progress"],
    ["G1", "건강", 50],
    ["", "", ""],
    ["G2", "직업", 100],
  ];
  assert.deepEqual(rowsToObjects(rows), [
    { GoalID: "G1", Theme: "건강", Progress: 50 },
    { GoalID: "G2", Theme: "직업", Progress: 100 },
  ]);
});

test("apiPost handles missing config, invalid JSON, and API errors with AppError", async () => {
  const s = createStore(createMemoryStorage());
  await assert.rejects(
    () => apiPost({ mode: "read", sheet: "Goals" }, { storeInstance: s, openModalOnMissing: false }),
    (err) => err instanceof AppError && err.code === "CONFIG_MISSING"
  );

  s.getState().cfg = { apiUrl: "https://script.google.com/macros/s/test/exec", token: "tok123", lastSync: "" };

  await assert.rejects(
    () =>
      apiPost(
        { mode: "read", sheet: "Goals" },
        {
          storeInstance: s,
          fetchImpl: async () => ({ ok: true, status: 200, text: async () => "NOT_JSON" }),
        }
      ),
    (err) => err instanceof AppError && err.code === "PARSE_ERROR"
  );

  await assert.rejects(
    () =>
      apiPost(
        { mode: "read", sheet: "Goals" },
        {
          storeInstance: s,
          fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: false, error: "Invalid token" }) }),
        }
      ),
    (err) => err instanceof AppError && err.code === "API_ERROR" && err.message === "Invalid token"
  );
});

test("sendCapture queues on failure and clears queue on retry success, readSheet persists cache", async () => {
  const mem = createMemoryStorage();
  const s = createStore(mem);
  s.getState().cfg = { apiUrl: "http://127.0.0.1:9999/exec", token: "test-tok", lastSync: "" };

  const toasts = [];
  configureSyncHooks({
    render: () => {},
    renderTab: () => {},
    toast: (m) => toasts.push(m),
    openSettingsModal: () => {},
    showSkeleton: () => {},
    openGoalModal: () => {},
  });

  // 1. Failure queues record
  const failRes = await sendCapture("테스트 산책 30분", "PWA", { theme: "건강" }, null, {
    storeInstance: s,
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.queued, true);
  assert.equal(s.getState().pendingQueue.length, 1);

  const reqId = s.getState().pendingQueue[0].requestId;

  // 2. Retry succeeds and removes item from queue + refreshes cache
  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.mode === "capture") {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, inboxId: "INB-1", routes: ["Activities", "Emotions"] }),
      };
    }
    if (body.mode === "read" && body.sheet === "Goals") {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, rows: [["GoalID", "Theme", "InitialGoal_2027", "Progress"], ["G1", "건강", "산책", 25]] }),
      };
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: true, rows: [], habits: [], history: [] }),
    };
  };

  const okRes = await sendCapture("테스트 산책 30분", "PWA", { theme: "건강" }, reqId, {
    storeInstance: s,
    fetchImpl: mockFetch,
  });
  assert.equal(okRes.ok, true);
  assert.equal(s.getState().pendingQueue.length, 0);
  assert.equal(s.getState().cache.Goals.length, 1);

  // 3. Full sync works cleanly with mock backend
  const syncRes = await syncAllSheets(true, { storeInstance: s, fetchImpl: mockFetch });
  assert.equal(syncRes.ok, true);
  assert.equal(syncRes.failedSheets.length, 0);

  // 4. Reloading from storage restores cached Goals
  const sReloaded = createStore(mem);
  assert.equal(sReloaded.getState().cache.Goals.length, 1);
  assert.equal(sReloaded.getState().cache.Goals[0].GoalID, "G1");
});
