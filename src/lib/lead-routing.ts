import type { D1Database } from "@cloudflare/workers-types";
import {
  CITIES,
  citySlug,
  getCityBySlug,
  type City,
} from "@/data/cities";
import type { FeaturedPlanId } from "@/data/growth";
import { citySlugForZip, normalizeZip } from "@/data/zipCodes";
import {
  isHealthySubscriptionStatus,
  normalizeSubscriptionStatus,
} from "@/lib/featured-billing";
import { bumpListingStatSafe } from "@/lib/listing-stats";
import {
  companyEligibleForLead,
  getCompanyLeadPreferences,
  loadLeadPreferencesBySlugs,
  type CompanyLeadPreferences,
} from "@/lib/lead-preferences";
import {
  compareResponsivenessTiebreak,
  loadResponsivenessBySlugs,
  type CompanyResponsivenessMetrics,
} from "@/lib/responsiveness";
import {
  isUrgentLeadTiming,
  loadAvailableTodayBySlugs,
  type CompanyAvailableToday,
} from "@/lib/available-today";

/** Max claimed companies notified for an open (no company_slug) lead. */
export const AREA_ROUTE_CAP = 3;

/**
 * Hard ceiling across primary + fallback routings for one lead.
 * Initial area matching uses AREA_ROUTE_CAP; unanswered fallback may add
 * more until this total (skipping companies already on the lead).
 */
export const LEAD_ROUTE_TOTAL_CAP = 4;

export type LeadRouteReason = "direct" | "area" | "retained" | "fallback";

export type LeadRouteRecipient = {
  companyId: number | null;
  companySlug: string;
  companyName: string;
  email: string;
  reason: LeadRouteReason;
  /** True when this company had live available-today at routing time. */
  availableToday?: boolean;
};

/** Candidate row used by pure ranking helpers (also useful in tests). */
export type AreaRouteCandidate = {
  companyId: number;
  companySlug: string;
  companyName: string;
  email: string;
  /** companies.featured flag (directory placement). */
  featured: boolean;
  citySlug: string;
  /** True when company.city_slug matches the lead's resolved city. */
  homeCityMatch: boolean;
  /** Soft service relevance (empty lead service ⇒ true). */
  serviceMatch: boolean;
  stripeSubscriptionStatus: string | null;
  featuredPlan: FeaturedPlanId | null;
  featuredCity: string | null;
  /**
   * Optional responsiveness metrics for tiebreak after Featured / home /
   * service. Missing or low-sample ⇒ neutral (does not beat measured peers).
   */
  responsiveness?: CompanyResponsivenessMetrics | null;
  /**
   * Live same-day / emergency capacity (claimed + until > now). Used as a
   * soft boost for urgent leads after Featured / home / service, before
   * the responsiveness tiebreak.
   */
  availableToday?: boolean;
};

type ClaimedCompanyQueryRow = {
  id: number;
  slug: string;
  name: string;
  featured: number;
  city_slug: string | null;
  notify_email: string | null;
  claim_email: string | null;
  stripe_subscription_status: string | null;
  featured_plan: string | null;
  featured_city: string | null;
  home_match: number;
  services_blob: string | null;
};

function pickEmail(row: {
  notify_email: string | null;
  claim_email: string | null;
}): string | null {
  const notify = row.notify_email?.trim();
  if (notify) return notify;
  const claim = row.claim_email?.trim();
  if (claim) return claim;
  return null;
}

function normalizePlanId(
  plan: string | null | undefined,
): FeaturedPlanId | null {
  const value = (plan ?? "").trim().toLowerCase();
  if (value === "city" || value === "metro" || value === "statewide") {
    return value;
  }
  return null;
}

/**
 * Soft service match — mirrors Find Pros / locationSearch heuristics so
 * directory tags and manage-form service strings both count.
 */
