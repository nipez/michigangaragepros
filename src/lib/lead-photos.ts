/**
 * Lead photo attachments — private R2 objects under leads/ + D1 metadata.
 *
 * Upload flow: homeowner POSTs one image → staging row (lead_id NULL) +
 * upload_token. Lead submit attaches up to 3 upload_tokens to the new lead.
 *
 * Serving: never public. GET /api/leads/photos/<id>/ requires one of:
 *   - ?t=<access_token> (email links)
 *   - ?manage=<manage_token> (company that was routed the lead)
 *   - ?tracker=<tracking_token> (homeowner request tracker)
 *   - Authorization: Bearer <ADMIN_TOKEN> or ?admin=<ADMIN_TOKEN>
 *
 * Retention: LEAD_PHOTO_RETENTION_DAYS (default 180). Cron + admin cleanup
 * delete R2 objects and D1 rows older than the window (and staging orphans
 * older than LEAD_PHOTO_STAGING_HOURS).
 *
 * EXIF/GPS: JPEG APP1 (EXIF) segments are stripped before R2 put. PNG/WebP
 * EXIF chunks are uncommon for phone camera uploads after client re-encode;
 * Workers cannot re-encode HEIC — HEIC is rejected server-side.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { SITE_URL } from "@/data/site";
import {
  inspectImageBytes,
  type ImageMeta,
} from "@/lib/company-media";
import { generateManageToken } from "@/lib/listing-manage";

export const LEAD_PHOTO_MAX_COUNT = 3;
export const LEAD_PHOTO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB after client compress
export const LEAD_PHOTO_MIN_WIDTH = 100;
export const LEAD_PHOTO_MIN_HEIGHT = 100;
export const LEAD_PHOTO_MAX_WIDTH = 4096;
export const LEAD_PHOTO_MAX_HEIGHT = 4096;

/** Attached (and staging) photos older than this are deleted. */
export const LEAD_PHOTO_RETENTION_DAYS = 180;
/** Unattached staging uploads expire sooner. */
export const LEAD_PHOTO_STAGING_HOURS = 24;

export const LEAD_PHOTO_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
/** Align with request-tracker throttle order of magnitude (~a few leads/hour). */
export const LEAD_PHOTO_RATE_LIMIT_MAX = 15;

export const LEAD_PHOTO_ALLOWED_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const KEY_RE =
  /^leads\/[a-f0-9]{32}\.(jpg|png|webp)$/;
const TOKEN_RE = /^[a-f0-9]{64}$/i;

export type LeadPhotoRow = {
  id: number;
  lead_id: number | null;
  object_key: string;
  content_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  access_token: string;
  upload_token: string;
  sort_order: number;
  created_at: string;
  attached_at: string | null;
};

export type LeadPhotoView = {
  id: number;
  contentType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  sortOrder: number;
  /** Relative gated URL path (caller adds auth query). */
  path: string;
  /** Absolute URL with access_token — safe for emails. */
  url: string;
  createdAt: string;
};

const uploadHits = new Map<string, number[]>();

/** Test helper — clears the in-memory upload throttle window. */
export function resetLeadPhotoRateLimitForTests(): void {
  uploadHits.clear();
}

export function consumeLeadPhotoRateLimit(
  key: string,
  now = Date.now(),
  windowMs = LEAD_PHOTO_RATE_LIMIT_WINDOW_MS,
  max = LEAD_PHOTO_RATE_LIMIT_MAX,
): boolean {
  const k = key.trim() || "unknown";
  const prior = uploadHits.get(k) ?? [];
  const recent = prior.filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    uploadHits.set(k, recent);
    return true;
  }
  recent.push(now);
  uploadHits.set(k, recent);
  if (uploadHits.size > 5_000) {
    for (const [mapKey, times] of uploadHits) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) uploadHits.delete(mapKey);
      else uploadHits.set(mapKey, keep);
    }
  }
  return false;
}

