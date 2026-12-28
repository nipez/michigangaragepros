/**
 * Structured weekly business hours + 24/7 emergency flag.
 *
 * Schedule is known only when claimed companies save it from /manage/.
 * Never invent open/closed from free-text hours. "Open now" is computed in
 * America/Detroit (DST-aware); public pages hydrate schedule client-side so
 * edge-cached HTML cannot serve a stale Open-now claim.
 */

import type { D1Database } from "@cloudflare/workers-types";
import {
  clientIpFromRequest,
  hashRecoverIp,
} from "@/lib/manage-recover";
import { utcDay } from "@/lib/listing-stats";

export const BUSINESS_HOURS_TZ = "America/Detroit";

export const WEEKDAY_KEYS = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;

export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

export const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/** schema.org DayOfWeek names. */
export const WEEKDAY_SCHEMA: Record<WeekdayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const WEEKDAY_FROM_JS: WeekdayKey[] = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
];

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type DayHoursOpen = {
  closed: false;
  /** 24h HH:MM local (America/Detroit). */
  open: string;
  /** 24h HH:MM local. May be earlier than open for overnight windows. */
  close: string;
};

export type DayHoursClosed = { closed: true };

export type DayHours = DayHoursOpen | DayHoursClosed;

/** Full weekly schedule — every weekday must be set when saved. */
export type WeeklySchedule = Record<WeekdayKey, DayHours>;

export type CompanyBusinessHours = {
  /** Null when the company has not set structured hours. */
  schedule: WeeklySchedule | null;
  emergency24_7: boolean;
  updatedAt: string | null;
};

export type OpenStatusKind =
  | "unknown"
  | "open"
  | "closed"
  | "open_24h_day";

export type OpenStatus = {
  kind: OpenStatusKind;
  /** Short homeowner-facing label, or null when unknown. */
  label: string | null;
  /** HH:MM when currently open and we know today's/tonight's close. */
  closesAt: string | null;
  /** HH:MM of the next open when currently closed. */
  opensAt: string | null;
  /** Weekday key for closesAt / opensAt context. */
  nextDay: WeekdayKey | null;
};

export type BusinessHoursPublicBadge = {
  /** "Open now", "Closes at 5:00 PM", etc. — null when unknown. */
  openStatusLabel: string | null;
  openNow: boolean;
  emergency24_7: boolean;
  /** Compact weekly summary for cards, or null. */
  hoursSummary: string | null;
};

export type BusinessHoursAdminMetrics = {
  companiesWithSchedule: number;
  companiesEmergency24_7: number;
  claimedWithSchedule: number;
  claimedEmergency24_7: number;
  editsInWindow: number;
  uniqueProsEdited: number;
  filterOpenNowClicks: number;
  filterEmergency24_7Clicks: number;
};

export const EMPTY_BUSINESS_HOURS: CompanyBusinessHours = {
  schedule: null,
  emergency24_7: false,
  updatedAt: null,
};

/** Saves / attempts per claimed company per window. */
export const HOURS_EDIT_RATE_LIMIT_PER_COMPANY = 30;
/** Attempts from one IP across companies per window. */
export const HOURS_EDIT_RATE_LIMIT_PER_IP = 60;
export const HOURS_EDIT_RATE_LIMIT_WINDOW_HOURS = 1;

export const HOURS_FILTER_FUNNEL_EVENTS = [
  "open_now",
  "emergency_24_7",
] as const;
export type HoursFilterFunnelEvent =
  (typeof HOURS_FILTER_FUNNEL_EVENTS)[number];

export const HOURS_FILTER_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const HOURS_FILTER_FUNNEL_RATE_LIMIT_MAX = 40;
export const HOURS_FILTER_FUNNEL_MAX_BODY_BYTES = 256;

const hoursFilterHits = new Map<string, number[]>();

export function resetHoursFilterFunnelRateLimitForTests(): void {
  hoursFilterHits.clear();
}

export function isHoursFilterFunnelEvent(
  value: string,
): value is HoursFilterFunnelEvent {
  return (HOURS_FILTER_FUNNEL_EVENTS as readonly string[]).includes(value);
}

