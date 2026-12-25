/**
 * Homeowner ↔ pro message threads on quote requests.
 * One thread per (lead_id, company_slug); token-gated writes.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { SITE_URL } from "@/data/site";
import {
  clientIpFromRequest,
  hashRecoverIp,
} from "@/lib/manage-recover";
import { isValidHomeownerEmail } from "@/lib/lead-review-request";
import { getCompanyNotifyEmail } from "@/lib/notify-email";
import { manageUrl } from "@/lib/listing-manage";
import {
  requestFindEmailFooterHtml,
  requestFindEmailFooterText,
} from "@/lib/request-recover";

export const MAX_MESSAGE_BODY_LEN = 1000;
export const MESSAGE_SENDERS = ["homeowner", "company"] as const;
export type MessageSender = (typeof MESSAGE_SENDERS)[number];

/** Sliding window for write rate limits. */
export const RATE_LIMIT_WINDOW_HOURS = 1;
export const RATE_LIMIT_PER_ACTOR = 40;
export const RATE_LIMIT_PER_IP = 80;

/** At most one email notification per side per thread in this window. */
export const NOTIFY_THROTTLE_MINUTES = 10;

export type LeadMessage = {
  id: number;
  threadId: number;
  leadId: number;
  companySlug: string;
  sender: MessageSender;
  body: string;
  createdAt: string;
};

export type LeadMessageThread = {
  id: number;
  leadId: number;
  routingId: number;
  companySlug: string;
  companyName: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessageAt: string | null;
  lastSender: MessageSender | null;
  messages: LeadMessage[];
  /** Whether the current viewer may post another message. */
  canWrite: boolean;
};

export type LeadMessageMetrics = {
  /** Messages created in window. */
  messages: number;
  /** Distinct threads with ≥1 message created in window (or updated). */
  threads: number;
  /** Distinct leads that had any message activity in window. */
  leadsWithMessages: number;
  /** Leads created in window (denominator for conversation rate). */
  leadsInWindow: number;
  /** leadsWithMessages / leadsInWindow; null when no leads. */
  conversationRate: number | null;
  /** Messages from homeowners. */
  homeownerMessages: number;
  /** Messages from companies. */
  companyMessages: number;
};

type ThreadRow = {
  id: number;
  lead_id: number;
  routing_id: number;
  company_slug: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_message_at: string | null;
  last_sender: string | null;
  last_homeowner_notified_at?: string | null;
  last_company_notified_at?: string | null;
  company_name?: string | null;
};

type MessageRow = {
  id: number;
  thread_id: number;
  lead_id: number;
  company_slug: string;
  sender: string;
  body: string;
  created_at: string;
};

type MessageEnv = {
  DB: D1Database;
  RESEND_API_KEY?: string;
  NOTIFY_FROM_EMAIL?: string;
};

export function isMessageSender(value: string): value is MessageSender {
  return (MESSAGE_SENDERS as readonly string[]).includes(value);
}

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Pure: normalize + validate a message body payload. */
export function parseMessageBody(
  body: unknown,
): { body: string } | { error: string } {
  if (!body || typeof body !== "object") {
    return { error: "Invalid JSON" };
  }
  const raw = body as Record<string, unknown>;
  const text = collapseWhitespace(
    typeof raw.body === "string"
      ? raw.body
      : typeof raw.message === "string"
        ? raw.message
        : "",
  );
  if (!text) {
    return { error: "Message is required" };
  }
  if (text.length > MAX_MESSAGE_BODY_LEN) {
    return {
      error: `Message must be ${MAX_MESSAGE_BODY_LEN} characters or fewer`,
    };
  }
  return { body: text };
}

/**
 * Pro has engaged when they've acted (status left new) or sent a quote/decline.
 * Viewing alone does not count.
 */
export function companyHasEngaged(input: {
  firstActedAt?: string | null;
  companyStatus?: string | null;
  hasQuoteResponse?: boolean;
}): boolean {
  if (input.hasQuoteResponse) return true;
  if (input.firstActedAt?.trim()) return true;
  const status = (input.companyStatus ?? "new").trim().toLowerCase();
  return status !== "new";
}

