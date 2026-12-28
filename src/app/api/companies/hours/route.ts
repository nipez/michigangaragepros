import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  loadBusinessHoursBySlugs,
  type CompanyBusinessHours,
} from "@/lib/business-hours";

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

function hoursPayload(hours: CompanyBusinessHours) {
  return {
    schedule: hours.schedule,
    emergency24_7: hours.emergency24_7,
    updatedAt: hours.updatedAt,
  };
}

/**
 * Public structured hours for company profiles / listing cards.
 * Returns the schedule JSON only — clients compute Open now in America/Detroit
 * so edge-cached HTML cannot serve a stale status. Short CDN TTL.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") ?? "").trim();
  const slugs = parseSlugs(searchParams.get("slugs"));
  const cacheHeaders = {
    "Cache-Control": "public, max-age=120, stale-while-revalidate=300",
  };

  try {
    const db = await getDb();

    if (slugs.length > 0) {
      const bySlug = await loadBusinessHoursBySlugs(db, slugs);
      const hours: Record<string, ReturnType<typeof hoursPayload>> = {};
      for (const s of slugs) {
        hours[s] = hoursPayload(bySlug[s]!);
      }
      return NextResponse.json({ hours }, { headers: cacheHeaders });
    }

    if (!slug) {
      return NextResponse.json(
        { error: "Missing slug or slugs" },
        { status: 400 },
      );
    }

    const bySlug = await loadBusinessHoursBySlugs(db, [slug]);
    return NextResponse.json(
      { slug, hours: hoursPayload(bySlug[slug]!) },
      { headers: cacheHeaders },
    );
  } catch (err) {
    console.error("companies hours GET failed", err);
    if (slugs.length > 0) {
      return NextResponse.json({ hours: {} });
    }
    return NextResponse.json({
      slug,
      hours: { schedule: null, emergency24_7: false, updatedAt: null },
    });
  }
}
