/**
 * Life Board OS — Data Integrity Engine (Google Apps Script, V8)
 *
 * Implements:
 * - UUID v4 recordId (`Utilities.getUuid()`)
 * - operationId-based idempotency (prevents duplicate writes)
 * - Record metadata (`createdAt`, `updatedAt`, `version`, `sourceKey`, `archivedAt`)
 * - Sidecar metadata sheet (`_LB_RECORD_META`) so formula-sensitive user sheets NEVER get column shifts
 * - Processing history & idempotency audit table (`_LB_OP_LOG`)
 * - Optimistic concurrency conflict detection (`expectedVersion` -> 409 CONFLICT)
 * - `LockService.getScriptLock()` critical-section protection
 * - Strict formula-cell protection (both registry `formulaFields` and runtime `getFormula()` check)
 * - Date & number format preservation on cell writes
 * - Soft archive & restore without deleting rows or breaking formulas
 */

var LB_META_HEADERS = [
  "recordId",
  "sourceKey",
  "nativePrimaryKey",
  "rowNumber",
  "version",
  "createdAt",
  "updatedAt",
  "archivedAt",
  "lastOperationId"
];

var LB_OP_LOG_HEADERS = [
  "operationId",
  "timestamp",
  "action",
  "sourceKey",
  "recordId",
  "status",
  "versionBefore",
  "versionAfter",
  "errorCode",
  "detail",
  "resultJSON"
];

function lbNowIso_() {
  return new Date().toISOString();
}

function lbGenUuid_() {
  return Utilities.getUuid();
}

function lbWithScriptLock_(fn, timeoutMs) {
  var lock = LockService.getScriptLock();
  var acquired = lock.tryLock(timeoutMs || 15000);
  if (!acquired) {
    throw lbMakeError_("LOCK_TIMEOUT", "동시 쓰기 잠금을 획득하지 못했습니다. 잠시 후 다시 시도해주세요.", 503);
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function lbOpenSpreadsheet_(spreadsheetId) {
  if (!spreadsheetId) {
    throw lbMakeError_("SOURCE_NOT_CONFIGURED", "스프레드시트 ID가 설정되지 않았습니다.", 500);
  }
  return SpreadsheetApp.openById(spreadsheetId);
}

function lbOpenSourceSheet_(src) {
  var ss = lbOpenSpreadsheet_(src.spreadsheetId);
  var sheet = ss.getSheetByName(src.sheetName);
  if (!sheet && src.sheetId !== null && src.sheetId !== undefined) {
    var allSheets = ss.getSheets();
    for (var i = 0; i < allSheets.length; i++) {
      if (allSheets[i].getSheetId() === src.sheetId) {
        sheet = allSheets[i];
        break;
      }
    }
  }
  if (!sheet) {
    throw lbMakeError_("SHEET_NOT_FOUND", "시트 탭을 찾을 수 없습니다: " + src.sheetName, 404);
  }
  return sheet;
}

function lbGetMainSpreadsheet_() {
  var mainId = lbGetPrivateProp_("SPREADSHEET_ID_MAIN");
  if (mainId) return SpreadsheetApp.openById(mainId);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw lbMakeError_("SOURCE_NOT_CONFIGURED", "SPREADSHEET_ID_MAIN 비공개 속성이 필요합니다.", 500);
}

function lbEnsureSystemSheet_(sheetName, headers) {
  var ss = lbGetMainSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (typeof sheet.hideSheet === "function") {
      sheet.hideSheet();
    }
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  return sheet;
}

function lbReadMetaTable_() {
  var sheet = lbEnsureSystemSheet_(LB_META_SHEET_NAME, LB_META_HEADERS);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return { sheet: sheet, rows: [] };
  var values = sheet.getRange(2, 1, lastRow - 1, LB_META_HEADERS.length).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!r[0]) continue;
    rows.push({
      metaRowIndex: i + 2,
      recordId: String(r[0]),
      sourceKey: String(r[1]),
      nativePrimaryKey: String(r[2] || ""),
      rowNumber: Number(r[3] || 0),
      version: Number(r[4] || 1),
      createdAt: String(r[5] || ""),
      updatedAt: String(r[6] || ""),
      archivedAt: r[7] ? String(r[7]) : null,
      lastOperationId: String(r[8] || "")
    });
  }
  return { sheet: sheet, rows: rows };
}