/**
 * Whether the homeowner may start/continue a thread with this company.
 * - Must be engaged (or have a quote response)
 * - If hired: only the chosen company
 * - If closed (opt-out/closed status) with no chosen company: read-only
 */
export function canHomeownerMessageCompany(input: {
  leadStatus?: string | null;
  checkinResponse?: string | null;
  checkinOptOut?: number | boolean | null;
  helpedCompanySlug?: string | null;
  companySlug: string;
  firstActedAt?: string | null;
  companyStatus?: string | null;
  hasQuoteResponse?: boolean;
}): boolean {
  const slug = input.companySlug.trim();
  if (!slug) return false;

  if (
    !companyHasEngaged({
      firstActedAt: input.firstActedAt,
      companyStatus: input.companyStatus,
      hasQuoteResponse: input.hasQuoteResponse,
    })
  ) {
    return false;
  }

  const status = (input.leadStatus ?? "").trim().toLowerCase();
  const response = (input.checkinResponse ?? "").trim().toLowerCase();
  const optedOut =
    input.checkinOptOut === 1 || input.checkinOptOut === true;
  const helped = (input.helpedCompanySlug ?? "").trim();

  if (response === "yes") {
    return Boolean(helped) && helped === slug;
  }

  // Closed / opted-out without a hire → read-only.
  if (status === "closed" || optedOut) {
    return Boolean(helped) && helped === slug;
  }

  return true;
}

/**
 * Whether the company may post on this lead.
 * Hired-elsewhere / closed: read-only for non-chosen pros.
 * still_need_help stays writable so clarifying questions can continue.
 */
export function canCompanyMessageLead(input: {
  leadStatus?: string | null;
  checkinResponse?: string | null;
  checkinOptOut?: number | boolean | null;
  helpedCompanySlug?: string | null;
  companySlug: string;
}): boolean {
  const slug = input.companySlug.trim();
  if (!slug) return false;

  const helped = (input.helpedCompanySlug ?? "").trim();
  const response = (input.checkinResponse ?? "").trim().toLowerCase();
  const status = (input.leadStatus ?? "").trim().toLowerCase();
  const optedOut =
    input.checkinOptOut === 1 || input.checkinOptOut === true;

  if (response === "yes") {
    return Boolean(helped) && helped === slug;
  }
  if (status === "closed" || optedOut) {
    return Boolean(helped) && helped === slug;
  }
  return true;
}

function mapMessage(row: MessageRow): LeadMessage {
  return {
    id: row.id,
    threadId: row.thread_id,
    leadId: row.lead_id,
    companySlug: row.company_slug,
    sender: isMessageSender(row.sender) ? row.sender : "homeowner",
    body: row.body ?? "",
    createdAt: row.created_at,
  };
}

function mapThread(
  row: ThreadRow,
  messages: LeadMessage[],
  canWrite: boolean,
): LeadMessageThread {
  return {
    id: row.id,
    leadId: row.lead_id,
    routingId: row.routing_id,
    companySlug: row.company_slug,
    companyName: row.company_name?.trim() || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: Number(row.message_count) || messages.length,
    lastMessageAt: row.last_message_at,
    lastSender:
      row.last_sender && isMessageSender(row.last_sender)
        ? row.last_sender
        : null,
    messages,
    canWrite,
  };
}

const THREAD_SELECT = `SELECT t.id, t.lead_id, t.routing_id, t.company_slug,
              t.created_at, t.updated_at, t.message_count, t.last_message_at,
              t.last_sender, t.last_homeowner_notified_at,
              t.last_company_notified_at,
              c.name AS company_name
       FROM lead_message_threads t
       LEFT JOIN companies c ON c.slug = t.company_slug`;

async function listMessagesForThreadIds(
  db: D1Database,
  threadIds: number[],
): Promise<Map<number, LeadMessage[]>> {
  const map = new Map<number, LeadMessage[]>();
  if (threadIds.length === 0) return map;
  const { results } = await db
    .prepare(
      `SELECT id, thread_id, lead_id, company_slug, sender, body, created_at
       FROM lead_messages
       ORDER BY datetime(created_at) ASC
       LIMIT 2000`,
    )
    .all<MessageRow>();
  const idSet = new Set(threadIds);
  for (const row of results ?? []) {
    if (!idSet.has(row.thread_id)) continue;
    const list = map.get(row.thread_id) ?? [];
    list.push(mapMessage(row));
    map.set(row.thread_id, list);
  }
  return map;
}

