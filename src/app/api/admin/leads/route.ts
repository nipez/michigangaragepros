import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getDb, getEnv } from "@/lib/db";
import { loadHomeownerCheckinStats } from "@/lib/homeowner-checkin";
import { loadLeadFallbackStats } from "@/lib/lead-fallback";
import { loadLeadPreferenceStats } from "@/lib/lead-preferences";
import {
  listLeadPhotosByLeadIds,
  type LeadPhotoView,
} from "@/lib/lead-photos";
import {
  listThreadsForLeads,
  type LeadMessageThread,
} from "@/lib/lead-messages";
import {
  listResponsesForLeads,
  type LeadQuoteResponse,
} from "@/lib/lead-quote-responses";

export const runtime = "nodejs";

const ALLOWED_STATUSES = new Set(["new", "contacted", "closed"]);

type LeadRow = {
  id: number;
  service: string;
  issue: string;
  zip: string;
  name: string;
  phone: string | null;
  email: string | null;
  timing: string;
  company_slug: string | null;
  source_page: string | null;
  compare_slugs: string | null;
  status: string;
  created_at: string;
  routed_at: string | null;
  routed_to: string | null;
  needs_admin_attention: number;
  fallback_exhausted_at: string | null;
  checkin_sent_at: string | null;
  checkin_response: string | null;
  checkin_responded_at: string | null;
  checkin_helped_company_slug: string | null;
  checkin_opt_out: number;
  tracking_token: string | null;
  tracker_last_viewed_at: string | null;
};

type RoutingRow = {
  id: number;
  lead_id: number;
  company_slug: string;
  email: string;
  reason: string;
  emailed: number;
  created_at: string;
  company_status: string;
  status_updated_at: string | null;
  first_viewed_at: string | null;
  first_acted_at: string | null;
  nudge_sent_at: string | null;
};

export async function GET() {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const { results } = await db
    .prepare(
      `SELECT id, service, issue, zip, name, phone, email, timing, company_slug,
              source_page, compare_slugs, status, created_at, routed_at, routed_to,
              COALESCE(needs_admin_attention, 0) AS needs_admin_attention,
              fallback_exhausted_at,
              checkin_sent_at, checkin_response, checkin_responded_at,
              checkin_helped_company_slug,
              COALESCE(checkin_opt_out, 0) AS checkin_opt_out,
              tracking_token, tracker_last_viewed_at
       FROM leads
       ORDER BY
         CASE WHEN COALESCE(needs_admin_attention, 0) = 1 AND status = 'new' THEN 0 ELSE 1 END,
         datetime(created_at) DESC
       LIMIT 200`,
    )
    .all<LeadRow>();

  const leads = results ?? [];
  const leadIds = leads.map((l) => l.id);
  let routingsByLead = new Map<number, RoutingRow[]>();

  if (leadIds.length > 0) {
    // D1 has no great IN-list binder for dynamic sizes; fetch recent routings and group.
    const { results: routingRows } = await db
      .prepare(
        `SELECT id, lead_id, company_slug, email, reason, emailed, created_at,
                COALESCE(company_status, 'new') AS company_status,
                status_updated_at, first_viewed_at, first_acted_at, nudge_sent_at
         FROM lead_routings
         ORDER BY datetime(created_at) DESC
         LIMIT 500`,
      )
      .all<RoutingRow>();

    const idSet = new Set(leadIds);
    routingsByLead = new Map();
    for (const row of routingRows ?? []) {
      if (!idSet.has(row.lead_id)) continue;
      const list = routingsByLead.get(row.lead_id) ?? [];
      list.push(row);
      routingsByLead.set(row.lead_id, list);
    }
  }

  let fallbackStats = null;
  try {
    fallbackStats = await loadLeadFallbackStats(db, 30);
  } catch (err) {
    console.error("admin leads fallback stats failed", err);
  }

  let checkinStats = null;
  try {
    checkinStats = await loadHomeownerCheckinStats(db, 30);
  } catch (err) {
    console.error("admin leads check-in stats failed", err);
  }

  let preferenceStats = null;
  try {
    preferenceStats = await loadLeadPreferenceStats(db, { limit: 80 });
  } catch (err) {
    console.error("admin leads preference stats failed", err);
  }

  let photosByLead = new Map<number, LeadPhotoView[]>();
  try {
    photosByLead = await listLeadPhotosByLeadIds(db, leadIds);
  } catch (err) {
    console.error("admin leads photos failed", err);
  }

  let responsesByLead = new Map<number, LeadQuoteResponse[]>();
  try {
    responsesByLead = await listResponsesForLeads(db, leadIds);
  } catch (err) {
    console.error("admin leads quote responses failed", err);
  }

  let messagesByLead = new Map<number, LeadMessageThread[]>();
  try {
    messagesByLead = await listThreadsForLeads(db, leadIds);
  } catch (err) {
    console.error("admin leads message threads failed", err);
  }

  return NextResponse.json({
    leads: leads.map((lead) => ({
      ...lead,
      routings: routingsByLead.get(lead.id) ?? [],
      photos: photosByLead.get(lead.id) ?? [],
      quoteResponses: responsesByLead.get(lead.id) ?? [],
      messageThreads: messagesByLead.get(lead.id) ?? [],
    })),
    fallbackStats,
    checkinStats,
    preferenceStats,
  });
}

export async function PATCH(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: number; status?: string };
  try {
    body = (await request.json()) as { id?: number; status?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = Number(body.id);
  const status = body.status?.trim();
  if (!id || !status || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json(
      { error: "id and status (new|contacted|closed) are required" },
      { status: 400 },
    );
  }

  const db = await getDb();
  await db
    .prepare(`UPDATE leads SET status = ? WHERE id = ?`)
    .bind(status, id)
    .run();

  return NextResponse.json({ ok: true });
}
