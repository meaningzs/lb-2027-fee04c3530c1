/**
 * Life Board OS — Today Module (STEP 04)
 * Preserves all v3.7–v3.9 Today features (Hero Focus, 2D Quadrant, Capture, Habits,
 * Pending Queue, 1-Touch Quick Add, Daily Gratitude, Recent Log, Annual Grass)
 * and integrates STEP 04 KPI Cards, Recent Inputs, Card Reorder/Hide with Undo Banner,
 * and Privacy Mode attributes.
 */

import {
  EXTERNAL_LINKS,
  MOODS,
  MOOD_THEMES,
  QUAD_THEMES,
  QUAD_WORDS,
  TODAY_CARD_META,
  TODAY_DEFAULT_CARD_ORDER,
} from "../../js/config.js";
import { store } from "../../js/state.js";
import { computeSyncStatus } from "../../js/sync-state.js";
import {
  esc,
  formatDate,
  getDateParts,
  localDateStr,
  nowTimeStr,
  offsetTodayStr,
  pctOf,
} from "../../js/utils.js";
import { validateCaptureForm } from "../../js/validation.js";
import { habitCheckin, postAndRefresh, sendCapture } from "../../js/sync.js";
import {
  renderEmptyState,
  renderErrorState,
  renderKpiCard,
  renderLoadingState,
} from "../../components/cards.js";
import { grassHtml, last7Counts, renderHabitGrid, streakChainHtml } from "../../components/calendar.js";
import { ringsHtml, sparkSvg } from "../../components/charts.js";
import { closeBottomSheet, openBottomSheet, showUndoBanner } from "../../components/overlay.js";
import { confetti, toast } from "../../components/toast.js";

export function quadKey(pt) {
  return (pt.a >= 0 ? "T" : "B") + (pt.v >= 0 ? "R" : "L");
}

export function nearestQuadWords(v, a) {
  const sorted = QUAD_WORDS.map((w) => ({ word: w[0], d: Math.hypot(w[1] - v, w[2] - a) })).sort((x, y) => x.d - y.d);
  const picked = sorted.slice(0, 2);
  if (sorted[2] && sorted[2].d <= sorted[1].d * 1.15 + 0.03) picked.push(sorted[2]);
  return picked.map((x) => x.word);
}

export function moodAfterString(state = store.getState()) {
  const base = (state.selectedMoods || []).join(", ");
  if (!state.quadState || !state.quadState.point) return base;
  const f = (n) => (n >= 0 ? "+" : "") + Number(n).toFixed(2);
  return `${base} (쾌감 ${f(state.quadState.point.v)} · 각성 ${f(state.quadState.point.a)})`;
}

export function applyMoodTheme(state = store.getState()) {
  if (typeof document === "undefined") return;
  const r = document.documentElement.style;
  if (!state.prefs || state.prefs.moodDynamicTheme !== true) {
    ["--pri", "--accent", "--acc", "--hero1", "--hero2", "--hero3"].forEach((prop) => r.removeProperty(prop));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", "#75533E");
    return;
  }
  const t =
    (state.quadState && state.quadState.point && QUAD_THEMES[quadKey(state.quadState.point)]) ||
    MOOD_THEMES[state.selectedMoods[0]] ||
    MOOD_THEMES["😌 잔잔·평온"];
  r.setProperty("--pri", t.pri);
  r.setProperty("--accent", t.pri);
  r.setProperty("--acc", t.acc);
  r.setProperty("--hero1", t.hero[0]);
  r.setProperty("--hero2", t.hero[1]);
  r.setProperty("--hero3", t.hero[2]);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t.hero[1]);
}

export function captureDateStr(offset = store.getState().captureDayOffset) {
  return offsetTodayStr(offset, store.getState().prefs.timezone);
}

export function captureTimeStr() {
  const ct = store.getState().captureTime;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(ct) ? ct : nowTimeStr();
}

export function captureDateTimeMeta() {
  return { date: captureDateStr(), time: captureTimeStr() };
}

export function captureIsFuture() {
  return `${captureDateStr()} ${captureTimeStr()}` > `${localDateStr()} ${nowTimeStr()}`;
}

export function captureWhenLabel() {
  const state = store.getState();
  const ds = captureDateStr(state.captureDayOffset);
  const [, mo, da] = ds.split("-");
  const day =
    state.captureDayOffset === 0
      ? "오늘"
      : state.captureDayOffset === -1
        ? "어제"
        : state.captureDayOffset === 1
          ? "내일"
          : state.captureDayOffset > 0
            ? `+${state.captureDayOffset}일`
            : `${state.captureDayOffset}일`;
  return `${day} ${Number(mo)}/${Number(da)} ${captureTimeStr()}`;
}

export function effectiveDurationMin(state = store.getState()) {
  const custom = Math.round(Number(state.customDurationMin) || 0);
  if (custom > 0) return Math.min(1440, Math.max(1, custom));
  return state.selectedDurationMin > 0 ? state.selectedDurationMin : 0;
}

export function validTheme(t) {
  return store.getThemeNames().includes(t) ? t : "";
}

export function setQuadPoint(v, a) {
  const state = store.getState();
  const words = nearestQuadWords(v, a);
  state.selectedMoods = state.selectedMoods.filter((m) => !state.quadState.autoWords.includes(m) && !words.includes(m));
  state.selectedMoods = [...words, ...state.selectedMoods];
  state.quadState = { point: { v, a }, autoWords: words };
  store.saveMoodState();
  applyMoodTheme(state);
  renderToday();
}

