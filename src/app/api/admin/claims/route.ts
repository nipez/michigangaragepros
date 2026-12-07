import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  approveClaimRequest,
  revokeApprovedClaim,
  verificationMethodLabel,
} from "@/lib/claim-approve";
import {
  companyTrustFromRow,
  formatTrustSummary,
  trustHasAny,
} from "@/lib/company-trust";
import { getDb, getEnv } from "@/lib/db";
import {
  computeListingCompleteness,
  formatCompletenessAdminSummary,
  loadCompletenessInputsBySlugs,
  topMissingCompletenessItems,
} from "@/lib/listing-completeness";
import {
  formatClaimDemandCopy,
  getListingDemandForSlugs,
  type ListingDemand,
} from "@/lib/listing-demand";
import { manageUrl } from "@/lib/listing-manage";
import { reviewRequestUrl } from "@/lib/review-request";
import {
  formatResponsivenessAdminSummary,
  loadResponsivenessBySlugs,
} from "@/lib/responsiveness";

export const runtime = "nodejs";

const ALLOWED_STATUSES = new Set(["new", "pending", "approved", "rejected"]);

type ClaimRow = {
  id: number;
  company_name: string;
  city: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  company_slug: string | null;
  notes: string | null;
  status: string;
  created_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
  verification_method: string | null;
  manage_token: string | null;
  review_token: string | null;
  trust_licensed: number | null;
  trust_license_number: string | null;
  trust_insured: number | null;
  trust_bonded: number | null;
  trust_family_owned: number | null;
  trust_years_in_business: number | null;
  trust_updated_at: string | null;
};

type DemandPayload = {
  profileViews: number;
  contactClicks: number;
  quoteRequests: number;
  summary: string | null;
  hasSignal: boolean;
};

function demandPayload(demand: ListingDemand): DemandPayload {
  const copy = formatClaimDemandCopy(demand);
  return {
    profileViews: demand.profileViews,
    contactClicks: demand.contactClicks,
    quoteRequests: demand.quoteRequests,
    summary: copy.adminSummary,
    hasSignal: copy.hasSignal,
  };
}

export async function GET() {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  let rows: ClaimRow[] = [];
  try {
    const { results } = await db
      .prepare(
        `SELECT cr.id, cr.company_name, cr.city, cr.contact_name, cr.email, cr.phone,
                cr.website, cr.company_slug, cr.notes, cr.status, cr.created_at,
                cr.reviewed_at, cr.review_notes, cr.verification_method,
                c.manage_token AS manage_token,
                c.review_token AS review_token,
                c.trust_licensed AS trust_licensed,
                c.trust_license_number AS trust_license_number,
                c.trust_insured AS trust_insured,
                c.trust_bonded AS trust_bonded,
                c.trust_family_owned AS trust_family_owned,
                c.trust_years_in_business AS trust_years_in_business,
                c.trust_updated_at AS trust_updated_at
         FROM claim_requests cr
         LEFT JOIN companies c ON c.slug = cr.company_slug
         ORDER BY datetime(cr.created_at) DESC
         LIMIT 200`,
      )
      .all<ClaimRow>();
    rows = results ?? [];
  } catch (err) {
    // Fallback if migration 0037 / 0021 columns are missing.
    console.error("admin claims columns missing; falling back", err);
    const { results } = await db
      .prepare(
        `SELECT cr.id, cr.company_name, cr.city, cr.contact_name, cr.email, cr.phone,
                cr.website, cr.company_slug, cr.notes, cr.status, cr.created_at,
                cr.reviewed_at, cr.review_notes, c.manage_token AS manage_token,
                c.review_token AS review_token
         FROM claim_requests cr
         LEFT JOIN companies c ON c.slug = cr.company_slug
         ORDER BY datetime(cr.created_at) DESC
         LIMIT 200`,
      )
      .all<ClaimRow>();
    rows = (results ?? []).map((row) => ({
      ...row,
      verification_method: row.verification_method ?? null,
    }));
  }

  const claimSlugs = rows
    .map((r) => r.company_slug)
    .filter((s): s is string => Boolean(s && s.trim()));

  const demandBySlug = await getListingDemandForSlugs(db, claimSlugs);

  const approvedSlugs = [
    ...new Set(
      rows
        .filter((r) => r.status === "approved" && r.company_slug?.trim())
        .map((r) => r.company_slug!.trim()),
    ),
  ];

  let completenessBySlug: Record<
    string,
    {
      score: number;
      complete: boolean;
      summary: string;
      missing: string[];
    }
  > = {};
  try {
    const inputs = await loadCompletenessInputsBySlugs(db, approvedSlugs);
    for (const slug of approvedSlugs) {
      const input = inputs[slug];
      if (!input) continue;
      const result = computeListingCompleteness(input);
      completenessBySlug[slug] = {
        score: result.score,
        complete: result.complete,
        summary: formatCompletenessAdminSummary(result, 2),
        missing: topMissingCompletenessItems(result, 3).map((m) => m.action),
      };
    }
  } catch (err) {
    console.error("admin claims completeness load failed", err);
    completenessBySlug = {};
  }

  let responsivenessBySlug: Record<
    string,
    {
      sampleSize: number;
      actedCount: number;
      medianHoursToAction: number | null;
      actedWithin24hRate: number;
      qualifiesForPublic: boolean;
      summary: string;
      publicLabel: string | null;
    }
  > = {};
  try {
    const metricsBySlug = await loadResponsivenessBySlugs(db, approvedSlugs);
    for (const slug of approvedSlugs) {
      const metrics = metricsBySlug[slug];
      if (!metrics) continue;
      responsivenessBySlug[slug] = formatResponsivenessAdminSummary(metrics);
    }
  } catch (err) {
    console.error("admin claims responsiveness load failed", err);
    responsivenessBySlug = {};
  }

  const claims = rows.map((row) => {
    const slug = (row.company_slug ?? "").trim();
    const demand = slug ? demandBySlug.get(slug) : undefined;
    const trust = companyTrustFromRow(row);
    const trustSummary = trustHasAny(trust) ? formatTrustSummary(trust) : null;
    const verificationMethod = row.verification_method ?? null;
    return {
      ...row,
      verification_method: verificationMethod,
      verification_method_label: verificationMethodLabel(verificationMethod),
      manage_url: row.manage_token ? manageUrl(row.manage_token) : null,
      review_url: row.review_token ? reviewRequestUrl(row.review_token) : null,
      demand: demand ? demandPayload(demand) : null,
      trust_summary: trustSummary,
      trust_updated_at: trust.updatedAt,
      completeness:
        row.status === "approved" && slug
          ? (completenessBySlug[slug] ?? null)
          : null,
      responsiveness:
        row.status === "approved" && slug
          ? (responsivenessBySlug[slug] ?? null)
          : null,
    };
  });

  return NextResponse.json({ claims });
}

