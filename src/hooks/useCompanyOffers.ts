"use client";

import { useEffect, useMemo, useState } from "react";
import type { PublicOffer } from "@/lib/company-offers";

/**
 * Batch-load approved, unexpired offers for listing cards.
 * Returns only companies that currently have at least one live offer.
 */
export function useCompanyOffers(
  slugs: string[],
): Record<string, PublicOffer[]> {
  const key = useMemo(
    () =>
      [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].sort().join(","),
    [slugs],
  );
  const [offers, setOffers] = useState<Record<string, PublicOffer[]>>({});

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(
          `/api/companies/offers/?slugs=${encodeURIComponent(key)}`,
          { signal: controller.signal },
        );
        const data = (await res.json().catch(() => ({}))) as {
          offers?: Record<string, PublicOffer[]>;
        };
        if (cancelled || !res.ok) return;
        setOffers(data.offers ?? {});
      } catch {
        if (!cancelled) setOffers({});
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [key]);

  if (!key) return {};
  return offers;
}
