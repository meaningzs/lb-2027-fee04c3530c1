/**
 * Life Board OS — Universal Search Overlay (STEP 05)
 *
 * Searches across all 10 STEP 05 targets + active/planned modules:
 *   목표, 프로젝트, 할 일, 메모, 논문, 책, 운동 종목, 의류, 지출처, 태그
 *   (+ 화면, 활동, 감정, 습관, 준비 중 모듈).
 *
 * Navigation & Honesty:
 * - Records with existing detail screens navigate directly (e.g. Goals -> Mandalart + openGoalModal,
 *   Projects -> Manage/Projects, Activities -> Me/Activities, Memo -> Manage/Inbox).
 * - Records whose dedicated domain detail screen is not yet built (Health/Fitness OS,
 *   Style OS, Finance OS, Academic OS, Reading/Knowledge OS) open an honest source detail
 *   modal displaying real record fields and explicitly stating `전용 상세 화면 준비 중`.
 */

import { MODULE_DEFINITIONS, PLANNED_SIDEBAR_MODULES } from "../js/config.js";
import { computeHabitCards, isFocusSessionRow, isMoodOnly, normalizeTaskStatus } from "../js/productivity-engine.js";
import { store } from "../js/state.js";
import { esc, formatCurrency, formatDate, localDateStr } from "../js/utils.js";
import { openModal } from "./modal.js";
import { toast } from "./toast.js";

export const SEARCH_FILTER_CATEGORIES = [
  { id: "ALL", label: "전체" },
  { id: "목표", label: "목표" },
  { id: "프로젝트", label: "프로젝트" },
  { id: "할 일", label: "할 일" },
  { id: "메모", label: "메모" },
  { id: "논문", label: "논문" },
  { id: "책", label: "책" },
  { id: "운동 종목", label: "운동 종목" },
  { id: "의류", label: "의류" },
  { id: "지출처", label: "지출처" },
  { id: "태그", label: "태그" },
];

let bound = false;
let currentResults = [];
let activeIdx = 0;
let activeFilter = "ALL";
let onNavigateCallback = () => {};
let onOpenGoalCallback = null;
let lastFocusEl = null;