function lbUpsertMetaRow_(entry) {
  var table = lbReadMetaTable_();
  var sheet = table.sheet;
  var rowVals = [
    entry.recordId,
    entry.sourceKey,
    entry.nativePrimaryKey || "",
    Number(entry.rowNumber || 0),
    Number(entry.version || 1),
    entry.createdAt || lbNowIso_(),
    entry.updatedAt || lbNowIso_(),
    entry.archivedAt || "",
    entry.lastOperationId || ""
  ];

  var existing = null;
  for (var i = 0; i < table.rows.length; i++) {
    if (table.rows[i].recordId === entry.recordId && table.rows[i].sourceKey === entry.sourceKey) {
      existing = table.rows[i];
      break;
    }
  }
  if (existing) {
    sheet.getRange(existing.metaRowIndex, 1, 1, LB_META_HEADERS.length).setValues([rowVals]);
    entry.metaRowIndex = existing.metaRowIndex;
  } else {
    var targetRow = sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, LB_META_HEADERS.length).setValues([rowVals]);
    entry.metaRowIndex = targetRow;
  }
  return entry;
}

function lbFindOpLog_(operationId) {
  if (!operationId) return null;
  var sheet = lbEnsureSystemSheet_(LB_OP_LOG_SHEET_NAME, LB_OP_LOG_HEADERS);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var values = sheet.getRange(2, 1, lastRow - 1, LB_OP_LOG_HEADERS.length).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0]) === String(operationId)) {
      var parsedResult = null;
      try {
        parsedResult = values[i][10] ? JSON.parse(String(values[i][10])) : null;
      } catch (e) {
        parsedResult = null;
      }
      return {
        operationId: String(values[i][0]),
        timestamp: String(values[i][1]),
        action: String(values[i][2]),
        sourceKey: String(values[i][3]),
        recordId: String(values[i][4]),
        status: String(values[i][5]),
        versionBefore: values[i][6] === "" ? null : Number(values[i][6]),
        versionAfter: values[i][7] === "" ? null : Number(values[i][7]),
        errorCode: String(values[i][8] || ""),
        detail: String(values[i][9] || ""),
        result: parsedResult
      };
    }
  }
  return null;
}

function lbAppendOpLog_(logEntry) {
  var sheet = lbEnsureSystemSheet_(LB_OP_LOG_SHEET_NAME, LB_OP_LOG_HEADERS);
  var targetRow = sheet.getLastRow() + 1;
  var resultStr = "";
  if (logEntry.result !== undefined && logEntry.result !== null) {
    try {
      resultStr = JSON.stringify(logEntry.result);
    } catch (e) {
      resultStr = "";
    }
  }
  sheet.getRange(targetRow, 1, 1, LB_OP_LOG_HEADERS.length).setValues([[
    logEntry.operationId || lbGenUuid_(),
    logEntry.timestamp || lbNowIso_(),
    logEntry.action || "",
    logEntry.sourceKey || "",
    logEntry.recordId || "",
    logEntry.status || "OK",
    logEntry.versionBefore !== undefined && logEntry.versionBefore !== null ? logEntry.versionBefore : "",
    logEntry.versionAfter !== undefined && logEntry.versionAfter !== null ? logEntry.versionAfter : "",
    logEntry.errorCode || "",
    logEntry.detail || "",
    resultStr
  ]]);
}

function lbGetRecentOpLogs_(limit) {
  var sheet = lbEnsureSystemSheet_(LB_OP_LOG_SHEET_NAME, LB_OP_LOG_HEADERS);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var count = Math.min(limit || 20, lastRow - 1);
  var startRow = Math.max(2, lastRow - count + 1);
  var values = sheet.getRange(startRow, 1, lastRow - startRow + 1, LB_OP_LOG_HEADERS.length).getValues();
  var out = [];
  for (var i = values.length - 1; i >= 0; i--) {
    out.push({
      operationId: String(values[i][0]),
      timestamp: String(values[i][1]),
      action: String(values[i][2]),
      sourceKey: String(values[i][3]),
      recordId: String(values[i][4]),
      status: String(values[i][5]),
      versionBefore: values[i][6] === "" ? null : Number(values[i][6]),
      versionAfter: values[i][7] === "" ? null : Number(values[i][7]),
      errorCode: String(values[i][8] || ""),
      detail: String(values[i][9] || "")
    });
  }
  return out;
}

/**
 * Builds header -> 1-based column index map for a sheet.
 */
