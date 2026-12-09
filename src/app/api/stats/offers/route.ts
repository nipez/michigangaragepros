import { NextResponse } from "next/server";
import { getOfferById, isOfferPubliclyLive } from "@/lib/company-offers";
import { getDb } from "@/lib/db";
import { isLikelyBot } from "@/lib/listing-stats";
import {
  bumpOfferStat,
  clientIpFromOfferStatsRequest,
  consumeOfferStatsRateLimit,
  hashOfferStatsIp,
  isOfferStatEvent,
  OFFER_STATS_MAX_BODY_BYTES,
  type OfferStatEvent,
} from "@/lib/offer-stats";

export const runtime = "nodejs";

type Body = {
  slug?: string;
  event?: string;
  offerId?: number;
};

/**
 * Public beacon for offer views / quote clicks.
 * Fail-open: always 204 except on hard malformed input.
 */
export async function POST(request: Request) {
  const ua = request.headers.get("user-agent");
  if (isLikelyBot(ua)) {
    return new NextResponse(null, { status: 204 });
  }

  const ip = clientIpFromOfferStatsRequest(request);
  const ipHash = await hashOfferStatsIp(ip);
  if (consumeOfferStatsRateLimit(ipHash)) {
    return new NextResponse(null, { status: 204 });
  }

  let body: Body;
  try {
    const raw = await request.text();
    if (!raw || raw.length > OFFER_STATS_MAX_BODY_BYTES) {
      return new NextResponse(null, { status: 204 });
    }
    body = JSON.parse(raw) as Body;
  } catch {
    return new NextResponse(null, { status: 204 });
  }

  const slug = (body.slug ?? "").trim();
  const event = (body.event ?? "").trim();
  if (!slug || !isOfferStatEvent(event)) {
    return new NextResponse(null, { status: 204 });
  }

  try {
    const db = await getDb();
    const offerId = Number(body.offerId);
    if (offerId > 0) {
      const offer = await getOfferById(db, Math.floor(offerId));
      if (
        !offer ||
        offer.companySlug !== slug ||
        !isOfferPubliclyLive(offer)
      ) {
        return new NextResponse(null, { status: 204 });
      }
    } else {
      // Without offer id, still require the company slug to exist.
      const row = await db
        .prepare(`SELECT slug FROM companies WHERE slug = ? LIMIT 1`)
        .bind(slug)
        .first<{ slug: string }>();
      if (!row) return new NextResponse(null, { status: 204 });
    }

    await bumpOfferStat(db, slug, event as OfferStatEvent);
  } catch (err) {
    console.error("offer stats beacon failed", err);
  }

  return new NextResponse(null, { status: 204 });
}
