/**
 * Life Board OS — Shared Utilities & Date/Timezone/Number/Currency Formatting
 * Fixes STEP 01 UTC toISOString() timezone drift by using configurable IANA timezone formatting.
 */

import { DEFAULT_PREFS } from "./config.js";

let activePrefsProvider = () => DEFAULT_PREFS;

export function bindPrefsProvider(fn) {
  if (typeof fn === "function") activePrefsProvider = fn;
}

export function getActivePrefs() {
  try {
    return { ...DEFAULT_PREFS, ...(activePrefsProvider() || {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function genUUID() {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return "req-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}

export function parseJsonArr(v) {
  if (Array.isArray(v)) return v;
  try {
    const a = JSON.parse(v || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

export function parseJsonObj(v) {
  if (v && typeof v === "object" && !Array.isArray(v)) return v;
  try {
    const o = JSON.parse(v || "{}");
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}

export function pctOf(g) {
  return Number(String((g && g.Progress) || "").replace(/[^0-9.]/g, "")) || 0;
}

/**
 * Extract timezone-accurate calendar parts using Intl.DateTimeFormat.
 */
export function getDateParts(date = new Date(), timeZone = getActivePrefs().timezone) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return { year: "1970", month: "01", day: "01", hour: "00", minute: "00", second: "00" };
  }
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = {};
    for (const p of fmt.formatToParts(d)) {
      if (p.type !== "literal") parts[p.type] = p.value;
    }
    const hour = parts.hour === "24" ? "00" : (parts.hour || "00");
    return {
      year: parts.year || String(d.getFullYear()),
      month: parts.month || String(d.getMonth() + 1).padStart(2, "0"),
      day: parts.day || String(d.getDate()).padStart(2, "0"),
      hour,
      minute: parts.minute || String(d.getMinutes()).padStart(2, "0"),
      second: parts.second || String(d.getSeconds()).padStart(2, "0"),
    };
  } catch {
    return {
      year: String(d.getFullYear()),
      month: String(d.getMonth() + 1).padStart(2, "0"),
      day: String(d.getDate()).padStart(2, "0"),
      hour: String(d.getHours()).padStart(2, "0"),
      minute: String(d.getMinutes()).padStart(2, "0"),
      second: String(d.getSeconds()).padStart(2, "0"),
    };
  }
}

/**
 * Returns YYYY-MM-DD in the configured timezone (default: Asia/Seoul).
 */
export function localDateStr(d = new Date(), timeZone = getActivePrefs().timezone) {
  const p = getDateParts(d, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * Returns HH:MM in the configured timezone (default: Asia/Seoul).
 */
export function nowTimeStr(d = new Date(), timeZone = getActivePrefs().timezone) {
  const p = getDateParts(d, timeZone);
  return `${p.hour}:${p.minute}`;
}

/**
 * Shifts a YYYY-MM-DD string (or Date) by offsetDays safely without UTC drift.
 */
export function addDaysToDateStr(baseDateStr, offsetDays = 0) {
  const m = String(baseDateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return localDateStr(new Date(Date.now() + offsetDays * 86400000));
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(offsetDays || 0)));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const da = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

/**
 * Returns the date string for offset days from "today" in the configured timezone.
 */
export function offsetTodayStr(offsetDays = 0, timeZone = getActivePrefs().timezone, now = new Date()) {
  const today = localDateStr(now, timeZone);
  return addDaysToDateStr(today, offsetDays);
}

/**
 * Formats a YYYY-MM-DD or Date according to user preference.
 */
export function formatDate(value, opts = {}) {
  const prefs = getActivePrefs();
  const dateFormat = opts.dateFormat || prefs.dateFormat || "YYYY-MM-DD";
  const timeZone = opts.timeZone || prefs.timezone || "Asia/Seoul";
  if (!value) return "";
  let y, m, d;
  const isoMatch = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    [, y, m, d] = isoMatch;
  } else {
    const parts = getDateParts(value, timeZone);
    y = parts.year;
    m = parts.month;
    d = parts.day;
  }
  if (dateFormat === "YYYY.MM.DD") return `${y}.${m}.${d}`;
  if (dateFormat === "YYYY/MM/DD") return `${y}/${m}/${d}`;
  if (dateFormat === "KO_LONG") return `${Number(y)}년 ${Number(m)}월 ${Number(d)}일`;
  return `${y}-${m}-${d}`;
}

export function formatDateTime(value = new Date(), opts = {}) {
  const prefs = getActivePrefs();
  const timeZone = opts.timeZone || prefs.timezone || "Asia/Seoul";
  const locale = opts.locale || prefs.locale || "ko-KR";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value || "");
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(d);
  } catch {
    return d.toLocaleString(locale);
  }
}

export function formatMinutes(totalMin) {
  const m = Math.max(0, Math.round(Number(totalMin) || 0));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}분`;
  return `${h}시간${r ? ` ${r}분` : ""}`;
}

export function formatNumber(value, opts = {}) {
  const prefs = getActivePrefs();
  const locale = opts.locale || prefs.locale || "ko-KR";
  const num = Number(value);
  if (!Number.isFinite(num)) return "-";
  try {
    return new Intl.NumberFormat(locale, {
      maximumFractionDigits: opts.maximumFractionDigits ?? 2,
      minimumFractionDigits: opts.minimumFractionDigits ?? 0,
    }).format(num);
  } catch {
    return String(num);
  }
}

export function formatCurrency(amount, opts = {}) {
  const prefs = getActivePrefs();
  const currency = opts.currency || prefs.currency || "KRW";
  const locale = opts.locale || prefs.locale || "ko-KR";
  const num = Number(amount);
  if (!Number.isFinite(num)) return "-";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "KRW" || currency === "JPY" ? 0 : 2,
    }).format(num);
  } catch {
    return `${formatNumber(num, { locale })} ${currency}`;
  }
}

export function formatPercent(value, digits = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0%";
  return `${num.toFixed(digits)}%`;
}

/**
 * Life Board plan year rule: from November onward, plan year is next year.
 */
export function planYearFor(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})/);
  if (!m) {
    const p = getDateParts(new Date());
    return String(Number(p.year) + (Number(p.month) >= 11 ? 1 : 0));
  }
  const y = Number(m[1]);
  const mo = Number(m[2]);
  return String(y + (mo >= 11 ? 1 : 0));
}

/**
 * Resolves a relative asset/page path safely under GitHub Pages project subpaths
 * (e.g. /lb-2027-fee04c3530c1/index.html -> /lb-2027-fee04c3530c1/widget.html).
 */
export function resolveAppPath(relativePath, baseHref) {
  const clean = String(relativePath || "./").replace(/^\/+/, "");
  const base = baseHref || (typeof document !== "undefined" ? document.baseURI : "http://localhost/");
  try {
    return new URL(clean, base).toString();
  } catch {
    return `./${clean}`;
  }
}
