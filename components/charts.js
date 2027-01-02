/**
 * Life Board OS — Shared SVG Charts & Visualizers (STEP 04)
 * Harmonized with fixed v3.7 Peach/Cream/Sage/Gray palette.
 * Preserves STEP 01/02 non-clipping 3-axis radar SVG viewBox.
 */

import { esc, localDateStr, pctOf } from "../js/utils.js";

export function sparkSvg(vals, color = "var(--me)") {
  const mx = Math.max(1, ...vals);
  const pts = vals.map((v, i) => `${i * 9},${18 - (v / mx) * 16}`).join(" ");
  return `<svg class="spark" width="58" height="20" viewBox="0 0 58 20" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export function ringsHtml(state) {
  const today = localDateStr();
  const cache = state.cache || {};
  const habitState = state.habitState || { habits: [], history: [] };
  const meP = Math.min(100, (cache.Emotions || []).filter((e) => String(e.Date).slice(0, 10) === today).length * 34);
  const goals = cache.Goals || [];
  const manP = goals.length ? goals.reduce((s, g) => s + pctOf(g), 0) / goals.length : 0;
  const act = (habitState.habits || []).filter((h) => !h.status || h.status === "진행 중");
  const done = act.filter((h) =>
    (habitState.history || []).some((x) => x.date === today && x.habit === h.name && x.status === "달성")
  ).length;
  const mgP = act.length ? (done / act.length) * 100 : 0;

  const ring = (r, p, color) => {
    const c = 2 * Math.PI * r;
    return `<circle cx="55" cy="55" r="${r}" fill="none" stroke="var(--soft)" stroke-width="9"/><circle cx="55" cy="55" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(100, p) / 100)}" transform="rotate(-90 55 55)"/>`;
  };

  return `<div class="rings"><svg width="110" height="110" viewBox="0 0 110 110" aria-label="3축 달성 링">${ring(48, meP, "var(--me)")}${ring(36, manP, "var(--manda)")}${ring(24, mgP, "var(--manage)")}</svg>
    <div style="font-size:.8rem;line-height:1.9"><div><b style="color:var(--me)">● Me</b> 오늘 기록 ${Math.round(meP)}%</div><div><b style="color:var(--manda)">● Mandalart</b> 평균 ${manP.toFixed(0)}%</div><div><b style="color:var(--manage)">● Manage</b> 습관 ${done}/${act.length}</div></div></div>`;
}

/**
 * 3-Axis Balance Radar SVG (non-clipping viewBox 240x168, warm palette harmonized).
 */
export function radarHtml(state) {
  const cache = state.cache || {};
  const habitState = state.habitState || { history: [] };
  const goals = cache.Goals || [];
  const man = goals.length ? goals.reduce((s, g) => s + pctOf(g), 0) / goals.length : 0;
  const me = Math.min(100, (cache.Emotions || []).length * 2);
  const mg = Math.min(100, (habitState.history || []).filter((h) => h.status === "달성").length * 4);

  const cx = 120;
  const cy = 84;
  const pt = (v, ang) => {
    const r = (v / 100) * 56;
    return `${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`;
  };
  const angs = [-Math.PI / 2, -Math.PI / 2 + (2 * Math.PI) / 3, -Math.PI / 2 + (4 * Math.PI) / 3];

  return `<div class="card"><div class="card-hd"><span>3축 밸런스</span></div>
    <svg viewBox="0 0 240 168" style="max-width:280px;width:100%;display:block;margin:auto" role="img" aria-label="Me ${Math.round(me)}, Mandalart ${man.toFixed(0)}, Manage ${Math.round(mg)}">
      <polygon points="${angs.map((a) => pt(100, a)).join(" ")}" fill="none" stroke="var(--border)" />
      <polygon points="${angs.map((a) => pt(50, a)).join(" ")}" fill="none" stroke="var(--border)" stroke-dasharray="2 2" opacity="0.6" />
      <polygon points="${[pt(me, angs[0]), pt(man, angs[1]), pt(mg, angs[2])].join(" ")}" fill="rgba(184,92,56,.22)" stroke="var(--manda)" stroke-width="2" />
      <text x="120" y="18" text-anchor="middle" font-size="11" font-weight="700" fill="var(--me)">Me ${Math.round(me)}</text>
      <text x="232" y="154" text-anchor="end" font-size="11" font-weight="700" fill="var(--manda)">Mandalart ${man.toFixed(0)}</text>
      <text x="8" y="154" text-anchor="start" font-size="11" font-weight="700" fill="var(--manage)">Manage ${Math.round(mg)}</text>
    </svg></div>`;
}

export function spectrumHtml(emotions = []) {
  const emos = [...emotions].slice(-60);
  const cols = ["#7D855A", "#C48A3B", "#B86642", "#8D5836", "#5E7484", "#8A8B92"];
  const spec = emos
    .map(
      (e, i) =>
        `<i title="${esc(String(e.Date).slice(0, 10))} ${esc(e.MoodAfter || "")}" style="background:${cols[i % 6]};opacity:${0.45 + Number(e.Satisfaction || 3) / 10}"></i>`
    )
    .join("");
  return `<div class="card"><div class="card-hd"><span>감정·에너지 스펙트럼</span></div><div class="spectrum">${spec || '<i style="background:var(--soft)"></i>'}</div><div style="font-size:.73rem;color:var(--muted)">최근 기록의 기분 흐름이에요. 칸에 올리면 날짜·기분이 보여요.</div></div>`;
}

export function heat9Html(state, themeNames = []) {
  const goals = (state.cache && state.cache.Goals) || [];
  const themes = themeNames.slice(0, 8);
  const heatZoom = state.heatZoom;
  const currentYear = (state.mandalartInfo && state.mandalartInfo.currentYear) || state.planYear || "2027";
  let cells = "";

  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const bi = br * 3 + bc;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          let label = "";
          let p = 0;
          if (bi === 4) {
            label = r === 1 && c === 1 ? currentYear : "";
            p = 100;
          } else {
            const ti = bi < 4 ? bi : bi - 1;
            const th = themes[ti] || "";
            const gs = goals.filter((g) => g.Theme === th);
            if (r === 1 && c === 1) {
              label = th;
              p = gs.length ? gs.reduce((s, g) => s + pctOf(g), 0) / gs.length : 0;
            } else {
              const idx = r * 3 + c;
              const gi = idx < 4 ? idx : idx - 1;
              const g = gs[gi];
              label = g ? String(g.InitialGoal_2027 || "").slice(0, 10) : "";
              p = g ? pctOf(g) : 0;
            }
          }
          const alpha = 0.08 + (p / 100) * 0.85;
          cells += `<button type="button" style="grid-row:${br * 3 + r + 1};grid-column:${bc * 3 + c + 1};background:linear-gradient(rgba(223,130,86,${alpha}),rgba(223,130,86,${alpha})),var(--soft);color:${p > 55 ? "#FFFDF6" : "var(--text)"}" class="${heatZoom === bi ? "inblock" : ""}" title="${esc(label)} ${Math.round(p)}%" onclick="toggleHeatZoom(${bi})">${esc(label)}</button>`;
        }
      }
    }
  }
  return `<div class="card"><div class="card-hd"><span>Mandalart 9×9 히트맵</span><span style="font-size:.73rem;color:var(--muted)">칸 클릭 = 블록 포커스 줌</span></div>
    <div class="heat9 ${heatZoom >= 0 ? "zoom" : ""}">${cells}</div></div>`;
}
