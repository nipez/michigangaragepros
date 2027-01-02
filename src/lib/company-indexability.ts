/**
 * Deterministic company-profile index gating for sitemap + robots meta.
 *
 * Rule (build-time / seed data):
 * - Count unique words of company-specific content (about + services + service
 *   area + hours + emergency notes + address + nearby alternatives + city /
 *   cost deep-links). Shared site boilerplate is excluded.
 * - Index when uniqueWords >= MIN_COMPANY_UNIQUE_WORDS (150).
 * - Always index when the profile has photos (logoUrl/photoUrl), is featured,
 *   or live signals say claimed / has reviews / has projects.
 *
 * Claimed status, verified reviews, and projects are normally hydrated from
 * D1 at runtime. Pass them via CompanyIndexSignals when available; seed builds
 * use photo/featured overrides only.
 *
 * See scripts/test-company-indexability.mjs for indexed vs noindexed counts.
 */
import {
  COMPANIES,
  getCompaniesForCity,
  getCompanyAboutDisplay,
  isBoilerplateAbout,
  type Company,
} from "@/data/companies";
import { isCityIndexable } from "@/lib/indexability";

/** Minimum unique content words before a company profile is indexable. */
export const MIN_COMPANY_UNIQUE_WORDS = 150;

/** Phrases stripped before counting (shared directory chrome, not NAP facts). */
const BOILERPLATE_PHRASES = [
  "Michigan Garage Pros is a directory — not a contractor — and does not set prices.",
  "Michigan Garage Pros is a directory",
  "on Michigan Garage Pros",
  "Featured Pros are sponsored placements",
  "Request a Quote",
  "Get a Free Quote",
  "Claim Your Page",
  "CompareAddButton",
] as const;

export type CompanyIndexSignals = {
  /** D1 claimed flag when known at evaluation time. */
  claimed?: boolean;
  /** Approved / visible reviews (not seed placeholder counts). */
  hasReviews?: boolean;
  /** Approved project gallery items. */
  hasProjects?: boolean;
};

