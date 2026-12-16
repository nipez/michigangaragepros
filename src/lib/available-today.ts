/**
 * Claimed-company "Available today" same-day / emergency capacity.
 *
 * Defaults (off / null) keep current routing and hide public badges.
 * Status auto-expires at available_today_until (default: end of calendar day
 * in America/Detroit). Only claimed companies with a live until > now qualify.
 */

import type { D1Database } from "@cloudflare/workers-types";
import {
  clientIpFromRequest,
  hashRecoverIp,
} from "@/lib/manage-recover";
import { manageUrl } from "@/lib/listing-manage";
import { SITE_URL } from "@/data/site";

export const AVAILABLE_TODAY_TZ = "America/Detroit";
export const AVAILABLE_TODAY_NOTE_MAX = 80;

/** Successful or attempted toggles per claimed company per window. */
export const AVAILABLE_TODAY_RATE_LIMIT_PER_COMPANY = 20;
/** Attempts from one IP across companies per window. */
export const AVAILABLE_TODAY_RATE_LIMIT_PER_IP = 40;
export const AVAILABLE_TODAY_RATE_LIMIT_WINDOW_HOURS = 1;

/** Preset windows a pro can pick instead of "rest of today". */
export const AVAILABLE_TODAY_DURATION_OPTIONS = [
  { id: "rest_of_day", label: "Rest of today" },
  { id: "2h", label: "Next 2 hours" },
  { id: "4h", label: "Next 4 hours" },
  { id: "until_6pm", label: "Until 6pm today" },
] as const;

export type AvailableTodayDurationId =
  (typeof AVAILABLE_TODAY_DURATION_OPTIONS)[number]["id"];

export type CompanyAvailableToday = {
  /** True when flagged and until is still in the future. */
  active: boolean;
  /** Raw flag as stored (may be stale past until). */
  enabled: boolean;
  until: string | null;
  note: string | null;
  afterHours: boolean;
  setAt: string | null;
  /** True when enabled but until has passed (treated as inactive). */
  expired: boolean;
};

export type AvailableTodayPublicBadge = {
  label: string;
  note: string | null;
  afterHours: boolean;
  until: string;
};

export type AvailableTodayAdminRow = {
  slug: string;
  name: string;
  city: string;
  active: boolean;
  until: string | null;
  note: string | null;
  afterHours: boolean;
  setAt: string | null;
};

export type AvailableTodayMetrics = {
  currentlyActive: number;
  togglesInWindow: number;
  uniqueProsToggled: number;
  urgentLeads: number;
  urgentRoutedToAvailable: number;
  urgentAvailableResponded: number;
  urgentAvailableWon: number;
  companies: AvailableTodayAdminRow[];
};

export const EMPTY_AVAILABLE_TODAY: CompanyAvailableToday = {
  active: false,
  enabled: false,
  until: null,
  note: null,
  afterHours: false,
  setAt: null,
  expired: false,
};

type AvailRow = {
  claimed?: number | null;
  available_today: number | null;
  available_today_until: string | null;
  available_today_note: string | null;
  available_today_after_hours: number | null;
  available_today_set_at: string | null;
};

/** Quote timing is urgent when homeowner picked Today / Emergency (or similar). */
export function isUrgentLeadTiming(timing: string | null | undefined): boolean {
  const t = (timing ?? "").toLowerCase();
  return t.includes("emergency") || t.includes("asap") || t.includes("today");
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Calendar YYYY-MM-DD in America/Detroit. */
export function detroitCalendarDay(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: AVAILABLE_TODAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/** Hour (0–23) in America/Detroit. */
export function detroitHour(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: AVAILABLE_TODAY_TZ,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === "hour")?.value ?? "0");
}

/**
 * UTC instant for a wall-clock time in America/Detroit on a YMD day.
 * Uses iterative offset correction (DST-safe).
 */
export function detroitWallTimeToUtc(
  ymd: string,
  hour: number,
  minute = 0,
  second = 0,
): Date {
  const [y, m, d] = ymd.split("-").map((v) => Number(v));
  if (!y || !m || !d) return new Date(NaN);
  // Initial guess: treat as UTC, then correct by Detroit offset.
  let utc = Date.UTC(y, m - 1, d, hour, minute, second);
  for (let i = 0; i < 3; i++) {
    const asDetroit = new Date(utc);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: AVAILABLE_TODAY_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(asDetroit);
    const py = Number(parts.find((p) => p.type === "year")?.value);
    const pm = Number(parts.find((p) => p.type === "month")?.value);
    const pd = Number(parts.find((p) => p.type === "day")?.value);
    const ph = Number(parts.find((p) => p.type === "hour")?.value);
    const pmin = Number(parts.find((p) => p.type === "minute")?.value);
    const ps = Number(parts.find((p) => p.type === "second")?.value);
    const got = Date.UTC(py, pm - 1, pd, ph, pmin, ps);
    const want = Date.UTC(y, m - 1, d, hour, minute, second);
    const delta = want - got;
    if (delta === 0) break;
    utc += delta;
  }
  return new Date(utc);
}

