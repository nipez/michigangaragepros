/**
 * Homeowner request tracker — private tokenized status page for a quote lead.
 *
 * Actions reuse the homeowner check-in state machine (yes / not_yet / close)
 * rather than inventing a parallel status model.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { getCityBySlug } from "@/data/cities";
import { SITE_URL } from "@/data/site";
import { citySlugForZip, normalizeZip } from "@/data/zipCodes";
import {
  recordCheckinNotYet,
  recordCheckinYes,
  type CheckinLeadRow,
} from "@/lib/homeowner-checkin";
import { isValidHomeownerEmail } from "@/lib/lead-review-request";
import {
  listLeadPhotos,
  type LeadPhotoView,
} from "@/lib/lead-photos";
import {
  canHomeownerMessageCompany,
  listThreadsForLead,
} from "@/lib/lead-messages";
import {
  finalizeHomeownerChoice,
  formatAvailabilityLabel,
  formatEstimateLabel,
  listResponsesForLead,
  type LeadQuoteResponse,
} from "@/lib/lead-quote-responses";
import { generateManageToken } from "@/lib/listing-manage";
import {
  requestFindEmailFooterHtml,
  requestFindEmailFooterText,
} from "@/lib/request-recover";

export const REQUEST_TRACKER_TOKEN_BYTES = 32;
/** 64 hex chars — same format as manage / review tokens. */
export const REQUEST_TRACKER_TOKEN_RE = /^[a-f0-9]{64}$/i;

export const REQUEST_TRACKER_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const REQUEST_TRACKER_RATE_LIMIT_MAX = 12;

export type TrackerAction = "hired" | "still_need_help" | "close";

export type TrackerLeadRow = CheckinLeadRow & {
  tracking_token: string | null;
  tracker_last_viewed_at: string | null;
  needs_admin_attention: number;
  fallback_exhausted_at: string | null;
};

export type TrackerCompany = {
  companySlug: string;
  companyName: string;
  reason: string;
  profilePath: string;
  phone: string | null;
  phoneAlt: string | null;
  website: string | null;
  city: string | null;
  emailed: boolean;
  firstViewedAt: string | null;
  firstActedAt: string | null;
  routedAt: string;
  companyStatus: string;
};

export type TrackerTimelineEvent = {
  key: string;
  label: string;
  at: string;
  detail?: string | null;
};

export type TrackerCityLink = {
  slug: string;
  name: string;
  path: string;
};

export type TrackerQuoteResponse = {
  id: number;
  companySlug: string;
  companyName: string;
  profilePath: string;
  message: string;
  estimateLabel: string | null;
  availabilityLabel: string | null;
  respondedAt: string;
  responseHours: number | null;
  chosen: boolean;
};

export type TrackerMessageThread = {
  companySlug: string;
  companyName: string;
  profilePath: string;
  canWrite: boolean;
  messages: Array<{
    id: number;
    sender: "homeowner" | "company";
    body: string;
    createdAt: string;
  }>;
};

export type TrackerPageModel = {
  token: string;
  leadId: number;
  service: string;
  issue: string;
  zip: string;
  cityLabel: string | null;
  cityLink: TrackerCityLink | null;
  timing: string;
  submittedAt: string;
  status: string;
  closed: boolean;
  checkinResponse: string | null;
  helpedCompanySlug: string | null;
  companies: TrackerCompany[];
  /** Structured quote responses from pros (declines hidden from homeowner). */
  responses: TrackerQuoteResponse[];
  /** Message threads with engaged / quoting pros. */
  messageThreads: TrackerMessageThread[];
  timeline: TrackerTimelineEvent[];
  /** Homeowner-uploaded problem photos (gated by tracking token). */
  photos: LeadPhotoView[];
  actions: {
    canHire: boolean;
    canStillNeedHelp: boolean;
    canClose: boolean;
    canChoosePro: boolean;
  };
};

type TrackerEnv = {
  DB: D1Database;
  RESEND_API_KEY?: string;
  NOTIFY_FROM_EMAIL?: string;
};

const trackerActionHits = new Map<string, number[]>();

/** Test helper — clears the in-memory throttle window. */
export function resetRequestTrackerRateLimitForTests(): void {
  trackerActionHits.clear();
}

export function generateTrackingToken(): string {
  return generateManageToken();
}

