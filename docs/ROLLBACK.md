# Life Board OS — Backup & Rollback Procedure (STEP 01)

- **기준 일시:** 2027-01-02
- **원칙:** 모든 운영 변경 전 원복 가능 상태를 유지한다. 개인 데이터가 포함된 백업은 **공개 GitHub 저장소에 절대 커밋하지 않는다.**

---

## 1. 확보된 기준선(Baseline) 및 백업 자산

### 1.1 Git 기준선
- **원격 저장소:** `https://github.com/meaningzs/lb-2027-fee04c3530c1` (공개 저장소, `main` → GitHub Pages 자동 배포)
- **운영 기준 커밋 (`main`):** `9bb3b22e1a00c26c639cc02064bc19ac8fe839c4` (`v3.7 merge dashboard into Office menu, remove dashboard.html`)
- **개발 브랜치:** `dev/life-board-os` (로컬 생성 완료, `main` 무변경)
- **Git 번들 백업:** `/home/antigravity/backups/life-board-os-step01-2027-01-02/git/lb-2027-baseline.bundle`

### 1.2 비공개 데이터 로컬 백업 (Git 외부)
- **저장 경로:** `/home/antigravity/backups/life-board-os-step01-2027-01-02/`
  - `sheets_json/life_board_main.json` (`1rNUZdeVRyNe1I43DX6mS3T6N5Q9S8kgfrvgKWq8O9WA`)
  - `sheets_json/health_tracker.json` (`1rlqntrsVrAjmiFTZcmG8yag0cZ9bnPWVv2A8hVzhlsc` — 값 + 수식)
  - `sheets_json/workout_log.json` (`16xOC7bID4oMYeTx-TqfXHwFUBJRpL4vE869I9Y-lKMk` — 값 + 수식)
  - `sheets_json/outfit_planner.json` (`1qtZoKXlJhVeIzj8_-1mTpBBSh10-KzO4Dgud8S2bZVU`)
  - `sheets_json/budget_planner.json` (`1A4duxKa70un9MiDIVkem2j5gsslNCZetEcHXc84yKmc`)
  - `sheets_json/mandalart_2026.json` (`1g56yGLhwLnaC8cDNalXKxx6xJPyNc28VL-QgPYReDa4`)
  - `docs/2027_갓생_마스터플랜.md` (`1O6XFu6VFunQVbP3jQKR7YGgRZKhB9DUa_YOh72KzI-w`)
  - `apps_script/LifeBoard_v2.1_Code.gs` (`14ehVmM0fg7CK7MYLk9MXWBPnCEiWmr6B`, Drive 보관본)

### 1.3 Google Drive 기존 백업 자산
- `건강 되찾기 습관 트래커 (합치기 전 백업 2027-01-02)` (`1o-TNnGzbQMsvD0UlU-KxGmJMb7ndNsfO8lPFXGtipMg`)
- `Life Board/99_Backup` 폴더 (`1XLw2Yw2Aoh2GG-UvxQLbRUZMM1jrPqWK`) — 현재 비어 있음(0건)

### 1.4 미확보 백업 항목 (수동 확보 필요)
- **컨테이너 바인딩 Apps Script 최신 배포본(v3.4/v3.5):** `2027 만다라트 결산 템플릿`(`1rNUZdeV...`)에 바인딩된 실제 운영 `Code.gs` 및 `appsscript.json`은 Drive/Sheets API로 접근 불가.
  - **STEP 02 착수 전 필수 수동 조치:** 스프레드시트 → `확장 프로그램 > Apps Script`에서 전체 코드를 복사해 비공개 백업 폴더(또는 `Life Board/99_Backup`)에 저장하고 현재 배포 버전 번호를 기록할 것.

---

## 2. 영역별 복구(Rollback) 절차

### 2.1 프론트엔드(GitHub Pages) 즉시 원복
```bash
cd /home/antigravity/meaningzs/lb-2027-fee04c3530c1
git checkout main
git reset --hard 9bb3b22e1a00c26c639cc02064bc19ac8fe839c4
# 원격 강제 반영이 필요한 경우 사용자 승인 후 실행:
# git push --force-with-lease origin main
```
- 복구 후 브라우저/모바일 PWA에서 구 Service Worker 캐시(`lifeboard-pwa-v30`)가 남아 있으면 `sw.js`의 `CACHE_NAME` 버전을 올려 강제 갱신하거나, 브라우저 사이트 데이터 초기화 후 새로고침.

### 2.2 Google Apps Script 웹 앱 원복
1. `2027 만다라트 결산 템플릿` → `확장 프로그램 > Apps Script` 열기.
2. `배포 > 배포 관리`에서 기존 운영 웹 앱 배포의 버전을 직전 정상 버전으로 되돌리거나, 백업된 `Code.gs`를 붙여넣고 새 버전으로 재배포.
3. **주의:** `웹 앱 URL`이 바뀌면 모든 기기의 `localStorage("lifeboard_v21_config")`를 재입력해야 하므로, 반드시 **기존 배포 수정(버전 변경)** 방식을 사용.
4. `프로젝트 설정 > 스크립트 속성`의 `LIFE_BOARD_TOKEN`과 외부 시트 ID가 유지되는지 확인.

### 2.3 Google Sheets 데이터 원복
1. **1차 복구(가장 빠름):** Google Sheets 웹 UI `파일 > 버전 기록 > 버전 기록 보기`에서 변경 직전 타임스탬프 선택 후 복원.
2. **2차 복구(전체 시트 손상 시):** 로컬 비공개 백업(`/home/antigravity/backups/life-board-os-step01-2027-01-02/sheets_json/*.json`) 또는 Drive 백업본(`1o-TNnGzb...`)에서 탭 단위로 복원.
3. **복구 검증:**
   - `건강 되찾기 습관 트래커`: `운동 자동 체크` 및 `습관 목록`의 `누적 달성/연속 달성` 수식 오류(`#REF!`, `#NAME?`, `#N/A`) 없음 확인.
   - `Life Board 메인`: `Goals` 64칸, `Activities`, `Emotions`, `VisionPhotos` 행 수 확인 후 앱에서 `↻ 동기화` 실행.
