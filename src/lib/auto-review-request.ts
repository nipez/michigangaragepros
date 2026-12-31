/**
 * Automatic post-job review requests after a claimed pro marks a lead won.
 *
 * Schedule on status→won (~3 days delay). Hourly cron (shared with
 * unanswered-fallback / homeowner check-in) sends via Resend, linking to the
 * existing review flow with ?lead=&src=auto-review.
 *
 * Idempotent per lead_routings row. Skips when the company opted out, the
 * lead left won, the homeowner already got a review invite (manual PR 59 or
 * hired check-in/tracker PR 66), already reviewed, or opted out of homeowner
 * follow-ups (checkin_opt_out).
 */

import type { D1Database } from "@cloudflare/workers-types";
import { SITE_URL } from "@/data/site";
import {
  resolveCheckinSigningSecret,
  signCheckinToken,
} from "@/lib/homeowner-checkin-sign";
import {
  isValidHomeownerEmail,
  sendLeadReviewRequest,
} from "@/lib/lead-review-request";
import {
  requestFindEmailFooterHtml,
  requestFindEmailFooterText,
} from "@/lib/request-recover";
import { ensureReviewToken } from "@/lib/review-request";

function checkinUnsubUrl(token: string): string {
  return `${SITE_URL}/check-in/?t=${encodeURIComponent(token)}`;
}

/** Hours after won before the auto review-request email. ~3 days. */
export const AUTO_REVIEW_REQUEST_HOURS = 72;

/** Attribution query param on the review URL (and metrics). */
export const AUTO_REVIEW_REQUEST_SRC = "auto-review";

/**
 * Reuses the hourly cron expression already registered for unanswered
 * fallback — both jobs run on the same trigger in custom-worker.ts.
 */
export const AUTO_REVIEW_REQUEST_CRON = "0 * * * *";

/** Max due rows claimed per cron invocation. */
export const AUTO_REVIEW_REQUEST_BATCH_LIMIT = 40;

export const AUTO_REVIEW_STATUSES = [
  "scheduled",
  "sent",
  "skipped",
  "cancelled",
] as const;

export type AutoReviewStatus = (typeof AUTO_REVIEW_STATUSES)[number];

export type AutoReviewSkipReason =
  | "company-opt-out"
  | "not-won"
  | "already-requested"
  | "already-reviewed"
  | "homeowner-hired-invite"
  | "checkin-opt-out"
  | "no-email"
  | "no-resend"
  | "no-review-token"
  | "send-failed";

