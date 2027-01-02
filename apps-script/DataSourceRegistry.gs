/**
 * Life Board OS — Server-Side Data Source Registry (Google Apps Script, V8)
 *
 * Security & Governance Rules:
 * - Clients can NEVER pass arbitrary spreadsheetId, sheetName, or A1 ranges.
 * - All spreadsheet/document IDs and API tokens are loaded from private Script Properties:
 *     LIFE_BOARD_TOKEN
 *     SPREADSHEET_ID_MAIN
 *     SPREADSHEET_ID_HEALTH
 *     SPREADSHEET_ID_FINANCE
 *     SPREADSHEET_ID_OUTFIT
 *     SPREADSHEET_ID_MANDALART_2026
 *     SPREADSHEET_ID_WORKOUT_LEGACY (optional read-only comparison reference)
 *     DOC_ID_MASTERPLAN_2027
 * - Formula columns (`formulaFields`) are strictly excluded from `writableFields`.
 */

var LB_SCHEMA_VERSION = "1.0.0";
var LB_CANONICAL_TZ = "Asia/Seoul";
var LB_META_SHEET_NAME = "_LB_RECORD_META";
var LB_OP_LOG_SHEET_NAME = "_LB_OP_LOG";
var LB_SYNC_STATE_PROP_PREFIX = "LB_LAST_SYNC_";

function lbDefineSource_(def) {
  var mapping = def.columnMapping || {};
  var formulaFields = (def.formulaFields || []).slice();
  var formulaMap = {};
  for (var i = 0; i < formulaFields.length; i++) formulaMap[formulaFields[i]] = true;

  var allFields = Object.keys(mapping);
  var readableFields = def.readableFields ? def.readableFields.slice() : allFields.slice();

  var rawWritable = def.readOnly
    ? []
    : def.writableFields
      ? def.writableFields.slice()
      : allFields.filter(function (f) { return !formulaMap[f]; });

  var writableFields = rawWritable.filter(function (f) { return !formulaMap[f]; });

  return {
    sourceKey: def.sourceKey,
    spreadsheetIdProp: def.spreadsheetIdProp,
    spreadsheetId: null, // Resolved dynamically from private Script Properties
    sheetId: def.sheetId !== undefined ? def.sheetId : null,
    sheetName: def.sheetName,
    headerRow: def.headerRow !== undefined ? def.headerRow : 1,
    dataStartRow: def.dataStartRow !== undefined ? def.dataStartRow : (def.headerRow || 1) + 1,
    primaryKey: def.primaryKey || "recordId",
    columnMapping: mapping,
    readableFields: readableFields,
    writableFields: writableFields,
    formulaFields: formulaFields,
    schemaVersion: def.schemaVersion || LB_SCHEMA_VERSION,
    timezone: def.timezone || LB_CANONICAL_TZ,
    sheetTimezone: def.sheetTimezone || LB_CANONICAL_TZ,
    lastSyncAt: null,
    enabled: def.enabled !== false,
    domain: def.domain,
    kind: def.kind || "sheet",
    readOnly: Boolean(def.readOnly),
    useMetadataTable: Boolean(def.useMetadataTable),
    legacySheetName: def.legacySheetName || null,
    fieldTypes: def.fieldTypes || {},
    description: def.description || "",
  };
}

