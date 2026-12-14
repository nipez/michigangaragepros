"use client";

import { useState } from "react";
import Link from "next/link";
import { LeadPhotoThumbs } from "@/components/LeadPhotoThumbs";
import { MAX_MESSAGE_BODY_LEN } from "@/lib/lead-messages";
import type {
  TrackerMessageThread,
  TrackerPageModel,
} from "@/lib/request-tracker";

type Props = {
  initial: TrackerPageModel;
};

type Flash =
  | { kind: "ok"; title: string; body: string; reviewUrl?: string | null }
  | { kind: "error"; title: string; body: string }
  | null;

export function RequestTrackerClient({ initial }: Props) {
  const [model, setModel] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [hireSlug, setHireSlug] = useState(
    initial.companies.length === 1 ? initial.companies[0]!.companySlug : "",
  );
  const [showHirePicker, setShowHirePicker] = useState(false);
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>(
    {},
  );
  const [messageBusySlug, setMessageBusySlug] = useState<string | null>(null);
  const [messageError, setMessageError] = useState("");

  const refresh = async () => {
    const res = await fetch(`/api/request/${model.token}/`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as { tracker?: TrackerPageModel };
    if (data.tracker) setModel(data.tracker);
  };

  const sendMessage = async (companySlug: string) => {
    const body = (messageDrafts[companySlug] ?? "").trim();
    if (!body) return;
    setMessageError("");
    setMessageBusySlug(companySlug);
    try {
      const res = await fetch(`/api/request/${model.token}/messages/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companySlug, body }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        thread?: {
          companySlug: string;
          companyName: string | null;
          canWrite: boolean;
          messages: TrackerMessageThread["messages"];
        };
      } | null;
      if (!res.ok || !data?.thread) {
        setMessageError(data?.error || "Unable to send message");
        return;
      }
      setMessageDrafts((prev) => ({ ...prev, [companySlug]: "" }));
      setModel((prev) => {
        const nextThreads = [...(prev.messageThreads ?? [])];
        const idx = nextThreads.findIndex((t) => t.companySlug === companySlug);
        const mapped: TrackerMessageThread = {
          companySlug,
          companyName:
            data.thread!.companyName?.trim() ||
            nextThreads[idx]?.companyName ||
            companySlug,
          profilePath: `/companies/${companySlug}/`,
          canWrite: data.thread!.canWrite,
          messages: data.thread!.messages,
        };
        if (idx >= 0) nextThreads[idx] = mapped;
        else nextThreads.push(mapped);
        return { ...prev, messageThreads: nextThreads };
      });
    } finally {
      setMessageBusySlug(null);
    }
  };

  const threadForSlug = (slug: string) =>
    (model.messageThreads ?? []).find((t) => t.companySlug === slug);

  const postAction = async (
    action: "hired" | "still_need_help" | "close",
    companySlug?: string,
  ) => {
    setBusy(action);
    setFlash(null);
    try {
      const res = await fetch(`/api/request/${model.token}/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(companySlug ? { companySlug } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        alreadyResponded?: boolean;
        alreadyClosed?: boolean;
        reviewUrl?: string | null;
        companyName?: string | null;
        routedSlug?: string | null;
        flaggedAdmin?: boolean;
        tracker?: TrackerPageModel;
      } | null;

      if (!res.ok) {
        setFlash({
          kind: "error",
          title: "Unable to save",
          body: data?.error || "Something went wrong. Please try again.",
        });
        return;
      }

      if (data?.tracker) setModel(data.tracker);
      else await refresh();

      if (action === "hired") {
        setShowHirePicker(false);
        setFlash({
          kind: "ok",
          title: data?.alreadyResponded
            ? "Already recorded"
            : "Glad you're set",
          body: data?.companyName
            ? `Thanks — we noted that ${data.companyName} helped you.`
            : "Thanks — we noted that a pro helped you.",
          reviewUrl: data?.reviewUrl ?? null,
        });
      } else if (action === "still_need_help") {
        setFlash({
          kind: "ok",
          title: data?.alreadyResponded ? "Already recorded" : "We're on it",
          body: data?.routedSlug
            ? "We notified another local claimed pro about your request."
            : data?.flaggedAdmin
              ? "Our team has been flagged to help match you with a local pro."
              : "We recorded that you still need help.",
        });
      } else {
        setFlash({
          kind: "ok",
          title: data?.alreadyClosed ? "Already closed" : "Request closed",
          body: "We won't send further routing or check-in emails for this request.",
        });
      }
    } catch {
      setFlash({
        kind: "error",
        title: "Unable to save",
        body: "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(null);
    }
  };

  const submittedLabel = formatDisplayDate(model.submittedAt);
  const cityLine = model.cityLabel
    ? `${model.cityLabel} · ZIP ${model.zip}`
    : `ZIP ${model.zip}`;

  return (
    <div className="mx-auto max-w-[720px]">
      <p className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
        Track your request
      </p>
      <h1 className="mb-2 text-[clamp(28px,4vw,36px)] font-extrabold tracking-[-0.5px] text-navy">
        {model.service}
      </h1>
      <p className="mb-8 text-[15px] leading-relaxed text-muted">
        Submitted {submittedLabel} · {cityLine}
        {model.closed ? " · Closed" : ""}
      </p>

      {flash ? (
        <div
          className={`mb-6 rounded-2xl border px-5 py-4 ${
            flash.kind === "ok"
              ? "border-[#B7E4C7] bg-[#F3FBF6]"
              : "border-[#F5C2C0] bg-[#FFF5F5]"
          }`}
        >
          <div className="font-extrabold text-navy">{flash.title}</div>
          <p className="mt-1 mb-0 text-[14.5px] leading-relaxed text-body-secondary">
            {flash.body}
          </p>
          {flash.kind === "ok" && flash.reviewUrl ? (
            <p className="mt-3 mb-0">
              <a href={flash.reviewUrl} className="btn-primary inline-flex !py-2.5">
                Leave a quick review
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      <section className="mb-8">
        <h2 className="mb-3 text-base font-extrabold text-navy">What you asked for</h2>
        <dl className="grid gap-2 text-[14.5px] text-body-secondary sm:grid-cols-2">
          <div>
            <dt className="text-faint">Service</dt>
            <dd className="m-0 font-semibold text-navy">{model.service}</dd>
          </div>
          <div>
            <dt className="text-faint">Issue</dt>
            <dd className="m-0 font-semibold text-navy">{model.issue}</dd>
          </div>
          <div>
            <dt className="text-faint">Location</dt>
            <dd className="m-0 font-semibold text-navy">{cityLine}</dd>
          </div>
          <div>
            <dt className="text-faint">Timing</dt>
            <dd className="m-0 font-semibold text-navy">{model.timing}</dd>
          </div>
        </dl>
        {model.photos && model.photos.length > 0 ? (
          <LeadPhotoThumbs
            className="mt-4"
            label="Your photos"
            photos={model.photos.map((p) => ({
              id: p.id,
              src: `${p.path}?tracker=${encodeURIComponent(model.token)}`,
              alt: "Photo you attached",
            }))}
          />
        ) : null}
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-base font-extrabold text-navy">Status</h2>
        <ol className="m-0 list-none space-y-3 p-0">
          {model.timeline.map((event) => (
            <li
              key={event.key}
              className="relative border-l-2 border-[#D6E4F5] pl-4"
            >
              <div className="text-[13px] font-bold text-navy">{event.label}</div>
              {event.detail ? (
                <div className="text-[13px] text-body-secondary">{event.detail}</div>
              ) : null}
              <div className="text-[12px] text-faint">
                {formatDisplayDate(event.at)}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {model.responses && model.responses.length > 0 ? (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-extrabold text-navy">
            Responses from pros
          </h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {model.responses.map((response) => (
              <li
                key={response.id}
                className="rounded-2xl border border-border bg-white px-5 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={response.profilePath}
                      className="text-[16px] font-extrabold text-navy hover:underline"
                    >
                      {response.companyName}
                    </Link>
                    <div className="mt-0.5 text-[12.5px] text-muted">
                      Responded {formatDisplayDate(response.respondedAt)}
                      {response.responseHours != null
                        ? ` · ${formatResponseHours(response.responseHours)}`
                        : ""}
                      {response.chosen ? " · Chosen" : ""}
                    </div>
                  </div>
                </div>
                <p className="mt-3 mb-0 text-[14.5px] leading-relaxed text-body-secondary">
                  {response.message}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-body-secondary">
                  {response.estimateLabel ? (
                    <span>
                      <span className="text-faint">Estimate:</span>{" "}
                      <strong className="text-navy">
                        {response.estimateLabel}
                      </strong>
                    </span>
                  ) : null}
                  {response.availabilityLabel ? (
                    <span>
                      <span className="text-faint">Available:</span>{" "}
                      <strong className="text-navy">
                        {response.availabilityLabel}
                      </strong>
                    </span>
                  ) : null}
                </div>
                {model.actions.canChoosePro && !response.chosen ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      className="btn-primary !py-2.5"
                      disabled={busy !== null}
                      onClick={() =>
                        void postAction("hired", response.companySlug)
                      }
                    >
                      {busy === "hired"
                        ? "Saving…"
                        : `Choose ${response.companyName}`}
                    </button>
                  </div>
                ) : null}
                <HomeownerMessageThread
                  thread={threadForSlug(response.companySlug)}
                  companyName={response.companyName}
                  draft={messageDrafts[response.companySlug] ?? ""}
                  busy={messageBusySlug === response.companySlug}
                  onDraftChange={(value) =>
                    setMessageDrafts((prev) => ({
                      ...prev,
                      [response.companySlug]: value,
                    }))
                  }
                  onSend={() => void sendMessage(response.companySlug)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {(model.messageThreads ?? []).some(
        (t) =>
          t.messages.length > 0 &&
          !(model.responses ?? []).some((r) => r.companySlug === t.companySlug),
      ) ? (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-extrabold text-navy">
            Messages with pros
          </h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {(model.messageThreads ?? [])
              .filter(
                (t) =>
                  t.messages.length > 0 &&
                  !(model.responses ?? []).some(
                    (r) => r.companySlug === t.companySlug,
                  ),
              )
              .map((thread) => (
                <li
                  key={thread.companySlug}
                  className="rounded-2xl border border-border bg-white px-5 py-4"
                >
                  <Link
                    href={thread.profilePath}
                    className="text-[16px] font-extrabold text-navy hover:underline"
                  >
                    {thread.companyName}
                  </Link>
                  <HomeownerMessageThread
                    thread={thread}
                    companyName={thread.companyName}
                    draft={messageDrafts[thread.companySlug] ?? ""}
                    busy={messageBusySlug === thread.companySlug}
                    onDraftChange={(value) =>
                      setMessageDrafts((prev) => ({
                        ...prev,
                        [thread.companySlug]: value,
                      }))
                    }
                    onSend={() => void sendMessage(thread.companySlug)}
                  />
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      {messageError ? (
        <p className="mb-6 text-[13.5px] font-semibold text-[#B42318]">
          {messageError}
        </p>
      ) : null}

      <section className="mb-8">
        <h2 className="mb-3 text-base font-extrabold text-navy">
          Matched pros
        </h2>
        {model.companies.length === 0 ? (
          <div className="rounded-2xl border border-border bg-white px-5 py-4 text-[14.5px] leading-relaxed text-body-secondary">
            <p className="m-0 mb-3">
              No claimed pro was matched for this request yet.
            </p>
            {model.cityLink ? (
              <p className="m-0">
                Browse listings in{" "}
                <Link
                  href={model.cityLink.path}
                  className="font-bold text-michigan-blue hover:underline"
                >
                  {model.cityLink.name}
                </Link>
                .
              </p>
            ) : (
              <p className="m-0">
                Browse{" "}
                <Link
                  href="/pros/"
                  className="font-bold text-michigan-blue hover:underline"
                >
                  local garage door pros
                </Link>
                .
              </p>
            )}
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0">
            {model.companies.map((company) => (
              <li
                key={`${company.companySlug}-${company.routedAt}`}
                className="rounded-2xl border border-border bg-white px-5 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={company.profilePath}
                      className="text-[16px] font-extrabold text-navy hover:underline"
                    >
                      {company.companyName}
                    </Link>
                    {company.city ? (
                      <div className="mt-0.5 text-[13px] text-muted">
                        {company.city}
                      </div>
                    ) : null}
                  </div>
                  <span className="rounded-full bg-[#EEF5FF] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.4px] text-michigan-blue">
                    {reasonLabel(company.reason)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-body-secondary">
                  {company.phone ? (
                    <a
                      href={`tel:${company.phone}`}
                      className="font-semibold text-michigan-blue"
                    >
                      {company.phone}
                    </a>
                  ) : null}
                  {company.phoneAlt ? (
                    <a
                      href={`tel:${company.phoneAlt}`}
                      className="font-semibold text-michigan-blue"
                    >
                      {company.phoneAlt}
                    </a>
                  ) : null}
                  {company.website ? (
                    <a
                      href={
                        /^https?:\/\//i.test(company.website)
                          ? company.website
                          : `https://${company.website}`
                      }
                      className="font-semibold text-michigan-blue"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Website
                    </a>
                  ) : null}
                  <Link
                    href={company.profilePath}
                    className="font-semibold text-michigan-blue"
                  >
                    Profile
                  </Link>
                </div>
                {/* Compose for engaged pros that haven't posted a quote response card. */}
                {!(model.responses ?? []).some(
                  (r) => r.companySlug === company.companySlug,
                ) ? (
                  <HomeownerMessageThread
                    thread={threadForSlug(company.companySlug)}
                    companyName={company.companyName}
                    draft={messageDrafts[company.companySlug] ?? ""}
                    busy={messageBusySlug === company.companySlug}
                    onDraftChange={(value) =>
                      setMessageDrafts((prev) => ({
                        ...prev,
                        [company.companySlug]: value,
                      }))
                    }
                    onSend={() => void sendMessage(company.companySlug)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {!model.closed ? (
        <section className="mb-4">
          <h2 className="mb-3 text-base font-extrabold text-navy">
            Update your request
          </h2>
          <div className="grid gap-3">
            {model.actions.canHire ? (
              showHirePicker ? (
                <div className="rounded-2xl border border-border bg-white px-5 py-4">
                  <p className="m-0 mb-3 text-[14.5px] text-body-secondary">
                    Which company did you hire?
                  </p>
                  <div className="grid gap-2">
                    {model.companies.map((c) => (
                      <label
                        key={c.companySlug}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${
                          hireSlug === c.companySlug
                            ? "border-michigan-blue bg-[#EEF5FF]"
                            : "border-border bg-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name="hire"
                          value={c.companySlug}
                          checked={hireSlug === c.companySlug}
                          onChange={() => setHireSlug(c.companySlug)}
                        />
                        <span className="font-bold text-navy">
                          {c.companyName}
                        </span>
                      </label>
                    ))}
                    {model.companies.length === 0 ? (
                      <p className="m-0 text-[13.5px] text-muted">
                        No matched companies on file — we&apos;ll still mark you
                        as set.
                      </p>
                    ) : null}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-primary !py-2.5"
                      disabled={
                        busy !== null ||
                        (model.companies.length > 1 && !hireSlug.trim())
                      }
                      onClick={() =>
                        void postAction(
                          "hired",
                          model.companies.length === 0
                            ? undefined
                            : hireSlug || model.companies[0]?.companySlug,
                        )
                      }
                    >
                      {busy === "hired" ? "Saving…" : "Confirm hire"}
                    </button>
                    <button
                      type="button"
                      className="rounded-[10px] border border-border bg-bg px-4 py-2.5 text-sm font-bold text-navy"
                      disabled={busy !== null}
                      onClick={() => setShowHirePicker(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary w-full !py-3 sm:w-auto"
                  disabled={busy !== null}
                  onClick={() => {
                    if (model.companies.length <= 1) {
                      void postAction(
                        "hired",
                        model.companies[0]?.companySlug,
                      );
                    } else {
                      setShowHirePicker(true);
                    }
                  }}
                >
                  {busy === "hired" ? "Saving…" : "I hired a pro"}
                </button>
              )
            ) : null}

            {model.actions.canStillNeedHelp ? (
              <button
                type="button"
                className="rounded-[11px] border border-border bg-white px-5 py-3 text-[15px] font-bold text-navy disabled:opacity-50"
                disabled={busy !== null}
                onClick={() => void postAction("still_need_help")}
              >
                {busy === "still_need_help" ? "Saving…" : "Still need help"}
              </button>
            ) : null}

            {model.actions.canClose ? (
              <button
                type="button"
                className="rounded-[11px] border border-transparent bg-transparent px-5 py-3 text-[14px] font-bold text-muted disabled:opacity-50"
                disabled={busy !== null}
                onClick={() => void postAction("close")}
              >
                {busy === "close" ? "Closing…" : "Close my request"}
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="mb-4 text-[14.5px] text-muted">
          This request is closed. Further routing and check-ins are stopped.
        </p>
      )}

      <p className="mt-8 mb-0 text-[13px] text-faint">
        This page is private. Bookmark it to check status later.
      </p>
    </div>
  );
}

function reasonLabel(reason: string): string {
  switch (reason) {
    case "direct":
    case "retained":
      return "Requested";
    case "fallback":
      return "Re-routed";
    default:
      return "Matched";
  }
}

function formatDisplayDate(raw: string): string {
  const value = raw.trim();
  if (!value) return "—";
  const ms = Date.parse(value.includes("T") ? value : `${value}Z`);
  if (!Number.isFinite(ms)) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Detroit",
  }).format(ms);
}

function formatResponseHours(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "";
  if (hours < 1) return "under 1h";
  if (hours < 24) return `${Math.round(hours)}h response`;
  const days = Math.round(hours / 24);
  return `${days}d response`;
}

function HomeownerMessageThread({
  thread,
  companyName,
  draft,
  busy,
  onDraftChange,
  onSend,
}: {
  thread: TrackerMessageThread | undefined;
  companyName: string;
  draft: string;
  busy: boolean;
  onDraftChange: (value: string) => void;
  onSend: () => void;
}) {
  const canWrite = thread?.canWrite ?? false;
  const messages = thread?.messages ?? [];
  if (!canWrite && messages.length === 0) return null;

  return (
    <div className="mt-4 border-t border-[#E8EEF6] pt-3">
      <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[0.4px] text-navy">
        Message {companyName}
      </div>
      {messages.length > 0 ? (
        <ul className="m-0 mb-3 list-none space-y-2 p-0">
          {messages.map((msg) => (
            <li
              key={msg.id}
              className={`rounded-[10px] px-3 py-2 text-[13.5px] leading-relaxed ${
                msg.sender === "homeowner"
                  ? "bg-[#EEF5FF] text-navy"
                  : "bg-[#F5F7FA] text-body-secondary"
              }`}
            >
              <div className="mb-0.5 text-[11px] font-bold uppercase tracking-[0.35px] text-faint">
                {msg.sender === "homeowner" ? "You" : companyName} ·{" "}
                {formatDisplayDate(msg.createdAt)}
              </div>
              <div>{msg.body}</div>
            </li>
          ))}
        </ul>
      ) : null}
      {canWrite ? (
        <div>
          <textarea
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            rows={3}
            maxLength={MAX_MESSAGE_BODY_LEN}
            placeholder="Ask a follow-up question…"
            className="w-full rounded-[10px] border border-border bg-white px-3 py-2 text-[14px] text-navy outline-none focus:border-michigan-blue"
            disabled={busy}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] text-faint">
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
      ) : messages.length > 0 ? (
        <p className="m-0 text-[12.5px] text-muted">
          Messaging is read-only for this pro.
        </p>
      ) : null}
    </div>
  );
}
