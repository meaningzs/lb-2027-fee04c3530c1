/**
 * Life Board OS — 9-State Synchronization Status Machine (STEP 03)
 *
 * Explicitly distinguishes:
 *  1. SYNCED          (정상)
 *  2. SYNCING         (동기화 중)
 *  3. PARTIAL_SUCCESS (부분 성공)
 *  4. OFFLINE         (오프라인)
 *  5. PENDING_SAVE    (저장 대기)
 *  6. AUTH_REQUIRED   (인증 필요)
 *  7. CONFLICT        (충돌 발생)
 *  8. SYNC_FAILED     (동기화 실패)
 *  9. lastSuccessAt   (마지막 성공 시각)
 */

export const SYNC_STATUS = Object.freeze({
  SYNCED: "SYNCED",
  SYNCING: "SYNCING",
  PARTIAL_SUCCESS: "PARTIAL_SUCCESS",
  OFFLINE: "OFFLINE",
  PENDING_SAVE: "PENDING_SAVE",
  AUTH_REQUIRED: "AUTH_REQUIRED",
  CONFLICT: "CONFLICT",
  SYNC_FAILED: "SYNC_FAILED",
});

export const SYNC_STATUS_META = Object.freeze({
  [SYNC_STATUS.SYNCED]: {
    code: SYNC_STATUS.SYNCED,
    label: "정상",
    icon: "●",
    cssClass: "st-synced",
    description: "모든 연결된 데이터 원본이 최신 상태로 동기화되었습니다.",
  },
  [SYNC_STATUS.SYNCING]: {
    code: SYNC_STATUS.SYNCING,
    label: "동기화 중",
    icon: "↻",
    cssClass: "st-syncing",
    description: "Google Sheets / Apps Script와 데이터를 동기화하는 중입니다.",
  },
  [SYNC_STATUS.PARTIAL_SUCCESS]: {
    code: SYNC_STATUS.PARTIAL_SUCCESS,
    label: "부분 성공",
    icon: "◐",
    cssClass: "st-partial",
    description: "일부 원본 동기화에 실패했으나 나머지 원본은 최신 상태입니다.",
  },
  [SYNC_STATUS.OFFLINE]: {
    code: SYNC_STATUS.OFFLINE,
    label: "오프라인",
    icon: "📡",
    cssClass: "st-offline",
    description: "오프라인 상태입니다. 변경 사항은 대기열에 안전하게 보관됩니다.",
  },
  [SYNC_STATUS.PENDING_SAVE]: {
    code: SYNC_STATUS.PENDING_SAVE,
    label: "저장 대기",
    icon: "⏳",
    cssClass: "st-pending",
    description: "아직 서버로 전송되지 않은 로컬 저장 대기 항목이 있습니다.",
  },
  [SYNC_STATUS.AUTH_REQUIRED]: {
    code: SYNC_STATUS.AUTH_REQUIRED,
    label: "인증 필요",
    icon: "🔑",
    cssClass: "st-auth",
    description: "Apps Script URL 및 유효한 접근 토큰 설정 또는 재인증이 필요합니다.",
  },
  [SYNC_STATUS.CONFLICT]: {
    code: SYNC_STATUS.CONFLICT,
    label: "충돌 발생",
    icon: "⚡",
    cssClass: "st-conflict",
    description: "동시 수정 버전 충돌이 감지되었습니다. 최신 서버 데이터와 대조가 필요합니다.",
  },
  [SYNC_STATUS.SYNC_FAILED]: {
    code: SYNC_STATUS.SYNC_FAILED,
    label: "동기화 실패",
    icon: "✕",
    cssClass: "st-failed",
    description: "서버 동기화에 실패했습니다. 네트워크 또는 백엔드 상태를 확인해주세요.",
  },
});

/**
 * Computes the canonical sync status snapshot from application state & connectivity.
 */
export function computeSyncStatus(state, { isOnline } = {}) {
  const online = typeof isOnline === "boolean"
    ? isOnline
    : typeof navigator !== "undefined"
      ? navigator.onLine !== false
      : true;

  const cfg = (state && state.cfg) || {};
  const syncState = (state && state.syncState) || {};
  const pendingCaptureCount = Array.isArray(state && state.pendingQueue) ? state.pendingQueue.length : 0;
  const pendingUnifiedCount = Array.isArray(state && state.unifiedPendingOps) ? state.unifiedPendingOps.length : 0;
  const pendingCount = pendingCaptureCount + pendingUnifiedCount;
  const conflicts = Array.isArray(state && state.conflicts) ? state.conflicts : [];
  const failedSheets = Array.isArray(syncState.failedSheets) ? syncState.failedSheets : [];
  const lastSuccessAt = syncState.lastSuccessAt || cfg.lastSync || null;
  const configured = Boolean(cfg.apiUrl && cfg.token);

  let code;
  if (!online) {
    code = SYNC_STATUS.OFFLINE;
  } else if (!configured || syncState.authRequired) {
    code = SYNC_STATUS.AUTH_REQUIRED;
  } else if (syncState.syncing) {
    code = SYNC_STATUS.SYNCING;
  } else if (conflicts.length > 0) {
    code = SYNC_STATUS.CONFLICT;
  } else if (pendingCount > 0) {
    code = SYNC_STATUS.PENDING_SAVE;
  } else if (syncState.lastError && !syncState.partialSuccess) {
    code = SYNC_STATUS.SYNC_FAILED;
  } else if (syncState.partialSuccess || failedSheets.length > 0) {
    code = SYNC_STATUS.PARTIAL_SUCCESS;
  } else {
    code = SYNC_STATUS.SYNCED;
  }

  const meta = SYNC_STATUS_META[code];
  return {
    ...meta,
    isOnline: online,
    configured,
    lastSuccessAt,
    pendingCount,
    pendingCaptureCount,
    pendingUnifiedCount,
    conflictCount: conflicts.length,
    failedCount: failedSheets.length,
    lastError: syncState.lastError || "",
  };
}
