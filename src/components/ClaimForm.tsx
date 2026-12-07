"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { trackGrowth } from "@/lib/analytics";
import { EMPTY_CLAIM, type ClaimRequest } from "@/lib/claim";
import { FeaturedInterestForm } from "./FeaturedInterestForm";

type ClaimFormProps = {
  initialCompanyName?: string;
  initialCity?: string;
  initialCompanySlug?: string;
};

type VerificationState = {
  claimId: number;
  method: string;
  maskedEmail: string;
  email: string;
};

type ApprovedState = {
  manageUrl: string | null;
  email: string;
};

export function ClaimForm({
  initialCompanyName = "",
  initialCity = "",
  initialCompanySlug = "",
}: ClaimFormProps) {
  const [claim, setClaim] = useState<ClaimRequest>({
    ...EMPTY_CLAIM,
    companyName: initialCompanyName,
    city: initialCity,
    companySlug: initialCompanySlug,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationState | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [approved, setApproved] = useState<ApprovedState | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  const setField = <K extends keyof ClaimRequest>(key: K, value: ClaimRequest[K]) => {
    setClaim((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    if (!submittedEmail && !approved) return;
    trackGrowth("featured_post_claim_shown", {
      city: claim.city,
      companySlug: claim.companySlug || undefined,
    });
  }, [submittedEmail, approved, claim.city, claim.companySlug]);

  const featuredHref = `/for-companies/?company=${encodeURIComponent(claim.companyName)}&city=${encodeURIComponent(claim.city)}&slug=${encodeURIComponent(claim.companySlug)}#featured`;

  if (approved) {
    return (
      <div className="mx-auto max-w-[560px] rounded-[14px] bg-white p-7 text-left text-navy">
        <div className="mb-2 text-lg font-extrabold">You&apos;re verified</div>
        <p className="m-0 text-[15px] leading-[1.55] text-muted">
          Ownership confirmed. Your manage link is ready
          {approved.email ? (
            <>
              {" "}
              and we also emailed{" "}
              <span className="font-semibold text-navy">{approved.email}</span>
            </>
          ) : null}
          .
        </p>
        {approved.manageUrl ? (
          <a
            href={approved.manageUrl}
            className="mt-4 flex h-12 w-full items-center justify-center rounded-[10px] border-none bg-bright-blue text-[15px] font-extrabold text-white no-underline transition-colors hover:bg-michigan-blue"
          >
            Open manage page →
          </a>
        ) : null}
        <div className="mt-5 rounded-[12px] border border-border bg-bg p-4">
          <div className="mb-1 text-[15px] font-extrabold text-navy">
            Want to stand out in your city?
          </div>
          <p className="mb-3.5 text-[13.5px] leading-[1.5] text-muted">
            Buy Featured online — City from $149/mo with Stripe Checkout — and get
            a Sponsored badge at the top of your city results.
          </p>
          <FeaturedInterestForm
            compact
            initialCompanyName={claim.companyName}
            initialCity={claim.city}
            initialCompanySlug={claim.companySlug}
            initialContactName={claim.contactName}
            initialEmail={claim.email}
            initialPhone={claim.phone}
          />
          <p className="mt-3 mb-0 text-center text-[12.5px] leading-[1.5]">
            <Link
              href={featuredHref}
              className="on-light-link font-bold underline-offset-2 hover:underline"
            >
              See full pricing details →
            </Link>
          </p>
        </div>
      </div>
    );
  }

  if (verification) {
    return (
      <div className="mx-auto max-w-[560px] rounded-[14px] bg-white p-7 text-left text-navy">
        <div className="mb-2 text-lg font-extrabold">Verify ownership</div>
        <p className="m-0 text-[15px] leading-[1.55] text-muted">
          We sent a one-time code to{" "}
          <span className="font-semibold text-navy">
            {verification.maskedEmail}
          </span>
          . Enter it below to claim your page instantly.
        </p>
        <form
          className="mt-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setResendMessage(null);
            setVerifying(true);
            try {
              const res = await fetch("/api/claims/verify/", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  claimId: verification.claimId,
                  email: verification.email,
                  code: code.trim(),
                }),
              });
              const data = (await res.json().catch(() => ({}))) as {
                error?: string;
                manageUrl?: string | null;
              };
              if (!res.ok) {
                throw new Error(data.error || "Unable to verify code");
              }
              trackGrowth("claim_verified", {
                city: claim.city,
                companySlug: claim.companySlug || undefined,
              });
              setApproved({
                manageUrl: data.manageUrl ?? null,
                email: verification.email,
              });
              setVerification(null);
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Unable to verify code",
              );
            } finally {
              setVerifying(false);
            }
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-bold text-navy">
              Verification code
            </span>
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 8))
              }
              placeholder="6-digit code"
              className="field-input !h-12 tracking-[0.2em]"
            />
          </label>

          {error ? (
            <p className="mt-3.5 mb-0 rounded-[10px] border border-[#F0C2C2] bg-[#FFF5F5] px-3.5 py-2.5 text-[13.5px] font-semibold text-[#B42318]">
              {error}
            </p>
          ) : null}
          {resendMessage ? (
            <p className="mt-3.5 mb-0 rounded-[10px] border border-border bg-bg px-3.5 py-2.5 text-[13.5px] font-semibold text-navy">
              {resendMessage}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={verifying || code.trim().length < 4}
            className="mt-4 h-12 w-full rounded-[10px] border-none bg-bright-blue text-[15px] font-extrabold text-white transition-colors hover:bg-michigan-blue disabled:cursor-default disabled:bg-[#B9CDDE]"
          >
            {verifying ? "Verifying…" : "Verify & claim →"}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <button
            type="button"
            disabled={resending}
            className="border-none bg-transparent p-0 font-bold text-michigan-blue underline-offset-2 hover:underline disabled:opacity-50"
            onClick={async () => {
              setResending(true);
              setError(null);
              setResendMessage(null);
              try {
                const res = await fetch("/api/claims/verify/send/", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    claimId: verification.claimId,
                    email: verification.email,
                  }),
                });
                const data = (await res.json().catch(() => ({}))) as {
                  error?: string;
                  maskedEmail?: string;
                  manualFallback?: boolean;
                };
                if (data.manualFallback) {
                  setVerification(null);
                  setSubmittedEmail(verification.email);
                  setCode("");
                  setError(null);
                  setResendMessage(null);
                  return;
                }
                if (!res.ok) {
                  throw new Error(data.error || "Unable to resend code");
                }
                if (data.maskedEmail) {
                  setVerification((prev) =>
                    prev
                      ? { ...prev, maskedEmail: data.maskedEmail || prev.maskedEmail }
                      : prev,
                  );
                }
                setResendMessage("New code sent. Check your inbox.");
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : "Unable to resend code",
                );
              } finally {
                setResending(false);
              }
            }}
          >
            {resending ? "Sending…" : "Resend code"}
          </button>
          <button
            type="button"
            className="border-none bg-transparent p-0 font-bold text-faint underline-offset-2 hover:underline"
            onClick={() => {
              setVerification(null);
              setSubmittedEmail(verification.email);
              setCode("");
              setError(null);
            }}
          >
            Continue with manual review
          </button>
        </div>

        <div className="mt-5 rounded-[12px] border border-border bg-bg p-4">
          <div className="mb-1 text-[15px] font-extrabold text-navy">
            Want to stand out while you finish?
          </div>
          <p className="mb-3.5 text-[13.5px] leading-[1.5] text-muted">
            Featured placements are available after verification — City from
            $149/mo.
          </p>
          <FeaturedInterestForm
            compact
            initialCompanyName={claim.companyName}
            initialCity={claim.city}
            initialCompanySlug={claim.companySlug}
            initialContactName={claim.contactName}
            initialEmail={claim.email}
            initialPhone={claim.phone}
          />
        </div>
      </div>
    );
  }

  if (submittedEmail) {
    return (
      <div className="mx-auto max-w-[560px] rounded-[14px] bg-white p-7 text-left text-navy">
        <div className="mb-2 text-lg font-extrabold">Request received</div>
        <p className="m-0 text-[15px] leading-[1.55] text-muted">
          Thanks — your claim is{" "}
          <span className="font-semibold text-navy">in review</span>. We&apos;ll
          email{" "}
          <span className="font-semibold text-navy">{submittedEmail}</span> to
          verify ownership before the page is marked claimed. Usually within one
          business day.
        </p>
        <div className="mt-5 rounded-[12px] border border-border bg-bg p-4">
          <div className="mb-1 text-[15px] font-extrabold text-navy">
            Want to stand out while we verify?
          </div>
          <p className="mb-3.5 text-[13.5px] leading-[1.5] text-muted">
            Buy Featured online — City from $149/mo with Stripe Checkout — and get
            a Sponsored badge at the top of your city results. Contact details are
            filled in from your claim.
          </p>
          <FeaturedInterestForm
            compact
            initialCompanyName={claim.companyName}
            initialCity={claim.city}
            initialCompanySlug={claim.companySlug}
            initialContactName={claim.contactName}
            initialEmail={claim.email}
            initialPhone={claim.phone}
          />
          <p className="mt-3 mb-0 text-center text-[12.5px] leading-[1.5]">
            <Link
              href={featuredHref}
              className="on-light-link font-bold underline-offset-2 hover:underline"
            >
              See full pricing details →
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <form
      className="mx-auto max-w-[560px] rounded-[14px] bg-white p-5 text-left sm:p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
          const res = await fetch("/api/claims/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(claim),
          });
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
            id?: number;
            verification?: {
              required?: boolean;
              method?: string;
              maskedEmail?: string;
              codeSent?: boolean;
            };
          };
          if (!res.ok) {
            throw new Error(data.error || "Unable to submit claim request");
          }
          trackGrowth("claim_submitted", {
            city: claim.city,
            companySlug: claim.companySlug || undefined,
          });
          if (
            data.verification?.required &&
            data.id &&
            data.verification.maskedEmail &&
            data.verification.method
          ) {
            setVerification({
              claimId: data.id,
              method: data.verification.method,
              maskedEmail: data.verification.maskedEmail,
              email: claim.email.trim(),
            });
          } else {
            setSubmittedEmail(claim.email.trim());
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to submit claim request",
          );
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <div className="grid gap-3.5">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-bold text-navy">
            Company name
          </span>
          <input
            required
            value={claim.companyName}
            onChange={(e) => setField("companyName", e.target.value)}
            placeholder="Your garage door company"
            className="field-input !h-12"
            autoComplete="organization"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-bold text-navy">
            City
          </span>
          <input
            required
            value={claim.city}
            onChange={(e) => setField("city", e.target.value)}
            placeholder="Primary city"
            className="field-input !h-12"
            autoComplete="address-level2"
          />
        </label>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-bold text-navy">
              Your name
            </span>
            <input
              required
              value={claim.contactName}
              onChange={(e) => setField("contactName", e.target.value)}
              placeholder="Full name"
              className="field-input !h-12"
              autoComplete="name"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-bold text-navy">
              Phone
            </span>
            <input
              required
              type="tel"
              inputMode="tel"
              value={claim.phone}
              onChange={(e) => setField("phone", e.target.value)}
              placeholder="(555) 555-5555"
              className="field-input !h-12"
              autoComplete="tel"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-bold text-navy">
            Work email
          </span>
          <input
            required
            type="email"
            inputMode="email"
            value={claim.email}
            onChange={(e) => setField("email", e.target.value)}
            placeholder="you@yourcompany.com"
            className="field-input !h-12"
            autoComplete="email"
          />
          {claim.companySlug ? (
            <span className="mt-1.5 block text-[12px] leading-[1.45] text-faint">
              Use an email on your company website domain when possible — we can
              verify ownership instantly and send your manage link right away.
            </span>
          ) : null}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-bold text-navy">
            Website{" "}
            <span className="font-semibold text-faint">(optional)</span>
          </span>
          <input
            type="url"
            value={claim.website}
            onChange={(e) => setField("website", e.target.value)}
            placeholder="https://"
            className="field-input !h-12"
            autoComplete="url"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-bold text-navy">
            Anything we should know?{" "}
            <span className="font-semibold text-faint">(optional)</span>
          </span>
          <textarea
            value={claim.notes}
            onChange={(e) => setField("notes", e.target.value)}
            placeholder="Role, multiple locations, listing corrections…"
            rows={3}
            className="field-input min-h-[88px] !h-auto resize-y py-3"
          />
        </label>
      </div>

      {error ? (
        <p className="mt-3.5 mb-0 rounded-[10px] border border-[#F0C2C2] bg-[#FFF5F5] px-3.5 py-2.5 text-[13.5px] font-semibold text-[#B42318]">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="mt-4 h-12 w-full rounded-[10px] border-none bg-bright-blue text-[15px] font-extrabold text-white transition-colors hover:bg-michigan-blue disabled:cursor-default disabled:bg-[#B9CDDE]"
      >
        {submitting ? "Submitting…" : "Submit Claim Request →"}
      </button>

      <p className="mt-3 mb-0 text-center text-[12.5px] leading-[1.5] text-faint">
        We use your contact info only to verify you represent this company and
        set up your page.
      </p>
    </form>
  );
}
