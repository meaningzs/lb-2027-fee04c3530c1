/**
 * Life Board OS — Reflection Module
 * Emotion/energy spectrum, monthly 12-card reflection, area keywords, TOP3, and story.
 */

import { store } from "../../js/state.js";
import { postAndRefresh } from "../../js/sync.js";
import { esc } from "../../js/utils.js";
import { validateReflectionAreaForm } from "../../js/validation.js";
import { spectrumHtml } from "../../components/charts.js";
import { val, yearOptions } from "../../components/forms.js";
import { toast } from "../../components/toast.js";
import { themesForYear } from "../mandalart/index.js";

function refEntries(type, state = store.getState()) {
  return (state.cache.Reflection || []).filter(
    (r) => String(r.Year) === state.refYear && String(r.EntryType) === type
  );
}

function refByKey(type, key, state = store.getState()) {
  return refEntries(type, state).find((r) => String(r.Key) === String(key)) || {};
}

export function renderReflection() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-reflection");
  if (!el) return;

  const state = store.getState();
  const cats = ["발견", "성장", "실패", "취미"];
  const months = Array.from({ length: 12 }, (_, i) => i + 1)
    .map((m) => {
      const r = refByKey("MONTHLY", m, state);
      return `<div class="card" style="margin:0"><div class="card-hd"><span>${m}월</span>${r.RefID ? '<span class="pill p-ok">저장됨</span>' : ""}</div>
        <div class="kw-col">
          <input id="ref-m${m}-kw1" placeholder="키워드1" value="${esc(r.Kw1 || "")}">
          <input id="ref-m${m}-kw2" placeholder="키워드2" value="${esc(r.Kw2 || "")}">
          <input id="ref-m${m}-kw3" placeholder="키워드3" value="${esc(r.Kw3 || "")}">
        </div>
        <div class="f-row" style="margin-top:8px"><input id="ref-m${m}-event" placeholder="대표 사건" value="${esc(r.EventTitle || "")}"></div>
        <div class="emo-row">
          <input id="ref-m${m}-emotion" placeholder="감정" value="${esc(r.Emotion || "")}">
          <select id="ref-m${m}-category"><option value="">분류</option>${cats.map((c) => `<option ${r.Category === c ? "selected" : ""}>${c}</option>`).join("")}</select>
        </div>
        <div style="text-align:right;margin-top:8px"><button type="button" class="btn btn-pri btn-sm" onclick="saveReflectionMonth(${m})">저장</button></div></div>`;
    })
    .join("");

  const yearThemes = themesForYear(state.refYear, () => {
    if (store.getState().currentTab === "reflection") renderReflection();
  });
  const freeAreas = yearThemes === null;
  const savedAreaKeys = refEntries("AREA", state)
    .map((r) => String(r.Key || ""))
    .filter(Boolean);
  const areas = Array.isArray(yearThemes)
    ? yearThemes
    : [...savedAreaKeys, ...Array(Math.max(0, 8 - savedAreaKeys.length)).fill("")].slice(
        0,
        Math.max(8, savedAreaKeys.length)
      );

  const areaCards = areas
    .map((a, i) => {
      const r = a ? refByKey("AREA", a, state) : {};
      return `<div class="card" style="margin:0"><div class="card-hd">${
        freeAreas
          ? `<input id="ref-a${i}-name" placeholder="영역 이름 직접 입력" value="${esc(a)}" style="width:100%">`
          : `<span>${esc(a)}</span>`
      }</div>
        <div class="kw-col"><input id="ref-a${i}-kw1" placeholder="키워드1" value="${esc(r.Kw1 || "")}"><input id="ref-a${i}-kw2" placeholder="키워드2" value="${esc(r.Kw2 || "")}"><input id="ref-a${i}-kw3" placeholder="키워드3" value="${esc(r.Kw3 || "")}"></div>
        <div class="f-row" style="margin-top:8px"><input id="ref-a${i}-note" placeholder="메모" value="${esc(r.Note || "")}"></div>
        <div style="text-align:right"><button type="button" class="btn btn-sm" onclick="saveReflectionArea(${i},'${esc(a)}')">저장</button></div></div>`;
    })
    .join("");

  const areaNote =
    yearThemes === undefined
      ? `<div style="font-size:.78rem;color:var(--muted);margin-bottom:8px">${esc(state.refYear)}년 만다라트 테마를 불러오는 중…</div>`
      : freeAreas
        ? `<div style="font-size:.78rem;color:var(--muted);margin-bottom:8px">${esc(state.refYear)}년 만다라트 보관본이 없어 영역 이름을 직접 입력해요. Mandalart 탭에서 ${esc(state.refYear)}년으로 전환해 테마를 만들면 그 테마로 표시돼요.</div>`
        : `<div style="font-size:.78rem;color:var(--muted);margin-bottom:8px">${esc(state.refYear)}년 만다라트 테마 기준이에요.</div>`;

  const top3 = [1, 2, 3]
    .map((n) => {
      const r = refByKey("TOP3", n, state);
      return `<div class="item-row"><strong style="min-width:52px">TOP ${n}</strong>
        <input id="ref-top${n}" style="flex:1" placeholder="가장 큰 사건" value="${esc(r.EventTitle || "")}">
        <input id="ref-top${n}-emotion" style="width:110px" placeholder="감정" value="${esc(r.Emotion || "")}">
        <button type="button" class="btn btn-sm" onclick="saveReflectionTop(${n})">저장</button></div>`;
    })
    .join("");

  const story = refByKey("STORY", "story", state);
  const years = store.dynamicYears([state.refYear]);

  el.innerHTML = `
    ${spectrumHtml(state.cache.Emotions || [])}
    <div class="card"><div class="card-hd"><span>📝 월말·연말 회고</span>
      <select onchange="setRefYear(this.value)">${yearOptions(years, state.refYear)}</select></div>
      <div style="font-size:.8rem;color:var(--muted)">월마다 키워드 3개와 대표 사건을 남겨두면 연말에 이야기로 이을 수 있어요.</div></div>
    <div class="form-grid" style="margin-bottom:14px">${months}</div>
    <div class="card"><div class="card-hd"><span>🧭 영역별 키워드 (${esc(state.refYear)}년)</span></div>${areaNote}<div class="form-grid">${areaCards}</div></div>
    <div class="card"><div class="card-hd"><span>🏆 올해 가장 큰 사건 TOP3</span></div>${top3}</div>
    <div class="card"><div class="card-hd"><span>📖 이야기로 잇기</span></div>
      <div class="f-row"><label>한 해 이야기</label><textarea id="ref-story-note" rows="4" style="width:100%" placeholder="월별 키워드를 이어 한 해를 이야기로 적어보세요">${esc(story.Note || "")}</textarea></div>
      <div class="f-row"><label>한 해 한 문장</label><input id="ref-story-sentence" placeholder="올해를 한 문장으로" value="${esc(story.StorySentence || "")}"></div>
      <div style="text-align:right"><button type="button" class="btn btn-pri" onclick="saveReflectionStory()">저장</button></div></div>`;
}

