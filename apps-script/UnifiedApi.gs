/**
 * Life Board OS — Unified Multi-Spreadsheet API Handlers (Google Apps Script, V8)
 *
 * Implements all 12 standardized actions:
 *   1. bootstrap
 *   2. listRecords
 *   3. getRecord
 *   4. createRecord
 *   5. updateRecord
 *   6. archiveRecord
 *   7. restoreRecord
 *   8. getChanges
 *   9. getDashboardSummary
 *  10. batchRead
 *  11. batchWrite
 *  12. getSyncStatus
 *
 * Security Invariants:
 * - Every action validates `sourceKey` against the server-side registry allowlist.
 * - Arbitrary spreadsheetId, sheetName, or A1 ranges from clients are rejected with 403.
 * - Only explicitly allowed fields are returned or accepted.
 * - All write operations acquire `LockService.getScriptLock()`, enforce `operationId` idempotency,
 *   detect concurrent edits via `expectedVersion`, protect formula columns/cells, and log to `_LB_OP_LOG`.
 */

var LB_API_VERSION = "4.0.0";

function lbReadMatrixSummarySource_(src) {
  var sheet = lbOpenSourceSheet_(src);
  var now = lbNowIso_();
  var records = [];

  if (src.sourceKey === "mandalart2026.summary") {
    var lastRow = Math.min(sheet.getLastRow(), 20);
    if (lastRow >= src.dataStartRow) {
      var vals = sheet.getRange(src.dataStartRow, 2, lastRow - src.dataStartRow + 1, 5).getValues();
      for (var i = 0; i < vals.length; i++) {
        var row = vals[i];
        var theme = String(row[0] || "").trim();
        if (!theme) continue;
        records.push({
          recordId: "m2026-sum-" + (i + 1),
          sourceKey: src.sourceKey,
          primaryKey: theme,
          rowNumber: src.dataStartRow + i,
          version: 1,
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
          data: {
            theme: theme,
            avgRate: row[1] === "" ? 0 : Number(row[1]),
            scoredCount: row[2] === "" ? 0 : Number(row[2]),
            achievedCount: row[3] === "" ? 0 : Number(row[3]),
            needsEvidenceCount: row[4] === "" ? 0 : Number(row[4])
          }
        });
      }
    }
    return records;
  }

  if (src.sourceKey === "mandalart2026.heatmap") {
    // 9x9 heatmap labels at B5:J13 and scores at L5:T13
    var labelGrid = sheet.getRange(5, 2, 9, 9).getValues();
    var scoreGrid = sheet.getRange(5, 12, 9, 9).getValues();
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var coord = "R" + (r + 1) + "C" + (c + 1);
        records.push({
          recordId: "m2026-hm-" + coord,
          sourceKey: src.sourceKey,
          primaryKey: coord,
          rowNumber: 5 + r,
          version: 1,
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
          data: {
            cellCoord: coord,
            rowIndex: r + 1,
            colIndex: c + 1,
            label: String(labelGrid[r][c] || ""),
            score: scoreGrid[r][c] === "" ? null : Number(scoreGrid[r][c])
          }
        });
      }
    }
    return records;
  }

  return lbReadSourceRecords_(src, { includeArchived: false });
}

function lbReadAnyAllowedSource_(src, opts) {
  opts = opts || {};
  var records;
  var extra = {};
  if (src.kind === "doc" && src.sourceKey === "masterplan2027.goals") {
    var parsed = lbReadMasterPlanSource_(src);
    records = parsed.records;
    extra.isTemplateDocument = parsed.isTemplateDocument;
    extra.templateMarkers = parsed.templateMarkers;
  } else if (src.kind === "sheet_matrix") {
    records = lbReadMatrixSummarySource_(src);
  } else {
    records = lbReadSourceRecords_(src, opts);
  }
  var syncedAt = lbNowIso_();
  lbSetSourceLastSyncAt_(src.sourceKey, syncedAt);
  return { records: records, lastSyncAt: syncedAt, extra: extra };
}

