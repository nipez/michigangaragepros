/**
 * Instant self-serve claim ownership verification via short-lived email OTP.
 *
 * Methods (when listing data supports them):
 * - auto-email-code: code sent to an email already on file for the listing
 * - domain-match: claimant email domain matches the listing website domain
 *
 * Otherwise callers keep the existing manual admin-review path.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { getCompanyBySlug } from "@/data/companies";

export const CLAIM_VERIFY_METHODS = [
  "auto-email-code",
  "domain-match",
  "manual",
] as const;
export type ClaimVerifyMethod = (typeof CLAIM_VERIFY_METHODS)[number];
export type ClaimAutoVerifyMethod = Exclude<ClaimVerifyMethod, "manual">;

export const CODE_TTL_MINUTES = 15;
export const CODE_MAX_ATTEMPTS = 5;
export const CODE_LENGTH = 6;

export const SEND_RATE_LIMIT_WINDOW_HOURS = 1;
export const SEND_RATE_LIMIT_PER_IP = 5;
export const SEND_RATE_LIMIT_PER_LISTING = 3;
export const SEND_RATE_LIMIT_PER_EMAIL = 3;

/** Freemail / consumer domains that never qualify for domain-match. */
const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "protonmail.com",
  "proton.me",
  "pm.me",
  "mail.com",
  "gmx.com",
  "gmx.net",
  "zoho.com",
  "hey.com",
  "fastmail.com",
]);

export type ListingVerifyContact = {
  website: string | null;
  notifyEmail: string | null;
};

export type ClaimVerifyOption = {
  method: ClaimAutoVerifyMethod;
  /** Full destination address — never return this to the claimant for on-file. */
  targetEmail: string;
  maskedEmail: string;
};

export function isClaimVerifyMethod(value: string): value is ClaimVerifyMethod {
  return (CLAIM_VERIFY_METHODS as readonly string[]).includes(value);
}

export function verificationMethodLabel(
  method: string | null | undefined,
): string {
  switch (method) {
    case "auto-email-code":
      return "Auto email code";
    case "domain-match":
      return "Domain match";
    case "manual":
      return "Manual review";
    default:
      return method?.trim() ? method : "—";
  }
}

export function isClaimAutoVerifyMethod(
  value: string,
): value is ClaimAutoVerifyMethod {
  return value === "auto-email-code" || value === "domain-match";
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailDomain(email: string): string | null {
  const normalized = normalizeEmail(email);
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1) return null;
  const domain = normalized.slice(at + 1).replace(/^\.+|\.+$/g, "");
  return domain || null;
}

/**
 * Extract a comparable hostname from a listing website URL.
 * Strips scheme, path, port, and leading www.
 */
