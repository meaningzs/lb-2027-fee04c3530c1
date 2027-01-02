/**
 * Life Board OS — Unified Multi-Spreadsheet API Client (STEP 03)
 *
 * Implements client methods for all 12 standardized Apps Script endpoints:
 *   bootstrap, listRecords, getRecord, createRecord, updateRecord,
 *   archiveRecord, restoreRecord, getChanges, getDashboardSummary,
 *   batchRead, batchWrite, getSyncStatus.
 *
 * Guarantees:
 * - Client-side allowlist pre-check via `js/data-registry.js` (defense in depth; server is authoritative)
 * - Automatic UUID `operationId` generation for idempotent retries
 * - Optimistic concurrency conflict capture (`CONFLICT` -> `state.conflicts`)
 * - Auth failure detection (`AUTH_ERROR` -> `state.syncState.authRequired`)
 * - Offline/network write failure queueing (`state.unifiedPendingOps`) & replay
 */

import { AppError, apiPost, normalizeError } from "./api.js";
import { assertAllowedSource, getDataSource, validateWritePayload } from "./data-registry.js";
import { store } from "./state.js";
import { formatDateTime, genUUID } from "./utils.js";

function syncLegacyMirrors(storeInstance, sourceKey, { fullReplace = false, upsertRecord = null, removedRecord = null } = {}) {
  const state = storeInstance.getState();
  const src = getDataSource(sourceKey);
  const recs = state.unifiedCache[sourceKey];
  if (!src || !Array.isArray(recs)) return;

  if (src.legacySheetName && Array.isArray(state.cache[src.legacySheetName])) {
    const pkField = src.primaryKey;
    if (fullReplace) {
      state.cache[src.legacySheetName] = recs.map((r) => ({ ...(r.data || {}) }));
    } else if (upsertRecord && upsertRecord.data) {
      const list = [...state.cache[src.legacySheetName]];
      const pkVal = pkField && upsertRecord.data[pkField] ? String(upsertRecord.data[pkField]) : "";
      const idx = pkVal ? list.findIndex((row) => String(row[pkField] || "") === pkVal) : -1;
      if (idx >= 0) list[idx] = { ...list[idx], ...upsertRecord.data };
      else list.push({ ...upsertRecord.data });
      state.cache[src.legacySheetName] = list;
    } else if (removedRecord && removedRecord.data) {
      const pkVal = pkField && removedRecord.data[pkField] ? String(removedRecord.data[pkField]) : "";
      if (pkVal) {
        state.cache[src.legacySheetName] = state.cache[src.legacySheetName].filter(
          (row) => String(row[pkField] || "") !== pkVal
        );
      } else {
        state.cache[src.legacySheetName] = recs.map((r) => ({ ...(r.data || {}) }));
      }
    }
    storeInstance.saveCache();
  }

  if (sourceKey === "health.habits") {
    state.habitState.habits = recs.map((r) => {
      const d = r.data || {};
      return {
        recordId: r.recordId,
        id: d.habitId || r.recordId,
        name: d.habitName || "",
        type: d.habitType || "",
        cycle: d.cycle || "매일",
        target: d.targetCount || 0,
        identity: d.identity || "",
        anchor: d.anchorRoutine || "",
        status: d.status || "진행 중",
        total: d.cumulativeCount || 0,
        streak: d.streakCount || 0,
        resilience: d.resilienceRate || 0,
      };
    });
    state.habitState.loaded = true;
    state.habitState.error = "";
  }

  if (sourceKey === "health.checkins") {
    state.habitState.history = recs.map((r) => {
      const d = r.data || {};
      return {
        recordId: r.recordId,
        id: d.checkinId || r.recordId,
        date: String(d.date || "").slice(0, 10),
        habit: d.habitName || "",
        status: d.status || "",
        memo: d.memo || "",
      };
    });
    state.habitState.loaded = true;
  }
}

function markSuccess(storeInstance, sourceKeys = [], serverTime = null) {
  const state = storeInstance.getState();
  const ts = serverTime || new Date().toISOString();
  state.syncState.authRequired = false;
  state.syncState.lastError = "";
  state.syncState.lastSuccessAt = ts;
  state.cfg.lastSync = formatDateTime(new Date(ts));
  for (const sk of sourceKeys) {
    state.sourceSyncMap[sk] = {
      ...(state.sourceSyncMap[sk] || {}),
      lastSyncAt: ts,
      status: "SYNCED",
      error: "",
    };
  }
  storeInstance.saveCfg();
  storeInstance.saveSyncMeta();
}

