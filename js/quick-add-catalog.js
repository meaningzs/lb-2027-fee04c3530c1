/**
 * Life Board OS — Universal Quick Add 21-Category Catalog & Writer (STEP 05)
 *
 * Maps all 21 STEP 05 categories:
 *   활동, 할 일, 프로젝트, 일정, 습관, 운동, 식사, 체중, 컨디션, 지출, 수입,
 *   이체, 저축, 코디, 메모, 논문, 책, 감정, 사진, 회고, 목표.
 *
 * Strict Honesty & Integrity Rules:
 * - Implemented categories write to their REAL designated Data Source Registry sourceKey
 *   via `unifiedCreateRecord` (or `sendCapture` for legacy multi-route activity capture).
 * - Unimplemented categories (`meal`, `transfer`, `paper`, `book`) are explicitly marked
 *   `status: "planned"` and ALWAYS reject writes — zero fake localStorage saves.
 * - Every write carries an explicit `operationId` (idempotent duplicate protection) and
 *   returns undo metadata `{ sourceKey, recordId, version }` for Undo Banner rollback.
 */

import { getKoreanWeekday, encodeTaskEnvironment } from "./today-engine.js";
import { store } from "./state.js";
import { sendCapture } from "./sync.js";
import { unifiedArchiveRecord, unifiedCreateRecord } from "./unified-client.js";
import { genUUID, localDateStr, nowTimeStr } from "./utils.js";

export const QUICK_ADD_CATEGORIES = Object.freeze([
  { id: "activity", label: "활동", icon: "✨", group: "핵심", status: "ready", sourceKey: "activities", sourceLabel: "Activities + Emotions + Inbox" },
  { id: "task", label: "할 일", icon: "✅", group: "핵심", status: "ready", sourceKey: "activities", sourceLabel: "Activities (할 일 · Status=todo)" },
  { id: "project", label: "프로젝트", icon: "🗂️", group: "계획", status: "ready", sourceKey: "projects", sourceLabel: "Projects" },
  { id: "schedule", label: "일정", icon: "📅", group: "계획", status: "ready", sourceKey: "activities", sourceLabel: "Activities (일정 · Status=scheduled)" },
  { id: "habit", label: "습관", icon: "🌱", group: "건강", status: "ready", sourceKey: "health.checkins", sourceLabel: "건강 트래커 · 체크인 기록" },
  { id: "workout", label: "운동", icon: "🏋️", group: "건강", status: "ready", sourceKey: "health.workouts", sourceLabel: "건강 트래커 · 운동 기록" },
  { id: "meal", label: "식사", icon: "🍽️", group: "건강", status: "planned", sourceKey: null, sourceLabel: "Nutrition Tracker (준비 중)", plannedReason: "식단·영양 원본 시트와 Nutrition Tracker 모듈은 다음 단계에서 구현 예정입니다. 가짜 저장을 하지 않습니다." },
  { id: "weight", label: "체중", icon: "⚖️", group: "건강", status: "ready", sourceKey: "health.body_condition", sourceLabel: "건강 트래커 · 체중 및 컨디션" },
  { id: "condition", label: "컨디션", icon: "🩺", group: "건강", status: "ready", sourceKey: "health.body_condition", sourceLabel: "건강 트래커 · 체중 및 컨디션" },
  { id: "expense", label: "지출", icon: "💸", group: "재정", status: "ready", sourceKey: "finance.expenses", sourceLabel: "재정 플래너 · 지출 내역" },
  { id: "income", label: "수입", icon: "💰", group: "재정", status: "ready", sourceKey: "finance.salary_settings", sourceLabel: "재정 플래너 · 급여 및 설정" },
  { id: "transfer", label: "이체", icon: "🔁", group: "재정", status: "planned", sourceKey: null, sourceLabel: "Finance OS 계좌·이체 (준비 중)", plannedReason: "계좌 간 이체 전용 원본 시트는 현재 재정 플래너 5탭에 없어 다음 Finance OS 단계에서 구현 예정입니다. 가짜 저장을 하지 않습니다." },
  { id: "savings", label: "저축", icon: "🏦", group: "재정", status: "ready", sourceKey: "finance.savings_goals", sourceLabel: "재정 플래너 · 저축 목표" },
  { id: "outfit", label: "코디", icon: "👗", group: "생활", status: "ready", sourceKey: "style.outfit_7day", sourceLabel: "의상 플래너 · 7일 코디 플래너" },
  { id: "memo", label: "메모", icon: "📝", group: "지식", status: "ready", sourceKey: "inbox", sourceLabel: "Inbox (빠른 메모)" },
  { id: "paper", label: "논문", icon: "📄", group: "지식", status: "planned", sourceKey: null, sourceLabel: "Academic OS · 논문 DB (준비 중)", plannedReason: "논문 메타데이터·DOI·읽기 상태 전용 원본은 Academic OS 단계에서 구현 예정입니다. 가짜 저장을 하지 않습니다." },
  { id: "book", label: "책", icon: "📚", group: "지식", status: "planned", sourceKey: null, sourceLabel: "Reading / Knowledge OS (준비 중)", plannedReason: "도서 목록·독서 진도 전용 원본은 Knowledge OS 단계에서 구현 예정입니다. 가짜 저장을 하지 않습니다." },
  { id: "emotion", label: "감정", icon: "💛", group: "나", status: "ready", sourceKey: "emotions", sourceLabel: "Emotions" },
  { id: "photo", label: "사진", icon: "📷", group: "나", status: "ready", sourceKey: "vision_photos", sourceLabel: "VisionPhotos (URL·메모 기록 / 파일 업로드는 비전보드)" },
  { id: "reflection", label: "회고", icon: "🪞", group: "나", status: "ready", sourceKey: "reflection", sourceLabel: "Reflection (DAILY)" },
  { id: "goal", label: "목표", icon: "🎯", group: "계획", status: "ready", sourceKey: "goals", sourceLabel: "Goals (만다라트)" },
]);