function extractTags(state) {
  const tagMap = new Map();
  const addTag = (rawTag, sourceLabel, snippet) => {
    const clean = String(rawTag || "").replace(/^#+/, "").trim();
    if (!clean || clean.length > 30) return;
    if (!tagMap.has(clean)) tagMap.set(clean, { tag: clean, count: 0, refs: [] });
    const entry = tagMap.get(clean);
    entry.count += 1;
    if (entry.refs.length < 6) entry.refs.push({ sourceLabel, snippet: String(snippet || "").slice(0, 60) });
  };
  const scanHashtags = (text, sourceLabel) => {
    const str = String(text || "");
    const matches = str.match(/#([0-9A-Za-z가-힣_-]+)/g);
    if (matches) matches.forEach((m) => addTag(m, sourceLabel, str));
  };

  ((state.cache && state.cache.Activities) || []).forEach((a) => {
    scanHashtags(a.Action, "Activities");
    if (a.Theme) addTag(a.Theme, "Activities", a.Action);
  });
  ((state.cache && state.cache.Emotions) || []).forEach((e) => {
    scanHashtags(e.Thought, "Emotions");
  });
  ((state.cache && state.cache.Inbox) || []).forEach((m) => {
    scanHashtags(m.RawText, "Inbox");
  });
  ((state.cache && state.cache.Reflection) || []).forEach((r) => {
    [r.Kw1, r.Kw2, r.Kw3].forEach((kw) => {
      if (kw) addTag(kw, "Reflection", r.EventTitle || r.Note || r.Key);
    });
  });
  ((state.cache && state.cache.VisionPhotos) || []).forEach((vp) => {
    if (vp.MoodOrTag) scanHashtags(vp.MoodOrTag.startsWith("#") ? vp.MoodOrTag : `#${vp.MoodOrTag}`, "VisionPhotos");
  });

  return [...tagMap.values()].sort((a, b) => b.count - a.count);
}

export function buildSearchIndex(query = "", state = store.getState(), categoryFilter = "ALL") {
  const q = String(query || "").trim().toLowerCase();
  const safeState = state || {};
  const cache = safeState.cache || {};
  const unified = safeState.unifiedCache || {};
  const habitState = safeState.habitState || {};
  const hits = [];

  const allow = (type) => categoryFilter === "ALL" || categoryFilter === type;

  // 1. Active Modules (when ALL)
  if (categoryFilter === "ALL") {
    for (const mod of MODULE_DEFINITIONS) {
      if (typeof store.isModuleEnabled === "function" && !store.isModuleEnabled(mod.id)) continue;
      const hay = `${mod.label} ${mod.fullLabel || ""} ${mod.id} ${mod.description}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: "화면",
          title: mod.fullLabel || mod.label,
          subtitle: mod.description,
          detailStatus: "ready",
          action: { kind: "tab", tab: mod.id },
        });
      }
    }

    // 2. Planned Modules (honestly tagged as 준비 중)
    for (const p of PLANNED_SIDEBAR_MODULES) {
      const hay = `${p.label} ${p.id} ${p.note} 준비 중`.toLowerCase();
      if (q && hay.includes(q)) {
        hits.push({
          type: "준비 중",
          title: `${p.label} (준비 중)`,
          subtitle: p.note,
          detailStatus: "planned",
          action: { kind: "planned", id: p.id, label: p.label, note: p.note, existingTab: p.existingTab },
        });
      }
    }
  }

  // If empty query and ALL filter, return top active screens + hints
  if (!q && categoryFilter === "ALL") return hits.slice(0, 12);

  // 3. 목표 (Goals)
  if (allow("목표")) {
    (cache.Goals || []).forEach((g) => {
      const title = String(g.InitialGoal_2027 || g.GoalID || "");
      const theme = String(g.Theme || "");
      if (!q || `${title} ${theme} ${g.GoalID || ""} ${g.Action25 || ""}`.toLowerCase().includes(q)) {
        hits.push({
          type: "목표",
          title,
          subtitle: `${theme} · 진행률 ${Math.round(Number(g.Progress || 0))}% · 만다라트 상세로 이동`,
          sensitive: true,
          detailStatus: "ready",
          action: { kind: "goal", goalId: g.GoalID, tab: "mandalart" },
        });
      }
    });
  }

  // 4. 프로젝트 (Projects — STEP 06 Productivity Vault > Projects)
  if (allow("프로젝트")) {
    (cache.Projects || []).forEach((p) => {
      const title = String(p.Title || p.ProjectName || p.Name || p.ProjID || "프로젝트");
      const hay = `${title} ${p.Area || ""} ${p.Status || ""} ${p.Owner || ""} ${p.DueDate || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: "프로젝트",
          title,
          subtitle: `${p.Area || "미분류"} · ${p.Status || "Active"}${p.DueDate ? ` · 마감 ${String(p.DueDate).slice(0, 10)}` : ""} · Productivity Vault > Projects`,
          sensitive: true,
          detailStatus: "ready",
          action: {
            kind: "record_detail",
            tab: "productivity",
            sub: "projects",
            hasDedicatedScreen: true,
            sourceLabel: "Projects",
            record: p,
          },
        });
      }
    });
  }

  // 5. 할 일 & 활동 (Tasks & Activities — STEP 06 Productivity Vault > Tasks)
  if (allow("할 일") || categoryFilter === "ALL") {
    (cache.Activities || []).forEach((a) => {
      if (isMoodOnly(a)) return;
      if (isFocusSessionRow(a)) {
        if (categoryFilter === "할 일") return;
        const title = String(a.Action || "");
        const date = String(a.Date || "").slice(0, 10);
        const hay = `${title} ${a.Environment || ""} ${date} pomodoro 집중`.toLowerCase();
        if (!q || hay.includes(q)) {
          hits.push({
            type: "집중",
            title,
            subtitle: `${date} ${a.Time || ""} · ${a.DurationMin || 0}분 · Productivity Vault > Focus`,
            sensitive: true,
            detailStatus: "ready",
            action: { kind: "tab", tab: "productivity", sub: "focus" },
          });
        }
        return;
      }
      const normStatus = normalizeTaskStatus(a.Status);
      const isHidden = normStatus === "archived" || normStatus === "cancelled";
      const title = String(a.Action || "");
      const date = String(a.Date || "").slice(0, 10);
      const isTask =
        !isHidden &&
        (a.Category === "할 일" ||
          a.Source === "QuickTask" ||
          a.Source === "TaskManager" ||
          ["todo", "in_progress", "deferred", "delegated", "inbox"].includes(normStatus));
      if (categoryFilter === "할 일" && !isTask) return;
      if (isHidden && !q) return;
      const hay = `${title} ${a.Theme || ""} ${a.Category || ""} ${a.Environment || ""} ${date}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: isTask ? "할 일" : "활동",
          title,
          subtitle: `${date} ${a.Time || ""} · ${a.Status || "completed"} · ${isTask ? "Productivity Vault > Tasks" : a.Theme || a.Category || "미분류"}`,
          sensitive: true,
          detailStatus: "ready",
          action: isTask
            ? {
                kind: "record_detail",
                tab: "productivity",
                sub: "tasks",
                hasDedicatedScreen: true,
                sourceLabel: "Activities (Task Manager)",
                record: a,
              }
            : { kind: "tab", tab: "me", sub: "Activities" },
        });
      }
    });
  }

  // 6. 메모 (Inbox)
  if (allow("메모")) {
    (cache.Inbox || []).forEach((m) => {
      const title = String(m.RawText || "");
      if (!title.trim()) return;
      const hay = `${title} ${m.Source || ""} ${m.Status || ""} ${m.CreatedAt || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: "메모",
          title: title.slice(0, 60),
          subtitle: `${String(m.CreatedAt || "").slice(0, 10)} · ${m.Source || "Inbox"} · Manage > Inbox`,
          sensitive: true,
          detailStatus: "ready",
          action: {
            kind: "record_detail",
            tab: "manage",
            sub: "Inbox",
            hasDedicatedScreen: true,
            sourceLabel: "Inbox",
            record: m,
          },
        });
      }
    });
  }

  // 7. 논문 (Papers — Interests/Activities + honest Academic OS status)
  if (allow("논문")) {
    const PAPER_RE = /(논문|연구|학술|저널|아티클|paper|doi|study)/i;
    let paperHits = 0;
    (cache.Interests || []).forEach((it) => {
      const hay = `${it.Type || ""} ${it.TopicOrItem || ""} ${it.Memo || ""}`;
      if (!PAPER_RE.test(hay)) return;
      if (!q || hay.toLowerCase().includes(q) || "논문".includes(q)) {
        paperHits++;
        hits.push({
          type: "논문",
          title: String(it.TopicOrItem || "논문 기록"),
          subtitle: `${String(it.Date || "").slice(0, 10)} · Interests 원본 (전용 Academic OS 상세 준비 중)`,
          sensitive: true,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "me",
            sub: "Interests",
            hasDedicatedScreen: false,
            dedicatedNotice: "Academic OS · 논문 상세 화면 및 전용 논문 DB는 다음 단계(준비 중)입니다. 현재는 Interests 원본 기록을 표시합니다.",
            sourceLabel: "Interests",
            record: it,
          },
        });
      }
    });
    (cache.Activities || []).forEach((a) => {
      const hay = `${a.Action || ""} ${a.Category || ""}`;
      if (!PAPER_RE.test(hay)) return;
      if (!q || hay.toLowerCase().includes(q) || "논문".includes(q)) {
        paperHits++;
        hits.push({
          type: "논문",
          title: String(a.Action || ""),
          subtitle: `${String(a.Date || "").slice(0, 10)} · Activities 기록 (전용 Academic OS 상세 준비 중)`,
          sensitive: true,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "me",
            sub: "Activities",
            hasDedicatedScreen: false,
            dedicatedNotice: "Academic OS · 논문 전용 상세 화면은 다음 단계(준비 중)입니다.",
            sourceLabel: "Activities",
            record: a,
          },
        });
      }
    });
    if (paperHits === 0 && (categoryFilter === "논문" || q.includes("논문") || q.includes("연구") || q.includes("paper"))) {
      hits.push({
        type: "논문",
        title: "Academic OS · 논문 원본 (준비 중)",
        subtitle: "전용 논문 DB 및 상세 화면은 다음 단계 구현 예정입니다. (현재 일치 기록 없음)",
        detailStatus: "planned",
        action: {
          kind: "planned_detail",
          label: "Academic OS · 논문",
          note: "전용 논문 데이터베이스와 상세 화면은 다음 단계에서 구현 예정입니다. 현재 Interests/Activities에 일치하는 논문 기록이 없습니다.",
        },
      });
    }
  }

  // 8. 책 (Books — Interests/Activities + honest Reading/Knowledge OS status)
  if (allow("책")) {
    const BOOK_RE = /(책|독서|도서|서평|북|book|reading)/i;
    let bookHits = 0;
    (cache.Interests || []).forEach((it) => {
      const hay = `${it.Type || ""} ${it.TopicOrItem || ""} ${it.Memo || ""}`;
      if (!BOOK_RE.test(hay)) return;
      if (!q || hay.toLowerCase().includes(q) || "책".includes(q) || "독서".includes(q)) {
        bookHits++;
        hits.push({
          type: "책",
          title: String(it.TopicOrItem || "독서 기록"),
          subtitle: `${String(it.Date || "").slice(0, 10)} · Interests 원본 (전용 독서 상세 준비 중)`,
          sensitive: true,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "me",
            sub: "Interests",
            hasDedicatedScreen: false,
            dedicatedNotice: "전용 독서/책 상세 화면(Knowledge OS)은 다음 단계(준비 중)입니다.",
            sourceLabel: "Interests",
            record: it,
          },
        });
      }
    });
    (cache.Activities || []).forEach((a) => {
      const hay = `${a.Action || ""} ${a.Category || ""}`;
      if (!BOOK_RE.test(hay)) return;
      if (!q || hay.toLowerCase().includes(q) || "책".includes(q) || "독서".includes(q)) {
        bookHits++;
        hits.push({
          type: "책",
          title: String(a.Action || ""),
          subtitle: `${String(a.Date || "").slice(0, 10)} · Activities 기록 (전용 독서 상세 준비 중)`,
          sensitive: true,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "me",
            sub: "Activities",
            hasDedicatedScreen: false,
            dedicatedNotice: "전용 독서/책 상세 화면(Knowledge OS)은 다음 단계(준비 중)입니다.",
            sourceLabel: "Activities",
            record: a,
          },
        });
      }
    });
    if (bookHits === 0 && (categoryFilter === "책" || q.includes("책") || q.includes("독서") || q.includes("book"))) {
      hits.push({
        type: "책",
        title: "독서 · 책 원본 (준비 중)",
        subtitle: "전용 도서 DB 및 상세 화면은 Knowledge OS 단계 구현 예정입니다. (현재 일치 기록 없음)",
        detailStatus: "planned",
        action: {
          kind: "planned_detail",
          label: "독서 · 책 (Knowledge OS)",
          note: "전용 도서 목록·독서 진도 원본과 상세 화면은 다음 단계에서 구현 예정입니다.",
        },
      });
    }
  }

  // 9. 운동 종목 (health.workouts + health.split_routines)
  if (allow("운동 종목")) {
    const seenExercises = new Set();
    (unified["health.workouts"] || []).forEach((rec) => {
      const d = rec.data || {};
      const name = String(d.exerciseName || "").trim();
      if (!name) return;
      const hay = `${name} ${d.workoutType || ""} ${d.date || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        const key = `${name}:${d.date || ""}:${d.setNumber || ""}`;
        if (seenExercises.has(key)) return;
        seenExercises.add(key);
        hits.push({
          type: "운동 종목",
          title: name,
          subtitle: `${String(d.date || "").slice(0, 10)} · ${d.workoutType || "운동"} · ${d.weightKg ? `${d.weightKg}kg×${d.reps || 0}` : `${d.durationMin || 0}분`} (Fitness OS 상세 준비 중)`,
          sensitive: false,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "today",
            hasDedicatedScreen: false,
            dedicatedNotice: "Health (Fitness OS) 전용 운동 상세 화면은 다음 단계(준비 중)입니다. 원본 시트(health.workouts) 레코드 내용을 먼저 확인하세요.",
            sourceLabel: "건강 트래커 · 운동 기록",
            record: d,
          },
        });
      }
    });
    (unified["health.split_routines"] || []).forEach((rec) => {
      const d = rec.data || {};
      const name = String(d.exerciseName || "").trim();
      if (!name) return;
      const hay = `${name} ${d.bodyPart || ""} ${d.dayOfWeek || ""} ${d.equipmentType || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: "운동 종목",
          title: `${name} (${d.dayOfWeek || "루틴"})`,
          subtitle: `${d.bodyPart || ""} · ${d.targetSetsReps || ""} · 분할 루틴 (Fitness OS 상세 준비 중)`,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "today",
            hasDedicatedScreen: false,
            dedicatedNotice: "Health (Fitness OS) 전용 루틴 상세 화면은 다음 단계(준비 중)입니다.",
            sourceLabel: "건강 트래커 · 분할 루틴",
            record: d,
          },
        });
      }
    });
  }

  // 10. 의류 (style.wardrobe + style.outfit_7day)
  if (allow("의류")) {
    (unified["style.wardrobe"] || []).forEach((rec) => {
      const d = rec.data || {};
      const title = String(d.itemName || "").trim();
      if (!title) return;
      const hay = `${title} ${d.brand || ""} ${d.category || ""} ${d.color || ""} ${d.season || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: "의류",
          title: `${title}${d.brand ? ` (${d.brand})` : ""}`,
          subtitle: `${d.category || ""} · ${d.color || ""} · ${d.wearStatus || ""} (Style OS 상세 준비 중)`,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "planner",
            hasDedicatedScreen: false,
            dedicatedNotice: "Style OS 옷장 전용 상세 화면은 다음 단계(준비 중)입니다. 7일 코디는 Planner 화면에서 확인할 수 있습니다.",
            sourceLabel: "의상 플래너 · 옷장 목록",
            record: d,
          },
        });
      }
    });
    (unified["style.outfit_7day"] || []).forEach((rec) => {
      const d = rec.data || {};
      const itemsTxt = [d.outer, d.top, d.bottom, d.shoes].filter(Boolean).join(" · ");
      const hay = `${itemsTxt} ${d.occasion || ""} ${d.scheduleActivity || ""} ${d.date || ""}`.toLowerCase();
      if (itemsTxt && (!q || hay.includes(q))) {
        hits.push({
          type: "의류",
          title: `${String(d.date || "").slice(0, 10)} 코디: ${itemsTxt.slice(0, 42)}`,
          subtitle: `${d.occasion || ""} · Planner(7일 코디 플래너)로 이동 가능`,
          detailStatus: "ready",
          action: {
            kind: "record_detail",
            tab: "planner",
            hasDedicatedScreen: false,
            dedicatedNotice: "Style OS 전용 코디 상세 화면은 다음 단계(준비 중)이며, 현재 Planner 탭에서 7일 코디 전체 표를 볼 수 있습니다.",
            sourceLabel: "의상 플래너 · 7일 코디 플래너",
            record: d,
          },
        });
      }
    });
  }

  // 11. 지출처 (finance.expenses + finance.budgets)
  if (allow("지출처")) {
    (unified["finance.expenses"] || []).forEach((rec) => {
      const d = rec.data || {};
      const merchant = String(d.merchant || "").trim();
      if (!merchant) return;
      const hay = `${merchant} ${d.budgetCategory || ""} ${d.memo || ""} ${d.paymentMethod || ""} ${d.date || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          type: "지출처",
          title: `${merchant} · ${formatCurrency(d.amount)}`,
          subtitle: `${String(d.date || "").slice(0, 10)} · ${d.budgetCategory || ""} · ${d.paymentMethod || ""} (Finance OS 상세 준비 중)`,
          sensitive: true,
          detailStatus: "planned",
          action: {
            kind: "record_detail",
            tab: "today",
            hasDedicatedScreen: false,
            dedicatedNotice: "Finance OS 전용 가계부·지출 상세 화면은 다음 단계(준비 중)입니다. 원본 시트(finance.expenses) 기록을 먼저 확인하세요.",
            sourceLabel: "재정 플래너 · 지출 내역",
            record: d,
          },
        });
      }
    });
  }

  // 12. 태그 (Hashtags + Keywords + Themes)
  if (allow("태그")) {
    const cleanQ = q.replace(/^#+/, "");
    extractTags(safeState).forEach((entry) => {
      if (!cleanQ || entry.tag.toLowerCase().includes(cleanQ)) {
        hits.push({
          type: "태그",
          title: `#${entry.tag}`,
          subtitle: `관련 기록 ${entry.count}건 · ${entry.refs.map((r) => r.sourceLabel).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`,
          sensitive: true,
          detailStatus: "ready",
          action: {
            kind: "tag_detail",
            tag: entry.tag,
            count: entry.count,
            refs: entry.refs,
          },
        });
      }
    });
  }

  // 13. Emotions & Habits (when ALL)
  if (categoryFilter === "ALL") {
    (cache.Emotions || []).forEach((e) => {
      const title = String(e.MoodAfter || e.Thought || "");
      const date = String(e.Date || "").slice(0, 10);
      if (`${title} ${e.Thought || ""} ${date}`.toLowerCase().includes(q)) {
        hits.push({
          type: "감정",
          title: title || "감정 기록",
          subtitle: `${date} · 만족도 ★${e.Satisfaction || "-"}`,
          sensitive: true,
          detailStatus: "ready",
          action: { kind: "tab", tab: "me", sub: "Emotions" },
        });
      }
    });

    const tz = (safeState.prefs && safeState.prefs.timezone) || "Asia/Seoul";
    const todayStr = (safeState.todaySelectedDate && String(safeState.todaySelectedDate).slice(0, 10)) || localDateStr(new Date(), tz);
    const habitCardsById = new Map(computeHabitCards(safeState, todayStr, { includeArchived: true }).map((c) => [String(c.id), c]));
    (habitState.habits || []).forEach((h) => {
      if (`${h.name || ""} ${h.cycle || ""}`.toLowerCase().includes(q)) {
        const card = habitCardsById.get(String(h.id));
        const streakLabel = card ? `${card.streak.current}${card.streak.unit}` : `${h.streak || 0}일`;
        hits.push({
          type: "습관",
          title: h.name,
          subtitle: `${h.cycle || "매일"} · 연속 ${streakLabel} · Productivity Vault > Habits`,
          detailStatus: "ready",
          action: { kind: "tab", tab: "productivity", sub: "habits" },
        });
      }
    });
  }

  return hits.slice(0, 30);
}

