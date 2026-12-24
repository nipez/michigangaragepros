import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";
import {
  bumpZipSearchFunnel,
  ZIP_SEARCH_FUNNEL_MAX_BODY_BYTES,
  clientIpFromZipSearchFunnelRequest,
  consumeZipSearchFunnelRateLimit,
  hashZipSearchFunnelIp,
  isZipSearchFunnelEvent,
} from "@/lib/zip-search-funnel";

export const runtime = "nodejs";

/**
 * Public first-party ZIP search funnel counter.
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
      if (Number.isFinite(size) && size > ZIP_SEARCH_FUNNEL_MAX_BODY_BYTES) {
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
    if (!isZipSearchFunnelEvent(event)) {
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

    const ip = clientIpFromZipSearchFunnelRequest(request);
    const ipHash = await hashZipSearchFunnelIp(ip);
    if (consumeZipSearchFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpZipSearchFunnel(db, event);
  } catch (err) {
    console.error("zip search funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
