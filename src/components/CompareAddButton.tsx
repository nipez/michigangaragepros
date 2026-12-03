"use client";

import { useState } from "react";
import { useCompareShortlist } from "@/hooks/useCompareShortlist";

type Props = {
  companySlug: string;
  companyName?: string;
  /** Compact styling for cards; profile uses the larger outline button. */
  variant?: "card" | "profile";
  className?: string;
};

/**
 * Toggle a company onto the homeowner compare shortlist (max 3).
 * Shows a brief tip when the tray is full.
 */
export function CompareAddButton({
  companySlug,
  companyName,
  variant = "card",
  className = "",
}: Props) {
  const { has, toggle, full, max, ready } = useCompareShortlist();
  const [tip, setTip] = useState("");
  const selected = ready && has(companySlug);

  const onClick = () => {
    setTip("");
    const result = toggle(companySlug);
    if (!result.ok && result.reason === "full") {
      setTip(
        `Compare up to ${max} pros. Remove one from the tray, then add ${
          companyName?.trim() || "this company"
        }.`,
      );
      window.setTimeout(() => setTip(""), 4200);
    }
  };

  if (variant === "profile") {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          className={
            selected
              ? "btn-outline !rounded-[11px] !px-[22px] !py-[13px] !text-[15px] !border-michigan-blue !text-michigan-blue"
              : "btn-outline !rounded-[11px] !px-[22px] !py-[13px] !text-[15px]"
          }
        >
          {selected ? "In compare ✓" : "Add to compare"}
        </button>
        {tip ? (
          <p className="mt-2 mb-0 max-w-[28ch] text-[12.5px] font-semibold text-[#B42318]">
            {tip}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`mt-2 ${className}`}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        disabled={!ready}
        className={
          selected
            ? "w-full rounded-[10px] border-[1.5px] border-michigan-blue bg-[#EEF5FF] py-2 text-[13px] font-bold text-michigan-blue transition-colors"
            : full
              ? "w-full rounded-[10px] border border-border bg-bg py-2 text-[13px] font-bold text-faint transition-colors hover:bg-icon-tile hover:text-navy"
              : "w-full rounded-[10px] border border-dashed border-border bg-white py-2 text-[13px] font-bold text-navy transition-colors hover:border-michigan-blue hover:text-michigan-blue"
        }
      >
        {selected ? "In compare ✓" : "Add to compare"}
      </button>
      {tip ? (
        <p className="mt-1.5 mb-0 text-[11.5px] font-semibold leading-snug text-[#B42318]">
          {tip}
        </p>
      ) : null}
    </div>
  );
}