export function getQuickAddCategory(categoryId) {
  return QUICK_ADD_CATEGORIES.find((c) => c.id === categoryId) || QUICK_ADD_CATEGORIES[0];
}

function getTimeSlotLabel(timeStr) {
  const h = Number(String(timeStr || "12:00").split(":")[0]);
  if (h >= 6 && h < 12) return "아침(06~12)";
  if (h >= 12 && h < 18) return "오후(12~18)";
  if (h >= 18 && h < 24) return "저녁(18~24)";
  return "새벽(00~06)";
}

/**
 * Validates and builds the real source write descriptor for a Quick Add submission.
 * Returns `{ ok: false, planned?: true, error }` on invalid or unimplemented categories.
 */
export function buildQuickAddPayload(categoryId, input = {}, opts = {}) {
  const cat = getQuickAddCategory(categoryId);
  if (!cat) return { ok: false, error: "알 수 없는 카테고리입니다." };
  if (cat.status !== "ready") {
    return {
      ok: false,
      planned: true,
      category: cat,
      error: `${cat.label} 카테고리는 준비 중입니다. (${cat.plannedReason})`,
    };
  }

  const tz = opts.timezone || "Asia/Seoul";
  const today = localDateStr(new Date(), tz);
  const nowTime = nowTimeStr(new Date(), tz);
  const date = String(input.date || today).trim().slice(0, 10) || today;
  const time = String(input.time || nowTime).trim() || nowTime;
  const nowIso = new Date().toISOString();

  switch (cat.id) {
    case "activity": {
      const text = String(input.text || "").trim();
      if (!text) return { ok: false, error: "활동 내용을 입력해주세요." };
      const durationMin = Math.max(0, Math.min(1440, Math.round(Number(input.durationMin || 0))));
      return {
        ok: true,
        mode: "legacy_capture",
        sourceKey: "activities",
        category: cat,
        text: durationMin > 0 && !/\d+\s*분/.test(text) ? `${text} ${durationMin}분` : text,
        meta: {
          theme: String(input.theme || ""),
          moodAfter: String(input.mood || "😌 잔잔·평온"),
          satisfaction: Math.min(5, Math.max(1, Number(input.sat || 4))),
          thought: text,
          date,
          time,
          ...(durationMin > 0 ? { durationMin } : {}),
        },
      };
    }

    case "task": {
      const title = String(input.title || input.text || "").trim();
      if (!title) return { ok: false, error: "할 일 제목을 입력해주세요." };
      const durationMin = Math.max(0, Math.min(1440, Math.round(Number(input.durationMin || 0))));
      const actId = `TASK-${genUUID().slice(0, 8)}`;
      const env = encodeTaskEnvironment({
        role: input.role || input.theme || "개인",
        project: input.project || "",
        priority: input.priority || "보통",
      });
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "activities",
        category: cat,
        pinToTop3: Boolean(input.pinToTop3),
        top3ItemId: `act:${actId}`,
        data: {
          ActID: actId,
          Date: date,
          Time: time,
          TimeSlot: getTimeSlotLabel(time),
          Action: title,
          DurationMin: durationMin,
          Environment: env,
          Status: "todo",
          GoalID: String(input.goalId || ""),
          Source: "QuickTask",
          Category: "할 일",
          Theme: String(input.theme || input.role || "루틴"),
        },
      };
    }

    case "project": {
      const title = String(input.title || "").trim();
      if (!title) return { ok: false, error: "프로젝트 이름을 입력해주세요." };
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "projects",
        category: cat,
        data: {
          ProjID: `PRJ-${genUUID().slice(0, 8)}`,
          Area: String(input.area || "개인").trim(),
          Title: title,
          Owner: String(input.owner || "ME").trim(),
          Status: String(input.status || "Active").trim(),
          DueDate: String(input.dueDate || date).slice(0, 10),
          GoalID: String(input.goalId || ""),
          OutputURL: String(input.outputUrl || "").trim(),
          UpdatedAt: date,
        },
      };
    }

    case "schedule": {
      const title = String(input.title || "").trim();
      if (!title) return { ok: false, error: "일정 제목을 입력해주세요." };
      const durationMin = Math.max(0, Math.min(1440, Math.round(Number(input.durationMin || 60))));
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "activities",
        category: cat,
        data: {
          ActID: `SCH-${genUUID().slice(0, 8)}`,
          Date: date,
          Time: time,
          TimeSlot: getTimeSlotLabel(time),
          Action: title,
          DurationMin: durationMin,
          Environment: encodeTaskEnvironment({
            role: input.theme || "일정",
            location: input.location || "",
            priority: "보통",
          }),
          Status: "scheduled",
          GoalID: String(input.goalId || ""),
          Source: "QuickSchedule",
          Category: "일정",
          Theme: String(input.theme || "일정"),
        },
      };
    }

    case "habit": {
      const habitName = String(input.habitName || "").trim();
      if (!habitName) return { ok: false, error: "체크인할 습관을 선택하거나 입력해주세요." };
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "health.checkins",
        category: cat,
        data: {
          checkinId: `CHK-${genUUID().slice(0, 8)}`,
          date,
          habitName,
          status: String(input.status || "달성"),
          memo: String(input.memo || "").trim(),
        },
      };
    }

    case "workout": {
      const exerciseName = String(input.exerciseName || "").trim();
      if (!exerciseName) return { ok: false, error: "운동 종목명을 입력해주세요." };
      const data = {
        date,
        workoutType: String(input.workoutType || "무산소"),
        exerciseName,
        setNumber: Math.max(1, Math.round(Number(input.setNumber || 1))),
        isWarmup: input.isWarmup === "Y" ? "Y" : "N",
      };
      if (input.weightKg !== "" && input.weightKg !== undefined && Number.isFinite(Number(input.weightKg))) {
        data.weightKg = Number(input.weightKg);
      }
      if (input.reps !== "" && input.reps !== undefined && Number.isFinite(Number(input.reps))) {
        data.reps = Math.round(Number(input.reps));
      }
      if (input.durationMin !== "" && input.durationMin !== undefined && Number(input.durationMin) > 0) {
        data.durationMin = Math.round(Number(input.durationMin));
      }
      if (input.distanceKm !== "" && input.distanceKm !== undefined && Number(input.distanceKm) > 0) {
        data.distanceKm = Number(input.distanceKm);
      }
      if (input.rpe !== "" && input.rpe !== undefined && Number.isFinite(Number(input.rpe))) {
        data.rpe = Math.min(10, Math.max(1, Number(input.rpe)));
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "health.workouts",
        category: cat,
        data,
      };
    }

    case "weight": {
      const weightKg = Number(input.weightKg);
      if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 300) {
        return { ok: false, error: "유효한 체중(kg)을 입력해주세요." };
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "health.body_condition",
        category: cat,
        data: {
          date,
          weightKg,
          kneeCondition: String(input.kneeCondition || "").trim(),
          memo: String(input.memo || "").trim(),
        },
      };
    }

    case "condition": {
      const kneeCondition = String(input.kneeCondition || "").trim();
      const memo = String(input.memo || "").trim();
      if (!kneeCondition && !memo) {
        return { ok: false, error: "컨디션 상태 또는 메모를 입력해주세요." };
      }
      const data = {
        date,
        kneeCondition: kneeCondition || "보통",
        memo,
      };
      if (input.weightKg !== "" && input.weightKg !== undefined && Number(input.weightKg) > 0) {
        data.weightKg = Number(input.weightKg);
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "health.body_condition",
        category: cat,
        data,
      };
    }

    case "expense": {
      const merchant = String(input.merchant || "").trim();
      const amount = Number(input.amount);
      if (!merchant) return { ok: false, error: "지출처(사용처)를 입력해주세요." };
      if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "유효한 지출 금액을 입력해주세요." };
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "finance.expenses",
        category: cat,
        data: {
          date,
          merchant,
          memo: String(input.memo || "").trim(),
          budgetCategory: String(input.budgetCategory || "식비").trim(),
          amount: Math.round(amount),
          paymentMethod: String(input.paymentMethod || "체크카드").trim(),
          status: String(input.status || "확정").trim(),
        },
      };
    }

    case "income": {
      const netIncome = Number(input.netIncome);
      const salaryMonth = String(input.salaryMonth || date.slice(0, 7)).trim();
      if (!Number.isFinite(netIncome) || netIncome <= 0) {
        return { ok: false, error: "유효한 수입 금액을 입력해주세요." };
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "finance.salary_settings",
        category: cat,
        data: {
          salaryMonth,
          payDay: String(input.payDay || "25일").trim(),
          allocationRule: String(input.allocationRule || "수입 기록").trim(),
          netIncome: Math.round(netIncome),
          status: String(input.status || "진행 중").trim(),
        },
      };
    }

    case "savings": {
      const goalName = String(input.goalName || "").trim();
      const targetAmount = Number(input.targetAmount);
      const currentSaved = Number(input.currentSaved || 0);
      if (!goalName) return { ok: false, error: "저축 목표명을 입력해주세요." };
      if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
        return { ok: false, error: "유효한 목표 금액을 입력해주세요." };
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "finance.savings_goals",
        category: cat,
        data: {
          goalName,
          targetAmount: Math.round(targetAmount),
          currentSaved: Math.max(0, Math.round(currentSaved)),
          baseDate: date,
          targetDate: String(input.targetDate || `${date.slice(0, 4)}-12-31`).slice(0, 10),
        },
      };
    }

    case "outfit": {
      const top = String(input.top || "").trim();
      const bottom = String(input.bottom || "").trim();
      const outer = String(input.outer || "").trim();
      if (!top && !bottom && !outer) {
        return { ok: false, error: "상의·하의·아우터 중 하나 이상 입력해주세요." };
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "style.outfit_7day",
        category: cat,
        data: {
          date,
          dayOfWeek: getKoreanWeekday(date),
          occasion: String(input.occasion || "출근").trim(),
          scheduleActivity: String(input.scheduleActivity || "").trim(),
          weatherForecast: String(input.weatherForecast || "").trim(),
          temperature: String(input.temperature || "").trim(),
          outer,
          top,
          bottom,
          shoes: String(input.shoes || "").trim(),
          bagAccessories: String(input.bagAccessories || "").trim(),
          stylingPoint: String(input.stylingPoint || "").trim(),
          outfitStatus: String(input.outfitStatus || "확정").trim(),
        },
      };
    }

    case "memo": {
      const rawText = String(input.rawText || input.text || "").trim();
      if (!rawText) return { ok: false, error: "메모 내용을 입력해주세요." };
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "inbox",
        category: cat,
        data: {
          InboxID: `MEMO-${genUUID().slice(0, 8)}`,
          CreatedAt: nowIso,
          RawText: rawText,
          Source: "QuickMemo",
          Status: "MEMO",
          Routes: "Inbox",
        },
      };
    }

    case "emotion": {
      const moodAfter = String(input.mood || "").trim();
      const thought = String(input.thought || "").trim();
      if (!moodAfter && !thought) return { ok: false, error: "감정 또는 생각을 입력해주세요." };
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "emotions",
        category: cat,
        data: {
          EmoID: `EMO-${genUUID().slice(0, 8)}`,
          Date: date,
          Time: time,
          MoodAfter: moodAfter || "😌 잔잔·평온",
          Satisfaction: Math.min(5, Math.max(1, Number(input.sat || 4))),
          Fatigue: Math.min(5, Math.max(1, Number(input.fatigue || 2))),
          Thought: thought,
          Category: String(input.theme || "감정"),
          Theme: String(input.theme || "내면"),
        },
      };
    }

    case "photo": {
      const title = String(input.title || "").trim();
      const url = String(input.url || "").trim();
      if (!title) return { ok: false, error: "사진 제목이나 설명을 입력해주세요." };
      if (url && !/^https?:\/\//i.test(url)) {
        return { ok: false, error: "사진 URL은 http:// 또는 https://로 시작해야 합니다." };
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "vision_photos",
        category: cat,
        data: {
          ItemID: `VP-${genUUID().slice(0, 8)}`,
          Year: date.slice(0, 4),
          ItemType: "PHOTO",
          SlotOrDate: date,
          TitleOrDesc: title,
          URLOrHabitDone: url,
          Reason: String(input.reason || "").trim(),
          MoodOrTag: String(input.tag || "").trim(),
          UpdatedAt: nowIso,
        },
      };
    }

    case "reflection": {
      const note = String(input.note || "").trim();
      const sentence = String(input.storySentence || "").trim();
      const kw1 = String(input.kw1 || "").trim();
      if (!note && !sentence && !kw1) {
        return { ok: false, error: "키워드, 회고 내용 또는 한 문장을 입력해주세요." };
      }
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "reflection",
        category: cat,
        data: {
          RefID: `REF-${genUUID().slice(0, 8)}`,
          Year: date.slice(0, 4),
          EntryType: "DAILY",
          Key: date,
          Kw1: kw1,
          Kw2: String(input.kw2 || "").trim(),
          Kw3: String(input.kw3 || "").trim(),
          EventTitle: String(input.eventTitle || `${date} 하루 회고`).trim(),
          Emotion: String(input.emotion || "").trim(),
          Category: "하루 회고",
          Note: note,
          StorySentence: sentence,
          UpdatedAt: nowIso,
        },
      };
    }

    case "goal": {
      const title = String(input.title || "").trim();
      const theme = String(input.theme || "자기계발").trim();
      if (!title) return { ok: false, error: "목표 내용을 입력해주세요." };
      const targetCount = Math.max(1, Math.round(Number(input.targetCount || 10)));
      return {
        ok: true,
        mode: "unified_create",
        sourceKey: "goals",
        category: cat,
        data: {
          GoalID: `G-${genUUID().slice(0, 8)}`,
          Theme: theme,
          Quarter: String(input.quarter || "Q1"),
          InitialGoal_2027: title,
          Action25: String(input.action25 || "").trim(),
          ActualCount: 0,
          TargetCount: targetCount,
          Progress: 0,
          ActualLifeNote: String(input.note || "").trim(),
          Reward: String(input.reward || "").trim(),
          UpdatedAt: date,
          ProgressMode: "AUTO",
        },
      };
    }

    default:
      return { ok: false, error: "지원하지 않는 카테고리입니다." };
  }
}