export async function listThreadsForLead(
  db: D1Database,
  leadId: number,
  options?: {
    canWriteForSlug?: (companySlug: string) => boolean;
  },
): Promise<LeadMessageThread[]> {
  if (!Number.isInteger(leadId) || leadId <= 0) return [];
  const { results } = await db
    .prepare(
      `${THREAD_SELECT}
       WHERE t.lead_id = ?
       ORDER BY datetime(COALESCE(t.last_message_at, t.created_at)) ASC`,
    )
    .bind(leadId)
    .all<ThreadRow>();
  const rows = results ?? [];
  const messagesByThread = await listMessagesForThreadIds(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((row) =>
    mapThread(
      row,
      messagesByThread.get(row.id) ?? [],
      options?.canWriteForSlug?.(row.company_slug) ?? false,
    ),
  );
}

export async function listThreadsForLeads(
  db: D1Database,
  leadIds: number[],
): Promise<Map<number, LeadMessageThread[]>> {
  const map = new Map<number, LeadMessageThread[]>();
  if (leadIds.length === 0) return map;
  const { results } = await db
    .prepare(
      `${THREAD_SELECT}
       ORDER BY datetime(COALESCE(t.last_message_at, t.created_at)) DESC
       LIMIT 800`,
    )
    .all<ThreadRow>();
  const idSet = new Set(leadIds);
  const rows = (results ?? []).filter((r) => idSet.has(r.lead_id));
  const messagesByThread = await listMessagesForThreadIds(
    db,
    rows.map((r) => r.id),
  );
  for (const row of rows) {
    const list = map.get(row.lead_id) ?? [];
    list.push(
      mapThread(row, messagesByThread.get(row.id) ?? [], false),
    );
    map.set(row.lead_id, list);
  }
  for (const [id, list] of map) {
    map.set(
      id,
      [...list].sort((a, b) =>
        (a.lastMessageAt ?? a.createdAt).localeCompare(
          b.lastMessageAt ?? b.createdAt,
        ),
      ),
    );
  }
  return map;
}

export async function getThreadForCompanyLead(
  db: D1Database,
  leadId: number,
  companySlug: string,
  options?: { canWrite?: boolean },
): Promise<LeadMessageThread | null> {
  const slug = companySlug.trim();
  if (!slug || !Number.isInteger(leadId) || leadId <= 0) return null;
  const row = await db
    .prepare(
      `${THREAD_SELECT}
       WHERE t.lead_id = ? AND t.company_slug = ?
       LIMIT 1`,
    )
    .bind(leadId, slug)
    .first<ThreadRow>();
  if (!row) return null;
  const messagesByThread = await listMessagesForThreadIds(db, [row.id]);
  return mapThread(
    row,
    messagesByThread.get(row.id) ?? [],
    options?.canWrite ?? false,
  );
}

export async function listThreadsByRoutingIds(
  db: D1Database,
  routingIds: number[],
  options?: { canWriteByRoutingId?: (routingId: number) => boolean },
): Promise<Map<number, LeadMessageThread>> {
  const map = new Map<number, LeadMessageThread>();
  if (routingIds.length === 0) return map;
  const { results } = await db
    .prepare(
      `${THREAD_SELECT}
       ORDER BY datetime(COALESCE(t.last_message_at, t.created_at)) DESC
       LIMIT 400`,
    )
    .all<ThreadRow>();
  const idSet = new Set(routingIds);
  const rows = (results ?? []).filter((r) => idSet.has(r.routing_id));
  const messagesByThread = await listMessagesForThreadIds(
    db,
    rows.map((r) => r.id),
  );
  for (const row of rows) {
    if (map.has(row.routing_id)) continue;
    map.set(
      row.routing_id,
      mapThread(
        row,
        messagesByThread.get(row.id) ?? [],
        options?.canWriteByRoutingId?.(row.routing_id) ?? false,
      ),
    );
  }
  return map;
}

async function ensureThread(
  db: D1Database,
  input: { leadId: number; routingId: number; companySlug: string },
): Promise<ThreadRow> {
  const existing = await db
    .prepare(
      `${THREAD_SELECT}
       WHERE t.lead_id = ? AND t.company_slug = ?
       LIMIT 1`,
    )
    .bind(input.leadId, input.companySlug)
    .first<ThreadRow>();
  if (existing) return existing;

  await db
    .prepare(
      `INSERT INTO lead_message_threads (lead_id, routing_id, company_slug)
       VALUES (?, ?, ?)`,
    )
    .bind(input.leadId, input.routingId, input.companySlug)
    .run();

  const created = await db
    .prepare(
      `${THREAD_SELECT}
       WHERE t.lead_id = ? AND t.company_slug = ?
       LIMIT 1`,
    )
    .bind(input.leadId, input.companySlug)
    .first<ThreadRow>();
  if (!created) {
    throw new Error("Failed to create message thread");
  }
  return created;
}

export type PostMessageResult =
  | { ok: true; message: LeadMessage; thread: LeadMessageThread }
  | { ok: false; error: string; status?: number };

async function insertMessage(
  env: MessageEnv,
  input: {
    leadId: number;
    routingId: number;
    companySlug: string;
    sender: MessageSender;
    body: string;
    canWrite: boolean;
  },
): Promise<PostMessageResult> {
  const thread = await ensureThread(env.DB, {
    leadId: input.leadId,
    routingId: input.routingId,
    companySlug: input.companySlug,
  });

  const insert = await env.DB.prepare(
    `INSERT INTO lead_messages (thread_id, lead_id, company_slug, sender, body)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(thread.id, input.leadId, input.companySlug, input.sender, input.body)
    .run();

  const messageId = Number(insert.meta.last_row_id);
  if (!Number.isInteger(messageId) || messageId <= 0) {
    return { ok: false, error: "Unable to save message", status: 500 };
  }

  await env.DB.prepare(
    `UPDATE lead_message_threads
     SET message_count = message_count + 1,
         last_message_at = datetime('now'),
         last_sender = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
  )
    .bind(input.sender, thread.id)
    .run();

  // Company messages count as a first pro action for responsiveness +
  // unanswered-lead fallback (idempotent COALESCE).
  if (input.sender === "company") {
    try {
      await env.DB.prepare(
        `UPDATE lead_routings
         SET first_acted_at = COALESCE(first_acted_at, datetime('now')),
             first_viewed_at = COALESCE(first_viewed_at, datetime('now')),
             status_updated_at = COALESCE(status_updated_at, datetime('now')),
             company_status = CASE
               WHEN COALESCE(company_status, 'new') = 'new' THEN 'contacted'
               ELSE company_status
             END
         WHERE id = ? AND company_slug = ?`,
      )
        .bind(input.routingId, input.companySlug)
        .run();
    } catch (err) {
      console.error("lead-message stamp first_acted_at failed", err);
    }
  }

  const message: LeadMessage = {
    id: messageId,
    threadId: thread.id,
    leadId: input.leadId,
    companySlug: input.companySlug,
    sender: input.sender,
    body: input.body,
    createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  };

  // Best-effort notification — never fail the write.
  try {
    await notifyOtherPartyOfMessage(env, {
      threadId: thread.id,
      leadId: input.leadId,
      companySlug: input.companySlug,
      sender: input.sender,
      bodyPreview: input.body,
    });
  } catch (err) {
    console.error("lead-message notify failed", err);
  }

  const refreshed =
    (await getThreadForCompanyLead(env.DB, input.leadId, input.companySlug, {
      canWrite: input.canWrite,
    })) ??
    mapThread(
      {
        ...thread,
        message_count: (Number(thread.message_count) || 0) + 1,
        last_message_at: message.createdAt,
        last_sender: input.sender,
        updated_at: message.createdAt,
      },
      [...(await listMessagesForThreadIds(env.DB, [thread.id])).get(thread.id) ?? [], message],
      input.canWrite,
    );

  return { ok: true, message, thread: refreshed };
}

export async function postHomeownerMessage(
  env: MessageEnv,
  input: {
    leadId: number;
    companySlug: string;
    body: string;
  },
): Promise<PostMessageResult> {
  const slug = input.companySlug.trim();
  if (!slug) {
    return { ok: false, error: "companySlug is required", status: 400 };
  }

  const row = await env.DB.prepare(
    `SELECT l.id AS lead_id, l.status AS lead_status,
            l.checkin_response AS checkin_response,
            COALESCE(l.checkin_opt_out, 0) AS checkin_opt_out,
            l.checkin_helped_company_slug AS helped_company_slug,
            lr.id AS routing_id,
            lr.company_slug AS company_slug,
            COALESCE(lr.company_status, 'new') AS company_status,
            lr.first_acted_at AS first_acted_at,
            (SELECT COUNT(*) FROM lead_quote_responses r
             WHERE r.lead_id = l.id AND r.company_slug = lr.company_slug) AS quote_count
     FROM leads l
     INNER JOIN lead_routings lr
       ON lr.lead_id = l.id AND lr.company_slug = ?
     WHERE l.id = ?
     LIMIT 1`,
  )
    .bind(slug, input.leadId)
    .first<{
      lead_id: number;
      lead_status: string | null;
      checkin_response: string | null;
      checkin_opt_out: number;
      helped_company_slug: string | null;
      routing_id: number;
      company_slug: string;
      company_status: string;
      first_acted_at: string | null;
      quote_count: number;
    }>();

  if (!row) {
    return { ok: false, error: "Company not found on this request", status: 404 };
  }

  const allowed = canHomeownerMessageCompany({
    leadStatus: row.lead_status,
    checkinResponse: row.checkin_response,
    checkinOptOut: row.checkin_opt_out,
    helpedCompanySlug: row.helped_company_slug,
    companySlug: row.company_slug,
    firstActedAt: row.first_acted_at,
    companyStatus: row.company_status,
    hasQuoteResponse: Number(row.quote_count) > 0,
  });
  if (!allowed) {
    return {
      ok: false,
      error: "Messaging is not available for this pro right now",
      status: 409,
    };
  }

  return insertMessage(env, {
    leadId: row.lead_id,
    routingId: row.routing_id,
    companySlug: row.company_slug,
    sender: "homeowner",
    body: input.body,
    canWrite: true,
  });
}

export async function postCompanyMessage(
  env: MessageEnv,
  input: {
    companySlug: string;
    routingId: number;
    body: string;
  },
): Promise<PostMessageResult> {
  const slug = input.companySlug.trim();
  const routingId = input.routingId;
  if (!slug || !Number.isInteger(routingId) || routingId <= 0) {
    return { ok: false, error: "Invalid routing", status: 400 };
  }

  const row = await env.DB.prepare(
    `SELECT lr.id AS routing_id, lr.lead_id AS lead_id, lr.company_slug AS company_slug,
            l.status AS lead_status, l.checkin_response AS checkin_response,
            COALESCE(l.checkin_opt_out, 0) AS checkin_opt_out,
            l.checkin_helped_company_slug AS helped_company_slug
     FROM lead_routings lr
     INNER JOIN leads l ON l.id = lr.lead_id
     WHERE lr.id = ? AND lr.company_slug = ?
     LIMIT 1`,
  )
    .bind(routingId, slug)
    .first<{
      routing_id: number;
      lead_id: number;
      company_slug: string;
      lead_status: string | null;
      checkin_response: string | null;
      checkin_opt_out: number;
      helped_company_slug: string | null;
    }>();

  if (!row) {
    return { ok: false, error: "Lead not found", status: 404 };
  }

  const allowed = canCompanyMessageLead({
    leadStatus: row.lead_status,
    checkinResponse: row.checkin_response,
    checkinOptOut: row.checkin_opt_out,
    helpedCompanySlug: row.helped_company_slug,
    companySlug: row.company_slug,
  });
  if (!allowed) {
    return {
      ok: false,
      error: "This request is read-only for your company",
      status: 409,
    };
  }

  return insertMessage(env, {
    leadId: row.lead_id,
    routingId: row.routing_id,
    companySlug: row.company_slug,
    sender: "company",
    body: input.body,
    canWrite: true,
  });
}

function notifiedRecently(
  stamp: string | null | undefined,
  now = Date.now(),
  windowMs = NOTIFY_THROTTLE_MINUTES * 60 * 1000,
): boolean {
  if (!stamp?.trim()) return false;
  const ms = Date.parse(stamp.includes("T") ? stamp : `${stamp}Z`);
  if (!Number.isFinite(ms)) return false;
  return now - ms < windowMs;
}

export function formatHomeownerMessageNotify(input: {
  homeownerName: string;
  companyName: string;
  service: string;
  messagePreview: string;
  trackUrl: string;
}) {
  const firstName =
    input.homeownerName.trim().split(/\s+/)[0] || "there";
  const preview =
    input.messagePreview.length > 160
      ? `${input.messagePreview.slice(0, 157)}…`
      : input.messagePreview;

  const lines = [
    `Hi ${firstName},`,
    "",
    `${input.companyName} sent a message about your ${input.service} request:`,
    "",
    `"${preview}"`,
    "",
    "Reply on your request page:",
    input.trackUrl,
    "",
    requestFindEmailFooterText(),
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ];

  const html = [
    `<p>Hi ${escapeHtml(firstName)},</p>`,
    `<p><strong>${escapeHtml(input.companyName)}</strong> sent a message about your ${escapeHtml(input.service)} request:</p>`,
    `<blockquote style="margin:0;padding:12px 16px;border-left:3px solid #0B3D91;background:#F5F8FC">${escapeHtml(preview)}</blockquote>`,
    `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.trackUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">View &amp; reply</a></p>`,
    `<p style="color:#667085;font-size:13px">Or open this link: <a href="${escapeHtml(input.trackUrl)}">${escapeHtml(input.trackUrl)}</a></p>`,
    requestFindEmailFooterHtml(),
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ].join("\n");

  return {
    kind: "homeowner-lead-message" as const,
    subject: `${input.companyName} sent a message about your request`,
    text: lines.join("\n"),
    html,
  };
}

export function formatCompanyMessageNotify(input: {
  companyName: string;
  homeownerName: string;
  service: string;
  zip: string;
  messagePreview: string;
  manageUrl: string;
}) {
  const preview =
    input.messagePreview.length > 160
      ? `${input.messagePreview.slice(0, 157)}…`
      : input.messagePreview;
  const firstName =
    input.homeownerName.trim().split(/\s+/)[0] || "A homeowner";

  const lines = [
    `Hi ${input.companyName},`,
    "",
    `${firstName} replied on their ${input.service} request (ZIP ${input.zip}):`,
    "",
    `"${preview}"`,
    "",
    "Reply in your lead inbox:",
    input.manageUrl,
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ];

  const html = [
    `<p>Hi ${escapeHtml(input.companyName)},</p>`,
    `<p><strong>${escapeHtml(firstName)}</strong> replied on their ${escapeHtml(input.service)} request (ZIP ${escapeHtml(input.zip)}):</p>`,
    `<blockquote style="margin:0;padding:12px 16px;border-left:3px solid #0B3D91;background:#F5F8FC">${escapeHtml(preview)}</blockquote>`,
    `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.manageUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Open lead inbox</a></p>`,
    `<p style="color:#667085;font-size:13px">Or open this link: <a href="${escapeHtml(input.manageUrl)}">${escapeHtml(input.manageUrl)}</a></p>`,
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ].join("\n");

  return {
    kind: "company-lead-message" as const,
    subject: `${firstName} replied on a quote request`,
    text: lines.join("\n"),
    html,
  };
}

async function sendSoftEmail(
  env: MessageEnv,
  to: string,
  payload: { kind: string; subject: string; text: string; html?: string },
): Promise<boolean> {
  const email = to.trim();
  if (!email) return false;
  const key = env.RESEND_API_KEY?.trim();
  if (!key) {
    console.warn(
      "lead-message: no RESEND_API_KEY — skipping email",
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
      console.error("lead-message Resend failed", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("lead-message Resend error", err);
    return false;
  }
}

export async function notifyOtherPartyOfMessage(
  env: MessageEnv,
  input: {
    threadId: number;
    leadId: number;
    companySlug: string;
    sender: MessageSender;
    bodyPreview: string;
  },
): Promise<boolean> {
  const thread = await env.DB.prepare(
    `SELECT id, last_homeowner_notified_at, last_company_notified_at
     FROM lead_message_threads WHERE id = ? LIMIT 1`,
  )
    .bind(input.threadId)
    .first<{
      id: number;
      last_homeowner_notified_at: string | null;
      last_company_notified_at: string | null;
    }>();
  if (!thread) return false;

  if (input.sender === "company") {
    if (notifiedRecently(thread.last_homeowner_notified_at)) {
      return false;
    }
    const lead = await env.DB.prepare(
      `SELECT name, email, service, status, tracking_token,
              checkin_response, COALESCE(checkin_opt_out, 0) AS checkin_opt_out
       FROM leads WHERE id = ? LIMIT 1`,
    )
      .bind(input.leadId)
      .first<{
        name: string;
        email: string | null;
        service: string;
        status: string;
        tracking_token: string | null;
        checkin_response: string | null;
        checkin_opt_out: number;
      }>();
    if (!lead?.email?.trim() || !lead.tracking_token?.trim()) return false;
    if (!isValidHomeownerEmail(lead.email)) return false;
    // Opt-out / closed without hire: skip email (still keep messages readable).
    if (
      lead.checkin_opt_out === 1 &&
      (lead.checkin_response ?? "").trim().toLowerCase() !== "yes"
    ) {
      return false;
    }
    if ((lead.status ?? "").trim().toLowerCase() === "closed") {
      const helped = await env.DB.prepare(
        `SELECT checkin_helped_company_slug FROM leads WHERE id = ? LIMIT 1`,
      )
        .bind(input.leadId)
        .first<{ checkin_helped_company_slug: string | null }>();
      if (
        (helped?.checkin_helped_company_slug ?? "").trim() !==
        input.companySlug.trim()
      ) {
        return false;
      }
    }

    const company = await env.DB.prepare(
      `SELECT name FROM companies WHERE slug = ? LIMIT 1`,
    )
      .bind(input.companySlug)
      .first<{ name: string }>();
    const companyName = company?.name?.trim() || input.companySlug;
    const payload = formatHomeownerMessageNotify({
      homeownerName: lead.name,
      companyName,
      service: lead.service,
      messagePreview: input.bodyPreview,
      trackUrl: `${SITE_URL}/request/${lead.tracking_token.trim()}/`,
    });
    const emailed = await sendSoftEmail(env, lead.email, payload);
    if (emailed) {
      await env.DB.prepare(
        `UPDATE lead_message_threads
         SET last_homeowner_notified_at = datetime('now')
         WHERE id = ?`,
      )
        .bind(input.threadId)
        .run();
    }
    return emailed;
  }

  // Homeowner → company
  if (notifiedRecently(thread.last_company_notified_at)) {
    return false;
  }

  const company = await env.DB.prepare(
    `SELECT name, manage_token FROM companies WHERE slug = ? LIMIT 1`,
  )
    .bind(input.companySlug)
    .first<{
      name: string;
      manage_token: string | null;
    }>();
  if (!company) return false;
  const to = await getCompanyNotifyEmail(env.DB, input.companySlug);
  if (!to) return false;
  const manageToken = (company.manage_token ?? "").trim();
  if (!manageToken) return false;

  const lead = await env.DB.prepare(
    `SELECT name, service, zip FROM leads WHERE id = ? LIMIT 1`,
  )
    .bind(input.leadId)
    .first<{ name: string; service: string; zip: string }>();
  if (!lead) return false;

  const payload = formatCompanyMessageNotify({
    companyName: company.name?.trim() || input.companySlug,
    homeownerName: lead.name,
    service: lead.service,
    zip: lead.zip,
    messagePreview: input.bodyPreview,
    manageUrl: manageUrl(manageToken),
  });
  const emailed = await sendSoftEmail(env, to, payload);
  if (emailed) {
    await env.DB.prepare(
      `UPDATE lead_message_threads
       SET last_company_notified_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(input.threadId)
      .run();
  }
  return emailed;
}

export async function hashMessageWriteIp(ip: string): Promise<string> {
  return hashRecoverIp(ip);
}

export async function isMessageWriteRateLimited(
  db: D1Database,
  actorKey: string,
  ipHash: string,
): Promise<boolean> {
  const windowStart = `-${RATE_LIMIT_WINDOW_HOURS} hours`;
  const [actorCount, ipCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM lead_message_write_attempts
         WHERE actor_key = ?
           AND datetime(created_at) >= datetime('now', ?)`,
      )
      .bind(actorKey, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM lead_message_write_attempts
         WHERE ip_hash = ?
           AND datetime(created_at) >= datetime('now', ?)`,
      )
      .bind(ipHash, windowStart)
      .first<{ n: number }>(),
  ]);
  return (
    (Number(actorCount?.n) || 0) >= RATE_LIMIT_PER_ACTOR ||
    (Number(ipCount?.n) || 0) >= RATE_LIMIT_PER_IP
  );
}

export async function recordMessageWriteAttempt(
  db: D1Database,
  actorKey: string,
  ipHash: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO lead_message_write_attempts (actor_key, ip_hash)
       VALUES (?, ?)`,
    )
    .bind(actorKey, ipHash)
    .run();
}

export function messageActorKeyForLead(leadId: number): string {
  return `lead:${leadId}`;
}

export function messageActorKeyForCompany(companySlug: string): string {
  return `company:${companySlug.trim()}`;
}

export async function loadLeadMessageMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<LeadMessageMetrics> {
  const empty: LeadMessageMetrics = {
    messages: 0,
    threads: 0,
    leadsWithMessages: 0,
    leadsInWindow: 0,
    conversationRate: null,
    homeownerMessages: 0,
    companyMessages: 0,
  };
  try {
    const [msgRow, threadRow, leadMsgRow, leadsRow, bySender] =
      await Promise.all([
        db
          .prepare(
            `SELECT COUNT(*) AS n FROM lead_messages
             WHERE date(created_at) >= date(?)
               AND date(created_at) <= date(?)`,
          )
          .bind(startDay, endDay)
          .first<{ n: number }>(),
        db
          .prepare(
            `SELECT COUNT(DISTINCT thread_id) AS n FROM lead_messages
             WHERE date(created_at) >= date(?)
               AND date(created_at) <= date(?)`,
          )
          .bind(startDay, endDay)
          .first<{ n: number }>(),
        db
          .prepare(
            `SELECT COUNT(DISTINCT lead_id) AS n FROM lead_messages
             WHERE date(created_at) >= date(?)
               AND date(created_at) <= date(?)`,
          )
          .bind(startDay, endDay)
          .first<{ n: number }>(),
        db
          .prepare(
            `SELECT COUNT(*) AS n FROM leads
             WHERE date(created_at) >= date(?)
               AND date(created_at) <= date(?)`,
          )
          .bind(startDay, endDay)
          .first<{ n: number }>(),
        db
          .prepare(
            `SELECT sender, COUNT(*) AS n FROM lead_messages
             WHERE date(created_at) >= date(?)
               AND date(created_at) <= date(?)
             GROUP BY sender`,
          )
          .bind(startDay, endDay)
          .all<{ sender: string; n: number }>(),
      ]);

    const messages = Number(msgRow?.n) || 0;
    const threads = Number(threadRow?.n) || 0;
    const leadsWithMessages = Number(leadMsgRow?.n) || 0;
    const leadsInWindow = Number(leadsRow?.n) || 0;
    let homeownerMessages = 0;
    let companyMessages = 0;
    for (const row of bySender.results ?? []) {
      if (row.sender === "homeowner") homeownerMessages = Number(row.n) || 0;
      if (row.sender === "company") companyMessages = Number(row.n) || 0;
    }

    return {
      messages,
      threads,
      leadsWithMessages,
      leadsInWindow,
      conversationRate:
        leadsInWindow > 0 ? leadsWithMessages / leadsInWindow : null,
      homeownerMessages,
      companyMessages,
    };
  } catch (err) {
    console.error("loadLeadMessageMetrics failed", err);
    return empty;
  }
}

export { clientIpFromRequest };
