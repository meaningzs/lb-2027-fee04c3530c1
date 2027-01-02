/**
 * Life Board OS — Mandalart Module
 * Includes 9x9 focus-zoom heatmap, year switcher, 9x9 board, theme summary,
 * 64-cell comparison table, and goal/theme modals with validation.
 */

import { MOODS, THEME_COLORS } from "../../js/config.js";
import { apiPost, normalizeError, readSheet } from "../../js/api.js";
import { store } from "../../js/state.js";
import { loadMandalartYears, sendCapture, syncAllSheets } from "../../js/sync.js";
import { esc, formatDate } from "../../js/utils.js";
import { applyFieldErrors, validateGoalEditForm } from "../../js/validation.js";
import { renderEmptyState, renderSubTabs } from "../../components/cards.js";
import { heat9Html } from "../../components/charts.js";
import { closeModal, openModal } from "../../components/modal.js";
import { toast } from "../../components/toast.js";
import { moodAfterString } from "../today/index.js";

export async function switchMandalartYear() {
  const state = store.getState();
  const sel = document.getElementById("mandalart-year-sel");
  const year = sel ? sel.value : "";
  if (!year || year === state.mandalartInfo.currentYear) {
    return toast(`이미 ${state.mandalartInfo.currentYear}년 만다라트예요.`);
  }
  if (
    typeof confirm === "function" &&
    !confirm(
      `${year}년 만다라트로 전환할까요?\n현재 ${state.mandalartInfo.currentYear}년 내용은 자동 보관되고, 언제든 다시 전환해 돌아올 수 있어요.\n${year}년 보관본이 없으면 빈 만다라트에서 시작해요.`
    )
  ) {
    return;
  }
  try {
    const r = await apiPost({ mode: "switch_mandalart_year", year });
    state.archiveThemes = {};
    await loadMandalartYears().catch(() => {});
    await syncAllSheets(true);
    toast(
      `✅ ${r.currentYear}년 만다라트로 전환했어요${r.loaded === "blank" ? " (빈 만다라트 시작)" : ""}`,
      "ok"
    );
    renderMandalart();
  } catch (e) {
    toast(`❌ 전환 실패: ${normalizeError(e).message} (백엔드 v2.8 적용이 필요할 수 있어요)`, "error");
  }
}

export function themesForYear(year, onLoaded) {
  const state = store.getState();
  const y = String(year);
  if (y === state.mandalartInfo.currentYear) {
    const names = [];
    (state.cache.Goals || []).forEach((g) => {
      const t = String(g.Theme || "").trim();
      if (t && !names.includes(t)) names.push(t);
    });
    return names.length ? names : null;
  }
  if (y in state.archiveThemes) return state.archiveThemes[y];
  if (!state.archiveThemesLoading[y] && store.isConfigured()) {
    state.archiveThemesLoading[y] = true;
    apiPost({ mode: "read", sheet: `채점표_${y}` }, { openModalOnMissing: false })
      .then((r) => {
        const rows = (r && r.rows) || [];
        const names = [];
        rows.slice(3, 67).forEach((row) => {
          const t = String((row || [])[0] || "").trim();
          if (t && !names.includes(t)) names.push(t);
        });
        state.archiveThemes[y] = names.length ? names : null;
      })
      .catch(() => {
        state.archiveThemes[y] = null;
      })
      .finally(() => {
        delete state.archiveThemesLoading[y];
        if (typeof onLoaded === "function") onLoaded();
      });
  } else if (!store.isConfigured()) {
    return null;
  }
  return undefined;
}

