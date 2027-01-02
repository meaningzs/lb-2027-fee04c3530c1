/**
 * Isolated Google Apps Script V8 Runtime Sandbox for Testing `apps-script/*.gs`
 *
 * Executes the REAL `.gs` files from `apps-script/` against synthetic, isolated
 * in-memory Spreadsheets, Google Docs, Script Properties, and LockService.
 * NEVER touches production Google Sheets, Drive, or real tokens.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const GS_DIR = path.join(REPO_ROOT, "apps-script");

const GS_FILES = [
  "DataSourceRegistry.gs",
  "IntegrityEngine.gs",
  "MasterPlanParser.gs",
  "DedupReconciler.gs",
  "UnifiedApi.gs",
  "LegacyCompat.gs",
  "Code.gs",
];

class MockCell {
  constructor(value = "", formula = "", numberFormat = "General") {
    this.value = value;
    this.formula = formula;
    this.numberFormat = numberFormat;
  }
}

export class MockSheet {
  constructor(name, sheetId = 0, rows = [], formulas = {}, formats = {}) {
    this.name = name;
    this.sheetId = sheetId;
    this.hidden = false;
    this.grid = new Map(); // "r,c" -> MockCell
    this.maxRow = 0;
    this.maxCol = 0;

    rows.forEach((row, rIdx) => {
      const r = rIdx + 1;
      row.forEach((val, cIdx) => {
        const c = cIdx + 1;
        const key = `${r},${c}`;
        const f = formulas[key] || (typeof val === "string" && val.startsWith("=") ? val : "");
        const fmt = formats[key] || "General";
        this._setCell(r, c, new MockCell(val, f, fmt));
      });
    });

    // Also install standalone formula/format entries
    for (const [key, f] of Object.entries(formulas)) {
      const [r, c] = key.split(",").map(Number);
      const cell = this._getCell(r, c);
      cell.formula = f;
      if (cell.value === "") cell.value = "[FORMULA_EVAL]";
      this._setCell(r, c, cell);
    }
    for (const [key, fmt] of Object.entries(formats)) {
      const [r, c] = key.split(",").map(Number);
      const cell = this._getCell(r, c);
      cell.numberFormat = fmt;
      this._setCell(r, c, cell);
    }
  }

  _getCell(r, c) {
    const k = `${r},${c}`;
    if (!this.grid.has(k)) return new MockCell("", "", "General");
    return this.grid.get(k);
  }

  _setCell(r, c, cell) {
    this.grid.set(`${r},${c}`, cell);
    if (r > this.maxRow) this.maxRow = r;
    if (c > this.maxCol) this.maxCol = c;
  }

  getName() { return this.name; }
  getSheetId() { return this.sheetId; }
  hideSheet() { this.hidden = true; }
  getLastRow() {
    let last = 0;
    for (const [k, cell] of this.grid.entries()) {
      if (cell.value !== "" || cell.formula !== "") {
        const r = Number(k.split(",")[0]);
        if (r > last) last = r;
      }
    }
    return last;
  }
  getLastColumn() {
    let last = 0;
    for (const [k, cell] of this.grid.entries()) {
      if (cell.value !== "" || cell.formula !== "") {
        const c = Number(k.split(",")[1]);
        if (c > last) last = c;
      }
    }
    return last;
  }

  getRange(row, col, numRows = 1, numCols = 1) {
    const self = this;
    return {
      getValue() {
        return self._getCell(row, col).value;
      },
      setValue(val) {
        const cell = self._getCell(row, col);
        cell.value = val;
        if (typeof val === "string" && val.startsWith("=")) {
          cell.formula = val;
        }
        self._setCell(row, col, cell);
      },
      getFormula() {
        return self._getCell(row, col).formula || "";
      },
      getFormulas() {
        const out = [];
        for (let r = 0; r < numRows; r++) {
          const line = [];
          for (let c = 0; c < numCols; c++) {
            line.push(self._getCell(row + r, col + c).formula || "");
          }
          out.push(line);
        }
        return out;
      },
      getNumberFormat() {
        return self._getCell(row, col).numberFormat || "General";
      },
      setNumberFormat(fmt) {
        for (let r = 0; r < numRows; r++) {
          for (let c = 0; c < numCols; c++) {
            const cell = self._getCell(row + r, col + c);
            cell.numberFormat = fmt;
            self._setCell(row + r, col + c, cell);
          }
        }
      },
      getValues() {
        const out = [];
        for (let r = 0; r < numRows; r++) {
          const line = [];
          for (let c = 0; c < numCols; c++) {
            line.push(self._getCell(row + r, col + c).value);
          }
          out.push(line);
        }
        return out;
      },
      setValues(matrix) {
        for (let r = 0; r < matrix.length; r++) {
          for (let c = 0; c < matrix[r].length; c++) {
            const cell = self._getCell(row + r, col + c);
            cell.value = matrix[r][c];
            if (typeof matrix[r][c] === "string" && matrix[r][c].startsWith("=")) {
              cell.formula = matrix[r][c];
            }
            self._setCell(row + r, col + c, cell);
          }
        }
      },
    };
  }

  snapshotFormulas() {
    const out = {};
    for (const [k, cell] of this.grid.entries()) {
      if (cell.formula) out[k] = cell.formula;
    }
    return out;
  }
}

export class MockSpreadsheet {
  constructor(id, title) {
    this.id = id;
    this.title = title;
    this.sheets = [];
  }
  getId() { return this.id; }
  addSheet(sheet) {
    this.sheets.push(sheet);
    return sheet;
  }
  insertSheet(name) {
    const s = new MockSheet(name, 90000 + this.sheets.length);
    this.sheets.push(s);
    return s;
  }
  getSheetByName(name) {
    return this.sheets.find((s) => s.name === name) || null;
  }
  getSheets() {
    return [...this.sheets];
  }
}

/**
 * Seeds isolated synthetic spreadsheets mirroring ALL production schemas & formula columns.
 */
