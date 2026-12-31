/**
 * Pure-helper assertions for automatic post-won review requests:
 * delay/cron constants, decide matrix (dedupe / skip / opt-out), hired-invite
 * detection, status labels, and review URL src attribution.
 *
 * Run: npx tsx scripts/test-auto-review-request.mjs
 */
import assert from "node:assert/strict";
import {
  AUTO_REVIEW_REQUEST_CRON,
  AUTO_REVIEW_REQUEST_HOURS,
  AUTO_REVIEW_REQUEST_SRC,
  decideAutoReviewSend,
  formatAutoReviewStatusLabel,
  homeownerAlreadyGotHiredReviewInvite,
  mapAutoReviewRow,
} from "../src/lib/auto-review-request.ts";
import { reviewRequestUrlForLead } from "../src/lib/lead-review-request.ts";

assert.equal(AUTO_REVIEW_REQUEST_HOURS, 72);
assert.equal(AUTO_REVIEW_REQUEST_CRON, "0 * * * *");
assert.equal(AUTO_REVIEW_REQUEST_SRC, "auto-review");

// --- Hired invite detection (PR 66) ---
assert.equal(
  homeownerAlreadyGotHiredReviewInvite({
    checkinResponse: "yes",
    helpedCompanySlug: "acme-doors",
    companySlug: "acme-doors",
  }),
  true,
);
assert.equal(
  homeownerAlreadyGotHiredReviewInvite({
    checkinResponse: "yes",
    helpedCompanySlug: "other-pro",
    companySlug: "acme-doors",
  }),
  false,
);
assert.equal(
  homeownerAlreadyGotHiredReviewInvite({
    checkinResponse: "not_yet",
    helpedCompanySlug: "acme-doors",
    companySlug: "acme-doors",
  }),
  false,
);
assert.equal(
  homeownerAlreadyGotHiredReviewInvite({
    checkinResponse: null,
    helpedCompanySlug: null,
    companySlug: "acme-doors",
  }),
  false,
);

// --- Decision matrix ---
assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  { action: "send" },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: true,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  {
    action: "skip",
    reason: "company-opt-out",
    outcome: "skipped-company-opt-out",
  },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "quoted",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  { action: "skip", reason: "not-won", outcome: "skipped-not-won" },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: "2026-03-01 12:00:00",
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  {
    action: "skip",
    reason: "already-requested",
    outcome: "skipped-already-requested",
  },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: true,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  {
    action: "skip",
    reason: "already-reviewed",
    outcome: "skipped-already-reviewed",
  },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: true,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  {
    action: "skip",
    reason: "homeowner-hired-invite",
    outcome: "skipped-homeowner-hired-invite",
  },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: true,
    email: "home@example.com",
    resendConfigured: true,
  }),
  {
    action: "skip",
    reason: "checkin-opt-out",
    outcome: "skipped-checkin-opt-out",
  },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: null,
    resendConfigured: true,
  }),
  { action: "skip", reason: "no-email", outcome: "skipped-no-email" },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "scheduled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: false,
  }),
  { action: "skip", reason: "no-resend", outcome: "skipped-no-resend" },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "sent",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  { action: "noop", outcome: "skipped-already-sent" },
);

assert.deepEqual(
  decideAutoReviewSend({
    status: "cancelled",
    companyOptOut: false,
    companyStatus: "won",
    reviewRequestedAt: null,
    alreadyReviewed: false,
    homeownerHiredInvite: false,
    checkinOptOut: false,
    email: "home@example.com",
    resendConfigured: true,
  }),
  { action: "noop", outcome: "skipped-cancelled" },
);

// --- Labels / mapping ---
const scheduled = mapAutoReviewRow({
  status: "scheduled",
  scheduled_for: "2026-04-03 15:00:00",
  sent_at: null,
  skip_reason: null,
});
assert.equal(scheduled?.status, "scheduled");
assert.match(
  formatAutoReviewStatusLabel(scheduled),
  /^Automatic review request scheduled for /,
);

assert.equal(
  formatAutoReviewStatusLabel(
    mapAutoReviewRow({
      status: "sent",
      scheduled_for: "2026-04-01 12:00:00",
      sent_at: "2026-04-04 12:00:00",
      skip_reason: null,
    }),
  ),
  "Automatic review request sent",
);

assert.equal(mapAutoReviewRow(null), null);
assert.equal(
  mapAutoReviewRow({
    status: "bogus",
    scheduled_for: null,
    sent_at: null,
    skip_reason: null,
  }),
  null,
);

// --- Review URL src attribution ---
const url = reviewRequestUrlForLead("a".repeat(64), 42, {
  src: AUTO_REVIEW_REQUEST_SRC,
});
assert.match(url, /\/review\/a{64}\//);
assert.match(url, /[?&]lead=42/);
assert.match(url, /[?&]src=auto-review/);
assert.equal(
  reviewRequestUrlForLead("b".repeat(64), 7).includes("src="),
  false,
);

console.log("test-auto-review-request: ok");
