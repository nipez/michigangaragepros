/**
 * Claimed-company specials & offers.
 * Owner-authored from /manage/<token>/; admin-moderated before public.
 * Possession of the manage token is the only company auth.
 */

import type { D1Database } from "@cloudflare/workers-types";
import {
  clientIpFromRequest,
  hashRecoverIp,
} from "@/lib/manage-recover";
import { utcDay } from "@/lib/listing-stats";

export const MAX_ACTIVE_OFFERS = 2;
export const MAX_OFFER_DAYS = 90;
export const MAX_TITLE_LEN = 80;
export const MAX_DETAILS_LEN = 400;
export const MAX_FINE_PRINT_LEN = 240;

export const RATE_LIMIT_WINDOW_HOURS = 1;
export const RATE_LIMIT_PER_COMPANY = 20;
export const RATE_LIMIT_PER_IP = 40;

export const OFFER_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "ended",
] as const;

export type OfferStatus = (typeof OFFER_STATUSES)[number];

export type OfferFields = {
  title: string;
  details: string;
  finePrint: string;
  /** Inclusive UTC end date YYYY-MM-DD. */
  endsOn: string;
};

export type CompanyOffer = OfferFields & {
  id: number;
  companySlug: string;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  reviewNotes: string | null;
  endedAt: string | null;
};

/** Public card / profile shape — no moderation internals. */
export type PublicOffer = {
  id: number;
  companySlug: string;
  title: string;
  details: string;
  finePrint: string;
  endsOn: string;
};

type OfferRow = {
  id: number;
  company_slug: string;
  title: string;
  details: string | null;
  fine_print: string | null;
  ends_on: string;
  status: string;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
  ended_at: string | null;
};

export function isOfferStatus(value: string): value is OfferStatus {
  return (OFFER_STATUSES as readonly string[]).includes(value);
}

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeOfferFields(
  input: Partial<OfferFields> | Record<string, unknown>,
): OfferFields {
  const title =
    typeof input.title === "string" ? collapseWhitespace(input.title) : "";
  const details =
    typeof input.details === "string"
      ? collapseWhitespace(input.details)
      : "";
  const finePrintRaw =
    typeof (input as OfferFields).finePrint === "string"
      ? (input as OfferFields).finePrint
      : typeof (input as { fine_print?: unknown }).fine_print === "string"
        ? ((input as { fine_print: string }).fine_print)
        : "";
  const finePrint = collapseWhitespace(finePrintRaw);
  const endsOnRaw =
    typeof (input as OfferFields).endsOn === "string"
      ? (input as OfferFields).endsOn
      : typeof (input as { ends_on?: unknown }).ends_on === "string"
        ? ((input as { ends_on: string }).ends_on)
        : "";
  const endsOn = endsOnRaw.trim().slice(0, 10);
  return { title, details, finePrint, endsOn };
}

