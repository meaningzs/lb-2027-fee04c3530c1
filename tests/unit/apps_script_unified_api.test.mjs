import test from "node:test";
import assert from "node:assert/strict";
import { createIsolatedMockEcosystem } from "../helpers/mock_apps_script_runtime.mjs";

test("Apps Script Unified API enforces token auth & rejects arbitrary spreadsheetId/range/sheetName", () => {
  const env = createIsolatedMockEcosystem();

  // 1. Wrong token -> 401 AUTH_ERROR
  const badAuth = env.invokeDoPost({ token: "WRONG_TOKEN", action: "getSyncStatus" });
  assert.equal(badAuth.ok, false);
  assert.equal(badAuth.code, "AUTH_ERROR");
  assert.equal(badAuth.status, 401);

  // 2. Arbitrary spreadsheetId or A1 range -> 403 FORBIDDEN_PARAMETER
  const badParam = env.invokeDoPost({
    token: env.token,
    action: "listRecords",
    sourceKey: "goals",
    spreadsheetId: "1ANY_OTHER_FILE_ID",
  });
  assert.equal(badParam.ok, false);
  assert.equal(badParam.code, "FORBIDDEN_PARAMETER");
  assert.equal(badParam.status, 403);

  const badRange = env.invokeDoPost({
    token: env.token,
    action: "listRecords",
    sourceKey: "goals",
    range: "Secrets!A1:Z100",
  });
  assert.equal(badRange.ok, false);
  assert.equal(badRange.code, "FORBIDDEN_PARAMETER");

  // 3. Unregistered sourceKey -> 403 FORBIDDEN_SOURCE
  const badSource = env.invokeDoPost({
    token: env.token,
    action: "listRecords",
    sourceKey: "arbitrary_tab",
  });
  assert.equal(badSource.ok, false);
  assert.equal(badSource.code, "FORBIDDEN_SOURCE");

  // 4. Legacy read of non-allowlisted tab -> 403 FORBIDDEN_SOURCE
  const badLegacy = env.invokeDoPost({
    token: env.token,
    mode: "read",
    sheet: "_LB_OP_LOG",
  });
  assert.equal(badLegacy.ok, false);
  assert.equal(badLegacy.code, "FORBIDDEN_SOURCE");

  // 5. Disabled legacy workout source blocked on normal read/write
  const disabledRead = env.invokeDoPost({
    token: env.token,
    action: "listRecords",
    sourceKey: "legacy.workouts_deprecated",
  });
  assert.equal(disabledRead.ok, false);
  assert.equal(disabledRead.code, "SOURCE_DISABLED");
});

