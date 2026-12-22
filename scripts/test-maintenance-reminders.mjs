/**
 * Pure-helper assertions for seasonal maintenance reminders:
 * season windows, season keys, location resolve, quote hrefs, email copy,
 * blog CTA targeting, cron constant, and signup source normalize.
 *
 * Run: npx tsx scripts/test-maintenance-reminders.mjs
 */
import assert from "node:assert/strict";
import {
  MAINTENANCE_REMINDER_CRON,
  REMINDER_CONFIRM_TTL_SECONDS,
  REMINDER_SIGNUP_EMAIL_LIMIT,
  REMINDER_SIGNUP_IP_LIMIT,
  buildReminderQuoteHref,
  formatConfirmEmail,
  formatSeasonalReminderEmail,
  isMaintenanceReminderBlogPost,
  isReminderSeason,
  isReminderStatus,
  normalizeReminderEmail,
  normalizeReminderSignupSource,
  parseSeasonKey,
  reminderConfirmUrl,
  reminderGuidePath,
  reminderGuideUrl,
  reminderUnsubscribeUrl,
  resolveReminderLocation,
  seasonForDate,
  seasonKeyForDate,
} from "../src/lib/maintenance-reminders.ts";
import { SITE_URL } from "../src/data/site.ts";
import {
  isQuoteSourcePage,
  normalizeQuoteSourcePage,
} from "../src/lib/quote-links.ts";
import { sourcePageLabel } from "../src/lib/admin-metrics.ts";

assert.equal(MAINTENANCE_REMINDER_CRON, "0 * * * *");
assert.equal(REMINDER_CONFIRM_TTL_SECONDS, 7 * 24 * 60 * 60);
assert.equal(REMINDER_SIGNUP_IP_LIMIT, 8);
assert.equal(REMINDER_SIGNUP_EMAIL_LIMIT, 4);

assert.equal(isReminderStatus("pending"), true);
assert.equal(isReminderStatus("confirmed"), true);
assert.equal(isReminderStatus("unsubscribed"), true);
assert.equal(isReminderStatus("bogus"), false);
assert.equal(isReminderSeason("spring"), true);
assert.equal(isReminderSeason("fall"), true);
assert.equal(isReminderSeason("summer"), false);

assert.equal(normalizeReminderEmail("  Jordan@Example.COM "), "jordan@example.com");
assert.equal(normalizeReminderSignupSource("blog"), "blog");
assert.equal(normalizeReminderSignupSource("QUOTE"), "quote");
assert.equal(normalizeReminderSignupSource("nope"), "other");

// --- Season windows (UTC) ---
assert.equal(seasonForDate(new Date("2026-09-14T12:00:00Z")), null);
assert.equal(seasonForDate(new Date("2026-09-15T00:00:00Z")), "fall");
assert.equal(seasonForDate(new Date("2026-10-31T23:00:00Z")), "fall");
assert.equal(seasonForDate(new Date("2026-11-01T00:00:00Z")), null);
assert.equal(seasonForDate(new Date("2026-03-14T12:00:00Z")), null);
assert.equal(seasonForDate(new Date("2026-03-15T00:00:00Z")), "spring");
assert.equal(seasonForDate(new Date("2026-04-30T12:00:00Z")), "spring");
assert.equal(seasonForDate(new Date("2026-05-01T00:00:00Z")), null);

assert.equal(seasonKeyForDate(new Date("2026-10-01T12:00:00Z")), "2026-fall");
assert.equal(seasonKeyForDate(new Date("2026-03-20T12:00:00Z")), "2026-spring");
assert.equal(seasonKeyForDate(new Date("2026-07-01T12:00:00Z")), null);

assert.deepEqual(parseSeasonKey("2026-fall"), { year: 2026, season: "fall" });
assert.deepEqual(parseSeasonKey("2027-spring"), {
  year: 2027,
  season: "spring",
});
assert.equal(parseSeasonKey("2026-summer"), null);

