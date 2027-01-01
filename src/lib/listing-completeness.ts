/**
 * Listing profile completeness score for claimed companies.
 * Pure scoring + optional D1 loaders for manage / digest / admin / public cards.
 * Public directory order may use the score as a soft tie-breaker after Featured
 * and responsiveness — Featured priority is never changed.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { getCompanyBySlug } from "@/data/companies";
import { trustHasAny, type CompanyTrust } from "@/lib/company-trust";
import {
  listingFieldsFromCompany,
  type ListingFields,
} from "@/lib/listing-manage";
import { utcDay } from "@/lib/listing-stats";

/** Minimum trimmed about length to count as filled. */
export const MIN_ABOUT_LENGTH = 40;

/** Claimed listings at or above this score may show a public trust signal. */
export const PUBLIC_STRONG_PROFILE_THRESHOLD = 80;

export type CompletenessItemId =
  | "about"
  | "phone"
  | "website"
  | "services"
  | "serviceAreas"
  | "hours"
  | "logo"
  | "photo"
  | "trust"
  | "review"
  | "notifyEmail"
  | "activeOffer"
  | "approvedProject"
  | "badgeInstalled";

export type CompletenessInput = {
  about: string;
  phone: string;
  website: string;
  services: readonly string[];
  serviceAreas: readonly string[];
  hours: string;
  hasLogo: boolean;
  hasPhoto: boolean;
  hasTrust: boolean;
  /** Visible reviews on the listing. */
  approvedReviewCount: number;
  /** Lifetime review-request link visits (listing_stats_daily). */
  reviewLinkVisits: number;
  notifyEmail: string | null | undefined;
  /** Approved, unexpired special / offer. */
  hasActiveOffer: boolean;
  /** At least one admin-approved recent project. */
  hasApprovedProject: boolean;
  /** Lifetime review-badge impressions (badge_stats_daily). */
  badgeImpressions: number;
};

export type CompletenessChecklistItem = {
  id: CompletenessItemId;
  label: string;
  /** Short imperative for checklists / digest. */
  action: string;
  weight: number;
  /** Manage-page section hash (without #). */
  sectionId: string;
  filled: boolean;
};

export type ListingCompleteness = {
  /** 0–100 integer. */
  score: number;
  maxScore: 100;
  filledWeight: number;
  missingWeight: number;
  items: CompletenessChecklistItem[];
  /** Missing items, highest weight first. */
  missing: CompletenessChecklistItem[];
  complete: boolean;
};

type ItemDef = {
  id: CompletenessItemId;
  label: string;
  action: string;
  weight: number;
  sectionId: string;
  isFilled: (input: CompletenessInput) => boolean;
};

/**
 * Weighted checklist. Weights sum to 100.
 * Review counts when a visible review exists OR the review-request link was used.
 */
