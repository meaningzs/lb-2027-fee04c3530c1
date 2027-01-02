/**
 * Life Board OS — Me Tracking Module
 * Preserves North Star, KPI summary, Me-tracking STEP 1~N, and integrated feed/tables.
 */

import {
  LS_ME_CHECKS,
  LS_ME_PLAN,
  LS_ME_REWARD,
  LS_NORTH_STAR,
} from "../../js/config.js";
import { store } from "../../js/state.js";
import { getRaw, loadJson, saveJson, setRaw } from "../../js/storage.js";
import { addDaysToDateStr, esc, formatDate, localDateStr } from "../../js/utils.js";
import { mePushToSheet } from "../../js/sync.js";
import { renderEmptyState, renderGenericTable, renderSubTabs } from "../../components/cards.js";
import { toast } from "../../components/toast.js";

function northStarHtml() {
  const ns = getRaw(LS_NORTH_STAR) || "";
  return `<div class="north-star">
    <div style="font-size:.72rem;font-weight:800;letter-spacing:.12em;opacity:.9">NORTH STAR · 올해의 핵심 문장</div>
    <input value="${esc(ns)}" placeholder="올해 내가 향하는 한 문장" onchange="saveNorthStar(this.value)">
    <div style="margin-top:8px">${store
      .getThemeNames()
      .slice(0, 5)
      .map((t) => `<span class="pill" style="background:rgba(255,255,255,.22);color:#fff;margin-right:4px">${esc(t)}</span>`)
      .join("")}</div>
  </div>`;
}

