/**
 * Available-today helpers: Detroit expiry, badge visibility, duration presets,
 * and urgent-lead ranking preference (Featured still first).
 *
 * Run: npx tsx scripts/test-available-today.mjs
 */
import assert from "node:assert/strict";
import {
  AVAILABLE_TODAY_DURATION_OPTIONS,
  AVAILABLE_TODAY_NOTE_MAX,
  availableTodayFromRow,
  detroitCalendarDay,
  endOfDetroitDayIso,
  isUrgentLeadTiming,
  publicAvailableTodayBadge,
  resolveAvailableUntil,
  untilSixPmDetroitIso,
  validateAvailableTodayInput,
} from "../src/lib/available-today.ts";
import { rankAreaRouteCandidates } from "../src/lib/lead-routing.ts";

// --- Urgency detection ---
assert.equal(isUrgentLeadTiming("Today / Emergency"), true);
assert.equal(isUrgentLeadTiming("ASAP"), true);
assert.equal(isUrgentLeadTiming("This week"), false);
assert.equal(isUrgentLeadTiming("Flexible"), false);
assert.equal(isUrgentLeadTiming(""), false);

// --- Detroit day / end-of-day ---
const noonEastern = new Date("2026-03-15T16:00:00Z"); // 12:00 EDT
assert.equal(detroitCalendarDay(noonEastern), "2026-03-15");
const eod = endOfDetroitDayIso(noonEastern);
assert.ok(Date.parse(eod) > noonEastern.getTime(), "EOD after noon");
assert.equal(detroitCalendarDay(new Date(Date.parse(eod) - 1000)), "2026-03-15");
assert.equal(detroitCalendarDay(new Date(Date.parse(eod))), "2026-03-16");

// --- Duration presets ---
assert.ok(
  AVAILABLE_TODAY_DURATION_OPTIONS.some((o) => o.id === "rest_of_day"),
);
const in2h = resolveAvailableUntil({ duration: "2h" }, noonEastern);
assert.ok(
  Math.abs(Date.parse(in2h) - (noonEastern.getTime() + 2 * 3600_000)) < 2000,
);
const until6 = untilSixPmDetroitIso(noonEastern);
assert.ok(until6);
assert.ok(Date.parse(until6) > noonEastern.getTime());

// Past 6pm → until_6pm falls back to end of day
const evening = new Date("2026-03-15T23:30:00Z"); // 19:30 EDT
const until6Fallback = resolveAvailableUntil(
  { duration: "until_6pm" },
  evening,
);
assert.equal(until6Fallback, endOfDetroitDayIso(evening));

// --- From row / expiry ---
const active = availableTodayFromRow(
  {
    available_today: 1,
    available_today_until: new Date(Date.now() + 3600_000).toISOString(),
    available_today_note: "until 6pm",
    available_today_after_hours: 1,
    available_today_set_at: new Date().toISOString(),
  },
  new Date(),
);
assert.equal(active.active, true);
assert.equal(active.afterHours, true);
assert.equal(active.note, "until 6pm");
assert.equal(active.expired, false);

const expired = availableTodayFromRow(
  {
    available_today: 1,
    available_today_until: new Date(Date.now() - 60_000).toISOString(),
    available_today_note: null,
    available_today_after_hours: 0,
    available_today_set_at: null,
  },
  new Date(),
);
assert.equal(expired.active, false);
assert.equal(expired.expired, true);
assert.equal(expired.enabled, true);

const off = availableTodayFromRow(
  {
    available_today: 0,
    available_today_until: null,
    available_today_note: null,
    available_today_after_hours: 0,
    available_today_set_at: null,
  },
  new Date(),
);
assert.equal(off.active, false);
assert.equal(off.expired, false);

// --- Public badge ---
assert.equal(publicAvailableTodayBadge(null), null);
assert.equal(publicAvailableTodayBadge(expired), null);
assert.equal(
  publicAvailableTodayBadge(active, { claimed: false }),
  null,
  "never badge unclaimed",
);
const badge = publicAvailableTodayBadge(active, { claimed: true });
assert.ok(badge);
assert.match(badge.label, /Available today/);
assert.match(badge.label, /after-hours/i);
assert.equal(badge.note, "until 6pm");

