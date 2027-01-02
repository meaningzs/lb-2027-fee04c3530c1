# Handoff — Life Board OS (STEP 05 → STEP 06)

- **최종 갱신:** 2027-01-02
- **작업 브랜치:** `dev/life-board-os` (프로덕션 `main` @ `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` 및 `v3.7`/`backup/v3.7` 무변경)
- **STEP 05 착수 전 Git 번들 백업 (Git 외부):** `/home/antigravity/backups/life-board-os-step05-pre/lb-2027-step05-pre.bundle`

---

## 1. 직전 단계 완료 요약 (STEP 05)

1. **Today Dashboard 전면 구축 (`js/today-engine.js`, `modules/today/index.js`, `docs/TODAY_WIDGETS_SPEC.md`):**
   - **상단 헤더:** 시간대별 인사말, `도또` 프로필, 날짜·요일 + 날짜 변경기(`◀/달력/▶/오늘로`), 올해/이번 달/이번 주 진행률, 9단계 동기화 상태, 오늘의 컨디션(`health.body_condition` + `Emotions` 폴백, `미기록` 구분).
   - **핵심 지표 8종:** 완료/전체 업무, 완료/예정 습관, 집중 시간, 운동 여부, 이번 달 예산 사용률, 오늘 지출, 다음 일정, 현재 목표 진행률 — `0`과 `미기록`을 엄격 구분하고 타 화면 수치와 일치.
   - **핵심 업무 TOP 3:** 최대 3개 직접 고정(새로고침 유지), 기한·역할·프로젝트·우선순위·예상 소요 시간 표시, 실제 `activities` 원본 완료 체크(Undo)/내일 연기(Undo)/상세 모달.
   - **주요 카드 11종 + 기존 STEP 04 카드 5종:** 오늘의 일정, 오늘의 습관, 오늘 운동(+요일별 분할 루틴), 식사 요약(정직한 `준비 중`), 오늘의 코디, 최근 지출, 진행 중인 프로젝트, 연구 및 독서 목록, 빠른 메모(`inbox` 인라인+Undo), 감사 기록, 하루 회고(`reflection` 인라인+Undo) + 기존 감정 사분면/Hero Focus/1터치/로그/잔디 100% 보존.
2. **Universal Quick Add 21종 (`js/quick-add-catalog.js`, `components/quick-add.js`):**
   - 모바일 중앙 `＋` 버튼 2터치 입력: 17개 구현 카테고리는 실제 지정 Data Source Registry 원본에 직접 저장 + `operationId` 중복 방지 + Undo Banner 실행 취소.
   - 4개 미구현 카테고리(`식사`, `이체`, `논문`, `책`)는 `준비 중` 상태 명시 및 저장 비활성화(가짜 저장 차단).
3. **Universal Search 10종 (`components/search-overlay.js`, `index.html`):**
   - 목표, 프로젝트, 할 일, 메모, 논문, 책, 운동 종목, 의류, 지출처, 태그(`#`) 통합 검색 및 카테고리 필터 칩.
   - 구현된 상세 화면(`Goals` → 만다라트 모달 등)으로 직접 이동하며, 미구현 도메인 상세 화면은 실제 원본 레코드 필드와 함께 `전용 상세 화면 준비 중`을 정직 표시.
4. **상황별 모드 6종 (`js/config.js`, `js/state.js`):**
   - `기본`, `출근`, `연구`, `운동`, `개인사업`, `휴식` 모드별 위젯 순서·숨김·즐겨찾기 저장 및 새로고침 유지.
5. **통합 캐시 미러링 & PWA 갱신 (`js/unified-client.js`, `js/sync.js`, `sw.js`):**
   - `syncAllSheets()`가 `TODAY_UNIFIED_SOURCES` 15개 원본을 단일 `batchRead`로 동기화하고 레거시 `cache`/`habitState`와 자동 일치시켜 화면 간 숫자 불일치 차단. `sw.js` (`lifeboard-pwa-v34`) 갱신.

---

## 2. BLOCKED / NOT TESTED 항목

1. **[BLOCKED] 운영 Apps Script 최신 소스(v3.4/v3.5) 확보 및 운영 배포:** 컨테이너 바인딩 제한 유지. 운영 배포 미실행.
2. **[NOT TESTED] 실제 운영 토큰·실제 Google Sheets/Drive 라이브 검증:** 운영 원본 무변경 원칙 유지(격리된 모의 `.gs` VM으로 대체 검증).
3. **[NOT TESTED] 실물 모바일 기기 물리 키보드·한 손 실측 수동 확인:** 헤드리스 Chrome `360×800`·`390×844`·`412×915` 에뮬레이션 검증 완료.
4. **[미구현 모듈·카테고리 — 정직한 `준비 중` 표시]:** `식사(Nutrition Tracker)`, `이체(Finance 계좌·이체)`, `논문(Academic OS)`, `책(Reading/Knowledge OS)` 및 전용 도메인 상세 화면(`Tasks`, `Projects`, `Health`, `Finance`, `Style`, `Academic`, `Knowledge`, `RPG`).

---

## 3. 다음 단계 (STEP 06) 착수 가이드

- 기준 브랜치: `dev/life-board-os` 최신 커밋
- 착수 전 확인 명령:
  ```bash
  node --test tests/unit/*.test.mjs && node tests/e2e/step05_today_e2e.mjs && node tests/e2e/browser_regression.mjs && node tests/e2e/step04_ui_audit.mjs
  ```
- 우선 과제:
  1. `Productivity Vault` / `Task & Project Manager` 등 STEP 06 지정 도메인 모듈을 구현하고, `PLANNED_SIDEBAR_MODULES`의 `준비 중` 슬롯과 `components/search-overlay.js`의 상세 이동 경로를 실제 화면으로 승격.
  2. v3.7 4색 고정 테마(`#FFC6AC`, `#FFF6DC`, `#C4C1A4`, `#9E9FA5`), 수식 열 보호, `operationId` 중복 방지, Undo Banner, `docs/TODAY_WIDGETS_SPEC.md` 수치 일치 원칙을 지속 준수.
