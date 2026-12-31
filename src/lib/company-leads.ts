import type { D1Database } from "@cloudflare/workers-types";
import { getCityBySlug } from "@/data/cities";
import { citySlugForZip, normalizeZip } from "@/data/zipCodes";
import {
  listLeadPhotosByLeadIds,
  type LeadPhotoView,
} from "@/lib/lead-photos";
import {
  canCompanyMessageLead,
  listThreadsByRoutingIds,
  type LeadMessageThread,
} from "@/lib/lead-messages";
import {
  isLeadLockedForResponses,
  listResponsesByRoutingIds,
  type LeadQuoteResponse,
} from "@/lib/lead-quote-responses";

/**
 * Per-company pipeline status on a lead_routings row.
 * Distinct from leads.status (admin operator: new|contacted|closed).
 */
export const COMPANY_LEAD_STATUSES = [
  "new",
  "contacted",
  "quoted",
  "won",
  "lost",
] as const;

export type CompanyLeadStatus = (typeof COMPANY_LEAD_STATUSES)[number];

export const COMPANY_LEAD_STATUS_LABELS: Record<CompanyLeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
};

export type CompanyLead = {
  routingId: number;
  leadId: number;
  name: string;
  phone: string | null;
  email: string | null;
  zip: string;
  city: string | null;
  service: string;
  /** Homeowner's free-text issue / message. */
  issue: string;
  timing: string;
  reason: string;
  companyStatus: CompanyLeadStatus;
  statusUpdatedAt: string | null;
  /** First time this company opened the lead in the manage inbox. */
  firstViewedAt: string | null;
  /** First time this company left status "new" (contacted/quoted/won/lost). */
  firstActedAt: string | null;
  createdAt: string;
  emailed: boolean;
  /** When the owner emailed a review request for this routing; null if never. */
  reviewRequestedAt: string | null;
  /** Automatic post-won review request (migration 0052); null if none. */
  autoReviewRequest: {
    status: "scheduled" | "sent" | "skipped" | "cancelled";
    scheduledFor: string | null;
    sentAt: string | null;
    skipReason: string | null;
  } | null;
  /** Private lead photos (URLs use access_token; manage UI adds ?manage=). */
  photos: LeadPhotoView[];
  /** Structured quote/decline response, if any. */
  quoteResponse: LeadQuoteResponse | null;
  /** True when the homeowner already hired / still-needs-help / closed. */
  responseLocked: boolean;
  /** Message thread with the homeowner for this routing, if any. */
  messageThread: LeadMessageThread | null;
  /** Whether this company may post another message on this lead. */
  canMessage: boolean;
};

export type CompanyLeadTotals = {
  total: number;
  byStatus: Record<CompanyLeadStatus, number>;
};

type LeadRoutingRow = {
  routing_id: number;
  lead_id: number;
  reason: string;
  emailed: number;
  company_status: string | null;
  status_updated_at: string | null;
  first_viewed_at: string | null;
  first_acted_at: string | null;
  review_requested_at: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  zip: string;
  service: string;
  issue: string;
  timing: string;
  created_at: string;
  lead_status: string | null;
  checkin_response: string | null;
  checkin_opt_out: number | null;
  checkin_helped_company_slug: string | null;
};

export function isCompanyLeadStatus(value: string): value is CompanyLeadStatus {
  return (COMPANY_LEAD_STATUSES as readonly string[]).includes(value);
}

export function emptyCompanyLeadTotals(): CompanyLeadTotals {
  return {
    total: 0,
    byStatus: {
      new: 0,
      contacted: 0,
      quoted: 0,
      won: 0,
      lost: 0,
    },
  };
}

export function summarizeCompanyLeads(
  leads: Array<{ companyStatus: CompanyLeadStatus }>,
): CompanyLeadTotals {
  const totals = emptyCompanyLeadTotals();
  for (const lead of leads) {
    totals.total += 1;
    totals.byStatus[lead.companyStatus] += 1;
  }
  return totals;
}

