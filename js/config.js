/**
 * Life Board OS — Core Configuration & Constants (STEP 04)
 * Preserves full compatibility with v2.1–v3.9 storage keys, sheets, and API modes.
 * Fixed v3.7 Brand Palette Priority: #FFC6AC, #FFF6DC, #C4C1A4, #9E9FA5.
 */

export const APP_VERSION = "v3.12";
export const STORAGE_SCHEMA_VERSION = 2;

// Legacy localStorage keys (preserved 100% for backward compatibility & widget.html sync)
export const LS_CFG = "lifeboard_v21_config";
export const LS_CACHE = "lifeboard_v21_cache";
export const LS_QUEUE = "lifeboard_v21_pending_queue";
export const LS_MOODS = "lifeboard_v27_moods";
export const LS_QUICK = "lifeboard_v27_quick_default";
export const LS_QUAD = "lifeboard_v27_quad";
export const LS_FONT = "lifeboard_font";
export const LS_THEME = "lifeboard_theme";
export const LS_ME_PLAN = "lifeboard_me_plan";
export const LS_ME_CHECKS = "lifeboard_me_checks";
export const LS_ME_REWARD = "lifeboard_me_reward";
export const LS_ME_PENDING = "lifeboard_me_pending";
export const LS_NORTH_STAR = "lifeboard_north_star";
export const LS_OFFICE_KANBAN = "lifeboard_office_kanban";

// STEP 02 additive keys
export const LS_STORAGE_VERSION = "lifeboard_storage_version";
export const LS_PREFS = "lifeboard_os_prefs";
export const LS_MODULES = "lifeboard_os_modules";
export const LS_UI_STATE = "lifeboard_os_ui_state";
export const LS_MIGRATION_BACKUP = "lifeboard_os_migration_backup_v1";

// STEP 03 additive keys (unified multi-sheet sync layer)
export const LS_SYNC_META = "lifeboard_os_sync_meta_v1";
export const LS_FOCUS_TIMER = "lifeboard_os_focus_timer_v1";
export const LS_PRODUCTIVITY_UI = "lifeboard_os_productivity_ui_v1";
export const LS_REVIEWED = "lifeboard_os_daily_review_v1";
export const LS_UNIFIED_CACHE = "lifeboard_os_unified_cache_v1";
export const LS_UNIFIED_QUEUE = "lifeboard_os_unified_queue_v1";
export const LS_CONFLICTS = "lifeboard_os_conflicts_v1";

// STEP 04 additive keys (recent inputs & UX personalization)
export const LS_RECENT_INPUTS = "lifeboard_os_recent_inputs_v1";

export const ALL_SHEETS = [
  "Goals",
  "Activities",
  "Emotions",
  "Interests",
  "Projects",
  "Evidence",
  "Insights",
  "Yearbook",
  "Inbox",
  "Routing",
  "Sync Log",
  "Reflection",
  "VisionBoard",
  "VisionPhotos",
  "MeTracking",
];

// Secondary domain/theme accents harmonized with Peach/Cream/Sage/Gray
export const THEME_COLORS = [
  "#9E4726",
  "#5E6444",
  "#8A6522",
  "#4F7255",
  "#9A5563",
  "#4C6378",
  "#6F5A7B",
  "#5B5D66",
];

export const DEFAULT_THEMES = ["수집", "관심", "건강", "내면", "직업", "재정", "관계", "루틴"];

export const MOODS = [
  "😊 뿌듯·행복",
  "😌 잔잔·평온",
  "⚡ 에너지 뿜뿜",
  "🔥 몰입·도파민",
  "🌀 살짝 지침",
  "🙏 감사한 마음",
];

// Harmonized warm palette mood accents (only applied if user opts into moodDynamicTheme)
export const MOOD_THEMES = {
  "😊 뿌듯·행복": { pri: "#9E4726", acc: "#8A6522", hero: ["#3E362E", "#7C5234", "#B56A3B"] },
  "😌 잔잔·평온": { pri: "#5E6444", acc: "#4F7255", hero: ["#2E332B", "#4F5A45", "#768162"] },
  "⚡ 에너지 뿜뿜": { pri: "#A84A24", acc: "#9A5B06", hero: ["#412E24", "#864628", "#C46B43"] },
  "🔥 몰입·도파민": { pri: "#9A5563", acc: "#9E4726", hero: ["#3D2B30", "#76434F", "#A96370"] },
  "🌀 살짝 지침": { pri: "#5B5D66", acc: "#6E6A5E", hero: ["#2E2F33", "#4E5057", "#74767E"] },
  "🙏 감사한 마음": { pri: "#4F7255", acc: "#8A6522", hero: ["#29342C", "#48634E", "#6F8A6E"] },
};

