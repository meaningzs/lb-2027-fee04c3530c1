# Life Board OS — Health & Workout Dry-Run Comparison & Migration Plan (STEP 03 Updated)

- **기준 일시:** 2027-01-02
- **절대 원칙:** **실제 운영 Google Sheets/Drive 파일 및 백업 파일의 병합·수정·이동·삭제를 수행하지 않는다.** 정본(SSOT) 확정 및 기존 파일 보관/격리는 **사용자 최종 결정 사항**이다. 본 문서는 STEP 01 전수 대조 및 STEP 03 dry-run 엔진(`js/dedup-reconciler.js`, `apps-script/DedupReconciler.gs`) 기반 결과와 권고안만 기록한다.

---

## 1. 비교 대상 파일 (운영 원본 무변경)

| 구분 | 파일명 | 비공개 속성 키 / 참고 ID | 현재 타임존 | 상태 |
|---|---|---|---|---|
| **A (정본 SSOT 권고)** | 건강 되찾기 습관 트래커 | `SPREADSHEET_ID_HEALTH` (`1rlqntrs...`) | `America/Los_Angeles` | **활성 (`health.*`)** |
| **B (중복 원본)** | 근력·유산소 운동 기록 | `SPREADSHEET_ID_WORKOUT_LEGACY` (`16xOC7bI...`) | `Etc/GMT` | **레지스트리 비활성 (`legacy.workouts_deprecated`)** |
| **참고 (사전 백업)** | 건강 되찾기 습관 트래커 (합치기 전 백업 2027-01-02) | `1o-TNnGzb...` | `America/Los_Angeles` | **보존 (삭제·이동 금지)** |

---

## 2. STEP 01 실측 + STEP 03 Dry-Run 대조 결과

### 2.1 `운동 기록` 탭 (`health.workouts` vs `legacy.workouts_deprecated`)
- **복합 중복 판정 키:** `(날짜, 종목명, 세트 번호, 웜업 여부, 중량(kg), 횟수, 시간(분), 거리(km), RPE)`
  - `(날짜, 종목명)`만 사용하면 정상 반복 멀티세트 **6개 그룹(총 14행)**이 오탐 중복 처리되므로 절대 금지.
- **실측 대조 결과 (29행 vs 29행, `2026-10-15` ~ `2026-12-31`):**
  - 완전 일치 행(`EXACT_MATCH`): **29행 (100%)**
  - A(건강 트래커)에만 존재: **0행**
  - B(기존 파일)에만 존재: **0행**
  - 불확실/충돌 행(`AMBIGUOUS_CONFLICT` / `INCOMPLETE_KEY`): **0행**
  - 수식 열(`요일`, `총 볼륨(kg)`, `추정 1RM(kg)`): **차이 0건**

### 2.2 `분할 루틴` 탭
- A = **18행**, B = **18행**, 완전 일치 **18행 (100%)**, 수식 차이 **0건**.

### 2.3 `체중 및 컨디션` 탭
- 사용자 입력 열(`날짜`, `체중(kg)`, `무릎 상태`, `메모`): **9행 100% 동일**.
- 수식 차이: **27셀(3개 집계 열 × 9행)** / 계산 값 차이 **4개 행(Row 4, 5, 6, 7)**:
  - **건강 트래커(A):** `MAP/LAMBDA + ROWS(UNIQUE(FILTER(...)))` → 운동 없는 주간을 정확히 `0`으로 계산.
  - **기존 운동 기록(B):** `COUNTA(UNIQUE(FILTER(...)))` → `FILTER`가 `#N/A` 반환 시 `COUNTA(#N/A)=1`로 오계산하는 기존 시트 버그 존재.
  - **판정:** 건강 트래커(A)가 수식·기능(`운동 자동 체크` → `습관 목록` `VSTACK` 연동) 모두 정본(우월).

### 2.4 `분할 트레이닝 & 재활 운동 기록 대시보드` (`OBJECT` 시트)
- Google Sheets API는 `OBJECT` 시트 내부 위젯 구성을 노출하지 않으므로, 전환 전 사용자가 Google Sheets 웹 UI에서 대시보드 시각 렌더링을 1회 육안 확인해야 함.

---

## 3. STEP 03 격리 모의 데이터 Dry-Run & 충돌 격리 시험 결과

- **구현 모듈:** `js/dedup-reconciler.js` (`runWorkoutDryRun`, `compareBodyConditionRows`, `executeIsolatedTrialMerge`), `apps-script/DedupReconciler.gs` (`lbRunWorkoutDedupDryRun_`)
- **검증 시나리오 (`tests/unit/dedup_and_masterplan.test.mjs` PASS):**
  1. 멀티세트 3행(동일 날짜·종목, 세트 1~3) 보존 확인(오탐 0건).
  2. 동일 슬롯 `(날짜, 종목명, 세트 번호, 웜업 여부)`에 상이한 중량 값이 존재하는 행 → `AMBIGUOUS_CONFLICT`로 분류하여 자동 병합 차단 및 `conflicts[]` 기록 확인.
  3. 날짜/종목 누락 행 → `INCOMPLETE_KEY` 충돌 목록 기록 확인.
  4. `체중 및 컨디션`의 `COUNTA(#N/A)=1` 버그 → 사용자 입력 불일치가 아닌 `formulaDivergences[]`로 분리 식별 확인.
  5. 격리된 사본(`executeIsolatedTrialMerge`)에서 명확한 `onlyInLegacy` 행만 시험 병합하고, 원본 배열 무변경 및 충돌 행 보류 확인.

---

## 4. 2027 갓생 마스터플랜 → `Goals` 연계 전환 규칙

- `masterplan2027.goals` (`1O6XFu6V...`)는 현재 템플릿 미편집 표식 5건(`서약인:`, `갓생은행`, `Photo:`, `Unsplash`, `마케터 3년 차`)이 남아 있음.
- 10개 목표 섹션에서 추출된 **66개 후보 전체**는 현재 **`PENDING_REVIEW` (`검토 대기`)** 상태로 유지되며, 사용자가 문서를 개인 목표 내용으로 채우고 승인하기 전까지 기존 `Goals`(64개)에 절대 자동 병합하지 않는다.

---

## 5. 사용자 결정 필요 사항 (실행 보류 항목)

1. **운동 기록 정본(SSOT) 최종 확정:** `건강 되찾기 습관 트래커`(`1rlqntrs...`)를 공식 정본으로 확정할지 승인.
2. **기존 `근력·유산소 운동 기록`(`16xOC7bI...`) 처리 방안:** 삭제하지 않고 (a) 파일명 `[보관]` 접두어 부여, (b) `Life Board/99_Backup` 이동, 또는 (c) 현 위치 읽기 전용 유지 중 선택.
3. **운영 스프레드시트 6종 타임존 통일:** 현재 `America/Los_Angeles` / `Etc/GMT` 혼재 → `Asia/Seoul` 통일 여부 및 적용 시점 승인.
4. **운영 Apps Script v3.5 소스 수동 추출 및 v4.0 통합 배포 여부:** 기존 바인딩 `Code.gs` 백업 확보 후 단계적 전환 승인.
