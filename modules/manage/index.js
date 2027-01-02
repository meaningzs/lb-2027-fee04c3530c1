/**
 * Life Board OS — Manage Module (Projects / Routing / Inbox / Sync Log)
 */

import { readSheet } from "../../js/api.js";
import { store } from "../../js/state.js";
import { renderGenericTable, renderSubTabs } from "../../components/cards.js";
import { toast } from "../../components/toast.js";

export function renderManage() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-manage");
  if (!el) return;

  const state = store.getState();
  const sub = ["Projects", "Routing", "Inbox", "Sync Log"];
  const rows = [...(state.cache[state.manageSubTab] || [])];
  if (state.manageSubTab !== "Routing") rows.reverse();

  el.innerHTML = `<div class="card">
    <div class="card-hd">
      <span>💼 Manage (15% 보조)</span>
      <button type="button" class="btn btn-sm" onclick="refreshManageSheet('${state.manageSubTab}')">새로고침</button>
    </div>
    ${renderSubTabs(
      sub.map((t) => ({ id: t, label: `${t} (${(state.cache[t] || []).length})` })),
      state.manageSubTab,
      (id) => `setManageSubTab('${id}')`
    )}
    ${renderGenericTable(rows, `${state.manageSubTab} 시트 데이터가 없습니다.`)}
  </div>`;
}

export function bindManageGlobals(target = globalThis) {
  target.setManageSubTab = (tab) => {
    const state = store.getState();
    state.manageSubTab = tab;
    store.persistUiState();
    renderManage();
  };
  target.refreshManageSheet = async (sheetName) => {
    try {
      await readSheet(sheetName);
      renderManage();
      toast(`✅ ${sheetName} 새로고침 완료`, "ok");
    } catch (e) {
      toast("❌ " + e.message, "error");
    }
  };
}