export async function PATCH(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    id?: number;
    status?: string;
    review_notes?: string | null;
    revoke_ownership?: boolean;
  };
  try {
    body = (await request.json()) as {
      id?: number;
      status?: string;
      review_notes?: string | null;
      revoke_ownership?: boolean;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = Number(body.id);
  const status = body.status?.trim();
  const revokeOwnership = Boolean(body.revoke_ownership);
  if (!id || (!status && !revokeOwnership)) {
    return NextResponse.json(
      {
        error:
          "id and status (new|pending|approved|rejected) are required, or revoke_ownership",
      },
      { status: 400 },
    );
  }

  if (status && !ALLOWED_STATUSES.has(status) && !revokeOwnership) {
    return NextResponse.json(
      {
        error:
          "id and status (new|pending|approved|rejected) are required",
      },
      { status: 400 },
    );
  }

  const reviewNotes =
    typeof body.review_notes === "string"
      ? body.review_notes.trim() || null
      : body.review_notes === null
        ? null
        : undefined;

  const db = await getDb();
  const existing = await db
    .prepare(
      `SELECT id, company_slug, email, status, company_name, verification_method
       FROM claim_requests WHERE id = ? LIMIT 1`,
    )
    .bind(id)
    .first<{
      id: number;
      company_slug: string | null;
      email: string | null;
      status: string;
      company_name: string;
      verification_method: string | null;
    }>();

  if (!existing) {
    return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  }

  const slug = (existing.company_slug ?? "").trim();
  const claimEmail = (existing.email ?? "").trim();

  // Explicit revoke clears claimed ownership + manage token (auto or manual).
  if (revokeOwnership) {
    if (existing.status !== "approved") {
      return NextResponse.json(
        { error: "Only approved claims can be revoked" },
        { status: 400 },
      );
    }
    const revoked = await revokeApprovedClaim(db, {
      claimId: id,
      companySlug: slug || null,
      reviewNotes:
        reviewNotes ??
        (existing.verification_method &&
        existing.verification_method !== "manual"
          ? `Revoked auto-approved claim (${existing.verification_method})`
          : "Revoked claim ownership (admin)"),
    });
    return NextResponse.json({
      ok: true,
      id: revoked.id,
      status: revoked.status,
      company_slug: revoked.companySlug,
      claimed_updated: false,
      claimed_cleared: revoked.claimedCleared,
      manage_token_revoked: revoked.manageTokenRevoked,
      manage_token: null,
      manage_url: null,
      review_token: null,
      review_url: null,
      emailed_manage_link: false,
      leads_retained: 0,
      verification_method: existing.verification_method,
    });
  }

  if (!status || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json(
      {
        error:
          "id and status (new|pending|approved|rejected) are required",
      },
      { status: 400 },
    );
  }

  if (status === "approved") {
    const approved = await approveClaimRequest(db, {
      claimId: id,
      companySlug: slug || null,
      companyName: existing.company_name,
      claimEmail: claimEmail || null,
      verificationMethod: "manual",
      reviewNotes: reviewNotes ?? undefined,
    });

    return NextResponse.json({
      ok: true,
      id: approved.id,
      status: approved.status,
      company_slug: approved.companySlug,
      claimed_updated: approved.claimedUpdated,
      manage_token: approved.manageToken,
      manage_url: approved.manageUrl,
      review_token: approved.reviewToken,
      review_url: approved.reviewUrl,
      emailed_manage_link: approved.emailedManageLink,
      leads_retained: approved.leadsRetained,
      verification_method: approved.verificationMethod,
    });
  }

  const setReviewed = status === "rejected";
  if (reviewNotes !== undefined) {
    await db
      .prepare(
        setReviewed
          ? `UPDATE claim_requests
             SET status = ?, reviewed_at = datetime('now'), review_notes = ?
             WHERE id = ?`
          : `UPDATE claim_requests
             SET status = ?, reviewed_at = NULL, review_notes = ?
             WHERE id = ?`,
      )
      .bind(status, reviewNotes, id)
      .run();
  } else {
    await db
      .prepare(
        setReviewed
          ? `UPDATE claim_requests
             SET status = ?, reviewed_at = datetime('now')
             WHERE id = ?`
          : `UPDATE claim_requests
             SET status = ?, reviewed_at = NULL
             WHERE id = ?`,
      )
      .bind(status, id)
      .run();
  }

  return NextResponse.json({
    ok: true,
    id,
    status,
    company_slug: slug || null,
    claimed_updated: false,
    manage_token: null,
    manage_url: null,
    review_token: null,
    review_url: null,
    emailed_manage_link: false,
    leads_retained: 0,
    verification_method: existing.verification_method,
  });
}