export function isValidEndsOn(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Validate offer fields. `today` is YYYY-MM-DD UTC used as the earliest
 * allowed end date (must be today or later, and within MAX_OFFER_DAYS).
 */
export function validateOfferFields(
  fields: OfferFields,
  today: string = utcDay(),
): string | null {
  if (!fields.title) return "A short offer title is required";
  if (fields.title.length > MAX_TITLE_LEN) {
    return `Title must be ${MAX_TITLE_LEN} characters or fewer`;
  }
  if (fields.details.length > MAX_DETAILS_LEN) {
    return `Details must be ${MAX_DETAILS_LEN} characters or fewer`;
  }
  if (fields.finePrint.length > MAX_FINE_PRINT_LEN) {
    return `Fine print must be ${MAX_FINE_PRINT_LEN} characters or fewer`;
  }
  if (!isValidEndsOn(fields.endsOn)) {
    return "Choose a valid end date";
  }
  if (!isValidEndsOn(today)) {
    return "Unable to validate end date";
  }
  if (fields.endsOn < today) {
    return "End date must be today or later";
  }
  const maxDay = addOfferDays(today, MAX_OFFER_DAYS);
  if (fields.endsOn > maxDay) {
    return `End date must be within ${MAX_OFFER_DAYS} days`;
  }
  return null;
}

export function addOfferDays(day: string, deltaDays: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function maxAllowedEndsOn(today: string = utcDay()): string {
  return addOfferDays(today, MAX_OFFER_DAYS);
}

/**
 * Approved + not ended + ends_on >= today. Expired rows disappear from
 * public surfaces automatically (no cron).
 */
export function isOfferPubliclyLive(
  offer: Pick<CompanyOffer, "status" | "endsOn" | "endedAt">,
  today: string = utcDay(),
): boolean {
  if (offer.status !== "approved") return false;
  if (offer.endedAt) return false;
  if (!isValidEndsOn(offer.endsOn) || !isValidEndsOn(today)) return false;
  return offer.endsOn >= today;
}

/**
 * Counts toward the max-2 cap: pending review, or approved and still
 * unexpired / not ended. Rejected, ended, and expired approved free a slot.
 */
export function countsTowardActiveCap(
  offer: Pick<CompanyOffer, "status" | "endsOn" | "endedAt">,
  today: string = utcDay(),
): boolean {
  if (offer.endedAt) return false;
  if (offer.status === "pending") return true;
  if (offer.status === "approved") {
    return isValidEndsOn(offer.endsOn) && offer.endsOn >= today;
  }
  return false;
}

export function rowToOffer(row: OfferRow): CompanyOffer {
  return {
    id: row.id,
    companySlug: row.company_slug,
    title: row.title,
    details: row.details?.trim() || "",
    finePrint: row.fine_print?.trim() || "",
    endsOn: row.ends_on,
    status: isOfferStatus(row.status) ? row.status : "pending",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewedAt: row.reviewed_at,
    reviewNotes: row.review_notes,
    endedAt: row.ended_at,
  };
}

export function toPublicOffer(offer: CompanyOffer): PublicOffer {
  return {
    id: offer.id,
    companySlug: offer.companySlug,
    title: offer.title,
    details: offer.details,
    finePrint: offer.finePrint,
    endsOn: offer.endsOn,
  };
}

const OFFER_SELECT = `SELECT id, company_slug, title, details, fine_print, ends_on,
       status, created_at, updated_at, reviewed_at, review_notes, ended_at
 FROM company_offers`;

export async function listCompanyOffers(
  db: D1Database,
  companySlug: string,
): Promise<CompanyOffer[]> {
  const slug = companySlug.trim();
  if (!slug) return [];
  const { results } = await db
    .prepare(
      `${OFFER_SELECT}
       WHERE company_slug = ?
       ORDER BY datetime(created_at) DESC
       LIMIT 50`,
    )
    .bind(slug)
    .all<OfferRow>();
  return (results ?? []).map(rowToOffer);
}

export async function getOfferById(
  db: D1Database,
  id: number,
): Promise<CompanyOffer | null> {
  if (!id) return null;
  const row = await db
    .prepare(`${OFFER_SELECT} WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<OfferRow>();
  return row ? rowToOffer(row) : null;
}

export async function countActiveOffers(
  db: D1Database,
  companySlug: string,
  today: string = utcDay(),
  excludeId?: number,
): Promise<number> {
  const offers = await listCompanyOffers(db, companySlug);
  return offers.filter(
    (o) =>
      (excludeId == null || o.id !== excludeId) &&
      countsTowardActiveCap(o, today),
  ).length;
}

export async function listPublicOffersForSlug(
  db: D1Database,
  companySlug: string,
  today: string = utcDay(),
): Promise<PublicOffer[]> {
  const slug = companySlug.trim();
  if (!slug) return [];
  const { results } = await db
    .prepare(
      `${OFFER_SELECT}
       WHERE company_slug = ?
         AND status = 'approved'
         AND ended_at IS NULL
         AND ends_on >= ?
       ORDER BY datetime(updated_at) DESC
       LIMIT ${MAX_ACTIVE_OFFERS}`,
    )
    .bind(slug, today)
    .all<OfferRow>();
  return (results ?? []).map((row) => toPublicOffer(rowToOffer(row)));
}

/**
 * Batch public offers for listing cards. Only returns slugs that have ≥1 live offer.
 */
export async function listPublicOffersBySlugs(
  db: D1Database,
  companySlugs: string[],
  today: string = utcDay(),
): Promise<Record<string, PublicOffer[]>> {
  const unique = [
    ...new Set(companySlugs.map((s) => s.trim()).filter(Boolean)),
  ].slice(0, 100);
  const out: Record<string, PublicOffer[]> = {};
  if (unique.length === 0) return out;

  const placeholders = unique.map(() => "?").join(", ");
  const { results } = await db
    .prepare(
      `${OFFER_SELECT}
       WHERE company_slug IN (${placeholders})
         AND status = 'approved'
         AND ended_at IS NULL
         AND ends_on >= ?
       ORDER BY datetime(updated_at) DESC`,
    )
    .bind(...unique, today)
    .all<OfferRow>();

  for (const row of results ?? []) {
    const offer = toPublicOffer(rowToOffer(row));
    const list = out[offer.companySlug] ?? [];
    if (list.length < MAX_ACTIVE_OFFERS) {
      list.push(offer);
      out[offer.companySlug] = list;
    }
  }
  return out;
}

export async function createCompanyOffer(
  db: D1Database,
  companySlug: string,
  fields: OfferFields,
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const slug = companySlug.trim();
  if (!slug) return { ok: false, error: "Company not found" };

  const today = utcDay();
  const normalized = normalizeOfferFields(fields);
  const error = validateOfferFields(normalized, today);
  if (error) return { ok: false, error };

  const active = await countActiveOffers(db, slug, today);
  if (active >= MAX_ACTIVE_OFFERS) {
    return {
      ok: false,
      error: `You can have up to ${MAX_ACTIVE_OFFERS} active offers. End or wait for one to expire first.`,
    };
  }

  const result = await db
    .prepare(
      `INSERT INTO company_offers (
         company_slug, title, details, fine_print, ends_on, status, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'))`,
    )
    .bind(
      slug,
      normalized.title,
      normalized.details || null,
      normalized.finePrint || null,
      normalized.endsOn,
    )
    .run();

  const id = result.meta.last_row_id;
  if (id == null) return { ok: false, error: "Unable to create offer" };
  return { ok: true, id: Number(id) };
}

export async function updateCompanyOffer(
  db: D1Database,
  companySlug: string,
  offerId: number,
  fields: OfferFields,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const slug = companySlug.trim();
  const existing = await getOfferById(db, offerId);
  if (!existing || existing.companySlug !== slug) {
    return { ok: false, error: "Offer not found" };
  }
  if (existing.status === "ended" || existing.endedAt) {
    return { ok: false, error: "Ended offers cannot be edited" };
  }

  const today = utcDay();
  const normalized = normalizeOfferFields(fields);
  const error = validateOfferFields(normalized, today);
  if (error) return { ok: false, error };

  // Editing always re-queues for moderation (live copy comes down until approve).
  await db
    .prepare(
      `UPDATE company_offers
       SET title = ?,
           details = ?,
           fine_print = ?,
           ends_on = ?,
           status = 'pending',
           updated_at = datetime('now'),
           reviewed_at = NULL,
           review_notes = NULL
       WHERE id = ? AND company_slug = ?`,
    )
    .bind(
      normalized.title,
      normalized.details || null,
      normalized.finePrint || null,
      normalized.endsOn,
      offerId,
      slug,
    )
    .run();

  return { ok: true };
}

export async function endCompanyOffer(
  db: D1Database,
  companySlug: string,
  offerId: number,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const slug = companySlug.trim();
  const existing = await getOfferById(db, offerId);
  if (!existing || existing.companySlug !== slug) {
    return { ok: false, error: "Offer not found" };
  }
  if (existing.status === "ended" || existing.endedAt) {
    return { ok: true };
  }

  await db
    .prepare(
      `UPDATE company_offers
       SET status = 'ended',
           ended_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ? AND company_slug = ?`,
    )
    .bind(offerId, slug)
    .run();

  return { ok: true };
}

export async function setOfferReviewStatus(
  db: D1Database,
  offerId: number,
  status: "pending" | "approved" | "rejected",
  reviewNotes?: string | null,
): Promise<{ ok: true; offer: CompanyOffer } | { ok: false; error: string }> {
  const existing = await getOfferById(db, offerId);
  if (!existing) return { ok: false, error: "Offer not found" };
  if (existing.status === "ended") {
    return { ok: false, error: "Ended offers cannot be reopened here" };
  }

  if (status === "approved") {
    const today = utcDay();
    if (!isValidEndsOn(existing.endsOn) || existing.endsOn < today) {
      return {
        ok: false,
        error: "Cannot approve an offer whose end date has already passed",
      };
    }
    const active = await countActiveOffers(
      db,
      existing.companySlug,
      today,
      existing.id,
    );
    if (active >= MAX_ACTIVE_OFFERS) {
      return {
        ok: false,
        error: `Company already has ${MAX_ACTIVE_OFFERS} live/pending offers`,
      };
    }
  }

  const setReviewed = status === "approved" || status === "rejected";
  const notes =
    typeof reviewNotes === "string"
      ? reviewNotes.trim() || null
      : reviewNotes === null
        ? null
        : undefined;

  if (notes !== undefined) {
    await db
      .prepare(
        setReviewed
          ? `UPDATE company_offers
             SET status = ?, reviewed_at = datetime('now'),
                 review_notes = ?, updated_at = datetime('now')
             WHERE id = ?`
          : `UPDATE company_offers
             SET status = ?, reviewed_at = NULL,
                 review_notes = ?, updated_at = datetime('now')
             WHERE id = ?`,
      )
      .bind(status, notes, offerId)
      .run();
  } else {
    await db
      .prepare(
        setReviewed
          ? `UPDATE company_offers
             SET status = ?, reviewed_at = datetime('now'),
                 updated_at = datetime('now')
             WHERE id = ?`
          : `UPDATE company_offers
             SET status = ?, reviewed_at = NULL,
                 updated_at = datetime('now')
             WHERE id = ?`,
      )
      .bind(status, offerId)
      .run();
  }

  const updated = await getOfferById(db, offerId);
  if (!updated) return { ok: false, error: "Offer not found after update" };
  return { ok: true, offer: updated };
}

export async function listAdminOffers(
  db: D1Database,
  limit = 200,
): Promise<
  Array<
    CompanyOffer & {
      companyName: string | null;
    }
  >
> {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.company_slug, c.name AS company_name,
              o.title, o.details, o.fine_print, o.ends_on, o.status,
              o.created_at, o.updated_at, o.reviewed_at, o.review_notes, o.ended_at
       FROM company_offers o
       LEFT JOIN companies c ON c.slug = o.company_slug
       ORDER BY datetime(o.created_at) DESC
       LIMIT ?`,
    )
    .bind(limit)
    .all<OfferRow & { company_name: string | null }>();

  return (results ?? []).map((row) => ({
    ...rowToOffer(row),
    companyName: row.company_name,
  }));
}

export { clientIpFromRequest };

export async function hashOfferWriteIp(ip: string): Promise<string> {
  return hashRecoverIp(ip);
}

export async function isOfferWriteRateLimited(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<boolean> {
  const windowStart = `-${RATE_LIMIT_WINDOW_HOURS} hours`;
  const [companyCount, ipCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_offer_write_attempts
         WHERE company_slug = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(companySlug, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_offer_write_attempts
         WHERE ip_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(ipHash, windowStart)
      .first<{ n: number }>(),
  ]);
  return (
    (Number(companyCount?.n) || 0) >= RATE_LIMIT_PER_COMPANY ||
    (Number(ipCount?.n) || 0) >= RATE_LIMIT_PER_IP
  );
}

export async function recordOfferWriteAttempt(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO company_offer_write_attempts (company_slug, ip_hash)
       VALUES (?, ?)`,
    )
    .bind(companySlug, ipHash)
    .run();
}

/**
 * Resolve a shown offer for lead attribution. Only accepts an offer that is
 * currently live for the targeted company (or any of the compare shortlist).
 */
export async function resolveShownOfferForLead(
  db: D1Database,
  offerId: number | null | undefined,
  companySlug: string | null | undefined,
  compareSlugs: string[] = [],
  today: string = utcDay(),
): Promise<{ id: number; title: string; companySlug: string } | null> {
  if (!offerId || !Number.isFinite(offerId) || offerId <= 0) return null;
  const offer = await getOfferById(db, Math.floor(offerId));
  if (!offer || !isOfferPubliclyLive(offer, today)) return null;

  const allowed = new Set(
    [companySlug, ...compareSlugs]
      .map((s) => (s ?? "").trim())
      .filter(Boolean),
  );
  if (allowed.size > 0 && !allowed.has(offer.companySlug)) return null;
  return {
    id: offer.id,
    title: offer.title,
    companySlug: offer.companySlug,
  };
}
