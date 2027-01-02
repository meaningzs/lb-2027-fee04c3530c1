# Handoff — Life Board OS

## 직전 단계 요약

- **단계**: Phase 0 — 마스터 개발 지침 저장 및 개발 환경 준비
- **완료 내용**:
  - `meaningzs/lb-2027-fee04c3530c1` 저장소 확인 (기존 지침 파일 없음 확인)
  - `AGENTS.md` 및 `.agents/rules/life-board-os.md`에 마스터 개발 지침 저장
  - 프로덕션 브랜치(`main`, GitHub Pages 소스)를 유지한 채 `develop` 브랜치 분기
  - `docs/PROJECT_STATUS.md`, `docs/HANDOFF.md` 초기화
  - 기존 프로덕션 앱 파일(`index.html`, `sw.js`, `widget.html` 등)은 일체 수정하지 않음

## 다음 개발 단계 (Phase 1 권장)

1. **현재 코드 및 아키텍처 조사**: `index.html`, `widget.html`, `sw.js`, `manifest.webmanifest` 분석
2. **Drive / Google Sheets / Apps Script 구조 조사**:
   - Life Board Drive (`1-aDOWX36vRhToHV6bWeXv6ZWsYQy2a1p`)
   - 통합 대상 Drive (`1quZxy4orsutIOQ-KO2ISwIsPyDia3viT`)
   - 기존 Apps Script 코드, 배포 URL, 시트 탭 및 수식 구조 파악 (개인정보/민감정보는 공개 저장소에 기록 금지)
3. **기초 문서화**: `docs/ARCHITECTURE.md`, `docs/FEATURE_INVENTORY.md`, `docs/DATA_SOURCE_MAP.md`, `docs/DATA_DICTIONARY.md`, `docs/API_CONTRACT.md`, `docs/ROLLBACK.md` 초안 작성
4. **격리된 테스트 환경 설계**: 원본 시트를 보호하는 복구 가능 백업 및 테스트용 사본/배포 전략 수립

## 주의 사항

- `meaningzs/lb-2027-fee04c3530c1`은 **공개(Public)** 저장소이므로 개인정보, 금융기록, 토큰, 인증정보, 비공개 백업을 절대 커밋하지 않는다.
- 프로덕션 배포(`main`)는 최종 검수 단계에서만 진행한다.
- 모든 작업 종료 시 `AGENTS.md` 6항의 완료 보고 형식을 따른다.
