"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import type { Company } from "@/data/companies";
import { getCompanyAboutDisplay, getCompanyBySlug } from "@/data/companies";
import { useCompanyClaimStatus } from "@/hooks/useCompanyClaimStatus";
import { useCompanyMedia } from "@/hooks/useCompanyMedia";
import { useCompanyResponsiveness } from "@/hooks/useCompanyResponsiveness";
import { useCompanyReviewSummaries } from "@/hooks/useCompanyReviewSummaries";
import { useCompanyTrust } from "@/hooks/useCompanyTrust";
import { useCompareShortlist } from "@/hooks/useCompareShortlist";
import { recordCompareFunnelEvent } from "@/lib/compare-funnel-client";
import { compareProfileSignals } from "@/lib/compare-profile";
import {
  COMPARE_MAX,
  buildCompareHref,
  normalizeCompareSlugs,
} from "@/lib/compare-shortlist";
import { writeCompareShortlist } from "@/lib/compare-shortlist-client";
import { trustHasAny } from "@/lib/company-trust";
import { CompanyClaimBadge } from "./CompanyClaimBadge";
import { CompanyAvailableTodayBadge } from "./CompanyAvailableTodayBadge";
import { CompanyResponseBadge } from "./CompanyResponseBadge";
import { CompanyTrustBadges } from "./CompanyTrustBadges";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { LeadForm } from "./LeadForm";
import { Stars } from "./Icons";

type Props = {
  /** Seed companies resolved from ?c= query (0–3). */
  initialCompanies: Company[];
  /** Query slugs that did not match a listing (for a gentle note). */
  missingSlugs: string[];
};

function ClaimCell({ slug }: { slug: string }) {
  const status = useCompanyClaimStatus(slug);
  if (status === "claimed") {
    return (
      <span className="font-bold text-success">Claimed &amp; verified owner</span>
    );
  }
  if (status === "pending") {
    return <span className="font-semibold text-michigan-blue">Claim in review</span>;
  }
  if (status === "loading") {
    return <span className="text-faint">Checking…</span>;
  }
  return <span className="text-muted">Unclaimed listing</span>;
}

function ResponseCell({ slug }: { slug: string }) {
  const { badge, status } = useCompanyResponsiveness(slug);
  if (status === "loading") return <span className="text-faint">Checking…</span>;
  if (!badge) {
    return (
      <span className="text-muted">
        Not enough recent lead activity to show
      </span>
    );
  }
  return <span className="font-bold text-michigan-blue">{badge.label}</span>;
}

