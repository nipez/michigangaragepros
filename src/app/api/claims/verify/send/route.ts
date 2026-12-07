import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  clientIpFromClaimVerifyRequest,
  hashClaimVerifyIp,
  loadListingVerifyContact,
  resolveClaimVerifyOption,
} from "@/lib/claim-verify";
import { sendClaimVerificationCode } from "@/lib/claim-verify-send";
import { getCompanyClaimStatus } from "@/lib/claimStatus";

export const runtime = "nodejs";

/**
 * Resend a short-lived ownership verification code for a pending claim.
 * Rate-limited per IP, email, and listing.
 */
export async function POST(request: Request) {
  let body: { claimId?: number; email?: string };
  try {
    body = (await request.json()) as { claimId?: number; email?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const claimId = Number(body.claimId);
  const email = (body.email ?? "").trim().toLowerCase();
  if (!claimId || !email) {
    return NextResponse.json(
      { error: "claimId and email are required" },
      { status: 400 },
    );
  }

  try {
    const db = await getDb();
    const claim = await db
      .prepare(
        `SELECT id, company_name, company_slug, email, status
         FROM claim_requests WHERE id = ? LIMIT 1`,
      )
      .bind(claimId)
      .first<{
        id: number;
        company_name: string;
        company_slug: string | null;
        email: string | null;
        status: string;
      }>();

    if (!claim) {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }

    if (claim.status !== "pending" && claim.status !== "new") {
      return NextResponse.json(
        { error: "This claim is no longer awaiting verification" },
        { status: 409 },
      );
    }

    const claimEmail = (claim.email ?? "").trim().toLowerCase();
    if (!claimEmail || claimEmail !== email) {
      return NextResponse.json(
        { error: "Email does not match this claim request" },
        { status: 403 },
      );
    }

    const slug = (claim.company_slug ?? "").trim();
    if (!slug) {
      return NextResponse.json(
        { error: "Self-serve verification is only available for listed companies" },
        { status: 400 },
      );
    }

    const listingStatus = await getCompanyClaimStatus(slug);
    if (listingStatus === "claimed") {
      return NextResponse.json(
        { error: "This company page is already claimed" },
        { status: 409 },
      );
    }

    const listing = await loadListingVerifyContact(db, slug);
    const option = resolveClaimVerifyOption({
      listing,
      claimantEmail: claimEmail,
    });
    if (!option) {
      return NextResponse.json(
        {
          error:
            "No self-serve verification method is available for this listing",
        },
        { status: 400 },
      );
    }

    const ip = clientIpFromClaimVerifyRequest(request);
    const ipHash = await hashClaimVerifyIp(ip);
    const sent = await sendClaimVerificationCode(db, {
      claimId,
      companySlug: slug,
      companyName: claim.company_name,
      option,
      ipHash,
    });

    if (!sent.ok) {
      return NextResponse.json({ error: sent.error }, { status: sent.status });
    }

    return NextResponse.json({
      ok: true,
      method: sent.method,
      maskedEmail: sent.maskedEmail,
      codeSent: true,
    });
  } catch (err) {
    console.error("claim verify send failed", err);
    return NextResponse.json(
      { error: "Unable to send verification code right now" },
      { status: 500 },
    );
  }
}
