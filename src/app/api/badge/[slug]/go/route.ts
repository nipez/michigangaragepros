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
import { buildBadgeUrls } from "@/lib/review-badge";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

/**
 * Referral click redirect for the review badge.
 * Records a privacy-light click counter, then 302s to the canonical listing
 * with UTM/ref attribution. Always followable (no nofollow).
 */
export async function GET(request: Request, context: RouteContext) {
  const { slug: rawSlug } = await context.params;
  const slug = decodeURIComponent(rawSlug || "").trim();

  if (!slug || slug.length > 120) {
    return NextResponse.redirect(new URL("/", request.url), 302);
  }

  const urls = buildBadgeUrls(slug);
  let destination = urls.listingUrl;

  try {
    const db = await getDb();
    const data = await loadReviewBadgeData(db, slug);
    if (canServeReviewBadge(data) && data) {
      destination = buildBadgeUrls(data.slug).listingUrl;
      const ua = request.headers.get("user-agent");
      if (!isLikelyBot(ua)) {
        const ip = clientIpFromBadgeStatsRequest(request);
        const ipHash = await hashBadgeStatsIp(ip);
        if (!consumeBadgeStatsRateLimit(`click:${ipHash}:${data.slug}`)) {
          bumpBadgeStatSafe(db, data.slug, "click");
        }
      }
    } else if (data) {
      // Unclaimed: still send humans to the listing (no click credit).
      destination = buildBadgeUrls(data.slug).listingUrl;
    }
  } catch (err) {
    console.error("badge click redirect failed", slug, err);
  }

  return NextResponse.redirect(destination, {
    status: 302,
    headers: {
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