/** Resolve a display city for a lead ZIP; null when unknown. */
export function cityLabelForZip(zip: string): string | null {
  const normalized = normalizeZip(zip) ?? zip.trim().replace(/\D/g, "").slice(0, 5);
  if (!normalized) return null;
  const slug = citySlugForZip(normalized);
  if (!slug) return null;
  return getCityBySlug(slug)?.name ?? null;
}

/**
 * Pure scoping helper for tests + defensive filtering.
 * Only rows whose companySlug matches the requester are kept.
 */
export function scopeRoutingsToCompany<T extends { companySlug: string }>(
  rows: T[],
  companySlug: string,
): T[] {
  const slug = companySlug.trim();
  if (!slug) return [];
  return rows.filter((row) => row.companySlug === slug);
}

/**
 * Whether a routing row may be updated by the company identified by companySlug.
 * Used by the manage API after looking up the row (or as a pure check in tests).
 */
export function routingBelongsToCompany(
  routing: { companySlug: string } | null | undefined,
  companySlug: string,
): boolean {
  if (!routing) return false;
  const slug = companySlug.trim();
  if (!slug) return false;
  return routing.companySlug === slug;
}

export function parseCompanyLeadStatusPatch(body: unknown):
  | { routingId: number; status: CompanyLeadStatus }
  | { error: string } {
  if (!body || typeof body !== "object") {
    return { error: "Invalid JSON" };
  }
  const raw = body as { routingId?: unknown; id?: unknown; status?: unknown };
  const routingId = Number(raw.routingId ?? raw.id);
  const status =
    typeof raw.status === "string" ? raw.status.trim().toLowerCase() : "";
  if (!Number.isInteger(routingId) || routingId <= 0) {
    return { error: "routingId is required" };
  }
  if (!isCompanyLeadStatus(status)) {
    return {
      error: `status must be one of: ${COMPANY_LEAD_STATUSES.join(", ")}`,
    };
  }
  return { routingId, status };
}

function normalizeStatus(raw: string | null | undefined): CompanyLeadStatus {
  const v = (raw ?? "new").trim().toLowerCase();
  return isCompanyLeadStatus(v) ? v : "new";
}

function mapAutoReview(
  row:
    | {
        status: string | null;
        scheduled_for: string | null;
        sent_at: string | null;
        skip_reason: string | null;
      }
    | null
    | undefined,
): CompanyLead["autoReviewRequest"] {
  if (!row?.status) return null;
  const status = row.status.trim().toLowerCase();
  if (
    status !== "scheduled" &&
    status !== "sent" &&
    status !== "skipped" &&
    status !== "cancelled"
  ) {
    return null;
  }
  return {
    status,
    scheduledFor: row.scheduled_for,
    sentAt: row.sent_at,
    skipReason: row.skip_reason,
  };
}

function mapRow(
  row: LeadRoutingRow,
  photos: LeadPhotoView[] = [],
  quoteResponse: LeadQuoteResponse | null = null,
  messageThread: LeadMessageThread | null = null,
  companySlug: string,
  autoReviewRequest: CompanyLead["autoReviewRequest"] = null,
): CompanyLead {
  const canMessage = canCompanyMessageLead({
    leadStatus: row.lead_status,
    checkinResponse: row.checkin_response,
    checkinOptOut: row.checkin_opt_out,
    helpedCompanySlug: row.checkin_helped_company_slug,
    companySlug,
  });
  return {
    routingId: row.routing_id,
    leadId: row.lead_id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    zip: row.zip,
    city: cityLabelForZip(row.zip),
    service: row.service,
    issue: row.issue,
    timing: row.timing,
    reason: row.reason,
    companyStatus: normalizeStatus(row.company_status),
    statusUpdatedAt: row.status_updated_at,
    firstViewedAt: row.first_viewed_at,
    firstActedAt: row.first_acted_at,
    createdAt: row.created_at,
    emailed: Boolean(row.emailed),
    reviewRequestedAt: row.review_requested_at,
    autoReviewRequest,
    photos,
    quoteResponse,
    responseLocked: isLeadLockedForResponses({
      status: row.lead_status,
      checkin_response: row.checkin_response,
      checkin_opt_out: row.checkin_opt_out,
    }),
    messageThread: messageThread
      ? { ...messageThread, canWrite: canMessage }
      : null,
    canMessage,
  };
}

