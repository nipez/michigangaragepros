/**
 * Lightweight assertions for lead responsiveness metric math and
 * routing tiebreak helpers. Does not hit D1.
 *
 * Run: npx tsx scripts/test-responsiveness.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  RESPONSIVENESS_MIN_SAMPLE,
  RESPONSIVENESS_PUBLIC_RATE_FLOOR,
  RESPONSIVENESS_WINDOW_DAYS,
  compareResponsivenessTiebreak,
  computeResponsivenessMetrics,
  earliestTimestamp,
  emptyResponsivenessMetrics,
  firstResponseAt,
  formatPublicResponseLabel,
  formatPublicResponseRateLabel,
  formatResponsivenessAdminSummary,
  friendlyResponseHours,
  hoursBetween,
  manageResponsivenessNudge,
  median,
  parseDbDateMs,
  publicResponsivenessBadge,
  respondedBeforeFallback,
  responsivenessTiebreakScore,
} from "../src/lib/responsiveness.ts";

// --- Constants ---
assert.equal(RESPONSIVENESS_WINDOW_DAYS, 90);
assert.equal(RESPONSIVENESS_MIN_SAMPLE, 3);
assert.equal(RESPONSIVENESS_PUBLIC_RATE_FLOOR, 0.7);

// --- Date / hours helpers ---
assert.ok(parseDbDateMs("2026-01-01 12:00:00") !== null);
assert.ok(parseDbDateMs("2026-01-01T12:00:00Z") !== null);
assert.equal(parseDbDateMs(""), null);
assert.equal(parseDbDateMs(null), null);

assert.equal(hoursBetween("2026-01-01 10:00:00", "2026-01-01 12:00:00"), 2);
assert.equal(hoursBetween("2026-01-01 10:00:00", "2026-01-02 10:00:00"), 24);
assert.equal(hoursBetween("2026-01-01 12:00:00", "2026-01-01 10:00:00"), null);
assert.equal(hoursBetween("2026-01-01 10:00:00", null), null);

assert.equal(
  earliestTimestamp(
    "2026-01-01 12:00:00",
    "2026-01-01 10:00:00",
    null,
    "2026-01-01 11:00:00",
  ),
  "2026-01-01 10:00:00",
);

// --- Median ---
assert.equal(median([]), null);
assert.equal(median([3]), 3);
assert.equal(median([1, 3]), 2);
assert.equal(median([1, 2, 3]), 2);
assert.equal(median([4, 1, 3, 2]), 2.5);

// --- Friendly hours / labels ---
assert.equal(friendlyResponseHours(0.4), 1);
assert.equal(friendlyResponseHours(1), 1);
assert.equal(friendlyResponseHours(1.1), 2);
assert.equal(friendlyResponseHours(7.2), 8);
assert.equal(formatPublicResponseLabel(1), "Typically responds within 1 hour");
assert.equal(formatPublicResponseLabel(4), "Typically responds within 4 hours");
assert.equal(formatPublicResponseRateLabel(0.9), "Responds to 90% of requests");
assert.equal(formatPublicResponseRateLabel(0.5), null);

// --- Empty metrics ---
const empty = emptyResponsivenessMetrics();
assert.equal(empty.sampleSize, 0);
assert.equal(empty.qualifiesForPublic, false);
assert.equal(publicResponsivenessBadge(empty), null);

// --- First response / before fallback ---
assert.equal(
  firstResponseAt({
    routedAt: "2026-01-01 10:00:00",
    firstViewedAt: "2026-01-01 12:00:00",
    firstActedAt: "2026-01-01 13:00:00",
    quoteRespondedAt: "2026-01-01 11:00:00",
    companyMessagedAt: null,
  }),
  "2026-01-01 11:00:00",
);

assert.equal(
  respondedBeforeFallback({
    routedAt: "2026-01-01 10:00:00",
    firstViewedAt: "2026-01-01 11:00:00",
    firstActedAt: null,
    fallbackAt: "2026-01-02 10:00:00",
  }),
  true,
);
assert.equal(
  respondedBeforeFallback({
    routedAt: "2026-01-01 10:00:00",
    firstViewedAt: "2026-01-02 12:00:00",
    firstActedAt: null,
    fallbackAt: "2026-01-02 10:00:00",
  }),
  false,
);
assert.equal(
  respondedBeforeFallback({
    routedAt: "2026-01-01 10:00:00",
    reason: "fallback",
    firstViewedAt: null,
    firstActedAt: "2026-01-01 12:00:00",
    fallbackAt: "2026-01-01 10:00:00",
  }),
  true,
);
assert.equal(
  respondedBeforeFallback({
    routedAt: "2026-01-01 10:00:00",
    firstViewedAt: null,
    firstActedAt: null,
    fallbackAt: null,
  }),
  false,
);

// --- Metric computation ---
function sample(routedAt, firstAt, extras = {}) {
  return {
    routedAt,
    firstViewedAt: firstAt,
    firstActedAt: firstAt,
    ...extras,
  };
}

const underSample = computeResponsivenessMetrics([
  sample("2026-01-01 10:00:00", "2026-01-01 11:00:00"),
  sample("2026-01-02 10:00:00", "2026-01-02 12:00:00"),
]);
assert.equal(underSample.sampleSize, 2);
assert.equal(underSample.respondedCount, 2);
assert.equal(underSample.medianHoursToAction, 1.5);
assert.equal(underSample.qualifiesForPublic, false);
assert.equal(publicResponsivenessBadge(underSample), null);

const acted = [
  sample("2026-01-01 10:00:00", "2026-01-01 11:00:00"), // 1h
  sample("2026-01-02 10:00:00", "2026-01-02 12:00:00"), // 2h
  sample("2026-01-03 10:00:00", "2026-01-03 14:00:00"), // 4h
];
const full = computeResponsivenessMetrics(acted);
assert.equal(full.sampleSize, 3);
assert.equal(full.respondedCount, 3);
assert.equal(full.actedCount, 3);
assert.equal(full.medianHoursToAction, 2);
assert.equal(full.responseRate, 1);
assert.equal(full.qualifiesForPublic, true);
const badge = publicResponsivenessBadge(full);
assert.ok(badge);
assert.equal(badge.label, "Typically responds within 2 hours");
assert.equal(badge.withinHours, 2);
assert.equal(badge.rateLabel, "Responds to 100% of requests");

// Late response after fallback counts against response rate.
const mixed = computeResponsivenessMetrics([
  sample("2026-01-01 10:00:00", "2026-01-01 11:00:00"),
  sample("2026-01-02 10:00:00", "2026-01-02 12:00:00"),
  sample("2026-01-03 10:00:00", "2026-01-04 12:00:00", {
    fallbackAt: "2026-01-04 10:00:00",
  }),
]);
assert.equal(mixed.sampleSize, 3);
assert.equal(mixed.respondedCount, 2);
assert.ok(Math.abs(mixed.responseRate - 2 / 3) < 1e-9);
assert.equal(mixed.qualifiesForPublic, false); // respondedCount < 3

// View-ack alone counts; quote/message also count via earliest.
const viaQuote = computeResponsivenessMetrics([
  {
    routedAt: "2026-01-01 10:00:00",
    firstViewedAt: null,
    firstActedAt: null,
    quoteRespondedAt: "2026-01-01 11:00:00",
  },
  {
    routedAt: "2026-01-02 10:00:00",
    firstViewedAt: null,
    firstActedAt: null,
    companyMessagedAt: "2026-01-02 12:00:00",
  },
  {
    routedAt: "2026-01-03 10:00:00",
    firstViewedAt: "2026-01-03 10:30:00",
    firstActedAt: null,
  },
]);
assert.equal(viaQuote.sampleSize, 3);
assert.equal(viaQuote.respondedCount, 3);
assert.equal(viaQuote.medianHoursToAction, 1);
assert.equal(viaQuote.qualifiesForPublic, true);

// Still-new-only never qualifies.
const allNew = computeResponsivenessMetrics([
  sample("2026-01-01 10:00:00", null),
  sample("2026-01-02 10:00:00", null),
  sample("2026-01-03 10:00:00", null),
]);
assert.equal(allNew.respondedCount, 0);
assert.equal(allNew.qualifiesForPublic, false);
assert.equal(publicResponsivenessBadge(allNew), null);

// Slow but high rate → rate badge preferred when time > 24h.
const slowHighRate = computeResponsivenessMetrics([
  sample("2026-01-01 10:00:00", "2026-01-02 12:00:00"), // 26h
  sample("2026-01-02 10:00:00", "2026-01-03 14:00:00"), // 28h
  sample("2026-01-03 10:00:00", "2026-01-04 16:00:00"), // 30h
]);
assert.equal(slowHighRate.qualifiesForPublic, true);
const slowBadge = publicResponsivenessBadge(slowHighRate);
assert.ok(slowBadge);
assert.equal(slowBadge.label, "Responds to 100% of requests");

// --- Admin / manage copy ---
const admin = formatResponsivenessAdminSummary(full);
assert.match(admin.summary, /median 2h/);
assert.match(admin.summary, /100% respond/);
assert.match(admin.summary, /n=3/);
assert.equal(admin.publicLabel, "Typically responds within 2 hours");

const nudgeLow = manageResponsivenessNudge(underSample);
assert.match(nudgeLow, /Respond to/);
assert.match(nudgeLow, /badge/);
const nudgeGood = manageResponsivenessNudge(full);
assert.match(nudgeGood, /Typically responds within 2 hours/);

// --- Tiebreak scores ---
assert.equal(responsivenessTiebreakScore(null), 0);
assert.equal(responsivenessTiebreakScore(underSample), 0);
assert.ok(responsivenessTiebreakScore(full) > 0);

const slowButQualified = computeResponsivenessMetrics([
  sample("2026-01-01 10:00:00", "2026-01-02 10:00:00"), // 24h
  sample("2026-01-02 10:00:00", "2026-01-03 10:00:00"),
  sample("2026-01-03 10:00:00", "2026-01-04 10:00:00"),
  sample("2026-01-04 10:00:00", null), // no response
]);
// 3 of 4 responded → rate 0.75, qualifies (respondedCount >= 3, sample >= 3)
assert.equal(slowButQualified.respondedCount, 3);
assert.equal(slowButQualified.qualifiesForPublic, true);
assert.ok(
  responsivenessTiebreakScore(full) > responsivenessTiebreakScore(slowButQualified),
  "higher response rate / faster median should outrank slower peer",
);
assert.ok(compareResponsivenessTiebreak(full, slowButQualified) < 0);
assert.ok(compareResponsivenessTiebreak(full, underSample) < 0);
assert.equal(compareResponsivenessTiebreak(underSample, empty), 0);

// --- Migration 0043 present ---
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration = readFileSync(
  join(root, "migrations/0043_company_responsiveness_summary.sql"),
  "utf8",
);
assert.match(migration, /company_responsiveness_summary/);
assert.match(migration, /median_hours_to_response/);
assert.match(migration, /response_rate/);
assert.match(migration, /public_label/);

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
assert.equal(
  pkg.scripts["test:responsiveness"],
  "npx tsx scripts/test-responsiveness.mjs",
);

console.log("test-responsiveness: ok");
