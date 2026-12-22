import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { unsubscribeMaintenanceReminder } from "@/lib/maintenance-reminders";

export const runtime = "nodejs";

const DONE_PATH = "/reminders/unsubscribed/";

function tokenFromRequest(request: Request): string {
  const url = new URL(request.url);
  return (url.searchParams.get("t") ?? "").trim();
}

function doneRedirect(request: Request, err?: string): NextResponse {
  const url = new URL(DONE_PATH, request.url);
  if (err) url.searchParams.set("err", err);
  return NextResponse.redirect(url, { status: 303 });
}

async function handleUnsubscribe(request: Request): Promise<NextResponse> {
  const token = tokenFromRequest(request);

  // RFC 8058 one-click may POST with List-Unsubscribe=One-Click body;
  // token still comes from the List-Unsubscribe URL query.
  if (!token) {
    return doneRedirect(request, "missing");
  }

  try {
    const db = await getDb();
    const result = await unsubscribeMaintenanceReminder(db, token);
    if (!result.ok) {
      return doneRedirect(request, "invalid");
    }
    return doneRedirect(request);
  } catch (err) {
    console.error("reminders unsubscribe failed", err);
    return doneRedirect(request, "error");
  }
}

/** One-click unsubscribe (email link). */
export async function GET(request: Request) {
  return handleUnsubscribe(request);
}

/** List-Unsubscribe-Post one-click (RFC 8058). */
export async function POST(request: Request) {
  return handleUnsubscribe(request);
}
