import { NextResponse } from "next/server";
import { bumpClaimFunnel } from "@/lib/claim-funnel";
import { getDb } from "@/lib/db";
import { validateClaim, type ClaimRequest } from "@/lib/claim";
import { assertClaimAllowed, getCompanyClaimStatus } from "@/lib/claimStatus";
import {
  clientIpFromClaimVerifyRequest,
  hashClaimVerifyIp,
  loadListingVerifyContact,
  resolveClaimVerifyOption,
} from "@/lib/claim-verify";
import { sendClaimVerificationCode } from "@/lib/claim-verify-send";
import { formatClaimNotify, notifyOperator } from "@/lib/notify";

export const runtime = "nodejs";

/** Lightweight claim-state lookup for company profile badges/CTAs. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") ?? "").trim();
  if (!slug) {
    return NextResponse.json({ error: "Missing slug" }, { status: 400 });
  }

  const status = await getCompanyClaimStatus(slug);
  return NextResponse.json(
    { slug, status },
    {
      headers: {
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    },
  );
}

export async function POST(request: Request) {
  let body: Partial<ClaimRequest>;
  try {
    body = (await request.json()) as Partial<ClaimRequest>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const claim: ClaimRequest = {
    companyName: body.companyName?.trim() ?? "",
    city: body.city?.trim() ?? "",
    contactName: body.contactName?.trim() ?? "",
    email: body.email?.trim() ?? "",
    phone: body.phone?.trim() ?? "",
    website: body.website?.trim() ?? "",
    companySlug: body.companySlug?.trim() ?? "",
    notes: body.notes?.trim() ?? "",
  };

  const error = validateClaim(claim);
  if (error) {
    return NextResponse.json({ error }, { status: 400 });
  }

  if (claim.companySlug) {
    const blocked = await assertClaimAllowed(claim.companySlug);
    if (blocked) {
      return NextResponse.json({ error: blocked }, { status: 409 });
    }
  }

  try {
    const db = await getDb();
    const result = await db
      .prepare(
        `INSERT INTO claim_requests (
           company_name, city, contact_name, email, phone, website, company_slug, notes, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      )
      .bind(
        claim.companyName,
        claim.city,
        claim.contactName,
        claim.email,
        claim.phone,
        claim.website || null,
        claim.companySlug || null,
        claim.notes || null,
      )
      .run();

    const id = Number(result.meta.last_row_id);
    try {
      await bumpClaimFunnel(db, "submit");
    } catch (funnelErr) {
      console.error("claim funnel submit bump failed", funnelErr);
    }

    let verification: {
      required: boolean;
      method?: string;
      maskedEmail?: string;
      codeSent?: boolean;
    } = { required: false };

    // Instant self-serve only for slug-linked directory listings with proof.
    if (id && claim.companySlug) {
      try {
        const listing = await loadListingVerifyContact(db, claim.companySlug);
        const option = resolveClaimVerifyOption({
          listing,
          claimantEmail: claim.email,
        });
        if (option) {
          const ip = clientIpFromClaimVerifyRequest(request);
          const ipHash = await hashClaimVerifyIp(ip);
          const sent = await sendClaimVerificationCode(db, {
            claimId: id,
            companySlug: claim.companySlug,
            companyName: claim.companyName,
            option,
            ipHash,
          });
          if (sent.ok) {
            verification = {
              required: true,
              method: sent.method,
              maskedEmail: sent.maskedEmail,
              codeSent: true,
            };
          } else {
            // Delivery failure already bumps inside sendClaimVerificationCode.
            // Rate-limit / other failures still need the manual-fallback counter.
            if (!sent.manualFallback) {
              try {
                await bumpClaimFunnel(db, "verify_manual_fallback");
              } catch (funnelErr) {
                console.error(
                  "claim funnel verify_manual_fallback bump failed",
                  funnelErr,
                );
              }
            }
            verification = { required: false };
          }
        } else {
          try {
            await bumpClaimFunnel(db, "verify_manual_fallback");
          } catch (funnelErr) {
            console.error(
              "claim funnel verify_manual_fallback bump failed",
              funnelErr,
            );
          }
        }
      } catch (verifyErr) {
        console.error("claim self-verify setup failed", verifyErr);
        try {
          await bumpClaimFunnel(db, "verify_manual_fallback");
        } catch (funnelErr) {
          console.error(
            "claim funnel verify_manual_fallback bump failed",
            funnelErr,
          );
        }
      }
    } else {
      try {
        await bumpClaimFunnel(db, "verify_manual_fallback");
      } catch (funnelErr) {
        console.error(
          "claim funnel verify_manual_fallback bump failed",
          funnelErr,
        );
      }
    }

    await notifyOperator(
      formatClaimNotify({
        id: id || "unknown",
        companyName: claim.companyName,
        city: claim.city,
        contactName: claim.contactName,
        email: claim.email,
        phone: claim.phone,
        website: claim.website,
        companySlug: claim.companySlug,
        notes: claim.notes,
      }),
    );

    return NextResponse.json({
      ok: true,
      id,
      status: "pending",
      verification,
    });
  } catch (err) {
    console.error("claim insert failed", err);
    return NextResponse.json(
      { error: "Unable to save claim request right now" },
      { status: 500 },
    );
  }
}
