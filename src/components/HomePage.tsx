"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { City } from "@/data/cities";
import type { Company } from "@/data/companies";
import { SERVICES } from "@/data/services";
import {
  HOW_IT_WORKS,
  PRO_BENEFITS,
  SERVICE_OPTIONS,
  TRUST_POINTS,
} from "@/data/site";
import { CompanyCardGrid } from "./CompanyCardGrid";
import { CtaBand } from "./CtaBand";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { LineIcon, PinIcon } from "./Icons";
import { LeadModal } from "./LeadModal";
import { MobileCta } from "./MobileCta";
import type { Lead } from "@/lib/lead";
import { trackGrowth } from "@/lib/analytics";

type HomePageProps = {
  topCompanies: Company[];
  homepageCities: City[];
  repairHubs: City[];
};

export function HomePage({
  topCompanies,
  homepageCities,
  repairHubs,
}: HomePageProps) {
  const router = useRouter();
  const [heroService, setHeroService] = useState("");
  const [heroLoc, setHeroLoc] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(1);
  const [modalLead, setModalLead] = useState<Partial<Lead>>({});

  const canFind = !!heroLoc.trim();

  const openQuote = (lead: Partial<Lead> = {}, step = 1) => {
    setModalLead(lead);
    setModalStep(step);
    setModalOpen(true);
  };

  const heroFind = () => {
    if (!canFind) return;
    const params = new URLSearchParams();
    params.set("q", heroLoc.trim());
    if (heroService) params.set("service", heroService);
    trackGrowth("pros_search", {
      q: heroLoc.trim(),
      service: heroService || "any",
    });
    router.push(`/pros/?${params.toString()}`);
  };

  return (
    <>
      <Header onQuoteClick={() => openQuote()} />

      <section className="hero-gradient">
        <div
          data-hero-grid="1"
          className="container-site grid items-center gap-14 py-[72px] pb-[84px]"
          style={{ gridTemplateColumns: "1.05fr 0.95fr" }}
        >
          <div>
            <div className="mb-[22px] inline-flex items-center gap-2 rounded-[4px] border border-white/20 bg-white/10 px-3 py-1.5 text-[13px] font-semibold text-[#A8D4F5]">
              <PinIcon size={13} />
              Serving homeowners across Michigan
            </div>
            <h1 className="mb-4 text-[clamp(36px,4.4vw,58px)] font-extrabold leading-[1.08] tracking-[-1.2px] text-balance">
              Find a Trusted Garage Door Pro in Michigan
            </h1>
            <p className="mb-8 max-w-[52ch] text-[19px] leading-[1.55] text-hero-muted text-pretty">
              Compare local garage-door companies, see services and coverage, and
              connect with a professional in your area.
            </p>
            <div className="rounded-2xl bg-white p-[22px] shadow-[0_24px_60px_rgba(4,16,28,0.45)]">
              <form
                data-form-row="1"
                className="flex items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  heroFind();
                }}
              >
                <label className="block flex-[1.2]">
                  <span className="mb-[7px] block text-[13px] font-bold text-navy">
                    What do you need help with?
                  </span>
                  <select
                    value={heroService}
                    onChange={(e) => setHeroService(e.target.value)}
                    className="field-input cursor-pointer"
                  >
                    <option value="">Select a service</option>
                    {SERVICE_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block flex-1">
                  <span className="mb-[7px] block text-[13px] font-bold text-navy">
                    Where are you located?
                  </span>
                  <input
                    value={heroLoc}
                    onChange={(e) => setHeroLoc(e.target.value)}
                    placeholder="ZIP code or city"
                    className="field-input"
                    autoComplete="postal-code"
                  />
                </label>
                <button
                  type="submit"
                  disabled={!canFind}
                  className="h-[50px] shrink-0 rounded-[10px] border-none px-[26px] text-[15px] font-extrabold text-white transition-colors"
                  style={{
                    background: canFind ? "#2F80ED" : "#B9CDDE",
                    cursor: canFind ? "pointer" : "default",
                  }}
                >
                  Find Pros →
                </button>
              </form>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[13.5px] font-semibold text-muted">
                <div className="flex flex-wrap gap-[18px]">
                  <span className="flex items-center gap-1.5">
                    <span className="font-extrabold text-success">✓</span> Browse
                    local companies
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-extrabold text-success">✓</span> No
                    quote form required
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openQuote(
                      { service: heroService, zip: heroLoc },
                      heroService ? 2 : 1,
                    )
                  }
                  className="text-[13.5px] font-bold text-michigan-blue hover:underline"
                >
                  Or get matched quotes →
                </button>
              </div>
            </div>
          </div>
          <div data-hero-img="1" className="relative min-h-[460px]">
            <div className="absolute inset-0 overflow-hidden rounded-[18px]">
              <Image
                src="/hero-collage.webp"
                alt="Michigan garage door technicians and local support team"
                fill
                priority
                className="object-cover"
                sizes="(max-width: 1020px) 100vw, 560px"
              />
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="container-site pt-[88px]">
        <div className="mx-auto mb-11 max-w-[60ch] text-center">
          <h2 className="mb-3 text-[clamp(28px,3vw,38px)] font-extrabold tracking-[-0.8px] text-navy">
            What Do You Need Help With?
          </h2>
          <p className="m-0 text-[17px] text-muted">
            Pick a service to see local companies that can help.
          </p>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-5">
          {SERVICES.map((svc) => (
            <Link key={svc.slug} href={`/${svc.slug}/`} className="service-card">
              <div className="mb-4 grid size-[46px] place-items-center rounded-xl bg-icon-tile text-michigan-blue">
                <LineIcon name={svc.icon} />
              </div>
              <div className="mb-1.5 text-lg font-bold text-navy">{svc.name}</div>
              <div className="text-[14.5px] leading-[1.55] text-muted text-pretty">
                {svc.desc}
              </div>
              <div className="mt-3.5 text-sm font-bold text-michigan-blue">
                Find pros →
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="pros" className="container-site pt-[88px]">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h2 className="mb-2.5 text-[clamp(28px,3vw,38px)] font-extrabold tracking-[-0.8px] text-navy">
              Garage Door Pros Near You
            </h2>
            <p className="m-0 text-base text-muted">
              Local Michigan companies — compare services and service
              areas across the state.
            </p>
          </div>
          <Link href="/companies/" className="text-[15px] font-bold">
            Michigan garage door companies →
          </Link>
        </div>
        <CompanyCardGrid
          companies={topCompanies}
          showBeFeatured
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
          onQuoteClick={() => openQuote()}
        />
      </section>

      <section id="cities" className="container-site pt-[88px]">
        <div
          data-two-col="1"
          className="grid items-start gap-12"
          style={{ gridTemplateColumns: "0.9fr 1.1fr" }}
        >
          <div>
            <h2 className="mb-3 text-[clamp(28px,3vw,38px)] font-extrabold tracking-[-0.8px] text-navy">
              Find Garage Door Pros by City
            </h2>
            <p className="mb-6 text-[16.5px] leading-[1.6] text-muted text-pretty">
              Start with high-demand repair markets — Holland, Traverse City,
              Kalamazoo, Grand Rapids, and Detroit — then browse other Michigan
              cities for companies that serve your ZIP.
            </p>
            <Link href="/cities/" className="btn-navy !px-5 !py-3 !text-[14.5px]">
              View All Michigan Cities →
            </Link>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
            {homepageCities.map((city) => (
              <Link
                key={city.slug}
                href={`/cities/${city.slug}/`}
                className="city-chip"
              >
                <PinIcon className="shrink-0 text-faint" />
                {city.name}
              </Link>
            ))}
          </div>
        </div>
        {repairHubs.length > 0 ? (
          <div className="mt-10 max-w-[72ch]">
            <h3 className="mb-3 text-[18px] font-extrabold tracking-[-0.3px] text-navy">
              Garage door repair in top Michigan markets
            </h3>
            <p className="m-0 text-[15.5px] leading-[1.65] text-muted text-pretty">
              Compare local repair listings for{" "}
              {repairHubs.map((city, index) => (
                <span key={city.slug}>
                  {index > 0 ? (index === repairHubs.length - 1 ? ", and " : ", ") : null}
                  <Link
                    href={`/cities/${city.slug}/garage-door-repair/`}
                    className="font-bold text-michigan-blue hover:underline"
                  >
                    {city.name} garage door repair
                  </Link>
                </span>
              ))}
              , or open each city hub above to compare companies.
            </p>
            <p className="mt-4 mb-0 text-[15.5px] leading-[1.65] text-muted text-pretty">
              Also see{" "}
              <Link
                href="/emergency-garage-door-repair/"
                className="font-bold text-michigan-blue hover:underline"
              >
                emergency 24/7 garage door repair
              </Link>
              ,{" "}
              <Link
                href="/cost/broken-springs/"
                className="font-bold text-michigan-blue hover:underline"
              >
                spring repair costs
              </Link>
              ,{" "}
              <Link
                href="/cost/garage-door-openers/"
                className="font-bold text-michigan-blue hover:underline"
              >
                opener repair &amp; replacement costs
              </Link>
              , and{" "}
              <Link
                href="/cost/cable-repair/"
                className="font-bold text-michigan-blue hover:underline"
              >
                cable repair costs
              </Link>
              .
            </p>
          </div>
        ) : null}
      </section>

      <section id="how" className="container-site pt-[88px]">
        <h2 className="mb-11 text-center text-[clamp(28px,3vw,38px)] font-extrabold tracking-[-0.8px] text-navy">
          Find the Right Garage Door Pro in 3 Steps
        </h2>
        <div className="mx-auto max-w-[760px] divide-y divide-border overflow-hidden rounded-lg border border-border bg-white">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="flex gap-5 px-6 py-[22px] sm:gap-7 sm:px-8"
            >
              <div className="shrink-0 pt-0.5 text-sm font-extrabold tracking-[2px] text-bright-blue">
                {item.step}
              </div>
              <div>
                <div className="mb-1 text-[18px] font-extrabold text-navy">
                  {item.title}
                </div>
                <div className="text-[15px] leading-[1.6] text-muted">
                  {item.desc}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-8 mb-0 text-center text-[15px] text-muted">
          Not sure what&apos;s wrong?{" "}
          <Link
            href="/diagnose/"
            className="font-bold text-michigan-blue hover:underline"
          >
            Try the garage door diagnoser →
          </Link>
        </p>
      </section>

      <section className="container-site pt-[88px]">
        <div
          data-two-col="1"
          className="grid items-center gap-12"
          style={{ gridTemplateColumns: "1fr 1fr" }}
        >
          <div>
            <h2 className="mb-3.5 text-[clamp(28px,3vw,38px)] font-extrabold tracking-[-0.8px] text-navy text-balance">
              A Better Way to Find Local Garage Door Service
            </h2>
            <p className="m-0 text-[16.5px] leading-[1.6] text-muted text-pretty">
              One place to see who serves your city, what they do, and what other
              homeowners say — instead of calling down a list.
            </p>
          </div>
          <div className="grid gap-3.5">
            {TRUST_POINTS.map((tp) => (
              <div
                key={tp.id}
                className="flex gap-4 rounded-[14px] border border-border bg-white px-5 py-[18px]"
              >
                <div className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-icon-tile text-michigan-blue">
                  <LineIcon name={tp.id} size={22} />
                </div>
                <div>
                  <div className="mb-0.5 text-base font-extrabold text-navy">
                    {tp.title}
                  </div>
                  <div className="text-[14.5px] leading-[1.55] text-muted">
                    {tp.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-site mt-[88px]">
        <CtaBand
          title="Need Garage Door Help?"
          subtitle="Tell us what you need and where you're located. We'll help you find garage-door professionals serving your area."
          primaryLabel="Find a Garage Door Pro →"
          onPrimaryClick={() => openQuote()}
          secondaryLabel="Browse Local Companies"
          secondaryHref="#pros"
        />
      </section>

      <section id="companies" className="container-site py-[88px]">
        <div
          data-two-col="1"
          className="grid items-center gap-12 rounded-[20px] border border-border bg-white p-[clamp(32px,4vw,56px)]"
          style={{ gridTemplateColumns: "1.1fr 0.9fr" }}
        >
          <div>
            <div className="mb-[18px] inline-block rounded-full bg-icon-tile px-3 py-1.5 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
              For Garage Door Companies
            </div>
            <h2 className="mb-3 text-[clamp(26px,3vw,36px)] font-extrabold tracking-[-0.8px] text-navy">
              Own a Garage Door Company?
            </h2>
            <p className="mb-[26px] text-[16.5px] leading-[1.6] text-muted text-pretty">
              Get homeowner quote requests in your service area for garage-door
              repair, installation, maintenance, and emergency service.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/for-companies/#claim" className="btn-navy">
                Claim Your Free Page
              </Link>
              <Link href="/for-companies/#featured" className="btn-outline !rounded-xl !px-6 !py-3.5 !text-[15px]">
                Learn About Pro Profiles
              </Link>
            </div>
          </div>
          <div className="grid gap-3">
            {PRO_BENEFITS.map((b) => (
              <div
                key={b}
                className="flex items-center gap-3 text-[15px] font-semibold text-text"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-success-bg text-[13px] font-extrabold text-success">
                  ✓
                </span>
                {b}
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
      <MobileCta
        label="Find a Garage Door Pro"
        onClick={() => openQuote()}
      />
      <LeadModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialLead={modalLead}
        initialStep={modalStep}
      />
    </>
  );
}
