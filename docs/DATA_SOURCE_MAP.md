# Life Board OS — Data Source Map (STEP 03 Updated)

- **기준 일시:** 2027-01-02 (STEP 03 통합 데이터 계층 및 Data Source Registry 반영)
- **레지스트리 코드:** `js/data-registry.js`, `apps-script/DataSourceRegistry.gs`
- **보안 원칙:** 실제 스프레드시트/문서 ID 및 API 토큰은 Apps Script 비공개 속성(`PropertiesService.getScriptProperties()`)에서 주입하며, 클라이언트는 등록된 `sourceKey` 허용 목록만 호출한다.

---

## 1. Google Drive 폴더 토폴로지 (STEP 01 조사 기준 · 운영 무변경)

```text
통합 대상 (1quZxy4orsutIOQ-KO2ISwIsPyDia3viT)
├── Life Board/ (1-aDOWX36vRhToHV6bWeXv6ZWsYQy2a1p) — 하위 9개 폴더 현재 0건
├── 건강 되찾기 습관 트래커 (SPREADSHEET_ID_HEALTH) [SSOT 권고]
├── 건강 되찾기 습관 트래커 (합치기 전 백업 2027-01-02) [백업 · 유지]
├── 근력·유산소 운동 기록 (SPREADSHEET_ID_WORKOUT_LEGACY) [중복 원본 · 비활성/보관 권고]
├── 유민의 출근·데이트 의상 플래너 (SPREADSHEET_ID_OUTFIT)
├── 월급 관리 예산 플래너 (SPREADSHEET_ID_FINANCE)
├── 2026 만다라트 결산 템플릿 (SPREADSHEET_ID_MANDALART_2026)
└── 2027 갓생 마스터플랜 (DOC_ID_MASTERPLAN_2027 · Google Docs)

가족/ (1lUE_aBSDmFCJvHKN-QhIg1f7lIgv5Ihh)
└── 2027 만다라트 결산 템플릿 (SPREADSHEET_ID_MAIN) [Life Board 메인 DB]
```

---

## 2. Data Source Registry 전체 등록 현황 (총 36개 원본 · 활성 35 / 비활성 1)

