import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  loadAvailableTodayBySlugs,
  publicAvailableTodayBadge,
  type AvailableTodayPublicBadge,
} from "@/lib/available-today";

export const runtime = "nodejs";

function parseSlugs(raw: string | null): string[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ].slice(0, 80);
}

function badgePayload(badge: AvailableTodayPublicBadge | null) {
  if (!badge) return null;
  return {
    label: badge.label,
    note: badge.note,
    afterHours: badge.afterHours,
    until: badge.until,
  };
}

/**
 * Public available-today badge(s) for company profiles / listing cards.
 * Time-sensitive — short CDN TTL so city HTML stays edge-cacheable while
 * badges hydrate client-side. Never returns a badge for unclaimed / expired.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") ?? "").trim();
  const slugs = parseSlugs(searchParams.get("slugs"));
  // Short TTL: capacity can change within the hour.
  const cacheHeaders = {
    "Cache-Control": "public, max-age=60, stale-while-revalidate=120",
  };

  try {
    const db = await getDb();

    if (slugs.length > 0) {
      const bySlug = await loadAvailableTodayBySlugs(db, slugs);
      const badges: Record<string, ReturnType<typeof badgePayload>> = {};
      for (const s of slugs) {
        const status = bySlug[s];
        badges[s] = badgePayload(
          publicAvailableTodayBadge(status, { claimed: true }),
        );
      }
      return NextResponse.json({ badges }, { headers: cacheHeaders });
    }

    if (!slug) {
      return NextResponse.json(
        { error: "Missing slug or slugs" },
        { status: 400 },
      );
    }

    const bySlug = await loadAvailableTodayBySlugs(db, [slug]);
    const status = bySlug[slug];
    return NextResponse.json(
      {
        slug,
        badge: badgePayload(
          publicAvailableTodayBadge(status, { claimed: true }),
        ),
      },
      { headers: cacheHeaders },
    );
  } catch (err) {
    console.error("companies available-today GET failed", err);
    if (slugs.length > 0) {
      return NextResponse.json({ badges: {} });
    }
    return NextResponse.json({ slug, badge: null });
  }
}
