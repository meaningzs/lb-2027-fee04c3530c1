/**
 * Life Board OS — Shared Form Validation Module
 */

import { SUPPORTED_CURRENCIES, SUPPORTED_DATE_FORMATS, SUPPORTED_TIMEZONES } from "./config.js";

function makeResult(errors = []) {
  const fieldErrors = {};
  for (const err of errors) {
    if (err.field && !fieldErrors[err.field]) {
      fieldErrors[err.field] = err.message;
    }
  }
  return {
    valid: errors.length === 0,
    errors,
    fieldErrors,
    firstMessage: errors.length ? errors[0].message : "",
  };
}

export function validateRequired(value, label, field = "") {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return { field, code: "REQUIRED", message: `${label}을(를) 입력해주세요.` };
  }
  return null;
}

export function validateAppsScriptUrl(url, field = "apiUrl") {
  const trimmed = String(url ?? "").trim();
  if (!trimmed) {
    return { field, code: "REQUIRED", message: "Apps Script 웹 앱 URL을 입력해주세요." };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { field, code: "INVALID_URL", message: "올바른 URL 형식이 아닙니다. (예: https://script.google.com/macros/s/.../exec)" };
  }
  const isLocalTest = parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (parsed.protocol !== "https:" && !isLocalTest) {
    return { field, code: "UNSAFE_PROTOCOL", message: "https://로 시작하는 웹 앱 URL을 입력해주세요." };
  }
  return null;
}

export function validateToken(token, field = "token") {
  const trimmed = String(token ?? "").trim();
  if (!trimmed) {
    return { field, code: "REQUIRED", message: "접근 토큰(LIFE_BOARD_TOKEN)을 입력해주세요." };
  }
  if (trimmed.length < 4) {
    return { field, code: "TOKEN_TOO_SHORT", message: "접근 토큰은 4자 이상이어야 합니다." };
  }
  return null;
}

export function validateDateStr(dateStr, field = "date", { required = true } = {}) {
  const trimmed = String(dateStr ?? "").trim();
  if (!trimmed) {
    return required ? { field, code: "REQUIRED", message: "날짜를 선택해주세요." } : null;
  }
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    return { field, code: "INVALID_DATE", message: "날짜 형식이 올바르지 않습니다. (YYYY-MM-DD)" };
  }
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== mo || check.getUTCDate() !== d) {
    return { field, code: "INVALID_DATE", message: "존재하지 않는 날짜입니다." };
  }
  return null;
}

export function validateTimeStr(timeStr, field = "time", { required = false } = {}) {
  const trimmed = String(timeStr ?? "").trim();
  if (!trimmed) {
    return required ? { field, code: "REQUIRED", message: "시간을 입력해주세요." } : null;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
    return { field, code: "INVALID_TIME", message: "시간 형식이 올바르지 않습니다. (HH:MM)" };
  }
  return null;
}

export function validateNumberRange(value, { min = -Infinity, max = Infinity, integer = false, label = "값", field = "", optional = false } = {}) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    return optional ? null : { field, code: "REQUIRED", message: `${label}을(를) 입력해주세요.` };
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return { field, code: "NOT_A_NUMBER", message: `${label}은(는) 숫자로 입력해주세요.` };
  }
  if (integer && !Number.isInteger(num)) {
    return { field, code: "NOT_INTEGER", message: `${label}은(는) 정수로 입력해주세요.` };
  }
  if (num < min || num > max) {
    return { field, code: "OUT_OF_RANGE", message: `${label}은(는) ${min}~${max} 범위로 입력해주세요.` };
  }
  return null;
}

export function validateUrlOptional(url, field = "url") {
  const trimmed = String(url ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { field, code: "INVALID_URL", message: "http:// 또는 https:// 이미지 URL만 입력할 수 있습니다." };
    }
    return null;
  } catch {
    return { field, code: "INVALID_URL", message: "올바른 이미지 URL 형식이 아닙니다." };
  }
}

