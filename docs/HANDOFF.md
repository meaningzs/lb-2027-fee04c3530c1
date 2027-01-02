# Handoff — Life Board OS (STEP 06 → STEP 07)

- **최종 갱신:** 2027-01-02
- **작업 브랜치:** `dev/life-board-os` (프로덕션 `main` @ `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` 및 `v3.7` 태그 / `backup/v3.7` 브랜치 무변경)
- **STEP 06 착수 전 Git 번들 백업 (Git 외부):** `/home/antigravity/backups/life-board-os-step06-pre/lb-2027-step06-pre.bundle` (이전 백업: `/home/antigravity/backups/life-board-os-step05-pre/lb-2027-step05-pre.bundle`)

---

## 1. 직전 단계 완료 요약 (STEP 06 — Productivity Vault)

1. **공통 도메인 계산 엔진 (`js/productivity-engine.js`):**
   - Today Dashboard 핵심 지표, Today 습관 카드, PC 우측 요약 패널(`components/right-panel.js`), Universal Search(`components/search-overlay.js`), Productivity Vault(`modules/productivity/index.js`)가 **단일 함수(`computeHabitDaySummary`, `computeTaskDaySummary`, `computeFocusMinutes`, `computeProjectStats`, `computeVaultSummary`)**를 공유해 화면 간 숫자 불일치를 원천 차단.
2. **Habit Tracking & Habit Goal Setting (`health.habits`, `health.checkins`, `health.workout_auto_check`, `health.workouts`, `productivity.habit_settings`):**
   - 매일, 지정 요일, 주 N회(**주간 기준 연속 기록 `N주`**), 월 N회(월간 기준 연속 기록), 목표 수량(`[qty:N]`), 목표 시간(`[min:N]`), 조건부 실행, 운동 기록 연동 자동 완료(`AutoRule="workout"` 및 `운동 자동 체크` 시트) 구현.
   - 휴식일(`rest`), 예정일(`scheduled`), 미기록(`unrecorded`), 미달성(`missed`), 진행 중/부분 달성(`partial`), 건너뜀(`skipped`), 완료(`done`), 자유일/해당 없음(`free`/`off`) 구분 및 월간 히트맵(사각형/원형/작은 점), 보관(`status="보관"`) 및 복원(`status="진행 중"` + Undo) 지원.
   - 확장 목표 설정 원본 `productivity.habit_settings`(`SPREADSHEET_ID_MAIN` · `HabitSettings`, `sheetId: 2027061`)를 `js/data-registry.js` 및 `apps-script/DataSourceRegistry.gs`에 등록(총 36개 원본). 해당 시트 탭이 미연결된 환경에서는 확장 속성 미저장을 정직하게 고지하고 가짜 로컬 저장을 하지 않음.
3. **Task Manager (`activities` 비파괴 확장):**
   - 10개 탭(`Today`, `Tomorrow`, `This Week`, `Yesterday`, `Overdue`, `In Progress`, `Inbox`, `Unrelated`, `Completed`, `Archive`) 및 4종 보기(`목록`, `6열 칸반`, `월간 캘린더`, `우선순위 매트릭스`).
   - 기존 `Activities` 시트 열을 변경하지 않고 `Environment` 열에 파이프(`|`) 구분 이스케이프 토큰(`role`, `project`, `priority`, `loc`, `start`, `est`, `act`, `rec`, `parent`, `ref`, `hist`, `dlg`)으로 13개 업무 속성·하위 업무·반복 업무·마감일 변경 이력을 보존.
4. **Project Manager (`projects` + 연결 업무 집계):**
   - 전체/완료/미완료 업무 수, 진행률, 남은 일수(`D-N`), 지연 일수, 관련 자료, 누적 작업 시간, 목표(`GoalID`) 연결 표시. **연결 업무가 0개인 프로젝트는 `progress: null` (`업무 없음`)로 처리하여 자동 100% 왜곡을 방지.**
5. **Pomodoro & Time Tracker (`LS_FOCUS_TIMER` 타임스탬프 + `Activities` `Source="Pomodoro"`):**
   - `25분`/`50분`/`90분`/`사용자 설정`, `짧은 휴식(5분)`/`긴 휴식(15분)`, 일시정지·재개·중지 및 기록·취소, 업무/프로젝트 연결.
   - 매 틱 차감이 아닌 영속 타임스탬프(`segmentStartMs`, `accumMs`) 차이로 남은 시간을 계산하고 `visibilitychange`/`pageshow`에서 즉시 동기화하여 화면 꺼짐·백그라운드·새로고침 후에도 정확한 경과 시간을 복원. 완료/중지된 집중 세션만 `operationId: focus-<sessionKey>`로 멱등 저장하며, 업무 건수에서는 제외하고 집중 시간·업무/프로젝트 실제 작업 시간에만 합산.
