# Life Board OS — Design System & Responsive UI Specification (STEP 04)

- **버전:** `v3.10-design-system` (STEP 04 완료)
- **기준 브랜치:** `dev/life-board-os`
- **최종 갱신:** 2027-01-02
- **적용 범위:** Life Board OS 전 모듈(기존 11개 활성 모듈 + STEP 05+ 신규 OS 모듈 공통 사용)

---

## 1. 디자인 철학 및 핵심 원칙

1. **Premium Personal Dashboard:** Notion의 깔끔한 정보 계층과 차분한 종이 플래너의 온기를 결합한 개인 운영체제 UI.
2. **사용자 고정 테마 최우선 (v3.7 4색 팔레트 보존):**
   - 기본 테마는 `#FFC6AC` (Peach), `#FFF6DC` (Cream), `#C4C1A4` (Sage), `#9E9FA5` (Gray) 4색으로 고정한다.
   - 인디고(`#4f46e5` 등)로 기본 테마를 교체하지 않는다. 영역별 강조색은 이 4색 팔레트와 충돌하지 않는 차분한 어스톤(Earth Tone) 보조색으로만 사용한다.
   - `moodDynamicTheme`는 기본값 `false`로 유지해 v3.7 고정 테마가 항상 우선 적용된다.
3. **데이터 중심 직관 카드 & 절제된 모션:** 과도한 그림자·장식·애니메이션을 배제하고 `tabular-nums`, `word-break: keep-all`, 명확한 여백과 경계선으로 한국어 가독성을 최우선으로 한다.
4. **정직한 상태 표현:** 미구현 모듈(`Tasks`, `Projects`, `Health`, `Finance`, `Style`, `Academic`, `Knowledge`)은 실제 기능인 것처럼 속이지 않고 `준비 중` 배지 및 비활성 안내로 명확히 구분한다.

---

## 2. 컬러 시스템 & 대비 검증 (WCAG AA 이상)

### 2.1 고정 브랜드 팔레트 (`css/tokens.css`)

| 토큰 | Hex | 역할 |
|---|---|---|
| `--peach` | `#FFC6AC` | 핵심 활성 상태, 주요 CTA 버튼(`.btn-pri`), 하단 `＋` 액션 |
| `--cream` | `#FFF6DC` | 라이트 모드 기본 캔버스 배경, 다크 모드 본문 텍스트 |
| `--sage` | `#C4C1A4` | Me 축, 습관 달성·잔디 계열, 다크 모드 보조 텍스트 |
| `--gray` | `#9E9FA5` | Manage 축, 중립 보조 배지 및 비활성 경계 |

### 2.2 라이트 / 다크 시맨틱 토큰 및 실측 명암비

| 토큰 | 라이트 (`:root`) | 다크 (`html[data-theme="dark"]`) | 용도 |
|---|---|---|---|
| `--bg` | `#FFF6DC` | `#24221F` | 앱 배경 |
| `--surface` | `#FFFDF6` | `#2B2824` | 사이드바 · 상단 바 · 우측 패널 |
| `--card` | `#FFFDF6` | `#302D29` | 기본 카드 표면 |
| `--soft` | `#F5EBCB` | `#3B3732` | 보조 패널 · 칩 · 테이블 헤더 |
| `--border` | `#DDD4B6` | `#534E47` | 1px 경계선 |
| `--text` | `#2D2923` | `#FFF6DC` | 본문 텍스트 |
| `--muted` | `#595449` | `#D0CCB5` | 보조 설명 · 메타 라벨 |
| `--pri` | `#9E4726` | `#FFC6AC` | 텍스트/아이콘 주요 강조색 |
| `--pri-ink` | `#3A1F12` | `#2D180E` | `--peach` 배경 위 텍스트 |
| `--me` / `--manda` / `--manage` | `#5E6444` / `#9E4726` / `#5B5D66` | `#C4C1A4` / `#FFC6AC` / `#B7B8BE` | 3축 구분색 |

