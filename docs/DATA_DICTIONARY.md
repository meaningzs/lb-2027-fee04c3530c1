# Life Board OS — Data Dictionary (STEP 03 Updated)

- **기준 일시:** 2027-01-02
- **원칙:** 모든 탭·`sheetId`·헤더 행·수식 열은 실제 Google Sheets API(`gsheets readonly info` / `read --value-render-option FORMULA`) 및 Google Docs API(`gdocs readonly read`) 조회 결과로 검증했다. 개인 원문 데이터(금액·일기·체중·개인 목표 문구 등)는 공개 저장소에 포함하지 않는다.

---

## 1. 시스템 무결성 메타데이터 테이블 (STEP 03 신규 · 메인 시트 숨김 탭)

기존 수식 시트(`운동 기록`, `체중 및 컨디션`, `급여 및 설정`, `예산 항목`, `저축 목표`, `옷장 목록`, `7일 코디 플래너`, `채점표` 등)에 열을 추가·이동하면 `ARRAYFORMULA`/`MAP/LAMBDA`/`VLOOKUP`/`SUMIF` 참조가 깨질 수 있으므로, **원본 시트 열 구조를 전혀 변경하지 않고** 메인 시트 내부 숨김 탭 2개로 ID·버전·이력을 분리 관리한다.

### 1.1 `_LB_RECORD_META` (레코드 ID·버전·소프트 보관 메타데이터)
| 컬럼명 | 타입 | 설명 |
|---|---|---|
| `recordId` | UUID v4 | 전역 고유 레코드 식별자 |
| `sourceKey` | String | `DataSourceRegistry` 기준 원본 키 |
| `nativePrimaryKey` | String | 시트 자체 PK 값(존재 시) |
| `rowNumber` | Integer | 원본 시트 1-indexed 행 번호 |
| `version` | Integer | 낙관적 동시성 제어 버전(1부터 단조 증가) |
| `createdAt` | ISO-8601 UTC | 최초 등록 시각 |
| `updatedAt` | ISO-8601 UTC | 최종 수정 시각 (`getChanges` 증분 커서 기준) |
| `archivedAt` | ISO-8601 UTC / 빈값 | 비파괴 보관 시각(`null`이면 활성) |
| `lastOperationId` | UUID | 마지막 적용 작업 ID |

### 1.2 `_LB_OP_LOG` (중복 요청 방지 및 처리 이력)
| 컬럼명 | 타입 | 설명 |
|---|---|---|
| `operationId` | UUID | 클라이언트/서버 멱등성 키 |
| `timestamp` | ISO-8601 UTC | 처리 시각 |
| `action` | String | API 액션 (`createRecord`, `updateRecord`, `archiveRecord`, `restoreRecord`, `batchWrite_rollback`, `legacy_capture` 등) |
| `sourceKey` | String | 대상 데이터 원본 키 |
| `recordId` | UUID | 대상 레코드 ID |
| `status` | Enum | `OK`, `CONFLICT`, `ROLLED_BACK`, `ERROR` |
| `versionBefore` | Integer | 변경 전 버전 |
| `versionAfter` | Integer | 변경 후 버전 |
| `errorCode` | String | 실패/충돌 시 표준 오류 코드 |
| `detail` | String | 비민감 요약(수정 필드명·행 번호 등; 토큰/개인값 미기록) |
| `resultJSON` | JSON | 멱등 재요청(`idempotentReplay: true`) 응답 캐시 |

---

## 2. Life Board 메인 시트 (`2027 만다라트 결산 템플릿` · `SPREADSHEET_ID_MAIN`)
- **Locale / 현재 시트 TimeZone:** `ko_KR` / `America/Los_Angeles` *(정규화 표준: `Asia/Seoul`)*
- **핵심 운영 탭 15개 + 채점표 2개:**

