import { NextResponse } from "next/server";
import { bumpCompareFunnel } from "@/lib/compare-funnel";
import {
  normalizeCompareSlugs,
  serializeCompareSlugs,
} from "@/lib/compare-shortlist";
import { resolveShownOfferForLead } from "@/lib/company-offers";
import { getDb, getEnv } from "@/lib/db";
import { isStepValid, type Lead } from "@/lib/lead";
import { availableTodayEnableUrlForSlug } from "@/lib/available-today";
import {
  filterNewRecipients,
  listExistingRoutingSlugs,
  persistLeadRouting,
  resolveLeadRecipients,
} from "@/lib/lead-routing";
import {
  formatCompanyLeadNotify,
  formatLeadNotify,
  notifyCompany,
  notifyOperator,
} from "@/lib/notify";
import { normalizeQuoteSourcePage } from "@/lib/quote-links";
import { bumpQuoteFunnel } from "@/lib/quote-funnel";
import {
  attachLeadPhotosByUploadTokens,
  parseLeadPhotoTokens,
  type LeadPhotoView,
} from "@/lib/lead-photos";
import {
  formatHomeownerLeadConfirmation,
  generateTrackingToken,
  requestTrackerPath,
  requestTrackerUrl,
  sendHomeownerLeadConfirmation,
} from "@/lib/request-tracker";

export const runtime = "nodejs";

type LeadBody = Lead & {
  companySlug?: string;
  sourcePage?: string;
  compareSlugs?: unknown;
  offerId?: unknown;
  photoTokens?: unknown;
};

function parseCompareSlugs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return normalizeCompareSlugs(
    raw.map((v) => (typeof v === "string" ? v : "")),
  );
}

function validateLead(lead: LeadBody): string | null {
  if (!isStepValid(1, lead)) return "Service is required";
  if (!isStepValid(2, lead)) return "Issue is required";
  if (!isStepValid(3, lead)) return "Valid ZIP is required";
  if (!isStepValid(4, lead)) return "Name and phone or email are required";
  if (!isStepValid(5, lead)) return "Urgency is required";
  return null;
}

