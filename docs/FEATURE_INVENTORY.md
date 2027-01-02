# Life Board OS — Feature Inventory (STEP 01)

- **기준 일시:** 2027-01-02
- **기준 저장소:** `meaningzs/lb-2027-fee04c3530c1` (`main` @ `9bb3b22`)
- **라이브 URL:** https://meaningzs.github.io/lb-2027-fee04c3530c1/ (및 `widget.html`)
- **검증 환경:** 실제 운영 데이터·UI 무변경 원칙 준수, 비로그인/미연결(브라우저 `localStorage`에 `apiUrl`·`token` 미설정) 상태에서 데스크톱 및 모바일(`390×844`) 전수 점검 + 소스코드(`index.html`, `widget.html`, `sw.js`) 정적 분석 병행.

---

## 1. 상태 분류 기준

| 분류 | 정의 |
|---|---|
| **정상 작동** | 백엔드 연결 없이도 클라이언트 단독으로 의도한 동작이 완전히 수행됨 |
| **부분 작동** | UI·로컬 로직은 동작하나 일부 결함(메뉴 누락, 라벨 잘림, 해시 미지원 등)이 있거나 백엔드 연동 시에만 핵심 기능이 완성됨 |
| **화면만 존재** | 화면/정적 안내만 렌더링되며 실제 백엔드·외부 데이터 연동이 없는 로컬 전용 또는 정적 위젯 |
| **오류 발생** | 콘솔 에러, 시각 깨짐, 기능 오동작 등 재현 가능한 결함이 확인됨 |
| **데이터 연결 필요** | `localStorage`의 Apps Script URL + `LIFE_BOARD_TOKEN` 설정 후 API 호출이 필요한 기능 |
| **검증 불가** | 컨테이너 바인딩된 Apps Script 최신 배포본(v3.4/v3.5) 소스 및 운영 토큰 미접근으로 실제 쓰기/응답 검증 불가 |

---

## 2. 전역 헤더 · 내비게이션 · 공통 기능

| ID | 영역 | 기능 / 버튼 | 구현 위치 | 상태 분류 | 상세 관찰 및 비고 |
|---|---|---|---|---|---|
| G-01 | 헤더 | 브랜드 & 3축 비율 바 (`Me 45 · Mandalart 40 · Manage 15`) | `index.html:346-352` | 정상 작동 | 정적 비율 표시 + 온라인 상태 점(`#status-dot`) |
| G-02 | 헤더 | 동기화 버튼 (`↻`, `syncAllSheets`) | `index.html:354,678` | 데이터 연결 필요 | 미연결 시 설정 모달 오픈. 15개 시트 + 습관 + 플래너 + 연도 병렬 호출 |
| G-03 | 헤더 | 설정 드롭다운 (`⚙️`, `#gear-menu`) | `index.html:356-371` | 정상 작동 | 외부 클릭 시 자동 닫힘 |
| G-04 | 설정 메뉴 | 앱 설치 버튼 (`📲 앱 설치`, `beforeinstallprompt`) | `index.html:358,656` | 검증 불가 | PWA 설치 프롬프트 지원 환경에서만 표시 |
| G-05 | 설정 메뉴 | 폰트 전환 (`#font-sel`, 6종) | `index.html:359-366,516` | 부분 작동 | `localStorage` 저장 및 CSS 변수 반영은 정상이나, 외부 Google Fonts 로드가 네트워크 차단 환경에서 `ERR_TUNNEL_CONNECTION_FAILED` 발생 |
| G-06 | 설정 메뉴 | 외부 시트 바로가기 (`📊 습관 시트 열기`, `📋 Life Board 시트`) | `index.html:367-368` | 정상 작동 | 새 탭 링크 (`1rlqntrs...`, `1rNUZdeV...`) |
| G-07 | 설정 메뉴 | `📥 채점표 가져오기` (`importScorecard`) | `index.html:369,695` | 데이터 연결 필요 | `mode: "import_goals"` 호출. 미연결 시 설정 모달 오픈 |
| G-08 | 설정 메뉴 | `연결 설정` (`#conn-pill`, `openSettingsModal`) | `index.html:370,1989` | 정상 작동 | 모달 열기/닫기, URL·토큰 입력, `초기화`, `저장 및 동기화` 제공 |
| G-09 | 헤더 | 다크/라이트 모드 토글 (`◐`, `toggleTheme`) | `index.html:372,2019` | 정상 작동 | `localStorage("lifeboard_theme")`, 미설정 시 19~06시 자동 다크 |
| G-10 | 데스크톱 내비 | 메인 탭 (`Today`, `Me`, `Mandalart`) + 보조 탭 (`Insights`, `Yearbook`, `회고`, `비전보드`, `Office`, `Planner`) | `index.html:377-389` | 부분 작동 | **결함 1:** `Manage` 탭이 데스크톱 헤더에 누락(모바일 `더보기`에서만 접근 가능). **결함 2:** 보조 탭 전환 시 `#tab-indicator` 주황 밑줄이 마지막 메인 탭에 잔류 |
| G-11 | 모바일 내비 | 하단 도크 (`Today`, `Me`, `Mandalart`, `Insights`, `더보기`) + `더보기` 10개 그리드 | `index.html:407-419` | 정상 작동 | `390×844` 뷰포트에서 가로 넘침 없이 정상 표시 |
| G-12 | 모바일 제스처 | 좌우 스와이프 탭 전환 | `index.html:2161-2165` | 부분 작동 | `order` 배열에 `office`, `manage` 누락 |
| G-13 | 오프라인 배너 | `#offline-bar` | `index.html:160,342,659` | 오류 발생 | CSS 160행 `.offline-bar{display:none!important}`로 인해 오프라인 상태에서도 영구 숨김 처리됨 |
| G-14 | 위젯 | `widget.html` (하루 한 줄 감사일기) | `widget.html:1-222` | 데이터 연결 필요 | 미연결 시 안내 배너 및 저장 버튼 비활성화. **결함:** `🌈 비전보드 보기`(`./#vision`) 링크가 `index.html`에서 해시 라우팅을 처리하지 않아 Today로 이동 |