export function isValidLeadPhotoTokenFormat(token: string): boolean {
  return TOKEN_RE.test(token.trim());
}

export function isValidLeadPhotoKey(key: string): boolean {
  if (!key || key.includes("..") || key.startsWith("/") || key.includes("\\")) {
    return false;
  }
  return KEY_RE.test(key);
}

export function buildLeadPhotoKey(ext: ImageMeta["ext"]): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `leads/${id}.${ext}`;
}

export function leadPhotoPath(id: number): string {
  return `/api/leads/photos/${id}/`;
}

export function leadPhotoUrl(id: number, accessToken: string): string {
  return `${SITE_URL}${leadPhotoPath(id)}?t=${encodeURIComponent(accessToken.trim())}`;
}

export function leadPhotoViewFromRow(row: LeadPhotoRow): LeadPhotoView {
  return {
    id: row.id,
    contentType: row.content_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    sortOrder: row.sort_order,
    path: leadPhotoPath(row.id),
    url: leadPhotoUrl(row.id, row.access_token),
    createdAt: row.created_at,
  };
}

/**
 * Strip JPEG APP1 (EXIF/XMP) and COM segments. Leaves PNG/WebP unchanged.
 * Does not re-encode — Workers have no image codec; GPS in EXIF is removed
 * for typical phone JPEGs. Client-side canvas re-encode also drops EXIF.
 */
export function stripJpegExif(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }
  const out: number[] = [0xff, 0xd8];
  let offset = 2;
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      // Entropy-coded data — copy the rest.
      for (let i = offset; i < bytes.length; i += 1) out.push(bytes[i]!);
      break;
    }
    const marker = bytes[offset + 1]!;
    // Standalone markers (no length)
    if (marker === 0xd9 || marker === 0xda) {
      for (let i = offset; i < bytes.length; i += 1) out.push(bytes[i]!);
      break;
    }
    if (marker === 0x00 || marker === 0xff) {
      out.push(0xff, marker);
      offset += 2;
      continue;
    }
    const size = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (size < 2 || offset + 2 + size > bytes.length) {
      for (let i = offset; i < bytes.length; i += 1) out.push(bytes[i]!);
      break;
    }
    // Drop APP1 (EXIF/XMP) and COM
    const drop = marker === 0xe1 || marker === 0xfe;
    if (!drop) {
      for (let i = 0; i < 2 + size; i += 1) out.push(bytes[offset + i]!);
    }
    offset += 2 + size;
  }
  return new Uint8Array(out);
}

export function validateLeadPhotoUpload(options: {
  declaredMime: string;
  bytes: Uint8Array;
}): { error: string } | { meta: ImageMeta; bytes: Uint8Array } {
  const { declaredMime } = options;
  let { bytes } = options;

  if (bytes.byteLength === 0) {
    return { error: "Empty file" };
  }
  if (bytes.byteLength > LEAD_PHOTO_MAX_BYTES) {
    return { error: "Photo must be 2MB or smaller" };
  }

  const normalizedMime = declaredMime.trim().toLowerCase();
  if (
    normalizedMime === "image/heic" ||
    normalizedMime === "image/heif" ||
    normalizedMime === "image/heic-sequence" ||
    normalizedMime === "image/heif-sequence"
  ) {
    return {
      error:
        "HEIC photos aren't supported yet — please convert to JPEG or PNG, or take a screenshot",
    };
  }

  if (
    !(LEAD_PHOTO_ALLOWED_MIMES as readonly string[]).includes(normalizedMime) &&
    normalizedMime !== "image/jpg"
  ) {
    return { error: "Only JPEG, PNG, or WebP images are allowed" };
  }

  const meta = inspectImageBytes(bytes);
  if (!meta) {
    return { error: "File is not a valid JPEG, PNG, or WebP image" };
  }

  const declared =
    normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime;
  if (declared !== meta.mime) {
    return { error: "File content does not match the declared image type" };
  }

  if (
    meta.width < LEAD_PHOTO_MIN_WIDTH ||
    meta.height < LEAD_PHOTO_MIN_HEIGHT ||
    meta.width > LEAD_PHOTO_MAX_WIDTH ||
    meta.height > LEAD_PHOTO_MAX_HEIGHT
  ) {
    return {
      error: `Photo dimensions must be between ${LEAD_PHOTO_MIN_WIDTH}×${LEAD_PHOTO_MIN_HEIGHT} and ${LEAD_PHOTO_MAX_WIDTH}×${LEAD_PHOTO_MAX_HEIGHT}`,
    };
  }

  if (meta.mime === "image/jpeg") {
    bytes = stripJpegExif(bytes);
  }

  return { meta, bytes };
}

