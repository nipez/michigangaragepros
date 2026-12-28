import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  clientIpFromRequest,
  getCompanyBusinessHours,
  hashHoursEditIp,
  isHoursEditRateLimited,
  recordHoursEditAttempt,
  setCompanyBusinessHours,
  validateBusinessHoursInput,
  EMPTY_BUSINESS_HOURS,
} from "@/lib/business-hours";
import {
  getCompanyByManageToken,
  isValidManageTokenFormat,
} from "@/lib/listing-manage";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ token: string }> };

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Structured weekly hours + 24/7 emergency flag for a claimed company.
 *
 * GET — current schedule
 * PUT — replace schedule / flag (JSON); applies live (no listing_edit_requests)
 *
 * Auth: manage token only. Migration 0049 required.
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

    let hours = { ...EMPTY_BUSINESS_HOURS };
    try {
      const loaded = await getCompanyBusinessHours(db, company.slug);
      if (loaded) hours = loaded;
    } catch (err) {
      console.error("manage hours GET migration missing?", err);
      return NextResponse.json(
        {
          error:
            "Business hours are not available yet. Ask the operator to run migration 0049.",
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { slug: company.slug, hours },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("manage hours GET failed", err);
    return NextResponse.json(
      { error: "Unable to load business hours" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (!isValidManageTokenFormat(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: { schedule?: unknown; emergency24_7?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const validated = validateBusinessHoursInput(body);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashHoursEditIp(ip);
    let rateLimited = false;
    try {
      rateLimited = await isHoursEditRateLimited(db, company.slug, ipHash);
    } catch (err) {
      console.error("manage hours rate-limit check failed", err);
    }
    if (rateLimited) {
      try {
        await recordHoursEditAttempt(db, {
          companySlug: company.slug,
          ipHash,
          changed: false,
        });
      } catch (err) {
        console.error("manage hours rate-limit record failed", err);
      }
      return NextResponse.json(
        { error: "Too many hours updates. Try again in an hour." },
        { status: 429 },
      );
    }

    let saved;
    try {
      saved = await setCompanyBusinessHours(db, company.slug, {
        schedule: validated.schedule,
        emergency24_7: validated.emergency24_7,
      });
    } catch (err) {
      console.error("manage hours PUT migration missing?", err);
      return NextResponse.json(
        {
          error:
            "Business hours are not available yet. Ask the operator to run migration 0049.",
        },
        { status: 503 },
      );
    }

    if (!saved) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    try {
      await recordHoursEditAttempt(db, {
        companySlug: company.slug,
        ipHash,
        changed: true,
      });
    } catch (err) {
      console.error("manage hours rate-limit record failed", err);
    }

    const message = saved.schedule
      ? saved.emergency24_7
        ? "Business hours saved. 24/7 emergency service is listed."
        : "Business hours saved. Homeowners can see Open now status."
      : saved.emergency24_7
        ? "Structured hours cleared. 24/7 emergency flag kept on."
        : "Structured hours and 24/7 emergency flag cleared.";

    return NextResponse.json({
      slug: company.slug,
      hours: saved,
      message,
    });
  } catch (err) {
    console.error("manage hours PUT failed", err);
    return NextResponse.json(
      { error: "Unable to save business hours" },
      { status: 500 },
    );
  }
}