// 각성-쾌감 사분면 감정 단어 [단어, 쾌감(-1~1), 각성(-1~1)]
export const QUAD_WORDS = [
  ["격분", -0.72, 0.86], ["분노", -0.28, 0.86], ["화남", -0.72, 0.64], ["공포", -0.28, 0.64],
  ["좌절", -0.5, 0.46], ["패닉", -0.68, 0.28], ["두려움", -0.3, 0.28], ["짜증", -0.72, 0.1], ["놀람·경계", -0.28, 0.1],
  ["신남", 0.5, 0.9], ["자부심", 0.28, 0.72], ["행복", 0.72, 0.72], ["결심", 0.5, 0.54],
  ["즐거움", 0.28, 0.36], ["기쁨", 0.74, 0.36], ["환희", 0.5, 0.2], ["호기심", 0.26, 0.06], ["기대", 0.74, 0.06],
  ["우울감", -0.5, -0.12], ["무기력", -0.72, -0.3], ["지루함", -0.28, -0.3], ["침울", -0.72, -0.48],
  ["절망", -0.28, -0.48], ["슬픔", -0.78, -0.66], ["비탄", -0.5, -0.66], ["음울", -0.24, -0.66], ["무관심", -0.7, -0.86], ["피곤", -0.3, -0.86],
  ["감사", 0.5, -0.12], ["만족", 0.28, -0.3], ["흡족", 0.72, -0.3], ["평온", 0.5, -0.5],
  ["이완", 0.28, -0.68], ["아늑함", 0.72, -0.68], ["차분", 0.5, -0.88],
];

export const QUAD_THEMES = {
  TR: { pri: "#A84A24", acc: "#8A6522", hero: ["#3E2E26", "#7E4730", "#B86642"] },
  BR: { pri: "#4F7255", acc: "#5E6444", hero: ["#2B342C", "#4B614F", "#72866C"] },
  TL: { pri: "#4C6378", acc: "#6E6A5E", hero: ["#29313A", "#465768", "#687D91"] },
  BL: { pri: "#5B5D66", acc: "#7A776E", hero: ["#2D2E32", "#4E5057", "#72747C"] },
};

export const APP_FONTS = {
  default: '"Pretendard",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Segoe UI","Noto Sans KR",sans-serif',
  myeongjo: '"Nanum Myeongjo","Noto Serif KR",serif',
  gowun: '"Gowun Dodum","Pretendard","Noto Sans KR",sans-serif',
  plex: '"IBM Plex Sans KR","Pretendard","Noto Sans KR",sans-serif',
  serif: '"Noto Serif KR","Nanum Myeongjo",serif',
  jua: '"Jua","Pretendard","Noto Sans KR",sans-serif',
};

export const FONT_SIZE_OPTIONS = [
  { value: "sm", label: "작게 (92%)" },
  { value: "md", label: "보통 (100%)" },
  { value: "lg", label: "크게 (109%)" },
  { value: "xl", label: "아주 크게 (118%)" },
];

export const EXTERNAL_LINKS = {
  habitSheet: "https://docs.google.com/spreadsheets/d/1rlqntrsVrAjmiFTZcmG8yag0cZ9bnPWVv2A8hVzhlsc/edit",
  mainSheet: "https://docs.google.com/spreadsheets/d/1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA/edit",
  plannerSheet: "https://docs.google.com/spreadsheets/d/1qtZoKXlJhVeIzj8_-1mTpBBSh10-KzO4Dgud8S2bZVU/edit?gid=911359789",
};

export const TODAY_DEFAULT_CARD_ORDER = [
  "kpiSummary",
  "top3",
  "schedule",
  "habits",
  "workout",
  "meals",
  "outfit",
  "expenses",
  "projects",
  "researchReading",
  "quickMemo",
  "gratitude",
  "dailyReflection",
  "captureHero",
  "heroFocus",
  "quickActions",
  "recentLog",
  "grass",
];

