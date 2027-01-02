/**
 * Life Board OS — Synchronization Status UI Component (STEP 03)
 *
 * Displays all 9 required sync status states & indicators:
 *   정상, 동기화 중, 부분 성공, 오프라인, 저장 대기, 인증 필요, 충돌 발생, 동기화 실패, 마지막 성공 시각
 * Plus an interactive Data Source Registry & Conflict/Queue inspection modal.
 */

import { DATA_SOURCES } from "../js/data-registry.js";
import { store } from "../js/state.js";
import { computeSyncStatus, SYNC_STATUS } from "../js/sync-state.js";
import { esc, formatDateTime } from "../js/utils.js";
import { openModal } from "./modal.js";

const DOMAIN_LABELS = {
  life_board: "🧭 Life Board 메인 (17)",
  health: "💪 건강 트래커 (7)",
  finance: "💰 재정 플래너 (5)",
  style: "👗 의상 플래너 (2)",
  mandalart_2026: "🗂️ 2026 만다라트 (3)",
  masterplan_2027: "📄 2027 마스터플랜 (1)",
  legacy_archive: "🗄️ 중복 원본 참고 (비활성)",
};

export function formatLastSuccessLabel(lastSuccessAt) {
  if (!lastSuccessAt) return "기록 없음";
  if (/^\d{4}-\d{2}-\d{2}T/.test(String(lastSuccessAt))) {
    return formatDateTime(new Date(lastSuccessAt));
  }
  return String(lastSuccessAt);
}

/**
 * Updates the compact header sync status badge (`#sync-status-pill`) and `#sync-at`.
 */
export function renderHeaderSyncStatus(storeInstance = store) {
  if (typeof document === "undefined") return null;
  const state = storeInstance.getState();
  const snap = computeSyncStatus(state);

  const pill = document.getElementById("sync-status-pill");
  if (pill) {
    let badgeText = snap.label;
    if (snap.code === SYNC_STATUS.PENDING_SAVE) badgeText = `${snap.label} (${snap.pendingCount})`;
    else if (snap.code === SYNC_STATUS.CONFLICT) badgeText = `${snap.label} (${snap.conflictCount})`;
    else if (snap.code === SYNC_STATUS.PARTIAL_SUCCESS) badgeText = `${snap.label} (${snap.failedCount})`;

    pill.className = `sync-pill ${snap.cssClass}`;
    pill.dataset.syncStatus = snap.code;
    pill.setAttribute("aria-label", `동기화 상태: ${badgeText}`);
    pill.title = `${snap.label} · 마지막 성공: ${formatLastSuccessLabel(snap.lastSuccessAt)}`;
    pill.innerHTML = `<span class="${snap.code === SYNC_STATUS.SYNCING ? "spin" : ""}" aria-hidden="true">${snap.icon}</span><span>${esc(badgeText)}</span>`;
  }

  const syncAtEl = document.getElementById("sync-at");
  if (syncAtEl) {
    const formatted = formatLastSuccessLabel(snap.lastSuccessAt);
    syncAtEl.textContent = snap.lastSuccessAt ? formatted.slice(-8) : "";
    syncAtEl.title = `마지막 성공 시각: ${formatted}`;
  }

  const dot = document.getElementById("status-dot");
  if (dot) {
    dot.className = `status-dot ${snap.cssClass}`;
  }

  return snap;
}

/**
 * Reusable status summary card for Settings & Manage screens.
 */
export function renderSyncStatusCard(state) {
  const snap = computeSyncStatus(state);
  const lastSuccess = formatLastSuccessLabel(snap.lastSuccessAt);
  const enabledCount = DATA_SOURCES.filter((s) => s.enabled).length;
  const formulaProtectedCount = DATA_SOURCES.filter((s) => s.formulaFields.length > 0).length;

  return `
    <div class="sync-summary-box">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <span class="sync-pill ${snap.cssClass}" data-sync-status="${snap.code}">
          <span class="${snap.code === SYNC_STATUS.SYNCING ? "spin" : ""}">${snap.icon}</span>
          <span>${esc(snap.label)}</span>
        </span>
        <span style="font-size:.75rem;color:var(--muted);">마지막 성공 시각: <strong>${esc(lastSuccess)}</strong></span>
      </div>
      <div style="font-size:.77rem;color:var(--muted);margin-bottom:8px;">${esc(snap.description)}</div>
      <div class="chip-row" style="margin-top:0;">
        <span class="pill p-gray">등록 원본 ${DATA_SOURCES.length}개 (활성 ${enabledCount})</span>
        <span class="pill p-ok">수식 보호 원본 ${formulaProtectedCount}개</span>
        <span class="pill ${snap.pendingCount ? "p-warn" : "p-gray"}">저장 대기 ${snap.pendingCount}건</span>
        <span class="pill ${snap.conflictCount ? "p-dan" : "p-gray"}">충돌 ${snap.conflictCount}건</span>
        ${snap.failedCount ? `<span class="pill p-warn">부분 실패 ${snap.failedCount}건</span>` : ""}
      </div>
      ${snap.lastError ? `<div class="ev-box" style="margin-top:8px;border-color:#fca5a5;color:#b91c1c;font-size:.75rem;">최근 오류: ${esc(snap.lastError)}</div>` : ""}
    </div>`;
}