export type AutoReviewRequestRow = {
  id: number;
  lead_routing_id: number;
  lead_id: number;
  company_slug: string;
  status: string;
  skip_reason: string | null;
  scheduled_for: string;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AutoReviewRequestView = {
  status: AutoReviewStatus;
  scheduledFor: string | null;
  sentAt: string | null;
  skipReason: string | null;
};

export type AutoReviewSendOutcome =
  | "sent"
  | "skipped-company-opt-out"
  | "skipped-not-won"
  | "skipped-already-requested"
  | "skipped-already-reviewed"
  | "skipped-homeowner-hired-invite"
  | "skipped-checkin-opt-out"
  | "skipped-no-email"
  | "skipped-no-resend"
  | "skipped-no-review-token"
  | "skipped-send-failed"
  | "skipped-cancelled"
  | "skipped-already-sent"
  | "dry-run-would-send"
  | "error";

export type AutoReviewSendResult = {
  routingId: number;
  companySlug: string;
  outcome: AutoReviewSendOutcome;
};

export type AutoReviewRunSummary = {
  scanned: number;
  sent: number;
  skipped: number;
  errors: number;
  results: AutoReviewSendResult[];
};

export type AutoReviewRunOptions = {
  dryRun?: boolean;
  nowIso?: string;
  limit?: number;
  /** Process one company only (admin / tests). */
  companySlug?: string;
};

export type AutoReviewMetrics = {
  scheduled: number;
  sent: number;
  skipped: number;
  cancelled: number;
  /** Reviews attributed to a sent auto request (lead_routing_id join). */
  reviewsResulting: number;
};

type AutoReviewEnv = {
  DB: D1Database;
  RESEND_API_KEY?: string;
  NOTIFY_FROM_EMAIL?: string;
  CHECKIN_SIGNING_SECRET?: string;
  ADMIN_TOKEN?: string;
};

type DueCandidate = {
  id: number;
  lead_routing_id: number;
  lead_id: number;
  company_slug: string;
  status: string;
  scheduled_for: string;
  company_name: string;
  company_opt_out: number;
  company_status: string | null;
  review_requested_at: string | null;
  review_token: string | null;
  homeowner_name: string;
  homeowner_email: string | null;
  checkin_opt_out: number;
  checkin_response: string | null;
  checkin_helped_company_slug: string | null;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function parseNow(nowIso?: string): Date {
  if (!nowIso?.trim()) return new Date();
  const d = new Date(nowIso);
  return Number.isFinite(d.getTime()) ? d : new Date();
}

function toSqliteUtc(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z").replace("T", " ").replace("Z", "");
}

function addHoursIso(from: Date, hours: number): string {
  return toSqliteUtc(new Date(from.getTime() + hours * 60 * 60 * 1000));
}

export function isAutoReviewStatus(value: string): value is AutoReviewStatus {
  return (AUTO_REVIEW_STATUSES as readonly string[]).includes(value);
}

export function mapAutoReviewRow(
  row: Pick<
    AutoReviewRequestRow,
    "status" | "scheduled_for" | "sent_at" | "skip_reason"
  > | null | undefined,
): AutoReviewRequestView | null {
  if (!row) return null;
  const status = (row.status ?? "").trim().toLowerCase();
  if (!isAutoReviewStatus(status)) return null;
  return {
    status,
    scheduledFor: row.scheduled_for ?? null,
    sentAt: row.sent_at ?? null,
    skipReason: row.skip_reason ?? null,
  };
}

export function formatAutoReviewStatusLabel(
  view: AutoReviewRequestView | null | undefined,
): string {
  if (!view) return "";
  switch (view.status) {
    case "scheduled": {
      const raw = view.scheduledFor?.trim() ?? "";
      if (!raw) return "Automatic review request scheduled";
      const d = new Date(raw.includes("T") ? raw : `${raw}Z`);
      if (Number.isNaN(d.getTime())) {
        return `Automatic review request scheduled for ${raw}`;
      }
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
      return `Automatic review request scheduled for ${label}`;
    }
    case "sent":
      return "Automatic review request sent";
    case "skipped":
      return "Automatic review request skipped";
    case "cancelled":
      return "Automatic review request cancelled";
    default:
      return "";
  }
}

/**
 * Pure decision helper for tests — what should happen at send time?
 */
export function decideAutoReviewSend(input: {
  status: string;
  companyOptOut: boolean;
  companyStatus: string | null | undefined;
  reviewRequestedAt: string | null | undefined;
  alreadyReviewed: boolean;
  homeownerHiredInvite: boolean;
  checkinOptOut: boolean;
  email: string | null | undefined;
  resendConfigured: boolean;
}):
  | { action: "send" }
  | { action: "skip"; reason: AutoReviewSkipReason; outcome: AutoReviewSendOutcome }
  | { action: "noop"; outcome: AutoReviewSendOutcome } {
  const status = (input.status ?? "").trim().toLowerCase();
  if (status === "sent") {
    return { action: "noop", outcome: "skipped-already-sent" };
  }
  if (status === "cancelled") {
    return { action: "noop", outcome: "skipped-cancelled" };
  }
  if (status === "skipped") {
    return { action: "noop", outcome: "skipped-already-sent" };
  }
  if (input.companyOptOut) {
    return {
      action: "skip",
      reason: "company-opt-out",
      outcome: "skipped-company-opt-out",
    };
  }
  if (input.checkinOptOut) {
    return {
      action: "skip",
      reason: "checkin-opt-out",
      outcome: "skipped-checkin-opt-out",
    };
  }
  const companyStatus = String(input.companyStatus ?? "")
    .trim()
    .toLowerCase();
  if (companyStatus !== "won") {
    return { action: "skip", reason: "not-won", outcome: "skipped-not-won" };
  }
  if (input.reviewRequestedAt?.trim()) {
    return {
      action: "skip",
      reason: "already-requested",
      outcome: "skipped-already-requested",
    };
  }
  if (input.alreadyReviewed) {
    return {
      action: "skip",
      reason: "already-reviewed",
      outcome: "skipped-already-reviewed",
    };
  }
  if (input.homeownerHiredInvite) {
    return {
      action: "skip",
      reason: "homeowner-hired-invite",
      outcome: "skipped-homeowner-hired-invite",
    };
  }
  if (!isValidHomeownerEmail(input.email)) {
    return { action: "skip", reason: "no-email", outcome: "skipped-no-email" };
  }
  if (!input.resendConfigured) {
    return {
      action: "skip",
      reason: "no-resend",
      outcome: "skipped-no-resend",
    };
  }
  return { action: "send" };
}

/** True when the homeowner already confirmed hire for this company (PR 66). */
export function homeownerAlreadyGotHiredReviewInvite(input: {
  checkinResponse?: string | null;
  helpedCompanySlug?: string | null;
  companySlug: string;
}): boolean {
  const response = (input.checkinResponse ?? "").trim().toLowerCase();
  if (response !== "yes") return false;
  const helped = (input.helpedCompanySlug ?? "").trim().toLowerCase();
  const slug = input.companySlug.trim().toLowerCase();
  if (!helped || !slug) return false;
  return helped === slug;
}

export async function getAutoReviewRequestOptOut(
  db: D1Database,
  slug: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT COALESCE(auto_review_request_opt_out, 0) AS auto_review_request_opt_out
       FROM companies WHERE slug = ? LIMIT 1`,
    )
    .bind(slug.trim())
    .first<{ auto_review_request_opt_out: number }>();
  return Boolean(row?.auto_review_request_opt_out);
}

export async function setAutoReviewRequestOptOut(
  db: D1Database,
  slug: string,
  optOut: boolean,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE companies SET auto_review_request_opt_out = ?
       WHERE slug = ? AND claimed = 1`,
    )
    .bind(optOut ? 1 : 0, slug.trim())
    .run();

  // When turning off, cancel anything still waiting so UI reflects it.
  if (optOut && (result.meta.changes ?? 0) > 0) {
    await db
      .prepare(
        `UPDATE auto_review_requests
         SET status = 'cancelled',
             skip_reason = 'company-opt-out',
             updated_at = datetime('now')
         WHERE company_slug = ?
           AND status = 'scheduled'`,
      )
      .bind(slug.trim())
      .run();
  }

  return (result.meta.changes ?? 0) > 0;
}

/**
 * Schedule (or re-schedule after cancel) an auto review request for a won routing.
 * Idempotent: never duplicates a sent/skipped row; re-arms cancelled only.
 */
export async function scheduleAutoReviewRequest(
  db: D1Database,
  input: {
    routingId: number;
    leadId: number;
    companySlug: string;
    nowIso?: string;
    delayHours?: number;
  },
): Promise<{ scheduled: boolean; scheduledFor: string | null }> {
  const routingId = Number(input.routingId);
  const leadId = Number(input.leadId);
  const slug = input.companySlug.trim();
  if (!slug || !Number.isInteger(routingId) || routingId <= 0) {
    return { scheduled: false, scheduledFor: null };
  }
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return { scheduled: false, scheduledFor: null };
  }

  // Company default is ON; if opted out, do not schedule.
  try {
    if (await getAutoReviewRequestOptOut(db, slug)) {
      return { scheduled: false, scheduledFor: null };
    }
  } catch {
    // Column may be missing until migration 0052 is applied.
    return { scheduled: false, scheduledFor: null };
  }

  const now = parseNow(input.nowIso);
  const delay = input.delayHours ?? AUTO_REVIEW_REQUEST_HOURS;
  const scheduledFor = addHoursIso(now, delay);

  try {
    const existing = await db
      .prepare(
        `SELECT id, status FROM auto_review_requests
         WHERE lead_routing_id = ? LIMIT 1`,
      )
      .bind(routingId)
      .first<{ id: number; status: string }>();

    if (existing) {
      const status = (existing.status ?? "").trim().toLowerCase();
      if (status === "sent" || status === "skipped" || status === "scheduled") {
        // Already handled or waiting — do not reset the clock on re-PATCH won.
        const row = await db
          .prepare(
            `SELECT scheduled_for FROM auto_review_requests WHERE id = ?`,
          )
          .bind(existing.id)
          .first<{ scheduled_for: string }>();
        return {
          scheduled: status === "scheduled",
          scheduledFor: row?.scheduled_for ?? null,
        };
      }
      // cancelled → re-arm
      await db
        .prepare(
          `UPDATE auto_review_requests
           SET status = 'scheduled',
               skip_reason = NULL,
               sent_at = NULL,
               scheduled_for = ?,
               updated_at = datetime('now')
           WHERE id = ? AND status = 'cancelled'`,
        )
        .bind(scheduledFor, existing.id)
        .run();
      return { scheduled: true, scheduledFor };
    }

    await db
      .prepare(
        `INSERT INTO auto_review_requests (
           lead_routing_id, lead_id, company_slug, status, scheduled_for
         ) VALUES (?, ?, ?, 'scheduled', ?)`,
      )
      .bind(routingId, leadId, slug, scheduledFor)
      .run();
    return { scheduled: true, scheduledFor };
  } catch (err) {
    console.error("scheduleAutoReviewRequest failed", err);
    return { scheduled: false, scheduledFor: null };
  }
}

