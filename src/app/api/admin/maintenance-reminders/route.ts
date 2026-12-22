import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getDb, getEnv } from "@/lib/db";
import {
  isReminderSeason,
  loadReminderMetrics,
  runMaintenanceReminders,
  type ReminderSeason,
} from "@/lib/maintenance-reminders";
import { utcDay } from "@/lib/listing-stats";
import { metricsWindowBounds } from "@/lib/admin-metrics";

export const runtime = "nodejs";

/**
 * Admin maintenance-reminder tools.
 *
 * GET  /api/admin/maintenance-reminders?days=30
 *   Subscriber counts + last send + reminder-attributed quotes.
 *
 * POST /api/admin/maintenance-reminders
 *   JSON: { dryRun?: boolean, limit?: number, forceSeason?: "spring"|"fall" }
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
  const bounds = metricsWindowBounds(windowDays, utcDay());

  try {
    const db = await getDb();
    const metrics = await loadReminderMetrics(
      db,
      bounds.startDay,
      bounds.endDay,
    );
    return NextResponse.json(
      { windowDays, ...metrics },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("admin maintenance-reminders GET failed", err);
    return NextResponse.json(
      { error: "Unable to load reminder metrics" },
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
    forceSeason?: unknown;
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
  const forceSeasonRaw =
    typeof body.forceSeason === "string" ? body.forceSeason.trim() : "";
  const forceSeason: ReminderSeason | undefined = isReminderSeason(
    forceSeasonRaw,
  )
    ? forceSeasonRaw
    : undefined;

  try {
    const db = await getDb();
    const result = await runMaintenanceReminders(
      {
        DB: db,
        RESEND_API_KEY: env.RESEND_API_KEY,
        NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
      },
      { dryRun, limit, forceSeason },
    );

    return NextResponse.json(
      { dryRun, ...result },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("admin maintenance-reminders POST failed", err);
    return NextResponse.json(
      { error: "Unable to run maintenance reminders" },
      { status: 500 },
    );
  }
}
