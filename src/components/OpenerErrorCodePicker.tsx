"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { City } from "@/data/cities";
import type {
  OpenerBrand,
  OpenerCodeGeneration,
  OpenerErrorCode,
} from "@/data/openerErrorCodes";
import {
  buildOpenerErrorCodeQuoteHref,
  lookupOpenerErrorCode,
} from "@/lib/opener-error-codes";
import { recordErrorCodesFunnelEvent } from "@/lib/error-codes-funnel-client";
import { trackGrowth } from "@/lib/analytics";

function severityLabel(severity: OpenerErrorCode["severity"]): string {
  switch (severity) {
    case "diy":
      return "Usually DIY-safe checks first";
    case "caution":
      return "Careful DIY — call a pro if unsure";
    case "pro":
      return "Call a pro";
  }
}

function CodeResult({
  brand,
  generation,
  code,
  cities,
}: {
  brand: OpenerBrand;
  generation: OpenerCodeGeneration;
  code: OpenerErrorCode;
  cities: City[];
}) {
  const [citySlug, setCitySlug] = useState("");
  const selectedCity = cities.find((c) => c.slug === citySlug);
  const lookup = lookupOpenerErrorCode({
    brandSlug: brand.slug,
    generationId: generation.id,
    codeId: code.id,
  });
  const quoteHref = lookup
    ? buildOpenerErrorCodeQuoteHref(lookup, {
        city: selectedCity?.slug,
        cityName: selectedCity?.name,
      })
    : "/get-a-quote/?src=error-codes&service=Garage+Door+Opener";

  const onCtaClick = () => {
    recordErrorCodesFunnelEvent("cta");
    trackGrowth("error_codes_cta", {
      brand: brand.slug,
      code: code.id,
    });
  };

  return (
    <div
      id={`code-${generation.id}-${code.id}`}
      className="scroll-mt-24 rounded-2xl border border-bright-blue bg-[#F3F8FD] p-5 sm:p-6"
    >
      <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        {severityLabel(code.severity)}
      </div>
      <h3 className="mb-1 text-[20px] font-extrabold tracking-[-0.3px] text-navy">
        {code.pattern}
      </h3>
      <p className="mb-4 text-[14.5px] leading-[1.55] text-muted">
        {generation.label} · {brand.alsoKnownAs[0]}
      </p>

      <div className="mb-4 grid gap-3">
        <div>
          <div className="mb-1 text-[13px] font-extrabold text-navy">
            What it means
          </div>
          <p className="m-0 text-[14.5px] leading-[1.55] text-muted">
            {code.meaning}
          </p>
        </div>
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
            Safe checks
          </div>
          <ul className="m-0 list-disc space-y-1.5 pl-5 text-[14.5px] leading-[1.55] text-muted">
            {code.diyChecks.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-[#F0C7C0] bg-[#FFF8F6] px-4 py-3">
          <div className="mb-1 text-[13px] font-extrabold text-navy">
            Call a pro when
          </div>
          <p className="m-0 text-[14.5px] leading-[1.55] text-muted">
            {code.callPro}
          </p>
        </div>
      </div>

      <p className="mb-4 text-[12.5px] leading-[1.5] text-faint">
        Source: manufacturer manual / support page for this brand generation —
        see the source links on this page. Codes differ by model generation.
      </p>

      <div className="mb-4">
        <label
          htmlFor={`city-${generation.id}-${code.id}`}
          className="mb-1.5 block text-[13px] font-extrabold text-navy"
        >
          Optional: nearest city for quote matching
        </label>
        <select
          id={`city-${generation.id}-${code.id}`}
          className="field-input max-w-sm"
          value={citySlug}
          onChange={(e) => setCitySlug(e.target.value)}
        >
          <option value="">Statewide / enter ZIP on the next step</option>
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href={quoteHref}
          className="btn-primary"
          onClick={onCtaClick}
        >
          Get opener repair quotes
        </Link>
        <Link href="/diagnose/" className="btn-outline">
          Broader door diagnoser →
        </Link>
      </div>
    </div>
  );
}

export function OpenerErrorCodePicker({
  brand,
  cities,
}: {
  brand: OpenerBrand;
  cities: City[];
}) {
  const [generationId, setGenerationId] = useState(brand.generations[0]?.id ?? "");
  const [codeId, setCodeId] = useState("");
  const viewedRef = useRef(false);
  const lookedUpRef = useRef<string | null>(null);

  const generation =
    brand.generations.find((g) => g.id === generationId) ?? brand.generations[0];
  const selectedCode = generation?.codes.find((c) => c.id === codeId) ?? null;

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    recordErrorCodesFunnelEvent("view");
    trackGrowth("error_codes_viewed", { brand: brand.slug });
  }, [brand.slug]);

  useEffect(() => {
    if (!selectedCode || !generation) return;
    const key = `${generation.id}:${selectedCode.id}`;
    if (lookedUpRef.current === key) return;
    lookedUpRef.current = key;
    recordErrorCodesFunnelEvent("lookup");
    trackGrowth("error_codes_lookup", {
      brand: brand.slug,
      generation: generation.id,
      code: selectedCode.id,
    });
  }, [selectedCode, generation, brand.slug]);

  return (
    <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_16px_44px_rgba(16,42,67,0.07)] sm:p-7">
      <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        Interactive lookup
      </div>
      <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
        Match your blink pattern
      </h2>
      <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
        Pick the generation that matches your opener, then the flash pattern.
        Full code lists below stay readable without JavaScript.
      </p>

      {brand.generations.length > 1 ? (
        <fieldset className="mb-5">
          <legend className="mb-2 text-[13px] font-extrabold text-navy">
            Opener generation
          </legend>
          <div className="grid gap-2">
            {brand.generations.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                  generationId === g.id
                    ? "border-bright-blue bg-[#F3F8FD]"
                    : "border-border bg-white hover:border-bright-blue"
                }`}
                onClick={() => {
                  setGenerationId(g.id);
                  setCodeId("");
                }}
              >
                <div className="text-[15px] font-bold text-navy">{g.label}</div>
                <div className="mt-1 text-[13px] leading-[1.45] text-muted">
                  {g.identify}
                </div>
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {generation ? (
        <>
          <p className="mb-4 rounded-xl border border-border bg-bg px-4 py-3 text-[13.5px] leading-[1.55] text-muted">
            {generation.note}
          </p>
          <fieldset className="mb-5">
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Blink / flash pattern
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {generation.codes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                    codeId === c.id
                      ? "border-bright-blue bg-[#F3F8FD]"
                      : "border-border bg-white hover:border-bright-blue"
                  }`}
                  onClick={() => setCodeId(c.id)}
                >
                  <div className="text-[15px] font-bold text-navy">
                    {c.pattern}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[13px] leading-[1.45] text-muted">
                    {c.meaning}
                  </div>
                </button>
              ))}
            </div>
          </fieldset>
        </>
      ) : null}

      {selectedCode && generation ? (
        <CodeResult
          brand={brand}
          generation={generation}
          code={selectedCode}
          cities={cities}
        />
      ) : (
        <p className="mb-0 text-[14px] text-muted">
          Select a pattern above, or jump to a code in the list below.
        </p>
      )}
    </div>
  );
}

/** Hub-page brand links with a light view beacon. */
export function OpenerErrorCodesHubBeacon() {
  const viewedRef = useRef(false);
  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    recordErrorCodesFunnelEvent("view");
    trackGrowth("error_codes_viewed", { brand: "hub" });
  }, []);
  return null;
}
