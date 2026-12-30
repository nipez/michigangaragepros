/**
 * Assertions for repair-or-replace funnel aggregation + rate limiting.
 * Run: npx tsx scripts/test-repair-replace-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  REPAIR_REPLACE_FUNNEL_RATE_LIMIT_MAX,
  consumeRepairReplaceFunnelRateLimit,
  emptyRepairReplaceFunnelTotals,
  isRepairReplaceFunnelEvent,
  rate,
  resetRepairReplaceFunnelRateLimitForTests,
  summarizeRepairReplaceFunnelRows,
  withRepairReplaceFunnelRates,
} from "../src/lib/repair-replace-funnel.ts";

assert.equal(isRepairReplaceFunnelEvent("start"), true);
assert.equal(isRepairReplaceFunnelEvent("complete"), true);
assert.equal(isRepairReplaceFunnelEvent("cta"), true);
assert.equal(isRepairReplaceFunnelEvent("click"), false);
assert.equal(isRepairReplaceFunnelEvent("view"), false);
assert.equal(isRepairReplaceFunnelEvent(""), false);
assert.equal(isRepairReplaceFunnelEvent("START"), false);

assert.equal(rate(1, 0), null);
assert.equal(rate(1, 4), 0.25);

const empty = emptyRepairReplaceFunnelTotals();
assert.deepEqual(empty, { starts: 0, completes: 0, ctas: 0 });
empty.starts = 9;
assert.equal(emptyRepairReplaceFunnelTotals().starts, 0);

const rates = withRepairReplaceFunnelRates({
  starts: 100,
  completes: 40,
  ctas: 10,
});
assert.equal(rates.startToCompleteRate, 0.4);
assert.equal(rates.completeToCtaRate, 0.25);
assert.equal(rates.startToCtaRate, 0.1);

const totals = summarizeRepairReplaceFunnelRows([
  { starts: 50, completes: 20, ctas: 5 },
  { starts: 10, completes: 4, ctas: 1 },
]);
assert.equal(totals.starts, 60);
assert.equal(totals.completes, 24);
assert.equal(totals.ctas, 6);

resetRepairReplaceFunnelRateLimitForTests();
const ip = "test-repair-replace-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < REPAIR_REPLACE_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeRepairReplaceFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeRepairReplaceFunnelRateLimit(
    ip,
    t0 + REPAIR_REPLACE_FUNNEL_RATE_LIMIT_MAX,
  ),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeRepairReplaceFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-repair-replace-funnel: ok");