| 도메인 | `sourceKey` | Script Property | `sheetId` | `sheetName` | 헤더/시작행 | `primaryKey` | 수식 보호 열 (`formulaFields`) | 상태 |
|---|---|---|---:|---|---|---|---|---|
| `life_board` | `goals` | `SPREADSHEET_ID_MAIN` | `1532777276` | `Goals` | 1 / 2 | `GoalID` | 없음 | 활성 |
| `life_board` | `activities` | `SPREADSHEET_ID_MAIN` | `1036899172` | `Activities` | 1 / 2 | `ActID` | 없음 | 활성 |
| `life_board` | `emotions` | `SPREADSHEET_ID_MAIN` | `920709153` | `Emotions` | 1 / 2 | `EmoID` | 없음 | 활성 |
| `life_board` | `interests` | `SPREADSHEET_ID_MAIN` | `1524980514` | `Interests` | 1 / 2 | `IntID` | 없음 | 활성 |
| `life_board` | `projects` | `SPREADSHEET_ID_MAIN` | `877760580` | `Projects` | 1 / 2 | `ProjID` | 없음 | 활성 |
| `life_board` | `evidence` | `SPREADSHEET_ID_MAIN` | `1497432090` | `Evidence` | 1 / 2 | `EvID` | 없음 | 활성 |
| `life_board` | `insights` | `SPREADSHEET_ID_MAIN` | `1585138780` | `Insights` | 1 / 2 | `InsightID` | 없음 | 활성 |
| `life_board` | `yearbook` | `SPREADSHEET_ID_MAIN` | `1338968106` | `Yearbook` | 1 / 2 | `recordId` | 없음 | 활성 |
| `life_board` | `inbox` | `SPREADSHEET_ID_MAIN` | `576532687` | `Inbox` | 1 / 2 | `InboxID` | 없음 | 활성 |
| `life_board` | `routing` | `SPREADSHEET_ID_MAIN` | `337912190` | `Routing` | 1 / 2 | `RuleID` | 없음 | 활성 |
| `life_board` | `sync_log` | `SPREADSHEET_ID_MAIN` | `544162973` | `Sync Log` | 1 / 2 | `LogID` | 없음 | 활성 |
| `life_board` | `reflection` | `SPREADSHEET_ID_MAIN` | `1044500926` | `Reflection` | 1 / 2 | `RefID` | 없음 | 활성 |
| `life_board` | `vision_board` | `SPREADSHEET_ID_MAIN` | `617399306` | `VisionBoard` | 1 / 2 | `VisionID` | 없음 | 활성 |
| `life_board` | `vision_photos` | `SPREADSHEET_ID_MAIN` | `1504652080` | `VisionPhotos` | 1 / 2 | `ItemID` | 없음 | 활성 |
| `life_board` | `me_tracking` | `SPREADSHEET_ID_MAIN` | `543932410` | `MeTracking` | 1 / 2 | `Week` | 없음 | 활성 |
| `life_board` | `scorecard_2027` | `SPREADSHEET_ID_MAIN` | `1403636071` | `채점표_2027` | 2 / 3 | `recordId` | `verdict`, `score` | 활성 |
| `life_board` | `scorecard_2026_main` | `SPREADSHEET_ID_MAIN` | `1667001553` | `채점표_2026` | 2 / 3 | `recordId` | `verdict`, `score` | 활성 (읽기전용) |
| `productivity` | `productivity.habit_settings` | `SPREADSHEET_ID_MAIN` | `2027061` | `HabitSettings` | 1 / 2 | `SettingID` | 없음 | 활성 (STEP 06 신규 · 선택 연결) |
| `health` | `health.habits` | `SPREADSHEET_ID_HEALTH` | `0` | `습관 목록` | 1 / 2 | `habitId` | `cumulativeCount`, `streakCount`, `resilienceRate` | 활성 |
| `health` | `health.checkins` | `SPREADSHEET_ID_HEALTH` | `1` | `체크인 기록` | 1 / 2 | `checkinId` | `periodBucket` | 활성 |
| `health` | `health.workout_auto_check` | `SPREADSHEET_ID_HEALTH` | `3` | `운동 자동 체크` | 1 / 2 | `recordId` | `date`, `habitName`, `status`, `evidence` | 활성 (F열만 쓰기) |
| `health` | `health.workouts` | `SPREADSHEET_ID_HEALTH` | `860093582` | `운동 기록` | 1 / 2 | `recordId` | `dayOfWeek`, `totalVolumeKg`, `estimated1RmKg` | 활성 (SSOT 권고) |
| `health` | `health.split_routines` | `SPREADSHEET_ID_HEALTH` | `1351857378` | `분할 루틴` | 1 / 2 | `recordId` | 없음 | 활성 |
| `health` | `health.body_condition` | `SPREADSHEET_ID_HEALTH` | `1452934604` | `체중 및 컨디션` | 1 / 2 | `recordId` | `weeklyStrengthDays`, `weeklyCardioDays`, `weeklyWorkoutMinutes` | 활성 |
| `health` | `health.environment` | `SPREADSHEET_ID_HEALTH` | `2` | `환경 설정` | 1 / 2 | `settingId` | 없음 | 활성 |
| `finance` | `finance.salary_settings` | `SPREADSHEET_ID_FINANCE` | `0` | `급여 및 설정` | 1 / 2 | `recordId` | `allocatedTotal`, `unallocatedBalance` | 활성 |
| `finance` | `finance.fixed_loans` | `SPREADSHEET_ID_FINANCE` | `1268609275` | `고정비 및 대출` | 1 / 2 | `recordId` | `remainingBalance` | 활성 |
| `finance` | `finance.budgets` | `SPREADSHEET_ID_FINANCE` | `859627528` | `예산 항목` | 1 / 2 | `recordId` | `totalAvailable`, `monthlySpent`, `remainingBudget`, `executionRate` | 활성 |
| `finance` | `finance.savings_goals` | `SPREADSHEET_ID_FINANCE` | `1181886500` | `저축 목표` | 1 / 2 | `recordId` | `remainingMonths`, `monthlyRequired`, `achievementRate` | 활성 |
| `finance` | `finance.expenses` | `SPREADSHEET_ID_FINANCE` | `1722895919` | `지출 내역` | 1 / 2 | `recordId` | 없음 | 활성 |
| `style` | `style.wardrobe` | `SPREADSHEET_ID_OUTFIT` | `0` | `옷장 목록` | 1 / 2 | `recordId` | `nextWearableDate` | 활성 |
| `style` | `style.outfit_7day` | `SPREADSHEET_ID_OUTFIT` | `1001` | `7일 코디 플래너` | 1 / 2 | `recordId` | `duplicateStatusCheck` | 활성 |
| `mandalart_2026` | `mandalart2026.scorecard` | `SPREADSHEET_ID_MANDALART_2026` | `1876079712` | `채점표` | **3 / 4** | `recordId` | `verdict`, `score` | 활성 |
| `mandalart_2026` | `mandalart2026.heatmap` | `SPREADSHEET_ID_MANDALART_2026` | `76077829` | `히트맵` | 4 / 5 | `cellCoord` | `label`, `score` | 활성 (읽기전용) |
| `mandalart_2026` | `mandalart2026.summary` | `SPREADSHEET_ID_MANDALART_2026` | `1432819984` | `요약` | 9 / 10 | `theme` | 전체 열 수식 | 활성 (읽기전용) |
| `masterplan_2027` | `masterplan2027.goals` | `DOC_ID_MASTERPLAN_2027` | `null` | `2027 갓생 마스터플랜 (Docs)` | 0 / 1 | `candidateId` | 없음 | 활성 (읽기전용 · 검토대기) |
| `legacy_archive` | `legacy.workouts_deprecated` | `SPREADSHEET_ID_WORKOUT_LEGACY` | `0` | `운동 기록` | 1 / 2 | `recordId` | `dayOfWeek`, `totalVolumeKg`, `estimated1RmKg` | **비활성** (대조 전용) |

