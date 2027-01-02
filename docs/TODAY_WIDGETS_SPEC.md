# Life Board OS — Today Dashboard 위젯 데이터 출처 및 계산 방식 명세 (STEP 05)

- **버전:** `v3.11-today-dashboard` (STEP 05 완료)
- **기준 브랜치:** `dev/life-board-os`
- **구현 위치:** `js/today-engine.js`, `js/quick-add-catalog.js`, `modules/today/index.js`, `components/quick-add.js`, `components/search-overlay.js`
- **최종 갱신:** 2027-01-02

---

## 1. Today 상단 헤더 (Top Header)

| 항목 | 데이터 출처 | 계산 방식 | 빈 데이터 / 미기록 처리 |
|---|---|---|---|
| **시간대별 인사말** | `Intl.DateTimeFormat(prefs.timezone)` 현재 시각 | `05~11시`: 좋은 아침이에요 / `12~17시`: 좋은 오후예요 / `18~21시`: 수고 많은 저녁이에요 / `22~04시`: 편안한 밤이에요 | 설정된 시간대(`Asia/Seoul` 기본) 기준 항상 산출 |
| **사용자 이름 · 도또 프로필** | `prefs.userName` (기본값 `도또`) | 아바타(첫 글자), 이름, 활성 모드 배지 표시 | 미설정 시 `도또` 기본값 |
| **오늘 날짜 및 요일** | `store.getTodayDate()` + `getKoreanWeekday()` | `formatDate(targetDate)` + UTC 기반 요일 `(일~토)` — 날짜 변경기(`◀`, `<input type="date">`, `▶`, `오늘로`)로 임의 날짜 조회 가능 | 미선택 시 설정 시간대 기준 오늘 날짜 |
| **올해 진행률** | 선택 날짜 `targetDate` + 현재 시각(`isToday`) | `((dayOfYearIndex + dayFraction) / daysInYear) × 100` (소수점 1자리). `targetDate === today`이면 시·분 비율 반영, 과거 날짜 `dayFraction = 1`, 미래 날짜 `0` | 윤년(366일) 자동 반영 |
| **이번 달 진행률** | 선택 날짜 `targetDate` | `((dayOfMonth - 1 + dayFraction) / daysInMonth) × 100` (소수점 1자리) | 월별 말일(28/29/30/31일) 자동 반영 |
| **이번 주 진행률** | 선택 날짜 `targetDate` (ISO 월~일) | `((isoWeekIdx + dayFraction) / 7) × 100` (월=0 … 일=6) | ISO 월요일 시작 기준 |
| **동기화 상태** | `computeSyncStatus(state)` | 헤더 `#sync-status-pill`과 동일한 9단계 상태 계산(정상·동기화 중·부분 성공·오프라인·저장 대기·인증 필요·충돌 발생·동기화 실패·마지막 성공 시각) | 미연결 시 `인증 필요` |
| **오늘의 컨디션** | 1순위 `unifiedCache["health.body_condition"]` (`date === targetDate`), 2순위 `cache.Emotions` (`Date === targetDate`) | 무릎 상태 + 체중(kg) + 최근 감정 조합 표시 | 두 원본 모두 해당 날짜 기록이 없으면 `미기록` 표시(임의 수치 표시 금지) |

---

## 2. 오늘의 핵심 지표 8종 (`0` vs `미기록` 엄격 구분)

모든 지표는 `computeTodayMetrics(state, targetDate)`에서 `{ status: "ok" | "zero" | "unrecorded", displayValue, sub, sourceKey }`를 반환하여 **`0`(실제 기록/동기화됨, 해당일 값 0)**과 **`미기록`(미동기화 또는 기준 대상 없음)**을 명확히 구분한다.

