"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { BadgeCompanyPerformance } from "@/lib/badge-stats";
import { percentChange } from "@/lib/listing-stats";
import {
  BADGE_HEIGHT,
  BADGE_WIDTH,
  buildBadgeHtmlSnippet,
  buildBadgeUrls,
  formatBadgeRating,
  formatBadgeReviewCount,
  type ReviewBadgeData,
} from "@/lib/review-badge";

type Props = {
  companySlug: string;
  companyName: string;
  reviewAverage: number;
  reviewCount: number;
  badgePerformance: BadgeCompanyPerformance | null;
  /** Manage page vs public snippet page chrome. */
  variant?: "manage" | "snippet";
};

function Delta({ current, previous }: { current: number; previous: number }) {
  const pct = percentChange(current, previous);
  if (previous === 0 && current === 0) {
    return <span className="text-faint">vs prior 30d: —</span>;
  }
  if (previous === 0 && current > 0) {
    return (
      <span className="font-semibold text-success">
        vs prior 30d: new (+{current})
      </span>
    );
  }
  const up = (pct ?? 0) > 0;
  const flat = pct === 0;
  return (
    <span
      className={
        flat
          ? "text-faint"
          : up
            ? "font-semibold text-success"
            : "font-semibold text-[#B42318]"
      }
    >
      vs prior 30d: {up ? "+" : ""}
      {pct}% ({previous})
    </span>
  );
}

export function ReviewBadgePanel({
  companySlug,
  companyName,
  reviewAverage,
  reviewCount,
  badgePerformance,
  variant = "manage",
}: Props) {
  const [copied, setCopied] = useState(false);

  const data: ReviewBadgeData = useMemo(
    () => ({
      slug: companySlug,
      name: companyName,
      claimed: true,
      summary: { average: reviewAverage, count: reviewCount },
    }),
    [companySlug, companyName, reviewAverage, reviewCount],
  );

  const urls = useMemo(() => buildBadgeUrls(companySlug), [companySlug]);
  const snippet = useMemo(() => buildBadgeHtmlSnippet(data), [data]);
  const hasReviews = reviewCount > 0;

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      id="review-badge"
      className={
        variant === "snippet"
          ? "rounded-[14px] border border-border bg-white px-5 py-5"
          : "scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
      }
    >
      <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
        Review badge
      </div>
      <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
        Add a “Find us on Michigan Garage Pros” badge to your website. It links
        back to your listing
        {hasReviews
          ? ` and shows your ${formatBadgeRating(reviewAverage)}★ average from ${formatBadgeReviewCount(reviewCount)}.`
          : " — once reviews are approved, the badge will show your rating automatically."}
      </p>

      <div className="mb-4 flex flex-wrap items-start gap-5">
        <div>
          <div className="mb-2 text-[12px] font-bold uppercase tracking-[0.5px] text-faint">
            Live preview
          </div>
          <a
            href={urls.clickUrl}
            target="_blank"
            rel="noopener"
            className="inline-block"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- external SVG badge embed preview */}
            <img
              src={urls.imageUrl}
              alt={`${companyName} on Michigan Garage Pros`}
              width={BADGE_WIDTH}
              height={BADGE_HEIGHT}
              className="max-w-full rounded-[10px] shadow-[0_8px_20px_rgba(16,42,67,0.18)]"
            />
          </a>
        </div>

        {badgePerformance ? (
          <div className="min-w-[180px] flex-1">
            <div className="mb-2 text-[12px] font-bold uppercase tracking-[0.5px] text-faint">
              Badge traffic (30d)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-[10px] border border-border bg-white px-3 py-2.5">
                <div className="text-[12px] font-bold text-muted">
                  Impressions
                </div>
                <div className="mt-0.5 text-[22px] font-extrabold tabular-nums text-navy">
                  {badgePerformance.current.impressions}
                </div>
                <div className="mt-0.5 text-[12px]">
                  <Delta
                    current={badgePerformance.current.impressions}
                    previous={badgePerformance.previous.impressions}
                  />
                </div>
              </div>
              <div className="rounded-[10px] border border-border bg-white px-3 py-2.5">
                <div className="text-[12px] font-bold text-muted">
                  Referral clicks
                </div>
                <div className="mt-0.5 text-[22px] font-extrabold tabular-nums text-navy">
                  {badgePerformance.current.clicks}
                </div>
                <div className="mt-0.5 text-[12px]">
                  <Delta
                    current={badgePerformance.current.clicks}
                    previous={badgePerformance.previous.clicks}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mb-2 text-[12px] font-bold uppercase tracking-[0.5px] text-faint">
        Copy-paste HTML
      </div>
      <pre className="mb-3 overflow-x-auto rounded-[10px] border border-border bg-[#0b1c2d] px-3.5 py-3 text-[12px] leading-[1.55] text-[#d7e8f8] whitespace-pre-wrap break-all">
        {snippet}
      </pre>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary !px-3.5 !py-2.5 !text-[13px]"
          onClick={() => void copySnippet()}
        >
          {copied ? "Copied" : "Copy snippet"}
        </button>
        {variant === "manage" ? (
          <Link
            href={`/badge/${encodeURIComponent(companySlug)}/`}
            className="btn-outline !px-3.5 !py-2.5 !text-[13px] inline-flex items-center"
          >
            Open badge page
          </Link>
        ) : (
          <Link
            href={`/companies/${encodeURIComponent(companySlug)}/`}
            className="btn-outline !px-3.5 !py-2.5 !text-[13px] inline-flex items-center"
          >
            View your listing
          </Link>
        )}
      </div>
      <p className="mt-3 mb-0 text-[12.5px] leading-[1.45] text-muted">
        The badge image caches for a few minutes. Clicks go through a short
        redirect that attributes traffic with{" "}
        <code className="text-[11.5px]">utm_source=mgp_badge</code>.
      </p>
    </div>
  );
}