/** End of the current Detroit calendar day as ISO UTC (exclusive next midnight). */
export function endOfDetroitDayIso(now: Date = new Date()): string {
  const day = detroitCalendarDay(now);
  const [y, m, d] = day.split("-").map((v) => Number(v));
  const next = new Date(Date.UTC(y!, m! - 1, d! + 1));
  const nextYmd = `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
  // Midnight next Detroit day = end of today.
  return detroitWallTimeToUtc(nextYmd, 0, 0, 0).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Until 18:00 America/Detroit today, or null if already past. */
export function untilSixPmDetroitIso(now: Date = new Date()): string | null {
  const day = detroitCalendarDay(now);
  const until = detroitWallTimeToUtc(day, 18, 0, 0);
  if (!(until.getTime() > now.getTime())) return null;
  return until.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function normalizeAvailableUntil(
  value: string | null | undefined,
): string | null {
  if (!value?.trim()) return null;
  const ms = Date.parse(value.trim());
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function normalizeAvailableNote(
  value: string | null | undefined,
): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, AVAILABLE_TODAY_NOTE_MAX);
}

/**
 * Resolve until ISO from a duration preset (or explicit until).
 * Falls back to end of Detroit day.
 */
export function resolveAvailableUntil(
  input: {
    duration?: AvailableTodayDurationId | string | null;
    until?: string | null;
  },
  now: Date = new Date(),
): string {
  const explicit = normalizeAvailableUntil(input.until);
  if (explicit && Date.parse(explicit) > now.getTime()) return explicit;

  const duration = (input.duration ?? "rest_of_day").trim() as AvailableTodayDurationId;
  if (duration === "2h") {
    return new Date(now.getTime() + 2 * 60 * 60 * 1000)
      .toISOString()
      .replace(/\.\d{3}Z$/, "Z");
  }
  if (duration === "4h") {
    return new Date(now.getTime() + 4 * 60 * 60 * 1000)
      .toISOString()
      .replace(/\.\d{3}Z$/, "Z");
  }
  if (duration === "until_6pm") {
    return untilSixPmDetroitIso(now) ?? endOfDetroitDayIso(now);
  }
  return endOfDetroitDayIso(now);
}

export function availableTodayFromRow(
  row: AvailRow | null | undefined,
  now: Date = new Date(),
): CompanyAvailableToday {
  if (!row) return { ...EMPTY_AVAILABLE_TODAY };
  const enabled = Boolean(row.available_today);
  const until = normalizeAvailableUntil(row.available_today_until);
  const untilMs = until ? Date.parse(until) : NaN;
  const expired =
    enabled && (!until || !Number.isFinite(untilMs) || untilMs <= now.getTime());
  const active = enabled && !expired;
  return {
    active,
    enabled,
    until: active || enabled ? until : null,
    note: normalizeAvailableNote(row.available_today_note),
    afterHours: Boolean(row.available_today_after_hours),
    setAt: row.available_today_set_at?.trim() || null,
    expired,
  };
}

/** Public badge payload — null when inactive / unclaimed / expired. */
export function publicAvailableTodayBadge(
  status: CompanyAvailableToday | null | undefined,
  options?: { claimed?: boolean },
): AvailableTodayPublicBadge | null {
  if (options?.claimed === false) return null;
  if (!status?.active || !status.until) return null;
  return {
    label: status.afterHours
      ? "Available today · after-hours"
      : "Available today",
    note: status.note,
    afterHours: status.afterHours,
    until: status.until,
  };
}

export function validateAvailableTodayInput(input: {
  enabled: boolean;
  until?: string | null;
  duration?: string | null;
  note?: string | null;
  afterHours?: boolean;
}): string | null {
  if (!input.enabled) return null;
  if (input.note != null && String(input.note).length > AVAILABLE_TODAY_NOTE_MAX) {
    return `Note must be ${AVAILABLE_TODAY_NOTE_MAX} characters or fewer`;
  }
  if (input.until) {
    const until = normalizeAvailableUntil(input.until);
    if (!until) return "Until must be a valid timestamp";
    if (Date.parse(until) <= Date.now()) {
      return "Until must be in the future";
    }
  }
  if (input.duration) {
    const ok = AVAILABLE_TODAY_DURATION_OPTIONS.some(
      (o) => o.id === input.duration,
    );
    if (!ok && !input.until) {
      return "Choose a valid availability window";
    }
  }
  return null;
}

/**
 * Load availability for a company. Auto-clears expired flags in D1
 * (best-effort) so manage / admin stay accurate.
 */
export async function getCompanyAvailableToday(
  db: D1Database,
  companySlug: string,
  options?: { now?: Date; autoClearExpired?: boolean; requireClaimed?: boolean },
): Promise<CompanyAvailableToday | null> {
  const slug = companySlug.trim();
  if (!slug) return null;

  const row = await db
    .prepare(
      `SELECT claimed,
              COALESCE(available_today, 0) AS available_today,
              available_today_until,
              available_today_note,
              COALESCE(available_today_after_hours, 0) AS available_today_after_hours,
              available_today_set_at
       FROM companies WHERE slug = ? LIMIT 1`,
    )
    .bind(slug)
    .first<AvailRow>();

  if (!row) return null;
  if (options?.requireClaimed !== false && !row.claimed) {
    return { ...EMPTY_AVAILABLE_TODAY };
  }

  let status = availableTodayFromRow(row, options?.now);
  if (
    status.expired &&
    options?.autoClearExpired !== false &&
    status.enabled
  ) {
    try {
      await db
        .prepare(
          `UPDATE companies
           SET available_today = 0,
               available_today_until = NULL,
               available_today_note = NULL,
               available_today_after_hours = 0
           WHERE slug = ? AND available_today = 1`,
        )
        .bind(slug)
        .run();
      status = {
        ...EMPTY_AVAILABLE_TODAY,
        setAt: status.setAt,
        expired: true,
      };
    } catch (err) {
      console.error("available-today auto-clear failed", err);
      status = {
        ...status,
        active: false,
        enabled: false,
        expired: true,
      };
    }
  }
  return status;
}

export async function setCompanyAvailableToday(
  db: D1Database,
  companySlug: string,
  input: {
    enabled: boolean;
    duration?: AvailableTodayDurationId | string | null;
    until?: string | null;
    note?: string | null;
    afterHours?: boolean;
  },
  now: Date = new Date(),
): Promise<CompanyAvailableToday | null> {
  const slug = companySlug.trim();
  if (!slug) return null;

  if (!input.enabled) {
    const result = await db
      .prepare(
        `UPDATE companies
         SET available_today = 0,
             available_today_until = NULL,
             available_today_note = NULL,
             available_today_after_hours = 0
         WHERE slug = ? AND claimed = 1`,
      )
      .bind(slug)
      .run();
    if (!result.meta.changes) return null;
    return { ...EMPTY_AVAILABLE_TODAY };
  }

  const until = resolveAvailableUntil(
    { duration: input.duration, until: input.until },
    now,
  );
  const note = normalizeAvailableNote(input.note);
  const afterHours = Boolean(input.afterHours);
  const setAt = now.toISOString().replace(/\.\d{3}Z$/, "Z");

  const result = await db
    .prepare(
      `UPDATE companies
       SET available_today = 1,
           available_today_until = ?,
           available_today_note = ?,
           available_today_after_hours = ?,
           available_today_set_at = ?
       WHERE slug = ? AND claimed = 1`,
    )
    .bind(until, note, afterHours ? 1 : 0, setAt, slug)
    .run();

  if (!result.meta.changes) return null;
  return {
    active: true,
    enabled: true,
    until,
    note,
    afterHours,
    setAt,
    expired: false,
  };
}

/** Admin / one-click clear. */
export async function clearCompanyAvailableToday(
  db: D1Database,
  companySlug: string,
): Promise<boolean> {
  const slug = companySlug.trim();
  if (!slug) return false;
  const result = await db
    .prepare(
      `UPDATE companies
       SET available_today = 0,
           available_today_until = NULL,
           available_today_note = NULL,
           available_today_after_hours = 0
       WHERE slug = ?`,
    )
    .bind(slug)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

/**
 * Batch load for listing badges / routing. Missing migration ⇒ empty map
 * (fail-open). Auto-treats past-until as inactive without writing.
 */
export async function loadAvailableTodayBySlugs(
  db: D1Database,
  slugs: string[],
  now: Date = new Date(),
): Promise<Record<string, CompanyAvailableToday>> {
  const unique = [...new Set(slugs.map((s) => s.trim()).filter(Boolean))];
  if (unique.length === 0) return {};

  const out: Record<string, CompanyAvailableToday> = {};
  const chunkSize = 40;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => "?").join(", ");
    try {
      const { results } = await db
        .prepare(
          `SELECT slug, claimed,
                  COALESCE(available_today, 0) AS available_today,
                  available_today_until,
                  available_today_note,
                  COALESCE(available_today_after_hours, 0) AS available_today_after_hours,
                  available_today_set_at
           FROM companies
           WHERE slug IN (${placeholders})`,
        )
        .bind(...chunk)
        .all<AvailRow & { slug: string; claimed: number }>();

      for (const row of results ?? []) {
        const status = availableTodayFromRow(row, now);
        // Unclaimed never public / never routing boost.
        if (!row.claimed) {
          out[row.slug] = { ...EMPTY_AVAILABLE_TODAY };
        } else {
          out[row.slug] = status;
        }
      }
    } catch (err) {
      console.error("available-today batch load failed", err);
    }
  }
  return out;
}

export function availableTodayEnableUrl(manageToken: string): string {
  return `${SITE_URL}/api/manage/${manageToken}/available-today/?action=enable`;
}

/** Resolve one-click enable URL from a company slug (null if no manage token). */
export async function availableTodayEnableUrlForSlug(
  db: D1Database,
  companySlug: string,
): Promise<string | null> {
  const slug = companySlug.trim();
  if (!slug) return null;
  try {
    const row = await db
      .prepare(
        `SELECT manage_token FROM companies
         WHERE slug = ? AND claimed = 1 AND manage_token IS NOT NULL
         LIMIT 1`,
      )
      .bind(slug)
      .first<{ manage_token: string | null }>();
    const token = row?.manage_token?.trim();
    if (!token) return null;
    return availableTodayEnableUrl(token);
  } catch (err) {
    console.error("available-today enable URL lookup failed", err);
    return null;
  }
}

export function availableTodayManageAnchorUrl(manageToken: string): string {
  return `${manageUrl(manageToken)}#available-today`;
}