test("Apps Script CRUD + Archive/Restore + Formula Integrity across ALL 5 spreadsheet domains", () => {
  const env = createIsolatedMockEcosystem();
  const formulasBefore = env.snapshotAllFormulas();

  const domainCases = [
    {
      sourceKey: "goals",
      createData: { GoalID: "G-99", Theme: "건강", Quarter: "Q2", InitialGoal_2027: "테스트 목표", TargetCount: 12, Progress: 0 },
      updateData: { Progress: 50, ActualLifeNote: "절반 달성" },
      verifyField: "Progress",
      verifyUpdatedValue: 50,
    },
    {
      sourceKey: "health.habits",
      createData: { habitId: "H-99", habitName: "스트레칭", habitType: "건강", cycle: "매일", targetCount: 20, status: "진행 중" },
      updateData: { targetCount: 25, status: "유지 중" },
      verifyField: "targetCount",
      verifyUpdatedValue: 25,
    },
    {
      sourceKey: "health.workouts",
      createData: { date: "2027-01-03", workoutType: "무산소", exerciseName: "스쿼트", setNumber: 1, isWarmup: "N", weightKg: 50, reps: 10, rpe: 7 },
      updateData: { weightKg: 55, reps: 12 },
      verifyField: "weightKg",
      verifyUpdatedValue: 55,
    },
    {
      sourceKey: "health.body_condition",
      createData: { date: "2027-01-03", weightKg: 60.2, kneeCondition: "양호", memo: "컨디션 좋음" },
      updateData: { weightKg: 59.9, memo: "개선됨" },
      verifyField: "weightKg",
      verifyUpdatedValue: 59.9,
    },
    {
      sourceKey: "finance.expenses",
      createData: { date: "2027-01-03", merchant: "서점", memo: "도서", budgetCategory: "자기계발", amount: 18500, paymentMethod: "카드", status: "확정" },
      updateData: { amount: 19000, memo: "도서+문구" },
      verifyField: "amount",
      verifyUpdatedValue: 19000,
    },
    {
      sourceKey: "finance.budgets",
      createData: { budgetCategory: "교통비", majorGroup: "생활비", carryoverBalance: 10000, monthlyAllocation: 100000 },
      updateData: { monthlyAllocation: 120000 },
      verifyField: "monthlyAllocation",
      verifyUpdatedValue: 120000,
    },
    {
      sourceKey: "style.wardrobe",
      createData: { category: "하의", brand: "테스트", itemName: "와이드 슬랙스", color: "차콜", size: "M", season: "사계절", wearStatus: "착용 가능", lastWornDate: "2027-01-02" },
      updateData: { wearStatus: "세탁 중" },
      verifyField: "wearStatus",
      verifyUpdatedValue: "세탁 중",
    },
    {
      sourceKey: "style.outfit_7day",
      createData: { date: "2027-01-03", dayOfWeek: "일", occasion: "외출", top: "니트", bottom: "슬랙스", outfitStatus: "계획" },
      updateData: { outfitStatus: "확정" },
      verifyField: "outfitStatus",
      verifyUpdatedValue: "확정",
    },
    {
      sourceKey: "mandalart2026.scorecard",
      createData: { theme: "내면", goalTitle: "테스트 항목", progressLabel: "50% 절반", evidenceType: "로그", evidenceNote: "초기" },
      updateData: { progressLabel: "75% 거의", evidenceNote: "갱신됨" },
      verifyField: "evidenceNote",
      verifyUpdatedValue: "갱신됨",
    },
  ];

  for (const tc of domainCases) {
    // 1. Create
    const created = env.invokeDoPost({
      token: env.token,
      action: "createRecord",
      sourceKey: tc.sourceKey,
      operationId: `op-create-${tc.sourceKey}`,
      data: tc.createData,
    });
    assert.equal(created.ok, true, `Create failed for ${tc.sourceKey}: ${created.error}`);
    assert.ok(created.record.recordId, "UUID recordId must be assigned");
    assert.equal(created.record.version, 1);
    assert.equal(created.record.sourceKey, tc.sourceKey);
    assert.ok(created.record.createdAt);
    assert.ok(created.record.updatedAt);
    assert.equal(created.record.archivedAt, null);

    // 2. Re-read via getRecord
    const fetched = env.invokeDoPost({
      token: env.token,
      action: "getRecord",
      sourceKey: tc.sourceKey,
      recordId: created.record.recordId,
    });
    assert.equal(fetched.ok, true);
    assert.equal(fetched.record.recordId, created.record.recordId);

    // 3. Update with matching expectedVersion
    const updated = env.invokeDoPost({
      token: env.token,
      action: "updateRecord",
      sourceKey: tc.sourceKey,
      recordId: created.record.recordId,
      expectedVersion: 1,
      operationId: `op-update-${tc.sourceKey}`,
      data: tc.updateData,
    });
    assert.equal(updated.ok, true, `Update failed for ${tc.sourceKey}: ${updated.error}`);
    assert.equal(updated.record.version, 2);
    assert.equal(updated.record.data[tc.verifyField], tc.verifyUpdatedValue);

    // 4. Archive (soft-delete via _LB_RECORD_META without breaking sheet rows/formulas)
    const archived = env.invokeDoPost({
      token: env.token,
      action: "archiveRecord",
      sourceKey: tc.sourceKey,
      recordId: created.record.recordId,
      expectedVersion: 2,
      operationId: `op-archive-${tc.sourceKey}`,
    });
    assert.equal(archived.ok, true);
    assert.equal(archived.record.version, 3);
    assert.ok(archived.record.archivedAt);

    // Hidden from default listRecords, visible with includeArchived: true
    const listDefault = env.invokeDoPost({ token: env.token, action: "listRecords", sourceKey: tc.sourceKey });
    assert.ok(!listDefault.records.some((r) => r.recordId === created.record.recordId));

    const listWithArchived = env.invokeDoPost({
      token: env.token,
      action: "listRecords",
      sourceKey: tc.sourceKey,
      includeArchived: true,
    });
    assert.ok(listWithArchived.records.some((r) => r.recordId === created.record.recordId));

    // 5. Restore
    const restored = env.invokeDoPost({
      token: env.token,
      action: "restoreRecord",
      sourceKey: tc.sourceKey,
      recordId: created.record.recordId,
      expectedVersion: 3,
      operationId: `op-restore-${tc.sourceKey}`,
    });
    assert.equal(restored.ok, true);
    assert.equal(restored.record.version, 4);
    assert.equal(restored.record.archivedAt, null);

    const listAfterRestore = env.invokeDoPost({ token: env.token, action: "listRecords", sourceKey: tc.sourceKey });
    assert.ok(listAfterRestore.records.some((r) => r.recordId === created.record.recordId));
  }

  // CRITICAL: Every single formula cell across ALL spreadsheets must be 100% untouched byte-for-byte!
  const formulasAfter = env.snapshotAllFormulas();
  assert.deepEqual(formulasAfter, formulasBefore, "Formula cells must NEVER be damaged by CRUD operations");

  // Date & number formats preserved on appended rows
  const expSheet = env.spreadsheets.get("MOCK_FINANCE_SS").getSheetByName("지출 내역");
  assert.equal(expSheet.getRange(3, 1).getNumberFormat(), "yyyy-mm-dd");
  assert.equal(expSheet.getRange(3, 5).getNumberFormat(), "#,##0");
  assert.equal(typeof expSheet.getRange(3, 5).getValue(), "number");

  // Attempting to write a formula column directly MUST be rejected
  const formulaAttack = env.invokeDoPost({
    token: env.token,
    action: "createRecord",
    sourceKey: "health.workouts",
    data: { date: "2027-01-04", exerciseName: "런지", totalVolumeKg: 9999 },
  });
  assert.equal(formulaAttack.ok, false);
  assert.equal(formulaAttack.code, "FORMULA_FIELD_PROTECTED");
});

