/**
 * Assertions for opener error-codes funnel aggregation + rate limiting.
 * Run: npx tsx scripts/test-error-codes-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  ERROR_CODES_FUNNEL_RATE_LIMIT_MAX,
  consumeErrorCodesFunnelRateLimit,
  emptyErrorCodesFunnelTotals,
  errorCodesFunnelRate,
  isErrorCodesFunnelEvent,
  resetErrorCodesFunnelRateLimitForTests,
  summarizeErrorCodesFunnelRows,
  withErrorCodesFunnelRates,
} from "../src/lib/error-codes-funnel.ts";

assert.equal(isErrorCodesFunnelEvent("view"), true);
assert.equal(isErrorCodesFunnelEvent("lookup"), true);
assert.equal(isErrorCodesFunnelEvent("cta"), true);
assert.equal(isErrorCodesFunnelEvent("start"), false);
assert.equal(isErrorCodesFunnelEvent("complete"), false);
assert.equal(isErrorCodesFunnelEvent(""), false);
assert.equal(isErrorCodesFunnelEvent("VIEW"), false);

assert.equal(errorCodesFunnelRate(1, 0), null);
assert.equal(errorCodesFunnelRate(1, 4), 0.25);

const empty = emptyErrorCodesFunnelTotals();
assert.deepEqual(empty, { views: 0, lookups: 0, ctas: 0 });
empty.views = 9;
assert.equal(emptyErrorCodesFunnelTotals().views, 0);

const rates = withErrorCodesFunnelRates({
  views: 100,
  lookups: 40,
  ctas: 10,
});
assert.equal(rates.viewToLookupRate, 0.4);
assert.equal(rates.lookupToCtaRate, 0.25);
assert.equal(rates.viewToCtaRate, 0.1);

const totals = summarizeErrorCodesFunnelRows([
  { views: 50, lookups: 20, ctas: 5 },
  { views: 10, lookups: 4, ctas: 1 },
]);
assert.equal(totals.views, 60);
assert.equal(totals.lookups, 24);
assert.equal(totals.ctas, 6);

resetErrorCodesFunnelRateLimitForTests();
const ip = "test-error-codes-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < ERROR_CODES_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeErrorCodesFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeErrorCodesFunnelRateLimit(ip, t0 + ERROR_CODES_FUNNEL_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeErrorCodesFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-error-codes-funnel: ok");
