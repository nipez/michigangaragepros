import { NextResponse } from "next/server";
import {
  bumpCompareFunnel,
  COMPARE_FUNNEL_MAX_BODY_BYTES,
  clientIpFromCompareFunnelRequest,
  consumeCompareFunnelRateLimit,
  hashCompareFunnelIp,
  isCompareFunnelEvent,
} from "@/lib/compare-funnel";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Public first-party compare funnel counter.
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
      if (Number.isFinite(size) && size > COMPARE_FUNNEL_MAX_BODY_BYTES) {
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
    // "submit" is server-side only (POST /api/leads/) — ignore client beacons.
    if (!isCompareFunnelEvent(event) || event === "submit") {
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

    const ip = clientIpFromCompareFunnelRequest(request);
    const ipHash = await hashCompareFunnelIp(ip);
    if (consumeCompareFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpCompareFunnel(db, event);
  } catch (err) {
    console.error("compare funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
