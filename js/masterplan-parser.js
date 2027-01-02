/**
 * Life Board OS — 2027 갓생 마스터플랜 (Google Docs) Goal Candidate Parser & Matcher
 *
 * Extracts structured goal candidates from the 2027 Master Plan document,
 * maps them against existing `Goals` rows, detects template/placeholder content,
 * and keeps uncertain or template-sample items in `PENDING_REVIEW` (`검토 대기`) status.
 */

export const MASTERPLAN_SECTION_THEME_MAP = Object.freeze({
  "02 나와의 약속": "습관",
  "03 건강 & 몸": "건강",
  "04 자산": "금융",
  "05 커리어": "자기계발",
  "06 가족 & 사랑 & 우정": "마음",
  "07 취미": "관심",
  "08 셀프 케어": "마음",
  "12 2027 빙고": null,
  "13 2027 버킷리스트": null,
  "16 분기 목표": null,
});

const TEMPLATE_MARKERS = [
  "서약인:",
  "갓생은행",
  "Photo:",
  "Unsplash",
  "마케터 3년 차",
];

const TABLE_HEADER_WORDS = [
  "조항",
  "항목",
  "목표 순자산",
  "목표",
  "누구",
  "취미",
  "셀프 케어",
  "No.",
];

export function detectTemplateMarkers(docText = "") {
  const text = String(docText || "");
  return TEMPLATE_MARKERS.filter((m) => text.includes(m));
}

function tokenizeKoreanAndLatin(text) {
  const matches = String(text || "").toLowerCase().match(/[가-힣a-z0-9]{2,}/g);
  return new Set(matches || []);
}

function cleanCell(cell) {
  return String(cell || "")
    .replace(/\*\*/g, "")
    .replace(/\\_/g, "_")
    .trim();
}

/**
 * Parses markdown or plain-text export of `2027 갓생 마스터플랜` into goal candidates.
 */
