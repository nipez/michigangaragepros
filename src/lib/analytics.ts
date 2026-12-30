type GrowthEvent =
  | "quote_started"
  | "quote_submitted"
  | "claim_submitted"
  | "claim_verified"
  | "featured_post_claim_shown"
  | "featured_interest"
  | "featured_checkout_started"
  | "pros_search"
  | "city_browse"
  | "for_companies_view"
  | "pro_company_search"
  | "pro_claim_start"
  | "diagnose_started"
  | "diagnose_completed"
  | "diagnose_cta"
  | "estimate_started"
  | "estimate_completed"
  | "estimate_cta"
  | "error_codes_viewed"
  | "error_codes_lookup"
  | "error_codes_cta"
  | "repair_replace_started"
  | "repair_replace_completed"
  | "repair_replace_cta";

/** GA4 Measurement ID — env override, production fallback is G-ZCS84QFFJP. */
export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-ZCS84QFFJP";

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Lightweight growth scoreboard hook.
 * Forwards to dataLayer / gtag when present; always logs in development.
 */
export function trackGrowth(
  event: GrowthEvent,
  props: Record<string, string | number | boolean | undefined> = {},
): void {
  const payload = { event, ...props, ts: Date.now() };

  if (typeof window === "undefined") return;

  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
    if (typeof window.gtag === "function") {
      window.gtag("event", event, props);
    }
  } catch {
    // ignore analytics failures
  }

  if (process.env.NODE_ENV === "development") {
    console.info("[growth]", payload);
  }
}
