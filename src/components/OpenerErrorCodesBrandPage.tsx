import Link from "next/link";
import { getHomepageCities } from "@/data/cities";
import {
  ERROR_CODES_PATH,
  openerErrorCodesPath,
  type OpenerBrand,
} from "@/data/openerErrorCodes";
import { SITE_URL } from "@/data/site";
import { breadcrumbJsonLd, faqPageJsonLd, howToJsonLd } from "@/lib/seo";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { JsonLd } from "./JsonLd";
import { OpenerErrorCodePicker } from "./OpenerErrorCodePicker";

function brandFaqs(brand: OpenerBrand) {
  return [
    {
      question: `How do I read ${brand.alsoKnownAs[0]} blink codes?`,
      answer: brand.generations.map((g) => g.identify).join(" "),
    },
    {
      question: "Are these codes the same on every model?",
      answer:
        "No. Codes differ by generation. Match the chart that fits how your opener displays diagnostics (arrows, Learn LED, status LED, or flash/beep). When in doubt, use the model label and the manufacturer source linked on this page.",
    },
    {
      question: "What if my pattern is not listed?",
      answer:
        "We only publish codes we can verify in manufacturer manuals or official support pages. Check your owner’s manual, or request an opener quote and describe the flash pattern to a local tech.",
    },
  ];
}