async function loadAutoReviewByRoutingIds(
  db: D1Database,
  routingIds: number[],
): Promise<Map<number, CompanyLead["autoReviewRequest"]>> {
  const map = new Map<number, CompanyLead["autoReviewRequest"]>();
  const ids = [
    ...new Set(routingIds.filter((id) => Number.isInteger(id) && id > 0)),
  ];
  if (ids.length === 0) return map;
  try {
    const placeholders = ids.map(() => "?").join(",");
    const { results } = await db
      .prepare(
        `SELECT lead_routing_id, status, scheduled_for, sent_at, skip_reason
         FROM auto_review_requests
         WHERE lead_routing_id IN (${placeholders})`,
      )
      .bind(...ids)
      .all<{
        lead_routing_id: number;
        status: string;
        scheduled_for: string | null;
        sent_at: string | null;
        skip_reason: string | null;
      }>();
    for (const row of results ?? []) {
      map.set(row.lead_routing_id, mapAutoReview(row));
    }
  } catch (err) {
    // Migration 0052 may not be applied yet.
    console.error("loadAutoReviewByRoutingIds failed", err);
  }
  return map;
}

const LEAD_SELECT_SQL = `SELECT lr.id AS routing_id,
              lr.lead_id AS lead_id,
              lr.reason AS reason,
              lr.emailed AS emailed,
              COALESCE(lr.company_status, 'new') AS company_status,
              lr.status_updated_at AS status_updated_at,
              lr.first_viewed_at AS first_viewed_at,
              lr.first_acted_at AS first_acted_at,
              lr.review_requested_at AS review_requested_at,
              l.name AS name,
              l.phone AS phone,
              l.email AS email,
              l.zip AS zip,
              l.service AS service,
              l.issue AS issue,
              l.timing AS timing,
              l.created_at AS created_at,
              l.status AS lead_status,
              l.checkin_response AS checkin_response,
              COALESCE(l.checkin_opt_out, 0) AS checkin_opt_out,
              l.checkin_helped_company_slug AS checkin_helped_company_slug
       FROM lead_routings lr
       INNER JOIN leads l ON l.id = lr.lead_id`;

/**
 * Stamp first_viewed_at on unviewed routings for this company.
 * Idempotent: only fills NULL. Fail-open — never throws to callers.
 */
export async function markCompanyLeadsViewed(
  db: D1Database,
  companySlug: string,
): Promise<number> {
  const slug = companySlug.trim();
  if (!slug) return 0;
  try {
    const result = await db
      .prepare(
        `UPDATE lead_routings
         SET first_viewed_at = datetime('now')
         WHERE company_slug = ?
           AND first_viewed_at IS NULL`,
      )
      .bind(slug)
      .run();
    return Number(result.meta.changes ?? 0);
  } catch (err) {
    // Column may be missing until migration 0029 is applied.
    console.error("markCompanyLeadsViewed failed", err);
    return 0;
  }
}

/**
 * Leads actually routed to this company (lead_routings.company_slug).
 * Consent/routing already happened in lead-routing; we never invent rows.
 * When markViewed is true (manage inbox), stamps first_viewed_at once.
 */
