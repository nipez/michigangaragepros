import Link from "next/link";
import { getHomepageCities } from "@/data/cities";
import { DIAGNOSE_PATH, DIAGNOSE_SYMPTOMS } from "@/data/diagnose";
import { SITE_URL } from "@/data/site";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/seo";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { DiagnoseWizard } from "./DiagnoseWizard";
import { JsonLd } from "./JsonLd";

const FAQS = [
  {
    question: "Is this garage door troubleshooter a substitute for a technician?",
    answer:
      "No. It is a short guided check that points to likely causes and whether a job is DIY-safe. Springs, cables, and off-track doors always need a trained pro.",
  },
  {
    question: "What happens when I request a quote from the result?",
    answer:
      "We open the same free quote flow used elsewhere on Michigan Garage Pros, pre-filled with the matched service, urgency, and a short problem summary so local claimed companies can respond prepared.",
  },
  {
    question: "Do you show prices?",
    answer:
      "We only reuse the site's existing Michigan planning ranges from our cost guides — never invented quotes. For a guided low–high range by job type, use the garage door cost estimator. Your final price comes from a written estimate for your door.",
  },
];

export function DiagnosePage() {
  const cities = getHomepageCities();

  const jsonLd = [
    {
      "@type": "WebPage",
      name: "What's Wrong With My Garage Door?",
      description:
        "Interactive garage door problem diagnoser for Michigan homeowners — symptoms, safe next steps, and a matched quote request.",
      url: `${SITE_URL}${DIAGNOSE_PATH}`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Diagnose", path: DIAGNOSE_PATH },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-[#E8F1F8]">Diagnose</span>
          </div>
          <h1 className="mb-3.5 max-w-[22ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            What&apos;s Wrong With My Garage Door?
          </h1>
          <p className="mb-0 max-w-[58ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            A short guided check for Michigan homeowners — pick your symptom,
            answer a few questions, and get a clear next step plus a
            pre-filled quote request matched to local pros.
          </p>
        </div>
      </section>

      <section className="container-site pt-10 pb-6 md:pt-12">
        <DiagnoseWizard cities={cities} />
      </section>

      <section className="container-site pt-10 md:pt-14">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Common garage door symptoms
        </h2>
        <p className="mb-6 max-w-[62ch] text-base leading-[1.6] text-muted text-pretty">
          Searching for a symptom? These are the problems homeowners report
          most often — each note is a plain-language starting point, not a
          final diagnosis.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {DIAGNOSE_SYMPTOMS.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-border bg-white px-[18px] py-4"
            >
              <div className="text-[15px] font-semibold text-navy">{s.label}</div>
              <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
                {s.seoBlurb}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-site pt-12 md:pt-16">
        <div className="mb-10 max-w-[68ch] rounded-2xl border border-border bg-white px-5 py-4 text-[15px] leading-[1.6] text-muted text-pretty">
          Cold snap and the door will not move? Read{" "}
          <Link
            href="/blog/cold-weather-garage-door-failures-michigan/"
            className="font-bold text-michigan-blue"
          >
            cold-weather garage door failures in Michigan
          </Link>{" "}
          for springs that snap, openers that struggle, and frozen seals. If the
          opener lights are blinking a pattern, use the{" "}
          <Link
            href="/opener-error-codes/"
            className="font-bold text-michigan-blue"
          >
            opener error-code lookup
          </Link>
          , or try the{" "}
          <Link
            href="/garage-door-cost-estimator/"
            className="font-bold text-michigan-blue"
          >
            cost estimator
          </Link>{" "}
          for a typical planning range, or the{" "}
          <Link
            href="/repair-or-replace/"
            className="font-bold text-michigan-blue"
          >
            repair-or-replace helper
          </Link>{" "}
          if you are deciding whether to keep the door.
        </div>
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Diagnoser FAQ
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
          title="Already know you need a pro?"
          subtitle="Skip the checker and request a free quote, or browse companies by ZIP."
          primaryLabel="Get a Free Quote"
          primaryHref="/get-a-quote/?src=diagnose"
          secondaryLabel="Find Local Pros →"
          secondaryHref="/pros/"
        />
      </section>

      <CompactFooter />
    </>
  );
}
