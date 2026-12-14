import { NextResponse } from "next/server";
import { getDb, getEnv } from "@/lib/db";
import {
  clientIpFromRequest,
  getThreadForCompanyLead,
  hashMessageWriteIp,
  isMessageWriteRateLimited,
  listThreadsByRoutingIds,
  messageActorKeyForCompany,
  parseMessageBody,
  postCompanyMessage,
  recordMessageWriteAttempt,
} from "@/lib/lead-messages";
import { getCompanyByManageToken } from "@/lib/listing-manage";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ token: string }> };

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
};

export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  const url = new URL(request.url);
  const routingId = Number(url.searchParams.get("routingId"));

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }

    if (!Number.isInteger(routingId) || routingId <= 0) {
      return NextResponse.json(
        { error: "routingId is required" },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }

    const map = await listThreadsByRoutingIds(db, [routingId]);
    const thread = map.get(routingId) ?? null;
    if (thread && thread.companySlug !== company.slug) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }

    // Confirm routing ownership even when no thread exists yet.
    if (!thread) {
      const routing = await db
        .prepare(
          `SELECT lead_id, company_slug FROM lead_routings WHERE id = ? LIMIT 1`,
        )
        .bind(routingId)
        .first<{ lead_id: number; company_slug: string }>();
      if (!routing || routing.company_slug !== company.slug) {
        return NextResponse.json(
          { error: "Not found" },
          { status: 404, headers: PRIVATE_HEADERS },
        );
      }
      const empty = await getThreadForCompanyLead(
        db,
        routing.lead_id,
        company.slug,
      );
      return NextResponse.json(
        { ok: true, thread: empty },
        { headers: PRIVATE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, thread },
      { headers: PRIVATE_HEADERS },
    );
  } catch (err) {
    console.error("manage lead messages GET failed", err);
    return NextResponse.json(
      { error: "Unable to load messages" },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { token } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }

  const routingId = Number(body.routingId ?? body.id);
  if (!Number.isInteger(routingId) || routingId <= 0) {
    return NextResponse.json(
      { error: "routingId is required" },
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
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashMessageWriteIp(ip);
    const actorKey = messageActorKeyForCompany(company.slug);
    if (await isMessageWriteRateLimited(db, actorKey, ipHash)) {
      return NextResponse.json(
        { error: "Too many messages — try again in an hour." },
        { status: 429, headers: PRIVATE_HEADERS },
      );
    }
    await recordMessageWriteAttempt(db, actorKey, ipHash);

    const result = await postCompanyMessage(
      {
        DB: db,
        RESEND_API_KEY: env.RESEND_API_KEY,
        NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
      },
      {
        companySlug: company.slug,
        routingId,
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
    console.error("manage lead messages POST failed", err);
    return NextResponse.json(
      { error: "Unable to send message" },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