export const TODAY_CARD_META = {
  kpiSummary: { label: "오늘의 핵심 지표 (8종)", description: "업무·습관·집중시간·운동·예산·지출·다음일정·목표진행률 (0 vs 미기록 구분)" },
  top3: { label: "오늘의 핵심 업무 TOP 3", description: "직접 고정·기한·역할·프로젝트·우선순위·예상시간·완료·연기·상세" },
  schedule: { label: "오늘의 일정", description: "선택 날짜 예정 일정 및 활동 타임라인" },
  habits: { label: "오늘의 습관", description: "건강 되찾기 습관 트래커 7일 스트릭 체크인" },
  workout: { label: "오늘 운동", description: "오늘 운동 세트 기록 및 요일별 분할 루틴" },
  meals: { label: "식사 요약", description: "Nutrition Tracker 식단 원본 연동 예정 (준비 중)" },
  outfit: { label: "오늘의 코디", description: "7일 코디 플래너 기반 오늘 착장·날씨·코디 포인트" },
  expenses: { label: "최근 지출", description: "재정 플래너 지출 내역 및 이번 달 예산 집행 요약" },
  projects: { label: "진행 중인 프로젝트", description: "Projects 시트 활성 프로젝트 및 마감일" },
  researchReading: { label: "연구 및 독서 목록", description: "Interests/Activities 기반 논문·독서 기록 (전용 Academic OS 준비 중)" },
  quickMemo: { label: "빠른 메모", description: "Inbox 원본 즉시 메모 저장 및 최근 메모 목록" },
  gratitude: { label: "감사 기록", description: "매일 두 줄 감사일기 (VisionPhotos DAILY_LOG 연동)" },
  dailyReflection: { label: "하루 회고", description: "오늘 키워드·감정·한 문장 회고 (Reflection DAILY 연동)" },
  captureHero: { label: "감정 사분면 · 통합 캡처", description: "각성-쾌감 사분면과 활동·생각 동시 기록" },
  heroFocus: { label: "Hero Focus · 3축 링", description: "연간 진행률, 핵심 목표 3개, 3축 달성 링" },
  quickActions: { label: "1터치 빠른 기록", description: "자주 쓰는 루틴 1터치 기록 버튼" },
  recentLog: { label: "최근 활동 & 감정 로그", description: "최근 기록 타임라인 접기/펼치기" },
  grass: { label: "연간 기록 잔디", description: "365일 활동·감정 누적 잔디" },
};

export const TODAY_CONTEXT_MODES = [
  {
    id: "default",
    label: "기본",
    icon: "🧭",
    description: "하루 전체 흐름을 균형 있게 확인하는 기본 대시보드",
    cardOrder: [...TODAY_DEFAULT_CARD_ORDER],
    hiddenCards: [],
    favorites: ["today", "mandalart", "me"],
  },
  {
    id: "commute",
    label: "출근",
    icon: "🚇",
    description: "일정·오늘의 코디·핵심 업무·지출을 최상단에 배치",
    cardOrder: [
      "kpiSummary", "top3", "schedule", "outfit", "expenses",
      "quickMemo", "habits", "projects", "gratitude", "dailyReflection",
      "captureHero", "quickActions", "workout", "meals", "researchReading",
      "heroFocus", "recentLog", "grass",
    ],
    hiddenCards: ["meals", "researchReading", "grass", "heroFocus"],
    favorites: ["today", "planner", "office", "manage"],
  },
  {
    id: "research",
    label: "연구",
    icon: "🔬",
    description: "핵심 업무·연구 및 독서·프로젝트·빠른 메모 중심 집중 배치",
    cardOrder: [
      "kpiSummary", "top3", "researchReading", "projects", "quickMemo",
      "schedule", "dailyReflection", "captureHero", "habits", "gratitude",
      "heroFocus", "recentLog", "quickActions", "expenses", "workout",
      "outfit", "meals", "grass",
    ],
    hiddenCards: ["outfit", "meals", "workout"],
    favorites: ["today", "mandalart", "insights", "me"],
  },
  {
    id: "workout",
    label: "운동",
    icon: "🏋️",
    description: "오늘 운동·습관·컨디션·식사 요약(준비 중) 중심 건강 배치",
    cardOrder: [
      "kpiSummary", "workout", "habits", "meals", "top3",
      "captureHero", "quickActions", "gratitude", "dailyReflection", "schedule",
      "expenses", "quickMemo", "recentLog", "grass", "heroFocus",
      "projects", "researchReading", "outfit",
    ],
    hiddenCards: ["projects", "researchReading", "outfit"],
    favorites: ["today", "me", "insights"],
  },
  {
    id: "business",
    label: "개인사업",
    icon: "💼",
    description: "핵심 업무 TOP 3·프로젝트·최근 지출·일정·메모 실행 중심",
    cardOrder: [
      "kpiSummary", "top3", "projects", "expenses", "schedule",
      "quickMemo", "heroFocus", "dailyReflection", "habits", "captureHero",
      "gratitude", "recentLog", "quickActions", "researchReading", "workout",
      "outfit", "meals", "grass",
    ],
    hiddenCards: ["outfit", "meals", "workout"],
    favorites: ["today", "office", "manage", "mandalart"],
  },
  {
    id: "rest",
    label: "휴식",
    icon: "🌿",
    description: "감사 기록·하루 회고·감정 사분면·습관·잔디 중심 회복 배치",
    cardOrder: [
      "gratitude", "dailyReflection", "captureHero", "habits", "outfit",
      "grass", "recentLog", "kpiSummary", "quickMemo", "quickActions",
      "heroFocus", "schedule", "workout", "meals", "expenses",
      "projects", "researchReading", "top3",
    ],
    hiddenCards: ["projects", "expenses", "researchReading", "top3", "meals"],
    favorites: ["today", "vision", "reflection", "me"],
  },
];