export const COMPLETENESS_ITEM_DEFS: readonly ItemDef[] = [
  {
    id: "about",
    label: "About / description",
    action: "Add a company description homeowners can read",
    weight: 12,
    sectionId: "details-about",
    isFilled: (i) => i.about.trim().length >= MIN_ABOUT_LENGTH,
  },
  {
    id: "phone",
    label: "Phone number",
    action: "Add a primary phone number",
    weight: 10,
    sectionId: "details-phone",
    isFilled: (i) => i.phone.trim().length > 0,
  },
  {
    id: "logo",
    label: "Logo",
    action: "Upload your company logo",
    weight: 10,
    sectionId: "media",
    isFilled: (i) => i.hasLogo,
  },
  {
    id: "trust",
    label: "Trust credentials",
    action: "Add licensed, insured, or other trust credentials",
    weight: 10,
    sectionId: "trust",
    isFilled: (i) => i.hasTrust,
  },
  {
    id: "review",
    label: "Customer review or request sent",
    action: "Collect a review or share your review request link",
    weight: 10,
    sectionId: "review-link",
    isFilled: (i) => i.approvedReviewCount > 0 || i.reviewLinkVisits > 0,
  },
  {
    id: "services",
    label: "Services",
    action: "List the services you offer",
    weight: 8,
    sectionId: "details-services",
    isFilled: (i) => i.services.some((s) => s.trim().length > 0),
  },
  {
    id: "serviceAreas",
    label: "Service areas",
    action: "Add the cities / areas you serve",
    weight: 8,
    sectionId: "details-service-areas",
    isFilled: (i) => i.serviceAreas.some((a) => a.trim().length > 0),
  },
  {
    id: "photo",
    label: "Profile photo",
    action: "Upload a profile photo",
    weight: 8,
    sectionId: "media",
    isFilled: (i) => i.hasPhoto,
  },
  {
    id: "approvedProject",
    label: "Approved project photo",
    action: "Add a recent project with photos for review",
    weight: 5,
    sectionId: "projects",
    isFilled: (i) => i.hasApprovedProject,
  },
  {
    id: "website",
    label: "Website",
    action: "Add your website URL",
    weight: 4,
    sectionId: "details-website",
    isFilled: (i) => i.website.trim().length > 0,
  },
  {
    id: "activeOffer",
    label: "Active special / offer",
    action: "Publish an approved special or offer",
    weight: 4,
    sectionId: "offers",
    isFilled: (i) => i.hasActiveOffer,
  },
  {
    id: "hours",
    label: "Business hours",
    action: "Add your business hours",
    weight: 4,
    sectionId: "details-hours",
    isFilled: (i) => i.hours.trim().length > 0,
  },
  {
    id: "badgeInstalled",
    label: "Review badge installed",
    action: "Install the review badge on your site",
    weight: 4,
    sectionId: "review-badge",
    isFilled: (i) => i.badgeImpressions > 0,
  },
  {
    id: "notifyEmail",
    label: "Notification email",
    action: "Set a notification email for leads and digests",
    weight: 3,
    sectionId: "notify-email",
    isFilled: (i) => Boolean((i.notifyEmail ?? "").trim()),
  },
] as const;

/** Sanity: weights must total 100. */
const WEIGHT_SUM = COMPLETENESS_ITEM_DEFS.reduce((s, d) => s + d.weight, 0);
if (WEIGHT_SUM !== 100) {
  throw new Error(
    `listing-completeness weights must sum to 100 (got ${WEIGHT_SUM})`,
  );
}

export function emptyCompletenessInput(): CompletenessInput {
  return {
    about: "",
    phone: "",
    website: "",
    services: [],
    serviceAreas: [],
    hours: "",
    hasLogo: false,
    hasPhoto: false,
    hasTrust: false,
    approvedReviewCount: 0,
    reviewLinkVisits: 0,
    notifyEmail: null,
    hasActiveOffer: false,
    hasApprovedProject: false,
    badgeImpressions: 0,
  };
}

/**
 * Build scoring input from manage-page live state (form + media + trust + stats).
 */
export function completenessInputFromManageState(state: {
  fields: Pick<
    ListingFields,
    "about" | "phone" | "website" | "hours" | "services" | "serviceArea"
  >;
  hasLogo: boolean;
  hasPhoto: boolean;
  trust: CompanyTrust;
  approvedReviewCount: number;
  reviewLinkVisits: number;
  notifyEmail: string | null | undefined;
  hasActiveOffer?: boolean;
  hasApprovedProject?: boolean;
  badgeImpressions?: number;
}): CompletenessInput {
  return {
    about: state.fields.about ?? "",
    phone: state.fields.phone ?? "",
    website: state.fields.website ?? "",
    services: state.fields.services ?? [],
    serviceAreas: state.fields.serviceArea ?? [],
    hours: state.fields.hours ?? "",
    hasLogo: Boolean(state.hasLogo),
    hasPhoto: Boolean(state.hasPhoto),
    hasTrust: trustHasAny(state.trust),
    approvedReviewCount: Math.max(0, Number(state.approvedReviewCount) || 0),
    reviewLinkVisits: Math.max(0, Number(state.reviewLinkVisits) || 0),
    notifyEmail: state.notifyEmail,
    hasActiveOffer: Boolean(state.hasActiveOffer),
    hasApprovedProject: Boolean(state.hasApprovedProject),
    badgeImpressions: Math.max(0, Number(state.badgeImpressions) || 0),
  };
}

