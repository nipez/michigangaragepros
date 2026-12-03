"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buildCompareHref } from "@/lib/compare-shortlist";
import { useCompareShortlist } from "@/hooks/useCompareShortlist";

/**
 * Sticky tray showing the homeowner compare shortlist count + link.
 * Hidden on /compare/ itself and when the shortlist is empty.
 * Sits above the mobile quote CTA when both are visible.
 */
export function CompareTray() {
  const { slugs, count, max, ready, remove } = useCompareShortlist();
  const pathname = usePathname() || "";

  if (!ready || count === 0) return null;
  if (pathname === "/compare" || pathname.startsWith("/compare/")) return null;
  // Skip private surfaces where a homeowner tray is noise.
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/manage") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/badge") ||
    pathname.startsWith("/review") ||
    pathname.startsWith("/check-in")
  ) {
    return null;
  }

  const href = buildCompareHref(slugs);

  return (
    <div
      data-compare-tray="1"
      className="fixed bottom-0 left-0 right-0 z-[70] border-t border-border bg-[rgba(255,255,255,0.98)] px-4 py-3 shadow-[0_-10px_28px_rgba(16,42,67,0.10)]"
      style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-michigan-blue">
            Compare pros · {count}/{max}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {slugs.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => remove(slug)}
                className="rounded-md border border-border bg-bg px-2 py-1 text-[12px] font-semibold text-navy hover:border-[#B42318] hover:text-[#B42318]"
                title="Remove from compare"
              >
                {slug.replace(/-/g, " ")} ×
              </button>
            ))}
          </div>
        </div>
        <Link
          href={href}
          className="btn-primary shrink-0 !rounded-[11px] !px-5 !py-3 !text-[14px] !font-extrabold"
        >
          Compare side by side →
        </Link>
      </div>
    </div>
  );
}
