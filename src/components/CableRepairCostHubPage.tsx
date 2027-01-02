import Link from "next/link";
import { getCableRepairCostHub } from "@/data/costGuides";
import { SITE_URL } from "@/data/site";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/lib/seo";
import { buildQuoteHref } from "@/lib/quote-links";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { CtaBand } from "./CtaBand";
import { JsonLd } from "./JsonLd";
import { LinkedText } from "./LinkedText";
import { MobileCta } from "./MobileCta";

export function CableRepairCostHubPage() {
  const hub = getCableRepairCostHub();
  const quoteHref = buildQuoteHref({
    service: "Garage Door Repair",
    source: "cost",
    issue: "Broken cable / off track",
  });

  const jsonLd = [
    {
      "@type": "WebPage",
      name: hub.h1,
      description: hub.description,
      url: `${SITE_URL}${hub.path}`,
      isPartOf: {
        "@type": "WebSite",
        name: "Michigan Garage Pros",
        url: SITE_URL,
      },
    },
    faqPageJsonLd(hub.faqs),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Cost guides", path: "/cost/" },
      { name: "Cable repair", path: hub.path },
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
            <span className="mx-1.5 text-[#8AA3B8]">/</span>
            <Link href="/cost/" className="on-dark-link">
              Cost
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-footer-link">Cable repair</span>
          </div>
          <h1 className="mb-3.5 max-w-[24ch] text-[clamp(32px,3.8vw,48px)] font-extrabold leading-[1.1] tracking-[-1px] text-balance">
            {hub.h1}
          </h1>
          <p className="mb-[30px] max-w-[62ch] text-lg leading-[1.55] text-hero-muted text-pretty">
            <LinkedText text={hub.intro} />
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={quoteHref}
              className="on-dark-solid inline-block rounded-xl bg-bright-blue px-[26px] py-3.5 text-[15.5px] font-extrabold text-white hover:bg-cta-hover"
            >
              Get a Free Cable Repair Quote →
            </Link>
            <Link
              href="/cost/garage-door-repair/"
              className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-[26px] py-3.5 text-[15.5px] font-bold text-white hover:bg-white/8"
            >
              Full Repair Cost Guide
            </Link>
            <Link
              href="/garage-door-cost-estimator/"
              className="on-dark-link inline-block rounded-xl border-[1.5px] border-white/35 px-[26px] py-3.5 text-[15.5px] font-bold text-white hover:bg-white/8"
            >
              Cost Estimator
            </Link>
          </div>
        </div>
      </section>

      <section className="container-site pt-10">
        <div className="max-w-[72ch] rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-[15px] leading-[1.6] text-navy text-pretty">
          <strong>Safety first:</strong> Do not operate a door with frayed or
          snapped cables. Keep people and vehicles clear until a technician
          secures the door.
        </div>
      </section>

      <section className="container-site pt-[72px]">
        <h2 className="mb-3 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Planning range from the repair cost table
        </h2>
        <p className="mb-6 max-w-[68ch] text-[15px] leading-[1.6] text-muted text-pretty">
          Figures below are copied from the statewide garage door repair cost
          guide — typical estimates only, not quotes.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-border bg-white max-w-[520px]">
          <table className="w-full border-collapse text-left text-[14.5px]">
            <thead>
              <tr className="border-b border-border bg-bg">
                <th className="px-5 py-3.5 font-extrabold text-navy">Job</th>
                <th className="px-5 py-3.5 font-extrabold text-navy">
                  Typical range
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-5 py-3.5 text-text">
                  <div className="font-semibold">
                    {hub.cableLine?.label ?? "Cable or track repair"}
                  </div>
                </td>
                <td className="px-5 py-3.5 font-bold text-navy whitespace-nowrap">
                  {hub.range}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-[68ch] text-[14.5px] leading-[1.6] text-muted text-pretty">
          Related hubs:{" "}
          <Link href="/cost/broken-springs/" className="font-bold text-michigan-blue">
            spring repair costs
          </Link>
          ,{" "}
          <Link
            href="/cost/garage-door-openers/"
            className="font-bold text-michigan-blue"
          >
            opener repair &amp; replacement
          </Link>
          ,{" "}
          <Link
            href="/emergency-garage-door-repair/"
            className="font-bold text-michigan-blue"
          >
            emergency 24/7 repair
          </Link>
          .
        </p>
      </section>

      <section className="container-site pt-[72px]">
        <h2 className="mb-6 text-[clamp(26px,2.8vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Cable repair FAQ
        </h2>
        <div className="grid gap-3">
          {hub.faqs.map((f) => (
            <details
              key={f.question}
              className="rounded-2xl border border-border bg-white px-5 py-4"
            >
              <summary className="cursor-pointer list-none text-[15.5px] font-extrabold text-navy">
                {f.question}
              </summary>
              <p className="mt-2.5 mb-0 text-[14.5px] leading-[1.6] text-muted text-pretty">
                <LinkedText text={f.answer} />
              </p>
            </details>
          ))}
        </div>
      </section>

      <section className="container-site my-[72px] mb-[88px]">
        <CtaBand
          title="Need garage door cable repair?"
          subtitle="Share your ZIP and a photo of the cable or track — local pros can confirm parts and timing."
          primaryHref={quoteHref}
          primaryLabel="Get a Free Quote →"
          secondaryHref="/garage-door-repair/"
          secondaryLabel="Browse Repair Pros"
        />
      </section>

      <MobileCta href={quoteHref} label="Get a Free Cable Repair Quote" />
      <CompactFooter />
    </>
  );
}