| `sourceKey` | 탭명 (`sheetId`) | 헤더/시작행 | PK | 컬럼 스키마 / 수식 보호 열 |
|---|---|---:|---|---|
| `goals` | `Goals` (`1532777276`) | 1 / 2 | `GoalID` | `GoalID`, `Theme`, `Quarter`, `InitialGoal_2027`, `Action25`, `ActualCount`, `TargetCount`, `Progress`, `ActualLifeNote`, `UnexpectedDiscovery`, `AvgSatisfaction`, `Reward`, `UpdatedAt`, `SatisfactionCount`, `LastEmotion`, `ProgressMode` |
| `activities` | `Activities` (`1036899172`) | 1 / 2 | `ActID` | `ActID`, `ContentHash`, `Date`, `Time`, `TimeSlot`, `Action`, `DurationMin`, `Environment`, `EnergyScore`, `Status`, `GoalID`, `Source`, `InboxID`, `Category`, `EmoID`, `MoodBefore`, `MoodAfter`, `Satisfaction`, `Theme` |
| `emotions` | `Emotions` (`920709153`) | 1 / 2 | `EmoID` | `EmoID`, `ContentHash`, `Date`, `Time`, `MoodBefore`, `MoodAfter`, `Satisfaction`, `Fatigue`, `Thought`, `ActID`, `GoalID`, `ActivityAction`, `Category`, `Theme` |
| `interests` | `Interests` (`1524980514`) | 1 / 2 | `IntID` | `IntID`, `ContentHash`, `Date`, `Type`, `TopicOrItem`, `PlaceOrPerson`, `Cost`, `Satisfaction`, `Memo`, `GoalID` |
| `projects` | `Projects` (`877760580`) | 1 / 2 | `ProjID` | `ProjID`, `ContentHash`, `Area`, `Title`, `Owner`, `Status`, `DueDate`, `GoalID`, `OutputURL`, `UpdatedAt` |
| `evidence` | `Evidence` (`1497432090`) | 1 / 2 | `EvID` | `EvID`, `ContentHash`, `Date`, `GoalID`, `EvidenceType`, `FileOrURL`, `Note`, `InboxID` |
| `insights` | `Insights` (`1585138780`) | 1 / 2 | `InsightID` | `InsightID`, `PeriodType`, `PeriodLabel`, `TotalLogs`, `TopActivity`, `BestMoodActivity`, `PeakTimeSlot`, `StalledGoals`, `Summary`, `GeneratedAt` |
| `yearbook` | `Yearbook` (`1338968106`) | 1 / 2 | `recordId` | `Section`, `Key`, `Value`, `ComparisonNote`, `UpdatedAt`, `Year` |
| `inbox` | `Inbox` (`576532687`) | 1 / 2 | `InboxID` | `InboxID`, `ContentHash`, `CreatedAt`, `RawText`, `Source`, `Status`, `Routes`, `ErrorMsg` |
| `routing` | `Routing` (`337912190`) | 1 / 2 | `RuleID` | `RuleID`, `Category`, `Keywords`, `InternalSheet`, `ExternalSheetId`, `ExternalTab`, `SyncCalendar`, `PrivacyLevel`, `RequireApproval`, `Active` |
| `sync_log` | `Sync Log` (`544162973`) | 1 / 2 | `LogID` | `LogID`, `Timestamp`, `InboxID`, `Target`, `Status`, `Detail` |
| `reflection` | `Reflection` (`1044500926`) | 1 / 2 | `RefID` | `RefID`, `Year`, `EntryType`, `Key`, `Kw1`, `Kw2`, `Kw3`, `EventTitle`, `Emotion`, `Category`, `Note`, `StorySentence`, `UpdatedAt` |
| `vision_board` | `VisionBoard` (`617399306`) | 1 / 2 | `VisionID` | `VisionID`, `Year`, `Version`, `KeepMe`, `NewMe`, `TasteKeywordsJSON`, `ReverseRoutinesJSON`, `NextHabitJSON`, `ChangeSummary`, `ChangeReason`, `NextFocus`, `IsLatest`, `CreatedAt` |
| `vision_photos` | `VisionPhotos` (`1504652080`) | 1 / 2 | `ItemID` | `ItemID`, `Year`, `ItemType`, `SlotOrDate`, `TitleOrDesc`, `URLOrHabitDone`, `Reason`, `RepeatElement`, `DriveFileID`, `MoodOrTag`, `UpdatedAt` |
| `me_tracking` | `MeTracking` (`543932410`) | 1 / 2 | `Week` | `Week`, `PlanJSON`, `ChecksJSON`, `Reward`, `UpdatedAt` |
| `scorecard_2027` | `채점표_2027` (`1403636071`) | 2 / 3 | `recordId` | `테마`, `세부 목표`, `진행률`, `증거 종류`, **`판결`(수식)**, `증거 메모·링크`, **`점수`(수식)**, `기분 기록`, `완료 보상 / 소확행` |
| `scorecard_2026_main` | `채점표_2026` (`1667001553`) | 2 / 3 | `recordId` | `채점표_2027`과 동일 (읽기 전용) |

---

## 3. 건강 되찾기 습관 트래커 (`SPREADSHEET_ID_HEALTH` · SSOT 권고)
- **Locale / 현재 시트 TimeZone:** `ko_KR` / `America/Los_Angeles`