/**
 * Opens detailed Sync Status, Conflicts, Pending Queue & Data Source Registry modal.
 */
export function openSyncStatusModal(storeInstance = store) {
  const state = storeInstance.getState();
  const snap = computeSyncStatus(state);
  const grouped = {};
  for (const src of DATA_SOURCES) {
    if (!grouped[src.domain]) grouped[src.domain] = [];
    grouped[src.domain].push(src);
  }

  const conflictsHtml = state.conflicts.length
    ? `<div style="margin-top:12px;">
        <div style="font-weight:800;font-size:.84rem;color:#b91c1c;margin-bottom:6px;">⚡ 동시 수정 충돌 목록 (${state.conflicts.length}건)</div>
        ${state.conflicts.map((c) => `
          <div class="item-row" style="border-color:#fca5a5;">
            <div style="min-width:0;flex:1;">
              <div><strong>${esc(c.sourceKey)}</strong> · <code>${esc(c.recordId.slice(0, 12))}</code></div>
              <div style="font-size:.73rem;color:var(--muted);">기대 버전 v${esc(c.expectedVersion ?? "?")} vs 서버 v${esc(c.currentVersion ?? "?")} · ${esc(c.message)}</div>
            </div>
            <button type="button" class="btn btn-sm" onclick="acceptServerConflict('${esc(c.sourceKey)}','${esc(c.recordId)}')">서버 최신값 적용</button>
          </div>`).join("")}
      </div>`
    : "";

  const pendingHtml = snap.pendingCount > 0
    ? `<div style="margin-top:12px;">
        <div style="font-weight:800;font-size:.84rem;margin-bottom:6px;">⏳ 저장 대기열 (${snap.pendingCount}건)</div>
        <div style="font-size:.74rem;color:var(--muted);margin-bottom:6px;">빠른 기록 ${snap.pendingCaptureCount}건 · 통합 API 쓰기 ${snap.pendingUnifiedCount}건</div>
        <button type="button" class="btn btn-pri btn-sm" onclick="retryAllPendingSync()">🔄 대기 항목 모두 재전송</button>
      </div>`
    : "";

  const sourcesHtml = Object.entries(grouped)
    .map(([domain, list]) => `
      <details style="margin-top:8px;border:1px solid var(--border);border-radius:10px;padding:8px 10px;" ${domain === "life_board" ? "open" : ""}>
        <summary style="cursor:pointer;font-weight:700;font-size:.8rem;">${esc(DOMAIN_LABELS[domain] || domain)}</summary>
        <div style="margin-top:8px;display:grid;gap:6px;">
          ${list.map((src) => {
            const syncMeta = state.sourceSyncMap[src.sourceKey] || {};
            const stPill = !src.enabled
              ? '<span class="pill p-gray">비활성</span>'
              : syncMeta.status === "SYNC_FAILED"
                ? '<span class="pill p-dan">실패</span>'
                : syncMeta.lastSyncAt
                  ? '<span class="pill p-ok">동기화됨</span>'
                  : '<span class="pill p-gray">대기</span>';
            return `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:.74rem;border-top:1px dashed var(--border);padding-top:5px;">
              <div style="min-width:0;flex:1;">
                <div><strong>${esc(src.sheetName)}</strong> <code style="font-size:.69rem;color:var(--muted);">${esc(src.sourceKey)}</code></div>
                <div style="color:var(--muted);font-size:.7rem;">
                  PK: ${esc(src.primaryKey)} · 수식 보호: ${src.formulaFields.length}열 · 마지막: ${esc(formatLastSuccessLabel(syncMeta.lastSyncAt))}
                </div>
              </div>
              <div>${stPill}</div>
            </div>`;
          }).join("")}
        </div>
      </details>`)
    .join("");

  openModal({
    title: "🔄 동기화 상태 & 통합 데이터 원본",
    bodyHtml: `
      ${renderSyncStatusCard(state)}
      ${conflictsHtml}
      ${pendingHtml}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
        <button type="button" class="btn btn-pri btn-sm" onclick="closeModal();syncAllSheets()">↻ 지금 전체 동기화</button>
        <button type="button" class="btn btn-sm" onclick="closeModal();openSettingsModal()">🔑 연결/토큰 설정</button>
      </div>
      <div style="margin-top:12px;">
        <div style="font-weight:800;font-size:.82rem;margin-bottom:4px;">📚 Data Source Registry (${DATA_SOURCES.length}개 원본)</div>
        ${sourcesHtml}
      </div>`,
  });
}