function openRecordDetailModal(action) {
  const rec = action.record || {};
  const rows = Object.entries(rec)
    .filter(([, v]) => v !== "" && v !== null && v !== undefined)
    .map(
      ([k, v]) =>
        `<div class="item-row">
          <span style="font-size:.76rem;color:var(--muted);font-weight:700;">${esc(k)}</span>
          <span style="font-size:.82rem;font-weight:700;text-align:right;" data-sensitive="true">${esc(String(v))}</span>
        </div>`
    )
    .join("");

  const noticeHtml = !action.hasDedicatedScreen && action.dedicatedNotice
    ? `<div class="state-box" style="text-align:left;margin-bottom:12px;" data-search-honest-notice="true">
        <div class="state-box-title">🚧 전용 상세 화면 준비 중</div>
        <div style="margin-top:4px;line-height:1.5;">${esc(action.dedicatedNotice)}</div>
      </div>`
    : "";

  const navBtnHtml = action.tab
    ? `<button type="button" class="btn btn-pri btn-sm" onclick="closeModal();switchTab('${esc(action.tab)}', { sub: '${esc(action.sub || "")}' })">연결된 화면으로 이동 →</button>`
    : "";

  openModal({
    title: `🔎 원본 상세 · ${action.sourceLabel || "레코드"}`,
    bodyHtml: `${noticeHtml}
     <div style="margin-bottom:12px;">${rows || '<div style="color:var(--muted);font-size:.82rem;">표시할 필드가 없습니다.</div>'}</div>
     <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
       <button type="button" class="btn btn-sm" onclick="closeModal()">닫기</button>
       ${navBtnHtml}
     </div>`,
  });
}

