/**
 * Admin growth metrics dashboard — read-only aggregates across leads,
 * funnels, claims, Featured, and badge stats for /admin/metrics/.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { getCityBySlug } from "@/data/cities";
import { citySlugForZip } from "@/data/zipCodes";
import {
  loadBadgeStatsReport,
  summarizeBadgeStatRows,
  type BadgeStatsReport,
} from "@/lib/badge-stats";
import {
  loadClaimFunnelReport,
  summarizeClaimFunnelRows,
  type ClaimFunnelReport,
  type ClaimFunnelTotals,
} from "@/lib/claim-funnel";
import {
  loadCompareFunnelReport,
  summarizeCompareFunnelRows,
  type CompareFunnelReport,
  type CompareFunnelTotals,
} from "@/lib/compare-funnel";
import {
  loadDiagnoseFunnelReport,
  summarizeDiagnoseFunnelRows,
  type DiagnoseFunnelReport,
  type DiagnoseFunnelTotals,
} from "@/lib/diagnose-funnel";
import {
  loadEstimateFunnelReport,
  summarizeEstimateFunnelRows,
  type EstimateFunnelReport,
  type EstimateFunnelTotals,
} from "@/lib/estimate-funnel";
import {
  loadErrorCodesFunnelReport,
  summarizeErrorCodesFunnelRows,
  type ErrorCodesFunnelReport,
  type ErrorCodesFunnelTotals,
} from "@/lib/error-codes-funnel";
import {
  loadRepairReplaceFunnelReport,
  summarizeRepairReplaceFunnelRows,
  type RepairReplaceFunnelReport,
  type RepairReplaceFunnelTotals,
} from "@/lib/repair-replace-funnel";
import {
  loadZipSearchFunnelReport,
  summarizeZipSearchFunnelRows,
  type ZipSearchFunnelReport,
  type ZipSearchFunnelTotals,
} from "@/lib/zip-search-funnel";
import { addUtcDays, utcDay } from "@/lib/listing-stats";
import {
  loadOfferStatsReport,
  loadOfferTotalsForRange,
  type OfferStatTotals,
  type OfferStatsReport,
} from "@/lib/offer-stats";
import {
  loadQuoteFunnelReport,
  summarizeQuoteFunnelRows,
  type QuoteFunnelReport,
  type QuoteFunnelTotals,
} from "@/lib/quote-funnel";
import {
  loadLeadPhotoMetrics,
  type LeadPhotoMetrics,
} from "@/lib/lead-photos";
import {
  loadLeadMessageMetrics,
  type LeadMessageMetrics,
} from "@/lib/lead-messages";
import {
  loadLeadQuoteResponseMetrics,
  type LeadQuoteResponseMetrics,
} from "@/lib/lead-quote-responses";
import { loadRequestTrackerStats } from "@/lib/request-tracker";
import {
  loadRequestRecoverMetrics,
  type RequestRecoverMetrics,
} from "@/lib/request-recover";
import { normalizeQuoteSourcePage } from "@/lib/quote-links";
import {
  loadAvailableTodayMetrics,
  type AvailableTodayMetrics,
} from "@/lib/available-today";
import {
  loadBusinessHoursMetrics,
  type BusinessHoursAdminMetrics,
} from "@/lib/business-hours";
import {
  loadResponsivenessMetricsReport,
  type ResponsivenessMetricsReport,
} from "@/lib/responsiveness";
import {
  loadCompletenessDistribution,
  type CompletenessDistribution,
} from "@/lib/listing-completeness";
import {
  loadReminderMetrics,
  type ReminderMetrics,
} from "@/lib/maintenance-reminders";
import {
  loadAutoReviewMetrics,
  type AutoReviewMetrics,
} from "@/lib/auto-review-request";
import {
  loadProjectModerationMetrics,
  type ProjectModerationMetrics,
} from "@/lib/company-projects";

export const METRICS_WINDOW_OPTIONS = [7, 30, 90] as const;
export type MetricsWindowDays = (typeof METRICS_WINDOW_OPTIONS)[number];

export type CountDelta = {
  current: number;
  previous: number;
  delta: number;
  /** (current - previous) / previous when previous > 0, else null */
  pctChange: number | null;
};

export type NamedCount = {
  key: string;
  label: string;
  count: number;
};

