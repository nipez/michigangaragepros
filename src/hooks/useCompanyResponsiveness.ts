"use client";

import { useEffect, useMemo, useState } from "react";

export type ResponsivenessBadgeView = {
  label: string;
  withinHours: number;
  rateLabel?: string | null;
  /** 0–1 response rate when available (used for soft directory ordering). */
  responseRate?: number;
} | null;

type State = "loading" | "ready";

/**
 * Load public responsiveness badge from the cached D1-backed API so
 * company HTML can stay statically generated / cache-friendly.
 */
export function useCompanyResponsiveness(companySlug: string): {
  status: State;
  badge: ResponsivenessBadgeView;
} {
  const slug = companySlug.trim();
  const [status, setStatus] = useState<State>(slug ? "loading" : "ready");
  const [badge, setBadge] = useState<ResponsivenessBadgeView>(null);

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(
            `/api/companies/responsiveness/?slug=${encodeURIComponent(slug)}`,
            { signal: controller.signal },
          );
          const data = (await res.json().catch(() => ({}))) as {
            badge?: {
              label?: string;
              withinHours?: number;
              rateLabel?: string | null;
              responseRate?: number;
            } | null;
          };
          if (cancelled) return;
          const label = data.badge?.label?.trim();
          const withinHours = Number(data.badge?.withinHours);
          const responseRate = Number(data.badge?.responseRate);
          if (label) {
            setBadge({
              label,
              withinHours:
                Number.isFinite(withinHours) && withinHours > 0
                  ? withinHours
                  : 0,
              rateLabel: data.badge?.rateLabel ?? null,
              responseRate:
                Number.isFinite(responseRate) && responseRate >= 0
                  ? responseRate
                  : undefined,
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
 * Batch-load public responsiveness badges for listing cards.
 * Returns only companies that currently qualify for a public signal.
 */
export function useCompanyResponsivenessBadges(
  slugs: string[],
): Record<string, ResponsivenessBadgeView> {
  const key = useMemo(
    () =>
      [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].sort().join(","),
    [slugs],
  );
  const [badges, setBadges] = useState<
    Record<string, ResponsivenessBadgeView>
  >({});

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(
          `/api/companies/responsiveness/?slugs=${encodeURIComponent(key)}`,
          { signal: controller.signal },
        );
        const data = (await res.json().catch(() => ({}))) as {
          badges?: Record<
            string,
            {
              label?: string;
              withinHours?: number;
              rateLabel?: string | null;
              responseRate?: number;
            } | null
          >;
        };
        if (cancelled || !res.ok) return;
        const next: Record<string, ResponsivenessBadgeView> = {};
        for (const [slug, badge] of Object.entries(data.badges ?? {})) {
          const label = badge?.label?.trim();
          if (!label) continue;
          const withinHours = Number(badge?.withinHours);
          const responseRate = Number(badge?.responseRate);
          next[slug] = {
            label,
            withinHours:
              Number.isFinite(withinHours) && withinHours > 0
                ? withinHours
                : 0,
            rateLabel: badge?.rateLabel ?? null,
            responseRate:
              Number.isFinite(responseRate) && responseRate >= 0
                ? responseRate
                : undefined,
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
