import { NextResponse } from "next/server";
import {
  listPublicOffersBySlugs,
  listPublicOffersForSlug,
} from "@/lib/company-offers";
import { getDb } from "@/lib/db";
import { utcDay } from "@/lib/listing-stats";

export const runtime = "nodejs";

function parseSlugs(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 100);
}

/**
 * Public approved, unexpired offers.
 * - ?slug=acme → { slug, offers: [...] }
 * - ?slugs=a,b,c → { offers: { a: [...], … } } (only companies with live offers)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") ?? "").trim();
  const slugs = parseSlugs(searchParams.get("slugs"));
  const today = utcDay();

  try {
    const db = await getDb();

    if (slugs.length > 0) {
      const bySlug = await listPublicOffersBySlugs(db, slugs, today);
      return NextResponse.json(
        { offers: bySlug, today },
        {
          headers: {
            "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
          },
        },
      );
    }

    if (!slug) {
      return NextResponse.json(
        { error: "Missing slug or slugs" },
        { status: 400 },
      );
    }

    const offers = await listPublicOffersForSlug(db, slug, today);
    return NextResponse.json(
      { slug, offers, today },
      {
        headers: {
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        },
      },
    );
  } catch {
    if (slugs.length > 0) {
      return NextResponse.json({ offers: {}, today });
    }
    return NextResponse.json({ slug, offers: [], today });
  }
}
