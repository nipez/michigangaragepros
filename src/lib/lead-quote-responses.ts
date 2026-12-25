/**
 * Structured pro quote responses on homeowner leads.
 * Manage-token scoped writes; homeowner sees them on /request/<token>/.
 * One response per company per lead; editable until the homeowner acts.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { SITE_URL } from "@/data/site";
import {
  clientIpFromRequest,
  hashRecoverIp,
} from "@/lib/manage-recover";
import { median } from "@/lib/responsiveness";
import { isValidHomeownerEmail } from "@/lib/lead-review-request";
import { getCompanyNotifyEmail } from "@/lib/notify-email";
import type { NotifyPayload } from "@/lib/notify";
import {
  requestFindEmailFooterHtml,
  requestFindEmailFooterText,
} from "@/lib/request-recover";
import {
  triggerHomeownerFallbackReroute,
  type CheckinLeadRow,
} from "@/lib/homeowner-checkin";

/** Lazy import — keeps pure helpers testable without Cloudflare deps. */
async function notifyCompanySoft(
  to: string,
  payload: NotifyPayload,
): Promise<boolean> {
  const { notifyCompany } = await import("@/lib/notify");
  return notifyCompany(to, payload);
}

function trackerUrlForToken(token: string): string {
  return `${SITE_URL}/request/${token.trim()}/`;
}

export const MAX_RESPONSE_MESSAGE_LEN = 800;
export const MAX_ESTIMATE_AMOUNT = 1_000_000;

export const RATE_LIMIT_WINDOW_HOURS = 1;
export const RATE_LIMIT_PER_COMPANY = 30;
export const RATE_LIMIT_PER_IP = 60;

export const RESPONSE_KINDS = ["quote", "decline"] as const;
export type ResponseKind = (typeof RESPONSE_KINDS)[number];

export const ESTIMATE_KINDS = ["single", "range", "inspect"] as const;
export type EstimateKind = (typeof ESTIMATE_KINDS)[number];

export const AVAILABILITY_KINDS = ["today", "this_week", "date"] as const;
export type AvailabilityKind = (typeof AVAILABILITY_KINDS)[number];

export type QuoteResponseFields = {
  kind: ResponseKind;
  message: string;
  estimateKind: EstimateKind | null;
  estimateAmount: number | null;
  estimateLow: number | null;
  estimateHigh: number | null;
  availabilityKind: AvailabilityKind | null;
  availabilityDate: string | null;
};

export type LeadQuoteResponse = QuoteResponseFields & {
  id: number;
  leadId: number;
  routingId: number;
  companySlug: string;
  companyName: string | null;
  profilePath: string;
  createdAt: string;
  updatedAt: string;
  homeownerNotifiedAt: string | null;
  chosenAt: string | null;
  /** Hours from routing created_at → response created_at (when known). */
  responseHours: number | null;
};

export type LeadQuoteResponseMetrics = {
  /** Cap-counting routings created in window (direct/area/fallback). */
  routings: number;
  /** Distinct (lead, company) quote/decline responses in window. */
  responses: number;
  /** Quote responses only (excludes declines). */
  quotes: number;
  /** Declines in window. */
  declines: number;
  /** Responses where homeowner chose that company. */
  chosen: number;
  /** responses / routings; null when no routings. */
  responseRate: number | null;
  /** chosen / quotes; null when no quotes. */
  chooseRate: number | null;
  /** Median hours routing → first response; null when none. */
  medianHoursToResponse: number | null;
};

type ResponseRow = {
  id: number;
  lead_id: number;
  routing_id: number;
  company_slug: string;
  kind: string;
  message: string;
  estimate_kind: string | null;
  estimate_amount: number | null;
  estimate_low: number | null;
  estimate_high: number | null;
  availability_kind: string | null;
  availability_date: string | null;
  created_at: string;
  updated_at: string;
  homeowner_notified_at: string | null;
  chosen_at: string | null;
  company_name?: string | null;
  routed_at?: string | null;
};

type QuoteEnv = {
  DB: D1Database;
  RESEND_API_KEY?: string;
  NOTIFY_FROM_EMAIL?: string;
};

export function isResponseKind(value: string): value is ResponseKind {
  return (RESPONSE_KINDS as readonly string[]).includes(value);
}

export function isEstimateKind(value: string): value is EstimateKind {
  return (ESTIMATE_KINDS as readonly string[]).includes(value);
}

