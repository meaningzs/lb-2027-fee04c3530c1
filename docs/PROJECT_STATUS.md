# Project Status — Life Board OS

## 현재 상태

- **현재 단계**: **STEP 01 완료** (기존 시스템 전수조사 · 데이터 구조 분석 · 백업 및 개발 준비 + `origin/develop` 마스터 지침 병합 완료)
- **버전**: v3.7 (기존 프로덕션 기준, 기능·UI·운영 데이터 변경 없음)
- **작업 브랜치**: `dev/life-board-os` (`origin/develop` @ `11fd3e0` 병합 완료, 프로덕션 `main` @ `9bb3b22` 미변경)
- **최종 업데이트**: 2027-01-02

---

## 완료 사항

### Phase 0 (PROMPT 00 — `origin/develop` @ `11fd3e0`)
- 프로젝트 루트에 마스터 개발 지침(`AGENTS.md`) 생성
- Antigravity 프로젝트 규칙 파일(`.agents/rules/life-board-os.md`) 생성 (`trigger: always_on`)
- 프로덕션(`main`) 보호를 위해 개발 브랜치(`develop`) 생성
- 단계별 상태 추적 문서(`docs/PROJECT_STATUS.md`, `docs/HANDOFF.md`) 초기화

### STEP 01 (기존 시스템 전수조사 · 데이터 분석 · 백업 준비)
| 항목 | 상태 | 요약 |
|---|---|---|
| 0. `AGENTS.md` 및 공통 지침 확인 | 완료 | `main`에는 없었으나 `origin/develop` (`11fd3e0`)에서 `AGENTS.md` 및 `.agents/rules/life-board-os.md` 확보·병합 완료 |
| 1. GitHub 저장소 전수조사 | 완료 | `index.html`(2,171줄, 131함수), `widget.html`, `sw.js`, PWA 매니페스트, GitHub Pages/Actions 분석 완료 |
| 2. 라이브 웹앱 브라우저 점검 | 완료 | 데스크톱 + 모바일(`390×844`) 10개 탭 및 `widget.html` 전수 점검, 50개 기능 분류 완료 |
| 3. Google Drive 두 폴더 조사 | 완료 | `Life Board`(하위 9폴더 전부 비어 있음) + `통합 대상`(8항목) + 메인 시트 위치(`가족` 폴더) 확인 |
| 4. 5개 시트 + 1개 Docs 스키마 조사 | 완료 | 메인 시트(25탭) 포함 총 6개 스프레드시트 + 1개 Google Docs 전체 탭·열 구조 추출 |
| 5. 건강 트래커 vs 기존 운동 기록 전수 비교 | 완료 | 4개 탭 전체 행·수식 대조 완료 (원본 입력 데이터 100% 동일, `체중 및 컨디션` 수식 버그 차이 규명) |
| 6. 백업 및 개발 브랜치 준비 | 완료 | 기준 커밋 `9bb3b22` 기록, `dev/life-board-os` 브랜치 생성·푸시, Git 외부 비공개 백업 완료 |
| 7. STEP 01 산출물 9종 작성 | 완료 | `docs/` 하위 9종 작성 및 원격 푸시 완료 |

---

## 핵심 정량 지표 (STEP 01)

- **기존 식별 기능 수:** 총 **50개** (정상 9 / 부분 14 / 화면만 존재 2 / 오류 2 / 데이터 연결 필요 22 / 검증 불가 1)
- **조사된 데이터 원본 수:** 총 **7개** (스프레드시트 6개 + Google Docs 1개)
  - 현재 앱 연결: **3개** (메인 시트 25탭, 건강 습관 트래커 일부 탭, 의상 플래너 1탭)
  - 미연결/통합 대기: **4개** (기존 운동 기록 중복본, 월급 예산 플래너, 2026 만다라트 독립본, 2027 갓생 마스터플랜 Docs)
- **중복 데이터 현황:**
  - `건강 되찾기 습관 트래커` vs `근력·유산소 운동 기록`: `운동 기록` 29행·`분할 루틴` 18행·`체중 및 컨디션` 9행의 원본 데이터 **100% 중복(이미 2027-01-02 이식 완료)**.
  - `운동 기록` 내부 멀티세트(날짜+종목 동일) 6그룹 14행은 **정상 반복 세트**이며 상세 복합키 기준 실제 중복 **0건**.
- **주요 위험 요소 (Top 6):**
  1. 운영 Apps Script 최신본(v3.4/v3.5) 소스 미확보 (Drive에는 v2.1만 존재)
  2. 타임존 불일치 (프론트 UTC 혼용 + 시트 `America/Los_Angeles`/`Etc/GMT` 파편화)
  3. 단일 `index.html`(174KB, 2,171줄) + 1회 동기화 시 ~20회 POST 호출 병목
  4. 건강 트래커와 기존 운동 기록 파일 병존으로 인한 이중 입력(split-brain) 위험
  5. 로컬 전용 기능(North Star, Office 칸반)의 기기 간 유실 위험 및 `pendingQueue`의 `capture` 한정 적용
  6. 데스크톱 `Manage` 메뉴 누락, `#offline-bar` 영구 숨김, Insights 레이더 잘림 등 UI 결함

---

## 남은 작업

- 운영 Apps Script 최신 코드(v3.4/v3.5) 수동 확보 및 `OBJECT` 운동 대시보드 육안 확인
- `AGENTS.md` 5항 문서 중 잔여 5종 작성 (`API_CONTRACT.md`, `DESIGN_SYSTEM.md`, `AUTOMATION_RULES.md`, `CHANGELOG.md`, `KNOWN_ISSUES.md`)
- 격리된 테스트 환경(테스트용 시트/Apps Script 배포) 구성
- STEP 02+ 기반 정비(타임존 통일, UI 결함 수정, 배치 API, 건강·운동 SSOT 확정) 및 20개 모듈 단계별 개발·검증

---

## 관련 파일

- `AGENTS.md`
- `.agents/rules/life-board-os.md`
- `docs/PROJECT_STATUS.md`
- `docs/HANDOFF.md`
- `docs/FEATURE_INVENTORY.md`
- `docs/ARCHITECTURE.md`
- `docs/DATA_DICTIONARY.md`
- `docs/DATA_SOURCE_MAP.md`
- `docs/MIGRATION.md`
- `docs/TEST_MATRIX.md`
- `docs/ROLLBACK.md`

---

## 테스트 결과

- 기존 앱 코드·운영 시트·`main` 브랜치 수정 없음 (회귀 위험 없음)
- 라이브 웹앱 읽기 전용 점검(데스크톱 + 모바일 `390×844`): 완료 (`docs/TEST_MATRIX.md` 참조 — UI 결함 5건, UTC 오차 1건 식별)
- 운영 토큰 기반 API 쓰기/읽기 통합 테스트 및 Apps Script 수정 테스트: `BLOCKED` (운영 토큰 및 v3.5 바인딩 스크립트 소스 미확보)
- 단위 테스트 / 저장 후 재조회 테스트: `NOT TESTED` (STEP 01은 조사·백업 단계로 기능 개발 미착수)
