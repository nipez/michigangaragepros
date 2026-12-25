/**
 * Homeowner "Find my request" link recovery.
 *
 * Mirrors manage-link recovery: anti-enumeration success copy, honeypot,
 * per-IP / per-email rate limits, and Resend email of private tracker links.
 * Legacy leads without tracking_token get a token issued on recovery
 * (same generator as new quote submissions).
 */

import type { D1Database } from "@cloudflare/workers-types";
import { getCityBySlug } from "@/data/cities";
import { SITE_URL } from "@/data/site";
import { citySlugForZip, normalizeZip } from "@/data/zipCodes";
import { isValidHomeownerEmail } from "@/lib/lead-review-request";
import { generateManageToken } from "@/lib/listing-manage";
import {
  clientIpFromRequest,
  hashRecoverEmail,
  hashRecoverIp,
  normalizeRecoverEmail,
} from "@/lib/manage-recover";

export {
  clientIpFromRequest,
  hashRecoverEmail,
  hashRecoverIp,
  normalizeRecoverEmail,
};

export const REQUEST_FIND_PATH = "/request/find/";

export function requestFindUrl(): string {
  return `${SITE_URL}${REQUEST_FIND_PATH}`;
}

function trackerUrlForToken(token: string): string {
  return `${SITE_URL}/request/${token.trim()}/`;
}

function issueTrackingToken(): string {
  return generateManageToken();
}

/** Public success copy — identical for match and no-match (anti-enumeration). */
export const REQUEST_RECOVER_SUCCESS_MESSAGE =
  "If we have requests for that email, we've sent the links.";

export const RATE_LIMIT_WINDOW_HOURS = 1;
export const RATE_LIMIT_PER_IP = 5;
export const RATE_LIMIT_PER_EMAIL = 3;

/** How far back to include quote requests in a recovery email. */
export const REQUEST_RECOVER_LOOKBACK_DAYS = 180;

/** Cap links in one recovery email. */
export const REQUEST_RECOVER_MAX_LINKS = 20;

export type RequestRecoverInput = {
  email: string;
  /** Honeypot — must stay empty. */
  website: string;
};

export const EMPTY_REQUEST_RECOVER: RequestRecoverInput = {
  email: "",
  website: "",
};

export type RecoverableRequest = {
  leadId: number;
  service: string;
  zip: string;
  cityLabel: string;
  createdAt: string;
  status: string;
  trackingToken: string;
  /** True when we issued a new tracking_token for a legacy row. */
  tokenIssued: boolean;
};

export type RequestRecoverMetrics = {
  attempts: number;
  matched: number;
  emailed: number;
  daily: Array<{
    day: string;
    attempts: number;
    matched: number;
    emailed: number;
  }>;
};

export function requestFindPath(): string {
  return REQUEST_FIND_PATH;
}

/** Shared footer line for homeowner request-related emails. */
export function requestFindEmailFooterText(): string {
  return `Lost your link? Find your request: ${requestFindUrl()}`;
}

export function requestFindEmailFooterHtml(): string {
  const url = requestFindUrl();
  return `<p style="color:#667085;font-size:13px;margin-top:1.25rem">Lost your link? <a href="${escapeHtml(url)}">Find your request</a>.</p>`;
}

export function validateRequestRecover(
  input: RequestRecoverInput,
): string | null {
  const email = normalizeRecoverEmail(input.email);
  if (!email || !isValidHomeownerEmail(email)) {
    return "A valid email is required";
  }
  return null;
}

/** Shape the public JSON body — never reveals whether a match was found. */
export function requestRecoverSuccessResponse() {
  return {
    ok: true as const,
    message: REQUEST_RECOVER_SUCCESS_MESSAGE,
  };
}

export function cityLabelForRecoverZip(zip: string): string {
  const normalized =
    normalizeZip(zip) ?? zip.trim().replace(/\D/g, "").slice(0, 5);
  if (!normalized) return zip.trim() || "Unknown area";
  const slug = citySlugForZip(normalized);
  if (!slug) return normalized;
  return getCityBySlug(slug)?.name ?? normalized;
}

