"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { City } from "@/data/cities";
import {
  DIAGNOSE_DOOR_TYPES,
  DIAGNOSE_OPENER_OPTIONS,
  DIAGNOSE_SAFETY_OPTIONS,
  DIAGNOSE_SYMPTOMS,
  DIAGNOSE_URGENCY_OPTIONS,
  type DiagnoseAnswers,
  type DiagnoseDoorType,
  type DiagnoseOpenerOption,
  type DiagnoseSafetyOption,
  type DiagnoseSymptomId,
  type DiagnoseUrgencyOption,
} from "@/data/diagnose";
import {
  buildDiagnoseQuoteHref,
  diagnosisCostHint,
  resolveDiagnosis,
} from "@/lib/diagnose";
import { recordDiagnoseFunnelEvent } from "@/lib/diagnose-funnel-client";
import { trackGrowth } from "@/lib/analytics";
import { MaintenanceReminderSignup } from "@/components/MaintenanceReminderSignup";

type Step = "symptom" | "details" | "urgency" | "result";

const STEPS: Step[] = ["symptom", "details", "urgency", "result"];

export function DiagnoseWizard({ cities }: { cities: City[] }) {
  const [step, setStep] = useState<Step>("symptom");
  const [symptomId, setSymptomId] = useState<DiagnoseSymptomId | "">("");
  const [doorType, setDoorType] = useState<DiagnoseDoorType | "">("");
  const [hasOpener, setHasOpener] = useState<DiagnoseOpenerOption | "">("");
  const [safetyConcern, setSafetyConcern] =
    useState<DiagnoseSafetyOption | "">("");
  const [urgency, setUrgency] = useState<DiagnoseUrgencyOption | "">("");
  const [citySlug, setCitySlug] = useState("");
  const startedRef = useRef(false);
  const completedRef = useRef(false);

  const answers: DiagnoseAnswers | null = useMemo(() => {
    if (!symptomId || !doorType || !hasOpener || !safetyConcern || !urgency) {
      return null;
    }
    return {
      symptomId,
      doorType,
      hasOpener,
      safetyConcern,
      urgency,
    };
  }, [symptomId, doorType, hasOpener, safetyConcern, urgency]);

  const result = answers ? resolveDiagnosis(answers) : null;
  const costHint = result ? diagnosisCostHint(result) : null;
  const selectedCity = cities.find((c) => c.slug === citySlug);

  const quoteHref = result
    ? buildDiagnoseQuoteHref(result, {
        city: selectedCity?.slug,
        cityName: selectedCity?.name,
      })
    : "/get-a-quote/?src=diagnose";

  const markStarted = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    recordDiagnoseFunnelEvent("start");
    trackGrowth("diagnose_started");
  };

  useEffect(() => {
    if (step !== "result" || !result || completedRef.current) return;
    completedRef.current = true;
    recordDiagnoseFunnelEvent("complete");
    trackGrowth("diagnose_completed", { symptom: result.symptomId });
  }, [step, result]);

  const stepIndex = STEPS.indexOf(step);

  const detailsReady = !!doorType && !!hasOpener && !!safetyConcern;
  const canContinue =
    (step === "symptom" && !!symptomId) ||
    (step === "details" && detailsReady) ||
    (step === "urgency" && !!urgency);

  const goNext = () => {
    if (step === "symptom" && symptomId) {
      markStarted();
      setStep("details");
      return;
    }
    if (step === "details" && detailsReady) {
      setStep("urgency");
      return;
    }
    if (step === "urgency" && urgency) {
      setStep("result");
    }
  };

  const goBack = () => {
    if (step === "details") setStep("symptom");
    else if (step === "urgency") setStep("details");
    else if (step === "result") setStep("urgency");
  };

  const reset = () => {
    setStep("symptom");
    setSymptomId("");
    setDoorType("");
    setHasOpener("");
    setSafetyConcern("");
    setUrgency("");
    setCitySlug("");
    completedRef.current = false;
  };

  const onCtaClick = () => {
    recordDiagnoseFunnelEvent("cta");
    trackGrowth("diagnose_cta", {
      service: result?.service ?? "unknown",
      symptom: result?.symptomId ?? "unknown",
    });
  };

  return (
    <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_16px_44px_rgba(16,42,67,0.07)] sm:p-7">
      <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        Guided check · Step {Math.min(stepIndex + 1, 3)} of 3
      </div>
      <div className="mb-5 flex gap-1.5">
        {STEPS.slice(0, 3).map((s, i) => (
          <div
            key={s}
            className="h-1 flex-1 rounded-sm"
            style={{ background: i <= stepIndex ? "#2F80ED" : "#E4E9F0" }}
          />
        ))}
      </div>

      {step === "symptom" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            What&apos;s going wrong?
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            Pick the symptom that matches best. You&apos;ll answer a few quick
            follow-ups next.
          </p>
          <div className="grid gap-2.5">
            {DIAGNOSE_SYMPTOMS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`rounded-xl border px-4 py-3.5 text-left transition-colors ${
                  symptomId === s.id
                    ? "border-bright-blue bg-[#F3F8FD]"
                    : "border-border bg-white hover:border-bright-blue"
                }`}
                onClick={() => setSymptomId(s.id)}
              >
                <div className="text-[15px] font-bold text-navy">{s.label}</div>
                <div className="mt-1 text-[13px] leading-[1.45] text-muted">
                  {s.short}
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {step === "details" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            A few details
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            These help narrow the likely cause and whether it&apos;s DIY-safe.
          </p>

          <fieldset className="mb-5">
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Door type
            </legend>
            <div className="flex flex-wrap gap-2">
              {DIAGNOSE_DOOR_TYPES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${doorType === opt.id ? "is-selected" : ""}`}
                  onClick={() => setDoorType(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mb-5">
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Do you have an opener?
            </legend>
            <div className="flex flex-wrap gap-2">
              {DIAGNOSE_OPENER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${hasOpener === opt.id ? "is-selected" : ""}`}
                  onClick={() => setHasOpener(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Safety concern?
            </legend>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {DIAGNOSE_SAFETY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${safetyConcern === opt.id ? "is-selected" : ""}`}
                  onClick={() => setSafetyConcern(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      ) : null}

      {step === "urgency" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            How soon do you need help?
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            We&apos;ll pre-fill urgency on your quote request. City is optional.
          </p>
          <div className="mb-5 flex flex-wrap gap-2">
            {DIAGNOSE_URGENCY_OPTIONS.map((opt) => (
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
          <label className="block">
            <span className="mb-2 block text-[13px] font-extrabold text-navy">
              City (optional)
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
            Result
          </div>
          <h2 className="mb-2 text-[24px] font-extrabold tracking-[-0.5px] text-navy">
            {result.title}
          </h2>
          <p className="mb-4 text-[15px] leading-[1.55] text-muted">
            <strong className="text-navy">Likely cause:</strong>{" "}
            {result.likelyCause}
          </p>
          <p className="mb-5 text-[15px] leading-[1.6] text-muted text-pretty">
            {result.explanation}
          </p>

          <div
            className={`mb-5 rounded-xl border px-4 py-3.5 ${
              result.diySafe
                ? "border-[#B7E0C4] bg-[#F3FBF6]"
                : "border-[#F0C7A8] bg-[#FFF8F2]"
            }`}
          >
            <div className="text-[14px] font-extrabold text-navy">
              {result.diySafe
                ? "Some checks are DIY-safe"
                : "Call a pro — not DIY-safe"}
            </div>
            {result.safetyNote ? (
              <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
                {result.safetyNote}
              </p>
            ) : null}
            {result.diyTips.length > 0 ? (
              <ul className="mt-2 mb-0 list-disc space-y-1 pl-5 text-[13.5px] leading-[1.5] text-muted">
                {result.diyTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {costHint ? (
            <p className="mb-5 text-[13.5px] leading-[1.55] text-muted text-pretty">
              {costHint}{" "}
              <Link
                href={`/cost/${result.costServiceSlug}/`}
                className="font-bold text-michigan-blue hover:underline"
              >
                See cost guide →
              </Link>
              {" · "}
              <Link
                href="/garage-door-cost-estimator/"
                className="font-bold text-michigan-blue hover:underline"
              >
                Cost estimator →
              </Link>
            </p>
          ) : null}

          {result.relatedGuideSlug ? (
            <p className="mb-5 text-[13.5px] text-muted">
              Want more detail?{" "}
              <Link
                href={`/blog/${result.relatedGuideSlug}/`}
                className="font-bold text-michigan-blue hover:underline"
              >
                Read the related guide →
              </Link>
            </p>
          ) : null}

          <div className="mb-4 rounded-xl border border-border bg-bg px-4 py-3 text-[13.5px] text-muted">
            Quote will be pre-filled with{" "}
            <strong className="text-navy">{result.service}</strong>
            {" · "}
            <strong className="text-navy">{result.timing}</strong>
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
              Get a matched quote →
            </Link>
            <button
              type="button"
              onClick={reset}
              className="btn-outline !px-5 !py-3 !text-[14.5px]"
            >
              Start over
            </button>
          </div>

          <div className="mt-5">
            <MaintenanceReminderSignup
              sourcePage="diagnose"
              initialLocation={selectedCity?.name ?? ""}
              variant="compact"
            />
          </div>
        </div>
      ) : null}

      {step !== "result" ? (
        <div className="mt-6 flex items-center justify-between gap-3">
          {step === "symptom" ? (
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
            {step === "urgency" ? "See result →" : "Continue →"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
