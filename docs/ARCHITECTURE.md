# Life Board OS — Architecture & Dependency Analysis (STEP 02)

- **기준 일시:** 2027-01-02
- **작업 브랜치:** `dev/life-board-os` (`v3.8` 모듈화 리팩터링)
- **운영 기준 (`main`, 미변경):** `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` (`v3.7`)

---

## 1. STEP 02 모듈화 결과 개요

기존 단일 `index.html`(174KB, 2,171줄, CSS 320줄 + JS 1,736줄, 함수 131개)을 빌드 도구·외부 프레임워크 없이 브라우저 표준 **Native ES Modules (`<script type="module">`)** 기반으로 점진 분리했다.

- `index.html`: 2,171줄 → **99줄** (엔트리 셸 + 시맨틱 레이아웃 + 모듈 로드)
- 외부 프레임워크/번들러 도입 없음 (GitHub Pages 정적 호스팅 및 `./` 하위 경로 100% 호환)
- `widget.html`, `manifest.webmanifest`, `widget.webmanifest`, PWA 아이콘 에셋 보존

### 디렉터리 구조

```text
index.html                  # 경량 엔트리 셸 (99줄)
widget.html                 # 하루 한 줄 위젯 (기존 키·경로 100% 호환)
sw.js                       # Service Worker (lifeboard-pwa-v31, 모듈 프리캐시)
css/
  tokens.css                # 팔레트·시맨틱·3축·만다라트·타이포 토큰 (v3.7 팔레트 고정)
  base.css                  # 리셋·타이포·인쇄(@media print)
  layout.css                # 헤더·내비·그리드·벤토·칸반·간트 레이아웃
  components.css            # 카드·모달·토스트·사분면·차트·로딩/빈/오류 표준 상태
  themes.css                # 다크/라이트 대비 규칙
  responsive.css            # 태블릿(<=860px)·모바일(<=640px) 하단 도크/더보기
js/
  config.js                 # 상수·localStorage 키·모듈 정의·확장 슬롯 메타데이터
  utils.js                  # 시간대/날짜/숫자/통화 포맷(Intl)·XSS escape·하위 경로 유틸
  validation.js             # 공통 폼 유효성 검사기 및 필드 오류 표시
  storage.js                # localStorage 래퍼 + 비파괴 스키마 마이그레이션 (v1 -> v2)
  state.js                  # 중앙 집중 상태 스토어(store) + UI/모바일 상태 영속화
  api.js                    # 공통 API 클라이언트(apiPost, readSheet, rowsToObjects, AppError)
  sync.js                   # 전체 동기화·오프라인 재시도 대기열·습관/플래너/Me/목표 액션
  router.js                 # 해시 라우터(#tab, #tab/sub) + 뒤로가기/앞으로가기 + 스크롤 복원
  app.js                    # 엔트리 부트스트랩·전역 예외 처리·PWA·하위 호환 바인딩
components/
  toast.js                  # 토스트 알림 및 콘페티 효과
  modal.js                  # 공통 드로어 모달(ESC/배경 클릭 닫기)
  cards.js                  # 카드·통계·서브탭·테이블 + 로딩/빈 데이터/오류 화면 표준화
  forms.js                  # 폼 행·연도 옵션·진행률 바 헬퍼
  calendar.js               # 시간대 보정 7일 집계(last7Counts)·연간 잔디(grassHtml)·스트릭
  charts.js                 # 스파크라인·3축 링·3축 레이더(클리핑 수정)·스펙트럼·9x9 히트맵
  navigation.js             # 데스크톱(Main+Sub, Manage/설정 포함)·모바일 도크·더보기·스와이프
modules/
  registry.js               # 11개 활성 화면 모듈 레지스트리
  today/index.js            # Today 대시보드
  me/index.js               # Me Tracking (North Star + STEP 1~N + 통합 로그)
  mandalart/index.js        # Mandalart (9x9 + 테마 요약 + 64칸 비교표 + 모달)
  insights/index.js         # Insights (주간 시간 리포트 + 3축 레이더 + 잔디)
  yearbook/index.js         # Yearbook (연도별 결산 + 연도 필터 적용 월별 포스터)
  reflection/index.js       # 회고 (스펙트럼 + 월말/영역/TOP3/이야기)
  vision/index.js           # 비전보드 (버전 누적 + 사진 10장 + 매일 한 줄)
  office/index.js           # Office (Needs you + 포커스 타이머 + 호흡 + 칸반)
  planner/index.js          # Planner (7일 코디 플래너)
  manage/index.js           # Manage (Projects/Routing/Inbox/Sync Log)
  settings/index.js         # 설정 (모듈 활성/비활성 + 시간대/통화/날짜 + 연결/마이그레이션)
tests/
  unit/                     # Node.js 내장 테스트 러너 단위/회귀 테스트 6종 (23개 케이스)
  e2e/browser_regression.mjs # 헤드리스 Chrome CDP PC+모바일+하위경로+모의API 회귀 테스트
```