export function saveReflectionMonth(m) {
  const state = store.getState();
  return postAndRefresh(
    {
      mode: "save_reflection",
      year: state.refYear,
      entryType: "MONTHLY",
      key: String(m),
      kw1: val(`ref-m${m}-kw1`),
      kw2: val(`ref-m${m}-kw2`),
      kw3: val(`ref-m${m}-kw3`),
      eventTitle: val(`ref-m${m}-event`),
      emotion: val(`ref-m${m}-emotion`),
      category: val(`ref-m${m}-category`),
    },
    "Reflection",
    `✅ ${m}월 회고 저장`
  );
}

export function saveReflectionArea(i, areaArg) {
  const state = store.getState();
  const area = areaArg || val(`ref-a${i}-name`);
  const validation = validateReflectionAreaForm({ area });
  if (!validation.valid) {
    toast("영역 이름을 먼저 입력해주세요.", "warn");
    return null;
  }
  return postAndRefresh(
    {
      mode: "save_reflection",
      year: state.refYear,
      entryType: "AREA",
      key: area,
      kw1: val(`ref-a${i}-kw1`),
      kw2: val(`ref-a${i}-kw2`),
      kw3: val(`ref-a${i}-kw3`),
      note: val(`ref-a${i}-note`),
    },
    "Reflection",
    `✅ ${area} 키워드 저장`
  );
}

export function saveReflectionTop(n) {
  const state = store.getState();
  return postAndRefresh(
    {
      mode: "save_reflection",
      year: state.refYear,
      entryType: "TOP3",
      key: String(n),
      eventTitle: val(`ref-top${n}`),
      emotion: val(`ref-top${n}-emotion`),
    },
    "Reflection",
    `✅ TOP${n} 저장`
  );
}

export function saveReflectionStory() {
  const state = store.getState();
  return postAndRefresh(
    {
      mode: "save_reflection",
      year: state.refYear,
      entryType: "STORY",
      key: "story",
      note: val("ref-story-note"),
      storySentence: val("ref-story-sentence"),
    },
    "Reflection",
    "✅ 이야기 저장"
  );
}

export function bindReflectionGlobals(target = globalThis) {
  target.setRefYear = (y) => {
    store.getState().refYear = y;
    renderReflection();
  };
  target.saveReflectionMonth = saveReflectionMonth;
  target.saveReflectionArea = saveReflectionArea;
  target.saveReflectionTop = saveReflectionTop;
  target.saveReflectionStory = saveReflectionStory;
}