| `sourceKey` | 탭명 (`sheetId`) | 헤더/시작행 | 수식 보호 열 (`formulaFields` — 실측 검증) |
|---|---|---:|---|
| `health.habits` | `습관 목록` (`0`) | 1 / 2 | `누적 달성`, `연속 달성`, `회복 탄력성` (`LET + VSTACK`) |
| `health.checkins` | `체크인 기록` (`1`) | 1 / 2 | `주차/월 구분` (`ARRAYFORMULA`) |
| `health.workout_auto_check` | `운동 자동 체크` (`3`) | 1 / 2 | `날짜`, `습관명`, `달성 여부`, `근거` (`ARRAYFORMULA(LET)` — F열 `무릎 재활 종목`만 쓰기 허용) |
| `health.workouts` | `운동 기록` (`860093582`) | 1 / 2 | `요일`, `총 볼륨(kg)`, `추정 1RM(kg)` (`ARRAYFORMULA`) |
| `health.split_routines` | `분할 루틴` (`1351857378`) | 1 / 2 | 없음 |
| `health.body_condition` | `체중 및 컨디션` (`1452934604`) | 1 / 2 | `주간 무산소 횟수`, `주간 유산소 횟수`, `주간 운동 시간(분)` (`MAP/LAMBDA`) |
| `health.environment` | `환경 설정` (`2`) | 1 / 2 | 없음 |

---

## 4. 월급 관리 예산 플래너 (`SPREADSHEET_ID_FINANCE`)
- **Locale / 현재 시트 TimeZone:** `ko_KR` / `Etc/GMT`

| `sourceKey` | 탭명 (`sheetId`) | 헤더/시작행 | 수식 보호 열 (`formulaFields` — 실측 검증) |
|---|---|---:|---|
| `finance.salary_settings` | `급여 및 설정` (`0`) | 1 / 2 | `배정 합계`, `미배정 잔액` (`ARRAYFORMULA`) |
| `finance.fixed_loans` | `고정비 및 대출` (`1268609275`) | 1 / 2 | `상환 후 잔액` (`ARRAYFORMULA`) |
| `finance.budgets` | `예산 항목` (`859627528`) | 1 / 2 | `총 가용 예산`, `이번 달 지출`(`SUMIF`), `남은 잔액`, `집행률` (`ARRAYFORMULA`) |
| `finance.savings_goals` | `저축 목표` (`1181886500`) | 1 / 2 | `남은 기간(개월)`, `이번 달 필요 적립금`, `달성률` (`ARRAYFORMULA`) |
| `finance.expenses` | `지출 내역` (`1722895919`) | 1 / 2 | 없음 |

---

## 5. 유민의 출근·데이트 의상 플래너 (`SPREADSHEET_ID_OUTFIT`)
- **Locale / 현재 시트 TimeZone:** `ko_KR` / `Etc/GMT`

| `sourceKey` | 탭명 (`sheetId`) | 헤더/시작행 | 수식 보호 열 (`formulaFields` — 실측 검증) |
|---|---|---:|---|
| `style.wardrobe` | `옷장 목록` (`0`) | 1 / 2 | `재착용 가능일` (`ARRAYFORMULA`) |
| `style.outfit_7day` | `7일 코디 플래너` (`1001`) | 1 / 2 | `중복 및 상태 점검` (`ARRAYFORMULA + VLOOKUP`) |

---

## 6. 2026 만다라트 결산 템플릿 (`SPREADSHEET_ID_MANDALART_2026`)
- **Locale / 현재 시트 TimeZone:** `ko_KR` / `America/Los_Angeles`

| `sourceKey` | 탭명 (`sheetId`) | 헤더/시작행 | 수식 보호 열 (`formulaFields` — 실측 검증) |
|---|---|---:|---|
| `mandalart2026.scorecard` | `채점표` (`1876079712`) | **3 / 4** | `판결`, `점수` (행별 `IF`/`IFERROR` 수식 — Row 1 가이드, Row 2 공백, Row 3 헤더) |
| `mandalart2026.heatmap` | `히트맵` (`76077829`) | 4 / 5 | `B5:J13`·`L5:T13` 전체 수식 (읽기 전용) |
| `mandalart2026.summary` | `요약` (`1432819984`) | 9 / 10 | 전체 달성률(`B6:E6`) 및 테마별 달성률(`B10:F17`) 전체 수식 (읽기 전용) |

---

