"use client";

import { useEffect, useState } from "react";
import type { BadgeCompanyPerformance } from "@/lib/badge-stats";
import type { ListingPerformance } from "@/lib/listing-stats";
import { percentChange } from "@/lib/listing-stats";
import { ListingPerformancePanel } from "./ListingPerformancePanel";

type Props = {
  companySlug: string;
  companyName: string;
  companyCity?: string;
};

type Payload = {
  featured: boolean;
  performance: ListingPerformance;
  badgePerformance?: BadgeCompanyPerformance | null;
  name?: string;
};

export function AdminListingStats({
  companySlug,
  companyName,
  companyCity = "",
}: Props) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `/api/admin/listing-stats?slug=${encodeURIComponent(companySlug)}`,
        );
        if (res.status === 401) {
          if (!cancelled) setError("Admin session expired");
          return;
        }
        if (!res.ok) throw new Error("Unable to load stats");
        const json = (await res.json()) as Payload;
        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load stats");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [companySlug]);

  if (loading) {
    return (
      <div className="mt-3 text-[12.5px] text-muted">Loading performance…</div>
    );
  }
  if (error || !data) {
    return (
      <div className="mt-3 text-[12.5px] text-muted">
        {error || "No performance data"}
      </div>
    );
  }

  const badge = data.badgePerformance;

  return (
    <div className="mt-3 space-y-3">
      <ListingPerformancePanel
        variant="admin"
        performance={data.performance}
        featured={data.featured}
        companyName={data.name || companyName}
        companySlug={companySlug}
        companyCity={companyCity}
        showUpsell
      />
      {badge ? (
        <div className="rounded-[12px] border border-border bg-bg px-3.5 py-3.5">
          <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
            Review badge
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div className="rounded-[10px] border border-border bg-white px-3 py-2.5">
              <div className="text-[12px] font-bold text-muted">
                Impressions (30d)
              </div>
              <div className="mt-0.5 text-[20px] font-extrabold tabular-nums text-navy">
                {badge.current.impressions}
              </div>
              <div className="mt-0.5 text-[12px] text-faint">
                prior: {badge.previous.impressions}
                {percentChange(
                  badge.current.impressions,
                  badge.previous.impressions,
                ) != null
                  ? ` · ${percentChange(badge.current.impressions, badge.previous.impressions)}%`
                  : ""}
              </div>
            </div>
            <div className="rounded-[10px] border border-border bg-white px-3 py-2.5">
              <div className="text-[12px] font-bold text-muted">
                Referral clicks (30d)
              </div>
              <div className="mt-0.5 text-[20px] font-extrabold tabular-nums text-navy">
                {badge.current.clicks}
              </div>
              <div className="mt-0.5 text-[12px] text-faint">
                prior: {badge.previous.clicks}
                {percentChange(badge.current.clicks, badge.previous.clicks) !=
                null
                  ? ` · ${percentChange(badge.current.clicks, badge.previous.clicks)}%`
                  : ""}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
