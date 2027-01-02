/**
 * Life Board OS — Unified Google Apps Script Web App Entrypoint (v4.0)
 *
 * IMPORTANT (Deployment & Security):
 * - DO NOT hardcode tokens or private IDs in source code.
 * - Configure private properties once in Apps Script Project Settings > Script Properties:
 *     LIFE_BOARD_TOKEN               : High-entropy secret token
 *     SPREADSHEET_ID_MAIN            : Main Life Board 2027 Spreadsheet ID
 *     SPREADSHEET_ID_HEALTH          : Health Tracker Spreadsheet ID
 *     SPREADSHEET_ID_FINANCE         : Finance Planner Spreadsheet ID
 *     SPREADSHEET_ID_OUTFIT          : Outfit Planner Spreadsheet ID
 *     SPREADSHEET_ID_MANDALART_2026  : 2026 Mandalart Spreadsheet ID
 *     SPREADSHEET_ID_WORKOUT_LEGACY  : (Optional) Legacy Workout Spreadsheet ID for dry-run only
 *     DOC_ID_MASTERPLAN_2027         : 2027 Master Plan Google Doc ID
 */

function lbConstantTimeEquals_(a, b) {
  var sa = String(a || "");
  var sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function lbVerifyToken_(providedToken) {
  var expected = lbGetPrivateProp_("LIFE_BOARD_TOKEN");
  if (!expected) {
    throw lbMakeError_("SERVER_AUTH_UNCONFIGURED", "서버에 LIFE_BOARD_TOKEN 비공개 속성이 설정되지 않았습니다.", 500);
  }
  if (!lbConstantTimeEquals_(providedToken, expected)) {
    throw lbMakeError_("AUTH_ERROR", "유효하지 않은 접근 토큰입니다.", 401);
  }
}

function lbJsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Pure request dispatcher (callable both from Apps Script `doPost` and isolated test harnesses).
 */
function lbHandleRequest_(payload) {
  try {
    if (!payload || typeof payload !== "object") {
      throw lbMakeError_("INVALID_PAYLOAD", "JSON 요청 본문이 필요합니다.", 400);
    }

    lbVerifyToken_(payload.token);

    var action = String(payload.action || "").trim();
    if (action) {
      switch (action) {
        case "bootstrap":           return lbActionBootstrap_(payload);
        case "listRecords":         return lbActionListRecords_(payload);
        case "getRecord":           return lbActionGetRecord_(payload);
        case "createRecord":        return lbActionCreateRecord_(payload);
        case "updateRecord":        return lbActionUpdateRecord_(payload);
        case "archiveRecord":       return lbActionArchiveRecord_(payload);
        case "restoreRecord":       return lbActionRestoreRecord_(payload);
        case "getChanges":          return lbActionGetChanges_(payload);
        case "getDashboardSummary": return lbActionGetDashboardSummary_(payload);
        case "batchRead":           return lbActionBatchRead_(payload);
        case "batchWrite":          return lbActionBatchWrite_(payload);
        case "getSyncStatus":       return lbActionGetSyncStatus_(payload);
        case "dedupDryRun":         return Object.assign({ ok: true }, lbRunWorkoutDedupDryRun_());
        default:
          throw lbMakeError_("UNKNOWN_ACTION", "알 수 없는 API action입니다: " + action, 400);
      }
    }

    if (payload.mode) {
      return lbLegacyHandleMode_(payload);
    }

    throw lbMakeError_("INVALID_PAYLOAD", "action 또는 mode 파라미터가 필요합니다.", 400);
  } catch (err) {
    var code = (err && err.code) || "INTERNAL_ERROR";
    var status = (err && err.status) || 500;
    var message = (err && err.message) ? String(err.message) : "알 수 없는 서버 오류";
    var response = {
      ok: false,
      code: code,
      status: status,
      error: message
    };
    if (err && err.extra && typeof err.extra === "object") {
      Object.assign(response, err.extra);
    }
    return response;
  }
}

function doPost(e) {
  var payload = null;
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "";
    payload = raw ? JSON.parse(raw) : null;
  } catch (parseErr) {
    return lbJsonOutput_({
      ok: false,
      code: "PARSE_ERROR",
      status: 400,
      error: "요청 JSON 파싱에 실패했습니다."
    });
  }
  return lbJsonOutput_(lbHandleRequest_(payload));
}

function doGet() {
  return lbJsonOutput_({
    ok: true,
    service: "Life Board OS Unified API",
    apiVersion: LB_API_VERSION,
    schemaVersion: LB_SCHEMA_VERSION,
    timezone: LB_CANONICAL_TZ,
    message: "POST 요청과 유효한 인증 토큰이 필요합니다."
  });
}