function lbApplyFiltersAndPaging_(records, payload) {
  var filters = payload && payload.filters && typeof payload.filters === "object" ? payload.filters : null;
  var filtered = records;

  if (filters) {
    var fKeys = Object.keys(filters);
    filtered = records.filter(function (rec) {
      for (var i = 0; i < fKeys.length; i++) {
        var fk = fKeys[i];
        var want = filters[fk];
        if (want === undefined || want === null || want === "") continue;
        var actual = rec.data && rec.data[fk] !== undefined ? rec.data[fk] : rec[fk];
        if (String(actual) !== String(want)) return false;
      }
      return true;
    });
  }

  var total = filtered.length;
  var offset = Math.max(0, Number((payload && payload.offset) || 0));
  var limit = payload && payload.limit ? Math.max(1, Math.min(1000, Number(payload.limit))) : total;
  var sliced = filtered.slice(offset, offset + limit);
  return { records: sliced, total: total, offset: offset, limit: limit };
}

// =========================================================================
// 1. bootstrap
// =========================================================================
function lbActionBootstrap_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var requestedSources = Array.isArray(payload.sources) && payload.sources.length
    ? payload.sources
    : ["goals", "activities", "emotions", "interests", "projects", "evidence", "insights", "yearbook", "inbox", "routing", "sync_log", "reflection", "vision_board", "vision_photos", "me_tracking"];

  var dataBySource = {};
  var failedSources = [];
  var syncedAt = lbNowIso_();

  for (var i = 0; i < requestedSources.length; i++) {
    var sk = requestedSources[i];
    try {
      var src = lbResolveAllowedSource_(sk);
      var readRes = lbReadAnyAllowedSource_(src, { includeArchived: Boolean(payload.includeArchived) });
      dataBySource[sk] = {
        ok: true,
        sourceKey: sk,
        schemaVersion: src.schemaVersion,
        lastSyncAt: readRes.lastSyncAt,
        count: readRes.records.length,
        records: readRes.records
      };
    } catch (e) {
      failedSources.push({
        sourceKey: sk,
        code: e.code || "READ_ERROR",
        error: e.message || String(e)
      });
      dataBySource[sk] = {
        ok: false,
        sourceKey: sk,
        code: e.code || "READ_ERROR",
        error: e.message || String(e)
      };
    }
  }

  var status = failedSources.length === 0
    ? "SYNCED"
    : failedSources.length < requestedSources.length
      ? "PARTIAL_SUCCESS"
      : "SYNC_FAILED";

  return {
    ok: status !== "SYNC_FAILED",
    status: status,
    apiVersion: LB_API_VERSION,
    schemaVersion: LB_SCHEMA_VERSION,
    timezone: LB_CANONICAL_TZ,
    serverTime: syncedAt,
    capabilities: [
      "bootstrap", "listRecords", "getRecord", "createRecord", "updateRecord",
      "archiveRecord", "restoreRecord", "getChanges", "getDashboardSummary",
      "batchRead", "batchWrite", "getSyncStatus"
    ],
    registry: lbExportPublicRegistryMetadata_(),
    sources: dataBySource,
    failedSources: failedSources
  };
}

// =========================================================================
// 2. listRecords
// =========================================================================
function lbActionListRecords_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var src = lbResolveAllowedSource_(payload.sourceKey);
  var readRes = lbReadAnyAllowedSource_(src, { includeArchived: Boolean(payload.includeArchived) });
  var paged = lbApplyFiltersAndPaging_(readRes.records, payload);
  return Object.assign({
    ok: true,
    sourceKey: src.sourceKey,
    schemaVersion: src.schemaVersion,
    timezone: src.timezone,
    lastSyncAt: readRes.lastSyncAt,
    total: paged.total,
    offset: paged.offset,
    limit: paged.limit,
    records: paged.records
  }, readRes.extra);
}

// =========================================================================
// 3. getRecord
// =========================================================================
function lbActionGetRecord_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var src = lbResolveAllowedSource_(payload.sourceKey);
  var targetId = String(payload.recordId || payload.primaryKey || "").trim();
  if (!targetId) {
    throw lbMakeError_("INVALID_PAYLOAD", "recordId가 필요합니다.", 400);
  }
  var readRes = lbReadAnyAllowedSource_(src, { includeArchived: true });
  for (var i = 0; i < readRes.records.length; i++) {
    var rec = readRes.records[i];
    if (rec.recordId === targetId || rec.primaryKey === targetId) {
      return {
        ok: true,
        sourceKey: src.sourceKey,
        lastSyncAt: readRes.lastSyncAt,
        record: rec
      };
    }
  }
  throw lbMakeError_("NOT_FOUND", "레코드를 찾을 수 없습니다: " + targetId, 404);
}

