"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getOpenStatus,
  publicBusinessHoursBadge,
  type CompanyBusinessHours,
  type WeeklySchedule,
} from "@/lib/business-hours";

export type BusinessHoursView = {
  schedule: WeeklySchedule | null;
  emergency24_7: boolean;
  openNow: boolean;
  openStatusLabel: string | null;
  hoursSummary: string | null;
};

type State = "loading" | "ready";

function toView(
  hours: CompanyBusinessHours | null,
  now: Date,
): BusinessHoursView | null {
  if (!hours) return null;
  const badge = publicBusinessHoursBadge(hours, now);
  if (!badge) return null;
  return {
    schedule: hours.schedule,
    emergency24_7: hours.emergency24_7,
    openNow: badge.openNow,
    openStatusLabel: badge.openStatusLabel,
    hoursSummary: badge.hoursSummary,
  };
}

/**
 * Load structured hours and compute Open now client-side (cache-safe).
 */
export function useCompanyBusinessHours(companySlug: string): {
  status: State;
  hours: BusinessHoursView | null;
} {
  const slug = companySlug.trim();
  const [status, setStatus] = useState<State>(slug ? "loading" : "ready");
  const [hours, setHours] = useState<BusinessHoursView | null>(null);

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(
            `/api/companies/hours/?slug=${encodeURIComponent(slug)}`,
            { signal: controller.signal },
          );
          const data = (await res.json().catch(() => ({}))) as {
            hours?: {
              schedule?: WeeklySchedule | null;
              emergency24_7?: boolean;
              updatedAt?: string | null;
            };
          };
          if (cancelled) return;
          const raw: CompanyBusinessHours = {
            schedule: data.hours?.schedule ?? null,
            emergency24_7: Boolean(data.hours?.emergency24_7),
            updatedAt: data.hours?.updatedAt ?? null,
          };
          setHours(toView(raw, new Date()));
          setStatus("ready");
          return;
        } catch {
          if (cancelled) return;
        }
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
      if (!cancelled) {
        setHours(null);
        setStatus("ready");
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [slug]);

  // Refresh Open now label every minute without re-fetching schedule.
  useEffect(() => {
    if (!hours?.schedule) return;
    const tick = () => {
      setHours((prev) => {
        if (!prev?.schedule) return prev;
        const statusNow = getOpenStatus(prev.schedule, new Date());
        return {
          ...prev,
          openNow: statusNow.kind === "open",
          openStatusLabel: statusNow.label,
        };
      });
    };
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [hours?.schedule]);

  if (!slug) return { status: "ready", hours: null };
  return { status, hours };
}

/**
 * Batch-load structured hours for listing cards / filters.
 * Open now is computed client-side from the returned schedule.
 */
export function useCompanyBusinessHoursBadges(
  slugs: string[],
): Record<string, BusinessHoursView> {
  const key = useMemo(
    () =>
      [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].sort().join(","),
    [slugs],
  );
  const [raw, setRaw] = useState<Record<string, CompanyBusinessHours>>({});
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(
          `/api/companies/hours/?slugs=${encodeURIComponent(key)}`,
          { signal: controller.signal },
        );
        const data = (await res.json().catch(() => ({}))) as {
          hours?: Record<
            string,
            {
              schedule?: WeeklySchedule | null;
              emergency24_7?: boolean;
              updatedAt?: string | null;
            }
          >;
        };
        if (cancelled || !res.ok) return;
        const next: Record<string, CompanyBusinessHours> = {};
        for (const [slug, h] of Object.entries(data.hours ?? {})) {
          next[slug] = {
            schedule: h?.schedule ?? null,
            emergency24_7: Boolean(h?.emergency24_7),
            updatedAt: h?.updatedAt ?? null,
          };
        }
        setRaw(next);
      } catch {
        if (!cancelled) setRaw({});
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [key]);

  useEffect(() => {
    if (Object.keys(raw).length === 0) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, [raw]);

  return useMemo(() => {
    void tick;
    const now = new Date();
    const out: Record<string, BusinessHoursView> = {};
    for (const [slug, hours] of Object.entries(raw)) {
      const view = toView(hours, now);
      if (view) out[slug] = view;
    }
    return out;
  }, [raw, tick]);
}