function lbBuildRegistryList_() {
  return [
    // --- 1. Life Board Main DB (15 core tabs + 2 scorecards) ---
    lbDefineSource_({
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
        GoalID: "GoalID", Theme: "Theme", Quarter: "Quarter", InitialGoal_2027: "InitialGoal_2027",
        Action25: "Action25", ActualCount: "ActualCount", TargetCount: "TargetCount", Progress: "Progress",
        ActualLifeNote: "ActualLifeNote", UnexpectedDiscovery: "UnexpectedDiscovery", AvgSatisfaction: "AvgSatisfaction",
        Reward: "Reward", UpdatedAt: "UpdatedAt", SatisfactionCount: "SatisfactionCount", LastEmotion: "LastEmotion",
        ProgressMode: "ProgressMode"
      },
      formulaFields: [],
      fieldTypes: { ActualCount: "number", TargetCount: "number", Progress: "number", AvgSatisfaction: "number", SatisfactionCount: "number" }
    }),
    lbDefineSource_({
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
        ActID: "ActID", ContentHash: "ContentHash", Date: "Date", Time: "Time", TimeSlot: "TimeSlot",
        Action: "Action", DurationMin: "DurationMin", Environment: "Environment", EnergyScore: "EnergyScore",
        Status: "Status", GoalID: "GoalID", Source: "Source", InboxID: "InboxID", Category: "Category",
        EmoID: "EmoID", MoodBefore: "MoodBefore", MoodAfter: "MoodAfter", Satisfaction: "Satisfaction", Theme: "Theme"
      },
      formulaFields: [],
      fieldTypes: { Date: "date", DurationMin: "number", EnergyScore: "number", Satisfaction: "number" }
    }),
    lbDefineSource_({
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
        EmoID: "EmoID", ContentHash: "ContentHash", Date: "Date", Time: "Time", MoodBefore: "MoodBefore",
        MoodAfter: "MoodAfter", Satisfaction: "Satisfaction", Fatigue: "Fatigue", Thought: "Thought",
        ActID: "ActID", GoalID: "GoalID", ActivityAction: "ActivityAction", Category: "Category", Theme: "Theme"
      },
      formulaFields: [],
      fieldTypes: { Date: "date", Satisfaction: "number", Fatigue: "number" }
    }),
    lbDefineSource_({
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
        IntID: "IntID", ContentHash: "ContentHash", Date: "Date", Type: "Type", TopicOrItem: "TopicOrItem",
        PlaceOrPerson: "PlaceOrPerson", Cost: "Cost", Satisfaction: "Satisfaction", Memo: "Memo", GoalID: "GoalID"
      },
      formulaFields: [],
      fieldTypes: { Date: "date", Cost: "number", Satisfaction: "number" }
    }),
    lbDefineSource_({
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
        ProjID: "ProjID", ContentHash: "ContentHash", Area: "Area", Title: "Title", Owner: "Owner",
        Status: "Status", DueDate: "DueDate", GoalID: "GoalID", OutputURL: "OutputURL", UpdatedAt: "UpdatedAt"
      },
      formulaFields: [],
      fieldTypes: { DueDate: "date" }
    }),
    lbDefineSource_({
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
        EvID: "EvID", ContentHash: "ContentHash", Date: "Date", GoalID: "GoalID",
        EvidenceType: "EvidenceType", FileOrURL: "FileOrURL", Note: "Note", InboxID: "InboxID"
      },
      formulaFields: [],
      fieldTypes: { Date: "date" }
    }),
    lbDefineSource_({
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
        InsightID: "InsightID", PeriodType: "PeriodType", PeriodLabel: "PeriodLabel", TotalLogs: "TotalLogs",
        TopActivity: "TopActivity", BestMoodActivity: "BestMoodActivity", PeakTimeSlot: "PeakTimeSlot",
        StalledGoals: "StalledGoals", Summary: "Summary", GeneratedAt: "GeneratedAt"
      },
      formulaFields: [],
      fieldTypes: { TotalLogs: "number" }
    }),
    lbDefineSource_({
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
        Section: "Section", Key: "Key", Value: "Value", ComparisonNote: "ComparisonNote", UpdatedAt: "UpdatedAt", Year: "Year"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        InboxID: "InboxID", ContentHash: "ContentHash", CreatedAt: "CreatedAt", RawText: "RawText",
        Source: "Source", Status: "Status", Routes: "Routes", ErrorMsg: "ErrorMsg"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        RuleID: "RuleID", Category: "Category", Keywords: "Keywords", InternalSheet: "InternalSheet",
        ExternalSheetId: "ExternalSheetId", ExternalTab: "ExternalTab", SyncCalendar: "SyncCalendar",
        PrivacyLevel: "PrivacyLevel", RequireApproval: "RequireApproval", Active: "Active"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        LogID: "LogID", Timestamp: "Timestamp", InboxID: "InboxID", Target: "Target", Status: "Status", Detail: "Detail"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        RefID: "RefID", Year: "Year", EntryType: "EntryType", Key: "Key", Kw1: "Kw1", Kw2: "Kw2", Kw3: "Kw3",
        EventTitle: "EventTitle", Emotion: "Emotion", Category: "Category", Note: "Note", StorySentence: "StorySentence", UpdatedAt: "UpdatedAt"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        VisionID: "VisionID", Year: "Year", Version: "Version", KeepMe: "KeepMe", NewMe: "NewMe",
        TasteKeywordsJSON: "TasteKeywordsJSON", ReverseRoutinesJSON: "ReverseRoutinesJSON", NextHabitJSON: "NextHabitJSON",
        ChangeSummary: "ChangeSummary", ChangeReason: "ChangeReason", NextFocus: "NextFocus", IsLatest: "IsLatest", CreatedAt: "CreatedAt"
      },
      formulaFields: [],
      fieldTypes: { Version: "number" }
    }),
    lbDefineSource_({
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
        ItemID: "ItemID", Year: "Year", ItemType: "ItemType", SlotOrDate: "SlotOrDate", TitleOrDesc: "TitleOrDesc",
        URLOrHabitDone: "URLOrHabitDone", Reason: "Reason", RepeatElement: "RepeatElement",
        DriveFileID: "DriveFileID", MoodOrTag: "MoodOrTag", UpdatedAt: "UpdatedAt"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        Week: "Week", PlanJSON: "PlanJSON", ChecksJSON: "ChecksJSON", Reward: "Reward", UpdatedAt: "UpdatedAt"
      },
      formulaFields: [],
      fieldTypes: { Week: "number" }
    }),
    lbDefineSource_({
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
        theme: "테마", goalTitle: "세부 목표", progressLabel: "진행률", evidenceType: "증거 종류",
        verdict: "판결", evidenceNote: "증거 메모·링크", score: "점수", moodNote: "기분 기록", reward: "완료 보상 / 소확행"
      },
      formulaFields: ["verdict", "score"]
    }),
    lbDefineSource_({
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
        theme: "테마", goalTitle: "세부 목표", progressLabel: "진행률", evidenceType: "증거 종류",
        verdict: "판결", evidenceNote: "증거 메모·링크", score: "점수", moodNote: "기분 기록", reward: "완료 보상 / 소확행"
      },
      formulaFields: ["verdict", "score"]
    }),

    // --- 2. 건강 트래커 (7 GRID Tabs) ---
    lbDefineSource_({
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
        habitId: "습관 ID", habitName: "습관명", habitType: "유형", cycle: "주기", targetCount: "목표 횟수",
        identity: "정체성", anchorRoutine: "연결 루틴(앵커)", status: "진행 상태",
        cumulativeCount: "누적 달성", streakCount: "연속 달성", resilienceRate: "회복 탄력성"
      },
      formulaFields: ["cumulativeCount", "streakCount", "resilienceRate"],
      fieldTypes: { targetCount: "number", cumulativeCount: "number", streakCount: "number", resilienceRate: "number" }
    }),
    lbDefineSource_({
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
        checkinId: "기록 ID", date: "날짜", habitName: "습관명", status: "달성 여부", memo: "메모", periodBucket: "주차/월 구분"
      },
      formulaFields: ["periodBucket"],
      fieldTypes: { date: "date" }
    }),
    lbDefineSource_({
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
        date: "날짜", habitName: "습관명", status: "달성 여부", evidence: "근거", kneeRehabExercise: "무릎 재활 종목 (추가·삭제 가능)"
      },
      formulaFields: ["date", "habitName", "status", "evidence"],
      writableFields: ["kneeRehabExercise"],
      fieldTypes: { date: "date" }
    }),
    lbDefineSource_({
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
        date: "날짜", dayOfWeek: "요일", workoutType: "운동 구분", exerciseName: "종목명", setNumber: "세트 번호",
        isWarmup: "웜업 여부", weightKg: "중량(kg)", reps: "횟수", durationMin: "시간(분)", distanceKm: "거리(km)",
        rpe: "RPE", totalVolumeKg: "총 볼륨(kg)", estimated1RmKg: "추정 1RM(kg)"
      },
      formulaFields: ["dayOfWeek", "totalVolumeKg", "estimated1RmKg"],
      fieldTypes: { date: "date", setNumber: "number", weightKg: "number", reps: "number", durationMin: "number", distanceKm: "number", rpe: "number", totalVolumeKg: "number", estimated1RmKg: "number" }
    }),
    lbDefineSource_({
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
        dayOfWeek: "요일", workoutType: "운동 구분", exerciseName: "종목명", bodyPart: "부위",
        targetSetsReps: "목표 세트×횟수", unit: "단위", equipmentType: "장비 유형", rehabAndProgressionRule: "무릎 재활 및 진행 규칙"
      },
      formulaFields: []
    }),
    lbDefineSource_({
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
        date: "날짜", weightKg: "체중(kg)", weeklyStrengthDays: "주간 무산소 횟수", weeklyCardioDays: "주간 유산소 횟수",
        weeklyWorkoutMinutes: "주간 운동 시간(분)", kneeCondition: "무릎 상태", memo: "메모"
      },
      formulaFields: ["weeklyStrengthDays", "weeklyCardioDays", "weeklyWorkoutMinutes"],
      fieldTypes: { date: "date", weightKg: "number", weeklyStrengthDays: "number", weeklyCardioDays: "number", weeklyWorkoutMinutes: "number" }
    }),
    lbDefineSource_({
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
        settingId: "설정 ID", linkedHabitName: "연결 습관명", preparationStep: "준비 단계", isMaintained: "유지 여부"
      },
      formulaFields: []
    }),

    // --- 3. 재정 플래너 (5 GRID Tabs) ---
    lbDefineSource_({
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
        salaryMonth: "급여월", payDay: "급여일", allocationRule: "조정 및 배정 규칙", netIncome: "실수령액",
        allocatedTotal: "배정 합계", unallocatedBalance: "미배정 잔액", status: "상태"
      },
      formulaFields: ["allocatedTotal", "unallocatedBalance"],
      fieldTypes: { netIncome: "number", allocatedTotal: "number", unallocatedBalance: "number" }
    }),
    lbDefineSource_({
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
        itemName: "항목명", category: "구분", dueDay: "납부일", cycle: "주기", monthlyAllocation: "월 배정액",
        openingBalance: "기초 잔액", minPayment: "최소 상환액", remainingBalance: "상환 후 잔액", autoTransferPriority: "자동이체 및 우선순위"
      },
      formulaFields: ["remainingBalance"],
      fieldTypes: { monthlyAllocation: "number", openingBalance: "number", minPayment: "number", remainingBalance: "number" }
    }),
    lbDefineSource_({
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
        budgetCategory: "예산 항목", majorGroup: "대분류", carryoverBalance: "이월 잔액", monthlyAllocation: "이번 달 배정액",
        totalAvailable: "총 가용 예산", monthlySpent: "이번 달 지출", remainingBudget: "남은 잔액", executionRate: "집행률"
      },
      formulaFields: ["totalAvailable", "monthlySpent", "remainingBudget", "executionRate"],
      fieldTypes: { carryoverBalance: "number", monthlyAllocation: "number", totalAvailable: "number", monthlySpent: "number", remainingBudget: "number", executionRate: "number" }
    }),
    lbDefineSource_({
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
        goalName: "목표명", targetAmount: "목표 금액", currentSaved: "현재 적립액", baseDate: "기준일", targetDate: "목표일",
        remainingMonths: "남은 기간(개월)", monthlyRequired: "이번 달 필요 적립금", achievementRate: "달성률"
      },
      formulaFields: ["remainingMonths", "monthlyRequired", "achievementRate"],
      fieldTypes: { targetAmount: "number", currentSaved: "number", baseDate: "date", targetDate: "date", remainingMonths: "number", monthlyRequired: "number", achievementRate: "number" }
    }),
    lbDefineSource_({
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
        date: "날짜", merchant: "사용처", memo: "메모", budgetCategory: "예산 항목",
        amount: "금액", paymentMethod: "결제 수단", status: "상태"
      },
      formulaFields: [],
      fieldTypes: { date: "date", amount: "number" }
    }),

    // --- 4. 의상 플래너 (2 GRID Tabs) ---
    lbDefineSource_({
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
        category: "카테고리", brand: "브랜드", itemName: "세부 품목", color: "색상", size: "사이즈",
        season: "계절", bodyFitNote: "체형 보완 핏", wearStatus: "착용 상태", careMethod: "세탁 관리법",
        saveForSpecial: "아껴 입기", lastWornDate: "마지막 착용일", nextWearableDate: "재착용 가능일", purchaseNotes: "구매처·비고"
      },
      formulaFields: ["nextWearableDate"],
      fieldTypes: { lastWornDate: "date", nextWearableDate: "date" }
    }),
    lbDefineSource_({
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
        date: "날짜", dayOfWeek: "요일", occasion: "자리 구분", scheduleActivity: "일정 및 활동",
        weatherForecast: "날씨 예보", temperature: "기온", outer: "아우터", top: "상의", bottom: "하의",
        shoes: "신발", bagAccessories: "가방 및 액세서리", stylingPoint: "체형 및 날씨 코디 포인트",
        outfitStatus: "코디 상태", duplicateStatusCheck: "중복 및 상태 점검"
      },
      formulaFields: ["duplicateStatusCheck"],
      fieldTypes: { date: "date" }
    }),

    // --- 5. 2026 만다라트 (3 GRID Tabs) ---
    lbDefineSource_({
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
        theme: "테마", goalTitle: "세부 목표", progressLabel: "진행률", evidenceType: "증거 종류",
        verdict: "판결", evidenceNote: "증거 메모·링크", score: "점수"
      },
      formulaFields: ["verdict", "score"],
      fieldTypes: { score: "number" }
    }),
    lbDefineSource_({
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
      columnMapping: { cellCoord: "좌표", rowIndex: "행", colIndex: "열", label: "목표명", score: "점수" },
      formulaFields: ["label", "score"],
      writableFields: []
    }),
    lbDefineSource_({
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
      columnMapping: { theme: "테마", avgRate: "평균 달성률", scoredCount: "채점", achievedCount: "달성", needsEvidenceCount: "증거 필요" },
      formulaFields: ["theme", "avgRate", "scoredCount", "achievedCount", "needsEvidenceCount"],
      writableFields: []
    }),

    // --- 6. 2027 갓생 마스터플랜 (Google Docs) ---
    lbDefineSource_({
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
      columnMapping: {
        candidateId: "candidateId", section: "section", rawText: "rawText", suggestedTheme: "suggestedTheme",
        matchedGoalId: "matchedGoalId", matchConfidence: "matchConfidence", reviewStatus: "reviewStatus", isTemplateSample: "isTemplateSample"
      },
      formulaFields: [],
      writableFields: []
    }),

    // --- 7. Legacy Workout Duplicate (Disabled / Reference Only) ---
    // --- 6.5 Productivity Vault (STEP 06): 습관 목표 설정 확장 속성 ---
    lbDefineSource_({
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
        SettingID: "SettingID", HabitID: "HabitID", HabitName: "HabitName", StartDate: "StartDate", EndDate: "EndDate",
        FreqType: "FreqType", Weekdays: "Weekdays", TargetN: "TargetN", TargetQty: "TargetQty", TargetUnit: "TargetUnit",
        TargetMinutes: "TargetMinutes", Condition: "Condition", AutoRule: "AutoRule", RestWeekdays: "RestWeekdays",
        RestDates: "RestDates", Color: "Color", Icon: "Icon", HeatmapStyle: "HeatmapStyle", UpdatedAt: "UpdatedAt"
      },
      formulaFields: [],
      fieldTypes: { StartDate: "date", EndDate: "date", TargetN: "number", TargetQty: "number", TargetMinutes: "number" },
      description: "습관 목표 설정 확장 속성"
    }),

    lbDefineSource_({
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
      columnMapping: {
        date: "날짜", dayOfWeek: "요일", workoutType: "운동 구분", exerciseName: "종목명", setNumber: "세트 번호",
        isWarmup: "웜업 여부", weightKg: "중량(kg)", reps: "횟수", durationMin: "시간(분)", distanceKm: "거리(km)",
        rpe: "RPE", totalVolumeKg: "총 볼륨(kg)", estimated1RmKg: "추정 1RM(kg)"
      },
      formulaFields: ["dayOfWeek", "totalVolumeKg", "estimated1RmKg"],
      writableFields: []
    })
  ];
}