// =========================================================================
// 4. createRecord (internal unlocked worker + locked entrypoint)
// =========================================================================
function lbCreateRecordUnlocked_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var src = lbResolveAllowedSource_(payload.sourceKey, { requireWritable: true });
  var operationId = String(payload.operationId || lbGenUuid_()).trim();

  var existingOp = lbFindOpLog_(operationId);
  if (existingOp && existingOp.status === "OK" && existingOp.result) {
    return Object.assign({}, existingOp.result, { idempotentReplay: true, operationId: operationId });
  }

  var cleanData = lbValidateWriteFields_(src, payload.data || {});
  if (Object.keys(cleanData).length === 0) {
    throw lbMakeError_("INVALID_PAYLOAD", "저장할 허용 필드가 비어 있습니다.", 400);
  }

  var recordId = lbGenUuid_();
  var now = lbNowIso_();

  // Auto-generate native primaryKey if writable and omitted
  if (src.primaryKey && src.primaryKey !== "recordId") {
    var pkWritable = src.writableFields.indexOf(src.primaryKey) !== -1;
    if (pkWritable && !cleanData[src.primaryKey]) {
      cleanData[src.primaryKey] = src.sourceKey.toUpperCase().replace(/[^A-Z0-9]/g, "_").slice(0, 6) + "-" + recordId.slice(0, 8);
    }
  }

  var sheet = lbOpenSourceSheet_(src);
  var headerInfo = lbReadHeaderMap_(sheet, src.headerRow);
  var targetRow = lbFindNextAppendRow_(sheet, src, headerInfo);

  lbWriteWritableCells_(sheet, src, headerInfo, targetRow, cleanData, true);

  var nativePk = src.primaryKey !== "recordId" ? String(cleanData[src.primaryKey] || "") : "";
  var meta = lbUpsertMetaRow_({
    recordId: recordId,
    sourceKey: src.sourceKey,
    nativePrimaryKey: nativePk,
    rowNumber: targetRow,
    version: 1,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    lastOperationId: operationId
  });

  // Re-read the newly written row so returned data includes live formula outputs
  var refreshed = lbReadSourceRecords_(src, { includeArchived: true });
  var createdRec = null;
  for (var i = 0; i < refreshed.length; i++) {
    if (refreshed[i].recordId === recordId) {
      createdRec = refreshed[i];
      break;
    }
  }
  lbSetSourceLastSyncAt_(src.sourceKey, now);

  var result = {
    ok: true,
    operationId: operationId,
    idempotentReplay: false,
    sourceKey: src.sourceKey,
    record: createdRec || {
      recordId: meta.recordId,
      sourceKey: src.sourceKey,
      primaryKey: nativePk || meta.recordId,
      rowNumber: targetRow,
      version: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
      data: cleanData
    }
  };

  lbAppendOpLog_({
    operationId: operationId,
    timestamp: now,
    action: "createRecord",
    sourceKey: src.sourceKey,
    recordId: recordId,
    status: "OK",
    versionBefore: 0,
    versionAfter: 1,
    detail: "row=" + targetRow,
    result: result
  });

  return result;
}

function lbActionCreateRecord_(payload) {
  return lbWithScriptLock_(function () {
    return lbCreateRecordUnlocked_(payload);
  });
}

