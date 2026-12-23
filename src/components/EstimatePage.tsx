import Link from "next/link";
import { getHomepageCities } from "@/data/cities";
import { ESTIMATE_JOB_TYPES, ESTIMATE_PATH } from "@/data/estimate";
import { SITE_URL } from "@/data/site";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/seo";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { EstimateWizard } from "./EstimateWizard";
import { JsonLd } from "./JsonLd";
import { MobileCta } from "./MobileCta";

const FAQS = [
  {
    question: "Is this garage door cost estimator a real quote?",
    answer:
      "No. It shows typical Michigan planning ranges from this site's existing cost guides. Your final price comes from a written estimate for your door, parts, and timing.",
  },
  {
    question: "Where do the price ranges come from?",
    answer:
      "Every band is pulled from the same typical Michigan ranges published on our /cost/ guide pages (repair, springs, openers, installation, and emergency). Regional adjustments match the city cost tables. We do not invent outside sources.",
  },
  {
    question: "What happens when I request quotes?",
    answer:
      "We open the same free quote flow used elsewhere on Michigan Garage Pros, pre-filled with the matched service, urgency, region context, and the estimate band so local companies can respond prepared.",
  },
  {
    question: "Does emergency timing change the range?",
    answer:
      "Yes when the cost guides already publish an emergency or after-hours band for that job (for example emergency spring visits). Otherwise we note urgency for the quote request and may include the same-day emergency service-call band where the guides support it.",
  },
];

export function EstimatePage() {
  const cities = getHomepageCities();

  const jsonLd = [
    {
      "@type": "WebPage",
      name: "Garage Door Cost Estimator — Michigan",
      description:
        "Interactive Michigan garage door cost estimator — typical planning ranges for springs, openers, repairs, and replacement, then request local quotes.",
      url: `${SITE_URL}${ESTIMATE_PATH}`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Cost estimator", path: ESTIMATE_PATH },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header quoteHref="/get-a-quote/?src=estimator" />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-[#E8F1F8]">Cost estimator</span>
          </div>
          <h1 className="mb-3.5 max-w-[22ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            Garage Door Cost Estimator
          </h1>
          <p className="mb-0 max-w-[58ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            Michigan homeowners: pick the job, answer a few options, and see a
            typical low–high planning range — then get quotes from local pros.
          </p>
        </div>
      </section>

      <section className="container-site pt-10 pb-6 md:pt-12">
        <EstimateWizard cities={cities} />
      </section>

      <section className="container-site pt-10 md:pt-14">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Jobs this estimator covers
        </h2>
        <p className="mb-6 max-w-[62ch] text-base leading-[1.6] text-muted text-pretty">
          Each job maps to ranges already published on our cost guides — the
          interactive tool only selects and region-adjusts those figures.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ESTIMATE_JOB_TYPES.map((j) => (
            <div
              key={j.id}
              className="rounded-xl border border-border bg-white px-[18px] py-4"
            >
              <div className="text-[15px] font-semibold text-navy">{j.label}</div>
              <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
                {j.seoBlurb}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-site pt-12 md:pt-16">
        <div className="mb-10 max-w-[68ch] rounded-2xl border border-border bg-white px-5 py-4 text-[15px] leading-[1.6] text-muted text-pretty">
          Not sure what failed? Start with the{" "}
          <Link href="/diagnose/" className="font-bold text-michigan-blue">
            interactive diagnoser
          </Link>{" "}
          for a symptom check, or browse static{" "}
          <Link href="/cost/" className="font-bold text-michigan-blue">
            Michigan cost guides
          </Link>{" "}
          by service.
        </div>
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Estimator FAQ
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

      <section className="container-site pt-14 pb-[88px] md:pt-16">
        <CtaBand
          title="Ready for real local quotes?"
          subtitle="Skip the estimator and request a free quote, or browse companies by ZIP."
          primaryLabel="Get a Free Quote"
          primaryHref="/get-a-quote/?src=estimator"
          secondaryLabel="Find Local Pros →"
          secondaryHref="/pros/"
        />
      </section>

      <MobileCta href="/get-a-quote/?src=estimator" label="Get a Free Quote" />
      <CompactFooter />
    </>
  );
}
