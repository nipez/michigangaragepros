/**
 * Shared claim approval / revoke side effects used by admin review and
 * instant self-serve email verification.
 */

import type { D1Database } from "@cloudflare/workers-types";
import type { ClaimAutoVerifyMethod, ClaimVerifyMethod } from "@/lib/claim-verify";
import { verificationMethodLabel } from "@/lib/claim-verify";
import { retainLeadsForClaimedCompany } from "@/lib/lead-retention";
import {
  ensureManageToken,
  manageUrl,
  revokeManageToken,
} from "@/lib/listing-manage";
import {
  formatClaimApprovedNotify,
  notifyCompany,
} from "@/lib/notify";
import {
  ensureReviewToken,
  reviewRequestUrl,
} from "@/lib/review-request";

export { verificationMethodLabel };

export type ApproveClaimResult = {
  ok: true;
  id: number;
  status: "approved";
  companySlug: string | null;
  claimedUpdated: boolean;
  manageToken: string | null;
  manageUrl: string | null;
  reviewToken: string | null;
  reviewUrl: string | null;
  emailedManageLink: boolean;
  leadsRetained: number;
  verificationMethod: ClaimVerifyMethod;
};

export type RevokeClaimResult = {
  ok: true;
  id: number;
  status: "rejected";
  companySlug: string | null;
  claimedCleared: boolean;
  manageTokenRevoked: boolean;
};

/**
 * Approve a pending/new claim: mark claimed, set notify_email, issue manage
 * + review tokens, retain historical leads, and email the manage link.
 */
export async function approveClaimRequest(
  db: D1Database,
  input: {
    claimId: number;
    companySlug: string | null;
    companyName: string;
    claimEmail: string | null;
    verificationMethod: ClaimVerifyMethod;
    reviewNotes?: string | null;
  },
): Promise<ApproveClaimResult> {
  const id = input.claimId;
  const slug = (input.companySlug ?? "").trim();
  const claimEmail = (input.claimEmail ?? "").trim();
  const method = input.verificationMethod;
  const reviewNotes =
    typeof input.reviewNotes === "string"
      ? input.reviewNotes.trim() || null
      : input.reviewNotes === null
        ? null
        : undefined;

  const statements = [];

  if (reviewNotes !== undefined) {
    statements.push(
      db
        .prepare(
          `UPDATE claim_requests
           SET status = 'approved',
               reviewed_at = datetime('now'),
               review_notes = ?,
               verification_method = ?
           WHERE id = ?`,
        )
        .bind(reviewNotes, method, id),
    );
  } else {
    statements.push(
      db
        .prepare(
          `UPDATE claim_requests
           SET status = 'approved',
               reviewed_at = datetime('now'),
               verification_method = ?
           WHERE id = ?`,
        )
        .bind(method, id),
    );
  }

  if (slug) {
    if (claimEmail) {
      statements.push(
        db
          .prepare(
            `UPDATE companies
             SET claimed = 1, notify_email = ?
             WHERE slug = ?`,
          )
          .bind(claimEmail, slug),
      );
    } else {
      statements.push(
        db
          .prepare(`UPDATE companies SET claimed = 1 WHERE slug = ?`)
          .bind(slug),
      );
    }
  }

  await db.batch(statements);

  let manageToken: string | null = null;
  let reviewToken: string | null = null;
  let leadsRetained = 0;

  if (slug) {
    manageToken = await ensureManageToken(db, slug);
    reviewToken = await ensureReviewToken(db, slug);
    try {
      const retained = await retainLeadsForClaimedCompany(db, slug, {
        email: claimEmail || null,
      });
      leadsRetained = retained.retained;
    } catch (err) {
      console.error("lead retention on claim approve failed", slug, err);
    }
  }

  let emailedManageLink = false;
  if (claimEmail && manageToken) {
    emailedManageLink = await notifyCompany(
      claimEmail,
      formatClaimApprovedNotify({
        companyName: input.companyName,
        manageUrl: manageUrl(manageToken),
      }),
    );
  }

  return {
    ok: true,
    id,
    status: "approved",
    companySlug: slug || null,
    claimedUpdated: Boolean(slug),
    manageToken,
    manageUrl: manageToken ? manageUrl(manageToken) : null,
    reviewToken,
    reviewUrl: reviewToken ? reviewRequestUrl(reviewToken) : null,
    emailedManageLink,
    leadsRetained,
    verificationMethod: method,
  };
}

/**
 * Revoke an approved claim (including auto-verified): reject the request,
 * clear companies.claimed, and revoke the manage token so the listing can
 * be reclaimed.
 */
export async function revokeApprovedClaim(
  db: D1Database,
  input: {
    claimId: number;
    companySlug: string | null;
    reviewNotes?: string | null;
  },
): Promise<RevokeClaimResult> {
  const id = input.claimId;
  const slug = (input.companySlug ?? "").trim();
  const notes =
    (input.reviewNotes ?? "").trim() ||
    "Revoked claim ownership (admin)";

  await db
    .prepare(
      `UPDATE claim_requests
       SET status = 'rejected',
           reviewed_at = datetime('now'),
           review_notes = ?
       WHERE id = ?`,
    )
    .bind(notes, id)
    .run();

  let claimedCleared = false;
  let manageTokenRevoked = false;

  if (slug) {
    const cleared = await db
      .prepare(
        `UPDATE companies
         SET claimed = 0
         WHERE slug = ?`,
      )
      .bind(slug)
      .run();
    claimedCleared = (cleared.meta.changes ?? 0) > 0;
    manageTokenRevoked = await revokeManageToken(db, slug);
  }

  return {
    ok: true,
    id,
    status: "rejected",
    companySlug: slug || null,
    claimedCleared,
    manageTokenRevoked,
  };
}

export type { ClaimAutoVerifyMethod };
