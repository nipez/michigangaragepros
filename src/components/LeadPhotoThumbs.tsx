"use client";

import { useState } from "react";

export type LeadPhotoThumb = {
  id: number;
  /** Fully authorized URL (includes ?t= / ?manage= / ?tracker= / ?admin=). */
  src: string;
  alt?: string;
};

type Props = {
  photos: LeadPhotoThumb[];
  label?: string;
  className?: string;
};

/**
 * Thumbnail strip that opens the full image in a lightweight lightbox.
 * Used on manage inbox, admin leads, and homeowner request tracker.
 */
export function LeadPhotoThumbs({
  photos,
  label = "Photos",
  className = "",
}: Props) {
  const [openId, setOpenId] = useState<number | null>(null);
  if (!photos.length) return null;

  const open = photos.find((p) => p.id === openId) ?? null;

  return (
    <div className={className}>
      <div className="mb-1.5 text-[12px] font-bold uppercase tracking-[0.4px] text-faint">
        {label} ({photos.length})
      </div>
      <div className="flex flex-wrap gap-2">
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setOpenId(photo.id)}
            className="overflow-hidden rounded-[8px] border border-border bg-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-michigan-blue"
            aria-label={`Open photo ${index + 1}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- private token-gated R2 proxy */}
            <img
              src={photo.src}
              alt={photo.alt || `Lead photo ${index + 1}`}
              width={72}
              height={72}
              className="h-[72px] w-[72px] object-cover"
              loading="lazy"
            />
          </button>
        ))}
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Full-size lead photo"
          onClick={() => setOpenId(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpenId(null);
          }}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-[8px] border border-white/40 bg-black/40 px-3 py-1.5 text-[13px] font-bold text-white"
            onClick={() => setOpenId(null)}
          >
            Close
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- private token-gated R2 proxy */}
          <img
            src={open.src}
            alt={open.alt || "Lead photo"}
            className="max-h-[90vh] max-w-[min(960px,100%)] rounded-[10px] object-contain shadow-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </div>
  );
}