export async function listCompanyLeads(
  db: D1Database,
  companySlug: string,
  options?: { limit?: number; markViewed?: boolean },
): Promise<CompanyLead[]> {
  const slug = companySlug.trim();
  if (!slug) return [];
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);

  if (options?.markViewed) {
    await markCompanyLeadsViewed(db, slug);
  }

  const { results } = await db
    .prepare(
      `${LEAD_SELECT_SQL}
       WHERE lr.company_slug = ?
       ORDER BY datetime(l.created_at) DESC
       LIMIT ?`,
    )
    .bind(slug, limit)
    .all<LeadRoutingRow>();

  const rows = results ?? [];
  let photosByLead = new Map<number, LeadPhotoView[]>();
  try {
    photosByLead = await listLeadPhotosByLeadIds(
      db,
      rows.map((r) => r.lead_id),
    );
  } catch (err) {
    // Migration 0040 may not be applied yet.
    console.error("listCompanyLeads photos failed", err);
  }

  let responsesByRouting = new Map<number, LeadQuoteResponse>();
  try {
    responsesByRouting = await listResponsesByRoutingIds(
      db,
      rows.map((r) => r.routing_id),
    );
  } catch (err) {
    // Migration 0041 may not be applied yet.
    console.error("listCompanyLeads quote responses failed", err);
  }

  let threadsByRouting = new Map<number, LeadMessageThread>();
  try {
    threadsByRouting = await listThreadsByRoutingIds(
      db,
      rows.map((r) => r.routing_id),
    );
  } catch (err) {
    // Migration 0042 may not be applied yet.
    console.error("listCompanyLeads message threads failed", err);
  }

  const autoReviewByRouting = await loadAutoReviewByRoutingIds(
    db,
    rows.map((r) => r.routing_id),
  );

  return rows.map((row) =>
    mapRow(
      row,
      photosByLead.get(row.lead_id) ?? [],
      responsesByRouting.get(row.routing_id) ?? null,
      threadsByRouting.get(row.routing_id) ?? null,
      slug,
      autoReviewByRouting.get(row.routing_id) ?? null,
    ),
  );
}

/**
 * Update company_status for a routing row owned by companySlug.
 * Returns null when the row is missing or belongs to another company.
 * Callers that mark won should schedule an auto review request
 * (see scheduleAutoReviewRequest) — kept out of this module to avoid
 * circular imports with lead-review-request.
 */
export async function updateCompanyLeadStatus(
  db: D1Database,
  companySlug: string,
  routingId: number,
  status: CompanyLeadStatus,
): Promise<CompanyLead | null> {
  const slug = companySlug.trim();
  if (!slug || !Number.isInteger(routingId) || routingId <= 0) return null;
  if (!isCompanyLeadStatus(status)) return null;

  // First action = leaving "new". Also fill first_viewed_at if still null
  // (acting without a prior list view still counts as having seen the lead).
  const setsFirstAction = status !== "new";
  const result = await db
    .prepare(
      setsFirstAction
        ? `UPDATE lead_routings
           SET company_status = ?,
               status_updated_at = datetime('now'),
               first_acted_at = COALESCE(first_acted_at, datetime('now')),
               first_viewed_at = COALESCE(first_viewed_at, datetime('now'))
           WHERE id = ? AND company_slug = ?`
        : `UPDATE lead_routings
           SET company_status = ?,
               status_updated_at = datetime('now')
           WHERE id = ? AND company_slug = ?`,
    )
    .bind(status, routingId, slug)
    .run();

  if (!result.meta.changes) return null;

  const row = await db
    .prepare(
      `${LEAD_SELECT_SQL}
       WHERE lr.id = ? AND lr.company_slug = ?
       LIMIT 1`,
    )
    .bind(routingId, slug)
    .first<LeadRoutingRow>();

  if (!row) return null;
  let photos: LeadPhotoView[] = [];
  try {
    const map = await listLeadPhotosByLeadIds(db, [row.lead_id]);
    photos = map.get(row.lead_id) ?? [];
  } catch {
    /* ignore */
  }
  let quoteResponse: LeadQuoteResponse | null = null;
  try {
    const responses = await listResponsesByRoutingIds(db, [routingId]);
    quoteResponse = responses.get(routingId) ?? null;
  } catch {
    /* ignore */
  }
  let messageThread: LeadMessageThread | null = null;
  try {
    const threads = await listThreadsByRoutingIds(db, [routingId]);
    messageThread = threads.get(routingId) ?? null;
  } catch {
    /* ignore */
  }
  const autoReviewByRouting = await loadAutoReviewByRoutingIds(db, [routingId]);
  return mapRow(
    row,
    photos,
    quoteResponse,
    messageThread,
    slug,
    autoReviewByRouting.get(routingId) ?? null,
  );
}