function openTagDetailModal(action) {
  const refsHtml = (action.refs || [])
    .map(
      (r) =>
        `<div class="item-row">
          <span class="pill p-gray">${esc(r.sourceLabel)}</span>
          <span style="flex:1;font-size:.82rem;" data-sensitive="true">${esc(r.snippet)}</span>
        </div>`
    )
    .join("");
  openModal({
    title: `🏷️ 태그 #${action.tag} (${action.count}건)`,
    bodyHtml: `<div style="font-size:.8rem;color:var(--muted);margin-bottom:10px;">전용 태그/지식 그래프(Second Brain) 화면은 다음 단계(준비 중)입니다. 현재 연결된 원본 기록을 보여줍니다.</div>
     ${refsHtml || '<div style="color:var(--muted);">관련 기록이 없습니다.</div>'}
     <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
       <button type="button" class="btn btn-sm" onclick="closeModal()">닫기</button>
       <button type="button" class="btn btn-pri btn-sm" onclick="closeModal();switchTab('me')">Me 로그 보기 →</button>
     </div>`,
  });
}

function renderFilterBar() {
  const filterWrap = document.getElementById("search-filter-chips");
  if (!filterWrap) return;
  filterWrap.innerHTML = SEARCH_FILTER_CATEGORIES.map(
    (c) =>
      `<button type="button" class="filter-chip ${activeFilter === c.id ? "active" : ""}" data-search-filter="${esc(c.id)}" aria-pressed="${activeFilter === c.id ? "true" : "false"}" onclick="setSearchOverlayFilter('${esc(c.id)}')">${esc(c.label)}</button>`
  ).join("");
}

