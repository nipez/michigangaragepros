import { NextResponse } from "next/server";
import {
  bumpRepairReplaceFunnel,
  REPAIR_REPLACE_FUNNEL_MAX_BODY_BYTES,
  clientIpFromRepairReplaceFunnelRequest,
  consumeRepairReplaceFunnelRateLimit,
  hashRepairReplaceFunnelIp,
  isRepairReplaceFunnelEvent,
} from "@/lib/repair-replace-funnel";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Public first-party repair-or-replace funnel counter.
 * Always returns 204 (fail open). No PII accepted.
 * Abuse protection mirrors diagnose-funnel: bot UA, body cap,
 * event allowlist, soft same-site referer, per-IP in-memory throttle.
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
        size > REPAIR_REPLACE_FUNNEL_MAX_BODY_BYTES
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
    if (!isRepairReplaceFunnelEvent(event)) {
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

    const ip = clientIpFromRepairReplaceFunnelRequest(request);
    const ipHash = await hashRepairReplaceFunnelIp(ip);
    if (consumeRepairReplaceFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpRepairReplaceFunnel(db, event);
  } catch (err) {
    console.error("repair-replace funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
