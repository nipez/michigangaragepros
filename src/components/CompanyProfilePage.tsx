"use client";

import Link from "next/link";
import { useEffect } from "react";
import type { Company } from "@/data/companies";
import {
  canEmitLocalBusiness,
  getCompanyAboutDisplay,
} from "@/data/companies";
import { SITE_URL } from "@/data/site";
import { useCompanyLiveListing } from "@/hooks/useCompanyLiveListing";
import { recordListingEvent } from "@/lib/listing-stats-client";
import { buildQuoteHref } from "@/lib/quote-links";
import { absoluteUrl, breadcrumbJsonLd } from "@/lib/seo";
import { websiteSnapshotUrl } from "@/lib/website-snapshot";
import { getCityBySlug } from "@/data/cities";
import { CITY_SERVICE_SEO } from "@/data/growth";
import { getServiceBySlug } from "@/data/services";
import {
  cityServicePath,
  getProsForCityService,
  isCityServiceRoutable,
} from "@/lib/indexability";
import { isCompanyIndexable } from "@/lib/company-indexability";
import { CompareAddButton } from "./CompareAddButton";
import { CompanyAvailableTodayBadge } from "./CompanyAvailableTodayBadge";
import { CompanyClaimBadge } from "./CompanyClaimBadge";
import { CompanyClaimPrompt } from "./CompanyClaimPrompt";
import { CompanyCompletenessBadge } from "./CompanyCompletenessBadge";
import { CompanyOpenHours } from "./CompanyOpenHours";
import { CompanyProfileEnrichment } from "./CompanyProfileEnrichment";
import { CompanyResponseBadge } from "./CompanyResponseBadge";
import { CompanyTrustBadges } from "./CompanyTrustBadges";
import { CompanyClaimCard } from "./CompanyClaimCard";
import { CompanyReviewsSection } from "./CompanyReviewsSection";
import { CompanyProjectsGallery } from "./CompanyProjectsGallery";
import { CompanySpecialOffers } from "./CompanySpecialOffers";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { BoltIcon, LogoMark } from "./Icons";
import { JsonLd } from "./JsonLd";
import { MobileCta } from "./MobileCta";

/** Reciprocal links to curated city×service landers that list this company. */
function cityServiceBacklinksFor(companySlug: string) {
  const links: { href: string; label: string }[] = [];
  for (const key of Object.keys(CITY_SERVICE_SEO)) {
    const [cSlug, sSlug] = key.split("/");
    if (!cSlug || !sSlug) continue;
    const city = getCityBySlug(cSlug);
    const service = getServiceBySlug(sSlug);
    if (!city || !service) continue;
    if (!isCityServiceRoutable(cSlug, service)) continue;
    const listed = getProsForCityService(cSlug, service).some(
      (c) => c.slug === companySlug,
    );
    if (!listed) continue;
    links.push({
      href: cityServicePath(cSlug, service),
      label: `${service.localTitle} in ${city.name}`,
    });
  }
  return links;
}

function localBusinessJsonLd(company: Company) {
  const cityName = company.city.replace(/, MI$/i, "").trim();
  const data: Record<string, unknown> = {
    "@type": company.emergency
      ? ["HomeAndConstructionBusiness", "EmergencyService"]
      : "HomeAndConstructionBusiness",
    "@id": `${SITE_URL}/companies/${company.slug}/#business`,
    name: company.name,
    url: absoluteUrl(`/companies/${company.slug}/`),
    description: getCompanyAboutDisplay(company),
    areaServed: company.serviceArea.map((a) => ({
      "@type": "City",
      name: a,
    })),
    knowsAbout: company.services,
  };

  if (company.phone) data.telephone = company.phone;
  if (company.website) data.sameAs = [company.website];
  if (company.logoUrl) {
    data.image = company.logoUrl.startsWith("http")
      ? company.logoUrl
      : `${SITE_URL}${company.logoUrl}`;
  }
  if (company.address || company.city) {
    data.address = {
      "@type": "PostalAddress",
      ...(company.address ? { streetAddress: company.address } : {}),
      addressLocality: cityName,
      addressRegion: "MI",
      addressCountry: "US",
    };
  }
  // Free-text openingHours only when present. Structured
  // openingHoursSpecification is added client-side by CompanyOpenHours when
  // a claimed pro has saved weekly hours (never invent from free text).
  if (company.hours && company.hours.toLowerCase() !== "call for hours") {
    data.openingHours = company.hours;
  }

  return data;
}