export function consumeHoursFilterFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = HOURS_FILTER_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = HOURS_FILTER_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = hoursFilterHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hoursFilterHits.set(key, recent);
    return true;
  }
  recent.push(now);
  hoursFilterHits.set(key, recent);
  if (hoursFilterHits.size > 5_000) {
    for (const [k, times] of hoursFilterHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) hoursFilterHits.delete(k);
      else hoursFilterHits.set(k, keep);
    }
  }
  return false;
}

export { clientIpFromRequest };

export async function hashHoursEditIp(ip: string): Promise<string> {
  return hashRecoverIp(ip);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function isValidTimeHhMm(value: string): boolean {
  return TIME_RE.test(value.trim());
}

export function parseTimeToMinutes(hhmm: string): number | null {
  const m = TIME_RE.exec(hhmm.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minutesToHhMm(total: number): string {
  const mins = ((Math.floor(total) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

/** Format HH:MM as "8:00 AM" / "5:30 PM" for homeowner UI. */
export function formatTime12h(hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm);
  if (mins == null) return hhmm;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

export function prevWeekday(day: WeekdayKey): WeekdayKey {
  const i = WEEKDAY_KEYS.indexOf(day);
  return WEEKDAY_KEYS[(i + 6) % 7]!;
}

export function nextWeekday(day: WeekdayKey): WeekdayKey {
  const i = WEEKDAY_KEYS.indexOf(day);
  return WEEKDAY_KEYS[(i + 1) % 7]!;
}

/**
 * Current weekday + minutes-since-midnight in America/Detroit.
 * Uses Intl so DST transitions are correct without hard-coded offsets.
 */
export function detroitWeekdayAndMinutes(now: Date = new Date()): {
  day: WeekdayKey;
  minutes: number;
  /** Calendar YYYY-MM-DD in Detroit. */
  calendarDay: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_HOURS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const weekdayShort = get("weekday").toLowerCase(); // "mon", "tue", …
  const map: Record<string, WeekdayKey> = {
    mon: "mon",
    tue: "tue",
    wed: "wed",
    thu: "thu",
    fri: "fri",
    sat: "sat",
    sun: "sun",
  };
  let day = map[weekdayShort];
  if (!day) {
    // Fallback via UTC offset-aware local Date parts
    const asLocal = new Date(
      now.toLocaleString("en-US", { timeZone: BUSINESS_HOURS_TZ }),
    );
    day = WEEKDAY_FROM_JS[asLocal.getDay()]!;
  }

  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  const year = get("year");
  const month = get("month");
  const calendarDayNum = get("day");

  return {
    day,
    minutes:
      (Number.isFinite(hour) ? hour : 0) * 60 +
      (Number.isFinite(minute) ? minute : 0),
    calendarDay: `${year}-${month}-${calendarDayNum}`,
  };
}

export function emptyWeeklySchedule(): WeeklySchedule {
  return {
    mon: { closed: true },
    tue: { closed: true },
    wed: { closed: true },
    thu: { closed: true },
    fri: { closed: true },
    sat: { closed: true },
    sun: { closed: true },
  };
}

function normalizeDayHours(raw: unknown): DayHours | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.closed === true || obj.closed === 1 || obj.closed === "1") {
    return { closed: true };
  }
  if (obj.closed === false || obj.closed === 0 || obj.closed === "0") {
    const open = typeof obj.open === "string" ? obj.open.trim() : "";
    const close = typeof obj.close === "string" ? obj.close.trim() : "";
    if (!isValidTimeHhMm(open) || !isValidTimeHhMm(close)) return null;
    if (open === close) return null; // use closed or a real window
    return { closed: false, open, close };
  }
  return null;
}

/** Parse stored JSON; returns null when missing/invalid (treat as unknown). */
export function parseWeeklyScheduleJson(
  raw: string | null | undefined,
): WeeklySchedule | null {
  if (!raw?.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  const out = {} as WeeklySchedule;
  for (const key of WEEKDAY_KEYS) {
    const day = normalizeDayHours(obj[key]);
    if (!day) return null;
    out[key] = day;
  }
  return out;
}

export function serializeWeeklySchedule(schedule: WeeklySchedule): string {
  const out: Record<string, DayHours> = {};
  for (const key of WEEKDAY_KEYS) {
    const day = schedule[key];
    out[key] = day.closed
      ? { closed: true }
      : { closed: false, open: day.open, close: day.close };
  }
  return JSON.stringify(out);
}

/**
 * Validate a manage-page payload. Pass schedule:null to clear structured hours.
 */
export function validateBusinessHoursInput(input: {
  schedule?: unknown;
  emergency24_7?: unknown;
}): { ok: true; schedule: WeeklySchedule | null; emergency24_7: boolean } | {
  ok: false;
  error: string;
} {
  const emergency24_7 = Boolean(input.emergency24_7);

  if (input.schedule === null) {
    return { ok: true, schedule: null, emergency24_7 };
  }
  if (input.schedule === undefined) {
    return { ok: false, error: "Missing schedule" };
  }
  if (typeof input.schedule !== "object") {
    return { ok: false, error: "Invalid schedule" };
  }

  const obj = input.schedule as Record<string, unknown>;
  const out = {} as WeeklySchedule;
  for (const key of WEEKDAY_KEYS) {
    if (!(key in obj)) {
      return { ok: false, error: `Missing hours for ${WEEKDAY_LABELS[key]}` };
    }
    const day = normalizeDayHours(obj[key]);
    if (!day) {
      return {
        ok: false,
        error: `Invalid hours for ${WEEKDAY_LABELS[key]} (use closed, or open/close as HH:MM)`,
      };
    }
    out[key] = day;
  }
  return { ok: true, schedule: out, emergency24_7 };
}

function isWithinWindow(
  minutes: number,
  openMins: number,
  closeMins: number,
): boolean {
  if (openMins < closeMins) {
    return minutes >= openMins && minutes < closeMins;
  }
  // Overnight: open from open→midnight OR midnight→close
  return minutes >= openMins || minutes < closeMins;
}

/**
 * Compute open/closed status from a known schedule.
 * Returns kind "unknown" only when schedule is null — never invent closed.
 */
export function getOpenStatus(
  schedule: WeeklySchedule | null,
  now: Date = new Date(),
): OpenStatus {
  if (!schedule) {
    return {
      kind: "unknown",
      label: null,
      closesAt: null,
      opensAt: null,
      nextDay: null,
    };
  }

  const { day, minutes } = detroitWeekdayAndMinutes(now);
  const today = schedule[day];
  const yesterdayKey = prevWeekday(day);
  const yesterday = schedule[yesterdayKey];

  // Spillover from yesterday's overnight window
  if (
    yesterday &&
    !yesterday.closed &&
    parseTimeToMinutes(yesterday.open)! > parseTimeToMinutes(yesterday.close)!
  ) {
    const closeMins = parseTimeToMinutes(yesterday.close)!;
    if (minutes < closeMins) {
      return {
        kind: "open",
        label: `Open now · Closes at ${formatTime12h(yesterday.close)}`,
        closesAt: yesterday.close,
        opensAt: null,
        nextDay: day,
      };
    }
  }

  if (today.closed) {
    const next = findNextOpen(schedule, day, minutes, true);
    return {
      kind: "closed",
      label: next
        ? `Closed · Opens ${WEEKDAY_LABELS[next.day]} at ${formatTime12h(next.open)}`
        : "Closed",
      closesAt: null,
      opensAt: next?.open ?? null,
      nextDay: next?.day ?? null,
    };
  }

  const openMins = parseTimeToMinutes(today.open)!;
  const closeMins = parseTimeToMinutes(today.close)!;

  if (isWithinWindow(minutes, openMins, closeMins)) {
    // Same-calendar-day close when overnight and still before midnight
    if (openMins > closeMins && minutes >= openMins) {
      return {
        kind: "open",
        label: `Open now · Closes at ${formatTime12h(today.close)}`,
        closesAt: today.close,
        opensAt: null,
        nextDay: nextWeekday(day),
      };
    }
    return {
      kind: "open",
      label: `Open now · Closes at ${formatTime12h(today.close)}`,
      closesAt: today.close,
      opensAt: null,
      nextDay: day,
    };
  }

  if (openMins < closeMins && minutes < openMins) {
    return {
      kind: "closed",
      label: `Closed · Opens at ${formatTime12h(today.open)}`,
      closesAt: null,
      opensAt: today.open,
      nextDay: day,
    };
  }

  // After close today (or before overnight open)
  const next = findNextOpen(schedule, day, minutes, false);
  return {
    kind: "closed",
    label: next
      ? next.day === day
        ? `Closed · Opens at ${formatTime12h(next.open)}`
        : `Closed · Opens ${WEEKDAY_LABELS[next.day]} at ${formatTime12h(next.open)}`
      : "Closed",
    closesAt: null,
    opensAt: next?.open ?? null,
    nextDay: next?.day ?? null,
  };
}

function findNextOpen(
  schedule: WeeklySchedule,
  fromDay: WeekdayKey,
  fromMinutes: number,
  /** When true, skip any remaining window today (day is closed). */
  skipToday: boolean,
): { day: WeekdayKey; open: string } | null {
  for (let i = 0; i < 7; i++) {
    let day = fromDay;
    for (let j = 0; j < i; j++) day = nextWeekday(day);
    const entry = schedule[day];
    if (entry.closed) continue;
    if (i === 0 && !skipToday) {
      const openMins = parseTimeToMinutes(entry.open)!;
      if (fromMinutes < openMins) {
        return { day, open: entry.open };
      }
      continue;
    }
    if (i === 0 && skipToday) continue;
    return { day, open: entry.open };
  }
  return null;
}

/** Compact one-line summary e.g. "Mon–Fri 8am–5pm" when pattern is simple. */
export function summarizeWeeklySchedule(
  schedule: WeeklySchedule | null,
): string | null {
  if (!schedule) return null;

  const openDays = WEEKDAY_KEYS.filter((d) => !schedule[d].closed);
  if (openDays.length === 0) return "Closed all week";

  const sig = (d: WeekdayKey) => {
    const e = schedule[d];
    if (e.closed) return "closed";
    return `${e.open}-${e.close}`;
  };

  // Group consecutive days with identical hours
  const groups: { days: WeekdayKey[]; hours: string }[] = [];
  for (const d of WEEKDAY_KEYS) {
    const hours = sig(d);
    const last = groups[groups.length - 1];
    if (last && last.hours === hours) {
      last.days.push(d);
    } else {
      groups.push({ days: [d], hours });
    }
  }

  const openGroups = groups.filter((g) => g.hours !== "closed");
  if (openGroups.length === 0) return "Closed all week";

  const shortDay: Record<WeekdayKey, string> = {
    mon: "Mon",
    tue: "Tue",
    wed: "Wed",
    thu: "Thu",
    fri: "Fri",
    sat: "Sat",
    sun: "Sun",
  };

  const parts = openGroups.map((g) => {
    const [o, c] = g.hours.split("-");
    const range =
      g.days.length === 1
        ? shortDay[g.days[0]!]
        : `${shortDay[g.days[0]!]}–${shortDay[g.days[g.days.length - 1]!]}`;
    return `${range} ${formatTime12h(o!).replace(":00 ", "")}–${formatTime12h(c!).replace(":00 ", "")}`;
  });

  // Keep card-sized
  const joined = parts.join(", ");
  return joined.length > 48 ? parts[0]! : joined;
}

export function openingHoursSpecificationJsonLd(
  schedule: WeeklySchedule | null,
): Array<Record<string, string>> | null {
  if (!schedule) return null;
  const specs: Array<Record<string, string>> = [];
  for (const key of WEEKDAY_KEYS) {
    const day = schedule[key];
    if (day.closed) continue;
    specs.push({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: WEEKDAY_SCHEMA[key],
      opens: day.open,
      closes: day.close,
    });
  }
  return specs.length > 0 ? specs : null;
}

export function businessHoursFromRow(row: {
  hours_schedule_json?: string | null;
  emergency_24_7?: number | null;
  hours_schedule_updated_at?: string | null;
}): CompanyBusinessHours {
  return {
    schedule: parseWeeklyScheduleJson(row.hours_schedule_json),
    emergency24_7: Boolean(row.emergency_24_7),
    updatedAt: row.hours_schedule_updated_at?.trim() || null,
  };
}

export function publicBusinessHoursBadge(
  hours: CompanyBusinessHours | null | undefined,
  now: Date = new Date(),
): BusinessHoursPublicBadge | null {
  if (!hours) return null;
  const hasSchedule = hours.schedule != null;
  const emergency = hours.emergency24_7;
  if (!hasSchedule && !emergency) return null;

  const status = getOpenStatus(hours.schedule, now);
  return {
    openStatusLabel: status.label,
    openNow: status.kind === "open",
    emergency24_7: emergency,
    hoursSummary: summarizeWeeklySchedule(hours.schedule),
  };
}

type HoursRow = {
  slug?: string;
  hours_schedule_json: string | null;
  emergency_24_7: number | null;
  hours_schedule_updated_at: string | null;
};

export async function getCompanyBusinessHours(
  db: D1Database,
  slug: string,
): Promise<CompanyBusinessHours | null> {
  const row = await db
    .prepare(
      `SELECT hours_schedule_json,
              COALESCE(emergency_24_7, 0) AS emergency_24_7,
              hours_schedule_updated_at
       FROM companies WHERE slug = ? LIMIT 1`,
    )
    .bind(slug)
    .first<HoursRow>();
  if (!row) return null;
  return businessHoursFromRow(row);
}

export async function loadBusinessHoursBySlugs(
  db: D1Database,
  slugs: string[],
): Promise<Record<string, CompanyBusinessHours>> {
  const unique = [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].slice(
    0,
    80,
  );
  const out: Record<string, CompanyBusinessHours> = {};
  for (const s of unique) out[s] = { ...EMPTY_BUSINESS_HOURS };
  if (unique.length === 0) return out;

  const placeholders = unique.map(() => "?").join(",");
  const results = await db
    .prepare(
      `SELECT slug, hours_schedule_json,
              COALESCE(emergency_24_7, 0) AS emergency_24_7,
              hours_schedule_updated_at
       FROM companies WHERE slug IN (${placeholders})`,
    )
    .bind(...unique)
    .all<HoursRow & { slug: string }>();

  for (const row of results?.results ?? []) {
    out[row.slug] = businessHoursFromRow(row);
  }
  return out;
}

export async function setCompanyBusinessHours(
  db: D1Database,
  slug: string,
  input: { schedule: WeeklySchedule | null; emergency24_7: boolean },
  now: Date = new Date(),
): Promise<CompanyBusinessHours | null> {
  const updatedAt = now.toISOString();
  const json =
    input.schedule == null ? null : serializeWeeklySchedule(input.schedule);

  const result = await db
    .prepare(
      `UPDATE companies
       SET hours_schedule_json = ?,
           emergency_24_7 = ?,
           hours_schedule_updated_at = ?
       WHERE slug = ?`,
    )
    .bind(json, input.emergency24_7 ? 1 : 0, updatedAt, slug)
    .run();

  if (!result.success) return null;
  // D1 may not set meta.changes reliably — re-read
  return getCompanyBusinessHours(db, slug);
}

export async function isHoursEditRateLimited(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<boolean> {
  const windowStart = `-${HOURS_EDIT_RATE_LIMIT_WINDOW_HOURS} hours`;
  const companyCount = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM hours_schedule_edit_attempts
       WHERE company_slug = ?
         AND datetime(created_at) >= datetime('now', ?)`,
    )
    .bind(companySlug, windowStart)
    .first<{ n: number }>();
  const ipCount = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM hours_schedule_edit_attempts
       WHERE ip_hash = ?
         AND datetime(created_at) >= datetime('now', ?)`,
    )
    .bind(ipHash, windowStart)
    .first<{ n: number }>();

  return (
    Number(companyCount?.n ?? 0) >= HOURS_EDIT_RATE_LIMIT_PER_COMPANY ||
    Number(ipCount?.n ?? 0) >= HOURS_EDIT_RATE_LIMIT_PER_IP
  );
}

export async function recordHoursEditAttempt(
  db: D1Database,
  input: { companySlug: string; ipHash: string; changed: boolean },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO hours_schedule_edit_attempts
         (company_slug, ip_hash, changed)
       VALUES (?, ?, ?)`,
    )
    .bind(input.companySlug, input.ipHash, input.changed ? 1 : 0)
    .run();
}

export async function bumpHoursFilterFunnel(
  db: D1Database,
  event: HoursFilterFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const col =
    event === "open_now" ? "open_now_clicks" : "emergency_24_7_clicks";
  await db
    .prepare(
      `INSERT INTO hours_filter_funnel_daily (day, ${col})
       VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET ${col} = ${col} + 1`,
    )
    .bind(day)
    .run();
}

export async function loadHoursFilterFunnelTotals(
  db: D1Database,
  options: { startDay: string; endDay: string },
): Promise<{ openNowClicks: number; emergency24_7Clicks: number }> {
  const row = await db
    .prepare(
      `SELECT
         COALESCE(SUM(open_now_clicks), 0) AS open_now,
         COALESCE(SUM(emergency_24_7_clicks), 0) AS emergency
       FROM hours_filter_funnel_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(options.startDay, options.endDay)
    .first<{ open_now: number; emergency: number }>();
  return {
    openNowClicks: Number(row?.open_now ?? 0),
    emergency24_7Clicks: Number(row?.emergency ?? 0),
  };
}

export async function loadBusinessHoursMetrics(
  db: D1Database,
  options: { startDay: string; endDay: string },
): Promise<BusinessHoursAdminMetrics> {
  const coverage = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN hours_schedule_json IS NOT NULL
                   AND trim(hours_schedule_json) != '' THEN 1 ELSE 0 END) AS with_schedule,
         SUM(CASE WHEN COALESCE(emergency_24_7, 0) = 1 THEN 1 ELSE 0 END) AS emergency,
         SUM(CASE WHEN COALESCE(claimed, 0) = 1
                   AND hours_schedule_json IS NOT NULL
                   AND trim(hours_schedule_json) != '' THEN 1 ELSE 0 END) AS claimed_schedule,
         SUM(CASE WHEN COALESCE(claimed, 0) = 1
                   AND COALESCE(emergency_24_7, 0) = 1 THEN 1 ELSE 0 END) AS claimed_emergency
       FROM companies`,
    )
    .first<{
      with_schedule: number | null;
      emergency: number | null;
      claimed_schedule: number | null;
      claimed_emergency: number | null;
    }>();

  let editsInWindow = 0;
  let uniqueProsEdited = 0;
  try {
    const edits = await db
      .prepare(
        `SELECT COUNT(*) AS n,
                COUNT(DISTINCT company_slug) AS pros
         FROM hours_schedule_edit_attempts
         WHERE changed = 1
           AND date(created_at) >= date(?)
           AND date(created_at) <= date(?)`,
      )
      .bind(options.startDay, options.endDay)
      .first<{ n: number; pros: number }>();
    editsInWindow = Number(edits?.n ?? 0);
    uniqueProsEdited = Number(edits?.pros ?? 0);
  } catch (err) {
    console.error("business-hours edit metrics failed", err);
  }

  let filterOpenNowClicks = 0;
  let filterEmergency24_7Clicks = 0;
  try {
    const filters = await loadHoursFilterFunnelTotals(db, options);
    filterOpenNowClicks = filters.openNowClicks;
    filterEmergency24_7Clicks = filters.emergency24_7Clicks;
  } catch (err) {
    console.error("business-hours filter metrics failed", err);
  }

  return {
    companiesWithSchedule: Number(coverage?.with_schedule ?? 0),
    companiesEmergency24_7: Number(coverage?.emergency ?? 0),
    claimedWithSchedule: Number(coverage?.claimed_schedule ?? 0),
    claimedEmergency24_7: Number(coverage?.claimed_emergency ?? 0),
    editsInWindow,
    uniqueProsEdited,
    filterOpenNowClicks,
    filterEmergency24_7Clicks,
  };
}