export function renderMeAnalysis(state = store.getState()) {
  const emos = state.cache.Emotions || [];
  const acts = state.cache.Activities || [];
  if (!emos.length) return "";

  const normDate = (v) => String(v || "").slice(0, 10);
  const byMood = {};
  const bySlot = {};
  const byDay = {};
  emos.forEach((e) => {
    String(e.MoodAfter || e.MoodBefore || "미기록")
      .split(",")
      .forEach((m) => {
        const clean = m.replace(/\(.*?\)/g, "").trim();
        if (clean) byMood[clean] = (byMood[clean] || 0) + 1;
      });
    const h = parseInt(String(e.Time || "").split(":")[0], 10);
    const slot = Number.isNaN(h)
      ? "미기록"
      : h < 6
        ? "밤(00~06)"
        : h < 12
          ? "아침(06~12)"
          : h < 18
            ? "낮(12~18)"
            : "저녁(18~24)";
    bySlot[slot] = (bySlot[slot] || 0) + 1;
    const d = normDate(e.Date);
    if (d) byDay[d] = (byDay[d] || 0) + 1;
  });

  const bars = (obj) => {
    const max = Math.max(1, ...Object.values(obj));
    return Object.entries(obj)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(
        ([k, v]) =>
          `<div class="bar-row"><div class="bar-hd"><span>${esc(k)}</span><span>${v}건</span></div><div class="track"><div class="fill" style="width:${((v / max) * 100).toFixed(0)}%;background:var(--pink)"></div></div></div>`
      )
      .join("");
  };

  const dates = Object.keys(byDay).sort();
  const first = dates[0];
  const today = localDateStr();
  const startD = new Date(`${first}T00:00:00Z`);
  const todayD = new Date(`${today}T00:00:00Z`);
  const elapsedDays = Math.max(1, Math.floor((todayD - startD) / 86400000) + 1);
  const week = Math.floor((elapsedDays - 1) / 7) + 1;
  state.meWeek = week;

  const weekStartStr = addDaysToDateStr(first, (week - 1) * 7);
  const prevStartStr = addDaysToDateStr(first, (week - 2) * 7);
  const inRange = (d, a, b) => d >= a && d < b;

  const prevEmos = emos.filter((e) => inRange(normDate(e.Date), prevStartStr, weekStartStr));
  const curEmos = emos.filter((e) => normDate(e.Date) >= weekStartStr);
  const baseEmos = prevEmos.length ? prevEmos : emos;
  const baseDays = prevEmos.length ? 7 : elapsedDays;
  const todoMarked = baseEmos.filter((e) => String(e.Thought || "").includes("[해야 했던 일]")).length;
  const doneActs = acts.filter((a) => String(a.Status || "completed") === "completed").length;
  const sats = baseEmos.map((e) => Number(e.Satisfaction)).filter((v) => v > 0);
  const satAvg = sats.length ? (sats.reduce((a, b) => a + b, 0) / sats.length).toFixed(1) : "-";
  const perDay = (baseEmos.length / baseDays).toFixed(1);

  const cleanThought = (e) => String(e.Thought || e.ActivityAction || "").replace("[해야 했던 일]", "").trim();
  const isReport = (e) => /^(수면 추정 보고|Me tracking .*평가)/.test(cleanThought(e)) || cleanThought(e).length > 180;
  const moodOf = (e) => String(e.MoodAfter || e.MoodBefore || "").replace(/\(.*?\)/g, "").trim();
  const evidenceOf = (e) =>
    e
      ? `${normDate(e.Date)} ${String(e.Time || "").slice(0, 5)} · “${cleanThought(e)}”${moodOf(e) ? " · " + moodOf(e) : ""}${Number(e.Satisfaction) > 0 ? " · ★" + e.Satisfaction : ""}`
      : "";

  const cand = baseEmos.filter((e) => cleanThought(e) && cleanThought(e).length <= 80 && !isReport(e));
  const repeatCnt = {};
  cand.forEach((e) => {
    const k = cleanThought(e);
    repeatCnt[k] = (repeatCnt[k] || 0) + 1;
  });

  const picked = [];
  const pickedKeys = new Set();
  [...cand]
    .sort(
      (a, b) =>
        (Number(b.Satisfaction) || 0) +
        (repeatCnt[cleanThought(b)] > 1 ? 1 : 0) -
        ((Number(a.Satisfaction) || 0) + (repeatCnt[cleanThought(a)] > 1 ? 1 : 0))
    )
    .forEach((e) => {
      const k = cleanThought(e);
      if (picked.length < 4 && !pickedKeys.has(k) && (Number(e.Satisfaction) >= 4 || repeatCnt[k] > 1)) {
        picked.push(e);
        pickedKeys.add(k);
      }
    });
  if (!picked.length) {
    [...cand]
      .sort((a, b) => (Number(b.Satisfaction) || 0) - (Number(a.Satisfaction) || 0))
      .slice(0, 3)
      .forEach((e) => {
        if (!pickedKeys.has(cleanThought(e))) {
          picked.push(e);
          pickedKeys.add(cleanThought(e));
        }
      });
  }

  const draftPairs = picked.map((e) => ({
    item: `‘${cleanThought(e)}’ — 그날처럼 한 번 더`,
    evidence: evidenceOf(e),
  }));
  const todoRec = baseEmos.find((e) => String(e.Thought || "").includes("[해야 했던 일]") && !isReport(e));
  if (todoRec) {
    draftPairs.push({
      item: `‘${cleanThought(todoRec)}’ 10초만 하기`,
      evidence: `${evidenceOf(todoRec)} · [해야 했던 일] 표시`,
    });
  }
  if (!draftPairs.length) draftPairs.push({ item: "하루 한 줄, 행동과 감정 같이 적기", evidence: "" });

  const savedPlan = loadJson(LS_ME_PLAN, null);
  const usingSaved = Boolean(savedPlan && savedPlan.week === week && Array.isArray(savedPlan.items) && savedPlan.items.length);
  const planItems = usingSaved ? savedPlan.items : draftPairs.map((d) => d.item);
  const planEvidence = planItems.map((it, i) => {
    if (!usingSaved) return draftPairs[i] ? draftPairs[i].evidence : "";
    const hit = baseEmos.find((e) => {
      const t = cleanThought(e);
      return t.length >= 6 && it.includes(t.slice(0, Math.min(20, t.length)));
    });
    return hit ? evidenceOf(hit) : "";
  });

  const checks = loadJson(LS_ME_CHECKS, {});
  const todayChecks = checks[today] || {};
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysToDateStr(weekStartStr, i));
  let doneCnt = 0;
  let passCnt = 0;
  weekDates.forEach((d) => {
    Object.values(checks[d] || {}).forEach((v) => {
      if (v === "done") doneCnt++;
      else if (v === "pass") passCnt++;
    });
  });

  const execRate = doneCnt + passCnt ? Math.round((doneCnt / (doneCnt + passCnt)) * 100) : null;
  const reward = loadJson(LS_ME_REWARD, "");
  const adapt =
    execRate === null
      ? "아직 이번 주 체크가 없어요. 오늘 10초 완료부터 눌러보세요."
      : execRate < 50
        ? `실행률 ${execRate}% — 다음 주는 계획 개수를 ${Math.max(1, planItems.length - 1)}개로 줄이는 자동 하향을 제안해요.`
        : execRate >= 80
          ? `실행률 ${execRate}% — 잘 지키고 있어요. 보상: ${reward || "보상을 정해보세요"}`
          : `실행률 ${execRate}% — 기준선 그대로 유지하면 돼요.`;

  const detailKind = state.meDetail || "";
  const emoLine = (e) =>
    `<div class="item-row"><div style="flex:1;font-size:.85rem;line-height:1.5"><span style="color:var(--muted)">${esc(normDate(e.Date))} ${esc(String(e.Time || "").slice(0, 5))}</span> ${esc(e.Thought || e.ActivityAction || "")} <span class="pill">${esc(String(e.MoodAfter || e.MoodBefore || "").replace(/\(.*?\)/g, "").trim())}</span>${Number(e.Satisfaction) > 0 ? ` <span style="color:var(--warn)">★${esc(e.Satisfaction)}</span>` : ""}</div></div>`;
  const actLine = (a) =>
    `<div class="item-row"><div style="flex:1;font-size:.85rem;line-height:1.5"><span style="color:var(--muted)">${esc(normDate(a.Date))}</span> ${esc(a.Action || "")} <span class="pill">${esc(String(a.MoodAfter || "").replace(/\(.*?\)/g, "").trim())}</span>${Number(a.Satisfaction) > 0 ? ` <span style="color:var(--warn)">★${esc(a.Satisfaction)}</span>` : ""}</div></div>`;
  const byNewest = (arr) =>
    [...arr].sort((x, y) =>
      `${normDate(y.Date)} ${String(y.Time || "")}`.localeCompare(`${normDate(x.Date)} ${String(x.Time || "")}`)
    );

  const detailLists = {
    records: byNewest(baseEmos).map(emoLine),
    todo: byNewest(baseEmos.filter((e) => String(e.Thought || "").includes("[해야 했던 일]"))).map(emoLine),
    done: byNewest(acts.filter((a) => String(a.Status || "completed") === "completed")).map(actLine),
    sat: byNewest(baseEmos.filter((e) => Number(e.Satisfaction) > 0)).map(emoLine),
  };
  const detailTitles = {
    records: "📝 기록 전체",
    todo: "📌 해야 했던 일로 표시한 기록",
    done: "✅ 해낸 활동",
    sat: "★ 별점 있는 기록",
  };
  const detailHtml =
    detailKind && detailLists[detailKind]
      ? `<div style="margin-top:10px;border-top:1px dashed var(--border,#ddd);padding-top:8px;">
          <div style="font-size:.8rem;color:var(--muted);margin-bottom:6px;">${detailTitles[detailKind]} ${detailLists[detailKind].length}건${detailLists[detailKind].length > 50 ? " (최근 50건 표시)" : ""} · 카드를 다시 누르면 접혀요</div>
          ${detailLists[detailKind].slice(0, 50).join("") || '<div style="font-size:.85rem;color:var(--muted)">해당 기록이 없어요.</div>'}
        </div>`
      : "";

  const grouped = {};
  byNewest(baseEmos).forEach((e) => {
    const d = normDate(e.Date) || "날짜 미기록";
    (grouped[d] = grouped[d] || []).push(e);
  });
  const groupedHtml = Object.keys(grouped)
    .sort()
    .reverse()
    .map(
      (d, i) =>
        `<details ${i === 0 ? "open" : ""} style="margin-bottom:6px;"><summary style="cursor:pointer;font-size:.85rem;font-weight:700;">${esc(d)} · ${grouped[d].length}건</summary>${grouped[d].map(emoLine).join("")}</details>`
    )
    .join("");

  const statBtn = (kind, k, v) =>
    `<div class="stat" style="cursor:pointer;${detailKind === kind ? "outline:2px solid var(--pri);" : ""}" onclick="meToggleDetail('${kind}')" title="누르면 실제 입력 목록이 펼쳐져요"><div class="stat-k">${k} ${detailKind === kind ? "▲" : "▼"}</div><div class="stat-v">${v}</div></div>`;

  return `<div class="g2">
    <div class="card"><div class="card-hd"><span>💓 STEP 1 · 관찰 — 감정 분포</span><span style="font-size:.75rem;color:var(--muted)">${esc(first)} ~ ${esc(today)} · ${emos.length}건</span></div>${bars(byMood)}</div>
    <div class="card"><div class="card-hd"><span>⏰ 시간대별 기록</span></div>${bars(bySlot)}</div>
  </div>
  <div class="card"><div class="card-hd"><span>🔭 Me-tracking 단계</span>${state.meSheetState === "sheet" ? '<span class="pill p-pri">📊 시트 저장됨</span>' : state.meSheetState === "local" ? '<span class="pill p-warn">📱 이 기기에만 저장</span>' : ""}<span class="pill p-pri">현재 ${week}주차 (${esc(weekStartStr)}~) · STEP ${week === 1 ? "1 관찰" : week === 2 ? "2 파악 → 3 계획 · 4 실행" : "N 반복·적응"}</span></div>
    <div style="font-size:.8rem;color:var(--muted)">기록 시작 ${esc(first)} 기준, 오늘까지 ${elapsedDays}일째예요.</div>
  </div>
  <div class="card"><div class="card-hd"><span>🧭 STEP 2 · 파악 — 현실 기준선</span><span style="font-size:.75rem;color:var(--muted)">${prevEmos.length ? "지난주" : "전체 기간"} 기준</span></div>
    <div class="g4" style="margin-bottom:10px;">
      ${statBtn("records", "기록", `${baseEmos.length}건 · 하루 ${perDay}건`)}
      ${statBtn("todo", "해야 했던 일 표시", `${todoMarked}건`)}
      ${statBtn("done", "해낸 활동", `${doneActs}건`)}
      ${statBtn("sat", "만족도 평균", `★${satAvg}`)}
    </div>
    ${detailHtml}
    <div style="font-size:.8rem;color:var(--muted);margin-bottom:6px;">지난주에 적은 글 그대로예요. 날짜를 누르면 그날 기록이 펼쳐져요.</div>
    ${groupedHtml}
  </div>
  <div class="card"><div class="card-hd"><span>🗓️ STEP 3 · 계획 — 지난주 복제 (늘리지 않기)</span>${savedPlan && savedPlan.week === week ? '<span class="pill p-pri">저장됨</span>' : '<span class="pill">초안</span>'}</div>
    ${planItems
      .map(
        (it, i) =>
          `<div style="margin-bottom:8px;"><div style="display:flex;gap:6px;"><input class="me-plan-item" value="${esc(it)}" style="flex:1;"></div>${planEvidence[i] ? `<div style="font-size:.73rem;color:var(--muted);margin-top:2px;">근거 기록: ${esc(planEvidence[i])}</div>` : ""}</div>`
      )
      .join("")}
    <button type="button" class="btn btn-pri btn-sm" onclick="meSetPlan()">이 계획으로 저장</button>
    <span style="font-size:.75rem;color:var(--muted)"> 항목을 줄이는 건 괜찮고, 늘리는 건 거절해요.</span>
  </div>
  <div class="card"><div class="card-hd"><span>⚡ STEP 4 · 실행 — 오늘 (${esc(today)})</span><span class="pill p-pri">이번 주 실행률 ${execRate === null ? "-" : `${execRate}%`} (완료 ${doneCnt} · 패스 ${passCnt})</span></div>
    ${planItems
      .map(
        (it, i) => `<div class="item-row"><div style="flex:1;font-size:.88rem;">${esc(it)} ${todayChecks[i] === "done" ? "✅" : todayChecks[i] === "pass" ? "⏭️ 패스" : ""}${planEvidence[i] ? `<div style="font-size:.73rem;color:var(--muted);">근거 기록: ${esc(planEvidence[i])}</div>` : ""}</div>
      <button type="button" class="btn btn-sm" onclick="meCheck(${i},'done')">10초 완료</button>
      <button type="button" class="btn btn-sm" onclick="meCheck(${i},'pass')">패스</button></div>`
      )
      .join("")}
    <div style="font-size:.75rem;color:var(--muted)">딱 10초만 해도 완료. 하기 싫으면 죄책감 없이 패스 — 패스도 기록이에요.</div>
  </div>
  <div class="card"><div class="card-hd"><span>🔁 STEP N · 반복·적응 — 주별 비교</span></div>
    <div style="font-size:.85rem;line-height:1.7">
      지난주 기록 ${prevEmos.length}건 → 이번 주 ${curEmos.length}건 (진행 중)<br>${esc(adapt)}
    </div>
    <div style="display:flex;gap:6px;margin-top:8px;"><input id="me-reward" value="${esc(reward)}" placeholder="지켰을 때 보상 (예: 좋아하는 카페 가기)" style="flex:1;">
    <button type="button" class="btn btn-sm" onclick="meReward()">보상 저장</button></div>
  </div>`;
}

