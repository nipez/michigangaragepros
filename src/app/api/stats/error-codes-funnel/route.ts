import { NextResponse } from "next/server";
import {
  bumpErrorCodesFunnel,
  ERROR_CODES_FUNNEL_MAX_BODY_BYTES,
  clientIpFromErrorCodesFunnelRequest,
  consumeErrorCodesFunnelRateLimit,
  hashErrorCodesFunnelIp,
  isErrorCodesFunnelEvent,
} from "@/lib/error-codes-funnel";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Public first-party opener error-codes funnel counter.
 * Always returns 204 (fail open). No PII accepted.
 * Abuse protection mirrors estimate-funnel: bot UA, body cap,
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
      if (Number.isFinite(size) && size > ERROR_CODES_FUNNEL_MAX_BODY_BYTES) {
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
    if (!isErrorCodesFunnelEvent(event)) {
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

    const ip = clientIpFromErrorCodesFunnelRequest(request);
    const ipHash = await hashErrorCodesFunnelIp(ip);
    if (consumeErrorCodesFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpErrorCodesFunnel(db, event);
  } catch (err) {
    console.error("error-codes funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