function lbGetRegistryMap_() {
  var list = lbBuildRegistryList_();
  var map = {};
  for (var i = 0; i < list.length; i++) {
    map[list[i].sourceKey] = list[i];
  }
  return map;
}

function lbGetLegacySheetToSourceKey_(sheetName) {
  var list = lbBuildRegistryList_();
  for (var i = 0; i < list.length; i++) {
    if (list[i].legacySheetName && list[i].legacySheetName === sheetName) {
      return list[i].sourceKey;
    }
  }
  return null;
}

function lbGetPrivateProp_(propKey) {
  var props = PropertiesService.getScriptProperties();
  var val = props.getProperty(propKey);
  return val ? String(val).trim() : "";
}

function lbMaskId_(rawId) {
  if (!rawId) return null;
  var s = String(rawId);
  if (s.length <= 8) return "***";
  return s.slice(0, 4) + "..." + s.slice(-4);
}

function lbGetSourceLastSyncAt_(sourceKey) {
  return lbGetPrivateProp_(LB_SYNC_STATE_PROP_PREFIX + sourceKey) || null;
}

function lbSetSourceLastSyncAt_(sourceKey, isoTs) {
  PropertiesService.getScriptProperties().setProperty(LB_SYNC_STATE_PROP_PREFIX + sourceKey, isoTs);
}

