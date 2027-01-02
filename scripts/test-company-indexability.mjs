/**
 * Reports and asserts company profile index gating.
 * Rule: unique content words >= 150 (excluding shared boilerplate), with
 * overrides for photos, featured, claimed, reviews, and projects.
 *
 * Run: npm run test:company-indexability
 */
import assert from "node:assert/strict";
import { COMPANIES } from "../src/data/companies.ts";
import {
  MIN_COMPANY_UNIQUE_WORDS,
  getCompanyIndexDecision,
  getCompanyIndexabilityStats,
  isCompanyIndexable,
} from "../src/lib/company-indexability.ts";

assert.equal(MIN_COMPANY_UNIQUE_WORDS, 150);

const stats = getCompanyIndexabilityStats();
assert.equal(stats.total, COMPANIES.length);
assert.equal(stats.indexed + stats.noindexed, stats.total);
assert.ok(
  stats.indexed > 0,
  "expected some company pages to remain indexable after enrichment",
);
assert.ok(
  stats.noindexed > 0,
  "expected thin NAP stubs to be noindexed",
);

// Determinism: same input → same decision.
for (const company of COMPANIES) {
  const a = getCompanyIndexDecision(company);
  const b = getCompanyIndexDecision(company);
  assert.equal(a.indexable, b.indexable);
  assert.equal(a.uniqueWords, b.uniqueWords);
  assert.equal(a.reason, b.reason);
  assert.equal(isCompanyIndexable(company), a.indexable);
  if (a.indexable && a.reason === "word_count") {
    assert.ok(a.uniqueWords >= MIN_COMPANY_UNIQUE_WORDS);
  }
  if (!a.indexable) {
    assert.equal(a.reason, "thin");
    assert.ok(a.uniqueWords < MIN_COMPANY_UNIQUE_WORDS);
  }
}

// Overrides keep thin profiles indexed when live signals exist.
const thin = COMPANIES.find((c) => !isCompanyIndexable(c));
assert.ok(thin, "need at least one thin company for override checks");
assert.equal(
  getCompanyIndexDecision(thin, { claimed: true }).reason,
  "claimed",
);
assert.equal(
  getCompanyIndexDecision(thin, { hasReviews: true }).reason,
  "reviews",
);
assert.equal(
  getCompanyIndexDecision(thin, { hasProjects: true }).reason,
  "projects",
);
assert.equal(isCompanyIndexable(thin, { claimed: true }), true);
assert.equal(isCompanyIndexable(thin, { hasReviews: true }), true);
assert.equal(isCompanyIndexable(thin, { hasProjects: true }), true);

console.log(
  `ok — company indexability: indexed ${stats.indexed} / noindexed ${stats.noindexed} (threshold=${stats.threshold} unique words); reasons=${JSON.stringify(stats.byReason)}`,
);