export function OpenerErrorCodesBrandPage({ brand }: { brand: OpenerBrand }) {
  const cities = getHomepageCities();
  const faqs = brandFaqs(brand);
  const brandPath = openerErrorCodesPath(brand.slug);

  const howToSteps = [
    {
      name: "Identify the generation",
      text: brand.generations[0]?.identify ?? "Find the diagnostic lights on the motor unit.",
    },
    {
      name: "Count the flash pattern",
      text: "Watch a full cycle: flashes, then pause, then the pattern repeats. For UP/DOWN arrow units, count UP flashes then DOWN flashes.",
    },
    {
      name: "Match the code and next step",
      text: "Use the meaning, likely cause, and safe checks below. Call a pro for springs, cables, or anything under high tension.",
    },
  ];

  const jsonLd = [
    {
      "@type": "WebPage",
      name: `${brand.name} Opener Error Codes`,
      description: brand.seoBlurb,
      url: `${SITE_URL}${brandPath}`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(faqs),
    howToJsonLd({
      name: `How to look up ${brand.alsoKnownAs[0]} opener blink codes`,
      description: brand.seoBlurb,
      steps: howToSteps,
    }),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Opener error codes", path: ERROR_CODES_PATH },
      { name: brand.alsoKnownAs[0], path: brandPath },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <Header quoteHref="/get-a-quote/?src=error-codes&service=Garage+Door+Opener" />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <Link href={ERROR_CODES_PATH} className="on-dark-link">
              Opener error codes
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-[#E8F1F8]">{brand.alsoKnownAs[0]}</span>
          </div>
          <h1 className="mb-3.5 max-w-[24ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            {brand.name} Opener Error Codes
          </h1>
          <p className="mb-0 max-w-[58ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            {brand.seoBlurb}
          </p>
        </div>
      </section>

      <section className="container-site pt-10 pb-6 md:pt-12">
        <OpenerErrorCodePicker brand={brand} cities={cities} />
      </section>

      <section className="container-site pt-8 md:pt-10">
        <div className="mb-6 rounded-2xl border border-border bg-white px-5 py-4">
          <div className="mb-2 text-[13px] font-extrabold uppercase tracking-[0.8px] text-michigan-blue">
            Source: manufacturer manual
          </div>
          <ul className="m-0 list-disc space-y-1.5 pl-5 text-[14px] leading-[1.55] text-muted">
            {brand.sources.map((s) => (
              <li key={s.url}>
                <a
                  href={s.url}
                  className="font-semibold text-michigan-blue hover:underline"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          {brand.alsoKnownAs.length > 1 ? (
            <p className="mt-3 mb-0 text-[13.5px] leading-[1.5] text-muted">
              Also sold as {brand.alsoKnownAs.slice(1).join(", ")} in many
              Michigan homes — same diagnostic family when the motor unit
              matches.
            </p>
          ) : null}
        </div>
      </section>

      {brand.generations.map((generation) => (
        <section
          key={generation.id}
          className="container-site pt-10 md:pt-12"
          id={generation.id}
        >
          <h2 className="mb-2 text-[clamp(24px,2.6vw,32px)] font-extrabold tracking-[-0.7px] text-navy">
            {generation.label}
          </h2>
          <p className="mb-3 max-w-[68ch] text-[15px] leading-[1.6] text-muted text-pretty">
            {generation.identify}
          </p>
          <p className="mb-6 max-w-[68ch] text-[14.5px] leading-[1.55] text-muted text-pretty">
            {generation.note}
          </p>
          <div className="grid gap-3">
            {generation.codes.map((code) => (
              <details
                key={code.id}
                id={`code-${generation.id}-${code.id}`}
                className="rounded-2xl border border-border bg-white px-5 py-4"
              >
                <summary className="cursor-pointer list-none">
                  <span className="text-[15.5px] font-extrabold text-navy">
                    {code.pattern}
                  </span>
                  <span className="mt-1 block text-[14px] leading-[1.5] text-muted">
                    {code.meaning}
                  </span>
                </summary>
                <div className="mt-3 grid gap-3 border-t border-border pt-3">
                  <div>
                    <div className="mb-1 text-[13px] font-extrabold text-navy">
                      Likely cause
                    </div>
                    <p className="m-0 text-[14.5px] leading-[1.55] text-muted">
                      {code.likelyCause}
                    </p>
                  </div>
                  <div>
                    <div className="mb-1 text-[13px] font-extrabold text-navy">
                      Safe DIY checks
                    </div>
                    <ul className="m-0 list-disc space-y-1.5 pl-5 text-[14.5px] leading-[1.55] text-muted">
                      {code.diyChecks.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-[#F0C7C0] bg-[#FFF8F6] px-4 py-3">
                    <div className="mb-1 text-[13px] font-extrabold text-navy">
                      Call a pro
                    </div>
                    <p className="m-0 text-[14.5px] leading-[1.55] text-muted">
                      {code.callPro}
                    </p>
                  </div>
                  <p className="m-0 text-[12.5px] text-faint">
                    Source: manufacturer manual — see links above. Codes differ
                    by model generation.
                  </p>
                  <Link
                    href={`/get-a-quote/?src=error-codes&service=Garage+Door+Opener&issue=${encodeURIComponent(
                      `${brand.alsoKnownAs[0]} opener ${code.pattern}: ${code.meaning}`.slice(
                        0,
                        180,
                      ),
                    )}`}
                    className="font-bold text-michigan-blue"
                  >
                    Request opener quotes for this code →
                  </Link>
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <section className="container-site pt-12 md:pt-16">
        <div className="mb-10 max-w-[68ch] rounded-2xl border border-border bg-white px-5 py-4 text-[15px] leading-[1.6] text-muted text-pretty">
          Still stuck? Try the{" "}
          <Link href="/diagnose/" className="font-bold text-michigan-blue">
            door diagnoser
          </Link>
          , compare{" "}
          <Link
            href="/garage-door-openers/"
            className="font-bold text-michigan-blue"
          >
            opener companies
          </Link>
          , or browse other brands on the{" "}
          <Link href={ERROR_CODES_PATH} className="font-bold text-michigan-blue">
            error-code hub
          </Link>
          .
        </div>
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          FAQ
        </h2>
        <div className="grid gap-3">
          {faqs.map((f) => (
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
          title="Need a Michigan opener tech?"
          subtitle="Request free quotes with service pre-filled for garage door openers."
          primaryLabel="Get a Free Quote"
          primaryHref="/get-a-quote/?src=error-codes&service=Garage+Door+Opener"
          secondaryLabel="Find Local Pros →"
          secondaryHref="/pros/"
        />
      </section>

      <CompactFooter />
    </>
  );
}
