import { NextResponse } from "next/server";
import { getDb, getEnv } from "@/lib/db";
import {
  clientIpFromRequest,
  hashQuoteResponseWriteIp,
  isQuoteResponseWriteRateLimited,
  listResponsesByRoutingIds,
  parseQuoteResponseBody,
  recordQuoteResponseWriteAttempt,
  upsertCompanyQuoteResponse,
} from "@/lib/lead-quote-responses";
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

    const map = await listResponsesByRoutingIds(db, [routingId]);
    const response = map.get(routingId) ?? null;
    if (response && response.companySlug !== company.slug) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, response },
      { headers: PRIVATE_HEADERS },
    );
  } catch (err) {
    console.error("manage lead response GET failed", err);
    return NextResponse.json(
      { error: "Unable to load response" },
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

  const parsed = parseQuoteResponseBody(body);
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
    const ipHash = await hashQuoteResponseWriteIp(ip);
    if (await isQuoteResponseWriteRateLimited(db, company.slug, ipHash)) {
      return NextResponse.json(
        { error: "Too many responses — try again in an hour." },
        { status: 429, headers: PRIVATE_HEADERS },
      );
    }
    await recordQuoteResponseWriteAttempt(db, company.slug, ipHash);

    const result = await upsertCompanyQuoteResponse(
      {
        DB: db,
        RESEND_API_KEY: env.RESEND_API_KEY,
        NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
      },
      {
        companySlug: company.slug,
        routingId,
        fields: parsed,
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
        created: result.created,
        response: result.response,
        reroutedSlug: result.reroutedSlug,
        flaggedAdmin: result.flaggedAdmin,
      },
      { headers: PRIVATE_HEADERS },
    );
  } catch (err) {
    console.error("manage lead response POST failed", err);
    return NextResponse.json(
      { error: "Unable to save response" },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
