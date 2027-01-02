/**
 * Life Board OS — Canonical Data Source Registry (STEP 03)
 *
 * Single Source of Truth (SSOT) metadata registry across all integrated Google Sheets & Docs.
 * - Strict allowlist: clients/servers may ONLY access registered `sourceKey` entries and
 *   explicitly declared `readableFields` / `writableFields`.
 * - Sensitive values (API tokens, private custom spreadsheet IDs) are never stored here;
 *   Apps Script resolves `spreadsheetIdProp` from private `PropertiesService.getScriptProperties()`.
 * - Formula columns (`formulaFields`) are strictly excluded from `writableFields`.
 */

export const REGISTRY_SCHEMA_VERSION = "1.0.0";
export const CANONICAL_TIMEZONE = "Asia/Seoul";

/**
 * Helper to construct a normalized DataSource definition with all 15 required metadata keys:
 * sourceKey, spreadsheetId, sheetId, sheetName, headerRow, dataStartRow, primaryKey,
 * columnMapping, readableFields, writableFields, formulaFields, schemaVersion,
 * timezone, lastSyncAt, enabled.
 */
function defineSource(def) {
  const columnMapping = Object.freeze({ ...(def.columnMapping || {}) });
  const formulaFields = Object.freeze([...(def.formulaFields || [])]);
  const formulaSet = new Set(formulaFields);

  const allCanonicalFields = Object.keys(columnMapping);
  const readableFields = Object.freeze(
    def.readableFields ? [...def.readableFields] : [...allCanonicalFields]
  );

  // Enforce invariant: formulaFields can NEVER appear in writableFields
  const rawWritable = def.readOnly
    ? []
    : def.writableFields
      ? [...def.writableFields]
      : allCanonicalFields.filter((f) => !formulaSet.has(f));

  const writableFields = Object.freeze(rawWritable.filter((f) => !formulaSet.has(f)));

  return Object.freeze({
    // 15 Required Data Source Registry Fields
    sourceKey: def.sourceKey,
    spreadsheetId: def.spreadsheetId || `prop:${def.spreadsheetIdProp}`,
    sheetId: def.sheetId ?? null,
    sheetName: def.sheetName,
    headerRow: def.headerRow ?? 1,
    dataStartRow: def.dataStartRow ?? ((def.headerRow ?? 1) + 1),
    primaryKey: def.primaryKey || "recordId",
    columnMapping,
    readableFields,
    writableFields,
    formulaFields,
    schemaVersion: def.schemaVersion || REGISTRY_SCHEMA_VERSION,
    timezone: def.timezone || CANONICAL_TIMEZONE,
    lastSyncAt: def.lastSyncAt ?? null,
    enabled: def.enabled !== false,

    // Additional operational metadata (non-sensitive)
    spreadsheetIdProp: def.spreadsheetIdProp,
    sheetTimezone: def.sheetTimezone || CANONICAL_TIMEZONE,
    domain: def.domain,
    kind: def.kind || "sheet", // "sheet" | "sheet_matrix" | "doc"
    readOnly: Boolean(def.readOnly),
    useMetadataTable: Boolean(def.useMetadataTable),
    legacySheetName: def.legacySheetName || null,
    fieldTypes: Object.freeze({ ...(def.fieldTypes || {}) }),
    description: def.description || "",
  });
}

