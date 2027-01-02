# Life Board OS — Data Dictionary (STEP 01)

- **기준 일시:** 2027-01-02
- **원칙:** 모든 탭·열 구조는 실제 Google Sheets API(`gsheets readonly read`) 및 Google Docs API(`gdocs readonly read`) 조회 결과 기준이며, 개인 원문 데이터(금액·일기·체중 수치 등)는 포함하지 않고 스키마·행 수·규칙만 기술한다.

---

## 1. Life Board 메인 시트 (`2027 만다라트 결산 템플릿`)
- **Spreadsheet ID:** `1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA`
- **Locale / TimeZone:** `ko_KR` / `America/Los_Angeles` *(주의: `Asia/Seoul` 아님)*
- **총 탭 수:** 25개 (운영 API 15개 + 연도별 보관 6개 + 만다라트 템플릿 4개)

| 탭명 | 데이터 행 수 | 열 수 | 컬럼 스키마 |
|---|---:|---:|---|
| `Goals` | 64 | 16 | `GoalID`, `Theme`, `Quarter`, `InitialGoal_2027`, `Action25`, `ActualCount`, `TargetCount`, `Progress`, `ActualLifeNote`, `UnexpectedDiscovery`, `AvgSatisfaction`, `Reward`, `UpdatedAt`, `SatisfactionCount`, `LastEmotion`, `ProgressMode` |
| `Activities` | 49 | 19 | `ActID`, `ContentHash`, `Date`, `Time`, `TimeSlot`, `Action`, `DurationMin`, `Environment`, `EnergyScore`, `Status`, `GoalID`, `Source`, `InboxID`, `Category`, `EmoID`, `MoodBefore`, `MoodAfter`, `Satisfaction`, `Theme` |
| `Emotions` | 78 | 14 | `EmoID`, `ContentHash`, `Date`, `Time`, `MoodBefore`, `MoodAfter`, `Satisfaction`, `Fatigue`, `Thought`, `ActID`, `GoalID`, `ActivityAction`, `Category`, `Theme` |
| `Interests` | 3 | 10 | `IntID`, `ContentHash`, `Date`, `Type`, `TopicOrItem`, `PlaceOrPerson`, `Cost`, `Satisfaction`, `Memo`, `GoalID` |
| `Projects` | 0 | 10 | `ProjID`, `ContentHash`, `Area`, `Title`, `Owner`, `Status`, `DueDate`, `GoalID`, `OutputURL`, `UpdatedAt` |
| `Evidence` | 0 | 8 | `EvID`, `ContentHash`, `Date`, `GoalID`, `EvidenceType`, `FileOrURL`, `Note`, `InboxID` |
| `Inbox` | 79 | 8 | `InboxID`, `ContentHash`, `CreatedAt`, `RawText`, `Source`, `Status`, `Routes`, `ErrorMsg` |
| `Routing` | 9 | 10 | `RuleID`, `Category`, `Keywords`, `InternalSheet`, `ExternalSheetId`, `ExternalTab`, `SyncCalendar`, `PrivacyLevel`, `RequireApproval`, `Active` |
| `Sync Log` | 60 | 6 | `LogID`, `Timestamp`, `InboxID`, `Target`, `Status`, `Detail` |
| `Insights` | 2 | 10 | `InsightID`, `PeriodType`, `PeriodLabel`, `TotalLogs`, `TopActivity`, `BestMoodActivity`, `PeakTimeSlot`, `StalledGoals`, `Summary`, `GeneratedAt` |
| `Yearbook` | 27 | 6 | `Section`, `Key`, `Value`, `ComparisonNote`, `UpdatedAt`, `Year` |
| `Reflection` | 25 | 13 | `RefID`, `Year`, `EntryType`, `Key`, `Kw1`, `Kw2`, `Kw3`, `EventTitle`, `Emotion`, `Category`, `Note`, `StorySentence`, `UpdatedAt` |
| `VisionBoard` | 0 | 13 | `VisionID`, `Year`, `Version`, `KeepMe`, `NewMe`, `TasteKeywordsJSON`, `ReverseRoutinesJSON`, `NextHabitJSON`, `ChangeSummary`, `ChangeReason`, `NextFocus`, `IsLatest`, `CreatedAt` |
| `VisionPhotos` | 5 | 11 | `ItemID`, `Year`, `ItemType` (`PHOTO`/`DAILY_LOG`), `SlotOrDate`, `TitleOrDesc`, `URLOrHabitDone`, `Reason`, `RepeatElement`, `DriveFileID`, `MoodOrTag`, `UpdatedAt` |
| `MeTracking` | 1 | 5 | `Week`, `PlanJSON`, `ChecksJSON`, `Reward`, `UpdatedAt` |
| `채점표` / `채점표_2027` / `채점표_2026` | 각 64 | 9 | Row 2 헤더: `테마`, `세부 목표`, `진행률`, `증거 종류`, `판결`, `증거 메모·링크`, `점수`, `기분 기록`, `완료 보상 / 소확행` |
| `히트맵` / `히트맵_2027` / `히트맵_2026` | 9×9 매트릭스 | — | 2027 만다라트 시각화 시트 (`히트맵_2026` 제목 셀도 "2027 만다라트 히트맵"으로 표기됨) |
| `Goals_2027` / `Goals_2026` | 각 64 | 16 | `Goals`와 동일 스키마의 연도별 스냅샷 |
| `요약` | 요약 대시보드 | — | 채점표 기반 자동 결산 대시보드 |
| `드롭다운 옵션` | 9 | 3 | `진행률 옵션`, `증거 종류 옵션`, `기분·에너지 옵션` |

