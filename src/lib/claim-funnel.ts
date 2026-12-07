import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const CLAIM_FUNNEL_EVENTS = [
  "view",
  "search",
  "start",
  "submit",
  "verify_code_sent",
  "verify_code_verified",
  "verify_manual_fallback",
] as const;
export type ClaimFunnelEvent = (typeof CLAIM_FUNNEL_EVENTS)[number];

export type ClaimFunnelTotals = {
  views: number;
  searches: number;
  starts: number;
  submits: number;
  verifyCodeSent: number;
  verifyCodeVerified: number;
  verifyManualFallback: number;
};

export type ClaimFunnelReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: ClaimFunnelTotals;
  /** searches / views when views > 0 */
  viewToSearchRate: number | null;
  /** starts / views when views > 0 */
  viewToStartRate: number | null;
  /** starts / searches when searches > 0 */
  searchToStartRate: number | null;
  /** submits / starts when starts > 0 */
  startToSubmitRate: number | null;
  /** submits / views when views > 0 */
  viewToSubmitRate: number | null;
  /** verified / codes sent when codes sent > 0 */
  codeSentToVerifiedRate: number | null;
};

const EMPTY: ClaimFunnelTotals = {
  views: 0,
  searches: 0,
  starts: 0,
  submits: 0,
  verifyCodeSent: 0,
  verifyCodeVerified: 0,
  verifyManualFallback: 0,
};

const EVENT_COLUMN: Record<ClaimFunnelEvent, string> = {
  view: "views",
  search: "searches",
  start: "starts",
  submit: "submits",
  verify_code_sent: "verify_code_sent",
  verify_code_verified: "verify_code_verified",
  verify_manual_fallback: "verify_manual_fallback",
};

export function isClaimFunnelEvent(value: string): value is ClaimFunnelEvent {
  return (CLAIM_FUNNEL_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for the public claim-funnel beacon.
 * Isolate-local (Workers / Node) — enough to blunt trivial inflation without
 * a D1 migration. Durable attempt tables remain reserved for auth-sensitive POSTs.
 */
export const CLAIM_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const CLAIM_FUNNEL_RATE_LIMIT_MAX = 40;
/** Reject oversized beacon bodies before JSON parse. */
export const CLAIM_FUNNEL_MAX_BODY_BYTES = 256;

const claimFunnelHits = new Map<string, number[]>();

/** Test helper — clears the in-memory throttle window. */
export function resetClaimFunnelRateLimitForTests(): void {
  claimFunnelHits.clear();
}

/**
 * Record a hit and return whether this IP is over the sliding window.
 * Callers should skip the DB bump when true (still return 204 fail-open).
 */
export function consumeClaimFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = CLAIM_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = CLAIM_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = claimFunnelHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    claimFunnelHits.set(key, recent);
    return true;
  }
  recent.push(now);
  claimFunnelHits.set(key, recent);
  // Bound map growth across long-lived isolates.
  if (claimFunnelHits.size > 5_000) {
    for (const [k, times] of claimFunnelHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) claimFunnelHits.delete(k);
      else claimFunnelHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromClaimFunnelRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashClaimFunnelIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyClaimFunnelTotals(): ClaimFunnelTotals {
  return { ...EMPTY };
}

export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function withClaimFunnelRates(
  totals: ClaimFunnelTotals,
): Omit<ClaimFunnelReport, "windowDays" | "startDay" | "endDay"> {
  return {
    totals,
    viewToSearchRate: rate(totals.searches, totals.views),
    viewToStartRate: rate(totals.starts, totals.views),
    searchToStartRate: rate(totals.starts, totals.searches),
    startToSubmitRate: rate(totals.submits, totals.starts),
    viewToSubmitRate: rate(totals.submits, totals.views),
    codeSentToVerifiedRate: rate(totals.verifyCodeVerified, totals.verifyCodeSent),
  };
}

/** Merge daily rows into totals (pure; used by tests + admin). */
export function summarizeClaimFunnelRows(
  rows: Array<{
    views?: number;
    searches?: number;
    starts?: number;
    submits?: number;
    verify_code_sent?: number;
    verify_code_verified?: number;
    verify_manual_fallback?: number;
    verifyCodeSent?: number;
    verifyCodeVerified?: number;
    verifyManualFallback?: number;
  }>,
): ClaimFunnelTotals {
  const totals = emptyClaimFunnelTotals();
  for (const row of rows) {
    totals.views += Number(row.views) || 0;
    totals.searches += Number(row.searches) || 0;
    totals.starts += Number(row.starts) || 0;
    totals.submits += Number(row.submits) || 0;
    totals.verifyCodeSent +=
      Number(row.verify_code_sent ?? row.verifyCodeSent) || 0;
    totals.verifyCodeVerified +=
      Number(row.verify_code_verified ?? row.verifyCodeVerified) || 0;
    totals.verifyManualFallback +=
      Number(row.verify_manual_fallback ?? row.verifyManualFallback) || 0;
  }
  return totals;
}

/**
 * Increment a daily claim-funnel counter. Fail-open callers should catch.
 */
export async function bumpClaimFunnel(
  db: D1Database,
  event: ClaimFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const column = EVENT_COLUMN[event];

  await db
    .prepare(
      `INSERT INTO claim_funnel_daily (
         day, views, searches, starts, submits,
         verify_code_sent, verify_code_verified, verify_manual_fallback
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET
         ${column} = ${column} + 1`,
    )
    .bind(
      day,
      event === "view" ? 1 : 0,
      event === "search" ? 1 : 0,
      event === "start" ? 1 : 0,
      event === "submit" ? 1 : 0,
      event === "verify_code_sent" ? 1 : 0,
      event === "verify_code_verified" ? 1 : 0,
      event === "verify_manual_fallback" ? 1 : 0,
    )
    .run();
}

export async function loadClaimFunnelReport(
  db: D1Database,
  windowDays = 30,
): Promise<ClaimFunnelReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  let results: Array<{
    views: number;
    searches: number;
    starts: number;
    submits: number;
    verify_code_sent?: number;
    verify_code_verified?: number;
    verify_manual_fallback?: number;
  }> = [];

  try {
    const full = await db
      .prepare(
        `SELECT views, searches, starts, submits,
                verify_code_sent, verify_code_verified, verify_manual_fallback
         FROM claim_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{
        views: number;
        searches: number;
        starts: number;
        submits: number;
        verify_code_sent: number;
        verify_code_verified: number;
        verify_manual_fallback: number;
      }>();
    results = full.results ?? [];
  } catch {
    // Pre-0037 schema fallback.
    const legacy = await db
      .prepare(
        `SELECT views, searches, starts, submits
         FROM claim_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{
        views: number;
        searches: number;
        starts: number;
        submits: number;
      }>();
    results = legacy.results ?? [];
  }

  const totals = summarizeClaimFunnelRows(results);
  return {
    windowDays,
    startDay,
    endDay,
    ...withClaimFunnelRates(totals),
  };
}
