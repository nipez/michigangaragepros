/**
 * Assertions for claim funnel aggregation helpers (privacy-light counters).
 * Run: npx tsx scripts/test-claim-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  CLAIM_FUNNEL_RATE_LIMIT_MAX,
  consumeClaimFunnelRateLimit,
  emptyClaimFunnelTotals,
  isClaimFunnelEvent,
  rate,
  resetClaimFunnelRateLimitForTests,
  summarizeClaimFunnelRows,
  withClaimFunnelRates,
} from "../src/lib/claim-funnel.ts";

assert.equal(isClaimFunnelEvent("view"), true);
assert.equal(isClaimFunnelEvent("search"), true);
assert.equal(isClaimFunnelEvent("start"), true);
assert.equal(isClaimFunnelEvent("submit"), true);
assert.equal(isClaimFunnelEvent("verify_code_sent"), true);
assert.equal(isClaimFunnelEvent("verify_code_verified"), true);
assert.equal(isClaimFunnelEvent("verify_manual_fallback"), true);
assert.equal(isClaimFunnelEvent("click"), false);
assert.equal(isClaimFunnelEvent(""), false);
assert.equal(isClaimFunnelEvent("VIEW"), false);

assert.equal(rate(1, 0), null);
assert.equal(rate(1, 4), 0.25);
assert.equal(rate(0, 10), 0);

const empty = emptyClaimFunnelTotals();
assert.deepEqual(empty, {
  views: 0,
  searches: 0,
  starts: 0,
  submits: 0,
  verifyCodeSent: 0,
  verifyCodeVerified: 0,
  verifyManualFallback: 0,
});
empty.views = 9;
assert.equal(emptyClaimFunnelTotals().views, 0);

const rates = withClaimFunnelRates({
  views: 100,
  searches: 40,
  starts: 20,
  submits: 5,
  verifyCodeSent: 10,
  verifyCodeVerified: 4,
  verifyManualFallback: 8,
});
assert.equal(rates.viewToSearchRate, 0.4);
assert.equal(rates.viewToStartRate, 0.2);
assert.equal(rates.searchToStartRate, 0.5);
assert.equal(rates.startToSubmitRate, 0.25);
assert.equal(rates.viewToSubmitRate, 0.05);
assert.equal(rates.codeSentToVerifiedRate, 0.4);

const totals = summarizeClaimFunnelRows([
  {
    views: 50,
    searches: 20,
    starts: 10,
    submits: 2,
    verify_code_sent: 3,
    verify_code_verified: 1,
    verify_manual_fallback: 4,
  },
  {
    views: 10,
    searches: 4,
    starts: 2,
    submits: 1,
    verify_code_sent: 2,
    verify_code_verified: 1,
    verify_manual_fallback: 1,
  },
]);
assert.equal(totals.views, 60);
assert.equal(totals.searches, 24);
assert.equal(totals.starts, 12);
assert.equal(totals.submits, 3);
assert.equal(totals.verifyCodeSent, 5);
assert.equal(totals.verifyCodeVerified, 2);
assert.equal(totals.verifyManualFallback, 5);

// Legacy rows without verify columns still summarize.
const legacy = summarizeClaimFunnelRows([
  { views: 1, searches: 1, starts: 1, submits: 1 },
]);
assert.equal(legacy.verifyCodeSent, 0);
assert.equal(legacy.verifyCodeVerified, 0);
assert.equal(legacy.verifyManualFallback, 0);

resetClaimFunnelRateLimitForTests();
const ip = "test-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < CLAIM_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeClaimFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeClaimFunnelRateLimit(ip, t0 + CLAIM_FUNNEL_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
// New window after 60s clears throttle.
assert.equal(
  consumeClaimFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

console.log("test-claim-funnel: ok");