// =========================================================================
// 5. updateRecord (with expectedVersion conflict detection & formula protection)
// =========================================================================
function lbUpdateRecordUnlocked_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var src = lbResolveAllowedSource_(payload.sourceKey, { requireWritable: true });
  var operationId = String(payload.operationId || lbGenUuid_()).trim();
  var recordId = String(payload.recordId || "").trim();

  if (!recordId) {
    throw lbMakeError_("INVALID_PAYLOAD", "recordId가 필요합니다.", 400);
  }

  var existingOp = lbFindOpLog_(operationId);
  if (existingOp && existingOp.status === "OK" && existingOp.result) {
    return Object.assign({}, existingOp.result, { idempotentReplay: true, operationId: operationId });
  }

  var cleanData = lbValidateWriteFields_(src, payload.data || {});
  if (Object.keys(cleanData).length === 0) {
    throw lbMakeError_("INVALID_PAYLOAD", "수정할 허용 필드가 비어 있습니다.", 400);
  }

  var records = lbReadSourceRecords_(src, { includeArchived: true });
  var current = null;
  for (var i = 0; i < records.length; i++) {
    if (records[i].recordId === recordId || records[i].primaryKey === recordId) {
      current = records[i];
      break;
    }
  }
  if (!current) {
    throw lbMakeError_("NOT_FOUND", "수정할 레코드를 찾을 수 없습니다: " + recordId, 404);
  }

  // Concurrent edit conflict detection
  if (payload.expectedVersion !== undefined && payload.expectedVersion !== null && Number(payload.expectedVersion) !== current.version) {
    lbAppendOpLog_({
      operationId: operationId,
      timestamp: lbNowIso_(),
      action: "updateRecord",
      sourceKey: src.sourceKey,
      recordId: current.recordId,
      status: "CONFLICT",
      versionBefore: current.version,
      versionAfter: current.version,
      errorCode: "CONFLICT",
      detail: "expected=" + payload.expectedVersion + ", actual=" + current.version
    });
    throw lbMakeError_(
      "CONFLICT",
      "동시 수정 충돌이 발생했습니다. 최신 데이터를 확인한 뒤 다시 저장해주세요.",
      409,
      {
        conflict: true,
        sourceKey: src.sourceKey,
        recordId: current.recordId,
        expectedVersion: Number(payload.expectedVersion),
        currentVersion: current.version,
        currentRecord: current
      }
    );
  }

  var sheet = lbOpenSourceSheet_(src);
  var headerInfo = lbReadHeaderMap_(sheet, src.headerRow);
  lbWriteWritableCells_(sheet, src, headerInfo, current.rowNumber, cleanData, false);

  var now = lbNowIso_();
  var nextVersion = current.version + 1;
  var updatedNativePk = src.primaryKey !== "recordId"
    ? String(cleanData[src.primaryKey] !== undefined ? cleanData[src.primaryKey] : current.primaryKey)
    : "";

  lbUpsertMetaRow_({
    recordId: current.recordId,
    sourceKey: src.sourceKey,
    nativePrimaryKey: updatedNativePk,
    rowNumber: current.rowNumber,
    version: nextVersion,
    createdAt: current.createdAt,
    updatedAt: now,
    archivedAt: current.archivedAt,
    lastOperationId: operationId
  });

  var refreshed = lbReadSourceRecords_(src, { includeArchived: true });
  var updatedRec = null;
  for (var j = 0; j < refreshed.length; j++) {
    if (refreshed[j].recordId === current.recordId) {
      updatedRec = refreshed[j];
      break;
    }
  }
  lbSetSourceLastSyncAt_(src.sourceKey, now);

  var result = {
    ok: true,
    operationId: operationId,
    idempotentReplay: false,
    sourceKey: src.sourceKey,
    record: updatedRec,
    previousData: current.data
  };

  lbAppendOpLog_({
    operationId: operationId,
    timestamp: now,
    action: "updateRecord",
    sourceKey: src.sourceKey,
    recordId: current.recordId,
    status: "OK",
    versionBefore: current.version,
    versionAfter: nextVersion,
    detail: "fields=" + Object.keys(cleanData).join(","),
    result: { ok: true, operationId: operationId, sourceKey: src.sourceKey, record: updatedRec }
  });

  return result;
}

function lbActionUpdateRecord_(payload) {
  return lbWithScriptLock_(function () {
    return lbUpdateRecordUnlocked_(payload);
  });
}