export function extractMasterPlanCandidates(docText = "") {
  const text = String(docText || "");
  const templateMarkers = detectTemplateMarkers(text);
  const isTemplateDocument = templateMarkers.length > 0;

  const sections = text.split(/(?=^## )/m);
  const candidates = [];
  let seq = 0;

  for (const rawSection of sections) {
    if (!rawSection.startsWith("## ")) continue;
    const lines = rawSection.split(/\r?\n/);
    const title = lines[0].replace(/^##\s+/, "").trim();
    if (!Object.prototype.hasOwnProperty.call(MASTERPLAN_SECTION_THEME_MAP, title)) {
      continue;
    }

    const suggestedTheme = MASTERPLAN_SECTION_THEME_MAP[title];
    const extracted = [];

    for (const rawLine of lines.slice(1)) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("- ")) {
        const val = cleanCell(line.slice(2));
        if (val) extracted.push(val);
        continue;
      }

      if (line.startsWith("|")) {
        if (/^\|\s*[:\-]+/.test(line)) continue;
        const cells = line
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map(cleanCell);

        if (!cells.length) continue;
        if (TABLE_HEADER_WORDS.some((h) => cells[0] === h || cells[0].includes(h))) {
          continue;
        }

        if (title === "12 2027 빙고") {
          for (const c of cells) {
            if (c && c.toUpperCase() !== "FREE") extracted.push(c);
          }
        } else if (title === "13 2027 버킷리스트") {
          for (let i = 0; i < cells.length - 1; i += 2) {
            if (/^\d+$/.test(cells[i]) && cells[i + 1]) {
              extracted.push(cells[i + 1]);
            }
          }
        } else if (title === "16 분기 목표") {
          for (const cell of cells) {
            const parts = cell.split("·").map((p) => p.trim()).filter(Boolean);
            if (parts.length > 1) {
              const quarterTag = parts[0];
              for (const item of parts.slice(1)) {
                extracted.push(`[${quarterTag}] ${item}`);
              }
            }
          }
        } else if (cells.length >= 3 && title === "03 건강 & 몸") {
          // | 항목 | 지금 | 목표 |
          if (cells[0] && cells[2]) extracted.push(`${cells[0]} 목표: ${cells[2]}`);
        } else if (cells.length >= 2 && cells[1]) {
          extracted.push(`${cells[0]}: ${cells[1]}`);
        } else if (cells[0]) {
          extracted.push(cells[0]);
        }
      }
    }

    for (const rawText of extracted) {
      seq += 1;
      candidates.push({
        candidateId: `MP2027-${String(seq).padStart(3, "0")}`,
        section: title,
        rawText,
        suggestedTheme,
        isTemplateSample: isTemplateDocument,
      });
    }
  }

  return {
    isTemplateDocument,
    templateMarkers,
    candidates,
  };
}

/**
 * Matches extracted candidates against existing `Goals` rows.
 * - Uncertain matches OR candidates coming from a template-flagged document stay `PENDING_REVIEW`
 *   so sample data is never silently merged into real user `Goals`.
 */
export function matchMasterPlanToGoals(docText = "", existingGoals = []) {
  const parsed = extractMasterPlanCandidates(docText);
  const goals = Array.isArray(existingGoals) ? existingGoals : [];

  const goalIndex = goals.map((g) => ({
    goalId: String(g.GoalID || g.goalId || ""),
    theme: String(g.Theme || g.theme || "").trim(),
    title: String(g.InitialGoal_2027 || g.goalTitle || "").trim(),
    action25: String(g.Action25 || "").trim(),
    tokens: tokenizeKoreanAndLatin(`${g.InitialGoal_2027 || ""} ${g.Action25 || ""} ${g.Theme || ""}`),
  }));

  const mappings = parsed.candidates.map((cand) => {
    const cTokens = tokenizeKoreanAndLatin(cand.rawText);
    let bestGoal = null;
    let bestScore = 0;

    for (const g of goalIndex) {
      if (!g.goalId) continue;
      let overlap = 0;
      for (const tok of cTokens) {
        if (g.tokens.has(tok)) overlap += 1;
      }
      if (overlap === 0) continue;

      const denom = Math.max(1, Math.min(cTokens.size, g.tokens.size));
      let score = overlap / denom;
      if (cand.suggestedTheme && g.theme === cand.suggestedTheme) {
        score = Math.min(1, score + 0.25);
      }
      if (score > bestScore) {
        bestScore = Number(score.toFixed(3));
        bestGoal = g;
      }
    }

    let reviewStatus = "PENDING_REVIEW";
    let reviewReason = "일치도 낮음 — 검토 대기";

    if (parsed.isTemplateDocument) {
      reviewStatus = "PENDING_REVIEW";
      reviewReason = "템플릿 샘플 문구 감지 — 사용자 확정 전 자동 반영 보류";
    } else if (bestScore >= 0.75 && bestGoal) {
      reviewStatus = "MATCHED_CONFIDENT";
      reviewReason = "기존 Goals 항목과 높은 일치";
    } else if (bestScore >= 0.4 && bestGoal) {
      reviewStatus = "PENDING_REVIEW";
      reviewReason = "부분 일치 후보 — 사용자 검토 필요";
    }

    return {
      candidateId: cand.candidateId,
      section: cand.section,
      rawText: cand.rawText,
      suggestedTheme: cand.suggestedTheme || (bestGoal ? bestGoal.theme : null),
      matchedGoalId: bestGoal && bestScore >= 0.4 ? bestGoal.goalId : null,
      matchedGoalTheme: bestGoal && bestScore >= 0.4 ? bestGoal.theme : null,
      matchConfidence: bestScore,
      reviewStatus,
      reviewReason,
      isTemplateSample: parsed.isTemplateDocument,
    };
  });

  const summary = {
    totalCandidates: mappings.length,
    isTemplateDocument: parsed.isTemplateDocument,
    templateMarkers: parsed.templateMarkers,
    confidentMatches: mappings.filter((m) => m.reviewStatus === "MATCHED_CONFIDENT").length,
    pendingReviewCount: mappings.filter((m) => m.reviewStatus === "PENDING_REVIEW").length,
    candidateLinkedCount: mappings.filter((m) => m.matchedGoalId !== null).length,
    unmatchedCount: mappings.filter((m) => m.matchedGoalId === null).length,
  };

  return { summary, mappings };
}