/**
 * Security Gate: Rejects arbitrary spreadsheetId, sheetName, A1 ranges, or disabled/readOnly sources.
 */
function lbResolveAllowedSource_(sourceKey, opts) {
  opts = opts || {};
  if (!sourceKey || typeof sourceKey !== "string") {
    throw lbMakeError_("FORBIDDEN_SOURCE", "sourceKey가 필요합니다.", 403);
  }
  var map = lbGetRegistryMap_();
  var src = map[sourceKey.trim()];
  if (!src) {
    throw lbMakeError_("FORBIDDEN_SOURCE", "허용되지 않은 데이터 원본입니다: " + sourceKey, 403);
  }
  if (!opts.allowDisabled && !src.enabled) {
    throw lbMakeError_("SOURCE_DISABLED", "비활성화된 데이터 원본입니다: " + src.sourceKey, 403);
  }
  if (opts.requireWritable && (src.readOnly || src.writableFields.length === 0)) {
    throw lbMakeError_("READ_ONLY_SOURCE", "읽기 전용 데이터 원본에는 쓸 수 없습니다: " + src.sourceKey, 403);
  }

  var resolvedId = lbGetPrivateProp_(src.spreadsheetIdProp);
  if (!resolvedId && src.spreadsheetIdProp === "SPREADSHEET_ID_MAIN") {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) resolvedId = active.getId();
  }
  if (!resolvedId && !opts.allowUnconfigured) {
    throw lbMakeError_(
      "SOURCE_NOT_CONFIGURED",
      "비공개 스크립트 속성(" + src.spreadsheetIdProp + ")이 설정되지 않았습니다.",
      500
    );
  }

  var clone = Object.assign({}, src);
  clone.spreadsheetId = resolvedId || null;
  clone.lastSyncAt = lbGetSourceLastSyncAt_(src.sourceKey);
  return clone;
}

