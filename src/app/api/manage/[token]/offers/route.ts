import { NextResponse } from "next/server";
import {
  clientIpFromRequest,
  createCompanyOffer,
  endCompanyOffer,
  hashOfferWriteIp,
  isOfferWriteRateLimited,
  listCompanyOffers,
  maxAllowedEndsOn,
  MAX_ACTIVE_OFFERS,
  MAX_DETAILS_LEN,
  MAX_FINE_PRINT_LEN,
  MAX_OFFER_DAYS,
  MAX_TITLE_LEN,
  normalizeOfferFields,
  recordOfferWriteAttempt,
  updateCompanyOffer,
} from "@/lib/company-offers";
import { getDb } from "@/lib/db";
import { getCompanyByManageToken } from "@/lib/listing-manage";
import { utcDay } from "@/lib/listing-stats";
import { notifyOperator } from "@/lib/notify";
import { formatOfferNotify } from "@/lib/notify-offer";
import { getOfferCompanyPerformance } from "@/lib/offer-stats";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const [offers, performance] = await Promise.all([
      listCompanyOffers(db, company.slug),
      getOfferCompanyPerformance(db, company.slug).catch(() => null),
    ]);

    const today = utcDay();
    return NextResponse.json(
      {
        slug: company.slug,
        name: company.name,
        today,
        maxActive: MAX_ACTIVE_OFFERS,
        maxDays: MAX_OFFER_DAYS,
        maxEndsOn: maxAllowedEndsOn(today),
        limits: {
          title: MAX_TITLE_LEN,
          details: MAX_DETAILS_LEN,
          finePrint: MAX_FINE_PRINT_LEN,
        },
        offers,
        performance,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("manage offers GET failed", err);
    return NextResponse.json({ error: "Unable to load offers" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { token } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashOfferWriteIp(ip);
    if (await isOfferWriteRateLimited(db, company.slug, ipHash)) {
      return NextResponse.json(
        { error: "Too many offer updates — try again in an hour." },
        { status: 429 },
      );
    }
    await recordOfferWriteAttempt(db, company.slug, ipHash);

    const action =
      typeof body.action === "string" ? body.action.trim().toLowerCase() : "create";

    if (action === "end") {
      const id = Number(body.id);
      if (!id) {
        return NextResponse.json({ error: "Offer id is required" }, { status: 400 });
      }
      const ended = await endCompanyOffer(db, company.slug, id);
      if (!ended.ok) {
        return NextResponse.json({ error: ended.error }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        id,
        message: "Offer ended. It no longer appears on your public page.",
      });
    }

    if (action === "update") {
      const id = Number(body.id);
      if (!id) {
        return NextResponse.json({ error: "Offer id is required" }, { status: 400 });
      }
      const fields = normalizeOfferFields(body);
      const updated = await updateCompanyOffer(db, company.slug, id, fields);
      if (!updated.ok) {
        return NextResponse.json({ error: updated.error }, { status: 400 });
      }

      await notifyOperator(
        formatOfferNotify({
          id,
          companyName: company.name,
          companySlug: company.slug,
          title: fields.title,
          endsOn: fields.endsOn,
        }),
      );

      return NextResponse.json({
        ok: true,
        id,
        message:
          "Offer update submitted for review. It stays off your public page until approved again.",
      });
    }

    // create (default)
    const fields = normalizeOfferFields(body);
    const created = await createCompanyOffer(db, company.slug, fields);
    if (!created.ok) {
      return NextResponse.json({ error: created.error }, { status: 400 });
    }

    await notifyOperator(
      formatOfferNotify({
        id: created.id,
        companyName: company.name,
        companySlug: company.slug,
        title: fields.title,
        endsOn: fields.endsOn,
      }),
    );

    return NextResponse.json({
      ok: true,
      id: created.id,
      message:
        "Offer submitted for review. It appears on your public page after approval.",
    });
  } catch (err) {
    console.error("manage offers POST failed", err);
    return NextResponse.json(
      { error: "Unable to save offer" },
      { status: 500 },
    );
  }
}
