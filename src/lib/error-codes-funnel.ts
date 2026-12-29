import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const ERROR_CODES_FUNNEL_EVENTS = ["view", "lookup", "cta"] as const;
export type ErrorCodesFunnelEvent = (typeof ERROR_CODES_FUNNEL_EVENTS)[number];

export type ErrorCodesFunnelTotals = {
  views: number;
  lookups: number;
  ctas: number;
};

export type ErrorCodesFunnelReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: ErrorCodesFunnelTotals;
  /** lookups / views when views > 0 */
  viewToLookupRate: number | null;
  /** ctas / lookups when lookups > 0 */
  lookupToCtaRate: number | null;
  /** ctas / views when views > 0 */
  viewToCtaRate: number | null;
};

const EMPTY: ErrorCodesFunnelTotals = {
  views: 0,
  lookups: 0,
  ctas: 0,
};

const EVENT_COLUMN: Record<ErrorCodesFunnelEvent, keyof ErrorCodesFunnelTotals> =
  {
    view: "views",
    lookup: "lookups",
    cta: "ctas",
  };

export function isErrorCodesFunnelEvent(
  value: string,
): value is ErrorCodesFunnelEvent {
  return (ERROR_CODES_FUNNEL_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for the public error-codes-funnel beacon.
 * Same isolate-local pattern as estimate-funnel.
 */
export const ERROR_CODES_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const ERROR_CODES_FUNNEL_RATE_LIMIT_MAX = 40;
export const ERROR_CODES_FUNNEL_MAX_BODY_BYTES = 256;

const errorCodesFunnelHits = new Map<string, number[]>();

export function resetErrorCodesFunnelRateLimitForTests(): void {
  errorCodesFunnelHits.clear();
}

export function consumeErrorCodesFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = ERROR_CODES_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = ERROR_CODES_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = errorCodesFunnelHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    errorCodesFunnelHits.set(key, recent);
    return true;
  }
  recent.push(now);
  errorCodesFunnelHits.set(key, recent);
  if (errorCodesFunnelHits.size > 5_000) {
    for (const [k, times] of errorCodesFunnelHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) errorCodesFunnelHits.delete(k);
      else errorCodesFunnelHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromErrorCodesFunnelRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashErrorCodesFunnelIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyErrorCodesFunnelTotals(): ErrorCodesFunnelTotals {
  return { ...EMPTY };
}

export function errorCodesFunnelRate(
  numerator: number,
  denominator: number,
): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function withErrorCodesFunnelRates(
  totals: ErrorCodesFunnelTotals,
): Omit<ErrorCodesFunnelReport, "windowDays" | "startDay" | "endDay"> {
  return {
    totals,
    viewToLookupRate: errorCodesFunnelRate(totals.lookups, totals.views),
    lookupToCtaRate: errorCodesFunnelRate(totals.ctas, totals.lookups),
    viewToCtaRate: errorCodesFunnelRate(totals.ctas, totals.views),
  };
}

export function summarizeErrorCodesFunnelRows(
  rows: Array<{
    views: number;
    lookups: number;
    ctas: number;
  }>,
): ErrorCodesFunnelTotals {
  const totals = emptyErrorCodesFunnelTotals();
  for (const row of rows) {
    totals.views += Number(row.views) || 0;
    totals.lookups += Number(row.lookups) || 0;
    totals.ctas += Number(row.ctas) || 0;
  }
  return totals;
}

export async function bumpErrorCodesFunnel(
  db: D1Database,
  event: ErrorCodesFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const column = EVENT_COLUMN[event];

  await db
    .prepare(
      `INSERT INTO error_codes_funnel_daily (day, views, lookups, ctas)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET
         ${column} = ${column} + 1`,
    )
    .bind(
      day,
      event === "view" ? 1 : 0,
      event === "lookup" ? 1 : 0,
      event === "cta" ? 1 : 0,
    )
    .run();
}

export async function loadErrorCodesFunnelReport(
  db: D1Database,
  windowDays = 30,
): Promise<ErrorCodesFunnelReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  const { results } = await db
    .prepare(
      `SELECT views, lookups, ctas
       FROM error_codes_funnel_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(startDay, endDay)
    .all<{
      views: number;
      lookups: number;
      ctas: number;
    }>();

  const totals = summarizeErrorCodesFunnelRows(results ?? []);
  return {
    windowDays,
    startDay,
    endDay,
    ...withErrorCodesFunnelRates(totals),
  };
}
