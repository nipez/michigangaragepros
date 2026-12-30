"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { City } from "@/data/cities";
import {
  REPAIR_REPLACE_BUDGETS,
  REPAIR_REPLACE_DAMAGE_TYPES,
  REPAIR_REPLACE_DOOR_AGES,
  REPAIR_REPLACE_OPENER_AGES,
  type RepairReplaceAnswers,
  type RepairReplaceBudget,
  type RepairReplaceDamageType,
  type RepairReplaceDoorAge,
  type RepairReplaceOpenerAge,
} from "@/data/repairReplace";
import {
  buildRepairReplaceQuoteHref,
  resolveRepairReplace,
} from "@/lib/repair-replace";
import { recordRepairReplaceFunnelEvent } from "@/lib/repair-replace-funnel-client";
import { trackGrowth } from "@/lib/analytics";
import { formatCostRange } from "@/data/serviceCosts";
import { MaintenanceReminderSignup } from "@/components/MaintenanceReminderSignup";

type Step = "damage" | "ages" | "budget" | "result";

const STEPS: Step[] = ["damage", "ages", "budget", "result"];

function leanTone(lean: "repair" | "replace" | "get_both") {
  if (lean === "repair") {
    return "border-[#B7E0C4] bg-[#F3FBF6]";
  }
  if (lean === "replace") {
    return "border-[#F0C7A8] bg-[#FFF8F2]";
  }
  return "border-[#C9D7EA] bg-[#F3F8FD]";
}

