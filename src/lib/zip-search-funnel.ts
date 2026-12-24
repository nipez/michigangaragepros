import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const ZIP_SEARCH_FUNNEL_EVENTS = [
  "search",
  "results",
  "no_match",
  "cta",
] as const;
export type ZipSearchFunnelEvent = (typeof ZIP_SEARCH_FUNNEL_EVENTS)[number];

export type ZipSearchFunnelTotals = {
  searches: number;
  results: number;
  noMatch: number;
  ctas: number;
};

export type ZipSearchFunnelReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: ZipSearchFunnelTotals;
  /** results / searches when searches > 0 */
  searchToResultsRate: number | null;
  /** no_match / searches when searches > 0 */
  searchToNoMatchRate: number | null;
  /** ctas / results when results > 0 */
  resultsToCtaRate: number | null;
  /** ctas / searches when searches > 0 */
  searchToCtaRate: number | null;
};

const EMPTY: ZipSearchFunnelTotals = {
  searches: 0,
  results: 0,
  noMatch: 0,
  ctas: 0,
};

const EVENT_COLUMN: Record<ZipSearchFunnelEvent, string> = {
  search: "searches",
  results: "results",
  no_match: "no_match",
  cta: "ctas",
};

export function isZipSearchFunnelEvent(
  value: string,
): value is ZipSearchFunnelEvent {
  return (ZIP_SEARCH_FUNNEL_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for the public zip-search-funnel beacon.
 * Same isolate-local pattern as estimate-funnel.
 */
export const ZIP_SEARCH_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const ZIP_SEARCH_FUNNEL_RATE_LIMIT_MAX = 40;
export const ZIP_SEARCH_FUNNEL_MAX_BODY_BYTES = 256;

const zipSearchFunnelHits = new Map<string, number[]>();

export function resetZipSearchFunnelRateLimitForTests(): void {
  zipSearchFunnelHits.clear();
}

export function consumeZipSearchFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = ZIP_SEARCH_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = ZIP_SEARCH_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = zipSearchFunnelHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    zipSearchFunnelHits.set(key, recent);
    return true;
  }
  recent.push(now);
  zipSearchFunnelHits.set(key, recent);
  if (zipSearchFunnelHits.size > 5_000) {
    for (const [k, times] of zipSearchFunnelHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) zipSearchFunnelHits.delete(k);
      else zipSearchFunnelHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromZipSearchFunnelRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashZipSearchFunnelIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyZipSearchFunnelTotals(): ZipSearchFunnelTotals {
  return { ...EMPTY };
}

export function zipSearchFunnelRate(
  numerator: number,
  denominator: number,
): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function withZipSearchFunnelRates(
  totals: ZipSearchFunnelTotals,
): Omit<ZipSearchFunnelReport, "windowDays" | "startDay" | "endDay"> {
  return {
    totals,
    searchToResultsRate: zipSearchFunnelRate(totals.results, totals.searches),
    searchToNoMatchRate: zipSearchFunnelRate(totals.noMatch, totals.searches),
    resultsToCtaRate: zipSearchFunnelRate(totals.ctas, totals.results),
    searchToCtaRate: zipSearchFunnelRate(totals.ctas, totals.searches),
  };
}

export function summarizeZipSearchFunnelRows(
  rows: Array<{
    searches: number;
    results: number;
    no_match: number;
    ctas: number;
  }>,
): ZipSearchFunnelTotals {
  const totals = emptyZipSearchFunnelTotals();
  for (const row of rows) {
    totals.searches += Number(row.searches) || 0;
    totals.results += Number(row.results) || 0;
    totals.noMatch += Number(row.no_match) || 0;
    totals.ctas += Number(row.ctas) || 0;
  }
  return totals;
}

export async function bumpZipSearchFunnel(
  db: D1Database,
  event: ZipSearchFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const column = EVENT_COLUMN[event];

  await db
    .prepare(
      `INSERT INTO zip_search_funnel_daily (day, searches, results, no_match, ctas)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET
         ${column} = ${column} + 1`,
    )
    .bind(
      day,
      event === "search" ? 1 : 0,
      event === "results" ? 1 : 0,
      event === "no_match" ? 1 : 0,
      event === "cta" ? 1 : 0,
    )
    .run();
}

export async function loadZipSearchFunnelReport(
  db: D1Database,
  windowDays = 30,
): Promise<ZipSearchFunnelReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  const { results } = await db
    .prepare(
      `SELECT searches, results, no_match, ctas
       FROM zip_search_funnel_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(startDay, endDay)
    .all<{
      searches: number;
      results: number;
      no_match: number;
      ctas: number;
    }>();

  const totals = summarizeZipSearchFunnelRows(results ?? []);
  return {
    windowDays,
    startDay,
    endDay,
    ...withZipSearchFunnelRates(totals),
  };
}
