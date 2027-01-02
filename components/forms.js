/**
 * Life Board OS — Shared Form & Progress Bar Helpers
 */

import { esc } from "../js/utils.js";

export function val(id) {
  if (typeof document === "undefined") return "";
  const e = document.getElementById(id);
  return e ? e.value.trim() : "";
}

export function yearOptions(years, selected) {
  return (years || [])
    .map((v) => `<option value="${esc(v)}" ${String(v) === String(selected) ? "selected" : ""}>${esc(v)}년</option>`)
    .join("");
}

export function renderFieldRow({ label = "", inputHtml = "", hint = "" } = {}) {
  return `<div class="f-row">
    ${label ? `<label>${label}</label>` : ""}
    ${inputHtml}
    ${hint ? `<div style="font-size:.72rem;color:var(--muted);margin-top:3px;">${esc(hint)}</div>` : ""}
  </div>`;
}

export function renderProgressBar({ label = "", valueText = "", percent = 0, color = "var(--pri)" } = {}) {
  const safePct = Math.max(0, Math.min(100, Number(percent) || 0));
  return `<div class="bar-row">
    <div class="bar-hd"><span>${label}</span><span>${valueText}</span></div>
    <div class="track"><div class="fill" style="width:${safePct}%;background:${color}"></div></div>
  </div>`;
}