export function RepairReplaceWizard({ cities }: { cities: City[] }) {
  const [step, setStep] = useState<Step>("damage");
  const [damageType, setDamageType] = useState<RepairReplaceDamageType | "">(
    "",
  );
  const [doorAge, setDoorAge] = useState<RepairReplaceDoorAge | "">("");
  const [openerAge, setOpenerAge] = useState<RepairReplaceOpenerAge | "">("");
  const [budget, setBudget] = useState<RepairReplaceBudget | "">("");
  const [citySlug, setCitySlug] = useState("");
  const startedRef = useRef(false);
  const completedRef = useRef(false);

  const answers: RepairReplaceAnswers | null = useMemo(() => {
    if (!damageType || !doorAge || !openerAge || !budget) return null;
    return { damageType, doorAge, openerAge, budget };
  }, [damageType, doorAge, openerAge, budget]);

  const result = answers ? resolveRepairReplace(answers) : null;
  const selectedCity = cities.find((c) => c.slug === citySlug);

  const quoteHref = result
    ? buildRepairReplaceQuoteHref(result, {
        city: selectedCity?.slug,
        cityName: selectedCity?.name,
      })
    : "/get-a-quote/?src=repair-replace";

  const markStarted = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    recordRepairReplaceFunnelEvent("start");
    trackGrowth("repair_replace_started");
  };

  useEffect(() => {
    if (step !== "result" || !result || completedRef.current) return;
    completedRef.current = true;
    recordRepairReplaceFunnelEvent("complete");
    trackGrowth("repair_replace_completed", { lean: result.lean });
  }, [step, result]);

  const stepIndex = STEPS.indexOf(step);
  const agesReady = !!doorAge && !!openerAge;
  const canContinue =
    (step === "damage" && !!damageType) ||
    (step === "ages" && agesReady) ||
    (step === "budget" && !!budget);

  const goNext = () => {
    if (step === "damage" && damageType) {
      markStarted();
      setStep("ages");
      return;
    }
    if (step === "ages" && agesReady) {
      setStep("budget");
      return;
    }
    if (step === "budget" && budget) {
      setStep("result");
    }
  };

  const goBack = () => {
    if (step === "ages") setStep("damage");
    else if (step === "budget") setStep("ages");
    else if (step === "result") setStep("budget");
  };

  const reset = () => {
    setStep("damage");
    setDamageType("");
    setDoorAge("");
    setOpenerAge("");
    setBudget("");
    setCitySlug("");
    completedRef.current = false;
  };

  const onCtaClick = () => {
    recordRepairReplaceFunnelEvent("cta");
    trackGrowth("repair_replace_cta", {
      lean: result?.lean ?? "unknown",
      service: result?.service ?? "unknown",
    });
  };

  return (
    <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_16px_44px_rgba(16,42,67,0.07)] sm:p-7">
      <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        Decision helper · Step {Math.min(stepIndex + 1, 3)} of 3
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

      {step === "damage" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            What&apos;s going wrong?
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            Pick the closest match. We&apos;ll ask about door age, opener age,
            and budget next — then give an honest lean, not a sales pitch.
          </p>
          <div className="grid gap-2.5">
            {REPAIR_REPLACE_DAMAGE_TYPES.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`rounded-xl border px-4 py-3.5 text-left transition-colors ${
                  damageType === d.id
                    ? "border-bright-blue bg-[#F3F8FD]"
                    : "border-border bg-white hover:border-bright-blue"
                }`}
                onClick={() => setDamageType(d.id)}
              >
                <div className="text-[15px] font-bold text-navy">{d.label}</div>
                <div className="mt-1 text-[13px] leading-[1.45] text-muted">
                  {d.short}
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {step === "ages" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            How old is the equipment?
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            Age tips the scale when panels or insulation are already tired.
          </p>

          <fieldset className="mb-5">
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Door age
            </legend>
            <div className="flex flex-wrap gap-2">
              {REPAIR_REPLACE_DOOR_AGES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${doorAge === opt.id ? "is-selected" : ""}`}
                  onClick={() => setDoorAge(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-[13px] font-extrabold text-navy">
              Opener age
            </legend>
            <div className="flex flex-wrap gap-2">
              {REPAIR_REPLACE_OPENER_AGES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${openerAge === opt.id ? "is-selected" : ""}`}
                  onClick={() => setOpenerAge(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      ) : null}

      {step === "budget" ? (
        <>
          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.4px] text-navy sm:text-[24px]">
            What&apos;s your budget mindset?
          </h2>
          <p className="mb-5 text-[14.5px] leading-[1.55] text-muted">
            This does not change the safety guidance — it only nudges how we
            phrase the recommendation. City is optional for quote prefill.
          </p>
          <div className="mb-5 grid gap-2.5">
            {REPAIR_REPLACE_BUDGETS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`rounded-xl border px-4 py-3.5 text-left transition-colors ${
                  budget === opt.id
                    ? "border-bright-blue bg-[#F3F8FD]"
                    : "border-border bg-white hover:border-bright-blue"
                }`}
                onClick={() => setBudget(opt.id)}
              >
                <div className="text-[15px] font-bold text-navy">{opt.label}</div>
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
            Recommendation
          </div>
          <h2 className="mb-2 text-[24px] font-extrabold tracking-[-0.5px] text-navy">
            {result.title}
          </h2>
          <p className="mb-5 text-[15px] leading-[1.6] text-muted text-pretty">
            {result.summary}
          </p>

          <div
            className={`mb-5 rounded-xl border px-4 py-3.5 ${leanTone(result.lean)}`}
          >
            <div className="text-[14px] font-extrabold text-navy">
              Why this lean
            </div>
            <ul className="mt-2 mb-0 list-disc space-y-1 pl-5 text-[13.5px] leading-[1.5] text-muted">
              {result.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {result.openerNote ? (
              <p className="mt-2.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
                {result.openerNote}
              </p>
            ) : null}
            {result.caveats.length > 0 ? (
              <ul className="mt-2 mb-0 list-disc space-y-1 pl-5 text-[13.5px] leading-[1.5] text-muted">
                {result.caveats.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {result.costHints.length > 0 ? (
            <div className="mb-5">
              <div className="mb-2 text-[13px] font-extrabold text-navy">
                Michigan planning ranges (not a quote)
              </div>
              <ul className="mb-2 list-disc space-y-1.5 pl-5 text-[13.5px] leading-[1.5] text-muted">
                {result.costHints.map((h) => (
                  <li key={`${h.role}-${h.serviceSlug}-${h.lineLabel}`}>
                    <span className="font-semibold text-navy">
                      {h.role === "replace" ? "Replace" : "Repair"}:
                    </span>{" "}
                    {h.lineLabel.toLowerCase()}{" "}
                    <strong className="text-navy">
                      {formatCostRange(h.low, h.high)}
                    </strong>
                  </li>
                ))}
              </ul>
              <p className="mb-0 text-[13px] leading-[1.5] text-muted text-pretty">
                Figures reuse our existing cost guides — parts, door size, and
                urgency change the total.{" "}
                <Link
                  href={`/cost/${result.primaryCostServiceSlug}/`}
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
            </div>
          ) : null}

          <p className="mb-5 text-[13.5px] text-muted">
            Want the full checklist?{" "}
            <Link
              href={`/blog/${result.relatedGuideSlug}/`}
              className="font-bold text-michigan-blue hover:underline"
            >
              Read the related guide →
            </Link>
          </p>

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
              Request quotes from local pros →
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
          {step === "damage" ? (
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
            {step === "budget" ? "See recommendation →" : "Continue →"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
