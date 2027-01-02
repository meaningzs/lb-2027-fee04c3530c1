# Life Board OS — Data Source Map (STEP 01)

- **기준 일시:** 2027-01-02

---

## 1. Google Drive 폴더 토폴로지

```
통합 대상 (1quZxy4orsutIOQ-KO2ISwIsPyDia3viT)
├── Life Board/ (1-aDOWX36vRhToHV6bWeXv6ZWsYQy2a1p)
│   ├── 01_Inbox/ (19p8G4h3aYFSBkYOh67s3PbbXCSWEFHKa) — 0건
│   ├── 02_Daily Records/ (1uF0paFnLS_YAzhGVjSJpWV9aDlGWGZgP) — 0건
│   ├── 03_Work & Projects/ (1sLd0oneggkUQIY3gmCxRQoBjK8WJCAOx) — 0건
│   ├── 04_Knowledge & Research/ (1ZDiSl-fEgTUCcZNETSugFuWV8NEk1wg3) — 0건
│   ├── 05_Interests & Experiences/ (1U6OiJqZhx5UWKnopYofB6xzsgRq5kKw6) — 0건
│   ├── 06_Me-tracking Reports/ (1n_3eEGNwGHR40-uP9hr2GxcNjpKnoEsM) — 0건
│   ├── 07_Mandalart/ (1aVGEtVPJAt5NxuONqQXIY8v0y5FS8YPe) — 0건
│   ├── 08_Yearbook/ (1LbOfCPaTcLxzMfu3d_AUpWqrjM1SrcYX) — 0건
│   └── 99_Backup/ (1XLw2Yw2Aoh2GG-UvxQLbRUZMM1jrPqWK) — 0건
├── 건강 되찾기 습관 트래커 (1rlqntrsVrAjmiFTZcmG8yag0cZ9bnPWVv2A8hVzhlsc) [연결됨]
├── 건강 되찾기 습관 트래커 (합치기 전 백업 2027-01-02) (1o-TNnGzbQMsvD0UlU-KxGmJMb7ndNsfO8lPFXGtipMg) [백업]
├── 근력·유산소 운동 기록 (16xOC7bID4oMYeTx-TqfXHwFUBJRpL4vE869I9Y-lKMk) [중복 원본]
├── 유민의 출근·데이트 의상 플래너 (1qtZoKXlJhVeIzj8_-1mTpBBSh10-KzO4Dgud8S2bZVU) [연결됨]
├── 월급 관리 예산 플래너 (1A4duxKa70un9MiDIVkem2j5gsslNCZetEcHXc84yKmc) [미연결]
├── 2026 만다라트 결산 템플릿 (1g56yGLhwLnaC8cDNalXKxx6xJPyNc28VL-QgPYReDa4) [미연결/독립본]
└── 2027 갓생 마스터플랜 (1O6XFu6VFunQVbP3jQKR7YGgRZKhB9DUa_YOh72KzI-w) [미연결/Docs]

가족/ (1lUE_aBSDmFCJvHKN-QhIg1f7lIgv5Ihh)  ← 별도 폴더!
└── 2027 만다라트 결산 템플릿 (1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA) [Life Board 메인 DB]
```

> **중요 발견:** Life Board의 실제 메인 데이터베이스(`1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA`)는 `Life Board` 폴더가 아니라 별도의 `가족` 폴더에 위치해 있으며, `Life Board` 하위 9개 폴더는 현재 모두 비어 있다.

---

## 2. 데이터 원본별 웹앱 연결 현황