// =========================================================================
// 6 & 7. archiveRecord / restoreRecord (non-destructive via _LB_RECORD_META)
// =========================================================================
function lbSetArchiveStateUnlocked_(payload, shouldArchive) {
  lbRejectArbitraryAccessParams_(payload);
  var src = lbResolveAllowedSource_(payload.sourceKey, { requireWritable: true });
  var actionName = shouldArchive ? "archiveRecord" : "restoreRecord";
  var operationId = String(payload.operationId || lbGenUuid_()).trim();
  var recordId = String(payload.recordId || "").trim();

  if (!recordId) {
    throw lbMakeError_("INVALID_PAYLOAD", "recordId가 필요합니다.", 400);
  }

  var existingOp = lbFindOpLog_(operationId);
  if (existingOp && existingOp.status === "OK" && existingOp.result) {
    return Object.assign({}, existingOp.result, { idempotentReplay: true, operationId: operationId });
  }

  var records = lbReadSourceRecords_(src, { includeArchived: true });
  var current = null;
  for (var i = 0; i < records.length; i++) {
    if (records[i].recordId === recordId || records[i].primaryKey === recordId) {
      current = records[i];
      break;
    }
  }
  if (!current) {
    throw lbMakeError_("NOT_FOUND", "대상 레코드를 찾을 수 없습니다: " + recordId, 404);
  }

  if (payload.expectedVersion !== undefined && payload.expectedVersion !== null && Number(payload.expectedVersion) !== current.version) {
    throw lbMakeError_(
      "CONFLICT",
      "동시 수정 충돌이 발생했습니다. 최신 버전을 확인해주세요.",
      409,
      {
        conflict: true,
        sourceKey: src.sourceKey,
        recordId: current.recordId,
        expectedVersion: Number(payload.expectedVersion),
        currentVersion: current.version,
        currentRecord: current
      }
    );
  }

  var now = lbNowIso_();
  var nextVersion = current.version + 1;
  var nextArchivedAt = shouldArchive ? now : null;

  lbUpsertMetaRow_({
    recordId: current.recordId,
    sourceKey: src.sourceKey,
    nativePrimaryKey: src.primaryKey !== "recordId" ? current.primaryKey : "",
    rowNumber: current.rowNumber,
    version: nextVersion,
    createdAt: current.createdAt,
    updatedAt: now,
    archivedAt: nextArchivedAt,
    lastOperationId: operationId
  });
  lbSetSourceLastSyncAt_(src.sourceKey, now);

  var updatedRec = Object.assign({}, current, {
    version: nextVersion,
    updatedAt: now,
    archivedAt: nextArchivedAt
  });

  var result = {
    ok: true,
    operationId: operationId,
    idempotentReplay: false,
    sourceKey: src.sourceKey,
    record: updatedRec
  };

  lbAppendOpLog_({
    operationId: operationId,
    timestamp: now,
    action: actionName,
    sourceKey: src.sourceKey,
    recordId: current.recordId,
    status: "OK",
    versionBefore: current.version,
    versionAfter: nextVersion,
    detail: shouldArchive ? "archived" : "restored",
    result: result
  });

  return result;
}

function lbActionArchiveRecord_(payload) {
  return lbWithScriptLock_(function () {
    return lbSetArchiveStateUnlocked_(payload, true);
  });
}

function lbActionRestoreRecord_(payload) {
  return lbWithScriptLock_(function () {
    return lbSetArchiveStateUnlocked_(payload, false);
  });
}

// =========================================================================
// 8. getChanges (incremental sync cursor)
// =========================================================================
function lbActionGetChanges_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var since = String(payload.since || "").trim();
  var sourceKeys = Array.isArray(payload.sources) && payload.sources.length
    ? payload.sources
    : lbBuildRegistryList_().filter(function (s) { return s.enabled && s.kind === "sheet"; }).map(function (s) { return s.sourceKey; });

  var changes = [];
  var errors = [];
  var now = lbNowIso_();

  for (var i = 0; i < sourceKeys.length; i++) {
    var sk = sourceKeys[i];
    try {
      var src = lbResolveAllowedSource_(sk);
      var recs = lbReadSourceRecords_(src, { includeArchived: true });
      for (var r = 0; r < recs.length; r++) {
        if (!since || String(recs[r].updatedAt || "") > since) {
          changes.push({
            sourceKey: sk,
            recordId: recs[r].recordId,
            version: recs[r].version,
            updatedAt: recs[r].updatedAt,
            archivedAt: recs[r].archivedAt,
            changeType: recs[r].archivedAt ? "ARCHIVED" : "UPSERT",
            record: recs[r]
          });
        }
      }
    } catch (e) {
      errors.push({ sourceKey: sk, code: e.code || "READ_ERROR", error: e.message || String(e) });
    }
  }

  return {
    ok: errors.length < sourceKeys.length || sourceKeys.length === 0,
    status: errors.length === 0 ? "SYNCED" : "PARTIAL_SUCCESS",
    since: since || null,
    nextCursor: now,
    count: changes.length,
    changes: changes,
    errors: errors
  };
}

