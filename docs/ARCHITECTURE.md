# Life Board OS — Architecture Analysis (STEP 01)

- **기준 일시:** 2027-01-02
- **기준 커밋:** `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` (`main`, v3.7)

---

## 1. 저장소 전체 파일 구조

`meaningzs/lb-2027-fee04c3530c1`는 빌드 도구·패키지 매니저·외부 JS 프레임워크가 없는 **순수 정적 단일 파일(Vanilla HTML/CSS/JS) PWA** 구조다.

| 파일 | 크기 | 역할 |
|---|---|---|
| `index.html` | 174,527 B (2,171줄) | 전체 UI(10개 탭) + CSS(320줄) + JS(1,736줄, 함수 131개) 단일 파일 |
| `widget.html` | 11,456 B (222줄) | 감사일기 하루 한 줄 전용 경량 PWA 페이지 (`VisionPhotos` `DAILY_LOG` 저장) |
| `sw.js` | 1,978 B | Service Worker (`lifeboard-pwa-v30`) |
| `manifest.webmanifest` | 728 B | 메인 앱 PWA 매니페스트 (`display: standalone`, `start_url: ./`) |
| `widget.webmanifest` | 641 B | 위젯 전용 PWA 매니페스트 (`start_url: ./widget.html`) |
| `icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | ~137 KB | PWA 앱 아이콘 에셋 |
| `robots.txt` | 26 B | `User-agent: * / Disallow: /` (검색엔진 색인 차단) |

> **미존재 항목:** `.github/workflows/`, `package.json`, 테스트 코드, `AGENTS.md`, 소스 분리(`src/`), 백엔드 `Code.gs` 파일은 저장소에 포함되어 있지 않음.

---

## 2. 프론트엔드 아키텍처 (`index.html`)

### 2.1 CSS 구성 (19~339행)
- **누적 패치 방식:** 초기 v2.x 기본 스타일 위에 `v3.6 가시 개선 30`, `v3.6.1 모바일 밀림 방지`, `v3.7 상단 메뉴 제거`, `v3.7 다크/라이트 대비 고정`, `v3.7 팔레트 고정`, `v3.7 Office 메뉴` 블록이 순차적으로 덮어쓰기(override) 형태로 누적되어 있음.
- **테마 & 팔레트:**
  - 최종 고정 팔레트: 피치(`#FFC6AC`), 크림(`#FFF6DC`), 세이지(`#C4C1A4`), 그레이(`#9E9FA5`).
  - 다크 모드: `html[data-theme="dark"]` 속성 기반. 미설정 시 19:00~05:59 자동 다크.
  - 감정 동적 테마(`applyMoodTheme`): `document.documentElement.style.setProperty`로 `--pri`, `--accent`, `--acc`, `--hero1~3`를 런타임에 덮어씀(팔레트 고정 규칙과 충돌 가능).
- **모바일 반응형 (`@media(max-width:640px)`):**
  - 데스크톱: 상단 `#main-tabs`(3개) + `#sub-tabs`(6개), 900px 이상에서 Today/Insights 12컬럼 벤토 그리드.
  - 모바일(≤640px): 상단 탭 숨김, 하단 고정 5버튼 `.bottom-dock` + `더보기` 3열 그리드(`.more-menu`, 10개 탭 전체) 노출, `overflow-x: clip`, `minmax(0,1fr)` 밀림 방지 적용.
  - **CSS 결함:** 160행 `.offline-bar{display:none!important}`가 40행 `.offline-bar.show{display:block}`를 무효화하여 오프라인 배너가 영구 비노출됨.

### 2.2 JavaScript 전역 상태 및 화면 전환 구조
- **전역 상태 변수:**
  - 설정/캐시/큐: `cfg`, `cache`(15개 시트 키), `pendingQueue`
  - UI 탭 상태: `currentTab` (`today`), `meSubTab`, `mandalartSubTab`, `manageSubTab`
  - 입력 상태: `selectedMoods`, `quickDefault`, `quadState`, `selectedSat`, `selectedTheme`, `selectedGoalId`, `captureText`, `selectedDurationMin`, `customDurationMin`, `captureDayOffset`, `captureTime`, `gratitude`
  - 외부 연동 상태: `habitState`, `plannerState`, `mandalartInfo`, `archiveThemes`, `photoDataCache`, `pendingPhoto`, `officeTimer`, `heatZoom`
