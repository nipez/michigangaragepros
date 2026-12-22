/**
 * Homeowner seasonal maintenance reminders (spring + fall).
 *
 * Double opt-in signup → confirm email → confirmed. Hourly cron (shared
 * with other jobs) sends Michigan-relevant seasonal emails once per
 * season_key via maintenance_reminder_sends PRIMARY KEY.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { getCityBySlug } from "@/data/cities";
import { SITE_URL } from "@/data/site";
import { citySlugForZip, normalizeZip } from "@/data/zipCodes";
import { isValidHomeownerEmail } from "@/lib/lead-review-request";
import { generateManageToken } from "@/lib/listing-manage";
import { findLocalPros } from "@/lib/locationSearch";
import {
  clientIpFromRequest,
  hashRecoverEmail,
  hashRecoverIp,
} from "@/lib/manage-recover";
import { buildQuoteHref } from "@/lib/quote-links";
import { isLikelyTestOrSpamLead } from "@/lib/homeowner-checkin";

/** Reuses the hourly cron already registered in custom-worker.ts. */
export const MAINTENANCE_REMINDER_CRON = "0 * * * *";

/** Confirm-link lifetime (7 days). */
export const REMINDER_CONFIRM_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Max signup attempts per IP per rolling hour. */
export const REMINDER_SIGNUP_IP_LIMIT = 8;

/** Max signup attempts per email per rolling day. */
export const REMINDER_SIGNUP_EMAIL_LIMIT = 4;

/** Max reminder emails claimed per cron invocation. */
export const REMINDER_SEND_BATCH_LIMIT = 80;

export const REMINDER_STATUSES = [
  "pending",
  "confirmed",
  "unsubscribed",
] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

export const REMINDER_SEASONS = ["spring", "fall"] as const;
export type ReminderSeason = (typeof REMINDER_SEASONS)[number];

export const REMINDER_SIGNUP_SOURCES = [
  "blog",
  "cost",
  "diagnose",
  "quote",
  "service",
  "other",
] as const;
export type ReminderSignupSource = (typeof REMINDER_SIGNUP_SOURCES)[number];

export type ReminderSubscriberRow = {
  id: number;
  email: string;
  city_slug: string | null;
  zip: string | null;
  status: string;
  confirm_token: string | null;
  confirm_expires_at: string | null;
  confirmed_at: string | null;
  unsub_token: string;
  unsubscribed_at: string | null;
  source_page: string | null;
  created_at: string;
  updated_at: string;
};

export type ReminderSendOutcome =
  | "sent"
  | "skipped-not-in-window"
  | "skipped-not-confirmed"
  | "skipped-spam"
  | "skipped-already-sent"
  | "skipped-no-resend"
  | "dry-run-would-send"
  | "error";

export type ReminderSendResult = {
  subscriberId: number;
  seasonKey: string | null;
  outcome: ReminderSendOutcome;
};

export type ReminderRunSummary = {
  seasonKey: string | null;
  season: ReminderSeason | null;
  scanned: number;
  sent: number;
  skipped: number;
  errors: number;
  results: ReminderSendResult[];
};

export type ReminderRunOptions = {
  dryRun?: boolean;
  nowIso?: string;
  limit?: number;
  /** Force a season for admin dry-runs outside the calendar window. */
  forceSeason?: ReminderSeason;
};

export type ReminderSignupInput = {
  email: string;
  /** City name or ZIP — optional. */
  location?: string;
  citySlug?: string;
  zip?: string;
  sourcePage?: string;
  /** Honeypot — filled by bots. */
  website?: string;
};

export type ReminderSignupResult =
  | { ok: true; message: string }
  | { ok: false; error: string; status: number };

export type ReminderMetrics = {
  confirmed: number;
  pending: number;
  unsubscribed: number;
  /** Leads with source_page=reminder in the metrics window. */
  reminderQuoteRequests: number;
  lastSend: {
    seasonKey: string;
    sentAt: string;
    emailed: number;
    claimed: number;
  } | null;
};

type ReminderEnv = {
  DB: D1Database;
  RESEND_API_KEY?: string;
  NOTIFY_FROM_EMAIL?: string;
};

const FALL_GUIDE_PATH =
  "/blog/fall-garage-door-maintenance-checklist-michigan/";
const SPRING_GUIDE_PATH =
  "/blog/winter-garage-door-maintenance-checklist-michigan/";
const MAINTENANCE_COST_PATH = "/cost/maintenance/";

const PUBLIC_SUCCESS_MESSAGE =
  "If that email can receive mail, we just sent a confirmation link. Click it to start spring and fall reminders.";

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

