"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CompanyProject } from "@/lib/company-projects";
import {
  MAX_DESCRIPTION_LEN,
  MAX_PROJECTS,
  MAX_TITLE_LEN,
  countsTowardProjectCap,
} from "@/lib/company-projects";

type FormState = {
  title: string;
  service: string;
  citySlug: string;
  description: string;
  completedOn: string;
};

const emptyForm = (): FormState => ({
  title: "",
  service: "",
  citySlug: "",
  description: "",
  completedOn: "",
});

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Pending review";
    case "approved":
      return "Live";
    case "rejected":
      return "Rejected";
    default:
      return status;
  }
}

export function ManageProjectsPanel({
  token,
  onApprovedProjectChange,
}: {
  token: string;
  /** Fires when ≥1 approved project presence changes (profile completeness). */
  onApprovedProjectChange?: (hasApprovedProject: boolean) => void;
}) {
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [cities, setCities] = useState<Array<{ slug: string; name: string }>>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [keepBeforeKey, setKeepBeforeKey] = useState<string | null>(null);
  const [keepAfterKey, setKeepAfterKey] = useState<string | null>(null);
  const [beforePreview, setBeforePreview] = useState<string | null>(null);
  const [afterPreview, setAfterPreview] = useState<string | null>(null);
  const [clearBefore, setClearBefore] = useState(false);
  const [clearAfter, setClearAfter] = useState(false);
  const [hasBeforeFile, setHasBeforeFile] = useState(false);
  const [hasAfterFile, setHasAfterFile] = useState(false);
  const beforeRef = useRef<HTMLInputElement>(null);
  const afterRef = useRef<HTMLInputElement>(null);

  const applyLoaded = useCallback(
    (data: {
      projects?: CompanyProject[];
      services?: string[];
      cities?: Array<{ slug: string; name: string }>;
    }) => {
      const next = data.projects ?? [];
      setProjects(next);
      if (data.services) setServices([...data.services]);
      if (data.cities) setCities(data.cities);
      onApprovedProjectChange?.(
        next.some((p) => p.status === "approved"),
      );
    },
    [onApprovedProjectChange],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/manage/${token}/projects/`);
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        projects?: CompanyProject[];
        services?: string[];
        cities?: Array<{ slug: string; name: string }>;
      };
      if (!res.ok) throw new Error(data.error || "Unable to load projects");
      applyLoaded(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load projects");
    } finally {
      setLoading(false);
    }
  }, [token, applyLoaded]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`/api/manage/${token}/projects/`, {
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          projects?: CompanyProject[];
          services?: string[];
          cities?: Array<{ slug: string; name: string }>;
        };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Unable to load projects");
        applyLoaded(data);
      } catch (err) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setError(
          err instanceof Error ? err.message : "Unable to load projects",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [token, applyLoaded]);

  const cappedCount = projects.filter((p) => countsTowardProjectCap(p)).length;
  const canCreate = cappedCount < MAX_PROJECTS;

  const resetForm = () => {
    setForm(emptyForm());
    setEditingId(null);
    setKeepBeforeKey(null);
    setKeepAfterKey(null);
    setBeforePreview(null);
    setAfterPreview(null);
    setClearBefore(false);
    setClearAfter(false);
    setHasBeforeFile(false);
    setHasAfterFile(false);
    if (beforeRef.current) beforeRef.current.value = "";
    if (afterRef.current) afterRef.current.value = "";
  };

  const startCreate = () => {
    resetForm();
    setShowForm(true);
    setNote("");
    setError("");
  };

  const startEdit = (project: CompanyProject) => {
    setEditingId(project.id);
    setShowForm(true);
    setForm({
      title: project.title,
      service: project.service,
      citySlug: project.citySlug,
      description: project.description,
      completedOn: project.completedOn,
    });
    setKeepBeforeKey(project.beforeKey);
    setKeepAfterKey(project.afterKey);
    setBeforePreview(project.beforeUrl);
    setAfterPreview(project.afterUrl);
    setClearBefore(false);
    setClearAfter(false);
    setHasBeforeFile(false);
    setHasAfterFile(false);
    if (beforeRef.current) beforeRef.current.value = "";
    if (afterRef.current) afterRef.current.value = "";
    setNote("");
    setError("");
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const body = new FormData();
      body.set("action", editingId ? "update" : "create");
      if (editingId) body.set("id", String(editingId));
      body.set("title", form.title);
      body.set("service", form.service);
      body.set("citySlug", form.citySlug);
      body.set("description", form.description);
      body.set("completedOn", form.completedOn);

      const beforeFile = beforeRef.current?.files?.[0];
      const afterFile = afterRef.current?.files?.[0];
      if (beforeFile) body.set("before", beforeFile);
      if (afterFile) body.set("after", afterFile);
      if (keepBeforeKey && !beforeFile && !clearBefore) {
        body.set("keepBeforeKey", keepBeforeKey);
      }
      if (keepAfterKey && !afterFile && !clearAfter) {
        body.set("keepAfterKey", keepAfterKey);
      }
      if (clearBefore && !beforeFile) body.set("clearBefore", "1");
      if (clearAfter && !afterFile) body.set("clearAfter", "1");

      const res = await fetch(`/api/manage/${token}/projects/`, {
        method: "POST",
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Unable to save project");
      setNote(data.message || "Project saved.");
      setShowForm(false);
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save project");
    } finally {
      setBusy(false);
    }
  };

  const deleteProject = async (id: number) => {
    if (
      !window.confirm(
        "Delete this project? Photos are removed and it leaves your public page immediately.",
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      const res = await fetch(`/api/manage/${token}/projects/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Unable to delete project");
      setNote(data.message || "Project deleted.");
      if (editingId === id) {
        setShowForm(false);
        resetForm();
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete project");
    } finally {
      setBusy(false);
    }
  };

  const moveProject = async (id: number, direction: -1 | 1) => {
    const index = projects.findIndex((p) => p.id === id);
    if (index < 0) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= projects.length) return;
    const next = projects.slice();
    const [item] = next.splice(index, 1);
    next.splice(nextIndex, 0, item!);
    setProjects(next);
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/manage/${token}/projects/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder",
          ids: next.map((p) => p.id),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to reorder");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reorder");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const hasPhotoReady =
    hasBeforeFile ||
    hasAfterFile ||
    (Boolean(keepBeforeKey) && !clearBefore) ||
    (Boolean(keepAfterKey) && !clearAfter);

  return (
    <div
      id="projects"
      className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
    >
      <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
        Recent projects
      </div>
      <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
        Show homeowners up to {MAX_PROJECTS} recent jobs with optional
        before/after photos. New and edited projects are reviewed before they
        appear on your public page.
      </p>

      {loading ? (
        <p className="m-0 text-[13.5px] text-muted">Loading projects…</p>
      ) : (
        <div className="grid gap-3">
          {projects.length === 0 ? (
            <p className="m-0 text-[13.5px] text-muted">
              No projects yet. Add a short title, service, city, and 1–2 photos
              from a real job.
            </p>
          ) : (
            projects.map((project, index) => (
              <div
                key={project.id}
                className="rounded-[10px] border border-border bg-white px-3.5 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-extrabold text-navy">
                      {project.title}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[12px] font-semibold text-muted">
                      <span>{statusLabel(project.status)}</span>
                      <span>·</span>
                      <span>{project.service}</span>
                      <span>·</span>
                      <span>{project.cityName}</span>
                      {project.completedOn ? (
                        <>
                          <span>·</span>
                          <span>{project.completedOn}</span>
                        </>
                      ) : null}
                    </div>
                    {(project.beforeUrl || project.afterUrl) && (
                      <div className="mt-2 flex gap-2">
                        {project.beforeUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={project.beforeUrl}
                            alt=""
                            className="size-14 rounded-[8px] object-cover"
                          />
                        ) : null}
                        {project.afterUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={project.afterUrl}
                            alt=""
                            className="size-14 rounded-[8px] object-cover"
                          />
                        ) : null}
                      </div>
                    )}
                    {project.reviewNotes && project.status === "rejected" ? (
                      <p className="mt-2 mb-0 text-[12.5px] font-semibold text-[#B42318]">
                        Review note: {project.reviewNotes}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-outline !py-1.5 !px-3 !text-[12.5px]"
                      disabled={busy || index === 0}
                      onClick={() => void moveProject(project.id, -1)}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      className="btn-outline !py-1.5 !px-3 !text-[12.5px]"
                      disabled={busy || index === projects.length - 1}
                      onClick={() => void moveProject(project.id, 1)}
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      className="btn-outline !py-1.5 !px-3 !text-[12.5px]"
                      disabled={busy}
                      onClick={() => startEdit(project)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-outline !py-1.5 !px-3 !text-[12.5px]"
                      disabled={busy}
                      onClick={() => void deleteProject(project.id)}
                    >
                      Delete
                    </button>
                  </div>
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
            ? "Add a project"
            : `Limit reached (${MAX_PROJECTS} projects)`}
        </button>
      ) : (
        <div className="mt-4 rounded-[10px] border border-border bg-white px-3.5 py-3.5">
          <div className="mb-3 text-[13px] font-extrabold text-navy">
            {editingId ? "Edit project" : "New project"}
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
              placeholder="Spring replacement in Royal Oak"
            />
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              Service
            </span>
            <select
              className="field-input"
              value={form.service}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, service: e.target.value }))
              }
            >
              <option value="">Select a service</option>
              {services.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </select>
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              City
            </span>
            <select
              className="field-input"
              value={form.citySlug}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, citySlug: e.target.value }))
              }
            >
              <option value="">Select a city</option>
              {cities.map((city) => (
                <option key={city.slug} value={city.slug}>
                  {city.name}
                </option>
              ))}
            </select>
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              Description (optional)
            </span>
            <textarea
              className="field-input min-h-[72px]"
              value={form.description}
              maxLength={MAX_DESCRIPTION_LEN}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="What you fixed or installed…"
            />
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-[12.5px] font-bold text-navy">
              Project date (optional)
            </span>
            <input
              type="date"
              className="field-input"
              value={form.completedOn}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, completedOn: e.target.value }))
              }
            />
          </label>

          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-[12.5px] font-bold text-navy">
                Before photo (optional)
              </div>
              {beforePreview && !clearBefore ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={beforePreview}
                  alt=""
                  className="mb-2 aspect-[4/3] w-full rounded-[8px] object-cover"
                />
              ) : null}
              <input
                ref={beforeRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block w-full text-[12.5px]"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setClearBefore(false);
                  setHasBeforeFile(Boolean(file));
                  if (file) {
                    setBeforePreview(URL.createObjectURL(file));
                  }
                }}
              />
              {(keepBeforeKey || hasBeforeFile) && !clearBefore ? (
                <button
                  type="button"
                  className="mt-2 text-[12.5px] font-semibold text-[#B42318]"
                  onClick={() => {
                    setClearBefore(true);
                    setBeforePreview(null);
                    setKeepBeforeKey(null);
                    setHasBeforeFile(false);
                    if (beforeRef.current) beforeRef.current.value = "";
                  }}
                >
                  Remove before photo
                </button>
              ) : null}
            </div>
            <div>
              <div className="mb-1 text-[12.5px] font-bold text-navy">
                After / main photo
              </div>
              {afterPreview && !clearAfter ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={afterPreview}
                  alt=""
                  className="mb-2 aspect-[4/3] w-full rounded-[8px] object-cover"
                />
              ) : null}
              <input
                ref={afterRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block w-full text-[12.5px]"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setClearAfter(false);
                  setHasAfterFile(Boolean(file));
                  if (file) {
                    setAfterPreview(URL.createObjectURL(file));
                  }
                }}
              />
              {(keepAfterKey || hasAfterFile) && !clearAfter ? (
                <button
                  type="button"
                  className="mt-2 text-[12.5px] font-semibold text-[#B42318]"
                  onClick={() => {
                    setClearAfter(true);
                    setAfterPreview(null);
                    setKeepAfterKey(null);
                    setHasAfterFile(false);
                    if (afterRef.current) afterRef.current.value = "";
                  }}
                >
                  Remove after photo
                </button>
              ) : null}
            </div>
          </div>
          <p className="mt-0 mb-3 text-[12px] text-muted">
            JPEG, PNG, or WebP · max 1.5MB each · at least one photo required
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary !py-2.5 !px-4 !text-[13.5px]"
              disabled={
                busy ||
                !form.title.trim() ||
                !form.service ||
                !form.citySlug ||
                !hasPhotoReady
              }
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
                resetForm();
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
