"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicOffer } from "@/lib/company-offers";
import { buildQuoteHref } from "@/lib/quote-links";
import { recordOfferStatEvent } from "@/lib/offer-stats-client";

type Props = {
  companySlug: string;
  citySlug?: string;
  cityName?: string;
  /** Compact sidebar placement near the quote CTA. */
  variant?: "sidebar" | "inline";
};

/**
 * Live approved offers on a company profile, near the quote CTA.
 * Content is company-authored only — never invents offers.
 */
export function CompanySpecialOffers({
  companySlug,
  citySlug,
  cityName,
  variant = "sidebar",
}: Props) {
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const slug = companySlug.trim();
    if (!slug) return;

    let cancelled = false;
    const controller = new AbortController();

    void (async () => {
      try {
        const res = await fetch(
          `/api/companies/offers/?slug=${encodeURIComponent(slug)}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { offers?: PublicOffer[] };
        if (cancelled) return;
        const list = Array.isArray(data.offers) ? data.offers : [];
        setOffers(list);
        setLoaded(true);
        if (list.length > 0) {
          recordOfferStatEvent(slug, "offer_view", list[0]?.id);
        }
      } catch {
        if (!cancelled) setLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [companySlug]);

  if (!loaded || offers.length === 0) return null;

  return (
    <div
      className={
        variant === "sidebar"
          ? "rounded-2xl border-[1.5px] border-[#F5C451] bg-[#FFF9EB] p-[22px]"
          : "rounded-[12px] border border-[#F5C451] bg-[#FFF9EB] px-4 py-3.5"
      }
    >
      <div className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.7px] text-[#9A6B00]">
        Special offer{offers.length > 1 ? "s" : ""}
      </div>
      <div className="grid gap-3.5">
        {offers.map((offer) => {
          const quoteHref = buildQuoteHref({
            company: companySlug,
            city: citySlug,
            cityName,
            source: "company",
            offer: offer.id,
          });
          return (
            <div key={offer.id}>
              <div className="text-[15.5px] font-extrabold text-navy text-pretty">
                {offer.title}
              </div>
              {offer.details ? (
                <p className="mt-1 mb-0 text-[13.5px] leading-[1.5] text-body-secondary text-pretty">
                  {offer.details}
                </p>
              ) : null}
              {offer.finePrint ? (
                <p className="mt-1.5 mb-0 text-[12px] leading-[1.45] text-muted text-pretty">
                  {offer.finePrint}
                </p>
              ) : null}
              <p className="mt-1.5 mb-0 text-[12px] font-semibold text-muted">
                Ends {offer.endsOn}
              </p>
              <Link
                href={quoteHref}
                onClick={() =>
                  recordOfferStatEvent(companySlug, "quote_click", offer.id)
                }
                className="mt-3 inline-flex text-[13.5px] font-extrabold text-michigan-blue hover:underline"
              >
                Request a quote with this offer →
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
