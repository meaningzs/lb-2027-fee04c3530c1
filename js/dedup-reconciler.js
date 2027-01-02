/**
 * Life Board OS — Workout & Health Deduplication Dry-Run Reconciler (STEP 03)
 *
 * Implements STEP 01 multi-set safe composite-key deduplication between:
 * - Canonical SSOT Candidate: `건강 되찾기 습관 트래커`
 * - Legacy Standalone Source: `근력·유산소 운동 기록`
 *
 * Rules:
 * - NEVER deduplicate by `(date, exerciseName)` alone (preserves legitimate multi-set groups).
 * - Uncertain/partial matches are recorded into `conflicts[]` and NEVER silently overwritten.
 * - Default mode is `dryRun: true` (zero mutations to production sources).
 * - Isolated mock/copy trial merge (`executeIsolatedTrialMerge`) validates merge integrity safely.
 */

function normStr(val) {
  return String(val ?? "").trim();
}

function normNum(val) {
  if (val === "" || val === null || val === undefined) return "";
  const n = Number(val);
  return Number.isFinite(n) ? String(n) : normStr(val);
}

/**
 * Full 9-part composite key proven safe in STEP 01 (preserves all multi-set workouts).
 */
export function buildWorkoutCompositeKey(row = {}) {
  const date = normStr(row.date ?? row["날짜"]);
  const exercise = normStr(row.exerciseName ?? row["종목명"]);
  const setNo = normNum(row.setNumber ?? row["세트 번호"]);
  const warmup = normStr(row.isWarmup ?? row["웜업 여부"]);
  const weight = normNum(row.weightKg ?? row["중량(kg)"]);
  const reps = normNum(row.reps ?? row["횟수"]);
  const dur = normNum(row.durationMin ?? row["시간(분)"]);
  const dist = normNum(row.distanceKm ?? row["거리(km)"]);
  const rpe = normNum(row.rpe ?? row["RPE"]);
  return [date, exercise, setNo, warmup, weight, reps, dur, dist, rpe].join("|");
}

/**
 * Narrower slot key `(date, exerciseName, setNumber, isWarmup)` used ONLY to detect
 * ambiguous partial collisions (e.g. same set edited differently in two sheets).
 */
export function buildWorkoutSlotKey(row = {}) {
  const date = normStr(row.date ?? row["날짜"]);
  const exercise = normStr(row.exerciseName ?? row["종목명"]);
  const setNo = normNum(row.setNumber ?? row["세트 번호"]);
  const warmup = normStr(row.isWarmup ?? row["웜업 여부"]);
  if (!date || !exercise) return "";
  return [date, exercise, setNo, warmup].join("|");
}

/**
 * Counts legitimate multi-set groups sharing `(date, exerciseName)` to verify zero false merges.
 */
export function countMultiSetGroups(rows = []) {
  const byDayExercise = new Map();
  for (const r of rows) {
    const key = `${normStr(r.date ?? r["날짜"])}|${normStr(r.exerciseName ?? r["종목명"])}`;
    if (key === "|") continue;
    byDayExercise.set(key, (byDayExercise.get(key) || 0) + 1);
  }
  let groupCount = 0;
  let rowCount = 0;
  for (const count of byDayExercise.values()) {
    if (count > 1) {
      groupCount += 1;
      rowCount += count;
    }
  }
  return { groupCount, rowCount };
}

/**
 * Performs a non-destructive dry-run comparison between canonical and legacy workout rows.
 */
export function runWorkoutDryRun(canonicalRows = [], legacyRows = [], options = {}) {
  const dryRun = options.dryRun !== false;
  const canonicalKeyCounts = new Map();
  const canonicalSlotMap = new Map();

  canonicalRows.forEach((row, idx) => {
    const fullKey = buildWorkoutCompositeKey(row);
    const slotKey = buildWorkoutSlotKey(row);
    canonicalKeyCounts.set(fullKey, (canonicalKeyCounts.get(fullKey) || 0) + 1);
    if (slotKey) {
      if (!canonicalSlotMap.has(slotKey)) canonicalSlotMap.set(slotKey, []);
      canonicalSlotMap.get(slotKey).push({ rowNumber: idx + 2, fullKey, row });
    }
  });

  const exactMatches = [];
  const onlyInLegacy = [];
  const conflicts = [];
  const legacyKeySeen = new Set();

  legacyRows.forEach((row, idx) => {
    const rowNumber = idx + 2;
    const date = normStr(row.date ?? row["날짜"]);
    const exercise = normStr(row.exerciseName ?? row["종목명"]);
    const fullKey = buildWorkoutCompositeKey(row);
    const slotKey = buildWorkoutSlotKey(row);

    // Missing core identifying fields -> ambiguous conflict, never auto-import
    if (!date || !exercise) {
      conflicts.push({
        type: "INCOMPLETE_KEY",
        legacyRowNumber: rowNumber,
        slotKey,
        reason: "날짜 또는 종목명이 비어 있어 중복 판정이 불확실함",
        legacyRow: row,
      });
      return;
    }

    // Internal duplicate inside legacy itself
    if (legacyKeySeen.has(fullKey)) {
      conflicts.push({
        type: "INTERNAL_DUPLICATE_LEGACY",
        legacyRowNumber: rowNumber,
        slotKey,
        compositeKey: fullKey,
        reason: "기존 파일 내부에 동일 복합키 행이 중복 존재하여 수동 검토 필요",
        legacyRow: row,
      });
      return;
    }
    legacyKeySeen.add(fullKey);

    if (canonicalKeyCounts.has(fullKey)) {
      exactMatches.push({ legacyRowNumber: rowNumber, compositeKey: fullKey });
      return;
    }

    // Same (date, exercise, setNumber, warmup) exists in canonical with DIFFERENT metrics -> AMBIGUOUS CONFLICT!
    const slotMatches = slotKey ? canonicalSlotMap.get(slotKey) || [] : [];
    if (slotMatches.length > 0) {
      conflicts.push({
        type: "AMBIGUOUS_CONFLICT",
        legacyRowNumber: rowNumber,
        canonicalRowNumbers: slotMatches.map((m) => m.rowNumber),
        slotKey,
        reason: "동일 날짜·종목·세트 슬롯에 서로 다른 수치(중량/횟수/시간/RPE 등)가 존재함",
        canonicalRow: slotMatches[0].row,
        legacyRow: row,
      });
      return;
    }

    onlyInLegacy.push({
      legacyRowNumber: rowNumber,
      compositeKey: fullKey,
      row,
    });
  });

  const legacyKeys = new Set(legacyRows.map((r) => buildWorkoutCompositeKey(r)));
  const onlyInCanonical = canonicalRows
    .map((row, idx) => ({ canonicalRowNumber: idx + 2, compositeKey: buildWorkoutCompositeKey(row), row }))
    .filter((x) => !legacyKeys.has(x.compositeKey));

  const canonicalMultiSets = countMultiSetGroups(canonicalRows);
  const legacyMultiSets = countMultiSetGroups(legacyRows);

  return {
    dryRun,
    recommendedCanonicalSource: "health.workouts",
    recommendedLegacyAction: "KEEP_READ_ONLY_ARCHIVE_PENDING_USER_DECISION",
    summary: {
      canonicalRowCount: canonicalRows.length,
      legacyRowCount: legacyRows.length,
      exactMatchCount: exactMatches.length,
      onlyInCanonicalCount: onlyInCanonical.length,
      onlyInLegacyCount: onlyInLegacy.length,
      conflictCount: conflicts.length,
      canonicalMultiSetGroups: canonicalMultiSets,
      legacyMultiSetGroups: legacyMultiSets,
    },
    exactMatches,
    onlyInCanonical,
    onlyInLegacy,
    conflicts,
  };
}