export function pickQuadPoint(ev) {
  const rect = ev.currentTarget.getBoundingClientRect();
  const v = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
  const a = Math.max(-1, Math.min(1, 1 - ((ev.clientY - rect.top) / rect.height) * 2));
  setQuadPoint(v, a);
}

export function toggleQuadWord(word) {
  const state = store.getState();
  if (state.selectedMoods.includes(word)) {
    if (state.selectedMoods.length > 1) state.selectedMoods = state.selectedMoods.filter((m) => m !== word);
    state.quadState.autoWords = state.quadState.autoWords.filter((m) => m !== word);
    store.saveMoodState();
    applyMoodTheme(state);
    renderToday();
  } else {
    const w = QUAD_WORDS.find((x) => x[0] === word);
    if (w) setQuadPoint(w[1], w[2]);
  }
}

export function clearQuad() {
  const state = store.getState();
  state.selectedMoods = state.selectedMoods.filter((m) => !state.quadState.autoWords.includes(m));
  if (!state.selectedMoods.length) state.selectedMoods = ["😌 잔잔·평온"];
  state.quadState = { point: null, autoWords: [] };
  store.saveMoodState();
  applyMoodTheme(state);
  renderToday();
}

export function toggleMood(m) {
  const state = store.getState();
  if (state.selectedMoods.includes(m)) {
    if (state.selectedMoods.length > 1) state.selectedMoods = state.selectedMoods.filter((x) => x !== m);
  } else {
    state.selectedMoods = [m, ...state.selectedMoods];
  }
  store.saveMoodState();
  applyMoodTheme(state);
  renderToday();
}

export function setQuickMood(m) {
  const state = store.getState();
  state.quickDefault.mood = m;
  store.saveQuickDefault();
  renderToday();
}

export function setQuickSat(n) {
  const state = store.getState();
  state.quickDefault.sat = n;
  store.saveQuickDefault();
  renderToday();
}

export function setCaptureDayOffset(n) {
  store.getState().captureDayOffset = Math.max(-3, Math.min(3, Number(n) || 0));
  renderToday();
}

export function onCaptureTime(v) {
  store.getState().captureTime = v || "";
  renderToday();
}

export function resetCaptureWhen() {
  const state = store.getState();
  state.captureDayOffset = 0;
  state.captureTime = "";
  renderToday();
}

export function setDurationChip(n) {
  const state = store.getState();
  state.selectedDurationMin = Number(n) || 0;
  state.customDurationMin = "";
  renderToday();
}

export function onCustomDuration(v) {
  store.getState().customDurationMin = v;
  if (typeof document !== "undefined") {
    document.querySelectorAll(".dur-chip").forEach((c) => c.classList.remove("on"));
  }
}

export function sendCaptureWithDuration(rawText, source, metaBase) {
  const state = store.getState();
  const original = String(rawText || "").trim();
  const validation = validateCaptureForm({
    text: original,
    durationMin: state.customDurationMin || state.selectedDurationMin,
    date: metaBase && metaBase.date,
    time: metaBase && metaBase.time,
    satisfaction: metaBase && metaBase.satisfaction,
  });
  if (!validation.valid) {
    toast(validation.firstMessage, "warn");
    return null;
  }

  store.addRecentInput(original, (metaBase && metaBase.theme) || "");
  const dur = effectiveDurationMin(state);
  const meta = { ...metaBase, thought: original };
  let text = original;
  if (dur > 0 && !/\d+\s*분/.test(original)) {
    meta.durationMin = dur;
    text = `${original} ${dur}분`;
  }
  state.selectedDurationMin = 0;
  state.customDurationMin = "";
  return sendCapture(text, source, meta);
}

export function submitCapture() {
  const state = store.getState();
  const inp = typeof document !== "undefined" ? document.getElementById("cap-input") : null;
  const original = inp ? inp.value : state.captureText;
  return sendCaptureWithDuration(original, "PWA", {
    theme: state.selectedTheme,
    goalId: state.selectedGoalId,
    moodAfter: moodAfterString(state),
    satisfaction: state.selectedSat,
    ...captureDateTimeMeta(),
  });
}

export function todayDailyLog(state = store.getState()) {
  const today = localDateStr();
  const rows = (state.cache.VisionPhotos || []).filter(
    (r) => String(r.ItemType) === "DAILY_LOG" && String(r.SlotOrDate).slice(0, 10) === today
  );
  return rows.find((r) => String(r.Year) === state.visionYear) || rows[0] || null;
}

export async function saveGratitude() {
  const state = store.getState();
  const today = localDateStr();
  const existing = todayDailyLog(state);
  const oneLine = [state.gratitude.l1.trim(), state.gratitude.l2.trim()].filter(Boolean).join("\n");
  if (!oneLine) {
    toast("감사일기를 한 줄이라도 적어주세요.", "warn");
    return;
  }
  const r = await postAndRefresh(
    {
      mode: "save_daily_log",
      year: state.visionYear,
      date: today,
      oneLine,
      habitDone: existing ? String(existing.URLOrHabitDone) === "TRUE" : false,
      habitTitle: existing ? String(existing.Reason || "") : "",
    },
    "VisionPhotos",
    "🙏 오늘 감사일기 저장"
  );
  if (r) {
    state.gratitude.dirty = false;
    renderToday();
  }
}

