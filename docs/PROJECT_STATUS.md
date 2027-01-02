# Project Status — Life Board OS

## 현재 상태

- **현재 단계**: **STEP 02 완료** (단일 `index.html` 모듈화 리팩터링 · 공통 기반 구축 · STEP 01 UI/타임존 결함 수정 · 자동화 단위/E2E 회귀 테스트 구축)
- **버전**: v3.8-modular (개발 브랜치 `dev/life-board-os`; 프로덕션 `main` @ `9bb3b22` 미변경)
- **작업 브랜치**: `dev/life-board-os`
- **최종 업데이트**: 2027-01-02

---

## 완료 사항

### Phase 0 (PROMPT 00 — `origin/develop` @ `11fd3e0`)
- 마스터 개발 지침(`AGENTS.md`, `.agents/rules/life-board-os.md`) 및 초기 문서 구성

### STEP 01 (기존 시스템 전수조사 · 데이터 분석 · 백업 준비 — `b45b837`)
- 저장소·라이브 앱·Drive·6개 스프레드시트+1개 Docs 전수 조사, 50개 기능 분류, 건강·운동 비교, Git 외부 백업, 산출물 9종 완료

### STEP 02 (모듈화 리팩터링 및 공통 기반 구축 — `dev/life-board-os`)
| 항목 | 상태 | 요약 |
|---|---|---|
| 1. 전역 상태·함수 의존성 분석 | 완료 | 계층형 의존 구조 정립 및 `docs/ARCHITECTURE.md` 문서화 |
| 2. CSS 6종 분리 | 완료 | `css/{tokens,base,layout,components,themes,responsive}.css` 분리 (v3.7 팔레트/다크모드 보존) |
| 3. 공통 상태 관리 모듈 | 완료 | `js/state.js` 중앙 스토어 + 구독 + UI/모바일 상태 영속화 |
| 4. 화면 라우팅 & 뒤로가기 | 완료 | `js/router.js` 해시 라우팅(`#tab`, `#tab/sub`), `popstate`/`hashchange`, 스크롤 복원, `widget.html` `./#vision` 지원 |
| 5. API 호출·오류 처리 공통화 | 완료 | `js/api.js`, `js/sync.js` (`AppError`, 타임아웃/오프라인 감지, 전역 `error`/`unhandledrejection` 핸들러) |
| 6. 로딩·빈 데이터·오류 화면 표준화 | 완료 | `components/cards.js` (`renderLoadingState`, `renderEmptyState`, `renderErrorState`) 전 모듈 적용 |
| 7. 폼 유효성 검사 공통화 | 완료 | `js/validation.js` (설정, 기록, 목표 수정, 하루 한 줄, 회고, 사진, 환경설정 검증 + 인라인 오류) |
| 8. 날짜·시간대·숫자·통화 포맷 공통화 | 완료 | `js/utils.js` (`Intl` 기반 `Asia/Seoul`/`KRW`/`ko-KR` 기본값 + 설정 화면에서 변경 가능, UTC 오차 수정) |
| 9. 공통 UI 컴포넌트 분리 | 완료 | `components/{toast,modal,cards,forms,calendar,charts,navigation}.js` |
| 10. 기능별 활성/비활성 설정 | 완료 | `js/config.js` + `modules/settings/index.js` (핵심 탭 `today`/`settings` 보호, 비활성 모듈 내비 숨김/라우터 폴백) |
| 11. 11개 화면 모듈 분리 | 완료 | `modules/{today,me,mandalart,insights,yearbook,reflection,vision,office,planner,manage,settings}/index.js` + `registry.js` |
| 12. GitHub Pages 하위 경로·PWA 호환 | 완료 | 모든 경로 `./` 상대화, `sw.js` (`lifeboard-pwa-v31`) 모듈 프리캐시 갱신 |
| 13. 레거시 저장 데이터 마이그레이션 | 완료 | `js/storage.js` v1→v2 멱등 마이그레이션(기존 14개 키 보존, 백업 메타에서 토큰 제외) |
| 14. STEP 01 UI/타임존 결함 6건 수정 | 완료 | `#offline-bar` 노출 복구, 데스크톱 `Manage`/`설정` 추가, `#tab-indicator` 잔류 제거, Insights 레이더 잘림 수정, Yearbook 연도 필터 적용, `last7Counts`/`grassHtml` KST 통일 |

---

## 남은 작업 및 제약 사항

- **[BLOCKED] 운영 Apps Script 최신 소스(v3.4/v3.5) 확보:** 컨테이너 바인딩 제한으로 미확보. 수동 추출 후 `docs/API_CONTRACT.md` 작성 및 배치 API(`read_bundle`) 도입 필요.
- **[NOT TESTED] 라이브 운영 토큰 기반 API 통합 테스트:** 운영 토큰 미보유 및 운영 데이터 보호 원칙에 따라 미실행 (격리된 로컬 모의 백엔드로 CRUD·재조회·재시도 대기열 회귀는 완료).
- **[NOT TESTED] 운영 스프레드시트 6종 타임존(`Asia/Seoul`) 정규화 및 건강/운동 SSOT 파일 보관:** STEP 02 프론트 모듈화 범위 외로 운영 시트 무변경 유지.
- `AGENTS.md` 5항 잔여 문서(`API_CONTRACT.md`, `DESIGN_SYSTEM.md`, `AUTOMATION_RULES.md`, `CHANGELOG.md`, `KNOWN_ISSUES.md`) 작성.
- STEP 03+: 신규 OS 모듈(`tasks`, `projects`, `habits`, `health`, `nutrition`, `finance`, `style`, `academic`, `knowledge`, `rpg`) 단계별 구현.

---

## 관련 파일

- `index.html`, `sw.js`, `widget.html`
- `css/{tokens,base,layout,components,themes,responsive}.css`
- `js/{config,utils,validation,storage,state,api,sync,router,app}.js`
- `components/{toast,modal,cards,forms,calendar,charts,navigation}.js`
- `modules/registry.js`, `modules/{today,me,mandalart,insights,yearbook,reflection,vision,office,planner,manage,settings}/index.js`
- `tests/unit/*.test.mjs`, `tests/e2e/browser_regression.mjs`
- `docs/{PROJECT_STATUS,HANDOFF,ARCHITECTURE,TEST_MATRIX}.md`

---

## 테스트 결과 (STEP 02)

- **단위/회귀 테스트 (`node --test tests/unit/*.test.mjs`):** **23 / 23 PASS** (실패 0)
- **헤드리스 Chrome E2E 회귀 (`node tests/e2e/browser_regression.mjs`):** **PASS**
  - Desktop `1280×800` + Mobile `390×844` (가로 넘침 0px)
  - GitHub Pages 하위 경로(`/lb-2027-fee04c3530c1/`) 정적 서빙 및 PWA `sw.js` 등록 확인
  - 전 11개 탭 정상 렌더링, 콘솔 에러 0건, 미처리 예외 0건, 실패 요청 0건
  - 모의 백엔드 저장 → 페이지 새로고침 → 재조회 일치, 브라우저 뒤로가기, `widget.html` `./#vision` 딥링크, 모듈 토글, 오프라인 배너, Insights 레이더, Yearbook 연도 필터 검증 완료
- **라이브 운영 Google Sheets / Apps Script 쓰기·읽기 테스트:** **NOT TESTED** (운영 토큰 및 v3.5 소스 `BLOCKED`)