- **실측 자동 대비 검증 결과 (`tests/e2e/step04_ui_audit.mjs`):**
  - 라이트 모드 전 해상도 최소 명암비: **`5.27:1`** (모바일) / **`5.63:1`** (태블릿·PC) — WCAG AA(`4.5:1`) 통과
  - 다크 모드 전 해상도 최소 명암비: **`7.27:1`** — WCAG AAA(`7.0:1`) 통과

### 2.3 영역별 보조 강조색 (충돌 방지 어스톤)

- Health `--domain-health`: `#4F7255`
- Finance `--domain-finance`: `#8A6522`
- Style `--domain-style`: `#9A5563`
- Academic `--domain-academic`: `#4C6378`
- Knowledge `--domain-knowledge`: `#6F5A7B`
- Planner / Tasks: `#8D5836` / `#7A543E`

---

## 3. 타이포그래피 · 여백 · 브레이크포인트

- **기본 서체:** `"Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", "Noto Sans KR", sans-serif` (외부 폰트는 사용자 선택 시에만 동적 로드)
- **글자 크기 조절 (`html[data-font-size]`):** `sm`(92%) · `md`(100%, 기본) · `lg`(109%) · `xl`(118%)
- **숫자 정렬:** 모든 KPI·표·진행률·시간에 `font-variant-numeric: tabular-nums` 적용
- **여백 스케일:** `--sp-1: 4px`, `--sp-2: 8px`, `--sp-3: 12px`, `--sp-4: 16px`, `--sp-5: 20px`, `--sp-6: 24px`, `--sp-8: 32px`
- **모서리 반경:** `--r-sm: 8px`, `--r-md: 12px`, `--r: 16px`, `--r-lg: 20px`, `--r-pill: 999px`

### 반응형 브레이크포인트 (`css/responsive.css`)

| 구간 | 너비 | 레이아웃 구성 |
|---|---|---|
| Wide PC | `>= 1280px` (`1366×768`, `1920×1080`) | 3단 고정 레이아웃: 좌측 사이드바(`244px`) + 중앙 메인 + 접이식 우측 요약 패널(`292px`) |
| Compact PC | `1025px ~ 1279px` | 좌측 사이드바 고정 + 중앙 메인 + 우측 패널은 `◨` 버튼으로 슬라이드 드로어 열기 |
| Tablet | `641px ~ 1024px` (`768×1024`) | 중앙 1단 + 좌측 사이드바(`☰`)·우측 패널(`◨`) 모두 오버레이 드로어 |
| Mobile | `<= 640px` (`360×800`, `390×844`, `412×915`) | 상단 경량 헤더(`Life Board`, 검색, 동기화 상태, 새로고침, 설정) + 하단 5슬롯 고정 도크(`Today`, `Plan`, `＋`, `Life`, `Me`) + 안전 영역(`env(safe-area-inset-*)`) + 긴 표 모바일 카드 전환 |

---

## 4. 레이아웃 아키텍처

### 4.1 PC 3단 레이아웃
- **좌측 사이드바 (`#app-sidebar`):**
  - 도또 프로필 영역 (아바타, 버전/온라인 상태, Life Board OS · 2027)
  - 통합 검색 버튼 (`⌘K` / `Ctrl+K`) 및 `＋ Quick Add` 주요 버튼
  - ★ 즐겨찾기 영역 (사용자가 별표 지정한 활성 화면 상단 고정)
  - 활성 모듈: `#main-tabs`(Today, Me, Goals · 만다라트) + `#sub-tabs`(Planner, Office, Manage, Insights, Yearbook, 비전보드, 회고, Settings)
  - 준비 중 확장 모듈(`#planned-tabs`): Tasks, Projects, Health, Finance, Style, Academic, Knowledge (`준비 중` 배지 + 클릭 시 정직한 안내 및 대체 화면 연결)
  - 하단 빠른 접근: 개인정보 가리기(`👁️`), 글자 크기(`가±`), 다크 모드(`◐`)
