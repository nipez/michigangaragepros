import { NextResponse } from "next/server";
import { canServeReviewBadge, loadReviewBadgeData } from "@/lib/badge-data";
import {
  bumpBadgeStatSafe,
  clientIpFromBadgeStatsRequest,
  consumeBadgeStatsRateLimit,
  hashBadgeStatsIp,
} from "@/lib/badge-stats";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";
import { renderReviewBadgeSvg } from "@/lib/review-badge";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

/**
 * Cacheable SVG review badge for claimed companies.
 * Impressions are best-effort (bot-filtered + per-IP throttle) and never
 * delay the image response beyond a short fire-and-forget bump.
 */
export async function GET(request: Request, context: RouteContext) {
  const { slug: rawSlug } = await context.params;
  const slug = decodeURIComponent(rawSlug || "").trim();

  if (!slug || slug.length > 120) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const db = await getDb();
    const data = await loadReviewBadgeData(db, slug);
    if (!canServeReviewBadge(data) || !data) {
      return new NextResponse("Not found", {
        status: 404,
        headers: {
          "Cache-Control": "public, max-age=60",
          "X-Robots-Tag": "noindex",
        },
      });
    }

    const ua = request.headers.get("user-agent");
    if (!isLikelyBot(ua)) {
      const ip = clientIpFromBadgeStatsRequest(request);
      const ipHash = await hashBadgeStatsIp(ip);
      if (!consumeBadgeStatsRateLimit(`img:${ipHash}:${data.slug}`)) {
        bumpBadgeStatSafe(db, data.slug, "impression");
      }
    }

    const svg = renderReviewBadgeSvg(data);
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        // Browser-cache briefly so company sites stay snappy; avoid long
        // shared CDN TTL so impression counters stay closer to real loads.
        "Cache-Control": "public, max-age=120, stale-while-revalidate=3600",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    console.error("badge svg failed", slug, err);
    return new NextResponse("Unavailable", { status: 503 });
  }
}