---

## 3. 2027 갓생 마스터플랜 분석 및 기존 `Goals` 대응 결과 (읽기 전용 조사)

- **실제 문서 구조 확인:** 총 17개 섹션(349줄) 중 목표성 10개 섹션(`02 나와의 약속`, `03 건강 & 몸`, `04 자산`, `05 커리어`, `06 가족 & 사랑 & 우정`, `07 취미`, `08 셀프 케어`, `12 2027 빙고`, `13 2027 버킷리스트`, `16 분기 목표`)에서 **총 66개 목표 후보** 추출.
- **기존 `Goals` 분포 (64개 목표, 8개 테마):** `수익화`(8), `자기계발`(8), `건강`(8), `금융`(8), `습관`(8), `집`(8), `관심`(8), `마음`(8).
- **중요 발견 (템플릿 샘플 감지):** 문서 본문에 템플릿 미편집 표식 5건(`서약인:`, `갓생은행`, `Photo:`, `Unsplash`, `마케터 3년 차`)이 남아 있음을 확인함. 단순 어휘 유사도 기준으로는 높음 6건 · 부분 10건 · 미일치 50건이었으나, `AGENTS.md` 절대 준수 사항 #5("임의의 샘플 데이터를 실제 사용자 데이터처럼 표시하지 않는다")에 따라 **파서(`js/masterplan-parser.js`, `apps-script/MasterPlanParser.gs`)가 모든 후보를 `PENDING_REVIEW` (`검토 대기`) 상태로 보류**하며, 사용자 개인화 및 승인 전까지 `Goals`에 자동 병합하지 않는다.

---

## 4. Apps Script 및 운영 접근 제약 상태

- **[BLOCKED] 운영 Apps Script 최신 소스(v3.4/v3.5):** 컨테이너 바인딩 제한으로 미확보 상태 유지. 운영 배포 미실행.
- **[NOT TESTED] 운영 토큰 기반 라이브 Sheets/Docs 쓰기 검증:** 운영 원본 무변경 원칙 및 운영 토큰 미보유로 미실행. 대신 격리된 VM 샌드박스 + 모의 스프레드시트 6종/문서 1종으로 전 기능 및 수식 보존 검증 완료.