export const DATA_SOURCES = Object.freeze([
  // =========================================================================
  // 1. Life Board Main DB (2027 만다라트 결산 템플릿 — 15 Core Tabs + 2 Scorecards)
  // =========================================================================
  defineSource({
    sourceKey: "goals",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1532777276,
    sheetName: "Goals",
    legacySheetName: "Goals",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "GoalID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      GoalID: "GoalID",
      Theme: "Theme",
      Quarter: "Quarter",
      InitialGoal_2027: "InitialGoal_2027",
      Action25: "Action25",
      ActualCount: "ActualCount",
      TargetCount: "TargetCount",
      Progress: "Progress",
      ActualLifeNote: "ActualLifeNote",
      UnexpectedDiscovery: "UnexpectedDiscovery",
      AvgSatisfaction: "AvgSatisfaction",
      Reward: "Reward",
      UpdatedAt: "UpdatedAt",
      SatisfactionCount: "SatisfactionCount",
      LastEmotion: "LastEmotion",
      ProgressMode: "ProgressMode",
    },
    formulaFields: [],
    fieldTypes: { ActualCount: "number", TargetCount: "number", Progress: "number", AvgSatisfaction: "number", SatisfactionCount: "number" },
    description: "2027 만다라트 64개 목표 정본",
  }),

  defineSource({
    sourceKey: "activities",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1036899172,
    sheetName: "Activities",
    legacySheetName: "Activities",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "ActID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      ActID: "ActID",
      ContentHash: "ContentHash",
      Date: "Date",
      Time: "Time",
      TimeSlot: "TimeSlot",
      Action: "Action",
      DurationMin: "DurationMin",
      Environment: "Environment",
      EnergyScore: "EnergyScore",
      Status: "Status",
      GoalID: "GoalID",
      Source: "Source",
      InboxID: "InboxID",
      Category: "Category",
      EmoID: "EmoID",
      MoodBefore: "MoodBefore",
      MoodAfter: "MoodAfter",
      Satisfaction: "Satisfaction",
      Theme: "Theme",
    },
    formulaFields: [],
    fieldTypes: { Date: "date", DurationMin: "number", EnergyScore: "number", Satisfaction: "number" },
    description: "활동 기록 로그",
  }),

  defineSource({
    sourceKey: "emotions",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 920709153,
    sheetName: "Emotions",
    legacySheetName: "Emotions",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "EmoID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      EmoID: "EmoID",
      ContentHash: "ContentHash",
      Date: "Date",
      Time: "Time",
      MoodBefore: "MoodBefore",
      MoodAfter: "MoodAfter",
      Satisfaction: "Satisfaction",
      Fatigue: "Fatigue",
      Thought: "Thought",
      ActID: "ActID",
      GoalID: "GoalID",
      ActivityAction: "ActivityAction",
      Category: "Category",
      Theme: "Theme",
    },
    formulaFields: [],
    fieldTypes: { Date: "date", Satisfaction: "number", Fatigue: "number" },
    description: "감정 기록 로그",
  }),

  defineSource({
    sourceKey: "interests",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1524980514,
    sheetName: "Interests",
    legacySheetName: "Interests",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "IntID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      IntID: "IntID",
      ContentHash: "ContentHash",
      Date: "Date",
      Type: "Type",
      TopicOrItem: "TopicOrItem",
      PlaceOrPerson: "PlaceOrPerson",
      Cost: "Cost",
      Satisfaction: "Satisfaction",
      Memo: "Memo",
      GoalID: "GoalID",
    },
    formulaFields: [],
    fieldTypes: { Date: "date", Cost: "number", Satisfaction: "number" },
    description: "관심사 및 경험 로그",
  }),

  defineSource({
    sourceKey: "projects",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 877760580,
    sheetName: "Projects",
    legacySheetName: "Projects",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "ProjID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      ProjID: "ProjID",
      ContentHash: "ContentHash",
      Area: "Area",
      Title: "Title",
      Owner: "Owner",
      Status: "Status",
      DueDate: "DueDate",
      GoalID: "GoalID",
      OutputURL: "OutputURL",
      UpdatedAt: "UpdatedAt",
    },
    formulaFields: [],
    fieldTypes: { DueDate: "date" },
    description: "프로젝트 관리",
  }),

  defineSource({
    sourceKey: "evidence",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1497432090,
    sheetName: "Evidence",
    legacySheetName: "Evidence",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "EvID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      EvID: "EvID",
      ContentHash: "ContentHash",
      Date: "Date",
      GoalID: "GoalID",
      EvidenceType: "EvidenceType",
      FileOrURL: "FileOrURL",
      Note: "Note",
      InboxID: "InboxID",
    },
    formulaFields: [],
    fieldTypes: { Date: "date" },
    description: "목표 달성 증거",
  }),

  defineSource({
    sourceKey: "insights",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1585138780,
    sheetName: "Insights",
    legacySheetName: "Insights",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "InsightID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      InsightID: "InsightID",
      PeriodType: "PeriodType",
      PeriodLabel: "PeriodLabel",
      TotalLogs: "TotalLogs",
      TopActivity: "TopActivity",
      BestMoodActivity: "BestMoodActivity",
      PeakTimeSlot: "PeakTimeSlot",
      StalledGoals: "StalledGoals",
      Summary: "Summary",
      GeneratedAt: "GeneratedAt",
    },
    formulaFields: [],
    fieldTypes: { TotalLogs: "number" },
    description: "주간/월간 인사이트 요약",
  }),

  defineSource({
    sourceKey: "yearbook",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1338968106,
    sheetName: "Yearbook",
    legacySheetName: "Yearbook",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      Section: "Section",
      Key: "Key",
      Value: "Value",
      ComparisonNote: "ComparisonNote",
      UpdatedAt: "UpdatedAt",
      Year: "Year",
    },
    formulaFields: [],
    description: "연간 결산(Yearbook) 항목",
  }),

  defineSource({
    sourceKey: "inbox",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 576532687,
    sheetName: "Inbox",
    legacySheetName: "Inbox",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "InboxID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      InboxID: "InboxID",
      ContentHash: "ContentHash",
      CreatedAt: "CreatedAt",
      RawText: "RawText",
      Source: "Source",
      Status: "Status",
      Routes: "Routes",
      ErrorMsg: "ErrorMsg",
    },
    formulaFields: [],
    description: "빠른 기록 원문 수신함",
  }),

  defineSource({
    sourceKey: "routing",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 337912190,
    sheetName: "Routing",
    legacySheetName: "Routing",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "RuleID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      RuleID: "RuleID",
      Category: "Category",
      Keywords: "Keywords",
      InternalSheet: "InternalSheet",
      ExternalSheetId: "ExternalSheetId",
      ExternalTab: "ExternalTab",
      SyncCalendar: "SyncCalendar",
      PrivacyLevel: "PrivacyLevel",
      RequireApproval: "RequireApproval",
      Active: "Active",
    },
    formulaFields: [],
    description: "인박스 자동 분류 라우팅 규칙",
  }),

  defineSource({
    sourceKey: "sync_log",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 544162973,
    sheetName: "Sync Log",
    legacySheetName: "Sync Log",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "LogID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      LogID: "LogID",
      Timestamp: "Timestamp",
      InboxID: "InboxID",
      Target: "Target",
      Status: "Status",
      Detail: "Detail",
    },
    formulaFields: [],
    description: "동기화 처리 로그",
  }),

  defineSource({
    sourceKey: "reflection",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1044500926,
    sheetName: "Reflection",
    legacySheetName: "Reflection",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "RefID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      RefID: "RefID",
      Year: "Year",
      EntryType: "EntryType",
      Key: "Key",
      Kw1: "Kw1",
      Kw2: "Kw2",
      Kw3: "Kw3",
      EventTitle: "EventTitle",
      Emotion: "Emotion",
      Category: "Category",
      Note: "Note",
      StorySentence: "StorySentence",
      UpdatedAt: "UpdatedAt",
    },
    formulaFields: [],
    description: "월말·영역별·TOP3·이야기 회고",
  }),

  defineSource({
    sourceKey: "vision_board",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 617399306,
    sheetName: "VisionBoard",
    legacySheetName: "VisionBoard",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "VisionID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      VisionID: "VisionID",
      Year: "Year",
      Version: "Version",
      KeepMe: "KeepMe",
      NewMe: "NewMe",
      TasteKeywordsJSON: "TasteKeywordsJSON",
      ReverseRoutinesJSON: "ReverseRoutinesJSON",
      NextHabitJSON: "NextHabitJSON",
      ChangeSummary: "ChangeSummary",
      ChangeReason: "ChangeReason",
      NextFocus: "NextFocus",
      IsLatest: "IsLatest",
      CreatedAt: "CreatedAt",
    },
    formulaFields: [],
    fieldTypes: { Version: "number" },
    description: "연도별 비전보드 버전 이력",
  }),

  defineSource({
    sourceKey: "vision_photos",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1504652080,
    sheetName: "VisionPhotos",
    legacySheetName: "VisionPhotos",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "ItemID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      ItemID: "ItemID",
      Year: "Year",
      ItemType: "ItemType",
      SlotOrDate: "SlotOrDate",
      TitleOrDesc: "TitleOrDesc",
      URLOrHabitDone: "URLOrHabitDone",
      Reason: "Reason",
      RepeatElement: "RepeatElement",
      DriveFileID: "DriveFileID",
      MoodOrTag: "MoodOrTag",
      UpdatedAt: "UpdatedAt",
    },
    formulaFields: [],
    description: "비전 사진 및 매일 한 줄 감사·습관 로그",
  }),

  defineSource({
    sourceKey: "me_tracking",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 543932410,
    sheetName: "MeTracking",
    legacySheetName: "MeTracking",
    domain: "life_board",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "Week",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      Week: "Week",
      PlanJSON: "PlanJSON",
      ChecksJSON: "ChecksJSON",
      Reward: "Reward",
      UpdatedAt: "UpdatedAt",
    },
    formulaFields: [],
    fieldTypes: { Week: "number" },
    description: "주간 Me-tracking 계획 및 체크",
  }),

  defineSource({
    sourceKey: "scorecard_2027",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1403636071,
    sheetName: "채점표_2027",
    legacySheetName: "채점표_2027",
    domain: "life_board",
    headerRow: 2,
    dataStartRow: 3,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      theme: "테마",
      goalTitle: "세부 목표",
      progressLabel: "진행률",
      evidenceType: "증거 종류",
      verdict: "판결",
      evidenceNote: "증거 메모·링크",
      score: "점수",
      moodNote: "기분 기록",
      reward: "완료 보상 / 소확행",
    },
    formulaFields: ["verdict", "score"],
    description: "메인 시트 2027 만다라트 채점표 (수식 열 보호)",
  }),

  defineSource({
    sourceKey: "scorecard_2026_main",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 1667001553,
    sheetName: "채점표_2026",
    legacySheetName: "채점표_2026",
    domain: "life_board",
    headerRow: 2,
    dataStartRow: 3,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    readOnly: true,
    columnMapping: {
      theme: "테마",
      goalTitle: "세부 목표",
      progressLabel: "진행률",
      evidenceType: "증거 종류",
      verdict: "판결",
      evidenceNote: "증거 메모·링크",
      score: "점수",
      moodNote: "기분 기록",
      reward: "완료 보상 / 소확행",
    },
    formulaFields: ["verdict", "score"],
    description: "메인 시트 내 2026 만다라트 아카이브 채점표 (읽기 전용)",
  }),

  // =========================================================================
  // 2. 건강 트래커 (건강 되찾기 습관 트래커 — 7 GRID Tabs, SSOT)
  // =========================================================================
  defineSource({
    sourceKey: "health.habits",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 0,
    sheetName: "습관 목록",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "habitId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      habitId: "습관 ID",
      habitName: "습관명",
      habitType: "유형",
      cycle: "주기",
      targetCount: "목표 횟수",
      identity: "정체성",
      anchorRoutine: "연결 루틴(앵커)",
      status: "진행 상태",
      cumulativeCount: "누적 달성",
      streakCount: "연속 달성",
      resilienceRate: "회복 탄력성",
    },
    formulaFields: ["cumulativeCount", "streakCount", "resilienceRate"],
    fieldTypes: { targetCount: "number", cumulativeCount: "number", streakCount: "number", resilienceRate: "number" },
    description: "건강 습관 목록 (누적/연속/회복탄력성 LET+VSTACK 수식 보호)",
  }),

  defineSource({
    sourceKey: "health.checkins",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 1,
    sheetName: "체크인 기록",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "checkinId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      checkinId: "기록 ID",
      date: "날짜",
      habitName: "습관명",
      status: "달성 여부",
      memo: "메모",
      periodBucket: "주차/월 구분",
    },
    formulaFields: ["periodBucket"],
    fieldTypes: { date: "date" },
    description: "수동 습관 체크인 기록 (주차/월 구분 ARRAYFORMULA 보호)",
  }),

  defineSource({
    sourceKey: "health.workout_auto_check",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 3,
    sheetName: "운동 자동 체크",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      date: "날짜",
      habitName: "습관명",
      status: "달성 여부",
      evidence: "근거",
      kneeRehabExercise: "무릎 재활 종목 (추가·삭제 가능)",
    },
    formulaFields: ["date", "habitName", "status", "evidence"],
    writableFields: ["kneeRehabExercise"],
    fieldTypes: { date: "date" },
    description: "운동 기록 기반 자동 습관 체크 (A~D열 ARRAYFORMULA(LET) 보호, F열 무릎 재활 종목만 수정 허용)",
  }),

  defineSource({
    sourceKey: "health.workouts",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 860093582,
    sheetName: "운동 기록",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      date: "날짜",
      dayOfWeek: "요일",
      workoutType: "운동 구분",
      exerciseName: "종목명",
      setNumber: "세트 번호",
      isWarmup: "웜업 여부",
      weightKg: "중량(kg)",
      reps: "횟수",
      durationMin: "시간(분)",
      distanceKm: "거리(km)",
      rpe: "RPE",
      totalVolumeKg: "총 볼륨(kg)",
      estimated1RmKg: "추정 1RM(kg)",
    },
    formulaFields: ["dayOfWeek", "totalVolumeKg", "estimated1RmKg"],
    fieldTypes: { date: "date", setNumber: "number", weightKg: "number", reps: "number", durationMin: "number", distanceKm: "number", rpe: "number", totalVolumeKg: "number", estimated1RmKg: "number" },
    description: "운동 기록 정본(SSOT 권고) — 요일·총 볼륨·추정 1RM ARRAYFORMULA 보호",
  }),

  defineSource({
    sourceKey: "health.split_routines",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 1351857378,
    sheetName: "분할 루틴",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      dayOfWeek: "요일",
      workoutType: "운동 구분",
      exerciseName: "종목명",
      bodyPart: "부위",
      targetSetsReps: "목표 세트×횟수",
      unit: "단위",
      equipmentType: "장비 유형",
      rehabAndProgressionRule: "무릎 재활 및 진행 규칙",
    },
    formulaFields: [],
    description: "요일별 분할 트레이닝 및 무릎 재활 루틴",
  }),

  defineSource({
    sourceKey: "health.body_condition",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 1452934604,
    sheetName: "체중 및 컨디션",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      date: "날짜",
      weightKg: "체중(kg)",
      weeklyStrengthDays: "주간 무산소 횟수",
      weeklyCardioDays: "주간 유산소 횟수",
      weeklyWorkoutMinutes: "주간 운동 시간(분)",
      kneeCondition: "무릎 상태",
      memo: "메모",
    },
    formulaFields: ["weeklyStrengthDays", "weeklyCardioDays", "weeklyWorkoutMinutes"],
    fieldTypes: { date: "date", weightKg: "number", weeklyStrengthDays: "number", weeklyCardioDays: "number", weeklyWorkoutMinutes: "number" },
    description: "체중·무릎 컨디션 기록 (주간 집계 MAP/LAMBDA 수식 보호)",
  }),

  defineSource({
    sourceKey: "health.environment",
    spreadsheetIdProp: "SPREADSHEET_ID_HEALTH",
    sheetId: 2,
    sheetName: "환경 설정",
    domain: "health",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "settingId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      settingId: "설정 ID",
      linkedHabitName: "연결 습관명",
      preparationStep: "준비 단계",
      isMaintained: "유지 여부",
    },
    formulaFields: [],
    description: "습관 실천을 위한 환경 설계 설정",
  }),

  // =========================================================================
  // 3. 재정 플래너 (월급 관리 예산 플래너 — 5 GRID Tabs)
  // =========================================================================
  defineSource({
    sourceKey: "finance.salary_settings",
    spreadsheetIdProp: "SPREADSHEET_ID_FINANCE",
    sheetId: 0,
    sheetName: "급여 및 설정",
    domain: "finance",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      salaryMonth: "급여월",
      payDay: "급여일",
      allocationRule: "조정 및 배정 규칙",
      netIncome: "실수령액",
      allocatedTotal: "배정 합계",
      unallocatedBalance: "미배정 잔액",
      status: "상태",
    },
    formulaFields: ["allocatedTotal", "unallocatedBalance"],
    fieldTypes: { netIncome: "number", allocatedTotal: "number", unallocatedBalance: "number" },
    description: "월별 급여 및 배정 규칙 (배정 합계·미배정 잔액 ARRAYFORMULA 보호)",
  }),

  defineSource({
    sourceKey: "finance.fixed_loans",
    spreadsheetIdProp: "SPREADSHEET_ID_FINANCE",
    sheetId: 1268609275,
    sheetName: "고정비 및 대출",
    domain: "finance",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      itemName: "항목명",
      category: "구분",
      dueDay: "납부일",
      cycle: "주기",
      monthlyAllocation: "월 배정액",
      openingBalance: "기초 잔액",
      minPayment: "최소 상환액",
      remainingBalance: "상환 후 잔액",
      autoTransferPriority: "자동이체 및 우선순위",
    },
    formulaFields: ["remainingBalance"],
    fieldTypes: { monthlyAllocation: "number", openingBalance: "number", minPayment: "number", remainingBalance: "number" },
    description: "고정비 및 대출 상환 목록 (상환 후 잔액 ARRAYFORMULA 보호)",
  }),

  defineSource({
    sourceKey: "finance.budgets",
    spreadsheetIdProp: "SPREADSHEET_ID_FINANCE",
    sheetId: 859627528,
    sheetName: "예산 항목",
    domain: "finance",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      budgetCategory: "예산 항목",
      majorGroup: "대분류",
      carryoverBalance: "이월 잔액",
      monthlyAllocation: "이번 달 배정액",
      totalAvailable: "총 가용 예산",
      monthlySpent: "이번 달 지출",
      remainingBudget: "남은 잔액",
      executionRate: "집행률",
    },
    formulaFields: ["totalAvailable", "monthlySpent", "remainingBudget", "executionRate"],
    fieldTypes: { carryoverBalance: "number", monthlyAllocation: "number", totalAvailable: "number", monthlySpent: "number", remainingBudget: "number", executionRate: "number" },
    description: "월별 예산 항목 및 집행률 (총 가용·지출·잔액·집행률 ARRAYFORMULA 보호)",
  }),

  defineSource({
    sourceKey: "finance.savings_goals",
    spreadsheetIdProp: "SPREADSHEET_ID_FINANCE",
    sheetId: 1181886500,
    sheetName: "저축 목표",
    domain: "finance",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      goalName: "목표명",
      targetAmount: "목표 금액",
      currentSaved: "현재 적립액",
      baseDate: "기준일",
      targetDate: "목표일",
      remainingMonths: "남은 기간(개월)",
      monthlyRequired: "이번 달 필요 적립금",
      achievementRate: "달성률",
    },
    formulaFields: ["remainingMonths", "monthlyRequired", "achievementRate"],
    fieldTypes: { targetAmount: "number", currentSaved: "number", baseDate: "date", targetDate: "date", remainingMonths: "number", monthlyRequired: "number", achievementRate: "number" },
    description: "저축 목표 (남은 기간·필요 적립금·달성률 ARRAYFORMULA 보호)",
  }),

  defineSource({
    sourceKey: "finance.expenses",
    spreadsheetIdProp: "SPREADSHEET_ID_FINANCE",
    sheetId: 1722895919,
    sheetName: "지출 내역",
    domain: "finance",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      date: "날짜",
      merchant: "사용처",
      memo: "메모",
      budgetCategory: "예산 항목",
      amount: "금액",
      paymentMethod: "결제 수단",
      status: "상태",
    },
    formulaFields: [],
    fieldTypes: { date: "date", amount: "number" },
    description: "일별 지출 거래 내역",
  }),

  // =========================================================================
  // 4. 의상 플래너 (유민의 출근·데이트 의상 플래너 — 2 GRID Tabs)
  // =========================================================================
  defineSource({
    sourceKey: "style.wardrobe",
    spreadsheetIdProp: "SPREADSHEET_ID_OUTFIT",
    sheetId: 0,
    sheetName: "옷장 목록",
    domain: "style",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      category: "카테고리",
      brand: "브랜드",
      itemName: "세부 품목",
      color: "색상",
      size: "사이즈",
      season: "계절",
      bodyFitNote: "체형 보완 핏",
      wearStatus: "착용 상태",
      careMethod: "세탁 관리법",
      saveForSpecial: "아껴 입기",
      lastWornDate: "마지막 착용일",
      nextWearableDate: "재착용 가능일",
      purchaseNotes: "구매처·비고",
    },
    formulaFields: ["nextWearableDate"],
    fieldTypes: { lastWornDate: "date", nextWearableDate: "date" },
    description: "보유 의류·신발·가방 인벤토리 (재착용 가능일 ARRAYFORMULA 보호)",
  }),

  defineSource({
    sourceKey: "style.outfit_7day",
    spreadsheetIdProp: "SPREADSHEET_ID_OUTFIT",
    sheetId: 1001,
    sheetName: "7일 코디 플래너",
    domain: "style",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    useMetadataTable: true,
    columnMapping: {
      date: "날짜",
      dayOfWeek: "요일",
      occasion: "자리 구분",
      scheduleActivity: "일정 및 활동",
      weatherForecast: "날씨 예보",
      temperature: "기온",
      outer: "아우터",
      top: "상의",
      bottom: "하의",
      shoes: "신발",
      bagAccessories: "가방 및 액세서리",
      stylingPoint: "체형 및 날씨 코디 포인트",
      outfitStatus: "코디 상태",
      duplicateStatusCheck: "중복 및 상태 점검",
    },
    formulaFields: ["duplicateStatusCheck"],
    fieldTypes: { date: "date" },
    description: "7일 출근·데이트 코디 플래너 (중복 및 상태 점검 ARRAYFORMULA+VLOOKUP 보호)",
  }),

  // =========================================================================
  // 5. 2026 만다라트 결산 템플릿 (독립 보관본 — 3 GRID Tabs)
  // =========================================================================
  defineSource({
    sourceKey: "mandalart2026.scorecard",
    spreadsheetIdProp: "SPREADSHEET_ID_MANDALART_2026",
    sheetId: 1876079712,
    sheetName: "채점표",
    domain: "mandalart_2026",
    headerRow: 3,
    dataStartRow: 4,
    primaryKey: "recordId",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      theme: "테마",
      goalTitle: "세부 목표",
      progressLabel: "진행률",
      evidenceType: "증거 종류",
      verdict: "판결",
      evidenceNote: "증거 메모·링크",
      score: "점수",
    },
    formulaFields: ["verdict", "score"],
    fieldTypes: { score: "number" },
    description: "2026 만다라트 채점표 (Row 3 헤더, Row 4 데이터 시작, 판결·점수 수식 보호)",
  }),

  defineSource({
    sourceKey: "mandalart2026.heatmap",
    spreadsheetIdProp: "SPREADSHEET_ID_MANDALART_2026",
    sheetId: 76077829,
    sheetName: "히트맵",
    domain: "mandalart_2026",
    kind: "sheet_matrix",
    headerRow: 4,
    dataStartRow: 5,
    primaryKey: "cellCoord",
    sheetTimezone: "America/Los_Angeles",
    readOnly: true,
    useMetadataTable: false,
    columnMapping: {
      cellCoord: "좌표",
      rowIndex: "행",
      colIndex: "열",
      label: "목표명",
      score: "점수",
    },
    formulaFields: ["label", "score"],
    writableFields: [],
    description: "2026 만다라트 9×9 수식 히트맵 (읽기 전용)",
  }),

  defineSource({
    sourceKey: "mandalart2026.summary",
    spreadsheetIdProp: "SPREADSHEET_ID_MANDALART_2026",
    sheetId: 1432819984,
    sheetName: "요약",
    domain: "mandalart_2026",
    kind: "sheet_matrix",
    headerRow: 9,
    dataStartRow: 10,
    primaryKey: "theme",
    sheetTimezone: "America/Los_Angeles",
    readOnly: true,
    useMetadataTable: false,
    columnMapping: {
      theme: "테마",
      avgRate: "평균 달성률",
      scoredCount: "채점",
      achievedCount: "달성",
      needsEvidenceCount: "증거 필요",
    },
    formulaFields: ["theme", "avgRate", "scoredCount", "achievedCount", "needsEvidenceCount"],
    writableFields: [],
    description: "2026 만다라트 결산 요약 (전체·테마별 수식 집계, 읽기 전용)",
  }),

  // =========================================================================
  // 6. 2027 갓생 마스터플랜 (Google Docs — 목표 후보 추출 및 검토 대기)
  // =========================================================================
  defineSource({
    sourceKey: "masterplan2027.goals",
    spreadsheetIdProp: "DOC_ID_MASTERPLAN_2027",
    sheetId: null,
    sheetName: "2027 갓생 마스터플랜 (Docs)",
    domain: "masterplan_2027",
    kind: "doc",
    headerRow: 0,
    dataStartRow: 1,
    primaryKey: "candidateId",
    sheetTimezone: "Asia/Seoul",
    readOnly: true,
    useMetadataTable: false,
    columnMapping: {
      candidateId: "candidateId",
      section: "section",
      rawText: "rawText",
      suggestedTheme: "suggestedTheme",
      matchedGoalId: "matchedGoalId",
      matchConfidence: "matchConfidence",
      reviewStatus: "reviewStatus",
      isTemplateSample: "isTemplateSample",
    },
    formulaFields: [],
    writableFields: [],
    description: "2027 갓생 마스터플랜 문서 목표 후보 추출 (미확정/템플릿 항목은 PENDING_REVIEW 유지)",
  }),

  // =========================================================================
  // 6.5 Productivity Vault (STEP 06) — 습관 목표 설정 (습관 목록 원본에 없는 확장 속성 전용)
  // =========================================================================
  defineSource({
    sourceKey: "productivity.habit_settings",
    spreadsheetIdProp: "SPREADSHEET_ID_MAIN",
    sheetId: 2027061,
    sheetName: "HabitSettings",
    domain: "productivity",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "SettingID",
    sheetTimezone: "America/Los_Angeles",
    useMetadataTable: true,
    columnMapping: {
      SettingID: "SettingID",
      HabitID: "HabitID",
      HabitName: "HabitName",
      StartDate: "StartDate",
      EndDate: "EndDate",
      FreqType: "FreqType",
      Weekdays: "Weekdays",
      TargetN: "TargetN",
      TargetQty: "TargetQty",
      TargetUnit: "TargetUnit",
      TargetMinutes: "TargetMinutes",
      Condition: "Condition",
      AutoRule: "AutoRule",
      RestWeekdays: "RestWeekdays",
      RestDates: "RestDates",
      Color: "Color",
      Icon: "Icon",
      HeatmapStyle: "HeatmapStyle",
      UpdatedAt: "UpdatedAt",
    },
    formulaFields: [],
    fieldTypes: { StartDate: "date", EndDate: "date", TargetN: "number", TargetQty: "number", TargetMinutes: "number" },
    description: "습관 목표 설정 확장 속성(시작/종료일·빈도·목표 수량·색상·아이콘·히트맵·자동 완료 조건). 원본 '습관 목록' 수식 열은 건드리지 않음",
  }),

  // =========================================================================
  // 7. 기존 중복 운동 원본 (비활성 · 대조 참고 전용 — 쓰기 차단)
  // =========================================================================
  defineSource({
    sourceKey: "legacy.workouts_deprecated",
    spreadsheetIdProp: "SPREADSHEET_ID_WORKOUT_LEGACY",
    sheetId: 0,
    sheetName: "운동 기록",
    domain: "legacy_archive",
    headerRow: 1,
    dataStartRow: 2,
    primaryKey: "recordId",
    sheetTimezone: "Etc/GMT",
    readOnly: true,
    enabled: false,
    useMetadataTable: false,
    columnMapping: {
      date: "날짜",
      dayOfWeek: "요일",
      workoutType: "운동 구분",
      exerciseName: "종목명",
      setNumber: "세트 번호",
      isWarmup: "웜업 여부",
      weightKg: "중량(kg)",
      reps: "횟수",
      durationMin: "시간(분)",
      distanceKm: "거리(km)",
      rpe: "RPE",
      totalVolumeKg: "총 볼륨(kg)",
      estimated1RmKg: "추정 1RM(kg)",
    },
    formulaFields: ["dayOfWeek", "totalVolumeKg", "estimated1RmKg"],
    writableFields: [],
    description: "중복 원본(근력·유산소 운동 기록) — 사용자 아카이브 결정 전까지 비활성·읽기/대조 참고 전용",
  }),
]);

