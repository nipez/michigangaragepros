/**
 * Claimed-company recent projects gallery.
 * Owner-authored from /manage/<token>/; admin-moderated before public.
 * Photos reuse company-media R2 validation (kind "project").
 */

import type { D1Database } from "@cloudflare/workers-types";
import { CITIES, getCityBySlug } from "@/data/cities";
import {
  isValidMediaKey,
  mediaPublicPath,
  type MediaKind,
} from "@/lib/company-media";
import { MANAGE_SERVICE_OPTIONS } from "@/lib/listing-manage";
import {
  clientIpFromRequest,
  hashRecoverIp,
} from "@/lib/manage-recover";

export const MAX_PROJECTS = 12;
export const MAX_TITLE_LEN = 80;
export const MAX_DESCRIPTION_LEN = 400;
export const MAX_SERVICE_LEN = 80;

export const RATE_LIMIT_WINDOW_HOURS = 1;
export const RATE_LIMIT_PER_COMPANY = 30;
export const RATE_LIMIT_PER_IP = 60;

export const PROJECT_STATUSES = ["pending", "approved", "rejected"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_SERVICE_OPTIONS = [
  ...(MANAGE_SERVICE_OPTIONS as readonly string[]),
  "Broken Spring",
  "Garage Door Opener",
  "Other",
] as const;

export type ProjectFields = {
  title: string;
  service: string;
  citySlug: string;
  cityName: string;
  description: string;
  /** Optional completed date YYYY-MM-DD. */
  completedOn: string;
  beforeKey: string | null;
  afterKey: string | null;
};

export type CompanyProject = ProjectFields & {
  id: number;
  companySlug: string;
  sortOrder: number;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  reviewNotes: string | null;
  beforeUrl: string | null;
  afterUrl: string | null;
};

/** Public gallery card — no moderation internals. */
export type PublicProject = {
  id: number;
  companySlug: string;
  title: string;
  service: string;
  citySlug: string;
  cityName: string;
  description: string;
  completedOn: string | null;
  beforeUrl: string | null;
  afterUrl: string | null;
};

type ProjectRow = {
  id: number;
  company_slug: string;
  title: string;
  service: string;
  city_slug: string;
  city_name: string;
  description: string | null;
  completed_on: string | null;
  before_key: string | null;
  after_key: string | null;
  sort_order: number;
  status: string;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
};

export function isProjectStatus(value: string): value is ProjectStatus {
  return (PROJECT_STATUSES as readonly string[]).includes(value);
}

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function isValidCompletedOn(value: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isAllowedProjectService(service: string): boolean {
  const trimmed = collapseWhitespace(service);
  if (!trimmed || trimmed.length > MAX_SERVICE_LEN) return false;
  const lower = trimmed.toLowerCase();
  if (
    (PROJECT_SERVICE_OPTIONS as readonly string[]).some(
      (opt) => opt.toLowerCase() === lower,
    )
  ) {
    return true;
  }
  // Allow any service already on the company's manage list (custom entries).
  return trimmed.length >= 2;
}

export function resolveProjectCity(
  citySlugRaw: string,
): { citySlug: string; cityName: string } | null {
  const slug = citySlugRaw.trim().toLowerCase();
  if (!slug) return null;
  const city = getCityBySlug(slug);
  if (!city) return null;
  return { citySlug: city.slug, cityName: city.name };
}

export function projectCityOptions(): Array<{ slug: string; name: string }> {
  return CITIES.map((c) => ({ slug: c.slug, name: c.name }));
}

function mediaUrlFromKey(key: string | null | undefined): string | null {
  const trimmed = key?.trim() || null;
  if (!trimmed || !isValidMediaKey(trimmed)) return null;
  if (!trimmed.includes("/project-")) return null;
  return mediaPublicPath(trimmed);
}

export function isProjectMediaKeyForSlug(
  key: string | null | undefined,
  companySlug: string,
): boolean {
  const trimmed = key?.trim() || "";
  if (!trimmed || !isValidMediaKey(trimmed)) return false;
  const safeSlug = companySlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return (
    trimmed.startsWith(`companies/${safeSlug}/project-`) &&
    /\/project-[a-f0-9]{16}\.(jpg|png|webp)$/.test(trimmed)
  );
}

export function normalizeProjectFields(
  input: Partial<ProjectFields> | Record<string, unknown>,
): ProjectFields {
  const title =
    typeof input.title === "string" ? collapseWhitespace(input.title) : "";
  const service =
    typeof input.service === "string"
      ? collapseWhitespace(input.service)
      : "";
  const citySlugRaw =
    typeof (input as ProjectFields).citySlug === "string"
      ? (input as ProjectFields).citySlug
      : typeof (input as { city_slug?: unknown }).city_slug === "string"
        ? (input as { city_slug: string }).city_slug
        : "";
  const resolved = resolveProjectCity(citySlugRaw);
  const description =
    typeof input.description === "string"
      ? collapseWhitespace(input.description)
      : "";
  const completedRaw =
    typeof (input as ProjectFields).completedOn === "string"
      ? (input as ProjectFields).completedOn
      : typeof (input as { completed_on?: unknown }).completed_on === "string"
        ? (input as { completed_on: string }).completed_on
        : "";
  const completedOn = completedRaw.trim().slice(0, 10);

  const beforeKeyRaw =
    typeof (input as ProjectFields).beforeKey === "string"
      ? (input as ProjectFields).beforeKey
      : typeof (input as { before_key?: unknown }).before_key === "string"
        ? (input as { before_key: string }).before_key
        : null;
  const afterKeyRaw =
    typeof (input as ProjectFields).afterKey === "string"
      ? (input as ProjectFields).afterKey
      : typeof (input as { after_key?: unknown }).after_key === "string"
        ? (input as { after_key: string }).after_key
        : null;

  return {
    title,
    service,
    citySlug: resolved?.citySlug ?? citySlugRaw.trim().toLowerCase(),
    cityName: resolved?.cityName ?? "",
    description,
    completedOn,
    beforeKey: beforeKeyRaw?.trim() || null,
    afterKey: afterKeyRaw?.trim() || null,
  };
}

/**
 * Validate project fields. Pass companySlug so photo keys can be scoped.
 * `requirePhotos` defaults true for create; updates may keep existing keys.
 */
export function validateProjectFields(
  fields: ProjectFields,
  companySlug: string,
  options: { requirePhotos?: boolean } = {},
): string | null {
  const requirePhotos = options.requirePhotos !== false;
  if (!fields.title) return "A short project title is required";
  if (fields.title.length > MAX_TITLE_LEN) {
    return `Title must be ${MAX_TITLE_LEN} characters or fewer`;
  }
  if (!fields.service) return "Choose a service type";
  if (!isAllowedProjectService(fields.service)) {
    return "Choose a valid service type";
  }
  if (fields.service.length > MAX_SERVICE_LEN) {
    return `Service must be ${MAX_SERVICE_LEN} characters or fewer`;
  }
  if (!fields.citySlug || !resolveProjectCity(fields.citySlug)) {
    return "Choose a Michigan city from the list";
  }
  if (fields.description.length > MAX_DESCRIPTION_LEN) {
    return `Description must be ${MAX_DESCRIPTION_LEN} characters or fewer`;
  }
  if (fields.completedOn && !isValidCompletedOn(fields.completedOn)) {
    return "Choose a valid project date";
  }
  if (fields.completedOn) {
    const today = new Date().toISOString().slice(0, 10);
    if (fields.completedOn > today) {
      return "Project date cannot be in the future";
    }
  }

  const before = fields.beforeKey;
  const after = fields.afterKey;
  if (before && !isProjectMediaKeyForSlug(before, companySlug)) {
    return "Before photo is invalid — upload again";
  }
  if (after && !isProjectMediaKeyForSlug(after, companySlug)) {
    return "After photo is invalid — upload again";
  }
  if (requirePhotos && !before && !after) {
    return "Add at least one project photo";
  }
  return null;
}

export function countsTowardProjectCap(
  project: Pick<CompanyProject, "status">,
): boolean {
  return project.status === "pending" || project.status === "approved";
}

export function rowToProject(row: ProjectRow): CompanyProject {
  const beforeKey = row.before_key?.trim() || null;
  const afterKey = row.after_key?.trim() || null;
  return {
    id: row.id,
    companySlug: row.company_slug,
    title: row.title,
    service: row.service,
    citySlug: row.city_slug,
    cityName: row.city_name,
    description: row.description?.trim() || "",
    completedOn: row.completed_on?.trim() || "",
    beforeKey,
    afterKey,
    beforeUrl: mediaUrlFromKey(beforeKey),
    afterUrl: mediaUrlFromKey(afterKey),
    sortOrder: Number(row.sort_order) || 0,
    status: isProjectStatus(row.status) ? row.status : "pending",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewedAt: row.reviewed_at,
    reviewNotes: row.review_notes,
  };
}

export function toPublicProject(project: CompanyProject): PublicProject {
  return {
    id: project.id,
    companySlug: project.companySlug,
    title: project.title,
    service: project.service,
    citySlug: project.citySlug,
    cityName: project.cityName,
    description: project.description,
    completedOn: project.completedOn || null,
    beforeUrl: project.beforeUrl,
    afterUrl: project.afterUrl,
  };
}

const PROJECT_SELECT = `SELECT id, company_slug, title, service, city_slug, city_name,
       description, completed_on, before_key, after_key, sort_order,
       status, created_at, updated_at, reviewed_at, review_notes
 FROM company_projects`;

export async function listCompanyProjects(
  db: D1Database,
  companySlug: string,
): Promise<CompanyProject[]> {
  const slug = companySlug.trim();
  if (!slug) return [];
  const { results } = await db
    .prepare(
      `${PROJECT_SELECT}
       WHERE company_slug = ?
       ORDER BY sort_order ASC, datetime(created_at) DESC
       LIMIT 50`,
    )
    .bind(slug)
    .all<ProjectRow>();
  return (results ?? []).map(rowToProject);
}

export async function getProjectById(
  db: D1Database,
  id: number,
): Promise<CompanyProject | null> {
  if (!id) return null;
  const row = await db
    .prepare(`${PROJECT_SELECT} WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<ProjectRow>();
  return row ? rowToProject(row) : null;
}

export async function countCappedProjects(
  db: D1Database,
  companySlug: string,
  excludeId?: number,
): Promise<number> {
  const projects = await listCompanyProjects(db, companySlug);
  return projects.filter(
    (p) =>
      (excludeId == null || p.id !== excludeId) && countsTowardProjectCap(p),
  ).length;
}

export async function listPublicProjectsForSlug(
  db: D1Database,
  companySlug: string,
): Promise<PublicProject[]> {
  const slug = companySlug.trim();
  if (!slug) return [];
  const { results } = await db
    .prepare(
      `${PROJECT_SELECT}
       WHERE company_slug = ?
         AND status = 'approved'
         AND (before_key IS NOT NULL OR after_key IS NOT NULL)
       ORDER BY sort_order ASC, datetime(updated_at) DESC
       LIMIT ${MAX_PROJECTS}`,
    )
    .bind(slug)
    .all<ProjectRow>();
  return (results ?? []).map((row) => toPublicProject(rowToProject(row)));
}

export async function createCompanyProject(
  db: D1Database,
  companySlug: string,
  fields: ProjectFields,
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const slug = companySlug.trim();
  if (!slug) return { ok: false, error: "Company not found" };

  const normalized = normalizeProjectFields(fields);
  const city = resolveProjectCity(normalized.citySlug);
  if (city) {
    normalized.citySlug = city.citySlug;
    normalized.cityName = city.cityName;
  }
  const error = validateProjectFields(normalized, slug, { requirePhotos: true });
  if (error) return { ok: false, error };

  const active = await countCappedProjects(db, slug);
  if (active >= MAX_PROJECTS) {
    return {
      ok: false,
      error: `You can have up to ${MAX_PROJECTS} projects. Delete one before adding another.`,
    };
  }

  const maxOrder = await db
    .prepare(
      `SELECT COALESCE(MAX(sort_order), -1) AS n
       FROM company_projects WHERE company_slug = ?`,
    )
    .bind(slug)
    .first<{ n: number }>();
  const sortOrder = (Number(maxOrder?.n) || -1) + 1;

  const result = await db
    .prepare(
      `INSERT INTO company_projects (
         company_slug, title, service, city_slug, city_name, description,
         completed_on, before_key, after_key, sort_order, status, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'))`,
    )
    .bind(
      slug,
      normalized.title,
      normalized.service,
      normalized.citySlug,
      normalized.cityName,
      normalized.description || null,
      normalized.completedOn || null,
      normalized.beforeKey,
      normalized.afterKey,
      sortOrder,
    )
    .run();

  const id = result.meta.last_row_id;
  if (id == null) return { ok: false, error: "Unable to create project" };
  return { ok: true, id: Number(id) };
}

export type ProjectUpdateInput = Omit<ProjectFields, "beforeKey" | "afterKey"> & {
  /** undefined = keep existing; null = clear; string = replace */
  beforeKey?: string | null;
  afterKey?: string | null;
};

export async function updateCompanyProject(
  db: D1Database,
  companySlug: string,
  projectId: number,
  fields: ProjectUpdateInput,
): Promise<
  | { ok: true; previousKeys: string[] }
  | { ok: false; error: string }
> {
  const slug = companySlug.trim();
  const existing = await getProjectById(db, projectId);
  if (!existing || existing.companySlug !== slug) {
    return { ok: false, error: "Project not found" };
  }

  const normalized = normalizeProjectFields(fields);
  normalized.beforeKey =
    fields.beforeKey === undefined ? existing.beforeKey : fields.beforeKey;
  normalized.afterKey =
    fields.afterKey === undefined ? existing.afterKey : fields.afterKey;

  const city = resolveProjectCity(normalized.citySlug);
  if (city) {
    normalized.citySlug = city.citySlug;
    normalized.cityName = city.cityName;
  }

  const error = validateProjectFields(normalized, slug, { requirePhotos: true });
  if (error) return { ok: false, error };

  const previousKeys = [existing.beforeKey, existing.afterKey].filter(
    (k): k is string => Boolean(k),
  );

  await db
    .prepare(
      `UPDATE company_projects
       SET title = ?,
           service = ?,
           city_slug = ?,
           city_name = ?,
           description = ?,
           completed_on = ?,
           before_key = ?,
           after_key = ?,
           status = 'pending',
           updated_at = datetime('now'),
           reviewed_at = NULL,
           review_notes = NULL
       WHERE id = ? AND company_slug = ?`,
    )
    .bind(
      normalized.title,
      normalized.service,
      normalized.citySlug,
      normalized.cityName,
      normalized.description || null,
      normalized.completedOn || null,
      normalized.beforeKey,
      normalized.afterKey,
      projectId,
      slug,
    )
    .run();

  const nextKeys = new Set(
    [normalized.beforeKey, normalized.afterKey].filter(Boolean) as string[],
  );
  return {
    ok: true,
    previousKeys: previousKeys.filter((k) => !nextKeys.has(k)),
  };
}

export async function deleteCompanyProject(
  db: D1Database,
  companySlug: string,
  projectId: number,
): Promise<
  | { ok: true; deletedKeys: string[] }
  | { ok: false; error: string }
> {
  const slug = companySlug.trim();
  const existing = await getProjectById(db, projectId);
  if (!existing || existing.companySlug !== slug) {
    return { ok: false, error: "Project not found" };
  }

  await db
    .prepare(`DELETE FROM company_projects WHERE id = ? AND company_slug = ?`)
    .bind(projectId, slug)
    .run();

  return {
    ok: true,
    deletedKeys: [existing.beforeKey, existing.afterKey].filter(
      (k): k is string => Boolean(k),
    ),
  };
}

export async function reorderCompanyProjects(
  db: D1Database,
  companySlug: string,
  orderedIds: number[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const slug = companySlug.trim();
  if (!slug) return { ok: false, error: "Company not found" };
  const ids = orderedIds
    .map((n) => Math.floor(Number(n)))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (ids.length === 0) return { ok: false, error: "Project order is required" };
  if (new Set(ids).size !== ids.length) {
    return { ok: false, error: "Duplicate project ids in order" };
  }

  const existing = await listCompanyProjects(db, slug);
  const existingIds = new Set(existing.map((p) => p.id));
  if (ids.length !== existing.length || ids.some((id) => !existingIds.has(id))) {
    return { ok: false, error: "Order must include every project exactly once" };
  }

  const stmts = ids.map((id, index) =>
    db
      .prepare(
        `UPDATE company_projects
         SET sort_order = ?, updated_at = datetime('now')
         WHERE id = ? AND company_slug = ?`,
      )
      .bind(index, id, slug),
  );
  await db.batch(stmts);
  return { ok: true };
}

export async function setProjectReviewStatus(
  db: D1Database,
  projectId: number,
  status: ProjectStatus,
  reviewNotes?: string | null,
): Promise<{ ok: true; project: CompanyProject } | { ok: false; error: string }> {
  const existing = await getProjectById(db, projectId);
  if (!existing) return { ok: false, error: "Project not found" };

  if (status === "approved") {
    if (!existing.beforeKey && !existing.afterKey) {
      return { ok: false, error: "Cannot approve a project with no photos" };
    }
    const active = await countCappedProjects(
      db,
      existing.companySlug,
      existing.id,
    );
    if (active >= MAX_PROJECTS && existing.status === "rejected") {
      return {
        ok: false,
        error: `Company already has ${MAX_PROJECTS} live/pending projects`,
      };
    }
  }

  const setReviewed = status === "approved" || status === "rejected";
  const notes =
    typeof reviewNotes === "string"
      ? reviewNotes.trim() || null
      : reviewNotes === null
        ? null
        : undefined;

  if (notes !== undefined) {
    await db
      .prepare(
        setReviewed
          ? `UPDATE company_projects
             SET status = ?, reviewed_at = datetime('now'),
                 review_notes = ?, updated_at = datetime('now')
             WHERE id = ?`
          : `UPDATE company_projects
             SET status = ?, reviewed_at = NULL,
                 review_notes = ?, updated_at = datetime('now')
             WHERE id = ?`,
      )
      .bind(status, notes, projectId)
      .run();
  } else {
    await db
      .prepare(
        setReviewed
          ? `UPDATE company_projects
             SET status = ?, reviewed_at = datetime('now'),
                 updated_at = datetime('now')
             WHERE id = ?`
          : `UPDATE company_projects
             SET status = ?, reviewed_at = NULL,
                 updated_at = datetime('now')
             WHERE id = ?`,
      )
      .bind(status, projectId)
      .run();
  }

  const updated = await getProjectById(db, projectId);
  if (!updated) return { ok: false, error: "Project not found after update" };
  return { ok: true, project: updated };
}

export async function listAdminProjects(
  db: D1Database,
  limit = 200,
): Promise<Array<CompanyProject & { companyName: string | null }>> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.company_slug, c.name AS company_name,
              p.title, p.service, p.city_slug, p.city_name, p.description,
              p.completed_on, p.before_key, p.after_key, p.sort_order, p.status,
              p.created_at, p.updated_at, p.reviewed_at, p.review_notes
       FROM company_projects p
       LEFT JOIN companies c ON c.slug = p.company_slug
       ORDER BY datetime(p.created_at) DESC
       LIMIT ?`,
    )
    .bind(limit)
    .all<ProjectRow & { company_name: string | null }>();

  return (results ?? []).map((row) => ({
    ...rowToProject(row),
    companyName: row.company_name,
  }));
}

export type ProjectModerationMetrics = {
  submitted: number;
  approved: number;
  rejected: number;
  pendingOpen: number;
};

export async function loadProjectModerationMetrics(
  db: D1Database,
  startDay: string,
  endDay: string,
): Promise<ProjectModerationMetrics> {
  const [submitted, approved, rejected, pendingOpen] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_projects
         WHERE date(created_at) >= ? AND date(created_at) <= ?`,
      )
      .bind(startDay, endDay)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_projects
         WHERE status = 'approved'
           AND reviewed_at IS NOT NULL
           AND date(reviewed_at) >= ? AND date(reviewed_at) <= ?`,
      )
      .bind(startDay, endDay)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_projects
         WHERE status = 'rejected'
           AND reviewed_at IS NOT NULL
           AND date(reviewed_at) >= ? AND date(reviewed_at) <= ?`,
      )
      .bind(startDay, endDay)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_projects WHERE status = 'pending'`,
      )
      .first<{ n: number }>(),
  ]);

  return {
    submitted: Number(submitted?.n) || 0,
    approved: Number(approved?.n) || 0,
    rejected: Number(rejected?.n) || 0,
    pendingOpen: Number(pendingOpen?.n) || 0,
  };
}

export async function loadApprovedProjectSlugs(
  db: D1Database,
  slugs: string[],
): Promise<Set<string>> {
  const out = new Set<string>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  try {
    const { results } = await db
      .prepare(
        `SELECT DISTINCT company_slug
         FROM company_projects
         WHERE company_slug IN (${placeholders})
           AND status = 'approved'
           AND (before_key IS NOT NULL OR after_key IS NOT NULL)`,
      )
      .bind(...slugs)
      .all<{ company_slug: string }>();
    for (const row of results ?? []) {
      if (row.company_slug?.trim()) out.add(row.company_slug.trim());
    }
  } catch (err) {
    console.error("company-projects approved slug load failed", err);
  }
  return out;
}

export { clientIpFromRequest };

export async function hashProjectWriteIp(ip: string): Promise<string> {
  return hashRecoverIp(ip);
}

export async function isProjectWriteRateLimited(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<boolean> {
  const windowStart = `-${RATE_LIMIT_WINDOW_HOURS} hours`;
  const [companyCount, ipCount] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_project_write_attempts
         WHERE company_slug = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(companySlug, windowStart)
      .first<{ n: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM company_project_write_attempts
         WHERE ip_hash = ?
           AND created_at >= datetime('now', ?)`,
      )
      .bind(ipHash, windowStart)
      .first<{ n: number }>(),
  ]);
  return (
    (Number(companyCount?.n) || 0) >= RATE_LIMIT_PER_COMPANY ||
    (Number(ipCount?.n) || 0) >= RATE_LIMIT_PER_IP
  );
}

export async function recordProjectWriteAttempt(
  db: D1Database,
  companySlug: string,
  ipHash: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO company_project_write_attempts (company_slug, ip_hash)
       VALUES (?, ?)`,
    )
    .bind(companySlug, ipHash)
    .run();
}

/** Kind used when uploading project photos into R2. */
export const PROJECT_MEDIA_KIND: MediaKind = "project";