export function parseLeadPhotoTokens(raw: unknown): string[] | { error: string } {
  if (raw == null) return [];
  if (!Array.isArray(raw)) {
    return { error: "photoTokens must be an array" };
  }
  if (raw.length > LEAD_PHOTO_MAX_COUNT) {
    return { error: `At most ${LEAD_PHOTO_MAX_COUNT} photos allowed` };
  }
  const tokens: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") {
      return { error: "photoTokens must be strings" };
    }
    const t = item.trim().toLowerCase();
    if (!isValidLeadPhotoTokenFormat(t)) {
      return { error: "Invalid photo token" };
    }
    if (seen.has(t)) continue;
    seen.add(t);
    tokens.push(t);
  }
  return tokens;
}

type LeadPhotosDb = D1Database;

export async function insertStagingLeadPhoto(
  db: LeadPhotosDb,
  input: {
    objectKey: string;
    contentType: string;
    byteSize: number;
    width: number;
    height: number;
  },
): Promise<LeadPhotoRow> {
  const accessToken = generateManageToken();
  const uploadToken = generateManageToken();
  const result = await db
    .prepare(
      `INSERT INTO lead_photos
         (lead_id, object_key, content_type, byte_size, width, height,
          access_token, upload_token, sort_order)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, 0)`,
    )
    .bind(
      input.objectKey,
      input.contentType,
      input.byteSize,
      input.width,
      input.height,
      accessToken,
      uploadToken,
    )
    .run();

  const id = Number(result.meta.last_row_id);
  const row = await db
    .prepare(`SELECT * FROM lead_photos WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<LeadPhotoRow>();
  if (!row) {
    throw new Error("lead_photos insert missing row");
  }
  return row;
}

/**
 * Attach staging photos to a lead. Only unattached tokens; caps at
 * LEAD_PHOTO_MAX_COUNT. Returns attached views (best-effort; never throws
 * past DB errors — callers should catch).
 */
export async function attachLeadPhotosByUploadTokens(
  db: LeadPhotosDb,
  leadId: number,
  uploadTokens: string[],
): Promise<LeadPhotoView[]> {
  if (!Number.isInteger(leadId) || leadId <= 0 || uploadTokens.length === 0) {
    return [];
  }

  const unique = [...new Set(uploadTokens.map((t) => t.trim().toLowerCase()))]
    .filter(isValidLeadPhotoTokenFormat)
    .slice(0, LEAD_PHOTO_MAX_COUNT);

  const attached: LeadPhotoView[] = [];
  let sortOrder = 0;
  for (const token of unique) {
    const result = await db
      .prepare(
        `UPDATE lead_photos
         SET lead_id = ?,
             attached_at = datetime('now'),
             sort_order = ?
         WHERE upload_token = ?
           AND lead_id IS NULL`,
      )
      .bind(leadId, sortOrder, token)
      .run();
    if (!result.meta.changes) continue;
    const row = await db
      .prepare(`SELECT * FROM lead_photos WHERE upload_token = ? LIMIT 1`)
      .bind(token)
      .first<LeadPhotoRow>();
    if (row) {
      attached.push(leadPhotoViewFromRow(row));
      sortOrder += 1;
    }
  }
  return attached;
}

export async function listLeadPhotos(
  db: LeadPhotosDb,
  leadId: number,
): Promise<LeadPhotoView[]> {
  if (!Number.isInteger(leadId) || leadId <= 0) return [];
  const { results } = await db
    .prepare(
      `SELECT * FROM lead_photos
       WHERE lead_id = ?
       ORDER BY sort_order ASC, id ASC
       LIMIT ?`,
    )
    .bind(leadId, LEAD_PHOTO_MAX_COUNT)
    .all<LeadPhotoRow>();
  return (results ?? []).map(leadPhotoViewFromRow);
}

export async function listLeadPhotosByLeadIds(
  db: LeadPhotosDb,
  leadIds: number[],
): Promise<Map<number, LeadPhotoView[]>> {
  const out = new Map<number, LeadPhotoView[]>();
  const unique = [
    ...new Set(
      leadIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, 200),
    ),
  ];
  if (unique.length === 0) return out;

  // D1: bound IN list; cap already applied.
  const placeholders = unique.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `SELECT * FROM lead_photos
       WHERE lead_id IN (${placeholders})
       ORDER BY lead_id ASC, sort_order ASC, id ASC`,
    )
    .bind(...unique)
    .all<LeadPhotoRow>();

  for (const row of results ?? []) {
    if (row.lead_id == null) continue;
    const list = out.get(row.lead_id) ?? [];
    if (list.length >= LEAD_PHOTO_MAX_COUNT) continue;
    list.push(leadPhotoViewFromRow(row));
    out.set(row.lead_id, list);
  }
  return out;
}

export async function getLeadPhotoById(
  db: LeadPhotosDb,
  id: number,
): Promise<LeadPhotoRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  return (
    (await db
      .prepare(`SELECT * FROM lead_photos WHERE id = ? LIMIT 1`)
      .bind(id)
      .first<LeadPhotoRow>()) ?? null
  );
}

/**
 * Pure access check used by the serve route + unit tests.
 * Company may only view photos for leads they were routed.
 */
export function canCompanyViewLeadPhoto(options: {
  photoLeadId: number | null;
  routedCompanySlug: string | null | undefined;
  requesterCompanySlug: string;
}): boolean {
  if (options.photoLeadId == null) return false;
  const routed = (options.routedCompanySlug ?? "").trim();
  const requester = options.requesterCompanySlug.trim();
  if (!routed || !requester) return false;
  return routed === requester;
}

export async function companyWasRoutedLead(
  db: LeadPhotosDb,
  companySlug: string,
  leadId: number,
): Promise<boolean> {
  const slug = companySlug.trim();
  if (!slug || !Number.isInteger(leadId) || leadId <= 0) return false;
  const row = await db
    .prepare(
      `SELECT id FROM lead_routings
       WHERE company_slug = ? AND lead_id = ?
       LIMIT 1`,
    )
    .bind(slug, leadId)
    .first<{ id: number }>();
  return Boolean(row);
}

export type LeadPhotoAuth =
  | { ok: true; via: "access" | "admin" | "manage" | "tracker" }
  | { ok: false; status: 401 | 403 | 404; error: string };

/**
 * Authorize a photo GET. Order: access token → admin → manage → tracker.
 * When `accessToken` is present but wrong, fail closed (no fall-through).
 */
export async function authorizeLeadPhotoAccess(
  db: LeadPhotosDb,
  photo: LeadPhotoRow,
  options: {
    accessToken?: string | null;
    /** Pre-validated admin (cookie, bearer, or ?admin=). */
    adminAuthorized?: boolean;
    manageToken?: string | null;
    trackerToken?: string | null;
    /** Resolved company slug for manage token (caller looks up). */
    manageCompanySlug?: string | null;
  },
): Promise<LeadPhotoAuth> {
  const access = (options.accessToken ?? "").trim();
  if (access && isValidLeadPhotoTokenFormat(access)) {
    if (access.toLowerCase() === photo.access_token.toLowerCase()) {
      return { ok: true, via: "access" };
    }
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (options.adminAuthorized) {
    return { ok: true, via: "admin" };
  }

  const manageSlug = (options.manageCompanySlug ?? "").trim();
  if ((options.manageToken ?? "").trim() && manageSlug) {
    if (photo.lead_id == null) {
      return { ok: false, status: 404, error: "Not found" };
    }
    const routed = await companyWasRoutedLead(db, manageSlug, photo.lead_id);
    if (!routed) {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    return { ok: true, via: "manage" };
  }

  const tracker = (options.trackerToken ?? "").trim();
  if (tracker && isValidLeadPhotoTokenFormat(tracker)) {
    if (photo.lead_id == null) {
      return { ok: false, status: 404, error: "Not found" };
    }
    const lead = await db
      .prepare(
        `SELECT tracking_token FROM leads WHERE id = ? LIMIT 1`,
      )
      .bind(photo.lead_id)
      .first<{ tracking_token: string | null }>();
    if (
      lead?.tracking_token &&
      lead.tracking_token.toLowerCase() === tracker.toLowerCase()
    ) {
      return { ok: true, via: "tracker" };
    }
    return { ok: false, status: 403, error: "Forbidden" };
  }

  return { ok: false, status: 401, error: "Unauthorized" };
}

export type LeadPhotoCleanupResult = {
  retentionDays: number;
  stagingHours: number;
  deletedRows: number;
  deletedObjects: number;
  errors: number;
};

/**
 * Delete lead photos older than retention, plus unattached staging older
 * than stagingHours. Removes R2 objects best-effort then D1 rows.
 */
export async function cleanupExpiredLeadPhotos(
  env: {
    DB: D1Database;
    MEDIA: R2Bucket;
  },
  options?: {
    retentionDays?: number;
    stagingHours?: number;
    limit?: number;
  },
): Promise<LeadPhotoCleanupResult> {
  const retentionDays = options?.retentionDays ?? LEAD_PHOTO_RETENTION_DAYS;
  const stagingHours = options?.stagingHours ?? LEAD_PHOTO_STAGING_HOURS;
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 500);

  const { results } = await env.DB.prepare(
    `SELECT id, object_key FROM lead_photos
     WHERE
       datetime(created_at) < datetime('now', ?)
       OR (
         lead_id IS NULL
         AND datetime(created_at) < datetime('now', ?)
       )
     ORDER BY datetime(created_at) ASC
     LIMIT ?`,
  )
    .bind(`-${retentionDays} days`, `-${stagingHours} hours`, limit)
    .all<{ id: number; object_key: string }>();

  const rows = results ?? [];
  let deletedRows = 0;
  let deletedObjects = 0;
  let errors = 0;

  for (const row of rows) {
    try {
      if (isValidLeadPhotoKey(row.object_key)) {
        await env.MEDIA.delete(row.object_key);
        deletedObjects += 1;
      }
    } catch {
      errors += 1;
    }
    try {
      const del = await env.DB.prepare(`DELETE FROM lead_photos WHERE id = ?`)
        .bind(row.id)
        .run();
      deletedRows += Number(del.meta.changes ?? 0);
    } catch {
      errors += 1;
    }
  }

  return {
    retentionDays,
    stagingHours,
    deletedRows,
    deletedObjects,
    errors,
  };
}

/** Cron expression shared with hourly lead jobs. */
export const LEAD_PHOTO_CLEANUP_CRON = "0 * * * *";

export type LeadPhotoMetrics = {
  leadsTotal: number;
  leadsWithPhotos: number;
  /** 0–1; null when no leads in window. */
  attachRate: number | null;
  /** Leads with photos that have any first_acted_at on a routing. */
  withPhotosResponded: number;
  /** Leads without photos that have any first_acted_at on a routing. */
  withoutPhotosResponded: number;
  withPhotosTotal: number;
  withoutPhotosTotal: number;
  /** Response rate among photo leads; null if none. */
  responseRateWithPhotos: number | null;
  /** Response rate among no-photo leads; null if none. */
  responseRateWithoutPhotos: number | null;
};

export async function loadLeadPhotoMetrics(
  db: LeadPhotosDb,
  startDay: string,
  endDay: string,
): Promise<LeadPhotoMetrics> {
  const empty: LeadPhotoMetrics = {
    leadsTotal: 0,
    leadsWithPhotos: 0,
    attachRate: null,
    withPhotosResponded: 0,
    withoutPhotosResponded: 0,
    withPhotosTotal: 0,
    withoutPhotosTotal: 0,
    responseRateWithPhotos: null,
    responseRateWithoutPhotos: null,
  };

  try {
    const totals = await db
      .prepare(
        `SELECT COUNT(*) AS leads_total
         FROM leads
         WHERE date(created_at) >= date(?)
           AND date(created_at) <= date(?)`,
      )
      .bind(startDay, endDay)
      .first<{ leads_total: number }>();

    const withPhotosRow = await db
      .prepare(
        `SELECT COUNT(DISTINCT lp.lead_id) AS with_photos
         FROM lead_photos lp
         INNER JOIN leads l ON l.id = lp.lead_id
         WHERE date(l.created_at) >= date(?)
           AND date(l.created_at) <= date(?)`,
      )
      .bind(startDay, endDay)
      .first<{ with_photos: number }>();

    const leadsTotal = Number(totals?.leads_total) || 0;
    const leadsWithPhotos = Number(withPhotosRow?.with_photos) || 0;

    const response = await db
      .prepare(
        `SELECT
           CASE WHEN photo_leads.lead_id IS NOT NULL THEN 1 ELSE 0 END AS has_photos,
           CASE WHEN acted.lead_id IS NOT NULL THEN 1 ELSE 0 END AS responded
         FROM leads l
         LEFT JOIN (
           SELECT DISTINCT lead_id FROM lead_photos WHERE lead_id IS NOT NULL
         ) photo_leads ON photo_leads.lead_id = l.id
         LEFT JOIN (
           SELECT DISTINCT lead_id FROM lead_routings
           WHERE first_acted_at IS NOT NULL
         ) acted ON acted.lead_id = l.id
         WHERE date(l.created_at) >= date(?)
           AND date(l.created_at) <= date(?)`,
      )
      .bind(startDay, endDay)
      .all<{ has_photos: number; responded: number }>();

    let withPhotosResponded = 0;
    let withoutPhotosResponded = 0;
    let withPhotosTotal = 0;
    let withoutPhotosTotal = 0;
    for (const row of response.results ?? []) {
      if (row.has_photos) {
        withPhotosTotal += 1;
        if (row.responded) withPhotosResponded += 1;
      } else {
        withoutPhotosTotal += 1;
        if (row.responded) withoutPhotosResponded += 1;
      }
    }

    return {
      leadsTotal,
      leadsWithPhotos,
      attachRate: leadsTotal > 0 ? leadsWithPhotos / leadsTotal : null,
      withPhotosResponded,
      withoutPhotosResponded,
      withPhotosTotal,
      withoutPhotosTotal,
      responseRateWithPhotos:
        withPhotosTotal > 0 ? withPhotosResponded / withPhotosTotal : null,
      responseRateWithoutPhotos:
        withoutPhotosTotal > 0
          ? withoutPhotosResponded / withoutPhotosTotal
          : null,
    };
  } catch (err) {
    // Migration may not be applied yet.
    console.error("loadLeadPhotoMetrics failed", err);
    return empty;
  }
}
