/**
 * Assertions for compare funnel aggregation + rate limiting.
 * Run: npx tsx scripts/test-compare-funnel.mjs
 */
import assert from "node:assert/strict";
import {
  COMPARE_FUNNEL_RATE_LIMIT_MAX,
  consumeCompareFunnelRateLimit,
  emptyCompareFunnelTotals,
  isCompareFunnelEvent,
  rate,
  resetCompareFunnelRateLimitForTests,
  summarizeCompareFunnelRows,
  withCompareFunnelRates,
} from "../src/lib/compare-funnel.ts";
import {
  isQuoteSourcePage,
  normalizeQuoteSourcePage,
  buildQuoteHref,
} from "../src/lib/quote-links.ts";
import { formatLeadNotify } from "../src/lib/notify-lead.ts";

assert.equal(isCompareFunnelEvent("add"), true);
assert.equal(isCompareFunnelEvent("view"), true);
assert.equal(isCompareFunnelEvent("submit"), true);
assert.equal(isCompareFunnelEvent("cta"), false);
assert.equal(isCompareFunnelEvent("ADD"), false);

assert.equal(rate(1, 0), null);
assert.equal(rate(1, 4), 0.25);

const empty = emptyCompareFunnelTotals();
assert.deepEqual(empty, { adds: 0, views: 0, submits: 0 });
empty.adds = 9;
assert.equal(emptyCompareFunnelTotals().adds, 0);

const rates = withCompareFunnelRates({
  adds: 100,
  views: 40,
  submits: 10,
});
assert.equal(rates.addToViewRate, 0.4);
assert.equal(rates.viewToSubmitRate, 0.25);
assert.equal(rates.addToSubmitRate, 0.1);

const totals = summarizeCompareFunnelRows([
  { adds: 50, views: 20, submits: 5 },
  { adds: 10, views: 4, submits: 1 },
]);
assert.equal(totals.adds, 60);
assert.equal(totals.views, 24);
assert.equal(totals.submits, 6);

resetCompareFunnelRateLimitForTests();
const ip = "test-compare-ip-hash";
const t0 = 1_000_000;
for (let i = 0; i < COMPARE_FUNNEL_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeCompareFunnelRateLimit(ip, t0 + i),
    false,
    `hit ${i + 1} should be allowed`,
  );
}
assert.equal(
  consumeCompareFunnelRateLimit(ip, t0 + COMPARE_FUNNEL_RATE_LIMIT_MAX),
  true,
  "should throttle after max hits in window",
);
assert.equal(
  consumeCompareFunnelRateLimit(ip, t0 + 60_001),
  false,
  "should allow again after window elapses",
);

// Attribution: src=compare
assert.equal(isQuoteSourcePage("compare"), true);
assert.equal(normalizeQuoteSourcePage("compare"), "compare");
assert.match(buildQuoteHref({ source: "compare" }), /src=compare/);

const notify = formatLeadNotify({
  id: 42,
  service: "Garage Door Repair",
  issue: "Won't open",
  zip: "48201",
  name: "Pat",
  phone: "555-0100",
  email: null,
  timing: "This week",
  sourcePage: "compare",
  compareSlugs: ["alpha-doors", "beta-doors"],
});
assert.match(notify.text, /Compare shortlist: alpha-doors, beta-doors/);
assert.match(notify.text, /Source page: compare/);

console.log("test-compare-funnel: ok");
