/**
 * Life Board OS — Shared Card, KPI, Progress, Chart Card, Filter Chips,
 * Responsive Table & Standardized State Components (STEP 04)
 */

import { esc } from "../js/utils.js";

export function renderCard({ title = "", actionsHtml = "", bodyHtml = "", className = "", style = "" } = {}) {
  const cls = ["card", className].filter(Boolean).join(" ");
  const st = style ? ` style="${style}"` : "";
  const hd = title || actionsHtml
    ? `<div class="card-hd"><span>${title}</span><span class="card-hd-actions">${actionsHtml}</span></div>`
    : "";
  return `<div class="${cls}"${st}>${hd}${bodyHtml}</div>`;
}

/**
 * 1. KPI Card
 */
export function renderKpiCard({
  label = "",
  value = "",
  sub = "",
  badgeHtml = "",
  accent = "var(--peach)",
  sensitive = false,
  onClick = "",
  title = "",
} = {}) {
  const tag = onClick ? "button" : "div";
  const typeAttr = onClick ? ' type="button"' : "";
  const clickAttr = onClick ? ` onclick="${onClick}"` : "";
  const titleAttr = title ? ` title="${esc(title)}"` : "";
  const cls = `kpi-card${onClick ? " is-clickable" : ""}`;
  return `<${tag}${typeAttr} class="${cls}" style="--kpi-accent:${accent};${onClick ? "text-align:left;width:100%;" : ""}"${clickAttr}${titleAttr}>
    <div class="kpi-top">
      <span class="kpi-label">${label}</span>
      ${badgeHtml}
    </div>
    <div class="kpi-value"${sensitive ? ' data-sensitive="true"' : ""}>${value}</div>
    ${sub ? `<div class="kpi-sub">${sub}</div>` : ""}
  </${tag}>`;
}

/**
 * 2. Progress Card
 */
export function renderProgressCard({
  title = "",
  value = 0,
  max = 100,
  metaText = "",
  sub = "",
  barColor = "linear-gradient(90deg,var(--me),var(--manda))",
} = {}) {
  const safeMax = Math.max(1, Number(max) || 100);
  const safeVal = Math.max(0, Math.min(safeMax, Number(value) || 0));
  const pct = Math.round((safeVal / safeMax) * 100);
  return `<div class="progress-card">
    <div class="progress-head">
      <span class="progress-title">${title}</span>
      <span class="progress-meta">${metaText || `${pct}%`}</span>
    </div>
    <div class="track" role="progressbar" aria-label="${esc(title)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
      <div class="fill" style="width:${pct}%;background:${barColor}"></div>
    </div>
    ${sub ? `<div class="kpi-sub" style="margin-top:6px;">${sub}</div>` : ""}
  </div>`;
}

/**
 * 7. Chart Card
 */
export function renderChartCard({ title = "", period = "", chartHtml = "", legendItems = [], footerHtml = "" } = {}) {
  const legendHtml = legendItems.length
    ? `<div class="chart-card-legend">${legendItems
        .map(
          (item) =>
            `<span><strong style="color:${item.color || "var(--pri)"}">●</strong> ${esc(item.label || "")}${item.value !== undefined ? ` ${esc(item.value)}` : ""}</span>`
        )
        .join("")}</div>`
    : "";
  return `<div class="chart-card">
    <div class="card-hd">
      <span>${title}</span>
      ${period ? `<span class="pill p-gray">${esc(period)}</span>` : ""}
    </div>
    <div class="chart-card-body">${chartHtml}</div>
    ${legendHtml}
    ${footerHtml}
  </div>`;
}

/**
 * 10. Filter Chips
 */
export function renderFilterChips({ items = [], activeId = "", onClickBuilder = () => "", ariaLabel = "필터" } = {}) {
  return `<div class="filter-chips" role="group" aria-label="${esc(ariaLabel)}">${items
    .map((item) => {
      const isAct = String(item.id) === String(activeId);
      return `<button type="button" class="filter-chip ${isAct ? "active" : ""}" aria-pressed="${isAct ? "true" : "false"}" onclick="${onClickBuilder(item.id)}">${esc(item.label)}${item.count !== undefined ? ` <span class="badge">${esc(item.count)}</span>` : ""}</button>`;
    })
    .join("")}</div>`;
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

/**
 * 18. Skeleton Loader
 */
export function renderSkeletonLoader({ rows = 3, variant = "card" } = {}) {
  const cls = variant === "sm" ? "skel skel-sm" : variant === "lg" ? "skel skel-lg" : "skel";
  return `<div class="skeleton-loader" aria-hidden="true">${Array.from({ length: Math.max(1, rows) }, () => `<div class="${cls}"></div>`).join("")}</div>`;
}

export function renderLoadingState(message = "데이터를 불러오는 중…", skeletonCount = 2) {
  return `<div class="state-box state-loading" role="status" aria-live="polite">
    <div class="state-box-title"><span class="spin">↻</span> ${esc(message)}</div>
    <div style="margin-top:10px">${renderSkeletonLoader({ rows: skeletonCount })}</div>
  </div>`;
}

/**
 * 16. Empty State
 */
export function renderEmptyState({ icon = "🗂️", title = "데이터가 없습니다.", description = "", actionHtml = "" } = {}) {
  return `<div class="state-box state-empty">
    <div style="font-size:1.35rem;margin-bottom:4px;" aria-hidden="true">${icon}</div>
    <div class="state-box-title">${esc(title)}</div>
    ${description ? `<div>${esc(description)}</div>` : ""}
    ${actionHtml ? `<div class="state-box-actions">${actionHtml}</div>` : ""}
  </div>`;
}

/**
 * 17. Error State
 */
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

/**
 * Responsive Table (desktop table -> mobile stacked cards via .tbl-cards + data-label)
 */
export function renderGenericTable(rows, emptyMessage = "데이터가 없습니다.", { mobileCards = true, sensitiveCols = [] } = {}) {
  if (!rows || !rows.length) {
    return renderEmptyState({ title: emptyMessage });
  }
  const cols = Object.keys(rows[0]).filter((k) => k !== "ContentHash");
  const sensitiveSet = new Set(sensitiveCols);
  return `<div class="tbl-wrap${mobileCards ? " tbl-cards" : ""}"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${rows
      .slice(0, 60)
      .map(
        (r) =>
          `<tr>${cols
            .map((c) => {
              const isSens = sensitiveSet.has(c) || /note|memo|thought|title|action|desc/i.test(c);
              return `<td data-label="${esc(c)}"${isSens ? ' data-sensitive="true"' : ""}>${esc(String(r[c] ?? "").slice(0, 110))}</td>`;
            })
            .join("")}</tr>`
      )
      .join("")}</tbody></table></div>`;
}

export function showSkeleton(currentTab) {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-" + currentTab);
  if (el && !el.innerHTML.trim()) {
    el.innerHTML = renderLoadingState("동기화 중…", 3);
  }
}