export function websiteHostname(website: string | null | undefined): string | null {
  const raw = (website ?? "").trim();
  if (!raw) return null;
  try {
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const host = new URL(withScheme).hostname.trim().toLowerCase();
    if (!host || host === "localhost") return null;
    return host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function domainsMatch(
  emailDomainValue: string | null | undefined,
  websiteHost: string | null | undefined,
): boolean {
  const emailHost = (emailDomainValue ?? "").trim().toLowerCase().replace(/^www\./, "");
  const siteHost = (websiteHost ?? "").trim().toLowerCase().replace(/^www\./, "");
  if (!emailHost || !siteHost) return false;
  if (PUBLIC_EMAIL_DOMAINS.has(emailHost)) return false;
  return emailHost === siteHost || emailHost.endsWith(`.${siteHost}`) || siteHost.endsWith(`.${emailHost}`);
}

/** Mask for UI — never reveal the full on-file address. */
export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const at = normalized.indexOf("@");
  if (at <= 0) return "***";
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

export function generateVerificationCode(length = CODE_LENGTH): string {
  const digits = length;
  const max = 10 ** digits;
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const n = new DataView(bytes.buffer).getUint32(0, false) % max;
  return String(n).padStart(digits, "0");
}

async function hashValue(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashClaimVerifyEmail(email: string): Promise<string> {
  return hashValue(normalizeEmail(email));
}

export async function hashClaimVerifyIp(ip: string): Promise<string> {
  return hashValue(ip.trim() || "unknown");
}

/** Salt code hash with claim id so identical codes across claims do not collide. */
export async function hashVerificationCode(
  claimId: number,
  code: string,
): Promise<string> {
  return hashValue(`${claimId}:${String(code).trim()}`);
}

export function clientIpFromClaimVerifyRequest(request: Request): string {
  const forwarded =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "";
  return forwarded || "unknown";
}

/**
 * Prefer on-file listing email; else domain-match against listing website.
 * Claimant freemail never unlocks domain-match.
 */
export function resolveClaimVerifyOption(input: {
  listing: ListingVerifyContact;
  claimantEmail: string;
}): ClaimVerifyOption | null {
  const claimant = normalizeEmail(input.claimantEmail);
  if (!claimant) return null;

  const onFile = normalizeEmail(input.listing.notifyEmail ?? "");
  if (onFile) {
    return {
      method: "auto-email-code",
      targetEmail: onFile,
      maskedEmail: maskEmail(onFile),
    };
  }

  const siteHost = websiteHostname(input.listing.website);
  const claimantDomain = emailDomain(claimant);
  if (domainsMatch(claimantDomain, siteHost)) {
    return {
      method: "domain-match",
      targetEmail: claimant,
      maskedEmail: maskEmail(claimant),
    };
  }

  return null;
}

/**
 * Load listing website + notify_email for verification.
 * Seed website is authoritative for directory listings; D1 notify_email
 * covers rare on-file emails (e.g. after a prior claim/revoke).
 */
export async function loadListingVerifyContact(
  db: D1Database,
  companySlug: string,
): Promise<ListingVerifyContact> {
  const slug = companySlug.trim();
  const seed = slug ? getCompanyBySlug(slug) : undefined;

  let notifyEmail: string | null = null;
  let dbWebsite: string | null = null;
  if (slug) {
    try {
      const row = await db
        .prepare(
          `SELECT website, notify_email FROM companies WHERE slug = ? LIMIT 1`,
        )
        .bind(slug)
        .first<{ website: string | null; notify_email: string | null }>();
      notifyEmail = row?.notify_email?.trim() || null;
      dbWebsite = row?.website?.trim() || null;
    } catch (err) {
      console.error("loadListingVerifyContact failed", err);
    }
  }

  return {
    website: seed?.website?.trim() || dbWebsite || null,
    notifyEmail,
  };
}

export async function isClaimVerifySendRateLimited(
  db: D1Database,
  input: { ipHash: string; emailHash: string; companySlug: string },
): Promise<boolean> {
  const windowStart = `-${SEND_RATE_LIMIT_WINDOW_HOURS} hours`;
  const slug = input.companySlug.trim() || null;

  const [ipCount, emailCount, listingCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM claim_verify_send_attempts
         WHERE ip_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(input.ipHash, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM claim_verify_send_attempts
         WHERE email_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(input.emailHash, windowStart)
      .first<{ n: number }>(),
    slug
      ? db
          .prepare(
            `SELECT COUNT(*) AS n FROM claim_verify_send_attempts
             WHERE company_slug = ?
               AND created_at >= datetime('now', ?)`,
          )
          .bind(slug, windowStart)
          .first<{ n: number }>()
      : Promise.resolve({ n: 0 }),
  ]);

  return (
    Number(ipCount?.n ?? 0) >= SEND_RATE_LIMIT_PER_IP ||
    Number(emailCount?.n ?? 0) >= SEND_RATE_LIMIT_PER_EMAIL ||
    Number(listingCount?.n ?? 0) >= SEND_RATE_LIMIT_PER_LISTING
  );
}

export async function recordClaimVerifySendAttempt(
  db: D1Database,
  input: {
    claimId: number | null;
    companySlug: string | null;
    emailHash: string;
    ipHash: string;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO claim_verify_send_attempts (
         claim_id, company_slug, email_hash, ip_hash
       ) VALUES (?, ?, ?, ?)`,
    )
    .bind(
      input.claimId,
      input.companySlug?.trim() || null,
      input.emailHash,
      input.ipHash,
    )
    .run();
}

export type CreatedVerifyCode = {
  code: string;
  expiresAt: string;
  method: ClaimAutoVerifyMethod;
  maskedEmail: string;
  targetEmail: string;
};

/**
 * Invalidate prior unused codes for the claim and insert a fresh hashed OTP.
 */
export async function createClaimVerifyCode(
  db: D1Database,
  input: {
    claimId: number;
    companySlug: string | null;
    option: ClaimVerifyOption;
    ipHash: string | null;
  },
): Promise<CreatedVerifyCode> {
  const code = generateVerificationCode();
  const codeHash = await hashVerificationCode(input.claimId, code);
  const emailHash = await hashClaimVerifyEmail(input.option.targetEmail);
  const expiresAt = new Date(
    Date.now() + CODE_TTL_MINUTES * 60_000,
  )
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  await db
    .prepare(
      `UPDATE claim_verify_codes
       SET used_at = COALESCE(used_at, datetime('now'))
       WHERE claim_id = ?
         AND used_at IS NULL`,
    )
    .bind(input.claimId)
    .run();

  await db
    .prepare(
      `INSERT INTO claim_verify_codes (
         claim_id, company_slug, method, target_email_hash, code_hash,
         attempts, max_attempts, expires_at, ip_hash
       ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    )
    .bind(
      input.claimId,
      input.companySlug?.trim() || null,
      input.option.method,
      emailHash,
      codeHash,
      CODE_MAX_ATTEMPTS,
      expiresAt,
      input.ipHash,
    )
    .run();

  return {
    code,
    expiresAt,
    method: input.option.method,
    maskedEmail: input.option.maskedEmail,
    targetEmail: input.option.targetEmail,
  };
}

export type VerifyCodeResult =
  | { ok: true; method: ClaimAutoVerifyMethod }
  | {
      ok: false;
      error: string;
      status: 400 | 404 | 409 | 429;
    };

/**
 * Consume a single-use OTP. Increments attempts on mismatch; locks after max.
 */
export async function consumeClaimVerifyCode(
  db: D1Database,
  input: { claimId: number; code: string },
): Promise<VerifyCodeResult> {
  const claimId = Number(input.claimId);
  const code = String(input.code ?? "").trim();
  if (!claimId || !/^\d{4,8}$/.test(code)) {
    return { ok: false, error: "Enter the verification code from your email", status: 400 };
  }

  const row = await db
    .prepare(
      `SELECT id, method, code_hash, attempts, max_attempts, expires_at, used_at
       FROM claim_verify_codes
       WHERE claim_id = ?
         AND used_at IS NULL
       ORDER BY datetime(created_at) DESC
       LIMIT 1`,
    )
    .bind(claimId)
    .first<{
      id: number;
      method: string;
      code_hash: string;
      attempts: number;
      max_attempts: number;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row) {
    return {
      ok: false,
      error: "No active verification code. Request a new code.",
      status: 404,
    };
  }

  if (Number(row.attempts) >= Number(row.max_attempts)) {
    return {
      ok: false,
      error: "Too many incorrect attempts. Request a new code.",
      status: 429,
    };
  }

  // Compare as UTC-ish SQLite datetime strings stored without timezone.
  const expired =
    Date.parse(`${row.expires_at.replace(" ", "T")}Z`) <= Date.now();
  if (expired) {
    return {
      ok: false,
      error: "That code has expired. Request a new code.",
      status: 400,
    };
  }

  const codeHash = await hashVerificationCode(claimId, code);
  if (codeHash !== row.code_hash) {
    await db
      .prepare(
        `UPDATE claim_verify_codes
         SET attempts = attempts + 1
         WHERE id = ?`,
      )
      .bind(row.id)
      .run();
    const nextAttempts = Number(row.attempts) + 1;
    if (nextAttempts >= Number(row.max_attempts)) {
      return {
        ok: false,
        error: "Too many incorrect attempts. Request a new code.",
        status: 429,
      };
    }
    return {
      ok: false,
      error: "Incorrect code. Check the email and try again.",
      status: 400,
    };
  }

  if (!isClaimAutoVerifyMethod(row.method)) {
    return { ok: false, error: "Invalid verification method", status: 400 };
  }

  const marked = await db
    .prepare(
      `UPDATE claim_verify_codes
       SET used_at = datetime('now'), attempts = attempts + 1
       WHERE id = ?
         AND used_at IS NULL`,
    )
    .bind(row.id)
    .run();

  if ((marked.meta.changes ?? 0) === 0) {
    return {
      ok: false,
      error: "That code was already used. Request a new code.",
      status: 409,
    };
  }

  return { ok: true, method: row.method };
}
