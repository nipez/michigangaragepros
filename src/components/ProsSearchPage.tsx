import Link from "next/link";
import { getHomepageCities } from "@/data/cities";
import { findLocalPros } from "@/lib/locationSearch";
import { buildQuoteHref } from "@/lib/quote-links";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { PinIcon } from "./Icons";
import { ProsSearchForm } from "./ProsSearchForm";
import { ShuffledCompanyGrid } from "./ShuffledCompanyGrid";
import { ZipSearchMetricsBeacon } from "./ZipSearchMetricsBeacon";

type ProsSearchPageProps = {
  query: string;
  service: string;
};

export function ProsSearchPage({ query, service }: ProsSearchPageProps) {
  const hasQuery = !!query.trim();
  const result = hasQuery ? findLocalPros(query, service) : null;
  const companies = result?.companies ?? [];
  const city = result?.city ?? null;

  const locationLabel = city
    ? result?.zip
      ? `${result.zip} (${city.name}, ${city.state})`
      : `${city.name}, ${city.state}`
    : result?.zip
      ? result.zip
      : query;

  const quoteHref = buildQuoteHref({
    zip: result?.zip || (hasQuery ? query : undefined),
    service: service || undefined,
    city: city?.slug,
    cityName: city?.name,
    source: hasQuery ? "zip" : "pros",
  });

  const distanceBySlug: Record<string, number> = {};
  for (const c of companies) {
    if (Number.isFinite(c.distanceMiles)) {
      distanceBySlug[c.slug] = c.distanceMiles;
    }
  }

  return (
    <>
      <ZipSearchMetricsBeacon
        active={hasQuery}
        resultCount={companies.length}
      />
      <Header active="pros" quoteHref={quoteHref} />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-footer-link">Find Pros</span>
          </div>
          <h1 className="mb-3.5 max-w-[22ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            {hasQuery && city
              ? `Garage Door Pros Near ${city.name}`
              : "Find Local Garage Door Pros"}
          </h1>
          <p className="mb-8 max-w-[54ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            Enter your Michigan ZIP or city to see the nearest garage door
            companies we list — sorted by distance, with a one-tap quote.
          </p>
          <div className="max-w-[720px] rounded-2xl bg-white p-[22px] shadow-[0_24px_60px_rgba(4,16,28,0.45)]">
            <ProsSearchForm
              initialQuery={query}
              initialService={service}
              compact
            />
          </div>
        </div>
      </section>

      <section className="container-site pt-[72px] pb-[88px]">
        {!hasQuery ? (
          <>
            <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
              Popular Michigan Cities
            </h2>
            <p className="mb-8 max-w-[52ch] text-[15.5px] text-muted">
              Or jump straight to a city directory page.
            </p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
              {getHomepageCities().map((c) => (
                <Link
                  key={c.slug}
                  href={`/cities/${c.slug}/`}
                  className="city-chip"
                >
                  <PinIcon className="shrink-0 text-faint" />
                  {c.name}
                </Link>
              ))}
            </div>
            <p className="mt-10 text-[15px] text-muted">
              Prefer to get matched quotes instead?{" "}
              <Link href="/get-a-quote/" className="font-bold text-michigan-blue">
                Request a free quote
              </Link>
              .
            </p>
          </>
        ) : (
          <>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
              <div>
                <h2 className="m-0 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
                  {companies.length > 0
                    ? "Nearest Companies"
                    : "Search Results"}
                </h2>
                <p className="mt-2 mb-0 text-[15px] text-muted">
                  Showing results for{" "}
                  <span className="font-semibold text-navy">{locationLabel}</span>
                  {service ? (
                    <>
                      {" "}
                      · <span className="font-semibold text-navy">{service}</span>
                    </>
                  ) : null}
                  {result?.matchType === "zip-prefix" && city ? (
                    <span className="block mt-1 text-[13.5px] text-faint">
                      Approximate ZIP match — ranking companies near {city.name}
                      .
                    </span>
                  ) : null}
                  {companies.length > 0 && result?.origin ? (
                    <span className="block mt-1 text-[13.5px] text-faint">
                      Sorted by straight-line distance from your ZIP/city
                      (Census ZCTA centroids). Listing coordinates come from
                      address ZIPs when available, otherwise the company&apos;s
                      home city.
                    </span>
                  ) : null}
                </p>
              </div>
              <span className="text-[13px] text-faint">
                {companies.length}{" "}
                {companies.length === 1 ? "company" : "companies"}
              </span>
            </div>

            {companies.length > 0 ? (
              <ShuffledCompanyGrid
                companies={companies}
                cityName={city?.name}
                preserveOrder
                distanceBySlug={distanceBySlug}
                quoteContext={{
                  zip: result?.zip || undefined,
                  service: service || undefined,
                  city: city?.slug,
                  cityName: city?.name,
                  source: "zip",
                }}
              />
            ) : (
              <div className="rounded-2xl border border-border bg-white p-8 text-[15.5px] leading-[1.6] text-muted">
                {result?.outOfMichigan ? (
                  <>
                    That ZIP looks like it&apos;s outside Michigan. We list
                    garage door pros across Michigan —{" "}
                    <Link
                      href={quoteHref}
                      className="font-bold text-michigan-blue"
                    >
                      request a free quote
                    </Link>{" "}
                    with your location and we&apos;ll help if we can, or try a
                    Michigan ZIP / city above.
                  </>
                ) : (
                  <>
                    We couldn&apos;t match that location to a Michigan ZIP or
                    city yet.{" "}
                    <Link
                      href={quoteHref}
                      className="font-bold text-michigan-blue"
                    >
                      Request a free quote
                    </Link>{" "}
                    and we&apos;ll match you with pros nearby, or{" "}
                    <Link
                      href="/companies/"
                      className="font-bold text-michigan-blue"
                    >
                      browse all Michigan companies
                    </Link>
                    .
                  </>
                )}
              </div>
            )}

            <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-white px-6 py-5">
              <div>
                <div className="text-[16px] font-extrabold text-navy">
                  Want quotes without browsing?
                </div>
                <div className="text-[14.5px] text-muted">
                  Tell us what you need — we&apos;ll connect you with local
                  pros.
                </div>
              </div>
              <Link href={quoteHref} className="btn-primary !px-5 !py-3">
                Get a Free Quote →
              </Link>
            </div>

            {city ? (
              <p className="mt-8 text-[14.5px] text-muted">
                See the full city page:{" "}
                <Link
                  href={`/cities/${city.slug}/`}
                  className="font-bold text-michigan-blue"
                >
                  Garage door pros in {city.name}
                </Link>
              </p>
            ) : null}
          </>
        )}
      </section>

      <CompactFooter />
    </>
  );
}
