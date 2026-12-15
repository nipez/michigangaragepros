/**
 * Company lead responsiveness metrics.
 * Pure scoring helpers + D1 loaders/cache for public badge, manage panel,
 * admin metrics, and lead-routing tiebreak.
 *
 * First pro action = earliest of view-ack, status action, quote/decline, or
 * company message. Response rate = share of routed leads with a response
 * before unanswered-lead fallback (or any response when no fallback fired).
 *
 * Never shows negative/shaming copy publicly — insufficient sample ⇒ null.
 */

import type { D1Database } from "@cloudflare/workers-types";

/** Rolling window for response metrics (UTC days). */
export const RESPONSIVENESS_WINDOW_DAYS = 90;

/** Minimum routed leads in the window before any public signal. */
export const RESPONSIVENESS_MIN_SAMPLE = 3;

/**
 * Minimum response rate before showing a public rate badge
 * ("Responds to X% of requests"). Time badges use the same sample gate.
 */
export const RESPONSIVENESS_PUBLIC_RATE_FLOOR = 0.7;

/** Max age of a cached summary row before refresh (hours). */
export const RESPONSIVENESS_CACHE_TTL_HOURS = 6;

/** Soft cap for friendly public hour labels. */
export const RESPONSIVENESS_PUBLIC_HOUR_CAP = 48;

export type LeadResponseSample = {
  /** When the lead was routed to this company (ISO / SQLite datetime). */
  routedAt: string;
  /** Routing reason (direct / area / fallback / retained / …). */
  reason?: string | null;
  /** First time the company viewed the lead in the inbox; null if never. */
  firstViewedAt: string | null;
  /** First time the company left status "new"; null if still new. */
  firstActedAt: string | null;
  /** First quote or decline timestamp for this routing; null if none. */
  quoteRespondedAt?: string | null;
  /** First company-sent message timestamp; null if none. */
  companyMessagedAt?: string | null;
  /** Earliest fallback routing for this lead (any company); null if none. */
  fallbackAt?: string | null;
};

export type CompanyResponsivenessMetrics = {
  windowDays: number;
  /** Routed leads in the window (excludes retained). */
  sampleSize: number;
  /**
   * Leads with a recorded first response before fallback
   * (or any response when no fallback occurred).
   */
  respondedCount: number;
  /**
   * @deprecated Prefer respondedCount — kept for older manage/admin callers.
   */
  actedCount: number;
  /** Median hours from route → first action (responded leads only); null if none. */
  medianHoursToAction: number | null;
  /** Share of routed leads with a response before fallback (0–1). */
  responseRate: number;
  /**
   * @deprecated Prefer responseRate — alias kept for older admin summaries.
   */
  actedWithin24hRate: number;
  /** True when sampleSize >= RESPONSIVENESS_MIN_SAMPLE and we have a public label. */
  qualifiesForPublic: boolean;
};

export type PublicResponsivenessBadge = {
  /** Primary public label (time or rate). */
  label: string;
  /** Rounded-up display hours used in the time label (0 when rate-only). */
  withinHours: number;
  /** Optional secondary rate label when both qualify. */
  rateLabel: string | null;
  medianHoursToAction: number | null;
  responseRate: number;
  sampleSize: number;
};

export type ResponsivenessAdminSummary = {
  sampleSize: number;
  respondedCount: number;
  actedCount: number;
  medianHoursToAction: number | null;
  responseRate: number;
  actedWithin24hRate: number;
  qualifiesForPublic: boolean;
  /** Short admin line, e.g. "median 4h · 80% respond · n=12" */
  summary: string;
  publicLabel: string | null;
};

/** Parse SQLite datetime / ISO into epoch ms; null if unparseable. */
export function parseDbDateMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // SQLite datetime('now') → "YYYY-MM-DD HH:MM:SS" (UTC-ish). Treat as UTC.
  const normalized = /T/.test(trimmed)
    ? trimmed
    : trimmed.includes(" ")
      ? `${trimmed.replace(" ", "T")}Z`
      : `${trimmed}T00:00:00.000Z`;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

