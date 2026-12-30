import Link from "next/link";
import { getHomepageCities } from "@/data/cities";
import {
  REPAIR_REPLACE_DAMAGE_TYPES,
  REPAIR_REPLACE_PATH,
} from "@/data/repairReplace";
import { SITE_URL } from "@/data/site";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/seo";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { RepairReplaceWizard } from "./RepairReplaceWizard";
import { JsonLd } from "./JsonLd";

const FAQS = [
  {
    question: "Is this a substitute for a technician's written estimate?",
    answer:
      "No. It is a short decision helper that leans repair, replace, or get both — using the same checklist as our repair-vs-replace guide. Your final price comes from a written estimate for your door.",
  },
  {
    question: "Where do the dollar ranges come from?",
    answer:
      "Only from Michigan Garage Pros' existing cost guides and estimator tables. We never invent prices. Ranges are planning estimates, not quotes.",
  },
  {
    question: "Should I replace the opener when I replace the door?",
    answer:
      "Not always required. Pairing a new door with a modern opener and battery backup is common if the opener is noisy, slow, or lacks backup for winter outages — ask for door-only and door+opener line items.",
  },
  {
    question: "Can one dented panel be fixed without a full door?",
    answer:
      "Sometimes, if your sectional model is still produced and color-matched. Discontinued styles often look mismatched, which pushes homeowners toward a full door.",
  },
];

export function RepairReplacePage() {
  const cities = getHomepageCities();

  const jsonLd = [
    {
      "@type": "WebPage",
      name: "Repair or Replace Your Garage Door?",
      description:
        "Interactive repair-vs-replace decision helper for Michigan homeowners — door age, damage type, opener age, budget, and planning cost ranges.",
      url: `${SITE_URL}${REPAIR_REPLACE_PATH}`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Repair or replace", path: REPAIR_REPLACE_PATH },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header quoteHref="/get-a-quote/?src=repair-replace" />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-[#E8F1F8]">Repair or replace</span>
          </div>
          <h1 className="mb-3.5 max-w-[22ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            Repair or Replace Your Garage Door?
          </h1>
          <p className="mb-0 max-w-[58ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            Answer a few questions about damage, door age, opener age, and
            budget. Get an honest lean with Michigan planning ranges — then
            request quotes from local pros.
          </p>
        </div>
      </section>

      <section className="container-site pt-10 pb-6 md:pt-12">
        <RepairReplaceWizard cities={cities} />
      </section>

      <section className="container-site pt-10 md:pt-14">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Situations this helper covers
        </h2>
        <p className="mb-6 max-w-[62ch] text-base leading-[1.6] text-muted text-pretty">
          Michigan homeowners hit this fork often — isolated hardware failures,
          tired panels, winter drafts, or storm damage. Each note is a starting
          point, not a final bid.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {REPAIR_REPLACE_DAMAGE_TYPES.map((d) => (
            <div
              key={d.id}
              className="rounded-xl border border-border bg-white px-[18px] py-4"
            >
              <div className="text-[15px] font-semibold text-navy">{d.label}</div>
              <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
                {d.short}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-site pt-12 md:pt-16">
        <div className="mb-10 max-w-[68ch] rounded-2xl border border-border bg-white px-5 py-4 text-[15px] leading-[1.6] text-muted text-pretty">
          Prefer the long-form checklist? Read{" "}
          <Link
            href="/blog/repair-vs-replace-garage-door-michigan/"
            className="font-bold text-michigan-blue"
          >
            repair vs replace a garage door in Michigan
          </Link>
          . Not sure what failed? Try the{" "}
          <Link href="/diagnose/" className="font-bold text-michigan-blue">
            problem diagnoser
          </Link>
          , or the{" "}
          <Link
            href="/garage-door-cost-estimator/"
            className="font-bold text-michigan-blue"
          >
            cost estimator
          </Link>{" "}
          for a typical planning range before you request quotes.
        </div>
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Repair-or-replace FAQ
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
          title="Already know you need quotes?"
          subtitle="Skip the helper and request a free quote, or browse companies by ZIP."
          primaryLabel="Get a Free Quote"
          primaryHref="/get-a-quote/?src=repair-replace"
          secondaryLabel="Find Local Pros →"
          secondaryHref="/pros/"
        />
      </section>

      <CompactFooter />
    </>
  );
}