| # | 지표 | 데이터 출처 (`sourceKey`) | 계산 방식 | `미기록` 조건 | `0` 조건 | 타 화면 일치 보장 |
|---|---|---|---|---|---|---|
| 1 | **완료 / 전체 업무** | `activities` (`Date === targetDate`, `QuickMood`/`Pomodoro`/`archived`/`cancelled` 제외) | `완료(Status=completed/done/완료/"") / 전체` | 해당 날짜 업무·활동 0건 (`미기록`) | 업무 1건 이상이나 완료 0건 (`0/N`) | `Productivity Vault > Tasks(Today)` 및 Vault 헤더와 100% 동일 |
| 2 | **완료 / 예정 습관** | `health.habits` + `health.checkins` + `health.workout_auto_check`/`health.workouts` + `productivity.habit_settings` | `computeHabitDaySummary`: 오늘 예정/추적 대상 습관(휴식일·해당 없음·기간 달성 주/월 N회 제외) 중 완료 수 | 습관 미동기화 또는 오늘 예정 습관 0개 (`미기록`) | 예정 습관 ≥ 1이나 달성 0건 (`0/N`) | 우측 패널 `오늘의 습관`·Today 습관 카드·`Productivity Vault`와 동일 |
| 3 | **집중 시간** | `activities` (`Pomodoro` 세션 포함 완료 & 비-기분 활동 `DurationMin`) | `sum(Number(DurationMin) || 0)` | 해당 날짜 활동/세션 0건 (`미기록`) | 활동은 있으나 `DurationMin` 합계 0 (`0분`) | `Productivity Vault > Focus` 및 `Insights` `weeklyTimeReport`와 동일 |
| 4 | **운동 여부** | `health.workouts` (`date === targetDate`) | 해당 날짜 운동 세트 수 집계 (`> 0`이면 `완료`) | `health.workouts` 미동기화 (`미기록`) | 동기화됐으나 해당 날짜 0세트 (`미실시 (0)`) | `health.workouts` 단일 정본(SSOT) 참조 |
| 5 | **이번 달 예산 사용률** | `finance.budgets` (가용 예산) + `finance.expenses` (`YYYY-MM` 지출 합계) | `(이번 달 지출 합계 / 총 가용 예산 합계) × 100` (1자리 %) | 예산 미동기화 또는 가용 예산 ≤ 0 (`미기록`) | 가용 예산 > 0이나 이번 달 지출 0원 (`0.0%`) | 지출 추가·취소 시 즉시 재집계 (`data-sensitive`) |
| 6 | **오늘 지출** | `finance.expenses` (`date === targetDate`) | `sum(Number(amount) || 0)` (`formatCurrency`) | `finance.expenses` 미동기화 (`미기록`) | 동기화됐으나 오늘 지출 0건 (`₩0`) | 최근 지출 카드와 동일 `unifiedCache["finance.expenses"]` |
| 7 | **다음 일정** | `activities` (`Status=scheduled/planned` 또는 `Category="일정"` 또는 미래 날짜) | `Date/Time` 오름차순 첫 번째 예정 항목 | 예정 항목 0건 (`미기록`) | (해당 없음 — 예정 없으면 `미기록`) | 우측 패널 `예정 일정`과 동일 원본 |
| 8 | **현재 목표 진행률** | `goals` (`Progress`) | `Math.round(avg(pctOf(g)))` | 등록 목표 0개 (`미기록`) | 목표 ≥ 1이나 평균 0% (`0%`) | `Mandalart`, `Office`, 우측 패널과 100% 동일 공식 |

---

## 3. 오늘의 핵심 업무 TOP 3 (`computeTop3Tasks`)

- **고정 저장:** `prefs.pinnedTop3Ids` (최대 3개, `localStorage` 영속화). 사용자가 직접 고정(`📌 고정 선택` 또는 `＋ 할 일` 고정 체크)한 항목을 최우선 배치하고, 남은 슬롯은 미완료 당일/기한 초과 업무 → 미완료 목표 순으로 자동 후보 추천 (`Pomodoro` 집중 행 및 `archived`/`cancelled` 제외).
- **표시 항목:** 제목, 고정/추천 배지, 기한(`Date`), 역할(`role`), 프로젝트(`project`), 우선순위(`높음/보통/낮음`), 예상 소요 시간(`DurationMin`).
  - 구조화 메타데이터는 기존 `Activities` 시트 열 구조를 깨지 않도록 `Environment` 열에 `role:...|project:...|priority:...|hist:...` 형식으로 안전 저장.
- **실제 원본 연동 액션:**
  - **완료 체크:** `unifiedUpdateRecord("activities", recordId, { Status: "completed" | "todo" }, { expectedVersion })` + **Undo Banner 실행 취소**.
  - **연기 (+1일):** `unifiedUpdateRecord("activities", recordId, { Date: nextDate, Status: "deferred", Environment: histAppended }, { expectedVersion })` (기존 마감일을 `hist:` 이력으로 보존) + **Undo Banner 실행 취소**.
  - **상세 보기:** 모달에서 전체 메타데이터 확인 및 고정/연기/완료 실행.

---

## 4. Today 주요 카드 목록 (표시/숨기기 · 순서 변경 · 모드별 저장)

| 카드 ID | 카드명 | 데이터 출처 | 상태 |
|---|---|---|---|
| `kpiSummary` | 오늘의 핵심 지표 (8종) | 위 8종 통합 | 구현 완료 |
| `top3` | 오늘의 핵심 업무 TOP 3 | `activities`, `goals`, `projects` | 구현 완료 |
| `schedule` | 오늘의 일정 | `activities` (`Date === targetDate`) | 구현 완료 |
| `habits` | 오늘의 습관 | `health.habits` + `health.checkins` (`computeHabitDaySummary`) | 구현 완료 |
| `workout` | 오늘 운동 | `health.workouts` + `health.split_routines` (요일별) | 구현 완료 |
| `meals` | 식사 요약 | 미구축 (`Nutrition Tracker` STEP 07+ 예정) | **준비 중 (정직 표시, 가짜 데이터 없음)** |
| `outfit` | 오늘의 코디 | `style.outfit_7day` (폴백 `plannerState`) | 구현 완료 |
| `expenses` | 최근 지출 | `finance.expenses` (`data-sensitive`) | 구현 완료 |
| `projects` | 진행 중인 프로젝트 | `projects` (미완료/활성 필터 — `Productivity Vault > Projects`와 동일 기준) | 구현 완료 |
| `researchReading` | 연구 및 독서 목록 | `interests` + `activities` (실제 논문/독서 기록 필터) | 부분 구현 (전용 Academic/독서 DB **준비 중** 명시) |
| `quickMemo` | 빠른 메모 | `inbox` (`Source="QuickMemo"`) 인라인 저장 + Undo | 구현 완료 |
| `gratitude` | 감사 기록 | `vision_photos` (`ItemType="DAILY_LOG"`) | 구현 완료 |
| `dailyReflection` | 하루 회고 | `reflection` (`EntryType="DAILY"`, `Key=targetDate`) + Undo | 구현 완료 |
| `captureHero` / `heroFocus` / `quickActions` / `recentLog` / `grass` | STEP 01–04 기존 Today 기능 5종 | `activities`, `emotions`, `goals` | 기존 기능 100% 보존 |

