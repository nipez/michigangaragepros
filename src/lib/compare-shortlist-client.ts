"use client";

import {
  COMPARE_CHANGE_EVENT,
  COMPARE_MAX,
  COMPARE_STORAGE_KEY,
  addCompareSlug,
  normalizeCompareSlugs,
  removeCompareSlug,
  type CompareAddResult,
} from "@/lib/compare-shortlist";

function readRaw(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return normalizeCompareSlugs(
      parsed.map((v) => (typeof v === "string" ? v : "")),
    );
  } catch {
    return [];
  }
}

function writeRaw(slugs: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      COMPARE_STORAGE_KEY,
      JSON.stringify(normalizeCompareSlugs(slugs)),
    );
  } catch {
    /* private mode / quota — fail open */
  }
  try {
    window.dispatchEvent(
      new CustomEvent(COMPARE_CHANGE_EVENT, {
        detail: { slugs: normalizeCompareSlugs(slugs) },
      }),
    );
  } catch {
    /* ignore */
  }
}

export function readCompareShortlist(): string[] {
  return readRaw();
}

export function writeCompareShortlist(slugs: readonly string[]): string[] {
  const next = normalizeCompareSlugs(slugs, COMPARE_MAX);
  writeRaw(next);
  return next;
}

export function clearCompareShortlist(): void {
  writeRaw([]);
}

export function toggleCompareSlug(slug: string): CompareAddResult & {
  removed?: boolean;
} {
  const current = readRaw();
  if (current.includes(slug.trim().toLowerCase()) || current.includes(slug)) {
    const next = removeCompareSlug(current, slug);
    writeRaw(next);
    return { ok: true, slugs: next, removed: true };
  }
  const result = addCompareSlug(current, slug);
  if (result.ok) writeRaw(result.slugs);
  return result;
}

export function addToCompareShortlist(slug: string): CompareAddResult {
  const result = addCompareSlug(readRaw(), slug);
  if (result.ok) writeRaw(result.slugs);
  return result;
}

export function removeFromCompareShortlist(slug: string): string[] {
  const next = removeCompareSlug(readRaw(), slug);
  writeRaw(next);
  return next;
}
