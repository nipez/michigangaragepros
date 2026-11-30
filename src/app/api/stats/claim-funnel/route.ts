import { NextResponse } from "next/server";
import {
  bumpClaimFunnel,
  CLAIM_FUNNEL_MAX_BODY_BYTES,
  clientIpFromClaimFunnelRequest,
  consumeClaimFunnelRateLimit,
  hashClaimFunnelIp,
  isClaimFunnelEvent,
} from "@/lib/claim-funnel";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Public first-party claim funnel counter.
 * Always returns 204 (fail open). No PII accepted.
 * Abuse protection: bot UA filter, body size cap, event allowlist,
 * soft same-site referer check, per-IP in-memory throttle.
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
      if (Number.isFinite(size) && size > CLAIM_FUNNEL_MAX_BODY_BYTES) {
        return new NextResponse(null, { status: 204 });
      }
    }

    let body: { event?: unknown };
    try {
      body = (await request.json()) as { event?: unknown };
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    // Strict allowlist — reject anything outside view|search|start|submit.
    if (typeof body.event !== "string") {
      return new NextResponse(null, { status: 204 });
    }
    const event = body.event.trim();
    if (!isClaimFunnelEvent(event)) {
      return new NextResponse(null, { status: 204 });
    }

    // Soft origin check: prefer same-site referers; allow missing (sendBeacon).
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

    const ip = clientIpFromClaimFunnelRequest(request);
    const ipHash = await hashClaimFunnelIp(ip);
    if (consumeClaimFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpClaimFunnel(db, event);
  } catch (err) {
    console.error("claim funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
