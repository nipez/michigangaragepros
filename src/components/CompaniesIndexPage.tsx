import Link from "next/link";
import { getCityBySlug, getHomepageCities } from "@/data/cities";
import { getAllCompaniesSorted, getTopCompanies } from "@/data/companies";
import { PRIORITY_CITY_SLUGS } from "@/data/growth";
import { SITE_URL } from "@/data/site";
import { isCityIndexable } from "@/lib/indexability";
import { breadcrumbJsonLd, faqPageJsonLd, itemListJsonLd } from "@/lib/seo";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { JsonLd } from "./JsonLd";
import { ShuffledCompanyGrid } from "./ShuffledCompanyGrid";

const FAQS = [
  {
    question: "How do I find a garage door company in Michigan?",
    answer:
      "Browse this statewide companies directory, open a city hub for your market, or enter your ZIP on Find Pros. Compare services and service area on each profile, then call or request a free quote.",
  },
  {
    question: "Is Michigan Garage Pros a garage door company?",
    answer:
      "No — we are a statewide directory. We help homeowners compare local garage door companies and help pros claim or feature their listings. Featured Pros are sponsored placements.",
  },
  {
    question: "How should I compare Michigan garage door companies?",
    answer:
      "Match the service tag to your job, confirm they serve your ZIP, prefer clear written estimates, and note whether the listing is claimed. Use city repair pages when you already know you need repair in a specific market.",
  },
  {
    question: "Can garage door companies claim their page?",
    answer:
      "Yes. Owners can claim a free listing from For Pros, update services and photos, and receive homeowner quote requests. Unclaimed profiles show a claim prompt on the company page.",
  },
];

export function CompaniesIndexPage() {
  const companies = getAllCompaniesSorted();
  const topCompanies = getTopCompanies(8);
  const homepageCities = getHomepageCities().filter((c) =>
    isCityIndexable(c.slug),
  );
  const priorityHubs = PRIORITY_CITY_SLUGS.map((slug) => getCityBySlug(slug))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .filter((c) => isCityIndexable(c.slug))
    .slice(0, 12);

  const jsonLd = [
    {
      "@type": "CollectionPage",
      name: "Michigan Garage Door Companies",
      description: `Browse ${companies.length} garage door service companies across Michigan. Compare city hubs, services, and request free quotes.`,
      url: `${SITE_URL}/companies/`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    itemListJsonLd({
      name: "Michigan garage door companies",
      items: companies.slice(0, 50).map((c) => ({
        name: c.name,
        path: `/companies/${c.slug}/`,
      })),
    }),
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Companies", path: "/companies/" },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header active="companies" />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5 text-[#8AA3B8]">/</span>
            <span className="text-[#E8F1F8]">Companies</span>
          </div>
          <h1 className="mb-3.5 max-w-[24ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            Michigan Garage Door Companies
          </h1>
          <p className="mb-[30px] max-w-[62ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            Looking for a garage door company in Michigan? Browse{" "}
            {companies.length} directory listings statewide — repair, broken
            springs, openers, installation, maintenance, and emergency service.
            Compare real local companies by city and service area, then request
            a free quote. Michigan Garage Pros is a directory, not a single
            contractor.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/get-a-quote/"
              className="on-dark-solid inline-block rounded-xl bg-bright-blue px-[26px] py-3.5 text-[15.5px] font-extrabold text-white hover:bg-cta-hover"
            >
              Get a Free Quote →
            </Link>
            <Link
              href="/for-companies/#claim"
              className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-[26px] py-3.5 text-[15.5px] font-bold text-white hover:bg-white/8"
            >
              Claim Your Page
            </Link>
            <Link
              href="/diagnose/"
              className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-[26px] py-3.5 text-[15.5px] font-bold text-white hover:bg-white/8"
            >
              Diagnose My Door
            </Link>
          </div>
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Find companies by Michigan city
        </h2>
        <p className="mb-6 max-w-[68ch] text-[15.5px] leading-[1.6] text-muted text-pretty">
          City hubs list local directory companies for that market. High-demand
          repair landers include{" "}
          <Link
            href="/cities/grand-rapids/garage-door-repair/"
            className="font-bold text-michigan-blue"
          >
            Grand Rapids garage door repair
          </Link>{" "}
          and{" "}
          <Link
            href="/cities/traverse-city/garage-door-repair/"
            className="font-bold text-michigan-blue"
          >
            Traverse City garage door repair
          </Link>
          . For statewide service browsing, start with{" "}
          <Link href="/garage-door-repair/" className="font-bold text-michigan-blue">
            garage door repair
          </Link>
          .
        </p>
        <div className="flex flex-wrap gap-2.5">
          {(priorityHubs.length ? priorityHubs : homepageCities).map((city) => (
            <Link
              key={city.slug}
              href={`/cities/${city.slug}/`}
              className="rounded-full border border-border bg-white px-4 py-[9px] text-sm font-semibold text-text transition-colors hover:border-bright-blue hover:text-michigan-blue"
            >
              {city.name}
            </Link>
          ))}
          <Link
            href="/cities/"
            className="rounded-full border border-border bg-white px-4 py-[9px] text-sm font-semibold text-text transition-colors hover:border-bright-blue hover:text-michigan-blue"
          >
            All cities →
          </Link>
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h2 className="m-0 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
              Featured and top directory listings
            </h2>
            <p className="mt-2 mb-0 max-w-[62ch] text-[15px] leading-[1.55] text-muted">
              A sample of companies from the statewide directory. Featured Pros
              are sponsored placements; open any profile to confirm services and
              coverage.
            </p>
          </div>
        </div>
        <ShuffledCompanyGrid companies={topCompanies} />
      </section>

      <section className="container-site pt-[72px] pb-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <h2 className="m-0 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            All Michigan garage door companies
          </h2>
          <span className="text-[13px] text-faint">
            {companies.length} listings · order rotates each visit
          </span>
        </div>
        <ShuffledCompanyGrid companies={companies} />
      </section>

      <section className="container-site pt-[40px]">
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Michigan garage door company FAQ
        </h2>
        <div className="grid gap-3">
          {FAQS.map((f) => (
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

      <section className="container-site my-[72px] mb-[88px]">
        <CtaBand
          title="Own a Garage Door Company in Michigan?"
          subtitle="Claim your free page, update your services, and start receiving homeowner leads."
          primaryHref="/for-companies/#claim"
          primaryLabel="Claim Your Page →"
        />
      </section>

      <CompactFooter />
    </>
  );
}