// =========================================================================
// 9. getDashboardSummary (cross-domain shared real summary)
// =========================================================================
function lbActionGetDashboardSummary_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var summary = {
    generatedAt: lbNowIso_(),
    timezone: LB_CANONICAL_TZ,
    domains: {}
  };
  var partialErrors = [];

  function safeCount(sourceKey, fn) {
    try {
      var src = lbResolveAllowedSource_(sourceKey);
      var readRes = lbReadAnyAllowedSource_(src, { includeArchived: false });
      return fn(readRes.records, readRes.extra);
    } catch (e) {
      partialErrors.push({ sourceKey: sourceKey, code: e.code || "READ_ERROR", error: e.message || String(e) });
      return null;
    }
  }

  summary.domains.lifeBoard = {
    goals: safeCount("goals", function (recs) {
      var total = recs.length;
      var sumProg = 0;
      for (var i = 0; i < recs.length; i++) sumProg += Number(recs[i].data.Progress || 0);
      return { total: total, avgProgress: total ? Math.round((sumProg / total) * 10) / 10 : 0 };
    }),
    activities: safeCount("activities", function (recs) { return { total: recs.length }; }),
    emotions: safeCount("emotions", function (recs) { return { total: recs.length }; })
  };

  summary.domains.health = {
    habits: safeCount("health.habits", function (recs) { return { total: recs.length }; }),
    workouts: safeCount("health.workouts", function (recs) { return { total: recs.length }; }),
    bodyCondition: safeCount("health.body_condition", function (recs) { return { total: recs.length }; })
  };

  summary.domains.finance = {
    budgets: safeCount("finance.budgets", function (recs) { return { total: recs.length }; }),
    expenses: safeCount("finance.expenses", function (recs) {
      var sum = 0;
      for (var i = 0; i < recs.length; i++) sum += Number(recs[i].data.amount || 0);
      return { total: recs.length, totalAmount: sum };
    }),
    savingsGoals: safeCount("finance.savings_goals", function (recs) { return { total: recs.length }; })
  };

  summary.domains.style = {
    wardrobe: safeCount("style.wardrobe", function (recs) { return { total: recs.length }; }),
    outfit7Day: safeCount("style.outfit_7day", function (recs) { return { total: recs.length }; })
  };

  summary.domains.masterplan2027 = safeCount("masterplan2027.goals", function (recs, extra) {
    var pending = 0;
    for (var i = 0; i < recs.length; i++) {
      if (recs[i].data.reviewStatus === "PENDING_REVIEW") pending++;
    }
    return {
      totalCandidates: recs.length,
      pendingReviewCount: pending,
      isTemplateDocument: Boolean(extra && extra.isTemplateDocument)
    };
  });

  return {
    ok: true,
    status: partialErrors.length ? "PARTIAL_SUCCESS" : "SYNCED",
    summary: summary,
    partialErrors: partialErrors
  };
}

// =========================================================================
// 10. batchRead
// =========================================================================
function lbActionBatchRead_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var requests = Array.isArray(payload.requests) ? payload.requests : [];
  if (!requests.length) {
    throw lbMakeError_("INVALID_PAYLOAD", "requests 배열이 필요합니다.", 400);
  }
  if (requests.length > 35) {
    throw lbMakeError_("LIMIT_EXCEEDED", "batchRead는 한 번에 최대 35개 원본까지 허용됩니다.", 400);
  }

  var results = [];
  var succeeded = 0;
  var failed = 0;

  for (var i = 0; i < requests.length; i++) {
    var req = requests[i] || {};
    try {
      var res = lbActionListRecords_(req);
      results.push({ index: i, ok: true, sourceKey: req.sourceKey, result: res });
      succeeded++;
    } catch (e) {
      results.push({
        index: i,
        ok: false,
        sourceKey: req.sourceKey || "",
        code: e.code || "READ_ERROR",
        error: e.message || String(e)
      });
      failed++;
    }
  }

  var status = failed === 0 ? "SYNCED" : succeeded > 0 ? "PARTIAL_SUCCESS" : "SYNC_FAILED";
  return {
    ok: failed < requests.length,
    status: status,
    succeededCount: succeeded,
    failedCount: failed,
    results: results
  };
}

