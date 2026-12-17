"use client";

import { useCallback, useEffect, useState } from "react";
import type { CompanyOffer } from "@/lib/company-offers";
import {
  MAX_ACTIVE_OFFERS,
  MAX_DETAILS_LEN,
  MAX_FINE_PRINT_LEN,
  MAX_OFFER_DAYS,
  MAX_TITLE_LEN,
  countsTowardActiveCap,
  isOfferPubliclyLive,
} from "@/lib/company-offers";
import type { OfferCompanyPerformance } from "@/lib/offer-stats";
import { percentChange } from "@/lib/listing-stats";

type FormState = {
  title: string;
  details: string;
  finePrint: string;
  endsOn: string;
};

const emptyForm = (maxEndsOn: string): FormState => ({
  title: "",
  details: "",
  finePrint: "",
  endsOn: maxEndsOn,
});

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Pending review";
    case "approved":
      return "Live";
    case "rejected":
      return "Rejected";
    case "ended":
      return "Ended";
    default:
      return status;
  }
}

export function ManageOffersPanel({
  token,
  onLiveOfferChange,
}: {
  token: string;
  /** Fires when approved live-offer presence changes (profile completeness). */
  onLiveOfferChange?: (hasLiveOffer: boolean) => void;
}) {
  const [offers, setOffers] = useState<CompanyOffer[]>([]);
  const [performance, setPerformance] = useState<OfferCompanyPerformance | null>(
    null,
  );
  const [today, setToday] = useState("");
  const [maxEndsOn, setMaxEndsOn] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(""));
  const [showForm, setShowForm] = useState(false);

  const applyLoaded = useCallback(
    (data: {
      offers?: CompanyOffer[];
      performance?: OfferCompanyPerformance | null;
      today?: string;
      maxEndsOn?: string;
    }) => {
      const nextOffers = data.offers ?? [];
      const day = data.today ?? "";
      setOffers(nextOffers);
      setPerformance(data.performance ?? null);
      setToday(day);
      setMaxEndsOn(data.maxEndsOn ?? "");
      if (!editingId) {
        setForm(emptyForm(data.maxEndsOn ?? ""));
      }
      onLiveOfferChange?.(
        nextOffers.some((o) => isOfferPubliclyLive(o, day || undefined)),
      );
    },
    [editingId, onLiveOfferChange],
  );

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    void (async () => {
      try {
        const res = await fetch(`/api/manage/${token}/offers/`, {
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          offers?: CompanyOffer[];
          performance?: OfferCompanyPerformance | null;
          today?: string;
          maxEndsOn?: string;
        };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Unable to load offers");
        applyLoaded(data);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(err instanceof Error ? err.message : "Unable to load offers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [token, applyLoaded]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/manage/${token}/offers/`);
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        offers?: CompanyOffer[];
        performance?: OfferCompanyPerformance | null;
        today?: string;
        maxEndsOn?: string;
      };
      if (!res.ok) throw new Error(data.error || "Unable to load offers");
      applyLoaded(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load offers");
    } finally {
      setLoading(false);
    }
  }, [token, applyLoaded]);

  const activeCount = offers.filter((o) =>
    countsTowardActiveCap(o, today || undefined),
  ).length;
  const canCreate = activeCount < MAX_ACTIVE_OFFERS;

  const submit = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const res = await fetch(`/api/manage/${token}/offers/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: editingId ? "update" : "create",
          id: editingId ?? undefined,
          title: form.title,
          details: form.details,
          finePrint: form.finePrint,
          endsOn: form.endsOn,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Unable to save offer");
      setNote(data.message || "Offer saved.");
      setEditingId(null);
      setShowForm(false);
      setForm(emptyForm(maxEndsOn));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save offer");
    } finally {
      setBusy(false);
    }
  };

  const endOffer = async (id: number) => {
    if (!window.confirm("End this offer now? It will leave your public page immediately.")) {
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      const res = await fetch(`/api/manage/${token}/offers/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end", id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Unable to end offer");
      setNote(data.message || "Offer ended.");
      if (editingId === id) {
        setEditingId(null);
        setShowForm(false);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to end offer");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (offer: CompanyOffer) => {
    setEditingId(offer.id);
    setShowForm(true);
    setForm({
      title: offer.title,
      details: offer.details,
      finePrint: offer.finePrint,
      endsOn: offer.endsOn,
    });
    setNote("");
    setError("");
  };

  const startCreate = () => {
    setEditingId(null);
    setShowForm(true);
    setForm(emptyForm(maxEndsOn));
    setNote("");
    setError("");
  };

  return (
    <div
      id="offers"
      className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
    >
      <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
        Specials &amp; offers
      </div>
      <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
        Post up to {MAX_ACTIVE_OFFERS} limited-time offers (max {MAX_OFFER_DAYS}{" "}
        days). New and edited offers are reviewed before they go live on your
        public page and listing cards.
      </p>

      {performance ? (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-2">
          <div className="rounded-[10px] border border-border bg-white px-3 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-faint">
              Offer views (30d)
            </div>
            <div className="mt-0.5 text-[20px] font-extrabold text-navy">
              {performance.current.offer_views}
            </div>
            <div className="text-[11.5px] text-muted">
              {(() => {
                const pct = percentChange(
                  performance.current.offer_views,
                  performance.previous.offer_views,
                );
                if (performance.previous.offer_views === 0) {
                  return performance.current.offer_views > 0
                    ? "vs prior 30d: new"
                    : "vs prior 30d: —";
                }
                return `vs prior 30d: ${pct != null && pct > 0 ? "+" : ""}${pct}%`;
              })()}
            </div>
          </div>
          <div className="rounded-[10px] border border-border bg-white px-3 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.5px] text-faint">
              Quote clicks (30d)
            </div>
            <div className="mt-0.5 text-[20px] font-extrabold text-navy">
              {performance.current.quote_clicks}
            </div>
            <div className="text-[11.5px] text-muted">
              {(() => {
                const pct = percentChange(
                  performance.current.quote_clicks,
                  performance.previous.quote_clicks,
                );
                if (performance.previous.quote_clicks === 0) {
                  return performance.current.quote_clicks > 0
                    ? "vs prior 30d: new"
                    : "vs prior 30d: —";
                }
                return `vs prior 30d: ${pct != null && pct > 0 ? "+" : ""}${pct}%`;
              })()}
            </div>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p className="m-0 text-[13.5px] text-muted">Loading offers…</p>
      ) : (
        <div className="grid gap-3">
          {offers.length === 0 ? (
            <p className="m-0 text-[13.5px] text-muted">
              No offers yet. Add a short, concrete special (for example “$50 off
              spring replacement”) when you want homeowners to act now.
            </p>
          ) : (
            offers.map((offer) => (
              <div
                key={offer.id}
                className="rounded-[10px] border border-border bg-white px-3.5 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[15px] font-extrabold text-navy">
                      {offer.title}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[12px] font-semibold text-muted">
                      <span>{statusLabel(offer.status)}</span>
                      <span>·</span>
                      <span>Ends {offer.endsOn}</span>
                    </div>
                    {offer.details ? (
                      <p className="mt-2 mb-0 text-[13px] leading-[1.45] text-body-secondary">
                        {offer.details}
                      </p>
                    ) : null}
                    {offer.finePrint ? (
                      <p className="mt-1 mb-0 text-[12px] text-muted">
                        {offer.finePrint}
                      </p>
                    ) : null}
                    {offer.reviewNotes && offer.status === "rejected" ? (
                      <p className="mt-2 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                        Review note: {offer.reviewNotes}
                      </p>
                    ) : null}
                  </div>
                  {offer.status !== "ended" ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-outline !py-1.5 !px-3 !text-[12.5px]"
                        disabled={busy}
                        onClick={() => startEdit(offer)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-outline !py-1.5 !px-3 !text-[12.5px]"
                        disabled={busy}
                        onClick={() => void endOffer(offer.id)}
                      >
                        End
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {!showForm ? (
        <button
          type="button"
          className="btn-primary mt-4 !py-2.5 !px-4 !text-[13.5px]"
          disabled={!canCreate || busy || loading}
          onClick={startCreate}
        >
          {canCreate
            ? "Create an offer"
            : `Limit reached (${MAX_ACTIVE_OFFERS} active)`}
        </button>
      ) : (
        <div className="mt-4 rounded-[10px] border border-border bg-white px-3.5 py-3.5">
          <div className="mb-3 text-[13px] font-extrabold text-navy">
            {editingId ? "Edit offer" : "New offer"}
          </div>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              Short title
            </span>
            <input
              className="field-input"
              value={form.title}
              maxLength={MAX_TITLE_LEN}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="$50 off spring replacement"
            />
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              Details (optional)
            </span>
            <textarea
              className="field-input min-h-[72px]"
              value={form.details}
              maxLength={MAX_DETAILS_LEN}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, details: e.target.value }))
              }
              placeholder="What’s included, who it’s for…"
            />
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              Fine print (optional)
            </span>
            <textarea
              className="field-input min-h-[56px]"
              value={form.finePrint}
              maxLength={MAX_FINE_PRINT_LEN}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, finePrint: e.target.value }))
              }
              placeholder="One per household. Cannot combine with other discounts."
            />
          </label>
          <label className="mb-4 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              End date
            </span>
            <input
              type="date"
              className="field-input"
              value={form.endsOn}
              min={today || undefined}
              max={maxEndsOn || undefined}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, endsOn: e.target.value }))
              }
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary !py-2.5 !px-4 !text-[13.5px]"
              disabled={busy || !form.title.trim() || !form.endsOn}
              onClick={() => void submit()}
            >
              {busy
                ? "Saving…"
                : editingId
                  ? "Submit update for review"
                  : "Submit for review"}
            </button>
            <button
              type="button"
              className="btn-outline !py-2.5 !px-4 !text-[13.5px]"
              disabled={busy}
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {note ? (
        <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
          {note}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
