"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type {
  AdminMetricsReport,
  CountDelta,
} from "@/lib/admin-metrics";

function pct(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return "—";
  return `${(rate * 100).toFixed(1)}%`;
}

function formatDelta(delta: CountDelta): string {
  const sign = delta.delta > 0 ? "+" : "";
  const abs = `${sign}${delta.delta}`;
  if (delta.pctChange == null) {
    return delta.previous === 0 && delta.current === 0
      ? "vs prior —"
      : `${abs} vs prior`;
  }
  const pctSign = delta.pctChange > 0 ? "+" : "";
  return `${abs} (${pctSign}${pct(delta.pctChange)}) vs prior`;
}

function deltaTone(delta: CountDelta): string {
  if (delta.delta > 0) return "text-emerald-700";
  if (delta.delta < 0) return "text-[#B42318]";
  return "text-muted";
}

export function AdminMetricsClient({
  initiallyAuthed,
}: {
  initiallyAuthed: boolean;
}) {
  const [authed, setAuthed] = useState(initiallyAuthed);
  const [token, setToken] = useState("");
  const [report, setReport] = useState<AdminMetricsReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(initiallyAuthed);
  const [loginBusy, setLoginBusy] = useState(false);
  const [days, setDays] = useState(30);

  const load = async (windowDays = days) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/metrics/?days=${windowDays}`);
      if (res.status === 401) {
        setAuthed(false);
        setReport(null);
        return;
      }
      if (!res.ok) throw new Error("Unable to load growth metrics");
      const data = (await res.json()) as AdminMetricsReport;
      setReport(data);
      setAuthed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load metrics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initiallyAuthed) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/admin/metrics/?days=${days}`);
        if (cancelled) return;
        if (res.status === 401) {
          setAuthed(false);
          setReport(null);
          return;
        }
        if (!res.ok) throw new Error("Unable to load growth metrics");
        const data = (await res.json()) as AdminMetricsReport;
        if (cancelled) return;
        setReport(data);
        setAuthed(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load metrics",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial auth load only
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
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || "Login failed");
      setAuthed(true);
      setToken("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoginBusy(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/session", { method: "DELETE" });
    setAuthed(false);
    setReport(null);
  };

  const exportCsv = async () => {
    setError("");
    try {
      const res = await fetch(
        `/api/admin/metrics/?days=${days}&format=csv`,
      );
      if (res.status === 401) {
        setAuthed(false);
        setReport(null);
        return;
      }
      if (!res.ok) throw new Error("Unable to export CSV");
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename =
        match?.[1] || `mgp-leads-by-source-${days}d.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to export CSV");
    }
  };

  if (!authed) {
    return (
      <div className="mx-auto max-w-[420px] px-6 py-16">
        <h1 className="mb-2 text-2xl font-extrabold text-navy">Admin login</h1>
        <p className="mb-6 text-sm text-muted">
          Enter the admin token to view the growth metrics dashboard.
        </p>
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

  const leads = report?.leads;
  const supply = report?.supply;
  const funnels = report?.funnels;
  const maxDaily = Math.max(
    1,
    ...(leads?.dailyTotals.map((d) => d.count) ?? [0]),
  );

  return (
    <div className="container-site py-10 pb-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
            Admin
          </div>
          <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            Growth metrics
          </h1>
          <p className="mt-2 m-0 text-sm text-muted">
            Leads, funnels, claims & Featured in one place
            {report
              ? ` · ${report.startDay} → ${report.endDay} vs ${report.previousStartDay} → ${report.previousEndDay}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/leads/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Leads
          </Link>
          <Link
            href="/admin/funnel/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Funnels
          </Link>
          <Link
            href="/admin/claims/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Claims
          </Link>
          <Link
            href="/admin/featured/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Featured
          </Link>
          <Link
            href="/admin/reviews/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Reviews
          </Link>
          <select
            className="rounded-[10px] border border-border bg-white px-3 py-2.5 text-sm font-bold text-navy"
            value={days}
            onChange={(e) => {
              const next = Number(e.target.value) || 30;
              setDays(next);
              void load(next);
            }}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button
            type="button"
            className="btn-outline !py-2.5 !px-4"
            onClick={() => void exportCsv()}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn-outline !py-2.5 !px-4"
            onClick={() => void load()}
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

      {error ? (
        <p className="mb-4 text-sm font-semibold text-[#B42318]">{error}</p>
      ) : null}
      {loading ? (
        <p className="text-muted">Loading metrics…</p>
      ) : !report || !leads || !supply || !funnels ? (
        <p className="text-muted">No metrics data yet.</p>
      ) : (
        <>
          <section className="mb-10">
            <h2 className="mb-3 text-lg font-extrabold text-navy">Leads</h2>
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Total leads"
                value={leads.total.current}
                hint={formatDelta(leads.total)}
                hintClassName={deltaTone(leads.total)}
              />
              <StatCard
                label="Routed to claimed"
                value={leads.routing.routedClaimed}
              />
              <StatCard
                label="Fallback only"
                value={leads.routing.fallbackOnly}
              />
              <StatCard
                label="Unrouted"
                value={leads.routing.unrouted}
                hint={
                  leads.routing.needsAdmin > 0
                    ? `${leads.routing.needsAdmin} need admin`
                    : undefined
                }
              />
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Tracker views"
                value={leads.tracker?.viewed ?? 0}
              />
              <StatCard
                label="Tracker hired"
                value={leads.tracker?.hired ?? 0}
              />
              <StatCard
                label="Still need help"
                value={leads.tracker?.stillNeedHelp ?? 0}
              />
              <StatCard
                label="Homeowner closed"
                value={leads.tracker?.closed ?? 0}
              />
            </div>

            <div className="mb-6">
              <h3 className="mb-2 text-[15px] font-extrabold text-navy">
                Find my request recovery
              </h3>
              <p className="mb-3 text-[13px] text-muted">
                Homeowners resending private tracker links by email (last{" "}
                {report.windowDays}d). Responses never reveal whether an email
                exists.
              </p>
              {leads.tracker?.recover ? (
                <>
                  <div className="mb-3 grid gap-3 sm:grid-cols-3">
                    <StatCard
                      label="Recovery attempts"
                      value={leads.tracker.recover.attempts}
                    />
                    <StatCard
                      label="Matched emails"
                      value={leads.tracker.recover.matched}
                    />
                    <StatCard
                      label="Recovery emails sent"
                      value={leads.tracker.recover.emailed}
                    />
                  </div>
                  {leads.tracker.recover.daily.length > 0 ? (
                    <div className="overflow-x-auto rounded-[12px] border border-border">
                      <table className="min-w-full text-left text-[13px]">
                        <thead className="bg-[#F5F8FC] text-navy">
                          <tr>
                            <th className="px-3 py-2 font-bold">Day</th>
                            <th className="px-3 py-2 font-bold">Attempts</th>
                            <th className="px-3 py-2 font-bold">Matched</th>
                            <th className="px-3 py-2 font-bold">Emailed</th>
                          </tr>
                        </thead>
                        <tbody>
                          {leads.tracker.recover.daily.map((row) => (
                            <tr
                              key={row.day}
                              className="border-t border-border text-muted"
                            >
                              <td className="px-3 py-2 font-semibold text-navy">
                                {row.day}
                              </td>
                              <td className="px-3 py-2">{row.attempts}</td>
                              <td className="px-3 py-2">{row.matched}</td>
                              <td className="px-3 py-2">{row.emailed}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-[13px] text-muted">
                      No recovery attempts in this window yet.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[13px] text-muted">
                  Recovery stats unavailable (apply migration 0048).
                </p>
              )}
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Pro response rate"
                value={
                  leads.quoteResponses?.responseRate != null
                    ? pct(leads.quoteResponses.responseRate)
                    : "—"
                }
                hint={
                  leads.quoteResponses
                    ? `${leads.quoteResponses.responses} of ${leads.quoteResponses.routings} routings`
                    : undefined
                }
              />
              <StatCard
                label="Median time to response"
                value={
                  leads.quoteResponses?.medianHoursToResponse != null
                    ? `${Math.round(leads.quoteResponses.medianHoursToResponse * 10) / 10}h`
                    : "—"
                }
                hint={
                  leads.quoteResponses
                    ? `${leads.quoteResponses.quotes} quotes · ${leads.quoteResponses.declines} declines`
                    : undefined
                }
              />
              <StatCard
                label="Choose rate"
                value={
                  leads.quoteResponses?.chooseRate != null
                    ? pct(leads.quoteResponses.chooseRate)
                    : "—"
                }
                hint={
                  leads.quoteResponses
                    ? `${leads.quoteResponses.chosen} chosen of ${leads.quoteResponses.quotes} quotes`
                    : undefined
                }
              />
              <StatCard
                label="Quote responses"
                value={leads.quoteResponses?.responses ?? 0}
              />
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Messages"
                value={leads.messages?.messages ?? 0}
                hint={
                  leads.messages
                    ? `${leads.messages.homeownerMessages} homeowner · ${leads.messages.companyMessages} pro`
                    : undefined
                }
              />
              <StatCard
                label="Active threads"
                value={leads.messages?.threads ?? 0}
              />
              <StatCard
                label="Leads with conversation"
                value={
                  leads.messages?.conversationRate != null
                    ? pct(leads.messages.conversationRate)
                    : "—"
                }
                hint={
                  leads.messages
                    ? `${leads.messages.leadsWithMessages} of ${leads.messages.leadsInWindow} leads`
                    : undefined
                }
              />
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Leads with photos"
                value={leads.photos?.leadsWithPhotos ?? 0}
                hint={
                  leads.photos?.attachRate != null
                    ? `${pct(leads.photos.attachRate)} attach rate`
                    : undefined
                }
              />
              <StatCard
                label="Photo attach rate"
                value={
                  leads.photos?.attachRate != null
                    ? pct(leads.photos.attachRate)
                    : "—"
                }
              />
              <StatCard
                label="Response w/ photos"
                value={
                  leads.photos?.responseRateWithPhotos != null
                    ? pct(leads.photos.responseRateWithPhotos)
                    : "—"
                }
                hint={
                  leads.photos
                    ? `${leads.photos.withPhotosResponded}/${leads.photos.withPhotosTotal} acted`
                    : undefined
                }
              />
              <StatCard
                label="Response w/o photos"
                value={
                  leads.photos?.responseRateWithoutPhotos != null
                    ? pct(leads.photos.responseRateWithoutPhotos)
                    : "—"
                }
                hint={
                  leads.photos
                    ? `${leads.photos.withoutPhotosResponded}/${leads.photos.withoutPhotosTotal} acted`
                    : undefined
                }
              />
            </div>

            <div className="mb-6 overflow-x-auto rounded-2xl border border-border bg-white p-5">
              <div className="mb-3 text-[12px] font-extrabold uppercase tracking-[0.5px] text-faint">
                Leads per day
              </div>
              {leads.dailyTotals.every((d) => d.count === 0) ? (
                <p className="m-0 text-sm text-muted">
                  No leads in this window yet.
                </p>
              ) : (
                <div
                  className="flex h-28 items-end gap-0.5"
                  role="img"
                  aria-label="Daily lead counts"
                >
                  {leads.dailyTotals.map((d) => {
                    const heightPct = Math.max(
                      d.count > 0 ? 8 : 0,
                      Math.round((d.count / maxDaily) * 100),
                    );
                    return (
                      <div
                        key={d.day}
                        className="group relative flex min-w-0 flex-1 flex-col justify-end"
                        title={`${d.day}: ${d.count}`}
                      >
                        <div
                          className="w-full rounded-t-sm bg-michigan-blue/80 transition-colors group-hover:bg-michigan-blue"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <SimpleTable
                title="By source"
                headers={["Source", "Current", "Prior"]}
                rows={leads.bySource.map((row) => [
                  row.label,
                  String(row.current),
                  String(row.previous),
                ])}
                empty="No source attribution yet."
              />
              <SimpleTable
                title="Top services"
                headers={["Service", "Leads"]}
                rows={leads.byService.map((row) => [
                  row.label,
                  String(row.count),
                ])}
                empty="No service breakdown yet."
              />
              <SimpleTable
                title="Top cities (from ZIP)"
                headers={["City", "Leads"]}
                rows={leads.byCity.map((row) => [
                  row.label,
                  String(row.count),
                ])}
                empty="No city/ZIP data yet."
              />
            </div>
          </section>

          <section className="mb-10">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Business hours &amp; 24/7
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Structured weekly hours and 24/7 emergency flags from claimed
              manage pages. Open now is computed client-side in America/Detroit.
              Filter clicks are privacy-light daily counters (no new indexable
              URLs).
            </p>
            {report.businessHours ? (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Companies with hours"
                  value={report.businessHours.companiesWithSchedule}
                  hint={`${report.businessHours.claimedWithSchedule} claimed`}
                />
                <StatCard
                  label="24/7 emergency flag"
                  value={report.businessHours.companiesEmergency24_7}
                  hint={`${report.businessHours.claimedEmergency24_7} claimed`}
                />
                <StatCard
                  label="Pros who edited hours"
                  value={report.businessHours.uniqueProsEdited}
                  hint={`${report.businessHours.editsInWindow} saves in window`}
                />
                <StatCard
                  label="Filter clicks"
                  value={`${report.businessHours.filterOpenNowClicks} / ${report.businessHours.filterEmergency24_7Clicks}`}
                  hint="Open now / 24/7 in window"
                />
              </div>
            ) : (
              <p className="text-[13px] text-muted">
                Business-hours metrics unavailable
                {report.unavailable.includes("business_hours")
                  ? " (apply migration 0049)."
                  : "."}
              </p>
            )}
          </section>

          <section className="mb-10">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Available today
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Same-day / emergency capacity toggles from claimed manage pages.
              Urgent leads prefer available pros after Featured matching.
              Admins can clear a stale status via{" "}
              <code className="text-[12px]">POST /api/admin/available-today</code>
              {" "}
              with <code className="text-[12px]">{`{ slug, action: "clear" }`}</code>.
            </p>
            {report.availableToday ? (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Currently active"
                    value={report.availableToday.currentlyActive}
                  />
                  <StatCard
                    label="Pros who toggled on"
                    value={report.availableToday.uniqueProsToggled}
                    hint={`${report.availableToday.togglesInWindow} enables in window`}
                  />
                  <StatCard
                    label="Urgent → available"
                    value={report.availableToday.urgentRoutedToAvailable}
                    hint={`${report.availableToday.urgentLeads} urgent leads`}
                  />
                  <StatCard
                    label="Responded / won"
                    value={`${report.availableToday.urgentAvailableResponded} / ${report.availableToday.urgentAvailableWon}`}
                  />
                </div>
                <SimpleTable
                  title="Currently available"
                  headers={["Company", "City", "Until", "Note", "After-hours"]}
                  rows={report.availableToday.companies.map((row) => [
                    row.name,
                    row.city,
                    row.until
                      ? new Date(row.until).toLocaleString("en-US", {
                          timeZone: "America/Detroit",
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "—",
                    row.note ?? "—",
                    row.afterHours ? "Yes" : "No",
                  ])}
                  empty="No claimed pros are marked available today right now."
                />
              </>
            ) : (
              <p className="text-[13px] text-muted">
                Available-today metrics unavailable
                {report.unavailable.includes("available_today")
                  ? " (apply migration 0044)."
                  : "."}
              </p>
            )}
          </section>

          <section className="mb-10">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Pro responsiveness
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Rolling 90-day cache (view, quote, decline, or message before
              unanswered fallback). Public badges require ≥3 routed leads with
              responses — never shows a negative label.
            </p>
            {report.responsiveness ? (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Overall median response"
                    value={
                      report.responsiveness.overallMedianHours != null
                        ? `${Math.round(report.responsiveness.overallMedianHours * 10) / 10}h`
                        : "—"
                    }
                  />
                  <StatCard
                    label="Avg response rate"
                    value={
                      report.responsiveness.overallResponseRate != null
                        ? pct(report.responsiveness.overallResponseRate)
                        : "—"
                    }
                  />
                  <StatCard
                    label="Companies with sample"
                    value={report.responsiveness.companiesWithSample}
                  />
                  <StatCard
                    label="Public badge qualified"
                    value={report.responsiveness.companiesQualified}
                  />
                </div>
                <SimpleTable
                  title="Per-company responsiveness"
                  headers={[
                    "Company",
                    "Median",
                    "Rate",
                    "n",
                    "Public badge",
                  ]}
                  rows={report.responsiveness.companies.map((row) => [
                    row.companyName,
                    row.medianHoursToAction != null
                      ? `${Math.round(row.medianHoursToAction * 10) / 10}h`
                      : "—",
                    pct(row.responseRate),
                    String(row.sampleSize),
                    row.publicLabel ??
                      (row.qualifiesForPublic ? "—" : "Below threshold"),
                  ])}
                  empty="No cached responsiveness rows yet — hourly cron fills this after migration 0043."
                />
              </>
            ) : (
              <p className="text-[13px] text-muted">
                Responsiveness summary unavailable
                {report.unavailable.includes("company_responsiveness_summary")
                  ? " (apply migration 0043 / wait for hourly refresh)."
                  : "."}
              </p>
            )}
          </section>

          <section className="mb-10">
            <h2 className="mb-3 text-lg font-extrabold text-navy">Funnels</h2>

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Claim acquisition (/for-companies/)
            </h3>
            {funnels.current.claim ? (
              <>
                <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Views"
                    value={funnels.current.claim.totals.views}
                    hint={formatFunnelDelta(
                      funnels.current.claim.totals.views,
                      funnels.previous.claim?.views,
                    )}
                  />
                  <StatCard
                    label="Searches"
                    value={funnels.current.claim.totals.searches}
                    hint={pct(funnels.current.claim.viewToSearchRate)}
                    hintSuffix="of views"
                  />
                  <StatCard
                    label="Starts"
                    value={funnels.current.claim.totals.starts}
                    hint={pct(funnels.current.claim.viewToStartRate)}
                    hintSuffix="of views"
                  />
                  <StatCard
                    label="Submits"
                    value={funnels.current.claim.totals.submits}
                    hint={pct(funnels.current.claim.startToSubmitRate)}
                    hintSuffix="of starts"
                  />
                </div>
                <div className="mb-6 grid gap-3 sm:grid-cols-3">
                  <StatCard
                    label="Codes sent"
                    value={funnels.current.claim.totals.verifyCodeSent ?? 0}
                    hint={formatFunnelDelta(
                      funnels.current.claim.totals.verifyCodeSent ?? 0,
                      funnels.previous.claim?.verifyCodeSent,
                    )}
                  />
                  <StatCard
                    label="Codes verified"
                    value={funnels.current.claim.totals.verifyCodeVerified ?? 0}
                    hint={pct(funnels.current.claim.codeSentToVerifiedRate ?? null)}
                    hintSuffix="of codes sent"
                  />
                  <StatCard
                    label="Manual fallback"
                    value={
                      funnels.current.claim.totals.verifyManualFallback ?? 0
                    }
                    hint={formatFunnelDelta(
                      funnels.current.claim.totals.verifyManualFallback ?? 0,
                      funnels.previous.claim?.verifyManualFallback,
                    )}
                  />
                </div>
              </>
            ) : (
              <p className="mb-6 text-sm text-muted">
                Claim funnel table not available.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Door diagnoser (/diagnose/)
            </h3>
            {funnels.current.diagnose ? (
              <div className="mb-6 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Starts"
                  value={funnels.current.diagnose.totals.starts}
                  hint={formatFunnelDelta(
                    funnels.current.diagnose.totals.starts,
                    funnels.previous.diagnose?.starts,
                  )}
                />
                <StatCard
                  label="Completed"
                  value={funnels.current.diagnose.totals.completes}
                  hint={pct(funnels.current.diagnose.startToCompleteRate)}
                  hintSuffix="of starts"
                />
                <StatCard
                  label="Quote CTAs"
                  value={funnels.current.diagnose.totals.ctas}
                  hint={pct(funnels.current.diagnose.completeToCtaRate)}
                  hintSuffix="of completes"
                />
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">
                Diagnoser funnel table not available.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Cost estimator (/garage-door-cost-estimator/)
            </h3>
            {funnels.current.estimate ? (
              <div className="mb-6 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Starts"
                  value={funnels.current.estimate.totals.starts}
                  hint={formatFunnelDelta(
                    funnels.current.estimate.totals.starts,
                    funnels.previous.estimate?.starts,
                  )}
                />
                <StatCard
                  label="Estimates shown"
                  value={funnels.current.estimate.totals.completes}
                  hint={pct(funnels.current.estimate.startToCompleteRate)}
                  hintSuffix="of starts"
                />
                <StatCard
                  label="Quote CTAs"
                  value={funnels.current.estimate.totals.ctas}
                  hint={pct(funnels.current.estimate.completeToCtaRate)}
                  hintSuffix="of estimates"
                />
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">
                Estimator funnel table not available.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Repair or replace (/repair-or-replace/)
            </h3>
            {funnels.current.repairReplace ? (
              <div className="mb-6 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Starts"
                  value={funnels.current.repairReplace.totals.starts}
                  hint={formatFunnelDelta(
                    funnels.current.repairReplace.totals.starts,
                    funnels.previous.repairReplace?.starts,
                  )}
                />
                <StatCard
                  label="Completed"
                  value={funnels.current.repairReplace.totals.completes}
                  hint={pct(funnels.current.repairReplace.startToCompleteRate)}
                  hintSuffix="of starts"
                />
                <StatCard
                  label="Quote CTAs"
                  value={funnels.current.repairReplace.totals.ctas}
                  hint={pct(funnels.current.repairReplace.completeToCtaRate)}
                  hintSuffix="of completes"
                />
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">
                Repair-or-replace funnel table not available.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Opener error codes (/opener-error-codes/)
            </h3>
            {funnels.current.errorCodes ? (
              <div className="mb-6 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Views"
                  value={funnels.current.errorCodes.totals.views}
                  hint={formatFunnelDelta(
                    funnels.current.errorCodes.totals.views,
                    funnels.previous.errorCodes?.views,
                  )}
                />
                <StatCard
                  label="Code lookups"
                  value={funnels.current.errorCodes.totals.lookups}
                  hint={pct(funnels.current.errorCodes.viewToLookupRate)}
                  hintSuffix="of views"
                />
                <StatCard
                  label="Quote CTAs"
                  value={funnels.current.errorCodes.totals.ctas}
                  hint={pct(funnels.current.errorCodes.lookupToCtaRate)}
                  hintSuffix="of lookups"
                />
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">
                Error-codes funnel table not available — apply migration 0050.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              ZIP finder (/pros/?q=)
            </h3>
            {funnels.current.zipSearch ? (
              <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Searches"
                  value={funnels.current.zipSearch.totals.searches}
                  hint={formatFunnelDelta(
                    funnels.current.zipSearch.totals.searches,
                    funnels.previous.zipSearch?.searches,
                  )}
                />
                <StatCard
                  label="Results shown"
                  value={funnels.current.zipSearch.totals.results}
                  hint={pct(funnels.current.zipSearch.searchToResultsRate)}
                  hintSuffix="of searches"
                />
                <StatCard
                  label="No match"
                  value={funnels.current.zipSearch.totals.noMatch}
                  hint={pct(funnels.current.zipSearch.searchToNoMatchRate)}
                  hintSuffix="of searches"
                />
                <StatCard
                  label="Quote CTAs"
                  value={funnels.current.zipSearch.totals.ctas}
                  hint={pct(funnels.current.zipSearch.resultsToCtaRate)}
                  hintSuffix="of results"
                />
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">
                ZIP search funnel table not available — apply migration 0047.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Compare pros (/compare/)
            </h3>
            {funnels.current.compare ? (
              <div className="mb-6 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Adds"
                  value={funnels.current.compare.totals.adds}
                  hint={formatFunnelDelta(
                    funnels.current.compare.totals.adds,
                    funnels.previous.compare?.adds,
                  )}
                />
                <StatCard
                  label="Compare views"
                  value={funnels.current.compare.totals.views}
                  hint={pct(funnels.current.compare.addToViewRate)}
                  hintSuffix="of adds"
                />
                <StatCard
                  label="Quote submits"
                  value={funnels.current.compare.totals.submits}
                  hint={pct(funnels.current.compare.viewToSubmitRate)}
                  hintSuffix="of views"
                />
              </div>
            ) : (
              <p className="mb-6 text-sm text-muted">
                Compare funnel table not available.
              </p>
            )}

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Quote capture
            </h3>
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <StatCard
                label="Form views"
                value={funnels.current.quote.totals.views}
                hint={formatFunnelDelta(
                  funnels.current.quote.totals.views,
                  funnels.previous.quote.views,
                )}
              />
              <StatCard
                label="Starts"
                value={funnels.current.quote.totals.starts}
                hint={pct(
                  funnels.current.quote.totals.views > 0
                    ? funnels.current.quote.totals.starts /
                        funnels.current.quote.totals.views
                    : null,
                )}
                hintSuffix="of views"
              />
              <StatCard
                label="Submits"
                value={funnels.current.quote.totals.submits}
                hint={pct(
                  funnels.current.quote.totals.views > 0
                    ? funnels.current.quote.totals.submits /
                        funnels.current.quote.totals.views
                    : null,
                )}
                hintSuffix="of views"
              />
            </div>
            <div className="mb-6 overflow-x-auto rounded-2xl border border-border bg-white">
              <table className="w-full min-w-[480px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-border bg-bg">
                    <th className="px-4 py-3 font-extrabold text-navy">
                      Source
                    </th>
                    <th className="px-4 py-3 font-extrabold text-navy">
                      Views
                    </th>
                    <th className="px-4 py-3 font-extrabold text-navy">
                      Starts
                    </th>
                    <th className="px-4 py-3 font-extrabold text-navy">
                      Submits
                    </th>
                    <th className="px-4 py-3 font-extrabold text-navy">
                      View → submit
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {funnels.current.quote.bySource.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-muted">
                        No quote funnel events in this window.
                      </td>
                    </tr>
                  ) : (
                    funnels.current.quote.bySource.map((row) => (
                      <tr
                        key={row.sourcePage}
                        className="border-b border-border last:border-0"
                      >
                        <td className="px-4 py-3 font-semibold text-navy">
                          {sourceLabel(row.sourcePage)}
                        </td>
                        <td className="px-4 py-3 text-body-secondary">
                          {row.views}
                        </td>
                        <td className="px-4 py-3 text-body-secondary">
                          {row.starts}
                        </td>
                        <td className="px-4 py-3 text-body-secondary">
                          {row.submits}
                        </td>
                        <td className="px-4 py-3 font-bold text-navy">
                          {pct(row.viewToSubmitRate)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <h3 className="mb-2 text-[15px] font-extrabold text-navy">
              Review badge embeds
            </h3>
            {funnels.current.badge ? (
              <div className="mb-2 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Impressions"
                  value={funnels.current.badge.totals.impressions}
                  hint={formatFunnelDelta(
                    funnels.current.badge.totals.impressions,
                    funnels.previous.badge?.impressions,
                  )}
                />
                <StatCard
                  label="Clicks"
                  value={funnels.current.badge.totals.clicks}
                  hint={pct(funnels.current.badge.impressionToClickRate)}
                  hintSuffix="of impressions"
                />
                <StatCard
                  label="Companies with traffic"
                  value={funnels.current.badge.topCompanies.length}
                />
              </div>
            ) : (
              <p className="mb-2 text-sm text-muted">
                Badge stats table not available.
              </p>
            )}

            <h3 className="mb-2 mt-6 text-[15px] font-extrabold text-navy">
              Specials &amp; offers
            </h3>
            {funnels.current.offers ? (
              <div className="mb-2 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Offer views"
                  value={funnels.current.offers.totals.offer_views}
                  hint={formatFunnelDelta(
                    funnels.current.offers.totals.offer_views,
                    funnels.previous.offers?.offer_views,
                  )}
                />
                <StatCard
                  label="Offer quote clicks"
                  value={funnels.current.offers.totals.quote_clicks}
                  hint={pct(funnels.current.offers.viewToQuoteClickRate)}
                  hintSuffix="of views"
                />
                <StatCard
                  label="Companies with traffic"
                  value={funnels.current.offers.topCompanies.length}
                />
              </div>
            ) : (
              <p className="mb-2 text-sm text-muted">
                Offer stats table not available.
              </p>
            )}

            <h3 className="mb-2 mt-6 text-[15px] font-extrabold text-navy">
              Recent projects
            </h3>
            {report.projects ? (
              <div className="mb-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Projects submitted"
                  value={report.projects.current.submitted}
                  hint={formatFunnelDelta(
                    report.projects.current.submitted,
                    report.projects.previous.submitted,
                  )}
                />
                <StatCard
                  label="Projects approved"
                  value={report.projects.current.approved}
                  hint={formatFunnelDelta(
                    report.projects.current.approved,
                    report.projects.previous.approved,
                  )}
                />
                <StatCard
                  label="Pending review"
                  value={report.projects.current.pendingOpen}
                />
                <StatCard
                  label="Quote clicks (src=project)"
                  value={report.projects.quoteClicksFromProjects}
                  hint={formatFunnelDelta(
                    report.projects.quoteClicksFromProjects,
                    report.projects.previousQuoteClicksFromProjects,
                  )}
                />
              </div>
            ) : (
              <p className="mb-2 text-sm text-muted">
                Projects table not available.
              </p>
            )}
          </section>

          <section className="mb-8">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Supply side
            </h2>
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Companies claimed"
                value={supply.companiesClaimed}
              />
              <StatCard
                label="Companies unclaimed"
                value={supply.companiesUnclaimed}
              />
              <StatCard
                label="New claim requests"
                value={supply.newClaimRequests.current}
                hint={formatDelta(supply.newClaimRequests)}
                hintClassName={deltaTone(supply.newClaimRequests)}
              />
              <StatCard
                label="Claims approved"
                value={supply.claimsApproved.current}
                hint={formatDelta(supply.claimsApproved)}
                hintClassName={deltaTone(supply.claimsApproved)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Featured interest"
                value={supply.featuredInterest.current}
                hint={formatDelta(supply.featuredInterest)}
                hintClassName={deltaTone(supply.featuredInterest)}
              />
              <StatCard
                label="Featured active"
                value={supply.featuredSubscriptions.active}
              />
              <StatCard
                label="Featured past_due"
                value={supply.featuredSubscriptions.past_due}
              />
              <StatCard
                label="Featured canceled"
                value={supply.featuredSubscriptions.canceled}
                hint={
                  supply.featuredSubscriptions.other > 0
                    ? `${supply.featuredSubscriptions.other} other status`
                    : undefined
                }
              />
            </div>
          </section>

          <section className="mb-8">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Seasonal maintenance reminders
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Homeowner double opt-in list for spring / fall emails. Quote
              requests attributed via <code>src=reminder</code>.
            </p>
            {report.reminders ? (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard
                  label="Confirmed"
                  value={report.reminders.confirmed}
                />
                <StatCard label="Pending" value={report.reminders.pending} />
                <StatCard
                  label="Unsubscribed"
                  value={report.reminders.unsubscribed}
                />
                <StatCard
                  label="Reminder → quotes"
                  value={report.reminders.reminderQuoteRequests}
                  hint={`in last ${report.windowDays}d`}
                />
                <StatCard
                  label="Last send"
                  value={
                    report.reminders.lastSend
                      ? report.reminders.lastSend.seasonKey
                      : "—"
                  }
                  hint={
                    report.reminders.lastSend
                      ? `${report.reminders.lastSend.emailed} emailed · ${report.reminders.lastSend.sentAt.slice(0, 10)}`
                      : "No seasonal sends yet"
                  }
                />
              </div>
            ) : (
              <p className="mb-2 text-sm text-muted">
                {report.unavailable.includes("maintenance_reminders")
                  ? "Reminder tables not available (apply migration 0045)."
                  : "No reminder data yet."}
              </p>
            )}
          </section>

          <section className="mb-8">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Automatic review requests
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Post-won review emails scheduled ~3 days after a pro marks a lead
              won. Review links use <code>src=auto-review</code>; resulting
              reviews join on attributed lead routings.
            </p>
            {report.autoReview ? (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard
                  label="Scheduled"
                  value={report.autoReview.scheduled}
                  hint={`created in last ${report.windowDays}d`}
                />
                <StatCard
                  label="Sent"
                  value={report.autoReview.sent}
                  hint={`in last ${report.windowDays}d`}
                />
                <StatCard
                  label="Skipped"
                  value={report.autoReview.skipped}
                  hint={`in last ${report.windowDays}d`}
                />
                <StatCard
                  label="Cancelled"
                  value={report.autoReview.cancelled}
                  hint={`in last ${report.windowDays}d`}
                />
                <StatCard
                  label="Reviews resulting"
                  value={report.autoReview.reviewsResulting}
                  hint={`src=auto-review · ${report.windowDays}d`}
                />
              </div>
            ) : (
              <p className="mb-2 text-sm text-muted">
                {report.unavailable.includes("auto_review_requests")
                  ? "Auto review table not available (apply migration 0052)."
                  : "No automatic review data yet."}
              </p>
            )}
          </section>

          <section className="mb-8">
            <h2 className="mb-3 text-lg font-extrabold text-navy">
              Profile completeness
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Claimed-pro listing checklist score (0–100). Per-company detail also
              appears on approved rows in{" "}
              <Link href="/admin/claims/" className="font-semibold text-michigan-blue">
                Claims
              </Link>
              .
            </p>
            {report.completeness ? (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Claimed scored"
                    value={report.completeness.claimedScored}
                  />
                  <StatCard
                    label="Average score"
                    value={
                      report.completeness.averageScore == null
                        ? "—"
                        : `${report.completeness.averageScore}%`
                    }
                  />
                  <StatCard
                    label="Strong (≥80%)"
                    value={report.completeness.strongCount}
                  />
                  <StatCard
                    label="Complete (100%)"
                    value={report.completeness.completeCount}
                  />
                </div>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {report.completeness.buckets.map((bucket) => (
                    <StatCard
                      key={bucket.key}
                      label={bucket.label}
                      value={bucket.count}
                    />
                  ))}
                </div>
                {report.completeness.topMissing.length > 0 ? (
                  <SimpleTable
                    title="Most common missing items"
                    headers={["Item", "Claimed pros missing"]}
                    rows={report.completeness.topMissing.map((row) => [
                      row.label,
                      String(row.count),
                    ])}
                    empty="No missing items"
                  />
                ) : null}
                {report.completeness.lowest.length > 0 ? (
                  <div className="mt-4">
                    <SimpleTable
                      title="Lowest completeness (claimed)"
                      headers={["Company", "Score", "Summary"]}
                      rows={report.completeness.lowest.map((row) => [
                        row.slug,
                        `${row.score}%`,
                        row.summary,
                      ])}
                      empty="No claimed companies scored"
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <p className="mb-2 text-sm text-muted">
                {report.unavailable.includes("listing_completeness")
                  ? "Completeness distribution unavailable."
                  : "No claimed companies scored yet."}
              </p>
            )}
          </section>

          {report.unavailable.length > 0 ? (
            <p className="text-[13px] text-muted">
              Unavailable data sources: {report.unavailable.join(", ")}.
            </p>
          ) : (
            <p className="text-[13px] text-muted">
              Read-only aggregates from leads, lead_routings, claim_requests,
              featured_requests, companies, and the daily funnel / badge tables.
              City breakdown maps lead ZIP → directory city. CSV export is
              per-day lead counts by source_page.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function formatFunnelDelta(
  current: number,
  previous: number | null | undefined,
): string | undefined {
  if (previous == null) return undefined;
  return formatDelta({
    current,
    previous,
    delta: current - previous,
    pctChange: previous > 0 ? (current - previous) / previous : null,
  });
}

function sourceLabel(source: string): string {
  switch (source) {
    case "city":
      return "City hubs";
    case "city_service":
      return "City × service";
    case "company":
      return "Company listings";
    case "cost":
      return "Cost guides";
    case "service":
      return "Service pages";
    case "pros":
      return "Find Pros";
    case "zip":
      return "ZIP finder";
    case "home":
      return "Homepage";
    case "diagnose":
      return "Door diagnoser";
    case "estimator":
      return "Cost estimator";
    case "error-codes":
      return "Opener error codes";
    case "repair-replace":
      return "Repair or replace";
    case "compare":
      return "Compare pros";
    case "reminder":
      return "Seasonal reminders";
    default:
      return source || "Other";
  }
}

function StatCard({
  label,
  value,
  hint,
  hintSuffix,
  hintClassName,
}: {
  label: string;
  value: number | string;
  hint?: string;
  hintSuffix?: string;
  hintClassName?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-white px-5 py-4">
      <div className="text-[12px] font-extrabold uppercase tracking-[0.5px] text-faint">
        {label}
      </div>
      <div className="mt-1 text-[28px] font-extrabold tracking-[-0.5px] text-navy">
        {value}
      </div>
      {hint && hint !== "—" ? (
        <div className={`mt-0.5 text-[13px] ${hintClassName ?? "text-muted"}`}>
          {hint}
          {hintSuffix ? ` ${hintSuffix}` : ""}
        </div>
      ) : null}
    </div>
  );
}

function SimpleTable({
  title,
  headers,
  rows,
  empty,
}: {
  title: string;
  headers: string[];
  rows: string[][];
  empty: string;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-white">
      <div className="border-b border-border bg-bg px-4 py-3 text-[13px] font-extrabold text-navy">
        {title}
      </div>
      <table className="w-full border-collapse text-left text-[14px]">
        <thead>
          <tr className="border-b border-border">
            {headers.map((h) => (
              <th key={h} className="px-4 py-2.5 font-extrabold text-navy">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={headers.length}
                className="px-4 py-5 text-sm text-muted"
              >
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={row.join("|")}
                className="border-b border-border last:border-0"
              >
                {row.map((cell, i) => (
                  <td
                    key={`${cell}-${i}`}
                    className={
                      i === 0
                        ? "px-4 py-2.5 font-semibold text-navy"
                        : "px-4 py-2.5 text-body-secondary"
                    }
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