export const DEFAULT_PREFS = {
  userName: "도또",
  timezone: "Asia/Seoul",
  currency: "KRW",
  locale: "ko-KR",
  dateFormat: "YYYY-MM-DD",
  // Fixed v3.7 Peach/Cream/Sage/Gray theme takes precedence by default
  moodDynamicTheme: false,
  fontSize: "md",
  privacyMode: false,
  reducedMotion: false,
  activeMode: "default",
  modeProfiles: {},
  pinnedTop3Ids: [],
  favorites: ["today", "mandalart", "me"],
  hiddenTodayCards: [],
  todayCardOrder: [...TODAY_DEFAULT_CARD_ORDER],
  rightPanelOpen: true,
};

export const SUPPORTED_TIMEZONES = [
  { value: "Asia/Seoul", label: "한국 표준시 (Asia/Seoul, UTC+9)" },
  { value: "Asia/Tokyo", label: "일본 표준시 (Asia/Tokyo, UTC+9)" },
  { value: "America/Los_Angeles", label: "미국 서부 (America/Los_Angeles)" },
  { value: "America/New_York", label: "미국 동부 (America/New_York)" },
  { value: "Europe/London", label: "영국 (Europe/London)" },
  { value: "UTC", label: "협정 세계시 (UTC)" },
];

export const SUPPORTED_CURRENCIES = [
  { value: "KRW", label: "원 (KRW, ₩)" },
  { value: "USD", label: "달러 (USD, $)" },
  { value: "JPY", label: "엔 (JPY, ¥)" },
  { value: "EUR", label: "유로 (EUR, €)" },
];

export const SUPPORTED_DATE_FORMATS = [
  { value: "YYYY-MM-DD", label: "2027-01-02 (ISO)" },
  { value: "YYYY.MM.DD", label: "2027.01.02" },
  { value: "YYYY/MM/DD", label: "2027/01/02" },
  { value: "KO_LONG", label: "2027년 1월 2일" },
];

/**
 * Active implemented screen modules (12 modules).
 */
