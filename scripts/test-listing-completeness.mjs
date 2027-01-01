/**
 * Lightweight assertions for listing profile completeness scoring.
 * Covers weights, empty/full scores, missing order, manage-state helper,
 * public labels, distribution buckets, and admin summary formatting.
 * Does not hit D1.
 *
 * Run: npx tsx scripts/test-listing-completeness.mjs
 */
import assert from "node:assert/strict";
import { emptyCompanyTrust } from "../src/lib/company-trust.ts";
import {
  COMPLETENESS_ITEM_DEFS,
  MIN_ABOUT_LENGTH,
  PUBLIC_STRONG_PROFILE_THRESHOLD,
  buildCompletenessDistribution,
  completenessInputFromManageState,
  computeListingCompleteness,
  emptyCompletenessInput,
  formatCompletenessAdminSummary,
  publicCompletenessLabel,
  topMissingCompletenessItems,
} from "../src/lib/listing-completeness.ts";

// --- Weights ---
const weightSum = COMPLETENESS_ITEM_DEFS.reduce((s, d) => s + d.weight, 0);
assert.equal(weightSum, 100);
assert.ok(MIN_ABOUT_LENGTH >= 20);
assert.equal(PUBLIC_STRONG_PROFILE_THRESHOLD, 80);

const ids = COMPLETENESS_ITEM_DEFS.map((d) => d.id);
assert.equal(new Set(ids).size, ids.length);
assert.ok(ids.includes("activeOffer"));
assert.ok(ids.includes("approvedProject"));
assert.ok(ids.includes("badgeInstalled"));
assert.ok(!ids.includes("reviewLinkUsed"));

// --- Empty → 0 ---
const empty = computeListingCompleteness(emptyCompletenessInput());
assert.equal(empty.score, 0);
assert.equal(empty.complete, false);
assert.equal(empty.missing.length, COMPLETENESS_ITEM_DEFS.length);
assert.equal(empty.missing[0].id, "about"); // highest weight first
assert.equal(empty.missingWeight, 100);
assert.equal(publicCompletenessLabel(empty), null);

// --- Full → 100 ---
const fullInput = {
  about: "x".repeat(MIN_ABOUT_LENGTH),
  phone: "(616) 555-0100",
  website: "https://example.com",
  services: ["Garage Door Repair"],
  serviceAreas: ["Grand Rapids"],
  hours: "Mon–Sat, 7am–8pm",
  hasLogo: true,
  hasPhoto: true,
  hasTrust: true,
  approvedReviewCount: 2,
  reviewLinkVisits: 5,
  notifyEmail: "owner@example.com",
  hasActiveOffer: true,
  hasApprovedProject: true,
  badgeImpressions: 12,
};
const full = computeListingCompleteness(fullInput);
assert.equal(full.score, 100);
assert.equal(full.complete, true);
assert.equal(full.missing.length, 0);
assert.equal(formatCompletenessAdminSummary(full), "100% · complete");
assert.equal(publicCompletenessLabel(full), "Complete profile");

// --- Short about does not count ---
const shortAbout = computeListingCompleteness({
  ...fullInput,
  about: "Too short",
});
assert.equal(shortAbout.complete, false);
assert.ok(shortAbout.missing.some((m) => m.id === "about"));
assert.equal(shortAbout.score, 100 - 12);

// --- Partial: phone + logo only ---
const partial = computeListingCompleteness({
  ...emptyCompletenessInput(),
  phone: "616-555-0100",
  hasLogo: true,
});
assert.equal(partial.score, 10 + 10);
assert.equal(partial.missing.length, COMPLETENESS_ITEM_DEFS.length - 2);
const top2 = topMissingCompletenessItems(partial, 2);
assert.equal(top2.length, 2);
assert.equal(top2[0].id, "about");
assert.ok(top2.every((m) => !m.filled));
assert.equal(publicCompletenessLabel(partial), null);

// --- Review OR review-link visits ---
const withReviewOnly = computeListingCompleteness({
  ...emptyCompletenessInput(),
  approvedReviewCount: 1,
});
assert.ok(withReviewOnly.items.find((i) => i.id === "review")?.filled);

