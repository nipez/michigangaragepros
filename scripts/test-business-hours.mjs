/**
 * Business hours / Open now helpers: Detroit DST, overnight windows,
 * closed days, validation, JSON-LD, and 24/7 emergency badge separation.
 *
 * Run: npx tsx scripts/test-business-hours.mjs
 */
import assert from "node:assert/strict";
import {
  BUSINESS_HOURS_TZ,
  detroitWeekdayAndMinutes,
  emptyWeeklySchedule,
  formatTime12h,
  getOpenStatus,
  isValidTimeHhMm,
  openingHoursSpecificationJsonLd,
  parseTimeToMinutes,
  parseWeeklyScheduleJson,
  publicBusinessHoursBadge,
  serializeWeeklySchedule,
  summarizeWeeklySchedule,
  validateBusinessHoursInput,
  WEEKDAY_KEYS,
} from "../src/lib/business-hours.ts";

// --- Time parsing ---
assert.equal(isValidTimeHhMm("08:00"), true);
assert.equal(isValidTimeHhMm("23:59"), true);
assert.equal(isValidTimeHhMm("24:00"), false);
assert.equal(isValidTimeHhMm("8:00"), false);
assert.equal(parseTimeToMinutes("09:30"), 9 * 60 + 30);
assert.equal(formatTime12h("00:00"), "12:00 AM");
assert.equal(formatTime12h("12:00"), "12:00 PM");
assert.equal(formatTime12h("17:05"), "5:05 PM");

// --- Detroit weekday + minutes (EST / EDT) ---
// 2026-01-15 17:00 UTC = 12:00 EST (UTC-5)
const winterNoon = new Date("2026-01-15T17:00:00Z");
const winterParts = detroitWeekdayAndMinutes(winterNoon);
assert.equal(winterParts.day, "thu");
assert.equal(winterParts.minutes, 12 * 60);
assert.equal(winterParts.calendarDay, "2026-01-15");

// 2026-07-15 16:00 UTC = 12:00 EDT (UTC-4)
const summerNoon = new Date("2026-07-15T16:00:00Z");
const summerParts = detroitWeekdayAndMinutes(summerNoon);
assert.equal(summerParts.day, "wed");
assert.equal(summerParts.minutes, 12 * 60);
assert.equal(summerParts.calendarDay, "2026-07-15");

// DST spring forward 2026-03-08 2am → 3am. 07:30 UTC = 03:30 EDT
const dstSpring = new Date("2026-03-08T07:30:00Z");
const dstSpringParts = detroitWeekdayAndMinutes(dstSpring);
assert.equal(dstSpringParts.calendarDay, "2026-03-08");
assert.equal(dstSpringParts.minutes, 3 * 60 + 30);

// DST fall back 2026-11-01. 06:30 UTC = 01:30 EST (after fallback)
const dstFall = new Date("2026-11-01T06:30:00Z");
const dstFallParts = detroitWeekdayAndMinutes(dstFall);
assert.equal(dstFallParts.calendarDay, "2026-11-01");
assert.equal(dstFallParts.minutes, 1 * 60 + 30);

assert.equal(BUSINESS_HOURS_TZ, "America/Detroit");

// --- Schedule helpers ---
const weekday9to5 = emptyWeeklySchedule();
for (const d of ["mon", "tue", "wed", "thu", "fri"]) {
  weekday9to5[d] = { closed: false, open: "09:00", close: "17:00" };
}

const parsed = parseWeeklyScheduleJson(serializeWeeklySchedule(weekday9to5));
assert.ok(parsed);
assert.deepEqual(parsed.mon, { closed: false, open: "09:00", close: "17:00" });
assert.deepEqual(parsed.sun, { closed: true });

assert.equal(parseWeeklyScheduleJson(null), null);
assert.equal(parseWeeklyScheduleJson(""), null);
assert.equal(parseWeeklyScheduleJson("{not json"), null);
assert.equal(parseWeeklyScheduleJson("{}"), null); // incomplete

// --- Validation ---
const ok = validateBusinessHoursInput({
  schedule: weekday9to5,
  emergency24_7: true,
});
assert.equal(ok.ok, true);
if (ok.ok) {
  assert.equal(ok.emergency24_7, true);
  assert.ok(ok.schedule);
}

const cleared = validateBusinessHoursInput({
  schedule: null,
  emergency24_7: false,
});
assert.equal(cleared.ok, true);
if (cleared.ok) assert.equal(cleared.schedule, null);

const badTime = validateBusinessHoursInput({
  schedule: {
    ...weekday9to5,
    mon: { closed: false, open: "9:00", close: "17:00" },
  },
});
assert.equal(badTime.ok, false);

