/**
 * Assertions for badge stats aggregation helpers (privacy-light counters).
 * Run: npx tsx scripts/test-badge-stats.mjs
 */
import assert from "node:assert/strict";
import {
  BADGE_STATS_RATE_LIMIT_MAX,
  consumeBadgeStatsRateLimit,
  emptyBadgeStatTotals,
  isBadgeStatEvent,
  rate,
  resetBadgeStatsRateLimitForTests,
  summarizeBadgeStatRows,
} from "../src/lib/badge-stats.ts";

assert.equal(isBadgeStatEvent("impression"), true);
assert.equal(isBadgeStatEvent("click"), true);
assert.equal(isBadgeStatEvent("view"), false);
assert.equal(isBadgeStatEvent(""), false);

assert.equal(rate(1, 0), null);
assert.equal(rate(1, 4), 0.25);
assert.equal(rate(0, 10), 0);

const empty = emptyBadgeStatTotals();
assert.deepEqual(empty, { impressions: 0, clicks: 0 });
empty.impressions = 9;
assert.equal(emptyBadgeStatTotals().impressions, 0);

const totals = summarizeBadgeStatRows([
  { impressions: 50, clicks: 4 },
  { impressions: 10, clicks: 1 },
]);
assert.equal(totals.impressions, 60);
assert.equal(totals.clicks, 5);

resetBadgeStatsRateLimitForTests();
const ip = "badge-test-ip";
const t0 = 2_000_000;
for (let i = 0; i < BADGE_STATS_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeBadgeStatsRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeBadgeStatsRateLimit(ip, t0 + BADGE_STATS_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeBadgeStatsRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-badge-stats: ok");