export function isValidTrackingTokenFormat(token: string): boolean {
  return REQUEST_TRACKER_TOKEN_RE.test(token.trim());
}

export function requestTrackerUrl(token: string): string {
  return `${SITE_URL}/request/${token.trim()}/`;
}

export function requestTrackerPath(token: string): string {
  return `/request/${token.trim()}/`;
}

/**
 * Record a hit and return whether this key is over the sliding window.
 * Isolate-local — enough to blunt spam without a D1 migration.
 */
export function consumeRequestTrackerRateLimit(
  key: string,
  now = Date.now(),
  windowMs = REQUEST_TRACKER_RATE_LIMIT_WINDOW_MS,
  max = REQUEST_TRACKER_RATE_LIMIT_MAX,
): boolean {
  const k = key.trim() || "unknown";
  const prior = trackerActionHits.get(k) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    trackerActionHits.set(k, recent);
    return true;
  }
  recent.push(now);
  trackerActionHits.set(k, recent);
  if (trackerActionHits.size > 5_000) {
    for (const [mapKey, times] of trackerActionHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) trackerActionHits.delete(mapKey);
      else trackerActionHits.set(mapKey, keep);
    }
  }
  return false;
}

export function clientIpFromRequest(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export function cityLinkForZip(zip: string): TrackerCityLink | null {
  const normalized = normalizeZip(zip) ?? zip.trim().replace(/\D/g, "").slice(0, 5);
  if (!normalized) return null;
  const slug = citySlugForZip(normalized);
  if (!slug) return null;
  const city = getCityBySlug(slug);
  if (!city) return null;
  return {
    slug: city.slug,
    name: city.name,
    path: `/cities/${city.slug}/`,
  };
}

export async function loadLeadByTrackingToken(
  db: D1Database,
  token: string,
): Promise<TrackerLeadRow | null> {
  const trimmed = token.trim();
  if (!isValidTrackingTokenFormat(trimmed)) return null;
  return (
    (await db
      .prepare(
        `SELECT id, service, issue, zip, name, phone, email, timing,
                company_slug, source_page, status, created_at,
                checkin_sent_at, checkin_response, checkin_responded_at,
                checkin_helped_company_slug,
                COALESCE(checkin_opt_out, 0) AS checkin_opt_out,
                tracking_token, tracker_last_viewed_at,
                COALESCE(needs_admin_attention, 0) AS needs_admin_attention,
                fallback_exhausted_at
         FROM leads
         WHERE tracking_token = ?
         LIMIT 1`,
      )
      .bind(trimmed)
      .first<TrackerLeadRow>()) ?? null
  );
}

export async function touchTrackerViewed(
  db: D1Database,
  leadId: number,
  nowIso?: string,
): Promise<void> {
  const now =
    nowIso ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  await db
    .prepare(
      `UPDATE leads
       SET tracker_last_viewed_at = ?
       WHERE id = ?`,
    )
    .bind(now, leadId)
    .run();
}

export async function listTrackerCompanies(
  db: D1Database,
  leadId: number,
): Promise<TrackerCompany[]> {
  const { results } = await db
    .prepare(
      `SELECT lr.company_slug AS company_slug,
              COALESCE(c.name, lr.company_slug) AS company_name,
              lr.reason AS reason,
              lr.created_at AS routed_at,
              COALESCE(lr.emailed, 0) AS emailed,
              lr.first_viewed_at AS first_viewed_at,
              lr.first_acted_at AS first_acted_at,
              COALESCE(lr.company_status, 'new') AS company_status,
              c.phone AS phone,
              c.phone_alt AS phone_alt,
              c.website AS website,
              c.city AS city
       FROM lead_routings lr
       LEFT JOIN companies c ON c.slug = lr.company_slug
       WHERE lr.lead_id = ?
         AND COALESCE(lr.reason, '') IN ('direct', 'area', 'fallback', 'retained')
       ORDER BY datetime(lr.created_at) ASC`,
    )
    .bind(leadId)
    .all<{
      company_slug: string;
      company_name: string;
      reason: string;
      routed_at: string;
      emailed: number;
      first_viewed_at: string | null;
      first_acted_at: string | null;
      company_status: string;
      phone: string | null;
      phone_alt: string | null;
      website: string | null;
      city: string | null;
    }>();

  return (results ?? []).map((row) => ({
    companySlug: row.company_slug,
    companyName: row.company_name,
    reason: row.reason,
    profilePath: `/companies/${row.company_slug}/`,
    phone: row.phone?.trim() || null,
    phoneAlt: row.phone_alt?.trim() || null,
    website: row.website?.trim() || null,
    city: row.city?.trim() || null,
    emailed: Boolean(row.emailed),
    firstViewedAt: row.first_viewed_at,
    firstActedAt: row.first_acted_at,
    routedAt: row.routed_at,
    companyStatus: row.company_status,
  }));
}

/** Pure: build chronological status timeline for the tracker page. */
export function buildTrackerTimeline(input: {
  submittedAt: string;
  companies: TrackerCompany[];
  checkinResponse?: string | null;
  checkinRespondedAt?: string | null;
  helpedCompanySlug?: string | null;
  status?: string | null;
  needsAdminAttention?: number | boolean | null;
  fallbackExhaustedAt?: string | null;
}): TrackerTimelineEvent[] {
  const events: TrackerTimelineEvent[] = [
    {
      key: "received",
      label: "Request received",
      at: input.submittedAt,
      detail: "We saved your quote request.",
    },
  ];

  for (const company of input.companies) {
    const reasonLabel =
      company.reason === "fallback"
        ? "Re-routed to another local pro"
        : company.reason === "direct" || company.reason === "retained"
          ? "Sent to your requested pro"
          : "Matched with a local claimed pro";
    events.push({
      key: `routed:${company.companySlug}:${company.routedAt}`,
      label: reasonLabel,
      at: company.routedAt,
      detail: company.companyName,
    });
    if (company.firstViewedAt) {
      events.push({
        key: `viewed:${company.companySlug}:${company.firstViewedAt}`,
        label: "Pro viewed your request",
        at: company.firstViewedAt,
        detail: company.companyName,
      });
    }
    if (company.firstActedAt) {
      events.push({
        key: `acted:${company.companySlug}:${company.firstActedAt}`,
        label: "Pro updated your request",
        at: company.firstActedAt,
        detail: company.companyName,
      });
    }
  }

  const response = (input.checkinResponse ?? "").trim().toLowerCase();
  if (response === "yes" && input.checkinRespondedAt) {
    events.push({
      key: "hired",
      label: "You hired a pro",
      at: input.checkinRespondedAt,
      detail: input.helpedCompanySlug
        ? `Noted ${input.helpedCompanySlug}`
        : null,
    });
  } else if (response === "not_yet" && input.checkinRespondedAt) {
    events.push({
      key: "still_need_help",
      label: "You asked for more help",
      at: input.checkinRespondedAt,
      detail: "We tried the next local pro when possible.",
    });
  }

  if (
    (input.needsAdminAttention === 1 || input.needsAdminAttention === true) &&
    input.fallbackExhaustedAt
  ) {
    events.push({
      key: "admin",
      label: "Our team was flagged to help",
      at: input.fallbackExhaustedAt,
      detail: "No more claimed pros were available to auto-route.",
    });
  }

  if ((input.status ?? "").trim().toLowerCase() === "closed") {
    // Prefer responded_at when close reused check-in timing; else submitted.
    const closedAt = input.checkinRespondedAt || input.submittedAt;
    if (!events.some((e) => e.key === "hired" || e.key === "still_need_help")) {
      events.push({
        key: "closed",
        label: "Request closed",
        at: closedAt,
        detail: "Further routing and check-ins are stopped.",
      });
    } else if (response !== "yes" && response !== "not_yet") {
      events.push({
        key: "closed",
        label: "Request closed",
        at: closedAt,
        detail: "Further routing and check-ins are stopped.",
      });
    } else {
      // Closed after a check-in answer — still show a close marker with a
      // distinct timestamp when available (same day is fine).
      events.push({
        key: "closed",
        label: "Request closed",
        at: closedAt,
        detail: "Further routing and check-ins are stopped.",
      });
    }
  }

  return events.sort((a, b) => {
    const aMs = Date.parse(a.at.includes("T") ? a.at : `${a.at}Z`);
    const bMs = Date.parse(b.at.includes("T") ? b.at : `${b.at}Z`);
    if (!Number.isFinite(aMs) || !Number.isFinite(bMs)) {
      return a.at.localeCompare(b.at);
    }
    return aMs - bMs;
  });
}

/** Pure: which homeowner actions are still available. */
export function resolveTrackerActions(input: {
  status?: string | null;
  checkinResponse?: string | null;
  checkinOptOut?: number | boolean | null;
  helpedCompanySlug?: string | null;
  hasQuoteResponses?: boolean;
}): TrackerPageModel["actions"] {
  const status = (input.status ?? "").trim().toLowerCase();
  const closed = status === "closed";
  const response = (input.checkinResponse ?? "").trim().toLowerCase();
  const optedOut =
    input.checkinOptOut === 1 || input.checkinOptOut === true;
  const grandfathered = response === "skipped";
  const helped = Boolean((input.helpedCompanySlug ?? "").trim());
  const canHire =
    !closed &&
    !optedOut &&
    (response === "" ||
      grandfathered ||
      (response === "yes" && !helped));

  return {
    // Allow hire when unanswered, or yes-without-company (pick once).
    canHire,
    canStillNeedHelp:
      !closed &&
      !optedOut &&
      (response === "" || grandfathered),
    canClose: !closed,
    // Choose-this-pro mirrors hire gates when quote responses exist.
    canChoosePro: canHire && Boolean(input.hasQuoteResponses),
  };
}

export function mapTrackerQuoteResponses(
  rows: LeadQuoteResponse[],
): TrackerQuoteResponse[] {
  return rows
    .filter((r) => r.kind === "quote")
    .map((r) => ({
      id: r.id,
      companySlug: r.companySlug,
      companyName: r.companyName?.trim() || r.companySlug,
      profilePath: r.profilePath,
      message: r.message,
      estimateLabel: formatEstimateLabel(r),
      availabilityLabel: formatAvailabilityLabel(r),
      respondedAt: r.createdAt,
      responseHours: r.responseHours,
      chosen: Boolean(r.chosenAt),
    }));
}

export async function buildTrackerPageModel(
  db: D1Database,
  lead: TrackerLeadRow,
): Promise<TrackerPageModel> {
  const companies = await listTrackerCompanies(db, lead.id);
  const cityLink = cityLinkForZip(lead.zip);
  const response = (lead.checkin_response ?? "").trim().toLowerCase();
  const closed = (lead.status ?? "").trim().toLowerCase() === "closed";

  // Grandfathered "skipped" is not a homeowner answer — treat as unanswered
  // for action availability (already handled) and hide from timeline.
  const timelineResponse =
    response === "skipped" ? null : lead.checkin_response;

  let photos: LeadPhotoView[] = [];
  try {
    photos = await listLeadPhotos(db, lead.id);
  } catch (err) {
    console.error("tracker photos load failed", err);
  }

  let quoteResponses: TrackerQuoteResponse[] = [];
  let quoteRows: LeadQuoteResponse[] = [];
  try {
    quoteRows = await listResponsesForLead(db, lead.id);
    quoteResponses = mapTrackerQuoteResponses(quoteRows);
  } catch (err) {
    console.error("tracker quote responses load failed", err);
  }

  const quoteSlugSet = new Set(quoteRows.map((r) => r.companySlug));

  const actions = resolveTrackerActions({
    status: lead.status,
    checkinResponse: lead.checkin_response,
    checkinOptOut: lead.checkin_opt_out,
    helpedCompanySlug: lead.checkin_helped_company_slug,
    hasQuoteResponses: quoteResponses.length > 0,
  });

  let messageThreads: TrackerMessageThread[] = [];
  try {
    const companyBySlug = new Map(
      companies.map((c) => [c.companySlug, c] as const),
    );
    const threads = await listThreadsForLead(db, lead.id, {
      canWriteForSlug: (companySlug) => {
        const company = companyBySlug.get(companySlug);
        return canHomeownerMessageCompany({
          leadStatus: lead.status,
          checkinResponse: lead.checkin_response,
          checkinOptOut: lead.checkin_opt_out,
          helpedCompanySlug: lead.checkin_helped_company_slug,
          companySlug,
          firstActedAt: company?.firstActedAt ?? null,
          companyStatus: company?.companyStatus ?? null,
          hasQuoteResponse: quoteSlugSet.has(companySlug),
        });
      },
    });

    // Also surface empty compose targets for engaged / quoting pros
    // that don't have a thread yet.
    const threadSlugs = new Set(threads.map((t) => t.companySlug));
    const composeTargets: TrackerMessageThread[] = [];
    for (const company of companies) {
      if (threadSlugs.has(company.companySlug)) continue;
      const canWrite = canHomeownerMessageCompany({
        leadStatus: lead.status,
        checkinResponse: lead.checkin_response,
        checkinOptOut: lead.checkin_opt_out,
        helpedCompanySlug: lead.checkin_helped_company_slug,
        companySlug: company.companySlug,
        firstActedAt: company.firstActedAt,
        companyStatus: company.companyStatus,
        hasQuoteResponse: quoteSlugSet.has(company.companySlug),
      });
      if (!canWrite) continue;
      composeTargets.push({
        companySlug: company.companySlug,
        companyName: company.companyName,
        profilePath: company.profilePath,
        canWrite: true,
        messages: [],
      });
    }

    messageThreads = [
      ...threads.map((t) => ({
        companySlug: t.companySlug,
        companyName:
          t.companyName?.trim() ||
          companyBySlug.get(t.companySlug)?.companyName ||
          t.companySlug,
        profilePath: `/companies/${t.companySlug}/`,
        canWrite: t.canWrite,
        messages: t.messages.map((m) => ({
          id: m.id,
          sender: m.sender,
          body: m.body,
          createdAt: m.createdAt,
        })),
      })),
      ...composeTargets,
    ];
  } catch (err) {
    console.error("tracker message threads load failed", err);
  }

  const timeline = buildTrackerTimeline({
    submittedAt: lead.created_at,
    companies,
    checkinResponse: timelineResponse,
    checkinRespondedAt: lead.checkin_responded_at,
    helpedCompanySlug: lead.checkin_helped_company_slug,
    status: lead.status,
    needsAdminAttention: lead.needs_admin_attention,
    fallbackExhaustedAt: lead.fallback_exhausted_at,
  });

  // Append quote-response events into the timeline.
  for (const qr of quoteResponses) {
    timeline.push({
      key: `quoted:${qr.companySlug}:${qr.respondedAt}`,
      label: "Pro sent a quote response",
      at: qr.respondedAt,
      detail: qr.companyName,
    });
  }
  timeline.sort((a, b) => {
    const aMs = Date.parse(a.at.includes("T") ? a.at : `${a.at}Z`);
    const bMs = Date.parse(b.at.includes("T") ? b.at : `${b.at}Z`);
    if (!Number.isFinite(aMs) || !Number.isFinite(bMs)) {
      return a.at.localeCompare(b.at);
    }
    return aMs - bMs;
  });

  return {
    token: (lead.tracking_token ?? "").trim(),
    leadId: lead.id,
    service: lead.service,
    issue: lead.issue,
    zip: lead.zip,
    cityLabel: cityLink?.name ?? null,
    cityLink,
    timing: lead.timing,
    submittedAt: lead.created_at,
    status: lead.status,
    closed,
    checkinResponse: timelineResponse,
    helpedCompanySlug: lead.checkin_helped_company_slug,
    companies,
    responses: quoteResponses,
    messageThreads,
    timeline,
    photos,
    actions,
  };
}

export async function recordTrackerHired(
  db: D1Database,
  leadId: number,
  companySlug: string | null,
  env?: TrackerEnv,
): Promise<{
  ok: boolean;
  alreadyResponded: boolean;
  reviewUrl: string | null;
  companyName: string | null;
  error?: string;
}> {
  // Migration grandfather sentinel blocks check-in writes — clear so hire can claim.
  await db
    .prepare(
      `UPDATE leads
       SET checkin_response = NULL, checkin_responded_at = NULL
       WHERE id = ? AND checkin_response = 'skipped'`,
    )
    .bind(leadId)
    .run();
  const result = await recordCheckinYes(db, leadId, companySlug);

  // When a specific company was chosen, stamp quote-response chosen_at and
  // notify the chosen / other quoting pros (soft-fail).
  if (result.ok && companySlug?.trim() && env) {
    try {
      const lead = await db
        .prepare(
          `SELECT name, service, zip, checkin_helped_company_slug
           FROM leads WHERE id = ? LIMIT 1`,
        )
        .bind(leadId)
        .first<{
          name: string;
          service: string;
          zip: string;
          checkin_helped_company_slug: string | null;
        }>();
      const helped =
        lead?.checkin_helped_company_slug?.trim() || companySlug.trim();
      if (lead && helped) {
        await finalizeHomeownerChoice(
          {
            DB: db,
            RESEND_API_KEY: env.RESEND_API_KEY,
            NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
          },
          {
            leadId,
            chosenCompanySlug: helped,
            homeownerName: lead.name,
            service: lead.service,
            zip: lead.zip,
          },
        );
      }
    } catch (err) {
      console.error("tracker hired finalize choice failed", err);
    }
  }

  return result;
}

export async function recordTrackerStillNeedHelp(
  env: TrackerEnv,
  leadId: number,
): Promise<{
  ok: boolean;
  alreadyResponded: boolean;
  routedSlug: string | null;
  flaggedAdmin: boolean;
  error?: string;
}> {
  const lead = await env.DB.prepare(
    `SELECT id, status, checkin_response,
            COALESCE(checkin_opt_out, 0) AS checkin_opt_out
     FROM leads WHERE id = ? LIMIT 1`,
  )
    .bind(leadId)
    .first<{
      id: number;
      status: string;
      checkin_response: string | null;
      checkin_opt_out: number;
    }>();

  if (!lead) {
    return {
      ok: false,
      alreadyResponded: false,
      routedSlug: null,
      flaggedAdmin: false,
      error: "Lead not found",
    };
  }

  if ((lead.status ?? "").trim().toLowerCase() === "closed") {
    return {
      ok: false,
      alreadyResponded: true,
      routedSlug: null,
      flaggedAdmin: false,
      error: "This request is closed",
    };
  }

  const existing = (lead.checkin_response ?? "").trim().toLowerCase();
  // Idempotent: first "still need help" wins; do not re-fire fallback.
  if (existing === "not_yet") {
    return {
      ok: true,
      alreadyResponded: true,
      routedSlug: null,
      flaggedAdmin: false,
    };
  }
  if (existing === "yes") {
    return {
      ok: false,
      alreadyResponded: true,
      routedSlug: null,
      flaggedAdmin: false,
      error: "You already marked this request as hired",
    };
  }
  if (existing && existing !== "skipped") {
    return {
      ok: false,
      alreadyResponded: true,
      routedSlug: null,
      flaggedAdmin: false,
      error: "You already responded to this request",
    };
  }

  // Clear grandfather sentinel so recordCheckinNotYet can claim the response.
  if (existing === "skipped") {
    await env.DB.prepare(
      `UPDATE leads
       SET checkin_response = NULL, checkin_responded_at = NULL
       WHERE id = ? AND checkin_response = 'skipped'`,
    )
      .bind(leadId)
      .run();
  }

  return recordCheckinNotYet(env, leadId);
}

/**
 * Close the request: stop further routing + check-ins.
 * Sets status=closed and checkin_opt_out=1 (reuses existing gates).
 */
export async function recordTrackerClose(
  db: D1Database,
  leadId: number,
  nowIso?: string,
): Promise<{ ok: boolean; alreadyClosed: boolean; error?: string }> {
  const lead = await db
    .prepare(
      `SELECT id, status, COALESCE(checkin_opt_out, 0) AS checkin_opt_out
       FROM leads WHERE id = ? LIMIT 1`,
    )
    .bind(leadId)
    .first<{ id: number; status: string; checkin_opt_out: number }>();

  if (!lead) {
    return { ok: false, alreadyClosed: false, error: "Lead not found" };
  }

  const alreadyClosed =
    (lead.status ?? "").trim().toLowerCase() === "closed";
  if (alreadyClosed && lead.checkin_opt_out) {
    return { ok: true, alreadyClosed: true };
  }

  const now =
    nowIso ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  await db
    .prepare(
      `UPDATE leads
       SET status = 'closed',
           checkin_opt_out = 1,
           checkin_responded_at = COALESCE(checkin_responded_at, ?)
       WHERE id = ?`,
    )
    .bind(now, leadId)
    .run();

  return { ok: true, alreadyClosed };
}

export function formatHomeownerLeadConfirmation(input: {
  homeownerName: string;
  service: string;
  zip: string;
  trackUrl: string;
  routedCount: number;
}) {
  const firstName =
    input.homeownerName.trim().split(/\s+/)[0] || "there";
  const matchLine =
    input.routedCount > 0
      ? `We shared your request with ${input.routedCount} local claimed pro${input.routedCount === 1 ? "" : "s"}.`
      : "We're matching your request with garage-door professionals serving your area.";

  const lines = [
    `Hi ${firstName},`,
    "",
    `Thanks for requesting a quote for ${input.service} near ${input.zip}.`,
    matchLine,
    "",
    `Track your request any time: ${input.trackUrl}`,
    "",
    requestFindEmailFooterText(),
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ];

  const html = [
    `<p>Hi ${escapeHtml(firstName)},</p>`,
    `<p>Thanks for requesting a quote for <strong>${escapeHtml(input.service)}</strong> near <strong>${escapeHtml(input.zip)}</strong>.</p>`,
    `<p>${escapeHtml(matchLine)}</p>`,
    `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.trackUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Track your request</a></p>`,
    `<p style="color:#667085;font-size:13px">Or open this link: <a href="${escapeHtml(input.trackUrl)}">${escapeHtml(input.trackUrl)}</a></p>`,
    requestFindEmailFooterHtml(),
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ].join("\n");

  return {
    kind: "homeowner-lead-confirmation" as const,
    subject: "We received your garage door quote request",
    text: lines.join("\n"),
    html,
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Soft-fail homeowner confirmation email. Missing RESEND_API_KEY → false.
 * Never throws.
 */
export async function sendHomeownerLeadConfirmation(
  env: TrackerEnv,
  to: string,
  payload: {
    kind: string;
    subject: string;
    text: string;
    html?: string;
  },
): Promise<boolean> {
  const email = to.trim();
  if (!email || !isValidHomeownerEmail(email)) return false;

  const key = env.RESEND_API_KEY?.trim();
  if (!key) {
    console.warn(
      "request-tracker: no RESEND_API_KEY — skipping homeowner confirmation",
      payload.subject,
      email,
    );
    return false;
  }

  const from =
    env.NOTIFY_FROM_EMAIL?.trim() ||
    "Michigan Garage Pros <notifications@michigangaragepros.com>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: payload.subject,
        text: payload.text,
        html: payload.html ?? `<pre>${escapeHtml(payload.text)}</pre>`,
      }),
    });
    if (!res.ok) {
      console.error(
        "request-tracker Resend failed",
        res.status,
        await res.text(),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error("request-tracker Resend error", err);
    return false;
  }
}

