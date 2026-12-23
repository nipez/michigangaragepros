"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { City } from "@/data/cities";
import {
  ESTIMATE_DOOR_SIZES,
  ESTIMATE_INCLUDE_OPENER,
  ESTIMATE_JOB_TYPES,
  ESTIMATE_MATERIALS,
  ESTIMATE_OPENER_DRIVES,
  ESTIMATE_REGIONS,
  ESTIMATE_URGENCY_OPTIONS,
  type EstimateAnswers,
  type EstimateDoorSize,
  type EstimateIncludeOpener,
  type EstimateJobTypeId,
  type EstimateMaterial,
  type EstimateOpenerDrive,
  type EstimateRegionId,
  type EstimateUrgency,
} from "@/data/estimate";
import { formatCostRange } from "@/data/serviceCosts";
import {
  buildEstimateQuoteHref,
  computeEstimate,
  estimateOptionsForJob,
} from "@/lib/estimate";
import { recordEstimateFunnelEvent } from "@/lib/estimate-funnel-client";
import { trackGrowth } from "@/lib/analytics";

type Step = "job" | "options" | "result";

const STEPS: Step[] = ["job", "options", "result"];

export function EstimateWizard({ cities }: { cities: City[] }) {
  const [step, setStep] = useState<Step>("job");
  const [jobTypeId, setJobTypeId] = useState<EstimateJobTypeId | "">("");
  const [doorSize, setDoorSize] = useState<EstimateDoorSize>("unsure");
  const [material, setMaterial] = useState<EstimateMaterial>("unsure");
  const [openerDrive, setOpenerDrive] =
    useState<EstimateOpenerDrive>("unsure");
  const [urgency, setUrgency] = useState<EstimateUrgency | "">("");
  const [regionId, setRegionId] = useState<EstimateRegionId>("statewide");
  const [includeOpener, setIncludeOpener] =
    useState<EstimateIncludeOpener>("no");
  const [citySlug, setCitySlug] = useState("");
  const startedRef = useRef(false);
  const completedRef = useRef(false);

  const optionFlags = jobTypeId
    ? estimateOptionsForJob(jobTypeId)
    : {
        doorSize: false,
        material: false,
        openerDrive: false,
        includeOpener: false,
      };

  const answers: EstimateAnswers | null = useMemo(() => {
    if (!jobTypeId || !urgency) return null;
    return {
      jobTypeId,
      doorSize,
      material,
      openerDrive,
      urgency,
      regionId,
      includeOpener,
    };
  }, [
    jobTypeId,
    doorSize,
    material,
    openerDrive,
    urgency,
    regionId,
    includeOpener,
  ]);

  const result = answers ? computeEstimate(answers) : null;
  const selectedCity = cities.find((c) => c.slug === citySlug);

  const quoteHref = result
    ? buildEstimateQuoteHref(result, {
        city: selectedCity?.slug,
        cityName: selectedCity?.name,
      })
    : "/get-a-quote/?src=estimator";

  const markStarted = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    recordEstimateFunnelEvent("start");
    trackGrowth("estimate_started");
  };

  useEffect(() => {
    if (step !== "result" || !result || completedRef.current) return;
    completedRef.current = true;
    recordEstimateFunnelEvent("complete");
    trackGrowth("estimate_completed", { job: result.jobTypeId });
  }, [step, result]);

  const stepIndex = STEPS.indexOf(step);
  const canContinue =
    (step === "job" && !!jobTypeId) || (step === "options" && !!urgency);

  const goNext = () => {
    if (step === "job" && jobTypeId) {
      markStarted();
      setStep("options");
      return;
    }
    if (step === "options" && urgency) {
      setStep("result");
    }
  };

  const goBack = () => {
    if (step === "options") setStep("job");
    else if (step === "result") setStep("options");
  };

  const reset = () => {
    setStep("job");
    setJobTypeId("");
    setDoorSize("unsure");
    setMaterial("unsure");
    setOpenerDrive("unsure");
    setUrgency("");
    setRegionId("statewide");
    setIncludeOpener("no");
    setCitySlug("");
    completedRef.current = false;
  };

  const onCtaClick = () => {
    recordEstimateFunnelEvent("cta");
    trackGrowth("estimate_cta", {
      service: result?.service ?? "unknown",
      job: result?.jobTypeId ?? "unknown",
    });
  };

  return (
    <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_16px_44px_rgba(16,42,67,0.07)] sm:p-7">
      <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        Cost estimator · Step {Math.min(stepIndex + 1, 2)} of 2
      </div>
      <div className="mb-5 flex gap-1.5">
        {STEPS.slice(0, 2).map((s, i) => (
          <div
            key={s}
            className="h-1 flex-1 rounded-sm"
            style={{ background: i <= stepIndex ? "#2F80ED" : "#E4E9F0" }}
          />
        ))}
      </div>

      {step === "job" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            What work do you need?
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            Pick the job that fits best. Ranges come from this site&apos;s
            Michigan cost guides — planning estimates, not quotes.
          </p>
          <div className="grid gap-2.5">
            {ESTIMATE_JOB_TYPES.map((j) => (
              <button
                key={j.id}
                type="button"
                className={`rounded-xl border px-4 py-3.5 text-left transition-colors ${
                  jobTypeId === j.id
                    ? "border-bright-blue bg-[#F3F8FD]"
                    : "border-border bg-white hover:border-bright-blue"
                }`}
                onClick={() => setJobTypeId(j.id)}
              >
                <div className="text-[15px] font-bold text-navy">{j.label}</div>
                <div className="mt-1 text-[13px] leading-[1.45] text-muted">
                  {j.short}
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {step === "options" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            A few details
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            These narrow the planning range using the same assumptions as our
            cost guides.
          </p>

          {optionFlags.doorSize ? (
            <fieldset className="mb-5">
              <legend className="mb-2 text-[13px] font-extrabold text-navy">
                Door size
              </legend>
              <div className="flex flex-wrap gap-2">
                {ESTIMATE_DOOR_SIZES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip ${doorSize === opt.id ? "is-selected" : ""}`}
                    onClick={() => setDoorSize(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {optionFlags.material ? (
            <fieldset className="mb-5">
              <legend className="mb-2 text-[13px] font-extrabold text-navy">
                Material / insulation
              </legend>
              <div className="flex flex-wrap gap-2">
                {ESTIMATE_MATERIALS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip ${material === opt.id ? "is-selected" : ""}`}
                    onClick={() => setMaterial(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {optionFlags.openerDrive ? (
            <fieldset className="mb-5">
              <legend className="mb-2 text-[13px] font-extrabold text-navy">
                Opener drive type
              </legend>
              <div className="flex flex-wrap gap-2">
                {ESTIMATE_OPENER_DRIVES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip ${openerDrive === opt.id ? "is-selected" : ""}`}
                    onClick={() => setOpenerDrive(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {optionFlags.includeOpener ? (
            <fieldset className="mb-5">
              <legend className="mb-2 text-[13px] font-extrabold text-navy">
                Include a new opener?
              </legend>
              <div className="flex flex-wrap gap-2">
                {ESTIMATE_INCLUDE_OPENER.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip ${includeOpener === opt.id ? "is-selected" : ""}`}
                    onClick={() => setIncludeOpener(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          <fieldset className="mb-5">
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              How soon do you need help?
            </legend>
            <div className="flex flex-wrap gap-2">
              {ESTIMATE_URGENCY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${urgency === opt.id ? "is-selected" : ""}`}
                  onClick={() => setUrgency(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mb-5">
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Michigan region
            </legend>
            <div className="flex flex-wrap gap-2">
              {ESTIMATE_REGIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${regionId === opt.id ? "is-selected" : ""}`}
                  onClick={() => setRegionId(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-2 block text-[13px] font-extrabold text-navy">
              City for quote matching (optional)
            </span>
            <select
              value={citySlug}
              onChange={(e) => setCitySlug(e.target.value)}
              className="field-input cursor-pointer"
            >
              <option value="">Skip — I&apos;ll enter ZIP next</option>
              {cities.map((city) => (
                <option key={city.slug} value={city.slug}>
                  {city.name}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}

      {step === "result" && result ? (
        <div>
          <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[0.8px] text-michigan-blue">
            Typical planning range
          </div>
          <h2 className="mb-2 text-[24px] font-extrabold tracking-[-0.5px] text-navy">
            {result.title}
          </h2>
          <p className="mb-1 text-[clamp(28px,4vw,40px)] font-extrabold tracking-[-1px] text-navy">
            {formatCostRange(result.low, result.high)}
          </p>
          <p className="mb-5 text-[14px] leading-[1.55] text-muted text-pretty">
            {result.regionLabel} · typical estimate, not a quote
          </p>

          <div className="mb-5 overflow-hidden rounded-xl border border-border">
            <div className="border-b border-border bg-bg px-4 py-2.5 text-[13px] font-extrabold text-navy">
              Breakdown
            </div>
            <ul className="m-0 list-none divide-y divide-border p-0">
              {result.breakdown.map((line) => (
                <li
                  key={`${line.sourceServiceSlug}-${line.label}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3"
                >
                  <div>
                    <div className="text-[14.5px] font-semibold text-navy">
                      {line.label}
                    </div>
                    {line.note ? (
                      <div className="mt-0.5 text-[12.5px] text-faint">
                        {line.note}
                      </div>
                    ) : null}
                  </div>
                  <div className="text-[14.5px] font-bold text-navy whitespace-nowrap">
                    {formatCostRange(line.low, line.high)}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mb-5 rounded-xl border border-border bg-bg px-4 py-3.5">
            <div className="mb-2 text-[13px] font-extrabold text-navy">
              Assumptions
            </div>
            <ul className="mb-0 list-disc space-y-1 pl-5 text-[13.5px] leading-[1.5] text-muted">
              {result.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>

          <p className="mb-5 text-[13.5px] leading-[1.55] text-muted text-pretty">
            {result.disclaimer}{" "}
            <Link
              href={`/cost/${result.costServiceSlug}/`}
              className="font-bold text-michigan-blue hover:underline"
            >
              See full cost guide →
            </Link>
          </p>

          <div className="mb-4 rounded-xl border border-border bg-bg px-4 py-3 text-[13.5px] text-muted">
            Quote will be pre-filled with{" "}
            <strong className="text-navy">{result.service}</strong>
            {" · "}
            <strong className="text-navy">{result.timing}</strong>
            {" · "}
            <strong className="text-navy">
              {formatCostRange(result.low, result.high)}
            </strong>
            {selectedCity ? (
              <>
                {" · "}
                <strong className="text-navy">{selectedCity.name}</strong>
              </>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href={quoteHref}
              onClick={onCtaClick}
              className="btn-primary inline-flex justify-center !px-6 !py-3.5 !text-[15px]"
            >
              Get quotes from local pros →
            </Link>
            <button
              type="button"
              onClick={reset}
              className="btn-outline !px-5 !py-3 !text-[14.5px]"
            >
              Start over
            </button>
          </div>
        </div>
      ) : null}

      {step !== "result" ? (
        <div className="mt-6 flex items-center justify-between gap-3">
          {step === "job" ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={goBack}
              className="text-[14px] font-bold text-muted hover:text-navy"
            >
              ← Back
            </button>
          )}
          <button
            type="button"
            disabled={!canContinue}
            onClick={goNext}
            className="btn-primary !px-5 !py-3 !text-[14.5px] disabled:cursor-default disabled:opacity-50"
          >
            {step === "options" ? "See estimate →" : "Continue →"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
