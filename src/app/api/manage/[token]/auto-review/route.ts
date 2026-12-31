import { NextResponse } from "next/server";
import {
  getAutoReviewRequestOptOut,
  setAutoReviewRequestOptOut,
} from "@/lib/auto-review-request";
import { getDb } from "@/lib/db";
import {
  getCompanyByManageToken,
  isValidManageTokenFormat,
} from "@/lib/listing-manage";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ token: string }> };

/**
 * Automatic post-won review-request preference for a claimed company.
 *
 * GET  — JSON { optedOut }
 * PUT  — JSON { optedOut: boolean } applies live (default is ON / optedOut false)
 *
 * Auth: manage token only.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (!isValidManageTokenFormat(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let optedOut = false;
    try {
      optedOut = await getAutoReviewRequestOptOut(db, company.slug);
    } catch (err) {
      console.error("manage auto-review GET migration missing?", err);
      return NextResponse.json(
        {
          error:
            "Automatic review requests are not available yet. Ask the operator to run migration 0052.",
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { slug: company.slug, optedOut },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("manage auto-review GET failed", err);
    return NextResponse.json(
      { error: "Unable to load automatic review preference" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (!isValidManageTokenFormat(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: { optedOut?: unknown };
  try {
    body = (await request.json()) as { optedOut?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body.optedOut !== "boolean") {
    return NextResponse.json(
      { error: "optedOut must be a boolean" },
      { status: 400 },
    );
  }

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let saved = false;
    try {
      saved = await setAutoReviewRequestOptOut(
        db,
        company.slug,
        body.optedOut,
      );
    } catch (err) {
      console.error("manage auto-review PUT migration missing?", err);
      return NextResponse.json(
        {
          error:
            "Automatic review requests are not available yet. Ask the operator to run migration 0052.",
        },
        { status: 503 },
      );
    }

    if (!saved) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({
      slug: company.slug,
      optedOut: body.optedOut,
      message: body.optedOut
        ? "Automatic review requests turned off."
        : "Automatic review requests turned on.",
    });
  } catch (err) {
    console.error("manage auto-review PUT failed", err);
    return NextResponse.json(
      { error: "Unable to save automatic review preference" },
      { status: 500 },
    );
  }
}
