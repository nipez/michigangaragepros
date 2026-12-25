"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ISSUE_OPTIONS,
  SERVICE_OPTIONS,
  STEP_SUBS,
  STEP_TITLES,
  TIMING_OPTIONS,
} from "@/data/site";
import { LeadPhotoAttach } from "@/components/LeadPhotoAttach";
import { MaintenanceReminderSignup } from "@/components/MaintenanceReminderSignup";
import { emptyLead, isStepValid, type Lead } from "@/lib/lead";
import { trackGrowth } from "@/lib/analytics";
import { recordQuoteFunnelEvent } from "@/lib/quote-funnel-client";
import type { QuoteSourcePage } from "@/lib/quote-links";

type LeadFormProps = {
  initialLead?: Partial<Lead>;
  initialStep?: number;
  variant?: "page" | "modal";
  onDoneClose?: () => void;
  onExitHref?: string;
  /** When set, consent copy names this company as the primary recipient. */
  companyName?: string;
  /** Funnel source page type for first-party counters. */
  sourcePage?: QuoteSourcePage | string;
  /**
   * Compare shortlist slugs (up to 3). Sent with the lead so routing can
   * prefer claimed shortlisted pros.
   */
  compareSlugs?: string[];
  /** Override the step-5 consent sentence (e.g. compare shortlist). */
  consentCopy?: string;
  /** Override the final submit button label. */
  submitLabel?: string;
};

