import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  computeListingCompleteness,
  loadCompletenessInputsBySlugs,
  publicCompletenessLabel,
} from "@/lib/listing-completeness";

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

/**
 * Public completeness scores / trust labels for claimed listings.
 * Supports ?slug= or batch ?slugs=a,b,c. Unclaimed → null badge.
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

    const targetSlugs = slugs.length > 0 ? slugs : slug ? [slug] : [];
    if (targetSlugs.length === 0) {
      return NextResponse.json(
        { error: "Missing slug or slugs" },
        { status: 400 },
      );
    }

    const claimedRows = await db
      .prepare(
        `SELECT slug, claimed
         FROM companies
         WHERE slug IN (${targetSlugs.map(() => "?").join(",")})`,
      )
      .bind(...targetSlugs)
      .all<{ slug: string; claimed: number }>();

    const claimed = new Set(
      (claimedRows.results ?? [])
        .filter((r) => r.claimed)
        .map((r) => r.slug.trim()),
    );

    const claimedList = [...claimed];
    const inputs = claimedList.length
      ? await loadCompletenessInputsBySlugs(db, claimedList)
      : {};

    if (slugs.length > 0) {
      const badges: Record<
        string,
        { score: number; label: string | null } | null
      > = {};
      for (const s of slugs) {
        if (!claimed.has(s) || !inputs[s]) {
          badges[s] = null;
          continue;
        }
        const result = computeListingCompleteness(inputs[s]!);
        badges[s] = {
          score: result.score,
          label: publicCompletenessLabel(result),
        };
      }
      return NextResponse.json({ badges }, { headers: cacheHeaders });
    }

    if (!claimed.has(slug) || !inputs[slug]) {
      return NextResponse.json(
        { slug, badge: null },
        { headers: cacheHeaders },
      );
    }
    const result = computeListingCompleteness(inputs[slug]!);
    return NextResponse.json(
      {
        slug,
        badge: {
          score: result.score,
          label: publicCompletenessLabel(result),
        },
      },
      { headers: cacheHeaders },
    );
  } catch (err) {
    console.error("companies completeness GET failed", err);
    if (slugs.length > 0) {
      return NextResponse.json({ badges: {} });
    }
    return NextResponse.json({ slug, badge: null });
  }
}
