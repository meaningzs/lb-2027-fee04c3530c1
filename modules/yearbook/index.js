/**
 * Life Board OS — Yearbook Module
 * STEP 02 fix: Monthly posters now filter cache.Emotions by selected yearbookYear.
 */

import { apiPost, normalizeError, readSheet } from "../../js/api.js";
import { store } from "../../js/state.js";
import { esc } from "../../js/utils.js";
import { toast } from "../../components/toast.js";

export function buildMonthlyPostersData(emotions = [], targetYear = "") {
  const yr = String(targetYear || "");
  return Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    const emos = emotions.filter((e) => {
      const ds = String((e && e.Date) || "");
      return ds.slice(0, 4) === yr && ds.slice(5, 7) === m;
    });
    const kw = emos
      .slice(0, 3)
      .map((e) => String(e.MoodAfter || "").slice(0, 8))
      .filter(Boolean);
    const score = emos.length
      ? (emos.reduce((s, e) => s + Number(e.Satisfaction || 0), 0) / emos.length).toFixed(1)
      : "-";
    return { month: i + 1, count: emos.length, keywords: kw, score };
  });
}

export async function runYearbook() {
  const state = store.getState();
  try {
    const r = await apiPost({ mode: "yearbook", year: state.yearbookYear });
    await readSheet("Yearbook", { openModalOnMissing: false });
    renderYearbook();
    toast(`📖 Yearbook ${r.year || state.yearbookYear} 갱신 완료!`, "ok");
  } catch (e) {
    toast(`❌ ${normalizeError(e).message} (백엔드 v3.0 적용이 필요할 수 있어요)`, "error");
  }
}

export function renderYearbook() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-yearbook");
  if (!el) return;

  const state = store.getState();
  const all = state.cache.Yearbook || [];
  const yb = all.filter((r) => String(r.Year || "") === state.yearbookYear);
  const legacy = all.filter((r) => !String(r.Year || "").trim());
  const years = store.dynamicYears([state.yearbookYear]);

  const cols = ["#7d9b76", "#4f46e5", "#d97706", "#ec4899", "#0891b2", "#65a30d"];
  const posters = buildMonthlyPostersData(state.cache.Emotions || [], state.yearbookYear)
    .map(
      (p, i) =>
        `<div class="poster" style="background:linear-gradient(160deg,${cols[i % 6]},#1e293b)"><div style="font-size:1.6rem;font-weight:900">${p.month}월</div><div>${p.keywords.map(esc).join(" · ") || "기록 대기 중"}</div><div style="opacity:.85">만족 ${p.score} · 기록 ${p.count}건</div></div>`
    )
    .join("");

  el.innerHTML = `
    <div class="yb-hero">
      <div style="font-size:.76rem;letter-spacing:.14em;opacity:.85;">THE ANNUAL EDITION</div>
      <h2 style="margin:6px 0;font-size:1.85rem;font-weight:900;">My Life Yearbook ${esc(state.yearbookYear)}</h2>
      <div class="no-print" style="margin-top:14px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;align-items:center;">
        <select onchange="setYearbookYear(this.value)" style="padding:8px;border-radius:10px;border:1px solid var(--line);font-weight:700;">
          ${years.map((y) => `<option value="${y}" ${y === state.yearbookYear ? "selected" : ""}>${y}년</option>`).join("")}
        </select>
        <button type="button" class="btn btn-acc" onclick="runYearbook()">✨ ${esc(state.yearbookYear)}년 결산 생성</button>
        <button type="button" class="btn" onclick="window.print()">🖨️ PDF 보관</button>
      </div>
      <div style="margin-top:10px;font-size:.8rem;opacity:.9;">연도마다 따로 생성·보관돼요. 기록이 적으면 있는 만큼만, 많으면 풍부하게 도출돼요.</div>
    </div>
    <div class="card">
      <div class="g2">${
        yb
          .map(
            (r) => `<div class="stat" style="background:#fff">
              <div class="stat-k">${esc(r.Section)} · ${esc(r.Key)}</div>
              <div class="stat-v" style="font-size:1.1rem;color:var(--pri);margin:4px 0;">${esc(r.Value)}</div>
              <div class="stat-s">${esc(r.ComparisonNote)}</div>
            </div>`
          )
          .join("") || `${esc(state.yearbookYear)}년 결산이 아직 없어요. 상단 [✨ ${esc(state.yearbookYear)}년 결산 생성] 버튼을 눌러주세요.`
      }</div>
      ${
        !yb.length && legacy.length
          ? `<div style="margin-top:10px;font-size:.8rem;color:var(--muted)">연도 표시 없는 옛 결산 ${legacy.length}건이 시트에 남아 있어요. 위 버튼으로 ${esc(state.yearbookYear)}년 결산을 새로 생성하면 연도별로 분리돼요.</div>`
          : ""
      }
    </div>
    <div class="card">
      <div class="card-hd"><span>월별 포스터 (${esc(state.yearbookYear)}년)</span></div>
      <div class="poster-grid">${posters}</div>
    </div>`;
}

export function bindYearbookGlobals(target = globalThis) {
  target.runYearbook = runYearbook;
  target.setYearbookYear = (y) => {
    store.getState().yearbookYear = y;
    renderYearbook();
  };
}