export function leadServiceMatchesCompany(
  leadService: string | null | undefined,
  companyServices: string[] | string | null | undefined,
): boolean {
  const needle = (leadService ?? "").trim().toLowerCase();
  if (!needle || needle === "other") return true;

  const list = Array.isArray(companyServices)
    ? companyServices
    : typeof companyServices === "string"
      ? companyServices.split(/\n|\|/).map((s) => s.trim()).filter(Boolean)
      : [];
  const haystack = list.join(" ").toLowerCase();
  if (!haystack) return false;

  if (needle.includes("spring")) return haystack.includes("spring");
  if (needle.includes("opener")) return haystack.includes("opener");
  if (needle.includes("install")) return haystack.includes("install");
  if (needle.includes("maintenance")) {
    return haystack.includes("maintenance") || haystack.includes("tune");
  }
  if (needle.includes("emergency")) return haystack.includes("emergency");
  if (needle.includes("repair")) return haystack.includes("repair");
  return haystack.includes(needle);
}

/**
 * Featured lead priority: healthy paid sub (active/trialing — not past_due /
 * canceled) AND the Featured plan covers the lead's city.
 *
 * - statewide → any Michigan city
 * - metro → same region as the company's home/featured city, or nearby list
 * - city → lead city matches featured city or company home city
 */
export function featuredPlanCoversLeadCity(input: {
  plan: FeaturedPlanId | null;
  featuredCity: string | null;
  companyCitySlug: string;
  leadCitySlug: string;
  leadCity: City | null;
}): boolean {
  const plan = input.plan;
  if (!plan) return false;
  if (plan === "statewide") return true;

  const leadSlug = input.leadCitySlug.trim();
  if (!leadSlug) return false;

  const featuredSlug = input.featuredCity?.trim()
    ? citySlug(input.featuredCity)
    : "";
  const homeSlug = input.companyCitySlug.trim();

  if (plan === "city") {
    return leadSlug === featuredSlug || leadSlug === homeSlug;
  }

  // metro
  const leadCity = input.leadCity ?? getCityBySlug(leadSlug) ?? null;
  const anchorSlug = featuredSlug || homeSlug;
  const anchor = anchorSlug ? getCityBySlug(anchorSlug) : undefined;
  if (!leadCity || !anchor) {
    // Fall back to exact city match when region data is missing.
    return leadSlug === featuredSlug || leadSlug === homeSlug;
  }
  if (leadCity.region && anchor.region && leadCity.region === anchor.region) {
    return true;
  }
  const nearbySlugs = new Set(
    (anchor.nearby ?? []).map((name) => citySlug(name)),
  );
  nearbySlugs.add(anchor.slug);
  return nearbySlugs.has(leadSlug);
}

/** True when this candidate should sort into the Featured-first tier. */
export function isFeaturedLeadPriority(
  candidate: Pick<
    AreaRouteCandidate,
    | "stripeSubscriptionStatus"
    | "featuredPlan"
    | "featuredCity"
    | "citySlug"
  >,
  leadCitySlug: string,
  leadCity: City | null,
): boolean {
  if (!isHealthySubscriptionStatus(candidate.stripeSubscriptionStatus)) {
    return false;
  }
  return featuredPlanCoversLeadCity({
    plan: candidate.featuredPlan,
    featuredCity: candidate.featuredCity,
    companyCitySlug: candidate.citySlug,
    leadCitySlug,
    leadCity,
  });
}

/**
 * Deterministic ranking among area candidates.
 * Featured (healthy sub + plan covers) → home-city → service match →
 * available-today (urgent leads only) → responsiveness tiebreak → name.
 * Soft service filter: prefer service matches when any exist; otherwise keep all.
 * Cap of AREA_ROUTE_CAP (default 3). Never includes blank emails (caller filters).
 * Never demotes Featured below non-Featured.
 */
