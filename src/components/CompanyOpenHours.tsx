"use client";

import {
  WEEKDAY_KEYS,
  WEEKDAY_LABELS,
  formatTime12h,
  openingHoursSpecificationJsonLd,
} from "@/lib/business-hours";
import { SITE_URL } from "@/data/site";
import { useCompanyBusinessHours } from "@/hooks/useCompanyBusinessHours";
import { JsonLd } from "./JsonLd";

type CompanyOpenHoursProps = {
  companySlug: string;
  /** Free-text hours from seed / approved listing (fallback display only). */
  fallbackHours?: string;
  fallbackEmergencyHours?: string;
  /** When true, company.emergency seed flag — separate from 24/7 emergency. */
  emergencyService?: boolean;
};

/**
 * Listing-page hours + honest Open now status.
 * Schedule is fetched client-side; status is computed in America/Detroit so
 * edge-cached HTML never serves a stale "Open now".
 */
export function CompanyOpenHours({
  companySlug,
  fallbackHours,
  fallbackEmergencyHours,
  emergencyService = false,
}: CompanyOpenHoursProps) {
  const { hours } = useCompanyBusinessHours(companySlug);
  const schedule = hours?.schedule ?? null;
  const showFallback =
    !schedule &&
    Boolean(fallbackHours?.trim()) &&
    fallbackHours!.trim().toLowerCase() !== "call for hours";

  const specs = openingHoursSpecificationJsonLd(schedule);
  const jsonLd =
    specs && specs.length > 0
      ? {
          "@type": "HomeAndConstructionBusiness",
          "@id": `${SITE_URL}/companies/${companySlug}/#business`,
          openingHoursSpecification: specs,
        }
      : null;

  return (
    <>
      {jsonLd ? <JsonLd data={jsonLd} /> : null}

      {hours?.openStatusLabel ? (
        <div className="flex justify-between gap-3">
          <span className="text-faint">Status</span>
          <span
            className={`font-semibold ${
              hours.openNow ? "text-success" : "text-navy"
            }`}
          >
            {hours.openStatusLabel}
          </span>
        </div>
      ) : null}

      {hours?.emergency24_7 ? (
        <div className="flex justify-between gap-3">
          <span className="text-faint">Emergency</span>
          <span className="font-semibold text-success">
            24/7 emergency service
          </span>
        </div>
      ) : fallbackEmergencyHours ? (
        <div className="flex justify-between gap-3">
          <span className="text-faint">Emergency</span>
          <span className="font-semibold text-success">
            {fallbackEmergencyHours}
          </span>
        </div>
      ) : emergencyService ? (
        <div className="flex justify-between gap-3">
          <span className="text-faint">Emergency</span>
          <span className="font-semibold text-success">Emergency service</span>
        </div>
      ) : null}

      {schedule ? (
        <div className="pt-1">
          <div className="mb-2 text-[13px] font-semibold text-faint">Hours</div>
          <ul className="m-0 grid list-none gap-1.5 p-0 text-[13.5px]">
            {WEEKDAY_KEYS.map((key) => {
              const day = schedule[key];
              return (
                <li
                  key={key}
                  className="flex justify-between gap-3 text-navy"
                >
                  <span className="text-faint">{WEEKDAY_LABELS[key]}</span>
                  <span className="font-semibold">
                    {day.closed
                      ? "Closed"
                      : `${formatTime12h(day.open)} – ${formatTime12h(day.close)}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : showFallback ? (
        <div className="flex justify-between gap-3">
          <span className="text-faint">Hours</span>
          <span className="font-semibold">{fallbackHours}</span>
        </div>
      ) : null}
    </>
  );
}

/** Compact badge for listing cards (Open now / 24/7). */
export function CompanyHoursBadges({
  openStatusLabel,
  openNow,
  emergency24_7,
}: {
  openStatusLabel?: string | null;
  openNow?: boolean;
  emergency24_7?: boolean;
}) {
  if (!openNow && !emergency24_7) return null;
  return (
    <>
      {openNow ? (
        <span
          className="rounded-md border border-[#9FD4B3] bg-[#EAF8F0] px-2 py-1 text-[11px] font-extrabold text-success"
          title={openStatusLabel ?? "Open now (Michigan time)"}
        >
          Open now
        </span>
      ) : null}
      {emergency24_7 ? (
        <span
          className="rounded-md border border-[#F0C987] bg-[#FFF8EB] px-2 py-1 text-[11px] font-extrabold text-[#8A5A00]"
          title="Company lists 24/7 emergency service"
        >
          24/7 emergency
        </span>
      ) : null}
    </>
  );
}