export const MODULE_DEFINITIONS = [
  { id: "today", label: "Today", group: "main", mobileGroup: "today", dock: true, locked: true, defaultEnabled: true, implemented: true, description: "오늘 대시보드 · 감정 사분면 · 빠른 기록 · 습관 체크 · 감사일기" },
  { id: "me", label: "Me", group: "main", mobileGroup: "me", dock: true, locked: false, defaultEnabled: true, implemented: true, description: "North Star · Me-tracking STEP 1~N · 활동/감정 통합" },
  { id: "mandalart", label: "Goals", fullLabel: "Goals · 만다라트", group: "main", mobileGroup: "plan", dock: true, locked: false, defaultEnabled: true, implemented: true, description: "연도별 9×9 만다라트 히트맵 · 테마 요약 · 64칸 비교표" },
  { id: "productivity", label: "Productivity", fullLabel: "Productivity Vault", group: "main", mobileGroup: "plan", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "습관 · Task Manager · Project Manager · Pomodoro 집중 타이머 · Daily Review" },
  { id: "planner", label: "Planner", group: "sub", mobileGroup: "plan", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "7일 코디 플래너 (외부 의상 플래너 시트 연동)" },
  { id: "office", label: "Office", group: "sub", mobileGroup: "plan", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "Needs you · 25분 포커스 타이머 · 호흡 · 콘텐츠 칸반" },
  { id: "manage", label: "Manage", group: "sub", mobileGroup: "plan", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "Projects · Routing · Inbox · Sync Log 운영 시트 뷰어" },
  { id: "insights", label: "Insights", group: "sub", mobileGroup: "life", dock: true, locked: false, defaultEnabled: true, implemented: true, description: "최근 7일 시간 리포트 · 3축 밸런스 · 연간 잔디" },
  { id: "yearbook", label: "Yearbook", group: "sub", mobileGroup: "life", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "연간 결산 생성 · 월별 포스터 · PDF 보관" },
  { id: "vision", label: "비전보드", group: "sub", mobileGroup: "life", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "버전별 비전보드 · 사진 10장 · 매일 한 줄" },
  { id: "reflection", label: "회고", group: "sub", mobileGroup: "me", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "감정 스펙트럼 · 월말/영역별 회고 · TOP3 · 이야기" },
  { id: "settings", label: "Settings", fullLabel: "설정", group: "sub", mobileGroup: "me", dock: false, locked: true, defaultEnabled: true, implemented: true, description: "모듈 활성/비활성 · 화면/접근성 · 시간대/통화/날짜 · 백엔드 연결" },
];

/**
 * Planned OS sidebar modules (honestly displayed as '준비 중' — NOT pretending to be implemented).
 */
export const PLANNED_SIDEBAR_MODULES = [
  { id: "health", label: "Health", mobileGroup: "life", status: "planned", dir: "modules/health/", existingTab: "today", note: "Fitness OS · 식단 트래커 화면은 다음 단계에서 구현 예정입니다. STEP 03 데이터 레지스트리(7탭)는 연결 준비가 완료되었습니다." },
  { id: "finance", label: "Finance", mobileGroup: "life", status: "planned", dir: "modules/finance/", existingTab: "settings", note: "Finance OS 가계부·자산 대시보드는 다음 단계에서 구현 예정입니다. STEP 03 재정 플래너(5탭) 데이터 계층은 준비 완료되었습니다." },
  { id: "style", label: "Style", mobileGroup: "life", status: "planned", dir: "modules/style/", existingTab: "planner", note: "Style OS 옷장·착장 분석은 다음 단계에서 구현 예정입니다. 현재는 Planner에서 7일 코디 플래너를 볼 수 있습니다." },
  { id: "academic", label: "Academic", mobileGroup: "life", status: "planned", dir: "modules/academic/", existingTab: "today", note: "Academic OS · 논문/연구 도우미는 다음 단계에서 구현 예정입니다." },
  { id: "knowledge", label: "Knowledge", mobileGroup: "life", status: "planned", dir: "modules/knowledge/", existingTab: "me", note: "Second Brain · PARA 지식 관리는 다음 단계에서 구현 예정입니다." },
];

export const ROADMAP_MODULES = [
  ...PLANNED_SIDEBAR_MODULES,
  { id: "nutrition", label: "Nutrition Tracker", dir: "modules/nutrition/", status: "planned" },
  { id: "habits", label: "Habits OS", dir: "modules/habits/", status: "planned" },
  { id: "rpg", label: "RPG Growth System", dir: "modules/rpg/", status: "planned" },
];

export function createDefaultModuleFlags() {
  const flags = {};
  for (const m of MODULE_DEFINITIONS) {
    flags[m.id] = m.defaultEnabled;
  }
  return flags;
}

export function createEmptyCache() {
  const obj = {};
  for (const sheet of ALL_SHEETS) {
    obj[sheet] = [];
  }
  return obj;
}
