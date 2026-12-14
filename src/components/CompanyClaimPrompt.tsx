"use client";

import Link from "next/link";
import { useCompanyClaimStatus } from "@/hooks/useCompanyClaimStatus";

type CompanyClaimPromptProps = {
  companyName: string;
  companyCity: string;
  companySlug: string;
};

/**
 * Visible hero-level claim prompt for unclaimed company profiles.
 * Hidden while status loads and for claimed / pending listings.
 */
export function CompanyClaimPrompt({
  companyName,
  companyCity,
  companySlug,
}: CompanyClaimPromptProps) {
  const status = useCompanyClaimStatus(companySlug);
  if (status !== "unclaimed") return null;

  const claimHref = `/for-companies/?company=${encodeURIComponent(companyName)}&city=${encodeURIComponent(companyCity.replace(/,?\s*MI$/, ""))}&slug=${encodeURIComponent(companySlug)}#claim`;

  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-bright-blue/30 bg-[rgba(47,128,237,0.06)] px-4 py-3">
      <p className="m-0 flex-1 text-[14.5px] leading-[1.5] text-navy text-pretty">
        Is this your business?{" "}
        <Link
          href={claimHref}
          className="font-extrabold text-michigan-blue underline-offset-2 hover:underline"
        >
          Claim it
        </Link>{" "}
        free to update your listing and receive homeowner quote requests.
      </p>
      <Link
        href={claimHref}
        className="shrink-0 rounded-[10px] bg-bright-blue px-4 py-2.5 text-[13.5px] font-extrabold text-white hover:bg-michigan-blue"
      >
        Claim it →
      </Link>
    </div>
  );
}