/** Hours between two timestamps; null if either missing / invalid / inverted. */
export function hoursBetween(
  start: string | null | undefined,
  end: string | null | undefined,
): number | null {
  const a = parseDbDateMs(start);
  const b = parseDbDateMs(end);
  if (a === null || b === null || b < a) return null;
  return (b - a) / (1000 * 60 * 60);
}

/**
 * Earliest non-null timestamp among candidates (ISO / SQLite datetime).
 */
export function earliestTimestamp(
  ...values: Array<string | null | undefined>
): string | null {
  let best: string | null = null;
  let bestMs = Number.POSITIVE_INFINITY;
  for (const value of values) {
    const ms = parseDbDateMs(value);
    if (ms === null) continue;
    if (ms < bestMs) {
      bestMs = ms;
      best = (value ?? "").trim() || null;
    }
  }
  return best;
}

/**
 * First pro action on a routed lead: view-ack, status action, quote/decline,
 * or company message — whichever came first.
 */
export function firstResponseAt(sample: LeadResponseSample): string | null {
  return earliestTimestamp(
    sample.firstViewedAt,
    sample.firstActedAt,
    sample.quoteRespondedAt,
    sample.companyMessagedAt,
  );
}

/**
 * True when the company responded before unanswered-lead fallback for this
 * routing. Fallback recipients count any response. No fallback ⇒ any
 * response counts.
 */
export function respondedBeforeFallback(sample: LeadResponseSample): boolean {
  const first = firstResponseAt(sample);
  if (!first) return false;
  const reason = (sample.reason ?? "").trim();
  if (reason === "fallback") return true;
  const fallbackMs = parseDbDateMs(sample.fallbackAt);
  if (fallbackMs === null) return true;
  const firstMs = parseDbDateMs(first);
  if (firstMs === null) return false;
  return firstMs <= fallbackMs;
}

/**
 * Median of a numeric list. Even length → average of two middle values.
 * Returns null for empty input.
 */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Round up to a friendly public display hour bucket.
 * Sub-hour → 1; otherwise ceil, capped for copy sanity.
 */
export function friendlyResponseHours(medianHours: number): number {
  if (!Number.isFinite(medianHours) || medianHours <= 0) return 1;
  if (medianHours <= 1) return 1;
  const rounded = Math.ceil(medianHours);
  return Math.min(Math.max(rounded, 1), RESPONSIVENESS_PUBLIC_HOUR_CAP);
}

export function formatPublicResponseLabel(withinHours: number): string {
  const h = Math.max(1, Math.floor(withinHours));
  if (h === 1) return "Typically responds within 1 hour";
  return `Typically responds within ${h} hours`;
}

export function formatPublicResponseRateLabel(rate: number): string | null {
  if (!Number.isFinite(rate) || rate < RESPONSIVENESS_PUBLIC_RATE_FLOOR) {
    return null;
  }
  const pct = Math.round(Math.min(1, Math.max(0, rate)) * 100);
  if (pct < Math.round(RESPONSIVENESS_PUBLIC_RATE_FLOOR * 100)) return null;
  return `Responds to ${pct}% of requests`;
}

export function emptyResponsivenessMetrics(
  windowDays = RESPONSIVENESS_WINDOW_DAYS,
): CompanyResponsivenessMetrics {
  return {
    windowDays,
    sampleSize: 0,
    respondedCount: 0,
    actedCount: 0,
    medianHoursToAction: null,
    responseRate: 0,
    actedWithin24hRate: 0,
    qualifiesForPublic: false,
  };
}

/**
 * Compute responsiveness from raw lead samples (already window-filtered).
 */
export function computeResponsivenessMetrics(
  samples: LeadResponseSample[],
  options?: { minSample?: number; windowDays?: number },
): CompanyResponsivenessMetrics {
  const minSample = options?.minSample ?? RESPONSIVENESS_MIN_SAMPLE;
  const windowDays = options?.windowDays ?? RESPONSIVENESS_WINDOW_DAYS;

  const sampleSize = samples.length;
  if (sampleSize === 0) {
    return emptyResponsivenessMetrics(windowDays);
  }

  const actionHours: number[] = [];
  let respondedCount = 0;

  for (const s of samples) {
    const first = firstResponseAt(s);
    const hours = hoursBetween(s.routedAt, first);
    if (hours !== null) {
      actionHours.push(hours);
    }
    if (respondedBeforeFallback(s)) {
      respondedCount += 1;
    }
  }

  const medianHoursToAction = median(actionHours);
  const responseRate = respondedCount / sampleSize;
  const qualifiesForPublic =
    sampleSize >= minSample &&
    respondedCount >= minSample &&
    medianHoursToAction !== null;

  return {
    windowDays,
    sampleSize,
    respondedCount,
    actedCount: respondedCount,
    medianHoursToAction,
    responseRate,
    actedWithin24hRate: responseRate,
    qualifiesForPublic,
  };
}