---

## 2. 기존 전역 상태 · 함수 의존성 분석 및 매핑

단일 `index.html`에 혼재되어 있던 전역 변수·함수군을 단방향 의존 계층으로 재구성했다.

```text
Layer 0 (Pure Config & Utils):  js/config.js, js/utils.js, js/validation.js
Layer 1 (Storage & State):      js/storage.js -> js/state.js
Layer 2 (Network & Routing):    js/api.js -> js/sync.js, js/router.js
Layer 3 (Shared Components):    components/{toast,modal,cards,forms,calendar,charts,navigation}.js
Layer 4 (Screen Modules):       modules/{today,me,mandalart,insights,yearbook,reflection,vision,office,planner,manage,settings}/index.js -> modules/registry.js
Layer 5 (Bootstrap):            js/app.js -> index.html
```

| 기존 전역 영역 (`index.html` v3.7) | STEP 02 이전 위치 | 호환성 유지 방식 |
|---|---|---|
| `LS_*`, `ALL_SHEETS`, `MOODS`, `QUAD_WORDS`, `APP_FONTS` | `js/config.js` | 기존 `localStorage` 키 14종 100% 유지 |
| `cfg`, `cache`, `pendingQueue`, 탭/입력/외부 연동 전역 변수 30여 종 | `js/state.js` (`store`) | 중앙 스토어 통합 + `LS_UI_STATE`로 모바일/PC 화면 상태 영속화 |
| `localDateStr`, `formatMinutes`, `esc`, `genUUID`, `parseJson*` | `js/utils.js` | `Intl.DateTimeFormat`/`NumberFormat` 기반 시간대·통화·날짜 포맷 공통화 |
| `apiPost`, `readSheet`, `rowsToObjects` | `js/api.js` | `AppError` 코드 표준화 + 타임아웃/오프라인 감지 + `text/plain` POST 유지 |
| `syncAllSheets`, `sendCapture`, `loadHabits`, `loadPlanner`, `meMergeFromSheet` | `js/sync.js` | 20개 기존 Apps Script `mode` 페이로드 100% 동일 유지 |
| `switchTab`, 모바일 스와이프, 미구현 해시 라우팅 | `js/router.js` + `components/navigation.js` | `#tab`·`#tab/sub` 해시 라우팅, `popstate`/`hashchange` 뒤로가기, 스크롤 복원 |
| `enhanceVisuals()` 2단계 DOM 후처리 | 각 화면 모듈 + `components/{charts,calendar,navigation}.js` | 1단계 선언적 렌더로 통합(중복 DOM 주입·상태 꼬임 제거) |
| 인라인 `onclick` 핸들러 호환 | `js/app.js` + 각 모듈 `bind*Globals` | 기존 전역 함수명 유지로 점진 이행 및 회귀 방지 |

---

## 3. 데이터 저장소 · 마이그레이션 · 하위 경로 호환성

- **기존 키 보존:** `lifeboard_v21_config`, `lifeboard_v21_cache`, `lifeboard_v21_pending_queue`, `lifeboard_v27_*`, `lifeboard_font`, `lifeboard_theme`, `lifeboard_me_*`, `lifeboard_north_star`, `lifeboard_office_kanban`을 그대로 유지하여 `widget.html` 및 롤백과 100% 호환된다.
- **비파괴 마이그레이션 (`js/storage.js`):** `lifeboard_storage_version` (`0 -> 2`)을 추적해 1회 멱등(idempotent) 정규화를 수행하며, 마이그레이션 메타 스냅샷(`lifeboard_os_migration_backup_v1`)에 **토큰 원문을 절대 복제하지 않는다.**
- **GitHub Pages 하위 경로(`/lb-2027-fee04c3530c1/`):** HTML·CSS·JS·`sw.js`·매니페스트의 모든 경로가 `./` 상대 경로만 사용하며, `tests/e2e/browser_regression.mjs`에서 실제 하위 경로 마운트로 검증했다.
- **외부 폰트 안전 로딩:** 초기 로드 시 기본 폰트는 외부 요청 없이 즉시 렌더링해 오프라인/차단 환경에서도 콘솔 에러 0건을 유지하며, 사용자 선택 시에만 Google Fonts를 동적 로드한다.

---

## 4. 백엔드 제약 사항 (STEP 01 유지)

- 운영 Apps Script 최신 소스(v3.4/v3.5)는 Google Sheets 컨테이너 바인딩 제한으로 여전히 미확보(`BLOCKED`).
- 기존 프론트엔드 20개 API `mode` 및 `text/plain` JSON 프로토콜은 무변경 호환 유지.
- 실제 운영 토큰을 사용한 라이브 API 쓰기/읽기 검증은 `NOT TESTED`로 구분하며, STEP 02에서는 격리된 로컬 모의 Apps Script 서버로 E2E 저장·재조회 회귀를 검증했다.
