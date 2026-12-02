import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const BADGE_STAT_EVENTS = ["impression", "click"] as const;
export type BadgeStatEvent = (typeof BADGE_STAT_EVENTS)[number];

export type BadgeStatTotals = {
  impressions: number;
  clicks: number;
};

export type BadgeStatDay = BadgeStatTotals & { day: string };

export type BadgeCompanyPerformance = {
  currentStart: string;
  currentEnd: string;
  previousStart: string;
  previousEnd: string;
  current: BadgeStatTotals;
  previous: BadgeStatTotals;
  daily: BadgeStatDay[];
};

export type BadgeStatsReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: BadgeStatTotals;
  /** clicks / impressions when impressions > 0 */
  impressionToClickRate: number | null;
  /** Top companies by impressions in the window (max 10). */
  topCompanies: Array<{
    companySlug: string;
    impressions: number;
    clicks: number;
  }>;
};

const EMPTY: BadgeStatTotals = {
  impressions: 0,
  clicks: 0,
};

const EVENT_COLUMN: Record<BadgeStatEvent, keyof BadgeStatTotals> = {
  impression: "impressions",
  click: "clicks",
};

export function isBadgeStatEvent(value: string): value is BadgeStatEvent {
  return (BADGE_STAT_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for public badge impression/click writes.
 * Isolate-local — same pattern as claim-funnel beacons.
 */
export const BADGE_STATS_RATE_LIMIT_WINDOW_MS = 60_000;
/** Slightly higher than claim-funnel: embeds may reload on many pages. */
export const BADGE_STATS_RATE_LIMIT_MAX = 60;
export const BADGE_STATS_MAX_BODY_BYTES = 320;

const badgeStatHits = new Map<string, number[]>();

export function resetBadgeStatsRateLimitForTests(): void {
  badgeStatHits.clear();
}

export function consumeBadgeStatsRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = BADGE_STATS_RATE_LIMIT_WINDOW_MS,
  max = BADGE_STATS_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = badgeStatHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    badgeStatHits.set(key, recent);
    return true;
  }
  recent.push(now);
  badgeStatHits.set(key, recent);
  if (badgeStatHits.size > 5_000) {
    for (const [k, times] of badgeStatHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) badgeStatHits.delete(k);
      else badgeStatHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromBadgeStatsRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashBadgeStatsIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyBadgeStatTotals(): BadgeStatTotals {
  return { ...EMPTY };
}

export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function summarizeBadgeStatRows(
  rows: Array<{ impressions: number; clicks: number }>,
): BadgeStatTotals {
  const totals = emptyBadgeStatTotals();
  for (const row of rows) {
    totals.impressions += Number(row.impressions) || 0;
    totals.clicks += Number(row.clicks) || 0;
  }
  return totals;
}

/**
 * Increment a daily badge counter. Fail-open callers should catch.
 */
export async function bumpBadgeStat(
  db: D1Database,
  companySlug: string,
  event: BadgeStatEvent,
  day: string = utcDay(),
): Promise<boolean> {
  const slug = companySlug.trim();
  if (!slug || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (!isBadgeStatEvent(event)) return false;

  const column = EVENT_COLUMN[event];
  try {
    await db
      .prepare(
        `INSERT INTO badge_stats_daily (company_slug, day, impressions, clicks)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(company_slug, day) DO UPDATE SET
           ${column} = badge_stats_daily.${column} + 1`,
      )
      .bind(
        slug,
        day,
        event === "impression" ? 1 : 0,
        event === "click" ? 1 : 0,
      )
      .run();
    return true;
  } catch (err) {
    console.error("badge-stats bump failed", event, slug, err);
    return false;
  }
}

export function bumpBadgeStatSafe(
  db: D1Database,
  companySlug: string,
  event: BadgeStatEvent,
): void {
  void bumpBadgeStat(db, companySlug, event).catch(() => {
    /* fail open */
  });
}

type DailyRow = {
  day: string;
  impressions: number;
  clicks: number;
};

function fillDailySeries(
  start: string,
  end: string,
  rows: DailyRow[],
): BadgeStatDay[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const series: BadgeStatDay[] = [];
  let cursor = start;
  while (cursor <= end) {
    const row = byDay.get(cursor);
    series.push({
      day: cursor,
      impressions: Number(row?.impressions) || 0,
      clicks: Number(row?.clicks) || 0,
    });
    cursor = addUtcDays(cursor, 1);
  }
  return series;
}

function sumRows(rows: DailyRow[]): BadgeStatTotals {
  return summarizeBadgeStatRows(rows);
}

/** Per-company 30d vs prior 30d for manage / admin listing stats. */
export async function getBadgeCompanyPerformance(
  db: D1Database,
  companySlug: string,
  today: string = utcDay(),
): Promise<BadgeCompanyPerformance> {
  const slug = companySlug.trim();
  const currentEnd = today;
  const currentStart = addUtcDays(currentEnd, -29);
  const previousEnd = addUtcDays(currentStart, -1);
  const previousStart = addUtcDays(previousEnd, -29);

  if (!slug) {
    return {
      currentStart,
      currentEnd,
      previousStart,
      previousEnd,
      current: emptyBadgeStatTotals(),
      previous: emptyBadgeStatTotals(),
      daily: fillDailySeries(currentStart, currentEnd, []),
    };
  }

  const { results } = await db
    .prepare(
      `SELECT day, impressions, clicks
       FROM badge_stats_daily
       WHERE company_slug = ?
         AND day >= ?
         AND day <= ?
       ORDER BY day ASC`,
    )
    .bind(slug, previousStart, currentEnd)
    .all<DailyRow>();

  const rows = results ?? [];
  const previousRows = rows.filter(
    (r) => r.day >= previousStart && r.day <= previousEnd,
  );
  const currentRows = rows.filter(
    (r) => r.day >= currentStart && r.day <= currentEnd,
  );

  return {
    currentStart,
    currentEnd,
    previousStart,
    previousEnd,
    current: sumRows(currentRows),
    previous: sumRows(previousRows),
    daily: fillDailySeries(currentStart, currentEnd, currentRows),
  };
}

/** Site-wide admin report + top companies. */
export async function loadBadgeStatsReport(
  db: D1Database,
  windowDays = 30,
): Promise<BadgeStatsReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  const { results } = await db
    .prepare(
      `SELECT impressions, clicks
       FROM badge_stats_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(startDay, endDay)
    .all<{ impressions: number; clicks: number }>();

  const totals = summarizeBadgeStatRows(results ?? []);

  const top = await db
    .prepare(
      `SELECT company_slug AS companySlug,
              SUM(impressions) AS impressions,
              SUM(clicks) AS clicks
       FROM badge_stats_daily
       WHERE day >= ? AND day <= ?
       GROUP BY company_slug
       ORDER BY impressions DESC, clicks DESC
       LIMIT 10`,
    )
    .bind(startDay, endDay)
    .all<{
      companySlug: string;
      impressions: number;
      clicks: number;
    }>();

  return {
    windowDays,
    startDay,
    endDay,
    totals,
    impressionToClickRate: rate(totals.clicks, totals.impressions),
    topCompanies: (top.results ?? []).map((row) => ({
      companySlug: row.companySlug,
      impressions: Number(row.impressions) || 0,
      clicks: Number(row.clicks) || 0,
    })),
  };
}
