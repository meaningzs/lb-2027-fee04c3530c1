/**
 * Life Board OS — Shared Card, Tab, Table & Standardized State Components
 * Provides uniform Loading, Empty, and Error screens across all modules.
 */

import { esc } from "../js/utils.js";

export function renderCard({ title = "", actionsHtml = "", bodyHtml = "", className = "", style = "" } = {}) {
  const cls = ["card", className].filter(Boolean).join(" ");
  const st = style ? ` style="${style}"` : "";
  const hd = title || actionsHtml
    ? `<div class="card-hd"><span>${title}</span>${actionsHtml}</div>`
    : "";
  return `<div class="${cls}"${st}>${hd}${bodyHtml}</div>`;
}

export function renderStatCard({ label, value, sub = "", color = "", onClick = "", active = false, title = "" } = {}) {
  const clickAttr = onClick ? ` onclick="${onClick}"` : "";
  const titleAttr = title ? ` title="${esc(title)}"` : "";
  const styleParts = [];
  if (onClick) styleParts.push("cursor:pointer");
  if (active) styleParts.push("outline:2px solid var(--pri)");
  const styleAttr = styleParts.length ? ` style="${styleParts.join(";")}"` : "";
  const valStyle = color ? ` style="color:${color}"` : "";
  return `<div class="stat"${styleAttr}${clickAttr}${titleAttr}>
    <div class="stat-k">${label}</div>
    <div class="stat-v"${valStyle}>${value}</div>
    ${sub ? `<div class="stat-s">${sub}</div>` : ""}
  </div>`;
}

export function renderSubTabs(items = [], activeId = "", onClickBuilder = () => "") {
  return `<div class="sub-tabs" role="tablist">${items
    .map(
      (item) =>
        `<button type="button" role="tab" aria-selected="${item.id === activeId ? "true" : "false"}" class="sub-btn ${item.id === activeId ? "active" : ""}" onclick="${onClickBuilder(item.id)}">${item.label}</button>`
    )
    .join("")}</div>`;
}

export function renderLoadingState(message = "데이터를 불러오는 중…", skeletonCount = 2) {
  const skels = Array.from({ length: Math.max(1, skeletonCount) }, () => '<div class="skel"></div>').join("");
  return `<div class="state-box state-loading" role="status" aria-live="polite">
    <div class="state-box-title"><span class="spin">↻</span> ${esc(message)}</div>
    <div style="margin-top:10px">${skels}</div>
  </div>`;
}

export function renderEmptyState({ title = "데이터가 없습니다.", description = "", actionHtml = "" } = {}) {
  return `<div class="state-box state-empty">
    <div class="state-box-title">${esc(title)}</div>
    ${description ? `<div>${esc(description)}</div>` : ""}
    ${actionHtml ? `<div class="state-box-actions">${actionHtml}</div>` : ""}
  </div>`;
}

export function renderErrorState({ title = "불러오기에 실패했어요.", message = "", retryOnClick = "", actionHtml = "" } = {}) {
  const retryBtn = retryOnClick
    ? `<button type="button" class="btn btn-sm btn-pri" onclick="${retryOnClick}">🔄 다시 시도</button>`
    : "";
  return `<div class="state-box state-error" role="alert">
    <div class="state-box-title">⚠️ ${esc(title)}</div>
    ${message ? `<div>${esc(message)}</div>` : ""}
    ${retryBtn || actionHtml ? `<div class="state-box-actions">${retryBtn}${actionHtml}</div>` : ""}
  </div>`;
}

export function renderGenericTable(rows, emptyMessage = "데이터가 없습니다.") {
  if (!rows || !rows.length) {
    return renderEmptyState({ title: emptyMessage });
  }
  const cols = Object.keys(rows[0]).filter((k) => k !== "ContentHash");
  return `<div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${rows
      .slice(0, 60)
      .map((r) => `<tr>${cols.map((c) => `<td>${esc(String(r[c] ?? "").slice(0, 110))}</td>`).join("")}</tr>`)
      .join("")}</tbody></table></div>`;
}

export function showSkeleton(currentTab) {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-" + currentTab);
  if (el && !el.innerHTML.trim()) {
    el.innerHTML = renderLoadingState("동기화 중…", 3);
  }
}
