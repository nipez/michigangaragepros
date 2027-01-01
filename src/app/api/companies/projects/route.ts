import { NextResponse } from "next/server";
import { listPublicProjectsForSlug } from "@/lib/company-projects";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Public approved projects for a company profile gallery.
 * ?slug=acme → { slug, projects: [...] }
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") ?? "").trim();

  if (!slug) {
    return NextResponse.json({ error: "Missing slug" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const projects = await listPublicProjectsForSlug(db, slug);
    return NextResponse.json(
      { slug, projects },
      {
        headers: {
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        },
      },
    );
  } catch {
    return NextResponse.json({ slug, projects: [] });
  }
}