export { clientIpFromRequest };

export async function hashAvailableTodayIp(ip: string): Promise<string> {
  return hashRecoverIp(ip);
}

export async function isAvailableTodayToggleRateLimited(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<boolean> {
  const windowStart = `-${AVAILABLE_TODAY_RATE_LIMIT_WINDOW_HOURS} hours`;
  const [companyCount, ipCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM available_today_toggle_attempts
         WHERE company_slug = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(companySlug, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM available_today_toggle_attempts
         WHERE ip_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(ipHash, windowStart)
      .first<{ n: number }>(),
  ]);

  return (
    Number(companyCount?.n ?? 0) >= AVAILABLE_TODAY_RATE_LIMIT_PER_COMPANY ||
    Number(ipCount?.n ?? 0) >= AVAILABLE_TODAY_RATE_LIMIT_PER_IP
  );
}

export async function recordAvailableTodayToggleAttempt(
  db: D1Database,
  input: {
    companySlug: string;
    ipHash: string;
    enabled: boolean;
    changed: boolean;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO available_today_toggle_attempts
         (company_slug, ip_hash, enabled, changed)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(
      input.companySlug,
      input.ipHash,
      input.enabled ? 1 : 0,
      input.changed ? 1 : 0,
    )
    .run();
}

export async function listActiveAvailableTodayCompanies(
  db: D1Database,
  options?: { now?: Date; limit?: number },
): Promise<AvailableTodayAdminRow[]> {
  const limit = options?.limit ?? 100;
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString().replace(/\.\d{3}Z$/, "Z");

  const { results } = await db
    .prepare(
      `SELECT slug, name, city,
              COALESCE(available_today, 0) AS available_today,
              available_today_until,
              available_today_note,
              COALESCE(available_today_after_hours, 0) AS available_today_after_hours,
              available_today_set_at
       FROM companies
       WHERE claimed = 1
         AND COALESCE(available_today, 0) = 1
         AND available_today_until IS NOT NULL
         AND available_today_until > ?
       ORDER BY available_today_until ASC
       LIMIT ?`,
    )
    .bind(nowIso, limit)
    .all<
      AvailRow & {
        slug: string;
        name: string;
        city: string;
      }
    >();

  return (results ?? []).map((row) => {
    const status = availableTodayFromRow(row, now);
    return {
      slug: row.slug,
      name: row.name,
      city: row.city,
      active: status.active,
      until: status.until,
      note: status.note,
      afterHours: status.afterHours,
      setAt: status.setAt,
    };
  });
}

/**
 * Admin metrics: toggle usage + urgent-lead outcomes when routed to
 * available-today pros.
 */
export async function loadAvailableTodayMetrics(
  db: D1Database,
  options: { startDay: string; endDay: string; now?: Date; limit?: number },
): Promise<AvailableTodayMetrics> {
  const now = options.now ?? new Date();
  const companies = await listActiveAvailableTodayCompanies(db, {
    now,
    limit: options.limit ?? 50,
  });

  let togglesInWindow = 0;
  let uniqueProsToggled = 0;
  try {
    const toggleRow = await db
      .prepare(
        `SELECT COUNT(*) AS n,
                COUNT(DISTINCT company_slug) AS pros
         FROM available_today_toggle_attempts
         WHERE changed = 1
           AND enabled = 1
           AND date(created_at) >= date(?)
           AND date(created_at) <= date(?)`,
      )
      .bind(options.startDay, options.endDay)
      .first<{ n: number; pros: number }>();
    togglesInWindow = Number(toggleRow?.n ?? 0);
    uniqueProsToggled = Number(toggleRow?.pros ?? 0);
  } catch (err) {
    console.error("available-today toggle metrics failed", err);
  }

  let urgentLeads = 0;
  let urgentRoutedToAvailable = 0;
  let urgentAvailableResponded = 0;
  let urgentAvailableWon = 0;
  try {
    const leadRow = await db
      .prepare(
        `SELECT
           SUM(CASE
             WHEN lower(timing) LIKE '%emergency%'
               OR lower(timing) LIKE '%asap%'
               OR lower(timing) LIKE '%today%'
             THEN 1 ELSE 0 END) AS urgent,
           SUM(CASE
             WHEN COALESCE(routed_available_today, 0) = 1
              AND (lower(timing) LIKE '%emergency%'
                OR lower(timing) LIKE '%asap%'
                OR lower(timing) LIKE '%today%')
             THEN 1 ELSE 0 END) AS urgent_avail
         FROM leads
         WHERE date(created_at) >= date(?)
           AND date(created_at) <= date(?)`,
      )
      .bind(options.startDay, options.endDay)
      .first<{ urgent: number | null; urgent_avail: number | null }>();
    urgentLeads = Number(leadRow?.urgent ?? 0);
    urgentRoutedToAvailable = Number(leadRow?.urgent_avail ?? 0);

    const outcomeRow = await db
      .prepare(
        `SELECT
           SUM(CASE WHEN responded > 0 THEN 1 ELSE 0 END) AS responded,
           SUM(CASE WHEN won > 0 THEN 1 ELSE 0 END) AS won
         FROM (
           SELECT l.id,
             SUM(CASE WHEN lr.first_acted_at IS NOT NULL
                        OR lr.first_viewed_at IS NOT NULL THEN 1 ELSE 0 END) AS responded,
             SUM(CASE WHEN lower(COALESCE(lr.company_status, '')) = 'won'
                        OR lower(COALESCE(l.checkin_response, '')) = 'hired'
                      THEN 1 ELSE 0 END) AS won
           FROM leads l
           JOIN lead_routings lr ON lr.lead_id = l.id
           WHERE date(l.created_at) >= date(?)
             AND date(l.created_at) <= date(?)
             AND COALESCE(l.routed_available_today, 0) = 1
             AND (lower(l.timing) LIKE '%emergency%'
               OR lower(l.timing) LIKE '%asap%'
               OR lower(l.timing) LIKE '%today%')
           GROUP BY l.id
         )`,
      )
      .bind(options.startDay, options.endDay)
      .first<{ responded: number | null; won: number | null }>();
    urgentAvailableResponded = Number(outcomeRow?.responded ?? 0);
    urgentAvailableWon = Number(outcomeRow?.won ?? 0);
  } catch (err) {
    console.error("available-today lead metrics failed", err);
  }

  return {
    currentlyActive: companies.length,
    togglesInWindow,
    uniqueProsToggled,
    urgentLeads,
    urgentRoutedToAvailable,
    urgentAvailableResponded,
    urgentAvailableWon,
    companies,
  };
}
