import Link from "next/link";
import { getTopCompanies } from "@/data/companies";
import { getCityBySlug } from "@/data/cities";
import { costGuidePathForService } from "@/data/costGuides";
import { PRIORITY_CITY_SLUGS } from "@/data/growth";
import { SERVICES, type Service } from "@/data/services";
import { COMMON_PROBLEM_GUIDES, COMMON_PROBLEMS, SITE_URL } from "@/data/site";
import {
  cityServicePath,
  isCityServiceIndexable,
} from "@/lib/indexability";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  itemListJsonLd,
} from "@/lib/seo";
import { CompanyCardGrid } from "./CompanyCardGrid";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { JsonLd } from "./JsonLd";
import { LineIcon, PinIcon } from "./Icons";
import { ServiceHeroSearch } from "./ServiceHeroSearch";

export function ServicePage({ service }: { service: Service }) {
  const topCompanies = getTopCompanies(3);
  const related = SERVICES.filter((s) => s.slug !== service.slug);
  const costPath = costGuidePathForService(service.slug);
  const indexableCities = PRIORITY_CITY_SLUGS.map((slug) => getCityBySlug(slug))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .filter((c) => isCityServiceIndexable(c.slug, service));

  const jsonLd = [
    {
      "@type": "CollectionPage",
      name: service.heroTitle,
      description: service.heroSub,
      url: `${SITE_URL}/${service.slug}/`,
      isPartOf: { "@type": "WebSite", name: "Michigan Garage Pros", url: SITE_URL },
    },
    itemListJsonLd({
      name: `Companies offering ${service.name}`,
      items: topCompanies.map((c) => ({
        name: c.name,
        path: `/companies/${c.slug}/`,
      })),
    }),
    faqPageJsonLd(service.faqs),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: service.name, path: `/${service.slug}/` },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header active="services" />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-[#E8F1F8]">{service.name}</span>
          </div>
          <h1 className="mb-3.5 max-w-[22ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            {service.heroTitle}
          </h1>
          <p className="mb-[30px] max-w-[58ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            {service.heroSub}
          </p>
          <ServiceHeroSearch
            serviceName={service.name}
            findLabel={service.findLabel}
          />
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <div
          data-two-col="1"
          className="grid items-start gap-12"
          style={{ gridTemplateColumns: "0.9fr 1.1fr" }}
        >
          <div>
            <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
              Common Garage Door Problems
            </h2>
            <p className="m-0 text-base leading-[1.6] text-muted text-pretty">
              Not sure what&apos;s wrong? These are the issues Michigan
              homeowners hit most often — each opens a practical guide with
              safe checks and when to call a local pro. Or use the{" "}
              <Link
                href="/diagnose/"
                className="font-bold text-michigan-blue hover:underline"
              >
                interactive diagnoser
              </Link>{" "}
              for a matched quote request
              {service.slug === "garage-door-openers" ? (
                <>
                  , or look up{" "}
                  <Link
                    href="/opener-error-codes/"
                    className="font-bold text-michigan-blue hover:underline"
                  >
                    opener blink / error codes
                  </Link>
                </>
              ) : null}
              .
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
            {COMMON_PROBLEMS.map((p) => {
              const guide = COMMON_PROBLEM_GUIDES[p];
              return (
                <Link
                  key={p}
                  href={`/blog/${guide.slug}/`}
                  className="group rounded-xl border border-border bg-white px-[18px] py-4 no-underline transition-colors hover:border-bright-blue hover:text-inherit"
                >
                  <div className="text-[15px] font-semibold text-text group-hover:text-michigan-blue">
                    {p}
                  </div>
                  <div className="mt-1.5 text-[12.5px] font-semibold text-faint group-hover:text-bright-blue">
                    {guide.blurb} →
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <h2 className="m-0 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            Companies Offering {service.name}
          </h2>
          <span className="text-[13px] text-faint">
            Top-rated Michigan companies
          </span>
        </div>
        <CompanyCardGrid
          companies={topCompanies}
          showBeFeatured
          compact
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
        />
      </section>

      <section className="mt-[72px] border-y border-border bg-bg">
        <div className="container-site py-14 md:py-16">
          <div
            data-two-col="1"
            className="grid items-stretch gap-5 md:gap-6"
            style={{ gridTemplateColumns: "1fr 1fr" }}
          >
            <div className="rounded-2xl border border-border bg-white p-6 md:p-7">
              <h3 className="mb-1.5 text-xl font-extrabold text-navy">
                Related Services
              </h3>
              <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
                Explore other garage-door help Michigan homeowners look for.
              </p>
              <div className="grid gap-2.5">
                {related.map((s) => (
                  <Link
                    key={s.slug}
                    href={`/${s.slug}/`}
                    className="group flex items-center gap-3 rounded-xl border border-border bg-bg px-3.5 py-3 transition-colors hover:border-bright-blue hover:bg-white hover:text-inherit"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-icon-tile text-michigan-blue">
                      <LineIcon name={s.icon} size={18} />
                    </span>
                    <span className="min-w-0 flex-1 text-[14.5px] font-bold text-navy group-hover:text-michigan-blue">
                      {s.name}
                    </span>
                    <span
                      aria-hidden
                      className="text-[15px] font-extrabold text-bright-blue transition-transform group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-white p-6 md:p-7">
              <h3 className="mb-1.5 text-xl font-extrabold text-navy">
                {service.name} by City
              </h3>
              <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
                Michigan markets with enough local {service.localTitle.toLowerCase()}{" "}
                listings to browse — jump to a city service page.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {indexableCities.slice(0, 12).map((city) => (
                  <Link
                    key={city.slug}
                    href={cityServicePath(city.slug, service)}
                    className="group flex items-center gap-2.5 rounded-xl border border-border bg-bg px-3.5 py-3 transition-colors hover:border-bright-blue hover:bg-white hover:text-inherit"
                  >
                    <PinIcon
                      size={14}
                      className="shrink-0 text-faint transition-colors group-hover:text-michigan-blue"
                    />
                    <span className="min-w-0 flex-1 text-[14.5px] font-bold text-navy group-hover:text-michigan-blue">
                      {city.name}
                    </span>
                    <span
                      aria-hidden
                      className="text-[15px] font-extrabold text-bright-blue transition-transform group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                {costPath ? (
                  <Link
                    href={costPath}
                    className="inline-flex text-[14px] font-bold text-michigan-blue hover:underline"
                  >
                    {service.localTitle} cost guide →
                  </Link>
                ) : null}
                <Link
                  href="/cities/"
                  className="inline-flex text-[14px] font-bold text-michigan-blue hover:underline"
                >
                  View Michigan city hubs →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          {service.localTitle} FAQ
        </h2>
        <div className="grid gap-3">
          {service.faqs.map((f) => (
            <details
              key={f.question}
              className="rounded-2xl border border-border bg-white px-5 py-4"
            >
              <summary className="cursor-pointer list-none text-[15.5px] font-extrabold text-navy">
                {f.question}
              </summary>
              <p className="mt-2.5 mb-0 text-[14.5px] leading-[1.6] text-muted text-pretty">
                {f.answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section className="container-site pt-14 pb-[88px] md:pt-16">
        <CtaBand
          title={service.ctaTitle}
          subtitle={service.ctaSub}
          primaryLabel={service.findLabel}
          primaryHref={`/pros/?service=${encodeURIComponent(service.name)}`}
          secondaryLabel="Get a Free Quote"
          secondaryHref={`/get-a-quote/?service=${encodeURIComponent(service.name)}`}
        />
      </section>

      <CompactFooter />
    </>
  );
}
