import { SITE_NAME, SITE_URL } from "@/data/site";
import type { ReviewSummary } from "@/lib/review";

/** UTM / ref params appended to listing links from the badge. */
export const BADGE_UTM = {
  utm_source: "mgp_badge",
  utm_medium: "referral",
  utm_campaign: "review_badge",
  ref: "badge",
} as const;

export const BADGE_WIDTH = 240;
export const BADGE_HEIGHT = 96;

export type ReviewBadgeData = {
  slug: string;
  name: string;
  claimed: boolean;
  summary: ReviewSummary;
};

export type ReviewBadgeUrls = {
  /** Cacheable SVG image. */
  imageUrl: string;
  /** Click redirect that records a referral + 302s to the listing. */
  clickUrl: string;
  /** Canonical listing with UTM (destination after redirect). */
  listingUrl: string;
  /** Noindex snippet / preview page. */
  snippetUrl: string;
};

/** Escape text for safe inclusion in SVG/XML/HTML attribute/text nodes. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Truncate company names so the badge layout stays readable. */
export function truncateBadgeName(name: string, max = 28): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export function formatBadgeRating(average: number): string {
  if (!Number.isFinite(average) || average <= 0) return "—";
  return (Math.round(average * 10) / 10).toFixed(1);
}

export function formatBadgeReviewCount(count: number): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 1) return "1 review";
  return `${n} reviews`;
}

/**
 * Only claimed listings unlock a live embed. Unclaimed companies get the
 * claim teaser instead — keeps the badge as a claim hook while all ~228
 * listings remain unclaimed.
 */
export function isBadgeEligible(claimed: boolean): boolean {
  return Boolean(claimed);
}

export function buildBadgeUrls(slug: string, siteUrl: string = SITE_URL): ReviewBadgeUrls {
  const clean = slug.trim();
  const base = siteUrl.replace(/\/$/, "");
  const listingParams = new URLSearchParams(BADGE_UTM);
  return {
    imageUrl: `${base}/api/badge/${encodeURIComponent(clean)}/`,
    clickUrl: `${base}/api/badge/${encodeURIComponent(clean)}/go/`,
    listingUrl: `${base}/companies/${encodeURIComponent(clean)}/?${listingParams.toString()}`,
    snippetUrl: `${base}/badge/${encodeURIComponent(clean)}/`,
  };
}

/**
 * Plain HTML snippet companies paste on their own sites.
 * Followable <a> (no rel=nofollow) + cacheable SVG image.
 */
export function buildBadgeHtmlSnippet(
  data: Pick<ReviewBadgeData, "slug" | "name" | "summary">,
  siteUrl: string = SITE_URL,
): string {
  const urls = buildBadgeUrls(data.slug, siteUrl);
  const hasReviews = data.summary.count > 0;
  const ratingLabel = hasReviews
    ? `${formatBadgeRating(data.summary.average)} stars from ${formatBadgeReviewCount(data.summary.count)}`
    : `Listed on ${SITE_NAME}`;
  const alt = escapeXml(`${data.name.trim()} — ${ratingLabel} on ${SITE_NAME}`);
  return [
    `<!-- ${SITE_NAME} review badge -->`,
    `<a href="${urls.clickUrl}" target="_blank" rel="noopener">`,
    `  <img src="${urls.imageUrl}" alt="${alt}" width="${BADGE_WIDTH}" height="${BADGE_HEIGHT}" style="border:0;max-width:100%;height:auto;" />`,
    `</a>`,
  ].join("\n");
}

/** Filled / empty star row for the SVG (unicode ★☆). */
export function badgeStarRow(average: number): string {
  if (!Number.isFinite(average) || average <= 0) {
    return "☆☆☆☆☆";
  }
  const filled = Math.max(0, Math.min(5, Math.round(average)));
  return `${"★".repeat(filled)}${"☆".repeat(5 - filled)}`;
}

/**
 * Render a compact SVG badge. Pure — no DB. Callers gate on claimed.
 * Graceful empty state when review count is 0.
 */
export function renderReviewBadgeSvg(data: ReviewBadgeData): string {
  const name = escapeXml(truncateBadgeName(data.name || "Garage Door Pro"));
  const hasReviews = data.summary.count > 0;
  const rating = formatBadgeRating(data.summary.average);
  const countLabel = escapeXml(formatBadgeReviewCount(data.summary.count));
  const stars = badgeStarRow(hasReviews ? data.summary.average : 0);
  const headline = hasReviews
    ? escapeXml(`${rating} · ${formatBadgeReviewCount(data.summary.count)}`)
    : escapeXml("Find us on Michigan Garage Pros");
  const sub = hasReviews
    ? escapeXml("Verified reviews on Michigan Garage Pros")
    : escapeXml("Michigan garage door directory");

  // Inline LogoMark paths (house + garage door lines) — no external assets.
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${BADGE_WIDTH}" height="${BADGE_HEIGHT}" viewBox="0 0 ${BADGE_WIDTH} ${BADGE_HEIGHT}" role="img" aria-label="${name} on ${escapeXml(SITE_NAME)}">
  <title>${name} — ${headline}</title>
  <defs>
    <linearGradient id="mgpBadgeBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#102a43"/>
      <stop offset="100%" stop-color="#1769aa"/>
    </linearGradient>
  </defs>
  <rect width="${BADGE_WIDTH}" height="${BADGE_HEIGHT}" rx="10" fill="url(#mgpBadgeBg)"/>
  <rect x="1" y="1" width="${BADGE_WIDTH - 2}" height="${BADGE_HEIGHT - 2}" rx="9" fill="none" stroke="#7CC0F4" stroke-opacity="0.35"/>
  <g transform="translate(14 14)">
    <rect width="28" height="28" rx="7" fill="#0b1c2d"/>
    <path d="M5 14.5 14 8l9 6.5V24H5v-9.5Z" fill="none" stroke="#7CC0F4" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M9 16h10M9 19h10M9 22h10" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
  </g>
  <text x="52" y="26" fill="#9ec9ef" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700" letter-spacing="0.6">MICHIGAN GARAGE PROS</text>
  <text x="52" y="46" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700">${name}</text>
  ${
    hasReviews
      ? `<text x="52" y="66" fill="#f5a623" font-family="Arial, Helvetica, sans-serif" font-size="14" letter-spacing="1">${stars}</text>
  <text x="52" y="84" fill="#d7e8f8" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="600">${escapeXml(rating)} · ${countLabel}</text>`
      : `<text x="52" y="68" fill="#d7e8f8" font-family="Arial, Helvetica, sans-serif" font-size="11.5" font-weight="600">${headline}</text>
  <text x="52" y="84" fill="#9ec9ef" font-family="Arial, Helvetica, sans-serif" font-size="10">${sub}</text>`
  }
</svg>`;
}
