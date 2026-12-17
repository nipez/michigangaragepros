"use client";

import { useCompanyCompleteness } from "@/hooks/useCompanyCompleteness";

type Props = {
  companySlug: string;
  className?: string;
};

/**
 * Subtle public profile-strength signal for claimed companies with a high
 * completeness score. Renders nothing while loading or below threshold.
 */
export function CompanyCompletenessBadge({
  companySlug,
  className = "",
}: Props) {
  const { badge } = useCompanyCompleteness(companySlug);
  if (!badge?.label) return null;

  return (
    <span
      className={`inline-flex items-center rounded-md border border-[#C5D4C8] bg-[#F3F8F4] px-2.5 py-1 text-[12px] font-bold text-[#2F5D3A] ${className}`}
      title="Based on how complete this claimed pro's public listing profile is"
    >
      {badge.label}
    </span>
  );
}
