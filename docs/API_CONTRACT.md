# Life Board OS — Unified API Contract (v4.0 · STEP 03)

- **기준 일시:** 2027-01-02
- **구현 위치:** `apps-script/{Code,DataSourceRegistry,IntegrityEngine,UnifiedApi,LegacyCompat,MasterPlanParser,DedupReconciler}.gs`, `js/{data-registry,unified-client,sync-state,api,sync}.js`
- **운영 배포 상태:** **미배포 (`BLOCKED`)** — 기존 운영 Apps Script v3.4/v3.5 소스가 컨테이너 바인딩 제한으로 미확보 상태이므로, 운영 스크립트를 교체·배포하지 않고 저장소 내 코드 구현 및 격리된 VM/모의 환경으로만 검증함.

---

## 1. 전송 프로토콜 및 인증·보안 규칙

- **엔드포인트:** Apps Script 웹앱 `POST` (`Content-Type: text/plain;charset=utf-8` — CORS preflight 회피용 기존 프로토콜 호환)
- **인증:** 요청 JSON 본문의 `token`을 서버 비공개 속성(`PropertiesService.getScriptProperties().getProperty("LIFE_BOARD_TOKEN")`)과 상수 시간 비교(`lbConstantTimeEquals_`)로 검증. 불일치 시 `401 AUTH_ERROR`.
- **허용 목록(Allowlist) 강제:**
  - 클라이언트는 오직 `DataSourceRegistry.gs`에 등록된 `sourceKey`와 `readableFields` / `writableFields`만 요청할 수 있다.
  - 요청 본문에 임의의 `spreadsheetId`, `range`, `a1Range`, `sheetUrl`이 포함되면 즉시 `403 FORBIDDEN_PARAMETER`로 차단한다.
  - 미등록 `sourceKey` 또는 미등록 레거시 `sheet`는 `403 FORBIDDEN_SOURCE`, 비활성 원본(`legacy.workouts_deprecated`)은 `403 SOURCE_DISABLED`, 읽기 전용 원본 쓰기는 `403 READ_ONLY_SOURCE`로 거부한다.
  - `formulaFields` 쓰기 시도 시 `400 FORMULA_FIELD_PROTECTED`, 대상 셀에 실제 수식(`getFormula()`가 `=`로 시작)이 존재하면 `409 LIVE_FORMULA_PROTECTED`로 보호한다.

---

## 2. 공통 레코드 봉투(Envelope) 및 데이터 무결성 메타데이터

모든 통합 API 레코드는 원본 시트의 열 구조를 변경하지 않고, 메인 시트 내 숨김 메타데이터 탭(`_LB_RECORD_META`)과 조인하여 다음 표준 메타데이터를 제공한다.

```json
{
  "recordId": "UUID-v4",
  "sourceKey": "health.workouts",
  "primaryKey": "UUID-v4 또는 시트 기본키",
  "rowNumber": 4,
  "version": 2,
  "createdAt": "2027-01-02T10:00:00.000Z",
  "updatedAt": "2027-01-02T10:05:00.000Z",
  "archivedAt": null,
  "data": { "...허용된 readableFields만 포함..." }
}
```

- **중복 요청 방지(Idempotency):** 모든 쓰기 요청은 `operationId`(UUID)를 포함하며 `_LB_OP_LOG`에서 동일 `operationId`가 이미 `OK` 처리된 경우 재실행 없이 기존 결과를 `idempotentReplay: true`로 반환한다.
- **동시성 제어:** 모든 쓰기 경로는 `LockService.getScriptLock().tryLock(15000)`으로 보호되며, 잠금 실패 시 `503 LOCK_TIMEOUT`(재시도 가능)을 반환한다.
- **동시 수정 충돌 감지:** `updateRecord`, `archiveRecord`, `restoreRecord`는 `expectedVersion`을 검증하며, 서버 최신 `version`과 불일치하면 쓰기를 중단하고 `409 CONFLICT`와 함께 `currentVersion`, `currentRecord`를 반환한다.
- **수식 및 서식 보존:** 쓰기 가능한 셀만 개별 `setValue()`로 기록하며, 기존 `numberFormat`(행 추가 시 직전 데이터 행 서식 상속)과 숫자/날짜(`yyyy-mm-dd`) 형식을 유지한다.

---

## 3. 통합 API 12개 액션 명세 (`action`)

