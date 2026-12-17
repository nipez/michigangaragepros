"use client";

import type { Company } from "@/data/companies";
import { useCompanyMedia } from "@/hooks/useCompanyMedia";
import { useCompanyOffers } from "@/hooks/useCompanyOffers";
import { useState } from "react";
import { useCompanyAvailableTodayBadges } from "@/hooks/useCompanyAvailableToday";
import { useCompanyCompletenessBadges } from "@/hooks/useCompanyCompleteness";
import { useCompanyResponsivenessBadges } from "@/hooks/useCompanyResponsiveness";
import { useCompanyReviewSummaries } from "@/hooks/useCompanyReviewSummaries";
import { useCompanyTrust } from "@/hooks/useCompanyTrust";
import { BeFeaturedCard, CompanyCard } from "./CompanyCard";

type CompanyCardGridProps = {
  companies: Company[];
  cityName?: string;
  quoteHref?: string | ((company: Company) => string);
  className?: string;
  compact?: boolean;
  showBeFeatured?: boolean;
  onQuoteClick?: (company: Company) => void;
  /** Show a client-side "Available today" filter when any pro is live. */
  showAvailableTodayFilter?: boolean;
};

/**
 * Listing grid that batch-loads live D1 review summaries and company logos.
 * Stars / logos only appear when present; otherwise the card is unchanged.
 */
export function CompanyCardGrid({
  companies,
  cityName,
  quoteHref,
  className = "grid grid-cols-1 gap-4 md:grid-cols-2",
  compact = false,
  showBeFeatured = false,
  onQuoteClick,
  showAvailableTodayFilter = true,
}: CompanyCardGridProps) {
  const slugs = companies.map((c) => c.slug);
  const summaries = useCompanyReviewSummaries(slugs);
  const media = useCompanyMedia(slugs);
  const trust = useCompanyTrust(slugs);
  const offers = useCompanyOffers(slugs);
  const responseBadges = useCompanyResponsivenessBadges(slugs);
  const completenessBadges = useCompanyCompletenessBadges(slugs);
  const availableToday = useCompanyAvailableTodayBadges(slugs);
  const [onlyAvailableToday, setOnlyAvailableToday] = useState(false);
  const hasPaidFeatured = companies.some((c) => c.featured);
  const availableCount = Object.keys(availableToday).length;
  const visible = onlyAvailableToday
    ? companies.filter((c) => availableToday[c.slug])
    : companies;

  return (
    <div>
      {showAvailableTodayFilter && availableCount > 0 ? (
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
        {showBeFeatured && !hasPaidFeatured ? (
          <BeFeaturedCard cityName={cityName} />
        ) : null}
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
          return (
            <CompanyCard
              key={c.slug}
              company={company}
              compact={compact}
              reviewSummary={summaries[c.slug] ?? null}
              hasSpecialOffer={liveOffers.length > 0}
              responseBadgeLabel={responseBadges[c.slug]?.label ?? null}
              availableTodayLabel={availableToday[c.slug]?.label ?? null}
              completenessLabel={completenessBadges[c.slug]?.label ?? null}
              onQuoteClick={onQuoteClick ? () => onQuoteClick(c) : undefined}
              quoteHref={
                typeof quoteHref === "function" ? quoteHref(c) : quoteHref
              }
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
