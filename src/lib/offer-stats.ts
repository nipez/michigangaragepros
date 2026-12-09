/**
 * Privacy-light daily aggregates for company specials/offers.
 * Counts only — no cookies, IPs, or PII persisted with the metrics.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const OFFER_STAT_EVENTS = ["offer_view", "quote_click"] as const;
export type OfferStatEvent = (typeof OFFER_STAT_EVENTS)[number];

export type OfferStatTotals = {
  offer_views: number;
  quote_clicks: number;
};

export type OfferStatDay = OfferStatTotals & { day: string };

export type OfferCompanyPerformance = {
  currentStart: string;
  currentEnd: string;
  previousStart: string;
  previousEnd: string;
  current: OfferStatTotals;
  previous: OfferStatTotals;
  daily: OfferStatDay[];
};

export type OfferStatsReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: OfferStatTotals;
  /** quote_clicks / offer_views when views > 0 */
  viewToQuoteClickRate: number | null;
  topCompanies: Array<{
    companySlug: string;
    offer_views: number;
    quote_clicks: number;
  }>;
};

const EMPTY: OfferStatTotals = {
  offer_views: 0,
  quote_clicks: 0,
};

const EVENT_COLUMN: Record<OfferStatEvent, keyof OfferStatTotals> = {
  offer_view: "offer_views",
  quote_click: "quote_clicks",
};

export function isOfferStatEvent(value: string): value is OfferStatEvent {
  return (OFFER_STAT_EVENTS as readonly string[]).includes(value);
}

export function emptyOfferStatTotals(): OfferStatTotals {
  return { ...EMPTY };
}

export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function summarizeOfferStatRows(
  rows: Array<{ offer_views: number; quote_clicks: number }>,
): OfferStatTotals {
  const totals = emptyOfferStatTotals();
  for (const row of rows) {
    totals.offer_views += Number(row.offer_views) || 0;
    totals.quote_clicks += Number(row.quote_clicks) || 0;
  }
  return totals;
}

/** In-memory per-IP throttle for public offer beacons. */
export const OFFER_STATS_RATE_LIMIT_WINDOW_MS = 60_000;
export const OFFER_STATS_RATE_LIMIT_MAX = 40;
export const OFFER_STATS_MAX_BODY_BYTES = 320;

const offerStatHits = new Map<string, number[]>();

export function resetOfferStatsRateLimitForTests(): void {
  offerStatHits.clear();
}

export function consumeOfferStatsRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = OFFER_STATS_RATE_LIMIT_WINDOW_MS,
  max = OFFER_STATS_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = offerStatHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    offerStatHits.set(key, recent);
    return true;
  }
  recent.push(now);
  offerStatHits.set(key, recent);
  if (offerStatHits.size > 5_000) {
    for (const [k, times] of offerStatHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) offerStatHits.delete(k);
      else offerStatHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromOfferStatsRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashOfferStatsIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function bumpOfferStat(
  db: D1Database,
  companySlug: string,
  event: OfferStatEvent,
  amount = 1,
  day: string = utcDay(),
): Promise<boolean> {
  const slug = companySlug.trim();
  if (!slug || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (!isOfferStatEvent(event)) return false;

  const column = EVENT_COLUMN[event];
  try {
    await db
      .prepare(
        `INSERT INTO offer_stats_daily (company_slug, day, ${column})
         VALUES (?, ?, ?)
         ON CONFLICT(company_slug, day) DO UPDATE SET
           ${column} = offer_stats_daily.${column} + excluded.${column}`,
      )
      .bind(slug, day, amount)
      .run();
    return true;
  } catch (err) {
    console.error("offer-stats bump failed", event, slug, err);
    return false;
  }
}

export function bumpOfferStatSafe(
  db: D1Database,
  companySlug: string,
  event: OfferStatEvent,
  amount = 1,
): void {
  void bumpOfferStat(db, companySlug, event, amount).catch(() => {
    /* fail open */
  });
}

function fillDailySeries(
  start: string,
  end: string,
  rows: Array<{ day: string; offer_views: number; quote_clicks: number }>,
): OfferStatDay[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const series: OfferStatDay[] = [];
  let cursor = start;
  while (cursor <= end) {
    const row = byDay.get(cursor);
    series.push({
      day: cursor,
      offer_views: Number(row?.offer_views) || 0,
      quote_clicks: Number(row?.quote_clicks) || 0,
    });
    cursor = addUtcDays(cursor, 1);
  }
  return series;
}

export async function getOfferCompanyPerformance(
  db: D1Database,
  companySlug: string,
  today: string = utcDay(),
): Promise<OfferCompanyPerformance> {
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
      current: emptyOfferStatTotals(),
      previous: emptyOfferStatTotals(),
      daily: fillDailySeries(currentStart, currentEnd, []),
    };
  }

  const { results } = await db
    .prepare(
      `SELECT day, offer_views, quote_clicks
       FROM offer_stats_daily
       WHERE company_slug = ?
         AND day >= ?
         AND day <= ?
       ORDER BY day ASC`,
    )
    .bind(slug, previousStart, currentEnd)
    .all<{ day: string; offer_views: number; quote_clicks: number }>();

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
    current: summarizeOfferStatRows(currentRows),
    previous: summarizeOfferStatRows(previousRows),
    daily: fillDailySeries(currentStart, currentEnd, currentRows),
  };
}

export async function loadOfferStatsReport(
  db: D1Database,
  windowDays = 30,
  endDay: string = utcDay(),
): Promise<OfferStatsReport> {
  const days = Math.max(1, Math.min(90, Math.floor(windowDays) || 30));
  const startDay = addUtcDays(endDay, -(days - 1));

  const { results } = await db
    .prepare(
      `SELECT company_slug,
              COALESCE(SUM(offer_views), 0) AS offer_views,
              COALESCE(SUM(quote_clicks), 0) AS quote_clicks
       FROM offer_stats_daily
       WHERE day >= ? AND day <= ?
       GROUP BY company_slug
       ORDER BY offer_views DESC
       LIMIT 50`,
    )
    .bind(startDay, endDay)
    .all<{
      company_slug: string;
      offer_views: number;
      quote_clicks: number;
    }>();

  const rows = results ?? [];
  const totals = summarizeOfferStatRows(rows);
  return {
    windowDays: days,
    startDay,
    endDay,
    totals,
    viewToQuoteClickRate: rate(totals.quote_clicks, totals.offer_views),
    topCompanies: rows.slice(0, 10).map((r) => ({
      companySlug: r.company_slug,
      offer_views: Number(r.offer_views) || 0,
      quote_clicks: Number(r.quote_clicks) || 0,
    })),
  };
}

export async function loadOfferTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<OfferStatTotals | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT COALESCE(SUM(offer_views), 0) AS offer_views,
                COALESCE(SUM(quote_clicks), 0) AS quote_clicks
         FROM offer_stats_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ offer_views: number; quote_clicks: number }>();
    return summarizeOfferStatRows(results ?? []);
  } catch {
    return null;
  }
}

export const OFFER_STAT_LABELS: Record<keyof OfferStatTotals, string> = {
  offer_views: "Offer views",
  quote_clicks: "Offer quote clicks",
};