export function LeadForm({
  initialLead,
  initialStep = 1,
  variant = "page",
  onDoneClose,
  onExitHref = "/",
  companyName = "",
  sourcePage = "other",
  compareSlugs,
  consentCopy,
  submitLabel,
}: LeadFormProps) {
  const [step, setStep] = useState(initialStep);
  const [done, setDone] = useState(false);
  const [routedCount, setRoutedCount] = useState<number | null>(null);
  const [trackingPath, setTrackingPath] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [lead, setLead] = useState<Lead>({ ...emptyLead(), ...initialLead });
  const [photoTokens, setPhotoTokens] = useState<string[]>([]);
  const startedRef = useRef(false);

  const valid = isStepValid(step, lead);
  const setField = <K extends keyof Lead>(key: K, value: Lead[K]) => {
    setLead((prev) => ({ ...prev, [key]: value }));
  };

  const markStarted = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    trackGrowth("quote_started", {
      service: lead.service || "unknown",
      source: sourcePage,
    });
    recordQuoteFunnelEvent("start", sourcePage);
  };

  const submitLead = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const shortlist =
        compareSlugs && compareSlugs.length > 0
          ? compareSlugs
          : lead.compareSlugs && lead.compareSlugs.length > 0
            ? lead.compareSlugs
            : undefined;
      const res = await fetch("/api/leads/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...lead,
          companySlug: lead.companySlug || undefined,
          sourcePage: lead.sourcePage || sourcePage || undefined,
          compareSlugs: shortlist,
          offerId:
            typeof lead.offerId === "number" && lead.offerId > 0
              ? lead.offerId
              : undefined,
          // Optional — form still works with zero photos / without this field.
          photoTokens: photoTokens.length > 0 ? photoTokens : undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        routedCount?: number;
        trackingPath?: string;
        trackingToken?: string;
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || "Unable to submit request");
      }
      const count =
        typeof data?.routedCount === "number" && data.routedCount >= 0
          ? data.routedCount
          : null;
      setRoutedCount(count);
      const path =
        typeof data?.trackingPath === "string" && data.trackingPath.trim()
          ? data.trackingPath.trim()
          : typeof data?.trackingToken === "string" && data.trackingToken.trim()
            ? `/request/${data.trackingToken.trim()}/`
            : null;
      setTrackingPath(path);
      markStarted();
      trackGrowth("quote_submitted", {
        service: lead.service,
        zip: lead.zip,
        timing: lead.timing,
        source: sourcePage,
      });
      // submit counter is bumped server-side in POST /api/leads/ (reliable, once)
      setDone(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Unable to submit request",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (!valid || submitting) return;
    if (step === 1 || (initialStep > 1 && step === initialStep)) {
      markStarted();
    }
    if (step === 5) void submitLead();
    else setStep((s) => s + 1);
  };

  const back = () => setStep((s) => Math.max(1, s - 1));

  if (done) {
    return (
      <div className="px-0 py-6 text-center">
        <div
          className="mx-auto mb-[18px] grid place-items-center rounded-full bg-success-bg font-extrabold text-success"
          style={{
            width: variant === "page" ? 64 : 60,
            height: variant === "page" ? 64 : 60,
            fontSize: variant === "page" ? 28 : 26,
          }}
        >
          ✓
        </div>
        <h2
          className="mb-2.5 font-extrabold text-navy"
          style={{ fontSize: variant === "page" ? 26 : 24 }}
        >
          Request received
        </h2>
        <p
          className="mx-auto mb-6 max-w-[40ch] leading-[1.6] text-muted"
          style={{ fontSize: variant === "page" ? 15.5 : 15 }}
        >
          {routedCount != null && routedCount > 0
            ? `We shared your request with ${routedCount} local claimed pro${routedCount === 1 ? "" : "s"} serving your area. Expect to hear from them soon.`
            : "We\u2019ll match your request with garage-door professionals serving your area. Expect to hear from local pros soon."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {trackingPath ? (
            <Link
              href={trackingPath}
              className="btn-navy inline-block !rounded-[11px] !px-[26px] !py-[13px] !text-[15px] !font-bold"
            >
              Track your request
            </Link>
          ) : null}
          {variant === "modal" && onDoneClose ? (
            <button
              type="button"
              onClick={onDoneClose}
              className="inline-block rounded-[11px] border border-border bg-white px-[26px] py-[13px] text-[15px] font-bold text-navy"
            >
              Done
            </button>
          ) : (
            <Link
              href={onExitHref}
              className={
                trackingPath
                  ? "inline-block rounded-[11px] border border-border bg-white px-[26px] py-[13px] text-[15px] font-bold text-navy"
                  : "btn-navy inline-block !rounded-[11px] !px-[26px] !py-[13px] !text-[15px] !font-bold"
              }
            >
              Back to Home
            </Link>
          )}
        </div>
        <p className="mx-auto mt-4 max-w-[40ch] text-[13.5px] leading-[1.5] text-muted">
          Lost your link later?{" "}
          <Link
            href="/request/find/"
            className="font-semibold text-michigan-blue underline-offset-2 hover:underline"
          >
            Find my request
          </Link>
        </p>
        <div className="mx-auto mt-6 max-w-[520px] text-left">
          <MaintenanceReminderSignup
            sourcePage="quote"
            initialLocation={lead.zip || ""}
            variant="compact"
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        Get a Free Quote · Step {step} of 5
      </div>
      <h2
        className="mb-1.5 font-extrabold tracking-[-0.5px] text-navy"
        style={{ fontSize: variant === "page" ? 26 : 22 }}
      >
        {STEP_TITLES[step]}
      </h2>
      <p
        className="mb-5 text-muted"
        style={{ fontSize: variant === "page" ? 14.5 : 14, marginBottom: variant === "page" ? 22 : 20 }}
      >
        {STEP_SUBS[step]}
      </p>

      <div className="mb-6 flex gap-1.5" style={{ marginBottom: variant === "page" ? 26 : 22 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className="h-1 flex-1 rounded-sm"
            style={{ background: n <= step ? "#2F80ED" : "#E4E9F0" }}
          />
        ))}
      </div>

      {step === 1 && (
        <div className="flex flex-wrap gap-[9px]">
          {SERVICE_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              className={`chip ${lead.service === opt ? "is-selected" : ""}`}
              style={variant === "page" ? { padding: "11px 18px", fontSize: 14.5 } : undefined}
              onClick={() => setField("service", opt)}
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-wrap gap-[9px]">
          {lead.issue &&
          !(ISSUE_OPTIONS as readonly string[]).includes(lead.issue) ? (
            <button
              type="button"
              className="chip is-selected max-w-full text-left"
              style={
                variant === "page"
                  ? { padding: "11px 18px", fontSize: 14.5 }
                  : undefined
              }
              onClick={() => setField("issue", lead.issue)}
            >
              {lead.issue}
            </button>
          ) : null}
          {ISSUE_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              className={`chip ${lead.issue === opt ? "is-selected" : ""}`}
              style={variant === "page" ? { padding: "11px 18px", fontSize: 14.5 } : undefined}
              onClick={() => setField("issue", opt)}
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {step === 3 && (
        <input
          className="field-input !h-[52px] !text-base"
          placeholder="ZIP code"
          inputMode="numeric"
          value={lead.zip}
          onChange={(e) => setField("zip", e.target.value)}
        />
      )}

      {step === 4 && (
        <div className="grid gap-3">
          <input
            className="field-input"
            placeholder="Name"
            value={lead.name}
            onChange={(e) => setField("name", e.target.value)}
          />
          <input
            className="field-input"
            placeholder="Phone"
            inputMode="tel"
            value={lead.phone}
            onChange={(e) => setField("phone", e.target.value)}
          />
          <input
            className="field-input"
            placeholder="Email"
            inputMode="email"
            value={lead.email}
            onChange={(e) => setField("email", e.target.value)}
          />
        </div>
      )}

      {step === 5 && (
        <div>
          <div className="flex flex-wrap gap-[9px]">
            {TIMING_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                className={`chip ${lead.timing === opt ? "is-selected" : ""}`}
                style={
                  variant === "page"
                    ? { padding: "11px 18px", fontSize: 14.5 }
                    : undefined
                }
                onClick={() => setField("timing", opt)}
              >
                {opt}
              </button>
            ))}
          </div>
          <LeadPhotoAttach
            onTokensChange={setPhotoTokens}
            disabled={submitting}
            compact={variant === "modal"}
          />
        </div>
      )}

      {step === 5 ? (
        <p
          className="mt-5 mb-0 text-[12.5px] leading-[1.5] text-muted"
          style={{ marginTop: variant === "page" ? 22 : 18 }}
        >
          {consentCopy?.trim()
            ? consentCopy.trim()
            : companyName.trim()
              ? `By submitting, you agree we may share your request and contact info with ${companyName.trim()} so they can contact you with a quote. If they can't take it, other local claimed pros who serve your area may also be contacted.`
              : "By submitting, you agree we may share your request and contact info with up to 3 local claimed garage door pros who serve your area so they can contact you with a quote."}
        </p>
      ) : null}

      <div
        className="flex items-center justify-between"
        style={{ marginTop: step === 5 ? 14 : variant === "page" ? 30 : 28 }}
      >
        <button
          type="button"
          onClick={back}
          className="border-none bg-transparent text-sm font-bold"
          style={{
            padding: "11px 18px",
            borderRadius: 10,
            color: step === 1 ? "#C4CFDA" : "#667085",
            cursor: step === 1 ? "default" : "pointer",
            visibility: step === 1 ? "hidden" : "visible",
          }}
        >
          ← Back
        </button>
        <button
          type="button"
          onClick={next}
          disabled={!valid || submitting}
          className="border-none font-extrabold text-white"
          style={{
            padding: variant === "page" ? "13px 26px" : "12px 24px",
            borderRadius: 10,
            background: valid && !submitting ? "#2F80ED" : "#B9CDDE",
            fontSize: 15,
            cursor: valid && !submitting ? "pointer" : "default",
          }}
        >
          {step === 5
            ? submitting
              ? "Submitting…"
              : submitLabel?.trim() || "Submit Request"
            : "Continue →"}
        </button>
      </div>
      {submitError ? (
        <p className="mt-3 text-sm font-semibold text-[#B42318]">{submitError}</p>
      ) : null}
    </div>
  );
}
