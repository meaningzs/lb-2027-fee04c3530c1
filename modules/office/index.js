/**
 * Life Board OS — Office Module (Productivity Workspace, STEP 04)
 * Preserves v3.7 Office features and adopts shared Kanban + Undo Banner components.
 */

import { LS_OFFICE_KANBAN } from "../../js/config.js";
import { store } from "../../js/state.js";
import { loadJson, normalizeKanban, saveJson } from "../../js/storage.js";
import { sendCapture } from "../../js/sync.js";
import { esc, localDateStr } from "../../js/utils.js";
import { renderKanbanBoard } from "../../components/kanban.js";
import { showUndoBanner } from "../../components/overlay.js";
import { toast } from "../../components/toast.js";

const STAGES = ["Ideas", "In the works", "Your review", "Ready", "Posted"];

export function officeKanban() {
  return normalizeKanban(loadJson(LS_OFFICE_KANBAN, []));
}

export function officeKanbanSave(list) {
  saveJson(LS_OFFICE_KANBAN, normalizeKanban(list));
  renderOffice();
}

export function officeTick() {
  const timer = store.getState().officeTimer;
  const el = typeof document !== "undefined" ? document.getElementById("office-timer") : null;
  if (el) {
    el.textContent = `${String(Math.floor(timer.left / 60)).padStart(2, "0")}:${String(timer.left % 60).padStart(2, "0")}`;
  }
}

export function officeTimerToggle() {
  const timer = store.getState().officeTimer;
  if (timer.id) {
    clearInterval(timer.id);
    timer.id = null;
    return;
  }
  timer.id = setInterval(() => {
    if (timer.left > 0) {
      timer.left--;
      officeTick();
    } else {
      clearInterval(timer.id);
      timer.id = null;
      toast("⏰ 포커스 25분 완료!", "ok");
    }
  }, 1000);
}

export function officeTimerReset() {
  const timer = store.getState().officeTimer;
  if (timer.id) {
    clearInterval(timer.id);
    timer.id = null;
  }
  timer.left = 1500;
  officeTick();
}

export function officeAddIdea() {
  const inp = document.getElementById("office-idea");
  const v = ((inp && inp.value) || "").trim();
  if (!v) return;
  const list = officeKanban();
  list.push({ t: v, s: 0 });
  officeKanbanSave(list);
}

export function officeMove(i, d) {
  const list = officeKanban();
  if (!list[i]) return;
  const prevStage = list[i].s;
  const nextStage = Math.max(0, Math.min(4, prevStage + d));
  if (prevStage === nextStage) return;
  const title = list[i].t;
  list[i].s = nextStage;
  officeKanbanSave(list);
  showUndoBanner({
    message: `'${title.slice(0, 20)}' → ${STAGES[nextStage]} 이동`,
    actionLabel: "되돌리기",
    onUndo: () => {
      const cur = officeKanban();
      if (cur[i]) {
        cur[i].s = prevStage;
        officeKanbanSave(cur);
      }
    },
  });
}

export function officeAsk() {
  const inp = document.getElementById("office-ask");
  const v = ((inp && inp.value) || "").trim();
  if (!v) return;
  inp.value = "";
  sendCapture(v, "Office");
}