/** Cancel a still-scheduled auto request (lead left won). */
export async function cancelScheduledAutoReviewRequest(
  db: D1Database,
  routingId: number,
): Promise<boolean> {
  const id = Number(routingId);
  if (!Number.isInteger(id) || id <= 0) return false;
  try {
    const result = await db
      .prepare(
        `UPDATE auto_review_requests
         SET status = 'cancelled',
             skip_reason = 'not-won',
             updated_at = datetime('now')
         WHERE lead_routing_id = ?
           AND status = 'scheduled'`,
      )
      .bind(id)
      .run();
    return (result.meta.changes ?? 0) > 0;
  } catch (err) {
    console.error("cancelScheduledAutoReviewRequest failed", err);
    return false;
  }
}

export async function getAutoReviewRequestForRouting(
  db: D1Database,
  routingId: number,
): Promise<AutoReviewRequestView | null> {
  const id = Number(routingId);
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    const row = await db
      .prepare(
        `SELECT status, scheduled_for, sent_at, skip_reason
         FROM auto_review_requests
         WHERE lead_routing_id = ?
         LIMIT 1`,
      )
      .bind(id)
      .first<Pick<
        AutoReviewRequestRow,
        "status" | "scheduled_for" | "sent_at" | "skip_reason"
      >>();
    return mapAutoReviewRow(row);
  } catch {
    return null;
  }
}