function lbReadHeaderMap_(sheet, headerRow) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headerVals = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0];
  var byName = {};
  for (var c = 0; c < headerVals.length; c++) {
    var name = String(headerVals[c] || "").trim();
    if (name && !byName[name]) {
      byName[name] = c + 1;
    }
  }
  return { headers: headerVals, byName: byName, lastCol: lastCol };
}

function lbNormalizeCellForRead_(val, fieldType) {
  if (val instanceof Date) {
    if (fieldType === "date") {
      return Utilities.formatDate(val, LB_CANONICAL_TZ, "yyyy-MM-dd");
    }
    return val.toISOString();
  }
  if (val === null || val === undefined) return "";
  return val;
}

/**
 * Preserves numeric & date types cleanly when writing to Google Sheets cells.
 */
function lbCoerceCellForWrite_(val, fieldType) {
  if (val === null || val === undefined || val === "") return "";
  if (fieldType === "number") {
    var n = Number(val);
    if (!isNaN(n) && isFinite(n)) return n;
    throw lbMakeError_("INVALID_FIELD_TYPE", "숫자 형식이어야 합니다: " + String(val), 400);
  }
  if (fieldType === "date") {
    if (val instanceof Date) {
      return Utilities.formatDate(val, LB_CANONICAL_TZ, "yyyy-MM-dd");
    }
    var s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    throw lbMakeError_("INVALID_FIELD_TYPE", "날짜는 YYYY-MM-DD 형식이어야 합니다: " + s, 400);
  }
  return val;
}

/**
 * Reads all non-empty data rows from an allowlisted source sheet and joins with `_LB_RECORD_META`.
 * Lazily binds deterministic metadata for existing rows without altering any column of the source sheet.
 */
function lbReadSourceRecords_(src, opts) {
  opts = opts || {};
  var includeArchived = Boolean(opts.includeArchived);
  var sheet = lbOpenSourceSheet_(src);
  var headerInfo = lbReadHeaderMap_(sheet, src.headerRow);
  var lastRow = sheet.getLastRow();
  if (lastRow < src.dataStartRow) {
    return [];
  }

  var rowCount = lastRow - src.dataStartRow + 1;
  var matrix = sheet.getRange(src.dataStartRow, 1, rowCount, headerInfo.lastCol).getValues();
  var metaTable = lbReadMetaTable_();

  var metaByRow = {};
  var metaByNativePk = {};
  for (var m = 0; m < metaTable.rows.length; m++) {
    var mr = metaTable.rows[m];
    if (mr.sourceKey !== src.sourceKey) continue;
    if (mr.rowNumber) metaByRow[mr.rowNumber] = mr;
    if (mr.nativePrimaryKey) metaByNativePk[mr.nativePrimaryKey] = mr;
  }

  var records = [];
  var fieldTypes = src.fieldTypes || {};

  for (var r = 0; r < matrix.length; r++) {
    var rowArr = matrix[r];
    var rowNumber = src.dataStartRow + r;
    var hasValue = false;
    for (var c = 0; c < rowArr.length; c++) {
      if (String(rowArr[c] === null || rowArr[c] === undefined ? "" : rowArr[c]).trim() !== "") {
        hasValue = true;
        break;
      }
    }
    if (!hasValue) continue;

    var dataObj = {};
    for (var f = 0; f < src.readableFields.length; f++) {
      var canonField = src.readableFields[f];
      var sheetHeader = src.columnMapping[canonField];
      var colIdx = headerInfo.byName[sheetHeader];
      var rawVal = colIdx ? rowArr[colIdx - 1] : "";
      dataObj[canonField] = lbNormalizeCellForRead_(rawVal, fieldTypes[canonField]);
    }

    var nativePk = "";
    if (src.primaryKey && src.primaryKey !== "recordId" && dataObj[src.primaryKey] !== undefined) {
      nativePk = String(dataObj[src.primaryKey] || "").trim();
    }

    var meta = (nativePk && metaByNativePk[nativePk]) || metaByRow[rowNumber] || null;
    if (!meta) {
      var now = lbNowIso_();
      meta = lbUpsertMetaRow_({
        recordId: lbGenUuid_(),
        sourceKey: src.sourceKey,
        nativePrimaryKey: nativePk,
        rowNumber: rowNumber,
        version: 1,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        lastOperationId: "bootstrap-index"
      });
      metaByRow[rowNumber] = meta;
      if (nativePk) metaByNativePk[nativePk] = meta;
    }

    if (!includeArchived && meta.archivedAt) {
      continue;
    }

    records.push({
      recordId: meta.recordId,
      sourceKey: src.sourceKey,
      primaryKey: nativePk || meta.recordId,
      rowNumber: rowNumber,
      version: meta.version,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
      archivedAt: meta.archivedAt,
      data: dataObj
    });
  }

  return records;
}