---

## 3. 메뉴별 상세 기능 목록 (10개 화면)

### 3.1 Today (`#tab-today`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| T-01 | Hero Focus (연간 경과율 + 핵심 3목표 + 3축 링) | 자동 렌더링 (`enhanceVisuals`) | 부분 작동 | 연 경과율(%) 계산 정상, 목표·습관 수치는 데이터 연결 필요 |
| T-02 | 연결 안내 배너 | `연결 설정 열기` | 정상 작동 | 미연결 시 표시, 모달 정상 오픈 |
| T-03 | 2D 각성-쾌감 감정 사분면 | 35개 감정 단어 버튼, 좌표 클릭, `점 지우기` | 정상 작동 | `localStorage` 저장 및 동적 테마 색상(`applyMoodTheme`) 반영 |
| T-04 | 빠른 감정 칩 & 만족도 | 6개 기분 칩, `★1`~`★5`, `+ 기분만 체크인` | 부분 작동 | 선택·저장은 정상, `+ 기분만 체크인`은 `mode:"capture"` 연결 필요 |
| T-05 | 활동·생각 입력 캡처 박스 | 테마 9칩, 텍스트 입력, 날짜(-3~+3일)·시간, 소요시간 7칩+직접입력, 세부칸 드롭다운, 5개 샘플 칩, `✨ 함께 저장` | 부분 작동 | 입력 UI·프리셋·날짜 계산은 정상, 저장(`mode:"capture"`)은 연결 필요 |
| T-06 | 빠른 기록 기본 감정 설정 | 감정 드롭다운, `★1`~`★5` | 정상 작동 | `localStorage("lifeboard_v27_quick_default")` 저장 |
| T-07 | 오늘 건강 습관 체크 카드 | `📊 습관 시트 열기`, `✅ 달성`, `건너뜀`, 7일 스트릭 체인·스파크라인 | 데이터 연결 필요 | `habit_list`, `habit_history`, `habit_checkin` (백엔드 v3.4 필요). `last7Counts()`에 UTC 날짜 오차 위험 존재 |
| T-08 | 재시도 대기열 카드 | `재시도`, `삭제` | 부분 작동 | `capture` 실패 시 `localStorage` 큐 보관 및 `online` 이벤트 자동 재전송(단, 다른 쓰기 API는 큐 미지원) |
| T-09 | 1터치 빠른 기록 (6종) | 물 마시기, 30분 산책, 논문/독서, 하루 감사, 향수·취향, 책상 정리 | 데이터 연결 필요 | `sendCaptureWithDuration` 호출 |
| T-10 | 매일 두 줄 감사일기 | 2개 입력창, `✍️ 위젯으로 바로 쓰기`, `저장` | 데이터 연결 필요 | `mode:"save_daily_log"` (VisionPhotos `DAILY_LOG` 행) |
| T-11 | 최근 활동 & 감정 로그 아코디언 | `펼치기/접기`, `전체 보기 →` | 부분 작동 | 토글·탭 이동 정상, 목록은 데이터 연결 필요 |
| T-12 | 연간 기록 잔디 | 365일 히트맵 (`grassHtml`) | 부분 작동 | 렌더링 정상, **오류 위험:** `toISOString().slice(0,10)` UTC 변환으로 KST 00~09시 날짜 1일 밀림 가능 |