export function rankAreaRouteCandidates(
  candidates: AreaRouteCandidate[],
  options: {
    leadCitySlug: string;
    leadCity?: City | null;
    cap?: number;
    excludeSlug?: string | null;
    /** Prefer over excludeSlug when excluding many already-routed companies. */
    excludeSlugs?: ReadonlySet<string> | readonly string[] | null;
    /**
     * When true (urgent / Today-Emergency timing), prefer candidates with
     * live available-today after Featured / home / service.
     */
    preferAvailableToday?: boolean;
  },
): AreaRouteCandidate[] {
  const cap = options.cap ?? AREA_ROUTE_CAP;
  const excludeSlugs = new Set<string>();
  if (options.excludeSlugs) {
    for (const s of options.excludeSlugs) {
      const trimmed = s.trim();
      if (trimmed) excludeSlugs.add(trimmed);
    }
  }
  const excludeSlug = options.excludeSlug?.trim() || null;
  if (excludeSlug) excludeSlugs.add(excludeSlug);
  const leadCitySlug = options.leadCitySlug.trim();
  const leadCity =
    options.leadCity ?? getCityBySlug(leadCitySlug) ?? null;

  const eligible: AreaRouteCandidate[] = [];
  const seenEmails = new Set<string>();
  const seenSlugs = new Set<string>();

  for (const c of candidates) {
    if (excludeSlugs.has(c.companySlug)) continue;
    const email = c.email.trim();
    if (!email) continue;
    const emailKey = email.toLowerCase();
    if (seenEmails.has(emailKey)) continue;
    if (seenSlugs.has(c.companySlug)) continue;
    seenEmails.add(emailKey);
    seenSlugs.add(c.companySlug);
    eligible.push(c);
  }

  const withService = eligible.filter((c) => c.serviceMatch);
  const pool = withService.length > 0 ? withService : eligible;

  const preferAvailableToday = Boolean(options.preferAvailableToday);

  const sorted = [...pool].sort((a, b) => {
    const aFeat = isFeaturedLeadPriority(a, leadCitySlug, leadCity) ? 1 : 0;
    const bFeat = isFeaturedLeadPriority(b, leadCitySlug, leadCity) ? 1 : 0;
    if (aFeat !== bFeat) return bFeat - aFeat;

    const aHome = a.homeCityMatch ? 1 : 0;
    const bHome = b.homeCityMatch ? 1 : 0;
    if (aHome !== bHome) return bHome - aHome;

    const aSvc = a.serviceMatch ? 1 : 0;
    const bSvc = b.serviceMatch ? 1 : 0;
    if (aSvc !== bSvc) return bSvc - aSvc;

    if (preferAvailableToday) {
      const aAvail = a.availableToday ? 1 : 0;
      const bAvail = b.availableToday ? 1 : 0;
      if (aAvail !== bAvail) return bAvail - aAvail;
    }

    const resp = compareResponsivenessTiebreak(
      a.responsiveness,
      b.responsiveness,
    );
    if (resp !== 0) return resp;

    return a.companyName.localeCompare(b.companyName, "en", {
      sensitivity: "base",
    });
  });

  return sorted.slice(0, cap);
}

/**
 * Cities to match when coverage is thin: lead city first, then nearby names,
 * then other cities in the same region (slug + display name pairs).
 */
export function expandLeadCityMatchTargets(leadCity: City): {
  slugs: string[];
  names: string[];
} {
  const slugs = new Set<string>([leadCity.slug]);
  const names = new Set<string>([leadCity.name]);

  for (const nearby of leadCity.nearby ?? []) {
    const trimmed = nearby.trim();
    if (!trimmed) continue;
    names.add(trimmed);
    slugs.add(citySlug(trimmed));
  }

  if (leadCity.region) {
    for (const city of CITIES) {
      if (city.region === leadCity.region) {
        slugs.add(city.slug);
        names.add(city.name);
      }
    }
  }

  return { slugs: [...slugs], names: [...names] };
}

/**
 * Resolve the claim contact email for a company.
 * Prefer companies.notify_email; fall back to latest approved claim_requests.email.
 */
