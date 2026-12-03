/**
 * Pure helpers for the homeowner "Compare pros" shortlist.
 * Max 3 company slugs; shareable via ?c=slug1,slug2,slug3.
 */

export const COMPARE_MAX = 3;
export const COMPARE_PATH = "/compare/";
export const COMPARE_STORAGE_KEY = "mgp_compare_slugs_v1";
export const COMPARE_QUERY_PARAM = "c";
/** CustomEvent name for cross-component shortlist sync. */
export const COMPARE_CHANGE_EVENT = "mgp:compare-change";

export type CompareAddResult =
  | { ok: true; slugs: string[] }
  | { ok: false; reason: "full" | "invalid"; slugs: string[] };

/** Normalize a single company slug for storage / URLs. */
export function normalizeCompareSlug(
  value: string | null | undefined,
): string | null {
  const slug = (value ?? "").trim().toLowerCase();
  if (!slug) return null;
  // Directory slugs are kebab-case; reject junk / path injection.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  if (slug.length > 80) return null;
  return slug;
}

/**
 * Dedupe + cap a list of slugs (preserves first-seen order).
 * Invalid entries are dropped.
 */
export function normalizeCompareSlugs(
  values: readonly (string | null | undefined)[] | null | undefined,
  max = COMPARE_MAX,
): string[] {
  if (!values || values.length === 0) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const slug = normalizeCompareSlug(raw);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
    if (out.length >= max) break;
  }
  return out;
}

/** Parse ?c=slug1,slug2,slug3 (also tolerates repeated params / whitespace). */
export function parseCompareQueryParam(
  value: string | string[] | null | undefined,
): string[] {
  if (value == null) return [];
  const parts = Array.isArray(value)
    ? value.flatMap((v) => v.split(/[,+|]/))
    : value.split(/[,+|]/);
  return normalizeCompareSlugs(parts);
}

export function buildCompareHref(slugs: readonly string[]): string {
  const list = normalizeCompareSlugs(slugs);
  if (list.length === 0) return COMPARE_PATH;
  const qs = new URLSearchParams();
  qs.set(COMPARE_QUERY_PARAM, list.join(","));
  return `${COMPARE_PATH}?${qs.toString()}`;
}

/**
 * Add a slug to a shortlist. Returns the next list, or { ok:false, reason:"full" }
 * when already at max and the slug is new.
 */
export function addCompareSlug(
  current: readonly string[],
  slug: string,
  max = COMPARE_MAX,
): CompareAddResult {
  const nextSlug = normalizeCompareSlug(slug);
  if (!nextSlug) {
    return { ok: false, reason: "invalid", slugs: normalizeCompareSlugs(current, max) };
  }
  const list = normalizeCompareSlugs(current, max);
  if (list.includes(nextSlug)) {
    return { ok: true, slugs: list };
  }
  if (list.length >= max) {
    return { ok: false, reason: "full", slugs: list };
  }
  return { ok: true, slugs: [...list, nextSlug] };
}

export function removeCompareSlug(
  current: readonly string[],
  slug: string,
  max = COMPARE_MAX,
): string[] {
  const target = normalizeCompareSlug(slug);
  if (!target) return normalizeCompareSlugs(current, max);
  return normalizeCompareSlugs(
    current.filter((s) => s !== target),
    max,
  );
}

export function isInCompareShortlist(
  current: readonly string[],
  slug: string,
): boolean {
  const target = normalizeCompareSlug(slug);
  if (!target) return false;
  return normalizeCompareSlugs(current).includes(target);
}

/** Serialize for leads.compare_slugs (JSON array text). */
export function serializeCompareSlugs(slugs: readonly string[]): string | null {
  const list = normalizeCompareSlugs(slugs);
  if (list.length === 0) return null;
  return JSON.stringify(list);
}

/** Parse leads.compare_slugs from DB (JSON array or comma-separated fallback). */
export function deserializeCompareSlugs(
  value: string | null | undefined,
): string[] {
  const raw = (value ?? "").trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return normalizeCompareSlugs(
          parsed.map((v) => (typeof v === "string" ? v : "")),
        );
      }
    } catch {
      /* fall through */
    }
  }
  return parseCompareQueryParam(raw);
}
