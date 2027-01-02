/**
 * Life Board OS — Bottom Sheet, Confirmation Dialog & Undo Banner Components (STEP 04)
 */

import { esc } from "../js/utils.js";

let overlayBound = false;
let lastSheetFocus = null;
let confirmResolver = null;
let undoHandler = null;
let undoTimer = null;

export function initOverlays() {
  if (typeof document === "undefined" || overlayBound) return;

  const sheetBg = document.getElementById("sheet-bg");
  if (sheetBg) {
    sheetBg.addEventListener("click", (e) => {
      if (e.target === sheetBg) closeBottomSheet();
    });
  }

  const confirmBg = document.getElementById("confirm-bg");
  if (confirmBg) {
    confirmBg.addEventListener("click", (e) => {
      if (e.target === confirmBg) resolveConfirm(false);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (isConfirmOpen()) {
      resolveConfirm(false);
      return;
    }
    if (isBottomSheetOpen()) {
      closeBottomSheet();
    }
  });

  overlayBound = true;
}

export function isBottomSheetOpen() {
  if (typeof document === "undefined") return false;
  const el = document.getElementById("sheet-bg");
  return Boolean(el && el.classList.contains("open"));
}

export function openBottomSheet({ title = "", bodyHtml = "", onOpen = null } = {}) {
  if (typeof document === "undefined") return;
  initOverlays();
  lastSheetFocus = document.activeElement;
  const bg = document.getElementById("sheet-bg");
  const titleEl = document.getElementById("sheet-title");
  const bodyEl = document.getElementById("sheet-body");
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.innerHTML = bodyHtml;
  if (bg) {
    bg.classList.add("open");
    bg.setAttribute("aria-hidden", "false");
    const firstFocus = bg.querySelector("input, textarea, select, button");
    if (firstFocus) firstFocus.focus();
  }
  if (typeof onOpen === "function" && bodyEl) onOpen(bodyEl);
}

export function closeBottomSheet() {
  if (typeof document === "undefined") return;
  const bg = document.getElementById("sheet-bg");
  if (bg) {
    bg.classList.remove("open");
    bg.setAttribute("aria-hidden", "true");
  }
  if (lastSheetFocus && typeof lastSheetFocus.focus === "function" && document.contains(lastSheetFocus)) {
    lastSheetFocus.focus();
    lastSheetFocus = null;
  }
}

export function isConfirmOpen() {
  if (typeof document === "undefined") return false;
  const el = document.getElementById("confirm-bg");
  return Boolean(el && el.classList.contains("open"));
}

function resolveConfirm(answer) {
  if (typeof document !== "undefined") {
    const bg = document.getElementById("confirm-bg");
    if (bg) {
      bg.classList.remove("open");
      bg.setAttribute("aria-hidden", "true");
    }
  }
  if (confirmResolver) {
    const fn = confirmResolver;
    confirmResolver = null;
    fn(Boolean(answer));
  }
}

export function openConfirmDialog({
  title = "확인해 주세요",
  message = "",
  confirmText = "확인",
  cancelText = "취소",
  danger = false,
} = {}) {
  if (typeof document === "undefined") {
    return Promise.resolve(false);
  }
  initOverlays();
  const bg = document.getElementById("confirm-bg");
  const box = document.getElementById("confirm-dialog");
  if (!bg || !box) {
    return Promise.resolve(typeof confirm === "function" ? confirm(message || title) : true);
  }

  box.innerHTML = `
    <h3 id="confirm-title">${esc(title)}</h3>
    <p id="confirm-desc">${esc(message)}</p>
    <div class="confirm-actions">
      <button type="button" class="btn" id="confirm-cancel-btn">${esc(cancelText)}</button>
      <button type="button" class="btn ${danger ? "btn-dan" : "btn-pri"}" id="confirm-ok-btn">${esc(confirmText)}</button>
    </div>`;

  bg.classList.add("open");
  bg.setAttribute("aria-hidden", "false");

  const cancelBtn = document.getElementById("confirm-cancel-btn");
  const okBtn = document.getElementById("confirm-ok-btn");
  if (cancelBtn) cancelBtn.onclick = () => resolveConfirm(false);
  if (okBtn) {
    okBtn.onclick = () => resolveConfirm(true);
    okBtn.focus();
  }

  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

export function showUndoBanner({ message = "변경되었습니다.", actionLabel = "되돌리기", onUndo = null, durationMs = 5500 } = {}) {
  if (typeof document === "undefined") return;
  const el = document.getElementById("undo-banner");
  const msgEl = document.getElementById("undo-banner-msg");
  const btnEl = document.getElementById("undo-banner-btn");
  if (!el || !msgEl || !btnEl) return;

  undoHandler = typeof onUndo === "function" ? onUndo : null;
  msgEl.textContent = String(message || "");
  btnEl.textContent = String(actionLabel || "되돌리기");
  btnEl.onclick = () => {
    const fn = undoHandler;
    dismissUndoBanner();
    if (fn) fn();
  };

  el.classList.add("open");
  el.setAttribute("aria-hidden", "false");
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    dismissUndoBanner();
  }, Math.max(1500, durationMs));
}

export function dismissUndoBanner() {
  if (typeof document === "undefined") return;
  clearTimeout(undoTimer);
  undoHandler = null;
  const el = document.getElementById("undo-banner");
  if (el) {
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
  }
}
