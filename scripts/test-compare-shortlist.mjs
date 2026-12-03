/**
 * Assertions for compare shortlist helpers: 3-item cap, query parsing,
 * serialize/deserialize for leads.compare_slugs.
 * Run: npx tsx scripts/test-compare-shortlist.mjs
 */
import assert from "node:assert/strict";
import {
  COMPARE_MAX,
  addCompareSlug,
  buildCompareHref,
  deserializeCompareSlugs,
  isInCompareShortlist,
  normalizeCompareSlug,
  normalizeCompareSlugs,
  parseCompareQueryParam,
  removeCompareSlug,
  serializeCompareSlugs,
} from "../src/lib/compare-shortlist.ts";
import { mergeShortlistPreferredRecipients } from "../src/lib/lead-routing.ts";
import { compareProfileSignals } from "../src/lib/compare-profile.ts";

assert.equal(COMPARE_MAX, 3);

assert.equal(normalizeCompareSlug("Acme-Doors"), "acme-doors");
assert.equal(normalizeCompareSlug("  good-slug  "), "good-slug");
assert.equal(normalizeCompareSlug("../evil"), null);
assert.equal(normalizeCompareSlug(""), null);
assert.equal(normalizeCompareSlug("has spaces"), null);

assert.deepEqual(
  normalizeCompareSlugs(["a", "b", "a", "c", "d"]),
  ["a", "b", "c"],
);
assert.deepEqual(normalizeCompareSlugs(["a", "", null, "!!"]), ["a"]);

assert.deepEqual(parseCompareQueryParam("one,two|three"), ["one", "two", "three"]);
assert.deepEqual(parseCompareQueryParam(["alpha", "beta,gamma"]), [
  "alpha",
  "beta",
  "gamma",
]);
assert.deepEqual(parseCompareQueryParam(""), []);

assert.equal(
  buildCompareHref(["first-pro", "second-pro"]),
  "/compare/?c=first-pro%2Csecond-pro",
);
assert.equal(buildCompareHref([]), "/compare/");

// --- 3-item cap ---
let list = [];
let r = addCompareSlug(list, "one");
assert.equal(r.ok, true);
list = r.slugs;
r = addCompareSlug(list, "two");
assert.equal(r.ok, true);
list = r.slugs;
r = addCompareSlug(list, "three");
assert.equal(r.ok, true);
list = r.slugs;
assert.deepEqual(list, ["one", "two", "three"]);

r = addCompareSlug(list, "four");
assert.equal(r.ok, false);
assert.equal(r.reason, "full");
assert.deepEqual(r.slugs, ["one", "two", "three"]);

// Idempotent re-add when already present (even at cap)
r = addCompareSlug(list, "two");
assert.equal(r.ok, true);
assert.deepEqual(r.slugs, ["one", "two", "three"]);

assert.equal(isInCompareShortlist(list, "TWO"), true);
assert.equal(isInCompareShortlist(list, "four"), false);

list = removeCompareSlug(list, "two");
assert.deepEqual(list, ["one", "three"]);
r = addCompareSlug(list, "four");
assert.equal(r.ok, true);
assert.deepEqual(r.slugs, ["one", "three", "four"]);

assert.equal(serializeCompareSlugs(["a", "b"]), '["a","b"]');
assert.equal(serializeCompareSlugs([]), null);
assert.deepEqual(deserializeCompareSlugs('["x","y","z","w"]'), ["x", "y", "z"]);
assert.deepEqual(deserializeCompareSlugs("alpha,beta"), ["alpha", "beta"]);
assert.deepEqual(deserializeCompareSlugs(null), []);

// --- Shortlist preferred routing merge ---
const preferred = [
  {
    companyId: 1,
    companySlug: "claimed-a",
    companyName: "A",
    email: "a@example.com",
    reason: "direct",
  },
];
const area = [
  {
    companyId: 2,
    companySlug: "area-b",
    companyName: "B",
    email: "b@example.com",
    reason: "area",
  },
  {
    companyId: 3,
    companySlug: "claimed-a",
    companyName: "A again",
    email: "a2@example.com",
    reason: "area",
  },
  {
    companyId: 4,
    companySlug: "area-c",
    companyName: "C",
    email: "c@example.com",
    reason: "area",
  },
  {
    companyId: 5,
    companySlug: "area-d",
    companyName: "D",
    email: "d@example.com",
    reason: "area",
  },
];
const merged = mergeShortlistPreferredRecipients({ preferred, area, cap: 3 });
assert.deepEqual(
  merged.map((m) => m.companySlug),
  ["claimed-a", "area-b", "area-c"],
);
assert.equal(merged[0].reason, "direct");

const fullPreferred = mergeShortlistPreferredRecipients({
  preferred: [
    { ...preferred[0], companySlug: "p1" },
    { ...preferred[0], companySlug: "p2", companyId: 9 },
    { ...preferred[0], companySlug: "p3", companyId: 10 },
  ],
  area,
  cap: 3,
});
assert.deepEqual(
  fullPreferred.map((m) => m.companySlug),
  ["p1", "p2", "p3"],
);

// Profile signals don't crash on sparse company
const signals = compareProfileSignals({
  slug: "test-co",
  name: "Test Co",
  rating: 0,
  reviews: 0,
  city: "Detroit, MI",
  citySlug: "detroit",
  tags: [],
  about: "Short",
  services: ["Garage Door Repair"],
  serviceArea: ["Detroit"],
  hours: "Call for hours",
  onPlatform: "2024",
});
assert.ok(signals.scoreLabel);
assert.ok(signals.filled.includes("Services"));
assert.ok(signals.missing.includes("About"));

console.log("test-compare-shortlist: ok");
