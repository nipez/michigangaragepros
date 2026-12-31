"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LeadPhotoThumbs } from "@/components/LeadPhotoThumbs";
import {
  COMPANY_LEAD_STATUSES,
  COMPANY_LEAD_STATUS_LABELS,
  summarizeCompanyLeads,
  type CompanyLead,
  type CompanyLeadStatus,
  type CompanyLeadTotals,
} from "@/lib/company-leads";
import {
  MAX_MESSAGE_BODY_LEN,
  type LeadMessageThread,
} from "@/lib/lead-messages";
import {
  formatAvailabilityLabel,
  formatEstimateLabel,
  MAX_RESPONSE_MESSAGE_LEN,
  type AvailabilityKind,
  type EstimateKind,
  type LeadQuoteResponse,
} from "@/lib/lead-quote-responses";
import { formatAutoReviewStatusLabel } from "@/lib/auto-review-request";
import { formatReviewRequestedLabel } from "@/lib/lead-review-request";

type Props = {
  token: string;
  companyName: string;
  companySlug: string;
  companyCity: string;
  featured: boolean;
  reviewUrl: string | null;
  initialLeads: CompanyLead[];
  initialTotals: CompanyLeadTotals;
};

function statusPillClass(status: CompanyLeadStatus): string {
  switch (status) {
    case "new":
      return "bg-[#EEF5FF] text-michigan-blue";
    case "contacted":
      return "bg-[#EEF8F1] text-success";
    case "quoted":
      return "bg-[#FFF6E8] text-[#9A6700]";
    case "won":
      return "bg-success-bg text-success";
    case "lost":
      return "bg-tag-bg text-muted";
    default:
      return "bg-tag-bg text-muted";
  }
}