export function renderMe() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-me");
  if (!el) return;

  const state = store.getState();
  const actsRev = [...(state.cache.Activities || [])].reverse();
  let bodyHtml = "";

  if (state.meSubTab === "Integrated") {
    bodyHtml =
      actsRev.length === 0
        ? renderEmptyState({ title: "기록이 없습니다.", description: "Today에서 활동과 감정을 기록하거나 동기화를 실행하세요." })
        : actsRev
            .slice(0, 50)
            .map((a) => {
              const emo = store.getEmotionForActivity(a);
              const moodAfter = a.MoodAfter || (emo ? emo.MoodAfter : "");
              const sat = a.Satisfaction || (emo ? emo.Satisfaction : "");
              const gLbl = a.GoalID ? store.getGoalLabel(a.GoalID) : "";
              return `<div class="item-row">
                <div style="flex:1;min-width:240px;">
                  <div style="font-size:.73rem;color:var(--muted);">${esc(formatDate(String(a.Date).slice(0, 10)))} ${esc(a.Time)} · <span class="pill p-pri">${esc(a.Theme || a.Category || "미분류")}</span></div>
                  <div style="font-weight:800;font-size:.88rem;margin:3px 0;">${esc(a.Action)}</div>
                  <div style="font-size:.77rem;">${moodAfter ? `<span class="pill p-pink">${esc(moodAfter)} ${sat ? `★${esc(sat)}` : ""}</span>` : ""}</div>
                </div>
                <div style="min-width:210px;">
                  ${
                    gLbl
                      ? `<button type="button" class="btn btn-sm" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46;" onclick="openGoalModal('${esc(a.GoalID)}')">🎯 ${esc(gLbl.slice(0, 22))}</button>`
                      : `<select style="max-width:190px;font-size:.75rem;" onchange="if(this.value) linkActivityToGoal('${esc(a.ActID)}','${esc(a.EmoID || (emo ? emo.EmoID : ""))}',this.value)">
                          <option value="">+ 세부 칸에 근거 연결...</option>
                          ${(state.cache.Goals || [])
                            .filter((g) => !a.Theme || g.Theme === a.Theme)
                            .map((g) => `<option value="${esc(g.GoalID)}">[${esc(g.Theme)}] ${esc(g.InitialGoal_2027)}</option>`)
                            .join("")}
                        </select>`
                  }
                </div>
              </div>`;
            })
            .join("");
  } else {
    bodyHtml = renderGenericTable([...(state.cache[state.meSubTab] || [])].reverse());
  }

  const subTabItems = [
    { id: "Integrated", label: `🔗 활동+감정 통합 (${(state.cache.Activities || []).length})` },
    ...["Activities", "Emotions", "Interests", "Evidence"].map((t) => ({
      id: t,
      label: `${t} (${(state.cache[t] || []).length})`,
    })),
  ];

  el.innerHTML = `
    ${northStarHtml()}
    <div class="g4" style="margin-bottom:14px;">
      <div class="stat"><div class="stat-k">🏃 행동</div><div class="stat-v" style="color:var(--pri)">${(state.cache.Activities || []).length}건</div></div>
      <div class="stat"><div class="stat-k">💓 감정·생각</div><div class="stat-v" style="color:var(--pink)">${(state.cache.Emotions || []).length}건</div></div>
      <div class="stat"><div class="stat-k">✨ 관심·취향·소비</div><div class="stat-v" style="color:var(--acc)">${(state.cache.Interests || []).length}건</div></div>
      <div class="stat"><div class="stat-k">🎯 세부칸 연결</div><div class="stat-v" style="color:var(--warn)">${(state.cache.Activities || []).filter((a) => a.GoalID).length} / ${(state.cache.Activities || []).length}</div></div>
    </div>
    ${renderMeAnalysis(state)}
    <div class="card">
      <div class="card-hd"><span>🧠 Me-tracking (활동 ↔ 감정 통합)</span><button type="button" class="btn btn-sm" onclick="syncAllSheets()">새로고침</button></div>
      ${renderSubTabs(subTabItems, state.meSubTab, (id) => `setMeSubTab('${id}')`)}
      ${bodyHtml}
    </div>`;
}

export function bindMeGlobals(target = globalThis) {
  target.saveNorthStar = (v) => {
    setRaw(LS_NORTH_STAR, v);
    toast("저장됐어요", "ok");
  };
  target.setMeSubTab = (tab) => {
    const state = store.getState();
    state.meSubTab = tab;
    store.persistUiState();
    renderMe();
  };
  target.meToggleDetail = (kind) => {
    const state = store.getState();
    state.meDetail = state.meDetail === kind ? "" : kind;
    renderMe();
  };
  target.meSetPlan = async () => {
    const items = [...document.querySelectorAll(".me-plan-item")].map((i) => i.value.trim()).filter(Boolean);
    saveJson(LS_ME_PLAN, { week: store.getState().meWeek || 2, items, savedAt: new Date().toISOString() });
    const ok = await mePushToSheet();
    toast(
      ok
        ? `✅ 이번 주 계획 저장 (시트에도 기록, ${items.length}개)`
        : "✅ 계획 저장 (이 기기에만 — 시트 동기화는 백엔드 v3.2 적용 후)",
      "ok"
    );
    renderMe();
  };
  target.meCheck = async (idx, val) => {
    const checks = loadJson(LS_ME_CHECKS, {});
    const today = localDateStr();
    checks[today] = checks[today] || {};
    checks[today][idx] = val;
    saveJson(LS_ME_CHECKS, checks);
    renderMe();
    if (await mePushToSheet()) renderMe();
  };
  target.meReward = async () => {
    const inp = document.getElementById("me-reward");
    const v = inp ? inp.value.trim() : "";
    saveJson(LS_ME_REWARD, v);
    const ok = await mePushToSheet();
    toast(ok ? "🎁 보상 저장 (시트에도 기록)" : "🎁 보상 저장 (이 기기에만)", "ok");
    renderMe();
  };
}
