# Life Board OS — Test Matrix (STEP 01 Baseline & STEP 02 Verification)

- **최종 갱신:** 2027-01-02 (STEP 02 `dev/life-board-os`)

| ID | 영역 | 테스트 시나리오 | STEP 01 결과 | STEP 02 결과 | 검증 근거 |
|---|---|---|---|---|---|
| TM-01 | 초기 로드 | `/lb-2027-fee04c3530c1/` 하위 경로 HTTP 200, 콘솔 에러 및 미처리 예외 0건 | PASS (외부 폰트 에러 존재) | **PASS** | `tests/e2e/browser_regression.mjs` (0 console errors, 0 page exceptions, 0 failed reqs) |
| TM-02 | 미연결 안내 & 설정 검증 | 토큰 미설정 배너·설정 모달 오픈·잘못된 URL/토큰 유효성 거부 | PASS | **PASS** | `tests/unit/validation.test.mjs`, `browser_regression.mjs` |
| TM-03 | 데스크톱 내비 | 11개 전체 메뉴(`Manage`, `설정` 포함) 접근 & 보조 탭 `#tab-indicator` 숨김 | FAIL | **PASS** | `browser_regression.mjs` (전 11탭 진입 + `opacity === "0"` 확인) |
| TM-04 | 모바일 반응형 | `390×844` 뷰포트 가로 넘침 0px, 하단 도크 + `더보기` + 스와이프(`office`/`manage` 포함) | PASS (일부 누락) | **PASS** | `browser_regression.mjs` (전 11탭 `scrollWidth <= clientWidth` 확인) |
| TM-05 | 위젯 딥링크 | `widget.html` → `./#vision` 클릭 시 비전보드 탭 직접 이동 | FAIL | **PASS** | `browser_regression.mjs` (`#vision` -> `#tab-vision.active`) |
| TM-06 | 오프라인 배너 | `#offline-bar.show` 적용 시 `display: block` 정상 노출 | FAIL | **PASS** | `css/components.css` 충돌 제거 + `browser_regression.mjs` computedStyle 확인 |
| TM-07 | Insights 레이더 | 3축 밸런스 SVG `Mandalart` 텍스트 클리핑 없음 | FAIL | **PASS** | `tests/unit/domain_regression.test.mjs` + `browser_regression.mjs` `getBBox()` 검증 |
| TM-08 | Yearbook 필터 | 선택 `yearbookYear` 기준 월별 포스터 집계(타 연도 감정 제외) | FAIL | **PASS** | `tests/unit/domain_regression.test.mjs` + `browser_regression.mjs` 2027/2026 분리 검증 |
| TM-09 | 날짜/시간대 | KST 00:00~08:59 구간 `localDateStr`/`last7Counts`/`grassHtml` 날짜 일치 | FAIL | **PASS** | `tests/unit/utils.test.mjs` + `domain_regression.test.mjs` (`2027-01-02T16:30:00Z` -> `2027-01-03`) |
| TM-10 | 시트 타임존 | 운영 Google Sheets 6개 파일 타임존 `Asia/Seoul` 통일 | FAIL | **NOT TESTED** | STEP 02 프론트 모듈화 범위 외(운영 시트 무변경 유지; 후속 데이터 정비 단계에서 수행) |
| TM-11 | 운동 기록 중복 판정 | 동일 날짜·종목 멀티세트(6그룹 14행) 보존 확인 | PASS | **PASS (유지)** | 운영 시트 무변경 |
| TM-12 | 체중·컨디션 수식 | 빈 주간 구간에서 주간 운동 횟수 `0` 반환 | PASS (건강 트래커) | **PASS (유지)** | 운영 시트 무변경 |
| TM-13 | API 통합 CRUD (라이브 운영) | 실제 운영 Apps Script v3.5 및 운영 토큰 기반 20개 `mode` 라이브 검증 | BLOCKED | **BLOCKED / NOT TESTED** | v3.4/v3.5 바인딩 소스 및 운영 토큰 미확보 (대신 로컬 모의 백엔드로 `read`, `capture`, `habit_*`, `planner_read`, `mandalart_years`, 재시도 대기열, 저장 후 재조회 검증 완료) |
| TM-14 | 보안/프라이버시 | 공개 저장소 내 토큰·개인 데이터 유출 0건 + 마이그레이션 백업 토큰 제외 | PASS | **PASS** | `tests/unit/storage_migration.test.mjs` + `git diff` 검증 |
| TM-15 | 라우팅·뒤로가기·새로고침 | `#me` ↔ `#vision` 브라우저 뒤로가기 + 새로고침 시 탭·데이터 유지 | 신규(STEP 02) | **PASS** | `tests/unit/state_router.test.mjs` + `browser_regression.mjs` |
| TM-16 | 모듈 활성/비활성 | 설정 화면에서 `office` 모듈 비활성 시 내비 숨김/라우터 폴백 및 재활성화 | 신규(STEP 02) | **PASS** | `tests/unit/state_router.test.mjs` + `browser_regression.mjs` |
| TM-17 | 로컬 데이터 마이그레이션 | 레거시 `localStorage` 키 14종 비파괴 마이그레이션 및 멱등성 | 신규(STEP 02) | **PASS** | `tests/unit/storage_migration.test.mjs` |
| TM-18 | PWA Service Worker | `sw.js` (`lifeboard-pwa-v31`) 하위 경로 등록 및 프리캐시 대상 파일 실존 확인 | 신규(STEP 02) | **PASS** | `tests/unit/domain_regression.test.mjs` + `browser_regression.mjs` |