function renderResults(query) {
  const listEl = document.getElementById("search-results");
  if (!listEl) return;
  renderFilterBar();
  currentResults = buildSearchIndex(query, store.getState(), activeFilter);
  activeIdx = Math.min(activeIdx, Math.max(0, currentResults.length - 1));

  if (!currentResults.length) {
    listEl.innerHTML = `<div class="state-box" style="padding:18px;">
      <div class="state-box-title">검색 결과가 없습니다.</div>
      <div>목표, 프로젝트, 할 일, 메모, 논문, 책, 운동 종목, 의류, 지출처, 태그(#)를 검색해 보세요.</div>
    </div>`;
    return;
  }

  listEl.innerHTML = currentResults
    .map(
      (item, idx) => `<button type="button" class="search-result-item ${idx === activeIdx ? "is-active" : ""}" data-search-idx="${idx}" data-search-type="${esc(item.type)}">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:800;font-size:.86rem;"${item.sensitive ? ' data-sensitive="true"' : ""}>${esc(item.title)}</div>
          <div style="font-size:.73rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"${item.sensitive ? ' data-sensitive="true"' : ""}>${esc(item.subtitle || "")}</div>
        </div>
        <span class="pill ${item.type === "준비 중" || item.detailStatus === "planned" ? "p-gray" : "p-pri"}">${esc(item.type)}</span>
      </button>`
    )
    .join("");

  listEl.querySelectorAll(".search-result-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      executeResult(Number(btn.dataset.searchIdx));
    });
  });
}

