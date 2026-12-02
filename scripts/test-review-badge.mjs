/**
 * Assertions for review-badge helpers (SVG/HTML embed).
 * Run: npx tsx scripts/test-review-badge.mjs
 */
import assert from "node:assert/strict";
import {
  BADGE_UTM,
  badgeStarRow,
  buildBadgeHtmlSnippet,
  buildBadgeUrls,
  escapeXml,
  formatBadgeRating,
  formatBadgeReviewCount,
  isBadgeEligible,
  renderReviewBadgeSvg,
  truncateBadgeName,
} from "../src/lib/review-badge.ts";

assert.equal(isBadgeEligible(true), true);
assert.equal(isBadgeEligible(false), false);

assert.equal(formatBadgeRating(4.86), "4.9");
assert.equal(formatBadgeRating(5), "5.0");
assert.equal(formatBadgeRating(0), "—");
assert.equal(formatBadgeReviewCount(0), "0 reviews");
assert.equal(formatBadgeReviewCount(1), "1 review");
assert.equal(formatBadgeReviewCount(12), "12 reviews");

assert.equal(truncateBadgeName("Short Name"), "Short Name");
assert.equal(truncateBadgeName("A".repeat(40)).endsWith("…"), true);
assert.equal(truncateBadgeName("A".repeat(40)).length, 28);

assert.equal(escapeXml(`A & B <C> "D" 'E'`), "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;");

assert.equal(badgeStarRow(4.6), "★★★★★");
assert.equal(badgeStarRow(4.4), "★★★★☆");
assert.equal(badgeStarRow(0), "☆☆☆☆☆");

const urls = buildBadgeUrls("acme-doors", "https://michigangaragepros.com");
assert.equal(
  urls.imageUrl,
  "https://michigangaragepros.com/api/badge/acme-doors/",
);
assert.equal(
  urls.clickUrl,
  "https://michigangaragepros.com/api/badge/acme-doors/go/",
);
assert.equal(
  urls.snippetUrl,
  "https://michigangaragepros.com/badge/acme-doors/",
);
assert.ok(urls.listingUrl.includes("/companies/acme-doors/"));
assert.ok(urls.listingUrl.includes(`utm_source=${BADGE_UTM.utm_source}`));
assert.ok(urls.listingUrl.includes(`ref=${BADGE_UTM.ref}`));

const withReviews = renderReviewBadgeSvg({
  slug: "acme-doors",
  name: "Acme Doors & Co",
  claimed: true,
  summary: { average: 4.8, count: 11 },
});
assert.ok(withReviews.includes("image/svg+xml") === false);
assert.ok(withReviews.includes("<svg"));
assert.ok(withReviews.includes("Acme Doors &amp; Co"));
assert.ok(withReviews.includes("4.8"));
assert.ok(withReviews.includes("11 reviews"));
assert.ok(withReviews.includes("MICHIGAN GARAGE PROS"));

const empty = renderReviewBadgeSvg({
  slug: "acme-doors",
  name: "Acme Doors",
  claimed: true,
  summary: { average: 0, count: 0 },
});
assert.ok(empty.includes("Find us on Michigan Garage Pros"));
assert.ok(!empty.includes("0 reviews"));

const snippet = buildBadgeHtmlSnippet({
  slug: "acme-doors",
  name: 'Acme "Best" Doors',
  summary: { average: 5, count: 3 },
});
assert.ok(snippet.includes('href="https://michigangaragepros.com/api/badge/acme-doors/go/"'));
assert.ok(snippet.includes('src="https://michigangaragepros.com/api/badge/acme-doors/"'));
assert.ok(snippet.includes("rel=\"noopener\""));
assert.ok(!snippet.includes("nofollow"));
assert.ok(snippet.includes("Acme &quot;Best&quot; Doors"));

console.log("test-review-badge: ok");
