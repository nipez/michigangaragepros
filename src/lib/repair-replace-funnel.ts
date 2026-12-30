import type { D1Database } from "@cloudflare/workers-types";
import { addUtcDays, utcDay } from "@/lib/listing-stats";

export const REPAIR_REPLACE_FUNNEL_EVENTS = [
  "start",
  "complete",
  "cta",
] as const;
export type RepairReplaceFunnelEvent =
  (typeof REPAIR_REPLACE_FUNNEL_EVENTS)[number];

export type RepairReplaceFunnelTotals = {
  starts: number;
  completes: number;
  ctas: number;
};

export type RepairReplaceFunnelReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  totals: RepairReplaceFunnelTotals;
  /** completes / starts when starts > 0 */
  startToCompleteRate: number | null;
  /** ctas / completes when completes > 0 */
  completeToCtaRate: number | null;
  /** ctas / starts when starts > 0 */
  startToCtaRate: number | null;
};

const EMPTY: RepairReplaceFunnelTotals = {
  starts: 0,
  completes: 0,
  ctas: 0,
};

const EVENT_COLUMN: Record<
  RepairReplaceFunnelEvent,
  keyof RepairReplaceFunnelTotals
> = {
  start: "starts",
  complete: "completes",
  cta: "ctas",
};

export function isRepairReplaceFunnelEvent(
  value: string,
): value is RepairReplaceFunnelEvent {
  return (REPAIR_REPLACE_FUNNEL_EVENTS as readonly string[]).includes(value);
}

/**
 * In-memory per-IP throttle for the public repair-replace-funnel beacon.
 * Same isolate-local pattern as diagnose-funnel.
 */
export const REPAIR_REPLACE_FUNNEL_RATE_LIMIT_WINDOW_MS = 60_000;
export const REPAIR_REPLACE_FUNNEL_RATE_LIMIT_MAX = 40;
export const REPAIR_REPLACE_FUNNEL_MAX_BODY_BYTES = 256;

const repairReplaceFunnelHits = new Map<string, number[]>();

export function resetRepairReplaceFunnelRateLimitForTests(): void {
  repairReplaceFunnelHits.clear();
}

export function consumeRepairReplaceFunnelRateLimit(
  ipKey: string,
  now = Date.now(),
  windowMs = REPAIR_REPLACE_FUNNEL_RATE_LIMIT_WINDOW_MS,
  max = REPAIR_REPLACE_FUNNEL_RATE_LIMIT_MAX,
): boolean {
  const key = ipKey.trim() || "unknown";
  const prior = repairReplaceFunnelHits.get(key) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    repairReplaceFunnelHits.set(key, recent);
    return true;
  }
  recent.push(now);
  repairReplaceFunnelHits.set(key, recent);
  if (repairReplaceFunnelHits.size > 5_000) {
    for (const [k, times] of repairReplaceFunnelHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) repairReplaceFunnelHits.delete(k);
      else repairReplaceFunnelHits.set(k, keep);
    }
  }
  return false;
}

export function clientIpFromRepairReplaceFunnelRequest(
  request: Request,
): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

export async function hashRepairReplaceFunnelIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || "unknown");
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function emptyRepairReplaceFunnelTotals(): RepairReplaceFunnelTotals {
  return { ...EMPTY };
}

export function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function withRepairReplaceFunnelRates(
  totals: RepairReplaceFunnelTotals,
): Omit<RepairReplaceFunnelReport, "windowDays" | "startDay" | "endDay"> {
  return {
    totals,
    startToCompleteRate: rate(totals.completes, totals.starts),
    completeToCtaRate: rate(totals.ctas, totals.completes),
    startToCtaRate: rate(totals.ctas, totals.starts),
  };
}

export function summarizeRepairReplaceFunnelRows(
  rows: Array<{
    starts: number;
    completes: number;
    ctas: number;
  }>,
): RepairReplaceFunnelTotals {
  const totals = emptyRepairReplaceFunnelTotals();
  for (const row of rows) {
    totals.starts += Number(row.starts) || 0;
    totals.completes += Number(row.completes) || 0;
    totals.ctas += Number(row.ctas) || 0;
  }
  return totals;
}

export async function bumpRepairReplaceFunnel(
  db: D1Database,
  event: RepairReplaceFunnelEvent,
  day: string = utcDay(),
): Promise<void> {
  const column = EVENT_COLUMN[event];

  await db
    .prepare(
      `INSERT INTO repair_replace_funnel_daily (day, starts, completes, ctas)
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

export async function loadRepairReplaceFunnelReport(
  db: D1Database,
  windowDays = 30,
): Promise<RepairReplaceFunnelReport> {
  const endDay = utcDay();
  const startDay = addUtcDays(endDay, -(Math.max(1, windowDays) - 1));

  const { results } = await db
    .prepare(
      `SELECT starts, completes, ctas
       FROM repair_replace_funnel_daily
       WHERE day >= ? AND day <= ?`,
    )
    .bind(startDay, endDay)
    .all<{
      starts: number;
      completes: number;
      ctas: number;
    }>();

  const totals = summarizeRepairReplaceFunnelRows(results ?? []);
  return {
    windowDays,
    startDay,
    endDay,
    ...withRepairReplaceFunnelRates(totals),
  };
}