- **중앙 메인 (`<main id="main-content">`):** 현재 활성 화면 모듈 렌더링 및 키보드 스킵 링크 대상
- **우측 요약 패널 (`#right-panel`, `components/right-panel.js`):**
  - 미니 캘린더 (월 이동 · 기록일 도트 · 날짜별 기록 요약)
  - 진행률 카드 (연간 경과 + 만다라트 평균)
  - 오늘의 습관 (1터치 체크인)
  - 예정 일정 (미래 날짜로 등록된 예정 기록 표시, 없으면 정직한 빈 상태)
  - 관련 요약 카드 (현재 화면 문맥에 따라 동적 갱신)

### 4.2 모바일 5슬롯 하단 도크 (`#bottom-dock`)
- **Today:** Today 대시보드 직접 이동
- **Plan:** 바텀 시트 하위 메뉴 → Goals · 만다라트, Planner, Office, Manage (+ 준비 중: Tasks, Projects)
- **＋:** 강조된 중앙 피치 액션 버튼 → Quick Add Sheet 즉시 열기
- **Life:** 바텀 시트 하위 메뉴 → Insights, Yearbook, 비전보드 (+ 준비 중: Health, Finance, Style, Academic, Knowledge)
- **Me:** 바텀 시트 하위 메뉴 → Me, 회고, Settings + 통합 검색·동기화 상태·개인정보 가리기·다크 모드 빠른 버튼
- **안전 영역 & 소프트 키보드 대응:** `env(safe-area-inset-bottom)` 여백 확보 + `visualViewport` 감지 시 `html.kb-open` 클래스로 하단 도크를 숨겨 입력창 가림 방지

---

## 5. 18종 공통 UI 컴포넌트 카탈로그

| # | 컴포넌트 | 파일 / 함수 | 주요 용도 및 접근성 |
|---|---|---|---|
| 1 | **KPI Card** | `components/cards.js` · `renderKpiCard` | 핵심 수치 지표, 좌측 3px 강조선, `data-sensitive` 지원 |
| 2 | **Progress Card** | `components/cards.js` · `renderProgressCard` | `role="progressbar"`, `aria-valuenow` 접근성 진행률 바 |
| 3 | **Habit Grid** | `components/calendar.js` · `renderHabitGrid` | 7일 습관 매트릭스 + 1터치 체크인 |
| 4 | **Calendar** | `components/calendar.js` · `renderMiniCalendar` | 월간 미니 캘린더, 기록일 마커, 날짜 선택 |
| 5 | **Weekly Timeline** | `components/calendar.js` · `renderWeeklyTimeline` | 최근 7일 일별 활동 타임라인 (Insights 적용) |
| 6 | **Kanban** | `components/kanban.js` · `renderKanbanBoard` | 다단계 칸반 보드 (Office 적용 + 이동 시 Undo 연동) |
| 7 | **Chart Card** | `components/cards.js` · `renderChartCard` | 제목·기간 배지·범례·반응형 차트 래퍼 |
| 8 | **Quick Add Sheet** | `components/quick-add.js` · `openQuickAddSheet` | 최근 입력값 칩·테마·기분·만족도·날짜·시간 통합 빠른 기록 |
| 9 | **Search Overlay** | `components/search-overlay.js` · `openSearchOverlay` | `⌘K`/`Ctrl+K` 통합 검색, `↑/↓/Enter/Esc` 키보드 탐색 |
| 10 | **Filter Chips** | `components/cards.js` · `renderFilterChips` | `role="group"`, `aria-pressed` 필터 칩 목록 |
| 11 | **Modal** | `components/modal.js` · `openModal` / `closeModal` | 우측 드로어 모달, ESC/배경 닫기, 포커스 복귀, 내부 스크롤 |
| 12 | **Bottom Sheet** | `components/overlay.js` · `openBottomSheet` | 드래그 핸들·안전 영역·내부 스크롤을 갖춘 모바일 친화 시트 |
| 13 | **Confirmation Dialog** | `components/overlay.js` · `openConfirmDialog` | `role="alertdialog"`, Promise 기반 비차단 확인 대화상자 |
| 14 | **Toast** | `components/toast.js` · `toast` | `role="status"`, 하단 도크 상단 안전 배치 |
| 15 | **Undo Banner** | `components/overlay.js` · `showUndoBanner` | 카드 숨기기·칸반 이동 시 즉시 되돌리기 배너 |
| 16 | **Empty State** | `components/cards.js` · `renderEmptyState` | 아이콘·제목·설명·CTA 표준 빈 상태 |
| 17 | **Error State** | `components/cards.js` · `renderErrorState` | `role="alert"` 오류 안내 + 재시도 버튼 |
| 18 | **Skeleton Loader** | `components/cards.js` · `renderSkeletonLoader` | 카드/행/대형 스켈레톤(애니메이션 감소 준수) |