### 3.2 Me (`#tab-me`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| M-01 | North Star 핵심 문장 | 텍스트 입력 + 상위 5테마 칩 | 화면만 존재 | `localStorage("lifeboard_north_star")` 전용(시트 미동기화) |
| M-02 | Me 요약 KPI 4종 | 행동, 감정·생각, 관심·취향·소비, 세부칸 연결 | 데이터 연결 필요 | `cache.Activities/Emotions/Interests` 기반 |
| M-03 | Me-tracking STEP 1~N 분석 카드 | 감정/시간대 막대, STEP 2 클릭 펼침, STEP 3 계획 저장, STEP 4 10초 완료/패스, STEP N 보상 저장 | 데이터 연결 필요 | `Emotions.length === 0`이면 카드 자체 미표시. 로컬 우선 저장 후 `mode:"save_me_tracking"` 동기화 |
| M-04 | 활동↔감정 통합 & 4개 테이블 서브탭 | `새로고침`, `활동+감정 통합`, `Activities`, `Emotions`, `Interests`, `Evidence`, 세부칸 연결 드롭다운 | 데이터 연결 필요 | `mode:"link_goal"` 및 시트 캐시 필요 |

### 3.3 Mandalart (`#tab-mandalart`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| MA-01 | 9×9 포커스 줌 히트맵 (`heat9Html`) | 81칸 버튼 클릭 시 블록 줌 토글 | 부분 작동 | 줌 UI 정상, 진행률 데이터는 연결 필요 |
| MA-02 | 연도별 만다라트 전환 | 연도 드롭다운(`2024~2032`), `이 연도로 전환` | 데이터 연결 필요 | `mandalart_years`, `switch_mandalart_year` (백엔드 v2.8+) |
| MA-03 | 9×9 히트맵(근거·확정) / 테마 요약 / 64칸 비교표 | 3개 서브탭, 테마 필터, 검색, 칸 클릭 모달(`openGoalModal`, `openThemeLogsModal`) | 데이터 연결 필요 | 목표 0건 시 안내 문구 표시. 모달 내 수동 진행률 확정(`set_goal_progress`), 빠른 기록, 목표 수정(`sync_goals`) 포함 |

### 3.4 Insights (`#tab-insights`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| I-01 | 최근 7일 시간 리포트 | 자동 집계 (`weeklyTimeReport`) | 데이터 연결 필요 | `Activities` 완료 건 기준 |
| I-02 | Insights 생성 및 KPI | `+ Weekly`, `+ Monthly`, `+ Quarterly`, `+ Yearly` | 데이터 연결 필요 | `mode:"insights"` |
| I-03 | 활동 시간대 / 시트 Insights 목록 | 막대 그래프, 최근 5건 리스트 | 데이터 연결 필요 | `cache.Activities`, `cache.Insights` |
| I-04 | 3축 밸런스 레이더 (`radarHtml`) | SVG 삼각형 차트 | 오류 발생 | 우하단 텍스트 `Mandalart 0`이 `x="140"`(viewBox 160)으로 인해 `Man`으로 잘림 |
| I-05 | 연간 기록 잔디 | 365일 히트맵 | 부분 작동 | UTC 날짜 오차 위험(T-12와 동일) |

### 3.5 Yearbook (`#tab-yearbook`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| Y-01 | 연도별 결산 생성 & PDF 보관 | 연도 드롭다운, `✨ YYYY년 결산 생성`, `🖨️ PDF 보관` | 데이터 연결 필요 | `mode:"yearbook"` (백엔드 v3.0+). 인쇄(`window.print`)는 로컬 작동 |
| Y-02 | 월별 포스터 12장 | `1월~12월` 카드 (`enhanceVisuals`) | 부분 작동 | **결함:** `yearbookYear` 연도 필터 없이 `cache.Emotions` 전체 월을 합산 표시 |

