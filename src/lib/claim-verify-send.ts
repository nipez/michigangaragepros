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

/** Friendly copy when Resend fails / is missing — keep claim on manual review. */
export const VERIFY_SEND_MANUAL_FALLBACK_MESSAGE =
  "Unable to send verification email right now. We'll review manually.";

/** Non-500 status for delivery failures (rate limits stay 429). */
export const VERIFY_SEND_MANUAL_FALLBACK_STATUS = 503 as const;

export type SendVerifyCodeSuccess = {
  ok: true;
  method: ClaimVerifyOption["method"];
  maskedEmail: string;
  emailed: boolean;
};

export type SendVerifyCodeFailure = {
  ok: false;
  error: string;
  status: 429 | typeof VERIFY_SEND_MANUAL_FALLBACK_STATUS;
  /** Present when email delivery failed — caller should fall back to manual review. */
  manualFallback?: true;
};

export type SendVerifyCodeResult = SendVerifyCodeSuccess | SendVerifyCodeFailure;

/** Pure helper for tests + API responses when OTP email cannot be delivered. */
export function claimVerifyManualFallbackResult(): SendVerifyCodeFailure {
  return {
    ok: false,
    error: VERIFY_SEND_MANUAL_FALLBACK_MESSAGE,
    status: VERIFY_SEND_MANUAL_FALLBACK_STATUS,
    manualFallback: true,
  };
}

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
    try {
      await bumpClaimFunnel(db, "verify_manual_fallback");
    } catch (err) {
      console.error("claim funnel verify_manual_fallback bump failed", err);
    }
    return claimVerifyManualFallbackResult();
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
