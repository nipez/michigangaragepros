import type { D1Database } from "@cloudflare/workers-types";
import { getCompanyBySlug } from "@/data/companies";
import type { ReviewSummary } from "@/lib/review";
import {
  isBadgeEligible,
  type ReviewBadgeData,
} from "@/lib/review-badge";

type CompanyRow = {
  slug: string;
  name: string;
  claimed: number;
};

type SummaryRow = {
  avg_rating: number;
  review_count: number;
};

async function loadVisibleReviewSummary(
  db: D1Database,
  slug: string,
): Promise<ReviewSummary> {
  const row = await db
    .prepare(
      `SELECT AVG(rating) AS avg_rating, COUNT(*) AS review_count
       FROM company_reviews
       WHERE status = 'visible' AND company_slug = ?`,
    )
    .bind(slug)
    .first<SummaryRow>();

  const count = Number(row?.review_count) || 0;
  const average =
    count > 0 && row?.avg_rating != null ? Number(row.avg_rating) || 0 : 0;
  return { average, count };
}

/**
 * Resolve badge payload for a public slug.
 * Returns null when the company is unknown.
 * Returns data with claimed=false when the listing exists but is unclaimed
 * (callers should refuse to serve a live embed).
 */
export async function loadReviewBadgeData(
  db: D1Database,
  companySlug: string,
): Promise<ReviewBadgeData | null> {
  const slug = companySlug.trim();
  if (!slug || slug.length > 120) return null;

  const row = await db
    .prepare(
      `SELECT slug, name, claimed FROM companies WHERE slug = ? LIMIT 1`,
    )
    .bind(slug)
    .first<CompanyRow>();

  const seed = getCompanyBySlug(slug);
  if (!row && !seed) return null;

  const claimed = Boolean(row?.claimed);
  const name = (row?.name || seed?.name || slug).trim();
  const summary = await loadVisibleReviewSummary(db, slug);

  return {
    slug: row?.slug || seed!.slug,
    name,
    claimed,
    summary,
  };
}

/** True when we should serve a live SVG / snippet for this payload. */
export function canServeReviewBadge(data: ReviewBadgeData | null): boolean {
  return Boolean(data && isBadgeEligible(data.claimed));
}
