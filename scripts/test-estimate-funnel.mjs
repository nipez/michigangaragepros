/**
 * Assertions for estimate funnel aggregation + rate limiting.
 * Run: npx tsx scripts/test-estimate-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  ESTIMATE_FUNNEL_RATE_LIMIT_MAX,
  consumeEstimateFunnelRateLimit,
  emptyEstimateFunnelTotals,
  estimateFunnelRate,
  isEstimateFunnelEvent,
  resetEstimateFunnelRateLimitForTests,
  summarizeEstimateFunnelRows,
  withEstimateFunnelRates,
} from "../src/lib/estimate-funnel.ts";

assert.equal(isEstimateFunnelEvent("start"), true);
assert.equal(isEstimateFunnelEvent("complete"), true);
assert.equal(isEstimateFunnelEvent("cta"), true);
assert.equal(isEstimateFunnelEvent("click"), false);
assert.equal(isEstimateFunnelEvent("view"), false);
assert.equal(isEstimateFunnelEvent(""), false);
assert.equal(isEstimateFunnelEvent("START"), false);

assert.equal(estimateFunnelRate(1, 0), null);
assert.equal(estimateFunnelRate(1, 4), 0.25);

const empty = emptyEstimateFunnelTotals();
assert.deepEqual(empty, { starts: 0, completes: 0, ctas: 0 });
empty.starts = 9;
assert.equal(emptyEstimateFunnelTotals().starts, 0);

const rates = withEstimateFunnelRates({
  starts: 100,
  completes: 40,
  ctas: 10,
});
assert.equal(rates.startToCompleteRate, 0.4);
assert.equal(rates.completeToCtaRate, 0.25);
assert.equal(rates.startToCtaRate, 0.1);

const totals = summarizeEstimateFunnelRows([
  { starts: 50, completes: 20, ctas: 5 },
  { starts: 10, completes: 4, ctas: 1 },
]);
assert.equal(totals.starts, 60);
assert.equal(totals.completes, 24);
assert.equal(totals.ctas, 6);

resetEstimateFunnelRateLimitForTests();
const ip = "test-estimate-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < ESTIMATE_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeEstimateFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeEstimateFunnelRateLimit(ip, t0 + ESTIMATE_FUNNEL_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeEstimateFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-estimate-funnel: ok");