export function isAvailabilityKind(value: string): value is AvailabilityKind {
  return (AVAILABILITY_KINDS as readonly string[]).includes(value);
}

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function isValidAvailabilityDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parseMoney(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.trim().replace(/[$,\s]/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Pure: normalize + validate a pro response payload. */
export function parseQuoteResponseBody(
  body: unknown,
): QuoteResponseFields | { error: string } {
  if (!body || typeof body !== "object") {
    return { error: "Invalid JSON" };
  }
  const raw = body as Record<string, unknown>;
  const kindRaw =
    typeof raw.kind === "string" ? raw.kind.trim().toLowerCase() : "quote";
  if (!isResponseKind(kindRaw)) {
    return { error: "kind must be quote or decline" };
  }

  const message = collapseWhitespace(
    typeof raw.message === "string" ? raw.message : "",
  );
  if (message.length > MAX_RESPONSE_MESSAGE_LEN) {
    return {
      error: `Message must be ${MAX_RESPONSE_MESSAGE_LEN} characters or fewer`,
    };
  }

  if (kindRaw === "decline") {
    return {
      kind: "decline",
      message,
      estimateKind: null,
      estimateAmount: null,
      estimateLow: null,
      estimateHigh: null,
      availabilityKind: null,
      availabilityDate: null,
    };
  }

  if (!message) {
    return { error: "A short message is required" };
  }

  const estimateKindRaw =
    typeof raw.estimateKind === "string"
      ? raw.estimateKind.trim().toLowerCase()
      : typeof raw.estimate_kind === "string"
        ? raw.estimate_kind.trim().toLowerCase()
        : "";
  if (!isEstimateKind(estimateKindRaw)) {
    return {
      error: "estimateKind must be single, range, or inspect",
    };
  }

  let estimateAmount: number | null = null;
  let estimateLow: number | null = null;
  let estimateHigh: number | null = null;

  if (estimateKindRaw === "single") {
    estimateAmount = parseMoney(raw.estimateAmount ?? raw.estimate_amount);
    if (estimateAmount === null || estimateAmount < 0) {
      return { error: "estimateAmount must be a non-negative number" };
    }
    if (estimateAmount > MAX_ESTIMATE_AMOUNT) {
      return { error: "Estimate is too large" };
    }
  } else if (estimateKindRaw === "range") {
    estimateLow = parseMoney(raw.estimateLow ?? raw.estimate_low);
    estimateHigh = parseMoney(raw.estimateHigh ?? raw.estimate_high);
    if (
      estimateLow === null ||
      estimateHigh === null ||
      estimateLow < 0 ||
      estimateHigh < 0
    ) {
      return { error: "estimateLow and estimateHigh are required" };
    }
    if (estimateHigh < estimateLow) {
      return { error: "estimateHigh must be >= estimateLow" };
    }
    if (
      estimateLow > MAX_ESTIMATE_AMOUNT ||
      estimateHigh > MAX_ESTIMATE_AMOUNT
    ) {
      return { error: "Estimate is too large" };
    }
  }

  const availabilityRaw =
    typeof raw.availabilityKind === "string"
      ? raw.availabilityKind.trim().toLowerCase()
      : typeof raw.availability_kind === "string"
        ? raw.availability_kind.trim().toLowerCase()
        : "";
  let availabilityKind: AvailabilityKind | null = null;
  let availabilityDate: string | null = null;

  if (availabilityRaw) {
    if (!isAvailabilityKind(availabilityRaw)) {
      return {
        error: "availabilityKind must be today, this_week, or date",
      };
    }
    availabilityKind = availabilityRaw;
    if (availabilityKind === "date") {
      const dateRaw =
        typeof raw.availabilityDate === "string"
          ? raw.availabilityDate.trim().slice(0, 10)
          : typeof raw.availability_date === "string"
            ? raw.availability_date.trim().slice(0, 10)
            : "";
      if (!isValidAvailabilityDate(dateRaw)) {
        return { error: "availabilityDate must be YYYY-MM-DD" };
      }
      availabilityDate = dateRaw;
    }
  }

  return {
    kind: "quote",
    message,
    estimateKind: estimateKindRaw,
    estimateAmount,
    estimateLow,
    estimateHigh,
    availabilityKind,
    availabilityDate,
  };
}

export function formatEstimateLabel(fields: {
  estimateKind: EstimateKind | null;
  estimateAmount: number | null;
  estimateLow: number | null;
  estimateHigh: number | null;
}): string | null {
  if (!fields.estimateKind) return null;
  if (fields.estimateKind === "inspect") return "Need to see it first";
  if (fields.estimateKind === "single" && fields.estimateAmount != null) {
    return formatMoney(fields.estimateAmount);
  }
  if (
    fields.estimateKind === "range" &&
    fields.estimateLow != null &&
    fields.estimateHigh != null
  ) {
    return `${formatMoney(fields.estimateLow)} – ${formatMoney(fields.estimateHigh)}`;
  }
  return null;
}

export function formatAvailabilityLabel(fields: {
  availabilityKind: AvailabilityKind | null;
  availabilityDate: string | null;
}): string | null {
  if (!fields.availabilityKind) return null;
  if (fields.availabilityKind === "today") return "Today";
  if (fields.availabilityKind === "this_week") return "This week";
  if (fields.availabilityKind === "date" && fields.availabilityDate) {
    return fields.availabilityDate;
  }
  return null;
}

export function formatMoney(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `$${rounded.toLocaleString("en-US")}`;
  }
  return `$${rounded.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Pure: whether the homeowner has acted (locks further pro edits). */
export function isLeadLockedForResponses(lead: {
  status?: string | null;
  checkin_response?: string | null;
  checkin_opt_out?: number | boolean | null;
}): boolean {
  const status = (lead.status ?? "").trim().toLowerCase();
  if (status === "closed") return true;
  if (lead.checkin_opt_out === 1 || lead.checkin_opt_out === true) return true;
  const response = (lead.checkin_response ?? "").trim().toLowerCase();
  return response === "yes" || response === "not_yet";
}

function hoursBetween(from: string, to: string): number | null {
  const a = Date.parse(from.includes("T") ? from : `${from}Z`);
  const b = Date.parse(to.includes("T") ? to : `${to}Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return (b - a) / (1000 * 60 * 60);
}

function mapRow(row: ResponseRow): LeadQuoteResponse {
  const estimateKind =
    row.estimate_kind && isEstimateKind(row.estimate_kind)
      ? row.estimate_kind
      : null;
  const availabilityKind =
    row.availability_kind && isAvailabilityKind(row.availability_kind)
      ? row.availability_kind
      : null;
  const kind = isResponseKind(row.kind) ? row.kind : "quote";
  return {
    id: row.id,
    leadId: row.lead_id,
    routingId: row.routing_id,
    companySlug: row.company_slug,
    companyName: row.company_name?.trim() || null,
    profilePath: `/companies/${row.company_slug}/`,
    kind,
    message: row.message ?? "",
    estimateKind,
    estimateAmount: row.estimate_amount,
    estimateLow: row.estimate_low,
    estimateHigh: row.estimate_high,
    availabilityKind,
    availabilityDate: row.availability_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    homeownerNotifiedAt: row.homeowner_notified_at,
    chosenAt: row.chosen_at,
    responseHours:
      row.routed_at && row.created_at
        ? hoursBetween(row.routed_at, row.created_at)
        : null,
  };
}

const RESPONSE_SELECT = `SELECT r.id, r.lead_id, r.routing_id, r.company_slug, r.kind,
              r.message, r.estimate_kind, r.estimate_amount, r.estimate_low,
              r.estimate_high, r.availability_kind, r.availability_date,
              r.created_at, r.updated_at, r.homeowner_notified_at, r.chosen_at,
              c.name AS company_name,
              lr.created_at AS routed_at
       FROM lead_quote_responses r
       LEFT JOIN companies c ON c.slug = r.company_slug
       LEFT JOIN lead_routings lr ON lr.id = r.routing_id`;

export async function getResponseForRouting(
  db: D1Database,
  routingId: number,
): Promise<LeadQuoteResponse | null> {
  const row = await db
    .prepare(`${RESPONSE_SELECT} WHERE r.routing_id = ? LIMIT 1`)
    .bind(routingId)
    .first<ResponseRow>();
  return row ? mapRow(row) : null;
}

export async function getResponseForCompanyLead(
  db: D1Database,
  leadId: number,
  companySlug: string,
): Promise<LeadQuoteResponse | null> {
  const row = await db
    .prepare(
      `${RESPONSE_SELECT}
       WHERE r.lead_id = ? AND r.company_slug = ?
       LIMIT 1`,
    )
    .bind(leadId, companySlug.trim())
    .first<ResponseRow>();
  return row ? mapRow(row) : null;
}

export async function listResponsesForLead(
  db: D1Database,
  leadId: number,
): Promise<LeadQuoteResponse[]> {
  const { results } = await db
    .prepare(
      `${RESPONSE_SELECT}
       WHERE r.lead_id = ?
       ORDER BY datetime(r.created_at) ASC`,
    )
    .bind(leadId)
    .all<ResponseRow>();
  return (results ?? []).map(mapRow);
}

export async function listResponsesForLeads(
  db: D1Database,
  leadIds: number[],
): Promise<Map<number, LeadQuoteResponse[]>> {
  const map = new Map<number, LeadQuoteResponse[]>();
  if (leadIds.length === 0) return map;
  const { results } = await db
    .prepare(
      `${RESPONSE_SELECT}
       ORDER BY datetime(r.created_at) DESC
       LIMIT 800`,
    )
    .all<ResponseRow>();
  const idSet = new Set(leadIds);
  for (const row of results ?? []) {
    if (!idSet.has(row.lead_id)) continue;
    const list = map.get(row.lead_id) ?? [];
    list.push(mapRow(row));
    map.set(row.lead_id, list);
  }
  // Chronological within each lead
  for (const [id, list] of map) {
    map.set(
      id,
      [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    );
  }
  return map;
}

export async function listResponsesByRoutingIds(
  db: D1Database,
  routingIds: number[],
): Promise<Map<number, LeadQuoteResponse>> {
  const map = new Map<number, LeadQuoteResponse>();
  if (routingIds.length === 0) return map;
  const { results } = await db
    .prepare(
      `${RESPONSE_SELECT}
       ORDER BY datetime(r.created_at) DESC
       LIMIT 400`,
    )
    .all<ResponseRow>();
  const idSet = new Set(routingIds);
  for (const row of results ?? []) {
    if (!idSet.has(row.routing_id)) continue;
    if (!map.has(row.routing_id)) map.set(row.routing_id, mapRow(row));
  }
  return map;
}

async function stampRoutingActed(
  db: D1Database,
  routingId: number,
  companySlug: string,
  status: "quoted" | "lost",
): Promise<void> {
  await db
    .prepare(
      `UPDATE lead_routings
       SET company_status = CASE
             WHEN ? = 'lost' THEN 'lost'
             WHEN COALESCE(company_status, 'new') IN ('new', 'contacted') THEN 'quoted'
             ELSE company_status
           END,
           status_updated_at = datetime('now'),
           first_acted_at = COALESCE(first_acted_at, datetime('now')),
           first_viewed_at = COALESCE(first_viewed_at, datetime('now'))
       WHERE id = ? AND company_slug = ?`,
    )
    .bind(status, routingId, companySlug)
    .run();
}

export type UpsertQuoteResponseResult =
  | {
      ok: true;
      created: boolean;
      response: LeadQuoteResponse;
      reroutedSlug: string | null;
      flaggedAdmin: boolean;
    }
  | { ok: false; error: string; status?: number };

/**
 * Create or update the company's response for a routing they own.
 * Stamps first_acted_at / company_status. On decline with no remaining quotes,
 * best-effort triggers unanswered-style re-route.
 */
export async function upsertCompanyQuoteResponse(
  env: QuoteEnv,
  input: {
    companySlug: string;
    routingId: number;
    fields: QuoteResponseFields;
  },
): Promise<UpsertQuoteResponseResult> {
  const slug = input.companySlug.trim();
  const routingId = input.routingId;
  if (!slug || !Number.isInteger(routingId) || routingId <= 0) {
    return { ok: false, error: "Invalid routing", status: 400 };
  }

  const routing = await env.DB.prepare(
    `SELECT lr.id AS routing_id, lr.lead_id AS lead_id, lr.company_slug AS company_slug,
            l.status AS status, l.checkin_response AS checkin_response,
            COALESCE(l.checkin_opt_out, 0) AS checkin_opt_out
     FROM lead_routings lr
     INNER JOIN leads l ON l.id = lr.lead_id
     WHERE lr.id = ?
     LIMIT 1`,
  )
    .bind(routingId)
    .first<{
      routing_id: number;
      lead_id: number;
      company_slug: string;
      status: string;
      checkin_response: string | null;
      checkin_opt_out: number;
    }>();

  if (!routing || routing.company_slug !== slug) {
    return { ok: false, error: "Not found", status: 404 };
  }

  if (
    isLeadLockedForResponses({
      status: routing.status,
      checkin_response: routing.checkin_response,
      checkin_opt_out: routing.checkin_opt_out,
    })
  ) {
    return {
      ok: false,
      error: "This request is locked — the homeowner already acted",
      status: 409,
    };
  }

  const existing = await getResponseForCompanyLead(
    env.DB,
    routing.lead_id,
    slug,
  );

  const fields = input.fields;
  let responseId: number;

  if (existing) {
    await env.DB.prepare(
      `UPDATE lead_quote_responses
       SET kind = ?,
           message = ?,
           estimate_kind = ?,
           estimate_amount = ?,
           estimate_low = ?,
           estimate_high = ?,
           availability_kind = ?,
           availability_date = ?,
           updated_at = datetime('now')
       WHERE id = ? AND company_slug = ?`,
    )
      .bind(
        fields.kind,
        fields.message,
        fields.estimateKind,
        fields.estimateAmount,
        fields.estimateLow,
        fields.estimateHigh,
        fields.availabilityKind,
        fields.availabilityDate,
        existing.id,
        slug,
      )
      .run();
    responseId = existing.id;
  } else {
    const inserted = await env.DB.prepare(
      `INSERT INTO lead_quote_responses (
         lead_id, routing_id, company_slug, kind, message,
         estimate_kind, estimate_amount, estimate_low, estimate_high,
         availability_kind, availability_date
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        routing.lead_id,
        routingId,
        slug,
        fields.kind,
        fields.message,
        fields.estimateKind,
        fields.estimateAmount,
        fields.estimateLow,
        fields.estimateHigh,
        fields.availabilityKind,
        fields.availabilityDate,
      )
      .run();
    responseId = Number(inserted.meta.last_row_id);
  }

  await stampRoutingActed(
    env.DB,
    routingId,
    slug,
    fields.kind === "decline" ? "lost" : "quoted",
  );

  let reroutedSlug: string | null = null;
  let flaggedAdmin = false;

  if (fields.kind === "decline" && !existing) {
    // First-time decline with no other active quotes → try re-route.
    const others = await listResponsesForLead(env.DB, routing.lead_id);
    const hasOtherQuote = others.some(
      (r) => r.id !== responseId && r.kind === "quote",
    );
    if (!hasOtherQuote) {
      try {
        const lead = await env.DB.prepare(
          `SELECT id, service, issue, zip, name, phone, email, timing,
                  company_slug, source_page, status, created_at,
                  checkin_sent_at, checkin_response, checkin_responded_at,
                  checkin_helped_company_slug,
                  COALESCE(checkin_opt_out, 0) AS checkin_opt_out
           FROM leads WHERE id = ? LIMIT 1`,
        )
          .bind(routing.lead_id)
          .first<CheckinLeadRow>();
        if (lead && (lead.status ?? "").trim().toLowerCase() === "new") {
          const result = await triggerHomeownerFallbackReroute(env, lead);
          reroutedSlug = result.routedSlug;
          flaggedAdmin = result.flaggedAdmin;
        }
      } catch (err) {
        console.error("quote-response decline re-route failed", err);
      }
    }
  }

  const refreshed =
    (await getResponseForRouting(env.DB, routingId)) ??
    (await getResponseForCompanyLead(env.DB, routing.lead_id, slug));

  if (!refreshed) {
    return { ok: false, error: "Unable to save response", status: 500 };
  }

  // Notify homeowner on first quote (not decline, not edits). Soft-fail.
  if (!existing && fields.kind === "quote") {
    try {
      await notifyHomeownerOfQuoteResponse(env, {
        leadId: routing.lead_id,
        response: refreshed,
      });
    } catch (err) {
      console.error("quote-response homeowner notify failed", err);
    }
  }

  return {
    ok: true,
    created: !existing,
    response: refreshed,
    reroutedSlug,
    flaggedAdmin,
  };
}

export function formatHomeownerQuoteResponseNotify(input: {
  homeownerName: string;
  companyName: string;
  service: string;
  estimateLabel: string | null;
  availabilityLabel: string | null;
  messagePreview: string;
  trackUrl: string;
}) {
  const firstName =
    input.homeownerName.trim().split(/\s+/)[0] || "there";
  const preview =
    input.messagePreview.length > 160
      ? `${input.messagePreview.slice(0, 157)}…`
      : input.messagePreview;

  const detailLines = [
    input.estimateLabel ? `Estimate: ${input.estimateLabel}` : null,
    input.availabilityLabel
      ? `Earliest availability: ${input.availabilityLabel}`
      : null,
  ].filter(Boolean) as string[];

  const lines = [
    `Hi ${firstName},`,
    "",
    `${input.companyName} responded to your ${input.service} request:`,
    "",
    `"${preview}"`,
    "",
    ...detailLines,
    detailLines.length ? "" : null,
    `Compare responses and choose a pro here:`,
    input.trackUrl,
    "",
    requestFindEmailFooterText(),
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ].filter((line): line is string => line !== null);

  const html = [
    `<p>Hi ${escapeHtml(firstName)},</p>`,
    `<p><strong>${escapeHtml(input.companyName)}</strong> responded to your ${escapeHtml(input.service)} request:</p>`,
    `<blockquote style="margin:0;padding:12px 16px;border-left:3px solid #0B3D91;background:#F5F8FC">${escapeHtml(preview)}</blockquote>`,
    detailLines.length
      ? `<p>${detailLines.map((d) => escapeHtml(d)).join("<br/>")}</p>`
      : "",
    `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.trackUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">View responses</a></p>`,
    `<p style="color:#667085;font-size:13px">Or open this link: <a href="${escapeHtml(input.trackUrl)}">${escapeHtml(input.trackUrl)}</a></p>`,
    requestFindEmailFooterHtml(),
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    kind: "homeowner-quote-response" as const,
    subject: `${input.companyName} responded to your quote request`,
    text: lines.join("\n"),
    html,
  };
}

async function sendHomeownerEmail(
  env: QuoteEnv,
  to: string,
  payload: { kind: string; subject: string; text: string; html?: string },
): Promise<boolean> {
  const email = to.trim();
  if (!email || !isValidHomeownerEmail(email)) return false;
  const key = env.RESEND_API_KEY?.trim();
  if (!key) {
    console.warn(
      "quote-response: no RESEND_API_KEY — skipping homeowner email",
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
        "quote-response Resend failed",
        res.status,
        await res.text(),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error("quote-response Resend error", err);
    return false;
  }
}

export async function notifyHomeownerOfQuoteResponse(
  env: QuoteEnv,
  input: { leadId: number; response: LeadQuoteResponse },
): Promise<boolean> {
  const lead = await env.DB.prepare(
    `SELECT id, name, email, service, status, tracking_token,
            checkin_response, COALESCE(checkin_opt_out, 0) AS checkin_opt_out
     FROM leads WHERE id = ? LIMIT 1`,
  )
    .bind(input.leadId)
    .first<{
      id: number;
      name: string;
      email: string | null;
      service: string;
      status: string;
      tracking_token: string | null;
      checkin_response: string | null;
      checkin_opt_out: number;
    }>();

  if (!lead?.email?.trim() || !lead.tracking_token?.trim()) return false;
  if (
    isLeadLockedForResponses({
      status: lead.status,
      checkin_response: lead.checkin_response,
      checkin_opt_out: lead.checkin_opt_out,
    })
  ) {
    return false;
  }

  const companyName =
    input.response.companyName?.trim() || input.response.companySlug;
  const payload = formatHomeownerQuoteResponseNotify({
    homeownerName: lead.name,
    companyName,
    service: lead.service,
    estimateLabel: formatEstimateLabel(input.response),
    availabilityLabel: formatAvailabilityLabel(input.response),
    messagePreview: input.response.message,
    trackUrl: trackerUrlForToken(lead.tracking_token),
  });

  const emailed = await sendHomeownerEmail(env, lead.email, payload);
  if (emailed) {
    await env.DB.prepare(
      `UPDATE lead_quote_responses
       SET homeowner_notified_at = datetime('now')
       WHERE id = ? AND homeowner_notified_at IS NULL`,
    )
      .bind(input.response.id)
      .run();
  }
  return emailed;
}

export function formatChosenProNotify(input: {
  companyName: string;
  homeownerName: string;
  service: string;
  zip: string;
  manageUrl?: string | null;
}) {
  const lines = [
    `Hi ${input.companyName},`,
    "",
    `Good news — ${input.homeownerName} chose you for their ${input.service} request (ZIP ${input.zip}) on Michigan Garage Pros.`,
    "",
    "Reach out soon to confirm details and schedule the job.",
    input.manageUrl ? "" : null,
    input.manageUrl ? `Your manage page: ${input.manageUrl}` : null,
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ].filter((line): line is string => line !== null);

  const html = [
    `<p>Hi ${escapeHtml(input.companyName)},</p>`,
    `<p>Good news — <strong>${escapeHtml(input.homeownerName)}</strong> chose you for their ${escapeHtml(input.service)} request (ZIP ${escapeHtml(input.zip)}) on Michigan Garage Pros.</p>`,
    `<p>Reach out soon to confirm details and schedule the job.</p>`,
    input.manageUrl
      ? `<p><a href="${escapeHtml(input.manageUrl)}">Open your manage page</a></p>`
      : "",
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    kind: "pro-chosen" as const,
    subject: `${input.homeownerName} chose you for a garage door job`,
    text: lines.join("\n"),
    html,
  };
}

export function formatNotChosenProNotify(input: {
  companyName: string;
  service: string;
  zip: string;
}) {
  const lines = [
    `Hi ${input.companyName},`,
    "",
    `Just a quick update: the homeowner for the ${input.service} request near ZIP ${input.zip} went with another pro this time.`,
    "",
    "Thanks for responding — we appreciate you taking the time. More local requests will keep coming through your lead inbox.",
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ];

  const html = [
    `<p>Hi ${escapeHtml(input.companyName)},</p>`,
    `<p>Just a quick update: the homeowner for the ${escapeHtml(input.service)} request near ZIP ${escapeHtml(input.zip)} went with another pro this time.</p>`,
    `<p>Thanks for responding — we appreciate you taking the time. More local requests will keep coming through your lead inbox.</p>`,
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ].join("\n");

  return {
    kind: "pro-not-chosen" as const,
    subject: "Update on a recent quote request",
    text: lines.join("\n"),
    html,
  };
}

/**
 * After homeowner chooses a company: stamp chosen_at, mark won/lost,
 * email chosen + other quoting pros (soft-fail).
 */
export async function finalizeHomeownerChoice(
  env: QuoteEnv,
  input: {
    leadId: number;
    chosenCompanySlug: string;
    homeownerName: string;
    service: string;
    zip: string;
  },
): Promise<void> {
  const chosenSlug = input.chosenCompanySlug.trim();
  if (!chosenSlug) return;
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  await env.DB.prepare(
    `UPDATE lead_quote_responses
     SET chosen_at = COALESCE(chosen_at, ?)
     WHERE lead_id = ? AND company_slug = ?`,
  )
    .bind(now, input.leadId, chosenSlug)
    .run();

  await env.DB.prepare(
    `UPDATE lead_routings
     SET company_status = 'won',
         status_updated_at = datetime('now'),
         first_acted_at = COALESCE(first_acted_at, datetime('now')),
         first_viewed_at = COALESCE(first_viewed_at, datetime('now'))
     WHERE lead_id = ? AND company_slug = ?`,
  )
    .bind(input.leadId, chosenSlug)
    .run();

  // Other quoting companies → lost (best-effort).
  await env.DB.prepare(
    `UPDATE lead_routings
     SET company_status = CASE
           WHEN COALESCE(company_status, 'new') IN ('won') THEN company_status
           ELSE 'lost'
         END,
         status_updated_at = datetime('now')
     WHERE lead_id = ?
       AND company_slug != ?
       AND id IN (
         SELECT routing_id FROM lead_quote_responses
         WHERE lead_id = ? AND kind = 'quote'
       )`,
  )
    .bind(input.leadId, chosenSlug, input.leadId)
    .run();

  // Notify chosen company.
  try {
    const notifyEmail = await getCompanyNotifyEmail(env.DB, chosenSlug);
    const company = await env.DB.prepare(
      `SELECT name, manage_token FROM companies WHERE slug = ? LIMIT 1`,
    )
      .bind(chosenSlug)
      .first<{ name: string; manage_token: string | null }>();
    if (notifyEmail && company) {
      const manageUrl = company.manage_token
        ? `${SITE_URL}/manage/${company.manage_token}/`
        : null;
      const payload = formatChosenProNotify({
        companyName: company.name,
        homeownerName: input.homeownerName,
        service: input.service,
        zip: input.zip,
        manageUrl,
      });
      await notifyCompanySoft(notifyEmail, payload);
    }
  } catch (err) {
    console.error("chosen-pro notify failed", err);
  }

  // Polite note to other quoting pros.
  try {
    const responses = await listResponsesForLead(env.DB, input.leadId);
    for (const response of responses) {
      if (response.companySlug === chosenSlug) continue;
      if (response.kind !== "quote") continue;
      const email = await getCompanyNotifyEmail(env.DB, response.companySlug);
      if (!email) continue;
      const name =
        response.companyName?.trim() || response.companySlug;
      const payload = formatNotChosenProNotify({
        companyName: name,
        service: input.service,
        zip: input.zip,
      });
      await notifyCompanySoft(email, payload);
    }
  } catch (err) {
    console.error("not-chosen-pro notify failed", err);
  }
}

export async function loadLeadQuoteResponseMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<LeadQuoteResponseMetrics> {
  const empty: LeadQuoteResponseMetrics = {
    routings: 0,
    responses: 0,
    quotes: 0,
    declines: 0,
    chosen: 0,
    responseRate: null,
    chooseRate: null,
    medianHoursToResponse: null,
  };

  try {
    const routingRow = await db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM lead_routings
         WHERE COALESCE(reason, '') IN ('direct', 'area', 'fallback')
           AND date(created_at) >= date(?)
           AND date(created_at) <= date(?)`,
      )
      .bind(startDay, endDay)
      .first<{ n: number }>();

    const responseCounts = await db
      .prepare(
        `SELECT
           COUNT(*) AS responses,
           SUM(CASE WHEN kind = 'quote' THEN 1 ELSE 0 END) AS quotes,
           SUM(CASE WHEN kind = 'decline' THEN 1 ELSE 0 END) AS declines,
           SUM(CASE WHEN chosen_at IS NOT NULL THEN 1 ELSE 0 END) AS chosen
         FROM lead_quote_responses
         WHERE date(created_at) >= date(?)
           AND date(created_at) <= date(?)`,
      )
      .bind(startDay, endDay)
      .first<{
        responses: number | null;
        quotes: number | null;
        declines: number | null;
        chosen: number | null;
      }>();

    const { results: hourRows } = await db
      .prepare(
        `SELECT lr.created_at AS routed_at, r.created_at AS responded_at
         FROM lead_quote_responses r
         INNER JOIN lead_routings lr ON lr.id = r.routing_id
         WHERE date(r.created_at) >= date(?)
           AND date(r.created_at) <= date(?)`,
      )
      .bind(startDay, endDay)
      .all<{ routed_at: string; responded_at: string }>();

    const hours: number[] = [];
    for (const row of hourRows ?? []) {
      const h = hoursBetween(row.routed_at, row.responded_at);
      if (h != null) hours.push(h);
    }

    const routings = Number(routingRow?.n) || 0;
    const responses = Number(responseCounts?.responses) || 0;
    const quotes = Number(responseCounts?.quotes) || 0;
    const declines = Number(responseCounts?.declines) || 0;
    const chosen = Number(responseCounts?.chosen) || 0;

    return {
      routings,
      responses,
      quotes,
      declines,
      chosen,
      responseRate: routings > 0 ? responses / routings : null,
      chooseRate: quotes > 0 ? chosen / quotes : null,
      medianHoursToResponse: median(hours),
    };
  } catch (err) {
    console.error("loadLeadQuoteResponseMetrics failed", err);
    return empty;
  }
}

export async function hashQuoteResponseWriteIp(ip: string): Promise<string> {
  return hashRecoverIp(ip);
}

export async function isQuoteResponseWriteRateLimited(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<boolean> {
  const windowStart = `-${RATE_LIMIT_WINDOW_HOURS} hours`;
  const [companyCount, ipCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM lead_quote_response_write_attempts
         WHERE company_slug = ?
           AND datetime(created_at) >= datetime('now', ?)`,
      )
      .bind(companySlug, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM lead_quote_response_write_attempts
         WHERE ip_hash = ?
           AND datetime(created_at) >= datetime('now', ?)`,
      )
      .bind(ipHash, windowStart)
      .first<{ n: number }>(),
  ]);
  return (
    (Number(companyCount?.n) || 0) >= RATE_LIMIT_PER_COMPANY ||
    (Number(ipCount?.n) || 0) >= RATE_LIMIT_PER_IP
  );
}

export async function recordQuoteResponseWriteAttempt(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO lead_quote_response_write_attempts (company_slug, ip_hash)
       VALUES (?, ?)`,
    )
    .bind(companySlug, ipHash)
    .run();
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export { clientIpFromRequest };
