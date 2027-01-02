import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_SHEETS,
  LS_CACHE,
  LS_CFG,
  LS_MIGRATION_BACKUP,
  LS_MODULES,
  LS_MOODS,
  LS_NORTH_STAR,
  LS_OFFICE_KANBAN,
  LS_PREFS,
  LS_QUEUE,
  LS_STORAGE_VERSION,
  STORAGE_SCHEMA_VERSION,
} from "../../js/config.js";
import { getRaw, loadJson, runStorageMigrations } from "../../js/storage.js";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

test("runStorageMigrations migrates legacy v2.1–v3.7 keys without data loss or token leakage", () => {
  const mem = createMemoryStorage({
    [LS_CFG]: JSON.stringify({ apiUrl: "https://script.google.com/macros/s/test/exec", token: "SUPER_SECRET_TOKEN", lastSync: "2027-01-01" }),
    [LS_CACHE]: JSON.stringify({ Goals: [{ GoalID: "G1", Theme: "건강", InitialGoal_2027: "산책" }] }),
    [LS_QUEUE]: JSON.stringify([{ rawText: "오프라인 기록", source: "PWA" }]),
    [LS_MOODS]: JSON.stringify(["😊 뿌듯·행복", "invalid_mood"]),
    [LS_NORTH_STAR]: "꾸준히 성장하기",
    [LS_OFFICE_KANBAN]: JSON.stringify([{ t: "블로그 작성", s: 2 }, { t: "", s: 0 }]),
  });

  const report1 = runStorageMigrations(mem);
  assert.equal(report1.migrated, true);
  assert.equal(report1.fromVersion, 0);
  assert.equal(report1.toVersion, STORAGE_SCHEMA_VERSION);
  assert.equal(getRaw(LS_STORAGE_VERSION, mem), String(STORAGE_SCHEMA_VERSION));

  // Existing config & secrets preserved intact in LS_CFG, NOT copied to backup metadata
  const cfg = loadJson(LS_CFG, null, mem);
  assert.equal(cfg.apiUrl, "https://script.google.com/macros/s/test/exec");
  assert.equal(cfg.token, "SUPER_SECRET_TOKEN");
  const backupRaw = getRaw(LS_MIGRATION_BACKUP, mem);
  assert.ok(backupRaw && !backupRaw.includes("SUPER_SECRET_TOKEN"));

  // Cache preserves Goals and populates all 15 sheets
  const cache = loadJson(LS_CACHE, null, mem);
  assert.equal(cache.Goals.length, 1);
  for (const sheet of ALL_SHEETS) {
    assert.ok(Array.isArray(cache[sheet]), `Expected sheet array for ${sheet}`);
  }

  // Queue normalized with requestId
  const queue = loadJson(LS_QUEUE, [], mem);
  assert.equal(queue.length, 1);
  assert.ok(queue[0].requestId);
  assert.equal(queue[0].rawText, "오프라인 기록");

  // Moods filtered cleanly, North Star untouched, Kanban cleaned
  assert.deepEqual(loadJson(LS_MOODS, [], mem), ["😊 뿌듯·행복"]);
  assert.equal(getRaw(LS_NORTH_STAR, mem), "꾸준히 성장하기");
  assert.deepEqual(loadJson(LS_OFFICE_KANBAN, [], mem), [{ t: "블로그 작성", s: 2 }]);

  // Preferences & module flags initialized
  const prefs = loadJson(LS_PREFS, null, mem);
  assert.equal(prefs.timezone, "Asia/Seoul");
  assert.equal(prefs.currency, "KRW");
  const flags = loadJson(LS_MODULES, null, mem);
  assert.equal(flags.today, true);
  assert.equal(flags.settings, true);

  // Second run is idempotent
  const report2 = runStorageMigrations(mem);
  assert.equal(report2.migrated, false);
  assert.equal(report2.steps.length, 0);
});
