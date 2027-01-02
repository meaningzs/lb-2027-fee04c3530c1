/**
 * Life Board OS — Settings & Data Management Module
 * Provides:
 * - Backend connection settings modal (with shared form validation)
 * - Per-module activation/deactivation toggles (Requirement #10)
 * - Date / Timezone / Currency / Format configuration (Requirement #8)
 * - Mood dynamic theme toggle & Storage migration diagnostics (Requirement #14)
 */

import {
  APP_VERSION,
  MODULE_DEFINITIONS,
  ROADMAP_MODULES,
  STORAGE_SCHEMA_VERSION,
  SUPPORTED_CURRENCIES,
  SUPPORTED_DATE_FORMATS,
  SUPPORTED_TIMEZONES,
} from "../../js/config.js";
import { store } from "../../js/state.js";
import { syncAllSheets } from "../../js/sync.js";
import { esc, formatCurrency, formatDate, formatNumber, localDateStr, nowTimeStr } from "../../js/utils.js";
import { applyFieldErrors, validateConfigForm, validatePreferencesForm } from "../../js/validation.js";
import { closeModal, openModal } from "../../components/modal.js";
import { renderSyncStatusCard } from "../../components/sync-status.js";
import { toast } from "../../components/toast.js";
import { applyMoodTheme } from "../today/index.js";

let onNavRefreshCallback = () => {};
let onAppRenderCallback = () => {};

export function configureSettingsHooks({ onNavRefresh, onAppRender } = {}) {
  if (typeof onNavRefresh === "function") onNavRefreshCallback = onNavRefresh;
  if (typeof onAppRender === "function") onAppRenderCallback = onAppRender;
}

export function openSettingsModal() {
  const { cfg } = store.getState();
  openModal({
    title: "🔑 백엔드 연결 설정",
    bodyHtml: `
      <div style="font-size:.77rem;color:var(--muted);margin-bottom:10px;">URL과 토큰은 <strong>이 기기의 localStorage에만</strong> 저장됩니다.</div>
      <div class="f-row"><label for="cfg-url">Apps Script 웹 앱 URL</label><input id="cfg-url" value="${esc(cfg.apiUrl)}" placeholder="https://script.google.com/macros/s/.../exec" /></div>
      <div class="f-row"><label for="cfg-tok">접근 토큰 (LIFE_BOARD_TOKEN)</label><input type="password" id="cfg-tok" value="${esc(cfg.token)}" placeholder="토큰 붙여넣기" /></div>
      <div style="font-size:.73rem;color:var(--muted);margin-bottom:12px;">최근 동기화: ${esc(cfg.lastSync || "없음")}</div>
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-dan btn-sm" onclick="clearLocal()">초기화</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">닫기</button>
          <button type="button" class="btn btn-pri" onclick="saveAndSync()">저장 및 동기화</button>
        </div>
      </div>`,
  });
}

export async function saveAndSync() {
  const urlEl = document.getElementById("cfg-url");
  const tokEl = document.getElementById("cfg-tok");
  const apiUrl = urlEl ? urlEl.value.trim() : "";
  const token = tokEl ? tokEl.value.trim() : "";

  const validation = validateConfigForm({ apiUrl, token });
  if (!validation.valid) {
    applyFieldErrors(validation.fieldErrors, document.getElementById("modal-body"));
    toast(validation.firstMessage, "warn");
    return false;
  }

  const state = store.getState();
  state.cfg.apiUrl = apiUrl;
  state.cfg.token = token;
  store.saveCfg();
  closeModal();
  await syncAllSheets();
  return true;
}

export function clearLocal() {
  if (typeof confirm === "function" && !confirm("이 기기의 URL·토큰·캐시를 모두 삭제할까요?")) {
    return;
  }
  store.resetLocalData();
  closeModal();
  onAppRenderCallback();
  toast("🧹 초기화되었습니다.", "ok");
}

export function toggleModuleFlag(moduleId, enabled) {
  store.setModuleEnabled(moduleId, enabled);
  onNavRefreshCallback();
  onAppRenderCallback();
  const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
  toast(`${def ? def.label : moduleId} 모듈이 ${enabled ? "활성화" : "비활성화"}되었습니다.`, "ok");
}

export function savePreferencesForm() {
  const tz = document.getElementById("pref-timezone")?.value || "Asia/Seoul";
  const cur = document.getElementById("pref-currency")?.value || "KRW";
  const df = document.getElementById("pref-date-format")?.value || "YYYY-MM-DD";
  const moodDyn = Boolean(document.getElementById("pref-mood-theme")?.checked);

  const validation = validatePreferencesForm({ timezone: tz, currency: cur, dateFormat: df });
  if (!validation.valid) {
    applyFieldErrors(validation.fieldErrors, document.getElementById("tab-settings"));
    toast(validation.firstMessage, "warn");
    return false;
  }

  store.savePrefs({
    timezone: tz,
    currency: cur,
    dateFormat: df,
    moodDynamicTheme: moodDyn,
  });
  applyMoodTheme(store.getState());
  onAppRenderCallback();
  toast("✅ 환경 설정이 저장되었습니다.", "ok");
  return true;
}