/**
 * Safely writes ONLY writable cells of a given row:
 * - Verifies column is not in `formulaFields`
 * - Inspects cell's live formula (`getFormula()`) before writing and NEVER overwrites formula cells
 * - Preserves existing number/date formatting (or copies format from previous data row on append)
 */
function lbWriteWritableCells_(sheet, src, headerInfo, rowNumber, cleanData, isAppend) {
  var formulaSet = {};
  for (var i = 0; i < src.formulaFields.length; i++) formulaSet[src.formulaFields[i]] = true;
  var fieldTypes = src.fieldTypes || {};
  var fields = Object.keys(cleanData);

  for (var f = 0; f < fields.length; f++) {
    var canonField = fields[f];
    if (formulaSet[canonField]) {
      throw lbMakeError_("FORMULA_FIELD_PROTECTED", "수식 열은 수정할 수 없습니다: " + canonField, 400);
    }
    var sheetHeader = src.columnMapping[canonField];
    var colIdx = headerInfo.byName[sheetHeader];
    if (!colIdx) {
      throw lbMakeError_("COLUMN_NOT_FOUND", "시트에서 열을 찾을 수 없습니다: " + sheetHeader, 500);
    }

    var cell = sheet.getRange(rowNumber, colIdx);
    var liveFormula = typeof cell.getFormula === "function" ? String(cell.getFormula() || "") : "";
    if (liveFormula && liveFormula.charAt(0) === "=") {
      throw lbMakeError_(
        "LIVE_FORMULA_PROTECTED",
        "해당 셀에 시트 수식이 존재하여 보호되었습니다 (" + src.sheetName + " R" + rowNumber + "C" + colIdx + ")",
        409
      );
    }

    var prevFormat = "";
    if (typeof cell.getNumberFormat === "function") {
      prevFormat = cell.getNumberFormat();
    }
    if (isAppend && (!prevFormat || prevFormat === "General") && rowNumber > src.dataStartRow) {
      var aboveCell = sheet.getRange(rowNumber - 1, colIdx);
      if (typeof aboveCell.getNumberFormat === "function") {
        prevFormat = aboveCell.getNumberFormat();
      }
    }

    var coerced = lbCoerceCellForWrite_(cleanData[canonField], fieldTypes[canonField]);
    cell.setValue(coerced);

    if (typeof cell.setNumberFormat === "function") {
      if (prevFormat && prevFormat !== "General") {
        cell.setNumberFormat(prevFormat);
      } else if (fieldTypes[canonField] === "date") {
        cell.setNumberFormat("yyyy-mm-dd");
      }
    }
  }
}

/**
 * Finds the next truly empty data row on a sheet (ignoring trailing formula-only rows
 * whose writable columns are completely blank).
 */
function lbFindNextAppendRow_(sheet, src, headerInfo) {
  var lastRow = sheet.getLastRow();
  if (lastRow < src.dataStartRow) return src.dataStartRow;

  var writableColIndices = [];
  for (var i = 0; i < src.writableFields.length; i++) {
    var hdr = src.columnMapping[src.writableFields[i]];
    if (headerInfo.byName[hdr]) writableColIndices.push(headerInfo.byName[hdr]);
  }
  if (!writableColIndices.length) return lastRow + 1;

  var rowCount = lastRow - src.dataStartRow + 1;
  var matrix = sheet.getRange(src.dataStartRow, 1, rowCount, headerInfo.lastCol).getValues();

  var lastOccupied = src.dataStartRow - 1;
  for (var r = 0; r < matrix.length; r++) {
    var row = matrix[r];
    var occupied = false;
    for (var c = 0; c < writableColIndices.length; c++) {
      var val = row[writableColIndices[c] - 1];
      if (String(val === null || val === undefined ? "" : val).trim() !== "") {
        occupied = true;
        break;
      }
    }
    if (occupied) lastOccupied = src.dataStartRow + r;
  }
  return lastOccupied + 1;
}