const SOURCE_MAP = new Map(DATA_SOURCES.map((s) => [s.sourceKey, s]));
const LEGACY_SHEET_MAP = new Map(
  DATA_SOURCES.filter((s) => s.legacySheetName).map((s) => [s.legacySheetName, s.sourceKey])
);

export const ALLOWED_SOURCE_KEYS = Object.freeze(DATA_SOURCES.map((s) => s.sourceKey));

export function listDataSources({ domain = null, enabledOnly = false } = {}) {
  return DATA_SOURCES.filter((s) => {
    if (domain && s.domain !== domain) return false;
    if (enabledOnly && !s.enabled) return false;
    return true;
  });
}

export function getDataSource(sourceKey) {
  if (typeof sourceKey !== "string" || !sourceKey.trim()) return null;
  return SOURCE_MAP.get(sourceKey.trim()) || null;
}

export function resolveLegacySheetToSourceKey(sheetName) {
  if (typeof sheetName !== "string") return null;
  return LEGACY_SHEET_MAP.get(sheetName.trim()) || null;
}

/**
 * Security gate: rejects arbitrary spreadsheetId, sheetName, A1 ranges, or unregistered sources.
 */
export function assertAllowedSource(sourceKey, { requireWritable = false, allowDisabled = false } = {}) {
  const src = getDataSource(sourceKey);
  if (!src) {
    const err = new Error(`허용되지 않은 데이터 원본입니다: ${String(sourceKey || "")}`);
    err.code = "FORBIDDEN_SOURCE";
    err.status = 403;
    throw err;
  }
  if (!allowDisabled && !src.enabled) {
    const err = new Error(`비활성화된 데이터 원본입니다: ${src.sourceKey}`);
    err.code = "SOURCE_DISABLED";
    err.status = 403;
    throw err;
  }
  if (requireWritable && (src.readOnly || src.writableFields.length === 0)) {
    const err = new Error(`읽기 전용 데이터 원본에는 쓸 수 없습니다: ${src.sourceKey}`);
    err.code = "READ_ONLY_SOURCE";
    err.status = 403;
    throw err;
  }
  return src;
}

