/**
 * Life Board OS — Reusable Kanban Board Component (STEP 04)
 * Powers Office Content Kanban and future Task & Project Manager views.
 */

import { esc } from "../js/utils.js";

export function renderKanbanBoard({
  stages = [],
  items = [],
  highlightStageIndex = -1,
  onMoveBuilder = (itemIndex, delta) => `officeMove(${itemIndex},${delta})`,
  approveStageIndex = -1,
  emptyStageText = "항목 없음",
} = {}) {
  return `<div class="kanban" role="region" aria-label="칸반 보드">${stages
    .map((stageName, stageIdx) => {
      const stageItems = items
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => Number(item.s) === stageIdx);

      const cardsHtml = stageItems.length
        ? stageItems
            .map(
              ({ item, idx }) => `<div class="kanban-card" data-sensitive="true">
                <div>${esc(item.t)}</div>
                <div style="margin-top:8px;display:flex;gap:5px;flex-wrap:wrap;">
                  ${stageIdx > 0 ? `<button type="button" class="btn btn-sm" aria-label="이전 단계로 이동" onclick="${onMoveBuilder(idx, -1)}">←</button>` : ""}
                  ${
                    stageIdx < stages.length - 1
                      ? `<button type="button" class="btn btn-sm" aria-label="다음 단계로 이동" onclick="${onMoveBuilder(idx, 1)}">${stageIdx === approveStageIndex ? "Approve →" : "→"}</button>`
                      : ""
                  }
                </div>
              </div>`
            )
            .join("")
        : `<div style="font-size:.74rem;color:var(--muted);padding:6px 2px;">${esc(emptyStageText)}</div>`;

      return `<div class="kanban-col ${stageIdx === highlightStageIndex ? "review" : ""}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:.8rem;">${esc(stageName)}</strong>
          <span class="badge">${stageItems.length}</span>
        </div>
        ${cardsHtml}
      </div>`;
    })
    .join("")}</div>`;
}
