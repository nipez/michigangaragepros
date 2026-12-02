import { NextResponse } from "next/server";
import {
  BADGE_STATS_MAX_BODY_BYTES,
  bumpBadgeStat,
  clientIpFromBadgeStatsRequest,
  consumeBadgeStatsRateLimit,
  hashBadgeStatsIp,
  isBadgeStatEvent,
} from "@/lib/badge-stats";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Optional public beacon for badge impressions/clicks.
 * Primary path is SVG GET (impressions) + /go/ redirect (clicks);
 * this endpoint exists for future JS embeds and always returns 204.
 */
export async function POST(request: Request) {
  try {
    const ua = request.headers.get("user-agent");
    if (isLikelyBot(ua)) {
      return new NextResponse(null, { status: 204 });
    }

    const contentLength = request.headers.get("content-length");
    if (contentLength) {
      const size = Number(contentLength);
      if (Number.isFinite(size) && size > BADGE_STATS_MAX_BODY_BYTES) {
        return new NextResponse(null, { status: 204 });
      }
    }

    let body: { slug?: unknown; event?: unknown };
    try {
      body = (await request.json()) as { slug?: unknown; event?: unknown };
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    if (typeof body.slug !== "string" || typeof body.event !== "string") {
      return new NextResponse(null, { status: 204 });
    }
    const slug = body.slug.trim();
    const event = body.event.trim();
    if (!slug || slug.length > 120 || !isBadgeStatEvent(event)) {
      return new NextResponse(null, { status: 204 });
    }

    // Soft origin check: allow missing (sendBeacon / cross-origin embeds).
    // When present, prefer same-site or empty — reject obvious third-party spam hosts.
    const referer = request.headers.get("referer") ?? "";
    if (referer) {
      try {
        // Referer is informational only for badges embedded off-site.
        // We still validate the URL parses; we do not require same-site
        // because the badge lives on company websites.
        void new URL(referer);
      } catch {
        return new NextResponse(null, { status: 204 });
      }
    }

    const ip = clientIpFromBadgeStatsRequest(request);
    const ipHash = await hashBadgeStatsIp(ip);
    if (consumeBadgeStatsRateLimit(`post:${ipHash}:${slug}`)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    const company = await db
      .prepare(`SELECT slug, claimed FROM companies WHERE slug = ? LIMIT 1`)
      .bind(slug)
      .first<{ slug: string; claimed: number }>();
    if (!company || !company.claimed) {
      return new NextResponse(null, { status: 204 });
    }

    await bumpBadgeStat(db, company.slug, event);
  } catch (err) {
    console.error("badge stats event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