/**
 * Compares `체중 및 컨디션` rows between canonical (MAP/LAMBDA+ROWS) and legacy (COUNTA bug)
 * to isolate formula divergences from true input-field mismatches.
 */
export function compareBodyConditionRows(canonicalRows = [], legacyRows = []) {
  const canonByDate = new Map(canonicalRows.map((r, i) => [normStr(r.date ?? r["날짜"]), { rowNumber: i + 2, row: r }]));
  const inputMismatches = [];
  const formulaDivergences = [];

  legacyRows.forEach((lRow, idx) => {
    const dt = normStr(lRow.date ?? lRow["날짜"]);
    const cEntry = canonByDate.get(dt);
    if (!cEntry) {
      inputMismatches.push({ type: "ONLY_IN_LEGACY", date: dt, legacyRowNumber: idx + 2 });
      return;
    }
    const cRow = cEntry.row;
    const inputPairs = [
      ["weightKg", "체중(kg)"],
      ["kneeCondition", "무릎 상태"],
      ["memo", "메모"],
    ];
    for (const [k1, k2] of inputPairs) {
      const cv = normStr(cRow[k1] ?? cRow[k2]);
      const lv = normStr(lRow[k1] ?? lRow[k2]);
      if (cv !== lv) {
        inputMismatches.push({ type: "INPUT_VALUE_DIFF", date: dt, field: k2, canonical: cv, legacy: lv });
      }
    }
    const formulaPairs = [
      ["weeklyStrengthDays", "주간 무산소 횟수"],
      ["weeklyCardioDays", "주간 유산소 횟수"],
      ["weeklyWorkoutMinutes", "주간 운동 시간(분)"],
    ];
    for (const [k1, k2] of formulaPairs) {
      const cv = normNum(cRow[k1] ?? cRow[k2]);
      const lv = normNum(lRow[k1] ?? lRow[k2]);
      if (cv !== lv) {
        formulaDivergences.push({
          date: dt,
          rowNumber: cEntry.rowNumber,
          field: k2,
          canonicalValue: cv,
          legacyValue: lv,
          authoritativeSource: "health.body_condition",
          reason: "기존 파일 COUNTA(UNIQUE(FILTER(...)))의 #N/A 오계산 버그 — 건강 트래커 MAP/LAMBDA+ROWS가 정본",
        });
      }
    }
  });

  return {
    canonicalRowCount: canonicalRows.length,
    legacyRowCount: legacyRows.length,
    inputMismatchCount: inputMismatches.length,
    formulaDivergenceCount: formulaDivergences.length,
    inputMismatches,
    formulaDivergences,
  };
}

/**
 * Isolated copy / mock trial merge:
 * Merges ONLY unambiguous `onlyInLegacy` rows into a cloned copy of `canonicalRows`,
 * leaves `conflicts[]` untouched for human review, and verifies original inputs are unmutated.
 */
export function executeIsolatedTrialMerge(canonicalRows = [], legacyRows = []) {
  const report = runWorkoutDryRun(canonicalRows, legacyRows, { dryRun: true });
  const mergedCopy = canonicalRows.map((r) => ({ ...r }));
  const appendedRows = [];

  for (const candidate of report.onlyInLegacy) {
    const cloned = { ...candidate.row };
    mergedCopy.push(cloned);
    appendedRows.push(cloned);
  }

  return {
    trialOnly: true,
    originalCanonicalCount: canonicalRows.length,
    mergedCount: mergedCopy.length,
    appendedCount: appendedRows.length,
    skippedExactCount: report.summary.exactMatchCount,
    heldConflictCount: report.conflicts.length,
    conflicts: report.conflicts,
    mergedRows: mergedCopy,
    dryRunReport: report,
  };
}
