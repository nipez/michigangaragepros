import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const DIAGNOSE_FUNNEL_EVENTS = ["start", "complete", "cta"] as const;
export type DiagnoseFunnelEvent = (typeof DIAGNOSE_FUNNEL_EVENTS)[number];

export type DiagnoseFunnelTotals = {
  starts: number;
  completes: number;
  ctas: number;
};

export type DiagnoseFunnelReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: DiagnoseFunnelTotals;
  /** completes / starts when starts > 0 */
  startToCompleteRate: number | null;
  /** ctas / completes when completes > 0 */
  completeToCtaRate: number | null;
  /** ctas / starts when starts > 0 */
  startToCtaRate: number | null;
};

const EMPTY: DiagnoseFunnelTotals = {
  starts: 0,
  completes: 0,
  ctas: 0,
};

const EVENT_COLUMN: Record<DiagnoseFunnelEvent, keyof DiagnoseFunnelTotals> = {
  start: "starts",
  complete: "completes",
  cta: "ctas",
};

export function isDiagnoseFunnelEvent(
  value: string,
): value is DiagnoseFunnelEvent {
  return (DIAGNOSE_FUNNEL_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for the public diagnose-funnel beacon.
 * Same isolate-local pattern as claim-funnel (PR 71).
 */
export const DIAGNOSE_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const DIAGNOSE_FUNNEL_RATE_LIMIT_MAX = 40;
export const DIAGNOSE_FUNNEL_MAX_BODY_BYTES = 256;

const diagnoseFunnelHits = new Map<string, number[]>();

export function resetDiagnoseFunnelRateLimitForTests(): void {
  diagnoseFunnelHits.clear();
}

export function consumeDiagnoseFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = DIAGNOSE_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = DIAGNOSE_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = diagnoseFunnelHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    diagnoseFunnelHits.set(key, recent);
    return true;
  }
  recent.push(now);
  diagnoseFunnelHits.set(key, recent);
  if (diagnoseFunnelHits.size > 5_000) {
    for (const [k, times] of diagnoseFunnelHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) diagnoseFunnelHits.delete(k);
      else diagnoseFunnelHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromDiagnoseFunnelRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashDiagnoseFunnelIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyDiagnoseFunnelTotals(): DiagnoseFunnelTotals {
  return { ...EMPTY };
}

export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function withDiagnoseFunnelRates(
  totals: DiagnoseFunnelTotals,
): Omit<DiagnoseFunnelReport, "windowDays" | "startDay" | "endDay"> {
  return {
    totals,
    startToCompleteRate: rate(totals.completes, totals.starts),
    completeToCtaRate: rate(totals.ctas, totals.completes),
    startToCtaRate: rate(totals.ctas, totals.starts),
  };
}

export function summarizeDiagnoseFunnelRows(
  rows: Array<{
    starts: number;
    completes: number;
    ctas: number;
  }>,
): DiagnoseFunnelTotals {
  const totals = emptyDiagnoseFunnelTotals();
  for (const row of rows) {
    totals.starts += Number(row.starts) || 0;
    totals.completes += Number(row.completes) || 0;
    totals.ctas += Number(row.ctas) || 0;
  }
  return totals;
}

export async function bumpDiagnoseFunnel(
  db: D1Database,
  event: DiagnoseFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const column = EVENT_COLUMN[event];

  await db
    .prepare(
      `INSERT INTO diagnose_funnel_daily (day, starts, completes, ctas)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET
         ${column} = ${column} + 1`,
    )
    .bind(
      day,
      event === "start" ? 1 : 0,
      event === "complete" ? 1 : 0,
      event === "cta" ? 1 : 0,
    )
    .run();
}

export async function loadDiagnoseFunnelReport(
  db: D1Database,
  windowDays = 30,
): Promise<DiagnoseFunnelReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  const { results } = await db
    .prepare(
      `SELECT starts, completes, ctas
       FROM diagnose_funnel_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(startDay, endDay)
    .all<{
      starts: number;
      completes: number;
      ctas: number;
    }>();

  const totals = summarizeDiagnoseFunnelRows(results ?? []);
  return {
    windowDays,
    startDay,
    endDay,
    ...withDiagnoseFunnelRates(totals),
  };
}
