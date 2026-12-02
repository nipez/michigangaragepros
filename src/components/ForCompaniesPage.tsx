"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FEATURED_PLANS } from "@/data/growth";
import { HOW_IT_WORKS_PROS, PRO_BENEFITS } from "@/data/site";
import { trackGrowth } from "@/lib/analytics";
import { recordClaimFunnelEvent } from "@/lib/claim-funnel-client";
import type { CompanyClaimSearchHit } from "@/lib/company-claim-search";
import { CityDemandSignals } from "./CityDemandSignals";
import { ClaimForm } from "./ClaimForm";
import { FeaturedInterestForm } from "./FeaturedInterestForm";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { ManageLinkRecoverForm } from "./ManageLinkRecoverForm";
import { ProCompanySearch } from "./ProCompanySearch";

type ForCompaniesPageProps = {
  /** Prefill from server-read ?company= (deep link / listing CTA). */
  initialCompanyName?: string;
  initialCity?: string;
  initialCompanySlug?: string;
};

/**
 * Contractor acquisition hub. Prefill comes from the server page (searchParams)
 * so we avoid useSearchParams() CSR bailout — core copy stays in initial HTML.
 */
export function ForCompaniesPage({
  initialCompanyName = "",
  initialCity = "",
  initialCompanySlug = "",
}: ForCompaniesPageProps) {
  const router = useRouter();
  const deepLinkStartCounted = useRef(false);

  const [claimCompanyName, setClaimCompanyName] = useState(initialCompanyName);
  const [claimCity, setClaimCity] = useState(initialCity);
  const [claimCompanySlug, setClaimCompanySlug] = useState(initialCompanySlug);

  useEffect(() => {
    recordClaimFunnelEvent("view");
    trackGrowth("for_companies_view");
  }, []);

  // Prefill from listing CTA counts as claim start once (search skipped).
  // Do not re-fire when search selection updates the URL.
  useEffect(() => {
    if (deepLinkStartCounted.current) return;
    if (!initialCompanySlug && !initialCompanyName) return;
    deepLinkStartCounted.current = true;
    recordClaimFunnelEvent("start");
    trackGrowth("pro_claim_start", {
      companySlug: initialCompanySlug || undefined,
      city: initialCity || undefined,
      source: "deep_link",
    });
  }, [initialCompanySlug, initialCompanyName, initialCity]);

  const handleSelect = (hit: CompanyClaimSearchHit | null) => {
    // Search selection already recorded claim_start; prevent deep-link double count.
    deepLinkStartCounted.current = true;
    if (hit) {
      setClaimCompanyName(hit.name);
      setClaimCity(hit.city);
      setClaimCompanySlug(hit.slug);
      const params = new URLSearchParams({
        company: hit.name,
        city: hit.city,
        slug: hit.slug,
      });
      router.replace(`/for-companies/?${params.toString()}#claim`, {
        scroll: false,
      });
    } else {
      setClaimCompanyName("");
      setClaimCity("");
      setClaimCompanySlug("");
      router.replace("/for-companies/#claim", { scroll: false });
    }
    // Scroll after URL update so the claim form is visible.
    requestAnimationFrame(() => {
      document.getElementById("claim")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  return (
    <>
      <Header active="for-companies" claimHref="#find" />

      <section className="hero-gradient">
        <div
          data-two-col="1"
          className="container-site grid items-center gap-14 py-[72px] pb-20"
          style={{ gridTemplateColumns: "1.1fr 0.9fr" }}
        >
          <div>
            <div className="mb-[22px] inline-block rounded-full border border-[rgba(124,192,244,0.35)] bg-[rgba(124,192,244,0.12)] px-3 py-1.5 text-[13px] font-semibold text-[#A8D4F5]">
              For Garage Door Pros
            </div>
            <h1 className="mb-4 text-[clamp(34px,4vw,52px)] font-extrabold leading-[1.1] tracking-[-1.1px] text-balance">
              Claim Your Free Listing. Get Michigan Leads.
            </h1>
            <p className="mb-[30px] max-w-[52ch] text-lg leading-[1.55] text-hero-muted text-pretty">
              Homeowners request garage door quotes by city and ZIP. Claim free
              to receive leads, reply to reviews, track performance, and upgrade
              to Featured when you want more demand.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="#find"
                className="on-dark-solid inline-block rounded-xl bg-bright-blue px-7 py-[15px] text-base font-extrabold text-white hover:bg-cta-hover"
              >
                Find Your Business
              </Link>
              <Link
                href="#featured"
                className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-7 py-[15px] text-base font-bold text-white hover:bg-white/8"
              >
                Featured from $149/mo
              </Link>
            </div>
          </div>
          <div className="grid gap-3">
            {PRO_BENEFITS.map((b) => (
              <div
                key={b}
                className="flex items-center gap-3.5 rounded-[14px] border border-white/12 bg-white/[0.06] px-5 py-4"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[rgba(46,139,87,0.25)] text-sm font-extrabold text-[#7BD3A4]">
                  ✓
                </span>
                <span className="text-[15px] font-semibold">{b}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="find" className="container-site pt-16">
        <ProCompanySearch
          onSelect={handleSelect}
          initialQuery={initialCompanyName}
          initialCity={initialCity}
        />
      </section>

      <CityDemandSignals />

      <section className="container-site pt-20">
        <h2 className="mb-10 text-center text-[clamp(26px,3vw,36px)] font-extrabold tracking-[-0.8px] text-navy">
          How It Works for Your Company
        </h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-6">
          {HOW_IT_WORKS_PROS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-border bg-white p-[30px]"
            >
              <div className="mb-3.5 text-sm font-extrabold tracking-[2px] text-bright-blue">
                {item.step}
              </div>
              <div className="mb-2 text-[19px] font-extrabold text-navy">
                {item.title}
              </div>
              <div className="text-[15px] leading-[1.6] text-muted">
                {item.desc}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="featured" className="container-site pt-20">
        <div className="mb-10 max-w-[60ch]">
          <h2 className="mb-3 text-[clamp(26px,3vw,36px)] font-extrabold tracking-[-0.8px] text-navy">
            Featured Placement Pricing
          </h2>
          <p className="m-0 text-base leading-[1.6] text-muted text-pretty">
            Organic results stay relevance-based. Featured is clearly labeled
            Sponsored — the fastest path to revenue while city SEO compounds.
          </p>
        </div>

        <div className="mb-10 grid gap-4 md:grid-cols-3">
          {FEATURED_PLANS.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-border bg-white p-6"
            >
              <div className="mb-1 text-[15px] font-extrabold text-navy">
                {plan.name}
              </div>
              <div className="mb-3 text-[32px] font-extrabold tracking-[-1px] text-michigan-blue">
                ${plan.priceMonthly}
                <span className="text-[14px] font-bold text-muted">/mo</span>
              </div>
              <p className="mb-4 text-[14px] leading-[1.55] text-muted">
                {plan.blurb}
              </p>
              <ul className="m-0 grid list-none gap-2 p-0">
                {plan.includes.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-[13.5px] font-semibold text-text"
                  >
                    <span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full bg-icon-tile text-[10px] font-extrabold text-michigan-blue">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div
          data-two-col="1"
          className="grid items-start gap-10 rounded-[20px] border border-border bg-bg p-[clamp(28px,4vw,48px)]"
          style={{ gridTemplateColumns: "0.95fr 1.05fr" }}
        >
          <div>
            <h3 className="mb-2 text-[22px] font-extrabold text-navy">
              Buy Featured online
            </h3>
            <p className="mb-5 text-[15px] leading-[1.55] text-muted">
              Pick City, Metro, or Statewide and pay with Stripe Checkout —
              monthly subscription at the prices above. Prefer offline? Use
              “talk to us” on the form and we&apos;ll follow up.
            </p>
            <div className="rounded-[14px] border-[1.5px] border-bright-blue bg-white p-5 shadow-[0_10px_30px_rgba(47,128,237,0.12)]">
              <div className="mb-3 flex items-center gap-2">
                <span className="featured-badge !text-[10.5px] !px-2">
                  Featured Pro
                </span>
                <span className="text-[10.5px] font-semibold text-faint">
                  Sponsored
                </span>
              </div>
              <div className="mb-1 text-[15.5px] font-extrabold text-navy">
                Your Company Name
              </div>
              <div className="mb-2.5 text-[12.5px] text-muted">
                Your city, MI · Repair · New Door Installation · Emergency
              </div>
              <div className="mb-1.5 h-[9px] rounded-[5px] bg-[#EEF2F6]" />
              <div className="h-[9px] w-[70%] rounded-[5px] bg-[#EEF2F6]" />
            </div>
          </div>
          <FeaturedInterestForm
            key={`featured|${claimCompanySlug}|${claimCompanyName}|${claimCity}`}
            initialCompanyName={claimCompanyName}
            initialCity={claimCity}
            initialCompanySlug={claimCompanySlug}
          />
        </div>
      </section>

      <section id="claim" className="container-site my-20">
        <div className="cta-gradient px-[clamp(28px,4vw,56px)] py-[clamp(36px,5vw,64px)] text-center">
          <h2 className="mb-3 text-[clamp(26px,3.2vw,40px)] font-extrabold tracking-[-0.8px]">
            Claim Your Free Page
          </h2>
          <p className="mx-auto mb-7 max-w-[48ch] text-[16.5px] leading-[1.6] text-hero-muted">
            {claimCompanySlug
              ? `Verify ownership of ${claimCompanyName || "your listing"} so we can turn on lead routing, your manage dashboard, and an embeddable “Find us on MGP” review badge for your website.`
              : "Leave your contact details so we can verify ownership and turn on your listing — including an embeddable review badge for your site. Not in the directory yet? Submit anyway — we review new businesses manually."}
          </p>
          <ClaimForm
            key={`${claimCompanySlug}|${claimCompanyName}|${claimCity}`}
            initialCompanyName={claimCompanyName}
            initialCity={claimCity}
            initialCompanySlug={claimCompanySlug}
          />
          <div className="mt-4 text-[13px] text-[#8AA3B8]">
            Free to claim · No credit card required · Stored securely in our
            claim inbox
          </div>
          <p className="mx-auto mt-5 mb-0 max-w-[42ch] text-[13.5px] leading-[1.55] text-[#8AA3B8]">
            Already claimed?{" "}
            <a
              href="#recover"
              className="font-bold text-[#A8D4F5] underline-offset-2 hover:underline"
            >
              Email me my manage link
            </a>
          </p>
        </div>
      </section>

      <section id="recover" className="container-site mb-[88px]">
        <div className="rounded-[20px] border border-border bg-bg px-[clamp(28px,4vw,56px)] py-[clamp(32px,4vw,48px)] text-center">
          <h2 className="mb-3 text-[clamp(24px,3vw,32px)] font-extrabold tracking-[-0.7px] text-navy">
            Already claimed? Get your manage link
          </h2>
          <p className="mx-auto mb-7 max-w-[48ch] text-[15.5px] leading-[1.6] text-muted">
            Enter the email you used when claiming. If we find a claimed listing
            for that email, we will send the manage link.
          </p>
          <ManageLinkRecoverForm />
        </div>
      </section>

      <CompactFooter />
    </>
  );
}