export function validateImageFile(file, { maxSizeMB = 15 } = {}) {
  if (!file) return { field: "file", code: "REQUIRED", message: "이미지 파일을 선택해주세요." };
  if (file.type && !file.type.startsWith("image/")) {
    return { field: "file", code: "INVALID_FILE_TYPE", message: "이미지 파일만 업로드할 수 있습니다." };
  }
  if (typeof file.size === "number" && file.size > maxSizeMB * 1024 * 1024) {
    return { field: "file", code: "FILE_TOO_LARGE", message: `이미지 용량은 ${maxSizeMB}MB 이하만 지원합니다.` };
  }
  return null;
}

export function validateConfigForm({ apiUrl, token }) {
  const errors = [
    validateAppsScriptUrl(apiUrl, "cfg-url"),
    validateToken(token, "cfg-tok"),
  ].filter(Boolean);
  return makeResult(errors);
}

export function validateCaptureForm({ text, durationMin, date, time, satisfaction }) {
  const errors = [
    validateRequired(text, "내용", "cap-input"),
    durationMin !== "" && durationMin != null && Number(durationMin) !== 0
      ? validateNumberRange(durationMin, { min: 1, max: 1440, integer: true, label: "소요시간(분)", field: "cap-duration-custom", optional: true })
      : null,
    date ? validateDateStr(date, "cap-date", { required: false }) : null,
    time ? validateTimeStr(time, "cap-time", { required: false }) : null,
    satisfaction != null
      ? validateNumberRange(satisfaction, { min: 1, max: 5, integer: true, label: "만족도", field: "satisfaction", optional: true })
      : null,
  ].filter(Boolean);
  return makeResult(errors);
}

export function validateGoalEditForm({ initialGoal, targetCount }) {
  const errors = [
    validateRequired(initialGoal, "연초 목표", "mg-title"),
    validateNumberRange(targetCount, { min: 1, max: 9999, integer: true, label: "목표 횟수", field: "mg-t" }),
  ].filter(Boolean);
  return makeResult(errors);
}

export function validateDailyLogForm({ date, oneLine }) {
  const errors = [
    validateDateStr(date, "daily-date", { required: true }),
    validateRequired(oneLine, "하루 한 줄", "daily-line"),
  ].filter(Boolean);
  return makeResult(errors);
}

export function validateReflectionAreaForm({ area }) {
  const errors = [validateRequired(area, "영역 이름", "area")].filter(Boolean);
  return makeResult(errors);
}

export function validatePhotoForm({ url }) {
  const errors = [validateUrlOptional(url, "url")].filter(Boolean);
  return makeResult(errors);
}

export function validatePreferencesForm({ timezone, currency, dateFormat }) {
  const errors = [];
  if (!SUPPORTED_TIMEZONES.some((t) => t.value === timezone)) {
    errors.push({ field: "pref-timezone", code: "UNSUPPORTED_TZ", message: "지원하지 않는 시간대입니다." });
  }
  if (!SUPPORTED_CURRENCIES.some((c) => c.value === currency)) {
    errors.push({ field: "pref-currency", code: "UNSUPPORTED_CURRENCY", message: "지원하지 않는 통화입니다." });
  }
  if (!SUPPORTED_DATE_FORMATS.some((f) => f.value === dateFormat)) {
    errors.push({ field: "pref-date-format", code: "UNSUPPORTED_DATE_FORMAT", message: "지원하지 않는 날짜 형식입니다." });
  }
  return makeResult(errors);
}

export function clearFieldErrors(root = typeof document !== "undefined" ? document : null) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll(".input-invalid").forEach((el) => el.classList.remove("input-invalid"));
  root.querySelectorAll(".field-error").forEach((el) => el.remove());
}

export function applyFieldErrors(fieldErrors = {}, root = typeof document !== "undefined" ? document : null) {
  if (!root) return;
  clearFieldErrors(root);
  Object.entries(fieldErrors).forEach(([fieldId, msg]) => {
    const el = root.getElementById ? root.getElementById(fieldId) : root.querySelector(`#${fieldId}`);
    if (!el) return;
    el.classList.add("input-invalid");
    const errEl = (root.ownerDocument || document).createElement("div");
    errEl.className = "field-error";
    errEl.textContent = msg;
    el.insertAdjacentElement("afterend", errEl);
  });
}
