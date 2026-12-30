/**
 * Assertions for admin growth metrics helpers (pure aggregates + CSV).
 * Run: npx tsx scripts/test-admin-metrics.mjs
 */
import assert from "node:assert/strict";
import {
  cityLabelForZip,
  countDelta,
  fillDailyLeadTotals,
  leadDailyBySourceToCsv,
  mergeLeadSourceCounts,
  metricsWindowBounds,
  normalizeLeadSourceKey,
  normalizeMetricsWindowDays,
  sourcePageLabel,
  summarizeLeadCities,
} from "../src/lib/admin-metrics.ts";

assert.equal(normalizeMetricsWindowDays(7), 7);
assert.equal(normalizeMetricsWindowDays(30), 30);
assert.equal(normalizeMetricsWindowDays(90), 90);
assert.equal(normalizeMetricsWindowDays(14), 30);
assert.equal(normalizeMetricsWindowDays("90"), 90);
assert.equal(normalizeMetricsWindowDays("nope"), 30);

const bounds = metricsWindowBounds(7, "2026-03-10");
assert.equal(bounds.endDay, "2026-03-10");
assert.equal(bounds.startDay, "2026-03-04");
assert.equal(bounds.previousEndDay, "2026-03-03");
assert.equal(bounds.previousStartDay, "2026-02-25");

const up = countDelta(12, 8);
assert.equal(up.delta, 4);
assert.equal(up.pctChange, 0.5);

const flat = countDelta(0, 0);
assert.equal(flat.delta, 0);
assert.equal(flat.pctChange, null);

const fromZero = countDelta(5, 0);
assert.equal(fromZero.delta, 5);
assert.equal(fromZero.pctChange, null);

assert.equal(normalizeLeadSourceKey(null), "unknown");
assert.equal(normalizeLeadSourceKey(""), "unknown");
assert.equal(normalizeLeadSourceKey("diagnose"), "diagnose");
assert.equal(normalizeLeadSourceKey("COMPARE"), "compare");
assert.equal(normalizeLeadSourceKey("weird"), "other");

assert.equal(sourcePageLabel("diagnose"), "Door diagnoser");
assert.equal(sourcePageLabel("estimator"), "Cost estimator");
assert.equal(sourcePageLabel("error-codes"), "Opener error codes");
assert.equal(sourcePageLabel("repair-replace"), "Repair or replace");
assert.equal(sourcePageLabel("reminder"), "Seasonal reminders");
assert.equal(sourcePageLabel("zip"), "ZIP finder");
assert.equal(normalizeLeadSourceKey("estimator"), "estimator");
assert.equal(normalizeLeadSourceKey("repair-replace"), "repair-replace");
assert.equal(normalizeLeadSourceKey("error-codes"), "error-codes");
assert.equal(normalizeLeadSourceKey("zip"), "zip");
assert.equal(sourcePageLabel("unknown"), "Unknown / unset");

const merged = mergeLeadSourceCounts([
  { source: "diagnose", count: 3 },
  { source: "DIAGNOSE", count: 2 },
  { source: "unknown", count: 1 },
  { source: "", count: 4 },
  { source: "weird", count: 1 },
]);
assert.deepEqual(
  merged.find((r) => r.source === "diagnose"),
  { source: "diagnose", count: 5 },
);
assert.deepEqual(
  merged.find((r) => r.source === "unknown"),
  { source: "unknown", count: 5 },
);
assert.deepEqual(
  merged.find((r) => r.source === "other"),
  { source: "other", count: 1 },
);

const cities = summarizeLeadCities(
  [
    { zip: "48201", count: 4 }, // detroit
    { zip: "48202", count: 2 }, // detroit
    { zip: "49503", count: 3 }, // grand-rapids
    { zip: "00000", count: 1 },
  ],
  10,
);
assert.ok(cities[0].count >= cities[1].count);
assert.equal(
  cities.find((c) => c.label === "Detroit")?.count,
  6,
);
assert.equal(
  cities.find((c) => c.label === "Grand Rapids")?.count,
  3,
);
assert.ok(cityLabelForZip("48201").includes("Detroit"));

const filled = fillDailyLeadTotals("2026-01-01", "2026-01-03", [
  { day: "2026-01-02", count: 4 },
]);
assert.deepEqual(filled, [
  { day: "2026-01-01", count: 0 },
  { day: "2026-01-02", count: 4 },
  { day: "2026-01-03", count: 0 },
]);

const csv = leadDailyBySourceToCsv([
  { day: "2026-01-02", source: "compare", count: 1 },
  { day: "2026-01-01", source: "diagnose", count: 2 },
  { day: "2026-01-01", source: 'odd,"quote"', count: 1 },
]);
assert.ok(csv.startsWith("day,source,count\n"));
assert.ok(csv.includes("2026-01-01,diagnose,2\n"));
assert.ok(csv.includes('2026-01-01,"odd,""quote""",1\n'));
assert.ok(csv.includes("2026-01-02,compare,1\n"));

console.log("test-admin-metrics: ok");
