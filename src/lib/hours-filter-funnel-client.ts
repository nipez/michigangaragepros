import type { HoursFilterFunnelEvent } from "@/lib/business-hours";

/**
 * Browser-side first-party hours filter funnel beacon.
 * Fail-open — never blocks UI.
 */
export function recordHoursFilterFunnelEvent(
  event: HoursFilterFunnelEvent,
): void {
  try {
    const body = JSON.stringify({ event });
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/stats/hours-filter-funnel/", blob);
      return;
    }
    void fetch("/api/stats/hours-filter-funnel/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  } catch {
    // ignore
  }
}
