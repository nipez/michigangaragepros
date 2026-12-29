import Link from "next/link";
import {
  ERROR_CODES_PATH,
  OPENER_ERROR_BRANDS,
  openerErrorCodesPath,
} from "@/data/openerErrorCodes";
import { SITE_URL } from "@/data/site";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/seo";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { JsonLd } from "./JsonLd";
import { OpenerErrorCodesHubBeacon } from "./OpenerErrorCodePicker";

const FAQS = [
  {
    question: "Why do opener blink codes differ by brand and model year?",
    answer:
      "Manufacturers use different LEDs and flash patterns. LiftMaster/Chamberlain Security+ 2.0 uses UP and DOWN arrow counts; older units flash the Learn-button LED; Genie Excelerator uses a status LED under the lens; Linear LDCO units use flash/beep codes. Always match the chart for your generation.",
  },
  {
    question: "Where do these code meanings come from?",
    answer:
      "Only manufacturer manuals and official support pages. Each brand page lists its source URLs. If a pattern is not published by the maker, we leave it out rather than guess.",
  },
  {
    question: "When should I stop DIY and call a garage door pro?",
    answer:
      "Anytime springs, cables, drums, or high-tension hardware may be involved — or when the door feels heavy, crooked, or unsafe. Photo-eye aiming and simple wiring checks are often DIY-safe; board replacements and spring work are not.",
  },
];

export function OpenerErrorCodesPage() {
  const jsonLd = [
    {
      "@type": "WebPage",
      name: "Garage Door Opener Error Codes & Blinking Lights",
      description:
        "Look up LiftMaster, Chamberlain, Craftsman, Genie, and Linear garage door opener blink codes — plain-language meanings, safe checks, and local Michigan quote requests.",
      url: `${SITE_URL}${ERROR_CODES_PATH}`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Opener error codes", path: ERROR_CODES_PATH },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />
      <OpenerErrorCodesHubBeacon />
      <Header quoteHref="/get-a-quote/?src=error-codes&service=Garage+Door+Opener" />

      <section className="hero-gradient">
        <div className="container-site py-14 pb-16">
          <div className="mb-[18px] text-[13.5px] font-semibold text-[#8AA3B8]">
            <Link href="/" className="on-dark-link">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-[#E8F1F8]">Opener error codes</span>
          </div>
          <h1 className="mb-3.5 max-w-[22ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            Garage Door Opener Blinking Lights &amp; Error Codes
          </h1>
          <p className="mb-0 max-w-[58ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            Pick your brand, match the flash pattern, and get the
            manufacturer-sourced meaning plus safe next steps — then request
            opener quotes from local Michigan pros.
          </p>
        </div>
      </section>

      <section className="container-site pt-10 pb-6 md:pt-12">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Choose your opener brand
        </h2>
        <p className="mb-6 max-w-[62ch] text-base leading-[1.6] text-muted text-pretty">
          Searching “LiftMaster light blinking 3 times,” “Chamberlain flashing 4
          times,” or “Genie opener light blinking”? Start with the brand family
          on your motor unit label.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OPENER_ERROR_BRANDS.map((brand) => (
            <Link
              key={brand.slug}
              href={openerErrorCodesPath(brand.slug)}
              className="rounded-xl border border-border bg-white px-[18px] py-4 no-underline transition-colors hover:border-bright-blue hover:text-inherit"
            >
              <div className="text-[15px] font-semibold text-navy">
                {brand.name}
              </div>
              <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
                {brand.seoBlurb}
              </p>
              <div className="mt-3 text-[13px] font-bold text-michigan-blue">
                View codes →
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="container-site pt-10 md:pt-14">
        <div className="mb-10 max-w-[68ch] rounded-2xl border border-border bg-white px-5 py-4 text-[15px] leading-[1.6] text-muted text-pretty">
          Not sure if it is the opener or the door? Use the{" "}
          <Link href="/diagnose/" className="font-bold text-michigan-blue">
            interactive diagnoser
          </Link>{" "}
          for symptoms like a door that will not move, or browse{" "}
          <Link
            href="/garage-door-openers/"
            className="font-bold text-michigan-blue"
          >
            garage door opener
          </Link>{" "}
          companies near your ZIP.
        </div>

        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Opener blink-code FAQ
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
          title="Already know you need opener service?"
          subtitle="Skip the code lookup and request a free quote matched to local claimed companies."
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