/**
 * Rejects any payload containing arbitrary sheetName/spreadsheetId/range overrides
 * or non-writable / formula fields.
 */
function lbRejectArbitraryAccessParams_(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.spreadsheetId || payload.range || payload.a1Range || payload.sheetUrl) {
    throw lbMakeError_(
      "FORBIDDEN_PARAMETER",
      "임의의 spreadsheetId, range 또는 URL 파라미터는 보안상 허용되지 않습니다. 허용된 sourceKey만 사용하세요.",
      403
    );
  }
}

function lbValidateWriteFields_(src, data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw lbMakeError_("INVALID_PAYLOAD", "레코드 data는 객체 형식이어야 합니다.", 400);
  }
  var writableSet = {};
  for (var i = 0; i < src.writableFields.length; i++) writableSet[src.writableFields[i]] = true;
  var formulaSet = {};
  for (var j = 0; j < src.formulaFields.length; j++) formulaSet[src.formulaFields[j]] = true;

  var clean = {};
  var keys = Object.keys(data);
  for (var k = 0; k < keys.length; k++) {
    var key = keys[k];
    if (formulaSet[key]) {
      throw lbMakeError_("FORMULA_FIELD_PROTECTED", "수식 열은 수정할 수 없습니다: " + key, 400);
    }
    if (!writableSet[key]) {
      throw lbMakeError_("FORBIDDEN_FIELD", "허용되지 않은 필드입니다 (" + src.sourceKey + "): " + key, 400);
    }
    clean[key] = data[key];
  }
  return clean;
}