export async function resolveCompanyNotifyEmail(
  db: D1Database,
  companySlug: string,
): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT c.notify_email AS notify_email,
              (
                SELECT cr.email
                FROM claim_requests cr
                WHERE cr.company_slug = c.slug
                  AND cr.status = 'approved'
                  AND cr.email IS NOT NULL
                  AND trim(cr.email) != ''
                ORDER BY datetime(COALESCE(cr.reviewed_at, cr.created_at)) DESC
                LIMIT 1
              ) AS claim_email
       FROM companies c
       WHERE c.slug = ?
       LIMIT 1`,
    )
    .bind(companySlug)
    .first<{ notify_email: string | null; claim_email: string | null }>();

  if (!row) return null;
  return pickEmail(row);
}

/**
 * Direct route: lead targets a specific company_slug that is claimed
 * and has a durable notify email (notify_email or approved claim contact).
 * Respects lead preferences (pause / city / service) when lead context is given.
 */
export async function findDirectRouteRecipient(
  db: D1Database,
  companySlug: string,
  leadContext?: {
    zip?: string | null;
    service?: string | null;
  },
): Promise<LeadRouteRecipient | null> {
  const slug = companySlug.trim();
  if (!slug) return null;

  const row = await db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.claimed, c.notify_email AS notify_email,
              (
                SELECT cr.email
                FROM claim_requests cr
                WHERE cr.company_slug = c.slug
                  AND cr.status = 'approved'
                  AND cr.email IS NOT NULL
                  AND trim(cr.email) != ''
                ORDER BY datetime(COALESCE(cr.reviewed_at, cr.created_at)) DESC
                LIMIT 1
              ) AS claim_email
       FROM companies c
       WHERE c.slug = ?
       LIMIT 1`,
    )
    .bind(slug)
    .first<{
      id: number;
      slug: string;
      name: string;
      claimed: number;
      notify_email: string | null;
      claim_email: string | null;
    }>();

  if (!row || !row.claimed) return null;
  const email = pickEmail(row);
  if (!email) return null;

  // Preference gate: paused / out-of-area / out-of-service ⇒ skip (caller falls
  // through to area matching). Migration missing ⇒ fail open (today's behavior).
  try {
    const prefs = await getCompanyLeadPreferences(db, slug, {
      autoClearExpiredPause: true,
    });
    if (prefs) {
      const zip = leadContext?.zip?.trim() || "";
      const normalized =
        normalizeZip(zip) ?? zip.replace(/\D/g, "").slice(0, 5);
      const leadCitySlug = normalized ? citySlugForZip(normalized) : null;
      const eligibility = companyEligibleForLead(prefs, {
        citySlug: leadCitySlug,
        service: leadContext?.service,
      });
      if (!eligibility.eligible) return null;
    }
  } catch (err) {
    console.error("lead-routing direct preference check failed", err);
  }

  return {
    companyId: row.id,
    companySlug: row.slug,
    companyName: row.name,
    email,
    reason: "direct",
  };
}

function rowToCandidate(
  row: ClaimedCompanyQueryRow,
  leadService: string | null | undefined,
): AreaRouteCandidate | null {
  const email = pickEmail(row);
  if (!email) return null;
  return {
    companyId: row.id,
    companySlug: row.slug,
    companyName: row.name,
    email,
    featured: Boolean(row.featured),
    citySlug: (row.city_slug ?? "").trim(),
    homeCityMatch: Boolean(row.home_match),
    serviceMatch: leadServiceMatchesCompany(leadService, row.services_blob),
    stripeSubscriptionStatus: normalizeSubscriptionStatus(
      row.stripe_subscription_status,
    ),
    featuredPlan: normalizePlanId(row.featured_plan),
    featuredCity: row.featured_city?.trim() || null,
  };
}

/**
 * Area route: claimed companies that serve the lead's city (from ZIP → city map,
 * then companies.city_slug or company_service_areas.area match).
 *
 * Ranking: Featured with a healthy subscription whose plan covers the city
 * first, then home-city matches, then service relevance, then responsiveness
 * (measured peers only), then name (fair). Soft service filter prefers
 * companies listing the requested service. When same-city coverage is thin,
 * expands to nearby / same-region cities.
 *
 * Limitation: service areas are city/metro names, not ZIPs. Matching is only as
 * good as ZIP_TO_CITY_SLUG / ZIP3_TO_CITY_SLUG plus seeded service area strings.
 * Cap recipients to avoid spam. Never routes to unclaimed companies or those
 * without a notify/claim email.
 */