export function renderOffice() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-office");
  if (!el) return;

  const state = store.getState();
  const goals = state.cache.Goals || [];
  const acts = state.cache.Activities || [];
  const emos = state.cache.Emotions || [];
  const open = goals.filter((g) => Number(g.Progress || 0) < 100);
  const done = goals.length - open.length;
  const today = localDateStr();
  const todayActs = acts.filter((a) => String(a.Date).slice(0, 10) === today).length;
  const themes = {};
  goals.forEach((g) => {
    (themes[g.Theme] = themes[g.Theme] || []).push(g);
  });
  const kanban = officeKanban();
  const funnel = [
    ["기록", emos.length],
    ["활동", acts.length],
    ["목표 달성", done],
  ];
  const fmax = Math.max(1, ...funnel.map((f) => f[1]));

  el.innerHTML = `
    <div class="hero-focus"><h2 style="margin:0 0 4px">Good morning, 도또</h2>
      <div style="color:var(--muted);font-size:.86rem">오늘 중요한 ${Math.min(3, open.length)}가지 · 미완료 목표 ${open.length}개 · 오늘 활동 ${todayActs}건</div></div>
    <div class="office-grid">
      <div class="card"><div class="card-hd"><span>🏠 Home · Needs you</span></div>
        ${open.slice(0, 3).map((g) => `<div class="item-row"><span data-sensitive="true">${esc(g.InitialGoal_2027 || g.GoalID)}</span><span class="pill p-pri">${esc(g.Theme || "")}</span></div>`).join("") || '<div style="color:var(--muted)">미완료 목표가 없어요.</div>'}
        <div class="g3" style="margin-top:10px">
          <div class="stat"><div class="stat-k">기록</div><div class="stat-v">${emos.length}</div></div>
          <div class="stat"><div class="stat-k">활동</div><div class="stat-v">${acts.length}</div></div>
          <div class="stat"><div class="stat-k">목표 달성</div><div class="stat-v">${done}/${goals.length}</div></div>
        </div>
        <div style="margin-top:12px"><strong style="font-size:.82rem">Your funnel</strong>
        ${funnel.map((f) => `<div class="bar-row"><div class="bar-hd"><span>${f[0]}</span><span>${f[1]}</span></div><div class="track"><div class="fill" style="width:${Math.round((f[1] / fmax) * 100)}%;background:var(--peach)"></div></div></div>`).join("")}</div>
        <div style="display:flex;gap:6px;margin-top:10px"><input id="office-ask" placeholder="Ask · Brain dump" style="flex:1" onkeydown="if(event.key==='Enter')officeAsk()"><button type="button" class="btn btn-pri" onclick="officeAsk()">기록</button></div>
      </div>
      <div class="card"><div class="card-hd"><span>🌿 Life · Your 3 for today</span></div>
        ${open.slice(0, 3).map((g) => `<div class="item-row"><span data-sensitive="true">☐ ${esc(g.InitialGoal_2027 || g.GoalID)}</span><span class="pill p-gray">${Math.round(Number(g.Progress || 0))}%</span></div>`).join("")}
        <div class="focus-dark" style="margin-top:12px"><div style="font-size:.76rem;opacity:.85">Focus timer</div>
          <div id="office-timer" style="font-size:2rem;font-weight:900">25:00</div>
          <div style="display:flex;gap:6px;justify-content:center;margin-top:6px;">
            <button type="button" class="btn btn-pri btn-sm" onclick="officeTimerToggle()">Start / Pause</button>
            <button type="button" class="btn btn-sm" onclick="officeTimerReset()">Reset</button>
          </div>
        </div>
        <div class="breath" style="margin-top:12px"><strong>Take a breath</strong><div class="breath-circle"></div><div style="font-size:.78rem">커질 때 들이쉬고, 작아질 때 내쉬어요</div></div>
      </div>
      <div class="card"><div class="card-hd"><span>🗂 Projects · 테마 타임라인</span></div>
        ${
          Object.keys(themes)
            .map((t) => {
              const gs = themes[t];
              const avg = Math.round(gs.reduce((a, g) => a + Number(g.Progress || 0), 0) / Math.max(1, gs.length));
              return `<div class="gantt-row"><span>${esc(t)}</span><div class="gantt-track"><div class="gantt-bar" style="width:${avg}%"></div></div></div>`;
            })
            .join("") || '<div style="color:var(--muted)">목표 데이터가 없어요.</div>'
        }
        <div class="ev-box" style="margin-top:10px"><strong>Stuck on one decision</strong><div style="font-size:.8rem;color:var(--muted)">진행률이 가장 낮은 테마부터 하나만 정해요.</div></div>
        <strong style="font-size:.82rem">Do these next</strong>
        ${open.slice(3, 7).map((g) => `<div class="item-row"><span data-sensitive="true">☐ ${esc(g.InitialGoal_2027 || g.GoalID)}</span></div>`).join("")}
      </div>
      <div class="card"><div class="card-hd"><span>📈 Dashboard · Showing up</span></div>
        <div class="stat"><div class="stat-k">이번 기록 누적</div><div class="stat-v">${emos.length}건</div><div class="stat-s">활동 ${acts.length} · 목표 ${done}/${goals.length} 달성</div></div>
        <div class="ev-box" style="margin-top:10px"><strong>One thing to fix this week</strong><div style="font-size:.8rem;color:var(--muted)">미완료 목표 ${open.length}개 중 오늘 1개만 25% 올려요.</div></div>
        <strong style="font-size:.82rem">Going out this week</strong>
        ${kanban.filter((k) => k.s >= 3).slice(0, 5).map((k) => `<div class="item-row"><span data-sensitive="true">${esc(k.t)}</span><span class="pill p-ok">${STAGES[k.s]}</span></div>`).join("") || '<div style="color:var(--muted);font-size:.82rem">Ready/Posted 콘텐츠가 없어요.</div>'}
      </div>
    </div>
    <div class="card"><div class="card-hd"><span>📝 Content 칸반</span>
      <span style="display:flex;gap:6px;flex-wrap:wrap;"><input id="office-idea" placeholder="새 아이디어" onkeydown="if(event.key==='Enter')officeAddIdea()"><button type="button" class="btn btn-pri btn-sm" onclick="officeAddIdea()">+ New post</button></span></div>
      ${renderKanbanBoard({
        stages: STAGES,
        items: kanban,
        highlightStageIndex: 2,
        approveStageIndex: 2,
        onMoveBuilder: (idx, delta) => `officeMove(${idx},${delta})`,
      })}
    </div>`;
  officeTick();
}

export function bindOfficeGlobals(target = globalThis) {
  target.officeTick = officeTick;
  target.officeTimerToggle = officeTimerToggle;
  target.officeTimerReset = officeTimerReset;
  target.officeAddIdea = officeAddIdea;
  target.officeMove = officeMove;
  target.officeAsk = officeAsk;
}