function toIso(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function isReminderStatus(value: string): value is ReminderStatus {
  return (REMINDER_STATUSES as readonly string[]).includes(value);
}

export function isReminderSeason(value: string): value is ReminderSeason {
  return (REMINDER_SEASONS as readonly string[]).includes(value);
}

export function normalizeReminderSignupSource(
  value: string | undefined | null,
): ReminderSignupSource {
  const raw = (value ?? "").trim().toLowerCase();
  if ((REMINDER_SIGNUP_SOURCES as readonly string[]).includes(raw)) {
    return raw as ReminderSignupSource;
  }
  return "other";
}

/** Normalize email for storage + uniqueness. */
export function normalizeReminderEmail(
  email: string | null | undefined,
): string {
  return (email ?? "").trim().toLowerCase();
}

/**
 * Michigan seasonal windows (UTC month/day).
 * Fall = pre-winter prep; spring = post-winter checks.
 */
export function seasonForDate(date: Date): ReminderSeason | null {
  const month = date.getUTCMonth() + 1; // 1–12
  const day = date.getUTCDate();

  // Fall: Sept 15 – Oct 31
  if (month === 9 && day >= 15) return "fall";
  if (month === 10) return "fall";

  // Spring: March 15 – April 30
  if (month === 3 && day >= 15) return "spring";
  if (month === 4) return "spring";

  return null;
}

/** season_key used for idempotent sends, e.g. 2026-fall. */
export function seasonKeyForDate(date: Date): string | null {
  const season = seasonForDate(date);
  if (!season) return null;
  return `${date.getUTCFullYear()}-${season}`;
}

export function parseSeasonKey(
  seasonKey: string,
): { year: number; season: ReminderSeason } | null {
  const match = /^(\d{4})-(spring|fall)$/.exec(seasonKey.trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    season: match[2] as ReminderSeason,
  };
}

export function reminderConfirmUrl(token: string): string {
  return `${SITE_URL}/reminders/confirm/?t=${encodeURIComponent(token.trim())}`;
}

export function reminderUnsubscribeUrl(token: string): string {
  return `${SITE_URL}/api/reminders/unsubscribe/?t=${encodeURIComponent(token.trim())}`;
}

export function reminderGuidePath(season: ReminderSeason): string {
  return season === "fall" ? FALL_GUIDE_PATH : SPRING_GUIDE_PATH;
}

export function reminderGuideUrl(season: ReminderSeason): string {
  return `${SITE_URL}${reminderGuidePath(season)}`;
}

/** Resolve optional city/ZIP from signup fields. */
export function resolveReminderLocation(input: {
  location?: string | null;
  citySlug?: string | null;
  zip?: string | null;
}): { citySlug: string | null; zip: string | null } {
  const explicitZip = normalizeZip(input.zip ?? "") ?? null;
  const explicitSlug = (input.citySlug ?? "").trim().toLowerCase() || null;

  if (explicitZip || explicitSlug) {
    const slug =
      explicitSlug ||
      (explicitZip ? citySlugForZip(explicitZip) ?? null : null);
    const zip =
      explicitZip ||
      (slug
        ? // Prefer explicit ZIP; otherwise leave null (quote builder can derive).
          null
        : null);
    return { citySlug: slug, zip };
  }

  const location = (input.location ?? "").trim();
  if (!location) return { citySlug: null, zip: null };

  const match = findLocalPros(location);
  return {
    citySlug: match.city?.slug ?? null,
    zip: match.zip,
  };
}

export function buildReminderQuoteHref(input: {
  citySlug?: string | null;
  zip?: string | null;
}): string {
  return buildQuoteHref({
    service: "Maintenance",
    city: input.citySlug?.trim() || undefined,
    zip: input.zip?.trim() || undefined,
    source: "reminder",
  });
}

export function formatConfirmEmail(input: {
  confirmUrl: string;
  unsubUrl: string;
}) {
  const lines = [
    "Confirm your garage door maintenance reminders",
    "",
    "Thanks for signing up with Michigan Garage Pros.",
    "Click the link below to confirm spring and fall maintenance reminders for your garage door.",
    "",
    input.confirmUrl,
    "",
    "We only email twice a year — once before Michigan winters, and once after.",
    "",
    "— Michigan Garage Pros",
    SITE_URL,
    "",
    `Unsubscribe: ${input.unsubUrl}`,
  ];

  const html = [
    `<p>Confirm your garage door maintenance reminders</p>`,
    `<p>Thanks for signing up with Michigan Garage Pros. Click below to confirm spring and fall maintenance reminders for your garage door.</p>`,
    `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.confirmUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Confirm reminders</a></p>`,
    `<p>We only email twice a year — once before Michigan winters, and once after.</p>`,
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
    `<p style="color:#667085;font-size:13px"><a href="${escapeHtml(input.unsubUrl)}">Unsubscribe</a></p>`,
  ].join("\n");

  return {
    kind: "maintenance-reminder-confirm" as const,
    subject: "Confirm your garage door maintenance reminders",
    text: lines.join("\n"),
    html,
  };
}

export function formatSeasonalReminderEmail(input: {
  season: ReminderSeason;
  guideUrl: string;
  quoteUrl: string;
  unsubUrl: string;
  cityName?: string | null;
}) {
  const cityBit = input.cityName?.trim()
    ? ` in ${input.cityName.trim()}`
    : " in Michigan";

  if (input.season === "fall") {
    const lines = [
      "Fall garage door prep for Michigan winters",
      "",
      `Before freeze-thaw hits${cityBit}, a short maintenance check prevents stuck doors, weak batteries, and frozen seals.`,
      "",
      "Worth checking this week:",
      "- Bottom seal and weatherstripping for cracks or gaps",
      "- Photo-eye lenses wiped clean",
      "- Opener battery backup / remote batteries",
      "- Unusual grinding, binding, or a door that feels heavy",
      "",
      `Full fall checklist: ${input.guideUrl}`,
      `Request a maintenance quote${cityBit}: ${input.quoteUrl}`,
      "",
      "— Michigan Garage Pros",
      SITE_URL,
      "",
      `Unsubscribe: ${input.unsubUrl}`,
    ];

    const html = [
      `<p><strong>Fall garage door prep for Michigan winters</strong></p>`,
      `<p>Before freeze-thaw hits${escapeHtml(cityBit)}, a short maintenance check prevents stuck doors, weak batteries, and frozen seals.</p>`,
      `<p>Worth checking this week:</p>`,
      `<ul>`,
      `<li>Bottom seal and weatherstripping for cracks or gaps</li>`,
      `<li>Photo-eye lenses wiped clean</li>`,
      `<li>Opener battery backup / remote batteries</li>`,
      `<li>Unusual grinding, binding, or a door that feels heavy</li>`,
      `</ul>`,
      `<p><a href="${escapeHtml(input.guideUrl)}">Read the fall maintenance checklist →</a></p>`,
      `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.quoteUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Get a maintenance quote</a></p>`,
      `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
      `<p style="color:#667085;font-size:13px"><a href="${escapeHtml(input.unsubUrl)}">Unsubscribe</a></p>`,
    ].join("\n");

    return {
      kind: "maintenance-reminder-fall" as const,
      subject: "Fall garage door prep before Michigan winters",
      text: lines.join("\n"),
      html,
    };
  }

  const lines = [
    "Spring garage door check after a Michigan winter",
    "",
    `After ice, salt, and freeze-thaw${cityBit}, doors often need a post-winter look before summer heat.`,
    "",
    "Worth checking this week:",
    "- Tracks, rollers, and cables for wear after cold months",
    "- Balance: door should stay halfway when disconnected",
    "- Seals that tore or flattened over winter",
    "- Opener that struggles or reverses unexpectedly",
    "",
    `Winter / early-spring checklist: ${input.guideUrl}`,
    `Also useful: ${SITE_URL}${MAINTENANCE_COST_PATH}`,
    `Request a maintenance quote${cityBit}: ${input.quoteUrl}`,
    "",
    "— Michigan Garage Pros",
    SITE_URL,
    "",
    `Unsubscribe: ${input.unsubUrl}`,
  ];

  const html = [
    `<p><strong>Spring garage door check after a Michigan winter</strong></p>`,
    `<p>After ice, salt, and freeze-thaw${escapeHtml(cityBit)}, doors often need a post-winter look before summer heat.</p>`,
    `<p>Worth checking this week:</p>`,
    `<ul>`,
    `<li>Tracks, rollers, and cables for wear after cold months</li>`,
    `<li>Balance: door should stay halfway when disconnected</li>`,
    `<li>Seals that tore or flattened over winter</li>`,
    `<li>Opener that struggles or reverses unexpectedly</li>`,
    `</ul>`,
    `<p><a href="${escapeHtml(input.guideUrl)}">Read the winter / early-spring checklist →</a></p>`,
    `<p><a href="${escapeHtml(`${SITE_URL}${MAINTENANCE_COST_PATH}`)}">Maintenance cost guide →</a></p>`,
    `<p style="margin:1.25rem 0"><a href="${escapeHtml(input.quoteUrl)}" style="display:inline-block;background:#0B3D91;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Get a maintenance quote</a></p>`,
    `<p>— Michigan Garage Pros<br/><a href="${escapeHtml(SITE_URL)}">${escapeHtml(SITE_URL)}</a></p>`,
    `<p style="color:#667085;font-size:13px"><a href="${escapeHtml(input.unsubUrl)}">Unsubscribe</a></p>`,
  ].join("\n");

  return {
    kind: "maintenance-reminder-spring" as const,
    subject: "Spring garage door check after a Michigan winter",
    text: lines.join("\n"),
    html,
  };
}

async function sendReminderEmail(
  env: ReminderEnv,
  to: string,
  payload: {
    kind: string;
    subject: string;
    text: string;
    html?: string;
  },
  options?: { listUnsubscribeUrl?: string },
): Promise<boolean> {
  const email = to.trim();
  if (!email) return false;

  const key = env.RESEND_API_KEY?.trim();
  if (!key) {
    console.warn(
      "maintenance-reminders: no RESEND_API_KEY configured",
      payload.subject,
      email,
    );
    return false;
  }

  const from =
    env.NOTIFY_FROM_EMAIL?.trim() ||
    "Michigan Garage Pros <notifications@michigangaragepros.com>";

  const headers: Array<{ name: string; value: string }> = [];
  const unsub = options?.listUnsubscribeUrl?.trim();
  if (unsub) {
    headers.push({ name: "List-Unsubscribe", value: `<${unsub}>` });
    headers.push({
      name: "List-Unsubscribe-Post",
      value: "List-Unsubscribe=One-Click",
    });
  }

  try {
    const body: Record<string, unknown> = {
      from,
      to: [email],
      subject: payload.subject,
      text: payload.text,
      html: payload.html ?? `<pre>${escapeHtml(payload.text)}</pre>`,
    };
    if (headers.length > 0) body.headers = headers;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      console.error(
        "maintenance-reminders Resend failed",
        res.status,
        await res.text(),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error("maintenance-reminders Resend error", err);
    return false;
  }
}

export async function isReminderSignupRateLimited(
  db: D1Database,
  ipHash: string,
  emailHash: string,
): Promise<boolean> {
  try {
    const ipRow = await db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM maintenance_reminder_signup_attempts
         WHERE ip_hash = ?
           AND datetime(created_at) >= datetime('now', '-1 hour')`,
      )
      .bind(ipHash)
      .first<{ n: number }>();
    if ((Number(ipRow?.n) || 0) >= REMINDER_SIGNUP_IP_LIMIT) return true;

    const emailRow = await db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM maintenance_reminder_signup_attempts
         WHERE email_hash = ?
           AND datetime(created_at) >= datetime('now', '-1 day')`,
      )
      .bind(emailHash)
      .first<{ n: number }>();
    return (Number(emailRow?.n) || 0) >= REMINDER_SIGNUP_EMAIL_LIMIT;
  } catch (err) {
    // Fail closed — missing table / DB errors should block abuse, not open the gate.
    console.error("maintenance-reminders rate-limit check failed", err);
    return true;
  }
}

export async function recordReminderSignupAttempt(
  db: D1Database,
  input: { ipHash: string; emailHash: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO maintenance_reminder_signup_attempts (email_hash, ip_hash)
       VALUES (?, ?)`,
    )
    .bind(input.emailHash, input.ipHash)
    .run();
}

async function loadSubscriberByEmail(
  db: D1Database,
  email: string,
): Promise<ReminderSubscriberRow | null> {
  return (
    (await db
      .prepare(
        `SELECT id, email, city_slug, zip, status, confirm_token,
                confirm_expires_at, confirmed_at, unsub_token,
                unsubscribed_at, source_page, created_at, updated_at
         FROM maintenance_reminder_subscribers
         WHERE email = ?
         LIMIT 1`,
      )
      .bind(email)
      .first<ReminderSubscriberRow>()) ?? null
  );
}

export async function loadSubscriberByConfirmToken(
  db: D1Database,
  token: string,
): Promise<ReminderSubscriberRow | null> {
  const raw = token.trim();
  if (!raw) return null;
  return (
    (await db
      .prepare(
        `SELECT id, email, city_slug, zip, status, confirm_token,
                confirm_expires_at, confirmed_at, unsub_token,
                unsubscribed_at, source_page, created_at, updated_at
         FROM maintenance_reminder_subscribers
         WHERE confirm_token = ?
         LIMIT 1`,
      )
      .bind(raw)
      .first<ReminderSubscriberRow>()) ?? null
  );
}

export async function loadSubscriberByUnsubToken(
  db: D1Database,
  token: string,
): Promise<ReminderSubscriberRow | null> {
  const raw = token.trim();
  if (!raw) return null;
  return (
    (await db
      .prepare(
        `SELECT id, email, city_slug, zip, status, confirm_token,
                confirm_expires_at, confirmed_at, unsub_token,
                unsubscribed_at, source_page, created_at, updated_at
         FROM maintenance_reminder_subscribers
         WHERE unsub_token = ?
         LIMIT 1`,
      )
      .bind(raw)
      .first<ReminderSubscriberRow>()) ?? null
  );
}

/**
 * Public signup: honeypot + rate limit + double opt-in email.
 * Always returns a generic success when the email looks valid (anti-enumeration),
 * except for rate-limit / validation failures.
 */
export async function signupMaintenanceReminder(
  env: ReminderEnv,
  input: ReminderSignupInput,
  request?: Request,
): Promise<ReminderSignupResult> {
  // Honeypot — silent success.
  if ((input.website ?? "").trim()) {
    return { ok: true, message: PUBLIC_SUCCESS_MESSAGE };
  }

  const email = normalizeReminderEmail(input.email);
  if (!isValidHomeownerEmail(email)) {
    return { ok: false, error: "Enter a valid email address.", status: 400 };
  }
  if (isLikelyTestOrSpamLead({ email })) {
    // Pretend success so scrapers learn nothing.
    return { ok: true, message: PUBLIC_SUCCESS_MESSAGE };
  }

  const sourcePage = normalizeReminderSignupSource(input.sourcePage);
  const location = resolveReminderLocation({
    location: input.location,
    citySlug: input.citySlug,
    zip: input.zip,
  });

  const ip = request ? clientIpFromRequest(request) : "unknown";
  const [ipHash, emailHash] = await Promise.all([
    hashRecoverIp(ip),
    hashRecoverEmail(email),
  ]);

  try {
    if (await isReminderSignupRateLimited(env.DB, ipHash, emailHash)) {
      return {
        ok: false,
        error: "Too many signup attempts. Please wait a bit and try again.",
        status: 429,
      };
    }
    await recordReminderSignupAttempt(env.DB, { ipHash, emailHash });
  } catch (err) {
    console.error("maintenance-reminders signup attempt failed", err);
    return {
      ok: false,
      error: "Unable to process signup right now. Please try again later.",
      status: 503,
    };
  }

  const now = new Date();
  const nowIso = toIso(now);
  const confirmExpires = toIso(
    new Date(now.getTime() + REMINDER_CONFIRM_TTL_SECONDS * 1000),
  );
  const confirmToken = generateManageToken();
  const unsubToken = generateManageToken();

  try {
    const existing = await loadSubscriberByEmail(env.DB, email);

    if (existing?.status === "confirmed") {
      // Already on the list — soft-update location if provided; no re-confirm.
      if (location.citySlug || location.zip) {
        await env.DB.prepare(
          `UPDATE maintenance_reminder_subscribers
           SET city_slug = COALESCE(?, city_slug),
               zip = COALESCE(?, zip),
               updated_at = ?
           WHERE id = ?`,
        )
          .bind(location.citySlug, location.zip, nowIso, existing.id)
          .run();
      }
      return { ok: true, message: PUBLIC_SUCCESS_MESSAGE };
    }

    if (existing) {
      // Pending or unsubscribed → refresh confirm token and re-send.
      await env.DB.prepare(
        `UPDATE maintenance_reminder_subscribers
         SET status = 'pending',
             city_slug = COALESCE(?, city_slug),
             zip = COALESCE(?, zip),
             confirm_token = ?,
             confirm_expires_at = ?,
             confirmed_at = NULL,
             unsubscribed_at = NULL,
             source_page = COALESCE(?, source_page),
             updated_at = ?
         WHERE id = ?`,
      )
        .bind(
          location.citySlug,
          location.zip,
          confirmToken,
          confirmExpires,
          sourcePage,
          nowIso,
          existing.id,
        )
        .run();

      const unsubUrl = reminderUnsubscribeUrl(existing.unsub_token);
      const payload = formatConfirmEmail({
        confirmUrl: reminderConfirmUrl(confirmToken),
        unsubUrl,
      });
      await sendReminderEmail(env, email, payload, {
        listUnsubscribeUrl: unsubUrl,
      });
      return { ok: true, message: PUBLIC_SUCCESS_MESSAGE };
    }

    await env.DB.prepare(
      `INSERT INTO maintenance_reminder_subscribers
         (email, city_slug, zip, status, confirm_token, confirm_expires_at,
          unsub_token, source_page, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        email,
        location.citySlug,
        location.zip,
        confirmToken,
        confirmExpires,
        unsubToken,
        sourcePage,
        nowIso,
        nowIso,
      )
      .run();

    const unsubUrl = reminderUnsubscribeUrl(unsubToken);
    const payload = formatConfirmEmail({
      confirmUrl: reminderConfirmUrl(confirmToken),
      unsubUrl,
    });
    await sendReminderEmail(env, email, payload, {
      listUnsubscribeUrl: unsubUrl,
    });
    return { ok: true, message: PUBLIC_SUCCESS_MESSAGE };
  } catch (err) {
    console.error("maintenance-reminders signup failed", err);
    return {
      ok: false,
      error: "Unable to process signup right now. Please try again later.",
      status: 500,
    };
  }
}

export async function confirmMaintenanceReminder(
  db: D1Database,
  token: string,
  nowIso?: string,
): Promise<
  | { ok: true; alreadyConfirmed: boolean; email: string }
  | { ok: false; error: string }
> {
  const row = await loadSubscriberByConfirmToken(db, token);
  if (!row) return { ok: false, error: "Invalid or expired confirmation link." };

  if (row.status === "confirmed") {
    return { ok: true, alreadyConfirmed: true, email: row.email };
  }
  if (row.status === "unsubscribed") {
    return {
      ok: false,
      error: "This email was unsubscribed. Sign up again to rejoin.",
    };
  }

  const now = parseNow(nowIso);
  if (row.confirm_expires_at) {
    const expMs = Date.parse(
      row.confirm_expires_at.includes("T")
        ? row.confirm_expires_at
        : `${row.confirm_expires_at}Z`,
    );
    if (Number.isFinite(expMs) && expMs < now.getTime()) {
      return { ok: false, error: "This confirmation link has expired." };
    }
  }

  const iso = toIso(now);
  const result = await db
    .prepare(
      `UPDATE maintenance_reminder_subscribers
       SET status = 'confirmed',
           confirmed_at = ?,
           confirm_token = NULL,
           confirm_expires_at = NULL,
           updated_at = ?
       WHERE id = ?
         AND status = 'pending'
         AND confirm_token IS NOT NULL`,
    )
    .bind(iso, iso, row.id)
    .run();

  if ((result.meta.changes ?? 0) === 0) {
    const refreshed = await loadSubscriberByEmail(db, row.email);
    if (refreshed?.status === "confirmed") {
      return { ok: true, alreadyConfirmed: true, email: row.email };
    }
    return { ok: false, error: "Unable to confirm this signup." };
  }

  return { ok: true, alreadyConfirmed: false, email: row.email };
}

export async function unsubscribeMaintenanceReminder(
  db: D1Database,
  token: string,
  nowIso?: string,
): Promise<
  | { ok: true; alreadyUnsubscribed: boolean }
  | { ok: false; error: string }
> {
  const row = await loadSubscriberByUnsubToken(db, token);
  if (!row) return { ok: false, error: "Invalid unsubscribe link." };

  if (row.status === "unsubscribed") {
    return { ok: true, alreadyUnsubscribed: true };
  }

  const iso = toIso(parseNow(nowIso));
  await db
    .prepare(
      `UPDATE maintenance_reminder_subscribers
       SET status = 'unsubscribed',
           unsubscribed_at = ?,
           confirm_token = NULL,
           confirm_expires_at = NULL,
           updated_at = ?
       WHERE id = ?`,
    )
    .bind(iso, iso, row.id)
    .run();

  return { ok: true, alreadyUnsubscribed: false };
}

export async function listConfirmedReminderCandidates(
  db: D1Database,
  options?: { limit?: number; seasonKey?: string },
): Promise<ReminderSubscriberRow[]> {
  const limit = Math.min(
    Math.max(options?.limit ?? REMINDER_SEND_BATCH_LIMIT, 1),
    200,
  );
  const seasonKey = options?.seasonKey?.trim();
  if (seasonKey) {
    const { results } = await db
      .prepare(
        `SELECT s.id, s.email, s.city_slug, s.zip, s.status, s.confirm_token,
                s.confirm_expires_at, s.confirmed_at, s.unsub_token,
                s.unsubscribed_at, s.source_page, s.created_at, s.updated_at
         FROM maintenance_reminder_subscribers s
         LEFT JOIN maintenance_reminder_sends x
           ON x.subscriber_id = s.id AND x.season_key = ?
         WHERE s.status = 'confirmed'
           AND x.subscriber_id IS NULL
         ORDER BY datetime(s.confirmed_at) ASC, s.id ASC
         LIMIT ?`,
      )
      .bind(seasonKey, limit)
      .all<ReminderSubscriberRow>();
    return results ?? [];
  }

  const { results } = await db
    .prepare(
      `SELECT id, email, city_slug, zip, status, confirm_token,
              confirm_expires_at, confirmed_at, unsub_token,
              unsubscribed_at, source_page, created_at, updated_at
       FROM maintenance_reminder_subscribers
       WHERE status = 'confirmed'
       ORDER BY datetime(confirmed_at) ASC, id ASC
       LIMIT ?`,
    )
    .bind(limit)
    .all<ReminderSubscriberRow>();
  return results ?? [];
}

async function claimReminderSend(
  db: D1Database,
  subscriberId: number,
  seasonKey: string,
  nowIso: string,
): Promise<boolean> {
  try {
    const result = await db
      .prepare(
        `INSERT INTO maintenance_reminder_sends
           (subscriber_id, season_key, sent_at, emailed)
         VALUES (?, ?, ?, 0)`,
      )
      .bind(subscriberId, seasonKey, nowIso)
      .run();
    return (result.meta.changes ?? 0) > 0;
  } catch {
    // UNIQUE conflict → already claimed/sent for this season.
    return false;
  }
}

async function markReminderEmailed(
  db: D1Database,
  subscriberId: number,
  seasonKey: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE maintenance_reminder_sends
       SET emailed = 1
       WHERE subscriber_id = ? AND season_key = ?`,
    )
    .bind(subscriberId, seasonKey)
    .run();
}

export async function processReminderSubscriber(
  env: ReminderEnv,
  row: ReminderSubscriberRow,
  options: ReminderRunOptions = {},
): Promise<ReminderSendResult> {
  const dryRun = Boolean(options.dryRun);
  const now = parseNow(options.nowIso);
  const nowIso = toIso(now);
  const season = options.forceSeason ?? seasonForDate(now);
  const seasonKey = season
    ? `${now.getUTCFullYear()}-${season}`
    : null;

  try {
    if (!season || !seasonKey) {
      return {
        subscriberId: row.id,
        seasonKey: null,
        outcome: "skipped-not-in-window",
      };
    }
    if (row.status !== "confirmed") {
      return {
        subscriberId: row.id,
        seasonKey,
        outcome: "skipped-not-confirmed",
      };
    }
    if (isLikelyTestOrSpamLead({ email: row.email })) {
      return { subscriberId: row.id, seasonKey, outcome: "skipped-spam" };
    }
    if (!env.RESEND_API_KEY?.trim() && !dryRun) {
      return { subscriberId: row.id, seasonKey, outcome: "skipped-no-resend" };
    }
    if (dryRun) {
      return {
        subscriberId: row.id,
        seasonKey,
        outcome: "dry-run-would-send",
      };
    }

    const claimed = await claimReminderSend(env.DB, row.id, seasonKey, nowIso);
    if (!claimed) {
      return {
        subscriberId: row.id,
        seasonKey,
        outcome: "skipped-already-sent",
      };
    }

    const cityName = row.city_slug
      ? getCityBySlug(row.city_slug)?.name ?? null
      : null;
    const quotePath = buildReminderQuoteHref({
      citySlug: row.city_slug,
      zip: row.zip,
    });
    const unsubUrl = reminderUnsubscribeUrl(row.unsub_token);
    const payload = formatSeasonalReminderEmail({
      season,
      guideUrl: reminderGuideUrl(season),
      quoteUrl: `${SITE_URL}${quotePath}`,
      unsubUrl,
      cityName,
    });

    const emailed = await sendReminderEmail(env, row.email, payload, {
      listUnsubscribeUrl: unsubUrl,
    });
    if (emailed) {
      await markReminderEmailed(env.DB, row.id, seasonKey);
    } else {
      console.warn(
        "maintenance-reminders: claimed but Resend failed",
        row.id,
        row.email,
      );
    }

    return { subscriberId: row.id, seasonKey, outcome: "sent" };
  } catch (err) {
    console.error("maintenance-reminders process failed", row.id, err);
    return {
      subscriberId: row.id,
      seasonKey: seasonKey,
      outcome: "error",
    };
  }
}

/**
 * Cron / admin entry: send seasonal reminders to confirmed subscribers.
 * Outside the spring/fall windows, returns immediately (unless forceSeason).
 */
export async function runMaintenanceReminders(
  env: ReminderEnv,
  options: ReminderRunOptions = {},
): Promise<ReminderRunSummary> {
  const empty = (
    season: ReminderSeason | null,
    seasonKey: string | null,
  ): ReminderRunSummary => ({
    seasonKey,
    season,
    scanned: 0,
    sent: 0,
    skipped: 0,
    errors: 0,
    results: [],
  });

  if (!env.DB) {
    console.warn("maintenance-reminders: DB binding missing; skipping");
    return empty(null, null);
  }

  const now = parseNow(options.nowIso);
  const season = options.forceSeason ?? seasonForDate(now);
  const seasonKey = season
    ? `${now.getUTCFullYear()}-${season}`
    : null;

  if (!season || !seasonKey) {
    return empty(null, null);
  }

  if (!env.RESEND_API_KEY?.trim() && !options.dryRun) {
    console.warn(
      "maintenance-reminders: RESEND_API_KEY missing — skipping sends",
    );
  }

  let candidates: ReminderSubscriberRow[] = [];
  try {
    candidates = await listConfirmedReminderCandidates(env.DB, {
      limit: options.limit,
      seasonKey,
    });
  } catch (err) {
    console.error("maintenance-reminders candidate query failed", err);
    return {
      ...empty(season, seasonKey),
      errors: 1,
    };
  }

  const results: ReminderSendResult[] = [];
  let sent = 0;
  let skipped = 0;
  let errors = 0;

  for (const row of candidates) {
    const result = await processReminderSubscriber(env, row, {
      ...options,
      forceSeason: season,
    });
    results.push(result);
    if (result.outcome === "sent" || result.outcome === "dry-run-would-send") {
      sent += 1;
    } else if (result.outcome === "error") {
      errors += 1;
    } else {
      skipped += 1;
    }
  }

  if (sent > 0 || errors > 0) {
    console.log("maintenance-reminders run", {
      seasonKey,
      scanned: candidates.length,
      sent,
      skipped,
      errors,
      dryRun: Boolean(options.dryRun),
    });
  }

  return {
    seasonKey,
    season,
    scanned: candidates.length,
    sent,
    skipped,
    errors,
    results,
  };
}

export async function loadReminderMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<ReminderMetrics> {
  const counts = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'unsubscribed' THEN 1 ELSE 0 END) AS unsubscribed
       FROM maintenance_reminder_subscribers`,
    )
    .first<{
      confirmed: number | null;
      pending: number | null;
      unsubscribed: number | null;
    }>();

  const quotes = await db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM leads
       WHERE lower(trim(COALESCE(source_page, ''))) = 'reminder'
         AND date(created_at) >= date(?)
         AND date(created_at) <= date(?)`,
    )
    .bind(startDay, endDay)
    .first<{ n: number }>();

  const lastSendRow = await db
    .prepare(
      `SELECT season_key,
              MAX(sent_at) AS sent_at,
              SUM(CASE WHEN emailed = 1 THEN 1 ELSE 0 END) AS emailed,
              COUNT(*) AS claimed
       FROM maintenance_reminder_sends
       GROUP BY season_key
       ORDER BY MAX(sent_at) DESC
       LIMIT 1`,
    )
    .first<{
      season_key: string;
      sent_at: string;
      emailed: number;
      claimed: number;
    }>();

  return {
    confirmed: Number(counts?.confirmed) || 0,
    pending: Number(counts?.pending) || 0,
    unsubscribed: Number(counts?.unsubscribed) || 0,
    reminderQuoteRequests: Number(quotes?.n) || 0,
    lastSend: lastSendRow
      ? {
          seasonKey: lastSendRow.season_key,
          sentAt: lastSendRow.sent_at,
          emailed: Number(lastSendRow.emailed) || 0,
          claimed: Number(lastSendRow.claimed) || 0,
        }
      : null,
  };
}

/** Blog posts that should show the compact reminder signup. */
export function isMaintenanceReminderBlogPost(post: {
  slug: string;
  title?: string;
  category?: string;
  relatedServiceSlugs?: string[];
}): boolean {
  if (post.relatedServiceSlugs?.includes("maintenance")) return true;
  const hay = `${post.slug} ${post.title ?? ""} ${post.category ?? ""}`.toLowerCase();
  return (
    hay.includes("maintenance") ||
    hay.includes("winter") ||
    hay.includes("weatherstripping") ||
    hay.includes("cold-weather") ||
    hay.includes("weather seal")
  );
}