export async function findAreaRouteRecipients(
  db: D1Database,
  zip: string,
  options?: {
    cap?: number;
    excludeSlug?: string | null;
    excludeSlugs?: ReadonlySet<string> | readonly string[] | null;
    service?: string | null;
    /** Override reason stamped on returned recipients (default "area"). */
    reason?: LeadRouteReason;
    /** Prefer available-today claimed pros (urgent timing). */
    preferAvailableToday?: boolean;
    timing?: string | null;
  },
): Promise<LeadRouteRecipient[]> {
  const cap = options?.cap ?? AREA_ROUTE_CAP;
  const excludeSlug = options?.excludeSlug?.trim() || null;
  const excludeSlugs = options?.excludeSlugs ?? null;
  const service = options?.service?.trim() || null;
  const reason = options?.reason ?? "area";
  const preferAvailableToday =
    options?.preferAvailableToday ?? isUrgentLeadTiming(options?.timing);
  const normalized =
    normalizeZip(zip) ?? zip.trim().replace(/\D/g, "").slice(0, 5);
  if (!normalized || normalized.length < 3) return [];

  const leadCitySlug = citySlugForZip(normalized);
  if (!leadCitySlug) return [];

  const leadCity = getCityBySlug(leadCitySlug) ?? null;
  const leadCityName = leadCity?.name ?? leadCitySlug.replace(/-/g, " ");

  const primarySlugs = [leadCitySlug];
  const primaryNames = [leadCityName];

  const candidates = await queryAreaCandidates(db, {
    matchSlugs: primarySlugs,
    matchNames: primaryNames,
    leadCitySlug,
    leadService: service,
  });

  let ranked = rankAreaRouteCandidates(candidates, {
    leadCitySlug,
    leadCity,
    cap,
    excludeSlug,
    excludeSlugs,
    preferAvailableToday,
  });

  // Metro / nearby fallback when same-city claimed coverage is thin.
  if (ranked.length < cap && leadCity) {
    const expanded = expandLeadCityMatchTargets(leadCity);
    const more = await queryAreaCandidates(db, {
      matchSlugs: expanded.slugs,
      matchNames: expanded.names,
      leadCitySlug,
      leadService: service,
    });
    // Prefer already-ranked (exact city) by putting them first in the pool.
    const bySlug = new Map<string, AreaRouteCandidate>();
    for (const c of more) bySlug.set(c.companySlug, c);
    for (const c of candidates) bySlug.set(c.companySlug, c);
    ranked = rankAreaRouteCandidates([...bySlug.values()], {
      leadCitySlug,
      leadCity,
      cap,
      excludeSlug,
      excludeSlugs,
      preferAvailableToday,
    });
  }

  return ranked.map((c) => ({
    companyId: c.companyId,
    companySlug: c.companySlug,
    companyName: c.companyName,
    email: c.email,
    reason,
    availableToday: Boolean(c.availableToday),
  }));
}