/** Public badge payload, or null when the company should show nothing. */
export function publicResponsivenessBadge(
  metrics: CompanyResponsivenessMetrics,
): PublicResponsivenessBadge | null {
  if (!metrics.qualifiesForPublic) {
    return null;
  }

  const rateLabel = formatPublicResponseRateLabel(metrics.responseRate);
  const hasMedian = metrics.medianHoursToAction !== null;
  const withinHours = hasMedian
    ? friendlyResponseHours(metrics.medianHoursToAction!)
    : 0;
  const timeLabel = hasMedian
    ? formatPublicResponseLabel(withinHours)
    : null;

  // Prefer a fast time signal; otherwise a strong response-rate signal.
  // Never emit negative/shaming copy.
  let label: string | null = null;
  if (timeLabel && withinHours <= 24) {
    label = timeLabel;
  } else if (rateLabel) {
    label = rateLabel;
  } else if (timeLabel) {
    label = timeLabel;
  }

  if (!label) return null;

  return {
    label,
    withinHours: label === timeLabel ? withinHours : 0,
    rateLabel,
    medianHoursToAction: metrics.medianHoursToAction,
    responseRate: metrics.responseRate,
    sampleSize: metrics.sampleSize,
  };
}

export function formatResponsivenessAdminSummary(
  metrics: CompanyResponsivenessMetrics,
): ResponsivenessAdminSummary {
  const badge = publicResponsivenessBadge(metrics);
  const medianLabel =
    metrics.medianHoursToAction === null
      ? "—"
      : `${Math.round(metrics.medianHoursToAction * 10) / 10}h`;
  const ratePct = Math.round(metrics.responseRate * 100);
  const summary =
    metrics.sampleSize === 0
      ? "No recent leads"
      : `median ${medianLabel} · ${ratePct}% respond · n=${metrics.sampleSize}`;

  return {
    sampleSize: metrics.sampleSize,
    respondedCount: metrics.respondedCount,
    actedCount: metrics.actedCount,
    medianHoursToAction: metrics.medianHoursToAction,
    responseRate: metrics.responseRate,
    actedWithin24hRate: metrics.actedWithin24hRate,
    qualifiesForPublic: metrics.qualifiesForPublic,
    summary,
    publicLabel: badge?.label ?? null,
  };
}

/**
 * Manage-page nudge copy. Always safe to show to the company itself
 * (even with low sample) — never used on public pages.
 */
export function manageResponsivenessNudge(
  metrics: CompanyResponsivenessMetrics,
): string {
  if (metrics.sampleSize === 0) {
    return "When leads arrive, open your inbox, send a quote or message, or mark them contacted — fast replies win more jobs and unlock a public response badge.";
  }
  if (!metrics.qualifiesForPublic) {
    const need = Math.max(
      0,
      RESPONSIVENESS_MIN_SAMPLE - metrics.respondedCount,
    );
    return need > 0
      ? `Respond to ${need} more lead${need === 1 ? "" : "s"} within ${RESPONSIVENESS_WINDOW_DAYS} days (view, quote, decline, or message before fallback) to unlock a public “Typically responds within…” badge.`
      : `Keep replying before fallback — homeowners will see your response time once you have enough recent activity.`;
  }
  const badge = publicResponsivenessBadge(metrics);
  const ratePct = Math.round(metrics.responseRate * 100);
  if (metrics.responseRate < RESPONSIVENESS_PUBLIC_RATE_FLOOR) {
    return `Homeowners see “${badge?.label ?? "your response time"}”. Aim to reply before unanswered fallback (currently ${ratePct}%) to keep the badge and stay near the top of area routing.`;
  }
  return `Homeowners see “${badge?.label ?? "your response time"}”. ${ratePct}% of recent leads got a response before fallback — keep it up to stay near the top of area routing.`;
}

