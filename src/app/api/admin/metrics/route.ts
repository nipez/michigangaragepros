import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  leadDailyBySourceToCsv,
  loadAdminMetricsReport,
  normalizeMetricsWindowDays,
} from "@/lib/admin-metrics";
import { getDb, getEnv } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const windowDays = normalizeMetricsWindowDays(url.searchParams.get("days"));
  const format = (url.searchParams.get("format") || "").toLowerCase();

  try {
    const db = await getDb();
    const report = await loadAdminMetricsReport(db, windowDays);

    if (format === "csv") {
      const csv = leadDailyBySourceToCsv(report.leads.dailyBySource);
      const filename = `mgp-leads-by-source-${report.startDay}_${report.endDay}.csv`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(report);
  } catch (err) {
    console.error("admin metrics load failed", err);
    return NextResponse.json(
      { error: "Unable to load growth metrics" },
      { status: 500 },
    );
  }
}