export async function listAutoReviewRequestsByRoutingIds(
  db: D1Database,
  routingIds: number[],
): Promise<Map<number, AutoReviewRequestView>> {
  const map = new Map<number, AutoReviewRequestView>();
  const ids = [
    ...new Set(
      routingIds.filter((id) => Number.isInteger(id) && id > 0),
    ),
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
        scheduled_for: string;
        sent_at: string | null;
        skip_reason: string | null;
      }>();
    for (const row of results ?? []) {
      const view = mapAutoReviewRow(row);
      if (view) map.set(row.lead_routing_id, view);
    }
  } catch (err) {
    console.error("listAutoReviewRequestsByRoutingIds failed", err);
  }
  return map;
}

async function companyHasReviewFromHomeowner(
  db: D1Database,
  companySlug: string,
  routingId: number,
  email: string | null | undefined,
): Promise<boolean> {
  const slug = companySlug.trim();
  if (!slug) return false;

  const byRouting = await db
    .prepare(
      `SELECT id FROM company_reviews
       WHERE company_slug = ?
         AND lead_routing_id = ?
       LIMIT 1`,
    )
    .bind(slug, routingId)
    .first<{ id: number }>();
  if (byRouting) return true;

  const normalized = (email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  const byContact = await db
    .prepare(
      `SELECT id FROM company_reviews
       WHERE company_slug = ?
         AND lower(trim(COALESCE(contact, ''))) = ?
       LIMIT 1`,
    )
    .bind(slug, normalized)
    .first<{ id: number }>();
  return Boolean(byContact);
}

async function markSkipped(
  db: D1Database,
  id: number,
  reason: AutoReviewSkipReason,
): Promise<void> {
  await db
    .prepare(
      `UPDATE auto_review_requests
       SET status = 'skipped',
           skip_reason = ?,
           updated_at = datetime('now')
       WHERE id = ?
         AND status = 'scheduled'`,
    )
    .bind(reason, id)
    .run();
}

async function markSent(db: D1Database, id: number, sentAt: string): Promise<void> {
  await db
    .prepare(
      `UPDATE auto_review_requests
       SET status = 'sent',
           sent_at = ?,
           skip_reason = NULL,
           updated_at = datetime('now')
       WHERE id = ?
         AND status = 'scheduled'`,
    )
    .bind(sentAt, id)
    .run();
}

export function formatAutoReviewRequestNotify(input: {
  homeownerName: string;
  companyName: string;
  reviewUrl: string;
  unsubUrl?: string | null;
}) {
  const firstName =
    input.homeownerName.trim().split(/\s+/)[0] || "there";
  const unsubUrl = input.unsubUrl?.trim() || "";

  const lines = [
    `Hi ${firstName},`,
    "",
    `${input.companyName} asked us to send you a quick review request.`,
    "You recently requested a garage door quote through Michigan Garage Pros,",
    "and they marked your job as complete.",
    "",
    "If you have a moment, share how it went — your feedback helps other",
    "Michigan homeowners choose a pro:",
    "",
    input.reviewUrl,
    "",
    "This link is only for reviewing this company. Your contact details are",
    "not shared with anyone else in this email.",
    "",
    requestFindEmailFooterText(),
    "",
    "— Michigan Garage Pros",
    SITE_URL,
    ...(unsubUrl
      ? ["", `Prefer not to get these follow-ups? ${unsubUrl}`]
      : []),
  ];

  const html = [
    `<p>Hi ${escapeHtml(firstName)},</p>`,
    `<p><strong>${escapeHtml(input.companyName)}</strong> asked us to send you a quick review request. You recently requested a garage door quote through Michigan Garage Pros, and they marked your job as complete.</p>`,
    `<p>If you have a moment, share how it went — your feedback helps other Michigan homeowners choose a pro:</p>`,
    `<p><a href="${escapeHtml(input.reviewUrl)}">${escapeHtml(input.reviewUrl)}</a></p>`,
    `<p>This link is only for reviewing this company. Your contact details are not shared with anyone else in this email.</p>`,
    requestFindEmailFooterHtml(),
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
    ...(unsubUrl
      ? [
          `<p style="color:#667085;font-size:13px">Prefer not to get these follow-ups? <a href="${escapeHtml(unsubUrl)}">Unsubscribe</a>.</p>`,
        ]
      : []),
  ].join("\n");

  return {
    kind: "lead-review-request" as const,
    subject: `${input.companyName} would appreciate a quick review`,
    text: lines.join("\n"),
    html,
  };
}

async function sendAutoReviewEmail(
  env: AutoReviewEnv,
  to: string,
  payload: { subject: string; text: string; html: string },
): Promise<boolean> {
  const from =
    env.NOTIFY_FROM_EMAIL?.trim() ||
    "Michigan Garage Pros <notifications@michigangaragepros.com>";
  if (!env.RESEND_API_KEY?.trim()) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to.trim()],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error("auto-review-request Resend failed", res.status, body);
      return false;
    }
    return true;
  } catch (err) {
    console.error("auto-review-request Resend error", err);
    return false;
  }
}

