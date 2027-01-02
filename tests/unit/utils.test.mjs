import test from "node:test";
import assert from "node:assert/strict";
import {
  addDaysToDateStr,
  esc,
  formatCurrency,
  formatDate,
  formatMinutes,
  formatNumber,
  localDateStr,
  offsetTodayStr,
  planYearFor,
  resolveAppPath,
} from "../../js/utils.js";

test("localDateStr respects Asia/Seoul across UTC midnight boundary (STEP 01 TM-09 regression)", () => {
  // 2027-01-02T16:30:00Z is 2027-01-03 01:30:00 KST (UTC would wrongly return 2027-01-02)
  const boundaryUtc = new Date("2027-01-02T16:30:00Z");
  assert.equal(localDateStr(boundaryUtc, "Asia/Seoul"), "2027-01-03");
  assert.equal(localDateStr(boundaryUtc, "UTC"), "2027-01-02");
  assert.equal(offsetTodayStr(-1, "Asia/Seoul", boundaryUtc), "2027-01-02");
  assert.equal(offsetTodayStr(1, "Asia/Seoul", boundaryUtc), "2027-01-04");
});

test("addDaysToDateStr handles month and leap-year boundaries", () => {
  assert.equal(addDaysToDateStr("2027-01-31", 1), "2027-02-01");
  assert.equal(addDaysToDateStr("2028-02-28", 1), "2028-02-29");
  assert.equal(addDaysToDateStr("2027-01-01", -1), "2026-12-31");
});

test("formatDate supports all configured formats", () => {
  assert.equal(formatDate("2027-01-02", { dateFormat: "YYYY-MM-DD" }), "2027-01-02");
  assert.equal(formatDate("2027-01-02", { dateFormat: "YYYY.MM.DD" }), "2027.01.02");
  assert.equal(formatDate("2027-01-02", { dateFormat: "YYYY/MM/DD" }), "2027/01/02");
  assert.equal(formatDate("2027-01-02", { dateFormat: "KO_LONG" }), "2027년 1월 2일");
});

test("formatMinutes, formatNumber, formatCurrency format properly", () => {
  assert.equal(formatMinutes(0), "0분");
  assert.equal(formatMinutes(45), "45분");
  assert.equal(formatMinutes(60), "1시간");
  assert.equal(formatMinutes(95), "1시간 35분");
  assert.equal(formatNumber(12345.6, { locale: "ko-KR" }), "12,345.6");
  assert.match(formatCurrency(1250000, { currency: "KRW", locale: "ko-KR" }), /1,250,000/);
  assert.match(formatCurrency(99.5, { currency: "USD", locale: "en-US" }), /\$99\.50/);
});

test("planYearFor rolls over in November", () => {
  assert.equal(planYearFor("2026-10-31"), "2026");
  assert.equal(planYearFor("2026-11-01"), "2027");
  assert.equal(planYearFor("2027-01-02"), "2027");
});

test("resolveAppPath preserves GitHub Pages project subpath", () => {
  const base = "https://meaningzs.github.io/lb-2027-fee04c3530c1/index.html";
  assert.equal(
    resolveAppPath("./widget.html", base),
    "https://meaningzs.github.io/lb-2027-fee04c3530c1/widget.html"
  );
  assert.equal(
    resolveAppPath("./sw.js", base),
    "https://meaningzs.github.io/lb-2027-fee04c3530c1/sw.js"
  );
});

test("esc escapes HTML entities safely", () => {
  assert.equal(esc(`<script>"a"&'b'</script>`), "&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;");
});
