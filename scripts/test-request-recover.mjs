/**
 * Lightweight assertions for homeowner request-link recovery helpers.
 * Covers validation, anti-enumeration success shape, email copy,
 * find URL / footer helpers, and robots/sitemap expectations.
 *
 * Run: npx tsx scripts/test-request-recover.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EMPTY_REQUEST_RECOVER,
  RATE_LIMIT_PER_EMAIL,
  RATE_LIMIT_PER_IP,
  RATE_LIMIT_WINDOW_HOURS,
  REQUEST_FIND_PATH,
  REQUEST_RECOVER_LOOKBACK_DAYS,
  REQUEST_RECOVER_MAX_LINKS,
  REQUEST_RECOVER_SUCCESS_MESSAGE,
  cityLabelForRecoverZip,
  formatRequestRecoverNotify,
  normalizeRecoverEmail,
  requestFindEmailFooterHtml,
  requestFindEmailFooterText,
  requestFindPath,
  requestFindUrl,
  requestRecoverSuccessResponse,
  validateRequestRecover,
} from "../src/lib/request-recover.ts";
import { formatHomeownerLeadConfirmation } from "../src/lib/request-tracker.ts";
import { formatHomeownerQuoteResponseNotify } from "../src/lib/lead-quote-responses.ts";
import { formatHomeownerMessageNotify } from "../src/lib/lead-messages.ts";
import { formatHomeownerCheckinNotify } from "../src/lib/homeowner-checkin.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// --- Constants / rate limits ---
assert.equal(RATE_LIMIT_WINDOW_HOURS, 1);
assert.equal(RATE_LIMIT_PER_IP, 5);
assert.equal(RATE_LIMIT_PER_EMAIL, 3);
assert.equal(REQUEST_RECOVER_LOOKBACK_DAYS, 180);
assert.equal(REQUEST_RECOVER_MAX_LINKS, 20);
assert.equal(REQUEST_FIND_PATH, "/request/find/");
assert.equal(requestFindPath(), "/request/find/");
assert.equal(
  requestFindUrl(),
  "https://michigangaragepros.com/request/find/",
);
assert.ok(
  REQUEST_RECOVER_SUCCESS_MESSAGE.includes(
    "If we have requests for that email",
  ),
);

// --- Email normalization / validation ---
assert.equal(normalizeRecoverEmail("  Owner@Example.COM "), "owner@example.com");
assert.equal(
  validateRequestRecover({
    ...EMPTY_REQUEST_RECOVER,
    email: "owner@example.com",
  }),
  null,
);
assert.equal(
  validateRequestRecover({ ...EMPTY_REQUEST_RECOVER, email: "not-an-email" }) !=
    null,
  true,
);
assert.equal(
  validateRequestRecover({ ...EMPTY_REQUEST_RECOVER, email: "" }) != null,
  true,
);

// --- Anti-enumeration response shape ---
const success = requestRecoverSuccessResponse();
assert.deepEqual(success, {
  ok: true,
  message: REQUEST_RECOVER_SUCCESS_MESSAGE,
});
assert.deepEqual(requestRecoverSuccessResponse(), success);

// --- City label helper ---
assert.equal(cityLabelForRecoverZip("48201"), "Detroit");
assert.ok(cityLabelForRecoverZip("00000").length > 0);

// --- Recovery email copy ---
const tokenA = "a".repeat(64);
const tokenB = "b".repeat(64);
const notify = formatRequestRecoverNotify({
  requests: [
    {
      leadId: 1,
      service: "Broken Spring",
      zip: "48201",
      cityLabel: "Detroit",
      createdAt: "2026-03-10T12:00:00Z",
      status: "new",
      trackingToken: tokenA,
      tokenIssued: false,
    },
    {
      leadId: 2,
      service: "Opener Repair",
      zip: "49503",
      cityLabel: "Grand Rapids",
      createdAt: "2026-02-01T12:00:00Z",
      status: "closed",
      trackingToken: tokenB,
      tokenIssued: true,
    },
  ],
});
assert.equal(notify.kind, "request-recover");
assert.match(notify.subject, /2 garage door quote request links/i);
assert.match(notify.text, /Broken Spring/);
assert.match(notify.text, /Detroit/);
assert.match(notify.text, /Mar 10, 2026/);
assert.match(notify.text, new RegExp(`/request/${tokenA}/`));
assert.match(notify.text, new RegExp(`/request/${tokenB}/`));
assert.match(notify.text, /Closed/);
assert.match(notify.html, /Broken Spring/);
assert.match(notify.html, new RegExp(`/request/${tokenA}/`));
assert.equal(notify.text.includes("owner@"), false, "no raw email echo");

const single = formatRequestRecoverNotify({
  requests: [
    {
      leadId: 3,
      service: "Repair",
      zip: "48104",
      cityLabel: "Ann Arbor",
      createdAt: "2026-03-01T00:00:00Z",
      status: "new",
      trackingToken: tokenA,
      tokenIssued: false,
    },
  ],
});
assert.match(single.subject, /Your garage door quote request link/i);

// --- Shared footer helpers ---
assert.match(requestFindEmailFooterText(), /Lost your link/);
assert.match(requestFindEmailFooterText(), /\/request\/find\//);
assert.match(requestFindEmailFooterHtml(), /Find your request/);
assert.match(requestFindEmailFooterHtml(), /\/request\/find\//);

// --- Request-related emails include recovery footer ---
const confirm = formatHomeownerLeadConfirmation({
  homeownerName: "Sam",
  service: "Repair",
  zip: "48201",
  trackUrl: `https://michigangaragepros.com/request/${tokenA}/`,
  routedCount: 1,
});
assert.match(confirm.text, /Lost your link/);
assert.match(confirm.html, /Find your request/);

const quote = formatHomeownerQuoteResponseNotify({
  homeownerName: "Sam",
  companyName: "Acme Doors",
  service: "Repair",
  estimateLabel: null,
  availabilityLabel: null,
  messagePreview: "We can help tomorrow.",
  trackUrl: `https://michigangaragepros.com/request/${tokenA}/`,
});
assert.match(quote.text, /\/request\/find\//);
assert.match(quote.html, /Find your request/);

const message = formatHomeownerMessageNotify({
  homeownerName: "Sam",
  companyName: "Acme Doors",
  service: "Repair",
  messagePreview: "Thanks for the photos.",
  trackUrl: `https://michigangaragepros.com/request/${tokenA}/`,
});
assert.match(message.text, /\/request\/find\//);
assert.match(message.html, /Find your request/);

const checkin = formatHomeownerCheckinNotify({
  homeownerName: "Sam",
  yesUrl: "https://michigangaragepros.com/check-in/?t=yes",
  notYetUrl: "https://michigangaragepros.com/check-in/?t=not",
  unsubUrl: "https://michigangaragepros.com/check-in/?t=unsub",
  trackUrl: `https://michigangaragepros.com/request/${tokenA}/`,
});
assert.match(checkin.text, /\/request\/find\//);
assert.match(checkin.html, /Find your request/);

// --- robots.txt already Disallow /request/ (covers /request/find/) ---
const robots = readFileSync(join(root, "public/robots.txt"), "utf8");
assert.match(robots, /Disallow:\s*\/request\//);

const generator = readFileSync(
  join(root, "scripts/generate-seo-files.mjs"),
  "utf8",
);
assert.match(generator, /Disallow: \/request\//);
assert.equal(
  /push\(\s*["']request/.test(generator),
  false,
  "sitemap must not include request find URLs",
);

// --- Entry-point wiring present in source ---
const leadForm = readFileSync(
  join(root, "src/components/LeadForm.tsx"),
  "utf8",
);
assert.match(leadForm, /\/request\/find\//);
assert.match(leadForm, /Find my request/);

const quoteFlow = readFileSync(
  join(root, "src/components/QuoteFlow.tsx"),
  "utf8",
);
assert.match(quoteFlow, /\/request\/find\//);
assert.match(quoteFlow, /Find my request/);

const footer = readFileSync(join(root, "src/components/Footer.tsx"), "utf8");
assert.match(footer, /\/request\/find\//);
assert.match(footer, /Find My Request/);

const findPage = readFileSync(
  join(root, "src/app/request/find/page.tsx"),
  "utf8",
);
assert.match(findPage, /noIndex:\s*true|robots:\s*\{\s*index:\s*false/);

const migration = readFileSync(
  join(root, "migrations/0048_request_link_recover.sql"),
  "utf8",
);
assert.match(migration, /request_link_recover_attempts/);

console.log("test-request-recover: ok");