function handleApiError(storeInstance, err, context = {}) {
  const normalized = normalizeError(err);
  const state = storeInstance.getState();

  if (normalized.code === "AUTH_ERROR" || normalized.status === 401 || normalized.status === 403) {
    if (normalized.code === "AUTH_ERROR" || normalized.status === 401) {
      state.syncState.authRequired = true;
    }
  }

  if (normalized.code === "CONFLICT" || normalized.status === 409) {
    const conflictEntry = {
      id: genUUID(),
      detectedAt: new Date().toISOString(),
      sourceKey: context.sourceKey || (normalized.data && normalized.data.sourceKey) || "",
      recordId: context.recordId || (normalized.data && normalized.data.recordId) || "",
      expectedVersion: normalized.data ? normalized.data.expectedVersion : context.expectedVersion,
      currentVersion: normalized.data ? normalized.data.currentVersion : null,
      currentRecord: normalized.data ? normalized.data.currentRecord : null,
      attemptedData: context.data || null,
      message: normalized.message,
    };
    state.conflicts = [
      conflictEntry,
      ...state.conflicts.filter(
        (c) => !(c.sourceKey === conflictEntry.sourceKey && c.recordId === conflictEntry.recordId)
      ),
    ];
    storeInstance.saveConflicts();
  }

  state.syncState.lastError = normalized.message;
  storeInstance.saveSyncMeta();
  return normalized;
}

function queueUnifiedWrite(storeInstance, opPayload, errorMsg) {
  const state = storeInstance.getState();
  const opId = opPayload.operationId || genUUID();
  if (!state.unifiedPendingOps.some((x) => x.operationId === opId)) {
    state.unifiedPendingOps.unshift({
      ...opPayload,
      operationId: opId,
      error: errorMsg || "",
      queuedAt: new Date().toISOString(),
    });
    storeInstance.saveUnifiedQueue();
  }
  return opId;
}

export async function unifiedBootstrap(sources = null, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  if (Array.isArray(sources)) {
    sources.forEach((sk) => assertAllowedSource(sk));
  }
  state.syncState.syncing = true;
  try {
    const res = await apiPost(
      { action: "bootstrap", sources: sources || undefined, includeArchived: Boolean(opts.includeArchived) },
      opts
    );
    const syncedKeys = [];
    const failed = [];
    for (const [sk, entry] of Object.entries(res.sources || {})) {
      if (entry && entry.ok) {
        state.unifiedCache[sk] = entry.records || [];
        syncedKeys.push(sk);
        state.sourceSyncMap[sk] = {
          lastSyncAt: entry.lastSyncAt || res.serverTime,
          status: "SYNCED",
          count: entry.count || (entry.records ? entry.records.length : 0),
          error: "",
        };
      } else {
        failed.push({ sheet: sk, error: (entry && entry.error) || "읽기 실패" });
        state.sourceSyncMap[sk] = {
          ...(state.sourceSyncMap[sk] || {}),
          status: "SYNC_FAILED",
          error: (entry && entry.error) || "읽기 실패",
        };
      }
    }
    state.syncState.failedSheets = failed;
    state.syncState.partialSuccess = failed.length > 0 && syncedKeys.length > 0;
    storeInstance.saveUnifiedCache();
    if (syncedKeys.length > 0) {
      markSuccess(storeInstance, syncedKeys, res.serverTime);
      if (failed.length > 0) state.syncState.partialSuccess = true;
    }
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err);
  } finally {
    state.syncState.syncing = false;
  }
}