| # | 데이터 원본 | 유형 | ID | 현재 앱 연결 상태 | 연결 방식 / 앱 화면 |
|---|---|---|---|---|---|
| 1 | `2027 만다라트 결산 템플릿` | Google Sheets (25탭) | `1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA` | **연결됨 (핵심 DB)** | Apps Script 바인딩 백엔드 경유 — Today, Me, Mandalart, Insights, Yearbook, Reflection, Vision, Manage, Office, `widget.html` |
| 2 | `건강 되찾기 습관 트래커` | Google Sheets (9탭) | `1rlqntrsVrAjmiFTZcmG8yag0cZ9bnPWVv2A8hVzhlsc` | **연결됨 (부분)** | Apps Script `habit_list`/`habit_history`/`habit_checkin` 경유 — Today 습관 카드 (`습관 목록`·`체크인 기록`만 연동; `운동 기록`·`분할 루틴`·`체중 및 컨디션`은 앱 미연동) |
| 3 | `유민의 출근·데이트 의상 플래너` | Google Sheets (3탭) | `1qtZoKXlJhVeIzj8_-1mTpBBSh10-KzO4Dgud8S2bZVU` | **연결됨 (읽기 전용)** | Apps Script `planner_read` 경유 — Planner 탭 (`7일 코디 플래너` 표 읽기 전용; `옷장 목록` 미연동) |
| 4 | `근력·유산소 운동 기록` | Google Sheets (4탭) | `16xOC7bID4oMYeTx-TqfXHwFUBJRpL4vE869I9Y-lKMk` | **미연결 (중복 원본)** | 2번 시트(`건강 되찾기 습관 트래커`)에 이미 복사·통합됨 |
| 5 | `월급 관리 예산 플래너` | Google Sheets (6탭) | `1A4duxKa70un9MiDIVkem2j5gsslNCZetEcHXc84yKmc` | **미연결** | STEP 02+ 재정(Finance) 모듈 연동 대상 |
| 6 | `2026 만다라트 결산 템플릿` | Google Sheets (4탭) | `1g56yGLhwLnaC8cDNalXKxx6xJPyNc28VL-QgPYReDa4` | **미연결 (보관본)** | 메인 시트 내 `채점표_2026`/`Goals_2026`과 별도 파일로 병존 |
| 7 | `2027 갓생 마스터플랜` | Google Docs | `1O6XFu6VFunQVbP3jQKR7YGgRZKhB9DUa_YOh72KzI-w` | **미연결** | 연간 마스터플랜·비전·버킷리스트 참조 문서 |

---

## 3. Apps Script 조사 결과

| 구분 | 항목 | ID / 위치 | 상태 및 접근 가능 여부 |
|---|---|---|---|
| **바인딩 스크립트 (운영본)** | `2027 만다라트 결산 템플릿` 컨테이너 바인딩 Apps Script (추정 v3.5) | `1rNUZdeV...` 내부 바인딩 | **직접 접근 불가** — Drive/Sheets API는 컨테이너 바인딩 스크립트 소스를 반환하지 않음. `clasp` 또는 Google Apps Script UI에서 수동 추출 필요 |
| **Drive 보관 텍스트본** | `Code.gs` (Life Board v2.1) | `14ehVmM0fg7CK7MYLk9MXWBPnCEiWmr6B` (`2026-12-18`) | **확보 완료** — 로컬 비공개 백업에 저장. 단, v2.1(6개 모드) 기준이며 v2.2~v3.5의 14개 추가 모드는 미포함 |
| **독립 Apps Script (Drive 전체)** | `수업 폴더 단원 정리`, `스크린샷 자동 분류`, `블로그 3트랙 harness hub v2` | 각 독립 프로젝트 3건 | **Life Board와 무관** (타 프로젝트) |
| **타 프로젝트 `Code.gs` 파일** | 스코핑 리뷰 키트, 논문 노트, MakerON 등 | Drive 검색 확인 | **Life Board와 무관** |

---

## 4. 접근 불가 / 검증 제한 영역 명시

1. **운영 Apps Script 최신 소스(v3.4/v3.5) 및 스크립트 속성(`LIFE_BOARD_TOKEN`, 배포 URL):** API 권한 범위 밖으로 직접 열람 불가.
2. **운영 토큰 기반 라이브 쓰기/읽기 통합 테스트:** 토큰 미보유 및 운영 데이터 무변경 원칙에 따라 미실행.
3. **Google Sheets `OBJECT` 타입 대시보드 시트 5개 내부 위젯 구성:** Sheets API가 메타데이터(`sheetId`, `title`, `sheetType=OBJECT`)만 반환하므로 내부 차트/레이아웃은 웹 UI 육안 확인 필요.
4. **`AGENTS.md` 및 프로젝트 공통 개발 지침:** 로컬 저장소(`lb-2027-fee04c3530c1`, `Office`) 및 Drive 검색에서 해당 파일이 존재하지 않음을 확인함.
