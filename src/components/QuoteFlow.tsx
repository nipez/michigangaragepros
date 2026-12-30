"use client";

import { useEffect } from "react";
import Link from "next/link";
import { LeadForm } from "./LeadForm";
import { QuoteHeader } from "./Header";
import { recordQuoteFunnelEvent } from "@/lib/quote-funnel-client";
import type { QuoteSourcePage } from "@/lib/quote-links";

export function QuoteFlow({
  initialService = "",
  initialIssue = "",
  initialZip = "",
  initialCompanySlug = "",
  initialCompanyName = "",
  initialCityName = "",
  initialTiming = "",
  sourcePage = "other",
  initialOfferId,
}: {
  initialService?: string;
  initialIssue?: string;
  initialZip?: string;
  initialCompanySlug?: string;
  initialCompanyName?: string;
  initialCityName?: string;
  initialTiming?: string;
  sourcePage?: QuoteSourcePage;
  initialOfferId?: number;
}) {
  // Prefer skipping completed steps when deep-linked / diagnoser-prefilled.
  const step = initialService && initialIssue ? 3 : initialService ? 2 : 1;

  useEffect(() => {
    recordQuoteFunnelEvent("view", sourcePage);
  }, [sourcePage]);

  return (
    <>
      <QuoteHeader />
      <div className="mx-auto max-w-[620px] px-6 py-14 pb-[88px]">
        {initialCompanyName ? (
          <div className="mb-4 rounded-[12px] border border-border bg-white px-4 py-3 text-sm text-muted">
            Requesting a quote for{" "}
            <strong className="text-navy">{initialCompanyName}</strong>
            {initialCityName ? (
              <>
                {" "}
                in <strong className="text-navy">{initialCityName}</strong>
              </>
            ) : null}
          </div>
        ) : initialCityName ? (
          <div className="mb-4 rounded-[12px] border border-border bg-white px-4 py-3 text-sm text-muted">
            Matching pros near{" "}
            <strong className="text-navy">{initialCityName}</strong>
          </div>
        ) : null}
        {initialIssue && sourcePage === "diagnose" ? (
          <div className="mb-4 rounded-[12px] border border-border bg-white px-4 py-3 text-sm text-muted">
            Problem from diagnoser:{" "}
            <strong className="text-navy">{initialIssue}</strong>
          </div>
        ) : null}
        {initialIssue && sourcePage === "estimator" ? (
          <div className="mb-4 rounded-[12px] border border-border bg-white px-4 py-3 text-sm text-muted">
            Estimate from cost estimator:{" "}
            <strong className="text-navy">{initialIssue}</strong>
          </div>
        ) : null}
        {initialIssue && sourcePage === "error-codes" ? (
          <div className="mb-4 rounded-[12px] border border-border bg-white px-4 py-3 text-sm text-muted">
            Opener code from blink-light lookup:{" "}
            <strong className="text-navy">{initialIssue}</strong>
          </div>
        ) : null}
        {initialIssue && sourcePage === "repair-replace" ? (
          <div className="mb-4 rounded-[12px] border border-border bg-white px-4 py-3 text-sm text-muted">
            From repair-or-replace helper:{" "}
            <strong className="text-navy">{initialIssue}</strong>
          </div>
        ) : null}
        <div className="rounded-[18px] border border-border bg-white p-[clamp(28px,4vw,40px)] shadow-[0_16px_44px_rgba(16,42,67,0.07)]">
          <LeadForm
            variant="page"
            initialStep={step}
            companyName={initialCompanyName}
            sourcePage={sourcePage}
            initialLead={{
              service: initialService,
              issue: initialIssue,
              zip: initialZip,
              timing: initialTiming,
              companySlug: initialCompanySlug || undefined,
              sourcePage,
              offerId: initialOfferId,
            }}
          />
        </div>
        <div className="mt-5 flex justify-center gap-[18px] text-[13px] font-semibold text-muted">
          <span>
            <span className="font-extrabold text-success">✓</span> Free for
            homeowners
          </span>
          <span>
            <span className="font-extrabold text-success">✓</span> No obligation
          </span>
          <span>
            <span className="font-extrabold text-success">✓</span> Local companies
          </span>
        </div>
        <p className="mt-4 text-center text-[13px] text-muted">
          Already submitted?{" "}
          <Link
            href="/request/find/"
            className="font-semibold text-michigan-blue underline-offset-2 hover:underline"
          >
            Find my request
          </Link>
        </p>
      </div>
    </>
  );
}