export function createIsolatedMockEcosystem(options = {}) {
  const token = options.token || "TEST_MOCK_TOKEN";
  const spreadsheets = new Map();
  const docs = new Map();

  // 1. Main Life Board Spreadsheet
  const mainSs = new MockSpreadsheet("MOCK_MAIN_SS", "Mock Life Board 2027");
  mainSs.addSheet(new MockSheet("Goals", 1532777276, [
    ["GoalID", "Theme", "Quarter", "InitialGoal_2027", "Action25", "ActualCount", "TargetCount", "Progress", "ActualLifeNote", "UnexpectedDiscovery", "AvgSatisfaction", "Reward", "UpdatedAt", "SatisfactionCount", "LastEmotion", "ProgressMode"],
    ["G-01", "건강", "Q1", "주 3회 30분 걷기", "10분 걷기", 4, 10, 40, "꾸준히 실천 중", "", 4.5, "운동화", "2027-01-02", 4, "평온", "AUTO"],
    ["G-02", "자기계발", "Q1", "데이터 분석 자격증 준비", "매일 20분 학습", 2, 8, 25, "계획 수립", "", 4.2, "카페", "2027-01-02", 2, "기대", "AUTO"],
  ]));
  mainSs.addSheet(new MockSheet("Activities", 1036899172, [
    ["ActID", "ContentHash", "Date", "Time", "TimeSlot", "Action", "DurationMin", "Environment", "EnergyScore", "Status", "GoalID", "Source", "InboxID", "Category", "EmoID", "MoodBefore", "MoodAfter", "Satisfaction", "Theme"],
    ["ACT-1", "", "2027-01-02", "09:15", "아침(06~12)", "아침 산책 30분", 30, "공원", 4, "completed", "G-01", "PWA", "INB-1", "건강", "EMO-1", "평온", "😊 뿌듯·행복", 5, "건강"],
  ], {}, { "2,3": "yyyy-mm-dd", "2,7": "#,##0" }));
  mainSs.addSheet(new MockSheet("Emotions", 920709153, [
    ["EmoID", "ContentHash", "Date", "Time", "MoodBefore", "MoodAfter", "Satisfaction", "Fatigue", "Thought", "ActID", "GoalID", "ActivityAction", "Category", "Theme"],
    ["EMO-1", "", "2027-01-02", "09:15", "평온", "😊 뿌듯·행복", 5, 2, "상쾌하게 시작", "ACT-1", "G-01", "아침 산책 30분", "건강", "건강"],
    ["EMO-0", "", "2026-06-10", "20:00", "평온", "😌 잔잔·평온", 4, 3, "작년 여름 기록", "", "", "산책", "건강", "건강"],
  ]));
  mainSs.addSheet(new MockSheet("Interests", 1524980514, [
    ["IntID", "ContentHash", "Date", "Type", "TopicOrItem", "PlaceOrPerson", "Cost", "Satisfaction", "Memo", "GoalID"],
    ["INT-1", "", "2027-01-02", "체험", "우디 향수 시향", "성수", 0, 5, "테스트", ""],
  ]));
  mainSs.addSheet(new MockSheet("Projects", 877760580, [
    ["ProjID", "ContentHash", "Area", "Title", "Owner", "Status", "DueDate", "GoalID", "OutputURL", "UpdatedAt"],
    ["PRJ-1", "", "OS", "Life Board OS", "ME", "Active", "2027-03-31", "G-02", "", "2027-01-02"],
  ]));
  mainSs.addSheet(new MockSheet("Evidence", 1497432090, [
    ["EvID", "ContentHash", "Date", "GoalID", "EvidenceType", "FileOrURL", "Note", "InboxID"],
    ["EV-1", "", "2027-01-02", "G-01", "Log", "", "산책 완료", "INB-1"],
  ]));
  mainSs.addSheet(new MockSheet("Insights", 1585138780, [
    ["InsightID", "PeriodType", "PeriodLabel", "TotalLogs", "TopActivity", "BestMoodActivity", "PeakTimeSlot", "StalledGoals", "Summary", "GeneratedAt"],
    ["INS-1", "Weekly", "2027-W01", 1, "산책", "산책", "아침", "", "균형 진행 중", "2027-01-02"],
  ]));
  mainSs.addSheet(new MockSheet("Yearbook", 1338968106, [
    ["Section", "Key", "Value", "ComparisonNote", "UpdatedAt", "Year"],
    ["Highlight", "Top Theme", "건강", "전년 대비 증가", "2027-01-02", "2027"],
  ]));
  mainSs.addSheet(new MockSheet("Inbox", 576532687, [
    ["InboxID", "ContentHash", "CreatedAt", "RawText", "Source", "Status", "Routes", "ErrorMsg"],
    ["INB-1", "", "2027-01-02T00:15:00Z", "아침 산책 30분", "PWA", "DONE", "Activities,Emotions", ""],
  ]));
  mainSs.addSheet(new MockSheet("Routing", 337912190, [
    ["RuleID", "Category", "Keywords", "InternalSheet", "ExternalSheetId", "ExternalTab", "SyncCalendar", "PrivacyLevel", "RequireApproval", "Active"],
    ["R-1", "건강", "산책,러닝", "Activities", "", "", "FALSE", "PRIVATE", "FALSE", "TRUE"],
  ]));
  mainSs.addSheet(new MockSheet("Sync Log", 544162973, [
    ["LogID", "Timestamp", "InboxID", "Target", "Status", "Detail"],
    ["L-1", "2027-01-02 09:15", "INB-1", "Activities", "OK", "capture"],
  ]));
  mainSs.addSheet(new MockSheet("Reflection", 1044500926, [
    ["RefID", "Year", "EntryType", "Key", "Kw1", "Kw2", "Kw3", "EventTitle", "Emotion", "Category", "Note", "StorySentence", "UpdatedAt"],
    ["REF-1", "2027", "MONTHLY", "1", "시작", "건강", "집중", "새해 계획", "기대", "성장", "", "", "2027-01-02"],
  ]));
  mainSs.addSheet(new MockSheet("VisionBoard", 617399306, [
    ["VisionID", "Year", "Version", "KeepMe", "NewMe", "TasteKeywordsJSON", "ReverseRoutinesJSON", "NextHabitJSON", "ChangeSummary", "ChangeReason", "NextFocus", "IsLatest", "CreatedAt"],
    ["VIS-1", "2027", 1, "꾸준한 기록", "더 건강한 나", '["미니멀","우디"]', '["야식 대신 산책"]', '{"title":"아침 물 한 잔"}', "", "", "체력 회복", "TRUE", "2027-01-02"],
  ]));
  mainSs.addSheet(new MockSheet("VisionPhotos", 1504652080, [
    ["ItemID", "Year", "ItemType", "SlotOrDate", "TitleOrDesc", "URLOrHabitDone", "Reason", "RepeatElement", "DriveFileID", "MoodOrTag", "UpdatedAt"],
    ["VP-1", "2027", "DAILY_LOG", "2027-01-02", "오늘도 건강하게 시작", "TRUE", "물 마시기", "", "", "", "2027-01-02"],
  ]));
  mainSs.addSheet(new MockSheet("MeTracking", 543932410, [
    ["Week", "PlanJSON", "ChecksJSON", "Reward", "UpdatedAt"],
  ]));
  mainSs.addSheet(new MockSheet("HabitSettings", 2027061, [
    [
      "SettingID", "HabitID", "HabitName", "StartDate", "EndDate",
      "FreqType", "Weekdays", "TargetN", "TargetQty", "TargetUnit",
      "TargetMinutes", "Condition", "AutoRule", "RestWeekdays",
      "RestDates", "Color", "Icon", "HeatmapStyle", "UpdatedAt",
    ],
  ]));
  mainSs.addSheet(new MockSheet("채점표_2027", 1403636071, [
    ["가이드"],
    ["테마", "세부 목표", "진행률", "증거 종류", "판결", "증거 메모·링크", "점수", "기분 기록", "완료 보상 / 소확행"],
    ["건강", "주 3회 걷기", "50% 절반", "로그", "✅ 진행", "메모", 0.5, "평온", "운동화"],
  ], { "3,5": '=IF(C3="","미채점","✅ 진행")', "3,7": '=VALUE(LEFT(C3,2))/100' }));
  spreadsheets.set("MOCK_MAIN_SS", mainSs);

  // 2. Health Tracker Spreadsheet (with live formula cells!)
  const healthSs = new MockSpreadsheet("MOCK_HEALTH_SS", "Mock Health Tracker");
  healthSs.addSheet(new MockSheet("습관 목록", 0, [
    ["습관 ID", "습관명", "유형", "주기", "목표 횟수", "정체성", "연결 루틴(앵커)", "진행 상태", "누적 달성", "연속 달성", "회복 탄력성"],
    ["H-01", "물 마시기", "건강", "매일", 30, "건강한 나", "기상 직후", "진행 중", 12, 4, 0.85],
  ], {
    "2,9": "=LET(ckd,VSTACK('체크인 기록'!$B$2:$B,'운동 자동 체크'!$A$2:$A),COUNTA(ckd))",
    "2,10": "=LET(ckd,VSTACK('체크인 기록'!$B$2:$B,'운동 자동 체크'!$A$2:$A),4)",
    "2,11": "=LET(ckd,VSTACK('체크인 기록'!$B$2:$B,'운동 자동 체크'!$A$2:$A),0.85)",
  }));
  healthSs.addSheet(new MockSheet("체크인 기록", 1, [
    ["기록 ID", "날짜", "습관명", "달성 여부", "메모", "주차/월 구분"],
    ["CHK-01", "2027-01-02", "물 마시기", "달성", "기상 직후 완료", "2027-W01"],
  ], { "2,6": '=ARRAYFORMULA(IF(LEN(B2:B), TEXT(B2:B, "yyyy-mm"), ""))' }, { "2,2": "yyyy-mm-dd" }));
  healthSs.addSheet(new MockSheet("운동 자동 체크", 3, [
    ["날짜", "습관명", "달성 여부", "근거", "", "무릎 재활 종목 (추가·삭제 가능)"],
    ["2027-01-01", "무산소 운동", "달성", "레그 프레스", "", "스텝업"],
  ], { "2,1": "=ARRAYFORMULA(LET(dt,'운동 기록'!A2:A,dt))" }));
  healthSs.addSheet(new MockSheet("운동 기록", 860093582, [
    ["날짜", "요일", "운동 구분", "종목명", "세트 번호", "웜업 여부", "중량(kg)", "횟수", "시간(분)", "거리(km)", "RPE", "총 볼륨(kg)", "추정 1RM(kg)"],
    ["2026-12-30", "수", "무산소", "레그 프레스", 1, "N", 60, 12, "", "", 7, 720, 84],
    ["2026-12-30", "수", "무산소", "레그 프레스", 2, "N", 70, 10, "", "", 8, 700, 93.3],
  ], {
    "2,2": '=ARRAYFORMULA(IF(A2:A="","",CHOOSE(WEEKDAY(A2:A),"일","월","화","수","목","금","토")))',
    "2,12": '=ARRAYFORMULA(IF(A2:A="","",G2:G*H2:H))',
    "2,13": '=ARRAYFORMULA(IF(A2:A="","",G2:G*(1+H2:H/30)))',
  }, { "2,1": "yyyy-mm-dd", "2,7": "0.0" }));
  healthSs.addSheet(new MockSheet("분할 루틴", 1351857378, [
    ["요일", "운동 구분", "종목명", "부위", "목표 세트×횟수", "단위", "장비 유형", "무릎 재활 및 진행 규칙"],
    ["월", "무산소", "레그 프레스", "하체", "3×12", "kg", "머신", "통증 3 이하 유지"],
  ]));
  healthSs.addSheet(new MockSheet("체중 및 컨디션", 1452934604, [
    ["날짜", "체중(kg)", "주간 무산소 횟수", "주간 유산소 횟수", "주간 운동 시간(분)", "무릎 상태", "메모"],
    ["2027-01-01", 60.5, 2, 1, 90, "양호", "통증 없음"],
  ], {
    "2,3": '=MAP(A2:A,LAMBDA(wkend,IF(wkend="","",IFERROR(ROWS(UNIQUE(FILTER(A2:A,A2:A<=wkend))),0))))',
    "2,4": '=MAP(A2:A,LAMBDA(wkend,IF(wkend="","",IFERROR(ROWS(UNIQUE(FILTER(A2:A,A2:A<=wkend))),0))))',
    "2,5": '=MAP(A2:A,LAMBDA(wkend,IF(wkend="","",SUMIFS(I2:I,A2:A,"<="&wkend))))',
  }, { "2,1": "yyyy-mm-dd", "2,2": "0.0" }));
  healthSs.addSheet(new MockSheet("환경 설정", 2, [
    ["설정 ID", "연결 습관명", "준비 단계", "유지 여부"],
    ["ENV-01", "물 마시기", "침대 옆 물컵 배치", "Y"],
  ]));
  spreadsheets.set("MOCK_HEALTH_SS", healthSs);

  // 3. Finance Planner Spreadsheet (with live ARRAYFORMULA cells!)
  const financeSs = new MockSpreadsheet("MOCK_FINANCE_SS", "Mock Finance Planner");
  financeSs.addSheet(new MockSheet("급여 및 설정", 0, [
    ["급여월", "급여일", "조정 및 배정 규칙", "실수령액", "배정 합계", "미배정 잔액", "상태"],
    ["2027-01", "25일", "선저축 후지출", 3000000, 2500000, 500000, "진행 중"],
  ], {
    "2,5": "=ARRAYFORMULA(IF(A2:A=\"\",\"\",SUM('고정비 및 대출'!E2:E)))",
    "2,6": '=ARRAYFORMULA(IF(A2:A="","",D2:D-E2:E))',
  }, { "2,4": "#,##0" }));
  financeSs.addSheet(new MockSheet("고정비 및 대출", 1268609275, [
    ["항목명", "구분", "납부일", "주기", "월 배정액", "기초 잔액", "최소 상환액", "상환 후 잔액", "자동이체 및 우선순위"],
    ["월세", "고정비", "1일", "매월", 600000, 0, 0, 0, "자동이체 1순위"],
  ], { "2,8": '=ARRAYFORMULA(IF(A2:A="","",IF(B2:B="대출 상환",F2:F-G2:G,0)))' }, { "2,5": "#,##0" }));
  financeSs.addSheet(new MockSheet("예산 항목", 859627528, [
    ["예산 항목", "대분류", "이월 잔액", "이번 달 배정액", "총 가용 예산", "이번 달 지출", "남은 잔액", "집행률"],
    ["식비", "생활비", 50000, 400000, 450000, 120000, 330000, 0.27],
  ], {
    "2,5": '=ARRAYFORMULA(IF(A2:A="","",C2:C+D2:D))',
    "2,6": "=ARRAYFORMULA(IF(A2:A=\"\",\"\",SUMIF('지출 내역'!D2:D,A2:A,'지출 내역'!E2:E)))",
    "2,7": '=ARRAYFORMULA(IF(A2:A="","",E2:E-F2:F))',
    "2,8": '=ARRAYFORMULA(IF(A2:A="","",IFERROR(F2:F/E2:E,0)))',
  }, { "2,4": "#,##0" }));
  financeSs.addSheet(new MockSheet("저축 목표", 1181886500, [
    ["목표명", "목표 금액", "현재 적립액", "기준일", "목표일", "남은 기간(개월)", "이번 달 필요 적립금", "달성률"],
    ["비상금", 5000000, 2000000, "2027-01-01", "2027-12-31", 12, 250000, 0.4],
  ], {
    "2,6": '=ARRAYFORMULA(IF(A2:A="","",12))',
    "2,7": '=ARRAYFORMULA(IF(A2:A="","",(B2:B-C2:C)/F2:F))',
    "2,8": '=ARRAYFORMULA(IF(A2:A="","",IFERROR(C2:C/B2:B,0)))',
  }, { "2,2": "#,##0", "2,4": "yyyy-mm-dd", "2,5": "yyyy-mm-dd" }));
  financeSs.addSheet(new MockSheet("지출 내역", 1722895919, [
    ["날짜", "사용처", "메모", "예산 항목", "금액", "결제 수단", "상태"],
    ["2027-01-02", "테스트 마트", "장보기", "식비", 25000, "체크카드", "확정"],
  ], {}, { "2,1": "yyyy-mm-dd", "2,5": "#,##0" }));
  spreadsheets.set("MOCK_FINANCE_SS", financeSs);

  // 4. Outfit Planner Spreadsheet
  const outfitSs = new MockSpreadsheet("MOCK_OUTFIT_SS", "Mock Outfit Planner");
  outfitSs.addSheet(new MockSheet("옷장 목록", 0, [
    ["카테고리", "브랜드", "세부 품목", "색상", "사이즈", "계절", "체형 보완 핏", "착용 상태", "세탁 관리법", "아껴 입기", "마지막 착용일", "재착용 가능일", "구매처·비고"],
    ["상의", "테스트브랜드", "울 니트", "아이보리", "M", "겨울", "세미오버", "착용 가능", "드라이", "N", "2027-01-01", "2027-01-04", "온라인"],
  ], { "2,12": '=ARRAYFORMULA(IF(C2:C="",,IF(K2:K="","즉시 가능",K2:K+3)))' }, { "2,11": "yyyy-mm-dd" }));
  outfitSs.addSheet(new MockSheet("7일 코디 플래너", 1001, [
    ["날짜", "요일", "자리 구분", "일정 및 활동", "날씨 예보", "기온", "아우터", "상의", "하의", "신발", "가방 및 액세서리", "체형 및 날씨 코디 포인트", "코디 상태", "중복 및 상태 점검"],
    ["2027-01-02", "토", "데이트", "전시 관람", "맑음", "2°C", "울 코트", "울 니트", "슬랙스", "로퍼", "토트백", "보온 레이어드", "확정", "정상"],
  ], { "2,14": '=ARRAYFORMULA(IF(A2:A="",,IF(ISNA(VLOOKUP(G2:G,\'옷장 목록\'!C:C,1,FALSE)),"점검","정상")))' }, { "2,1": "yyyy-mm-dd" }));
  spreadsheets.set("MOCK_OUTFIT_SS", outfitSs);

  // 5. 2026 Mandalart Standalone Spreadsheet (Row 3 header, Row 4 dataStart!)
  const m2026Ss = new MockSpreadsheet("MOCK_M2026_SS", "Mock 2026 Mandalart");
  m2026Ss.addSheet(new MockSheet("채점표", 1876079712, [
    ["① 진행률 → ② 증거 종류 → ③ 메모 순서로 채워요."],
    [],
    ["테마", "세부 목표", "진행률", "증거 종류", "판결", "증거 메모·링크", "점수"],
    ["내면", "블로그", "50% 절반", "제출물·파일", "✅ 달성", "포스팅 완료", 0.5],
  ], {
    "4,5": '=IF(C4="","⏳ 미채점","✅ 달성")',
    "4,7": '=IFERROR(VALUE(LEFT(C4,FIND("%",C4)-1))/100,0)',
  }));
  const hmRows = [[], ["", "2026 만다라트 히트맵"], ["", "달성도"], ["", "", "", "", "", "", "", "", "", "", "", "점수"]];
  for (let r = 0; r < 9; r++) {
    const row = [""];
    for (let c = 0; c < 9; c++) row.push(`목표-${r + 1}-${c + 1}`);
    row.push("");
    for (let c = 0; c < 9; c++) row.push(0.5);
    hmRows.push(row);
  }
  m2026Ss.addSheet(new MockSheet("히트맵", 76077829, hmRows, { "5,2": "='채점표'!B4", "5,12": "='채점표'!G4" }));
  m2026Ss.addSheet(new MockSheet("요약", 1432819984, [
    [], ["", "2026 만다라트 결산"], [], [], ["", "전체 달성률"], ["", 0.5], [], ["", "테마별 달성률"],
    ["", "테마", "평균 달성률", "채점", "달성", "증거 필요"],
    ["", "내면", 0.5, 8, 4, 0],
  ], { "10,2": "='채점표'!$A$4", "10,3": "=IFERROR(AVERAGEIF('채점표'!$A$4:$A$67,B10,'채점표'!$G$4:$G$67),0)" }));
  spreadsheets.set("MOCK_M2026_SS", m2026Ss);

  // 6. Legacy Workout Reference Spreadsheet (for dry-run tests)
  const legacyWorkoutSs = new MockSpreadsheet("MOCK_LEGACY_WORKOUT_SS", "Mock Legacy Workout");
  legacyWorkoutSs.addSheet(new MockSheet("운동 기록", 0, [
    ["날짜", "요일", "운동 구분", "종목명", "세트 번호", "웜업 여부", "중량(kg)", "횟수", "시간(분)", "거리(km)", "RPE", "총 볼륨(kg)", "추정 1RM(kg)"],
    ["2026-12-30", "수", "무산소", "레그 프레스", 1, "N", 60, 12, "", "", 7, 720, 84],
    ["2026-12-30", "수", "무산소", "레그 프레스", 2, "N", 70, 10, "", "", 8, 700, 93.3],
  ]));
  spreadsheets.set("MOCK_LEGACY_WORKOUT_SS", legacyWorkoutSs);

  // 7. 2027 Master Plan Google Doc
  docs.set("MOCK_MASTERPLAN_DOC", options.masterplanText || [
    "## 02 나와의 약속",
    "| 조항 | 약속 |",
    "| --- | --- |",
    "| 제1조 | 매일 몸 움직이기 |",
    "서약인: ______ (서명)",
    "Photo: Test · Unsplash",
    "## 03 건강 & 몸",
    "- 러닝 주 2회 5km",
    "## 05 커리어",
    "| 항목 | 내용 |",
    "| --- | --- |",
    "| 직무 | 마케터 3년 차 |",
    "| 데이터 분석 ADsP 합격 | 8월 |",
  ].join("\n"));

  const scriptProps = new Map([
    ["LIFE_BOARD_TOKEN", token],
    ["SPREADSHEET_ID_MAIN", "MOCK_MAIN_SS"],
    ["SPREADSHEET_ID_HEALTH", "MOCK_HEALTH_SS"],
    ["SPREADSHEET_ID_FINANCE", "MOCK_FINANCE_SS"],
    ["SPREADSHEET_ID_OUTFIT", "MOCK_OUTFIT_SS"],
    ["SPREADSHEET_ID_MANDALART_2026", "MOCK_M2026_SS"],
    ["SPREADSHEET_ID_WORKOUT_LEGACY", "MOCK_LEGACY_WORKOUT_SS"],
    ["DOC_ID_MASTERPLAN_2027", "MOCK_MASTERPLAN_DOC"],
  ]);

  const lockState = { forceContention: false, active: false, acquisitions: 0 };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    isNaN,
    isFinite,
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(k) { return scriptProps.has(k) ? scriptProps.get(k) : null; },
          setProperty(k, v) { scriptProps.set(k, String(v)); },
          deleteProperty(k) { scriptProps.delete(k); },
        };
      },
    },
    LockService: {
      getScriptLock() {
        return {
          tryLock() {
            if (lockState.forceContention || lockState.active) return false;
            lockState.active = true;
            lockState.acquisitions += 1;
            return true;
          },
          releaseLock() {
            lockState.active = false;
          },
        };
      },
    },
    Utilities: {
      getUuid() { return crypto.randomUUID(); },
      formatDate(date, tz, fmt) {
        const d = date instanceof Date ? date : new Date(date);
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: tz || "Asia/Seoul",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(d);
        const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
        if (fmt === "HH:mm") return `${p.hour}:${p.minute}`;
        return `${p.year}-${p.month}-${p.day}`;
      },
    },
    SpreadsheetApp: {
      getActiveSpreadsheet() { return spreadsheets.get("MOCK_MAIN_SS"); },
      openById(id) {
        const ss = spreadsheets.get(id);
        if (!ss) throw new Error(`Mock Spreadsheet not found: ${id}`);
        return ss;
      },
    },
    DocumentApp: {
      openById(id) {
        if (!docs.has(id)) throw new Error(`Mock Doc not found: ${id}`);
        return { getBody: () => ({ getText: () => docs.get(id) }) };
      },
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput(text) {
        return {
          _text: text,
          setMimeType(mt) { this._mimeType = mt; return this; },
          getContent() { return this._text; },
        };
      },
    },
  };

  vm.createContext(sandbox);
  for (const file of GS_FILES) {
    const code = fs.readFileSync(path.join(GS_DIR, file), "utf8");
    vm.runInContext(code, sandbox, { filename: file });
  }

  function invokeDoPost(payload) {
    const res = sandbox.doPost({
      postData: { contents: typeof payload === "string" ? payload : JSON.stringify(payload) },
    });
    return JSON.parse(res.getContent());
  }

  function snapshotAllFormulas() {
    const snap = {};
    for (const [ssId, ss] of spreadsheets.entries()) {
      for (const sheet of ss.getSheets()) {
        const formulas = sheet.snapshotFormulas();
        if (Object.keys(formulas).length > 0) {
          snap[`${ssId}::${sheet.getName()}`] = formulas;
        }
      }
    }
    return snap;
  }

  return {
    sandbox,
    spreadsheets,
    docs,
    scriptProps,
    lockState,
    token,
    invokeDoPost,
    snapshotAllFormulas,
  };
}
