/**
 * Assertions for directory ordering: Featured pin + responsiveness /
 * completeness soft tie-breakers after shuffle.
 *
 * Run: npx tsx scripts/test-company-order.mjs
 */
import assert from "node:assert/strict";
import { fairShuffleCompanies } from "../src/lib/companyOrder.ts";

function company(slug, featured = false) {
  return {
    slug,
    name: slug,
    rating: 0,
    reviews: 0,
    city: "Grand Rapids",
    citySlug: "grand-rapids",
    tags: [],
    featured,
    emergency: false,
    about: "",
    services: [],
    serviceArea: [],
    hours: "",
    onPlatform: "directory",
  };
}

const featured = company("featured-pro", true);
const a = company("alpha");
const b = company("bravo");
const c = company("charlie");

const ordered = fairShuffleCompanies([c, featured, a, b], {
  responsivenessBySlug: { alpha: 10, bravo: 50, charlie: 10 },
  completenessBySlug: { alpha: 90, bravo: 20, charlie: 40 },
});

assert.equal(ordered[0].slug, "featured-pro");
assert.equal(ordered[1].slug, "bravo"); // highest responsiveness
// alpha vs charlie: equal responsiveness → completeness 90 > 40
assert.equal(ordered[2].slug, "alpha");
assert.equal(ordered[3].slug, "charlie");

// Featured never demoted by scores
const onlyFeaturedLast = fairShuffleCompanies([a, featured], {
  completenessBySlug: { alpha: 100, "featured-pro": 0 },
});
assert.equal(onlyFeaturedLast[0].slug, "featured-pro");

// Without scores, Featured still first and organic length preserved
const shuffled = fairShuffleCompanies([c, a, featured, b]);
assert.equal(shuffled[0].slug, "featured-pro");
assert.equal(shuffled.length, 4);

console.log("test-company-order: ok");