/**
 * Validates and sanitizes client-supplied payload fields against the registry allowlist.
 * Rejects formulaFields and unknown fields on write; filters to readableFields on read.
 */
export function validateWritePayload(sourceKey, data = {}) {
  const src = assertAllowedSource(sourceKey, { requireWritable: true });
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    const err = new Error("레코드 데이터는 객체(JSON object) 형식이어야 합니다.");
    err.code = "INVALID_PAYLOAD";
    err.status = 400;
    throw err;
  }

  const writableSet = new Set(src.writableFields);
  const formulaSet = new Set(src.formulaFields);
  const clean = {};
  const rejectedFields = [];
  const formulaViolations = [];

  for (const [key, value] of Object.entries(data)) {
    if (formulaSet.has(key)) {
      formulaViolations.push(key);
      continue;
    }
    if (!writableSet.has(key)) {
      rejectedFields.push(key);
      continue;
    }
    clean[key] = value;
  }

  if (formulaViolations.length > 0) {
    const err = new Error(`수식 열은 수정할 수 없습니다 (${src.sourceKey}): ${formulaViolations.join(", ")}`);
    err.code = "FORMULA_FIELD_PROTECTED";
    err.status = 400;
    throw err;
  }

  if (rejectedFields.length > 0) {
    const err = new Error(`허용되지 않은 필드입니다 (${src.sourceKey}): ${rejectedFields.join(", ")}`);
    err.code = "FORBIDDEN_FIELD";
    err.status = 400;
    throw err;
  }

  return clean;
}

/**
 * Projects a record object to only explicitly allowed readableFields + system metadata.
 */
export function projectReadableRecord(sourceKey, record = {}) {
  const src = assertAllowedSource(sourceKey, { allowDisabled: true });
  const out = {};
  for (const field of src.readableFields) {
    if (Object.prototype.hasOwnProperty.call(record, field)) {
      out[field] = record[field];
    } else {
      out[field] = "";
    }
  }
  return out;
}
