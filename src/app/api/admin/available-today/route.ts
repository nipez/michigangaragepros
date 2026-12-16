import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  clearCompanyAvailableToday,
  listActiveAvailableTodayCompanies,
  loadAvailableTodayMetrics,
} from "@/lib/available-today";
import { getDb, getEnv } from "@/lib/db";
import { metricsWindowBounds, normalizeMetricsWindowDays } from "@/lib/admin-metrics";

export const runtime = "nodejs";

/**
 * Admin: list / clear available-today status, and window metrics.
 *
 * GET  ?days=7|30|90 — metrics + currently active companies
 * POST { slug, action: "clear" } — clear one company's status
 */
export async function GET(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const days = normalizeMetricsWindowDays(searchParams.get("days"));
  const bounds = metricsWindowBounds(days);

  try {
    const db = await getDb();
    const [metrics, active] = await Promise.all([
      loadAvailableTodayMetrics(db, {
        startDay: bounds.startDay,
        endDay: bounds.endDay,
      }),
      listActiveAvailableTodayCompanies(db),
    ]);

    return NextResponse.json(
      {
        windowDays: days,
        startDay: bounds.startDay,
        endDay: bounds.endDay,
        metrics,
        active,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("admin available-today GET failed", err);
    return NextResponse.json(
      { error: "Unable to load available-today metrics" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { slug?: unknown; action?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const action =
    typeof body.action === "string" ? body.action.trim().toLowerCase() : "";

  if (!slug || action !== "clear") {
    return NextResponse.json(
      { error: 'Body must include slug and action: "clear"' },
      { status: 400 },
    );
  }

  try {
    const db = await getDb();
    const cleared = await clearCompanyAvailableToday(db, slug);
    return NextResponse.json({
      slug,
      cleared,
      message: cleared
        ? `Cleared available-today for ${slug}.`
        : `No available-today row changed for ${slug}.`,
    });
  } catch (err) {
    console.error("admin available-today clear failed", err);
    return NextResponse.json(
      { error: "Unable to clear availability" },
      { status: 500 },
    );
  }
}