| # | `action` | 목적 | 주요 요청 파라미터 | 주요 응답 필드 |
|---|---|---|---|---|
| 1 | `bootstrap` | 초기 부트스트랩(레지스트리 메타+핵심 원본 일괄 읽기) | `sources?`, `includeArchived?` | `ok`, `status`, `apiVersion`, `capabilities`, `registry` (마스킹 ID), `sources`, `failedSources` |
| 2 | `listRecords` | 단일 원본 목록 조회 | `sourceKey`, `filters?`, `includeArchived?`, `limit?`, `offset?` | `ok`, `sourceKey`, `schemaVersion`, `timezone`, `lastSyncAt`, `total`, `records[]` |
| 3 | `getRecord` | 단일 레코드 조회 | `sourceKey`, `recordId` (또는 `primaryKey`) | `ok`, `sourceKey`, `lastSyncAt`, `record` |
| 4 | `createRecord` | 신규 레코드 생성 | `sourceKey`, `data`, `operationId?` | `ok`, `operationId`, `idempotentReplay`, `record` |
| 5 | `updateRecord` | 레코드 부분 수정 (충돌 감지) | `sourceKey`, `recordId`, `data`, `expectedVersion?`, `operationId?` | `ok`, `operationId`, `idempotentReplay`, `record` (충돌 시 `409 CONFLICT`) |
| 6 | `archiveRecord` | 비파괴 보관 (`archivedAt` 설정, 시트 행/수식 보존) | `sourceKey`, `recordId`, `expectedVersion?`, `operationId?` | `ok`, `operationId`, `record` (`archivedAt != null`, `version++`) |
| 7 | `restoreRecord` | 보관 레코드 복원 (`archivedAt = null`) | `sourceKey`, `recordId`, `expectedVersion?`, `operationId?` | `ok`, `operationId`, `record` (`archivedAt: null`, `version++`) |
| 8 | `getChanges` | 증분 변경분 조회 (보관 포함) | `since?` (ISO), `sources?` | `ok`, `status`, `nextCursor`, `count`, `changes[]`, `errors[]` |
| 9 | `getDashboardSummary` | 도메인 간 공유 요약 지표 | (없음) | `ok`, `status`, `summary.domains.{lifeBoard,health,finance,style,masterplan2027}`, `partialErrors[]` |
| 10 | `batchRead` | 다중 원본 일괄 조회 (최대 35개) | `requests: [{ sourceKey, filters?, limit?, offset? }]` | `ok`, `status` (`SYNCED`/`PARTIAL_SUCCESS`/`SYNC_FAILED`), `succeededCount`, `failedCount`, `results[]` |
| 11 | `batchWrite` | 다중 쓰기 일괄 처리 (최대 50개, 부분 실패 복구·원자 롤백 지원) | `operations: [{ op, sourceKey, recordId?, data?, expectedVersion?, operationId? }]`, `atomic?` | `ok`, `status`, `atomic`, `succeededCount`, `failedCount`, `conflictCount`, `rolledBackCount?`, `results[]` |
| 12 | `getSyncStatus` | 서버 상태·비공개 속성 준비 여부(불리언)·원본별 동기화 시각·최근 작업 이력 | `logLimit?` | `ok`, `status`, `apiVersion`, `lastSuccessAt`, `configuredProps`, `sources[]`, `recentOperations[]` |

> 보조 진단 액션: `dedupDryRun` — 읽기 전용으로 `health.workouts` vs `legacy.workouts_deprecated` dry-run 대조 보고서 반환(운영 파일 무변경).

---

## 4. 기존 v2.1–v3.5 호환 계층 (`LegacyCompat.gs`)

기존 프론트엔드 및 `widget.html`의 `mode` 호출을 유지하되, 모든 시트 접근을 서버 허용 목록과 `LockService`로 통제한다.

- 지원 확인(`LegacyCompat.gs` 구현 및 격리 테스트 통과): `read`(허용 목록 강제), `capture`(중복 방지 포함), `habit_list`, `habit_history`, `habit_checkin`, `planner_read`, `mandalart_years`, `save_daily_log`, `save_me_tracking`
- 운영 v3.4/v3.5 전용 추가 모드(`save_reflection`, `save_vision`, `save_photo`, `get_photo_data`, `switch_mandalart_year`, `sync_goals`, `import_goals`, `link_goal`, `set_goal_progress`, `insights`, `yearbook`): 운영 v3.5 원본 소스 확보(`BLOCKED`) 후 기존 비즈니스 로직을 1:1 병합 검증한 뒤 전환해야 함.

---

## 5. 표준 오류 코드 및 프론트엔드 9단계 동기화 상태 매핑

| 서버 오류 코드 / HTTP | 클라이언트 동기화 상태 (`js/sync-state.js`) | UI 표시 라벨 |
|---|---|---|
| (네트워크 단절 / `navigator.onLine === false`) | `OFFLINE` | `오프라인` |
| `AUTH_ERROR` (401) / 토큰·URL 미설정 | `AUTH_REQUIRED` | `인증 필요` |
| 요청 진행 중 | `SYNCING` | `동기화 중` |
| `CONFLICT` (409) | `CONFLICT` | `충돌 발생` |
| 네트워크 오류 등으로 로컬 재시도 대기열 적재 | `PENDING_SAVE` | `저장 대기` |
| `PARTIAL_SUCCESS` (일부 원본 실패) | `PARTIAL_SUCCESS` | `부분 성공` |
| `TIMEOUT`, `LOCK_TIMEOUT` (503), `INTERNAL_ERROR` (500) 등 | `SYNC_FAILED` | `동기화 실패` |
| 전체 정상 완료 | `SYNCED` + `lastSuccessAt` | `정상` + `마지막 성공 시각` |