export async function unifiedListRecords(sourceKey, params = {}, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  assertAllowedSource(sourceKey);
  try {
    const res = await apiPost(
      {
        action: "listRecords",
        sourceKey,
        filters: params.filters || undefined,
        includeArchived: Boolean(params.includeArchived),
        limit: params.limit,
        offset: params.offset,
      },
      opts
    );
    const state = storeInstance.getState();
    if (!params.filters && !params.includeArchived) {
      state.unifiedCache[sourceKey] = [...(res.records || [])];
      storeInstance.saveUnifiedCache();
      syncLegacyMirrors(storeInstance, sourceKey, { fullReplace: true });
    }
    state.sourceSyncMap[sourceKey] = {
      lastSyncAt: res.lastSyncAt || new Date().toISOString(),
      status: "SYNCED",
      count: (res.records || []).length,
      error: "",
    };
    markSuccess(storeInstance, [sourceKey], res.lastSyncAt);
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err, { sourceKey });
  }
}

export async function unifiedGetRecord(sourceKey, recordId, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  assertAllowedSource(sourceKey);
  try {
    return await apiPost({ action: "getRecord", sourceKey, recordId }, opts);
  } catch (err) {
    throw handleApiError(storeInstance, err, { sourceKey, recordId });
  }
}

export async function unifiedCreateRecord(sourceKey, data, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const cleanData = validateWritePayload(sourceKey, data);
  const operationId = opts.operationId || genUUID();
  const payload = { action: "createRecord", sourceKey, data: cleanData, operationId };

  try {
    const res = await apiPost(payload, opts);
    const state = storeInstance.getState();
    state.unifiedPendingOps = state.unifiedPendingOps.filter((x) => x.operationId !== operationId);
    storeInstance.saveUnifiedQueue();
    if (res.record) {
      const list = [...(state.unifiedCache[sourceKey] || [])];
      const idx = list.findIndex((r) => r.recordId === res.record.recordId);
      if (idx >= 0) list[idx] = res.record;
      else list.push(res.record);
      state.unifiedCache[sourceKey] = list;
      storeInstance.saveUnifiedCache();
      syncLegacyMirrors(storeInstance, sourceKey, { upsertRecord: res.record });
    }
    markSuccess(storeInstance, [sourceKey], res.record && res.record.updatedAt);
    return res;
  } catch (err) {
    const normalized = handleApiError(storeInstance, err, { sourceKey, data: cleanData });
    if (opts.queueOnNetworkError !== false && normalized.retryable) {
      queueUnifiedWrite(storeInstance, payload, normalized.message);
    }
    throw normalized;
  }
}

export async function unifiedUpdateRecord(sourceKey, recordId, data, { expectedVersion, operationId, ...opts } = {}) {
  const storeInstance = opts.storeInstance || store;
  const cleanData = validateWritePayload(sourceKey, data);
  const opId = operationId || genUUID();
  const payload = {
    action: "updateRecord",
    sourceKey,
    recordId,
    data: cleanData,
    expectedVersion,
    operationId: opId,
  };

  try {
    const res = await apiPost(payload, opts);
    const state = storeInstance.getState();
    state.unifiedPendingOps = state.unifiedPendingOps.filter((x) => x.operationId !== opId);
    storeInstance.saveUnifiedQueue();
    if (res.record) {
      const list = [...(state.unifiedCache[sourceKey] || [])];
      const idx = list.findIndex((r) => r.recordId === res.record.recordId);
      if (idx >= 0) list[idx] = res.record;
      else list.push(res.record);
      state.unifiedCache[sourceKey] = list;
      storeInstance.saveUnifiedCache();
      syncLegacyMirrors(storeInstance, sourceKey, { upsertRecord: res.record });
    }
    // Clear any resolved conflict for this record
    state.conflicts = state.conflicts.filter((c) => !(c.sourceKey === sourceKey && c.recordId === recordId));
    storeInstance.saveConflicts();
    markSuccess(storeInstance, [sourceKey], res.record && res.record.updatedAt);
    return res;
  } catch (err) {
    const normalized = handleApiError(storeInstance, err, { sourceKey, recordId, data: cleanData, expectedVersion });
    if (opts.queueOnNetworkError !== false && normalized.retryable) {
      queueUnifiedWrite(storeInstance, payload, normalized.message);
    }
    throw normalized;
  }
}

