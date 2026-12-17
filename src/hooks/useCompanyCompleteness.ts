"use client";

import { useEffect, useMemo, useState } from "react";

export type CompletenessBadgeView = {
  score: number;
  label: string;
} | null;

type State = "loading" | "ready";

/**
 * Load public completeness trust label for a single company profile.
 */
export function useCompanyCompleteness(companySlug: string): {
  status: State;
  badge: CompletenessBadgeView;
} {
  const slug = companySlug.trim();
  const [status, setStatus] = useState<State>(slug ? "loading" : "ready");
  const [badge, setBadge] = useState<CompletenessBadgeView>(null);

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(
            `/api/companies/completeness/?slug=${encodeURIComponent(slug)}`,
            { signal: controller.signal },
          );
          const data = (await res.json().catch(() => ({}))) as {
            badge?: { score?: number; label?: string | null } | null;
          };
          if (cancelled) return;
          const label = data.badge?.label?.trim();
          const score = Number(data.badge?.score);
          if (label && Number.isFinite(score)) {
            setBadge({ score, label });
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
 * Batch-load completeness scores / public labels for listing cards + ordering.
 * Returns a map for every slug that has a score (claimed); `label` may be null
 * when below the public trust threshold.
 */
export function useCompanyCompletenessBadges(slugs: string[]): Record<
  string,
  { score: number; label: string | null }
> {
  const key = useMemo(
    () =>
      [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].sort().join(","),
    [slugs],
  );
  const [badges, setBadges] = useState<
    Record<string, { score: number; label: string | null }>
  >({});

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(
          `/api/companies/completeness/?slugs=${encodeURIComponent(key)}`,
          { signal: controller.signal },
        );
        const data = (await res.json().catch(() => ({}))) as {
          badges?: Record<
            string,
            { score?: number; label?: string | null } | null
          >;
        };
        if (cancelled || !res.ok) return;
        const next: Record<string, { score: number; label: string | null }> =
          {};
        for (const [slug, badge] of Object.entries(data.badges ?? {})) {
          const score = Number(badge?.score);
          if (!Number.isFinite(score)) continue;
          next[slug] = {
            score,
            label: badge?.label?.trim() || null,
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