export type LeadRoutingOutcome = {
  /** Leads with at least one direct/area routing (claimed pro). */
  routedClaimed: number;
  /** Leads with fallback routing but no direct/area. */
  fallbackOnly: number;
  /** Leads with no lead_routings rows. */
  unrouted: number;
  /** Leads flagged needs_admin_attention in the window. */
  needsAdmin: number;
};

/** Homeowner request-tracker views + actions (reuses check-in fields). */
export type RequestTrackerMetrics = {
  viewed: number;
  hired: number;
  stillNeedHelp: number;
  closed: number;
  /** "Find my request" recovery attempts / emails (migration 0048). */
  recover: RequestRecoverMetrics | null;
};

export type DailyLeadTotal = {
  day: string;
  count: number;
};

export type DailyLeadBySource = {
  day: string;
  source: string;
  count: number;
};

export type LeadMetrics = {
  total: CountDelta;
  bySource: Array<{ source: string; label: string; current: number; previous: number }>;
  byService: NamedCount[];
  byCity: NamedCount[];
  routing: LeadRoutingOutcome;
  tracker: RequestTrackerMetrics;
  /** Photo attach rate + response comparison (null fields when no data). */
  photos: LeadPhotoMetrics;
  /** Structured pro quote responses (migration 0041). */
  quoteResponses: LeadQuoteResponseMetrics;
  /** Homeowner ↔ pro message threads (migration 0042). */
  messages: LeadMessageMetrics;
  dailyTotals: DailyLeadTotal[];
  dailyBySource: DailyLeadBySource[];
};

export type SupplyMetrics = {
  companiesClaimed: number;
  companiesUnclaimed: number;
  /** claim_requests created in window */
  newClaimRequests: CountDelta;
  /** claim_requests approved in window (reviewed_at) */
  claimsApproved: CountDelta;
  /** featured_requests created in window */
  featuredInterest: CountDelta;
  /** companies.stripe_subscription_status buckets (current snapshot) */
  featuredSubscriptions: {
    active: number;
    past_due: number;
    canceled: number;
    other: number;
  };
};

export type FunnelPeriodTotals = {
  quote: QuoteFunnelTotals;
  claim: ClaimFunnelTotals | null;
  diagnose: DiagnoseFunnelTotals | null;
  estimate: EstimateFunnelTotals | null;
  errorCodes: ErrorCodesFunnelTotals | null;
  repairReplace: RepairReplaceFunnelTotals | null;
  zipSearch: ZipSearchFunnelTotals | null;
  compare: CompareFunnelTotals | null;
  badge: { impressions: number; clicks: number } | null;
  offers: OfferStatTotals | null;
};

export type AdminMetricsReport = {
  windowDays: number;
  startDay: string;
  endDay: string;
  previousStartDay: string;
  previousEndDay: string;
  leads: LeadMetrics;
  funnels: {
    current: {
      quote: QuoteFunnelReport;
      claim: ClaimFunnelReport | null;
      diagnose: DiagnoseFunnelReport | null;
      estimate: EstimateFunnelReport | null;
      errorCodes: ErrorCodesFunnelReport | null;
      repairReplace: RepairReplaceFunnelReport | null;
      zipSearch: ZipSearchFunnelReport | null;
      compare: CompareFunnelReport | null;
      badge: BadgeStatsReport | null;
      offers: OfferStatsReport | null;
    };
    previous: FunnelPeriodTotals;
  };
  supply: SupplyMetrics;
  /** Claimed-pro responsiveness (cached 90-day window; migration 0043). */
  responsiveness: ResponsivenessMetricsReport | null;
  /** Same-day / emergency available-today usage (migration 0044). */
  availableToday: AvailableTodayMetrics | null;
  /** Structured weekly hours + 24/7 emergency (migration 0049). */
  businessHours: BusinessHoursAdminMetrics | null;
  /** Claimed-pro profile completeness distribution (no migration). */
  completeness: CompletenessDistribution | null;
  /** Seasonal maintenance reminder subscribers (migration 0045). */
  reminders: ReminderMetrics | null;
  /** Automatic post-won review requests (migration 0052). */
  autoReview: AutoReviewMetrics | null;
  /** Recent projects gallery moderation (migration 0053). */
  projects: {
    current: ProjectModerationMetrics;
    previous: ProjectModerationMetrics;
    /** Quote funnel submits attributed to src=project in the window. */
    quoteClicksFromProjects: number;
    previousQuoteClicksFromProjects: number;
  } | null;
  /** Metrics that could not be computed from current schema/data. */
  unavailable: string[];
};

const TOP_N = 10;

