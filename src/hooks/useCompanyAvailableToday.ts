"use client";

import { useEffect, useMemo, useState } from "react";

export type AvailableTodayBadgeView = {
  label: string;
  note?: string | null;
  afterHours?: boolean;
  until?: string;
} | null;

type State = "loading" | "ready";

/**
 * Load public available-today badge from the short-TTL API so company HTML
 * can stay statically generated / cache-friendly.
 */
export function useCompanyAvailableToday(companySlug: string): {
  status: State;
  badge: AvailableTodayBadgeView;
} {
  const slug = companySlug.trim();
  const [status, setStatus] = useState<State>(slug ? "loading" : "ready");
  const [badge, setBadge] = useState<AvailableTodayBadgeView>(null);

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(
            `/api/companies/available-today/?slug=${encodeURIComponent(slug)}`,
            { signal: controller.signal },
          );
          const data = (await res.json().catch(() => ({}))) as {
            badge?: {
              label?: string;
              note?: string | null;
              afterHours?: boolean;
              until?: string;
            } | null;
          };
          if (cancelled) return;
          const label = data.badge?.label?.trim();
          if (label) {
            setBadge({
              label,
              note: data.badge?.note ?? null,
              afterHours: Boolean(data.badge?.afterHours),
              until: data.badge?.until,
            });
          } else {
            setBadge(null);
          }
          setStatus("ready");
          return;
        } catch {
          if (cancelled) return;
        }
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
      if (!cancelled) {
        setBadge(null);
        setStatus("ready");
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [slug]);

  if (!slug) return { status: "ready", badge: null };
  return { status, badge };
}

/**
 * Batch-load public available-today badges for listing cards.
 */
export function useCompanyAvailableTodayBadges(
  slugs: string[],
): Record<string, AvailableTodayBadgeView> {
  const key = useMemo(
    () =>
      [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].sort().join(","),
    [slugs],
  );
  const [badges, setBadges] = useState<
    Record<string, AvailableTodayBadgeView>
  >({});

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(
          `/api/companies/available-today/?slugs=${encodeURIComponent(key)}`,
          { signal: controller.signal },
        );
        const data = (await res.json().catch(() => ({}))) as {
          badges?: Record<
            string,
            {
              label?: string;
              note?: string | null;
              afterHours?: boolean;
              until?: string;
            } | null
          >;
        };
        if (cancelled || !res.ok) return;
        const next: Record<string, AvailableTodayBadgeView> = {};
        for (const [slug, badge] of Object.entries(data.badges ?? {})) {
          const label = badge?.label?.trim();
          if (!label) continue;
          next[slug] = {
            label,
            note: badge?.note ?? null,
            afterHours: Boolean(badge?.afterHours),
            until: badge?.until,
          };
        }
        setBadges(next);
      } catch {
        if (!cancelled) setBadges({});
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [key]);

  if (!key) return {};
  return badges;
}
