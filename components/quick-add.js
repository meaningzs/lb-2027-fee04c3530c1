/**
 * Life Board OS — Universal Quick Add Sheet Component (STEP 04)
 * Uses Bottom Sheet for rapid activity/emotion/thought capture with Recent Inputs
 * and saves through the existing STEP 02/03 capture pipeline (sendCapture).
 */

import { MOODS } from "../js/config.js";
import { store } from "../js/state.js";
import { sendCapture } from "../js/sync.js";
import { esc, localDateStr, nowTimeStr } from "../js/utils.js";
import { validateCaptureForm } from "../js/validation.js";
import { closeBottomSheet, openBottomSheet } from "./overlay.js";
import { toast } from "./toast.js";

let qaState = {
  theme: "",
  mood: "😌 잔잔·평온",
  sat: 4,
  durationMin: 0,
  date: "",
  time: "",
};

export function openQuickAddSheet(prefill = {}) {
  const state = store.getState();
  const themes = store.getThemeNames();
  const today = localDateStr(new Date(), state.prefs.timezone);
  qaState = {
    theme: prefill.theme ?? state.selectedTheme ?? "",
    mood: prefill.mood || state.quickDefault.mood || MOODS[1],
    sat: Number(prefill.sat || state.selectedSat || 4),
    durationMin: Number(prefill.durationMin || 0),
    date: prefill.date || today,
    time: prefill.time || nowTimeStr(new Date(), state.prefs.timezone),
  };

  const recent = state.recentInputs || [];
  const recentHtml = recent.length
    ? `<div class="f-row">
        <label>🕒 최근 입력값 (눌러서 채우기)</label>
        <div class="filter-chips" style="margin-bottom:0;">
          ${recent
            .slice(0, 5)
            .map(
              (r, idx) =>
                `<button type="button" class="filter-chip" onclick="applyQuickAddRecent(${idx})"><span class="recent-chip-text">${esc(r.text.slice(0, 26))}</span></button>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  openBottomSheet({
    title: "＋ 빠른 기록 (Quick Add)",
    bodyHtml: `
      ${recentHtml}
      <div class="f-row">
        <label for="qa-text">무엇을 했거나 어떤 생각이 들었나요?</label>
        <textarea id="qa-text" rows="3" placeholder="예: 논문 30분 정리 완료 / 저녁 산책 후 개운함">${esc(prefill.text || "")}</textarea>
      </div>
      <div class="f-row">
        <label>테마</label>
        <div class="filter-chips" id="qa-theme-chips" role="group" aria-label="테마 선택">
          <button type="button" class="filter-chip ${qaState.theme === "" ? "active" : ""}" onclick="setQuickAddTheme('')">🤖 자동</button>
          ${themes
            .map(
              (t) =>
                `<button type="button" class="filter-chip ${qaState.theme === t ? "active" : ""}" onclick="setQuickAddTheme('${esc(t)}')">${esc(t)}</button>`
            )
            .join("")}
        </div>
      </div>
      <div class="form-grid" style="margin-bottom:10px;">
        <div class="f-row" style="margin-bottom:0;">
          <label for="qa-mood">기분</label>
          <select id="qa-mood">
            ${MOODS.map((m) => `<option value="${esc(m)}" ${qaState.mood === m ? "selected" : ""}>${esc(m)}</option>`).join("")}
          </select>
        </div>
        <div class="f-row" style="margin-bottom:0;">
          <label for="qa-sat">만족도</label>
          <select id="qa-sat">
            ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${qaState.sat === n ? "selected" : ""}>★${n}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-grid" style="margin-bottom:12px;">
        <div class="f-row" style="margin-bottom:0;">
          <label for="qa-date">날짜</label>
          <input id="qa-date" type="date" value="${esc(qaState.date)}" />
        </div>
        <div class="f-row" style="margin-bottom:0;">
          <label for="qa-time">시각</label>
          <input id="qa-time" type="time" value="${esc(qaState.time)}" />
        </div>
        <div class="f-row" style="margin-bottom:0;">
          <label for="qa-dur">소요시간 (분)</label>
          <input id="qa-dur" type="number" min="0" max="1440" inputmode="numeric" placeholder="선택" value="${qaState.durationMin || ""}" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn" onclick="closeBottomSheet()">취소</button>
        <button type="button" class="btn btn-pri" id="qa-submit-btn" onclick="submitQuickAddSheet()">✨ 기록 저장</button>
      </div>`,
    onOpen: (bodyEl) => {
      const ta = bodyEl.querySelector("#qa-text");
      if (ta) ta.focus();
    },
  });
}

export function setQuickAddTheme(theme) {
  qaState.theme = theme;
  if (typeof document === "undefined") return;
  document.querySelectorAll("#qa-theme-chips .filter-chip").forEach((btn) => {
    const label = btn.textContent.trim();
    const isMatch = (theme === "" && label.includes("자동")) || label === theme;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
  });
}

export function applyQuickAddRecent(index) {
  const rec = (store.getState().recentInputs || [])[index];
  if (!rec || typeof document === "undefined") return;
  const ta = document.getElementById("qa-text");
  if (ta) {
    ta.value = rec.text;
    ta.focus();
  }
  if (rec.theme) setQuickAddTheme(rec.theme);
}

export async function submitQuickAddSheet() {
  if (typeof document === "undefined") return false;
  const text = (document.getElementById("qa-text")?.value || "").trim();
  const mood = document.getElementById("qa-mood")?.value || qaState.mood;
  const sat = Number(document.getElementById("qa-sat")?.value || 4);
  const date = document.getElementById("qa-date")?.value || localDateStr();
  const time = document.getElementById("qa-time")?.value || nowTimeStr();
  const durationMin = Math.round(Number(document.getElementById("qa-dur")?.value || 0));

  const validation = validateCaptureForm({ text, durationMin, date, time, satisfaction: sat });
  if (!validation.valid) {
    toast(validation.firstMessage, "warn");
    return false;
  }

  store.addRecentInput(text, qaState.theme);
  const finalText = durationMin > 0 && !/\d+\s*분/.test(text) ? `${text} ${durationMin}분` : text;
  closeBottomSheet();
  await sendCapture(finalText, "QuickSheet", {
    theme: qaState.theme,
    moodAfter: mood,
    satisfaction: sat,
    thought: text,
    date,
    time,
    ...(durationMin > 0 ? { durationMin } : {}),
  });
  return true;
}
