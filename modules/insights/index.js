/**
 * Life Board OS — Insights Module (STEP 04)
 * Includes recent 7-day time report, Weekly Timeline, Insights generator,
 * activity time slots, sheet Insights list, fixed 3-axis balance radar, and grass heatmap.
 */

import { apiPost, normalizeError, readSheet } from "../../js/api.js";
import { store } from "../../js/state.js";
import { addDaysToDateStr, esc, formatDate, formatMinutes, localDateStr } from "../../js/utils.js";
import { renderChartCard, renderEmptyState } from "../../components/cards.js";
import { grassHtml, renderWeeklyTimeline } from "../../components/calendar.js";
import { radarHtml } from "../../components/charts.js";
import { toast } from "../../components/toast.js";

export function weeklyTimeReport(acts, todayStr) {
  const from = addDaysToDateStr(todayStr, -6);
  const to = todayStr;
  const byLabel = {};
  let totalMin = 0;
  let count = 0;

  (acts || []).forEach((a) => {
    const d = String(a.Date || "").slice(0, 10);
    if (d < from || d > to) return;
    if (String(a.Status || "") !== "completed") return;
    if (String(a.Action || "").startsWith("[감정 체크인]")) return;
    const mins = Math.max(0, Number(a.DurationMin) || 0);
    const label = String(a.Theme || "").trim() || String(a.Category || "").trim() || "미분류";
    if (!byLabel[label]) byLabel[label] = { label, minutes: 0, count: 0 };
    byLabel[label].minutes += mins;
    byLabel[label].count += 1;
    totalMin += mins;
    count += 1;
  });

  const rows = Object.values(byLabel).sort((x, y) => y.minutes - x.minutes || y.count - x.count);
  return {
    from,
    to,
    rows,
    totalMin,
    count,
    avgMin: Math.round(totalMin / 7),
    topLabel: rows.length ? rows[0].label : "",
  };
}

function renderWeeklyTimeCard(state) {
  const r = weeklyTimeReport(state.cache.Activities || [], localDateStr());
  const maxMin = Math.max(1, ...r.rows.map((x) => x.minutes));
  return `<div class="card">
    <div class="card-hd"><span>🕒 최근 7일 시간 리포트</span><span style="font-size:.75rem;color:var(--muted);">${esc(formatDate(r.from))} ~ ${esc(formatDate(r.to))}</span></div>
    ${
      r.count === 0
        ? renderEmptyState({
            title: "최근 7일 완료 기록이 없어요.",
            description: "Today에서 소요시간 칩을 골라 기록하면 여기에 쌓여요.",
          })
        : `<div class="g4" style="margin-bottom:12px;">
            <div class="stat"><div class="stat-k">총 시간</div><div class="stat-v">${formatMinutes(r.totalMin)}</div></div>
            <div class="stat"><div class="stat-k">기록</div><div class="stat-v">${r.count}건</div></div>
            <div class="stat"><div class="stat-k">하루 평균</div><div class="stat-v">${formatMinutes(r.avgMin)}</div></div>
            <div class="stat"><div class="stat-k">최다 테마</div><div class="stat-v" style="font-size:1.05rem;color:var(--pri)">${esc(r.topLabel)}</div></div>
          </div>
          ${r.rows
            .map(
              (x) =>
                `<div class="bar-row"><div class="bar-hd"><span>${esc(x.label)}</span><span>${formatMinutes(x.minutes)} · ${x.count}건</span></div><div class="track"><div class="fill" style="width:${((x.minutes / maxMin) * 100).toFixed(0)}%;background:var(--pri)"></div></div></div>`
            )
            .join("")}`
    }
    <div style="font-size:.73rem;color:var(--muted);margin-top:8px;">과거 기록은 기본값으로 채워진 소요시간이 섞여 있을 수 있어요. 칩으로 기록한 것부터 정확해져요.</div>
  </div>`;
}

export async function runInsights(periodType) {
  try {
    const r = await apiPost({ mode: "insights", periodType });
    await readSheet("Insights", { openModalOnMissing: false });
    renderInsights();
    toast("📊 " + r.summary, "ok");
  } catch (e) {
    toast("❌ " + normalizeError(e).message, "error");
  }
}

export function renderInsights() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-insights");
  if (!el) return;

  const state = store.getState();
  const acts = state.cache.Activities || [];
  const emos = state.cache.Emotions || [];
  const slots = {};
  acts.forEach((a) => {
    const s = a.TimeSlot || "미분류";
    slots[s] = (slots[s] || 0) + 1;
  });
  const maxS = Math.max(1, ...Object.values(slots));
  const avgSat = emos.length ? (emos.reduce((s, e) => s + Number(e.Satisfaction || 0), 0) / emos.length).toFixed(2) : "-";

  const timelineItems = acts.map((a) => ({
    date: String(a.Date || "").slice(0, 10),
    time: String(a.Time || "").slice(0, 5),
    title: a.Action || a.Category || "활동",
  }));

  const weeklyTimelineCard = `<div class="full-span">${renderChartCard({
    title: "🗓 최근 7일 주간 타임라인",
    period: "최근 7일",
    chartHtml: renderWeeklyTimeline({ items: timelineItems, timeZone: state.prefs.timezone }),
  })}</div>`;

  el.innerHTML = `
    ${renderWeeklyTimeCard(state)}
    <div class="card">
      <div class="card-hd"><span>📊 Insights</span><div style="display:flex;gap:5px;flex-wrap:wrap;">${["Weekly", "Monthly", "Quarterly", "Yearly"].map((p) => `<button type="button" class="btn btn-pri btn-sm" onclick="runInsights('${p}')">+ ${p}</button>`).join("")}</div></div>
      <div class="g3">
        <div class="stat"><div class="stat-k">활동</div><div class="stat-v">${acts.length}건</div></div>
        <div class="stat"><div class="stat-k">평균 만족</div><div class="stat-v" style="color:var(--pink)">${avgSat}/5.0</div></div>
        <div class="stat"><div class="stat-k">리포트</div><div class="stat-v" style="color:var(--pri)">${(state.cache.Insights || []).length}건</div></div>
      </div>
    </div>
    ${weeklyTimelineCard}
    <div class="g2 full-span">
      <div class="card"><div class="card-hd"><span>⏰ 활동 시간대</span></div>
        ${
          Object.entries(slots)
            .map(
              ([k, v]) =>
                `<div class="bar-row"><div class="bar-hd"><span>${esc(k)}</span><span>${v}건</span></div><div class="track"><div class="fill" style="width:${((v / maxS) * 100).toFixed(0)}%;background:var(--pri)"></div></div></div>`
            )
            .join("") || renderEmptyState({ title: "활동 시간대 데이터가 없어요." })
        }
      </div>
      <div class="card"><div class="card-hd"><span>🗂️ 시트 Insights</span></div>
        ${
          [...(state.cache.Insights || [])]
            .reverse()
            .slice(0, 5)
            .map(
              (r) =>
                `<div class="item-row"><div><span class="pill p-pri">${esc(r.PeriodType)}</span> <strong>${esc(r.PeriodLabel)}</strong><div style="font-size:.76rem;color:var(--muted)" data-sensitive="true">${esc(r.Summary)}</div></div></div>`
            )
            .join("") || renderEmptyState({ title: "생성된 리포트가 없어요." })
        }
      </div>
    </div>
    ${radarHtml(state)}
    ${grassHtml(state)}
  `;
}

export function bindInsightsGlobals(target = globalThis) {
  target.runInsights = runInsights;
}
