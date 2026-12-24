"use client";

import { useEffect, useMemo, useState } from "react";
import type { Company } from "@/data/companies";
import { fairShuffleCompanies } from "@/lib/companyOrder";
import {
  buildQuoteHref,
  type QuoteLinkParams,
  type QuoteSourcePage,
} from "@/lib/quote-links";
import { useCompanyAvailableTodayBadges } from "@/hooks/useCompanyAvailableToday";
import { useCompanyCompletenessBadges } from "@/hooks/useCompanyCompleteness";
import { useCompanyMedia } from "@/hooks/useCompanyMedia";
import { useCompanyOffers } from "@/hooks/useCompanyOffers";
import { useCompanyResponsivenessBadges } from "@/hooks/useCompanyResponsiveness";
import { useCompanyReviewSummaries } from "@/hooks/useCompanyReviewSummaries";
import { useCompanyTrust } from "@/hooks/useCompanyTrust";
import { BeFeaturedCard, CompanyCard } from "./CompanyCard";

export type QuoteContext = {
  city?: string;
  cityName?: string;
  service?: string;
  zip?: string;
  source?: QuoteSourcePage;
};

type ShuffledCompanyGridProps = {
  companies: Company[];
  cityName?: string;
  /** Serializable page context — preferred over quoteHref functions from RSC. */
  quoteContext?: QuoteContext;
  /** Static href for every card, or a client-only builder. */
  quoteHref?: string | ((company: Company) => string);
  className?: string;
  /**
   * Keep the incoming company order (e.g. ZIP finder distance ranking).
   * Skips Featured-pin shuffle / soft score reorder.
   */
  preserveOrder?: boolean;
  /** Optional miles-from-origin map keyed by company slug (ZIP finder). */
  distanceBySlug?: Record<string, number>;
};

function hrefForCompany(
  company: Company,
  quoteContext: QuoteContext | undefined,
  quoteHref: string | ((company: Company) => string) | undefined,
): string | undefined {
  if (typeof quoteHref === "function") return quoteHref(company);
  if (typeof quoteHref === "string") return quoteHref;
  if (!quoteContext) return undefined;
  const params: QuoteLinkParams = {
    ...quoteContext,
    company: company.slug,
  };
  return buildQuoteHref(params);
}

function responsivenessOrderScore(
  badge:
    | {
        responseRate?: number;
        withinHours?: number;
      }
    | null
    | undefined,
): number {
  if (!badge) return 0;
  const rate = Math.min(1, Math.max(0, Number(badge.responseRate) || 0));
  const withinHours = Number(badge.withinHours);
  const medianBoost =
    Number.isFinite(withinHours) && withinHours > 0
      ? 1 / (1 + withinHours)
      : 0;
  return rate * 1000 + medianBoost;
}

/**
 * Renders company cards with a fresh random order on each visit.
 * Paid featured listings stay at the front; organic listings shuffle, then
 * soft-sort by responsiveness and profile completeness (Featured unchanged).
 *
 * Server and first client paint use the incoming order (hydration-safe),
 * then we reorder once after mount / when live scores arrive.
 */
export function ShuffledCompanyGrid({
  companies,
  cityName,
  quoteContext,
  quoteHref,
  className = "grid grid-cols-1 gap-4 md:grid-cols-2",
  preserveOrder = false,
  distanceBySlug,
}: ShuffledCompanyGridProps) {
  const [shuffled, setShuffled] = useState(companies);
  const [onlyAvailableToday, setOnlyAvailableToday] = useState(false);
  const slugs = companies.map((c) => c.slug);
  const summaries = useCompanyReviewSummaries(slugs);
  const media = useCompanyMedia(slugs);
  const trust = useCompanyTrust(slugs);
  const offers = useCompanyOffers(slugs);
  const responseBadges = useCompanyResponsivenessBadges(slugs);
  const completenessBadges = useCompanyCompletenessBadges(slugs);
  const availableToday = useCompanyAvailableTodayBadges(slugs);

  const scoreKey = useMemo(() => {
    const resp = Object.entries(responseBadges)
      .map(([slug, b]) => `${slug}:${responsivenessOrderScore(b)}`)
      .sort()
      .join("|");
    const complete = Object.entries(completenessBadges)
      .map(([slug, b]) => `${slug}:${b.score}`)
      .sort()
      .join("|");
    return `${resp}::${complete}`;
  }, [responseBadges, completenessBadges]);

  useEffect(() => {
    if (preserveOrder) return;
    const responsivenessBySlug: Record<string, number> = {};
    for (const [slug, badge] of Object.entries(responseBadges)) {
      responsivenessBySlug[slug] = responsivenessOrderScore(badge);
    }
    const completenessBySlug: Record<string, number> = {};
    for (const [slug, badge] of Object.entries(completenessBadges)) {
      completenessBySlug[slug] = badge.score;
    }
    // Intentional: randomize after hydration so SSR HTML matches the first paint,
    // then apply soft score tie-breakers without moving Featured.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fair rotation per visit
    setShuffled(
      fairShuffleCompanies(companies, {
        responsivenessBySlug,
        completenessBySlug,
      }),
    );
  }, [companies, scoreKey, responseBadges, completenessBadges, preserveOrder]);

  const ordered = preserveOrder ? companies : shuffled;
  const hasPaidFeatured = ordered.some((c) => c.featured);
  const availableCount = Object.keys(availableToday).length;
  const visible = onlyAvailableToday
    ? ordered.filter((c) => availableToday[c.slug])
    : ordered;

  return (
    <div>
      {availableCount > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-bold transition-colors ${
              onlyAvailableToday
                ? "border-success bg-[#EAF8F0] text-success"
                : "border-border bg-white text-muted hover:bg-bg"
            }`}
            onClick={() => setOnlyAvailableToday((v) => !v)}
            aria-pressed={onlyAvailableToday}
          >
            {onlyAvailableToday
              ? `Available today (${availableCount})`
              : "Show available today"}
          </button>
        </div>
      ) : null}
      <div className={className}>
        {!hasPaidFeatured && <BeFeaturedCard cityName={cityName} />}
        {visible.map((c) => {
          const m = media[c.slug];
          const t = trust[c.slug];
          const company =
            m?.logoUrl || m?.photoUrl || t
              ? {
                  ...c,
                  logoUrl: m?.logoUrl || undefined,
                  photoUrl: m?.photoUrl || undefined,
                  trust: t || c.trust,
                }
              : c;
          const liveOffers = offers[c.slug] ?? [];
          const baseQuoteHref = hrefForCompany(c, quoteContext, quoteHref);
          const offerAwareHref =
            liveOffers[0] && quoteContext
              ? buildQuoteHref({
                  ...quoteContext,
                  company: c.slug,
                  offer: liveOffers[0].id,
                })
              : baseQuoteHref;
          return (
            <CompanyCard
              key={c.slug}
              company={company}
              reviewSummary={summaries[c.slug] ?? null}
              hasSpecialOffer={liveOffers.length > 0}
              responseBadgeLabel={responseBadges[c.slug]?.label ?? null}
              availableTodayLabel={availableToday[c.slug]?.label ?? null}
              completenessLabel={completenessBadges[c.slug]?.label ?? null}
              distanceMiles={distanceBySlug?.[c.slug] ?? null}
              quoteHref={offerAwareHref}
            />
          );
        })}
      </div>
      {onlyAvailableToday && visible.length === 0 ? (
        <p className="mt-3 text-[13.5px] text-muted">
          No pros are marked available today in this list right now.
        </p>
      ) : null}
    </div>
  );
}
