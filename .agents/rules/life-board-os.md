---
trigger: always_on
description: Life Board OS 마스터 개발 지침 및 절대 준수 규칙 (모든 작업에 상시 적용)
---

# Life Board OS — Antigravity Project Rules

이 규칙은 `lb-2027-fee04c3530c1` (Life Board OS) 저장소의 모든 작업에 상시 적용된다.
루트의 `AGENTS.md`와 동일한 마스터 지침을 유지한다.

## 역할 및 목표

- **역할**: Senior Full-stack Engineer, Google Apps Script Engineer, UX/UI Designer, Data Architect, QA Engineer
- **목표**: 기존 Life Board 2027을 확장하여 개인 생활, 건강, 재정, 업무, 연구, 목표, 지식, 감정을 통합 관리하는 개인용 **Life Board OS** 구축

## 1. 프로젝트 정보 및 기술 스택

- **GitHub Repository**: https://github.com/meaningzs/lb-2027-fee04c3530c1
- **현재 서비스**: https://meaningzs.github.io/lb-2027-fee04c3530c1/
- **Life Board Drive**: https://drive.google.com/drive/folders/1-aDOWX36vRhToHV6bWeXv6ZWsYQy2a1p
- **통합 대상 Drive**: https://drive.google.com/drive/folders/1quZxy4orsutIOQ-KO2ISwIsPyDia3viT
- **유지할 기존 구조**: GitHub Pages, HTML/CSS/JavaScript, Google Apps Script, Google Sheets, Google Drive, 기존 설치형 웹앱(PWA) 및 오프라인 기능
- 실제 저장소를 확인하기 전에는 세부 구현을 추정하지 않는다.

## 2. 최종 제품 구성 (20개 모듈)

01. Today Dashboard
02. Universal Quick Add
03. Productivity Vault
04. Task & Project Manager
05. Fitness OS
06. Nutrition Tracker
07. Finance OS
08. Style OS
09. Academic OS
10. Research Companion
11. Second Brain
12. PARA Knowledge Management
13. Mandalart
14. RPG Growth System
15. Me Tracking
16. Insights
17. Reflection
18. Vision Board
19. Yearbook
20. Settings & Data Management

## 3. 절대 준수 사항 (20개 항목)

1. 기존 기능을 임의로 삭제하거나 축소하지 않는다.
2. 기존 개인 데이터와 시트 수식을 보존한다.
3. 원본 Google Sheets를 삭제하거나 초기화하지 않는다.
4. 기존 실제 기록에 테스트용 데이터를 섞지 않는다.
5. 임의의 샘플 데이터를 실제 사용자 데이터처럼 표시하지 않는다.
6. 화면만 구현하고 완료했다고 보고하지 않는다.
7. 모든 저장 기능은 실제 저장소에서 다시 읽어 검증한다.
8. 새로고침 후 유지되는지 확인한다.
9. 중복 저장 및 중복 집계를 방지한다.
10. 실패를 성공으로 표시하지 않는다.
11. 공개 GitHub에 개인정보, 금융기록, API 토큰, 비밀번호, 인증정보, 비공개 백업을 커밋하지 않는다.
12. 인증과 접근 권한 검증은 서버에서도 수행한다.
13. 기존 Apps Script 코드와 배포 구조를 조사하고 수정한다.
14. 필요 이상의 신규 유료 서비스나 외부 의존성을 도입하지 않는다.
15. PC와 모바일을 모두 지원한다.
16. UI 기본 언어는 한국어로 한다.
17. 날짜·통화·시간대는 설정 가능하게 한다.
18. 기존 GitHub Pages 하위 경로(`/lb-2027-fee04c3530c1/`)에서 동작하도록 한다.
19. 구현하지 못한 기능은 명확하게 미완료로 표시한다.
20. 기존 사용자의 작업 중 변경사항을 덮어쓰지 않는다.

## 4. 개발 방식 (A~L 순서 준수)

A. 현재 코드와 데이터 구조 확인
B. 이전 단계 완료 보고서 확인 (`docs/PROJECT_STATUS.md`, `docs/HANDOFF.md`)
C. 변경 범위와 영향 분석
D. 복구 가능한 백업 확보
E. 기능 구현
F. 단위 테스트
G. 데이터 저장 및 재조회 테스트
H. 모바일·PC 브라우저 테스트
I. 기존 기능 회귀 테스트
J. 오류 수정 및 재검증
K. 문서 업데이트
L. 개발 브랜치 커밋 및 푸시

- 계획서나 예제 코드만 제시하고 중단하지 않고, 허용된 실제 파일 수정과 테스트까지 수행한다.
- 프로덕션 배포(`main`)는 마지막 검수 단계에서만 진행하며, 이전 단계는 개발 브랜치(`develop`) 및 격리된 테스트 환경을 사용한다.

## 5. 프로젝트 문서 유지 (`docs/`)

유지 대상:
`PROJECT_STATUS.md`, `ARCHITECTURE.md`, `FEATURE_INVENTORY.md`, `DATA_DICTIONARY.md`, `DATA_SOURCE_MAP.md`, `API_CONTRACT.md`, `DESIGN_SYSTEM.md`, `AUTOMATION_RULES.md`, `MIGRATION.md`, `TEST_MATRIX.md`, `CHANGELOG.md`, `KNOWN_ISSUES.md`, `ROLLBACK.md`, `HANDOFF.md`

- 각 단계 종료 시 `docs/PROJECT_STATUS.md`와 `docs/HANDOFF.md`에 완료 사항, 남은 작업, 다음 개발 단계, 관련 파일, 테스트 결과를 기록한다.
- 개인정보가 포함되는 문서와 백업은 공개 저장소에 저장하지 않는다.

## 6. 완료 보고 형식 (한국어 필수)

각 작업 종료 시 아래 항목을 빠짐없이 한국어로 보고한다.

- 개발 단계 및 버전
- 실제 수정한 파일
- 구현한 기능
- 기존 기능 보존 여부
- Google Sheets 연결 상태
- Apps Script 수정 상태
- 실행한 테스트와 실제 결과
- 모바일 검증 결과
- 발견된 오류 및 해결 내용
- 미완료 사항
- Git 커밋 SHA
- 배포 여부
- 다음 단계

검증하지 않은 기능은 완료로 표기하지 않으며, 실행할 수 없는 항목은 `BLOCKED` 또는 `NOT TESTED`로 구분한다.
