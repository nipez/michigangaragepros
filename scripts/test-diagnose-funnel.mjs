/**
 * Assertions for diagnose funnel aggregation + rate limiting (PR 71 pattern).
 * Run: npx tsx scripts/test-diagnose-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  DIAGNOSE_FUNNEL_RATE_LIMIT_MAX,
  consumeDiagnoseFunnelRateLimit,
  emptyDiagnoseFunnelTotals,
  isDiagnoseFunnelEvent,
  rate,
  resetDiagnoseFunnelRateLimitForTests,
  summarizeDiagnoseFunnelRows,
  withDiagnoseFunnelRates,
} from "../src/lib/diagnose-funnel.ts";

assert.equal(isDiagnoseFunnelEvent("start"), true);
assert.equal(isDiagnoseFunnelEvent("complete"), true);
assert.equal(isDiagnoseFunnelEvent("cta"), true);
assert.equal(isDiagnoseFunnelEvent("click"), false);
assert.equal(isDiagnoseFunnelEvent("view"), false);
assert.equal(isDiagnoseFunnelEvent(""), false);
assert.equal(isDiagnoseFunnelEvent("START"), false);

assert.equal(rate(1, 0), null);
assert.equal(rate(1, 4), 0.25);

const empty = emptyDiagnoseFunnelTotals();
assert.deepEqual(empty, { starts: 0, completes: 0, ctas: 0 });
empty.starts = 9;
assert.equal(emptyDiagnoseFunnelTotals().starts, 0);

const rates = withDiagnoseFunnelRates({
  starts: 100,
  completes: 40,
  ctas: 10,
});
assert.equal(rates.startToCompleteRate, 0.4);
assert.equal(rates.completeToCtaRate, 0.25);
assert.equal(rates.startToCtaRate, 0.1);

const totals = summarizeDiagnoseFunnelRows([
  { starts: 50, completes: 20, ctas: 5 },
  { starts: 10, completes: 4, ctas: 1 },
]);
assert.equal(totals.starts, 60);
assert.equal(totals.completes, 24);
assert.equal(totals.ctas, 6);

resetDiagnoseFunnelRateLimitForTests();
const ip = "test-diagnose-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < DIAGNOSE_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeDiagnoseFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeDiagnoseFunnelRateLimit(ip, t0 + DIAGNOSE_FUNNEL_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeDiagnoseFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-diagnose-funnel: ok");
