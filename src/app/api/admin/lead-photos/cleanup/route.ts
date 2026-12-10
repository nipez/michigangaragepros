import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getEnv, getMediaBucket } from "@/lib/db";
import {
  cleanupExpiredLeadPhotos,
  LEAD_PHOTO_RETENTION_DAYS,
  LEAD_PHOTO_STAGING_HOURS,
} from "@/lib/lead-photos";

export const runtime = "nodejs";

/**
 * Admin-triggered lead photo retention cleanup.
 * Deletes R2 objects + D1 rows older than LEAD_PHOTO_RETENTION_DAYS (180)
 * and unattached staging older than LEAD_PHOTO_STAGING_HOURS (24).
 */
export async function POST() {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!env.DB || !env.MEDIA) {
    return NextResponse.json(
      { error: "Storage bindings missing" },
      { status: 500 },
    );
  }

  try {
    const bucket = await getMediaBucket();
    const result = await cleanupExpiredLeadPhotos(
      { DB: env.DB, MEDIA: bucket },
      {
        retentionDays: LEAD_PHOTO_RETENTION_DAYS,
        stagingHours: LEAD_PHOTO_STAGING_HOURS,
      },
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("admin lead-photos cleanup failed", err);
    return NextResponse.json(
      { error: "Unable to run photo cleanup" },
      { status: 500 },
    );
  }
}