export type CompanyIndexDecision = {
  indexable: boolean;
  uniqueWords: number;
  reason:
    | "word_count"
    | "photo"
    | "featured"
    | "claimed"
    | "reviews"
    | "projects"
    | "thin";
  /** Unique content used for the word-count gate (also useful for enrichment UI). */
  uniqueContent: string;
};

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Tokenize for word counting — letters/digits only, lowercased. */
export function countWords(text: string): number {
  const normalized = normalizeWhitespace(text).toLowerCase();
  if (!normalized) return 0;
  const tokens = normalized.match(/[a-z0-9']+/g);
  return tokens?.length ?? 0;
}

function stripBoilerplate(text: string): string {
  let out = text;
  for (const phrase of BOILERPLATE_PHRASES) {
    out = out.split(phrase).join(" ");
  }
  // Drop prospecting boilerplate sentences still present in raw about fields.
  out = out
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !isBoilerplateAbout(sentence))
    .join(" ");
  return normalizeWhitespace(out);
}

/**
 * Company-specific enrichment copy derived only from listing data.
 * Used both for the indexability word count and on-page enrichment.
 */
export function buildCompanyUniqueContent(company: Company): string {
  const cityLabel = company.city.replace(/,?\s*MI$/i, "").trim() || company.city;
  const parts: string[] = [];

  const about = getCompanyAboutDisplay(company);
  if (about) parts.push(about);

  if (company.services.length > 0) {
    parts.push(
      `${company.name} lists these garage door services: ${company.services.join("; ")}. Match those tags to repair, springs, openers, installation, or maintenance before you request a quote.`,
    );
  }

  if (company.serviceArea.length > 0) {
    parts.push(
      `Service area cities named on this listing include ${company.serviceArea.join(", ")}. Confirm your ZIP before waiting on a technician, especially for evening or same-day calls outside ${cityLabel}.`,
    );
  }

  if (company.hours && company.hours.toLowerCase() !== "call for hours") {
    const emergencyNote = company.emergencyHours
      ? ` Emergency note: ${company.emergencyHours}.`
      : "";
    parts.push(
      `Published directory hours for ${company.name}: ${company.hours}.${emergencyNote}`,
    );
  } else if (company.emergencyHours) {
    parts.push(
      `Emergency hours note on this listing: ${company.emergencyHours}.`,
    );
  }

  if (company.emergency) {
    parts.push(
      `This directory profile is flagged for emergency garage door service. Ask about after-hours rates and travel windows when the door is stuck open or a spring has snapped.`,
    );
  }

  if (company.address) {
    parts.push(`Listed address: ${company.address}.`);
  }

  if (company.phone) {
    parts.push(`Listed phone: ${company.phone}.`);
  }

  const nearby = getCompaniesForCity(company.citySlug)
    .filter((c) => c.slug !== company.slug)
    .slice(0, 5);
  if (nearby.length > 0) {
    parts.push(
      `Nearby alternatives also listed for ${cityLabel} include ${nearby.map((n) => n.name).join(", ")}. Compare service tags and coverage before you choose.`,
    );
  }

  if (isCityIndexable(company.citySlug)) {
    parts.push(
      `Browse garage door companies in ${cityLabel} on the city directory hub, or open the ${cityLabel} garage door repair costs and same-day service page when you already know the job type. Spring, opener, and cable repair cost guides help with planning ranges before you call.`,
    );
  } else {
    parts.push(
      `Spring, opener, cable, and statewide garage door repair cost guides help with planning ranges before you call a ${cityLabel}-area company.`,
    );
  }

  return normalizeWhitespace(parts.join(" "));
}

function hasPhotoSignal(company: Company): boolean {
  return Boolean(company.photoUrl || company.logoUrl);
}

/**
 * Shared index decision for company profiles.
 * Prefer live signals when the caller has them; seed builds omit them.
 */
export function getCompanyIndexDecision(
  company: Company,
  signals: CompanyIndexSignals = {},
): CompanyIndexDecision {
  const uniqueContent = buildCompanyUniqueContent(company);
  const uniqueWords = countWords(stripBoilerplate(uniqueContent));

  if (signals.claimed) {
    return {
      indexable: true,
      uniqueWords,
      reason: "claimed",
      uniqueContent,
    };
  }
  if (signals.hasReviews) {
    return {
      indexable: true,
      uniqueWords,
      reason: "reviews",
      uniqueContent,
    };
  }
  if (signals.hasProjects) {
    return {
      indexable: true,
      uniqueWords,
      reason: "projects",
      uniqueContent,
    };
  }
  if (hasPhotoSignal(company)) {
    return {
      indexable: true,
      uniqueWords,
      reason: "photo",
      uniqueContent,
    };
  }
  if (company.featured) {
    return {
      indexable: true,
      uniqueWords,
      reason: "featured",
      uniqueContent,
    };
  }
  if (uniqueWords >= MIN_COMPANY_UNIQUE_WORDS) {
    return {
      indexable: true,
      uniqueWords,
      reason: "word_count",
      uniqueContent,
    };
  }
  return {
    indexable: false,
    uniqueWords,
    reason: "thin",
    uniqueContent,
  };
}

export function isCompanyIndexable(
  company: Company,
  signals: CompanyIndexSignals = {},
): boolean {
  return getCompanyIndexDecision(company, signals).indexable;
}

export function getIndexableCompanies(
  signalsBySlug: Record<string, CompanyIndexSignals> = {},
): Company[] {
  return COMPANIES.filter((c) =>
    isCompanyIndexable(c, signalsBySlug[c.slug] ?? {}),
  );
}

/** Counts for reporting / SEO scripts. */
export function getCompanyIndexabilityStats(
  signalsBySlug: Record<string, CompanyIndexSignals> = {},
) {
  let indexed = 0;
  let noindexed = 0;
  const byReason: Record<string, number> = {};
  for (const company of COMPANIES) {
    const decision = getCompanyIndexDecision(
      company,
      signalsBySlug[company.slug] ?? {},
    );
    byReason[decision.reason] = (byReason[decision.reason] ?? 0) + 1;
    if (decision.indexable) indexed++;
    else noindexed++;
  }
  return {
    threshold: MIN_COMPANY_UNIQUE_WORDS,
    total: COMPANIES.length,
    indexed,
    noindexed,
    byReason,
  };
}
