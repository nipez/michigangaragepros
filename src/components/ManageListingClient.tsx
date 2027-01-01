"use client";

import {
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type {
  CompanyLead,
  CompanyLeadTotals,
} from "@/lib/company-leads";
import type { MediaKind } from "@/lib/company-media";
import {
  emptyCompanyTrust,
  type CompanyTrust,
} from "@/lib/company-trust";
import {
  completenessInputFromManageState,
  computeListingCompleteness,
  topMissingCompletenessItems,
} from "@/lib/listing-completeness";
import {
  AVAILABLE_TODAY_DURATION_OPTIONS,
  AVAILABLE_TODAY_NOTE_MAX,
  type CompanyAvailableToday,
} from "@/lib/available-today";
import type { CompanyBusinessHours } from "@/lib/business-hours";
import {
  LEAD_PREF_SERVICE_OPTIONS,
  type CompanyLeadPreferences,
} from "@/lib/lead-preferences";
import {
  MANAGE_SERVICE_OPTIONS,
  type ListingFields,
} from "@/lib/listing-manage";
import type { BadgeCompanyPerformance } from "@/lib/badge-stats";
import type { ListingPerformance } from "@/lib/listing-stats";
import type { CompanyResponsivenessMetrics } from "@/lib/responsiveness";
import type { ReviewSummary } from "@/lib/review";
import type { ManageReview } from "@/lib/review-replies";
import { getCitiesByRegion } from "@/data/cities";
import { CompanyLeadInbox } from "./CompanyLeadInbox";
import { CompanyReviewReplies } from "./CompanyReviewReplies";
import { CompactFooter } from "./Footer";
import { Header } from "./Header";
import { ListingPerformancePanel } from "./ListingPerformancePanel";
import { ManageBusinessHoursPanel } from "./ManageBusinessHoursPanel";
import { ManageOffersPanel } from "./ManageOffersPanel";
import { ManageProjectsPanel } from "./ManageProjectsPanel";
import { ResponsivenessPanel } from "./ResponsivenessPanel";
import { ReviewBadgePanel } from "./ReviewBadgePanel";

export type ManageBillingState = {
  stripeConfigured: boolean;
  planId: string | null;
  planName: string | null;
  planPriceMonthly: number | null;
  subscriptionStatus: string | null;
  subscriptionStatusLabel: string;
  canManageBilling: boolean;
};

type Props = {
  token: string;
  companyName: string;
  companySlug: string;
  companyCity: string;
  featured: boolean;
  billing: ManageBillingState;
  performance: ListingPerformance | null;
  responsiveness: CompanyResponsivenessMetrics | null;
  badgePerformance: BadgeCompanyPerformance | null;
  reviewSummary: ReviewSummary;
  initialFields: ListingFields;
  pendingEdit: { id: number; createdAt: string } | null;
  initialReviewUrl: string | null;
  initialLeads: CompanyLead[];
  initialLeadTotals: CompanyLeadTotals;
  initialReviews: ManageReview[];
  initialLogoUrl: string | null;
  initialPhotoUrl: string | null;
  initialTrust: CompanyTrust;
  initialNotifyEmail: string | null;
  initialWeeklyDigestOptOut: boolean;
  initialAutoReviewRequestOptOut?: boolean;
  initialLeadPreferences: CompanyLeadPreferences;
  initialAvailableToday: CompanyAvailableToday;
  initialBusinessHours: CompanyBusinessHours;
  /** Lifetime review-request link visits (for completeness scoring). */
  initialReviewLinkVisits?: number;
  /** Approved live special/offer (for completeness scoring). */
  initialHasActiveOffer?: boolean;
  /** Approved recent project (for completeness scoring). */
  initialHasApprovedProject?: boolean;
  /** Lifetime review-badge impressions (for completeness scoring). */
  initialBadgeImpressions?: number;
};

export function ManageListingClient({
  token,
  companyName,
  companySlug,
  companyCity,
  featured,
  billing,
  performance,
  responsiveness,
  badgePerformance,
  reviewSummary,
  initialFields,
  pendingEdit,
  initialReviewUrl,
  initialLeads,
  initialLeadTotals,
  initialReviews,
  initialLogoUrl,
  initialPhotoUrl,
  initialTrust,
  initialNotifyEmail,
  initialWeeklyDigestOptOut,
  initialAutoReviewRequestOptOut = false,
  initialLeadPreferences,
  initialAvailableToday,
  initialBusinessHours,
  initialReviewLinkVisits = 0,
  initialHasActiveOffer = false,
  initialHasApprovedProject = false,
  initialBadgeImpressions = 0,
}: Props) {
  const [fields, setFields] = useState<ListingFields>(initialFields);
  const [customService, setCustomService] = useState("");
  const [areasText, setAreasText] = useState(
    initialFields.serviceArea.join("\n"),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(pendingEdit);
  const [reviewUrl, setReviewUrl] = useState(initialReviewUrl);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewCopied, setReviewCopied] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl);
  const [photoUrl, setPhotoUrl] = useState<string | null>(initialPhotoUrl);
  const [mediaBusy, setMediaBusy] = useState<Exclude<MediaKind, "project"> | null>(null);
  const [mediaNote, setMediaNote] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [trust, setTrust] = useState<CompanyTrust>(
    initialTrust ?? emptyCompanyTrust(),
  );
  const [yearsText, setYearsText] = useState(
    initialTrust?.yearsInBusiness !== null &&
      initialTrust?.yearsInBusiness !== undefined
      ? String(initialTrust.yearsInBusiness)
      : "",
  );
  const [trustBusy, setTrustBusy] = useState(false);
  const [trustNote, setTrustNote] = useState("");
  const [trustError, setTrustError] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(initialNotifyEmail ?? "");
  const [notifyEmailBusy, setNotifyEmailBusy] = useState(false);
  const [notifyEmailNote, setNotifyEmailNote] = useState("");
  const [notifyEmailError, setNotifyEmailError] = useState("");
  const [hasActiveOffer, setHasActiveOffer] = useState(
    Boolean(initialHasActiveOffer),
  );
  const [hasApprovedProject, setHasApprovedProject] = useState(
    Boolean(initialHasApprovedProject),
  );
  const [digestOptOut, setDigestOptOut] = useState(
    Boolean(initialWeeklyDigestOptOut),
  );
  const [digestBusy, setDigestBusy] = useState(false);
  const [digestNote, setDigestNote] = useState("");
  const [digestError, setDigestError] = useState("");
  const [autoReviewOptOut, setAutoReviewOptOut] = useState(
    Boolean(initialAutoReviewRequestOptOut),
  );
  const [autoReviewBusy, setAutoReviewBusy] = useState(false);
  const [autoReviewNote, setAutoReviewNote] = useState("");
  const [autoReviewError, setAutoReviewError] = useState("");
  const [leadPaused, setLeadPaused] = useState(
    Boolean(initialLeadPreferences?.paused),
  );
  const [leadResumeAt, setLeadResumeAt] = useState(
    initialLeadPreferences?.resumeAt ?? "",
  );
  const [leadCitySlugs, setLeadCitySlugs] = useState<string[]>(
    initialLeadPreferences?.citySlugs ?? [],
  );
  const [leadServices, setLeadServices] = useState<string[]>(
    initialLeadPreferences?.services ?? [],
  );
  const [leadPrefBusy, setLeadPrefBusy] = useState(false);
  const [leadPrefNote, setLeadPrefNote] = useState("");
  const [leadPrefError, setLeadPrefError] = useState("");
  const [leadCitiesExpanded, setLeadCitiesExpanded] = useState(
    (initialLeadPreferences?.citySlugs?.length ?? 0) > 0,
  );
  const [availEnabled, setAvailEnabled] = useState(
    Boolean(initialAvailableToday?.active),
  );
  const [availDuration, setAvailDuration] = useState<string>("rest_of_day");
  const [availNote, setAvailNote] = useState(
    initialAvailableToday?.note ?? "",
  );
  const [availAfterHours, setAvailAfterHours] = useState(
    Boolean(initialAvailableToday?.afterHours),
  );
  const [availUntilLabel, setAvailUntilLabel] = useState(
    initialAvailableToday?.active && initialAvailableToday.until
      ? initialAvailableToday.until
      : "",
  );
  const [availBusy, setAvailBusy] = useState(false);
  const [availNoteMsg, setAvailNoteMsg] = useState("");
  const [availError, setAvailError] = useState("");
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState("");
  const logoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const setField = <K extends keyof ListingFields>(
    key: K,
    value: ListingFields[K],
  ) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const toggleService = (service: string) => {
    setFields((prev) => {
      const has = prev.services.includes(service);
      return {
        ...prev,
        services: has
          ? prev.services.filter((s) => s !== service)
          : [...prev.services, service],
      };
    });
  };

  const addCustomService = () => {
    const v = customService.trim();
    if (!v) return;
    setFields((prev) =>
      prev.services.includes(v)
        ? prev
        : { ...prev, services: [...prev.services, v] },
    );
    setCustomService("");
  };

  const extraServices = fields.services.filter(
    (s) =>
      !(MANAGE_SERVICE_OPTIONS as readonly string[]).includes(s),
  );

  const liveServiceAreas = areasText
    .split(/[\n,]+/)
    .map((a) => a.trim())
    .filter(Boolean);

  const completeness = computeListingCompleteness(
    completenessInputFromManageState({
      fields: { ...fields, serviceArea: liveServiceAreas },
      hasLogo: Boolean(logoUrl),
      hasPhoto: Boolean(photoUrl),
      trust,
      approvedReviewCount: initialReviews.length,
      reviewLinkVisits: initialReviewLinkVisits,
      notifyEmail,
      hasActiveOffer,
      hasApprovedProject,
      badgeImpressions: initialBadgeImpressions,
    }),
  );
  const topMissing = topMissingCompletenessItems(completeness, 4);

  const copyReviewLink = async () => {
    if (!reviewUrl) return;
    try {
      await navigator.clipboard.writeText(reviewUrl);
      setReviewCopied(true);
      setTimeout(() => setReviewCopied(false), 2000);
    } catch {
      setReviewNote("Unable to copy — select the link and copy manually.");
    }
  };

  const regenerateReviewLink = async () => {
    setReviewBusy(true);
    setReviewNote("");
    try {
      const res = await fetch(`/api/manage/${token}/review-token/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate" }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        review_url?: string | null;
      } | null;
      if (!res.ok) {
        setReviewNote(data?.error || "Unable to regenerate review link");
        return;
      }
      setReviewUrl(data?.review_url ?? null);
      setReviewNote(
        "New review link issued. The previous link no longer works.",
      );
    } finally {
      setReviewBusy(false);
    }
  };

  const uploadMedia = async (
    kind: Exclude<MediaKind, "project">,
    file: File,
  ) => {
    setMediaBusy(kind);
    setMediaError("");
    setMediaNote("");
    try {
      const body = new FormData();
      body.set("kind", kind);
      body.set("file", file);
      const res = await fetch(`/api/manage/${token}/media/`, {
        method: "POST",
        body,
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        logoUrl?: string | null;
        photoUrl?: string | null;
      } | null;
      if (!res.ok) {
        setMediaError(data?.error || "Unable to upload image");
        return;
      }
      setLogoUrl(data?.logoUrl ?? null);
      setPhotoUrl(data?.photoUrl ?? null);
      setMediaNote(
        data?.message ||
          (kind === "logo" ? "Logo updated." : "Profile photo updated."),
      );
    } finally {
      setMediaBusy(null);
    }
  };

  const removeMedia = async (kind: Exclude<MediaKind, "project">) => {
    setMediaBusy(kind);
    setMediaError("");
    setMediaNote("");
    try {
      const res = await fetch(`/api/manage/${token}/media/`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        logoUrl?: string | null;
        photoUrl?: string | null;
      } | null;
      if (!res.ok) {
        setMediaError(data?.error || "Unable to remove image");
        return;
      }
      setLogoUrl(data?.logoUrl ?? null);
      setPhotoUrl(data?.photoUrl ?? null);
      setMediaNote(
        data?.message ||
          (kind === "logo" ? "Logo removed." : "Profile photo removed."),
      );
    } finally {
      setMediaBusy(null);
    }
  };

  const saveTrust = async () => {
    setTrustBusy(true);
    setTrustError("");
    setTrustNote("");
    try {
      const yearsTrimmed = yearsText.trim();
      const payload = {
        licensed: trust.licensed,
        licenseNumber: trust.licensed ? trust.licenseNumber : null,
        insured: trust.insured,
        bonded: trust.bonded,
        familyOwned: trust.familyOwned,
        yearsInBusiness: yearsTrimmed === "" ? null : yearsTrimmed,
      };
      const res = await fetch(`/api/manage/${token}/trust/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        trust?: CompanyTrust;
      } | null;
      if (!res.ok) {
        setTrustError(data?.error || "Unable to save trust credentials");
        return;
      }
      if (data?.trust) {
        setTrust(data.trust);
        setYearsText(
          data.trust.yearsInBusiness !== null
            ? String(data.trust.yearsInBusiness)
            : "",
        );
      }
      setTrustNote(data?.message || "Trust credentials updated.");
    } finally {
      setTrustBusy(false);
    }
  };

  const saveNotifyEmail = async () => {
    setNotifyEmailBusy(true);
    setNotifyEmailError("");
    setNotifyEmailNote("");
    try {
      const res = await fetch(`/api/manage/${token}/notify-email/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: notifyEmail }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        email?: string | null;
      } | null;
      if (!res.ok) {
        setNotifyEmailError(
          data?.error || "Unable to save notification email",
        );
        return;
      }
      if (typeof data?.email === "string") {
        setNotifyEmail(data.email);
      }
      setNotifyEmailNote(
        data?.message || "Notification email updated.",
      );
    } finally {
      setNotifyEmailBusy(false);
    }
  };

  const openBillingPortal = async () => {
    setBillingBusy(true);
    setBillingError("");
    try {
      const res = await fetch(`/api/manage/${token}/billing/`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        url?: string;
      } | null;
      if (!res.ok) {
        setBillingError(
          data?.error || "Unable to open billing portal right now",
        );
        return;
      }
      if (!data?.url) {
        setBillingError("Stripe did not return a billing portal URL");
        return;
      }
      window.location.href = data.url;
    } finally {
      setBillingBusy(false);
    }
  };

  const saveDigestPreference = async (nextOptOut: boolean) => {
    setDigestBusy(true);
    setDigestError("");
    setDigestNote("");
    try {
      const res = await fetch(`/api/manage/${token}/digest/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optedOut: nextOptOut }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        optedOut?: boolean;
      } | null;
      if (!res.ok) {
        setDigestError(data?.error || "Unable to save email preference");
        return;
      }
      if (typeof data?.optedOut === "boolean") {
        setDigestOptOut(data.optedOut);
      } else {
        setDigestOptOut(nextOptOut);
      }
      setDigestNote(
        data?.message ||
          (nextOptOut
            ? "Weekly performance emails turned off."
            : "Weekly performance emails turned on."),
      );
    } finally {
      setDigestBusy(false);
    }
  };

  const saveAutoReviewPreference = async (nextOptOut: boolean) => {
    setAutoReviewBusy(true);
    setAutoReviewError("");
    setAutoReviewNote("");
    try {
      const res = await fetch(`/api/manage/${token}/auto-review/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optedOut: nextOptOut }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        optedOut?: boolean;
      } | null;
      if (!res.ok) {
        setAutoReviewError(
          data?.error || "Unable to save automatic review preference",
        );
        return;
      }
      if (typeof data?.optedOut === "boolean") {
        setAutoReviewOptOut(data.optedOut);
      } else {
        setAutoReviewOptOut(nextOptOut);
      }
      setAutoReviewNote(
        data?.message ||
          (nextOptOut
            ? "Automatic review requests turned off."
            : "Automatic review requests turned on."),
      );
    } finally {
      setAutoReviewBusy(false);
    }
  };

  const toggleLeadCity = (slug: string) => {
    setLeadCitySlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const toggleLeadService = (service: string) => {
    setLeadServices((prev) =>
      prev.includes(service)
        ? prev.filter((s) => s !== service)
        : [...prev, service],
    );
  };

  const saveLeadPreferences = async () => {
    setLeadPrefBusy(true);
    setLeadPrefError("");
    setLeadPrefNote("");
    try {
      const res = await fetch(`/api/manage/${token}/lead-preferences/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paused: leadPaused,
          resumeAt: leadPaused && leadResumeAt.trim() ? leadResumeAt.trim() : null,
          citySlugs: leadCitySlugs,
          services: leadServices,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        preferences?: CompanyLeadPreferences;
      } | null;
      if (!res.ok) {
        setLeadPrefError(data?.error || "Unable to save lead preferences");
        return;
      }
      if (data?.preferences) {
        setLeadPaused(Boolean(data.preferences.paused));
        setLeadResumeAt(data.preferences.resumeAt ?? "");
        setLeadCitySlugs(data.preferences.citySlugs ?? []);
        setLeadServices(data.preferences.services ?? []);
        setLeadCitiesExpanded((data.preferences.citySlugs?.length ?? 0) > 0);
      }
      setLeadPrefNote(data?.message || "Lead preferences saved.");
    } finally {
      setLeadPrefBusy(false);
    }
  };

  const saveAvailableToday = async (enabledOverride?: boolean) => {
    const enabled =
      enabledOverride !== undefined ? enabledOverride : availEnabled;
    setAvailBusy(true);
    setAvailError("");
    setAvailNoteMsg("");
    try {
      const res = await fetch(`/api/manage/${token}/available-today/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          duration: availDuration,
          note: availNote.trim() || null,
          afterHours: availAfterHours,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        status?: CompanyAvailableToday;
      } | null;
      if (!res.ok) {
        setAvailError(data?.error || "Unable to update availability");
        return;
      }
      if (data?.status) {
        setAvailEnabled(Boolean(data.status.active));
        setAvailNote(data.status.note ?? "");
        setAvailAfterHours(Boolean(data.status.afterHours));
        setAvailUntilLabel(
          data.status.active && data.status.until ? data.status.until : "",
        );
      }
      setAvailNoteMsg(data?.message || "Availability updated.");
    } finally {
      setAvailBusy(false);
    }
  };

  const citiesByRegion = getCitiesByRegion();

  const submit = async () => {
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const serviceArea = areasText
        .split(/[\n,]+/)
        .map((a) => a.trim())
        .filter(Boolean);
      const payload: ListingFields = { ...fields, serviceArea };

      const res = await fetch(`/api/manage/${token}/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        id?: number;
      } | null;
      if (!res.ok) {
        setError(data?.error || "Unable to submit updates");
        return;
      }
      setSuccess(
        data?.message ||
          "Updates submitted for review. Changes appear after approval.",
      );
      setPending({
        id: data?.id ?? 0,
        createdAt: new Date().toISOString().slice(0, 19).replace("T", " "),
      });
      setFields(payload);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Header active="pros" />
      <div className="container-site py-10 pb-20">
        <div className="mx-auto max-w-[640px]">
          <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
            Manage your listing
          </div>
          <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            {companyName}
          </h1>
          <p className="mt-2 mb-0 text-sm text-muted">
            Propose updates to your public profile. Changes are reviewed before
            they go live.{" "}
            <a
              href={`/companies/${companySlug}/`}
              className="font-semibold text-michigan-blue"
            >
              View public page →
            </a>
          </p>

          {pending ? (
            <div className="mt-5 rounded-[12px] border border-[#B6D4FE] bg-[#EEF5FF] px-4 py-3 text-sm text-navy">
              You have an update pending review
              {pending.createdAt ? ` (submitted ${pending.createdAt})` : ""}.
              Submitting again replaces the previous pending request.
            </div>
          ) : null}

          <div
            id="profile-completeness"
            className={`mt-5 scroll-mt-24 rounded-[12px] border px-4 py-4 ${
              completeness.complete
                ? "border-[#9FD4B3] bg-[#EAF8F0]"
                : "border-border bg-bg"
            }`}
          >
            {completeness.complete ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-success">
                  Profile complete
                </div>
                <div className="text-[15px] font-extrabold tabular-nums text-success">
                  100%
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
                    Finish your profile
                  </div>
                  <div className="text-[15px] font-extrabold tabular-nums text-navy">
                    {completeness.score}%
                  </div>
                </div>
                <div
                  className="mt-3 h-2.5 overflow-hidden rounded-[6px] bg-[#E8EEF5]"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={completeness.score}
                  aria-label="Profile completeness"
                >
                  <div
                    className="h-full rounded-[6px] bg-michigan-blue transition-[width] duration-300 ease-out"
                    style={{ width: `${completeness.score}%` }}
                  />
                </div>
                <p className="mt-3 mb-2 text-[13.5px] leading-[1.5] text-muted">
                  Complete profiles convert more homeowners. Finish these next:
                </p>
                <ul className="m-0 list-none space-y-1.5 p-0">
                  {topMissing.map((item) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.sectionId}`}
                        className="text-[13.5px] font-semibold text-michigan-blue hover:underline"
                      >
                        {item.action}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {performance ? (
            <div className="mt-5">
              <ListingPerformancePanel
                performance={performance}
                featured={featured}
                companyName={companyName}
                companySlug={companySlug}
                companyCity={companyCity}
                variant="manage"
                showUpsell
              />
            </div>
          ) : null}

          {responsiveness ? (
            <div id="responsiveness" className="mt-5 scroll-mt-24">
              <ResponsivenessPanel metrics={responsiveness} variant="manage" />
            </div>
          ) : null}

          {featured ||
          billing.canManageBilling ||
          Boolean(billing.subscriptionStatus) ? (
            <div className="mt-5 rounded-[12px] border border-border bg-bg px-4 py-4">
              <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
                Featured billing
              </div>
              <p className="mt-1.5 mb-3 text-[13.5px] leading-[1.5] text-muted">
                Update your card, view invoices, or cancel in the Stripe
                Customer Portal. Placement stays Sponsored while the
                subscription is active
                {billing.subscriptionStatus === "past_due"
                  ? " (including during payment retry)"
                  : ""}
                .
              </p>
              {billing.subscriptionStatus === "past_due" ||
              billing.subscriptionStatus === "unpaid" ? (
                <div className="mb-3 rounded-[10px] border border-[#F5C2C0] bg-[#FFF5F5] px-3 py-2.5 text-[13.5px] leading-[1.45] text-[#B42318]">
                  <span className="font-extrabold">Payment issue.</span>{" "}
                  {billing.subscriptionStatus === "past_due"
                    ? "Update your billing method to keep Featured placement — Stripe is retrying the charge and your listing stays Sponsored for now."
                    : "Featured placement is paused until payment is resolved. Update your billing method to restore it."}
                </div>
              ) : null}
              <div className="mb-3 grid gap-1 text-[13.5px] text-body-secondary">
                <div>
                  <span className="text-faint">Plan:</span>{" "}
                  <span className="font-semibold text-navy">
                    {billing.planName
                      ? `${billing.planName}${
                          billing.planPriceMonthly
                            ? ` · $${billing.planPriceMonthly}/mo`
                            : ""
                        }`
                      : "Featured Pro"}
                  </span>
                </div>
                <div>
                  <span className="text-faint">Status:</span>{" "}
                  <span
                    className={`font-semibold capitalize ${
                      billing.subscriptionStatus === "past_due" ||
                      billing.subscriptionStatus === "unpaid"
                        ? "text-[#B42318]"
                        : "text-navy"
                    }`}
                  >
                    {billing.subscriptionStatus
                      ? billing.subscriptionStatusLabel
                      : featured
                        ? "active"
                        : "unknown"}
                  </span>
                </div>
              </div>
              {billing.canManageBilling ? (
                <button
                  type="button"
                  className="btn-outline !px-3 !py-2 !text-[13px]"
                  disabled={billingBusy}
                  onClick={() => void openBillingPortal()}
                >
                  {billingBusy
                    ? "Opening…"
                    : billing.subscriptionStatus === "past_due" ||
                        billing.subscriptionStatus === "unpaid"
                      ? "Update billing"
                      : "Manage billing"}
                </button>
              ) : billing.stripeConfigured ? (
                <p className="mb-0 text-[12.5px] text-muted">
                  Billing self-serve isn’t linked yet for this listing. Email
                  us and we’ll help with card updates or cancellation.
                </p>
              ) : (
                <p className="mb-0 text-[12.5px] text-muted">
                  Online billing management isn’t available yet. Email us and
                  we’ll help with card updates or cancellation.
                </p>
              )}
              {billingError ? (
                <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                  {billingError}
                </p>
              ) : null}
            </div>
          ) : !performance ? (
            <div className="mt-5 rounded-[12px] border border-[#B6D4FE] bg-[#EEF5FF] px-4 py-4">
              <div className="text-[14px] font-extrabold text-navy">
                Get Featured placement
              </div>
              <p className="mt-1 mb-0 text-[13px] leading-[1.5] text-muted">
                Featured Pros sit at the top of city results with a Sponsored
                badge.{" "}
                <a
                  href={`/for-companies/?company=${encodeURIComponent(companyName)}&city=${encodeURIComponent(companyCity)}&slug=${encodeURIComponent(companySlug)}#featured`}
                  className="font-semibold text-michigan-blue hover:underline"
                >
                  Open Featured plans →
                </a>
              </p>
            </div>
          ) : null}

          <div className="mt-5">
            <CompanyLeadInbox
              token={token}
              companyName={companyName}
              companySlug={companySlug}
              companyCity={companyCity}
              featured={featured}
              reviewUrl={reviewUrl}
              initialLeads={initialLeads}
              initialTotals={initialLeadTotals}
            />
          </div>

          <div
            id="available-today"
            className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
          >
            <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
              Available today
            </div>
            <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
              Tell homeowners you can take same-day / emergency jobs today.
              Status expires automatically (end of day Michigan time, or a
              shorter window you choose). Urgent quote requests prefer
              available claimed pros after Featured matching.
            </p>

            {availEnabled && availUntilLabel ? (
              <p className="mb-3 rounded-lg border border-[#9FD4B3] bg-[#EAF8F0] px-3 py-2 text-[13px] font-semibold text-success">
                Live until {new Date(availUntilLabel).toLocaleString("en-US", {
                  timeZone: "America/Detroit",
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}{" "}
                (Michigan time)
              </p>
            ) : null}

            <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={availEnabled}
                disabled={availBusy}
                onChange={(e) => setAvailEnabled(e.target.checked)}
              />
              <span>
                Available for same-day / emergency service today
              </span>
            </label>

            {availEnabled ? (
              <div className="mt-4 space-y-4 border-t border-border pt-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-bold text-navy">
                    How long?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_TODAY_DURATION_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold ${
                          availDuration === opt.id
                            ? "border-michigan-blue bg-[#EEF5FF] text-navy"
                            : "border-border bg-white text-muted"
                        }`}
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name="avail-duration"
                          checked={availDuration === opt.id}
                          disabled={availBusy}
                          onChange={() => setAvailDuration(opt.id)}
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-bold text-navy">
                    Short note (optional)
                  </label>
                  <input
                    className="field-input"
                    type="text"
                    maxLength={AVAILABLE_TODAY_NOTE_MAX}
                    placeholder='e.g. "until 6pm" or "Metro Detroit only"'
                    value={availNote}
                    disabled={availBusy}
                    onChange={(e) => setAvailNote(e.target.value)}
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={availAfterHours}
                    disabled={availBusy}
                    onChange={(e) => setAvailAfterHours(e.target.checked)}
                  />
                  <span>After-hours / 24-7 coverage today</span>
                </label>
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-outline !px-3 !py-2 !text-[13px]"
                disabled={availBusy}
                onClick={() => void saveAvailableToday()}
              >
                {availBusy
                  ? "Saving…"
                  : availEnabled
                    ? "Save availability"
                    : "Turn off availability"}
              </button>
              {!availEnabled ? (
                <button
                  type="button"
                  className="btn-primary !px-3 !py-2 !text-[13px]"
                  disabled={availBusy}
                  onClick={() => {
                    setAvailEnabled(true);
                    void saveAvailableToday(true);
                  }}
                >
                  Enable for rest of today
                </button>
              ) : null}
            </div>
            {availNoteMsg ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
                {availNoteMsg}
              </p>
            ) : null}
            {availError ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                {availError}
              </p>
            ) : null}
          </div>

          <ManageBusinessHoursPanel
            token={token}
            initialHours={initialBusinessHours}
          />

          <div
            id="lead-preferences"
            className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
          >
            <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
              Lead preferences
            </div>
            <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
              Choose which cities and service types you want new quote leads
              for. Leave filters empty to keep receiving every matching lead
              (same as today). Pause when you are on vacation or booked solid.
            </p>

            <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={leadPaused}
                disabled={leadPrefBusy}
                onChange={(e) => setLeadPaused(e.target.checked)}
              />
              <span>
                Pause new leads
                {leadPaused ? " — you will be skipped in routing" : ""}
              </span>
            </label>

            {leadPaused ? (
              <div className="mt-3 ml-6">
                <label className="mb-1.5 block text-[13px] font-bold text-navy">
                  Resume date (optional)
                </label>
                <input
                  className="field-input max-w-[14rem]"
                  type="date"
                  value={leadResumeAt}
                  disabled={leadPrefBusy}
                  onChange={(e) => setLeadResumeAt(e.target.value)}
                />
                <p className="mt-1.5 mb-0 text-[12.5px] text-muted">
                  Leave blank to stay paused until you turn this off. Routing
                  resumes automatically on the resume date.
                </p>
              </div>
            ) : null}

            <div className="mt-5 border-t border-border pt-4">
              <div className="text-[13px] font-extrabold text-navy">
                Service types
              </div>
              <p className="mt-1 mb-3 text-[13px] leading-[1.45] text-muted">
                Empty = all service types. Select only what you want to receive.
              </p>
              <div className="flex flex-wrap gap-2">
                {LEAD_PREF_SERVICE_OPTIONS.map((service) => {
                  const checked = leadServices.includes(service);
                  return (
                    <label
                      key={service}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold ${
                        checked
                          ? "border-michigan-blue bg-[#EEF5FF] text-navy"
                          : "border-border bg-white text-muted"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        disabled={leadPrefBusy}
                        onChange={() => toggleLeadService(service)}
                      />
                      {service}
                    </label>
                  );
                })}
              </div>
              {leadServices.length > 0 ? (
                <button
                  type="button"
                  className="mt-2 text-[12.5px] font-semibold text-michigan-blue hover:underline"
                  disabled={leadPrefBusy}
                  onClick={() => setLeadServices([])}
                >
                  Clear service filter (accept all)
                </button>
              ) : null}
            </div>

            <div className="mt-5 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-extrabold text-navy">
                    Cities / areas
                  </div>
                  <p className="mt-1 mb-0 text-[13px] leading-[1.45] text-muted">
                    Empty = every city where you already match. Narrow to only
                    the markets you want leads from.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-outline !px-3 !py-1.5 !text-[12.5px]"
                  disabled={leadPrefBusy}
                  onClick={() => setLeadCitiesExpanded((v) => !v)}
                >
                  {leadCitiesExpanded
                    ? "Hide city list"
                    : leadCitySlugs.length > 0
                      ? `Edit cities (${leadCitySlugs.length})`
                      : "Limit cities"}
                </button>
              </div>

              {leadCitiesExpanded ? (
                <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-border bg-white px-3 py-3">
                  {Object.entries(citiesByRegion).map(([region, cities]) => (
                    <div key={region} className="mb-3 last:mb-0">
                      <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.5px] text-faint">
                        {region}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cities.map((city) => {
                          const checked = leadCitySlugs.includes(city.slug);
                          return (
                            <label
                              key={city.slug}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[12px] font-semibold ${
                                checked
                                  ? "border-michigan-blue bg-[#EEF5FF] text-navy"
                                  : "border-border text-muted"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={checked}
                                disabled={leadPrefBusy}
                                onChange={() => toggleLeadCity(city.slug)}
                              />
                              {city.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {leadCitySlugs.length > 0 ? (
                <button
                  type="button"
                  className="mt-2 text-[12.5px] font-semibold text-michigan-blue hover:underline"
                  disabled={leadPrefBusy}
                  onClick={() => {
                    setLeadCitySlugs([]);
                    setLeadCitiesExpanded(false);
                  }}
                >
                  Clear city filter (accept all matching)
                </button>
              ) : null}
            </div>

            <div className="mt-4">
              <button
                type="button"
                className="btn-outline !px-3 !py-2 !text-[13px]"
                disabled={leadPrefBusy}
                onClick={() => void saveLeadPreferences()}
              >
                {leadPrefBusy ? "Saving…" : "Save lead preferences"}
              </button>
            </div>
            {leadPrefNote ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
                {leadPrefNote}
              </p>
            ) : null}
            {leadPrefError ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                {leadPrefError}
              </p>
            ) : null}
          </div>

          <div
            id="notify-email"
            className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
          >
            <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
              Notification email
            </div>
            <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
              New quote leads and related notices go to this address. Changing
              it does not change your private manage link. The previous address
              gets a heads-up when email sending is configured.
            </p>
            <label className="mb-1.5 block text-[13px] font-bold text-navy">
              Email
            </label>
            <input
              className="field-input"
              type="email"
              autoComplete="email"
              value={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.value)}
              maxLength={254}
              placeholder="office@example.com"
            />
            <div className="mt-4">
              <button
                type="button"
                className="btn-outline !px-3 !py-2 !text-[13px]"
                disabled={notifyEmailBusy}
                onClick={() => void saveNotifyEmail()}
              >
                {notifyEmailBusy ? "Saving…" : "Save notification email"}
              </button>
            </div>
            {notifyEmailNote ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
                {notifyEmailNote}
              </p>
            ) : null}
            {notifyEmailError ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                {notifyEmailError}
              </p>
            ) : null}

            <div className="mt-5 border-t border-border pt-4">
              <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
                Weekly performance email
              </div>
              <p className="mt-1.5 mb-3 text-[13.5px] leading-[1.5] text-muted">
                Once a week we summarize your recent profile views, leads, and
                reviews when there is something to report. Sent to the
                notification email above.
              </p>
              <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={!digestOptOut}
                  disabled={digestBusy}
                  onChange={(e) => {
                    void saveDigestPreference(!e.target.checked);
                  }}
                />
                <span>
                  Send me a weekly performance email
                  {digestBusy ? " (saving…)" : ""}
                </span>
              </label>
              {digestNote ? (
                <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
                  {digestNote}
                </p>
              ) : null}
              {digestError ? (
                <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                  {digestError}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-5">
            <CompanyReviewReplies
              token={token}
              companyName={companyName}
              initialReviews={initialReviews}
            />
          </div>

          <div
            id="review-link"
            className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
          >
            <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
              Review request link
            </div>
            <p className="mt-1.5 mb-3 text-[13.5px] leading-[1.5] text-muted">
              Share this link with customers so they can leave a review on your
              public profile. Reviews are moderated before they appear.
            </p>
            <label className="mb-3 flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={!autoReviewOptOut}
                disabled={autoReviewBusy}
                onChange={(e) => {
                  void saveAutoReviewPreference(!e.target.checked);
                }}
              />
              <span>
                Automatically email a review request ~3 days after I mark a
                lead as won
                {autoReviewBusy ? " (saving…)" : ""}
              </span>
            </label>
            {autoReviewNote ? (
              <p className="mb-3 text-[12.5px] font-semibold text-success">
                {autoReviewNote}
              </p>
            ) : null}
            {autoReviewError ? (
              <p className="mb-3 text-[12.5px] font-semibold text-[#B42318]">
                {autoReviewError}
              </p>
            ) : null}
            {reviewUrl ? (
              <p className="mb-3 break-all text-[13px] font-semibold text-navy">
                {reviewUrl}
              </p>
            ) : (
              <p className="mb-3 text-[13px] text-muted">
                No link yet — regenerate to issue one.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {reviewUrl ? (
                <button
                  type="button"
                  className="btn-outline !px-3 !py-2 !text-[13px]"
                  onClick={() => void copyReviewLink()}
                >
                  {reviewCopied ? "Copied" : "Copy link"}
                </button>
              ) : null}
              <button
                type="button"
                className="btn-outline !px-3 !py-2 !text-[13px]"
                disabled={reviewBusy}
                onClick={() => void regenerateReviewLink()}
              >
                {reviewBusy
                  ? "Working…"
                  : reviewUrl
                    ? "Regenerate"
                    : "Issue link"}
              </button>
            </div>
            {reviewNote ? (
              <p className="mt-2.5 mb-0 text-[12.5px] text-muted">{reviewNote}</p>
            ) : null}
          </div>

          <div className="mt-5">
            <ReviewBadgePanel
              companySlug={companySlug}
              companyName={companyName}
              reviewAverage={reviewSummary.average}
              reviewCount={reviewSummary.count}
              badgePerformance={badgePerformance}
              variant="manage"
            />
          </div>

          <div
            id="media"
            className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
          >
            <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
              Logo &amp; photo
            </div>
            <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
              Upload a square logo (required for brand recognition) and
              optionally one wide profile photo. Changes go live immediately —
              no review wait.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <MediaSlot
                label="Logo"
                hint="Square JPEG, PNG, or WebP · max 512KB"
                previewUrl={logoUrl}
                previewClassName="size-[88px] rounded-[14px] object-cover"
                busy={mediaBusy === "logo"}
                inputRef={logoInputRef}
                onPick={() => logoInputRef.current?.click()}
                onFile={(file) => void uploadMedia("logo", file)}
                onRemove={
                  logoUrl ? () => void removeMedia("logo") : undefined
                }
              />
              <MediaSlot
                label="Profile photo"
                hint="Wide JPEG, PNG, or WebP · max 1.5MB · optional"
                previewUrl={photoUrl}
                previewClassName="aspect-[5/2] w-full rounded-[12px] object-cover"
                busy={mediaBusy === "photo"}
                inputRef={photoInputRef}
                onPick={() => photoInputRef.current?.click()}
                onFile={(file) => void uploadMedia("photo", file)}
                onRemove={
                  photoUrl ? () => void removeMedia("photo") : undefined
                }
              />
            </div>
            {mediaNote ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
                {mediaNote}
              </p>
            ) : null}
            {mediaError ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                {mediaError}
              </p>
            ) : null}
          </div>

          <ManageOffersPanel
            token={token}
            onLiveOfferChange={setHasActiveOffer}
          />

          <ManageProjectsPanel
            token={token}
            onApprovedProjectChange={setHasApprovedProject}
          />

          <div
            id="trust"
            className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
          >
            <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
              Trust credentials
            </div>
            <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
              Self-report licensed, insured, and related trust signals. These
              show on your public profile and listing cards, clearly labeled as
              self-reported — Michigan Garage Pros does not verify them.
              Changes go live immediately.
            </p>
            <div className="grid gap-3">
              <label className="flex items-start gap-2.5 text-[14px] font-semibold text-navy">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--michigan-blue)]"
                  checked={trust.licensed}
                  onChange={(e) =>
                    setTrust((prev) => ({
                      ...prev,
                      licensed: e.target.checked,
                      licenseNumber: e.target.checked
                        ? prev.licenseNumber
                        : null,
                    }))
                  }
                />
                <span>
                  Licensed
                  <span className="mt-0.5 block text-[12.5px] font-medium text-muted">
                    Optional license number shows next to the badge.
                  </span>
                </span>
              </label>
              {trust.licensed ? (
                <div className="ml-6">
                  <input
                    className="field-input"
                    value={trust.licenseNumber ?? ""}
                    onChange={(e) =>
                      setTrust((prev) => ({
                        ...prev,
                        licenseNumber: e.target.value || null,
                      }))
                    }
                    maxLength={40}
                    placeholder="License # (optional)"
                  />
                </div>
              ) : null}
              <label className="flex items-start gap-2.5 text-[14px] font-semibold text-navy">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--michigan-blue)]"
                  checked={trust.insured}
                  onChange={(e) =>
                    setTrust((prev) => ({
                      ...prev,
                      insured: e.target.checked,
                    }))
                  }
                />
                <span>Insured</span>
              </label>
              <label className="flex items-start gap-2.5 text-[14px] font-semibold text-navy">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--michigan-blue)]"
                  checked={trust.bonded}
                  onChange={(e) =>
                    setTrust((prev) => ({
                      ...prev,
                      bonded: e.target.checked,
                    }))
                  }
                />
                <span>
                  Bonded
                  <span className="mt-0.5 block text-[12.5px] font-medium text-muted">
                    Optional
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-[14px] font-semibold text-navy">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--michigan-blue)]"
                  checked={trust.familyOwned}
                  onChange={(e) =>
                    setTrust((prev) => ({
                      ...prev,
                      familyOwned: e.target.checked,
                    }))
                  }
                />
                <span>
                  Family-owned
                  <span className="mt-0.5 block text-[12.5px] font-medium text-muted">
                    Optional
                  </span>
                </span>
              </label>
              <div className="pt-1">
                <label className="mb-1.5 block text-[13px] font-bold text-navy">
                  Years in business
                </label>
                <input
                  className="field-input max-w-[140px]"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={yearsText}
                  onChange={(e) =>
                    setYearsText(e.target.value.replace(/[^\d]/g, "").slice(0, 3))
                  }
                  maxLength={3}
                  placeholder="e.g. 12"
                />
                <p className="mt-1.5 mb-0 text-[12px] text-muted">
                  Leave blank to hide. Whole numbers 0–150.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <button
                type="button"
                className="btn-outline !px-3 !py-2 !text-[13px]"
                disabled={trustBusy}
                onClick={() => void saveTrust()}
              >
                {trustBusy ? "Saving…" : "Save trust credentials"}
              </button>
            </div>
            {trustNote ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
                {trustNote}
              </p>
            ) : null}
            {trustError ? (
              <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                {trustError}
              </p>
            ) : null}
          </div>

          {success ? (
            <div className="mt-5 rounded-[12px] border border-border bg-success-bg px-4 py-3 text-sm font-semibold text-success">
              {success}
            </div>
          ) : null}
          {error ? (
            <p className="mt-5 text-sm font-semibold text-[#B42318]">{error}</p>
          ) : null}

          <div className="mt-8 grid gap-5">
            <div id="details-about" className="scroll-mt-24">
              <Field label="About">
                <textarea
                  className="field-input min-h-[120px]"
                  value={fields.about}
                  onChange={(e) => setField("about", e.target.value)}
                  maxLength={1200}
                  placeholder="Tell homeowners about your company…"
                />
              </Field>
            </div>

            <div
              id="details-phone"
              className="grid scroll-mt-24 gap-5 sm:grid-cols-2"
            >
              <Field label="Phone">
                <input
                  className="field-input"
                  value={fields.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                  maxLength={40}
                  placeholder="(616) 555-0100"
                />
              </Field>
              <Field label="Alt phone">
                <input
                  className="field-input"
                  value={fields.phoneAlt}
                  onChange={(e) => setField("phoneAlt", e.target.value)}
                  maxLength={40}
                  placeholder="Optional"
                />
              </Field>
            </div>

            <div id="details-website" className="scroll-mt-24">
              <Field label="Website">
                <input
                  className="field-input"
                  value={fields.website}
                  onChange={(e) => setField("website", e.target.value)}
                  maxLength={200}
                  placeholder="https://example.com"
                />
              </Field>
            </div>

            <Field label="Address">
              <input
                className="field-input"
                value={fields.address}
                onChange={(e) => setField("address", e.target.value)}
                maxLength={200}
                placeholder="Street address (optional)"
              />
            </Field>

            <div
              id="details-hours"
              className="grid scroll-mt-24 gap-5 sm:grid-cols-2"
            >
              <Field label="Hours (short text)">
                <input
                  className="field-input"
                  value={fields.hours}
                  onChange={(e) => setField("hours", e.target.value)}
                  maxLength={120}
                  placeholder="Mon–Sat, 7am–8pm"
                />
                <p className="mt-1.5 mb-0 text-[12px] text-faint">
                  Optional free-text fallback. For Open now status, use{" "}
                  <a href="#business-hours" className="text-michigan-blue">
                    Business hours
                  </a>{" "}
                  above.
                </p>
              </Field>
              <Field label="Emergency hours (short text)">
                <input
                  className="field-input"
                  value={fields.emergencyHours}
                  onChange={(e) => setField("emergencyHours", e.target.value)}
                  maxLength={120}
                  placeholder="24/7 response"
                />
              </Field>
            </div>

            <div id="details-services" className="scroll-mt-24">
              <Field label="Services offered">
                <div className="grid gap-2">
                  {MANAGE_SERVICE_OPTIONS.map((service) => (
                    <label
                      key={service}
                      className="flex items-center gap-2.5 text-sm font-semibold text-navy"
                    >
                      <input
                        type="checkbox"
                        checked={fields.services.includes(service)}
                        onChange={() => toggleService(service)}
                      />
                      {service}
                    </label>
                  ))}
                  {extraServices.map((service) => (
                    <label
                      key={service}
                      className="flex items-center gap-2.5 text-sm font-semibold text-navy"
                    >
                      <input
                        type="checkbox"
                        checked
                        onChange={() => toggleService(service)}
                      />
                      {service}
                    </label>
                  ))}
                  <div className="mt-1 flex gap-2">
                    <input
                      className="field-input"
                      value={customService}
                      onChange={(e) => setCustomService(e.target.value)}
                      placeholder="Add another service"
                      maxLength={80}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomService();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn-outline !px-3 !py-2 shrink-0"
                      onClick={addCustomService}
                    >
                      Add
                    </button>
                  </div>
                </div>
              </Field>
            </div>

            <div id="details-service-areas" className="scroll-mt-24">
              <Field label="Service areas / cities">
                <textarea
                  className="field-input min-h-[110px]"
                  value={areasText}
                  onChange={(e) => setAreasText(e.target.value)}
                  placeholder={
                    "One city per line\nGrand Rapids\nHolland\nWyoming"
                  }
                />
                <p className="mt-1.5 mb-0 text-[12.5px] text-muted">
                  One city per line (or comma-separated).
                </p>
              </Field>
            </div>

            <button
              type="button"
              className="btn-primary !py-3.5 !text-[15px]"
              disabled={submitting}
              onClick={() => void submit()}
            >
              {submitting ? "Submitting…" : "Submit for review"}
            </button>
            <p className="m-0 text-center text-[12.5px] text-muted">
              Keep this page link private. Anyone with it can propose updates to
              your listing.
            </p>
          </div>
        </div>
      </div>
      <CompactFooter />
    </>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[13px] font-bold text-navy">{label}</span>
      {children}
    </label>
  );
}

function MediaSlot({
  label,
  hint,
  previewUrl,
  previewClassName,
  busy,
  inputRef,
  onPick,
  onFile,
  onRemove,
}: {
  label: string;
  hint: string;
  previewUrl: string | null;
  previewClassName: string;
  busy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onPick: () => void;
  onFile: (file: File) => void;
  onRemove?: () => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[13px] font-bold text-navy">{label}</div>
      <div className="mb-2.5 min-h-[88px]">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- R2-proxied owner upload
          <img
            src={previewUrl}
            alt=""
            className={`bg-white border border-border ${previewClassName}`}
          />
        ) : (
          <div
            className={`grid place-items-center border border-dashed border-border bg-white text-[12px] font-semibold text-faint ${previewClassName.includes("aspect") ? previewClassName : "size-[88px] rounded-[14px]"}`}
          >
            No image
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-outline !px-3 !py-2 !text-[13px]"
          disabled={busy}
          onClick={onPick}
        >
          {busy ? "Uploading…" : previewUrl ? "Replace" : "Upload"}
        </button>
        {onRemove ? (
          <button
            type="button"
            className="btn-outline !px-3 !py-2 !text-[13px]"
            disabled={busy}
            onClick={onRemove}
          >
            Remove
          </button>
        ) : null}
      </div>
      <p className="mt-1.5 mb-0 text-[12px] text-muted">{hint}</p>
    </div>
  );
}

export function ManageLinkInvalid() {
  return (
    <>
      <Header />
      <div className="container-site py-20 pb-28">
        <div className="mx-auto max-w-[480px] text-center">
          <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-muted">
            Manage listing
          </div>
          <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            Link not found
          </h1>
          <p className="mt-3 text-[15px] leading-[1.6] text-muted">
            This manage link is invalid, expired, or has been revoked. If you
            recently claimed your company page, recover the link with the email
            you used when claiming.
          </p>
          <a
            href="/for-companies/#recover"
            className="btn-primary mt-8 inline-flex !px-6 !py-3"
          >
            Recover manage link
          </a>
        </div>
      </div>
      <CompactFooter />
    </>
  );
}
