/**
 * Life Board OS — Workout Deduplication Dry-Run Reconciler (Apps Script, V8)
 *
 * Non-destructive dry-run comparison between `health.workouts` (SSOT recommendation)
 * and `legacy.workouts_deprecated` (existing standalone file).
 * Never deletes, moves, or mutates original files or backups.
 */

function lbWorkoutCompositeKey_(d) {
  function s(v) { return String(v === null || v === undefined ? "" : v).trim(); }
  function n(v) {
    if (v === "" || v === null || v === undefined) return "";
    var num = Number(v);
    return !isNaN(num) && isFinite(num) ? String(num) : s(v);
  }
  return [
    s(d.date),
    s(d.exerciseName),
    n(d.setNumber),
    s(d.isWarmup),
    n(d.weightKg),
    n(d.reps),
    n(d.durationMin),
    n(d.distanceKm),
    n(d.rpe)
  ].join("|");
}

function lbWorkoutSlotKey_(d) {
  var dt = String(d.date || "").trim();
  var ex = String(d.exerciseName || "").trim();
  if (!dt || !ex) return "";
  return [dt, ex, String(d.setNumber === undefined ? "" : d.setNumber).trim(), String(d.isWarmup || "").trim()].join("|");
}

function lbRunWorkoutDedupDryRun_() {
  var canonSrc = lbResolveAllowedSource_("health.workouts");
  var legacySrc = lbResolveAllowedSource_("legacy.workouts_deprecated", { allowDisabled: true });

  var canonRecs = lbReadSourceRecords_(canonSrc, { includeArchived: false });
  var legacyRecs = lbReadSourceRecords_(legacySrc, { includeArchived: false });

  var canonKeyMap = {};
  var canonSlotMap = {};
  for (var i = 0; i < canonRecs.length; i++) {
    var cd = canonRecs[i].data;
    var ck = lbWorkoutCompositeKey_(cd);
    var cs = lbWorkoutSlotKey_(cd);
    canonKeyMap[ck] = (canonKeyMap[ck] || 0) + 1;
    if (cs) {
      if (!canonSlotMap[cs]) canonSlotMap[cs] = [];
      canonSlotMap[cs].push({ rowNumber: canonRecs[i].rowNumber, data: cd });
    }
  }

  var exactMatches = 0;
  var onlyInLegacy = [];
  var conflicts = [];
  var legacySeen = {};

  for (var j = 0; j < legacyRecs.length; j++) {
    var lr = legacyRecs[j];
    var ld = lr.data;
    var lk = lbWorkoutCompositeKey_(ld);
    var ls = lbWorkoutSlotKey_(ld);

    if (!String(ld.date || "").trim() || !String(ld.exerciseName || "").trim()) {
      conflicts.push({
        type: "INCOMPLETE_KEY",
        legacyRowNumber: lr.rowNumber,
        reason: "날짜 또는 종목명 누락"
      });
      continue;
    }
    if (legacySeen[lk]) {
      conflicts.push({
        type: "INTERNAL_DUPLICATE_LEGACY",
        legacyRowNumber: lr.rowNumber,
        compositeKey: lk,
        reason: "기존 파일 내부 중복"
      });
      continue;
    }
    legacySeen[lk] = true;

    if (canonKeyMap[lk]) {
      exactMatches++;
    } else if (ls && canonSlotMap[ls]) {
      conflicts.push({
        type: "AMBIGUOUS_CONFLICT",
        legacyRowNumber: lr.rowNumber,
        canonicalRowNumbers: canonSlotMap[ls].map(function (x) { return x.rowNumber; }),
        slotKey: ls,
        reason: "동일 날짜·종목·세트 슬롯 불일치"
      });
    } else {
      onlyInLegacy.push({ legacyRowNumber: lr.rowNumber, compositeKey: lk, data: ld });
    }
  }

  return {
    dryRun: true,
    recommendedCanonicalSource: "health.workouts",
    recommendedLegacyAction: "KEEP_READ_ONLY_ARCHIVE_PENDING_USER_DECISION",
    summary: {
      canonicalRowCount: canonRecs.length,
      legacyRowCount: legacyRecs.length,
      exactMatchCount: exactMatches,
      onlyInLegacyCount: onlyInLegacy.length,
      conflictCount: conflicts.length
    },
    onlyInLegacy: onlyInLegacy,
    conflicts: conflicts
  };
}