/* === Today Dashboard Card Reorder & Hide Customizer (STEP 04) === */
export function openTodayCustomizer() {
  const state = store.getState();
  const order = state.prefs.todayCardOrder || TODAY_DEFAULT_CARD_ORDER;
  const hidden = new Set(state.prefs.hiddenTodayCards || []);

  const rowsHtml = order
    .map((cardId, idx) => {
      const meta = TODAY_CARD_META[cardId] || { label: cardId, description: "" };
      const isHidden = hidden.has(cardId);
      return `<div class="item-row">
        <div style="min-width:0;flex:1;">
          <div><strong>${esc(meta.label)}</strong> ${isHidden ? '<span class="pill p-gray">숨김</span>' : '<span class="pill p-ok">표시</span>'}</div>
          <div style="font-size:.73rem;color:var(--muted);">${esc(meta.description)}</div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" aria-label="${esc(meta.label)} 위로 이동" ${idx === 0 ? "disabled" : ""} onclick="moveTodayCardAction('${esc(cardId)}',-1)">↑</button>
          <button type="button" class="btn btn-sm" aria-label="${esc(meta.label)} 아래로 이동" ${idx === order.length - 1 ? "disabled" : ""} onclick="moveTodayCardAction('${esc(cardId)}',1)">↓</button>
          <button type="button" class="btn btn-sm ${isHidden ? "btn-pri" : ""}" onclick="toggleHideTodayCard('${esc(cardId)}',${isHidden ? "false" : "true"})">${isHidden ? "표시" : "숨기기"}</button>
        </div>
      </div>`;
    })
    .join("");

  openBottomSheet({
    title: "🧩 Today 카드 순서 · 숨기기",
    bodyHtml: `
      <div style="font-size:.8rem;color:var(--muted);margin-bottom:10px;">자주 쓰는 카드를 위쪽으로 올리거나 필요 없는 카드를 숨길 수 있어요.</div>
      ${rowsHtml}
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" onclick="resetTodayCardLayout()">↺ 기본 배치 복원</button>
        <button type="button" class="btn btn-pri btn-sm" onclick="closeBottomSheet()">완료</button>
      </div>`,
  });
}

export function moveTodayCardAction(cardId, delta) {
  store.moveTodayCard(cardId, delta);
  renderToday();
  openTodayCustomizer();
}

export function toggleHideTodayCard(cardId, hide) {
  store.setTodayCardHidden(cardId, hide);
  renderToday();
  openTodayCustomizer();
  const meta = TODAY_CARD_META[cardId];
  if (hide) {
    showUndoBanner({
      message: `'${meta ? meta.label : cardId}' 카드를 숨겼습니다.`,
      actionLabel: "되돌리기",
      onUndo: () => {
        store.setTodayCardHidden(cardId, false);
        renderToday();
        toast("✅ 카드를 다시 표시했습니다.", "ok");
      },
    });
  }
}

export function resetTodayCardLayout() {
  store.resetTodayLayout();
  renderToday();
  closeBottomSheet();
  toast("✅ Today 카드 배치를 기본값으로 복원했습니다.", "ok");
}

function kpiSummaryHtml(state, todayActs) {
  const today = localDateStr();
  const goals = state.cache.Goals || [];
  const mandaAvg = goals.length ? Math.round(goals.reduce((s, g) => s + pctOf(g), 0) / goals.length) : 0;
  const activeHabits = (state.habitState.habits || []).filter((h) => !h.status || h.status === "진행 중");
  const doneHabits = activeHabits.filter((h) =>
    (state.habitState.history || []).some((x) => x.date === today && x.habit === h.name && x.status === "달성")
  ).length;
  const syncSnap = computeSyncStatus(state);

  return `<div class="kpi-grid">
    ${renderKpiCard({
      label: "오늘 기록",
      value: `${todayActs.length}건`,
      sub: `누적 활동 ${(state.cache.Activities || []).length}건`,
      accent: "var(--me)",
      onClick: "switchTab('me')",
    })}
    ${renderKpiCard({
      label: "오늘 습관",
      value: activeHabits.length ? `${doneHabits}/${activeHabits.length}` : "연동 대기",
      sub: activeHabits.length ? `달성률 ${Math.round((doneHabits / activeHabits.length) * 100)}%` : "건강 습관 트래커",
      accent: "var(--domain-health)",
    })}
    ${renderKpiCard({
      label: "만다라트 평균",
      value: `${mandaAvg}%`,
      sub: `목표 ${goals.length}개 진행 중`,
      accent: "var(--manda)",
      onClick: "switchTab('mandalart')",
    })}
    ${renderKpiCard({
      label: "동기화 상태",
      value: esc(syncSnap.label),
      sub: `저장 대기 ${syncSnap.pendingCount} · 충돌 ${syncSnap.conflictCount}`,
      accent: "var(--manage)",
      onClick: "openSyncStatusModal()",
    })}
  </div>`;
}

