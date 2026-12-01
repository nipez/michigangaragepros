import { NextResponse } from "next/server";
import {
  bumpDiagnoseFunnel,
  DIAGNOSE_FUNNEL_MAX_BODY_BYTES,
  clientIpFromDiagnoseFunnelRequest,
  consumeDiagnoseFunnelRateLimit,
  hashDiagnoseFunnelIp,
  isDiagnoseFunnelEvent,
} from "@/lib/diagnose-funnel";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";

export const runtime = "nodejs";

/**
 * Public first-party diagnose funnel counter.
 * Always returns 204 (fail open). No PII accepted.
 * Abuse protection mirrors claim-funnel (PR 71): bot UA, body cap,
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
      if (Number.isFinite(size) && size > DIAGNOSE_FUNNEL_MAX_BODY_BYTES) {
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
    if (!isDiagnoseFunnelEvent(event)) {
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

    const ip = clientIpFromDiagnoseFunnelRequest(request);
    const ipHash = await hashDiagnoseFunnelIp(ip);
    if (consumeDiagnoseFunnelRateLimit(ipHash)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = await getDb();
    await bumpDiagnoseFunnel(db, event);
  } catch (err) {
    console.error("diagnose funnel event failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
