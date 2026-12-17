import type { Company } from "@/data/companies";

export type CompanyOrderScores = {
  /** Higher is better (e.g. responsivenessTiebreakScore). */
  responsivenessBySlug?: Record<string, number>;
  /** 0–100 listing completeness. */
  completenessBySlug?: Record<string, number>;
};

/** Fisher–Yates shuffle in place. */
function shuffleInPlace<T>(items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}

/**
 * Directory / city ordering:
 * 1. Featured stay pinned first (relative Featured order preserved).
 * 2. Organic listings: shuffle for fairness, then stable-sort by
 *    responsiveness (desc), then completeness (desc) as soft tie-breakers.
 * Featured priority is never changed by scores.
 */
export function fairShuffleCompanies(
  companies: Company[],
  scores?: CompanyOrderScores,
): Company[] {
  const featured = companies.filter((c) => c.featured);
  const organic = companies.filter((c) => !c.featured);
  shuffleInPlace(organic);

  const resp = scores?.responsivenessBySlug;
  const complete = scores?.completenessBySlug;
  if (resp || complete) {
    organic.sort((a, b) => {
      const rDiff =
        (resp?.[b.slug] ?? 0) - (resp?.[a.slug] ?? 0);
      if (rDiff !== 0) return rDiff;
      return (complete?.[b.slug] ?? 0) - (complete?.[a.slug] ?? 0);
    });
  }

  return [...featured, ...organic];
}