async function buildUnsubUrl(
  env: AutoReviewEnv,
  leadId: number,
): Promise<string | null> {
  const secret = resolveCheckinSigningSecret(env);
  if (!secret) return null;
  try {
    const token = await signCheckinToken(secret, {
      leadId,
      action: "unsub",
    });
    return checkinUnsubUrl(token);
  } catch {
    return null;
  }
}

async function listDueAutoReviewRequests(
  db: D1Database,
  options: { nowIso: string; limit: number; companySlug?: string },
): Promise<DueCandidate[]> {
  const slug = options.companySlug?.trim() ?? "";
  const sql = `SELECT arr.id AS id,
              arr.lead_routing_id AS lead_routing_id,
              arr.lead_id AS lead_id,
              arr.company_slug AS company_slug,
              arr.status AS status,
              arr.scheduled_for AS scheduled_for,
              COALESCE(c.name, arr.company_slug) AS company_name,
              COALESCE(c.auto_review_request_opt_out, 0) AS company_opt_out,
              COALESCE(lr.company_status, 'new') AS company_status,
              lr.review_requested_at AS review_requested_at,
              c.review_token AS review_token,
              l.name AS homeowner_name,
              l.email AS homeowner_email,
              COALESCE(l.checkin_opt_out, 0) AS checkin_opt_out,
              l.checkin_response AS checkin_response,
              l.checkin_helped_company_slug AS checkin_helped_company_slug
       FROM auto_review_requests arr
       INNER JOIN lead_routings lr ON lr.id = arr.lead_routing_id
       INNER JOIN leads l ON l.id = arr.lead_id
       LEFT JOIN companies c ON c.slug = arr.company_slug
       WHERE arr.status = 'scheduled'
         AND datetime(arr.scheduled_for) <= datetime(?)
         ${slug ? "AND arr.company_slug = ?" : ""}
       ORDER BY datetime(arr.scheduled_for) ASC
       LIMIT ?`;

  const binds = slug
    ? [options.nowIso, slug, options.limit]
    : [options.nowIso, options.limit];

  const { results } = await db.prepare(sql).bind(...binds).all<DueCandidate>();
  return results ?? [];
}