// =========================================================================
// 11. batchWrite (with partial-failure recovery & optional atomic rollback)
// =========================================================================
function lbActionBatchWrite_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var operations = Array.isArray(payload.operations) ? payload.operations : [];
  if (!operations.length) {
    throw lbMakeError_("INVALID_PAYLOAD", "operations 배열이 필요합니다.", 400);
  }
  if (operations.length > 50) {
    throw lbMakeError_("LIMIT_EXCEEDED", "batchWrite는 한 번에 최대 50개 작업까지 허용됩니다.", 400);
  }

  var atomic = Boolean(payload.atomic);

  return lbWithScriptLock_(function () {
    var results = [];
    var rollbackStack = [];
    var succeeded = 0;
    var failed = 0;
    var conflictCount = 0;

    for (var i = 0; i < operations.length; i++) {
      var op = operations[i] || {};
      var opType = String(op.op || op.action || "").trim();
      var opId = String(op.operationId || lbGenUuid_()).trim();
      var opPayload = Object.assign({}, op, { operationId: opId });

      try {
        var out;
        if (opType === "create" || opType === "createRecord") {
          out = lbCreateRecordUnlocked_(opPayload);
          if (!out.idempotentReplay && out.record) {
            rollbackStack.push({ type: "archive", sourceKey: op.sourceKey, recordId: out.record.recordId });
          }
        } else if (opType === "update" || opType === "updateRecord") {
          out = lbUpdateRecordUnlocked_(opPayload);
          if (!out.idempotentReplay && out.record && out.previousData) {
            rollbackStack.push({
              type: "restoreData",
              sourceKey: op.sourceKey,
              recordId: out.record.recordId,
              previousData: out.previousData
            });
          }
        } else if (opType === "archive" || opType === "archiveRecord") {
          out = lbSetArchiveStateUnlocked_(opPayload, true);
          if (!out.idempotentReplay && out.record) {
            rollbackStack.push({ type: "restore", sourceKey: op.sourceKey, recordId: out.record.recordId });
          }
        } else if (opType === "restore" || opType === "restoreRecord") {
          out = lbSetArchiveStateUnlocked_(opPayload, false);
          if (!out.idempotentReplay && out.record) {
            rollbackStack.push({ type: "archive", sourceKey: op.sourceKey, recordId: out.record.recordId });
          }
        } else {
          throw lbMakeError_("INVALID_OPERATION", "지원하지 않는 batchWrite op: " + opType, 400);
        }

        results.push({
          index: i,
          ok: true,
          op: opType,
          operationId: opId,
          sourceKey: op.sourceKey,
          record: out.record,
          idempotentReplay: Boolean(out.idempotentReplay)
        });
        succeeded++;
      } catch (e) {
        failed++;
        if (e.code === "CONFLICT") conflictCount++;
        results.push({
          index: i,
          ok: false,
          op: opType,
          operationId: opId,
          sourceKey: op.sourceKey || "",
          code: e.code || "WRITE_ERROR",
          error: e.message || String(e),
          extra: e.extra || null
        });

        if (atomic) {
          var rolledBack = 0;
          for (var rb = rollbackStack.length - 1; rb >= 0; rb--) {
            var item = rollbackStack[rb];
            try {
              if (item.type === "archive") {
                lbSetArchiveStateUnlocked_({ sourceKey: item.sourceKey, recordId: item.recordId, operationId: lbGenUuid_() }, true);
                rolledBack++;
              } else if (item.type === "restore") {
                lbSetArchiveStateUnlocked_({ sourceKey: item.sourceKey, recordId: item.recordId, operationId: lbGenUuid_() }, false);
                rolledBack++;
              } else if (item.type === "restoreData") {
                var rSrc = lbResolveAllowedSource_(item.sourceKey, { requireWritable: true });
                var restoreWritable = {};
                for (var wf = 0; wf < rSrc.writableFields.length; wf++) {
                  var fn = rSrc.writableFields[wf];
                  if (item.previousData[fn] !== undefined) restoreWritable[fn] = item.previousData[fn];
                }
                lbUpdateRecordUnlocked_({
                  sourceKey: item.sourceKey,
                  recordId: item.recordId,
                  data: restoreWritable,
                  operationId: lbGenUuid_()
                });
                rolledBack++;
              }
            } catch (rbErr) {
              // Best-effort rollback logged in op log
            }
          }
          lbAppendOpLog_({
            operationId: payload.batchOperationId || lbGenUuid_(),
            timestamp: lbNowIso_(),
            action: "batchWrite_rollback",
            sourceKey: "batch",
            recordId: "",
            status: "ROLLED_BACK",
            errorCode: e.code || "ATOMIC_FAILED",
            detail: "rolledBack=" + rolledBack + "/" + rollbackStack.length
          });
          return {
            ok: false,
            status: conflictCount > 0 ? "CONFLICT" : "SYNC_FAILED",
            atomic: true,
            rolledBackCount: rolledBack,
            succeededCount: 0,
            failedCount: failed,
            results: results
          };
        }
      }
    }

    var finalStatus = failed === 0
      ? "SYNCED"
      : succeeded > 0
        ? "PARTIAL_SUCCESS"
        : conflictCount > 0
          ? "CONFLICT"
          : "SYNC_FAILED";

    return {
      ok: failed === 0 || (succeeded > 0 && !atomic),
      status: finalStatus,
      atomic: atomic,
      succeededCount: succeeded,
      failedCount: failed,
      conflictCount: conflictCount,
      results: results
    };
  });
}

