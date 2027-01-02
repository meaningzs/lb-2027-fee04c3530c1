# Project Status — Life Board OS

## 현재 상태

- **현재 단계:** **STEP 06 완료** (Productivity Vault · 습관 트래커 & 목표 설정 · Task Manager 10탭/4뷰 · Project Manager · 타임스탬프 기반 Pomodoro/Time Tracker · 비파괴 Daily Review · Today/우측 패널/Quick Add/Search 수치 연동)
- **버전:** `v3.12` (개발 브랜치 `dev/life-board-os`; 프로덕션 `main` @ `9bb3b22` 및 `v3.7` 태그 / `backup/v3.7` 브랜치 무변경; 운영 Apps Script 및 운영 Google Sheets/Drive 원본 무변경)
- **작업 브랜치:** `dev/life-board-os`
- **최종 업데이트:** 2027-01-02

---

## 완료 사항

### Phase 0 (PROMPT 00 — `origin/develop` @ `11fd3e0`)
- 마스터 개발 지침(`AGENTS.md`, `.agents/rules/life-board-os.md`) 및 초기 문서 구성

### STEP 01 (전수조사 · 데이터 분석 · 백업 준비 — `b45b837`)
- 저장소·라이브 앱·Drive·6개 스프레드시트+1개 Docs 전수 조사, 50개 기능 분류, 건강·운동 정밀 비교, Git 외부 백업 완료

### STEP 02 (모듈화 리팩터링 및 공통 기반 구축 — `e3e60fe`)
- 단일 `index.html` → Native ES Modules 기반 엔트리 + `css/` + `js/` + `components/` + `modules/` 분리, STEP 01 UI/타임존 결함 6건 수정, 단위·E2E 회귀 검증

### STEP 03 (Google Sheets · Drive · Apps Script 통합 — `06df925`)
- Data Source Registry(35개 원본), Apps Script v4.0 통합 API 12종 & 무결성 엔진, 중복 대조기, 2027 마스터플랜 파서, 9단계 동기화 상태 UI, 격리 VM/브라우저 E2E 검증 완료

### STEP 04 (디자인 시스템 및 모바일 UI 전면 고도화 — `7d32751`)
- v3.7 고정 4색 팔레트(`#FFC6AC`, `#FFF6DC`, `#C4C1A4`, `#9E9FA5`) 디자인 시스템, PC 3단/태블릿/모바일 5슬롯 하단 도크, 18종 공통 UI 컴포넌트, 사용자 편의 기능 12종, 6개 해상도 검수·캡처 완료

### STEP 05 (Today Dashboard · Universal Quick Add · Universal Search · 상황별 모드 — `fbdc5b3`)
- Today 상단 헤더, 핵심 지표 8종(`0` vs `미기록`), 핵심 업무 TOP 3, 주요 카드 11종+기존 5종, Universal Quick Add 21종, Universal Search 10종, 상황별 모드 6종, `docs/TODAY_WIDGETS_SPEC.md` 완료

### STEP 06 (Productivity Vault · 습관 · 업무 · 프로젝트 · 집중 · 일일 점검 — `dev/life-board-os`)
| 항목 | 상태 | 요약 |
|---|---|---|
| 1. Habit Tracking | 완료 | `health.habits` + `health.checkins` + `health.workout_auto_check`/`health.workouts` 실제 구조 연결. 매일·지정 요일·주 N회·월 N회·목표 시간·목표 수량·조건부 실행·자동 완료 지원. 습관 카드에 습관명·오늘 상태·오늘 기록 수·이번 주/이번 달 진행률·올해 누적·현재/최장 연속 기록·월간 히트맵·완료/건너뛰기/메모 제공. 휴식일·예정일·미기록·미달성·완료 명확 구분, **주 N회 습관 연속 기록은 주간(`주`) 기준으로 계산** |
| 2. Habit Goal Setting | 완료 | 신규 등록 원본 `productivity.habit_settings`(`HabitSettings`) + 원본 `health.habits` 연동: 시작일·종료일·목표 빈도·목표 수량/단위·목표 시간·색상·아이콘·히트맵 디자인(사각형/원형/작은 점)·자동 완료 조건·휴식 요일·보관 및 복원(+Undo). `HabitSettings` 탭 미연결 시 정직하게 안내하고 가짜 저장하지 않음 |
| 3. Task Manager | 완료 | 10개 탭(`Today`, `Tomorrow`, `This Week`, `Yesterday`, `Overdue`, `In Progress`, `Inbox`, `Unrelated`, `Completed`, `Archive`), 13개 속성(제목·프로젝트·생활 영역·시작일·마감일·우선순위·상태·예상 시간·실제 시간·반복 조건·하위 업무·관련 자료·목표 ID)을 기존 `Activities` 열 변경 없이 `Environment` 토큰으로 비파괴 저장. **목록·칸반(6열)·캘린더·우선순위 매트릭스(아이젠하워 4분면)** 4종 보기 및 반복 업무 완료 시 다음 회차 자동 생성 지원 |
| 4. Project Manager | 완료 | `projects` + 연결 업무/집중 세션 집계: 전체/완료/미완료 업무 수, 진행률, 기한까지 남은 일수(`D-N`), 지연 일수, 관련 자료(`OutputURL` + 업무 참고자료), 누적 작업 시간, 만다라트 목표 연결. **업무가 0개인 프로젝트는 자동 100%로 처리하지 않고 `업무 없음`(계산 불가)으로 표시** |
| 5. Pomodoro & Time Tracker | 완료 | `25분`/`50분`/`90분`/`사용자 설정`, `짧은 휴식(5분)`/`긴 휴식(15분)`, 일시정지·재개·중지 및 기록·취소, 업무/프로젝트 연결, 실제 집중 시간만 `Activities`(`Source="Pomodoro"`)에 `operationId` 멱등 기록. **타임스탬프(`segmentStartMs`, `accumMs`) 영속화 기반으로 화면 꺼짐·백그라운드·새로고침 후에도 정확한 경과 시간 복원** |
| 6. Daily Review | 완료 | 당일 및 지연 미완료 업무를 **유지·내일로 이동·날짜 변경·위임 표시·보관·취소** 6가지 중 사용자가 명시적으로 선택해 처리(+Undo). **사용자 동의 없는 자동 삭제·자동 이동이 없으며, 마감일 변경 시 기존 마감일을 `Environment`의 `hist:` 이력으로 보존** |
| 7. 화면 간 숫자 일치 및 내비 승격 | 완료 | `js/productivity-engine.js` 단일 계산 엔진을 Today KPI·Today 습관 카드·우측 요약 패널·Productivity Vault 헤더·Universal Search가 공유하여 완료/예정 습관, 완료/전체 업무, 집중 시간 숫자가 100% 일치. 사이드바 `준비 중` 목록에서 `Tasks`·`Projects`를 제거하고 활성 모듈 `Productivity Vault`(총 12개 활성 모듈)로 승격, Search의 프로젝트·할 일·집중·습관 결과를 실제 화면으로 직접 연결. `sw.js` (`lifeboard-pwa-v35`) 갱신 |