function heroFocusHtml(state) {
  const tz = state.prefs.timezone;
  const now = new Date();
  const parts = getDateParts(now, tz);
  const curYear = Number(parts.year);
  const y0 = Date.UTC(curYear, 0, 1);
  const y1 = Date.UTC(curYear + 1, 0, 1);
  const todayUtc = Date.UTC(curYear, Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  const yp = Math.max(0, Math.min(100, ((todayUtc - y0) / (y1 - y0)) * 100)).toFixed(1);
  const top = (state.cache.Goals || []).filter((g) => pctOf(g) < 100).slice(0, 3);

  return `<div class="hero-focus">
    <div style="font-size:.73rem;font-weight:800;color:var(--muted)">HERO FOCUS · ${curYear}년 ${yp}% 지남 (${esc(tz)})</div>
    <div class="track" style="margin:8px 0 12px"><div class="fill" style="width:${yp}%;background:linear-gradient(90deg,var(--me),var(--manda),var(--manage))"></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;align-items:center">
      <div>${
        top.length
          ? top
              .map(
                (g, i) =>
                  `<div style="font-weight:800;margin:6px 0" data-sensitive="true">${i + 1}. ${esc(g.InitialGoal_2027 || "")} <span class="pill p-pri">${esc(g.Theme || "")}</span></div>`
              )
              .join("")
          : "<b>오늘의 핵심을 정해보세요</b>"
      }</div>
      ${ringsHtml(state)}
    </div>
  </div>`;
}

function habitCardHtml(state) {
  const today = localDateStr();
  const habitState = state.habitState;
  const todayMap = {};
  (habitState.history || [])
    .filter((h) => h.date === today)
    .forEach((h) => {
      todayMap[h.habit] = h.status;
    });
  const active = (habitState.habits || []).filter((h) => !h.status || h.status === "진행 중");
  const doneCount = active.filter((h) => todayMap[h.name] === "달성").length;

  let inner;
  if (habitState.loading && !habitState.loaded) {
    inner = renderLoadingState("건강 습관 목록을 불러오는 중…", 1);
  } else if (!habitState.loaded && habitState.error) {
    inner = renderErrorState({
      title: "습관 목록을 불러오지 못했어요",
      message: `${habitState.error} (백엔드 v3.4 적용 후 동기화하면 표시돼요)`,
      retryOnClick: "syncAllSheets()",
    });
  } else if (!habitState.loaded) {
    inner = renderEmptyState({
      icon: "🌱",
      title: "동기화하면 건강 습관 목록이 표시돼요.",
      description: "건강 되찾기 습관 트래커 시트와 연동됩니다.",
    });
  } else if (!active.length) {
    inner = renderEmptyState({ icon: "🌱", title: "진행 중인 습관이 없어요." });
  } else {
    const gridHtml = renderHabitGrid({
      habits: active,
      history: habitState.history || [],
      timeZone: state.prefs.timezone,
      busyId: habitState.busyId,
    });
    const detailRows = active
      .map((h) => {
        const st = todayMap[h.name] || "";
        const busy = habitState.busyId === h.id;
        const vals = last7Counts(
          (ds) =>
            (habitState.history || []).filter(
              (x) => x.date === ds && x.habit === h.name && x.status === "달성"
            ).length,
          state.prefs.timezone
        );
        const streakHtml = streakChainHtml(vals, h.streak, sparkSvg(vals, "var(--me)"));
        return `<div class="item-row ${vals[6] ? "done-anim" : ""}" style="align-items:center;">
          <div style="flex:1;min-width:0;">
            <div><strong>${esc(h.name)}</strong> ${h.streak ? `<span class="pill p-ok">🔥 연속 ${h.streak}</span>` : ""} ${st ? `<span class="pill ${st === "달성" ? "p-ok" : "p-gray"}">오늘 ${esc(st)}</span>` : ""}</div>
            <div style="font-size:.73rem;color:var(--muted);margin-top:2px;">${esc(h.cycle)}${h.target ? " · 목표 " + h.target + "회" : ""}${h.anchor ? " · " + esc(h.anchor) : ""} · 누적 ${h.total}회</div>
            ${streakHtml}
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm ${st === "달성" ? "btn-pri" : ""}" ${busy ? "disabled" : ""} onclick="habitCheckin('${esc(h.id)}','달성')">✅ 달성</button>
            <button type="button" class="btn btn-sm" ${busy ? "disabled" : ""} onclick="habitCheckin('${esc(h.id)}','건너뜀')">건너뜀</button>
          </div>
        </div>`;
      })
      .join("");
    inner = `${gridHtml}<details style="margin-top:10px;"><summary style="cursor:pointer;font-size:.78rem;font-weight:700;color:var(--muted);">상세 스트릭 · 건너뜀 기록 보기</summary><div style="margin-top:8px;">${detailRows}</div></details>`;
  }

  return `<div class="card">
    <div class="card-hd">
      <span>🌱 오늘 건강 습관 체크</span>
      <span class="card-hd-actions">
        <a class="btn btn-sm" href="${EXTERNAL_LINKS.habitSheet}" target="_blank" rel="noopener" style="text-decoration:none;">📊 습관 시트 열기</a>
        <span style="font-size:.75rem;color:var(--muted);">${habitState.loaded ? `오늘 달성 ${doneCount}/${active.length}` : "건강 되찾기 습관 트래커 연동"}</span>
      </span>
    </div>
    ${inner}
  </div>`;
}

export function renderToday() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-today");
  if (!el) return;

  const state = store.getState();
  const today = localDateStr();
  const todayDisplay = formatDate(today);
  const todayActs = (state.cache.Activities || []).filter((a) => String(a.Date || "").slice(0, 10) === today);
  const themeNames = store.getThemeNames();
  const samples = [
    { l: "📖 논문 30분", t: "논문 30분 읽고 핵심 정리함", th: "직업" },
    { l: "🚶 산책 30분", t: "저녁 30분 산책 완료", th: "건강" },
    { l: "🧴 향수 시향", t: "새로운 향수 시향하고 후기 기록함", th: "수집" },
    { l: "💻 블로그 검수", t: "창체 블로그 원고 검수 완료", th: "직업" },
    { l: "📅 가족 식사", t: "가족과 함께 저녁 식사함", th: "관계" },
  ];

  const dailyLog = todayDailyLog(state);
  if (state.gratitude.date !== today || !state.gratitude.dirty) {
    const lines = String(dailyLog ? dailyLog.TitleOrDesc || "" : "").split("\n");
    state.gratitude = { date: today, l1: lines[0] || "", l2: lines.slice(1).join("\n"), dirty: false };
  }

  const recentChips = (state.recentInputs || []).length
    ? `<div style="margin-top:8px;font-size:.7rem;opacity:.88;">최근 입력값:</div>
       <div class="chip-row" style="margin-top:4px;">
         ${state.recentInputs
           .slice(0, 4)
           .map(
             (r) =>
               `<span class="sample-chip" onclick="applySampleCapture('${esc(r.text)}','${esc(r.theme || "")}')"><span class="recent-chip-text">🕒 ${esc(r.text.slice(0, 22))}</span></span>`
           )
           .join("")}
       </div>`
    : "";

  const captureHeroHtml = `
    <div class="hero">
      <div>
        <div style="font-size:.76rem;opacity:.9;font-weight:700;">MY LIFE · ${esc(todayDisplay)} · 활동 ↔ 감정 동시 기록</div>
        <h2 style="margin:5px 0 4px;font-size:1.22rem;font-weight:900;">지금 기분과 만족도를 함께 남기세요</h2>
        <div style="font-size:.74rem;opacity:.85;">사분면 한 점을 찍으면 가까운 감정이 골라져요. 단어를 직접 눌러도 돼요.</div>
        <div class="quad-wrap">
          <div class="quad-side"><span>↑ 높은 각성</span><span>불쾌 ←→ 쾌감</span></div>
          <div class="quad" onclick="pickQuadPoint(event)" role="button" aria-label="각성-쾌감 사분면에서 기분 선택">
            <div class="quad-bg"><div></div><div></div><div></div><div></div></div>
            <div class="quad-axis-x"></div><div class="quad-axis-y"></div>
            ${QUAD_WORDS.map(
              (w) =>
                `<button type="button" class="quad-word ${state.selectedMoods.includes(w[0]) ? "on" : ""}" style="left:${(((w[1] + 1) / 2) * 100).toFixed(1)}%;top:${(((1 - w[2]) / 2) * 100).toFixed(1)}%" onclick="event.stopPropagation();toggleQuadWord('${esc(w[0])}')">${esc(w[0])}</button>`
            ).join("")}
            ${
              state.quadState.point
                ? `<div class="quad-marker" style="left:${(((state.quadState.point.v + 1) / 2) * 100).toFixed(1)}%;top:${(((1 - state.quadState.point.a) / 2) * 100).toFixed(1)}%"></div>`
                : ""
            }
          </div>
          <div class="quad-labels"><span>← 불쾌</span><span>↓ 낮은 각성</span><span>쾌감 →</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap;font-size:.76rem;">
          <strong>선택:</strong><span data-sensitive="true">${esc(moodAfterString(state))}</span>
          ${state.quadState.point ? `<button type="button" class="t-chip" style="padding:3px 8px;" onclick="clearQuad()">점 지우기</button>` : ""}
        </div>
        <div style="font-size:.71rem;opacity:.85;margin-top:10px;">빠른 선택 (여러 개 가능)</div>
        <div class="chip-row">
          ${MOODS.map((m) => `<button type="button" class="t-chip ${state.selectedMoods.includes(m) ? "on" : ""}" onclick="toggleMood('${esc(m)}')">${esc(m)}</button>`).join("")}
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:10px;flex-wrap:wrap;">
          <span style="font-size:.76rem;opacity:.92;font-weight:700;">만족도:</span>
          ${[1, 2, 3, 4, 5]
            .map(
              (n) =>
                `<button type="button" class="t-chip ${state.selectedSat === n ? "on" : ""}" style="padding:4px 8px;" onclick="setSelectedSat(${n})">★${n}</button>`
            )
            .join("")}
          <button type="button" class="t-chip" style="background:rgba(196,193,164,.35);border-color:#FFF6DC;margin-left:auto;" onclick="quickMoodCheckin()">+ 기분만 체크인</button>
        </div>
      </div>

      <div class="cap-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;flex-wrap:wrap;">
          <strong style="font-size:.87rem;">📥 1. 테마 선택 → 2. 활동·생각 입력</strong>
          <span style="font-size:.71rem;opacity:.88;">세부 칸 자동매칭 또는 테마 근거 누적</span>
        </div>
        <div class="chip-row" style="margin-bottom:8px;">
          <button type="button" class="t-chip ${state.selectedTheme === "" ? "on" : ""}" onclick="setCaptureTheme('')">🤖 자동</button>
          ${themeNames
            .map(
              (t) =>
                `<button type="button" class="t-chip ${state.selectedTheme === t ? "on" : ""}" onclick="setCaptureTheme('${esc(t)}')">${esc(t)}</button>`
            )
            .join("")}
        </div>
        <textarea id="cap-input" rows="2" placeholder="무엇을 했고 어떤 생각이 들었나요? (테마만 고르면 세부 목표는 자동 탐색·보관됩니다)" oninput="onCaptureTextInput(this.value)">${esc(state.captureText)}</textarea>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <span style="font-size:.76rem;opacity:.92;font-weight:700;">🗓 기록 날짜·시간</span>
          ${[-3, -2, -1, 0, 1, 2, 3]
            .map((n) => {
              const ds = offsetTodayStr(n, state.prefs.timezone);
              const [, mo, da] = ds.split("-");
              const lbl = n === 0 ? "오늘" : n === -1 ? "어제" : n === 1 ? "내일" : n > 0 ? `+${n}` : `${n}`;
              return `<button type="button" class="t-chip ${state.captureDayOffset === n ? "on" : ""}" style="padding:4px 8px;" onclick="setCaptureDayOffset(${n})">${lbl} ${Number(mo)}/${Number(da)}</button>`;
            })
            .join("")}
          <input id="cap-time" type="time" value="${esc(captureTimeStr())}" onchange="onCaptureTime(this.value)" style="padding:4px 8px;font-size:.76rem;">
          ${state.captureDayOffset !== 0 || state.captureTime ? `<button type="button" class="t-chip" style="padding:4px 8px;" onclick="resetCaptureWhen()">지금으로</button>` : ""}
        </div>
        <div style="font-size:.7rem;opacity:.88;margin-top:4px;">
          ${
            captureIsFuture()
              ? `📌 <strong>${esc(captureWhenLabel())}</strong> 예정 기록으로 저장돼요.`
              : state.captureDayOffset !== 0 || state.captureTime
                ? `🕒 <strong>${esc(captureWhenLabel())}</strong> 기록으로 저장돼요. 1터치 빠른 기록은 현재 시각으로 저장돼요.`
                : "지나간 일은 날짜를 골라 그때 시간으로 남길 수 있어요."
          }
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <span style="font-size:.76rem;opacity:.92;font-weight:700;">⏱ 소요시간</span>
          ${[0, 15, 30, 60, 90, 120]
            .map(
              (n) =>
                `<button type="button" class="t-chip dur-chip ${state.selectedDurationMin === n && !state.customDurationMin ? "on" : ""}" style="padding:4px 8px;" onclick="setDurationChip(${n})">${n === 0 ? "미입력" : `${n}분`}</button>`
            )
            .join("")}
          <input id="cap-duration-custom" type="number" min="1" max="1440" inputmode="numeric" placeholder="직접(분)" value="${esc(state.customDurationMin)}" oninput="onCustomDuration(this.value)" style="width:92px;padding:4px 8px;font-size:.76rem;">
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap;">
          <select id="cap-goal" onchange="setSelectedGoalId(this.value)" style="max-width:260px;font-size:.76rem;">
            <option value="">🎯 세부 칸: ${state.selectedTheme ? `[${esc(state.selectedTheme)}] 내 자동 매칭` : "전체 자동 매칭"}</option>
            ${(state.cache.Goals || [])
              .filter((g) => !state.selectedTheme || g.Theme === state.selectedTheme)
              .map(
                (g) =>
                  `<option value="${esc(g.GoalID)}" ${state.selectedGoalId === g.GoalID ? "selected" : ""}>[${esc(g.Theme)}] ${esc(g.InitialGoal_2027)}</option>`
              )
              .join("")}
          </select>
          <button type="button" class="btn btn-pri" ${state.isBusy ? "disabled" : ""} onclick="submitCapture()">${state.isBusy ? "⏳ 전송 중..." : "✨ 함께 저장"}</button>
        </div>
        <div class="chip-row">${samples
          .map(
            (s) =>
              `<span class="sample-chip" onclick="applySampleCapture('${esc(s.t)}','${esc(s.th)}')">${s.l}</span>`
          )
          .join("")}</div>
        ${recentChips}
        <div class="quick-default">
          <span style="font-weight:700;opacity:.92;">⚡ 빠른 기록 기본 감정</span>
          <select onchange="setQuickMood(this.value)">${MOODS.map((m) => `<option ${state.quickDefault.mood === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
          ${[1, 2, 3, 4, 5]
            .map(
              (n) =>
                `<button type="button" class="t-chip ${state.quickDefault.sat === n ? "on" : ""}" style="padding:3px 7px;" onclick="setQuickSat(${n})">★${n}</button>`
            )
            .join("")}
        </div>
      </div>
    </div>`;

  const quickAndGratitudeHtml = `
    <div class="g2">
      <div class="card">
        <div class="card-hd"><span>⚡ 1터치 빠른 기록 (기본: ${esc(state.quickDefault.mood)} ★${state.quickDefault.sat})</span><span style="font-size:.75rem;color:var(--muted);">오늘 ${todayActs.length}건</span></div>
        <div class="g3">
          ${[
            { t: "💧 물 마시기", m: "물 마시기 루틴 완료", th: "건강" },
            { t: "🚶 30분 산책", m: "오늘 30분 산책 완료", th: "건강" },
            { t: "📖 논문/독서", m: "논문 30분 읽고 정리함", th: "직업" },
            { t: "🙏 하루 감사", m: "오늘 감사한 일 1가지 기록", th: "내면" },
            { t: "🧴 향수·취향", m: "새로운 향수 시향 경험", th: "수집" },
            { t: "🧹 책상 정리", m: "책상 정리 10분 완료", th: "루틴" },
          ]
            .map(
              (b) =>
                `<button type="button" class="btn" style="justify-content:center;padding:11px;" ${state.isBusy ? "disabled" : ""} onclick="quickRecordAction('${esc(b.m)}','${esc(b.th)}')">${b.t}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-hd"><span>🙏 매일 두 줄 감사일기</span>${dailyLog ? '<span class="pill p-ok">오늘 저장됨</span>' : ""}</div>
        <div class="kw-col">
          <input id="grat-1" placeholder="감사한 일 첫째 줄" value="${esc(state.gratitude.l1)}" oninput="onGratitudeInput(1, this.value)">
          <input id="grat-2" placeholder="감사한 일 둘째 줄" value="${esc(state.gratitude.l2)}" oninput="onGratitudeInput(2, this.value)">
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap;">
          <span style="font-size:.73rem;color:var(--muted);">비전보드 매일 한 줄과 같은 기록이에요.</span>
          <span style="display:flex;gap:6px;">
            <a class="btn btn-sm" href="./widget.html" style="text-decoration:none;">✍️ 위젯으로 바로 쓰기</a>
            <button type="button" class="btn btn-pri btn-sm" onclick="saveGratitude()">저장</button>
          </span>
        </div>
      </div>
    </div>`;

  const recentLogHtml = `
    <div>
      <button type="button" class="log-toggle" onclick="toggleRecentLog()">
        <span>🕒 최근 활동 &amp; 감정 로그</span><span>${state.showRecentLog ? "접기 ▲" : "펼치기 ▼"}</span>
      </button>
      ${
        state.showRecentLog
          ? `<div class="card">
              <div class="card-hd"><span>🕒 최근 활동 &amp; 감정 로그</span><button type="button" class="btn btn-sm" onclick="switchTab('me')">전체 보기 →</button></div>
              ${
                (state.cache.Activities || []).length === 0
                  ? renderEmptyState({ title: "아직 활동 기록이 없어요.", description: "상단 [↻ 동기화]를 눌러 데이터를 불러오세요." })
                  : [...state.cache.Activities]
                      .reverse()
                      .slice(0, 6)
                      .map((a) => {
                        const emo = store.getEmotionForActivity(a);
                        const moodTxt = a.MoodAfter || (emo ? emo.MoodAfter : "");
                        const gLbl = a.GoalID ? store.getGoalLabel(a.GoalID) : "";
                        return `<div class="tl-row">
                          <span style="min-width:86px;color:var(--muted);font-weight:700;">${esc(formatDate(String(a.Date).slice(0, 10)))} ${esc(a.Time)}</span>
                          <div style="flex:1;">
                            <div><strong>${esc(a.Action)}</strong> ${moodTxt ? `<span class="pill p-pink">${esc(moodTxt)}</span>` : ""}</div>
                            <div style="font-size:.73rem;margin-top:2px;">
                              ${a.Theme ? `<span class="pill p-pri">${esc(a.Theme)}</span>` : `<span class="pill p-gray">${esc(a.Category || "미분류")}</span>`}
                              ${gLbl ? `<span class="pill p-ok" style="margin-left:4px;">🎯 ${esc(gLbl)}</span>` : `<span style="color:var(--warn);margin-left:4px;">(테마 근거 대기)</span>`}
                            </div>
                          </div>
                        </div>`;
                      })
                      .join("")
              }
            </div>`
          : ""
      }
    </div>`;

  const cardBlocks = {
    kpiSummary: kpiSummaryHtml(state, todayActs),
    heroFocus: heroFocusHtml(state),
    captureHero: captureHeroHtml,
    habits: habitCardHtml(state),
    quickAndGratitude: quickAndGratitudeHtml,
    recentLog: recentLogHtml,
    grass: grassHtml(state),
  };

  const order = state.prefs.todayCardOrder || TODAY_DEFAULT_CARD_ORDER;
  const hiddenSet = new Set(state.prefs.hiddenTodayCards || []);

  el.innerHTML = `
    <div class="today-toolbar">
      <div>
        <strong style="font-size:1.05rem;">오늘 대시보드</strong>
        <span style="font-size:.78rem;color:var(--muted);margin-left:6px;">${esc(todayDisplay)}</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" onclick="openQuickAddSheet()">＋ 빠른 기록</button>
        <button type="button" class="btn btn-sm" id="today-customize-btn" onclick="openTodayCustomizer()">🧩 카드 편집${hiddenSet.size ? ` (숨김 ${hiddenSet.size})` : ""}</button>
      </div>
    </div>

    ${
      !store.isConfigured()
        ? `<div class="card" style="background:var(--dan-bg);border-color:var(--dan-border);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div><strong>🔑 백엔드 URL과 토큰을 설정해 주세요.</strong></div>
              <button type="button" class="btn btn-pri" onclick="openSettingsModal()">연결 설정 열기</button>
            </div>
          </div>`
        : ""
    }

    ${
      state.pendingQueue.length
        ? `<div class="card" style="border-color:var(--warn-border);background:var(--warn-bg);">
            <div class="card-hd"><span>⏳ 재시도 대기열 (${state.pendingQueue.length}건)</span></div>
            ${state.pendingQueue
              .map(
                (q) => `<div class="item-row">
                  <div><strong data-sensitive="true">${esc(q.rawText)}</strong><div style="font-size:.73rem;color:var(--warn);">${esc(q.time)} · ${esc(q.error)}</div></div>
                  <div style="display:flex;gap:6px;"><button type="button" class="btn btn-pri btn-sm" onclick="retryPending('${esc(q.requestId)}')">재시도</button><button type="button" class="btn btn-dan btn-sm" onclick="dropPending('${esc(q.requestId)}')">삭제</button></div>
                </div>`
              )
              .join("")}
          </div>`
        : ""
    }

    ${
      state.lastCaptureResult
        ? `<div class="card" style="border-color:var(--ok-border);background:var(--ok-bg);">
            <div class="card-hd"><span>✅ 저장 완료 (${esc(state.lastCaptureResult.inboxId || "")})</span><button type="button" class="btn btn-sm" onclick="dismissCaptureResult()">닫기</button></div>
            <div style="font-size:.82rem;"><strong>전달 결과:</strong> ${(state.lastCaptureResult.routes || []).map((r) => `<span class="pill p-ok">${esc(r)}</span>`).join(" ") || '<span class="pill p-gray">Inbox</span>'}</div>
          </div>`
        : ""
    }

    <div class="today-deck">
      ${order
        .filter((id) => !hiddenSet.has(id) && cardBlocks[id])
        .map((id) => `<div data-today-card="${esc(id)}">${cardBlocks[id]}</div>`)
        .join("")}
    </div>
  `;

  // All habits completed celebration (once per session)
  const actH = (state.habitState.habits || []).filter((h) => !h.status || h.status === "진행 중");
  const doneH = actH.filter((h) =>
    (state.habitState.history || []).some((x) => x.date === today && x.habit === h.name && x.status === "달성")
  ).length;
  if (actH.length && doneH === actH.length && !state.confettiDone) {
    state.confettiDone = true;
    confetti();
  }
}

export function bindTodayGlobals(target = globalThis) {
  target.pickQuadPoint = pickQuadPoint;
  target.toggleQuadWord = toggleQuadWord;
  target.clearQuad = clearQuad;
  target.toggleMood = toggleMood;
  target.setQuickMood = setQuickMood;
  target.setQuickSat = setQuickSat;
  target.setCaptureDayOffset = setCaptureDayOffset;
  target.onCaptureTime = onCaptureTime;
  target.resetCaptureWhen = resetCaptureWhen;
  target.setDurationChip = setDurationChip;
  target.onCustomDuration = onCustomDuration;
  target.sendCaptureWithDuration = sendCaptureWithDuration;
  target.submitCapture = submitCapture;
  target.saveGratitude = saveGratitude;
  target.habitCheckin = habitCheckin;
  target.openTodayCustomizer = openTodayCustomizer;
  target.moveTodayCardAction = moveTodayCardAction;
  target.toggleHideTodayCard = toggleHideTodayCard;
  target.resetTodayCardLayout = resetTodayCardLayout;
  target.moodAfterString = () => moodAfterString(store.getState());
  target.validTheme = validTheme;
  target.setSelectedSat = (n) => {
    store.getState().selectedSat = Number(n) || 4;
    renderToday();
  };
  target.setCaptureTheme = (th) => {
    const state = store.getState();
    state.selectedTheme = th;
    state.selectedGoalId = "";
    renderToday();
  };
  target.onCaptureTextInput = (v) => {
    store.getState().captureText = v;
  };
  target.setSelectedGoalId = (v) => {
    store.getState().selectedGoalId = v;
  };
  target.applySampleCapture = (text, theme) => {
    const state = store.getState();
    state.captureText = text;
    state.selectedTheme = validTheme(theme);
    renderToday();
  };
  target.quickMoodCheckin = () => {
    const state = store.getState();
    return sendCapture(`지금 기분: ${moodAfterString(state)}`, "QuickMood", {
      theme: state.selectedTheme,
      moodAfter: moodAfterString(state),
      satisfaction: state.selectedSat,
      thought: "기분 체크인",
      ...captureDateTimeMeta(),
    });
  };
  target.quickRecordAction = (msg, theme) => {
    const state = store.getState();
    return sendCaptureWithDuration(msg, "QuickBtn", {
      theme: validTheme(theme),
      moodAfter: state.quickDefault.mood,
      satisfaction: state.quickDefault.sat,
    });
  };
  target.onGratitudeInput = (lineNo, value) => {
    const state = store.getState();
    if (lineNo === 1) state.gratitude.l1 = value;
    else state.gratitude.l2 = value;
    state.gratitude.dirty = true;
  };
  target.toggleRecentLog = () => {
    const state = store.getState();
    state.showRecentLog = !state.showRecentLog;
    store.persistUiState();
    renderToday();
  };
  target.dismissCaptureResult = () => {
    store.getState().lastCaptureResult = null;
    renderToday();
  };
}
