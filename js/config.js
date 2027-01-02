/**
 * Life Board OS — Core Configuration & Constants
 * Preserves full compatibility with v2.1–v3.7 storage keys, sheets, and API modes.
 */

export const APP_VERSION = "v3.9";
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
export const LS_UNIFIED_CACHE = "lifeboard_os_unified_cache_v1";
export const LS_UNIFIED_QUEUE = "lifeboard_os_unified_queue_v1";
export const LS_CONFLICTS = "lifeboard_os_conflicts_v1";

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

export const THEME_COLORS = [
  "#8b5cf6",
  "#ec4899",
  "#10b981",
  "#06b6d4",
  "#4f46e5",
  "#f59e0b",
  "#ef4444",
  "#64748b",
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

export const MOOD_THEMES = {
  "😊 뿌듯·행복": { pri: "#d97706", acc: "#f59e0b", hero: ["#451a03", "#92400e", "#f59e0b"] },
  "😌 잔잔·평온": { pri: "#4f46e5", acc: "#10b981", hero: ["#0f172a", "#312e81", "#4f46e5"] },
  "⚡ 에너지 뿜뿜": { pri: "#ea580c", acc: "#dc2626", hero: ["#431407", "#9a3412", "#ea580c"] },
  "🔥 몰입·도파민": { pri: "#c026d3", acc: "#ec4899", hero: ["#500724", "#701a75", "#db2777"] },
  "🌀 살짝 지침": { pri: "#64748b", acc: "#94a3b8", hero: ["#1e293b", "#334155", "#64748b"] },
  "🙏 감사한 마음": { pri: "#059669", acc: "#d97706", hero: ["#022c22", "#065f46", "#10b981"] },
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
  TR: { pri: "#db2777", acc: "#f59e0b", hero: ["#500724", "#9d174d", "#f59e0b"] },
  BR: { pri: "#059669", acc: "#d97706", hero: ["#022c22", "#065f46", "#d97706"] },
  TL: { pri: "#2563eb", acc: "#0ea5e9", hero: ["#0c1a2e", "#1e3a5f", "#2563eb"] },
  BL: { pri: "#64748b", acc: "#94a3b8", hero: ["#1e293b", "#334155", "#64748b"] },
};

export const APP_FONTS = {
  default: '"Pretendard",-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans KR",sans-serif',
  myeongjo: '"Nanum Myeongjo","Noto Serif KR",serif',
  gowun: '"Gowun Dodum","Pretendard","Noto Sans KR",sans-serif',
  plex: '"IBM Plex Sans KR","Pretendard","Noto Sans KR",sans-serif',
  serif: '"Noto Serif KR","Nanum Myeongjo",serif',
  jua: '"Jua","Pretendard","Noto Sans KR",sans-serif',
};

export const EXTERNAL_LINKS = {
  habitSheet: "https://docs.google.com/spreadsheets/d/1rlqntrsVrAjmiFTZcmG8yag0cZ9bnPWVv2A8hVzhlsc/edit",
  mainSheet: "https://docs.google.com/spreadsheets/d/1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA/edit",
  plannerSheet: "https://docs.google.com/spreadsheets/d/1qtZoKXlJhVeIzj8_-1mTpBBSh10-KzO4Dgud8S2bZVU/edit?gid=911359789",
};

export const DEFAULT_PREFS = {
  timezone: "Asia/Seoul",
  currency: "KRW",
  locale: "ko-KR",
  dateFormat: "YYYY-MM-DD",
  moodDynamicTheme: true,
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
 * Active screen modules + future OS module slots for feature-flag management.
 */
export const MODULE_DEFINITIONS = [
  { id: "today", label: "Today", group: "main", dock: true, locked: true, defaultEnabled: true, implemented: true, description: "오늘 대시보드 · 감정 사분면 · 빠른 기록 · 습관 체크 · 감사일기" },
  { id: "me", label: "Me", group: "main", dock: true, locked: false, defaultEnabled: true, implemented: true, description: "North Star · Me-tracking STEP 1~N · 활동/감정 통합" },
  { id: "mandalart", label: "Mandalart", group: "main", dock: true, locked: false, defaultEnabled: true, implemented: true, description: "연도별 9×9 만다라트 히트맵 · 테마 요약 · 64칸 비교표" },
  { id: "insights", label: "Insights", group: "sub", dock: true, locked: false, defaultEnabled: true, implemented: true, description: "최근 7일 시간 리포트 · 3축 밸런스 · 연간 잔디" },
  { id: "yearbook", label: "Yearbook", group: "sub", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "연간 결산 생성 · 월별 포스터 · PDF 보관" },
  { id: "reflection", label: "회고", group: "sub", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "감정 스펙트럼 · 월말/영역별 회고 · TOP3 · 이야기" },
  { id: "vision", label: "비전보드", group: "sub", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "버전별 비전보드 · 사진 10장 · 매일 한 줄" },
  { id: "office", label: "Office", group: "sub", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "Needs you · 25분 포커스 타이머 · 호흡 · 콘텐츠 칸반" },
  { id: "planner", label: "Planner", group: "sub", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "7일 코디 플래너 (외부 의상 플래너 시트 연동)" },
  { id: "manage", label: "Manage", group: "sub", dock: false, locked: false, defaultEnabled: true, implemented: true, description: "Projects · Routing · Inbox · Sync Log 운영 시트 뷰어" },
  { id: "settings", label: "설정", group: "sub", dock: false, locked: true, defaultEnabled: true, implemented: true, description: "모듈 활성/비활성 · 시간대/통화/날짜 포맷 · 백엔드 연결 · 데이터 마이그레이션 상태" },
];

export const ROADMAP_MODULES = [
  { id: "tasks", label: "Task & Project Manager", dir: "modules/tasks/", status: "planned" },
  { id: "projects", label: "Projects Hub", dir: "modules/projects/", status: "planned" },
  { id: "habits", label: "Habits Tracker", dir: "modules/habits/", status: "planned" },
  { id: "health", label: "Fitness OS", dir: "modules/health/", status: "planned" },
  { id: "nutrition", label: "Nutrition Tracker", dir: "modules/nutrition/", status: "planned" },
  { id: "finance", label: "Finance OS", dir: "modules/finance/", status: "planned" },
  { id: "style", label: "Style OS", dir: "modules/style/", status: "planned" },
  { id: "academic", label: "Academic OS", dir: "modules/academic/", status: "planned" },
  { id: "knowledge", label: "Second Brain & PARA", dir: "modules/knowledge/", status: "planned" },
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
