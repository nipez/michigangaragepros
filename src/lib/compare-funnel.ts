import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const COMPARE_FUNNEL_EVENTS = ["add", "view", "submit"] as const;
export type CompareFunnelEvent = (typeof COMPARE_FUNNEL_EVENTS)[number];

export type CompareFunnelTotals = {
  adds: number;
  views: number;
  submits: number;
};

export type CompareFunnelReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: CompareFunnelTotals;
  /** views / adds when adds > 0 */
  addToViewRate: number | null;
  /** submits / views when views > 0 */
  viewToSubmitRate: number | null;
  /** submits / adds when adds > 0 */
  addToSubmitRate: number | null;
};

const EMPTY: CompareFunnelTotals = {
  adds: 0,
  views: 0,
  submits: 0,
};

const EVENT_COLUMN: Record<CompareFunnelEvent, keyof CompareFunnelTotals> = {
  add: "adds",
  view: "views",
  submit: "submits",
};

export function isCompareFunnelEvent(
  value: string,
): value is CompareFunnelEvent {
  return (COMPARE_FUNNEL_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for the public compare-funnel beacon.
 * Same isolate-local pattern as diagnose-funnel.
 */
export const COMPARE_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const COMPARE_FUNNEL_RATE_LIMIT_MAX = 40;
export const COMPARE_FUNNEL_MAX_BODY_BYTES = 256;

const compareFunnelHits = new Map<string, number[]>();

export function resetCompareFunnelRateLimitForTests(): void {
  compareFunnelHits.clear();
}

export function consumeCompareFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = COMPARE_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = COMPARE_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = compareFunnelHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    compareFunnelHits.set(key, recent);
    return true;
  }
  recent.push(now);
  compareFunnelHits.set(key, recent);
  if (compareFunnelHits.size > 5_000) {
    for (const [k, times] of compareFunnelHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) compareFunnelHits.delete(k);
      else compareFunnelHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromCompareFunnelRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashCompareFunnelIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyCompareFunnelTotals(): CompareFunnelTotals {
  return { ...EMPTY };
}

export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function withCompareFunnelRates(
  totals: CompareFunnelTotals,
): Omit<CompareFunnelReport, "windowDays" | "startDay" | "endDay"> {
  return {
    totals,
    addToViewRate: rate(totals.views, totals.adds),
    viewToSubmitRate: rate(totals.submits, totals.views),
    addToSubmitRate: rate(totals.submits, totals.adds),
  };
}

export function summarizeCompareFunnelRows(
  rows: Array<{
    adds: number;
    views: number;
    submits: number;
  }>,
): CompareFunnelTotals {
  const totals = emptyCompareFunnelTotals();
  for (const row of rows) {
    totals.adds += Number(row.adds) || 0;
    totals.views += Number(row.views) || 0;
    totals.submits += Number(row.submits) || 0;
  }
  return totals;
}

export async function bumpCompareFunnel(
  db: D1Database,
  event: CompareFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const column = EVENT_COLUMN[event];

  await db
    .prepare(
      `INSERT INTO compare_funnel_daily (day, adds, views, submits)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET
         ${column} = ${column} + 1`,
    )
    .bind(
      day,
      event === "add" ? 1 : 0,
      event === "view" ? 1 : 0,
      event === "submit" ? 1 : 0,
    )
    .run();
}

export async function loadCompareFunnelReport(
  db: D1Database,
  windowDays = 30,
): Promise<CompareFunnelReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  const { results } = await db
    .prepare(
      `SELECT adds, views, submits
       FROM compare_funnel_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(startDay, endDay)
    .all<{
      adds: number;
      views: number;
      submits: number;
    }>();

  const totals = summarizeCompareFunnelRows(results ?? []);
  return {
    windowDays,
    startDay,
    endDay,
    ...withCompareFunnelRates(totals),
  };
}
