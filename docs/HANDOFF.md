# Life Board OS — Handoff to STEP 02

- **기준 일시:** 2027-01-02
- **작업 브랜치:** `dev/life-board-os` (기준선 `main` @ `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` 무변경)
- **비공개 로컬 백업:** `/home/antigravity/backups/life-board-os-step01-2027-01-02/`

---

## 1. STEP 02 착수 전 사용자 확인/제공 필요 사항 (선행 게이트)

1. **운영 Apps Script 최신 소스 확보:** `2027 만다라트 결산 템플릿`(`1rNUZdeV...`) → `확장 프로그램 > Apps Script`의 최신 `Code.gs` 및 `appsscript.json`을 추출하여 비공개 백업 및 개발 기준으로 제공(현재 Drive 확보본은 v2.1이며 v2.2~v3.5의 14개 API 모드 소스가 없음).
2. **`OBJECT` 대시보드 육안 확인:** `건강 되찾기 습관 트래커`의 `분할 트레이닝 & 재활 운동 기록 대시보드`가 기존 `근력·유산소 운동 기록`의 대시보드와 동일하게 표시되는지 Google Sheets 웹 UI에서 1회 확인.
3. **`근력·유산소 운동 기록`(`16xOC7bI...`) 보관 승인:** 정본을 `건강 되찾기 습관 트래커`로 확정하고 기존 운동 파일을 `[보관]` 읽기 전용 아카이브로 격리할지 승인.
4. **공통 개발 지침(`AGENTS.md`) 생성 여부:** 현재 저장소에 `AGENTS.md`가 없으므로 STEP 02에서 Life Board OS 공통 개발 규칙(`AGENTS.md`)을 신규 제정할지 결정.

---

## 2. STEP 02에서 변경·개선해야 할 항목 (우선순위순)

### P0 — 데이터 정합성 · 안정성 · 기반 정비
1. **타임존 전면 통일 (`Asia/Seoul`):**
   - 프론트엔드 `last7Counts()`, `grassHtml()`의 `toISOString().slice(0,10)` → `localDateStr()` 교체.
   - 6개 스프레드시트 타임존을 `Asia/Seoul`로 정규화(변경 전후 날짜 셀 검증 포함).
2. **건강·운동 단일 정본(SSOT) 확정:**
   - `건강 되찾기 습관 트래커`를 정본으로 고정하고, 기존 `근력·유산소 운동 기록`을 보관 처리해 이중 입력 차단.
   - 향후 운동 기록 API에 복합키/UUID 기반 중복 방지 적용(날짜+종목명 단독 중복 판정 금지).
3. **Apps Script 백엔드 코드 버전 관리 체계화:**
   - 최신 v3.5 `Code.gs` 확보 후 모듈화·API 스키마 명세화(동기화 시 19~20회 개별 POST를 배치 읽기 `mode: "read_bundle"`로 통합하여 속도·쿼터 개선).

### P1 — STEP 01에서 발견된 기존 UI/UX 결함 수정
4. **데스크톱 `Manage` 메뉴 복구 & `#tab-indicator` 버그 수정** (`index.html`).
5. **`#offline-bar` 영구 숨김 CSS 충돌 제거** (160행 `.offline-bar{display:none!important}` 정리).
6. **Insights 3축 밸런스 SVG 라벨 잘림 수정** (`Mandalart` → `Man` 클리핑 해소).
7. **Yearbook 월별 포스터 연도 필터 적용** (`yearbookYear` 기준 집계).
8. **URL 해시 라우팅(`#vision` 등) 및 모바일 스와이프 배열(`office`, `manage`) 보완**.
9. **감정 동적 테마(`applyMoodTheme`)와 고정 팔레트(피치·크림·세이지·그레이) 충돌 정리**.

### P2 — Life Board OS 통합 확장 준비 (아키텍처 리팩터링)
10. **단일 `index.html`(2,171줄) 모듈 분리 및 상태 관리 정비** (또는 점진적 컴포넌트화 + `AGENTS.md` 작성).
11. **미연동 데이터 원본 통합 설계:**
    - `건강 되찾기 습관 트래커`의 `운동 기록`·`분할 루틴`·`체중 및 컨디션` 탭 앱 연동.
    - `월급 관리 예산 플래너`(`1A4duxKa...`) 재정(Finance) 모듈 연동.
    - `의상 플래너`의 `옷장 목록` 연동 및 `2027 갓생 마스터플랜` Docs 참조 연결.
    - 로컬 전용 `North Star`·`Office 칸반`의 시트 동기화 및 `pendingQueue`의 전 쓰기 API 확장.
12. **Drive 폴더 정리:** `가족` 폴더에 있는 메인 시트와 비어 있는 `Life Board` 하위 9개 폴더의 역할 재정립(파일 이동 시 권한/참조 영향 점검 후 진행).
