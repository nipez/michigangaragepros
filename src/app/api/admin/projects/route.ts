import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  listAdminProjects,
  setProjectReviewStatus,
} from "@/lib/company-projects";
import { getDb, getEnv } from "@/lib/db";

export const runtime = "nodejs";

const ALLOWED_STATUSES = new Set(["pending", "approved", "rejected"]);

export async function GET() {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const projects = await listAdminProjects(db);
  return NextResponse.json({ projects });
}

export async function PATCH(request: Request) {
  const env = await getEnv();
  if (!(await requireAdmin(env))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: number; status?: string; review_notes?: string | null };
  try {
    body = (await request.json()) as {
      id?: number;
      status?: string;
      review_notes?: string | null;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = Number(body.id);
  const status = body.status?.trim();
  if (!id || !status || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json(
      {
        error: "id and status (pending|approved|rejected) are required",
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

  if (status === "rejected" && !reviewNotes) {
    return NextResponse.json(
      { error: "A short rejection reason is required" },
      { status: 400 },
    );
  }

  const db = await getDb();
  const result = await setProjectReviewStatus(
    db,
    id,
    status as "pending" | "approved" | "rejected",
    reviewNotes,
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    id,
    status: result.project.status,
    company_slug: result.project.companySlug,
  });
}