function lbExportPublicRegistryMetadata_() {
  var list = lbBuildRegistryList_();
  return list.map(function (src) {
    var resolvedId = lbGetPrivateProp_(src.spreadsheetIdProp);
    return {
      sourceKey: src.sourceKey,
      spreadsheetId: lbMaskId_(resolvedId),
      configured: Boolean(resolvedId),
      sheetId: src.sheetId,
      sheetName: src.sheetName,
      headerRow: src.headerRow,
      dataStartRow: src.dataStartRow,
      primaryKey: src.primaryKey,
      columnMapping: src.columnMapping,
      readableFields: src.readableFields,
      writableFields: src.writableFields,
      formulaFields: src.formulaFields,
      schemaVersion: src.schemaVersion,
      timezone: src.timezone,
      sheetTimezone: src.sheetTimezone,
      lastSyncAt: lbGetSourceLastSyncAt_(src.sourceKey),
      enabled: src.enabled,
      domain: src.domain,
      kind: src.kind,
      readOnly: src.readOnly,
      useMetadataTable: src.useMetadataTable,
    };
  });
}

function lbMakeError_(code, message, status, extra) {
  var err = new Error(message);
  err.lbError = true;
  err.code = code || "INTERNAL_ERROR";
  err.status = status || 500;
  err.extra = extra || null;
  return err;
}