/** Normalize lead source_page for metrics (keeps explicit unknown). */
export function normalizeLeadSourceKey(
  value: string | null | undefined,
): string {
  const raw = (value ?? "").trim().toLowerCase();
  if (!raw || raw === "unknown") return "unknown";
  return normalizeQuoteSourcePage(raw);
}

export function normalizeMetricsWindowDays(
  raw: number | string | null | undefined,
): MetricsWindowDays {
  const n = typeof raw === "string" ? Number(raw) : Number(raw);
  if (n === 7 || n === 30 || n === 90) return n;
  return 30;
}

export function metricsWindowBounds(
  windowDays: number,
  endDay: string = utcDay(),
): {
  startDay: string;
  endDay: string;
  previousStartDay: string;
  previousEndDay: string;
} {
  const days = Math.max(1, Math.floor(windowDays) || 30);
  const startDay = addUtcDays(endDay, -(days - 1));
  const previousEndDay = addUtcDays(startDay, -1);
  const previousStartDay = addUtcDays(previousEndDay, -(days - 1));
  return { startDay, endDay, previousStartDay, previousEndDay };
}

export function countDelta(current: number, previous: number): CountDelta {
  const cur = Number(current) || 0;
  const prev = Number(previous) || 0;
  return {
    current: cur,
    previous: prev,
    delta: cur - prev,
    pctChange: prev > 0 ? (cur - prev) / prev : null,
  };
}

export function sourcePageLabel(source: string): string {
  switch (source) {
    case "city":
      return "City hubs";
    case "city_service":
      return "City × service";
    case "company":
      return "Company listings";
    case "cost":
      return "Cost guides";
    case "service":
      return "Service pages";
    case "pros":
      return "Find Pros";
    case "zip":
      return "ZIP finder";
    case "home":
      return "Homepage";
    case "diagnose":
      return "Door diagnoser";
    case "estimator":
      return "Cost estimator";
    case "error-codes":
      return "Opener error codes";
    case "repair-replace":
      return "Repair or replace";
    case "compare":
      return "Compare pros";
    case "reminder":
      return "Seasonal reminders";
    case "project":
      return "Project gallery";
    case "unknown":
      return "Unknown / unset";
    case "other":
      return "Other";
    default:
      return source || "Other";
  }
}

export function cityLabelForZip(zip: string): string {
  const slug = citySlugForZip(zip);
  if (!slug) return zip.trim() || "Unknown ZIP";
  return getCityBySlug(slug)?.name ?? slug;
}

