import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  AVAILABLE_TODAY_DURATION_OPTIONS,
  AVAILABLE_TODAY_NOTE_MAX,
  availableTodayManageAnchorUrl,
  clientIpFromRequest,
  getCompanyAvailableToday,
  hashAvailableTodayIp,
  isAvailableTodayToggleRateLimited,
  recordAvailableTodayToggleAttempt,
  setCompanyAvailableToday,
  validateAvailableTodayInput,
  type AvailableTodayDurationId,
} from "@/lib/available-today";
import {
  getCompanyByManageToken,
  isValidManageTokenFormat,
} from "@/lib/listing-manage";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ token: string }> };

const NO_STORE = { "Cache-Control": "private, no-store" };

function htmlPage(title: string, body: string): Response {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${title} · Michigan Garage Pros</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1.25rem;color:#0f2744;line-height:1.5}
    a{color:#0B5FFF;font-weight:600}
    .card{border:1px solid #d8e0ea;border-radius:12px;padding:1.25rem 1.35rem;background:#fff}
    h1{font-size:1.25rem;margin:0 0 .5rem}
    p{margin:.5rem 0}
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    ${body}
  </div>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE },
  });
}

/**
 * Available-today toggle for a claimed company.
 *
 * GET  — current status (+ one-click ?action=enable HTML confirmation)
 * PUT  — set / clear availability (JSON)
 *
 * Auth: manage token only. Migration 0044 required.
 */
export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (!isValidManageTokenFormat(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const action = (searchParams.get("action") ?? "").trim().toLowerCase();

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (action === "enable") {
      const ip = clientIpFromRequest(request);
      const ipHash = await hashAvailableTodayIp(ip);
      let rateLimited = false;
      try {
        rateLimited = await isAvailableTodayToggleRateLimited(
          db,
          company.slug,
          ipHash,
        );
      } catch (err) {
        console.error("available-today enable rate-limit check failed", err);
      }
      if (rateLimited) {
        return htmlPage(
          "Too many updates",
          `<p>Please wait a bit before toggling availability again.</p>
           <p><a href="${availableTodayManageAnchorUrl(token)}">Open manage page</a></p>`,
        );
      }

      let status;
      try {
        status = await setCompanyAvailableToday(db, company.slug, {
          enabled: true,
          duration: "rest_of_day",
        });
        try {
          await recordAvailableTodayToggleAttempt(db, {
            companySlug: company.slug,
            ipHash,
            enabled: true,
            changed: Boolean(status?.active),
          });
        } catch (err) {
          console.error("available-today enable rate-limit record failed", err);
        }
      } catch (err) {
        console.error("available-today enable migration missing?", err);
        return htmlPage(
          "Not available yet",
          `<p>Same-day availability is not ready on this environment yet.</p>
           <p><a href="${availableTodayManageAnchorUrl(token)}">Open manage page</a></p>`,
        );
      }

      if (!status?.active) {
        return htmlPage(
          "Could not enable",
          `<p>We could not mark ${company.name} as available today.</p>
           <p><a href="${availableTodayManageAnchorUrl(token)}">Open manage page</a></p>`,
        );
      }

      return htmlPage(
        "You're available today",
        `<p><strong>${company.name}</strong> is marked available for same-day / emergency jobs until the end of today (Michigan time).</p>
         <p>Homeowners will see an “Available today” badge, and urgent leads prefer available pros.</p>
         <p><a href="${availableTodayManageAnchorUrl(token)}">Adjust note or hours on your manage page</a></p>`,
      );
    }

    let status;
    try {
      status = await getCompanyAvailableToday(db, company.slug);
    } catch (err) {
      console.error("manage available-today GET migration missing?", err);
      return NextResponse.json(
        {
          error:
            "Available today is not available yet. Ask the operator to run migration 0044.",
        },
        { status: 503 },
      );
    }

    if (!status) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(
      {
        slug: company.slug,
        status,
        options: {
          durations: AVAILABLE_TODAY_DURATION_OPTIONS,
          noteMax: AVAILABLE_TODAY_NOTE_MAX,
        },
        enableUrl: `/api/manage/${token}/available-today/?action=enable`,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("manage available-today GET failed", err);
    return NextResponse.json(
      { error: "Unable to load availability" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (!isValidManageTokenFormat(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: {
    enabled?: unknown;
    duration?: unknown;
    until?: unknown;
    note?: unknown;
    afterHours?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const enabled = Boolean(body.enabled);
  const duration =
    typeof body.duration === "string" ? body.duration.trim() : null;
  const until =
    typeof body.until === "string"
      ? body.until
      : body.until === null
        ? null
        : undefined;
  const note =
    typeof body.note === "string"
      ? body.note
      : body.note === null
        ? null
        : undefined;
  const afterHours = Boolean(body.afterHours);

  const validationError = validateAvailableTodayInput({
    enabled,
    duration,
    until: until ?? null,
    note: note ?? null,
    afterHours,
  });
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashAvailableTodayIp(ip);
    let rateLimited = false;
    try {
      rateLimited = await isAvailableTodayToggleRateLimited(
        db,
        company.slug,
        ipHash,
      );
    } catch (err) {
      console.error("manage available-today rate-limit check failed", err);
    }
    if (rateLimited) {
      try {
        await recordAvailableTodayToggleAttempt(db, {
          companySlug: company.slug,
          ipHash,
          enabled,
          changed: false,
        });
      } catch (err) {
        console.error("manage available-today rate-limit record failed", err);
      }
      return NextResponse.json(
        { error: "Too many availability updates. Try again in an hour." },
        { status: 429 },
      );
    }

    let saved;
    try {
      saved = await setCompanyAvailableToday(db, company.slug, {
        enabled,
        duration: (duration as AvailableTodayDurationId | null) ?? "rest_of_day",
        until: until ?? null,
        note: note ?? null,
        afterHours,
      });
    } catch (err) {
      console.error("manage available-today PUT migration missing?", err);
      return NextResponse.json(
        {
          error:
            "Available today is not available yet. Ask the operator to run migration 0044.",
        },
        { status: 503 },
      );
    }

    if (!saved) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    try {
      await recordAvailableTodayToggleAttempt(db, {
        companySlug: company.slug,
        ipHash,
        enabled,
        changed: true,
      });
    } catch (err) {
      console.error("manage available-today rate-limit record failed", err);
    }

    const message = saved.active
      ? saved.afterHours
        ? "You're marked available today (including after-hours). Status expires automatically."
        : "You're marked available for same-day / emergency jobs today. Status expires automatically."
      : "Same-day availability turned off.";

    return NextResponse.json({
      slug: company.slug,
      status: saved,
      message,
    });
  } catch (err) {
    console.error("manage available-today PUT failed", err);
    return NextResponse.json(
      { error: "Unable to save availability" },
      { status: 500 },
    );
  }
}
