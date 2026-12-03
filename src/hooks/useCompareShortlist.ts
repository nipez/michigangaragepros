"use client";

import { useCallback, useEffect, useState } from "react";
import {
  COMPARE_CHANGE_EVENT,
  COMPARE_MAX,
  COMPARE_STORAGE_KEY,
  addCompareSlug,
  isInCompareShortlist,
  normalizeCompareSlug,
  normalizeCompareSlugs,
  removeCompareSlug,
  type CompareAddResult,
} from "@/lib/compare-shortlist";
import {
  readCompareShortlist,
  removeFromCompareShortlist,
  writeCompareShortlist,
} from "@/lib/compare-shortlist-client";
import { recordCompareFunnelEvent } from "@/lib/compare-funnel-client";

/**
 * React binder for the localStorage compare shortlist.
 * Syncs across components via a CustomEvent.
 */
export function useCompareShortlist() {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSlugs(readCompareShortlist());
    setReady(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key !== COMPARE_STORAGE_KEY) return;
      setSlugs(readCompareShortlist());
    };
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ slugs?: string[] }>).detail;
      if (detail?.slugs) {
        setSlugs(normalizeCompareSlugs(detail.slugs));
      } else {
        setSlugs(readCompareShortlist());
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(COMPARE_CHANGE_EVENT, onChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(COMPARE_CHANGE_EVENT, onChange);
    };
  }, []);

  const has = useCallback(
    (slug: string) => isInCompareShortlist(slugs, slug),
    [slugs],
  );

  const add = useCallback((slug: string): CompareAddResult => {
    const before = readCompareShortlist();
    const result = addCompareSlug(before, slug);
    if (!result.ok) return result;
    writeCompareShortlist(result.slugs);
    setSlugs(result.slugs);
    const normalized = normalizeCompareSlug(slug);
    if (normalized && !before.includes(normalized)) {
      recordCompareFunnelEvent("add");
    }
    return result;
  }, []);

  const remove = useCallback((slug: string) => {
    const next = removeFromCompareShortlist(slug);
    setSlugs(next);
    return next;
  }, []);

  const toggle = useCallback(
    (slug: string): CompareAddResult & { removed?: boolean } => {
      const before = readCompareShortlist();
      if (isInCompareShortlist(before, slug)) {
        const next = removeCompareSlug(before, slug);
        writeCompareShortlist(next);
        setSlugs(next);
        return { ok: true, slugs: next, removed: true };
      }
      const result = addCompareSlug(before, slug);
      if (!result.ok) return result;
      writeCompareShortlist(result.slugs);
      setSlugs(result.slugs);
      const normalized = normalizeCompareSlug(slug);
      if (normalized && !before.includes(normalized)) {
        recordCompareFunnelEvent("add");
      }
      return result;
    },
    [],
  );

  const replace = useCallback((next: readonly string[]) => {
    const normalized = writeCompareShortlist(next);
    setSlugs(normalized);
    return normalized;
  }, []);

  return {
    slugs,
    ready,
    count: slugs.length,
    max: COMPARE_MAX,
    full: slugs.length >= COMPARE_MAX,
    has,
    add,
    remove,
    toggle,
    replace,
  };
}