export async function processAutoReviewRequest(
  env: AutoReviewEnv,
  row: DueCandidate,
  options: AutoReviewRunOptions = {},
): Promise<AutoReviewSendResult> {
  const dryRun = Boolean(options.dryRun);
  const now = parseNow(options.nowIso);
  const nowIso = toSqliteUtc(now);
  const base = {
    routingId: row.lead_routing_id,
    companySlug: row.company_slug,
  };

  try {
    let alreadyReviewed = false;
    try {
      alreadyReviewed = await companyHasReviewFromHomeowner(
        env.DB,
        row.company_slug,
        row.lead_routing_id,
        row.homeowner_email,
      );
    } catch (err) {
      console.error("auto-review already-reviewed check failed", err);
    }

    const decision = decideAutoReviewSend({
      status: row.status,
      companyOptOut: Boolean(row.company_opt_out),
      companyStatus: row.company_status,
      reviewRequestedAt: row.review_requested_at,
      alreadyReviewed,
      homeownerHiredInvite: homeownerAlreadyGotHiredReviewInvite({
        checkinResponse: row.checkin_response,
        helpedCompanySlug: row.checkin_helped_company_slug,
        companySlug: row.company_slug,
      }),
      checkinOptOut: Boolean(row.checkin_opt_out),
      email: row.homeowner_email,
      resendConfigured: Boolean(env.RESEND_API_KEY?.trim()),
    });

    if (decision.action === "noop") {
      return { ...base, outcome: decision.outcome };
    }

    if (decision.action === "skip") {
      // no-resend: leave scheduled so a later run retries when configured.
      if (decision.reason === "no-resend") {
        return { ...base, outcome: decision.outcome };
      }
      if (!dryRun) {
        await markSkipped(env.DB, row.id, decision.reason);
      }
      return { ...base, outcome: decision.outcome };
    }

    if (dryRun) {
      return { ...base, outcome: "dry-run-would-send" };
    }

    const reviewToken =
      (await ensureReviewToken(env.DB, row.company_slug)) ||
      row.review_token;
    if (!reviewToken) {
      await markSkipped(env.DB, row.id, "no-review-token");
      return { ...base, outcome: "skipped-no-review-token" };
    }

    const unsubUrl = await buildUnsubUrl(env, row.lead_id);
    const result = await sendLeadReviewRequest({
      db: env.DB,
      companySlug: row.company_slug,
      routingId: row.lead_routing_id,
      reviewToken,
      reviewUrlSrc: AUTO_REVIEW_REQUEST_SRC,
      sendEmail: async (to, reviewUrl) => {
        const payload = formatAutoReviewRequestNotify({
          homeownerName: row.homeowner_name,
          companyName: row.company_name,
          reviewUrl,
          unsubUrl,
        });
        return sendAutoReviewEmail(env, to, payload);
      },
    });

    if (!result.ok) {
      if (result.status === 503) {
        // Keep scheduled for retry when Resend comes back.
        return { ...base, outcome: "skipped-no-resend" };
      }
      // Idempotent already-sent from sendLeadReviewRequest path shouldn't
      // happen after decide(), but treat as skip-already-requested.
      await markSkipped(env.DB, row.id, "send-failed");
      return { ...base, outcome: "skipped-send-failed" };
    }

    if (result.alreadySent) {
      await markSkipped(env.DB, row.id, "already-requested");
      return { ...base, outcome: "skipped-already-requested" };
    }

    if (!result.emailed) {
      await markSkipped(env.DB, row.id, "send-failed");
      return { ...base, outcome: "skipped-send-failed" };
    }

    await markSent(env.DB, row.id, nowIso);
    return { ...base, outcome: "sent" };
  } catch (err) {
    console.error(
      "auto-review-request process failed",
      row.lead_routing_id,
      err,
    );
    return { ...base, outcome: "error" };
  }
}

