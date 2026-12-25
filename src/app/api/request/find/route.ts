import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { notifyCompany } from "@/lib/notify";
import {
  clientIpFromRequest,
  findAndEnsureRecoverableRequests,
  formatRequestRecoverNotify,
  hashRecoverEmail,
  hashRecoverIp,
  isRequestRecoverRateLimited,
  normalizeRecoverEmail,
  recordRequestRecoverAttempt,
  requestRecoverSuccessResponse,
  validateRequestRecover,
  type RequestRecoverInput,
} from "@/lib/request-recover";

export const runtime = "nodejs";

/**
 * Self-serve recovery of homeowner request tracker links.
 * Always returns the same success shape (anti-enumeration).
 * Issues tracking_token for legacy leads that predate the tracker.
 */
export async function POST(request: Request) {
  let body: Partial<RequestRecoverInput>;
  try {
    body = (await request.json()) as Partial<RequestRecoverInput>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const input: RequestRecoverInput = {
    email: body.email?.trim() ?? "",
    website: body.website?.trim() ?? "",
  };

  // Honeypot: bots that fill the hidden field get a silent success.
  if (input.website) {
    return NextResponse.json(requestRecoverSuccessResponse());
  }

  const validationError = validateRequestRecover(input);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const normalizedEmail = normalizeRecoverEmail(input.email);
  const ip = clientIpFromRequest(request);
  const [ipHash, emailHash] = await Promise.all([
    hashRecoverIp(ip),
    hashRecoverEmail(normalizedEmail),
  ]);

  try {
    const db = await getDb();

    if (await isRequestRecoverRateLimited(db, ipHash, emailHash)) {
      return NextResponse.json(
        {
          error:
            "Too many recovery requests. Please wait a bit and try again.",
        },
        { status: 429 },
      );
    }

    const requests = await findAndEnsureRecoverableRequests(
      db,
      normalizedEmail,
    );
    const matched = requests.length > 0;
    let emailed = false;

    if (matched) {
      emailed = await notifyCompany(
        normalizedEmail,
        formatRequestRecoverNotify({ requests }),
      );
    } else {
      console.log("request-recover: no match", { emailHash });
    }

    await recordRequestRecoverAttempt(db, {
      ipHash,
      emailHash,
      matched,
      emailed,
      requestCount: requests.length,
    });

    return NextResponse.json(requestRecoverSuccessResponse());
  } catch (err) {
    console.error("request-recover failed", err);
    // Still return generic success so DB blips cannot be used to probe.
    return NextResponse.json(requestRecoverSuccessResponse());
  }
}
