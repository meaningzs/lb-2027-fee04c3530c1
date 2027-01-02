import test from "node:test";
import assert from "node:assert/strict";
import {
  DATA_SOURCES,
  assertAllowedSource,
  getDataSource,
  listDataSources,
  projectReadableRecord,
  resolveLegacySheetToSourceKey,
  validateWritePayload,
} from "../../js/data-registry.js";

const REQUIRED_REGISTRY_KEYS = [
  "sourceKey",
  "spreadsheetId",
  "sheetId",
  "sheetName",
  "headerRow",
  "dataStartRow",
  "primaryKey",
  "columnMapping",
  "readableFields",
  "writableFields",
  "formulaFields",
  "schemaVersion",
  "timezone",
  "lastSyncAt",
  "enabled",
];

test("Data Source Registry defines all 15 required metadata keys and zero formula/writable overlap", () => {
  assert.ok(DATA_SOURCES.length >= 35, `Expected at least 35 registered sources, got ${DATA_SOURCES.length}`);
  const seenKeys = new Set();

  for (const src of DATA_SOURCES) {
    assert.ok(!seenKeys.has(src.sourceKey), `Duplicate sourceKey: ${src.sourceKey}`);
    seenKeys.add(src.sourceKey);

    for (const key of REQUIRED_REGISTRY_KEYS) {
      assert.ok(Object.prototype.hasOwnProperty.call(src, key), `Source ${src.sourceKey} missing required field ${key}`);
    }

    // Security invariant: formulaFields must NEVER overlap writableFields
    const formulaSet = new Set(src.formulaFields);
    for (const wf of src.writableFields) {
      assert.ok(!formulaSet.has(wf), `Formula field '${wf}' leaked into writableFields of ${src.sourceKey}`);
    }
  }
});

test("Registry covers all 15 Life Board tabs + 7 Health + 5 Finance + 2 Style + 3 Mandalart 2026 + 1 Masterplan 2027", () => {
  const expectedLifeBoard = [
    "Goals", "Activities", "Emotions", "Interests", "Projects", "Evidence",
    "Insights", "Yearbook", "Inbox", "Routing", "Sync Log", "Reflection",
    "VisionBoard", "VisionPhotos", "MeTracking",
  ];
  for (const tab of expectedLifeBoard) {
    const sk = resolveLegacySheetToSourceKey(tab);
    assert.ok(sk, `Missing legacy Life Board tab mapping: ${tab}`);
    assert.equal(getDataSource(sk).sheetName, tab);
  }

  assert.equal(listDataSources({ domain: "health" }).length, 7);
  assert.equal(listDataSources({ domain: "finance" }).length, 5);
  assert.equal(listDataSources({ domain: "style" }).length, 2);
  assert.equal(listDataSources({ domain: "mandalart_2026" }).length, 3);
  assert.equal(listDataSources({ domain: "masterplan_2027" }).length, 1);

  // Verify exact verified headerRow/dataStartRow for 2026 Mandalart scorecard
  const m26 = getDataSource("mandalart2026.scorecard");
  assert.equal(m26.headerRow, 3);
  assert.equal(m26.dataStartRow, 4);
  assert.deepEqual(m26.formulaFields, ["verdict", "score"]);

  // Legacy workout duplicate must remain disabled & readOnly
  const legacyWorkout = getDataSource("legacy.workouts_deprecated");
  assert.equal(legacyWorkout.enabled, false);
  assert.equal(legacyWorkout.readOnly, true);
});

test("Allowlist security gate blocks arbitrary sheets, disabled sources, readOnly sources, and formula fields", () => {
  assert.throws(() => assertAllowedSource("ArbitrarySheet!A1:Z10"), (e) => e.code === "FORBIDDEN_SOURCE");
  assert.throws(() => assertAllowedSource("legacy.workouts_deprecated"), (e) => e.code === "SOURCE_DISABLED");
  assert.throws(
    () => assertAllowedSource("mandalart2026.heatmap", { requireWritable: true }),
    (e) => e.code === "READ_ONLY_SOURCE"
  );

  // Formula field write attempt rejected
  assert.throws(
    () => validateWritePayload("health.workouts", { date: "2027-01-02", totalVolumeKg: 9999 }),
    (e) => e.code === "FORMULA_FIELD_PROTECTED"
  );

  // Unknown/arbitrary field write attempt rejected
  assert.throws(
    () => validateWritePayload("finance.expenses", { date: "2027-01-02", maliciousCol: "x" }),
    (e) => e.code === "FORBIDDEN_FIELD"
  );

  // Valid payload passes cleanly
  const clean = validateWritePayload("finance.expenses", { date: "2027-01-02", merchant: "카페", amount: 5500 });
  assert.deepEqual(clean, { date: "2027-01-02", merchant: "카페", amount: 5500 });

  // Readable projection strips unexpected properties
  const projected = projectReadableRecord("health.environment", {
    settingId: "ENV-1",
    linkedHabitName: "물 마시기",
    secretField: "SHOULD_DROP",
  });
  assert.equal(projected.settingId, "ENV-1");
  assert.equal(Object.prototype.hasOwnProperty.call(projected, "secretField"), false);
});