---

## 2. 건강 되찾기 습관 트래커
- **Spreadsheet ID:** `1rlqntrsVrAjmiFTZcmG8yag0cZ9bnPWVv2A8hVzhlsc`
- **Locale / TimeZone:** `ko_KR` / `America/Los_Angeles`
- **총 탭 수:** 9개 (GRID 7개 + OBJECT 대시보드 2개)

| 탭명 | 유형 | 데이터 행 수 | 열 수 | 컬럼 스키마 |
|---|---|---:|---:|---|
| `습관 목록` | GRID | 11 | 11 | `습관 ID`, `습관명`, `유형`, `주기`, `목표 횟수`, `정체성`, `연결 루틴(앵커)`, `진행 상태`, `누적 달성`(수식), `연속 달성`(수식), `회복 탄력성`(수식) |
| `데일리 루틴 & 연속 달성 타임라인` | OBJECT | — | — | 내장 대시보드 시트 (`sheetId=443708805`, API 내부 구조 비노출) |
| `체크인 기록` | GRID | 1 | 6 | `기록 ID`, `날짜`, `습관명`, `달성 여부`, `메모`, `주차/월 구분`(`ARRAYFORMULA`) |
| `운동 자동 체크` | GRID | 17 | 6 | `날짜`, `습관명`, `달성 여부`, `근거`, `(빈 열)`, `무릎 재활 종목 (추가·삭제 가능)` — Row 2 `ARRAYFORMULA(LET(...))`로 `운동 기록`에서 자동 생성 |
| `환경 설정` | GRID | 11 | 4 | `설정 ID`, `연결 습관명`, `준비 단계`, `유지 여부` |
| `운동 기록` | GRID | 29 | 13 | `날짜`, `요일`(수식), `운동 구분`, `종목명`, `세트 번호`, `웜업 여부`, `중량(kg)`, `횟수`, `시간(분)`, `거리(km)`, `RPE`, `총 볼륨(kg)`(수식), `추정 1RM(kg)`(수식) |
| `분할 루틴` | GRID | 18 | 8 | `요일`, `운동 구분`, `종목명`, `부위`, `목표 세트×횟수`, `단위`, `장비 유형`, `무릎 재활 및 진행 규칙` |
| `체중 및 컨디션` | GRID | 9 | 7 | `날짜`, `체중(kg)`, `주간 무산소 횟수`(`MAP/LAMBDA`), `주간 유산소 횟수`(`MAP/LAMBDA`), `주간 운동 시간(분)`(`MAP/LAMBDA`), `무릎 상태`, `메모` |
| `분할 트레이닝 & 재활 운동 기록 대시보드` | OBJECT | — | — | 내장 대시보드 시트 (`sheetId=1649072023`, API 내부 구조 비노출) |

---

## 3. 근력·유산소 운동 기록 (기존 독립 파일)
- **Spreadsheet ID:** `16xOC7bID4oMYeTx-TqfXHwFUBJRpL4vE869I9Y-lKMk`
- **Locale / TimeZone:** `ko_KR` / `Etc/GMT`
- **총 탭 수:** 4개 (GRID 3개 + OBJECT 대시보드 1개)
- **스키마:** `운동 기록`(29행, 13열), `분할 루틴`(18행, 8열), `체중 및 컨디션`(9행, 7열), `분할 트레이닝 & 재활 운동 기록 대시보드`(OBJECT, `sheetId=2037798717`).
- **차이점:** `체중 및 컨디션` 집계 수식이 행별 `COUNTA(UNIQUE(FILTER(...)))`로 되어 있어 빈 구간에서 `1`로 오계산됨(상세: `MIGRATION.md`).