/**
 * Tiebreak score for lead routing: higher is better.
 * Companies below the public sample threshold get 0 so they lose to
 * measured responsive peers but stay equal among themselves (name breaks ties).
 * Prefer higher response rate; on equal rate prefer lower median hours.
 */
export function responsivenessTiebreakScore(
  metrics: CompanyResponsivenessMetrics | null | undefined,
): number {
  if (!metrics || !metrics.qualifiesForPublic) return 0;
  const rate = Math.min(1, Math.max(0, metrics.responseRate));
  const medianHours = metrics.medianHoursToAction ?? 48;
  const medianBoost = 1 / (1 + Math.max(0, medianHours));
  return rate * 1000 + medianBoost;
}

/**
 * Compare two candidates for routing tiebreak.
 * Negative ⇒ a ranks before b (a is more responsive).
 */
export function compareResponsivenessTiebreak(
  a: CompanyResponsivenessMetrics | null | undefined,
  b: CompanyResponsivenessMetrics | null | undefined,
): number {
  return responsivenessTiebreakScore(b) - responsivenessTiebreakScore(a);
}

type RoutingResponseRow = {
  company_slug: string;
  routed_at: string;
  reason: string | null;
  first_viewed_at: string | null;
  first_acted_at: string | null;
  quote_responded_at: string | null;
  company_messaged_at: string | null;
  fallback_at: string | null;
};

type SummaryCacheRow = {
  company_slug: string;
  window_days: number;
  sample_size: number;
  responded_count: number;
  median_hours_to_response: number | null;
  response_rate: number;
  qualifies_for_public: number;
  public_label: string | null;
  public_rate_label: string | null;
  computed_at: string;
};

