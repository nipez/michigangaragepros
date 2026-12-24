"use client";

import { useEffect } from "react";
import { recordZipSearchFunnelEvent } from "@/lib/zip-search-funnel-client";

type ZipSearchMetricsBeaconProps = {
  /** True when the page has a non-empty search query. */
  active: boolean;
  /** Number of ranked companies shown. */
  resultCount: number;
};

/**
 * Privacy-light ZIP finder funnel beacons for /pros/?q= results.
 * Fires search + results|no_match on mount; counts quote CTAs that carry src=zip.
 */
export function ZipSearchMetricsBeacon({
  active,
  resultCount,
}: ZipSearchMetricsBeaconProps) {
  useEffect(() => {
    if (!active) return;
    recordZipSearchFunnelEvent("search");
    recordZipSearchFunnelEvent(resultCount > 0 ? "results" : "no_match");
  }, [active, resultCount]);

  useEffect(() => {
    if (!active) return;

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (href.includes("src=zip") || href.includes("src%3Dzip")) {
        recordZipSearchFunnelEvent("cta");
      }
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [active]);

  return null;
}
