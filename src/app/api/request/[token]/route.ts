import { NextResponse } from "next/server";
import { getDb, getEnv } from "@/lib/db";
import {
  buildTrackerPageModel,
  clientIpFromRequest,
  consumeRequestTrackerRateLimit,
  isValidTrackingTokenFormat,
  loadLeadByTrackingToken,
  recordTrackerClose,
  recordTrackerHired,
  recordTrackerStillNeedHelp,
  type TrackerAction,
} from "@/lib/request-tracker";

export const runtime = "nodejs";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

type RouteParams = { params: Promise<{ token: string }> };

const ACTIONS = new Set<TrackerAction>([
  "hired",
  "still_need_help",
  "close",
]);

export async function GET(_request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!isValidTrackingTokenFormat(token)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: PRIVATE_HEADERS },
    );
  }

  try {
    const db = await getDb();
    const lead = await loadLeadByTrackingToken(db, token);
    if (!lead) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }
    const tracker = await buildTrackerPageModel(db, lead);
    return NextResponse.json(
      { ok: true, tracker },
      { headers: PRIVATE_HEADERS },
    );
  } catch (err) {
    console.error("api request tracker GET failed", err);
    return NextResponse.json(
      { error: "Unable to load request" },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  const { token } = await params;
  if (!isValidTrackingTokenFormat(token)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: PRIVATE_HEADERS },
    );
  }

  let body: { action?: unknown; companySlug?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }

  const actionRaw =
    typeof body.action === "string" ? body.action.trim() : "";
  if (!ACTIONS.has(actionRaw as TrackerAction)) {
    return NextResponse.json(
      { error: "action must be hired | still_need_help | close" },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }
  const action = actionRaw as TrackerAction;
  const companySlug =
    typeof body.companySlug === "string" ? body.companySlug.trim() : "";

  const ip = clientIpFromRequest(request);
  const limited =
    consumeRequestTrackerRateLimit(`token:${token}`) ||
    consumeRequestTrackerRateLimit(`ip:${ip}`);
  if (limited) {
    return NextResponse.json(
      { error: "Too many updates — try again in a bit" },
      { status: 429, headers: PRIVATE_HEADERS },
    );
  }

  try {
    const db = await getDb();
    const lead = await loadLeadByTrackingToken(db, token);
    if (!lead) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }

    if (action === "hired") {
      const env = await getEnv();
      const result = await recordTrackerHired(
        db,
        lead.id,
        companySlug || null,
        {
          DB: db,
          RESEND_API_KEY: env.RESEND_API_KEY,
          NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
        },
      );
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error || "Unable to save" },
          {
            status: result.alreadyResponded ? 409 : 400,
            headers: PRIVATE_HEADERS,
          },
        );
      }
      const refreshed = await loadLeadByTrackingToken(db, token);
      const tracker = refreshed
        ? await buildTrackerPageModel(db, refreshed)
        : null;
      return NextResponse.json(
        {
          ok: true,
          alreadyResponded: result.alreadyResponded,
          reviewUrl: result.reviewUrl,
          companyName: result.companyName,
          tracker,
        },
        { headers: PRIVATE_HEADERS },
      );
    }

    if (action === "still_need_help") {
      const env = await getEnv();
      const result = await recordTrackerStillNeedHelp(
        {
          DB: db,
          RESEND_API_KEY: env.RESEND_API_KEY,
          NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
        },
        lead.id,
      );
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error || "Unable to save" },
          {
            status: result.alreadyResponded ? 409 : 400,
            headers: PRIVATE_HEADERS,
          },
        );
      }
      const refreshed = await loadLeadByTrackingToken(db, token);
      const tracker = refreshed
        ? await buildTrackerPageModel(db, refreshed)
        : null;
      return NextResponse.json(
        {
          ok: true,
          alreadyResponded: result.alreadyResponded,
          routedSlug: result.routedSlug,
          flaggedAdmin: result.flaggedAdmin,
          tracker,
        },
        { headers: PRIVATE_HEADERS },
      );
    }

    // close
    const result = await recordTrackerClose(db, lead.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Unable to close" },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }
    const refreshed = await loadLeadByTrackingToken(db, token);
    const tracker = refreshed
      ? await buildTrackerPageModel(db, refreshed)
      : null;
    return NextResponse.json(
      {
        ok: true,
        alreadyClosed: result.alreadyClosed,
        tracker,
      },
      { headers: PRIVATE_HEADERS },
    );
  } catch (err) {
    console.error("api request tracker POST failed", err);
    return NextResponse.json(
      { error: "Unable to save right now" },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