/** Merge zip→count rows into city top-N (pure). */
export function summarizeLeadCities(
  rows: Array<{ zip: string; count: number }>,
  limit = TOP_N,
): NamedCount[] {
  const byCity = new Map<string, number>();
  for (const row of rows) {
    const label = cityLabelForZip(row.zip);
    byCity.set(label, (byCity.get(label) ?? 0) + (Number(row.count) || 0));
  }
  return [...byCity.entries()]
    .map(([label, count]) => ({ key: label, label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/** Fill missing days with 0 so trend charts are contiguous. */
export function fillDailyLeadTotals(
  startDay: string,
  endDay: string,
  rows: Array<{ day: string; count: number }>,
): DailyLeadTotal[] {
  const byDay = new Map(
    rows.map((r) => [r.day, Number(r.count) || 0] as const),
  );
  const series: DailyLeadTotal[] = [];
  let cursor = startDay;
  while (cursor <= endDay) {
    series.push({ day: cursor, count: byDay.get(cursor) ?? 0 });
    cursor = addUtcDays(cursor, 1);
  }
  return series;
}

/**
 * CSV of per-day lead counts by source (long format).
 * Includes a header row. Days with no leads are omitted for compactness;
 * callers that need a full grid can use fillDailyLeadTotals separately.
 */
export function leadDailyBySourceToCsv(rows: DailyLeadBySource[]): string {
  const lines = ["day,source,count"];
  const sorted = [...rows].sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.source.localeCompare(b.source),
  );
  for (const row of sorted) {
    const source = String(row.source).replace(/"/g, '""');
    const needsQuotes = /[",\n]/.test(source);
    const sourceCell = needsQuotes ? `"${source}"` : source;
    lines.push(`${row.day},${sourceCell},${Number(row.count) || 0}`);
  }
  return `${lines.join("\n")}\n`;
}

function emptyQuoteTotals(): QuoteFunnelTotals {
  return { views: 0, starts: 0, submits: 0 };
}

async function countLeadsInRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM leads
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{ n: number }>();
  return Number(row?.n) || 0;
}

async function loadLeadSourceCounts(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<Array<{ source: string; count: number }>> {
  const { results } = await db
    .prepare(
      `SELECT
         CASE
           WHEN source_page IS NULL OR trim(source_page) = '' THEN 'unknown'
           ELSE lower(trim(source_page))
         END AS source,
         COUNT(*) AS count
       FROM leads
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)
       GROUP BY source
       ORDER BY count DESC`,
    )
    .bind(startDay, endDay)
    .all<{ source: string; count: number }>();
  return mergeLeadSourceCounts(
    (results ?? []).map((r) => ({
      source: r.source,
      count: Number(r.count) || 0,
    })),
  );
}

/** Collapse normalized sources after load (unknown stays distinct). */
export function mergeLeadSourceCounts(
  rows: Array<{ source: string; count: number }>,
): Array<{ source: string; count: number }> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const source = normalizeLeadSourceKey(row.source);
    map.set(source, (map.get(source) ?? 0) + (Number(row.count) || 0));
  }
  return [...map.entries()]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));
}

async function loadLeadServiceCounts(
  db: D1Database,
  startDay: string,
  endDay: string,
  limit = TOP_N,
): Promise<NamedCount[]> {
  const { results } = await db
    .prepare(
      `SELECT
         CASE
           WHEN service IS NULL OR trim(service) = '' THEN 'Unknown'
           ELSE trim(service)
         END AS service,
         COUNT(*) AS count
       FROM leads
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)
       GROUP BY service
       ORDER BY count DESC
       LIMIT ?`,
    )
    .bind(startDay, endDay, limit)
    .all<{ service: string; count: number }>();
  return (results ?? []).map((r) => ({
    key: r.service,
    label: r.service,
    count: Number(r.count) || 0,
  }));
}

async function loadLeadZipCounts(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<Array<{ zip: string; count: number }>> {
  const { results } = await db
    .prepare(
      `SELECT
         CASE
           WHEN zip IS NULL OR trim(zip) = '' THEN ''
           ELSE trim(zip)
         END AS zip,
         COUNT(*) AS count
       FROM leads
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)
       GROUP BY zip`,
    )
    .bind(startDay, endDay)
    .all<{ zip: string; count: number }>();
  return (results ?? []).map((r) => ({
    zip: r.zip,
    count: Number(r.count) || 0,
  }));
}

async function loadLeadRoutingOutcome(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<LeadRoutingOutcome> {
  const row = await db
    .prepare(
      `WITH lead_flags AS (
         SELECT
           l.id,
           COALESCE(l.needs_admin_attention, 0) AS needs_admin,
           MAX(CASE WHEN lr.reason IN ('direct', 'area') THEN 1 ELSE 0 END) AS has_claimed,
           MAX(CASE WHEN lr.reason = 'fallback' THEN 1 ELSE 0 END) AS has_fallback
         FROM leads l
         LEFT JOIN lead_routings lr ON lr.lead_id = l.id
         WHERE date(l.created_at) >= date(?)
           AND date(l.created_at) <= date(?)
         GROUP BY l.id
       )
       SELECT
         SUM(CASE WHEN has_claimed = 1 THEN 1 ELSE 0 END) AS routed_claimed,
         SUM(CASE WHEN has_claimed = 0 AND has_fallback = 1 THEN 1 ELSE 0 END) AS fallback_only,
         SUM(CASE WHEN has_claimed = 0 AND has_fallback = 0 THEN 1 ELSE 0 END) AS unrouted,
         SUM(CASE WHEN needs_admin = 1 THEN 1 ELSE 0 END) AS needs_admin
       FROM lead_flags`,
    )
    .bind(startDay, endDay)
    .first<{
      routed_claimed: number | null;
      fallback_only: number | null;
      unrouted: number | null;
      needs_admin: number | null;
    }>();

  return {
    routedClaimed: Number(row?.routed_claimed) || 0,
    fallbackOnly: Number(row?.fallback_only) || 0,
    unrouted: Number(row?.unrouted) || 0,
    needsAdmin: Number(row?.needs_admin) || 0,
  };
}

async function loadDailyLeadTotals(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<Array<{ day: string; count: number }>> {
  const { results } = await db
    .prepare(
      `SELECT date(created_at) AS day, COUNT(*) AS count
       FROM leads
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)
       GROUP BY date(created_at)
       ORDER BY day ASC`,
    )
    .bind(startDay, endDay)
    .all<{ day: string; count: number }>();
  return (results ?? []).map((r) => ({
    day: r.day,
    count: Number(r.count) || 0,
  }));
}

async function loadDailyLeadBySource(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<DailyLeadBySource[]> {
  const { results } = await db
    .prepare(
      `SELECT
         date(created_at) AS day,
         CASE
           WHEN source_page IS NULL OR trim(source_page) = '' THEN 'unknown'
           ELSE lower(trim(source_page))
         END AS source,
         COUNT(*) AS count
       FROM leads
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)
       GROUP BY date(created_at), source
       ORDER BY day ASC, source ASC`,
    )
    .bind(startDay, endDay)
    .all<{ day: string; source: string; count: number }>();

  return (results ?? []).map((r) => ({
    day: r.day,
    source: normalizeLeadSourceKey(r.source),
    count: Number(r.count) || 0,
  }));
}

async function loadRequestTrackerMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<RequestTrackerMetrics> {
  let viewed = 0;
  let hired = 0;
  let stillNeedHelp = 0;
  let closed = 0;
  try {
    const stats = await loadRequestTrackerStats(db, startDay, endDay);
    viewed = stats.viewed;
    hired = stats.hired;
    stillNeedHelp = stats.stillNeedHelp;
    closed = stats.closed;
  } catch (err) {
    // Column missing until migration 0038 is applied.
    console.error("admin metrics request tracker failed", err);
  }

  let recover: RequestRecoverMetrics | null = null;
  try {
    recover = await loadRequestRecoverMetrics(db, startDay, endDay);
  } catch (err) {
    // Table missing until migration 0048 is applied.
    console.error("admin metrics request recover failed", err);
    recover = null;
  }

  return { viewed, hired, stillNeedHelp, closed, recover };
}

async function loadLeadMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
  previousStartDay: string,
  previousEndDay: string,
): Promise<LeadMetrics> {
  const [
    currentTotal,
    previousTotal,
    currentSources,
    previousSources,
    byService,
    zipCounts,
    routing,
    tracker,
    photos,
    quoteResponses,
    messages,
    dailyRaw,
    dailyBySource,
  ] = await Promise.all([
    countLeadsInRange(db, startDay, endDay),
    countLeadsInRange(db, previousStartDay, previousEndDay),
    loadLeadSourceCounts(db, startDay, endDay),
    loadLeadSourceCounts(db, previousStartDay, previousEndDay),
    loadLeadServiceCounts(db, startDay, endDay),
    loadLeadZipCounts(db, startDay, endDay),
    loadLeadRoutingOutcome(db, startDay, endDay),
    loadRequestTrackerMetrics(db, startDay, endDay),
    loadLeadPhotoMetrics(db, startDay, endDay),
    loadLeadQuoteResponseMetrics(db, startDay, endDay),
    loadLeadMessageMetrics(db, startDay, endDay),
    loadDailyLeadTotals(db, startDay, endDay),
    loadDailyLeadBySource(db, startDay, endDay),
  ]);

  const prevBySource = new Map(
    previousSources.map((r) => [r.source, r.count] as const),
  );
  const sourceKeys = new Set([
    ...currentSources.map((r) => r.source),
    ...previousSources.map((r) => r.source),
  ]);
  const bySource = [...sourceKeys]
    .map((source) => {
      const current =
        currentSources.find((r) => r.source === source)?.count ?? 0;
      const previous = prevBySource.get(source) ?? 0;
      return {
        source,
        label: sourcePageLabel(source),
        current,
        previous,
      };
    })
    .sort((a, b) => b.current - a.current || a.source.localeCompare(b.source));

  return {
    total: countDelta(currentTotal, previousTotal),
    bySource,
    byService,
    byCity: summarizeLeadCities(zipCounts),
    routing,
    tracker,
    photos,
    quoteResponses,
    messages,
    dailyTotals: fillDailyLeadTotals(startDay, endDay, dailyRaw),
    dailyBySource,
  };
}

async function countClaimRequestsCreated(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM claim_requests
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{ n: number }>();
  return Number(row?.n) || 0;
}

async function countClaimsApproved(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM claim_requests
       WHERE status = 'approved'
         AND reviewed_at IS NOT NULL
         AND date(reviewed_at) >= date(?)
         AND date(reviewed_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{ n: number }>();
  return Number(row?.n) || 0;
}

async function countFeaturedInterest(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM featured_requests
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{ n: number }>();
  return Number(row?.n) || 0;
}

async function loadCompanyClaimSnapshot(db: D1Database): Promise<{
  claimed: number;
  unclaimed: number;
}> {
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN COALESCE(claimed, 0) = 1 THEN 1 ELSE 0 END) AS claimed,
         SUM(CASE WHEN COALESCE(claimed, 0) = 0 THEN 1 ELSE 0 END) AS unclaimed
       FROM companies`,
    )
    .first<{ claimed: number | null; unclaimed: number | null }>();
  return {
    claimed: Number(row?.claimed) || 0,
    unclaimed: Number(row?.unclaimed) || 0,
  };
}

async function loadFeaturedSubscriptionBuckets(db: D1Database): Promise<{
  active: number;
  past_due: number;
  canceled: number;
  other: number;
}> {
  const { results } = await db
    .prepare(
      `SELECT
         lower(trim(COALESCE(stripe_subscription_status, ''))) AS status,
         COUNT(*) AS count
       FROM companies
       WHERE stripe_subscription_id IS NOT NULL
         AND trim(stripe_subscription_id) != ''
       GROUP BY status`,
    )
    .all<{ status: string; count: number }>();

  const buckets = { active: 0, past_due: 0, canceled: 0, other: 0 };
  for (const row of results ?? []) {
    const n = Number(row.count) || 0;
    const status = (row.status || "").trim();
    if (status === "active" || status === "trialing") {
      buckets.active += n;
    } else if (status === "past_due") {
      buckets.past_due += n;
    } else if (status === "canceled") {
      buckets.canceled += n;
    } else {
      buckets.other += n;
    }
  }
  return buckets;
}

async function loadSupplyMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
  previousStartDay: string,
  previousEndDay: string,
): Promise<SupplyMetrics> {
  const [
    snapshot,
    newClaimsCur,
    newClaimsPrev,
    approvedCur,
    approvedPrev,
    featuredCur,
    featuredPrev,
    featuredSubscriptions,
  ] = await Promise.all([
    loadCompanyClaimSnapshot(db),
    countClaimRequestsCreated(db, startDay, endDay),
    countClaimRequestsCreated(db, previousStartDay, previousEndDay),
    countClaimsApproved(db, startDay, endDay),
    countClaimsApproved(db, previousStartDay, previousEndDay),
    countFeaturedInterest(db, startDay, endDay),
    countFeaturedInterest(db, previousStartDay, previousEndDay),
    loadFeaturedSubscriptionBuckets(db),
  ]);

  return {
    companiesClaimed: snapshot.claimed,
    companiesUnclaimed: snapshot.unclaimed,
    newClaimRequests: countDelta(newClaimsCur, newClaimsPrev),
    claimsApproved: countDelta(approvedCur, approvedPrev),
    featuredInterest: countDelta(featuredCur, featuredPrev),
    featuredSubscriptions,
  };
}

async function loadQuoteTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<QuoteFunnelTotals> {
  try {
    const { results } = await db
      .prepare(
        `SELECT source_page, views, starts, submits
         FROM quote_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{
        source_page: string;
        views: number;
        starts: number;
        submits: number;
      }>();
    return summarizeQuoteFunnelRows(results ?? []).totals;
  } catch {
    return emptyQuoteTotals();
  }
}

async function loadClaimTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<ClaimFunnelTotals | null> {
  try {
    try {
      const { results } = await db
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
      return summarizeClaimFunnelRows(results ?? []);
    } catch {
      const { results } = await db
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
      return summarizeClaimFunnelRows(results ?? []);
    }
  } catch {
    return null;
  }
}

async function loadDiagnoseTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<DiagnoseFunnelTotals | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT starts, completes, ctas
         FROM diagnose_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ starts: number; completes: number; ctas: number }>();
    return summarizeDiagnoseFunnelRows(results ?? []);
  } catch {
    return null;
  }
}

