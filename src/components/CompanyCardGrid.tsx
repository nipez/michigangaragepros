"use client";

import type { Company } from "@/data/companies";
import { useCompanyMedia } from "@/hooks/useCompanyMedia";
import { useCompanyOffers } from "@/hooks/useCompanyOffers";
import { useState } from "react";
import { useCompanyAvailableTodayBadges } from "@/hooks/useCompanyAvailableToday";
import { useCompanyBusinessHoursBadges } from "@/hooks/useCompanyBusinessHours";
import { useCompanyCompletenessBadges } from "@/hooks/useCompanyCompleteness";
import { useCompanyResponsivenessBadges } from "@/hooks/useCompanyResponsiveness";
import { useCompanyReviewSummaries } from "@/hooks/useCompanyReviewSummaries";
import { useCompanyTrust } from "@/hooks/useCompanyTrust";
import { recordHoursFilterFunnelEvent } from "@/lib/hours-filter-funnel-client";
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
  /** Show client-side Open now / 24/7 filters when data exists. */
  showHoursFilters?: boolean;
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
  showHoursFilters = true,
}: CompanyCardGridProps) {
  const slugs = companies.map((c) => c.slug);
  const summaries = useCompanyReviewSummaries(slugs);
  const media = useCompanyMedia(slugs);
  const trust = useCompanyTrust(slugs);
  const offers = useCompanyOffers(slugs);
  const responseBadges = useCompanyResponsivenessBadges(slugs);
  const completenessBadges = useCompanyCompletenessBadges(slugs);
  const availableToday = useCompanyAvailableTodayBadges(slugs);
  const businessHours = useCompanyBusinessHoursBadges(slugs);
  const [onlyAvailableToday, setOnlyAvailableToday] = useState(false);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [onlyEmergency24_7, setOnlyEmergency24_7] = useState(false);
  const hasPaidFeatured = companies.some((c) => c.featured);
  const availableCount = Object.keys(availableToday).length;
  const openNowCount = Object.values(businessHours).filter(
    (h) => h.openNow,
  ).length;
  const emergency24Count = Object.values(businessHours).filter(
    (h) => h.emergency24_7,
  ).length;
  const visible = companies.filter((c) => {
    if (onlyAvailableToday && !availableToday[c.slug]) return false;
    if (onlyOpenNow && !businessHours[c.slug]?.openNow) return false;
    if (onlyEmergency24_7 && !businessHours[c.slug]?.emergency24_7) {
      return false;
    }
    return true;
  });
  const showFilterBar =
    (showAvailableTodayFilter && availableCount > 0) ||
    (showHoursFilters && (openNowCount > 0 || emergency24Count > 0));

  return (
    <div>
      {showFilterBar ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {showAvailableTodayFilter && availableCount > 0 ? (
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
          ) : null}
          {showHoursFilters && openNowCount > 0 ? (
            <button
              type="button"
              className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-bold transition-colors ${
                onlyOpenNow
                  ? "border-success bg-[#EAF8F0] text-success"
                  : "border-border bg-white text-muted hover:bg-bg"
              }`}
              onClick={() => {
                setOnlyOpenNow((v) => {
                  const next = !v;
                  if (next) recordHoursFilterFunnelEvent("open_now");
                  return next;
                });
              }}
              aria-pressed={onlyOpenNow}
            >
              {onlyOpenNow ? `Open now (${openNowCount})` : "Open now"}
            </button>
          ) : null}
          {showHoursFilters && emergency24Count > 0 ? (
            <button
              type="button"
              className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-bold transition-colors ${
                onlyEmergency24_7
                  ? "border-[#F0C987] bg-[#FFF8EB] text-[#8A5A00]"
                  : "border-border bg-white text-muted hover:bg-bg"
              }`}
              onClick={() => {
                setOnlyEmergency24_7((v) => {
                  const next = !v;
                  if (next) recordHoursFilterFunnelEvent("emergency_24_7");
                  return next;
                });
              }}
              aria-pressed={onlyEmergency24_7}
            >
              {onlyEmergency24_7
                ? `24/7 emergency (${emergency24Count})`
                : "24/7 emergency"}
            </button>
          ) : null}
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
          const bh = businessHours[c.slug];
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
              openNow={Boolean(bh?.openNow)}
              openStatusLabel={bh?.openStatusLabel ?? null}
              emergency24_7={Boolean(bh?.emergency24_7)}
              onQuoteClick={onQuoteClick ? () => onQuoteClick(c) : undefined}
              quoteHref={
                typeof quoteHref === "function" ? quoteHref(c) : quoteHref
              }
            />
          );
        })}
      </div>
      {(onlyAvailableToday || onlyOpenNow || onlyEmergency24_7) &&
      visible.length === 0 ? (
        <p className="mt-3 text-[13.5px] text-muted">
          No pros match this filter in this list right now.
        </p>
      ) : null}
    </div>
  );
}