// --- Validation ---
assert.equal(
  validateAvailableTodayInput({ enabled: true, note: "x".repeat(AVAILABLE_TODAY_NOTE_MAX + 1) }),
  `Note must be ${AVAILABLE_TODAY_NOTE_MAX} characters or fewer`,
);
assert.equal(
  validateAvailableTodayInput({
    enabled: true,
    until: new Date(Date.now() - 1000).toISOString(),
  }),
  "Until must be in the future",
);
assert.equal(
  validateAvailableTodayInput({ enabled: false }),
  null,
);

// --- Urgent ranking: available-today after Featured / home / service ---
const detroit = {
  slug: "detroit",
  name: "Detroit",
  state: "MI",
  region: "Southeast",
  nearby: ["Dearborn"],
};

function cand(partial) {
  return {
    companyId: partial.companyId ?? 1,
    companySlug: partial.companySlug,
    companyName: partial.companyName ?? partial.companySlug,
    email: partial.email ?? `${partial.companySlug}@example.com`,
    featured: partial.featured ?? false,
    citySlug: partial.citySlug ?? "detroit",
    homeCityMatch: partial.homeCityMatch ?? true,
    serviceMatch: partial.serviceMatch ?? true,
    stripeSubscriptionStatus: partial.stripeSubscriptionStatus ?? null,
    featuredPlan: partial.featuredPlan ?? null,
    featuredCity: partial.featuredCity ?? null,
    responsiveness: partial.responsiveness ?? null,
    availableToday: partial.availableToday ?? false,
  };
}

const pool = [
  cand({
    companySlug: "slow-pro",
    companyName: "Slow Pro",
    availableToday: false,
  }),
  cand({
    companySlug: "available-pro",
    companyName: "Available Pro",
    availableToday: true,
  }),
  cand({
    companySlug: "featured-pro",
    companyName: "Featured Pro",
    availableToday: false,
    stripeSubscriptionStatus: "active",
    featuredPlan: "statewide",
    featuredCity: "Detroit",
    featured: true,
  }),
  cand({
    companySlug: "available-featured",
    companyName: "Available Featured",
    availableToday: true,
    stripeSubscriptionStatus: "active",
    featuredPlan: "statewide",
    featuredCity: "Detroit",
    featured: true,
  }),
];

const urgentRanked = rankAreaRouteCandidates(pool, {
  leadCitySlug: "detroit",
  leadCity: detroit,
  cap: 4,
  preferAvailableToday: true,
});
assert.equal(
  urgentRanked[0].companySlug,
  "available-featured",
  "Featured + available still ranks first",
);
assert.equal(
  urgentRanked[1].companySlug,
  "featured-pro",
  "Featured never demoted below non-Featured",
);
assert.equal(
  urgentRanked[2].companySlug,
  "available-pro",
  "available-today organic beats non-available organic on urgent",
);
assert.equal(urgentRanked[3].companySlug, "slow-pro");

// Explicit: non-urgent does not prefer available-today over name
const namePool = [
  cand({ companySlug: "zebra", companyName: "Zebra", availableToday: true }),
  cand({ companySlug: "alpha", companyName: "Alpha", availableToday: false }),
];
const noPrefer = rankAreaRouteCandidates(namePool, {
  leadCitySlug: "detroit",
  leadCity: detroit,
  preferAvailableToday: false,
});
assert.deepEqual(
  noPrefer.map((r) => r.companySlug),
  ["alpha", "zebra"],
  "without preferAvailableToday, name order wins",
);
const yesPrefer = rankAreaRouteCandidates(namePool, {
  leadCitySlug: "detroit",
  leadCity: detroit,
  preferAvailableToday: true,
});
assert.deepEqual(
  yesPrefer.map((r) => r.companySlug),
  ["zebra", "alpha"],
  "with preferAvailableToday, capacity wins over name",
);

// Featured still beats available-today organic when urgent
const featVsAvail = rankAreaRouteCandidates(
  [
    cand({
      companySlug: "avail-organic",
      companyName: "Avail Organic",
      availableToday: true,
    }),
    cand({
      companySlug: "feat",
      companyName: "Feat",
      availableToday: false,
      stripeSubscriptionStatus: "active",
      featuredPlan: "statewide",
      featuredCity: "Detroit",
      featured: true,
    }),
  ],
  {
    leadCitySlug: "detroit",
    leadCity: detroit,
    preferAvailableToday: true,
  },
);
assert.deepEqual(
  featVsAvail.map((r) => r.companySlug),
  ["feat", "avail-organic"],
  "Featured precedence preserved over available-today",
);

console.log("test-available-today: ok");