test("Idempotency (operationId), concurrent conflict (409), LockService contention, and batchWrite partial/atomic recovery", () => {
  const env = createIsolatedMockEcosystem();

  // 1. Duplicate operationId replay creates only ONE row
  const opId = "op-idem-expense-001";
  const r1 = env.invokeDoPost({
    token: env.token,
    action: "createRecord",
    sourceKey: "finance.expenses",
    operationId: opId,
    data: { date: "2027-01-04", merchant: "중복방지 카페", amount: 6500, budgetCategory: "식비" },
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.idempotentReplay, false);

  const r2 = env.invokeDoPost({
    token: env.token,
    action: "createRecord",
    sourceKey: "finance.expenses",
    operationId: opId,
    data: { date: "2027-01-04", merchant: "중복방지 카페", amount: 6500, budgetCategory: "식비" },
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.idempotentReplay, true);
  assert.equal(r2.record.recordId, r1.record.recordId);

  const allExp = env.invokeDoPost({ token: env.token, action: "listRecords", sourceKey: "finance.expenses" });
  const matches = allExp.records.filter((r) => r.data.merchant === "중복방지 카페");
  assert.equal(matches.length, 1, "Idempotent replay must NOT insert duplicate rows");

  // 2. Concurrent edit conflict detection (expectedVersion mismatch -> 409 CONFLICT)
  const upd1 = env.invokeDoPost({
    token: env.token,
    action: "updateRecord",
    sourceKey: "finance.expenses",
    recordId: r1.record.recordId,
    expectedVersion: 1,
    data: { amount: 7000 },
  });
  assert.equal(upd1.ok, true);
  assert.equal(upd1.record.version, 2);

  const staleUpd = env.invokeDoPost({
    token: env.token,
    action: "updateRecord",
    sourceKey: "finance.expenses",
    recordId: r1.record.recordId,
    expectedVersion: 1, // stale!
    data: { amount: 99999 },
  });
  assert.equal(staleUpd.ok, false);
  assert.equal(staleUpd.code, "CONFLICT");
  assert.equal(staleUpd.status, 409);
  assert.equal(staleUpd.conflict, true);
  assert.equal(staleUpd.currentVersion, 2);
  assert.equal(staleUpd.currentRecord.data.amount, 7000);

  // 3. LockService contention -> LOCK_TIMEOUT (503)
  env.lockState.forceContention = true;
  const lockedRes = env.invokeDoPost({
    token: env.token,
    action: "createRecord",
    sourceKey: "finance.expenses",
    data: { date: "2027-01-05", merchant: "잠금 테스트", amount: 1000 },
  });
  assert.equal(lockedRes.ok, false);
  assert.equal(lockedRes.code, "LOCK_TIMEOUT");
  assert.equal(lockedRes.status, 503);
  env.lockState.forceContention = false;
  assert.ok(env.lockState.acquisitions > 0, "LockService must be acquired on writes");

  // 4. batchWrite partial failure recovery (atomic: false)
  const partialBatch = env.invokeDoPost({
    token: env.token,
    action: "batchWrite",
    atomic: false,
    operations: [
      { op: "create", sourceKey: "finance.expenses", operationId: "bw-ok-1", data: { date: "2027-01-05", merchant: "배치성공", amount: 3000 } },
      { op: "update", sourceKey: "finance.expenses", operationId: "bw-fail-2", recordId: r1.record.recordId, expectedVersion: 1, data: { amount: 8888 } },
    ],
  });
  assert.equal(partialBatch.status, "PARTIAL_SUCCESS");
  assert.equal(partialBatch.succeededCount, 1);
  assert.equal(partialBatch.failedCount, 1);
  assert.equal(partialBatch.results[0].ok, true);
  assert.equal(partialBatch.results[1].ok, false);
  assert.equal(partialBatch.results[1].code, "CONFLICT");

  // 5. batchWrite atomic rollback (atomic: true)
  const atomicBatch = env.invokeDoPost({
    token: env.token,
    action: "batchWrite",
    atomic: true,
    operations: [
      { op: "create", sourceKey: "finance.expenses", operationId: "bw-atom-1", data: { date: "2027-01-06", merchant: "원자적롤백대상", amount: 4000 } },
      { op: "create", sourceKey: "mandalart2026.heatmap", operationId: "bw-atom-2", data: { label: "불가" } },
    ],
  });
  assert.equal(atomicBatch.ok, false);
  assert.equal(atomicBatch.rolledBackCount, 1);
  const expAfterRollback = env.invokeDoPost({ token: env.token, action: "listRecords", sourceKey: "finance.expenses" });
  assert.ok(!expAfterRollback.records.some((r) => r.data.merchant === "원자적롤백대상"));
});

test("bootstrap, batchRead, getChanges, getDashboardSummary, getSyncStatus, and LegacyCompat work together", () => {
  const env = createIsolatedMockEcosystem();

  const boot = env.invokeDoPost({
    token: env.token,
    action: "bootstrap",
    sources: ["goals", "health.workouts", "finance.expenses", "style.wardrobe", "mandalart2026.scorecard", "mandalart2026.summary", "masterplan2027.goals"],
  });
  assert.equal(boot.ok, true);
  assert.equal(boot.status, "SYNCED");
  assert.equal(boot.capabilities.length, 12);
  assert.ok(boot.sources["health.workouts"].records.length === 2);
  assert.ok(boot.sources["mandalart2026.scorecard"].records.length === 1);
  assert.ok(boot.sources["mandalart2026.summary"].records.length === 1);
  assert.ok(boot.sources["masterplan2027.goals"].records.length >= 2);
  // Ensure spreadsheetIds are masked in public metadata
  assert.ok(!JSON.stringify(boot.registry).includes("MOCK_MAIN_SS"));

  // batchRead partial success when one source is invalid
  const bRead = env.invokeDoPost({
    token: env.token,
    action: "batchRead",
    requests: [{ sourceKey: "goals" }, { sourceKey: "nonexistent_source" }],
  });
  assert.equal(bRead.status, "PARTIAL_SUCCESS");
  assert.equal(bRead.succeededCount, 1);
  assert.equal(bRead.failedCount, 1);

  // getDashboardSummary aggregates cross-domain counts
  const dash = env.invokeDoPost({ token: env.token, action: "getDashboardSummary" });
  assert.equal(dash.ok, true);
  assert.equal(dash.summary.domains.lifeBoard.goals.total, 2);
  assert.equal(dash.summary.domains.health.workouts.total, 2);
  assert.equal(dash.summary.domains.finance.expenses.totalAmount, 25000);
  assert.equal(dash.summary.domains.style.wardrobe.total, 1);
  assert.equal(dash.summary.domains.masterplan2027.isTemplateDocument, true);

  // getChanges returns incremental cursor + modified records
  const chg = env.invokeDoPost({
    token: env.token,
    action: "getChanges",
    since: "2020-01-01T00:00:00.000Z",
    sources: ["goals", "finance.expenses"],
  });
  assert.equal(chg.ok, true);
  assert.ok(chg.count >= 3);
  assert.ok(chg.nextCursor);

  // getSyncStatus reports configured properties (boolean only, never raw secrets)
  const st = env.invokeDoPost({ token: env.token, action: "getSyncStatus" });
  assert.equal(st.ok, true);
  assert.equal(st.configuredProps.LIFE_BOARD_TOKEN, true);
  assert.ok(!JSON.stringify(st).includes(env.token));

  // Legacy compatibility modes work against the same backend
  const legRead = env.invokeDoPost({ token: env.token, mode: "read", sheet: "Goals" });
  assert.equal(legRead.ok, true);
  assert.equal(legRead.rows.length, 3); // header + 2 rows

  const legHabits = env.invokeDoPost({ token: env.token, mode: "habit_list" });
  assert.equal(legHabits.ok, true);
  assert.equal(legHabits.habits[0].name, "물 마시기");

  const legPlanner = env.invokeDoPost({ token: env.token, mode: "planner_read" });
  assert.equal(legPlanner.ok, true);
  assert.equal(legPlanner.tab, "7일 코디 플래너");

  const legCap = env.invokeDoPost({
    token: env.token,
    mode: "capture",
    requestId: "cap-legacy-001",
    rawText: "레거시 호환 캡처 테스트",
    meta: { theme: "건강", satisfaction: 5 },
  });
  assert.equal(legCap.ok, true);
  const legCapDup = env.invokeDoPost({
    token: env.token,
    mode: "capture",
    requestId: "cap-legacy-001",
    rawText: "레거시 호환 캡처 테스트",
  });
  assert.equal(legCapDup.duplicated, true);
});