// =========================================================================
// 12. getSyncStatus
// =========================================================================
function lbActionGetSyncStatus_(payload) {
  lbRejectArbitraryAccessParams_(payload);
  var registry = lbExportPublicRegistryMetadata_();
  var configuredProps = {
    LIFE_BOARD_TOKEN: Boolean(lbGetPrivateProp_("LIFE_BOARD_TOKEN")),
    SPREADSHEET_ID_MAIN: Boolean(lbGetPrivateProp_("SPREADSHEET_ID_MAIN") || SpreadsheetApp.getActiveSpreadsheet()),
    SPREADSHEET_ID_HEALTH: Boolean(lbGetPrivateProp_("SPREADSHEET_ID_HEALTH")),
    SPREADSHEET_ID_FINANCE: Boolean(lbGetPrivateProp_("SPREADSHEET_ID_FINANCE")),
    SPREADSHEET_ID_OUTFIT: Boolean(lbGetPrivateProp_("SPREADSHEET_ID_OUTFIT")),
    SPREADSHEET_ID_MANDALART_2026: Boolean(lbGetPrivateProp_("SPREADSHEET_ID_MANDALART_2026")),
    DOC_ID_MASTERPLAN_2027: Boolean(lbGetPrivateProp_("DOC_ID_MASTERPLAN_2027"))
  };

  var lastSuccessAt = null;
  for (var i = 0; i < registry.length; i++) {
    if (registry[i].lastSyncAt && (!lastSuccessAt || registry[i].lastSyncAt > lastSuccessAt)) {
      lastSuccessAt = registry[i].lastSyncAt;
    }
  }

  var recentOps = [];
  try {
    recentOps = lbGetRecentOpLogs_(Number((payload && payload.logLimit) || 15));
  } catch (e) {
    recentOps = [];
  }

  return {
    ok: true,
    status: "SYNCED",
    apiVersion: LB_API_VERSION,
    schemaVersion: LB_SCHEMA_VERSION,
    timezone: LB_CANONICAL_TZ,
    serverTime: lbNowIso_(),
    lastSuccessAt: lastSuccessAt,
    configuredProps: configuredProps,
    totalSources: registry.length,
    enabledSources: registry.filter(function (s) { return s.enabled; }).length,
    sources: registry,
    recentOperations: recentOps
  };
}
