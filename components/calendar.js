/**
 * Life Board OS — Calendar, Habit Grid, Weekly Timeline, Streak & Grass Components (STEP 04)
 * Uses timezone-safe date math (no UTC toISOString drift).
 */

import { addDaysToDateStr, esc, getDateParts, localDateStr, offsetTodayStr } from "../js/utils.js";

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
          ? "background:#D6D8BD"
          : n < 4
            ? "background:#B2B790"
            : n < 7
              ? "background:#7D855A"
              : "background:#4D5536";
    cells += `<i title="${esc(ds)} ${n}건" style="${bg}"></i>`;
  }
  return `<div class="card grass-card"><div class="card-hd"><span>${year} 연간 기록 잔디</span><span class="pill p-gray">총 ${Object.values(counts).reduce((a, b) => a + b, 0)}건</span></div><div class="grass">${cells}</div></div>`;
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

/**
 * 3. Habit Grid Component (7-day grid with 1-tap toggle)
 */
export function renderHabitGrid({
  habits = [],
  history = [],
  timeZone = "Asia/Seoul",
  busyId = "",
  onCheckBuilder = (id, status) => `habitCheckin('${esc(id)}','${status}')`,
  now = new Date(),
} = {}) {
  if (!habits.length) return "";
  const today = localDateStr(now, timeZone);
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(offsetTodayStr(-i, timeZone, now));

  const rows = habits
    .map((h) => {
      const doneDays = days.map((ds) =>
        history.some((x) => x.date === ds && x.habit === h.name && x.status === "달성")
      );
      const todayRec = history.find((x) => x.date === today && x.habit === h.name);
      const todayDone = todayRec && todayRec.status === "달성";
      const busy = busyId === h.id;
      return `<div class="habit-grid-row">
        <div style="min-width:0;">
          <div style="font-weight:800;font-size:.84rem;">${esc(h.name)} ${h.streak ? `<span class="pill p-ok">🔥 ${h.streak}일</span>` : ""}</div>
          <div style="font-size:.72rem;color:var(--muted);">${esc(h.cycle || "매일")} · 누적 ${Number(h.total || 0)}회</div>
        </div>
        <div class="habit-grid-days" aria-label="최근 7일 달성 현황">
          ${doneDays
            .map((ok, idx) => `<span class="habit-day-cell ${ok ? "done" : ""}" title="${esc(days[idx])} ${ok ? "달성" : "미기록"}"></span>`)
            .join("")}
        </div>
        <button type="button" class="btn btn-sm ${todayDone ? "btn-pri" : ""}" ${busy ? "disabled" : ""} onclick="${onCheckBuilder(h.id, "달성")}">${todayDone ? "✅ 완료" : "체크"}</button>
      </div>`;
    })
    .join("");

  return `<div class="habit-grid">${rows}</div>`;
}

/**
 * 4. Interactive Mini Calendar Component
 */
export function renderMiniCalendar({
  yearMonth = "",
  selectedDate = "",
  markedDates = {},
  timeZone = "Asia/Seoul",
  onPrevMonth = "shiftRightCalendarMonth(-1)",
  onNextMonth = "shiftRightCalendarMonth(1)",
  onSelectDateBuilder = (ds) => `selectRightCalendarDate('${ds}')`,
  now = new Date(),
} = {}) {
  const today = localDateStr(now, timeZone);
  const ym = /^\d{4}-\d{2}$/.test(yearMonth) ? yearMonth : today.slice(0, 7);
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr);
  const month = Number(mStr); // 1-12

  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 Sun..6 Sat
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();

  const cells = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const prevY = month === 1 ? year - 1 : year;
    const prevM = month === 1 ? 12 : month - 1;
    const ds = `${prevY}-${String(prevM).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    cells.push({ ds, dayNum, out: true });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ ds, dayNum: d, out: false });
  }
  while (cells.length % 7 !== 0) {
    const nextDay = cells.length - firstWeekday - daysInMonth + 1;
    const nextY = month === 12 ? year + 1 : year;
    const nextM = month === 12 ? 1 : month + 1;
    const ds = `${nextY}-${String(nextM).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
    cells.push({ ds, dayNum: nextDay, out: true });
  }

  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

  return `<div class="mini-cal" role="region" aria-label="${year}년 ${month}월 캘린더">
    <div class="mini-cal-hd">
      <button type="button" class="btn btn-sm btn-icon" aria-label="이전 달" onclick="${onPrevMonth}">‹</button>
      <span class="mini-cal-title">${year}년 ${month}월</span>
      <button type="button" class="btn btn-sm btn-icon" aria-label="다음 달" onclick="${onNextMonth}">›</button>
    </div>
    <div class="mini-cal-weekdays">${weekdays.map((w) => `<span>${w}</span>`).join("")}</div>
    <div class="mini-cal-grid">
      ${cells
        .map((c) => {
          const isToday = c.ds === today;
          const isSelected = c.ds === selectedDate;
          const count = Number(markedDates[c.ds] || 0);
          const cls = [
            "mini-cal-day",
            c.out ? "is-out" : "",
            isToday ? "is-today" : "",
            isSelected ? "is-selected" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<button type="button" class="${cls}" aria-label="${esc(c.ds)} (${count}건)" aria-pressed="${isSelected ? "true" : "false"}" onclick="${onSelectDateBuilder(c.ds)}">
            <span>${c.dayNum}</span>
            ${count > 0 ? '<span class="mini-cal-dot" aria-hidden="true"></span>' : ""}
          </button>`;
        })
        .join("")}
    </div>
  </div>`;
}

/**
 * 5. Weekly Timeline Component (7-day grouped timeline)
 */
export function renderWeeklyTimeline({
  items = [],
  timeZone = "Asia/Seoul",
  now = new Date(),
  daysCount = 7,
  startOffset = -6,
} = {}) {
  const today = localDateStr(now, timeZone);
  const wdNames = ["일", "월", "화", "수", "목", "금", "토"];
  const cols = [];

  for (let i = 0; i < daysCount; i++) {
    const ds = offsetTodayStr(startOffset + i, timeZone, now);
    const [y, m, d] = ds.split("-").map(Number);
    const wd = wdNames[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    const dayItems = items.filter((it) => String(it.date || "").slice(0, 10) === ds);
    cols.push(`<div class="weekly-tl-day ${ds === today ? "is-today" : ""}">
      <div class="weekly-tl-head"><span>${m}/${d} (${wd})</span><span>${dayItems.length}</span></div>
      ${
        dayItems.length
          ? dayItems
              .slice(0, 3)
              .map(
                (it) =>
                  `<div class="weekly-tl-item" data-sensitive="true" title="${esc(it.title || "")}">${esc(it.time ? `${it.time} ` : "")}${esc(it.title || "")}</div>`
              )
              .join("")
          : '<div style="font-size:.68rem;color:var(--muted);opacity:.7;">기록 없음</div>'
      }
    </div>`);
  }

  return `<div class="weekly-tl" role="region" aria-label="주간 타임라인">${cols.join("")}</div>`;
}
