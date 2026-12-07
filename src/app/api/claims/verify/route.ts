import { NextResponse } from "next/server";
import { approveClaimRequest } from "@/lib/claim-approve";
import { bumpClaimFunnel } from "@/lib/claim-funnel";
import { consumeClaimVerifyCode } from "@/lib/claim-verify";
import { getCompanyClaimStatus } from "@/lib/claimStatus";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Verify a one-time ownership code and auto-approve the pending claim.
 * No ownership is granted without a verified code.
 */
export async function POST(request: Request) {
  let body: { claimId?: number; email?: string; code?: string };
  try {
    body = (await request.json()) as {
      claimId?: number;
      email?: string;
      code?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const claimId = Number(body.claimId);
  const email = (body.email ?? "").trim().toLowerCase();
  const code = String(body.code ?? "").trim();

  if (!claimId || !email || !code) {
    return NextResponse.json(
      { error: "claimId, email, and code are required" },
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

    if (claim.status === "approved") {
      return NextResponse.json(
        { error: "This claim is already approved" },
        { status: 409 },
      );
    }

    if (claim.status !== "pending" && claim.status !== "new") {
      return NextResponse.json(
        { error: "This claim cannot be verified" },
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

    // Respect duplicate / already-claimed blocking.
    const listingStatus = await getCompanyClaimStatus(slug);
    if (listingStatus === "claimed") {
      return NextResponse.json(
        { error: "This company page is already claimed" },
        { status: 409 },
      );
    }

    const consumed = await consumeClaimVerifyCode(db, { claimId, code });
    if (!consumed.ok) {
      return NextResponse.json(
        { error: consumed.error },
        { status: consumed.status },
      );
    }

    // Re-check after consuming the code to reduce race with concurrent claims.
    const stillOpen = await getCompanyClaimStatus(slug);
    if (stillOpen === "claimed") {
      return NextResponse.json(
        { error: "This company page is already claimed" },
        { status: 409 },
      );
    }

    const approved = await approveClaimRequest(db, {
      claimId,
      companySlug: slug,
      companyName: claim.company_name,
      claimEmail,
      verificationMethod: consumed.method,
      reviewNotes: `Auto-verified via ${consumed.method}`,
    });

    try {
      await bumpClaimFunnel(db, "verify_code_verified");
    } catch (funnelErr) {
      console.error("claim funnel verify_code_verified bump failed", funnelErr);
    }

    return NextResponse.json({
      ok: true,
      id: approved.id,
      status: approved.status,
      verificationMethod: approved.verificationMethod,
      manageUrl: approved.manageUrl,
      emailedManageLink: approved.emailedManageLink,
    });
  } catch (err) {
    console.error("claim verify failed", err);
    return NextResponse.json(
      { error: "Unable to verify claim right now" },
      { status: 500 },
    );
  }
}
