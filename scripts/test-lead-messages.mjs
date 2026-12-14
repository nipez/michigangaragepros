/**
 * Pure-helper assertions for homeowner ↔ pro message threads.
 * Run: npx tsx scripts/test-lead-messages.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MAX_MESSAGE_BODY_LEN,
  MESSAGE_SENDERS,
  NOTIFY_THROTTLE_MINUTES,
  RATE_LIMIT_PER_ACTOR,
  RATE_LIMIT_PER_IP,
  canCompanyMessageLead,
  canHomeownerMessageCompany,
  collapseWhitespace,
  companyHasEngaged,
  escapeHtml,
  formatCompanyMessageNotify,
  formatHomeownerMessageNotify,
  isMessageSender,
  messageActorKeyForCompany,
  messageActorKeyForLead,
  parseMessageBody,
} from "../src/lib/lead-messages.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

assert.deepEqual([...MESSAGE_SENDERS], ["homeowner", "company"]);
assert.equal(MAX_MESSAGE_BODY_LEN, 1000);
assert.equal(NOTIFY_THROTTLE_MINUTES, 10);
assert.equal(RATE_LIMIT_PER_ACTOR, 40);
assert.equal(RATE_LIMIT_PER_IP, 80);

assert.equal(isMessageSender("homeowner"), true);
assert.equal(isMessageSender("company"), true);
assert.equal(isMessageSender("admin"), false);

assert.equal(collapseWhitespace("  hello   world  "), "hello world");
assert.equal(escapeHtml(`<script>"x"&`), "&lt;script&gt;&quot;x&quot;&amp;");

assert.equal(messageActorKeyForLead(42), "lead:42");
assert.equal(messageActorKeyForCompany("acme-doors"), "company:acme-doors");

// --- Parse ---
const ok = parseMessageBody({ body: "  Can you come Tuesday?  " });
assert.equal("error" in ok, false);
if (!("error" in ok)) {
  assert.equal(ok.body, "Can you come Tuesday?");
}

const viaMessage = parseMessageBody({ message: "Alt field works" });
assert.equal("error" in viaMessage, false);
if (!("error" in viaMessage)) {
  assert.equal(viaMessage.body, "Alt field works");
}

assert.match(
  /** @type {{error:string}} */ (parseMessageBody({ body: "" })).error,
  /required/i,
);
assert.match(
  /** @type {{error:string}} */ (
    parseMessageBody({ body: "x".repeat(MAX_MESSAGE_BODY_LEN + 1) })
  ).error,
  /1000/,
);
assert.match(
  /** @type {{error:string}} */ (parseMessageBody(null)).error,
  /Invalid JSON/i,
);

// --- Engagement ---
assert.equal(companyHasEngaged({ firstActedAt: "2026-03-01" }), true);
assert.equal(companyHasEngaged({ companyStatus: "quoted" }), true);
assert.equal(companyHasEngaged({ hasQuoteResponse: true }), true);
assert.equal(companyHasEngaged({ companyStatus: "new" }), false);
assert.equal(companyHasEngaged({}), false);

// --- Homeowner write gates ---
assert.equal(
  canHomeownerMessageCompany({
    companySlug: "acme",
    hasQuoteResponse: true,
  }),
  true,
);
assert.equal(
  canHomeownerMessageCompany({
    companySlug: "acme",
    companyStatus: "new",
  }),
  false,
);
assert.equal(
  canHomeownerMessageCompany({
    companySlug: "acme",
    hasQuoteResponse: true,
    checkinResponse: "yes",
    helpedCompanySlug: "acme",
  }),
  true,
);
assert.equal(
  canHomeownerMessageCompany({
    companySlug: "other",
    hasQuoteResponse: true,
    checkinResponse: "yes",
    helpedCompanySlug: "acme",
  }),
  false,
);
assert.equal(
  canHomeownerMessageCompany({
    companySlug: "acme",
    firstActedAt: "2026-03-01",
    leadStatus: "closed",
    checkinOptOut: 1,
  }),
  false,
);

// --- Company write gates ---
assert.equal(
  canCompanyMessageLead({
    companySlug: "acme",
    leadStatus: "new",
  }),
  true,
);
assert.equal(
  canCompanyMessageLead({
    companySlug: "acme",
    checkinResponse: "yes",
    helpedCompanySlug: "acme",
  }),
  true,
);
assert.equal(
  canCompanyMessageLead({
    companySlug: "other",
    checkinResponse: "yes",
    helpedCompanySlug: "acme",
  }),
  false,
);
assert.equal(
  canCompanyMessageLead({
    companySlug: "acme",
    leadStatus: "closed",
    checkinOptOut: 1,
  }),
  false,
);
assert.equal(
  canCompanyMessageLead({
    companySlug: "acme",
    checkinResponse: "not_yet",
  }),
  true,
);

// --- Email formatters (escape + no email addresses of other party) ---
const homeownerMail = formatHomeownerMessageNotify({
  homeownerName: "Pat Smith",
  companyName: "Acme <Doors>",
  service: "Spring repair",
  messagePreview: 'We can do "Tuesday" & Wednesday',
  trackUrl: "https://michigangaragepros.com/request/abc/",
});
assert.match(homeownerMail.subject, /Acme/);
assert.match(homeownerMail.text, /View & reply|request page|Reply on your/i);
assert.match(homeownerMail.html, /&lt;Doors&gt;/);
assert.match(homeownerMail.html, /&quot;Tuesday&quot; &amp; Wednesday/);
assert.doesNotMatch(homeownerMail.text, /@acme/i);
assert.doesNotMatch(homeownerMail.html, /mailto:/i);

const companyMail = formatCompanyMessageNotify({
  companyName: "Acme Doors",
  homeownerName: "Pat <Smith>",
  service: "Opener",
  zip: "48201",
  messagePreview: 'Ask about "springs" & cables',
  manageUrl: "https://michigangaragepros.com/manage/tok/",
});
assert.match(companyMail.subject, /Pat/);
assert.match(companyMail.html, /&quot;springs&quot; &amp; cables/);
assert.match(companyMail.html, /Open lead inbox/);
assert.doesNotMatch(companyMail.text, /pat@/i);
assert.doesNotMatch(companyMail.html, /mailto:/i);

// Long preview truncation
const longPreview = formatHomeownerMessageNotify({
  homeownerName: "Pat",
  companyName: "Acme",
  service: "Repair",
  messagePreview: "y".repeat(200),
  trackUrl: "https://michigangaragepros.com/request/x/",
});
assert.ok(longPreview.text.includes("…"));
assert.ok(!longPreview.text.includes("y".repeat(200)));

// --- Migration present ---
const migration = readFileSync(
  join(root, "migrations/0042_lead_messages.sql"),
  "utf8",
);
assert.match(migration, /lead_message_threads/);
assert.match(migration, /lead_messages/);
assert.match(migration, /lead_message_write_attempts/);
assert.match(migration, /last_homeowner_notified_at/);
assert.match(migration, /last_company_notified_at/);

// package.json script
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
assert.equal(pkg.scripts["test:lead-messages"], "npx tsx scripts/test-lead-messages.mjs");

console.log("test-lead-messages: ok");