function windowStartIso(now: Date, windowDays: number): string {
  const start = new Date(now.getTime());
  start.setUTCDate(start.getUTCDate() - windowDays);
  return start.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function metricsFromCacheRow(row: SummaryCacheRow): CompanyResponsivenessMetrics {
  const sampleSize = Number(row.sample_size) || 0;
  const respondedCount = Number(row.responded_count) || 0;
  const responseRate = Number(row.response_rate) || 0;
  const medianRaw = row.median_hours_to_response;
  const medianHoursToAction =
    medianRaw === null || medianRaw === undefined
      ? null
      : Number(medianRaw);
  return {
    windowDays: Number(row.window_days) || RESPONSIVENESS_WINDOW_DAYS,
    sampleSize,
    respondedCount,
    actedCount: respondedCount,
    medianHoursToAction: Number.isFinite(medianHoursToAction as number)
      ? (medianHoursToAction as number)
      : null,
    responseRate,
    actedWithin24hRate: responseRate,
    qualifiesForPublic: Boolean(row.qualifies_for_public),
  };
}

/**
 * Load response samples for many company slugs in one query.
 * Joins quote responses + company messages for first-action coverage and
 * earliest fallback timestamp per lead. Excludes retained historical rows
 * and rows older than the window.
 */
export async function loadResponsivenessSamplesBySlugs(
  db: D1Database,
  companySlugs: string[],
  options?: { windowDays?: number; now?: Date },
): Promise<Record<string, LeadResponseSample[]>> {
  const slugs = [
    ...new Set(companySlugs.map((s) => s.trim()).filter(Boolean)),
  ];
  const out: Record<string, LeadResponseSample[]> = {};
  for (const slug of slugs) out[slug] = [];
  if (slugs.length === 0) return out;

  const windowDays = options?.windowDays ?? RESPONSIVENESS_WINDOW_DAYS;
  const now = options?.now ?? new Date();
  const since = windowStartIso(now, windowDays);

  const placeholders = slugs.map(() => "?").join(", ");
  const { results } = await db
    .prepare(
      `SELECT lr.company_slug AS company_slug,
              lr.created_at AS routed_at,
              lr.reason AS reason,
              lr.first_viewed_at AS first_viewed_at,
              lr.first_acted_at AS first_acted_at,
              (
                SELECT MIN(q.created_at)
                FROM lead_quote_responses q
                WHERE q.routing_id = lr.id
              ) AS quote_responded_at,
              (
                SELECT MIN(m.created_at)
                FROM lead_messages m
                WHERE m.lead_id = lr.lead_id
                  AND m.company_slug = lr.company_slug
                  AND m.sender = 'company'
              ) AS company_messaged_at,
              (
                SELECT MIN(fb.created_at)
                FROM lead_routings fb
                WHERE fb.lead_id = lr.lead_id
                  AND COALESCE(fb.reason, '') = 'fallback'
              ) AS fallback_at
       FROM lead_routings lr
       WHERE lr.company_slug IN (${placeholders})
         AND COALESCE(lr.reason, '') != 'retained'
         AND datetime(lr.created_at) >= datetime(?)`,
    )
    .bind(...slugs, since)
    .all<RoutingResponseRow>();

  for (const row of results ?? []) {
    const slug = (row.company_slug ?? "").trim();
    if (!slug || !out[slug]) continue;
    out[slug].push({
      routedAt: row.routed_at,
      reason: row.reason,
      firstViewedAt: row.first_viewed_at,
      firstActedAt: row.first_acted_at,
      quoteRespondedAt: row.quote_responded_at,
      companyMessagedAt: row.company_messaged_at,
      fallbackAt: row.fallback_at,
    });
  }
  return out;
}

function isCacheFresh(
  computedAt: string | null | undefined,
  now: Date,
  ttlHours = RESPONSIVENESS_CACHE_TTL_HOURS,
): boolean {
  const ms = parseDbDateMs(computedAt);
  if (ms === null) return false;
  return now.getTime() - ms <= ttlHours * 60 * 60 * 1000;
}

async function readSummaryCacheRows(
  db: D1Database,
  companySlugs: string[],
): Promise<Record<string, SummaryCacheRow>> {
  const slugs = [
    ...new Set(companySlugs.map((s) => s.trim()).filter(Boolean)),
  ];
  const out: Record<string, SummaryCacheRow> = {};
  if (slugs.length === 0) return out;
  try {
    const placeholders = slugs.map(() => "?").join(", ");
    const { results } = await db
      .prepare(
        `SELECT company_slug, window_days, sample_size, responded_count,
                median_hours_to_response, response_rate, qualifies_for_public,
                public_label, public_rate_label, computed_at
         FROM company_responsiveness_summary
         WHERE company_slug IN (${placeholders})`,
      )
      .bind(...slugs)
      .all<SummaryCacheRow>();
    for (const row of results ?? []) {
      const slug = (row.company_slug ?? "").trim();
      if (slug) out[slug] = row;
    }
  } catch (err) {
    // Table may be missing until migration 0043 is applied.
    console.error("responsiveness summary cache read failed", err);
  }
  return out;
}

export async function upsertResponsivenessSummary(
  db: D1Database,
  companySlug: string,
  metrics: CompanyResponsivenessMetrics,
): Promise<void> {
  const slug = companySlug.trim();
  if (!slug) return;
  const badge = publicResponsivenessBadge(metrics);
  const rateLabel = formatPublicResponseRateLabel(metrics.responseRate);
  try {
    await db
      .prepare(
        `INSERT INTO company_responsiveness_summary (
           company_slug, window_days, sample_size, responded_count,
           median_hours_to_response, response_rate, qualifies_for_public,
           public_label, public_rate_label, computed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(company_slug) DO UPDATE SET
           window_days = excluded.window_days,
           sample_size = excluded.sample_size,
           responded_count = excluded.responded_count,
           median_hours_to_response = excluded.median_hours_to_response,
           response_rate = excluded.response_rate,
           qualifies_for_public = excluded.qualifies_for_public,
           public_label = excluded.public_label,
           public_rate_label = excluded.public_rate_label,
           computed_at = excluded.computed_at`,
      )
      .bind(
        slug,
        metrics.windowDays,
        metrics.sampleSize,
        metrics.respondedCount,
        metrics.medianHoursToAction,
        metrics.responseRate,
        metrics.qualifiesForPublic && badge ? 1 : 0,
        badge?.label ?? null,
        rateLabel,
      )
      .run();
  } catch (err) {
    console.error("responsiveness summary upsert failed", slug, err);
  }
}

export async function getCompanyResponsiveness(
  db: D1Database,
  companySlug: string,
  options?: {
    windowDays?: number;
    now?: Date;
    /** Prefer live recompute even when cache is fresh (manage page). */
    preferLive?: boolean;
  },
): Promise<CompanyResponsivenessMetrics> {
  const slug = companySlug.trim();
  if (!slug) return emptyResponsivenessMetrics(options?.windowDays);
  const now = options?.now ?? new Date();

  if (!options?.preferLive) {
    const cached = await readSummaryCacheRows(db, [slug]);
    const row = cached[slug];
    if (row && isCacheFresh(row.computed_at, now)) {
      return metricsFromCacheRow(row);
    }
  }

  const bySlug = await loadResponsivenessSamplesBySlugs(db, [slug], options);
  const metrics = computeResponsivenessMetrics(bySlug[slug] ?? [], {
    windowDays: options?.windowDays,
  });
  await upsertResponsivenessSummary(db, slug, metrics);
  return metrics;
}

export async function loadResponsivenessBySlugs(
  db: D1Database,
  companySlugs: string[],
  options?: { windowDays?: number; now?: Date; preferLive?: boolean },
): Promise<Record<string, CompanyResponsivenessMetrics>> {
  const slugs = [
    ...new Set(companySlugs.map((s) => s.trim()).filter(Boolean)),
  ];
  const out: Record<string, CompanyResponsivenessMetrics> = {};
  if (slugs.length === 0) return out;

  const now = options?.now ?? new Date();
  const needLive: string[] = [];

  if (!options?.preferLive) {
    const cached = await readSummaryCacheRows(db, slugs);
    for (const slug of slugs) {
      const row = cached[slug];
      if (row && isCacheFresh(row.computed_at, now)) {
        out[slug] = metricsFromCacheRow(row);
      } else {
        needLive.push(slug);
      }
    }
  } else {
    needLive.push(...slugs);
  }

  if (needLive.length > 0) {
    const samples = await loadResponsivenessSamplesBySlugs(db, needLive, options);
    for (const slug of needLive) {
      const metrics = computeResponsivenessMetrics(samples[slug] ?? [], {
        windowDays: options?.windowDays,
      });
      out[slug] = metrics;
      await upsertResponsivenessSummary(db, slug, metrics);
    }
  }

  for (const slug of slugs) {
    if (!out[slug]) out[slug] = emptyResponsivenessMetrics(options?.windowDays);
  }
  return out;
}

/**
 * Recompute cached summaries for claimed companies with recent routings.
 * Safe to run hourly from the shared cron; fail-open per company.
 */
export async function refreshResponsivenessSummaries(
  db: D1Database,
  options?: { windowDays?: number; now?: Date; limit?: number },
): Promise<{ refreshed: number; errors: number }> {
  const windowDays = options?.windowDays ?? RESPONSIVENESS_WINDOW_DAYS;
  const now = options?.now ?? new Date();
  const since = windowStartIso(now, windowDays);
  const limit = Math.min(Math.max(options?.limit ?? 500, 1), 2000);

  let slugs: string[] = [];
  try {
    const { results } = await db
      .prepare(
        `SELECT DISTINCT lr.company_slug AS company_slug
         FROM lead_routings lr
         INNER JOIN companies c ON c.slug = lr.company_slug
         WHERE COALESCE(c.claimed, 0) = 1
           AND COALESCE(lr.reason, '') != 'retained'
           AND datetime(lr.created_at) >= datetime(?)
         ORDER BY lr.company_slug
         LIMIT ?`,
      )
      .bind(since, limit)
      .all<{ company_slug: string }>();
    slugs = (results ?? [])
      .map((r) => (r.company_slug ?? "").trim())
      .filter(Boolean);
  } catch (err) {
    console.error("responsiveness summary slug query failed", err);
    return { refreshed: 0, errors: 1 };
  }

  let refreshed = 0;
  let errors = 0;
  // Chunk to keep D1 binds manageable.
  const chunkSize = 40;
  for (let i = 0; i < slugs.length; i += chunkSize) {
    const chunk = slugs.slice(i, i + chunkSize);
    try {
      await loadResponsivenessBySlugs(db, chunk, {
        windowDays,
        now,
        preferLive: true,
      });
      refreshed += chunk.length;
    } catch (err) {
      errors += 1;
      console.error("responsiveness summary refresh chunk failed", err);
    }
  }
  return { refreshed, errors };
}

export type ResponsivenessMetricsReport = {
  windowDays: number;
  /** Claimed companies with at least one routed lead in the window. */
  companiesWithSample: number;
  /** Companies that currently qualify for a public badge. */
  companiesQualified: number;
  /** Overall median of per-company medians (qualified + unqualified with data). */
  overallMedianHours: number | null;
  /** Mean response rate across companies with sample > 0. */
  overallResponseRate: number | null;
  companies: Array<{
    companySlug: string;
    companyName: string;
    sampleSize: number;
    respondedCount: number;
    medianHoursToAction: number | null;
    responseRate: number;
    qualifiesForPublic: boolean;
    publicLabel: string | null;
  }>;
};

/**
 * Admin metrics: per-company table + overall median from the cache table
 * (falls back to live compute when the cache is empty/missing).
 */
export async function loadResponsivenessMetricsReport(
  db: D1Database,
  options?: { windowDays?: number; now?: Date; limit?: number },
): Promise<ResponsivenessMetricsReport> {
  const windowDays = options?.windowDays ?? RESPONSIVENESS_WINDOW_DAYS;
  const now = options?.now ?? new Date();
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 500);

  type JoinedRow = SummaryCacheRow & { company_name: string | null };

  let rows: JoinedRow[] = [];
  try {
    const { results } = await db
      .prepare(
        `SELECT s.company_slug, s.window_days, s.sample_size, s.responded_count,
                s.median_hours_to_response, s.response_rate, s.qualifies_for_public,
                s.public_label, s.public_rate_label, s.computed_at,
                c.name AS company_name
         FROM company_responsiveness_summary s
         LEFT JOIN companies c ON c.slug = s.company_slug
         WHERE s.sample_size > 0
         ORDER BY s.qualifies_for_public DESC,
                  s.response_rate DESC,
                  s.median_hours_to_response ASC,
                  s.company_slug ASC
         LIMIT ?`,
      )
      .bind(limit)
      .all<JoinedRow>();
    rows = results ?? [];
  } catch (err) {
    console.error("responsiveness admin report cache read failed", err);
    // Fall back: refresh a limited set then re-read.
    await refreshResponsivenessSummaries(db, {
      windowDays,
      now,
      limit,
    });
    try {
      const { results } = await db
        .prepare(
          `SELECT s.company_slug, s.window_days, s.sample_size, s.responded_count,
                  s.median_hours_to_response, s.response_rate, s.qualifies_for_public,
                  s.public_label, s.public_rate_label, s.computed_at,
                  c.name AS company_name
           FROM company_responsiveness_summary s
           LEFT JOIN companies c ON c.slug = s.company_slug
           WHERE s.sample_size > 0
           ORDER BY s.qualifies_for_public DESC,
                    s.response_rate DESC,
                    s.median_hours_to_response ASC,
                    s.company_slug ASC
           LIMIT ?`,
        )
        .bind(limit)
        .all<JoinedRow>();
      rows = results ?? [];
    } catch (err2) {
      console.error("responsiveness admin report retry failed", err2);
      rows = [];
    }
  }

  const companies = rows.map((row) => {
    const metrics = metricsFromCacheRow(row);
    return {
      companySlug: row.company_slug,
      companyName: (row.company_name ?? row.company_slug).trim(),
      sampleSize: metrics.sampleSize,
      respondedCount: metrics.respondedCount,
      medianHoursToAction: metrics.medianHoursToAction,
      responseRate: metrics.responseRate,
      qualifiesForPublic: metrics.qualifiesForPublic,
      publicLabel: row.public_label,
    };
  });

  const medians = companies
    .map((c) => c.medianHoursToAction)
    .filter((h): h is number => h !== null && Number.isFinite(h));
  const rates = companies.map((c) => c.responseRate);
  const overallResponseRate =
    rates.length > 0
      ? rates.reduce((a, b) => a + b, 0) / rates.length
      : null;

  return {
    windowDays,
    companiesWithSample: companies.length,
    companiesQualified: companies.filter((c) => c.qualifiesForPublic).length,
    overallMedianHours: median(medians),
    overallResponseRate,
    companies,
  };
}
