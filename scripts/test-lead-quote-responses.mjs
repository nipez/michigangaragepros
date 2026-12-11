/**
 * Pure-helper assertions for pro quote responses on homeowner leads.
 * Run: npx tsx scripts/test-lead-quote-responses.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AVAILABILITY_KINDS,
  ESTIMATE_KINDS,
  MAX_RESPONSE_MESSAGE_LEN,
  RESPONSE_KINDS,
  collapseWhitespace,
  formatAvailabilityLabel,
  formatChosenProNotify,
  formatEstimateLabel,
  formatHomeownerQuoteResponseNotify,
  formatMoney,
  formatNotChosenProNotify,
  isAvailabilityKind,
  isEstimateKind,
  isLeadLockedForResponses,
  isResponseKind,
  isValidAvailabilityDate,
  parseQuoteResponseBody,
} from "../src/lib/lead-quote-responses.ts";
import { mapTrackerQuoteResponses } from "../src/lib/request-tracker.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

assert.deepEqual([...RESPONSE_KINDS], ["quote", "decline"]);
assert.deepEqual([...ESTIMATE_KINDS], ["single", "range", "inspect"]);
assert.deepEqual([...AVAILABILITY_KINDS], ["today", "this_week", "date"]);
assert.equal(MAX_RESPONSE_MESSAGE_LEN, 800);

assert.equal(isResponseKind("quote"), true);
assert.equal(isResponseKind("decline"), true);
assert.equal(isResponseKind("won"), false);
assert.equal(isEstimateKind("inspect"), true);
assert.equal(isAvailabilityKind("this_week"), true);
assert.equal(isValidAvailabilityDate("2026-04-01"), true);
assert.equal(isValidAvailabilityDate("2026-4-1"), false);
assert.equal(isValidAvailabilityDate("2026-02-30"), false);

assert.equal(collapseWhitespace("  hello   world  "), "hello world");
assert.equal(formatMoney(1500), "$1,500");
assert.equal(formatMoney(99.5), "$99.50");

assert.equal(
  formatEstimateLabel({
    estimateKind: "inspect",
    estimateAmount: null,
    estimateLow: null,
    estimateHigh: null,
  }),
  "Need to see it first",
);
assert.equal(
  formatEstimateLabel({
    estimateKind: "single",
    estimateAmount: 275,
    estimateLow: null,
    estimateHigh: null,
  }),
  "$275",
);
assert.equal(
  formatEstimateLabel({
    estimateKind: "range",
    estimateAmount: null,
    estimateLow: 200,
    estimateHigh: 400,
  }),
  "$200 – $400",
);
assert.equal(
  formatAvailabilityLabel({
    availabilityKind: "today",
    availabilityDate: null,
  }),
  "Today",
);
assert.equal(
  formatAvailabilityLabel({
    availabilityKind: "date",
    availabilityDate: "2026-04-15",
  }),
  "2026-04-15",
);

// --- Parse quote ---
const quote = parseQuoteResponseBody({
  kind: "quote",
  message: "  We can fix the spring  ",
  estimateKind: "range",
  estimateLow: "200",
  estimateHigh: "$450",
  availabilityKind: "this_week",
});
assert.equal("error" in quote, false);
if (!("error" in quote)) {
  assert.equal(quote.kind, "quote");
  assert.equal(quote.message, "We can fix the spring");
  assert.equal(quote.estimateKind, "range");
  assert.equal(quote.estimateLow, 200);
  assert.equal(quote.estimateHigh, 450);
  assert.equal(quote.availabilityKind, "this_week");
}

const decline = parseQuoteResponseBody({
  kind: "decline",
  message: "Outside our service area",
});
assert.equal("error" in decline, false);
if (!("error" in decline)) {
  assert.equal(decline.kind, "decline");
  assert.equal(decline.estimateKind, null);
}

assert.match(
  /** @type {{error:string}} */ (
    parseQuoteResponseBody({ kind: "quote", message: "", estimateKind: "inspect" })
  ).error,
  /message/i,
);
assert.match(
  /** @type {{error:string}} */ (
    parseQuoteResponseBody({
      kind: "quote",
      message: "ok",
      estimateKind: "range",
      estimateLow: 500,
      estimateHigh: 100,
    })
  ).error,
  /estimateHigh/i,
);
assert.match(
  /** @type {{error:string}} */ (
    parseQuoteResponseBody({
      kind: "quote",
      message: "x".repeat(MAX_RESPONSE_MESSAGE_LEN + 1),
      estimateKind: "inspect",
    })
  ).error,
  /800/,
);