function executeResult(idx) {
  const item = currentResults[idx];
  if (!item) return;
  closeSearchOverlay();
  if (item.action.kind === "goal") {
    onNavigateCallback("mandalart", {});
    if (typeof onOpenGoalCallback === "function" && item.action.goalId) {
      setTimeout(() => onOpenGoalCallback(item.action.goalId, "logs"), 40);
    }
  } else if (item.action.kind === "tab") {
    onNavigateCallback(item.action.tab, { sub: item.action.sub || "" });
  } else if (item.action.kind === "record_detail") {
    openRecordDetailModal(item.action);
  } else if (item.action.kind === "tag_detail") {
    openTagDetailModal(item.action);
  } else if (item.action.kind === "planned_detail") {
    openModal({
      title: `🚧 ${item.action.label} · 준비 중`,
      bodyHtml: `<div class="state-box" style="text-align:left;" data-search-honest-notice="true">
        <div class="state-box-title">${esc(item.action.label)} 상세 화면은 아직 구현 전입니다.</div>
        <div style="margin-top:4px;line-height:1.55;">${esc(item.action.note)}</div>
      </div>`,
    });
  } else if (item.action.kind === "planned") {
    toast(`🚧 ${item.action.label}: 준비 중입니다.`, "info");
  }
}

export function setSearchOverlayFilter(categoryId) {
  activeFilter = SEARCH_FILTER_CATEGORIES.some((c) => c.id === categoryId) ? categoryId : "ALL";
  activeIdx = 0;
  const inp = typeof document !== "undefined" ? document.getElementById("search-overlay-input") : null;
  renderResults(inp ? inp.value : "");
}