/** Compute 0–100 score + ordered missing checklist. */
export function computeListingCompleteness(
  input: CompletenessInput,
): ListingCompleteness {
  const items: CompletenessChecklistItem[] = COMPLETENESS_ITEM_DEFS.map(
    (def) => ({
      id: def.id,
      label: def.label,
      action: def.action,
      weight: def.weight,
      sectionId: def.sectionId,
      filled: def.isFilled(input),
    }),
  );

  const filledWeight = items
    .filter((i) => i.filled)
    .reduce((s, i) => s + i.weight, 0);
  const missing = items
    .filter((i) => !i.filled)
    .slice()
    .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  const missingWeight = 100 - filledWeight;
  const score = Math.max(0, Math.min(100, Math.round(filledWeight)));

  return {
    score,
    maxScore: 100,
    filledWeight,
    missingWeight,
    items,
    missing,
    complete: missing.length === 0,
  };
}

/**
 * Honest public trust label for claimed listings.
 * "Complete profile" only at 100%; "Strong profile" at >= threshold.
 */
export function publicCompletenessLabel(
  result: Pick<ListingCompleteness, "score" | "complete">,
  threshold: number = PUBLIC_STRONG_PROFILE_THRESHOLD,
): string | null {
  if (result.complete || result.score >= 100) return "Complete profile";
  if (result.score >= threshold) return "Strong profile";
  return null;
}

/** Top N missing items (already weight-sorted). */
export function topMissingCompletenessItems(
  result: ListingCompleteness,
  limit = 2,
): CompletenessChecklistItem[] {
  const n = Math.max(0, Math.floor(limit));
  return result.missing.slice(0, n);
}

/** Compact admin label, e.g. "72% · missing logo, trust". */
export function formatCompletenessAdminSummary(
  result: ListingCompleteness,
  missingLimit = 2,
): string {
  if (result.complete) return "100% · complete";
  const tops = topMissingCompletenessItems(result, missingLimit)
    .map((m) => m.label.toLowerCase())
    .join(", ");
  return tops ? `${result.score}% · missing ${tops}` : `${result.score}%`;
}

export type CompletenessBucket = {
  key: string;
  label: string;
  min: number;
  max: number;
  count: number;
};

export type CompletenessDistribution = {
  claimedScored: number;
  averageScore: number | null;
  completeCount: number;
  strongCount: number;
  buckets: CompletenessBucket[];
  /** Most common missing checklist items across claimed pros. */
  topMissing: Array<{ id: CompletenessItemId; label: string; count: number }>;
  /** Lowest-scoring claimed companies (for admin drill-down). */
  lowest: Array<{
    slug: string;
    score: number;
    summary: string;
  }>;
};

const DISTRIBUTION_BUCKETS: ReadonlyArray<
  Omit<CompletenessBucket, "count">
> = [
  { key: "0-24", label: "0–24%", min: 0, max: 24 },
  { key: "25-49", label: "25–49%", min: 25, max: 49 },
  { key: "50-79", label: "50–79%", min: 50, max: 79 },
  { key: "80-99", label: "80–99%", min: 80, max: 99 },
  { key: "100", label: "100%", min: 100, max: 100 },
];

