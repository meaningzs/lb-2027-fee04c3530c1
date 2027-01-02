import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCaptureForm,
  validateConfigForm,
  validateDailyLogForm,
  validateGoalEditForm,
  validateImageFile,
  validatePhotoForm,
  validatePreferencesForm,
} from "../../js/validation.js";

test("validateConfigForm validates HTTPS Apps Script URL and token", () => {
  assert.equal(validateConfigForm({ apiUrl: "", token: "" }).valid, false);
  assert.equal(validateConfigForm({ apiUrl: "ftp://bad.example.com", token: "secret123" }).valid, false);
  assert.equal(validateConfigForm({ apiUrl: "https://script.google.com/macros/s/abc/exec", token: "12" }).valid, false);
  assert.equal(validateConfigForm({ apiUrl: "https://script.google.com/macros/s/abc/exec", token: "valid-token" }).valid, true);
  assert.equal(validateConfigForm({ apiUrl: "http://127.0.0.1:8787/exec", token: "local-test" }).valid, true);
});

test("validateCaptureForm rejects empty text and out-of-range durations", () => {
  assert.equal(validateCaptureForm({ text: "   " }).valid, false);
  assert.equal(validateCaptureForm({ text: "산책", durationMin: 2000 }).valid, false);
  assert.equal(validateCaptureForm({ text: "산책", time: "25:99" }).valid, false);
  assert.equal(validateCaptureForm({ text: "산책", durationMin: 30, date: "2027-01-02", time: "09:30", satisfaction: 5 }).valid, true);
});

test("validateGoalEditForm and validateDailyLogForm enforce bounds", () => {
  assert.equal(validateGoalEditForm({ initialGoal: "", targetCount: 10 }).valid, false);
  assert.equal(validateGoalEditForm({ initialGoal: "목표", targetCount: 0 }).valid, false);
  assert.equal(validateGoalEditForm({ initialGoal: "목표", targetCount: 12 }).valid, true);

  assert.equal(validateDailyLogForm({ date: "2027-02-30", oneLine: "감사" }).valid, false);
  assert.equal(validateDailyLogForm({ date: "2027-01-02", oneLine: "" }).valid, false);
  assert.equal(validateDailyLogForm({ date: "2027-01-02", oneLine: "오늘도 감사" }).valid, true);
});

test("validatePhotoForm, validateImageFile, and validatePreferencesForm work", () => {
  assert.equal(validatePhotoForm({ url: "" }).valid, true);
  assert.equal(validatePhotoForm({ url: "javascript:alert(1)" }).valid, false);
  assert.equal(validatePhotoForm({ url: "https://example.com/a.jpg" }).valid, true);

  assert.notEqual(validateImageFile({ type: "application/pdf", size: 1024 }), null);
  assert.notEqual(validateImageFile({ type: "image/jpeg", size: 20 * 1024 * 1024 }), null);
  assert.equal(validateImageFile({ type: "image/png", size: 512 * 1024 }), null);

  assert.equal(validatePreferencesForm({ timezone: "Asia/Seoul", currency: "KRW", dateFormat: "YYYY-MM-DD" }).valid, true);
  assert.equal(validatePreferencesForm({ timezone: "Mars/Olympus", currency: "KRW", dateFormat: "YYYY-MM-DD" }).valid, false);
});