export function CompanyProfilePage({ company: seed }: { company: Company }) {
  // Hydrate admin-approved D1 overrides without forcing the route dynamic.
  const company = useCompanyLiveListing(seed);
  const about = getCompanyAboutDisplay(company);
  const cityLabel = company.city.replace(", MI", "");
  const graph: Record<string, unknown>[] = [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Companies", path: "/companies/" },
      { name: cityLabel, path: `/cities/${company.citySlug}/` },
      { name: company.name, path: `/companies/${company.slug}/` },
    ]),
  ];
  if (canEmitLocalBusiness(company)) {
    graph.unshift(localBusinessJsonLd(company));
  }

  // First-party profile view — fire once per mount; never blocks render.
  useEffect(() => {
    recordListingEvent(company.slug, "profile_view");
  }, [company.slug]);

  const trackContact = () => {
    recordListingEvent(company.slug, "contact_click");
  };

  const quoteHref = buildQuoteHref({
    company: company.slug,
    city: company.citySlug,
    cityName: cityLabel,
    source: "company",
  });
  const cityServiceBacklinks = cityServiceBacklinksFor(company.slug);
  const primaryCityService = cityServiceBacklinks[0] ?? null;
  const homeRepairPath = isCityServiceRoutable(
    company.citySlug,
    "garage-door-repair",
  )
    ? cityServicePath(company.citySlug, "garage-door-repair")
    : null;
  const breadcrumbService = primaryCityService ?? (homeRepairPath
    ? {
        href: homeRepairPath,
        label: "Garage door repair",
      }
    : null);

  return (
    <>
      <JsonLd data={graph} />
      <Header active="pros" quoteHref={quoteHref} />

      <section className="border-b border-border bg-white">
        <div className="container-site py-10">
          <div className="mb-[22px] text-[13.5px] font-semibold text-faint">
            <Link href="/" className="text-faint hover:text-michigan-blue">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <Link href="/companies/" className="text-faint hover:text-michigan-blue">
              Companies
            </Link>
            <span className="mx-1.5">/</span>
            <Link
              href={`/cities/${company.citySlug}/`}
              className="text-faint hover:text-michigan-blue"
            >
              {cityLabel}
            </Link>
            {breadcrumbService ? (
              <>
                <span className="mx-1.5">/</span>
                <Link
                  href={breadcrumbService.href}
                  className="text-faint hover:text-michigan-blue"
                >
                  {breadcrumbService.label}
                </Link>
              </>
            ) : null}
            <span className="mx-1.5">/</span>
            <span className="text-muted">{company.name}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex min-w-[280px] items-center gap-5">
              {company.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- R2-proxied owner upload
                <img
                  src={company.logoUrl}
                  alt={`${company.name} logo`}
                  width={72}
                  height={72}
                  className="size-[72px] shrink-0 rounded-2xl object-cover bg-bg"
                />
              ) : (
                <div className="grid size-[72px] shrink-0 place-items-center rounded-2xl bg-navy">
                  <LogoMark size={36} />
                </div>
              )}
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
                  <h1 className="m-0 text-[clamp(24px,2.6vw,32px)] font-extrabold tracking-[-0.6px] text-navy">
                    {company.name}
                  </h1>
                  {company.featured && (
                    <span className="featured-badge">Featured Pro</span>
                  )}
                  <CompanyClaimBadge companySlug={company.slug} />
                  <CompanyAvailableTodayBadge companySlug={company.slug} />
                  <CompanyResponseBadge companySlug={company.slug} />
                  <CompanyCompletenessBadge companySlug={company.slug} />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[15px]">
                  <span className="text-muted">{company.city}</span>
                  {company.phone && (
                    <>
                      <span className="text-[#C4CFDA]">|</span>
                      <a
                        href={`tel:${company.phone}`}
                        onClick={trackContact}
                        className="font-semibold text-michigan-blue hover:underline"
                      >
                        {company.phone}
                      </a>
                    </>
                  )}
                  {company.emergency && (
                    <>
                      <span className="text-[#C4CFDA]">|</span>
                      <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-success">
                        <BoltIcon />
                        Emergency service
                      </span>
                    </>
                  )}
                </div>
                <CompanyTrustBadges
                  trust={company.trust}
                  className="mt-3"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              {company.phone ? (
                <a
                  href={`tel:${company.phone}`}
                  onClick={trackContact}
                  className="btn-outline !rounded-[11px] !px-[22px] !py-[13px] !text-[15px]"
                >
                  Call Company
                </a>
              ) : (
                <span className="btn-outline !rounded-[11px] !px-[22px] !py-[13px] !text-[15px]">
                  Call Company
                </span>
              )}
              <CompareAddButton
                companySlug={company.slug}
                companyName={company.name}
                variant="profile"
              />
              <Link
                href={quoteHref}
                className="btn-primary !rounded-[11px] !px-[22px] !py-[13px] !text-[15px] !font-extrabold"
              >
                Request a Quote →
              </Link>
            </div>
          </div>
          <CompanyClaimPrompt
            companyName={company.name}
            companyCity={company.city}
            companySlug={company.slug}
          />
          {cityServiceBacklinks.length > 0 ? (
            <p className="mt-4 mb-0 text-[14px] leading-[1.55] text-muted">
              Compare more companies on{" "}
              {cityServiceBacklinks.map((link, i) => (
                <span key={link.href}>
                  {i > 0 ? (i === cityServiceBacklinks.length - 1 ? ", and " : ", ") : null}
                  <Link
                    href={link.href}
                    className="font-bold text-michigan-blue hover:underline"
                  >
                    {link.label}
                  </Link>
                </span>
              ))}
              , or browse the{" "}
              <Link
                href={`/cities/${company.citySlug}/`}
                className="font-bold text-michigan-blue hover:underline"
              >
                {cityLabel} city hub
              </Link>
              .
            </p>
          ) : homeRepairPath ? (
            <p className="mt-4 mb-0 text-[14px] leading-[1.55] text-muted">
              Compare more{" "}
              <Link
                href={homeRepairPath}
                className="font-bold text-michigan-blue hover:underline"
              >
                garage door repair companies in {cityLabel}
              </Link>
              , or browse the{" "}
              <Link
                href={`/cities/${company.citySlug}/`}
                className="font-bold text-michigan-blue hover:underline"
              >
                {cityLabel} city hub
              </Link>
              .
            </p>
          ) : null}
          {company.photoUrl ? (
            <div className="mt-7 overflow-hidden rounded-2xl border border-border bg-bg">
              {/* eslint-disable-next-line @next/next/no-img-element -- R2-proxied owner upload */}
              <img
                src={company.photoUrl}
                alt={`${company.name}`}
                width={1200}
                height={480}
                className="aspect-[5/2] w-full object-cover"
              />
            </div>
          ) : null}
        </div>
      </section>

      <div
        data-profile-grid="1"
        className="container-site grid items-start gap-9 py-12 pb-[88px]"
        style={{ gridTemplateColumns: "1fr 360px" }}
      >
        <div className="grid gap-8">
          <div className="rounded-2xl border border-border bg-white p-7">
            {company.website ? (
              <div
                data-about-row="1"
                className="grid items-start gap-6"
                style={{ gridTemplateColumns: "minmax(160px, 220px) 1fr" }}
              >
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackContact}
                  className="group block no-underline hover:text-inherit"
                >
                  <div className="overflow-hidden rounded-[12px] border border-border bg-bg shadow-[0_8px_20px_rgba(16,42,67,0.08)] transition-shadow group-hover:shadow-[0_12px_28px_rgba(16,42,67,0.12)]">
                    <div className="flex items-center gap-1.5 border-b border-border bg-[#F3F6F9] px-2.5 py-1.5">
                      <span className="size-1.5 rounded-full bg-[#D8DEE6]" />
                      <span className="size-1.5 rounded-full bg-[#D8DEE6]" />
                      <span className="size-1.5 rounded-full bg-[#D8DEE6]" />
                      <span className="ml-1 truncate text-[10px] font-semibold text-faint">
                        {company.website
                          .replace(/^https?:\/\//, "")
                          .replace(/\/$/, "")}
                      </span>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element -- third-party live screenshot URL */}
                    <img
                      src={websiteSnapshotUrl(company.website)}
                      alt={`${company.name} website preview`}
                      width={440}
                      height={275}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[8/5] w-full object-cover object-top bg-[#E8EEF4]"
                    />
                  </div>
                  <span className="mt-2.5 block text-center text-[13px] font-bold text-michigan-blue group-hover:underline">
                    Visit website →
                  </span>
                </a>
                <div>
                  <h2 className="mb-3 text-xl font-extrabold text-navy">
                    About
                  </h2>
                  <p className="m-0 text-[15.5px] leading-[1.65] text-body-secondary text-pretty">
                    {about}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <h2 className="mb-3 text-xl font-extrabold text-navy">About</h2>
                <p className="m-0 text-[15.5px] leading-[1.65] text-body-secondary text-pretty">
                  {about}
                </p>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-white p-7">
            <h2 className="mb-4 text-xl font-extrabold text-navy">Services</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
              {company.services.map((s) => (
                <div
                  key={s}
                  className="flex items-center gap-2.5 text-[14.5px] font-semibold text-text"
                >
                  <span className="grid size-[22px] shrink-0 place-items-center rounded-full bg-success-bg text-xs font-extrabold text-success">
                    ✓
                  </span>
                  {s}
                </div>
              ))}
            </div>
          </div>

          {isCompanyIndexable(company) ? (
            <CompanyProfileEnrichment company={company} />
          ) : null}

          <CompanyReviewsSection
            companySlug={company.slug}
            companyName={company.name}
          />

          <CompanyProjectsGallery
            companySlug={company.slug}
            companyName={company.name}
            companyCity={company.city}
            citySlug={company.citySlug}
            cityName={cityLabel}
          />
        </div>

        <div className="sticky top-[92px] grid gap-5">
          <div className="rounded-2xl border-[1.5px] border-bright-blue bg-white p-[26px] shadow-[0_14px_36px_rgba(47,128,237,0.10)]">
            <h3 className="mb-1.5 text-lg font-extrabold text-navy">
              Get a free quote
            </h3>
            <p className="mb-[18px] text-[13.5px] leading-[1.55] text-muted">
              Tell us what you need — {company.name} will follow up directly.
            </p>
            <Link
              href={quoteHref}
              className="block rounded-[11px] bg-bright-blue py-3.5 text-center text-[15px] font-extrabold text-white hover:bg-michigan-blue hover:text-white"
            >
              Start Your Request →
            </Link>
            <div className="mt-3.5 flex justify-center gap-4 text-[12.5px] font-semibold text-muted">
              <span>
                <span className="font-extrabold text-success">✓</span> Free
              </span>
              <span>
                <span className="font-extrabold text-success">✓</span> No
                obligation
              </span>
              <span>
                <span className="font-extrabold text-success">✓</span> Fast
                response
              </span>
            </div>
          </div>

          <CompanySpecialOffers
            companySlug={company.slug}
            citySlug={company.citySlug}
            cityName={cityLabel}
          />

          <CompanyClaimCard
            companyName={company.name}
            companyCity={company.city}
            companySlug={company.slug}
          />

          <div className="rounded-2xl border border-border bg-white p-[26px]">
            <h3 className="mb-3.5 text-base font-extrabold text-navy">
              Service Area
            </h3>
            <div className="flex flex-wrap gap-2">
              {company.serviceArea.map((a) => (
                <span key={a} className="tag-pill !text-[12.5px] !px-[11px] !py-[5px]">
                  {a}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-white p-[26px]">
            <h3 className="mb-3.5 text-base font-extrabold text-navy">
              Business Info
            </h3>
            <div className="grid gap-2.5 text-sm text-body-secondary">
              <div className="flex justify-between gap-3">
                <span className="shrink-0 text-faint">Name</span>
                <span className="text-right font-semibold">{company.name}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="shrink-0 text-faint">City</span>
                <span className="text-right font-semibold">{company.city}</span>
              </div>
              {company.address && (
                <div className="flex justify-between gap-3">
                  <span className="shrink-0 text-faint">Address</span>
                  <span className="text-right font-semibold">{company.address}</span>
                </div>
              )}
              {company.phone && (
                <div className="flex justify-between gap-3">
                  <span className="text-faint">Phone</span>
                  <a
                    href={`tel:${company.phone}`}
                    onClick={trackContact}
                    className="font-semibold text-michigan-blue hover:underline"
                  >
                    {company.phone}
                  </a>
                </div>
              )}
              {company.phoneAlt && (
                <div className="flex justify-between gap-3">
                  <span className="text-faint">Alt phone</span>
                  <a
                    href={`tel:${company.phoneAlt}`}
                    onClick={trackContact}
                    className="font-semibold text-michigan-blue hover:underline"
                  >
                    {company.phoneAlt}
                  </a>
                </div>
              )}
              <CompanyOpenHours
                companySlug={company.slug}
                fallbackHours={company.hours}
                fallbackEmergencyHours={company.emergencyHours}
              />
              {company.website && (
                <div className="flex justify-between gap-3">
                  <span className="text-faint">Website</span>
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={trackContact}
                    className="font-semibold text-michigan-blue hover:underline"
                  >
                    Visit site
                  </a>
                </div>
              )}
              {company.sourceUrl && (
                <div className="flex justify-between gap-3">
                  <span className="text-faint">Source</span>
                  <a
                    href={company.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={trackContact}
                    className="font-semibold text-michigan-blue hover:underline"
                  >
                    View listing
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <MobileCta href={quoteHref} label={`Request a Quote from ${company.name}`} />
      <CompactFooter />
    </>
  );
}