function formatRequestDate(iso: string): string {
  const raw = (iso ?? "").trim();
  if (!raw) return "Unknown date";
  const ms = Date.parse(raw.includes("T") ? raw : `${raw}Z`);
  if (!Number.isFinite(ms)) return raw.slice(0, 10) || "Unknown date";
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function statusLabel(status: string): string {
  const s = (status ?? "").trim().toLowerCase();
  if (s === "closed") return "Closed";
  if (s === "matched" || s === "routed") return "Open";
  if (!s || s === "new") return "Open";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type LeadRow = {
  id: number;
  service: string;
  zip: string;
  status: string | null;
  created_at: string;
  tracking_token: string | null;
};

/**
 * Find recent leads for an email and ensure each has a tracking_token.
 * Issues tokens for legacy rows (NULL token) so recovery can deep-link.
 */
export async function findAndEnsureRecoverableRequests(
  db: D1Database,
  normalizedEmail: string,
  opts: {
    lookbackDays?: number;
    maxLinks?: number;
  } = {},
): Promise<RecoverableRequest[]> {
  if (!normalizedEmail) return [];

  const lookback = opts.lookbackDays ?? REQUEST_RECOVER_LOOKBACK_DAYS;
  const maxLinks = opts.maxLinks ?? REQUEST_RECOVER_MAX_LINKS;
  const windowStart = `-${Math.max(1, Math.floor(lookback))} days`;

  const rows = await db
    .prepare(
      `SELECT id, service, zip, status, created_at, tracking_token
       FROM leads
       WHERE lower(trim(email)) = ?
         AND created_at >= datetime('now', ?)
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(normalizedEmail, windowStart, maxLinks)
    .all<LeadRow>();

  const results: RecoverableRequest[] = [];
  for (const row of rows.results ?? []) {
    let token = (row.tracking_token ?? "").trim();
    let tokenIssued = false;
    if (!token) {
      token = issueTrackingToken();
      const updated = await db
        .prepare(
          `UPDATE leads
           SET tracking_token = ?
           WHERE id = ?
             AND (tracking_token IS NULL OR tracking_token = '')`,
        )
        .bind(token, row.id)
        .run();
      // Race: another writer may have set a token — reload if we didn't win.
      if ((updated.meta.changes ?? 0) === 0) {
        const refreshed = await db
          .prepare(
            `SELECT tracking_token FROM leads WHERE id = ? LIMIT 1`,
          )
          .bind(row.id)
          .first<{ tracking_token: string | null }>();
        token = (refreshed?.tracking_token ?? "").trim();
        if (!token) continue;
      } else {
        tokenIssued = true;
      }
    }

    results.push({
      leadId: row.id,
      service: (row.service ?? "").trim() || "Garage door service",
      zip: (row.zip ?? "").trim(),
      cityLabel: cityLabelForRecoverZip(row.zip ?? ""),
      createdAt: row.created_at,
      status: (row.status ?? "new").trim() || "new",
      trackingToken: token,
      tokenIssued,
    });
  }
  return results;
}

export async function isRequestRecoverRateLimited(
  db: D1Database,
  ipHash: string,
  emailHash: string,
): Promise<boolean> {
  const windowStart = `-${RATE_LIMIT_WINDOW_HOURS} hours`;
  const [ipCount, emailCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM request_link_recover_attempts
         WHERE ip_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(ipHash, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM request_link_recover_attempts
         WHERE email_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(emailHash, windowStart)
      .first<{ n: number }>(),
  ]);

  return (
    Number(ipCount?.n ?? 0) >= RATE_LIMIT_PER_IP ||
    Number(emailCount?.n ?? 0) >= RATE_LIMIT_PER_EMAIL
  );
}

export async function recordRequestRecoverAttempt(
  db: D1Database,
  input: {
    ipHash: string;
    emailHash: string;
    matched: boolean;
    emailed: boolean;
    requestCount: number;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO request_link_recover_attempts (
         email_hash, ip_hash, matched, emailed, request_count
       ) VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      input.emailHash,
      input.ipHash,
      input.matched ? 1 : 0,
      input.emailed ? 1 : 0,
      Math.max(0, Math.floor(input.requestCount) || 0),
    )
    .run();
}

export function formatRequestRecoverNotify(input: {
  requests: RecoverableRequest[];
}) {
  const count = input.requests.length;
  const intro =
    count === 1
      ? "Here is the private tracker link for your recent quote request:"
      : `Here are the private tracker links for your ${count} recent quote requests:`;

  const textBlocks = input.requests.map((r) => {
    const date = formatRequestDate(r.createdAt);
    const city = r.cityLabel || r.zip || "your area";
    const url = trackerUrlForToken(r.trackingToken);
    return [
      `• ${r.service} · ${city} · ${date} (${statusLabel(r.status)})`,
      `  ${url}`,
    ].join("\n");
  });

  const lines = [
    "Hi there,",
    "",
    "You asked us to resend your Michigan Garage Pros request links.",
    intro,
    "",
    ...textBlocks,
    "",
    "Keep these links private — anyone with a link can view that request.",
    "If you did not request this email, you can ignore it.",
    "",
    "— Michigan Garage Pros",
    SITE_URL,
  ];

  const htmlItems = input.requests
    .map((r) => {
      const date = formatRequestDate(r.createdAt);
      const city = r.cityLabel || r.zip || "your area";
      const url = trackerUrlForToken(r.trackingToken);
      return [
        `<li style="margin:0 0 14px">`,
        `<div><strong>${escapeHtml(r.service)}</strong> · ${escapeHtml(city)} · ${escapeHtml(date)}`,
        ` <span style="color:#667085">(${escapeHtml(statusLabel(r.status))})</span></div>`,
        `<div style="margin-top:6px"><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></div>`,
        `</li>`,
      ].join("");
    })
    .join("\n");

  const html = [
    `<p>Hi there,</p>`,
    `<p>You asked us to resend your Michigan Garage Pros request links. ${escapeHtml(intro)}</p>`,
    `<ul style="padding-left:18px;margin:1rem 0">${htmlItems}</ul>`,
    `<p>Keep these links private — anyone with a link can view that request. If you did not request this email, you can ignore it.</p>`,
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
  ].join("\n");

  return {
    kind: "request-recover" as const,
    subject:
      count === 1
        ? "Your garage door quote request link"
        : `Your ${count} garage door quote request links`,
    text: lines.join("\n"),
    html,
  };
}

export async function loadRequestRecoverMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<RequestRecoverMetrics> {
  const totals = await db
    .prepare(
      `SELECT
         COUNT(*) AS attempts,
         SUM(CASE WHEN matched = 1 THEN 1 ELSE 0 END) AS matched,
         SUM(CASE WHEN emailed = 1 THEN 1 ELSE 0 END) AS emailed
       FROM request_link_recover_attempts
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{
      attempts: number | null;
      matched: number | null;
      emailed: number | null;
    }>();

  const dailyRows = await db
    .prepare(
      `SELECT date(created_at) AS day,
              COUNT(*) AS attempts,
              SUM(CASE WHEN matched = 1 THEN 1 ELSE 0 END) AS matched,
              SUM(CASE WHEN emailed = 1 THEN 1 ELSE 0 END) AS emailed
       FROM request_link_recover_attempts
       WHERE date(created_at) >= date(?)
         AND date(created_at) <= date(?)
       GROUP BY date(created_at)
       ORDER BY day ASC`,
    )
    .bind(startDay, endDay)
    .all<{
      day: string;
      attempts: number;
      matched: number;
      emailed: number;
    }>();

  return {
    attempts: Number(totals?.attempts) || 0,
    matched: Number(totals?.matched) || 0,
    emailed: Number(totals?.emailed) || 0,
    daily: (dailyRows.results ?? []).map((r) => ({
      day: r.day,
      attempts: Number(r.attempts) || 0,
      matched: Number(r.matched) || 0,
      emailed: Number(r.emailed) || 0,
    })),
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
