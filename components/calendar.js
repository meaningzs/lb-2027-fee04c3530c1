/**
 * Life Board OS — Calendar, Streak Chain & Contribution Grass Components
 * Fixes STEP 01 UTC toISOString() date shift bugs by using timezone-safe date math.
 */

import { addDaysToDateStr, esc, getDateParts, offsetTodayStr } from "../js/utils.js";

export function last7Counts(filterFn, timeZone, now = new Date()) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const ds = offsetTodayStr(-i, timeZone, now);
    out.push(filterFn(ds));
  }
  return out;
}

export function grassHtml(state, now = new Date()) {
  const cache = state.cache || {};
  const tz = (state.prefs && state.prefs.timezone) || "Asia/Seoul";
  const counts = {};
  [...(cache.Activities || []), ...(cache.Emotions || [])].forEach((r) => {
    const d = String((r && r.Date) || "").slice(0, 10);
    if (d) counts[d] = (counts[d] || 0) + 1;
  });

  const year = Number(getDateParts(now, tz).year);
  const startDateStr = `${year}-01-01`;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const totalDays = isLeap ? 366 : 365;

  let cells = "";
  for (let i = 0; i < totalDays; i++) {
    const ds = addDaysToDateStr(startDateStr, i);
    const n = counts[ds] || 0;
    const bg =
      n === 0
        ? ""
        : n < 2
          ? "background:#cfe0c8"
          : n < 4
            ? "background:#93b586"
            : n < 7
              ? "background:#5f8560"
              : "background:#33543a";
    cells += `<i title="${esc(ds)} ${n}건" style="${bg}"></i>`;
  }
  return `<div class="card grass-card"><div class="card-hd"><span>${year} 연간 기록 잔디</span></div><div class="grass">${cells}</div></div>`;
}

export function streakChainHtml(vals, streak, sparkHtml) {
  let chain = '<div class="streak-chain">';
  vals.forEach((v, i) => {
    if (i) chain += `<b class="${v && vals[i - 1] ? "on" : ""}"></b>`;
    chain += `<i class="${v ? "on" : ""}"></i>`;
  });
  chain += `</div>${sparkHtml || ""}${streak ? ` <span class="pill p-ok">연속 ${streak}일</span>` : ""}`;
  return chain;
}
