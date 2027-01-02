import Link from "next/link";
import { COMPANIES, type Company } from "@/data/companies";
import { getHomepageRepairHubs } from "@/data/cities";
import { SITE_URL } from "@/data/site";
import {
  cityServicePath,
  isCityServiceRoutable,
} from "@/lib/indexability";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/seo";
import { buildQuoteHref } from "@/lib/quote-links";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { JsonLd } from "./JsonLd";
import { MobileCta } from "./MobileCta";
import { ShuffledCompanyGrid } from "./ShuffledCompanyGrid";

const IS_24_7 = /24\s*\/?\s*7/i;

function isFlagged247(company: Company): boolean {
  return (
    IS_24_7.test(company.emergencyHours ?? "") ||
    IS_24_7.test(company.hours ?? "")
  );
}

const FAQS = [
  {
    question: "What counts as emergency garage door repair?",
    answer:
      "Treat it as urgent when the door will not close securely, hangs crooked, or you heard a bang from a spring. Stuck-open doors leave the home exposed overnight — especially in Michigan winters.",
  },
  {
    question: "Can I operate a door with broken springs or cables?",
    answer:
      "No. Do not force the opener or try to lift the door yourself when springs or cables have failed. High-tension hardware can cause serious injury. Keep people and cars clear until a trained technician arrives.",
  },
  {
    question: "How many Michigan companies advertise 24/7 garage door repair?",
    answer:
      "Only a small share of directory listings currently note 24/7 response in their hours fields. Many more flag general emergency or same-day help without a true around-the-clock commitment — always confirm after-hours rates and travel windows when you call.",
  },
  {
    question: "How do I find garage door repair near me right now?",
    answer:
      "Use Find Pros with your ZIP, browse emergency-flagged companies on this page, or request a free quote with ASAP timing so local pros can confirm same-day or after-hours availability for your address.",
  },
  {
    question: "What does emergency garage door repair usually cost?",
    answer:
      "Use the emergency-service cost guide for planning ranges only — same-day and overnight visits run higher than weekday repairs. Michigan Garage Pros does not set prices; get a written estimate.",
  },
];

export function EmergencyRepairHubPage() {
  const quoteHref = buildQuoteHref({
    service: "Emergency Service",
    timing: "ASAP / Emergency",
    source: "emergency",
  });
  const emergencyCompanies = COMPANIES.filter((c) => c.emergency);
  const flagged247 = emergencyCompanies.filter(isFlagged247);
  const repairHubs = getHomepageRepairHubs().filter((c) =>
    isCityServiceRoutable(c.slug, "garage-door-repair"),
  );

  const jsonLd = [
    {
      "@type": "WebPage",
      name: "Emergency Garage Door Repair in Michigan (24/7 & Near Me)",
      description:
        "Find emergency and same-day garage door repair near you in Michigan. Safety notes, 24/7 listing counts, and free quotes.",
      url: `${SITE_URL}/emergency-garage-door-repair/`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Emergency garage door repair", path: "/emergency-garage-door-repair/" },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header quoteHref={quoteHref} />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-footer-link">Emergency repair</span>
          </div>
          <h1 className="mb-3.5 max-w-[24ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            Emergency Garage Door Repair in Michigan
          </h1>
          <p className="mb-[30px] max-w-[62ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            Looking for emergency garage door repair or garage door repair near
            you? This hub lists directory companies flagged for emergency help,
            explains how rare true 24/7 notes are in our data, and links to
            same-day city repair pages — then you can request a free quote with
            ASAP timing.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={quoteHref}
              className="on-dark-solid inline-block rounded-xl bg-bright-blue px-[26px] py-3.5 text-[15.5px] font-extrabold text-white hover:bg-cta-hover"
            >
              Get an Emergency Quote →
            </Link>
            <Link
              href="/pros/"
              className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-[26px] py-3.5 text-[15.5px] font-bold text-white hover:bg-white/8"
            >
              Find Pros Near Me
            </Link>
            <Link
              href="/cost/emergency-service/"
              className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-[26px] py-3.5 text-[15.5px] font-bold text-white hover:bg-white/8"
            >
              Emergency Cost Ranges
            </Link>
          </div>
        </div>
      </section>

      <section className="container-site pt-10">
        <div className="max-w-[72ch] rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-[15px] leading-[1.6] text-navy text-pretty">
          <strong>Safety first:</strong> Do not operate a garage door with
          broken springs or cables, and do not try to wind torsion springs
          yourself. Keep the area clear and call a trained technician — forcing
          the opener can cause serious injury or further damage.
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          24/7 vs emergency-flagged listings
        </h2>
        <p className="mb-6 max-w-[72ch] text-[15.5px] leading-[1.65] text-muted text-pretty">
          Of {COMPANIES.length} Michigan Garage Pros directory listings,{" "}
          {emergencyCompanies.length} currently carry an emergency service flag.
          Only {flagged247.length} of those also include an explicit 24/7 note
          in published hours fields
          {flagged247.length > 0
            ? ` (${flagged247.map((c) => c.name).join(", ")})`
            : ""}
          . Structured 24/7 flags from claimed companies can appear on profiles
          when owners save business hours — we do not invent around-the-clock
          availability. Always confirm after-hours rates and whether your ZIP is
          in-route tonight.
        </p>
        <p className="mb-8 max-w-[72ch] text-[15px] leading-[1.6] text-muted text-pretty">
          Related pages: statewide{" "}
          <Link href="/emergency-service/" className="font-bold text-michigan-blue">
            emergency service directory
          </Link>
          ,{" "}
          <Link href="/cost/emergency-service/" className="font-bold text-michigan-blue">
            emergency cost guide
          </Link>
          , and{" "}
          <Link href="/garage-door-repair/" className="font-bold text-michigan-blue">
            garage door repair
          </Link>
          .
        </p>
        {emergencyCompanies.length > 0 ? (
          <ShuffledCompanyGrid
            companies={emergencyCompanies}
            cityName="Michigan"
            quoteContext={{
              service: "Emergency Service",
              source: "emergency",
            }}
          />
        ) : (
          <p className="text-muted">
            No emergency-flagged companies are listed yet.{" "}
            <Link href={quoteHref} className="font-bold text-michigan-blue">
              Request a free quote
            </Link>{" "}
            with ASAP timing instead.
          </p>
        )}
      </section>

      {repairHubs.length > 0 ? (
        <section className="container-site pt-[72px]">
          <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            City repair pages for same-day planning
          </h2>
          <p className="mb-6 max-w-[68ch] text-[15px] leading-[1.6] text-muted text-pretty">
            When you know the city, open the local repair lander for cost ranges
            and company lists — then come back here if you need ASAP matching.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {repairHubs.map((city) => (
              <Link
                key={city.slug}
                href={cityServicePath(city.slug, "garage-door-repair")}
                className="rounded-full border border-border bg-white px-4 py-[9px] text-sm font-semibold text-text transition-colors hover:border-bright-blue hover:text-michigan-blue"
              >
                {city.name} repair
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="container-site pt-[72px]">
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Emergency repair FAQ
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
          title="Need emergency garage door help now?"
          subtitle="Tell us your ZIP and that the door cannot wait — local pros can confirm same-day or after-hours windows."
          primaryHref={quoteHref}
          primaryLabel="Get an Emergency Quote →"
          secondaryHref="/pros/"
          secondaryLabel="Browse Find Pros"
        />
      </section>

      <MobileCta href={quoteHref} label="Get an Emergency Quote" />
      <CompactFooter />
    </>
  );
}
