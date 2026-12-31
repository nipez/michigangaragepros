import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  loadAutoReviewMetrics,
  runAutoReviewRequests,
} from "@/lib/auto-review-request";
import { getDb, getEnv } from "@/lib/db";
import { utcDay } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Admin automatic review-request tools.
 *
 * GET  /api/admin/auto-review?days=30
 *   Counts for scheduled / sent / skipped / cancelled + reviews resulting.
 *
 * POST /api/admin/auto-review
 *   JSON body: { dryRun?: boolean, limit?: number, companySlug?: string }
 *   - dryRun true (default): scan + report without writing / emailing
 *   - dryRun false: run the same job as the hourly cron (idempotent)
 */
export async function GET(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawDays = Number(url.searchParams.get("days") || "30");
  const windowDays =
    Number.isFinite(rawDays) && rawDays > 0 && rawDays <= 365
      ? Math.floor(rawDays)
      : 30;

  try {
    const db = await getDb();
    const endDay = utcDay();
    const start = new Date(`${endDay}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - (windowDays - 1));
    const startDay = start.toISOString().slice(0, 10);
    const metrics = await loadAutoReviewMetrics(db, startDay, endDay);
    return NextResponse.json(
      { windowDays, startDay, endDay, ...metrics },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("admin auto-review GET failed", err);
    return NextResponse.json(
      { error: "Unable to load automatic review metrics" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    dryRun?: unknown;
    limit?: unknown;
    companySlug?: unknown;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const dryRun = body.dryRun !== false; // default true
  const limit =
    typeof body.limit === "number" && Number.isFinite(body.limit)
      ? Math.floor(body.limit)
      : undefined;
  const companySlug =
    typeof body.companySlug === "string" ? body.companySlug.trim() : undefined;

  try {
    const db = await getDb();
    const summary = await runAutoReviewRequests(
      {
        DB: db,
        RESEND_API_KEY: env.RESEND_API_KEY,
        NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
        ADMIN_TOKEN: env.ADMIN_TOKEN,
        CHECKIN_SIGNING_SECRET: env.CHECKIN_SIGNING_SECRET,
      },
      { dryRun, limit, companySlug },
    );
    return NextResponse.json({ ok: true, dryRun, ...summary });
  } catch (err) {
    console.error("admin auto-review POST failed", err);
    return NextResponse.json(
      { error: "Unable to run automatic review job" },
      { status: 500 },
    );
  }
}
