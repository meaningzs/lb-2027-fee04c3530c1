/**
 * Life Board OS — Planner Module (7-Day Outfit Planner)
 * Standardized loading, empty, and error screens + formatted read-only table.
 */

import { EXTERNAL_LINKS } from "../../js/config.js";
import { store } from "../../js/state.js";
import { loadPlanner } from "../../js/sync.js";
import { esc } from "../../js/utils.js";
import { renderEmptyState, renderErrorState, renderLoadingState } from "../../components/cards.js";

export function renderPlanner() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-planner");
  if (!el) return;

  const { plannerState } = store.getState();
  let blocksHtml = "";
  let inner = "";

  if (plannerState.loading && !plannerState.loaded) {
    inner = renderLoadingState("7일 코디 플래너를 불러오는 중…", 2);
  } else if (!plannerState.loaded && plannerState.error) {
    inner = renderErrorState({
      title: "플래너를 불러오지 못했어요",
      message: `${plannerState.error} (백엔드 v3.5 적용 후 동기화하면 표시돼요)`,
      retryOnClick: "loadPlanner()",
    });
  } else if (!plannerState.loaded) {
    inner = renderEmptyState({
      title: "동기화하면 7일 코디 플래너 표가 그대로 표시돼요.",
      description: "의상 플래너 외부 시트를 읽기 전용으로 불러옵니다.",
      actionHtml: '<button type="button" class="btn btn-sm btn-pri" onclick="loadPlanner()">🔄 불러오기</button>',
    });
  } else {
    const d = plannerState.data || {};
    const vals = d.values || [];
    const colsPalette = ["#fef3c7", "#dbeafe", "#dcfce7", "#fce7f3", "#e0e7ff", "#ffedd5", "#ccfbf1"];
    const blocks = vals
      .slice(1, 8)
      .map(
        (r, i) =>
          `<div class="planner-block" style="background:${colsPalette[i % 7]}"><b>${esc(r[0] || "")}</b><div style="font-size:.8rem;margin-top:4px">${esc(r.slice(1, 4).filter(Boolean).join(" · "))}</div></div>`
      )
      .join("");
    if (blocks) blocksHtml = `<div class="planner-blocks">${blocks}</div>`;

    const skip = {};
    (d.merges || []).forEach((m) => {
      for (let r = 0; r < m.numRows; r++) {
        for (let c = 0; c < m.numCols; c++) {
          if (r || c) skip[`${m.row + r}:${m.col + c}`] = true;
        }
      }
    });
    const mergeAt = {};
    (d.merges || []).forEach((m) => {
      mergeAt[`${m.row}:${m.col}`] = m;
    });

    const cols = (d.columnWidths || []).map((w) => `<col style="width:${Math.max(40, Number(w) || 100)}px">`).join("");
    const rows = vals
      .map(
        (row, r) =>
          "<tr>" +
          row
            .map((v, c) => {
              if (skip[`${r}:${c}`]) return "";
              const m = mergeAt[`${r}:${c}`];
              const bg = (d.backgrounds && d.backgrounds[r] && d.backgrounds[r][c]) || "";
              const fc = (d.fontColors && d.fontColors[r] && d.fontColors[r][c]) || "";
              const fw = (d.fontWeights && d.fontWeights[r] && d.fontWeights[r][c]) || "";
              const al = String((d.alignments && d.alignments[r] && d.alignments[r][c]) || "").toLowerCase();
              const style = `padding:6px 8px;border:1px solid #e5e7eb;vertical-align:middle;white-space:pre-wrap;word-break:break-word;font-size:.8rem;${bg && bg !== "#ffffff" ? "background:" + esc(bg) + ";" : ""}${fc ? "color:" + esc(fc) + ";" : ""}${fw === "bold" ? "font-weight:700;" : ""}${al ? "text-align:" + esc(al) + ";" : ""}`;
              const tag = r === 0 ? "th" : "td";
              return `<${tag} style="${style}"${m ? ` rowspan="${m.numRows}" colspan="${m.numCols}"` : ""}>${esc(v)}</${tag}>`;
            })
            .join("") +
          "</tr>"
      )
      .join("");
    inner = `<div style="overflow-x:auto;"><table style="border-collapse:collapse;table-layout:fixed;min-width:100%;"><colgroup>${cols}</colgroup>${rows}</table></div>`;
  }

  el.innerHTML = `<div class="card">
    ${blocksHtml}
    <div class="card-hd">
      <span>👗 ${esc(plannerState.data ? plannerState.data.title : "의상 플래너")} · ${esc(plannerState.data ? plannerState.data.tab : "7일 코디 플래너")}</span>
      <a class="btn btn-sm" href="${EXTERNAL_LINKS.plannerSheet}" target="_blank" rel="noopener" style="text-decoration:none;">📊 플래너 시트 열기</a>
      <button type="button" class="btn btn-sm" onclick="loadPlanner()">🔄 새로고침</button>
    </div>
    ${inner}
  </div>`;
}

export function bindPlannerGlobals(target = globalThis) {
  target.loadPlanner = loadPlanner;
}