export async function POST(request: Request) {
  let body: LeadBody;
  try {
    body = (await request.json()) as LeadBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const error = validateLead(body);
  if (error) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const service = body.service.trim();
  const issue = body.issue.trim();
  const zip = body.zip.trim();
  const name = body.name.trim();
  const phone = body.phone.trim() || null;
  const email = body.email.trim() || null;
  const timing = body.timing.trim();
  const compareSlugs = parseCompareSlugs(body.compareSlugs);
  const companySlug =
    body.companySlug?.trim() ||
    (compareSlugs.length === 1 ? compareSlugs[0] : null) ||
    null;
  const sourcePage = normalizeQuoteSourcePage(body.sourcePage);
  const compareSlugsJson = serializeCompareSlugs(compareSlugs);
  const rawOfferId = Number(
    body.offerId ?? (body as { offer_id?: unknown }).offer_id,
  );
  const requestedOfferId =
    Number.isFinite(rawOfferId) && rawOfferId > 0
      ? Math.floor(rawOfferId)
      : null;

  const photoTokensParsed = parseLeadPhotoTokens(body.photoTokens);
  if ("error" in photoTokensParsed) {
    return NextResponse.json(
      { error: photoTokensParsed.error },
      { status: 400 },
    );
  }
  const photoTokens = photoTokensParsed;

  try {
    const db = await getDb();
    const shownOffer = await resolveShownOfferForLead(
      db,
      requestedOfferId,
      companySlug,
      compareSlugs,
    ).catch(() => null);
    const trackingToken = generateTrackingToken();
    const result = await db
      .prepare(
        `INSERT INTO leads (service, issue, zip, name, phone, email, timing, company_slug, source_page, compare_slugs, tracking_token, offer_id, offer_title)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        service,
        issue,
        zip,
        name,
        phone,
        email,
        timing,
        companySlug,
        sourcePage,
        compareSlugsJson,
        trackingToken,
        shownOffer?.id ?? null,
        shownOffer?.title ?? null,
      )
      .run();

    const id = result.meta.last_row_id;
    const trackingPath = requestTrackerPath(trackingToken);
    const trackingUrl = requestTrackerUrl(trackingToken);

    let attachedPhotos: LeadPhotoView[] = [];
    if (id != null && photoTokens.length > 0) {
      try {
        attachedPhotos = await attachLeadPhotosByUploadTokens(
          db,
          Number(id),
          photoTokens,
        );
      } catch (photoErr) {
        // Soft-fail: lead is saved; photos are optional.
        console.error("lead photo attach failed", photoErr);
      }
    }
    const photoUrls = attachedPhotos.map((p) => p.url);

    // Server-side submit counter (complements client beacon; bot-tolerant client may miss).
    try {
      await bumpQuoteFunnel(db, "submit", sourcePage);
    } catch (funnelErr) {
      console.error("quote funnel submit bump failed", funnelErr);
    }

    if (sourcePage === "compare") {
      try {
        await bumpCompareFunnel(db, "submit");
      } catch (funnelErr) {
        console.error("compare funnel submit bump failed", funnelErr);
      }
    }

    // Operator notify stays on every lead (additive company notify below).
    await notifyOperator(
      formatLeadNotify({
        id: id ?? "unknown",
        service,
        issue,
        zip,
        name,
        phone,
        email,
        timing,
        companySlug,
        sourcePage,
        compareSlugs,
        offerId: shownOffer?.id ?? null,
        offerTitle: shownOffer?.title ?? null,
        photoUrls,
      }),
    );

    let routedCount = 0;

    // Best-effort company routing — never fail the lead save.
    if (id != null) {
      try {
        const recipients = await resolveLeadRecipients(db, {
          zip,
          companySlug,
          compareSlugs,
          service,
          timing,
        });
        // Idempotent: one email + inbox row per lead per company, even on retries.
        const already = await listExistingRoutingSlugs(db, Number(id));
        const fresh = filterNewRecipients(recipients, already);
        const routed: Array<(typeof recipients)[number] & { emailed: boolean }> =
          [];
        for (const recipient of fresh) {
          const enableUrl = await availableTodayEnableUrlForSlug(
            db,
            recipient.companySlug,
          );
          const emailed = await notifyCompany(
            recipient.email,
            formatCompanyLeadNotify({
              id,
              companyName: recipient.companyName,
              service,
              issue,
              zip,
              name,
              phone,
              email,
              timing,
              reason: recipient.reason,
              sourcePage,
              // Only the company that authored the shown offer gets the honor note.
              offerTitle:
                shownOffer &&
                shownOffer.companySlug === recipient.companySlug
                  ? shownOffer.title
                  : null,
              photoUrls,
              availableTodayEnableUrl: enableUrl,
            }),
          );
          routed.push({ ...recipient, emailed });
        }
        await persistLeadRouting(db, Number(id), routed);
        // Homeowner done screen: how many claimed pros were matched.
        routedCount = recipients.length;
      } catch (routeErr) {
        console.error("lead routing failed", routeErr);
      }

      // Soft-fail homeowner confirmation with tracker link (Resend optional).
      if (email) {
        try {
          const env = await getEnv();
          const payload = formatHomeownerLeadConfirmation({
            homeownerName: name,
            service,
            zip,
            trackUrl: trackingUrl,
            routedCount,
          });
          await sendHomeownerLeadConfirmation(
            {
              DB: db,
              RESEND_API_KEY: env.RESEND_API_KEY,
              NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL,
            },
            email,
            payload,
          );
        } catch (confirmErr) {
          console.error("homeowner confirmation email failed", confirmErr);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      id,
      routedCount,
      trackingToken,
      trackingPath,
      trackingUrl,
      photoCount: attachedPhotos.length,
    });
  } catch (err) {
    console.error("lead insert failed", err);
    return NextResponse.json(
      { error: "Unable to save lead right now" },
      { status: 500 },
    );
  }
}
