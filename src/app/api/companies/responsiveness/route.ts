import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  loadResponsivenessBySlugs,
  publicResponsivenessBadge,
  type PublicResponsivenessBadge,
} from "@/lib/responsiveness";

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

function badgePayload(badge: PublicResponsivenessBadge | null) {
  if (!badge) return null;
  return {
    label: badge.label,
    withinHours: badge.withinHours,
    rateLabel: badge.rateLabel,
    responseRate: badge.responseRate,
  };
}

/**
 * Public responsiveness badge(s) for company profiles / listing cards.
 * Reads the cached summary table when fresh (migration 0043); never returns
 * negative copy. Supports ?slug= or batch ?slugs=a,b,c.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") ?? "").trim();
  const slugs = parseSlugs(searchParams.get("slugs"));
  const cacheHeaders = {
    "Cache-Control": "public, max-age=120, stale-while-revalidate=600",
  };

  try {
    const db = await getDb();

    if (slugs.length > 0) {
      const claimedRows = await db
        .prepare(
          `SELECT slug, claimed
           FROM companies
           WHERE slug IN (${slugs.map(() => "?").join(",")})`,
        )
        .bind(...slugs)
        .all<{ slug: string; claimed: number }>();

      const claimed = new Set(
        (claimedRows.results ?? [])
          .filter((r) => r.claimed)
          .map((r) => r.slug.trim()),
      );

      const metricsBySlug = await loadResponsivenessBySlugs(
        db,
        [...claimed],
      );

      const badges: Record<
        string,
        ReturnType<typeof badgePayload>
      > = {};
      for (const s of slugs) {
        if (!claimed.has(s)) {
          badges[s] = null;
          continue;
        }
        badges[s] = badgePayload(
          publicResponsivenessBadge(metricsBySlug[s]!),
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

    const claimed = await db
      .prepare(`SELECT claimed FROM companies WHERE slug = ? LIMIT 1`)
      .bind(slug)
      .first<{ claimed: number }>();

    if (!claimed || !claimed.claimed) {
      return NextResponse.json(
        { slug, badge: null },
        { headers: cacheHeaders },
      );
    }

    const metricsBySlug = await loadResponsivenessBySlugs(db, [slug]);
    const badge = publicResponsivenessBadge(metricsBySlug[slug]!);
    return NextResponse.json(
      {
        slug,
        badge: badgePayload(badge),
      },
      { headers: cacheHeaders },
    );
  } catch (err) {
    console.error("companies responsiveness GET failed", err);
    if (slugs.length > 0) {
      return NextResponse.json({ badges: {} });
    }
    return NextResponse.json({ slug, badge: null });
  }
}