// --- Location + quote href ---
const detroitZip = resolveReminderLocation({ zip: "48201" });
assert.equal(detroitZip.zip, "48201");
assert.equal(detroitZip.citySlug, "detroit");

const byCity = resolveReminderLocation({ location: "Grand Rapids" });
assert.equal(byCity.citySlug, "grand-rapids");

const emptyLoc = resolveReminderLocation({});
assert.equal(emptyLoc.citySlug, null);
assert.equal(emptyLoc.zip, null);

const quoteHref = buildReminderQuoteHref({
  citySlug: "detroit",
  zip: "48201",
});
assert.match(quoteHref, /^\/get-a-quote\/\?/);
assert.match(quoteHref, /service=Maintenance/);
assert.match(quoteHref, /src=reminder/);
assert.match(quoteHref, /city=detroit/);
assert.match(quoteHref, /zip=48201/);

assert.equal(isQuoteSourcePage("reminder"), true);
assert.equal(normalizeQuoteSourcePage("reminder"), "reminder");
assert.equal(sourcePageLabel("reminder"), "Seasonal reminders");

// --- URLs ---
assert.equal(
  reminderConfirmUrl("abc123"),
  `${SITE_URL}/reminders/confirm/?t=abc123`,
);
assert.equal(
  reminderUnsubscribeUrl("xyz"),
  `${SITE_URL}/api/reminders/unsubscribe/?t=xyz`,
);
assert.equal(
  reminderGuidePath("fall"),
  "/blog/fall-garage-door-maintenance-checklist-michigan/",
);
assert.equal(
  reminderGuidePath("spring"),
  "/blog/winter-garage-door-maintenance-checklist-michigan/",
);
assert.match(reminderGuideUrl("fall"), /^https?:\/\//);

// --- Email copy ---
const confirm = formatConfirmEmail({
  confirmUrl: "https://example.com/confirm",
  unsubUrl: "https://example.com/unsub",
});
assert.match(confirm.subject, /confirm/i);
assert.match(confirm.text, /https:\/\/example.com\/confirm/);
assert.match(confirm.html, /Confirm reminders/);
assert.match(confirm.html, /Unsubscribe/);

const fall = formatSeasonalReminderEmail({
  season: "fall",
  guideUrl: "https://example.com/fall",
  quoteUrl: "https://example.com/quote",
  unsubUrl: "https://example.com/unsub",
  cityName: "Detroit",
});
assert.match(fall.subject, /Fall/i);
assert.match(fall.text, /Detroit/);
assert.match(fall.text, /https:\/\/example.com\/fall/);
assert.match(fall.text, /https:\/\/example.com\/quote/);
assert.match(fall.html, /Unsubscribe/i);
assert.match(fall.html, /Get a maintenance quote/);

const spring = formatSeasonalReminderEmail({
  season: "spring",
  guideUrl: "https://example.com/spring",
  quoteUrl: "https://example.com/quote",
  unsubUrl: "https://example.com/unsub",
});
assert.match(spring.subject, /Spring/i);
assert.match(spring.text, /Michigan/);
assert.match(spring.html, /cost\/maintenance/);

// --- Blog CTA targeting ---
assert.equal(
  isMaintenanceReminderBlogPost({
    slug: "fall-garage-door-maintenance-checklist-michigan",
    relatedServiceSlugs: ["maintenance"],
  }),
  true,
);
assert.equal(
  isMaintenanceReminderBlogPost({
    slug: "winter-garage-door-maintenance-checklist-michigan",
    title: "Winter checklist",
  }),
  true,
);
assert.equal(
  isMaintenanceReminderBlogPost({
    slug: "garage-door-weatherstripping-bottom-seal-michigan",
  }),
  true,
);
assert.equal(
  isMaintenanceReminderBlogPost({
    slug: "how-to-choose-a-garage-door-pro",
    title: "How to choose",
    category: "Buying guides",
  }),
  false,
);

console.log("test-maintenance-reminders: ok");