function CompareColumn({
  company,
  reviewAverage,
  reviewCount,
}: {
  company: Company;
  reviewAverage: number | null;
  reviewCount: number;
}) {
  const signals = compareProfileSignals(company);
  const about = getCompanyAboutDisplay(company);
  const hasTrust = Boolean(company.trust && trustHasAny(company.trust));

  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border border-border bg-white p-5 md:p-6">
      <div className="mb-3 flex flex-wrap items-start gap-2">
        {company.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- R2-proxied owner upload
          <img
            src={company.logoUrl}
            alt=""
            width={44}
            height={44}
            className="size-11 shrink-0 rounded-[10px] object-cover bg-bg"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-[18px] font-extrabold leading-snug text-navy md:text-[20px]">
            <Link
              href={`/companies/${company.slug}/`}
              className="text-navy hover:text-michigan-blue"
            >
              {company.name}
            </Link>
          </h2>
          <div className="mt-1 text-[13.5px] text-muted">{company.city}</div>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {company.featured ? (
          <span className="featured-badge">Featured Pro</span>
        ) : null}
        <CompanyClaimBadge companySlug={company.slug} />
        <CompanyAvailableTodayBadge companySlug={company.slug} />
        <CompanyResponseBadge companySlug={company.slug} />
      </div>

      <dl className="m-0 grid flex-1 gap-3.5 text-[13.5px]">
        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Reviews
          </dt>
          <dd className="m-0">
            {reviewCount > 0 && reviewAverage != null ? (
              <span className="inline-flex items-center gap-1.5 font-bold text-navy">
                <Stars rating={reviewAverage} className="text-[14px]" />
                {reviewAverage.toFixed(1)}
                <span className="font-semibold text-faint">
                  ({reviewCount})
                </span>
              </span>
            ) : (
              <span className="text-muted">No Michigan Garage Pros reviews yet</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Claimed / verified
          </dt>
          <dd className="m-0">
            <ClaimCell slug={company.slug} />
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Responsiveness
          </dt>
          <dd className="m-0">
            <ResponseCell slug={company.slug} />
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Featured
          </dt>
          <dd className="m-0 text-navy">
            {company.featured ? (
              <span className="font-bold">Featured · Sponsored placement</span>
            ) : (
              <span className="text-muted">Standard listing</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Credentials
          </dt>
          <dd className="m-0">
            {hasTrust ? (
              <CompanyTrustBadges trust={company.trust} compact />
            ) : (
              <span className="text-muted">None self-reported yet</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Services
          </dt>
          <dd className="m-0 text-navy">
            {company.services.length > 0 ? (
              <ul className="m-0 list-none space-y-1 p-0">
                {company.services.slice(0, 8).map((s) => (
                  <li key={s} className="font-semibold">
                    {s}
                  </li>
                ))}
                {company.services.length > 8 ? (
                  <li className="text-faint">
                    +{company.services.length - 8} more
                  </li>
                ) : null}
              </ul>
            ) : (
              <span className="text-muted">Not listed</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Cities served
          </dt>
          <dd className="m-0 text-navy">
            {company.serviceArea.length > 0 ? (
              <span className="font-semibold leading-snug">
                {company.serviceArea.slice(0, 10).join(", ")}
                {company.serviceArea.length > 10
                  ? ` +${company.serviceArea.length - 10} more`
                  : ""}
              </span>
            ) : (
              <span className="text-muted">{company.city}</span>
            )}
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            Profile completeness
          </dt>
          <dd className="m-0">
            <span className="font-bold text-navy">{signals.scoreLabel}</span>
            {signals.missing.length > 0 ? (
              <span className="mt-1 block text-[12.5px] text-muted">
                Missing: {signals.missing.slice(0, 4).join(", ")}
                {signals.missing.length > 4 ? "…" : ""}
              </span>
            ) : (
              <span className="mt-1 block text-[12.5px] text-muted">
                Key listing fields filled
              </span>
            )}
          </dd>
        </div>

        <div>
          <dt className="mb-0.5 text-[11.5px] font-extrabold uppercase tracking-[0.5px] text-faint">
            About
          </dt>
          <dd className="m-0 text-[13px] leading-[1.55] text-body-secondary">
            {about.length > 220 ? `${about.slice(0, 220).trim()}…` : about}
          </dd>
        </div>
      </dl>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href={`/companies/${company.slug}/`}
          className="btn-outline flex-1 !py-2.5 text-center !text-[13.5px]"
        >
          View profile
        </Link>
      </div>
    </article>
  );
}

export function ComparePageClient({
  initialCompanies,
  missingSlugs,
}: Props) {
  const { slugs, ready, remove, replace, max } = useCompareShortlist();
  const viewedRef = useRef(false);

  // Seed localStorage from the shareable query string once on mount.
  useEffect(() => {
    if (!ready) return;
    const fromQuery = initialCompanies.map((c) => c.slug);
    if (fromQuery.length === 0) return;
    const current = slugs;
    const same =
      current.length === fromQuery.length &&
      current.every((s, i) => s === fromQuery[i]);
    if (!same) {
      replace(fromQuery);
    }
    // Only sync from query on first ready — avoid fighting tray edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional once
  }, [ready]);

  useEffect(() => {
    if (viewedRef.current) return;
    if (initialCompanies.length === 0) return;
    viewedRef.current = true;
    recordCompareFunnelEvent("view");
  }, [initialCompanies.length]);

  // Prefer live shortlist order when hydrated; fall back to SSR query list.
  const activeSlugs = useMemo(() => {
    if (ready && slugs.length > 0) return slugs;
    return initialCompanies.map((c) => c.slug);
  }, [ready, slugs, initialCompanies]);

  const bySlug = useMemo(() => {
    const map = new Map(initialCompanies.map((c) => [c.slug, c]));
    // Also resolve shortlist-only slugs (localStorage visit without ?c=).
    for (const slug of activeSlugs) {
      if (map.has(slug)) continue;
      const seed = getCompanyBySlug(slug);
      if (seed) map.set(slug, seed);
    }
    return map;
  }, [initialCompanies, activeSlugs]);

  const media = useCompanyMedia(activeSlugs);
  const trust = useCompanyTrust(activeSlugs);
  const summaries = useCompanyReviewSummaries(activeSlugs);

  const companies: Company[] = useMemo(() => {
    const out: Company[] = [];
    for (const slug of activeSlugs) {
      const seed = bySlug.get(slug) ?? getCompanyBySlug(slug);
      if (!seed) continue;
      const m = media[slug];
      const t = trust[slug];
      out.push({
        ...seed,
        logoUrl: m?.logoUrl || seed.logoUrl,
        photoUrl: m?.photoUrl || seed.photoUrl,
        trust: t || seed.trust,
      });
    }
    return out;
  }, [activeSlugs, bySlug, media, trust]);

  const names = companies.map((c) => c.name);
  const consent =
    names.length > 0
      ? `By submitting, you agree we may share your request and contact info with ${names.join(", ")} so they can quote you. Claimed pros on your shortlist are preferred; if none can take it, other local claimed pros who serve your area may also be contacted.`
      : undefined;

  const shareHref = buildCompareHref(companies.map((c) => c.slug));

  return (
    <>
      <Header active="pros" quoteHref="/get-a-quote/?src=compare" />

      <section className="border-b border-border bg-white">
        <div className="container-site py-10 pb-8">
          <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
            Compare pros · up to {COMPARE_MAX}
          </div>
          <h1 className="m-0 max-w-[18ch] text-[clamp(28px,4vw,40px)] font-extrabold tracking-[-1px] text-navy">
            Side-by-side shortlist
          </h1>
          <p className="mt-3 mb-0 max-w-[54ch] text-[15.5px] leading-[1.6] text-muted">
            Pick up to {max} garage door companies from city listings or profiles,
            compare what we know about each, then request quotes from your
            shortlist in one step.
          </p>
          {missingSlugs.length > 0 ? (
            <p className="mt-3 mb-0 text-sm font-semibold text-[#B42318]">
              Couldn&apos;t find: {missingSlugs.join(", ")}
            </p>
          ) : null}
        </div>
      </section>

      <div className="container-site py-10 pb-16">
        {companies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-white px-6 py-12 text-center">
            <h2 className="m-0 text-xl font-extrabold text-navy">
              Your compare list is empty
            </h2>
            <p className="mx-auto mt-3 mb-6 max-w-[42ch] text-[15px] leading-[1.6] text-muted">
              Browse a city hub and tap <strong>Add to compare</strong> on up to{" "}
              {max} company cards, or open a company profile.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/cities/" className="btn-primary !px-5 !py-3">
                Browse cities
              </Link>
              <Link href="/pros/" className="btn-outline !px-5 !py-3">
                Find Pros
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-muted">
                {companies.length} of {max} selected
                {ready ? (
                  <span className="text-faint">
                    {" "}
                    · shareable link uses{" "}
                    <code className="text-[12px]">?c=</code> slugs
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {companies.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => {
                      remove(c.slug);
                      // Keep the URL shareable without a full navigation.
                      if (typeof window !== "undefined") {
                        const next = normalizeCompareSlugs(
                          companies
                            .map((x) => x.slug)
                            .filter((s) => s !== c.slug),
                        );
                        const href = buildCompareHref(next);
                        window.history.replaceState(null, "", href);
                      }
                    }}
                    className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-[12.5px] font-bold text-navy hover:border-[#B42318] hover:text-[#B42318]"
                  >
                    Remove {c.name.split(" ")[0]} ×
                  </button>
                ))}
                <Link
                  href={shareHref}
                  className="rounded-md border border-border bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-michigan-blue"
                >
                  Refresh link
                </Link>
              </div>
            </div>

            <div
              className={`grid gap-4 ${
                companies.length === 1
                  ? "md:grid-cols-1 md:max-w-[420px]"
                  : companies.length === 2
                    ? "md:grid-cols-2"
                    : "md:grid-cols-3"
              }`}
            >
              {companies.map((c) => {
                const summary = summaries[c.slug];
                return (
                  <CompareColumn
                    key={c.slug}
                    company={c}
                    reviewAverage={
                      summary && summary.count > 0 ? summary.average : null
                    }
                    reviewCount={summary?.count ?? 0}
                  />
                );
              })}
            </div>

            <section className="mt-12 rounded-2xl border border-border bg-white p-6 md:p-8">
              <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
                Request quotes
              </div>
              <h2 className="m-0 mb-2 text-[clamp(22px,2.6vw,28px)] font-extrabold tracking-[-0.5px] text-navy">
                Request quotes from these pros
              </h2>
              <p className="mt-0 mb-6 max-w-[54ch] text-[14.5px] leading-[1.55] text-muted">
                One form covers your shortlist. We prefer claimed companies you
                selected; unclaimed listings stay on the lead for matching.
              </p>
              <LeadForm
                sourcePage="compare"
                compareSlugs={companies.map((c) => c.slug)}
                consentCopy={consent}
                submitLabel="Request quotes from these pros"
                onExitHref="/cities/"
              />
            </section>
          </>
        )}

        {companies.length === 1 ? (
          <p className="mt-8 mb-0 text-center text-sm text-muted">
            Add 1–2 more pros from a{" "}
            <Link href="/cities/" className="font-bold text-michigan-blue">
              city listing
            </Link>{" "}
            for a fuller side-by-side.
          </p>
        ) : null}
      </div>

      <CompactFooter />
    </>
  );
}
