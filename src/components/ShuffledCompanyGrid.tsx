"use client";

import { useEffect, useState } from "react";
import type { Company } from "@/data/companies";
import { fairShuffleCompanies } from "@/lib/companyOrder";
import {
  buildQuoteHref,
  type QuoteLinkParams,
  type QuoteSourcePage,
} from "@/lib/quote-links";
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

/**
 * Renders company cards with a fresh random order on each visit.
 * Paid featured listings stay at the front; everyone else rotates fairly.
 *
 * Server and first client paint use the incoming order (hydration-safe),
 * then we shuffle once after mount so each visit gets a fair rotation.
 */
export function ShuffledCompanyGrid({
  companies,
  cityName,
  quoteContext,
  quoteHref,
  className = "grid grid-cols-1 gap-4 md:grid-cols-2",
}: ShuffledCompanyGridProps) {
  const [ordered, setOrdered] = useState(companies);
  const slugs = companies.map((c) => c.slug);
  const summaries = useCompanyReviewSummaries(slugs);
  const media = useCompanyMedia(slugs);
  const trust = useCompanyTrust(slugs);
  const offers = useCompanyOffers(slugs);
  const responseBadges = useCompanyResponsivenessBadges(slugs);

  useEffect(() => {
    // Intentional: randomize after hydration so SSR HTML matches the first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fair rotation per visit
    setOrdered(fairShuffleCompanies(companies));
  }, [companies]);

  const hasPaidFeatured = ordered.some((c) => c.featured);

  return (
    <div className={className}>
      {!hasPaidFeatured && <BeFeaturedCard cityName={cityName} />}
      {ordered.map((c) => {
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
            quoteHref={offerAwareHref}
          />
        );
      })}
    </div>
  );
}