/** Pure helper: build distribution from already-scored claimed companies. */
export function buildCompletenessDistribution(
  scored: Array<{ slug: string; result: ListingCompleteness }>,
  lowestLimit = 15,
): CompletenessDistribution {
  const buckets: CompletenessBucket[] = DISTRIBUTION_BUCKETS.map((b) => ({
    ...b,
    count: 0,
  }));
  const missingCounts = new Map<
    CompletenessItemId,
    { label: string; count: number }
  >();
  let sum = 0;
  let completeCount = 0;
  let strongCount = 0;

  for (const { result } of scored) {
    sum += result.score;
    if (result.complete) completeCount += 1;
    if (result.score >= PUBLIC_STRONG_PROFILE_THRESHOLD) strongCount += 1;
    const bucket = buckets.find(
      (b) => result.score >= b.min && result.score <= b.max,
    );
    if (bucket) bucket.count += 1;
    for (const item of result.missing) {
      const prev = missingCounts.get(item.id);
      if (prev) prev.count += 1;
      else missingCounts.set(item.id, { label: item.label, count: 1 });
    }
  }

  const topMissing = [...missingCounts.entries()]
    .map(([id, v]) => ({ id, label: v.label, count: v.count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, 8);

  const lowest = scored
    .slice()
    .sort(
      (a, b) =>
        a.result.score - b.result.score || a.slug.localeCompare(b.slug),
    )
    .slice(0, Math.max(0, lowestLimit))
    .map(({ slug, result }) => ({
      slug,
      score: result.score,
      summary: formatCompletenessAdminSummary(result, 2),
    }));

  return {
    claimedScored: scored.length,
    averageScore:
      scored.length === 0 ? null : Math.round((sum / scored.length) * 10) / 10,
    completeCount,
    strongCount,
    buckets,
    topMissing,
    lowest,
  };
}

function mergeFieldsWithSeed(
  slug: string,
  live: {
    about: string;
    phone: string;
    website: string;
    hours: string;
    services: string[];
    serviceAreas: string[];
  },
): CompletenessInput {
  const seed = getCompanyBySlug(slug);
  if (!seed) {
    return {
      ...emptyCompletenessInput(),
      about: live.about,
      phone: live.phone,
      website: live.website,
      hours: live.hours,
      services: live.services,
      serviceAreas: live.serviceAreas,
    };
  }
  const seedFields = listingFieldsFromCompany(seed);
  return {
    ...emptyCompletenessInput(),
    about: live.about.trim() || seedFields.about,
    phone: live.phone.trim() || seedFields.phone,
    website: live.website.trim() || seedFields.website,
    hours: live.hours.trim() || seedFields.hours,
    services: live.services.length ? live.services : seedFields.services,
    serviceAreas: live.serviceAreas.length
      ? live.serviceAreas
      : seedFields.serviceArea,
  };
}

type CompanyCompletenessRow = {
  id: number;
  slug: string;
  about: string | null;
  phone: string | null;
  website: string | null;
  hours: string | null;
  logo_key: string | null;
  photo_key: string | null;
  notify_email: string | null;
  trust_licensed: number | null;
  trust_license_number: string | null;
  trust_insured: number | null;
  trust_bonded: number | null;
  trust_family_owned: number | null;
  trust_years_in_business: number | null;
};

function trustFromCompletenessRow(row: CompanyCompletenessRow): CompanyTrust {
  return {
    licensed: Boolean(row.trust_licensed),
    licenseNumber: row.trust_license_number?.trim() || null,
    insured: Boolean(row.trust_insured),
    bonded: Boolean(row.trust_bonded),
    familyOwned: Boolean(row.trust_family_owned),
    yearsInBusiness:
      row.trust_years_in_business === null ||
      row.trust_years_in_business === undefined
        ? null
        : Number(row.trust_years_in_business),
    updatedAt: null,
  };
}

async function loadServicesAndAreasByCompanyIds(
  db: D1Database,
  companyIds: number[],
): Promise<Map<number, { services: string[]; serviceAreas: string[] }>> {
  const out = new Map<number, { services: string[]; serviceAreas: string[] }>();
  for (const id of companyIds) {
    out.set(id, { services: [], serviceAreas: [] });
  }
  if (companyIds.length === 0) return out;

  const placeholders = companyIds.map(() => "?").join(",");
  const [servicesRes, areasRes] = await Promise.all([
    db
      .prepare(
        `SELECT company_id, service FROM company_services
         WHERE company_id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .bind(...companyIds)
      .all<{ company_id: number; service: string }>(),
    db
      .prepare(
        `SELECT company_id, area FROM company_service_areas
         WHERE company_id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .bind(...companyIds)
      .all<{ company_id: number; area: string }>(),
  ]);

  for (const row of servicesRes.results ?? []) {
    const entry = out.get(row.company_id);
    if (entry) entry.services.push(row.service);
  }
  for (const row of areasRes.results ?? []) {
    const entry = out.get(row.company_id);
    if (entry) entry.serviceAreas.push(row.area);
  }
  return out;
}

async function loadReviewCountsBySlugs(
  db: D1Database,
  slugs: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `SELECT company_slug, COUNT(*) AS n
       FROM company_reviews
       WHERE company_slug IN (${placeholders}) AND status = 'visible'
       GROUP BY company_slug`,
    )
    .bind(...slugs)
    .all<{ company_slug: string; n: number }>();
  for (const row of results ?? []) {
    out.set(row.company_slug, Number(row.n) || 0);
  }
  return out;
}

async function loadReviewLinkVisitsBySlugs(
  db: D1Database,
  slugs: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  try {
    const { results } = await db
      .prepare(
        `SELECT company_slug, COALESCE(SUM(review_link_visits), 0) AS n
         FROM listing_stats_daily
         WHERE company_slug IN (${placeholders})
         GROUP BY company_slug`,
      )
      .bind(...slugs)
      .all<{ company_slug: string; n: number }>();
    for (const row of results ?? []) {
      out.set(row.company_slug, Number(row.n) || 0);
    }
  } catch (err) {
    // Stats table may be missing on older DBs — treat as zero visits.
    console.error("listing-completeness review_link_visits load failed", err);
  }
  return out;
}

async function loadBadgeImpressionsBySlugs(
  db: D1Database,
  slugs: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  try {
    const { results } = await db
      .prepare(
        `SELECT company_slug, COALESCE(SUM(impressions), 0) AS n
         FROM badge_stats_daily
         WHERE company_slug IN (${placeholders})
         GROUP BY company_slug`,
      )
      .bind(...slugs)
      .all<{ company_slug: string; n: number }>();
    for (const row of results ?? []) {
      out.set(row.company_slug, Number(row.n) || 0);
    }
  } catch (err) {
    console.error("listing-completeness badge impressions load failed", err);
  }
  return out;
}

async function loadActiveOfferSlugs(
  db: D1Database,
  slugs: string[],
  today: string = utcDay(),
): Promise<Set<string>> {
  const out = new Set<string>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  try {
    const { results } = await db
      .prepare(
        `SELECT DISTINCT company_slug
         FROM company_offers
         WHERE company_slug IN (${placeholders})
           AND status = 'approved'
           AND ended_at IS NULL
           AND ends_on >= ?`,
      )
      .bind(...slugs, today)
      .all<{ company_slug: string }>();
    for (const row of results ?? []) {
      if (row.company_slug?.trim()) out.add(row.company_slug.trim());
    }
  } catch (err) {
    console.error("listing-completeness active offers load failed", err);
  }
  return out;
}

async function loadApprovedProjectSlugs(
  db: D1Database,
  slugs: string[],
): Promise<Set<string>> {
  const out = new Set<string>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  try {
    const { results } = await db
      .prepare(
        `SELECT DISTINCT company_slug
         FROM company_projects
         WHERE company_slug IN (${placeholders})
           AND status = 'approved'
           AND (before_key IS NOT NULL OR after_key IS NOT NULL)`,
      )
      .bind(...slugs)
      .all<{ company_slug: string }>();
    for (const row of results ?? []) {
      if (row.company_slug?.trim()) out.add(row.company_slug.trim());
    }
  } catch (err) {
    console.error("listing-completeness approved projects load failed", err);
  }
  return out;
}

/**
 * Load completeness inputs for many company slugs (admin / digest / public).
 * Merges D1 live fields with seed data the same way the manage page does.
 */
export async function loadCompletenessInputsBySlugs(
  db: D1Database,
  slugs: string[],
): Promise<Record<string, CompletenessInput>> {
  const unique = [
    ...new Set(
      slugs
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 200),
    ),
  ];
  if (unique.length === 0) return {};

  const placeholders = unique.map(() => "?").join(",");
  let rows: CompanyCompletenessRow[] = [];
  try {
    const res = await db
      .prepare(
        `SELECT id, slug, about, phone, website, hours,
                logo_key, photo_key, notify_email,
                trust_licensed, trust_license_number, trust_insured,
                trust_bonded, trust_family_owned, trust_years_in_business
         FROM companies
         WHERE slug IN (${placeholders})`,
      )
      .bind(...unique)
      .all<CompanyCompletenessRow>();
    rows = res.results ?? [];
  } catch (err) {
    // Fallback without trust / media columns if migrations lag.
    console.error("listing-completeness company load failed; falling back", err);
    try {
      const res = await db
        .prepare(
          `SELECT id, slug, about, phone, website, hours, notify_email
           FROM companies
           WHERE slug IN (${placeholders})`,
        )
        .bind(...unique)
        .all<{
          id: number;
          slug: string;
          about: string | null;
          phone: string | null;
          website: string | null;
          hours: string | null;
          notify_email: string | null;
        }>();
      rows = (res.results ?? []).map((r) => ({
        ...r,
        logo_key: null,
        photo_key: null,
        trust_licensed: null,
        trust_license_number: null,
        trust_insured: null,
        trust_bonded: null,
        trust_family_owned: null,
        trust_years_in_business: null,
      }));
    } catch (err2) {
      console.error("listing-completeness company fallback failed", err2);
      return {};
    }
  }

  const ids = rows.map((r) => r.id);
  const rowSlugs = rows.map((r) => r.slug);
  const [
    related,
    reviewCounts,
    linkVisits,
    badgeImpressions,
    activeOffers,
    approvedProjects,
  ] = await Promise.all([
    loadServicesAndAreasByCompanyIds(db, ids),
    loadReviewCountsBySlugs(db, rowSlugs),
    loadReviewLinkVisitsBySlugs(db, rowSlugs),
    loadBadgeImpressionsBySlugs(db, rowSlugs),
    loadActiveOfferSlugs(db, rowSlugs),
    loadApprovedProjectSlugs(db, rowSlugs),
  ]);

  const out: Record<string, CompletenessInput> = {};
  for (const row of rows) {
    const lists = related.get(row.id) ?? {
      services: [],
      serviceAreas: [],
    };
    const merged = mergeFieldsWithSeed(row.slug, {
      about: row.about ?? "",
      phone: row.phone ?? "",
      website: row.website ?? "",
      hours: row.hours ?? "",
      services: lists.services,
      serviceAreas: lists.serviceAreas,
    });
    const trust = trustFromCompletenessRow(row);
    out[row.slug] = {
      ...merged,
      hasLogo: Boolean(row.logo_key?.trim()),
      hasPhoto: Boolean(row.photo_key?.trim()),
      hasTrust: trustHasAny(trust),
      approvedReviewCount: reviewCounts.get(row.slug) ?? 0,
      reviewLinkVisits: linkVisits.get(row.slug) ?? 0,
      notifyEmail: row.notify_email?.trim() || null,
      hasActiveOffer: activeOffers.has(row.slug),
      hasApprovedProject: approvedProjects.has(row.slug),
      badgeImpressions: badgeImpressions.get(row.slug) ?? 0,
    };
  }
  return out;
}

/** Load + score one company (weekly digest). */
export async function loadListingCompleteness(
  db: D1Database,
  slug: string,
): Promise<ListingCompleteness | null> {
  const trimmed = slug.trim();
  if (!trimmed) return null;
  const map = await loadCompletenessInputsBySlugs(db, [trimmed]);
  const input = map[trimmed];
  if (!input) return null;
  return computeListingCompleteness(input);
}

/**
 * Score many claimed companies and return a distribution for admin metrics.
 */
export async function loadCompletenessDistribution(
  db: D1Database,
): Promise<CompletenessDistribution> {
  let slugs: string[] = [];
  try {
    const { results } = await db
      .prepare(
        `SELECT slug FROM companies
         WHERE COALESCE(claimed, 0) = 1
         ORDER BY slug ASC
         LIMIT 200`,
      )
      .all<{ slug: string }>();
    slugs = (results ?? []).map((r) => r.slug.trim()).filter(Boolean);
  } catch (err) {
    console.error("listing-completeness claimed slug load failed", err);
    return buildCompletenessDistribution([]);
  }

  const inputs = await loadCompletenessInputsBySlugs(db, slugs);
  const scored = slugs
    .filter((slug) => inputs[slug])
    .map((slug) => ({
      slug,
      result: computeListingCompleteness(inputs[slug]!),
    }));
  return buildCompletenessDistribution(scored);
}