// --- Lock gates ---
assert.equal(isLeadLockedForResponses({ status: "new" }), false);
assert.equal(
  isLeadLockedForResponses({ status: "new", checkin_response: "yes" }),
  true,
);
assert.equal(
  isLeadLockedForResponses({ status: "new", checkin_response: "not_yet" }),
  true,
);
assert.equal(isLeadLockedForResponses({ status: "closed" }), true);
assert.equal(
  isLeadLockedForResponses({ status: "new", checkin_opt_out: 1 }),
  true,
);
assert.equal(
  isLeadLockedForResponses({ status: "new", checkin_response: "skipped" }),
  false,
);

// --- Homeowner email copy ---
const homeownerMail = formatHomeownerQuoteResponseNotify({
  homeownerName: "Jordan Lee",
  companyName: "Acme Doors",
  service: "Spring repair",
  estimateLabel: "$200 – $400",
  availabilityLabel: "This week",
  messagePreview: "We can fix the spring this week.",
  trackUrl: "https://michigangaragepros.com/request/abc/",
});
assert.equal(homeownerMail.kind, "homeowner-quote-response");
assert.match(homeownerMail.subject, /Acme Doors/);
assert.match(homeownerMail.text, /Track|Compare|request/i);
assert.match(homeownerMail.html, /View responses/);

const chosen = formatChosenProNotify({
  companyName: "Acme Doors",
  homeownerName: "Jordan",
  service: "Spring repair",
  zip: "48201",
  manageUrl: "https://michigangaragepros.com/manage/tok/",
});
assert.equal(chosen.kind, "pro-chosen");
assert.match(chosen.text, /chose you/i);

const notChosen = formatNotChosenProNotify({
  companyName: "Backup Doors",
  service: "Spring repair",
  zip: "48201",
});
assert.equal(notChosen.kind, "pro-not-chosen");
assert.match(notChosen.text, /another pro/i);

// --- Tracker mapping hides declines ---
const mapped = mapTrackerQuoteResponses([
  {
    id: 1,
    leadId: 9,
    routingId: 1,
    companySlug: "acme-doors",
    companyName: "Acme Doors",
    profilePath: "/companies/acme-doors/",
    kind: "quote",
    message: "We can help",
    estimateKind: "single",
    estimateAmount: 300,
    estimateLow: null,
    estimateHigh: null,
    availabilityKind: "today",
    availabilityDate: null,
    createdAt: "2026-04-01T12:00:00Z",
    updatedAt: "2026-04-01T12:00:00Z",
    homeownerNotifiedAt: null,
    chosenAt: null,
    responseHours: 2,
  },
  {
    id: 2,
    leadId: 9,
    routingId: 2,
    companySlug: "other-doors",
    companyName: "Other",
    profilePath: "/companies/other-doors/",
    kind: "decline",
    message: "Not a fit",
    estimateKind: null,
    estimateAmount: null,
    estimateLow: null,
    estimateHigh: null,
    availabilityKind: null,
    availabilityDate: null,
    createdAt: "2026-04-01T13:00:00Z",
    updatedAt: "2026-04-01T13:00:00Z",
    homeownerNotifiedAt: null,
    chosenAt: null,
    responseHours: 3,
  },
]);
assert.equal(mapped.length, 1);
assert.equal(mapped[0].companySlug, "acme-doors");
assert.equal(mapped[0].estimateLabel, "$300");
assert.equal(mapped[0].availabilityLabel, "Today");

// --- Migration + robots ---
const migration = readFileSync(
  join(root, "migrations/0041_lead_quote_responses.sql"),
  "utf8",
);
assert.match(migration, /CREATE TABLE IF NOT EXISTS lead_quote_responses/);
assert.match(migration, /UNIQUE INDEX.*lead_quote_responses_lead_company/s);
assert.match(
  migration,
  /CREATE TABLE IF NOT EXISTS lead_quote_response_write_attempts/,
);

const robots = readFileSync(join(root, "public/robots.txt"), "utf8");
assert.match(robots, /Disallow:\s*\/request\//);

console.log("test-lead-quote-responses: ok");