## 7. 2027 갓생 마스터플랜 (`DOC_ID_MASTERPLAN_2027` · Google Docs)
- **원본 키:** `masterplan2027.goals` (읽기 전용 파싱 소스)
- **필드 스키마:** `candidateId`, `section`, `rawText`, `suggestedTheme`, `matchedGoalId`, `matchConfidence`, `reviewStatus` (`PENDING_REVIEW` | `MATCHED_CONFIDENT`), `isTemplateSample`
- **보호 규칙:** 템플릿 미편집 표식(`서약인:`, `갓생은행`, `Photo:`, `Unsplash`, `마케터 3년 차`)이 검출되면 모든 후보를 `PENDING_REVIEW`로 유지한다.

---

## 8. Productivity Vault 확장 스키마 및 비파괴 인코딩 규칙 (STEP 06)

### 8.1 `productivity.habit_settings` (`SPREADSHEET_ID_MAIN` · `HabitSettings`, `sheetId: 2027061`)
기존 `건강 되찾기 습관 트래커`의 `습관 목록` 열과 수식(`LET+VSTACK`)을 전혀 건드리지 않고 확장 목표 설정을 저장하기 위한 메인 시트 내 추가 탭이다.
- **컬럼 (19열, 헤더 1행 / 데이터 2행, PK `SettingID`):**
  `SettingID`, `HabitID`, `HabitName`, `StartDate`, `EndDate`, `FreqType`(`daily`|`weekdays`|`weekly_n`|`monthly_n`), `Weekdays`(`월,수,금`), `TargetN`, `TargetQty`, `TargetUnit`, `TargetMinutes`, `Condition`, `AutoRule`(`none`|`workout`), `RestWeekdays`, `RestDates`, `Color`, `Icon`, `HeatmapStyle`(`square`|`round`|`dot`), `UpdatedAt`
- **미연결 폴백:** 시트 탭이 아직 생성되지 않은 경우 `unifiedCache["productivity.habit_settings"]`가 비활성으로 유지되며 UI가 미연결 상태를 정직하게 고지한다(가짜 로컬 저장 금지).

### 8.2 `Activities.Environment` 구조화 업무 토큰 & Pomodoro 집중 세션 규칙
기존 `Activities` 시트의 19열 구조를 그대로 유지한 채 `Environment` 문자열에 `|` 구분 이스케이프(`%7C`, `%25`) 토큰을 저장한다.
- **업무 메타 토큰 (`parseTaskMeta` / `encodeTaskMeta`):**
  - `role`: 생활 영역 (`개인`, `건강`, `연구`, `직장`, `재정`, `관계`, `취미`, `집` 등)
  - `project`: 연결 프로젝트명
  - `priority`: 우선순위 (`높음` | `보통` | `낮음`)
  - `loc`: 장소/자유 환경 문자열 (알 수 없는 기존 토큰은 `extra`로 무손실 보존)
  - `start`: 시작일 (`YYYY-MM-DD`; 마감일은 `Activities.Date` 사용)
  - `est` / `act`: 예상 소요 시간(분) / 수동 실제 시간 추가분(분)
  - `rec`: 반복 조건 (`daily` | `weekdays` | `weekly` | `monthly`)
  - `parent`: 상위 업무 `ActID` (하위 업무 트리)
  - `ref`: 관련 자료 목록 (`\u001f` 구분 URL·메모)
  - `hist`: 이전 마감일 이력 (`>` 구분 누적, 예: `2027-01-01>2027-01-03` — Daily Review 및 Today 연기 시 기존 마감일 덮어쓰기 방지)
  - `dlg`: 위임 대상자 (`Status="delegated"` 시 사용)
- **Pomodoro 집중 세션 (`Source="Pomodoro"`):**
  - `DurationMin`에 실제 집중 분(min) 기록, `Environment`에 `project:<프로젝트>|task:<ActID>|kind:focus` 기록.
  - 업무 건수(`normalizeTasks`, Today 완료/전체 업무 KPI)에서는 제외되며, Today/Vault `집중 시간` 및 연결 업무/프로젝트의 `실제 작업 시간`에 합산된다.

### 8.3 `health.checkins` 메모 수량·시간 인코딩 (`encodeCheckinMemo` / `parseCheckinMemo`)
- 기존 `체크인 기록` 탭의 `메모` 열에 `[qty:2][min:25] 자유 메모` 접두 토큰을 함께 저장하여 `ARRAYFORMULA` 열(`주차/월 구분`)을 건드리지 않고 목표 수량·목표 시간 달성 여부를 정밀 판정한다.

