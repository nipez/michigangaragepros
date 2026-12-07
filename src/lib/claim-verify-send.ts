/**
 * Shared send path for claim ownership verification codes.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { bumpClaimFunnel } from "@/lib/claim-funnel";
import {
  CODE_TTL_MINUTES,
  createClaimVerifyCode,
  hashClaimVerifyEmail,
  isClaimVerifySendRateLimited,
  recordClaimVerifySendAttempt,
  type ClaimVerifyOption,
} from "@/lib/claim-verify";
import {
  formatClaimVerifyCodeNotify,
  notifyCompany,
} from "@/lib/notify";

export type SendVerifyCodeResult =
  | {
      ok: true;
      method: ClaimVerifyOption["method"];
      maskedEmail: string;
      emailed: boolean;
    }
  | { ok: false; error: string; status: 429 | 500 };

export async function sendClaimVerificationCode(
  db: D1Database,
  input: {
    claimId: number;
    companySlug: string | null;
    companyName: string;
    option: ClaimVerifyOption;
    ipHash: string;
  },
): Promise<SendVerifyCodeResult> {
  const slug = (input.companySlug ?? "").trim();
  const emailHash = await hashClaimVerifyEmail(input.option.targetEmail);

  const limited = await isClaimVerifySendRateLimited(db, {
    ipHash: input.ipHash,
    emailHash,
    companySlug: slug,
  });
  if (limited) {
    return {
      ok: false,
      error: "Too many verification emails. Try again in about an hour.",
      status: 429,
    };
  }

  await recordClaimVerifySendAttempt(db, {
    claimId: input.claimId,
    companySlug: slug || null,
    emailHash,
    ipHash: input.ipHash,
  });

  const created = await createClaimVerifyCode(db, {
    claimId: input.claimId,
    companySlug: slug || null,
    option: input.option,
    ipHash: input.ipHash,
  });

  const emailed = await notifyCompany(
    created.targetEmail,
    formatClaimVerifyCodeNotify({
      companyName: input.companyName,
      code: created.code,
      ttlMinutes: CODE_TTL_MINUTES,
    }),
  );

  if (!emailed) {
    return {
      ok: false,
      error: "Unable to send verification email right now. We'll review manually.",
      status: 500,
    };
  }

  try {
    await bumpClaimFunnel(db, "verify_code_sent");
  } catch (err) {
    console.error("claim funnel verify_code_sent bump failed", err);
  }

  return {
    ok: true,
    method: created.method,
    maskedEmail: created.maskedEmail,
    emailed: true,
  };
}
