"use client";

import { useId, useRef, useState } from "react";
import {
  compressLeadPhotoFile,
  LEAD_PHOTO_ACCEPT,
  LEAD_PHOTO_MAX_COUNT,
  validateLeadPhotoFileClient,
  type LeadPhotoDraft,
} from "@/lib/lead-photo-client";

type Props = {
  /** Called whenever the set of successful upload tokens changes. */
  onTokensChange: (tokens: string[]) => void;
  disabled?: boolean;
  compact?: boolean;
};

function newLocalId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Optional "Add photos" control for quote forms.
 * Progressive enhancement: hidden impact when unused; form still submits
 * with zero photos. Uploads happen before lead submit via /api/leads/photos/.
 */
export function LeadPhotoAttach({
  onTokensChange,
  disabled = false,
  compact = false,
}: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<LeadPhotoDraft[]>([]);
  const [busy, setBusy] = useState(false);

  const emitTokens = (next: LeadPhotoDraft[]) => {
    onTokensChange(
      next
        .map((d) => d.uploadToken)
        .filter((t): t is string => Boolean(t)),
    );
  };

  const removeDraft = (localId: string) => {
    setDrafts((prev) => {
      const target = prev.find((d) => d.localId === localId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((d) => d.localId !== localId);
      emitTokens(next);
      return next;
    });
  };

  const uploadOne = async (file: File): Promise<LeadPhotoDraft> => {
    const localId = newLocalId();
    const previewUrl = URL.createObjectURL(file);
    const draft: LeadPhotoDraft = {
      localId,
      fileName: file.name,
      previewUrl,
      uploadToken: null,
      uploading: true,
      error: null,
    };

    const clientError = validateLeadPhotoFileClient(file);
    if (clientError) {
      return { ...draft, uploading: false, error: clientError };
    }

    try {
      const compressed = await compressLeadPhotoFile(file);
      const body = new FormData();
      body.set("file", compressed);
      const res = await fetch("/api/leads/photos/", {
        method: "POST",
        body,
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        uploadToken?: string;
      } | null;
      if (!res.ok || !data?.uploadToken) {
        return {
          ...draft,
          uploading: false,
          error: data?.error || "Unable to upload photo",
        };
      }
      return {
        ...draft,
        uploading: false,
        uploadToken: data.uploadToken,
        error: null,
      };
    } catch (err) {
      return {
        ...draft,
        uploading: false,
        error: err instanceof Error ? err.message : "Unable to upload photo",
      };
    }
  };

  const onPick = async (files: FileList | null) => {
    if (!files || files.length === 0 || disabled || busy) return;
    const remaining = LEAD_PHOTO_MAX_COUNT - drafts.length;
    if (remaining <= 0) return;

    const picked = Array.from(files).slice(0, remaining);
    setBusy(true);
    try {
      const uploaded = await Promise.all(picked.map((f) => uploadOne(f)));
      setDrafts((prev) => {
        const next = [...prev, ...uploaded].slice(0, LEAD_PHOTO_MAX_COUNT);
        emitTokens(next);
        return next;
      });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={compact ? "mt-4" : "mt-5"}>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-[13px] font-extrabold text-navy"
        >
          Add photos{" "}
          <span className="font-semibold text-muted">(optional)</span>
        </label>
        <span className="text-[12px] text-muted">
          Up to {LEAD_PHOTO_MAX_COUNT} · JPEG/PNG/WebP
        </span>
      </div>
      <p className="mb-2.5 text-[12.5px] leading-[1.45] text-muted">
        A clear shot of the door, opener, or damage helps pros quote faster and
        bring the right parts.
      </p>

      {drafts.length > 0 ? (
        <div className="mb-2.5 flex flex-wrap gap-2">
          {drafts.map((draft) => (
            <div
              key={draft.localId}
              className="relative overflow-hidden rounded-[8px] border border-border bg-bg"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
              <img
                src={draft.previewUrl}
                alt=""
                width={72}
                height={72}
                className="h-[72px] w-[72px] object-cover"
              />
              {draft.uploading ? (
                <div className="absolute inset-0 grid place-items-center bg-black/45 text-[11px] font-bold text-white">
                  …
                </div>
              ) : null}
              {draft.error ? (
                <div className="absolute inset-0 flex items-end bg-black/55 p-1">
                  <span className="text-[10px] font-semibold leading-tight text-white">
                    Failed
                  </span>
                </div>
              ) : null}
              <button
                type="button"
                className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] font-bold text-white"
                aria-label="Remove photo"
                onClick={() => removeDraft(draft.localId)}
                disabled={disabled}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {drafts.some((d) => d.error) ? (
        <p className="mb-2 text-[12.5px] font-semibold text-[#B42318]">
          {drafts.find((d) => d.error)?.error}
        </p>
      ) : null}

      {drafts.length < LEAD_PHOTO_MAX_COUNT ? (
        <div>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={LEAD_PHOTO_ACCEPT}
            multiple
            className="sr-only"
            disabled={disabled || busy}
            onChange={(e) => void onPick(e.target.files)}
          />
          <label
            htmlFor={inputId}
            className={`inline-flex cursor-pointer items-center rounded-[10px] border border-border bg-white px-3.5 py-2 text-[13px] font-bold text-navy ${
              disabled || busy ? "pointer-events-none opacity-50" : ""
            }`}
          >
            {busy ? "Uploading…" : "Choose photos"}
          </label>
        </div>
      ) : null}
    </div>
  );
}
