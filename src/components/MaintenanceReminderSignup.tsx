"use client";

import { useState } from "react";
import type { ReminderSignupSource } from "@/lib/maintenance-reminders";

type MaintenanceReminderSignupProps = {
  /** Funnel surface for signup attribution. */
  sourcePage?: ReminderSignupSource | string;
  /** Prefill city name or ZIP when known. */
  initialLocation?: string;
  /** Compact = inline strip; card = bordered panel. */
  variant?: "compact" | "card";
  className?: string;
};

export function MaintenanceReminderSignup({
  sourcePage = "other",
  initialLocation = "",
  variant = "compact",
  className = "",
}: MaintenanceReminderSignupProps) {
  const [email, setEmail] = useState("");
  const [location, setLocation] = useState(initialLocation);
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

  const shell =
    variant === "card"
      ? "relative rounded-2xl border border-border bg-white px-5 py-5"
      : "relative rounded-2xl border border-border bg-bg px-4 py-4 sm:px-5";

  if (doneMessage) {
    return (
      <div className={`${shell} ${className}`.trim()}>
        <div className="text-[15px] font-extrabold text-navy">
          Check your email
        </div>
        <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.55] text-muted">
          {doneMessage}
        </p>
      </div>
    );
  }

  return (
    <form
      className={`${shell} ${className}`.trim()}
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        setSubmitting(true);
        try {
          const res = await fetch("/api/reminders/signup/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email,
              location: location.trim() || undefined,
              sourcePage,
              website,
            }),
          });
          const data = (await res.json().catch(() => null)) as {
            error?: string;
            message?: string;
          } | null;
          if (!res.ok) {
            throw new Error(data?.error || "Unable to sign up");
          }
          setDoneMessage(
            data?.message ||
              "If that email can receive mail, we just sent a confirmation link.",
          );
        } catch (err) {
          setError(err instanceof Error ? err.message : "Unable to sign up");
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[0.8px] text-michigan-blue">
        Free reminders
      </div>
      <div className="mb-1 text-[16px] font-extrabold text-navy">
        Spring &amp; fall garage door maintenance
      </div>
      <p className="mb-3.5 text-[13.5px] leading-[1.5] text-muted">
        Two emails a year with Michigan-relevant checklists — confirm by email
        so we only write when you want us to.
      </p>

      <div className="grid gap-2.5 sm:grid-cols-[1.2fr_1fr_auto] sm:items-end">
        <label className="block min-w-0">
          <span className="mb-1 block text-[12.5px] font-bold text-navy">
            Email
          </span>
          <input
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="field-input !h-11"
          />
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-[12.5px] font-bold text-navy">
            City or ZIP{" "}
            <span className="font-semibold text-faint">(optional)</span>
          </span>
          <input
            type="text"
            autoComplete="postal-code"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Detroit or 48201"
            className="field-input !h-11"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="btn-navy !h-11 !rounded-[11px] !px-5 !text-[14px] !font-bold disabled:opacity-60"
        >
          {submitting ? "Sending…" : "Remind me"}
        </button>
      </div>

      {/* Honeypot — hidden from people, filled by naive bots */}
      <label className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
        <span>Website</span>
        <input
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </label>

      {error ? (
        <p className="mt-2.5 mb-0 text-[13px] font-semibold text-[#B42318]">
          {error}
        </p>
      ) : (
        <p className="mt-2.5 mb-0 text-[12px] text-faint">
          Double opt-in. Unsubscribe any time from the email.
        </p>
      )}
    </form>
  );
}