6. **Daily Review (`review` 섹션):**
   - 미완료 당일·지연 업무에 대해 `유지`, `내일로 이동`, `날짜 변경`, `위임 표시`, `보관`, `취소` 6종 명시적 처리(+Undo) 지원. 자동 삭제·자동 이동 금지 및 마감일 변경 시 기존 날짜를 `hist:` 배열에 누적 보존(Today TOP 3 연기 액션에도 동일 적용).
7. **내비게이션 & 검색 승격 (`js/config.js`, `components/navigation.js`, `components/search-overlay.js`, `sw.js`):**
   - 활성 모듈을 12개(`productivity` 추가)로 확장하고 사이드바 `준비 중` 목록에서 `tasks`, `projects`를 승격 제거(남은 `준비 중` 5개: `health`, `finance`, `style`, `academic`, `knowledge`).
   - Universal Search에서 프로젝트·할 일·집중·습관 검색 결과가 `Productivity Vault` 해당 섹션으로 직접 연결됨. PWA 캐시 `lifeboard-pwa-v35` 갱신.

---

## 2. 관련 파일 목록 (STEP 06)

- **신규 파일:** `js/productivity-engine.js`, `modules/productivity/index.js`, `tests/unit/step06_productivity_engine.test.mjs`, `tests/e2e/step06_productivity_e2e.mjs`
- **수정 파일:** `apps-script/DataSourceRegistry.gs`, `js/data-registry.js`, `js/config.js`, `js/sync.js`, `js/router.js`, `js/today-engine.js`, `modules/registry.js`, `modules/today/index.js`, `components/navigation.js`, `components/right-panel.js`, `components/search-overlay.js`, `css/components.css`, `index.html`, `sw.js`, `tests/helpers/mock_apps_script_runtime.mjs`, `tests/unit/design_system_components.test.mjs`, `tests/e2e/step04_ui_audit.mjs`, `docs/{PROJECT_STATUS,HANDOFF,TEST_MATRIX,DATA_SOURCE_MAP,DATA_DICTIONARY,TODAY_WIDGETS_SPEC}.md`

---

## 3. BLOCKED / NOT TESTED 항목

1. **[BLOCKED] 운영 Apps Script 최신 소스(v3.4/v3.5) 확보 및 운영 배포:** 컨테이너 바인딩 제한 유지. 운영 배포 미실행.
2. **[BLOCKED / NOT TESTED] 실제 운영 토큰·실제 Google Sheets/Drive 라이브 검증 및 운영 메인 시트 `HabitSettings` 탭 생성:** 운영 원본 무변경 원칙 유지(격리 모의 `.gs` VM으로 검증 완료).
3. **[NOT TESTED] 실물 모바일 단말 물리 슬립/백그라운드 및 소프트 키보드 수동 검수:** 헤드리스 Chrome 타임스탬프 새로고침 복원 및 `360×800`·`390×844`·`412×915` 에뮬레이션 검증 완료.
4. **[미구현 모듈·카테고리 — 정직한 `준비 중` 표시]:** Quick Add 4종(`식사`, `이체`, `논문`, `책`) 및 전용 도메인 모듈(`Health / Fitness OS · Nutrition Tracker`, `Finance OS`, `Style OS`, `Academic OS`, `Knowledge / Second Brain · PARA`, `RPG`).

---

## 4. 다음 단계 (STEP 07) 착수 가이드

- 기준 브랜치: `dev/life-board-os` 최신 커밋
- 착수 전 회귀 확인 명령:
  ```bash
  node --test tests/unit/*.test.mjs && node tests/e2e/step06_productivity_e2e.mjs && node tests/e2e/step05_today_e2e.mjs && node tests/e2e/browser_regression.mjs && node tests/e2e/step04_ui_audit.mjs
  ```
- 우선 과제:
  1. STEP 07 지정 도메인(예: `Fitness OS` & `Nutrition Tracker` / `Health` 모듈)을 구현하고, `PLANNED_SIDEBAR_MODULES`의 `health`, Quick Add의 `meal`, Today의 `식사 요약` 카드, Universal Search의 `운동 종목` 상세 이동을 실제 원본 기반 화면으로 승격.
  2. v3.7 고정 4색 테마(`#FFC6AC`, `#FFF6DC`, `#C4C1A4`, `#9E9FA5`), 기존 시트 수식 열(`운동 기록`, `체중 및 컨디션`, `운동 자동 체크`) 100% 보호, `operationId` 중복 방지, Undo Banner, 화면 간 수치 일치 원칙을 지속 준수.