/** Admin metrics: tracker views + homeowner actions over a day window. */
export async function loadRequestTrackerStats(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<{
  viewed: number;
  hired: number;
  stillNeedHelp: number;
  closed: number;
}> {
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN tracker_last_viewed_at IS NOT NULL
           AND date(tracker_last_viewed_at) >= date(?)
           AND date(tracker_last_viewed_at) <= date(?) THEN 1 ELSE 0 END) AS viewed,
         SUM(CASE WHEN checkin_response = 'yes'
           AND date(COALESCE(checkin_responded_at, created_at)) >= date(?)
           AND date(COALESCE(checkin_responded_at, created_at)) <= date(?) THEN 1 ELSE 0 END) AS hired,
         SUM(CASE WHEN checkin_response = 'not_yet'
           AND date(COALESCE(checkin_responded_at, created_at)) >= date(?)
           AND date(COALESCE(checkin_responded_at, created_at)) <= date(?) THEN 1 ELSE 0 END) AS still_need_help,
         SUM(CASE WHEN LOWER(TRIM(COALESCE(status, ''))) = 'closed'
           AND COALESCE(checkin_opt_out, 0) = 1
           AND date(COALESCE(checkin_responded_at, created_at)) >= date(?)
           AND date(COALESCE(checkin_responded_at, created_at)) <= date(?) THEN 1 ELSE 0 END) AS closed_count
       FROM leads`,
    )
    .bind(
      startDay,
      endDay,
      startDay,
      endDay,
      startDay,
      endDay,
      startDay,
      endDay,
    )
    .first<{
      viewed: number | null;
      hired: number | null;
      still_need_help: number | null;
      closed_count: number | null;
    }>();

  return {
    viewed: Number(row?.viewed) || 0,
    hired: Number(row?.hired) || 0,
    stillNeedHelp: Number(row?.still_need_help) || 0,
    closed: Number(row?.closed_count) || 0,
  };
}