export function renderSettings() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-settings");
  if (!el) return;

  const state = store.getState();
  const { prefs, cfg, migrationReport } = state;
  const previewDate = formatDate(localDateStr(), { dateFormat: prefs.dateFormat, timeZone: prefs.timezone });
  const previewTime = nowTimeStr(new Date(), prefs.timezone);
  const previewMoney = formatCurrency(1250000, { currency: prefs.currency, locale: prefs.locale });
  const previewNum = formatNumber(12345.67, { locale: prefs.locale });

  el.innerHTML = `
    <div class="g2">
      <div class="card">
        <div class="card-hd"><span>🧩 기능(모듈) 활성화 · 비활성화</span><span class="pill p-pri">${APP_VERSION}</span></div>
        <div style="font-size:.78rem;color:var(--muted);margin-bottom:10px;">사용하지 않는 메뉴를 상단/모바일 내비게이션에서 숨기거나 다시 켤 수 있어요. 핵심 탭(Today, 설정)은 항상 유지됩니다.</div>
        ${MODULE_DEFINITIONS.map((m) => {
          const enabled = store.isModuleEnabled(m.id);
          return `<div class="toggle-row">
            <div style="min-width:0;flex:1;">
              <div><strong>${esc(m.label)}</strong> ${m.locked ? '<span class="pill p-gray">필수</span>' : enabled ? '<span class="pill p-ok">활성</span>' : '<span class="pill p-warn">비활성</span>'}</div>
              <div style="font-size:.73rem;color:var(--muted);margin-top:2px;">${esc(m.description)}</div>
            </div>
            <label class="toggle-switch" aria-label="${esc(m.label)} 모듈 전환">
              <input type="checkbox" ${enabled ? "checked" : ""} ${m.locked ? "disabled" : ""} onchange="toggleModuleFlag('${esc(m.id)}', this.checked)" />
            </label>
          </div>`;
        }).join("")}
      </div>

      <div class="card">
        <div class="card-hd"><span>🌐 날짜 · 시간대 · 통화 · 테마 설정</span></div>
        <div class="f-row">
          <label for="pref-timezone">시간대 (Timezone)</label>
          <select id="pref-timezone">
            ${SUPPORTED_TIMEZONES.map((t) => `<option value="${esc(t.value)}" ${prefs.timezone === t.value ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
          </select>
        </div>
        <div class="f-row">
          <label for="pref-date-format">날짜 표시 형식</label>
          <select id="pref-date-format">
            ${SUPPORTED_DATE_FORMATS.map((f) => `<option value="${esc(f.value)}" ${prefs.dateFormat === f.value ? "selected" : ""}>${esc(f.label)}</option>`).join("")}
          </select>
        </div>
        <div class="f-row">
          <label for="pref-currency">기본 통화 (Finance OS 호환)</label>
          <select id="pref-currency">
            ${SUPPORTED_CURRENCIES.map((c) => `<option value="${esc(c.value)}" ${prefs.currency === c.value ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
          </select>
        </div>
        <div class="f-row">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" id="pref-mood-theme" ${prefs.moodDynamicTheme !== false ? "checked" : ""} style="width:auto;" />
            <span>감정 선택에 따른 동적 히어로 테마 적용</span>
          </label>
        </div>
        <div class="ev-box" style="margin-top:8px;">
          <strong>적용 미리보기</strong>
          <div style="font-size:.78rem;color:var(--muted);margin-top:4px;">
            날짜/시각: <strong>${esc(previewDate)} ${esc(previewTime)}</strong> (${esc(prefs.timezone)})<br/>
            숫자: <strong>${esc(previewNum)}</strong> · 통화: <strong>${esc(previewMoney)}</strong>
          </div>
        </div>
        <div style="text-align:right;margin-top:10px;">
          <button type="button" class="btn btn-pri" onclick="savePreferencesForm()">설정 저장</button>
        </div>
      </div>
    </div>

    <div class="g2">
      <div class="card">
        <div class="card-hd"><span>🔑 백엔드 연결 &amp; 통합 동기화 상태</span></div>
        ${renderSyncStatusCard(state)}
        <div style="font-size:.82rem;line-height:1.7;margin:10px 0;">
          <div>연결 상태: ${store.isConfigured() ? '<span class="pill p-ok">설정됨</span>' : '<span class="pill p-warn">미설정</span>'}</div>
          <div>로컬 스키마 버전: <strong>v${STORAGE_SCHEMA_VERSION}</strong> (마이그레이션: ${migrationReport.migrated ? `v${migrationReport.fromVersion} → v${migrationReport.toVersion}` : "최신 유지"})</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-pri btn-sm" onclick="openSettingsModal()">🔑 연결 설정 열기</button>
          <button type="button" class="btn btn-sm" onclick="openSyncStatusModal()">📚 원본 레지스트리 · 동기화 상세</button>
          <button type="button" class="btn btn-sm" onclick="syncAllSheets()">↻ 전체 동기화</button>
          <button type="button" class="btn btn-dan btn-sm" onclick="clearLocal()">🧹 로컬 캐시/연결 초기화</button>
        </div>
      </div>

      <div class="card">
        <div class="card-hd"><span>🗺️ Life Board OS 확장 모듈 슬롯 (STEP 03+)</span></div>
        <div style="font-size:.78rem;color:var(--muted);margin-bottom:8px;">다음 단계에서 단계적으로 연결될 모듈 구조입니다.</div>
        <div class="chip-row">
          ${ROADMAP_MODULES.map((r) => `<span class="pill p-gray" title="${esc(r.dir)}">${esc(r.label)}</span>`).join("")}
        </div>
      </div>
    </div>`;
}

export function bindSettingsGlobals(target = globalThis) {
  target.openSettingsModal = openSettingsModal;
  target.saveAndSync = saveAndSync;
  target.clearLocal = clearLocal;
  target.toggleModuleFlag = toggleModuleFlag;
  target.savePreferencesForm = savePreferencesForm;
}