export async function unifiedArchiveRecord(sourceKey, recordId, { expectedVersion, operationId, ...opts } = {}) {
  const storeInstance = opts.storeInstance || store;
  assertAllowedSource(sourceKey, { requireWritable: true });
  const opId = operationId || genUUID();
  const payload = { action: "archiveRecord", sourceKey, recordId, expectedVersion, operationId: opId };

  try {
    const res = await apiPost(payload, opts);
    const state = storeInstance.getState();
    const prevRec = (state.unifiedCache[sourceKey] || []).find((r) => r.recordId === recordId) || res.record || null;
    state.unifiedCache[sourceKey] = (state.unifiedCache[sourceKey] || []).filter((r) => r.recordId !== recordId);
    storeInstance.saveUnifiedCache();
    syncLegacyMirrors(storeInstance, sourceKey, { removedRecord: prevRec });
    markSuccess(storeInstance, [sourceKey], res.record && res.record.updatedAt);
    return res;
  } catch (err) {
    const normalized = handleApiError(storeInstance, err, { sourceKey, recordId, expectedVersion });
    if (opts.queueOnNetworkError !== false && normalized.retryable) {
      queueUnifiedWrite(storeInstance, payload, normalized.message);
    }
    throw normalized;
  }
}

export async function unifiedRestoreRecord(sourceKey, recordId, { expectedVersion, operationId, ...opts } = {}) {
  const storeInstance = opts.storeInstance || store;
  assertAllowedSource(sourceKey, { requireWritable: true });
  const opId = operationId || genUUID();
  const payload = { action: "restoreRecord", sourceKey, recordId, expectedVersion, operationId: opId };

  try {
    const res = await apiPost(payload, opts);
    const state = storeInstance.getState();
    if (res.record) {
      const list = [...(state.unifiedCache[sourceKey] || [])];
      if (!list.some((r) => r.recordId === res.record.recordId)) {
        list.push(res.record);
        state.unifiedCache[sourceKey] = list;
        storeInstance.saveUnifiedCache();
      }
      syncLegacyMirrors(storeInstance, sourceKey, { upsertRecord: res.record });
    }
    markSuccess(storeInstance, [sourceKey], res.record && res.record.updatedAt);
    return res;
  } catch (err) {
    const normalized = handleApiError(storeInstance, err, { sourceKey, recordId, expectedVersion });
    if (opts.queueOnNetworkError !== false && normalized.retryable) {
      queueUnifiedWrite(storeInstance, payload, normalized.message);
    }
    throw normalized;
  }
}

export async function unifiedGetChanges({ since = null, sources = null } = {}, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  if (Array.isArray(sources)) sources.forEach((sk) => assertAllowedSource(sk));
  try {
    const res = await apiPost({ action: "getChanges", since, sources }, opts);
    markSuccess(storeInstance, [], res.nextCursor);
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err);
  }
}

export async function unifiedGetDashboardSummary(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  try {
    const res = await apiPost({ action: "getDashboardSummary" }, opts);
    if (res.status === "PARTIAL_SUCCESS") {
      storeInstance.getState().syncState.partialSuccess = true;
    }
    markSuccess(storeInstance, [], res.summary && res.summary.generatedAt);
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err);
  }
}

export async function unifiedBatchRead(requests = [], opts = {}) {
  const storeInstance = opts.storeInstance || store;
  requests.forEach((r) => assertAllowedSource(r.sourceKey));
  try {
    const res = await apiPost({ action: "batchRead", requests }, opts);
    const state = storeInstance.getState();
    const okKeys = [];
    const failed = [];
    for (const item of res.results || []) {
      if (item.ok && item.result) {
        state.unifiedCache[item.sourceKey] = item.result.records || [];
        okKeys.push(item.sourceKey);
        state.sourceSyncMap[item.sourceKey] = {
          lastSyncAt: item.result.lastSyncAt || new Date().toISOString(),
          status: "SYNCED",
          count: (item.result.records || []).length,
          error: "",
        };
        syncLegacyMirrors(storeInstance, item.sourceKey, { fullReplace: true });
      } else {
        failed.push({ sheet: item.sourceKey, error: item.error || "읽기 실패" });
      }
    }
    if (!opts.preserveFailedSheets) {
      state.syncState.failedSheets = failed;
      state.syncState.partialSuccess = failed.length > 0 && okKeys.length > 0;
    }
    storeInstance.saveUnifiedCache();
    if (okKeys.length > 0) markSuccess(storeInstance, okKeys);
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err);
  }
}

