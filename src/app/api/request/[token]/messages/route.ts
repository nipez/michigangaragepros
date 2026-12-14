import { NextResponse } from "next/server";
import { getDb, getEnv } from "@/lib/db";
import {
  clientIpFromRequest,
  hashMessageWriteIp,
  isMessageWriteRateLimited,
  messageActorKeyForLead,
  parseMessageBody,
  postHomeownerMessage,
  recordMessageWriteAttempt,
} from "@/lib/lead-messages";
import {
  isValidTrackingTokenFormat,
  loadLeadByTrackingToken,
} from "@/lib/request-tracker";

export const runtime = "nodejs";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

type RouteParams = { params: Promise<{ token: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!isValidTrackingTokenFormat(token)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: PRIVATE_HEADERS },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }

  const companySlug =
    typeof body.companySlug === "string"
      ? body.companySlug.trim()
      : typeof body.company_slug === "string"
        ? body.company_slug.trim()
        : "";
  if (!companySlug) {
    return NextResponse.json(
      { error: "companySlug is required" },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }

  const parsed = parseMessageBody(body);
  if ("error" in parsed) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }

  try {
    const db = await getDb();
    const env = await getEnv();
    const lead = await loadLeadByTrackingToken(db, token);
    if (!lead) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashMessageWriteIp(ip);
    const actorKey = messageActorKeyForLead(lead.id);
    if (await isMessageWriteRateLimited(db, actorKey, ipHash)) {
      return NextResponse.json(
        { error: "Too many messages — try again in a bit." },
        { status: 429, headers: PRIVATE_HEADERS },
      );
    }
    await recordMessageWriteAttempt(db, actorKey, ipHash);

    const result = await postHomeownerMessage(
      {
        DB: db,
        RESEND_API_KEY: env.RESEND_API_KEY,
        NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
      },
      {
        leadId: lead.id,
        companySlug,
        body: parsed.body,
      },
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400, headers: PRIVATE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: result.message,
        thread: result.thread,
      },
      { headers: PRIVATE_HEADERS },
    );
  } catch (err) {
    console.error("api request messages POST failed", err);
    return NextResponse.json(
      { error: "Unable to send message" },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
