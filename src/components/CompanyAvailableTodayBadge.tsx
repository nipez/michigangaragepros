"use client";

import { useCompanyAvailableToday } from "@/hooks/useCompanyAvailableToday";

type Props = {
  companySlug: string;
  className?: string;
};

/**
 * Public "Available today" badge. Renders nothing while loading, for
 * unclaimed companies, or after the pro's window expires.
 */
export function CompanyAvailableTodayBadge({
  companySlug,
  className = "",
}: Props) {
  const { badge } = useCompanyAvailableToday(companySlug);
  if (!badge) return null;

  const title = badge.note
    ? `Same-day / emergency capacity today — ${badge.note}`
    : "This claimed pro marked capacity for same-day / emergency jobs today";

  return (
    <span
      className={`inline-flex items-center rounded-md border border-[#9FD4B3] bg-[#EAF8F0] px-2.5 py-1 text-[12px] font-bold text-success ${className}`}
      title={title}
    >
      {badge.label}
      {badge.note ? (
        <span className="ml-1 font-semibold opacity-80">· {badge.note}</span>
      ) : null}
    </span>
  );
}
