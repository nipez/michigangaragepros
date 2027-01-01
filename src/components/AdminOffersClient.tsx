"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { CompanyOffer } from "@/lib/company-offers";

type OfferRow = CompanyOffer & {
  companyName: string | null;
};

type FilterTab = "open" | "done" | "all";

const OPEN_STATUSES = new Set(["pending"]);
const DONE_STATUSES = new Set(["approved", "rejected", "ended"]);

export function AdminOffersClient({
  initiallyAuthed,
}: {
  initiallyAuthed: boolean;
}) {
  const [authed, setAuthed] = useState(initiallyAuthed);
  const [token, setToken] = useState("");
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(initiallyAuthed);
  const [loginBusy, setLoginBusy] = useState(false);
  const [filter, setFilter] = useState<FilterTab>("open");
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadOffers = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/offers");
      if (res.status === 401) {
        setAuthed(false);
        setOffers([]);
        return;
      }
      if (!res.ok) throw new Error("Unable to load offers");
      const data = (await res.json()) as { offers: OfferRow[] };
      setOffers(data.offers ?? []);
      setAuthed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load offers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initiallyAuthed) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/offers");
        if (cancelled) return;
        if (res.status === 401) {
          setAuthed(false);
          setOffers([]);
          return;
        }
        if (!res.ok) throw new Error("Unable to load offers");
        const data = (await res.json()) as { offers: OfferRow[] };
        if (cancelled) return;
        setOffers(data.offers ?? []);
        setAuthed(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load offers",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initiallyAuthed]);

  const login = async () => {
    setLoginBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) throw new Error("Invalid admin token");
      setAuthed(true);
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoginBusy(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/session", { method: "DELETE" });
    setAuthed(false);
    setOffers([]);
  };

  const setStatus = async (
    id: number,
    status: "pending" | "approved" | "rejected",
  ) => {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch("/api/admin/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to update offer");
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update offer");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    if (filter === "open") {
      return offers.filter((o) => OPEN_STATUSES.has(o.status));
    }
    if (filter === "done") {
      return offers.filter((o) => DONE_STATUSES.has(o.status));
    }
    return offers;
  }, [offers, filter]);

  const openCount = offers.filter((o) => OPEN_STATUSES.has(o.status)).length;
  const doneCount = offers.filter((o) => DONE_STATUSES.has(o.status)).length;

  if (!authed) {
    return (
      <div className="container-site max-w-md py-16">
        <h1 className="mb-2 text-2xl font-extrabold text-navy">Admin · Offers</h1>
        <p className="mb-5 text-sm text-muted">Enter the admin token to continue.</p>
        <input
          className="field-input mb-3"
          type="password"
          placeholder="Admin token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void login();
          }}
        />
        <button
          type="button"
          className="btn-primary w-full !py-3"
          disabled={!token.trim() || loginBusy}
          onClick={() => void login()}
        >
          {loginBusy ? "Signing in…" : "Sign in"}
        </button>
        {error ? (
          <p className="mt-3 text-sm font-semibold text-[#B42318]">{error}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="container-site py-10 pb-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
            Admin
          </div>
          <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            Specials &amp; offers
          </h1>
          <p className="mt-2 m-0 text-sm text-muted">
            Newest first · {filtered.length} shown
            {filter !== "all" ? ` (${offers.length} total)` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/metrics/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Metrics
          </Link>
          <Link
            href="/admin/projects/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Projects
          </Link>
          <Link
            href="/admin/listing-edits/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Listing edits
          </Link>
          <Link
            href="/admin/claims/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Claims
          </Link>
          <Link
            href="/admin/leads/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Quote leads
          </Link>
          <button
            type="button"
            className="btn-outline !py-2.5 !px-4"
            onClick={() => void loadOffers()}
          >
            Refresh
          </button>
          <button
            type="button"
            className="btn-outline !py-2.5 !px-4"
            onClick={() => void logout()}
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            { id: "open", label: `Open (${openCount})` },
            { id: "done", label: `Done (${doneCount})` },
            { id: "all", label: `All (${offers.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-[10px] border px-3 py-2 text-xs font-bold ${
              filter === tab.id
                ? "border-michigan-blue bg-[#EEF5FF] text-michigan-blue"
                : "border-border bg-bg text-navy"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="mb-4 text-sm font-semibold text-[#B42318]">{error}</p>
      ) : null}
      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted">No offers in this view.</p>
      ) : (
        <div className="grid gap-4">
          {filtered.map((offer) => (
            <div
              key={offer.id}
              className="rounded-[14px] border border-border bg-white p-5"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[12px] font-bold uppercase tracking-[0.5px] text-faint">
                    #{offer.id} · {offer.status}
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-navy">
                    {offer.companyName || offer.companySlug}
                  </div>
                  <div className="mt-0.5 text-[13px] text-muted">
                    <Link
                      href={`/companies/${offer.companySlug}/`}
                      className="font-semibold text-michigan-blue hover:underline"
                    >
                      /companies/{offer.companySlug}/
                    </Link>
                    {" · "}
                    submitted {offer.createdAt}
                    {offer.reviewedAt ? ` · reviewed ${offer.reviewedAt}` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {offer.status === "pending" ? (
                    <>
                      <button
                        type="button"
                        className="btn-primary !py-2 !px-3.5 !text-[13px]"
                        disabled={busyId === offer.id}
                        onClick={() => void setStatus(offer.id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn-outline !py-2 !px-3.5 !text-[13px]"
                        disabled={busyId === offer.id}
                        onClick={() => void setStatus(offer.id, "rejected")}
                      >
                        Reject
                      </button>
                    </>
                  ) : offer.status !== "ended" ? (
                    <button
                      type="button"
                      className="btn-outline !py-2 !px-3.5 !text-[13px]"
                      disabled={busyId === offer.id}
                      onClick={() => void setStatus(offer.id, "pending")}
                    >
                      Reopen
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="rounded-[10px] border border-border bg-bg px-3.5 py-3">
                <div className="text-[16px] font-extrabold text-navy">
                  {offer.title}
                </div>
                {offer.details ? (
                  <p className="mt-1.5 mb-0 text-[14px] leading-[1.5] text-body-secondary">
                    {offer.details}
                  </p>
                ) : null}
                {offer.finePrint ? (
                  <p className="mt-1.5 mb-0 text-[12.5px] text-muted">
                    {offer.finePrint}
                  </p>
                ) : null}
                <p className="mt-2 mb-0 text-[12.5px] font-semibold text-muted">
                  Ends {offer.endsOn}
                  {offer.endedAt ? ` · ended ${offer.endedAt}` : ""}
                </p>
                {offer.reviewNotes ? (
                  <p className="mt-2 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                    Notes: {offer.reviewNotes}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