---

## 6. 사용자 편의 기능 구현 현황

- **카드 순서 변경 · 카드 숨기기:** Today `🧩 카드 편집` 바텀 시트에서 위/아래 이동·숨기기·복원 지원, 숨기기 시 **Undo Banner**로 즉시 되돌리기 가능 (`localStorage` 영속화)
- **즐겨찾기:** 사이드바 각 모듈 우측 `☆/★` 토글로 상단 즐겨찾기 영역에 고정
- **최근 입력값:** Today 및 Quick Add Sheet에서 최근 저장한 8건 자동 기억·1터치 재입력, 로컬 초기화/설정에서 즉시 삭제 가능
- **다크 모드:** `Alt+D` 또는 헤더/사이드바/설정 토글, 전 요소 대비 `7.27:1+` 검증
- **글자 크기 조절:** 4단계(`sm`/`md`/`lg`/`xl`), 사이드바/설정 메뉴에서 조절
- **개인정보 가리기:** `Alt+P` 또는 `👁️` 버튼, `[data-sensitive="true"]` 요소 블러 마스킹(호버/포커스 시 일시 확인)
- **긴 표의 모바일 카드 전환:** `renderGenericTable()`의 `.tbl-wrap.tbl-cards` + `data-label`로 `<= 640px`에서 세로 키-값 카드로 자동 전환
- **키보드 탐색:** 스킵 링크, `⌘K`/`Ctrl+K`(검색), `Alt+N`(Quick Add), `Alt+P`(개인정보), `Alt+D`(다크모드), `ESC`(오버레이 닫기), 검색 결과 `↑/↓/Enter`
- **최소 44px 터치 영역:** 모바일 주요 버튼·칩·하단 도크(`48px+`)·토글 스위치(`44×44px`) 확보
- **애니메이션 감소:** OS `prefers-reduced-motion: reduce` + 사용자 설정(`html[data-reduced-motion="true"]`) 동시 지원

---

## 7. 6개 해상도 화면 검증 및 테스트 캡처 목록

모든 캡처는 **개인정보·실제 토큰이 전혀 없는 합성 테스트 데이터**로 헤드리스 Chrome CDP에서 생성 후 육안·자동 검수했다.

| 해상도 | 유형 | 가로 넘침 | 버튼 겹침 | 하단 가림 | 라이트/다크 최소 대비 | 캡처 파일 |
|---|---|---|---|---|---|---|
| `360×800` | 소형 모바일 | 0px | 0건 | 없음 | `5.27:1` / `7.27:1` | `docs/screenshots/step04/mobile-360x800-today.png`, `mobile-360x800-plan-sheet.png`, `mobile-360x800-manage-cards.png` |
| `390×844` | 표준 모바일 | 0px | 0건 | 없음 | `5.27:1` / `7.27:1` | `docs/screenshots/step04/mobile-390x844-today.png`, `mobile-390x844-quickadd-sheet.png` |
| `412×915` | 대형 모바일 | 0px | 0건 | 없음 | `5.27:1` / `7.27:1` | `docs/screenshots/step04/mobile-412x915-today.png` |
| `768×1024` | 태블릿 | 0px | 0건 | 해당 없음 | `5.63:1` / `7.27:1` | `docs/screenshots/step04/tablet-768x1024-light.png` |
| `1366×768` | 노트북 PC | 0px | 0건 | 해당 없음 | `5.63:1` / `7.27:1` | `docs/screenshots/step04/pc-1366x768-light.png`, `pc-1366x768-dark.png` |
| `1920×1080` | 데스크톱 PC | 0px | 0건 | 해당 없음 | `5.63:1` / `7.27:1` | `docs/screenshots/step04/pc-1920x1080-light.png` |