---

## BLOCKED / NOT TESTED 및 남은 작업

- **[BLOCKED] 운영 Apps Script 최신 소스(v3.4/v3.5) 확보 및 운영 배포:** 컨테이너 바인딩 제한으로 기존 운영 v3.5 소스 미확보 상태 유지. 운영 스크립트 교체/배포 미실행(`DataSourceRegistry.gs`에 `productivity.habit_settings` 코드 반영 및 격리 `.gs` VM 검증 완료).
- **[BLOCKED / NOT TESTED] 실제 운영 토큰·운영 Google Sheets 라이브 쓰기/읽기 및 운영 메인 시트 `HabitSettings` 탭 생성:** 운영 원본 무변경 원칙 및 운영 토큰 미보유로 미실행. 운영 반영 시 메인 스프레드시트에 `HabitSettings` 탭(19개 헤더) 추가가 필요하며, 탭 추가 전에도 앱은 오류나 가짜 저장 없이 `HabitSettings 미연결` 안내와 함께 기본 습관 시트 필드만 정직하게 동작함.
- **[NOT TESTED] 실물 모바일 기기(iOS Safari / Android Chrome) 물리 화면 꺼짐(OS 슬립) 및 소프트 키보드 수동 검수:** 타임스탬프 재계산 복원 로직 단위 테스트 및 헤드리스 Chrome 타임스탬프 역산+페이지 새로고침 E2E, `360×800`·`390×844`·`412×915` 모바일 에뮬레이션(가로 넘침 `0px`, 터치 타깃 `>= 44px`) 검증 완료; 실물 단말 수동 검수는 최종 배포 전 단계에서 수행 필요.
- **[미구현 확장 모듈/카테고리 — UI에 `준비 중` 정직 표시]:** Quick Add 4개 카테고리(`식사`, `이체`, `논문`, `책`) 및 사이드바 5개 확장 도메인(`Health`, `Finance`, `Style`, `Academic`, `Knowledge`) + `RPG` — STEP 07 이후 순차 구현 예정.

---

## 테스트 결과 (STEP 06)

- **단위/통합 테스트 (`node --test tests/unit/*.test.mjs`):** **65 / 65 PASS** (실패 0 — 기존 45건 + STEP 06 습관 주기/주간 연속 기록/수량·시간·조건부·운동 자동 완료/보관·복원/업무 메타·10탭·매트릭스·마감일 이력·반복·프로젝트 0업무 가드·타임스탬프 타이머·`HabitSettings` `.gs` VM CRUD·화면 간 숫자 일치 20건)
- **STEP 06 헤드리스 브라우저 E2E (`node tests/e2e/step06_productivity_e2e.mjs`):** **PASS** (미연결 가짜 저장 차단, 습관 목표 생성·부분/완료 수량 체크인·주간 연속 기록·운동 기록 시 자동 완료·건너뛰기·보관/복원, 업무 10탭·4뷰·하위 업무·반복 업무 다음 회차 생성, 업무 0개 프로젝트 `!= 100%`, Pomodoro 일시정지/재개 및 12분 백그라운드 타임스탬프 새로고침 복원·집중 시간 기록, Daily Review 6종 비파괴 처리 및 `hist:` 마감일 이력 보존, Today==Right Panel==Vault==Search 일치, 모바일 `390×844`·`360×800` 가로 넘침 0px & 44px 터치, 수식 100% 무손상, 콘솔 에러 0건)
- **STEP 05 Today 회귀 E2E (`node tests/e2e/step05_today_e2e.mjs`):** **PASS** (콘솔 에러 0건, 수식 100% 무손상)
- **STEP 01–03 회귀 E2E (`node tests/e2e/browser_regression.mjs`):** **PASS** (콘솔 에러 0건, 미처리 예외 0건, 수식 100% 무손상)
- **STEP 04 6개 해상도 UI·대비·겹침 감사 (`node tests/e2e/step04_ui_audit.mjs`):** **PASS** (`360×800`~`1920×1080` 12개 활성 탭 전수 가로 넘침 0px, 겹침 0건, 라이트 최소 대비 `5.27:1` / 다크 `8.18:1`)
- **실제 운영 토큰 기반 라이브 Apps Script/Google Sheets 검증:** **BLOCKED / NOT TESTED**
