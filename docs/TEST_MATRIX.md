# Life Board OS — Test Matrix (STEP 01 Baseline & STEP 02+ Verification Plan)

- **기준 일시:** 2027-01-02

| ID | 영역 | 테스트 시나리오 | STEP 01 결과 | 비고 / STEP 02+ 목표 기준 |
|---|---|---|---|---|
| TM-01 | 초기 로드 | `https://meaningzs.github.io/lb-2027-fee04c3530c1/` HTTP 200, JS 런타임 예외 0건 | **PASS** (단, 외부 폰트 콘솔 에러 존재) | 외부 폰트 실패 시 fallback 및 로컬/안전 로딩 처리 |
| TM-02 | 미연결 안내 | 토큰 미설정 시 연결 안내 배너 및 설정 모달 정상 오픈 | **PASS** | 유지 |
| TM-03 | 데스크톱 내비 | 10개 전체 메뉴 접근 가능 여부 | **FAIL** (`Manage` 누락, `#tab-indicator` 잔류) | STEP 02에서 데스크톱 `Manage` 진입점 추가 및 인디케이터 버그 수정 |
| TM-04 | 모바일 반응형 | `390×844` 뷰포트 가로 넘침 없음, 하단 도크 5버튼 + `더보기` 10메뉴 | **PASS** | 스와이프 배열에 `office`, `manage` 추가 |
| TM-05 | 위젯 딥링크 | `widget.html` → `./#vision` 클릭 시 비전보드 탭 직접 이동 | **FAIL** (Today로 이동) | STEP 02에서 `location.hash` 라우팅 구현 |
| TM-06 | 오프라인 배너 | `navigator.onLine === false` 시 `#offline-bar` 표시 | **FAIL** (`display:none!important`) | STEP 02에서 CSS 충돌 제거 |
| TM-07 | Insights 레이더 | 3축 밸런스 SVG 텍스트 잘림 없음 | **FAIL** (`Mandalart` → `Man`) | STEP 02에서 SVG `viewBox`/좌표 보정 |
| TM-08 | Yearbook 필터 | 연도 변경 시 월별 포스터가 선택 연도 데이터만 집계 | **FAIL** (전 연도 합산) | STEP 02에서 `yearbookYear` 필터 추가 |
| TM-09 | 날짜/시간대 | KST 00:00~08:59 구간에서 `last7Counts`/`grassHtml` 날짜 일치 | **FAIL** (UTC `toISOString` 오차) | STEP 02에서 `localDateStr()`로 전면 통일 |
| TM-10 | 시트 타임존 | 모든 운영 시트 타임존 `Asia/Seoul` 통일 | **FAIL** (`America/Los_Angeles` / `Etc/GMT`) | STEP 02에서 백업 후 일괄 정규화 |
| TM-11 | 운동 기록 중복 판정 | 동일 날짜·종목 멀티세트(6그룹 14행) 보존 확인 | **PASS** (복합키 검증 완료) | 마이그레이션/API 작성 시 복합키 또는 UUID 강제 |
| TM-12 | 체중·컨디션 수식 | 빈 주간 구간에서 주간 운동 횟수 `0` 반환 | **PASS (건강 트래커)** / **FAIL (기존 운동 파일)** | 건강 트래커 정본 수식 유지 |
| TM-13 | API 통합 CRUD | 20개 `mode` 요청/응답·오류·재시도 대기열 검증 | **BLOCKED** (운영 토큰·v3.5 소스 미확보) | STEP 02에서 테스트 시트/스테이징 Apps Script 확보 후 전수 실행 |
| TM-14 | 보안/프라이버시 | 공개 저장소 내 토큰·개인 데이터 유출 0건 | **PASS** (백업은 Git 외부 격리) | CI/pre-commit 시크릿 체크 도입 권장 |