- **화면 전환(`switchTab(t)`):**
  - DOM `.panel` 10개 중 `#tab-${t}`에 `.active` 클래스 토글 → `render()` → 해당 탭 렌더 함수 실행 → `enhanceVisuals()`가 DOM 후처리(Hero Focus, 잔디, 레이더, North Star, 포스터, 스펙트럼, 플래너 블록 등)를 삽입하는 **2단계 렌더링(innerHTML + DOM 주입)** 구조.
  - 탭 전환 시 `triggerBackgroundSync()`가 5초 쓰로틀링(`lastBgSync`)으로 15개 시트+외부 데이터를 백그라운드 재동기화.
  - **결함:** URL 해시(`#vision` 등) 라우팅 미구현, `render()`마다 `innerHTML` 전체 교체로 입력 포커스 손실 가능성 존재.

---

## 3. 백엔드 통신 · 인증 · 데이터 동기화 구조

### 3.1 Google Apps Script 호출 방식 (`apiPost`)
- **엔드포인트:** 사용자가 설정 모달에서 입력한 Apps Script Web App URL (`https://script.google.com/macros/s/.../exec`).
- **전송 방식:** `fetch(cfg.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: cfg.token, ...bodyObj }) })`
  - CORS 프리플라이트(`OPTIONS`)를 회피하기 위해 `application/json` 대신 `text/plain`으로 JSON 문자열 전송.
- **프론트엔드가 호출하는 API 모드 (총 20종):**
  - **v2.1 확보본(`Code.gs`)에 존재 (6종):** `read`, `capture`, `sync_goals`, `import_goals`, `insights`, `yearbook`
  - **v2.2~v3.5에서 추가된 것으로 추정·호출 중 (14종, 서버 원본 미확보):** `link_goal`, `set_goal_progress`, `mandalart_years`, `switch_mandalart_year`, `save_me_tracking`, `save_reflection`, `save_vision`, `save_photo`, `get_photo_data`, `save_daily_log`, `habit_list`, `habit_history`, `habit_checkin`, `planner_read`

### 3.2 Google Sheets 읽기/쓰기 방식
- **읽기:** `ALL_SHEETS` 15개 탭을 `Promise.allSettled`로 개별 `POST { mode: "read", sheet }` 요청(동기화 1회당 최소 19~20회 HTTP POST 발생 → Apps Script 동시성·지연 병목 요인).
- **쓰기:** 모든 쓰기는 Apps Script `doPost`를 경유. v2.1 `Code.gs` 기준 `LockService.getScriptLock()`, `requestId` 기반 중복 방지, 수식 인젝션 방지(`'`), `LIFE_BOARD_TOKEN` 검증 적용.
- **외부 시트 직접 연결(v3.4~v3.5):** 습관 트래커(`1rlqntrs...`), 의상 플래너(`1qtZoKXl...`)는 프론트엔드가 직접 Google Sheets API를 부르지 않고 메인 Apps Script의 `habit_*`, `planner_read` 모드를 통해 중계하는 구조.

### 3.3 인증 방식 및 보안 리스크
- **방식:** 공유 비밀 토큰(`LIFE_BOARD_TOKEN`)을 클라이언트가 매 POST 요청 body에 평문 포함하여 전송.
- **저장 위치:** 브라우저 `localStorage("lifeboard_v21_config")`에 평문 JSON 저장.
- **리스크:** OAuth/세션 만료 없음, XSS 발생 시 토큰 탈취 가능, `robots.txt`만으로는 공개 GitHub Pages URL 자체 접근을 막지 못함(단, 토큰 없이는 데이터 미노출).

---

## 4. 캐시 · 동기화 대기열 · PWA · 배포

