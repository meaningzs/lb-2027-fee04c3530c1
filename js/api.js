/**
 * Life Board OS — Shared API Client & Standardized Error Handling
 * Preserves Apps Script text/plain POST protocol to avoid CORS preflight.
 */

import { store } from "./state.js";

export class AppError extends Error {
  constructor(message, { code = "UNKNOWN_ERROR", status = 0, cause = null, retryable = false, data = null } = {}) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.cause = cause;
    this.retryable = retryable;
    this.data = data;
  }
}

export function normalizeError(err, fallback = "알 수 없는 오류가 발생했습니다.") {
  if (err instanceof AppError) return err;
  if (err && err.name === "AbortError") {
    return new AppError("요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.", {
      code: "TIMEOUT",
      cause: err,
      retryable: true,
    });
  }
  if (err instanceof TypeError) {
    return new AppError("네트워크에 연결할 수 없습니다. 인터넷 상태와 URL을 확인해주세요.", {
      code: "NETWORK_ERROR",
      cause: err,
      retryable: true,
    });
  }
  const message = (err && err.message) ? String(err.message) : fallback;
  return new AppError(message, { code: "UNKNOWN_ERROR", cause: err });
}

export function rowsToObjects(rows) {
  if (!Array.isArray(rows) || rows.length < 1) return [];
  const headers = rows[0].map((x) => String(x || "").trim());
  return rows
    .slice(1)
    .filter((r) => Array.isArray(r) && r.some((c) => String(c ?? "").trim() !== ""))
    .map((r) => {
      const obj = {};
      headers.forEach((k, i) => {
        obj[k] = r[i] ?? "";
      });
      return obj;
    });
}

let onMissingConfigCallback = null;
let onErrorLoggedCallback = null;

export function configureApiHooks({ onMissingConfig, onError } = {}) {
  if (typeof onMissingConfig === "function") onMissingConfigCallback = onMissingConfig;
  if (typeof onError === "function") onErrorLoggedCallback = onError;
}

export async function apiPost(bodyObj, opts = {}) {
  const {
    timeoutMs = 25000,
    fetchImpl = globalThis.fetch,
    storeInstance = store,
    openModalOnMissing = true,
  } = opts;

  const { cfg } = storeInstance.getState();
  if (!cfg.apiUrl || !cfg.token) {
    if (openModalOnMissing && onMissingConfigCallback) {
      onMissingConfigCallback();
    }
    throw new AppError("URL과 토큰을 먼저 입력하세요.", { code: "CONFIG_MISSING", retryable: false });
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new AppError("오프라인 상태입니다. 온라인 복귀 후 다시 시도해주세요.", {
      code: "OFFLINE",
      retryable: true,
    });
  }

  if (typeof fetchImpl !== "function") {
    throw new AppError("fetch API를 사용할 수 없습니다.", { code: "ENV_UNSUPPORTED" });
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetchImpl(cfg.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ token: cfg.token, ...bodyObj }),
      signal: controller ? controller.signal : undefined,
    });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (parseErr) {
      throw new AppError("응답 JSON 파싱 실패", {
        code: "PARSE_ERROR",
        status: res.status || 0,
        cause: parseErr,
        retryable: res.status >= 500,
      });
    }

    if (!res.ok || !data || !data.ok) {
      const msg = (data && data.error) || `요청 거부 (HTTP ${res.status || 0})`;
      const serverStatus = (data && Number(data.status)) || res.status || 0;
      const serverCode =
        (data && data.code) ||
        (serverStatus === 401 || serverStatus === 403 ? "AUTH_ERROR" : serverStatus === 409 ? "CONFLICT" : "API_ERROR");
      throw new AppError(msg, {
        code: serverCode,
        status: serverStatus,
        retryable: serverStatus >= 500 || serverCode === "LOCK_TIMEOUT",
        data: data || null,
      });
    }

    return data;
  } catch (rawErr) {
    const normalized = normalizeError(rawErr);
    if (onErrorLoggedCallback) onErrorLoggedCallback(normalized, bodyObj);
    throw normalized;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function readSheet(name, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const data = await apiPost({ mode: "read", sheet: name }, opts);
  const state = storeInstance.getState();
  state.cache[name] = rowsToObjects(data.rows || []);
  storeInstance.saveCache();
  return state.cache[name];
}
