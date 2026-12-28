import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";
import {
  bumpHoursFilterFunnel,
  clientIpFromRequest,
  consumeHoursFilterFunnelRateLimit,
  hashHoursEditIp,
  HOURS_FILTER_FUNNEL_MAX_BODY_BYTES,
  isHoursFilterFunnelEvent,
} from "@/lib/business-hours";

export const runtime = "nodejs";

/**
 * Public first-party Open now / 24/7 filter counter.
 * Always returns 204 (fail open). No PII accepted.
 */
export async function POST(request: Request) {
  try {
    const ua = request.headers.get("user-agent");
    if (isLikelyBot(ua)) {
      return new NextResponse(null, { status: 204 });
    }

    const contentLength = request.headers.get("content-length");
    if (contentLength) {
      const size = Number(contentLength);
      if (
        Number.isFinite(size) &&
        size > HOURS_FILTER_FUNNEL_MAX_BODY_BYTES
      ) {
        return new NextResponse(null, { status: 204 });
      }
    }

    let body: { event?: unknown };
    try {
      body = (await request.json()) as { event?: unknown };
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    if (typeof body.event !== "string") {
      return new NextResponse(null, { status: 204 });
    }
    const event = body.event.trim();
    if (!isHoursFilterFunnelEvent(event)) {
      return new NextResponse(null, { status: 204 });
    }

    const referer = request.headers.get("referer") ?? "";
    if (referer) {
      try {
        const host = new URL(referer).hostname.toLowerCase();
        const ok =
          host === "michigangaragepros.com" ||
          host.endsWith(".michigangaragepros.com") ||
          host === "localhost" ||
          host.endsWith(".workers.dev") ||
          host.endsWith(".pages.dev");
        if (!ok) {
          return new NextResponse(null, { status: 204 });
        }
      } catch {
        return new NextResponse(null, { status: 204 });
      }
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashHoursEditIp(ip);
    if (consumeHoursFilterFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpHoursFilterFunnel(db, event);
  } catch (err) {
    console.error("hours filter funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
