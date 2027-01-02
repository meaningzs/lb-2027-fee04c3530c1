# Life Board OS — Test Matrix (STEP 01 ~ STEP 06)

- **최종 갱신:** 2027-01-02 (STEP 06 `dev/life-board-os`)

| ID | 영역 | 테스트 시나리오 | STEP 05 결과 | STEP 06 결과 | 검증 근거 |
|---|---|---|---|---|---|
| TM-01 | 초기 로드 | `/lb-2027-fee04c3530c1/` 하위 경로 HTTP 200, 콘솔 에러 및 미처리 예외 0건 | PASS | **PASS** | `browser_regression.mjs`, `step04_ui_audit.mjs`, `step06_productivity_e2e.mjs` |
| TM-02 | 미연결 안내 & 설정 검증 | 토큰 미설정 상태(`인증 필요`)·가짜 저장 차단·잘못된 URL/토큰 유효성 거부 | PASS | **PASS** | `validation.test.mjs`, `browser_regression.mjs`, `step06_productivity_e2e.mjs` |
| TM-03 | 데스크톱 내비 | 12개 전체 활성 메뉴(`Productivity Vault` 포함) 접근, 보조 탭 `#tab-indicator` 숨김, `준비 중` 5모듈 정직 표시 | PASS | **PASS** | `design_system_components.test.mjs`, `browser_regression.mjs`, `step04_ui_audit.mjs` |
| TM-04 | 모바일 반응형 | `360×800`·`390×844`·`412×915` 전 12탭 + Productivity 5섹션/4뷰 가로 넘침 0px, 5슬롯 하단 도크 | PASS | **PASS** | `step04_ui_audit.mjs`, `step06_productivity_e2e.mjs` |
| TM-05 | 위젯 딥링크 | `widget.html` → `./#vision` 클릭 시 비전보드 탭 직접 이동 | PASS | **PASS** | `browser_regression.mjs` |
| TM-06 | 오프라인 배너 | `#offline-bar.show` 적용 시 `display: block` 정상 노출 | PASS | **PASS** | `browser_regression.mjs` |
| TM-07 | Insights 레이더 | 3축 밸런스 SVG `Mandalart` 텍스트 클리핑 없음 | PASS | **PASS** | `domain_regression.test.mjs`, `browser_regression.mjs` |
| TM-08 | Yearbook 필터 | 선택 `yearbookYear` 기준 월별 포스터 집계 | PASS | **PASS** | `domain_regression.test.mjs`, `browser_regression.mjs` |
| TM-09 | 날짜/시간대 | KST 00:00~08:59 구간 `localDateStr`/`last7Counts`/`grassHtml` 날짜 일치 | PASS | **PASS** | `utils.test.mjs`, `domain_regression.test.mjs` |
| TM-10 | 운영 시트 타임존 | 실제 운영 Google Sheets 6개 파일 타임존 `Asia/Seoul` 통일 | NOT TESTED | **NOT TESTED** | 운영 시트 무변경 원칙 및 사용자 결정 대기 |
| TM-11 | 운동 기록 중복 판정 | 9열 복합키 dry-run 멀티세트 보존 + 불확실 행 충돌 격리 + 사본 시험 병합 | PASS | **PASS** | `dedup_and_masterplan.test.mjs` |
| TM-12 | 체중·컨디션 수식 | 빈 주간 `COUNTA(#N/A)=1` 버그 vs `MAP/LAMBDA+ROWS` 정본 분리 검증 | PASS | **PASS** | `dedup_and_masterplan.test.mjs` |
| TM-13 | 운영 라이브 API CRUD | 실제 운영 토큰·실제 Apps Script 배포 엔드포인트 및 운영 `HabitSettings` 탭 호출 | BLOCKED / NOT TESTED | **BLOCKED / NOT TESTED** | 운영 v3.4/v3.5 소스 미확보 및 운영 토큰 미보유(운영 무변경 유지) |
| TM-14 | 보안/프라이버시 | 공개 저장소 내 토큰·개인 데이터 유출 0건 + 테스트 합성 데이터 전용 확인 | PASS | **PASS** | `storage_migration.test.mjs`, `apps_script_unified_api.test.mjs`, `git diff` 점검 |
| TM-15 | 라우팅·뒤로가기·새로고침 | `#me` ↔ `#vision` 및 `#productivity/<section>` 새로고침 시 탭·섹션·타이머·원본 재조회 유지 | PASS | **PASS** | `state_router.test.mjs`, `browser_regression.mjs`, `step06_productivity_e2e.mjs` |
| TM-16 | 모듈 활성/비활성 | 설정 화면 모듈 토글 및 내비/라우터 폴백 | PASS | **PASS** | `state_router.test.mjs`, `browser_regression.mjs` |
| TM-17 | 로컬 데이터 마이그레이션 | 레거시 `localStorage` 키 14종 비파괴 마이그레이션 | PASS | **PASS** | `storage_migration.test.mjs` |
| TM-18 | PWA Service Worker | `sw.js` (`lifeboard-pwa-v35`) 등록 및 신규 Productivity 모듈 포함 모든 프리캐시 경로 실존 검증 | PASS | **PASS** | `domain_regression.test.mjs`, `browser_regression.mjs` |
| TM-19 | Data Source Registry & 보안 게이트 | 36개 원본(`productivity.habit_settings` 포함) 필수 15필드, 임의 시트/범위 차단, 수식 열 쓰기 차단 | PASS | **PASS** | `data_registry.test.mjs`, `apps_script_unified_api.test.mjs`, `step06_productivity_engine.test.mjs` |
| TM-20 | 통합 API 12종 & 전 도메인 CRUD | 격리 `.gs` VM 환경에서 `productivity.habit_settings` 포함 전 도메인 생성·조회·수정·보관·복원·배치 | PASS | **PASS** | `apps_script_unified_api.test.mjs`, `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-21 | 수식 열·서식 무손상 | CRUD·배치·습관/업무/집중/리뷰 작업 전후 모든 스프레드시트 수식 셀 100% 동일 보존 | PASS | **PASS** | `apps_script_unified_api.test.mjs`, `step05_today_e2e.mjs`, `step06_productivity_e2e.mjs` |
| TM-22 | 무결성(중복요청·충돌·잠금·부분실패) | `operationId` 멱등 재실행(`focus-<sessionKey>` 포함), `expectedVersion` 409 충돌, `LockService` 경합 | PASS | **PASS** | `apps_script_unified_api.test.mjs`, `sync_status_ui.test.mjs` |
| TM-23 | 9단계 동기화 상태 UI | 정상·동기화 중·부분 성공·오프라인·저장 대기·인증 필요·충돌 발생·동기화 실패·마지막 성공 시각 | PASS | **PASS** | `sync_status_ui.test.mjs`, `browser_regression.mjs` |
| TM-24 | 2027 마스터플랜 파서 | 66개 목표 후보 추출 + 템플릿 표식 감지 시 전원 `PENDING_REVIEW` 유지 | PASS | **PASS** | `dedup_and_masterplan.test.mjs`, `apps_script_unified_api.test.mjs` |
| TM-25 | 고정 팔레트 & 명암비 | v3.7 4색(`#FFC6AC`, `#FFF6DC`, `#C4C1A4`, `#9E9FA5`) 유지 + 라이트 `5.27:1+` / 다크 `8.18:1` | PASS | **PASS** | `design_system_components.test.mjs`, `step04_ui_audit.mjs` |
| TM-26 | 18종 공통 UI 컴포넌트 | KPI·Progress·HabitGrid·Calendar·WeeklyTimeline·Kanban·ChartCard·QuickAdd·Search·FilterChips·Modal·BottomSheet·Confirm·Toast·Undo·Empty·Error·Skeleton | PASS | **PASS** | `design_system_components.test.mjs`, `step04_ui_audit.mjs` |
| TM-27 | 6개 해상도 화면·겹침·가림·터치 검증 | `360×800`~`1920×1080` 전 12탭 가로 넘침 0px, 버튼/브랜드 겹침 0건, 하단 도크 가림 0건, `>= 44px` 터치 영역 | PASS | **PASS** | `step04_ui_audit.mjs`, `step05_today_e2e.mjs`, `step06_productivity_e2e.mjs` |
| TM-28 | 사용자 편의 기능 | 카드 순서/숨기기+Undo, 즐겨찾기, 최근 입력값, 다크 모드, 글자 크기, 개인정보 가리기, 모바일 카드 테이블, 키보드 탐색, 애니메이션 감소 | PASS | **PASS** | `design_system_components.test.mjs`, `step04_ui_audit.mjs` |
| TM-29 | 실물 모바일 기기 물리 키보드·슬립 수동 검수 | 실제 iOS/Android 단말 소프트 키보드 팝업, 물리 화면 꺼짐(OS 슬립), 실물 한 손 터치 수동 확인 | NOT TESTED | **NOT TESTED** | 원격 헤드리스 환경 제약(타임스탬프 역산+새로고침 복원 및 모바일 에뮬레이션 검증 완료) |
| TM-30 | Today 상단·날짜 변경·진행률 | 시간대별 인사말, 도또 프로필, 날짜·요일, 올해/이번 달/이번 주 진행률, 동기화 상태, 컨디션(`미기록` 구분), 날짜 변경기 | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step05_today_e2e.mjs` |
| TM-31 | 오늘의 핵심 지표 8종 (`0` vs `미기록`) | 업무·습관·집중시간·운동·예산사용률·오늘지출·다음일정·목표진행률 빈 데이터(`미기록`) vs 실제 `0` 구분 | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step05_today_e2e.mjs` |
| TM-32 | 핵심 업무 TOP 3 | 최대 3개 고정(새로고침 유지), 기한·역할·프로젝트·우선순위·예상시간, 완료/연기(`hist:` 이력 보존)+Undo | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step05_today_e2e.mjs` |
| TM-33 | Today 주요 카드 11종 + 커스터마이징 | 일정·습관·운동·식사(준비 중)·코디·최근지출·프로젝트·연구/독서·빠른메모·감사·하루회고 표시/숨기기/순서 변경 | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step05_today_e2e.mjs` |
| TM-34 | Universal Quick Add 21종 | 17종 실제 지정 원본 쓰기·재조회·새로고침 유지·`operationId` 중복 방지·Undo + 4종 준비 중 차단 | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step05_today_e2e.mjs` |
| TM-35 | Universal Search 10종 | 프로젝트·할 일·집중·습관은 `Productivity Vault`로 직접 연결, 미구현 도메인(운동·의류·지출·논문·책)은 정직 안내 | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-36 | 상황별 모드 6종 | 기본·출근·연구·운동·개인사업·휴식 모드별 카드 순서·숨김·즐겨찾기 저장 및 새로고침 유지 | PASS | **PASS** | `step05_today_dashboard.test.mjs`, `step05_today_e2e.mjs` |
| TM-37 | 모바일 한 손 조작 (2터치) | `390×844`·`360×800` 중앙 `＋` 썸존(>=44px) → 2터치 Quick Add 진입 및 Plan 시트 → Productivity 진입 | PASS | **PASS** | `step05_today_e2e.mjs`, `step06_productivity_e2e.mjs` |
| TM-38 | Habit Tracking & 주간 연속 기록 | 매일·지정요일·주 N회(`주` 기준 연속 기록)·월 N회·수량·시간·조건부·운동 자동 완료, 휴식/예정/미기록/미달성/완료 구분, 월간 히트맵, 완료/건너뛰기/메모+Undo | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-39 | Habit Goal Setting & 보관/복원 | 시작/종료일·빈도·수량·색상·아이콘·히트맵 디자인·자동 완료 조건(`HabitSettings` 저장 및 미연결 시 정직 안내), 보관·복원+Undo | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-40 | Task Manager (10탭 · 13속성 · 4뷰) | `Today`~`Archive` 10탭, 13속성(`Environment` 비파괴 인코딩), 하위 업무, 반복 업무 다음 회차 자동 생성, 목록·6열 칸반·캘린더·우선순위 매트릭스 보기 | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-41 | Project Manager (0업무 가드) | 전체/완료/미완료 업무 수, 진행률, 남은 일수/지연 일수, 관련 자료, 누적 작업 시간, 목표 연결, **업무 0개 프로젝트 자동 100% 처리 금지(`업무 없음`)** | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-42 | Pomodoro & 타임스탬프 복원 | 25/50/90/사용자 설정, 짧은/긴 휴식(휴식 시간 미기록), 일시정지/재개, 업무/프로젝트 연결, 타임스탬프 기반 백그라운드/새로고침 경과 시간 복원 및 `Activities` 실제 집중 기록 | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-43 | Daily Review (비파괴 · 마감일 이력) | 미완료 업무 유지·내일로 이동·날짜 변경·위임 표시·보관·취소 선택 처리, 무단 자동 삭제 금지 및 기존 마감일 `hist:` 이력 보존 | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
| TM-44 | Today · Right Panel · Quick Add · Search · Vault 수치 일치 | 완료/예정 습관, 완료/전체 업무, 집중 시간, 활성 프로젝트 수치가 전 화면에서 100% 동일하게 연동 | 신규(STEP 06) | **PASS** | `step06_productivity_engine.test.mjs`, `step06_productivity_e2e.mjs` |
