/**
 * Browser beacons for offer views / quote clicks.
 * Best-effort sendBeacon; never blocks UI.
 */

import type { OfferStatEvent } from "@/lib/offer-stats";

export function recordOfferStatEvent(
  companySlug: string,
  event: OfferStatEvent,
  offerId?: number,
): void {
  const slug = companySlug.trim();
  if (!slug || typeof window === "undefined") return;

  const payload = JSON.stringify({
    slug,
    event,
    offerId: offerId && offerId > 0 ? offerId : undefined,
  });

  try {
    const blob = new Blob([payload], { type: "application/json" });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/stats/offers/", blob);
      return;
    }
  } catch {
    /* fall through to fetch */
  }

  void fetch("/api/stats/offers/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {
    /* fail open */
  });
}
