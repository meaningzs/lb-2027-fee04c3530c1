import test from "node:test";
import assert from "node:assert/strict";
import {
  compareBodyConditionRows,
  executeIsolatedTrialMerge,
  runWorkoutDryRun,
} from "../../js/dedup-reconciler.js";
import { matchMasterPlanToGoals } from "../../js/masterplan-parser.js";

test("Workout dry-run preserves legitimate multi-set groups, flags ambiguous conflicts, and trial-merges safely", () => {
  const canonical = [
    { date: "2026-12-30", exerciseName: "레그 프레스", setNumber: 1, isWarmup: "Y", weightKg: 40, reps: 15, rpe: 5 },
    { date: "2026-12-30", exerciseName: "레그 프레스", setNumber: 2, isWarmup: "N", weightKg: 60, reps: 12, rpe: 7 },
    { date: "2026-12-30", exerciseName: "레그 프레스", setNumber: 3, isWarmup: "N", weightKg: 70, reps: 10, rpe: 8 },
  ];

  const legacy = [
    // Exact duplicate of set 1
    { date: "2026-12-30", exerciseName: "레그 프레스", setNumber: 1, isWarmup: "Y", weightKg: 40, reps: 15, rpe: 5 },
    // Ambiguous conflict: same date + exercise + setNumber 2 + isWarmup N, but different weight (65 vs 60)!
    { date: "2026-12-30", exerciseName: "레그 프레스", setNumber: 2, isWarmup: "N", weightKg: 65, reps: 12, rpe: 7 },
    // Unambiguous new row only in legacy
    { date: "2026-12-31", exerciseName: "트레드밀 걷기", setNumber: 1, isWarmup: "N", durationMin: 30, distanceKm: 2.5, rpe: 6 },
    // Incomplete key -> must be recorded as conflict, never silently dropped/merged
    { date: "2026-12-31", exerciseName: "", setNumber: 1, isWarmup: "N" },
  ];

  const dryRun = runWorkoutDryRun(canonical, legacy, { dryRun: true });
  assert.equal(dryRun.dryRun, true);
  assert.equal(dryRun.recommendedCanonicalSource, "health.workouts");
  assert.equal(dryRun.summary.exactMatchCount, 1);
  assert.equal(dryRun.summary.onlyInLegacyCount, 1);
  assert.equal(dryRun.summary.conflictCount, 2);
  assert.equal(dryRun.summary.canonicalMultiSetGroups.groupCount, 1);
  assert.equal(dryRun.summary.canonicalMultiSetGroups.rowCount, 3);
  assert.equal(dryRun.conflicts[0].type, "AMBIGUOUS_CONFLICT");
  assert.equal(dryRun.conflicts[1].type, "INCOMPLETE_KEY");

  // Isolated trial merge appends ONLY unambiguous legacy row and does NOT mutate original array
  const trial = executeIsolatedTrialMerge(canonical, legacy);
  assert.equal(trial.trialOnly, true);
  assert.equal(canonical.length, 3, "Original canonical array must remain unmutated");
  assert.equal(trial.mergedCount, 4);
  assert.equal(trial.appendedCount, 1);
  assert.equal(trial.heldConflictCount, 2);
});

test("Body condition comparator separates legacy COUNTA(#N/A)=1 formula bug from user input differences", () => {
  const canonical = [
    { date: "2026-11-15", weightKg: 60.5, weeklyStrengthDays: 0, weeklyCardioDays: 0, weeklyWorkoutMinutes: 0, kneeCondition: "양호", memo: "" },
  ];
  const legacy = [
    { date: "2026-11-15", weightKg: 60.5, weeklyStrengthDays: 1, weeklyCardioDays: 1, weeklyWorkoutMinutes: 0, kneeCondition: "양호", memo: "" },
  ];
  const cmp = compareBodyConditionRows(canonical, legacy);
  assert.equal(cmp.inputMismatchCount, 0);
  assert.equal(cmp.formulaDivergenceCount, 2);
  assert.equal(cmp.formulaDivergences[0].authoritativeSource, "health.body_condition");
});

test("Masterplan 2027 parser holds template-flagged candidates in PENDING_REVIEW and matches personalized goals", () => {
  const existingGoals = [
    { GoalID: "G-01", Theme: "건강", InitialGoal_2027: "주 2회 5km 러닝 완주", Action25: "10분 조깅" },
    { GoalID: "G-02", Theme: "자기계발", InitialGoal_2027: "데이터 분석 ADsP 합격", Action25: "기출 10문제" },
  ];

  // Case 1: Template-flagged document -> ALL candidates must remain PENDING_REVIEW
  const templateDoc = [
    "## 03 건강 & 몸",
    "- 러닝 주 2회 5km",
    "서약인: ______ (서명)",
    "갓생은행, 고객님의 갓생을 응원합니다",
    "## 05 커리어",
    "| 목표 | 시기 |",
    "| --- | --- |",
    "| 데이터 분석 ADsP 합격 | 8월 |",
  ].join("\n");

  const resTemplate = matchMasterPlanToGoals(templateDoc, existingGoals);
  assert.equal(resTemplate.summary.isTemplateDocument, true);
  assert.equal(resTemplate.summary.totalCandidates, 2);
  assert.equal(resTemplate.summary.confidentMatches, 0, "Template document must never auto-confirm matches");
  assert.equal(resTemplate.summary.pendingReviewCount, 2);

  // Case 2: Personalized document (no template markers) -> confident match links cleanly, uncertain stays PENDING_REVIEW
  const personalDoc = [
    "## 03 건강 & 몸",
    "- 주 2회 5km 러닝 완주",
    "## 07 취미",
    "- 새로운 도자기 공방 체험",
  ].join("\n");

  const resPersonal = matchMasterPlanToGoals(personalDoc, existingGoals);
  assert.equal(resPersonal.summary.isTemplateDocument, false);
  assert.equal(resPersonal.summary.confidentMatches, 1);
  assert.equal(resPersonal.summary.pendingReviewCount, 1);
  assert.equal(resPersonal.mappings[0].matchedGoalId, "G-01");
  assert.equal(resPersonal.mappings[0].reviewStatus, "MATCHED_CONFIDENT");
  assert.equal(resPersonal.mappings[1].reviewStatus, "PENDING_REVIEW");
});