async function queryAreaCandidates(
  db: D1Database,
  input: {
    matchSlugs: string[];
    matchNames: string[];
    leadCitySlug: string;
    leadService: string | null;
  },
): Promise<AreaRouteCandidate[]> {
  const slugs = [...new Set(input.matchSlugs.map((s) => s.trim()).filter(Boolean))];
  const names = [
    ...new Set(input.matchNames.map((n) => n.trim()).filter(Boolean)),
  ];
  if (slugs.length === 0 && names.length === 0) return [];

  // Build dynamic IN lists (bounded — metro expansion is dozens, not thousands).
  const slugPlaceholders = slugs.map(() => "?").join(", ") || "NULL";
  const namePlaceholders = names.map(() => "?").join(", ") || "NULL";
  const bindings: Array<string | number> = [];
  bindings.push(input.leadCitySlug);
  for (const s of slugs) bindings.push(s);
  for (const n of names) bindings.push(n.toLowerCase());

  const { results } = await db
    .prepare(
      `SELECT DISTINCT c.id, c.slug, c.name, c.featured,
              c.city_slug AS city_slug,
              c.notify_email AS notify_email,
              c.stripe_subscription_status AS stripe_subscription_status,
              CASE WHEN c.city_slug = ? THEN 1 ELSE 0 END AS home_match,
              (
                SELECT cr.email
                FROM claim_requests cr
                WHERE cr.company_slug = c.slug
                  AND cr.status = 'approved'
                  AND cr.email IS NOT NULL
                  AND trim(cr.email) != ''
                ORDER BY datetime(COALESCE(cr.reviewed_at, cr.created_at)) DESC
                LIMIT 1
              ) AS claim_email,
              (
                SELECT fr.plan
                FROM featured_requests fr
                WHERE fr.company_slug = c.slug
                  AND fr.stripe_customer_id IS NOT NULL
                  AND fr.status IN ('won', 'paid', 'closed')
                ORDER BY datetime(COALESCE(fr.paid_at, fr.created_at)) DESC
                LIMIT 1
              ) AS featured_plan,
              (
                SELECT fr.city
                FROM featured_requests fr
                WHERE fr.company_slug = c.slug
                  AND fr.stripe_customer_id IS NOT NULL
                  AND fr.status IN ('won', 'paid', 'closed')
                ORDER BY datetime(COALESCE(fr.paid_at, fr.created_at)) DESC
                LIMIT 1
              ) AS featured_city,
              (
                SELECT GROUP_CONCAT(cs.service, '|')
                FROM company_services cs
                WHERE cs.company_id = c.id
              ) AS services_blob
       FROM companies c
       LEFT JOIN company_service_areas csa ON csa.company_id = c.id
       WHERE c.claimed = 1
         AND (
           c.city_slug IN (${slugPlaceholders})
           OR lower(csa.area) IN (${namePlaceholders})
         )
       LIMIT 80`,
    )
    .bind(...bindings)
    .all<ClaimedCompanyQueryRow>();

  const out: AreaRouteCandidate[] = [];
  for (const row of results ?? []) {
    const candidate = rowToCandidate(row, input.leadService);
    if (candidate) out.push(candidate);
  }

  // Lead preferences: skip paused / city-limited / service-limited companies.
  // Empty prefs (default) keep current behavior. Fail-open if load fails.
  let filtered = out;
  if (out.length > 0) {
    try {
      const prefsBySlug = await loadLeadPreferencesBySlugs(
        db,
        out.map((c) => c.companySlug),
      );
      filtered = out.filter((c) => {
        const prefs = prefsBySlug[c.companySlug];
        if (!prefs) return true;
        return companyEligibleForLead(prefs, {
          citySlug: input.leadCitySlug,
          service: input.leadService,
        }).eligible;
      });
    } catch (err) {
      console.error("lead-routing preference filter failed", err);
      filtered = out;
    }
  }

  // Attach responsiveness for ranking tiebreak (best-effort; fail-open).
  if (filtered.length > 0) {
    try {
      const bySlug = await loadResponsivenessBySlugs(
        db,
        filtered.map((c) => c.companySlug),
      );
      for (const c of filtered) {
        c.responsiveness = bySlug[c.companySlug] ?? null;
      }
    } catch (err) {
      console.error("lead-routing responsiveness load failed", err);
    }
  }

  // Attach live available-today for urgent-lead preference (best-effort).
  if (filtered.length > 0) {
    try {
      const availBySlug = await loadAvailableTodayBySlugs(
        db,
        filtered.map((c) => c.companySlug),
      );
      for (const c of filtered) {
        const avail: CompanyAvailableToday | undefined =
          availBySlug[c.companySlug];
        c.availableToday = Boolean(avail?.active);
      }
    } catch (err) {
      console.error("lead-routing available-today load failed", err);
    }
  }

  return filtered;
}

/**
 * Prefer shortlisted claimed+eligible companies (homeowner compare tray),
 * then fill remaining slots with area matches. Unclaimed / ineligible
 * shortlist entries are skipped (still recorded on the lead separately).
 *
 * Pure merge helper — kept separate so tests can assert preference order
 * without a D1 binding.
 */
export function mergeShortlistPreferredRecipients(input: {
  preferred: LeadRouteRecipient[];
  area: LeadRouteRecipient[];
  cap?: number;
}): LeadRouteRecipient[] {
  const cap = input.cap ?? AREA_ROUTE_CAP;
  const out: LeadRouteRecipient[] = [];
  const seen = new Set<string>();
  for (const r of input.preferred) {
    const slug = r.companySlug.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(r);
    if (out.length >= cap) return out;
  }
  for (const r of input.area) {
    const slug = r.companySlug.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(r);
    if (out.length >= cap) break;
  }
  return out;
}