---

## 5. Universal Quick Add 21종 카테고리 매핑 (`js/quick-add-catalog.js`)

| 상태 | 개수 | 카테고리 및 실제 저장 원본 (`sourceKey`) |
|---|---|---|
| **실제 원본 저장 (구현됨)** | **17종** | 활동(`activities`+`emotions`+`inbox`), 할 일(`activities`), 프로젝트(`projects`), 일정(`activities`), 습관(`health.checkins`), 운동(`health.workouts`), 체중(`health.body_condition`), 컨디션(`health.body_condition`), 지출(`finance.expenses`), 수입(`finance.salary_settings`), 저축(`finance.savings_goals`), 코디(`style.outfit_7day`), 메모(`inbox`), 감정(`emotions`), 사진(`vision_photos` URL/메모 — 파일 업로드는 비전보드 안내), 회고(`reflection`), 목표(`goals`) |
| **기능 준비 중 (저장 차단)** | **4종** | **식사**(Nutrition Tracker 미구축), **이체**(Finance OS 계좌·이체 원본 미구축), **논문**(Academic OS 원본 미구축), **책**(Reading/Knowledge OS 원본 미구축) — 버튼 비활성화 및 안내 문구 표시, 가짜 저장 절대 금지 |

- **중복 저장 방지:** 폼 오픈마다 고유 `operationId`(UUID) 발급 + 전송 중 버튼 잠금(`submitting`) + 서버 `_LB_OP_LOG` 멱등 재실행(`idempotentReplay`).
- **실행 취소(Undo):** `unifiedCreateRecord` 성공 시 Undo Banner 노출 → 클릭 시 `unifiedArchiveRecord`로 비파괴 보관 취소.
- **수식 보호:** 모든 쓰기 페이로드는 `validateWritePayload()`로 `formulaFields`를 원천 제외.

---

## 6. Universal Search 10종 검색 대상 (`components/search-overlay.js`)

| 검색 대상 | 원본 | 결과 클릭 시 동작 |
|---|---|---|
| 목표 | `goals` | `Mandalart` 이동 + `openGoalModal()` 즉시 열기 |
| 프로젝트 | `projects` | 원본 상세 모달 + **`Productivity Vault > Projects` 직접 이동** (STEP 06 승격) |
| 할 일 / 집중 / 활동 | `activities` | 할 일: 원본 상세 모달 + **`Productivity Vault > Tasks` 직접 이동** (`Pomodoro` 집중 세션은 `Focus`, 일반 활동은 `Me > Activities` 이동) |
| 메모 | `inbox` | 원본 상세 모달 + `Manage > Inbox` 이동 |
| 논문 | `interests` + `activities` | 일치 기록 표시 + **Academic OS 전용 원본·상세 화면 준비 중** 명시 |
| 책 | `interests` + `activities` | 일치 기록 표시 + **독서/Knowledge OS 전용 원본·상세 화면 준비 중** 명시 |
| 운동 종목 | `health.workouts` + `health.split_routines` | 원본 레코드 상세 모달 + **Fitness OS 전용 상세 화면 준비 중** 명시 |
| 의류 | `style.wardrobe` + `style.outfit_7day` | 원본 레코드 상세 모달 + `Planner` 이동 + **Style OS 전용 상세 화면 준비 중** 명시 |
| 지출처 | `finance.expenses` | 원본 레코드 상세 모달(`data-sensitive`) + **Finance OS 전용 상세 화면 준비 중** 명시 |
| 태그 (`#`) | `activities`, `emotions`, `inbox`, `reflection`, `vision_photos` | 태그 관련 기록 모달 + **Second Brain 전용 태그 화면 준비 중** 명시 |

---

## 7. 상황별 모드 6종 (`TODAY_CONTEXT_MODES`)

`기본`, `출근`, `연구`, `운동`, `개인사업`, `휴식` 6개 모드를 제공하며, 각 모드별 `{ cardOrder, hiddenCards, favorites }`를 `prefs.modeProfiles[modeId]`에 영속 저장한다. 모드 전환 시 현재 모드의 카드 순서·숨김·즐겨찾기를 저장하고 대상 모드의 구성을 즉시 복원하며, 새로고침 후에도 유지된다.