---

## 4. 유민의 출근·데이트 의상 플래너
- **Spreadsheet ID:** `1qtZoKXlJhVeIzj8_-1mTpBBSh10-KzO4Dgud8S2bZVU`
- **Locale / TimeZone:** `ko_KR` / `Etc/GMT`
- **총 탭 수:** 3개

| 탭명 | 유형 | 데이터 행 수 | 열 수 | 컬럼 스키마 |
|---|---|---:|---:|---|
| `옷장 목록` | GRID | 71 | 13 | `카테고리`, `브랜드`, `세부 품목`, `색상`, `사이즈`, `계절`, `체형 보완 핏`, `착용 상태`, `세탁 관리법`, `아껴 입기`, `마지막 착용일`, `재착용 가능일`, `구매처·비고` |
| `Yoomin's 7-Day Outfit Planner` | OBJECT | — | — | 내장 대시보드 시트 (`sheetId=911359789`) |
| `7일 코디 플래너` | GRID | 7 | 14 | `날짜`, `요일`, `자리 구분`, `일정 및 활동`, `날씨 예보`, `기온`, `아우터`, `상의`, `하의`, `신발`, `가방 및 액세서리`, `체형 및 날씨 코디 포인트`, `코디 상태`, `중복 및 상태 점검` |

---

## 5. 월급 관리 예산 플래너
- **Spreadsheet ID:** `1A4duxKa70un9MiDIVkem2j5gsslNCZetEcHXc84yKmc`
- **Locale / TimeZone:** `ko_KR` / `Etc/GMT`
- **총 탭 수:** 6개

| 탭명 | 유형 | 데이터 행 수 | 열 수 | 컬럼 스키마 |
|---|---|---:|---:|---|
| `급여 및 설정` | GRID | 2 | 7 | `급여월`, `급여일`, `조정 및 배정 규칙`, `실수령액`, `배정 합계`, `미배정 잔액`, `상태` |
| `월급 배분 가계부 대시보드` | OBJECT | — | — | 내장 대시보드 시트 (`sheetId=346614892`) |
| `고정비 및 대출` | GRID | 4 | 9 | `항목명`, `구분`, `납부일`, `주기`, `월 배정액`, `기초 잔액`, `최소 상환액`, `상환 후 잔액`, `자동이체 및 우선순위` |
| `예산 항목` | GRID | 8 | 8 | `예산 항목`, `대분류`, `이월 잔액`, `이번 달 배정액`, `총 가용 예산`, `이번 달 지출`, `남은 잔액`, `집행률` |
| `저축 목표` | GRID | 2 | 8 | `목표명`, `목표 금액`, `현재 적립액`, `기준일`, `목표일`, `남은 기간(개월)`, `이번 달 필요 적립금`, `달성률` |
| `지출 내역` | GRID | 12 | 7 | `날짜`, `사용처`, `메모`, `예산 항목`, `금액`, `결제 수단`, `상태` |

---

## 6. 2026 만다라트 결산 템플릿
- **Spreadsheet ID:** `1g56yGLhwLnaC8cDNalXKxx6xJPyNc28VL-QgPYReDa4`
- **Locale / TimeZone:** `ko_KR` / `America/Los_Angeles`
- **총 탭 수:** 4개 (`채점표` 64행×7열, `히트맵`, `요약`, `드롭다운 옵션` 숨김 탭).
- **비고:** 메인 시트(`1rNUZdeV...`)의 `채점표_2026`은 9열(`기분 기록`, `완료 보상 / 소확행` 포함)인 반면, 독립 2026 파일은 7열 구조다.

---

## 7. 2027 갓생 마스터플랜 (Google Docs)
- **Document ID:** `1O6XFu6VFunQVbP3jQKR7YGgRZKhB9DUa_YOh72KzI-w`
- **구조:** 단일 탭(`t.0`), 17개 페이지 섹션(총 349줄):
  `01 비전 보드`, `02 나와의 약속`, `03 건강 & 몸`, `04 자산`, `05 커리어`, `06 가족 & 사랑 & 우정`, `07 취미`, `08 셀프 케어`, `09 위시리스트`, `10 내려놓기`, `11 올해의 단어`, `12 2027 빙고`, `13 2027 버킷리스트`, `14 월별 주요 일정`, `15 2027 캘린더`, `16 분기 목표`, `17 2027의 나에게`.
- **성격:** 현재 샘플/템플릿 텍스트가 다수 포함된 연간 비전·계획 문서로, Life Board OS의 `Vision` / `Mandalart` / `Yearbook` 모듈의 참조 원본 후보.