export async function resolveLeadRecipients(
  db: D1Database,
  lead: {
    zip: string;
    companySlug?: string | null;
    /** Homeowner compare shortlist (up to 3). Preferred when claimed+eligible. */
    compareSlugs?: readonly string[] | null;
    service?: string | null;
    /** Quote urgency — when urgent, prefer available-today claimed pros. */
    timing?: string | null;
  },
): Promise<LeadRouteRecipient[]> {
  const preferAvailableToday = isUrgentLeadTiming(lead.timing);
  const compareSlugs = (lead.compareSlugs ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  // Deduped shortlist, first-seen order, capped at area route size.
  const uniqueCompare: string[] = [];
  const seenCompare = new Set<string>();
  for (const slug of compareSlugs) {
    if (seenCompare.has(slug)) continue;
    seenCompare.add(slug);
    uniqueCompare.push(slug);
    if (uniqueCompare.length >= AREA_ROUTE_CAP) break;
  }

  if (uniqueCompare.length > 0) {
    const preferred: LeadRouteRecipient[] = [];
    for (const slug of uniqueCompare) {
      const direct = await findDirectRouteRecipient(db, slug, {
        zip: lead.zip,
        service: lead.service,
      });
      if (direct) preferred.push(direct);
    }

    // Stamp available-today on shortlist recipients (best-effort).
    if (preferred.length > 0) {
      try {
        const avail = await loadAvailableTodayBySlugs(
          db,
          preferred.map((r) => r.companySlug),
        );
        for (const r of preferred) {
          r.availableToday = Boolean(avail[r.companySlug]?.active);
        }
      } catch (err) {
        console.error("lead-routing shortlist available-today failed", err);
      }
    }

    if (preferred.length >= AREA_ROUTE_CAP) {
      return preferred.slice(0, AREA_ROUTE_CAP);
    }

    const excludeSlugs = new Set(uniqueCompare);
    const area = await findAreaRouteRecipients(db, lead.zip, {
      cap: AREA_ROUTE_CAP,
      excludeSlugs,
      service: lead.service,
      preferAvailableToday,
      timing: lead.timing,
    });
    return mergeShortlistPreferredRecipients({
      preferred,
      area,
      cap: AREA_ROUTE_CAP,
    });
  }

  const companySlug = lead.companySlug?.trim() || null;

  if (companySlug) {
    const direct = await findDirectRouteRecipient(db, companySlug, {
      zip: lead.zip,
      service: lead.service,
    });
    if (direct) {
      try {
        const avail = await loadAvailableTodayBySlugs(db, [companySlug]);
        direct.availableToday = Boolean(avail[companySlug]?.active);
      } catch (err) {
        console.error("lead-routing direct available-today failed", err);
      }
      return [direct];
    }
    // Targeted company unclaimed / no email / paused / out of prefs: fall
    // through to area matches, excluding the target so we don't double-count.
    return findAreaRouteRecipients(db, lead.zip, {
      excludeSlug: companySlug,
      service: lead.service,
      preferAvailableToday,
      timing: lead.timing,
    });
  }

  return findAreaRouteRecipients(db, lead.zip, {
    service: lead.service,
    preferAvailableToday,
    timing: lead.timing,
  });
}

/**
 * Pure helper for tests: apply lead preferences to an already-built candidate
 * list (same gate as queryAreaCandidates).
 */
export function filterCandidatesByLeadPreferences<
  T extends { companySlug: string },
>(
  candidates: T[],
  prefsBySlug: Record<string, CompanyLeadPreferences | undefined>,
  lead: { citySlug?: string | null; service?: string | null },
  now?: Date,
): T[] {
  return candidates.filter((c) => {
    const prefs = prefsBySlug[c.companySlug];
    if (!prefs) return true;
    return companyEligibleForLead(prefs, lead, now).eligible;
  });
}

/** Convenience: load prefs for one slug and decide eligibility (routing). */
export async function companySlugEligibleForLead(
  db: D1Database,
  companySlug: string,
  lead: { citySlug?: string | null; service?: string | null },
): Promise<boolean> {
  try {
    const prefs = await getCompanyLeadPreferences(db, companySlug);
    if (!prefs) return true;
    return companyEligibleForLead(prefs, lead).eligible;
  } catch (err) {
    console.error("lead-routing eligibility lookup failed", err);
    return true;
  }
}

/** Slugs already recorded for this lead (idempotent re-delivery guard). */
export async function listExistingRoutingSlugs(
  db: D1Database,
  leadId: number,
): Promise<Set<string>> {
  const { results } = await db
    .prepare(
      `SELECT company_slug FROM lead_routings WHERE lead_id = ?`,
    )
    .bind(leadId)
    .all<{ company_slug: string }>();
  return new Set(
    (results ?? [])
      .map((r) => r.company_slug.trim())
      .filter(Boolean),
  );
}

/**
 * Filter recipients that have not yet been recorded for this lead.
 * Pure helper so retries never re-email the same company.
 */
export function filterNewRecipients<T extends { companySlug: string }>(
  recipients: T[],
  alreadyRouted: ReadonlySet<string>,
): T[] {
  return recipients.filter(
    (r) => !alreadyRouted.has(r.companySlug.trim()),
  );
}

export type RoutingOutcome = {
  routedAt: string;
  recipients: Array<LeadRouteRecipient & { emailed: boolean }>;
  summary: string;
  /** How many NEW routing rows were inserted this call. */
  insertedCount: number;
};

export async function persistLeadRouting(
  db: D1Database,
  leadId: number,
  recipients: Array<LeadRouteRecipient & { emailed: boolean }>,
): Promise<RoutingOutcome> {
  const routedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const existing = await listExistingRoutingSlugs(db, leadId);
  const fresh = filterNewRecipients(recipients, existing);

  // Merge existing + new for the summary stamp on leads.routed_to.
  const allForSummary = [
    ...[...existing].map((slug) => ({
      reason: "area" as const,
      companySlug: slug,
      email: "",
      emailed: true,
    })),
    ...fresh,
  ];
  // Prefer the richer summary from this batch's recipients when present.
  const summaryFromBatch = recipients
    .map(
      (r) =>
        `${r.reason}:${r.companySlug}<${r.email}>${r.emailed ? "" : "(failed)"}`,
    )
    .join(", ");
  const summary =
    summaryFromBatch ||
    allForSummary.map((r) => `${r.reason}:${r.companySlug}`).join(", ");

  if (fresh.length === 0) {
    // Still stamp routed_at so admin can see routing ran (incl. zero matches /
    // idempotent retry with nothing new).
    const existingSummary = await db
      .prepare(`SELECT routed_to FROM leads WHERE id = ? LIMIT 1`)
      .bind(leadId)
      .first<{ routed_to: string | null }>();
    await db
      .prepare(`UPDATE leads SET routed_at = ?, routed_to = ? WHERE id = ?`)
      .bind(
        routedAt,
        summaryFromBatch || existingSummary?.routed_to || null,
        leadId,
      )
      .run();
    return {
      routedAt,
      recipients,
      summary: summaryFromBatch || existingSummary?.routed_to || "",
      insertedCount: 0,
    };
  }

  const routedAvailableToday = recipients.some((r) => r.availableToday) ? 1 : 0;

  const statements = [
    db
      .prepare(
        `UPDATE leads
         SET routed_at = ?,
             routed_to = ?,
             routed_available_today = CASE
               WHEN COALESCE(routed_available_today, 0) = 1 THEN 1
               ELSE ?
             END
         WHERE id = ?`,
      )
      .bind(routedAt, summary || null, routedAvailableToday, leadId),
  ];

  for (const r of fresh) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO lead_routings
             (lead_id, company_id, company_slug, email, reason, emailed)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          leadId,
          r.companyId,
          r.companySlug,
          r.email,
          r.reason,
          r.emailed ? 1 : 0,
        ),
    );
  }

  try {
    await db.batch(statements);
  } catch (err) {
    // Migration 0044 may not be applied yet — fall back without the stamp.
    const message = err instanceof Error ? err.message : String(err);
    if (!/routed_available_today/i.test(message)) throw err;
    console.error(
      "lead-routing routed_available_today missing; falling back",
      err,
    );
    const fallback = [
      db
        .prepare(`UPDATE leads SET routed_at = ?, routed_to = ? WHERE id = ?`)
        .bind(routedAt, summary || null, leadId),
      ...fresh.map((r) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO lead_routings
               (lead_id, company_id, company_slug, email, reason, emailed)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            leadId,
            r.companyId,
            r.companySlug,
            r.email,
            r.reason,
            r.emailed ? 1 : 0,
          ),
      ),
    ];
    await db.batch(fallback);
  }
  // Best-effort performance counters — never fail routing on stats errors.
  for (const r of fresh) {
    bumpListingStatSafe(db, r.companySlug, "leads_routed");
  }

  return {
    routedAt,
    recipients,
    summary,
    insertedCount: fresh.length,
  };
}