/**
 * Executes a validated Quick Add write against the real designated source.
 * Supports explicit `operationId` for duplicate-save prevention & returns undo handle.
 */
export async function executeQuickAdd(categoryId, input = {}, opts = {}) {
  const storeInstance = opts.storeInstance || store;
  const tz = (storeInstance.getState().prefs && storeInstance.getState().prefs.timezone) || "Asia/Seoul";
  const built = buildQuickAddPayload(categoryId, input, { timezone: tz });
  if (!built.ok) return built;

  const operationId = opts.operationId || genUUID();

  if (built.mode === "legacy_capture") {
    storeInstance.addRecentInput(built.meta.thought || built.text, built.meta.theme || "");
    const cap = await sendCapture(built.text, "QuickSheet", built.meta, operationId, opts);
    return {
      ok: Boolean(cap && cap.ok),
      duplicated: Boolean(cap && cap.res && cap.res.duplicated),
      queued: Boolean(cap && cap.queued),
      sourceKey: "activities",
      category: built.category,
      operationId,
      result: cap,
      canUndo: false,
      error: cap && cap.error ? cap.error : undefined,
    };
  }

  const res = await unifiedCreateRecord(built.sourceKey, built.data, {
    ...opts,
    storeInstance,
    operationId,
  });

  if (built.pinToTop3 && built.top3ItemId && typeof storeInstance.togglePinTop3 === "function") {
    const curPins = storeInstance.getState().prefs.pinnedTop3Ids || [];
    if (!curPins.includes(built.top3ItemId) && curPins.length < 3) {
      storeInstance.togglePinTop3(built.top3ItemId);
    }
  }

  const summaryText =
    built.data.Action ||
    built.data.Title ||
    built.data.exerciseName ||
    built.data.merchant ||
    built.data.RawText ||
    built.data.InitialGoal_2027 ||
    built.data.goalName ||
    built.data.habitName ||
    built.data.TitleOrDesc ||
    built.category.label;
  storeInstance.addRecentInput(String(summaryText).slice(0, 60), built.category.label);

  return {
    ok: true,
    duplicated: Boolean(res && res.idempotentReplay),
    sourceKey: built.sourceKey,
    category: built.category,
    operationId,
    record: res && res.record ? res.record : null,
    canUndo: Boolean(res && res.record && res.record.recordId),
    undo:
      res && res.record && res.record.recordId
        ? () =>
            unifiedArchiveRecord(built.sourceKey, res.record.recordId, {
              ...opts,
              storeInstance,
              expectedVersion: res.record.version,
            })
        : null,
  };
}
