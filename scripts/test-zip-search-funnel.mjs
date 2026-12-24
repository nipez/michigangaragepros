/**
 * Assertions for ZIP search funnel aggregation + rate limiting.
 * Run: npx tsx scripts/test-zip-search-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  ZIP_SEARCH_FUNNEL_RATE_LIMIT_MAX,
  consumeZipSearchFunnelRateLimit,
  emptyZipSearchFunnelTotals,
  isZipSearchFunnelEvent,
  resetZipSearchFunnelRateLimitForTests,
  summarizeZipSearchFunnelRows,
  withZipSearchFunnelRates,
  zipSearchFunnelRate,
} from "../src/lib/zip-search-funnel.ts";

assert.equal(isZipSearchFunnelEvent("search"), true);
assert.equal(isZipSearchFunnelEvent("results"), true);
assert.equal(isZipSearchFunnelEvent("no_match"), true);
assert.equal(isZipSearchFunnelEvent("cta"), true);
assert.equal(isZipSearchFunnelEvent("submit"), false);
assert.equal(isZipSearchFunnelEvent(""), false);
assert.equal(isZipSearchFunnelEvent("SEARCH"), false);

assert.equal(zipSearchFunnelRate(1, 0), null);
assert.equal(zipSearchFunnelRate(1, 4), 0.25);

const empty = emptyZipSearchFunnelTotals();
assert.deepEqual(empty, {
  searches: 0,
  results: 0,
  noMatch: 0,
  ctas: 0,
});
empty.searches = 9;
assert.equal(emptyZipSearchFunnelTotals().searches, 0);

const rates = withZipSearchFunnelRates({
  searches: 100,
  results: 70,
  noMatch: 30,
  ctas: 14,
});
assert.equal(rates.searchToResultsRate, 0.7);
assert.equal(rates.searchToNoMatchRate, 0.3);
assert.equal(rates.resultsToCtaRate, 0.2);
assert.equal(rates.searchToCtaRate, 0.14);

const totals = summarizeZipSearchFunnelRows([
  { searches: 50, results: 40, no_match: 10, ctas: 8 },
  { searches: 10, results: 7, no_match: 3, ctas: 1 },
]);
assert.equal(totals.searches, 60);
assert.equal(totals.results, 47);
assert.equal(totals.noMatch, 13);
assert.equal(totals.ctas, 9);

resetZipSearchFunnelRateLimitForTests();
const ip = "test-zip-search-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < ZIP_SEARCH_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeZipSearchFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeZipSearchFunnelRateLimit(ip, t0 + ZIP_SEARCH_FUNNEL_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeZipSearchFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-zip-search-funnel: ok");
