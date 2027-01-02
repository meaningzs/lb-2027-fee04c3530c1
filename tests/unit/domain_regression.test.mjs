import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { grassHtml, last7Counts } from "../../components/calendar.js";
import { radarHtml } from "../../components/charts.js";
import { weeklyTimeReport } from "../../modules/insights/index.js";
import { buildMonthlyPostersData } from "../../modules/yearbook/index.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("last7Counts uses KST timezone rather than UTC toISOString (STEP 01 TM-09)", () => {
  // 2027-01-02T16:30:00Z => 2027-01-03 01:30 KST
  const now = new Date("2027-01-02T16:30:00Z");
  const seen = [];
  last7Counts((ds) => {
    seen.push(ds);
    return 1;
  }, "Asia/Seoul", now);
  assert.equal(seen.length, 7);
  assert.equal(seen[0], "2026-12-28");
  assert.equal(seen[6], "2027-01-03");
});

test("grassHtml renders 365 days for 2027 starting at 2027-01-01 in KST", () => {
  const html = grassHtml(
    {
      prefs: { timezone: "Asia/Seoul" },
      cache: {
        Activities: [{ Date: "2027-01-01" }],
        Emotions: [{ Date: "2027-01-01" }],
      },
    },
    new Date("2027-01-02T01:00:00+09:00")
  );
  assert.ok(html.includes('title="2027-01-01 2건"'));
  assert.ok(html.includes('title="2027-12-31 0건"'));
});

test("radarHtml uses non-clipping viewBox and anchors for Mandalart label (STEP 01 TM-07)", () => {
  const html = radarHtml({
    cache: { Goals: [{ Progress: 60 }], Emotions: [{}, {}] },
    habitState: { history: [{ status: "달성" }] },
  });
  assert.ok(html.includes('viewBox="0 0 240 168"'));
  assert.ok(html.includes('text-anchor="end"'));
  assert.ok(html.includes("Mandalart 60"));
});

test("buildMonthlyPostersData filters emotions by selected yearbookYear (STEP 01 TM-08)", () => {
  const emotions = [
    { Date: "2026-01-15", MoodAfter: "평온", Satisfaction: 4 },
    { Date: "2027-01-02", MoodAfter: "행복", Satisfaction: 5 },
  ];
  const posters2027 = buildMonthlyPostersData(emotions, "2027");
  assert.equal(posters2027[0].count, 1);
  assert.equal(posters2027[0].score, "5.0");
  assert.deepEqual(posters2027[0].keywords, ["행복"]);

  const posters2026 = buildMonthlyPostersData(emotions, "2026");
  assert.equal(posters2026[0].count, 1);
  assert.equal(posters2026[0].score, "4.0");
});

test("weeklyTimeReport aggregates only completed non-mood activities within 7 days", () => {
  const acts = [
    { Date: "2027-01-02", Status: "completed", Action: "논문 읽기", Theme: "직업", DurationMin: 45 },
    { Date: "2027-01-01", Status: "completed", Action: "[감정 체크인] 기분", Theme: "내면", DurationMin: 10 },
    { Date: "2026-12-20", Status: "completed", Action: "오래된 활동", Theme: "건강", DurationMin: 60 },
    { Date: "2027-01-02", Status: "planned", Action: "예정 활동", Theme: "건강", DurationMin: 30 },
  ];
  const rep = weeklyTimeReport(acts, "2027-01-02");
  assert.equal(rep.count, 1);
  assert.equal(rep.totalMin, 45);
  assert.equal(rep.topLabel, "직업");
});

test("sw.js precache paths exist on disk and are relative for GitHub Pages subpath compatibility", () => {
  const swText = fs.readFileSync(path.join(repoRoot, "sw.js"), "utf8");
  const matches = [...swText.matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(matches.length >= 20, "Expected modular assets in sw.js precache");
  for (const rel of matches) {
    assert.ok(rel.startsWith("./"), `Path must be relative: ${rel}`);
    if (rel === "./") continue;
    const diskPath = path.join(repoRoot, rel.slice(2));
    assert.ok(fs.existsSync(diskPath), `Missing precached file: ${rel}`);
  }
});