export async function unifiedBatchWrite(operations = [], { atomic = false, ...opts } = {}) {
  const storeInstance = opts.storeInstance || store;
  const prepared = operations.map((op) => {
    assertAllowedSource(op.sourceKey, { requireWritable: true });
    if (op.data) validateWritePayload(op.sourceKey, op.data);
    return { ...op, operationId: op.operationId || genUUID() };
  });

  try {
    const res = await apiPost({ action: "batchWrite", operations: prepared, atomic }, opts);
    const state = storeInstance.getState();
    const failed = [];
    for (const item of res.results || []) {
      if (!item.ok) {
        failed.push({ sheet: item.sourceKey, error: item.error || "쓰기 실패" });
        if (item.code === "CONFLICT") {
          handleApiError(
            storeInstance,
            new AppError(item.error, { code: "CONFLICT", status: 409, data: item.extra }),
            { sourceKey: item.sourceKey }
          );
        }
      }
    }
    state.syncState.failedSheets = failed;
    state.syncState.partialSuccess = res.status === "PARTIAL_SUCCESS";
    if (res.succeededCount > 0) markSuccess(storeInstance, []);
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err);
  }
}

export async function unifiedGetSyncStatus(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  try {
    const res = await apiPost({ action: "getSyncStatus", logLimit: opts.logLimit || 15 }, opts);
    const state = storeInstance.getState();
    for (const src of res.sources || []) {
      state.sourceSyncMap[src.sourceKey] = {
        ...(state.sourceSyncMap[src.sourceKey] || {}),
        lastSyncAt: src.lastSyncAt || (state.sourceSyncMap[src.sourceKey] && state.sourceSyncMap[src.sourceKey].lastSyncAt) || null,
        configured: src.configured,
        enabled: src.enabled,
      };
    }
    storeInstance.saveSyncMeta();
    return res;
  } catch (err) {
    throw handleApiError(storeInstance, err);
  }
}

export async function flushUnifiedQueue(opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const items = [...storeInstance.getState().unifiedPendingOps];
  const results = [];
  for (const op of items) {
    try {
      let res;
      if (op.action === "createRecord") {
        res = await unifiedCreateRecord(op.sourceKey, op.data, { ...opts, operationId: op.operationId, queueOnNetworkError: false });
      } else if (op.action === "updateRecord") {
        res = await unifiedUpdateRecord(op.sourceKey, op.recordId, op.data, {
          ...opts,
          expectedVersion: op.expectedVersion,
          operationId: op.operationId,
          queueOnNetworkError: false,
        });
      } else if (op.action === "archiveRecord") {
        res = await unifiedArchiveRecord(op.sourceKey, op.recordId, {
          ...opts,
          expectedVersion: op.expectedVersion,
          operationId: op.operationId,
          queueOnNetworkError: false,
        });
      } else if (op.action === "restoreRecord") {
        res = await unifiedRestoreRecord(op.sourceKey, op.recordId, {
          ...opts,
          expectedVersion: op.expectedVersion,
          operationId: op.operationId,
          queueOnNetworkError: false,
        });
      }
      results.push({ ok: true, operationId: op.operationId, res });
    } catch (err) {
      results.push({ ok: false, operationId: op.operationId, error: normalizeError(err).message });
    }
  }
  return results;
}

export function resolveConflictByServer(sourceKey, recordId, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const state = storeInstance.getState();
  const conflict = state.conflicts.find((c) => c.sourceKey === sourceKey && c.recordId === recordId);
  if (conflict && conflict.currentRecord) {
    const list = state.unifiedCache[sourceKey] || [];
    const idx = list.findIndex((r) => r.recordId === recordId);
    if (idx >= 0) list[idx] = conflict.currentRecord;
    else list.push(conflict.currentRecord);
    state.unifiedCache[sourceKey] = list;
    storeInstance.saveUnifiedCache();
  }
  state.conflicts = state.conflicts.filter((c) => !(c.sourceKey === sourceKey && c.recordId === recordId));
  if (state.conflicts.length === 0) {
    state.syncState.lastError = "";
    storeInstance.saveSyncMeta();
  }
  storeInstance.saveConflicts();
  return true;
}
