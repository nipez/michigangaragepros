/**
 * Assertions for instant claim self-serve verification helpers.
 * Run: npx tsx scripts/test-claim-verify.mjs
 */
import assert from "node:assert/strict";
import {
  CODE_LENGTH,
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MINUTES,
  SEND_RATE_LIMIT_PER_EMAIL,
  SEND_RATE_LIMIT_PER_IP,
  SEND_RATE_LIMIT_PER_LISTING,
  SEND_RATE_LIMIT_WINDOW_HOURS,
  domainsMatch,
  emailDomain,
  generateVerificationCode,
  hashVerificationCode,
  isClaimAutoVerifyMethod,
  isClaimVerifyMethod,
  maskEmail,
  normalizeEmail,
  resolveClaimVerifyOption,
  verificationMethodLabel,
  websiteHostname,
} from "../src/lib/claim-verify.ts";
import {
  VERIFY_SEND_MANUAL_FALLBACK_MESSAGE,
  VERIFY_SEND_MANUAL_FALLBACK_STATUS,
  claimVerifyManualFallbackResult,
} from "../src/lib/claim-verify-send.ts";

assert.equal(CODE_LENGTH, 6);
assert.equal(CODE_MAX_ATTEMPTS, 5);
assert.equal(CODE_TTL_MINUTES, 15);
assert.equal(SEND_RATE_LIMIT_WINDOW_HOURS, 1);
assert.equal(SEND_RATE_LIMIT_PER_IP, 5);
assert.equal(SEND_RATE_LIMIT_PER_LISTING, 3);
assert.equal(SEND_RATE_LIMIT_PER_EMAIL, 3);

assert.equal(normalizeEmail("  Owner@Example.COM "), "owner@example.com");
assert.equal(emailDomain("owner@Example.COM"), "example.com");
assert.equal(emailDomain("bad"), null);

assert.equal(websiteHostname("https://www.HallzysGarageDoor.com/"), "hallzysgaragedoor.com");
assert.equal(websiteHostname("http://www.mandrgaragedoorservice.com/"), "mandrgaragedoorservice.com");
assert.equal(
  websiteHostname(
    "https://www.overheaddoor.com/find-a-distributor/overhead-door-company-of-grand-traverse",
  ),
  "overheaddoor.com",
);
assert.equal(websiteHostname("precisedoorco.com"), "precisedoorco.com");
assert.equal(websiteHostname(""), null);
assert.equal(websiteHostname(null), null);

assert.equal(
  domainsMatch("hallzysgaragedoor.com", "hallzysgaragedoor.com"),
  true,
);
assert.equal(
  domainsMatch("owner@hallzysgaragedoor.com".split("@")[1], "www.hallzysgaragedoor.com"),
  true,
);
assert.equal(domainsMatch("gmail.com", "hallzysgaragedoor.com"), false);
assert.equal(domainsMatch("other.com", "hallzysgaragedoor.com"), false);
assert.equal(domainsMatch(null, "hallzysgaragedoor.com"), false);

assert.equal(maskEmail("owner@hallzysgaragedoor.com"), "o***@hallzysgaragedoor.com");
assert.equal(maskEmail("ab@x.com"), "a***@x.com");
assert.ok(!maskEmail("secret@company.com").includes("secret"));

const domainOpt = resolveClaimVerifyOption({
  listing: {
    website: "https://www.hallzysgaragedoor.com/",
    notifyEmail: null,
  },
  claimantEmail: "ops@hallzysgaragedoor.com",
});
assert.ok(domainOpt);
assert.equal(domainOpt.method, "domain-match");
assert.equal(domainOpt.targetEmail, "ops@hallzysgaragedoor.com");
assert.equal(domainOpt.maskedEmail, "o***@hallzysgaragedoor.com");

const freemail = resolveClaimVerifyOption({
  listing: {
    website: "https://www.hallzysgaragedoor.com/",
    notifyEmail: null,
  },
  claimantEmail: "ops@gmail.com",
});
assert.equal(freemail, null);

const noWebsite = resolveClaimVerifyOption({
  listing: { website: null, notifyEmail: null },
  claimantEmail: "ops@hallzysgaragedoor.com",
});
assert.equal(noWebsite, null);

const onFile = resolveClaimVerifyOption({
  listing: {
    website: "https://www.hallzysgaragedoor.com/",
    notifyEmail: "claims@hallzysgaragedoor.com",
  },
  claimantEmail: "someone@gmail.com",
});
assert.ok(onFile);
assert.equal(onFile.method, "auto-email-code");
assert.equal(onFile.targetEmail, "claims@hallzysgaragedoor.com");
assert.equal(onFile.maskedEmail, "c***@hallzysgaragedoor.com");
// Prefer on-file over domain-match even when claimant domain also matches.
const preferOnFile = resolveClaimVerifyOption({
  listing: {
    website: "https://www.hallzysgaragedoor.com/",
    notifyEmail: "claims@hallzysgaragedoor.com",
  },
  claimantEmail: "ops@hallzysgaragedoor.com",
});
assert.equal(preferOnFile?.method, "auto-email-code");

assert.equal(isClaimVerifyMethod("manual"), true);
assert.equal(isClaimVerifyMethod("domain-match"), true);
assert.equal(isClaimVerifyMethod("auto-email-code"), true);
assert.equal(isClaimVerifyMethod("sms"), false);
assert.equal(isClaimAutoVerifyMethod("domain-match"), true);
assert.equal(isClaimAutoVerifyMethod("manual"), false);

assert.equal(verificationMethodLabel("domain-match"), "Domain match");
assert.equal(verificationMethodLabel("auto-email-code"), "Auto email code");
assert.equal(verificationMethodLabel("manual"), "Manual review");
assert.equal(verificationMethodLabel(null), "—");

const code = generateVerificationCode();
assert.match(code, /^\d{6}$/);
const hashA = await hashVerificationCode(12, code);
const hashB = await hashVerificationCode(12, code);
const hashOtherClaim = await hashVerificationCode(99, code);
assert.equal(hashA, hashB);
assert.notEqual(hashA, hashOtherClaim);
assert.equal(hashA.length, 64);

// Delivery failure must not surface as HTTP 500 — clean 503 + manual fallback.
assert.equal(VERIFY_SEND_MANUAL_FALLBACK_STATUS, 503);
assert.notEqual(VERIFY_SEND_MANUAL_FALLBACK_STATUS, 500);
assert.ok(
  VERIFY_SEND_MANUAL_FALLBACK_MESSAGE.includes("We'll review manually"),
);
const fallback = claimVerifyManualFallbackResult();
assert.deepEqual(fallback, {
  ok: false,
  error: VERIFY_SEND_MANUAL_FALLBACK_MESSAGE,
  status: 503,
  manualFallback: true,
});
assert.equal(fallback.status < 500 || fallback.status === 503, true);
assert.ok(fallback.manualFallback);

console.log("test-claim-verify: ok");