### 4.1 `localStorage` 키 목록 (12종)
| 키 | 용도 | 서버 동기화 여부 |
|---|---|---|
| `lifeboard_v21_config` | `apiUrl`, `token`, `lastSync` | 로컬 전용 |
| `lifeboard_v21_cache` | 15개 시트 JSON 스냅샷 | 읽기 캐시 |
| `lifeboard_v21_pending_queue` | `capture` 실패 요청 재시도 대기열 | 재전송 대상 |
| `lifeboard_v27_moods` / `lifeboard_v27_quad` / `lifeboard_v27_quick_default` | 감정 선택·사분면·빠른기록 기본값 | 로컬 전용 |
| `lifeboard_font` / `lifeboard_theme` | 폰트·다크모드 설정 | 로컬 전용 |
| `lifeboard_me_plan` / `lifeboard_me_checks` / `lifeboard_me_reward` / `lifeboard_me_pending` | Me-tracking STEP 3~N 로컬 저장 및 pending 플래그 | `MeTracking` 시트 양방향 병합 |
| `lifeboard_north_star` | Me 탭 North Star 문장 | **로컬 전용(미동기화)** |
| `lifeboard_office_kanban` | Office 콘텐츠 칸반 | **로컬 전용(미동기화)** |

### 4.2 동기화 대기열 (`pendingQueue`)
- `sendCapture()` 실패 시 `requestId`(UUID)와 함께 `pendingQueue`에 적재.
- `window.addEventListener("online")` 시 자동 순차 재전송 + Today 화면에서 수동 `재시도`/`삭제` 제공.
- **한계:** `save_reflection`, `save_vision`, `save_daily_log`, `habit_checkin`, `sync_goals` 등 다른 쓰기 작업은 대기열 보호 대상에서 제외됨.

### 4.3 PWA 및 Service Worker (`sw.js`)
- 캐시 이름: `lifeboard-pwa-v30`.
- `install`: `CORE_SHELL` 6개 + `OPTIONAL_ASSETS` 3개 프리캐시 후 `skipWaiting()`.
- `activate`: 구버전 캐시 삭제 후 `clients.claim()`.
- `fetch`: 동일 origin GET만 가로챔(Apps Script 등 외부 요청 우회). HTML은 **Network-First**(오프라인 시 캐시 폴백), 정적 에셋은 **Cache-First**.

### 4.4 기존 배포 방식 및 GitHub Actions
- **GitHub Pages:** `build_type: "legacy"`, 소스 `main` 브랜치 `/` 루트, HTTPS 강제(`https_enforced: true`), 공개 저장소(`public: true`).
- **GitHub Actions:** 저장소 내 커스텀 워크플로우 없음. GitHub 내장 `dynamic/pages/pages-build-deployment`만 활성화되어 `main` 푸시 시 자동 배포.

---

## 5. 날짜/시간대 처리 및 오류 처리

### 5.1 날짜 및 시간대 불일치 (고위험 결함)
1. **프론트엔드 혼용:** `localDateStr()`는 브라우저 로컬 타임존(KST) 기준이나, `last7Counts()`(2027행)와 `grassHtml()`(2042행)는 `d.toISOString().slice(0,10)`(UTC)을 사용하여 **한국시간 00:00~09:00 사이 날짜가 전날로 밀림**.
2. **스프레드시트 타임존 파편화:**
   - `2027 만다라트 결산 템플릿`, `건강 되찾기 습관 트래커`, `2026 만다라트 결산 템플릿`: **`America/Los_Angeles`**
   - `근력·유산소 운동 기록`, `의상 플래너`, `월급 관리 예산 플래너`: **`Etc/GMT`**
   - 어느 시트도 **`Asia/Seoul`**로 통일되어 있지 않아 Apps Script `Utilities.formatDate` 또는 시트 `TODAY()`/`NOW()` 수식 사용 시 날짜 불일치 위험이 높음.

### 5.2 오류 처리 현황
- `apiPost`는 JSON 파싱 실패 및 `!data.ok`를 `Error`로 throw하고 각 호출부에서 `toast()`로 노출.
- `syncAllSheets`는 `Promise.allSettled`로 개별 시트 실패를 흡수하되, 첫 번째 시트(`Goals`) 실패만 치명적 오류로 표시(나머지 14개 시트 실패는 조용히 무시됨).
- `loadPhotoData`, `loadMandalartYears`, `meMergeFromSheet` 등은 `.catch(()=>{})`로 오류를 침묵 처리.