export function openGoalModal(id, sub = "logs") {
  const state = store.getState();
  const g = (state.cache.Goals || []).find((x) => String(x.GoalID) === String(id));
  if (!g) return;

  const acts = (state.cache.Activities || []).filter((a) => String(a.GoalID) === String(id)).reverse();
  const themePool = (state.cache.Activities || []).filter((a) => String(a.Theme) === String(g.Theme) && !a.GoalID).reverse();
  const evs = (state.cache.Evidence || []).filter((v) => String(v.GoalID) === String(id)).reverse();
  const actEmoIds = new Set(acts.map((a) => String(a.EmoID || "")));
  const emoDirect = (state.cache.Emotions || [])
    .filter((e) => String(e.GoalID) === String(id) && !actEmoIds.has(String(e.EmoID)))
    .reverse();
  const poolActIds = new Set(themePool.map((a) => String(a.ActID)));
  const emoPool = (state.cache.Emotions || [])
    .filter((e) => String(e.Theme) === String(g.Theme) && !e.GoalID && !poolActIds.has(String(e.ActID)))
    .reverse();

  const bodyHtml = `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">
      <div class="stat"><div class="stat-k">진행률 (${g.ProgressMode === "MANUAL" ? "직접확정" : "자동계산"})</div><div class="stat-v" style="font-size:1.08rem;color:var(--pri)">${Number(g.Progress || 0)}% (${Number(g.ActualCount || 0)}/${Number(g.TargetCount || 10)})</div></div>
      <div class="stat"><div class="stat-k">연결된 근거</div><div class="stat-v" style="font-size:1.08rem;color:var(--acc)">${acts.length}건</div></div>
      <div class="stat"><div class="stat-k">평균 만족</div><div class="stat-v" style="font-size:1.08rem;color:var(--pink)">${esc(g.AvgSatisfaction || "-")} ${esc(g.LastEmotion || "")}</div></div>
    </div>

    <div style="background:var(--soft);padding:9px 11px;border-radius:10px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
      <span style="font-size:.76rem;font-weight:800;color:var(--muted);">📌 근거 보고 진행률 직접 결정:</span>
      <div style="display:flex;gap:4px;">
        ${[0, 25, 50, 75, 100]
          .map(
            (p) =>
              `<button type="button" class="btn btn-sm ${Number(g.Progress) === p ? "btn-pri" : ""}" onclick="setManualProgress('${esc(id)}',${p})">${p}%</button>`
          )
          .join("")}
        ${g.ProgressMode === "MANUAL" ? `<button type="button" class="btn btn-sm" onclick="setAutoProgress('${esc(id)}')">자동 복귀</button>` : ""}
      </div>
    </div>

    ${renderSubTabs(
      [
        { id: "logs", label: `📝 판단 근거 (${acts.length + emoDirect.length + evs.length})` },
        { id: "add", label: "+ 바로 기록" },
        { id: "edit", label: "⚙️ 목표 수정" },
      ],
      sub,
      (tabId) => `openGoalModal('${esc(id)}','${tabId}')`
    )}

    ${
      sub === "logs"
        ? `<div>
            ${
              acts.length === 0 && emoDirect.length === 0 && evs.length === 0
                ? `<div class="ev-box" style="color:var(--muted);">아직 이 칸에 직접 연결된 기록이 없습니다.</div>`
                : acts
                    .map((a) => {
                      const emo = store.getEmotionForActivity(a);
                      const mood = a.MoodAfter || (emo ? emo.MoodAfter : "");
                      const sat = a.Satisfaction || (emo ? emo.Satisfaction : "");
                      const thought = emo && emo.Thought && emo.Thought !== a.Action ? emo.Thought : "";
                      return `<div class="ev-box">
                        <div style="display:flex;justify-content:space-between;font-size:.73rem;color:var(--muted);margin-bottom:3px;">
                          <span>${esc(formatDate(String(a.Date).slice(0, 10)))} ${esc(a.Time)} · ${esc(a.DurationMin || 20)}분</span>
                          <span>${mood ? `<span class="pill p-pink">${esc(mood)} ${sat ? `★${esc(sat)}` : ""}</span>` : ""}</span>
                        </div>
                        <div style="font-weight:800;">${esc(a.Action)}</div>
                        ${thought ? `<div style="margin-top:3px;color:var(--muted);">💭 ${esc(thought)}</div>` : ""}
                      </div>`;
                    })
                    .join("")
            }
            ${emoDirect
              .map(
                (e) =>
                  `<div class="ev-box"><div style="font-size:.72rem;color:var(--muted);">${esc(formatDate(String(e.Date).slice(0, 10)))} ${esc(e.Time)} · 감정 기록</div><div style="font-weight:800;">${esc(e.ActivityAction || e.Thought || e.MoodAfter)}</div><div style="margin-top:3px;">${e.MoodAfter ? `<span class="pill p-pink">${esc(e.MoodAfter)} ${e.Satisfaction ? `★${esc(e.Satisfaction)}` : ""}</span>` : ""}</div></div>`
              )
              .join("")}
            ${evs
              .map(
                (v) =>
                  `<div class="ev-box" style="background:#eef2ff;"><div style="font-size:.72rem;color:var(--muted);">📎 증거 (${esc(v.EvidenceType)}) · ${esc(formatDate(String(v.Date).slice(0, 10)))}</div><div>${esc(v.Note || v.FileOrURL)}</div></div>`
              )
              .join("")}

            ${
              themePool.length || emoPool.length
                ? `<div style="margin-top:14px;">
                    <div style="font-size:.8rem;font-weight:800;margin-bottom:6px;color:var(--warn);">📂 [${esc(g.Theme)}] 테마로 기록된 미배정 근거 (${themePool.length + emoPool.length}건)</div>
                    ${themePool
                      .slice(0, 8)
                      .map((a) => {
                        const emo = store.getEmotionForActivity(a);
                        const mood = a.MoodAfter || (emo ? emo.MoodAfter : "");
                        return `<div class="ev-box" style="background:#fffbeb;border-color:#fde68a;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                          <div><div style="font-size:.72rem;color:var(--muted);">${esc(formatDate(String(a.Date).slice(0, 10)))} ${mood ? `· ${esc(mood)}` : ""}</div><strong>${esc(a.Action)}</strong></div>
                          <button type="button" class="btn btn-sm btn-pri" onclick="linkActivityToGoal('${esc(a.ActID)}','${esc(a.EmoID || (emo ? emo.EmoID : ""))}','${esc(id)}').then(()=>openGoalModal('${esc(id)}','logs'))">+ 이 칸에 연결</button>
                        </div>`;
                      })
                      .join("")}
                    ${emoPool
                      .slice(0, 8)
                      .map(
                        (e) =>
                          `<div class="ev-box" style="background:#fffbeb;border-color:#fde68a;display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><div style="font-size:.72rem;color:var(--muted);">${esc(formatDate(String(e.Date).slice(0, 10)))} · 감정 기록 ${e.MoodAfter ? `· ${esc(e.MoodAfter)}` : ""}</div><strong>${esc(e.ActivityAction || e.Thought || e.MoodAfter)}</strong></div><button type="button" class="btn btn-sm btn-pri" onclick="linkActivityToGoal('','${esc(e.EmoID)}','${esc(id)}').then(()=>openGoalModal('${esc(id)}','logs'))">+ 이 칸에 연결</button></div>`
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </div>`
        : sub === "add"
          ? `<div class="f-row"><label>한 일 (Activity)</label><input id="qa-text" placeholder="예: ${esc(g.Action25 || g.InitialGoal_2027)}" /></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div class="f-row"><label>활동 후 감정</label><select id="qa-mood">${state.quadState.point ? `<option selected>${esc(moodAfterString(state))}</option>` : ""}${MOODS.map((m) => `<option ${!state.quadState.point && state.selectedMoods[0] === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
              <div class="f-row"><label>만족도 (1~5)</label><select id="qa-sat">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${n === 4 ? "selected" : ""}>★ ${n}</option>`).join("")}</select></div>
            </div>
            <div class="f-row"><label>생각 메모</label><textarea id="qa-thought" rows="2"></textarea></div>
            <div style="display:flex;justify-content:flex-end;"><button type="button" class="btn btn-acc" onclick="submitQuickGoalRecord('${esc(id)}','${esc(g.Theme)}')">저장</button></div>`
          : `<div class="f-row"><label>연초 목표</label><input id="mg-title" value="${esc(g.InitialGoal_2027)}" /></div>
            <div class="f-row"><label>25% 기준</label><input id="mg-a25" value="${esc(g.Action25)}" /></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div class="f-row"><label>분기</label><select id="mg-q">${["", "Q1", "Q2", "Q3", "Q4"].map((q) => `<option value="${q}" ${g.Quarter === q ? "selected" : ""}>${q || "미지정"}</option>`).join("")}</select></div>
              <div class="f-row"><label>목표 횟수</label><input type="number" id="mg-t" value="${Number(g.TargetCount || 10)}" min="1" /></div>
            </div>
            <div class="f-row"><label>보상</label><input id="mg-r" value="${esc(g.Reward)}" /></div>
            <div style="display:flex;justify-content:flex-end;"><button type="button" class="btn btn-pri" onclick="saveGoal('${esc(id)}')">시트 저장</button></div>`
    }`;

  openModal({
    title: `🎯 [${g.Theme}] ${g.InitialGoal_2027}`,
    bodyHtml,
  });
}

export function openThemeLogsModal(themeName) {
  const state = store.getState();
  const tGoalIds = new Set(
    (state.cache.Goals || []).filter((g) => String(g.Theme) === String(themeName)).map((g) => String(g.GoalID))
  );
  const acts = (state.cache.Activities || [])
    .filter((a) => String(a.Theme) === String(themeName) || tGoalIds.has(String(a.GoalID)))
    .reverse();

  const bodyHtml =
    acts.length === 0
      ? renderEmptyState({ title: "아직 이 테마에 기록된 활동이 없습니다." })
      : acts
          .slice(0, 30)
          .map((a) => {
            const emo = store.getEmotionForActivity(a);
            const mood = a.MoodAfter || (emo ? emo.MoodAfter : "");
            return `<div class="ev-box">
              <div style="font-size:.72rem;color:var(--muted);">${esc(formatDate(String(a.Date).slice(0, 10)))} · ${a.GoalID ? `🎯 ${esc(store.getGoalLabel(a.GoalID))}` : "(테마 공통 근거)"}</div>
              <div style="font-weight:800;margin-top:2px;">${esc(a.Action)} ${mood ? `<span class="pill p-pink">${esc(mood)}</span>` : ""}</div>
            </div>`;
          })
          .join("");

  openModal({
    title: `📁 [${themeName}] 테마 활동·감정 모음 (${acts.length}건)`,
    bodyHtml,
  });
}

export async function submitQuickGoalRecord(goalId, theme) {
  const txtEl = document.getElementById("qa-text");
  const txt = txtEl ? txtEl.value.trim() : "";
  if (!txt) return toast("한 일을 입력해주세요.", "warn");
  const meta = {
    theme,
    goalId,
    moodAfter: document.getElementById("qa-mood").value,
    satisfaction: Number(document.getElementById("qa-sat").value),
    thought: document.getElementById("qa-thought").value.trim() || txt,
  };
  closeModal();
  await sendCapture(txt, "MandalartCard", meta);
  openGoalModal(goalId, "logs");
}

export async function saveGoal(id) {
  const state = store.getState();
  const g = (state.cache.Goals || []).find((x) => String(x.GoalID) === String(id));
  if (!g) return;

  const initialGoal = document.getElementById("mg-title").value.trim();
  const targetCount = document.getElementById("mg-t").value;
  const validation = validateGoalEditForm({ initialGoal, targetCount });
  if (!validation.valid) {
    applyFieldErrors(validation.fieldErrors, document.getElementById("modal-body"));
    toast(validation.firstMessage, "warn");
    return;
  }

  try {
    await apiPost({
      mode: "sync_goals",
      goals: [
        {
          goalId: g.GoalID,
          theme: g.Theme,
          quarter: document.getElementById("mg-q").value,
          initialGoal: initialGoal || g.InitialGoal_2027,
          action25: document.getElementById("mg-a25").value.trim(),
          targetCount: Math.max(1, Number(targetCount) || 10),
          reward: document.getElementById("mg-r").value.trim(),
        },
      ],
    });
    closeModal();
    await readSheet("Goals", { openModalOnMissing: false });
    renderMandalart();
    toast(`✅ ${id} 저장 완료`, "ok");
  } catch (e) {
    toast("❌ " + normalizeError(e).message, "error");
  }
}

export function renderMandalart() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-mandalart");
  if (!el) return;

  const state = store.getState();
  const goals = state.cache.Goals || [];
  const avg = goals.length ? goals.reduce((s, g) => s + Number(g.Progress || 0), 0) / goals.length : 0;
  const themes = [];
  const tMap = {};
  goals.forEach((g) => {
    const k = String(g.Theme || "기타");
    if (!tMap[k]) {
      tMap[k] = { name: k, color: THEME_COLORS[themes.length % THEME_COLORS.length], list: [] };
      themes.push(tMap[k]);
    }
    tMap[k].list.push(g);
  });

  if (!state.mandalartInfo.loaded && store.isConfigured()) {
    loadMandalartYears().then(() => {
      if (store.getState().currentTab === "mandalart") renderMandalart();
    });
  }

  el.innerHTML = `
    ${heat9Html(state, store.getThemeNames())}
    <div class="card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
      <strong>🗓️ ${esc(state.mandalartInfo.currentYear)}년 만다라트</strong>
      <span style="font-size:.76rem;color:var(--muted)">연도마다 따로 보관돼요. 전환하면 현재 연도는 자동 보관됩니다.</span>
      <span style="margin-left:auto;display:flex;gap:6px;align-items:center;">
        <select id="mandalart-year-sel">${store
          .dynamicYears([state.mandalartInfo.currentYear])
          .map(
            (y) =>
              `<option value="${y}" ${y === state.mandalartInfo.currentYear ? "selected" : ""}>${y}년${y === state.mandalartInfo.currentYear ? " (현재)" : ""}</option>`
          )
          .join("")}</select>
        <button type="button" class="btn btn-pri btn-sm" onclick="switchMandalartYear()">이 연도로 전환</button>
      </span>
    </div>
    ${renderSubTabs(
      [
        { id: "heatmap", label: "🟦 9×9 히트맵 (근거·확정)" },
        { id: "summary", label: "📊 테마 요약" },
        { id: "table", label: "📝 64칸 비교표" },
      ],
      state.mandalartSubTab,
      (id) => `setMandalartSubTab('${id}')`
    )}
    <div id="m-body"></div>`;

  const body = document.getElementById("m-body");
  if (!goals.length) {
    body.innerHTML = renderEmptyState({
      title: "목표가 없습니다.",
      description: "상단 [↻ 동기화]를 눌러 만다라트 목표를 불러오세요.",
      actionHtml: '<button type="button" class="btn btn-sm btn-pri" onclick="syncAllSheets()">↻ 동기화</button>',
    });
    return;
  }

  if (state.mandalartSubTab === "summary") {
    body.innerHTML = `
      <div class="g4" style="margin-bottom:14px;">
        <div class="stat"><div class="stat-k">🎯 달성률</div><div class="stat-v" style="color:var(--pri)">${avg.toFixed(1)}%</div></div>
        <div class="stat"><div class="stat-k">🏆 100% 완료</div><div class="stat-v" style="color:var(--acc)">${goals.filter((g) => Number(g.Progress) >= 100).length}칸</div></div>
        <div class="stat"><div class="stat-k">🔥 75% 근접</div><div class="stat-v">${goals.filter((g) => Number(g.Progress) >= 75 && Number(g.Progress) < 100).length}칸</div></div>
        <div class="stat"><div class="stat-k">🌱 누적 근거</div><div class="stat-v">${goals.reduce((s, g) => s + Number(g.ActualCount || 0), 0)}회</div></div>
      </div>
      <div class="card">${themes
        .map((t) => {
          const ta = t.list.reduce((s, g) => s + Number(g.Progress || 0), 0) / Math.max(1, t.list.length);
          const poolCnt = (state.cache.Activities || []).filter((a) => a.Theme === t.name && !a.GoalID).length;
          return `<div class="bar-row"><div class="bar-hd"><span>${esc(t.name)} ${poolCnt ? `<span class="pill p-warn">미배정 근거 ${poolCnt}건</span>` : ""}</span><span>${ta.toFixed(0)}%</span></div><div class="track"><div class="fill" style="width:${ta}%;background:${t.color}"></div></div></div>`;
        })
        .join("")}</div>`;
  } else if (state.mandalartSubTab === "heatmap") {
    const order = [0, 1, 2, 3, "CTR", 4, 5, 6, 7];
    const pCls = (p) => (p >= 100 ? "p100" : p >= 75 ? "p75" : p >= 50 ? "p50" : p >= 25 ? "p25" : "p0");
    body.innerHTML = `<div class="card">
      <div class="card-hd"><span>🟦 ${esc(state.mandalartInfo.currentYear)} 9×9 만다라트 — 칸 클릭 시 근거 타임라인 &amp; 진행률 직접 확정</span></div>
      <div class="hm-wrap"><div class="m-board">
        ${order
          .map((b) => {
            if (b === "CTR") {
              return `<div class="m-blk ctr">${[0, 1, 2, 3, "CORE", 4, 5, 6, 7]
                .map((c) => {
                  if (c === "CORE") {
                    return `<div class="m-cell core"><div>${esc(state.mandalartInfo.currentYear)}</div><div>${avg.toFixed(1)}%</div></div>`;
                  }
                  const th = themes[c];
                  if (!th) return `<div class="m-cell p0">-</div>`;
                  const ta = th.list.reduce((s, g) => s + Number(g.Progress || 0), 0) / Math.max(1, th.list.length);
                  return `<div class="m-cell ${pCls(ta)}" onclick="openThemeLogsModal('${esc(th.name)}')"><div style="font-weight:800;margin-top:4px;">${esc(th.name)}</div><div>${ta.toFixed(0)}%</div></div>`;
                })
                .join("")}</div>`;
            }
            const th = themes[b];
            if (!th) return `<div class="m-blk"></div>`;
            const cleared = th.list.every((g) => Number(g.Progress) >= 100);
            return `<div class="m-blk ${cleared ? "done" : ""}">${[0, 1, 2, 3, "HUB", 4, 5, 6, 7]
              .map((c) => {
                if (c === "HUB") {
                  const ta = th.list.reduce((s, g) => s + Number(g.Progress || 0), 0) / Math.max(1, th.list.length);
                  return `<div class="m-cell hub" style="background:${th.color}" onclick="openThemeLogsModal('${esc(th.name)}')">${esc(th.name)}<div>${ta.toFixed(0)}%</div></div>`;
                }
                const g = th.list[c];
                if (!g) return `<div class="m-cell p0"></div>`;
                const actCnt = (state.cache.Activities || []).filter((a) => String(a.GoalID) === String(g.GoalID)).length;
                return `<div class="m-cell ${pCls(Number(g.Progress || 0))}" onclick="openGoalModal('${esc(g.GoalID)}')">
                  <div class="m-t">${esc(g.InitialGoal_2027)}</div>
                  <div>${Number(g.Progress || 0)}% ${actCnt ? `· 📝${actCnt}` : ""}</div>
                </div>`;
              })
              .join("")}</div>`;
          })
          .join("")}
      </div></div>
    </div>`;
  } else {
    const filtered = goals.filter(
      (g) =>
        (state.goalFilter.theme === "ALL" || String(g.Theme) === state.goalFilter.theme) &&
        (!state.goalFilter.search ||
          `${g.GoalID} ${g.Theme} ${g.InitialGoal_2027} ${g.ActualLifeNote}`
            .toLowerCase()
            .includes(state.goalFilter.search.toLowerCase()))
    );
    body.innerHTML = `<div class="card">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <select onchange="setGoalFilterTheme(this.value)"><option value="ALL">전체 테마</option>${themes.map((t) => `<option ${state.goalFilter.theme === t.name ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select>
        <input placeholder="검색..." value="${esc(state.goalFilter.search)}" oninput="setGoalFilterSearch(this.value)" />
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>ID</th><th>테마</th><th>연초 목표</th><th>판단 근거(활동·감정)</th><th>진행률</th><th>방식</th><th>열기</th></tr></thead>
        <tbody>${filtered
          .map(
            (g) => `<tr style="cursor:pointer" onclick="openGoalModal('${esc(g.GoalID)}')">
              <td><strong>${esc(g.GoalID)}</strong></td><td><span class="pill p-pri">${esc(g.Theme)}</span></td>
              <td><strong>${esc(g.InitialGoal_2027)}</strong></td>
              <td>${Number(g.ActualCount || 0)}/${Number(g.TargetCount || 10)} <div style="font-size:.71rem;color:var(--muted)">${esc(g.ActualLifeNote)}</div></td>
              <td><strong>${Number(g.Progress || 0)}%</strong></td>
              <td><span class="pill ${g.ProgressMode === "MANUAL" ? "p-warn" : "p-gray"}">${g.ProgressMode === "MANUAL" ? "수동확정" : "자동"}</span></td>
              <td><button type="button" class="btn btn-sm">근거·확정</button></td>
            </tr>`
          )
          .join("")}</tbody>
      </table></div>
    </div>`;
  }
}

export function bindMandalartGlobals(target = globalThis) {
  target.switchMandalartYear = switchMandalartYear;
  target.openGoalModal = openGoalModal;
  target.openThemeLogsModal = openThemeLogsModal;
  target.submitQuickGoalRecord = submitQuickGoalRecord;
  target.saveGoal = saveGoal;
  target.setMandalartSubTab = (tab) => {
    const state = store.getState();
    state.mandalartSubTab = tab;
    store.persistUiState();
    renderMandalart();
  };
  target.toggleHeatZoom = (bi) => {
    const state = store.getState();
    state.heatZoom = state.heatZoom === bi ? -1 : bi;
    store.persistUiState();
    renderMandalart();
  };
  target.setGoalFilterTheme = (v) => {
    store.getState().goalFilter.theme = v;
    renderMandalart();
  };
  target.setGoalFilterSearch = (v) => {
    store.getState().goalFilter.search = v;
    renderMandalart();
  };
}