const withLinkOnly = computeListingCompleteness({
  ...emptyCompletenessInput(),
  reviewLinkVisits: 1,
});
assert.ok(withLinkOnly.items.find((i) => i.id === "review")?.filled);

const withNeither = computeListingCompleteness(emptyCompletenessInput());
assert.ok(!withNeither.items.find((i) => i.id === "review")?.filled);

// --- Offer + badge + project ---
const withOfferBadgeProject = computeListingCompleteness({
  ...emptyCompletenessInput(),
  hasActiveOffer: true,
  hasApprovedProject: true,
  badgeImpressions: 1,
});
assert.equal(withOfferBadgeProject.score, 4 + 5 + 4);
assert.ok(
  withOfferBadgeProject.items.find((i) => i.id === "activeOffer")?.filled,
);
assert.ok(
  withOfferBadgeProject.items.find((i) => i.id === "approvedProject")?.filled,
);
assert.ok(
  withOfferBadgeProject.items.find((i) => i.id === "badgeInstalled")?.filled,
);

// --- Strong public label at threshold ---
const strong = computeListingCompleteness({
  ...fullInput,
  hasActiveOffer: false,
  hasApprovedProject: false,
  badgeImpressions: 0,
  website: "",
  hours: "",
  notifyEmail: "",
});
// 100 - 4 - 5 - 4 - 4 - 4 - 3 = 76
assert.equal(strong.score, 76);
assert.equal(publicCompletenessLabel(strong), null);

const strongOk = computeListingCompleteness({
  ...fullInput,
  hasActiveOffer: false,
  badgeImpressions: 0,
  notifyEmail: "",
});
// 100 - 4 - 4 - 3 = 89
assert.equal(strongOk.score, 89);
assert.equal(publicCompletenessLabel(strongOk), "Strong profile");

// --- Manage-state helper ---
const fromManage = completenessInputFromManageState({
  fields: {
    about: "A".repeat(MIN_ABOUT_LENGTH),
    phone: "1",
    website: "",
    hours: "9-5",
    services: ["Repair"],
    serviceArea: ["Detroit"],
  },
  hasLogo: true,
  hasPhoto: false,
  trust: { ...emptyCompanyTrust(), insured: true },
  approvedReviewCount: 0,
  reviewLinkVisits: 0,
  notifyEmail: "  a@b.com ",
  hasActiveOffer: true,
  hasApprovedProject: true,
  badgeImpressions: 3,
});
assert.equal(fromManage.hasTrust, true);
assert.equal(fromManage.hasLogo, true);
assert.equal(fromManage.hasPhoto, false);
assert.equal(fromManage.hasActiveOffer, true);
assert.equal(fromManage.hasApprovedProject, true);
assert.equal(fromManage.badgeImpressions, 3);
const manageScore = computeListingCompleteness(fromManage);
assert.ok(manageScore.missing.some((m) => m.id === "photo"));
assert.ok(manageScore.missing.some((m) => m.id === "website"));

// --- Admin summary ---
assert.match(
  formatCompletenessAdminSummary(partial, 2),
  /^\d+% · missing /,
);
assert.ok(formatCompletenessAdminSummary(partial, 2).includes("about"));

// --- Distribution ---
const dist = buildCompletenessDistribution([
  { slug: "a", result: full },
  { slug: "b", result: partial },
  { slug: "c", result: strongOk },
]);
assert.equal(dist.claimedScored, 3);
assert.equal(dist.completeCount, 1);
assert.equal(dist.strongCount, 2);
assert.ok(dist.averageScore != null);
assert.equal(
  dist.buckets.reduce((s, b) => s + b.count, 0),
  3,
);
assert.ok(dist.lowest[0].score <= dist.lowest[dist.lowest.length - 1].score);
assert.ok(dist.topMissing.length > 0);

// --- Section anchors exist for every item ---
for (const def of COMPLETENESS_ITEM_DEFS) {
  assert.ok(def.sectionId.length > 0);
  assert.ok(def.action.length > 0);
  assert.ok(def.weight > 0);
}

console.log("test-listing-completeness: ok");