export function CompanyLeadInbox({
  token,
  companyName,
  companySlug,
  companyCity,
  featured,
  reviewUrl,
  initialLeads,
  initialTotals,
}: Props) {
  const [leads, setLeads] = useState(initialLeads);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [reviewBusyId, setReviewBusyId] = useState<number | null>(null);
  const [responseBusyId, setResponseBusyId] = useState<number | null>(null);
  const [messageBusyId, setMessageBusyId] = useState<number | null>(null);
  const [messageDrafts, setMessageDrafts] = useState<Record<number, string>>(
    {},
  );
  const [editingRoutingId, setEditingRoutingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<CompanyLeadStatus | "all">("all");

  const totals = useMemo(
    () => (leads === initialLeads ? initialTotals : summarizeCompanyLeads(leads)),
    [leads, initialLeads, initialTotals],
  );

  const visible = useMemo(() => {
    if (filter === "all") return leads;
    return leads.filter((l) => l.companyStatus === filter);
  }, [leads, filter]);

  const featuredHref = `/for-companies/?company=${encodeURIComponent(companyName)}&city=${encodeURIComponent(companyCity)}&slug=${encodeURIComponent(companySlug)}#featured`;

  const setStatus = async (routingId: number, status: CompanyLeadStatus) => {
    setError("");
    setBusyId(routingId);
    try {
      const res = await fetch(`/api/manage/${token}/leads/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routingId, status }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        lead?: CompanyLead;
      } | null;
      if (!res.ok || !data?.lead) {
        setError(data?.error || "Unable to update lead status");
        return;
      }
      setLeads((prev) =>
        prev.map((lead) =>
          lead.routingId === routingId ? data.lead! : lead,
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const copyReviewLink = async () => {
    if (!reviewUrl) return;
    try {
      await navigator.clipboard.writeText(reviewUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Unable to copy review link — copy it from the section below.");
    }
  };

  const saveQuoteResponse = async (
    routingId: number,
    payload: Record<string, unknown>,
  ) => {
    setError("");
    setInfo("");
    setResponseBusyId(routingId);
    try {
      const res = await fetch(`/api/manage/${token}/leads/response/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routingId, ...payload }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        response?: LeadQuoteResponse;
        created?: boolean;
        reroutedSlug?: string | null;
      } | null;
      if (!res.ok || !data?.response) {
        setError(data?.error || "Unable to save response");
        return;
      }
      setLeads((prev) =>
        prev.map((lead) =>
          lead.routingId === routingId
            ? {
                ...lead,
                quoteResponse: data.response!,
                companyStatus:
                  data.response!.kind === "decline"
                    ? "lost"
                    : lead.companyStatus === "new" ||
                        lead.companyStatus === "contacted"
                      ? "quoted"
                      : lead.companyStatus,
                firstActedAt: lead.firstActedAt || data.response!.createdAt,
              }
            : lead,
        ),
      );
      setEditingRoutingId(null);
      setInfo(
        data.response.kind === "decline"
          ? data.reroutedSlug
            ? "Marked as not a fit — we notified another local pro."
            : "Marked as not a fit."
          : data.created
            ? "Response sent to the homeowner."
            : "Response updated.",
      );
    } finally {
      setResponseBusyId(null);
    }
  };

  const sendLeadMessage = async (routingId: number) => {
    const body = (messageDrafts[routingId] ?? "").trim();
    if (!body) return;
    setError("");
    setInfo("");
    setMessageBusyId(routingId);
    try {
      const res = await fetch(`/api/manage/${token}/leads/messages/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routingId, body }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        thread?: LeadMessageThread;
      } | null;
      if (!res.ok || !data?.thread) {
        setError(data?.error || "Unable to send message");
        return;
      }
      setMessageDrafts((prev) => ({ ...prev, [routingId]: "" }));
      setLeads((prev) =>
        prev.map((lead) =>
          lead.routingId === routingId
            ? {
                ...lead,
                messageThread: data.thread!,
                canMessage: data.thread!.canWrite,
              }
            : lead,
        ),
      );
      setInfo("Message sent to the homeowner.");
    } finally {
      setMessageBusyId(null);
    }
  };

  const askForReview = async (routingId: number) => {
    setError("");
    setInfo("");
    setReviewBusyId(routingId);
    try {
      const res = await fetch(
        `/api/manage/${token}/leads/review-request/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ routingId }),
        },
      );
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        lead?: CompanyLead;
        alreadySent?: boolean;
      } | null;
      if (!res.ok || !data?.lead) {
        setError(data?.error || "Unable to send review request");
        return;
      }
      setLeads((prev) =>
        prev.map((lead) =>
          lead.routingId === routingId ? data.lead! : lead,
        ),
      );
      setInfo(
        data.message ||
          (data.alreadySent
            ? "Review request already sent for this lead."
            : "Review request email sent."),
      );
    } finally {
      setReviewBusyId(null);
    }
  };

  return (
    <div className="rounded-[12px] border border-border bg-bg px-4 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
          Lead inbox
        </div>
        <div className="text-[12px] text-muted">
          {totals.total} routed
          {totals.byStatus.new ? ` · ${totals.byStatus.new} new` : ""}
        </div>
      </div>
      <p className="mt-1.5 mb-3 text-[13px] leading-[1.5] text-muted">
        Homeowner requests routed to {companyName}. Only leads matched to your
        listing appear here — contact info is shared under the quote form
        consent.
      </p>

      {totals.total > 0 ? (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(
            [
              ["all", totals.total],
              ...COMPANY_LEAD_STATUSES.map(
                (s) => [s, totals.byStatus[s]] as const,
              ),
            ] as const
          ).map(([key, count]) => {
            const active = filter === key;
            const label =
              key === "all"
                ? "All"
                : COMPANY_LEAD_STATUS_LABELS[key as CompanyLeadStatus];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-[8px] border px-2.5 py-1 text-[12px] font-bold ${
                  active
                    ? "border-michigan-blue bg-[#EEF5FF] text-michigan-blue"
                    : "border-border bg-white text-navy"
                }`}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <p className="mb-3 text-[13px] font-semibold text-[#B42318]">{error}</p>
      ) : null}
      {info ? (
        <p className="mb-3 text-[13px] font-semibold text-success">{info}</p>
      ) : null}

      {visible.length === 0 ? (
        <div className="rounded-[10px] border border-border bg-white px-3.5 py-4 text-[13.5px] text-muted">
          {leads.length === 0
            ? "No leads routed yet. When a homeowner request matches your listing, it will show up here."
            : "No leads in this status."}
        </div>
      ) : (
        <div className="grid gap-2.5">
          {visible.map((lead) => (
            <article
              key={lead.routingId}
              className="rounded-[10px] border border-border bg-white px-3.5 py-3"
            >
              <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[15px] font-extrabold text-navy">
                    {lead.name}
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-muted">
                    {lead.createdAt}
                    {lead.city ? ` · ${lead.city}` : ""}
                    {lead.zip ? ` · ZIP ${lead.zip}` : ""}
                    {lead.timing ? ` · Urgency: ${lead.timing}` : ""}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.4px] ${statusPillClass(lead.companyStatus)}`}
                >
                  {COMPANY_LEAD_STATUS_LABELS[lead.companyStatus]}
                </span>
              </div>

              <div className="mb-2.5 grid gap-1 text-[13px] text-body-secondary">
                <div>
                  <span className="text-faint">Service:</span> {lead.service}
                </div>
                {lead.timing ? (
                  <div>
                    <span className="text-faint">Urgency:</span> {lead.timing}
                  </div>
                ) : null}
                {lead.issue ? (
                  <div>
                    <span className="text-faint">Message:</span> {lead.issue}
                  </div>
                ) : null}
                <div>
                  <span className="text-faint">Phone:</span>{" "}
                  {lead.phone ? (
                    <a
                      className="font-semibold text-michigan-blue"
                      href={`tel:${lead.phone}`}
                    >
                      {lead.phone}
                    </a>
                  ) : (
                    "—"
                  )}
                </div>
                <div>
                  <span className="text-faint">Email:</span>{" "}
                  {lead.email ? (
                    <a
                      className="font-semibold text-michigan-blue"
                      href={`mailto:${lead.email}`}
                    >
                      {lead.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </div>
              </div>

              {lead.photos && lead.photos.length > 0 ? (
                <LeadPhotoThumbs
                  className="mb-2.5"
                  photos={lead.photos.map((p) => ({
                    id: p.id,
                    src: `${p.path}?manage=${encodeURIComponent(token)}`,
                    alt: `Photo from ${lead.name}`,
                  }))}
                />
              ) : null}

              <div className="flex flex-wrap gap-1.5">
                {COMPANY_LEAD_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={
                      busyId === lead.routingId ||
                      lead.companyStatus === status
                    }
                    onClick={() => void setStatus(lead.routingId, status)}
                    className="rounded-[8px] border border-border bg-bg px-2.5 py-1.5 text-[11.5px] font-bold capitalize text-navy disabled:opacity-40"
                  >
                    {COMPANY_LEAD_STATUS_LABELS[status]}
                  </button>
                ))}
              </div>

              <LeadResponsePanel
                lead={lead}
                editing={editingRoutingId === lead.routingId}
                busy={responseBusyId === lead.routingId}
                onEdit={() => setEditingRoutingId(lead.routingId)}
                onCancel={() => setEditingRoutingId(null)}
                onSave={(payload) =>
                  void saveQuoteResponse(lead.routingId, payload)
                }
              />

              <LeadMessagePanel
                lead={lead}
                draft={messageDrafts[lead.routingId] ?? ""}
                busy={messageBusyId === lead.routingId}
                onDraftChange={(value) =>
                  setMessageDrafts((prev) => ({
                    ...prev,
                    [lead.routingId]: value,
                  }))
                }
                onSend={() => void sendLeadMessage(lead.routingId)}
              />

              {lead.companyStatus === "won" ? (
                <div className="mt-3 rounded-[10px] border border-[#B6D4FE] bg-[#EEF5FF] px-3 py-2.5">
                  <div className="text-[13px] font-extrabold text-navy">
                    Ask for a review
                  </div>
                  {lead.reviewRequestedAt ? (
                    <p className="mt-1 mb-2 text-[12.5px] leading-[1.5] text-muted">
                      {formatReviewRequestedLabel(lead.reviewRequestedAt)}
                      {lead.email
                        ? ` · emailed to ${lead.email}`
                        : ""}
                      . You can still copy the link below if you want to
                      follow up.
                    </p>
                  ) : lead.autoReviewRequest?.status === "scheduled" ? (
                    <p className="mt-1 mb-2 text-[12.5px] leading-[1.5] text-muted">
                      {formatAutoReviewStatusLabel(lead.autoReviewRequest)}.
                      We&apos;ll email the homeowner automatically, or you can
                      ask now.
                    </p>
                  ) : lead.autoReviewRequest?.status === "sent" ? (
                    <p className="mt-1 mb-2 text-[12.5px] leading-[1.5] text-muted">
                      {formatAutoReviewStatusLabel(lead.autoReviewRequest)}
                      {lead.email ? ` · emailed to ${lead.email}` : ""}.
                    </p>
                  ) : (
                    <p className="mt-1 mb-2 text-[12.5px] leading-[1.5] text-muted">
                      Nice win — email this homeowner a one-click review
                      request, or copy the link to send yourself.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {!lead.reviewRequestedAt ? (
                      <button
                        type="button"
                        className="btn-primary !px-3 !py-1.5 !text-[12.5px]"
                        disabled={
                          reviewBusyId === lead.routingId ||
                          busyId === lead.routingId ||
                          !lead.email
                        }
                        onClick={() => void askForReview(lead.routingId)}
                      >
                        {reviewBusyId === lead.routingId
                          ? "Sending…"
                          : "Ask for a review"}
                      </button>
                    ) : null}
                    {reviewUrl ? (
                      <>
                        <button
                          type="button"
                          className="btn-outline !px-3 !py-1.5 !text-[12.5px]"
                          onClick={() => void copyReviewLink()}
                        >
                          {copied ? "Copied" : "Copy review link"}
                        </button>
                        <a
                          href={reviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-outline !px-3 !py-1.5 !text-[12.5px] inline-flex items-center"
                        >
                          Open link
                        </a>
                      </>
                    ) : (
                      <p className="m-0 text-[12.5px] text-muted">
                        Issue a review link in the section below, then share
                        it.
                      </p>
                    )}
                  </div>
                  {!lead.email && !lead.reviewRequestedAt ? (
                    <p className="mt-2 mb-0 text-[12px] text-muted">
                      This lead has no email on file — copy the link instead.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      {!featured && totals.total > 0 ? (
        <div className="mt-4 rounded-[12px] border border-[#B6D4FE] bg-[#EEF5FF] px-3.5 py-3.5">
          <div className="text-[14px] font-extrabold text-navy">
            Turn these visits into more jobs
          </div>
          <p className="mt-1 mb-0 text-[13px] leading-[1.5] text-muted">
            Featured Pros sit at the top of city results with a Sponsored badge
            — checkout uses the same Stripe plans as{" "}
            <Link
              href={featuredHref}
              className="font-semibold text-michigan-blue hover:underline"
            >
              For companies
            </Link>
            .
          </p>
        </div>
      ) : null}
    </div>
  );
}

function LeadResponsePanel({
  lead,
  editing,
  busy,
  onEdit,
  onCancel,
  onSave,
}: {
  lead: CompanyLead;
  editing: boolean;
  busy: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const existing = lead.quoteResponse;

  if (lead.responseLocked && !existing) {
    return (
      <p className="mt-3 mb-0 text-[12.5px] text-muted">
        Homeowner already acted — responses are locked for this request.
      </p>
    );
  }

  if (!editing && existing) {
    const estimate = formatEstimateLabel(existing);
    const availability = formatAvailabilityLabel(existing);
    return (
      <div className="mt-3 rounded-[10px] border border-[#B6D4FE] bg-[#F7FAFF] px-3 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[13px] font-extrabold text-navy">
            {existing.kind === "decline" ? "Declined" : "Your response"}
          </div>
          {!lead.responseLocked ? (
            <button
              type="button"
              className="text-[12px] font-bold text-michigan-blue hover:underline"
              onClick={onEdit}
            >
              Edit
            </button>
          ) : (
            <span className="text-[11px] font-bold uppercase tracking-[0.4px] text-muted">
              Locked
            </span>
          )}
        </div>
        {existing.message ? (
          <p className="mt-1 mb-0 text-[13px] leading-[1.5] text-body-secondary">
            {existing.message}
          </p>
        ) : null}
        {existing.kind === "quote" ? (
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
            {estimate ? <span>Estimate: {estimate}</span> : null}
            {availability ? <span>Available: {availability}</span> : null}
          </div>
        ) : null}
      </div>
    );
  }

  if (!editing) {
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary !px-3 !py-1.5 !text-[12.5px]"
          disabled={lead.responseLocked}
          onClick={onEdit}
        >
          Respond to homeowner
        </button>
      </div>
    );
  }

  return (
    <LeadResponseForm
      key={`${lead.routingId}-${existing?.id ?? "new"}-${editing}`}
      existing={existing}
      busy={busy}
      onCancel={onCancel}
      onSave={onSave}
    />
  );
}

function LeadResponseForm({
  existing,
  busy,
  onCancel,
  onSave,
}: {
  existing: LeadQuoteResponse | null;
  busy: boolean;
  onCancel: () => void;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [kind, setKind] = useState<"quote" | "decline">(
    existing?.kind === "decline" ? "decline" : "quote",
  );
  const [message, setMessage] = useState(existing?.message ?? "");
  const [estimateKind, setEstimateKind] = useState<EstimateKind>(
    existing?.estimateKind ?? "inspect",
  );
  const [estimateAmount, setEstimateAmount] = useState(
    existing?.estimateAmount != null ? String(existing.estimateAmount) : "",
  );
  const [estimateLow, setEstimateLow] = useState(
    existing?.estimateLow != null ? String(existing.estimateLow) : "",
  );
  const [estimateHigh, setEstimateHigh] = useState(
    existing?.estimateHigh != null ? String(existing.estimateHigh) : "",
  );
  const [availabilityKind, setAvailabilityKind] = useState<
    AvailabilityKind | ""
  >(existing?.availabilityKind ?? "");
  const [availabilityDate, setAvailabilityDate] = useState(
    existing?.availabilityDate ?? "",
  );

  return (
    <div className="mt-3 rounded-[10px] border border-border bg-white px-3 py-3">
      <div className="mb-2 text-[13px] font-extrabold text-navy">
        {existing ? "Edit response" : "Respond to homeowner"}
      </div>
      <div className="mb-2 flex flex-wrap gap-2">
        <button
          type="button"
          className={`rounded-[8px] border px-2.5 py-1 text-[12px] font-bold ${
            kind === "quote"
              ? "border-michigan-blue bg-[#EEF5FF] text-michigan-blue"
              : "border-border bg-bg text-navy"
          }`}
          onClick={() => setKind("quote")}
        >
          Send quote
        </button>
        <button
          type="button"
          className={`rounded-[8px] border px-2.5 py-1 text-[12px] font-bold ${
            kind === "decline"
              ? "border-michigan-blue bg-[#EEF5FF] text-michigan-blue"
              : "border-border bg-bg text-navy"
          }`}
          onClick={() => setKind("decline")}
        >
          Not a fit
        </button>
      </div>

      <label className="mb-2 block text-[12px] font-bold text-navy">
        Message
        <textarea
          className="mt-1 w-full rounded-[8px] border border-border bg-bg px-2.5 py-2 text-[13px] font-normal text-navy"
          rows={3}
          maxLength={MAX_RESPONSE_MESSAGE_LEN}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            kind === "decline"
              ? "Optional note"
              : "Short note for the homeowner"
          }
        />
      </label>

      {kind === "quote" ? (
        <>
          <div className="mb-2">
            <div className="mb-1 text-[12px] font-bold text-navy">Estimate</div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(
                [
                  ["single", "Single price"],
                  ["range", "Low–high range"],
                  ["inspect", "Need to see it first"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`rounded-[8px] border px-2.5 py-1 text-[11.5px] font-bold ${
                    estimateKind === value
                      ? "border-michigan-blue bg-[#EEF5FF] text-michigan-blue"
                      : "border-border bg-bg text-navy"
                  }`}
                  onClick={() => setEstimateKind(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {estimateKind === "single" ? (
              <input
                type="text"
                inputMode="decimal"
                className="w-full max-w-[180px] rounded-[8px] border border-border bg-bg px-2.5 py-2 text-[13px] text-navy"
                placeholder="Amount ($)"
                value={estimateAmount}
                onChange={(e) => setEstimateAmount(e.target.value)}
              />
            ) : null}
            {estimateKind === "range" ? (
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  className="w-full max-w-[140px] rounded-[8px] border border-border bg-bg px-2.5 py-2 text-[13px] text-navy"
                  placeholder="Low ($)"
                  value={estimateLow}
                  onChange={(e) => setEstimateLow(e.target.value)}
                />
                <input
                  type="text"
                  inputMode="decimal"
                  className="w-full max-w-[140px] rounded-[8px] border border-border bg-bg px-2.5 py-2 text-[13px] text-navy"
                  placeholder="High ($)"
                  value={estimateHigh}
                  onChange={(e) => setEstimateHigh(e.target.value)}
                />
              </div>
            ) : null}
          </div>

          <div className="mb-2">
            <div className="mb-1 text-[12px] font-bold text-navy">
              Earliest availability{" "}
              <span className="font-normal text-muted">(optional)</span>
            </div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(
                [
                  ["", "Skip"],
                  ["today", "Today"],
                  ["this_week", "This week"],
                  ["date", "Specific date"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value || "skip"}
                  type="button"
                  className={`rounded-[8px] border px-2.5 py-1 text-[11.5px] font-bold ${
                    availabilityKind === value
                      ? "border-michigan-blue bg-[#EEF5FF] text-michigan-blue"
                      : "border-border bg-bg text-navy"
                  }`}
                  onClick={() =>
                    setAvailabilityKind(value as AvailabilityKind | "")
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            {availabilityKind === "date" ? (
              <input
                type="date"
                className="rounded-[8px] border border-border bg-bg px-2.5 py-2 text-[13px] text-navy"
                value={availabilityDate}
                onChange={(e) => setAvailabilityDate(e.target.value)}
              />
            ) : null}
          </div>
        </>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary !px-3 !py-1.5 !text-[12.5px]"
          disabled={busy}
          onClick={() => {
            if (kind === "decline") {
              onSave({ kind: "decline", message });
              return;
            }
            onSave({
              kind: "quote",
              message,
              estimateKind,
              estimateAmount,
              estimateLow,
              estimateHigh,
              availabilityKind: availabilityKind || undefined,
              availabilityDate:
                availabilityKind === "date" ? availabilityDate : undefined,
            });
          }}
        >
          {busy ? "Saving…" : existing ? "Save changes" : "Send response"}
        </button>
        <button
          type="button"
          className="rounded-[8px] border border-border bg-bg px-3 py-1.5 text-[12.5px] font-bold text-navy"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function LeadMessagePanel({
  lead,
  draft,
  busy,
  onDraftChange,
  onSend,
}: {
  lead: CompanyLead;
  draft: string;
  busy: boolean;
  onDraftChange: (value: string) => void;
  onSend: () => void;
}) {
  const messages = lead.messageThread?.messages ?? [];
  const canWrite = lead.canMessage;

  if (!canWrite && messages.length === 0) {
    if (lead.responseLocked) {
      return (
        <p className="mt-3 mb-0 text-[12.5px] text-muted">
          Messaging is read-only — the homeowner hired someone else or closed
          this request.
        </p>
      );
    }
    return null;
  }

  return (
    <div className="mt-3 rounded-[10px] border border-border bg-white px-3 py-2.5">
      <div className="text-[13px] font-extrabold text-navy">
        Message thread
      </div>
      {messages.length > 0 ? (
        <ul className="m-0 mt-2 list-none space-y-2 p-0">
          {messages.map((msg) => (
            <li
              key={msg.id}
              className={`rounded-[8px] px-2.5 py-2 text-[12.5px] leading-[1.45] ${
                msg.sender === "company"
                  ? "bg-[#EEF5FF] text-navy"
                  : "bg-[#F5F7FA] text-body-secondary"
              }`}
            >
              <div className="mb-0.5 text-[10.5px] font-bold uppercase tracking-[0.35px] text-faint">
                {msg.sender === "company" ? "You" : lead.name} ·{" "}
                {formatLeadMessageDate(msg.createdAt)}
              </div>
              <div>{msg.body}</div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 mb-0 text-[12.5px] text-muted">
          Ask a clarifying question — the homeowner can reply on their request
          page.
        </p>
      )}
      {canWrite ? (
        <div className="mt-2">
          <textarea
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            rows={3}
            maxLength={MAX_MESSAGE_BODY_LEN}
            placeholder="Write a message to the homeowner…"
            className="w-full rounded-[8px] border border-border bg-bg px-2.5 py-2 text-[13px] text-navy outline-none focus:border-michigan-blue"
            disabled={busy}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-faint">
              {draft.trim().length}/{MAX_MESSAGE_BODY_LEN}
            </span>
            <button
              type="button"
              className="btn-outline !px-3 !py-1.5 !text-[12.5px]"
              disabled={busy || !draft.trim()}
              onClick={onSend}
            >
              {busy ? "Sending…" : "Send message"}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 mb-0 text-[12px] text-muted">Read-only</p>
      )}
    </div>
  );
}

function formatLeadMessageDate(raw: string): string {
  const value = raw.trim();
  if (!value) return "—";
  const ms = Date.parse(value.includes("T") ? value : `${value}Z`);
  if (!Number.isFinite(ms)) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Detroit",
  }).format(ms);
}