### 3.6 회고 (`#tab-reflection`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| R-01 | 감정·에너지 스펙트럼 | 최근 60건 컬러 바 | 데이터 연결 필요 | `cache.Emotions` 기반 |
| R-02 | 월말 회고 12개월 카드 | 연도 선택, 키워드 3·대표 사건·감정·분류, `저장` | 데이터 연결 필요 | `mode:"save_reflection"` (`MONTHLY`) |
| R-03 | 영역별 키워드 8카드 | 영역명·키워드 3·메모, `저장` | 데이터 연결 필요 | `mode:"save_reflection"` (`AREA`) |
| R-04 | TOP 3 사건 & 이야기로 잇기 | TOP 1~3 `저장`, 이야기/한 문장 `저장` | 데이터 연결 필요 | `mode:"save_reflection"` (`TOP3`, `STORY`) |

### 3.7 비전보드 (`#tab-vision`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| V-01 | 비전보드 버전 조회/누적 저장 | 연도/버전 선택, 8개 입력 필드, `새 버전으로 저장` | 데이터 연결 필요 | `mode:"save_vision"` (`VisionBoard` 시트) |
| V-02 | 사진 10장 갤러리 & 풀스크린 | `풀스크린 갤러리`, 10슬롯 파일 선택(캔버스 리사이즈 1200px JPEG), URL, `저장` | 데이터 연결 필요 | `mode:"save_photo"`, `mode:"get_photo_data"` (비공개 Drive 저장) |
| V-03 | 매일 한 줄 기록 | 날짜, 한 줄, 습관, 실행 체크, `저장` | 데이터 연결 필요 | `mode:"save_daily_log"` (`VisionPhotos` 시트) |

### 3.8 Office (`#tab-office`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| O-01 | Home · Needs you & Ask Brain dump | KPI 3종, 퍼널 바, `Ask · Brain dump` + `기록` | 부분 작동 | Brain dump는 `sendCapture(v,"Office")` 연결 필요 |
| O-02 | Life · Focus Timer & Take a breath | 25분 타이머 (`Start / Pause`, `Reset`), 호흡 애니메이션 | 정상 작동 | 클라이언트 단독 동작 |
| O-03 | Projects · 테마 타임라인 & Do these next | 테마별 진행률 바, 정적 조언 카드 | 데이터 연결 필요 | `cache.Goals` 기반 |
| O-04 | Dashboard · Showing up | 누적 통계 + 칸반 `Ready/Posted` 연동 | 부분 작동 | 칸반은 로컬 정상, 기록 수치는 연결 필요 |
| O-05 | Content 칸반 (5단계) | `새 아이디어`, `+ New post`, `←`, `→ / Approve →` | 화면만 존재 | `localStorage("lifeboard_office_kanban")` 전용(시트 미동기화, 삭제 버튼 없음) |

### 3.9 Planner (`#tab-planner`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| P-01 | 7일 코디 플래너 표 & 요약 블록 | `📊 플래너 시트 열기`, `🔄 새로고침` | 데이터 연결 필요 | `mode:"planner_read"` (백엔드 v3.5 필요). 의상 플래너 시트 `1qtZoKXl...` 읽기 전용 |

### 3.10 Manage (`#tab-manage`)
| ID | 섹션 / 기능 | 버튼·컨트롤 | 상태 분류 | 비고 |
|---|---|---|---|---|
| MG-01 | 운영 시트 뷰어 (`Projects`, `Routing`, `Inbox`, `Sync Log`) | `새로고침`, 4개 서브탭 테이블 | 부분 작동 | 데스크톱 상단 내비에서 진입 불가(모바일 `더보기` 전용). 데이터는 연결 필요 |

---

## 4. 기능 수 요약

| 구분 | 개수 |
|---|---|
| 총 식별 기능 수 (전역 14 + 10개 화면 36) | **50개** |
| 정상 작동 (클라이언트 단독) | **9개** |
| 부분 작동 (일부 결함 또는 로컬+연동 혼합) | **14개** |
| 화면만 존재 (로컬 전용, 서버 미연동) | **2개** (North Star, Office 칸반) |
| 오류 발생 (명확한 UI/CSS 결함) | **2개** (`#offline-bar` 영구 숨김, Insights 3축 레이더 `Mandalart` 잘림) |
| 데이터 연결 필요 (Apps Script URL/토큰 필수) | **22개** |
| 검증 불가 (환경/백엔드 소스 제한) | **1개** (PWA 설치 프롬프트; 추가로 20개 API 중 v2.1 이후 추가된 14개 모드의 서버 구현은 컨테이너 바인딩 제한으로 미검증) |