/**
 * Cron / admin entry: send due automatic review requests.
 * Never throws for missing Resend — leaves those rows scheduled.
 */
export async function runAutoReviewRequests(
  env: AutoReviewEnv,
  options: AutoReviewRunOptions = {},
): Promise<AutoReviewRunSummary> {
  if (!env.DB) {
    console.warn("auto-review-request: DB binding missing; skipping");
    return { scanned: 0, sent: 0, skipped: 0, errors: 0, results: [] };
  }

  const now = parseNow(options.nowIso);
  const nowIso = toSqliteUtc(now);
  const limit = Math.min(
    Math.max(options.limit ?? AUTO_REVIEW_REQUEST_BATCH_LIMIT, 1),
    100,
  );

  let due: DueCandidate[] = [];
  try {
    due = await listDueAutoReviewRequests(env.DB, {
      nowIso,
      limit,
      companySlug: options.companySlug,
    });
  } catch (err) {
    console.error("auto-review-request list due failed", err);
    return { scanned: 0, sent: 0, skipped: 0, errors: 1, results: [] };
  }

  const results: AutoReviewSendResult[] = [];
  for (const row of due) {
    results.push(await processAutoReviewRequest(env, row, options));
  }

  let sent = 0;
  let skipped = 0;
  let errors = 0;
  for (const r of results) {
    if (r.outcome === "sent" || r.outcome === "dry-run-would-send") sent += 1;
    else if (r.outcome === "error") errors += 1;
    else skipped += 1;
  }

  return {
    scanned: due.length,
    sent,
    skipped,
    errors,
    results,
  };
}

export async function loadAutoReviewMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<AutoReviewMetrics> {
  const counts = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'scheduled'
           AND date(created_at) >= date(?)
           AND date(created_at) <= date(?) THEN 1 ELSE 0 END) AS scheduled,
         SUM(CASE WHEN status = 'sent'
           AND date(COALESCE(sent_at, created_at)) >= date(?)
           AND date(COALESCE(sent_at, created_at)) <= date(?) THEN 1 ELSE 0 END) AS sent,
         SUM(CASE WHEN status = 'skipped'
           AND date(updated_at) >= date(?)
           AND date(updated_at) <= date(?) THEN 1 ELSE 0 END) AS skipped,
         SUM(CASE WHEN status = 'cancelled'
           AND date(updated_at) >= date(?)
           AND date(updated_at) <= date(?) THEN 1 ELSE 0 END) AS cancelled
       FROM auto_review_requests`,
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
      scheduled: number | null;
      sent: number | null;
      skipped: number | null;
      cancelled: number | null;
    }>();

  const reviews = await db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM company_reviews cr
       INNER JOIN auto_review_requests arr
         ON arr.lead_routing_id = cr.lead_routing_id
        AND arr.status = 'sent'
       WHERE date(cr.created_at) >= date(?)
         AND date(cr.created_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{ n: number }>();

  return {
    scheduled: Number(counts?.scheduled) || 0,
    sent: Number(counts?.sent) || 0,
    skipped: Number(counts?.skipped) || 0,
    cancelled: Number(counts?.cancelled) || 0,
    reviewsResulting: Number(reviews?.n) || 0,
  };
}