async function loadEstimateTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<EstimateFunnelTotals | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT starts, completes, ctas
         FROM estimate_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ starts: number; completes: number; ctas: number }>();
    return summarizeEstimateFunnelRows(results ?? []);
  } catch {
    return null;
  }
}

async function loadErrorCodesTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<ErrorCodesFunnelTotals | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT views, lookups, ctas
         FROM error_codes_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ views: number; lookups: number; ctas: number }>();
    return summarizeErrorCodesFunnelRows(results ?? []);
  } catch {
    return null;
  }
}

async function loadRepairReplaceTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<RepairReplaceFunnelTotals | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT starts, completes, ctas
         FROM repair_replace_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ starts: number; completes: number; ctas: number }>();
    return summarizeRepairReplaceFunnelRows(results ?? []);
  } catch {
    return null;
  }
}

async function loadZipSearchTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<ZipSearchFunnelTotals | null> {
  try {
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
    return summarizeZipSearchFunnelRows(results ?? []);
  } catch {
    return null;
  }
}

async function loadCompareTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<CompareFunnelTotals | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT adds, views, submits
         FROM compare_funnel_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ adds: number; views: number; submits: number }>();
    return summarizeCompareFunnelRows(results ?? []);
  } catch {
    return null;
  }
}

async function loadBadgeTotalsForRange(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<{ impressions: number; clicks: number } | null> {
  try {
    const { results } = await db
      .prepare(
        `SELECT impressions, clicks
         FROM badge_stats_daily
         WHERE day >= ? AND day <= ?`,
      )
      .bind(startDay, endDay)
      .all<{ impressions: number; clicks: number }>();
    return summarizeBadgeStatRows(results ?? []);
  } catch {
    return null;
  }
}

/**
 * Full admin metrics report for a rolling window ending today (UTC).
 * Funnel loaders that fail (missing table) surface as null + unavailable notes.
 */
export async function loadAdminMetricsReport(
  db: D1Database,
  windowDays: number = 30,
  endDay: string = utcDay(),
): Promise<AdminMetricsReport> {
  const days = normalizeMetricsWindowDays(windowDays);
  const bounds = metricsWindowBounds(days, endDay);

  const [
    leads,
    supply,
    quote,
    claim,
    diagnose,
    estimate,
    errorCodes,
    repairReplace,
    zipSearch,
    compare,
    badge,
    offers,
    responsiveness,
    availableToday,
    businessHours,
    completeness,
    reminders,
    autoReview,
    projectCurrent,
    projectPrevious,
    previous,
  ] = await Promise.all([
      loadLeadMetrics(
        db,
        bounds.startDay,
        bounds.endDay,
        bounds.previousStartDay,
        bounds.previousEndDay,
      ),
      loadSupplyMetrics(
        db,
        bounds.startDay,
        bounds.endDay,
        bounds.previousStartDay,
        bounds.previousEndDay,
      ),
      loadQuoteFunnelReport(db, days).catch((err) => {
        console.error("admin metrics quote funnel failed", err);
        return null;
      }),
      loadClaimFunnelReport(db, days).catch((err) => {
        console.error("admin metrics claim funnel failed", err);
        return null;
      }),
      loadDiagnoseFunnelReport(db, days).catch((err) => {
        console.error("admin metrics diagnose funnel failed", err);
        return null;
      }),
      loadEstimateFunnelReport(db, days).catch((err) => {
        console.error("admin metrics estimate funnel failed", err);
        return null;
      }),
      loadErrorCodesFunnelReport(db, days).catch((err) => {
        console.error("admin metrics error-codes funnel failed", err);
        return null;
      }),
      loadRepairReplaceFunnelReport(db, days).catch((err) => {
        console.error("admin metrics repair-replace funnel failed", err);
        return null;
      }),
      loadZipSearchFunnelReport(db, days).catch((err) => {
        console.error("admin metrics zip search funnel failed", err);
        return null;
      }),
      loadCompareFunnelReport(db, days).catch((err) => {
        console.error("admin metrics compare funnel failed", err);
        return null;
      }),
      loadBadgeStatsReport(db, days).catch((err) => {
        console.error("admin metrics badge stats failed", err);
        return null;
      }),
      loadOfferStatsReport(db, days).catch((err) => {
        console.error("admin metrics offer stats failed", err);
        return null;
      }),
      loadResponsivenessMetricsReport(db).catch((err) => {
        console.error("admin metrics responsiveness failed", err);
        return null;
      }),
      loadAvailableTodayMetrics(db, {
        startDay: bounds.startDay,
        endDay: bounds.endDay,
      }).catch((err) => {
        console.error("admin metrics available-today failed", err);
        return null;
      }),
      loadBusinessHoursMetrics(db, {
        startDay: bounds.startDay,
        endDay: bounds.endDay,
      }).catch((err) => {
        console.error("admin metrics business-hours failed", err);
        return null;
      }),
      loadCompletenessDistribution(db).catch((err) => {
        console.error("admin metrics completeness failed", err);
        return null;
      }),
      loadReminderMetrics(db, bounds.startDay, bounds.endDay).catch((err) => {
        console.error("admin metrics reminders failed", err);
        return null;
      }),
      loadAutoReviewMetrics(db, bounds.startDay, bounds.endDay).catch((err) => {
        console.error("admin metrics auto-review failed", err);
        return null;
      }),
      loadProjectModerationMetrics(
        db,
        bounds.startDay,
        bounds.endDay,
      ).catch((err) => {
        console.error("admin metrics projects failed", err);
        return null;
      }),
      loadProjectModerationMetrics(
        db,
        bounds.previousStartDay,
        bounds.previousEndDay,
      ).catch((err) => {
        console.error("admin metrics projects previous failed", err);
        return null;
      }),
      Promise.all([
        loadQuoteTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadClaimTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadDiagnoseTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadEstimateTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadErrorCodesTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadRepairReplaceTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadZipSearchTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadCompareTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadBadgeTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
        loadOfferTotalsForRange(
          db,
          bounds.previousStartDay,
          bounds.previousEndDay,
        ),
      ]),
    ]);

  const [
    prevQuote,
    prevClaim,
    prevDiagnose,
    prevEstimate,
    prevErrorCodes,
    prevRepairReplace,
    prevZipSearch,
    prevCompare,
    prevBadge,
    prevOffers,
  ] = previous;

  const quoteReport: QuoteFunnelReport =
    quote ??
    ({
      windowDays: days,
      startDay: bounds.startDay,
      endDay: bounds.endDay,
      totals: emptyQuoteTotals(),
      bySource: [],
      leadRouting: null,
    } satisfies QuoteFunnelReport);

  const unavailable: string[] = [];
  if (!quote) unavailable.push("quote_funnel_daily");
  if (!claim) unavailable.push("claim_funnel_daily");
  if (!diagnose) unavailable.push("diagnose_funnel_daily");
  if (!estimate) unavailable.push("estimate_funnel_daily");
  if (!errorCodes) unavailable.push("error_codes_funnel_daily");
  if (!repairReplace) unavailable.push("repair_replace_funnel_daily");
  if (!zipSearch) unavailable.push("zip_search_funnel_daily");
  if (!compare) unavailable.push("compare_funnel_daily");
  if (!badge) unavailable.push("badge_stats_daily");
  if (!offers) unavailable.push("offer_stats_daily");
  if (!responsiveness) unavailable.push("company_responsiveness_summary");
  if (!availableToday) unavailable.push("available_today");
  if (!businessHours) unavailable.push("business_hours");
  if (!completeness) unavailable.push("listing_completeness");
  if (!reminders) unavailable.push("maintenance_reminders");
  if (!autoReview) unavailable.push("auto_review_requests");
  if (!projectCurrent || !projectPrevious) {
    unavailable.push("company_projects");
  }

  // Prefer quote_funnel_daily submits for src=project; fall back to leads.
  const projectQuoteCurrent =
    quoteReport.bySource.find((row) => row.sourcePage === "project")
      ?.submits ??
    leads.bySource.find((row) => row.source === "project")?.current ??
    0;
  const projectQuotePrevious =
    leads.bySource.find((row) => row.source === "project")?.previous ?? 0;

  return {
    windowDays: days,
    startDay: bounds.startDay,
    endDay: bounds.endDay,
    previousStartDay: bounds.previousStartDay,
    previousEndDay: bounds.previousEndDay,
    leads,
    funnels: {
      current: {
        quote: quoteReport,
        claim,
        diagnose,
        estimate,
        errorCodes,
        repairReplace,
        zipSearch,
        compare,
        badge,
        offers,
      },
      previous: {
        quote: prevQuote,
        claim: prevClaim,
        diagnose: prevDiagnose,
        estimate: prevEstimate,
        errorCodes: prevErrorCodes,
        repairReplace: prevRepairReplace,
        zipSearch: prevZipSearch,
        compare: prevCompare,
        badge: prevBadge,
        offers: prevOffers,
      },
    },
    supply,
    responsiveness,
    availableToday,
    businessHours,
    completeness,
    reminders,
    autoReview,
    projects:
      projectCurrent && projectPrevious
        ? {
            current: projectCurrent,
            previous: projectPrevious,
            quoteClicksFromProjects: projectQuoteCurrent,
            previousQuoteClicksFromProjects: projectQuotePrevious,
          }
        : null,
    unavailable,
  };
}
