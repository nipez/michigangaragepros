import { NextResponse } from "next/server";
import { getDb, getEnv } from "@/lib/db";
import { signupMaintenanceReminder } from "@/lib/maintenance-reminders";

export const runtime = "nodejs";

/**
 * Public POST /api/reminders/signup/
 * Body: { email, location?, citySlug?, zip?, sourcePage?, website? }
 */
export async function POST(request: Request) {
  let body: {
    email?: unknown;
    location?: unknown;
    citySlug?: unknown;
    zip?: unknown;
    sourcePage?: unknown;
    website?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const env = await getEnv();
    const db = await getDb();
    const result = await signupMaintenanceReminder(
      {
        DB: db,
        RESEND_API_KEY: env.RESEND_API_KEY,
        NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
      },
      {
        email: typeof body.email === "string" ? body.email : "",
        location: typeof body.location === "string" ? body.location : "",
        citySlug: typeof body.citySlug === "string" ? body.citySlug : "",
        zip: typeof body.zip === "string" ? body.zip : "",
        sourcePage:
          typeof body.sourcePage === "string" ? body.sourcePage : "other",
        website: typeof body.website === "string" ? body.website : "",
      },
      request,
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    return NextResponse.json(
      { ok: true, message: result.message },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("reminders signup POST failed", err);
    return NextResponse.json(
      { error: "Unable to process signup right now." },
      { status: 500 },
    );
  }
}
