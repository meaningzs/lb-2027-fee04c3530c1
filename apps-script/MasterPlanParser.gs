/**
 * Life Board OS — 2027 Master Plan Google Docs Parser (Apps Script, V8)
 *
 * Reads the private `DOC_ID_MASTERPLAN_2027` document (read-only),
 * extracts goal candidates, matches them against `Goals`, and holds
 * template-sample or low-confidence items in `PENDING_REVIEW`.
 */

var LB_MP_SECTION_THEMES = {
  "02 나와의 약속": "습관",
  "03 건강 & 몸": "건강",
  "04 자산": "금융",
  "05 커리어": "자기계발",
  "06 가족 & 사랑 & 우정": "마음",
  "07 취미": "관심",
  "08 셀프 케어": "마음",
  "12 2027 빙고": null,
  "13 2027 버킷리스트": null,
  "16 분기 목표": null
};

var LB_MP_TEMPLATE_MARKERS = ["서약인:", "갓생은행", "Photo:", "Unsplash", "마케터 3년 차"];

function lbTokenizeText_(s) {
  var matches = String(s || "").toLowerCase().match(/[가-힣a-z0-9]{2,}/g) || [];
  var set = {};
  for (var i = 0; i < matches.length; i++) set[matches[i]] = true;
  return set;
}

function lbParseMasterPlanText_(docText, existingGoalRecords) {
  var text = String(docText || "");
  var detectedMarkers = [];
  for (var m = 0; m < LB_MP_TEMPLATE_MARKERS.length; m++) {
    if (text.indexOf(LB_MP_TEMPLATE_MARKERS[m]) !== -1) {
      detectedMarkers.push(LB_MP_TEMPLATE_MARKERS[m]);
    }
  }
  var isTemplateDoc = detectedMarkers.length > 0;

  var sections = text.split(/(?=^## )/m);
  var rawCandidates = [];
  var seq = 0;
  var headerWords = ["조항", "항목", "목표 순자산", "목표", "누구", "취미", "셀프 케어", "No."];

  for (var s = 0; s < sections.length; s++) {
    var sec = sections[s];
    if (sec.indexOf("## ") !== 0) continue;
    var lines = sec.split(/\r?\n/);
    var title = lines[0].replace(/^##\s+/, "").trim();
    if (!Object.prototype.hasOwnProperty.call(LB_MP_SECTION_THEMES, title)) continue;

    var suggestedTheme = LB_MP_SECTION_THEMES[title];
    var items = [];

    for (var l = 1; l < lines.length; l++) {
      var line = lines[l].trim();
      if (!line) continue;
      if (line.indexOf("- ") === 0) {
        var bullet = line.slice(2).replace(/\*\*/g, "").trim();
        if (bullet) items.push(bullet);
      } else if (line.charAt(0) === "|") {
        if (/^\|\s*[:\-]+/.test(line)) continue;
        var cells = line.replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) {
          return String(c || "").replace(/\*\*/g, "").trim();
        });
        if (!cells.length) continue;
        var isHdr = false;
        for (var h = 0; h < headerWords.length; h++) {
          if (cells[0] === headerWords[h] || cells[0].indexOf(headerWords[h]) !== -1) {
            isHdr = true;
            break;
          }
        }
        if (isHdr) continue;
        if (title === "12 2027 빙고") {
          for (var b = 0; b < cells.length; b++) {
            if (cells[b] && cells[b].toUpperCase() !== "FREE") items.push(cells[b]);
          }
        } else if (title === "13 2027 버킷리스트") {
          for (var k = 0; k < cells.length - 1; k += 2) {
            if (/^\d+$/.test(cells[k]) && cells[k + 1]) items.push(cells[k + 1]);
          }
        } else if (title === "16 분기 목표") {
          for (var q = 0; q < cells.length; q++) {
            var parts = cells[q].split("·").map(function (p) { return p.trim(); }).filter(Boolean);
            for (var p = 1; p < parts.length; p++) {
              items.push("[" + parts[0] + "] " + parts[p]);
            }
          }
        } else if (cells.length >= 3 && title === "03 건강 & 몸" && cells[0] && cells[2]) {
          items.push(cells[0] + " 목표: " + cells[2]);
        } else if (cells.length >= 2 && cells[1]) {
          items.push(cells[0] + ": " + cells[1]);
        } else if (cells[0]) {
          items.push(cells[0]);
        }
      }
    }

    for (var it = 0; it < items.length; it++) {
      seq++;
      rawCandidates.push({
        candidateId: "MP2027-" + ("000" + seq).slice(-3),
        section: title,
        rawText: items[it],
        suggestedTheme: suggestedTheme
      });
    }
  }

  var goals = (existingGoalRecords || []).map(function (rec) {
    var d = rec.data || rec;
    return {
      goalId: String(d.GoalID || ""),
      theme: String(d.Theme || ""),
      tokens: lbTokenizeText_((d.InitialGoal_2027 || "") + " " + (d.Action25 || "") + " " + (d.Theme || ""))
    };
  });

  var records = [];
  var now = lbNowIso_();
  for (var i = 0; i < rawCandidates.length; i++) {
    var c = rawCandidates[i];
    var cToks = lbTokenizeText_(c.rawText);
    var cKeys = Object.keys(cToks);
    var bestGoal = null;
    var bestScore = 0;

    for (var g = 0; g < goals.length; g++) {
      var goal = goals[g];
      if (!goal.goalId) continue;
      var overlap = 0;
      for (var t = 0; t < cKeys.length; t++) {
        if (goal.tokens[cKeys[t]]) overlap++;
      }
      if (overlap === 0) continue;
      var gLen = Object.keys(goal.tokens).length;
      var score = overlap / Math.max(1, Math.min(cKeys.length, gLen));
      if (c.suggestedTheme && goal.theme === c.suggestedTheme) score = Math.min(1, score + 0.25);
      if (score > bestScore) {
        bestScore = Math.round(score * 1000) / 1000;
        bestGoal = goal;
      }
    }

    var status = "PENDING_REVIEW";
    if (!isTemplateDoc && bestScore >= 0.75 && bestGoal) {
      status = "MATCHED_CONFIDENT";
    }

    records.push({
      recordId: c.candidateId,
      sourceKey: "masterplan2027.goals",
      primaryKey: c.candidateId,
      rowNumber: i + 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
      data: {
        candidateId: c.candidateId,
        section: c.section,
        rawText: c.rawText,
        suggestedTheme: c.suggestedTheme || (bestGoal ? bestGoal.theme : ""),
        matchedGoalId: bestGoal && bestScore >= 0.4 ? bestGoal.goalId : "",
        matchConfidence: bestScore,
        reviewStatus: status,
        isTemplateSample: isTemplateDoc
      }
    });
  }

  return {
    isTemplateDocument: isTemplateDoc,
    templateMarkers: detectedMarkers,
    records: records
  };
}

function lbReadMasterPlanSource_(src) {
  var docId = src.spreadsheetId;
  if (!docId) {
    throw lbMakeError_("SOURCE_NOT_CONFIGURED", "DOC_ID_MASTERPLAN_2027 비공개 속성이 설정되지 않았습니다.", 500);
  }
  var doc = DocumentApp.openById(docId);
  var bodyText = doc.getBody().getText();
  var goalsSrc = lbResolveAllowedSource_("goals", { allowUnconfigured: true });
  var goalRecords = goalsSrc.spreadsheetId ? lbReadSourceRecords_(goalsSrc, { includeArchived: false }) : [];
  return lbParseMasterPlanText_(bodyText, goalRecords);
}