const sameOpenClose = validateBusinessHoursInput({
  schedule: {
    ...weekday9to5,
    mon: { closed: false, open: "09:00", close: "09:00" },
  },
});
assert.equal(sameOpenClose.ok, false);

// --- Open now: weekday window ---
// Thursday 2026-01-15 12:00 EST — open
const openStatus = getOpenStatus(weekday9to5, winterNoon);
assert.equal(openStatus.kind, "open");
assert.match(openStatus.label ?? "", /Open now/);
assert.match(openStatus.label ?? "", /5:00 PM/);
assert.equal(openStatus.closesAt, "17:00");

// Thursday 08:00 EST = 13:00 UTC — closed, opens at 9
const beforeOpen = getOpenStatus(
  weekday9to5,
  new Date("2026-01-15T13:00:00Z"),
);
assert.equal(beforeOpen.kind, "closed");
assert.match(beforeOpen.label ?? "", /Opens at 9:00 AM/);
assert.equal(beforeOpen.opensAt, "09:00");

// Thursday 18:00 EST = 23:00 UTC — closed, next open Friday
const afterClose = getOpenStatus(
  weekday9to5,
  new Date("2026-01-15T23:00:00Z"),
);
assert.equal(afterClose.kind, "closed");
assert.match(afterClose.label ?? "", /Friday/);
assert.equal(afterClose.opensAt, "09:00");
assert.equal(afterClose.nextDay, "fri");

// Saturday — closed day, opens Monday
const saturday = getOpenStatus(
  weekday9to5,
  new Date("2026-01-17T17:00:00Z"), // Sat noon EST
);
assert.equal(saturday.kind, "closed");
assert.match(saturday.label ?? "", /Monday/);
assert.equal(saturday.nextDay, "mon");

// Unknown schedule — never claim closed
const unknown = getOpenStatus(null, winterNoon);
assert.equal(unknown.kind, "unknown");
assert.equal(unknown.label, null);

// --- Overnight hours (Fri 22:00 → Sat 02:00) ---
const overnight = emptyWeeklySchedule();
overnight.fri = { closed: false, open: "22:00", close: "02:00" };
overnight.sat = { closed: true };

// Friday 23:00 EST = Sat 04:00 UTC
const friLate = getOpenStatus(
  overnight,
  new Date("2026-01-17T04:00:00Z"),
);
assert.equal(friLate.kind, "open");
assert.equal(friLate.closesAt, "02:00");

// Saturday 01:00 EST = 06:00 UTC — still open from Friday overnight
const satEarly = getOpenStatus(
  overnight,
  new Date("2026-01-17T06:00:00Z"),
);
assert.equal(satEarly.kind, "open");
assert.match(satEarly.label ?? "", /Closes at 2:00 AM/);

// Saturday 03:00 EST = 08:00 UTC — closed
const satLate = getOpenStatus(
  overnight,
  new Date("2026-01-17T08:00:00Z"),
);
assert.equal(satLate.kind, "closed");

// --- All open days identical summary ---
const summary = summarizeWeeklySchedule(weekday9to5);
assert.ok(summary);
assert.match(summary, /Mon–Fri/);

// --- JSON-LD ---
const specs = openingHoursSpecificationJsonLd(weekday9to5);
assert.ok(specs);
assert.equal(specs.length, 5);
assert.equal(specs[0]["@type"], "OpeningHoursSpecification");
assert.equal(specs[0].dayOfWeek, "Monday");
assert.equal(specs[0].opens, "09:00");
assert.equal(specs[0].closes, "17:00");
assert.equal(openingHoursSpecificationJsonLd(null), null);

const allClosed = emptyWeeklySchedule();
assert.equal(openingHoursSpecificationJsonLd(allClosed), null);

// --- Public badge: 24/7 emergency without schedule ---
const emergencyOnly = publicBusinessHoursBadge({
  schedule: null,
  emergency24_7: true,
  updatedAt: null,
});
assert.ok(emergencyOnly);
assert.equal(emergencyOnly.emergency24_7, true);
assert.equal(emergencyOnly.openNow, false);
assert.equal(emergencyOnly.openStatusLabel, null);

const withBoth = publicBusinessHoursBadge(
  {
    schedule: weekday9to5,
    emergency24_7: true,
    updatedAt: null,
  },
  winterNoon,
);
assert.ok(withBoth);
assert.equal(withBoth.openNow, true);
assert.equal(withBoth.emergency24_7, true);
assert.match(withBoth.openStatusLabel ?? "", /Open now/);

const none = publicBusinessHoursBadge({
  schedule: null,
  emergency24_7: false,
  updatedAt: null,
});
assert.equal(none, null);

// Full week keys present after emptyWeeklySchedule
assert.equal(WEEKDAY_KEYS.length, 7);

console.log("test-business-hours: ok");
