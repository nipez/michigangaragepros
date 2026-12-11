/**
 * Pure-helper assertions for homeowner request tracker:
 * token format/URL, timeline, action gates, rate limit, confirmation copy,
 * robots disallow expectation for /request/.
 *
 * Run: npx tsx scripts/test-request-tracker.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  REQUEST_TRACKER_RATE_LIMIT_MAX,
  REQUEST_TRACKER_RATE_LIMIT_WINDOW_MS,
  buildTrackerTimeline,
  consumeRequestTrackerRateLimit,
  formatHomeownerLeadConfirmation,
  generateTrackingToken,
  isValidTrackingTokenFormat,
  requestTrackerPath,
  requestTrackerUrl,
  resetRequestTrackerRateLimitForTests,
  resolveTrackerActions,
} from "../src/lib/request-tracker.ts";
import {
  shouldStampDocumentCacheControl,
  shouldStampPrivateNoStore,
} from "../src/lib/middleware-cache.ts";
import { formatHomeownerCheckinNotify } from "../src/lib/homeowner-checkin.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// --- Token format ---
const token = generateTrackingToken();
assert.equal(token.length, 64);
assert.equal(isValidTrackingTokenFormat(token), true);
assert.equal(isValidTrackingTokenFormat("short"), false);
assert.equal(isValidTrackingTokenFormat("g".repeat(64)), false);
assert.equal(isValidTrackingTokenFormat(""), false);

assert.equal(
  requestTrackerUrl(token),
  `https://michigangaragepros.com/request/${token}/`,
);
assert.equal(requestTrackerPath(token), `/request/${token}/`);

// --- Timeline ---
const timeline = buildTrackerTimeline({
  submittedAt: "2026-03-08T12:00:00Z",
  companies: [
    {
      companySlug: "acme-doors",
      companyName: "Acme Doors",
      reason: "area",
      profilePath: "/companies/acme-doors/",
      phone: "555-0100",
      phoneAlt: null,
      website: null,
      city: "Detroit",
      emailed: true,
      firstViewedAt: "2026-03-08T14:00:00Z",
      firstActedAt: null,
      routedAt: "2026-03-08T12:05:00Z",
      companyStatus: "new",
    },
    {
      companySlug: "backup-doors",
      companyName: "Backup Doors",
      reason: "fallback",
      profilePath: "/companies/backup-doors/",
      phone: null,
      phoneAlt: null,
      website: null,
      city: null,
      emailed: true,
      firstViewedAt: null,
      firstActedAt: null,
      routedAt: "2026-03-09T12:00:00Z",
      companyStatus: "new",
    },
  ],
  checkinResponse: "not_yet",
  checkinRespondedAt: "2026-03-09T11:00:00Z",
  status: "new",
});

assert.ok(timeline.some((e) => e.key === "received"));
assert.ok(timeline.some((e) => e.label.includes("Matched")));
assert.ok(timeline.some((e) => e.label.includes("viewed")));
assert.ok(timeline.some((e) => e.label.includes("Re-routed")));
assert.ok(timeline.some((e) => e.key === "still_need_help"));
// Chronological
for (let i = 1; i < timeline.length; i++) {
  const prev = Date.parse(
    timeline[i - 1].at.includes("T")
      ? timeline[i - 1].at
      : `${timeline[i - 1].at}Z`,
  );
  const cur = Date.parse(
    timeline[i].at.includes("T") ? timeline[i].at : `${timeline[i].at}Z`,
  );
  assert.ok(prev <= cur, `timeline out of order at ${i}`);
}

// Closed timeline
const closedTimeline = buildTrackerTimeline({
  submittedAt: "2026-03-08T12:00:00Z",
  companies: [],
  status: "closed",
  checkinRespondedAt: "2026-03-10T12:00:00Z",
});
assert.ok(closedTimeline.some((e) => e.key === "closed"));

// --- Action gates ---
assert.deepEqual(
  resolveTrackerActions({ status: "new", checkinResponse: null }),
  {
    canHire: true,
    canStillNeedHelp: true,
    canClose: true,
    canChoosePro: false,
  },
);
assert.deepEqual(
  resolveTrackerActions({
    status: "new",
    checkinResponse: null,
    hasQuoteResponses: true,
  }),
  {
    canHire: true,
    canStillNeedHelp: true,
    canClose: true,
    canChoosePro: true,
  },
);
assert.deepEqual(
  resolveTrackerActions({ status: "new", checkinResponse: "yes" }),
  {
    canHire: true,
    canStillNeedHelp: false,
    canClose: true,
    canChoosePro: false,
  },
);
assert.deepEqual(
  resolveTrackerActions({
    status: "new",
    checkinResponse: "yes",
    helpedCompanySlug: "acme-doors",
  }),
  {
    canHire: false,
    canStillNeedHelp: false,
    canClose: true,
    canChoosePro: false,
  },
);
assert.deepEqual(
  resolveTrackerActions({ status: "new", checkinResponse: "not_yet" }),
  {
    canHire: false,
    canStillNeedHelp: false,
    canClose: true,
    canChoosePro: false,
  },
);
assert.deepEqual(
  resolveTrackerActions({ status: "closed", checkinResponse: null }),
  {
    canHire: false,
    canStillNeedHelp: false,
    canClose: false,
    canChoosePro: false,
  },
);
assert.deepEqual(
  resolveTrackerActions({
    status: "new",
    checkinResponse: null,
    checkinOptOut: 1,
  }),
  {
    canHire: false,
    canStillNeedHelp: false,
    canClose: true,
    canChoosePro: false,
  },
);

// --- Rate limit ---
resetRequestTrackerRateLimitForTests();
assert.equal(REQUEST_TRACKER_RATE_LIMIT_WINDOW_MS, 60 * 60 * 1000);
assert.equal(REQUEST_TRACKER_RATE_LIMIT_MAX, 12);
const now = Date.parse("2026-03-10T15:00:00Z");
for (let i = 0; i < REQUEST_TRACKER_RATE_LIMIT_MAX; i++) {
  assert.equal(
    consumeRequestTrackerRateLimit("token:abc", now + i),
    false,
    `hit ${i} should be allowed`,
  );
}
assert.equal(
  consumeRequestTrackerRateLimit("token:abc", now + REQUEST_TRACKER_RATE_LIMIT_MAX),
  true,
  "13th hit should be limited",
);
assert.equal(
  consumeRequestTrackerRateLimit("token:other", now),
  false,
  "different key is independent",
);

// --- Confirmation email copy ---
const confirm = formatHomeownerLeadConfirmation({
  homeownerName: "Sam Rivera",
  service: "Broken Spring",
  zip: "48201",
  trackUrl: requestTrackerUrl(token),
  routedCount: 2,
});
assert.equal(confirm.kind, "homeowner-lead-confirmation");
assert.match(confirm.subject, /received your garage door quote request/i);
assert.match(confirm.text, /Track your request/);
assert.match(confirm.text, new RegExp(`/request/${token}/`));
assert.match(confirm.html, /Track your request/);
assert.match(confirm.text, /2 local claimed pros/);

const confirmZero = formatHomeownerLeadConfirmation({
  homeownerName: "Sam",
  service: "Repair",
  zip: "49503",
  trackUrl: requestTrackerUrl(token),
  routedCount: 0,
});
assert.match(confirmZero.text, /matching your request/i);

// --- Check-in email carries tracker link ---
const checkin = formatHomeownerCheckinNotify({
  homeownerName: "Sam Rivera",
  yesUrl: "https://michigangaragepros.com/check-in/?t=yes",
  notYetUrl: "https://michigangaragepros.com/check-in/?t=not",
  unsubUrl: "https://michigangaragepros.com/check-in/?t=unsub",
  trackUrl: requestTrackerUrl(token),
});
assert.match(checkin.text, new RegExp(`/request/${token}/`));
assert.match(checkin.html, /Track your request/);

// --- Middleware private no-store for /request/ ---
assert.equal(shouldStampDocumentCacheControl("/request/abc/", "GET"), false);
assert.equal(shouldStampPrivateNoStore("/request/abc/", "GET"), true);
assert.equal(shouldStampPrivateNoStore("/companies/acme/", "GET"), false);
assert.equal(shouldStampDocumentCacheControl("/companies/acme/", "GET"), true);

// --- robots.txt Disallow /request/ ---
const robots = readFileSync(join(root, "public/robots.txt"), "utf8");
assert.match(robots, /Disallow:\s*\/request\//);

const generator = readFileSync(
  join(root, "scripts/generate-seo-files.mjs"),
  "utf8",
);
assert.match(generator, /Disallow: \/request\//);
// Sitemap generator must not push /request/ paths.
assert.equal(
  /push\(\s*["']request/.test(generator),
  false,
  "sitemap must not include request tracker URLs",
);

console.log("test-request-tracker: ok");
