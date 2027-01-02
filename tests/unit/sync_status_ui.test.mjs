import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../../js/state.js";
import { SYNC_STATUS, computeSyncStatus } from "../../js/sync-state.js";
import {
  flushUnifiedQueue,
  resolveConflictByServer,
  unifiedCreateRecord,
  unifiedListRecords,
  unifiedUpdateRecord,
} from "../../js/unified-client.js";
import { createIsolatedMockEcosystem } from "../helpers/mock_apps_script_runtime.mjs";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("computeSyncStatus accurately distinguishes all 9 sync statuses & lastSuccessAt", () => {
  const baseState = {
    cfg: { apiUrl: "https://script.google.com/macros/s/demo/exec", token: "tok", lastSync: "2027-01-02 10:00:00" },
    syncState: { syncing: false, lastError: "", failedSheets: [], lastSuccessAt: "2027-01-02T01:00:00.000Z", authRequired: false, partialSuccess: false },
    pendingQueue: [],
    unifiedPendingOps: [],
    conflicts: [],
  };

  // 1. 정상 (SYNCED) + 9. 마지막 성공 시각
  const synced = computeSyncStatus(baseState, { isOnline: true });
  assert.equal(synced.code, SYNC_STATUS.SYNCED);
  assert.equal(synced.label, "정상");
  assert.equal(synced.lastSuccessAt, "2027-01-02T01:00:00.000Z");

  // 2. 동기화 중 (SYNCING)
  const syncing = computeSyncStatus({ ...baseState, syncState: { ...baseState.syncState, syncing: true } }, { isOnline: true });
  assert.equal(syncing.code, SYNC_STATUS.SYNCING);
  assert.equal(syncing.label, "동기화 중");

  // 3. 부분 성공 (PARTIAL_SUCCESS)
  const partial = computeSyncStatus({ ...baseState, syncState: { ...baseState.syncState, partialSuccess: true, failedSheets: [{ sheet: "Inbox" }] } }, { isOnline: true });
  assert.equal(partial.code, SYNC_STATUS.PARTIAL_SUCCESS);
  assert.equal(partial.label, "부분 성공");

  // 4. 오프라인 (OFFLINE)
  const offline = computeSyncStatus(baseState, { isOnline: false });
  assert.equal(offline.code, SYNC_STATUS.OFFLINE);
  assert.equal(offline.label, "오프라인");

  // 5. 저장 대기 (PENDING_SAVE)
  const pending = computeSyncStatus({ ...baseState, unifiedPendingOps: [{ operationId: "op-1" }] }, { isOnline: true });
  assert.equal(pending.code, SYNC_STATUS.PENDING_SAVE);
  assert.equal(pending.label, "저장 대기");
  assert.equal(pending.pendingCount, 1);

  // 6. 인증 필요 (AUTH_REQUIRED) — missing token OR server auth error
  const unconfigured = computeSyncStatus({ ...baseState, cfg: { apiUrl: "", token: "", lastSync: "" } }, { isOnline: true });
  assert.equal(unconfigured.code, SYNC_STATUS.AUTH_REQUIRED);
  assert.equal(unconfigured.label, "인증 필요");

  const authErr = computeSyncStatus({ ...baseState, syncState: { ...baseState.syncState, authRequired: true } }, { isOnline: true });
  assert.equal(authErr.code, SYNC_STATUS.AUTH_REQUIRED);

  // 7. 충돌 발생 (CONFLICT)
  const conflict = computeSyncStatus({ ...baseState, conflicts: [{ id: "c1", sourceKey: "finance.expenses", recordId: "r1" }] }, { isOnline: true });
  assert.equal(conflict.code, SYNC_STATUS.CONFLICT);
  assert.equal(conflict.label, "충돌 발생");

  // 8. 동기화 실패 (SYNC_FAILED)
  const failed = computeSyncStatus({ ...baseState, syncState: { ...baseState.syncState, lastError: "Timeout" } }, { isOnline: true });
  assert.equal(failed.code, SYNC_STATUS.SYNC_FAILED);
  assert.equal(failed.label, "동기화 실패");
});

test("Frontend unified client handles network failure queue -> flush -> reload re-query & conflict detection", async () => {
  const mem = createMemoryStorage();
  const s = createStore(mem);
  const env = createIsolatedMockEcosystem();
  s.getState().cfg = { apiUrl: "https://mock.local/exec", token: env.token, lastSync: "" };

  const mockFetch = async (_url, init) => {
    const out = env.invokeDoPost(init.body);
    return { ok: out.ok !== false || out.status < 400, status: out.status || 200, text: async () => JSON.stringify(out) };
  };

  // 1. Network failure queues unified create operation -> PENDING_SAVE
  await assert.rejects(
    () =>
      unifiedCreateRecord(
        "finance.expenses",
        { date: "2027-01-05", merchant: "오프라인 점심", amount: 11000, budgetCategory: "식비" },
        {
          storeInstance: s,
          fetchImpl: async () => { throw new TypeError("Failed to fetch"); },
        }
      ),
    (e) => e.code === "NETWORK_ERROR"
  );
  assert.equal(s.getState().unifiedPendingOps.length, 1);
  assert.equal(computeSyncStatus(s.getState(), { isOnline: true }).code, SYNC_STATUS.PENDING_SAVE);

  // 2. Network recovers -> flushUnifiedQueue sends queued op -> SYNCED
  const flushRes = await flushUnifiedQueue({ storeInstance: s, fetchImpl: mockFetch });
  assert.equal(flushRes.length, 1);
  assert.equal(flushRes[0].ok, true);
  assert.equal(s.getState().unifiedPendingOps.length, 0);
  assert.equal(computeSyncStatus(s.getState(), { isOnline: true }).code, SYNC_STATUS.SYNCED);

  const createdRecord = flushRes[0].res.record;

  // 3. Reload store from storage & re-query server -> persisted record verified
  const reloadedStore = createStore(mem);
  reloadedStore.getState().cfg = { apiUrl: "https://mock.local/exec", token: env.token, lastSync: "" };
  const listed = await unifiedListRecords("finance.expenses", {}, { storeInstance: reloadedStore, fetchImpl: mockFetch });
  assert.ok(listed.records.some((r) => r.recordId === createdRecord.recordId && r.data.merchant === "오프라인 점심"));

  // 4. Simulate concurrent modification conflict -> status transitions to CONFLICT -> accept server clears it
  await unifiedUpdateRecord("finance.expenses", createdRecord.recordId, { amount: 12000 }, {
    storeInstance: reloadedStore,
    expectedVersion: 1,
    fetchImpl: mockFetch,
  });

  await assert.rejects(
    () =>
      unifiedUpdateRecord("finance.expenses", createdRecord.recordId, { amount: 99000 }, {
        storeInstance: reloadedStore,
        expectedVersion: 1, // stale!
        fetchImpl: mockFetch,
      }),
    (e) => e.code === "CONFLICT"
  );
  assert.equal(reloadedStore.getState().conflicts.length, 1);
  assert.equal(computeSyncStatus(reloadedStore.getState(), { isOnline: true }).code, SYNC_STATUS.CONFLICT);

  resolveConflictByServer("finance.expenses", createdRecord.recordId, { storeInstance: reloadedStore });
  assert.equal(reloadedStore.getState().conflicts.length, 0);
});