export function initSearchOverlay(onNavigate, opts = {}) {
  if (typeof onNavigate === "function") onNavigateCallback = onNavigate;
  if (typeof opts.onOpenGoal === "function") onOpenGoalCallback = opts.onOpenGoal;
  if (typeof document === "undefined" || bound) return;

  const bg = document.getElementById("search-overlay-bg");
  const inp = document.getElementById("search-overlay-input");

  if (bg) {
    bg.addEventListener("click", (e) => {
      if (e.target === bg) closeSearchOverlay();
    });
  }

  if (inp) {
    inp.addEventListener("input", () => {
      activeIdx = 0;
      renderResults(inp.value);
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (currentResults.length) {
          activeIdx = (activeIdx + 1) % currentResults.length;
          renderResults(inp.value);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (currentResults.length) {
          activeIdx = (activeIdx - 1 + currentResults.length) % currentResults.length;
          renderResults(inp.value);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeResult(activeIdx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSearchOverlay();
      }
    });
  }

  bound = true;
}

export function isSearchOverlayOpen() {
  if (typeof document === "undefined") return false;
  const bg = document.getElementById("search-overlay-bg");
  return Boolean(bg && bg.classList.contains("open"));
}

export function openSearchOverlay(initialQuery = "", initialFilter = "ALL") {
  if (typeof document === "undefined") return;
  lastFocusEl = document.activeElement;
  const bg = document.getElementById("search-overlay-bg");
  const inp = document.getElementById("search-overlay-input");
  if (!bg) return;
  activeFilter = SEARCH_FILTER_CATEGORIES.some((c) => c.id === initialFilter) ? initialFilter : "ALL";
  bg.classList.add("open");
  bg.setAttribute("aria-hidden", "false");
  activeIdx = 0;
  if (inp) {
    inp.value = String(initialQuery || "");
    renderResults(inp.value);
    inp.focus();
  }
}

export function closeSearchOverlay() {
  if (typeof document === "undefined") return;
  const bg = document.getElementById("search-overlay-bg");
  if (bg) {
    bg.classList.remove("open");
    bg.setAttribute("aria-hidden", "true");
  }
  if (lastFocusEl && typeof lastFocusEl.focus === "function" && document.contains(lastFocusEl)) {
    lastFocusEl.focus();
    lastFocusEl = null;
  }
}
