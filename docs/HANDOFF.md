# Handoff — Life Board OS (STEP 02 → STEP 03)

- **최종 갱신:** 2027-01-02
- **작업 브랜치:** `dev/life-board-os` (프로덕션 `main` @ `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` 무변경)
- **STEP 02 리팩터링 전 Git 번들 백업 (Git 외부):** `/home/antigravity/backups/life-board-os-step02-pre/lb-2027-step02-pre.bundle`

---

## 1. 직전 단계 완료 요약 (STEP 02)

1. **프론트엔드 점진적 모듈화 완료 (`v3.8-modular`):**
   - 단일 `index.html`(2,171줄)을 99줄 엔트리 셸 + `css/` 6파일 + `js/` 9파일 + `components/` 7파일 + `modules/` 12파일(11개 화면 + 레지스트리)로 분리.
   - 빌드 도구·외부 프레임워크 없이 순수 ES Modules로 구성하여 GitHub Pages 정적 배포(`/lb-2027-fee04c3530c1/`) 및 PWA(`sw.js` `lifeboard-pwa-v31`) 동작 유지.
2. **STEP 02 필수 기반 14항목 구현 완료:**
   - 중앙 상태 스토어(`js/state.js`), 해시 라우팅 및 뒤로가기/새로고침·스크롤 복원(`js/router.js`), 공통 API/오류 처리(`js/api.js`, `js/sync.js`), 표준 로딩/빈 데이터/오류 화면(`components/cards.js`), 공통 폼 유효성 검사(`js/validation.js`), 설정 가능한 날짜·시간대(`Asia/Seoul`)·숫자·통화(`KRW`) 포맷(`js/utils.js`), 모듈별 활성/비활성 설정(`modules/settings/index.js`), 레거시 14개 `localStorage` 키 비파괴 마이그레이션(`js/storage.js`).
3. **STEP 01 발견 UI/타임존 결함 일괄 해결:**
   - `#offline-bar` 영구 숨김 제거, 데스크톱 `Manage`/`설정` 메뉴 복구, `#tab-indicator` 잔류 제거, Insights 3축 레이더 `Mandalart` 잘림 해소, Yearbook 월별 포스터 연도 필터 적용, `last7Counts`/`grassHtml` UTC 오차 제거, 모바일 스와이프 배열 확장.
4. **자동화 검증 완료:**
   - `node --test tests/unit/*.test.mjs`: **23/23 PASS**
   - `node tests/e2e/browser_regression.mjs` (헤드리스 Chrome Desktop `1280×800` + Mobile `390×844` + 하위 경로 + 모의 Apps Script CRUD + SW + 뒤로가기/새로고침): **PASS (콘솔 에러 0건)**

---

## 2. BLOCKED / NOT TESTED 항목 (다음 단계 인계)

1. **[BLOCKED] 운영 Apps Script 최신 소스(v3.4/v3.5) 확보:**
   - `2027 만다라트 결산 템플릿`(`1rNUZdeV...`) → `확장 프로그램 > Apps Script`의 최신 `Code.gs` 및 `appsscript.json`은 API 접근 불가. 사용자가 수동 추출하여 비공개 경로에 제공해야 백엔드 확장·배치 API·`docs/API_CONTRACT.md` 작성이 가능.
2. **[NOT TESTED] 라이브 운영 토큰 기반 API 검증:**
   - 운영 토큰 미보유 및 운영 시트 무변경 원칙에 따라 실제 Apps Script 엔드포인트 호출은 미실행. 격리된 테스트용 시트 사본 + 테스트 배포 URL/토큰 확보 후 통합 검증 필요.
3. **[NOT TESTED] 운영 스프레드시트 6종 타임존 정규화 & 건강/운동 SSOT 격리:**
   - 프론트엔드는 `Asia/Seoul`로 통일 완료했으나, 실제 Google Sheets 6개 파일의 타임존(`America/Los_Angeles`/`Etc/GMT`) 변경 및 `근력·유산소 운동 기록` 보관 처리는 사용자 확인 후 별도 데이터 정비 단계에서 수행해야 함.

---

## 3. 다음 단계 (STEP 03) 우선 작업 권고

1. **운영/테스트 백엔드 정비:** v3.5 `Code.gs` 확보 시 `docs/API_CONTRACT.md` 작성, 격리 테스트 환경 구성, 배치 읽기(`read_bundle`) 도입.
2. **디자인 시스템 및 데이터/자동화 잔여 문서 작성:** `docs/DESIGN_SYSTEM.md`, `docs/AUTOMATION_RULES.md`, `docs/CHANGELOG.md`, `docs/KNOWN_ISSUES.md`.
3. **신규 Life Board OS 모듈 단계별 확장:** `modules/` 아래 준비된 슬롯(`habits/`, `health/`, `finance/`, `style/`, `tasks/`, `projects/`, `nutrition/`, `academic/`, `knowledge/`, `rpg/`)을 모듈 레지스트리와 설정 토글에 연결하여 순차 구현.
4. **로컬 전용 기능(`North Star`, `Office 칸반`) 시트 동기화 및 `pendingQueue` 전 쓰기 모드 확장.**

---

## 4. 주의 사항 (`AGENTS.md` 준수)

- 프로덕션 브랜치(`main`) 및 GitHub Pages 배포는 최종 검수 전까지 절대 건드리지 않는다.
- 공개 저장소에 개인정보, 금융기록, 토큰, 인증정보, 비공개 백업을 절대 커밋하지 않는다.
- STEP 03 착수 전 본 저장소의 `dev/life-board-os` 최신 커밋과 `node --test tests/unit/*.test.mjs && node tests/e2e/browser_regression.mjs` 통과 상태를 기준으로 시작한다.
