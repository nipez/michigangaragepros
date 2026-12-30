import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { loadBadgeStatsReport } from "@/lib/badge-stats";
import { loadClaimFunnelReport } from "@/lib/claim-funnel";
import { loadCompareFunnelReport } from "@/lib/compare-funnel";
import { loadDiagnoseFunnelReport } from "@/lib/diagnose-funnel";
import { loadEstimateFunnelReport } from "@/lib/estimate-funnel";
import { loadErrorCodesFunnelReport } from "@/lib/error-codes-funnel";
import { loadRepairReplaceFunnelReport } from "@/lib/repair-replace-funnel";
import { getDb, getEnv } from "@/lib/db";
import { loadQuoteFunnelReport } from "@/lib/quote-funnel";
import { loadZipSearchFunnelReport } from "@/lib/zip-search-funnel";

export const runtime = "nodejs";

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
    const [
      report,
      claimFunnel,
      diagnoseFunnel,
      estimateFunnel,
      errorCodesFunnel,
      repairReplaceFunnel,
      zipSearchFunnel,
      badgeStats,
      compareFunnel,
    ] = await Promise.all([
        loadQuoteFunnelReport(db, windowDays),
        loadClaimFunnelReport(db, windowDays).catch((err) => {
          console.error("admin claim funnel load failed", err);
          return null;
        }),
        loadDiagnoseFunnelReport(db, windowDays).catch((err) => {
          console.error("admin diagnose funnel load failed", err);
          return null;
        }),
        loadEstimateFunnelReport(db, windowDays).catch((err) => {
          console.error("admin estimate funnel load failed", err);
          return null;
        }),
        loadErrorCodesFunnelReport(db, windowDays).catch((err) => {
          console.error("admin error-codes funnel load failed", err);
          return null;
        }),
        loadRepairReplaceFunnelReport(db, windowDays).catch((err) => {
          console.error("admin repair-replace funnel load failed", err);
          return null;
        }),
        loadZipSearchFunnelReport(db, windowDays).catch((err) => {
          console.error("admin zip search funnel load failed", err);
          return null;
        }),
        loadBadgeStatsReport(db, windowDays).catch((err) => {
          console.error("admin badge stats load failed", err);
          return null;
        }),
        loadCompareFunnelReport(db, windowDays).catch((err) => {
          console.error("admin compare funnel load failed", err);
          return null;
        }),
      ]);
    return NextResponse.json({
      ...report,
      claimFunnel,
      diagnoseFunnel,
      estimateFunnel,
      errorCodesFunnel,
      repairReplaceFunnel,
      zipSearchFunnel,
      badgeStats,
      compareFunnel,
    });
  } catch (err) {
    console.error("admin funnel load failed", err);
    return NextResponse.json(
      { error: "Unable to load funnel stats" },
      { status: 500 },
    );
  }
}
