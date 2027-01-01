"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { CompanyProject } from "@/lib/company-projects";

type ProjectRow = CompanyProject & {
  companyName: string | null;
};

type FilterTab = "open" | "done" | "all";

const OPEN_STATUSES = new Set(["pending"]);
const DONE_STATUSES = new Set(["approved", "rejected"]);

export function AdminProjectsClient({
  initiallyAuthed,
}: {
  initiallyAuthed: boolean;
}) {
  const [authed, setAuthed] = useState(initiallyAuthed);
  const [token, setToken] = useState("");
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(initiallyAuthed);
  const [loginBusy, setLoginBusy] = useState(false);
  const [filter, setFilter] = useState<FilterTab>("open");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<number, string>>({});

  const loadProjects = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/projects");
      if (res.status === 401) {
        setAuthed(false);
        setProjects([]);
        return;
      }
      if (!res.ok) throw new Error("Unable to load projects");
      const data = (await res.json()) as { projects: ProjectRow[] };
      setProjects(data.projects ?? []);
      setAuthed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load projects");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initiallyAuthed) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/projects");
        if (cancelled) return;
        if (res.status === 401) {
          setAuthed(false);
          setProjects([]);
          return;
        }
        if (!res.ok) throw new Error("Unable to load projects");
        const data = (await res.json()) as { projects: ProjectRow[] };
        if (cancelled) return;
        setProjects(data.projects ?? []);
        setAuthed(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load projects",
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
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoginBusy(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/session", { method: "DELETE" });
    setAuthed(false);
    setProjects([]);
  };

  const setStatus = async (
    id: number,
    status: "pending" | "approved" | "rejected",
  ) => {
    setBusyId(id);
    setError("");
    try {
      const body: {
        id: number;
        status: string;
        review_notes?: string;
      } = { id, status };
      if (status === "rejected") {
        const notes = (rejectNotes[id] ?? "").trim();
        if (!notes) {
          throw new Error("Add a short rejection reason first");
        }
        body.review_notes = notes;
      }
      const res = await fetch("/api/admin/projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to update project");
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update project");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    if (filter === "open") {
      return projects.filter((p) => OPEN_STATUSES.has(p.status));
    }
    if (filter === "done") {
      return projects.filter((p) => DONE_STATUSES.has(p.status));
    }
    return projects;
  }, [projects, filter]);

  const openCount = projects.filter((p) => OPEN_STATUSES.has(p.status)).length;
  const doneCount = projects.filter((p) => DONE_STATUSES.has(p.status)).length;

  if (!authed) {
    return (
      <div className="container-site max-w-md py-16">
        <h1 className="mb-2 text-2xl font-extrabold text-navy">
          Admin · Projects
        </h1>
        <p className="mb-5 text-sm text-muted">
          Enter the admin token to continue.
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

  return (
    <div className="container-site py-10 pb-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
            Admin
          </div>
          <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
            Recent projects
          </h1>
          <p className="mt-2 m-0 text-sm text-muted">
            Newest first · {filtered.length} shown
            {filter !== "all" ? ` (${projects.length} total)` : ""}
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
            href="/admin/offers/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Offers
          </Link>
          <Link
            href="/admin/listing-edits/"
            className="btn-outline !py-2.5 !px-4 inline-flex items-center"
          >
            Listing edits
          </Link>
          <button
            type="button"
            className="btn-outline !py-2.5 !px-4"
            onClick={() => void loadProjects()}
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
            { id: "all", label: `All (${projects.length})` },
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
        <p className="text-sm text-muted">No projects in this view.</p>
      ) : (
        <div className="grid gap-4">
          {filtered.map((project) => (
            <div
              key={project.id}
              className="rounded-[14px] border border-border bg-white p-5"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[12px] font-bold uppercase tracking-[0.5px] text-faint">
                    #{project.id} · {project.status}
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-navy">
                    {project.companyName || project.companySlug}
                  </div>
                  <div className="mt-0.5 text-[13px] text-muted">
                    <Link
                      href={`/companies/${project.companySlug}/`}
                      className="font-semibold text-michigan-blue hover:underline"
                    >
                      /companies/{project.companySlug}/
                    </Link>
                    {" · "}
                    submitted {project.createdAt}
                    {project.reviewedAt
                      ? ` · reviewed ${project.reviewedAt}`
                      : ""}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {project.status === "pending" ? (
                    <>
                      <button
                        type="button"
                        className="btn-primary !py-2 !px-3.5 !text-[13px]"
                        disabled={busyId === project.id}
                        onClick={() => void setStatus(project.id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn-outline !py-2 !px-3.5 !text-[13px]"
                        disabled={busyId === project.id}
                        onClick={() => void setStatus(project.id, "rejected")}
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn-outline !py-2 !px-3.5 !text-[13px]"
                      disabled={busyId === project.id}
                      onClick={() => void setStatus(project.id, "pending")}
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              {project.status === "pending" ? (
                <label className="mb-3 block">
                  <span className="mb-1 block text-[12px] font-bold text-muted">
                    Rejection reason (required to reject)
                  </span>
                  <input
                    className="field-input"
                    value={rejectNotes[project.id] ?? ""}
                    onChange={(e) =>
                      setRejectNotes((prev) => ({
                        ...prev,
                        [project.id]: e.target.value,
                      }))
                    }
                    placeholder="e.g. Photos look unrelated to garage door work"
                  />
                </label>
              ) : null}

              <div className="rounded-[10px] border border-border bg-bg px-3.5 py-3">
                <div className="text-[16px] font-extrabold text-navy">
                  {project.title}
                </div>
                <p className="mt-1 mb-0 text-[13px] font-semibold text-muted">
                  {project.service} · {project.cityName}
                  {project.completedOn ? ` · ${project.completedOn}` : ""}
                </p>
                {project.description ? (
                  <p className="mt-1.5 mb-0 text-[14px] leading-[1.5] text-body-secondary">
                    {project.description}
                  </p>
                ) : null}
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {project.beforeUrl ? (
                    <div>
                      <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.5px] text-faint">
                        Before
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={project.beforeUrl}
                        alt={`${project.title} before`}
                        className="aspect-[4/3] w-full rounded-[8px] object-cover"
                      />
                    </div>
                  ) : null}
                  {project.afterUrl ? (
                    <div>
                      <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.5px] text-faint">
                        {project.beforeUrl ? "After" : "Photo"}
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={project.afterUrl}
                        alt={`${project.title} after`}
                        className="aspect-[4/3] w-full rounded-[8px] object-cover"
                      />
                    </div>
                  ) : null}
                </div>
                {project.reviewNotes ? (
                  <p className="mt-2 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                    Notes: {project.reviewNotes}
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
