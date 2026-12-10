import { NextResponse } from "next/server";
import { isValidAdminToken, requireAdmin } from "@/lib/admin";
import { getDb, getEnv, getMediaBucket } from "@/lib/db";
import {
  authorizeLeadPhotoAccess,
  getLeadPhotoById,
  isValidLeadPhotoKey,
} from "@/lib/lead-photos";
import {
  getCompanyByManageToken,
  isValidManageTokenFormat,
} from "@/lib/listing-manage";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Private lead photo serve. Never publicly listable — requires a token.
 * Query: ?t= | ?manage= | ?tracker= | ?admin=
 * Or Authorization: Bearer <ADMIN_TOKEN>, or admin session cookie.
 */
export async function GET(request: Request, context: RouteContext) {
  const { id: idRaw } = await context.params;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const accessToken = url.searchParams.get("t");
  const manageToken = url.searchParams.get("manage");
  const trackerToken = url.searchParams.get("tracker");
  const adminQuery = url.searchParams.get("admin");
  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  try {
    const env = await getEnv();
    const db = await getDb();
    const photo = await getLeadPhotoById(db, id);
    if (!photo || !isValidLeadPhotoKey(photo.object_key)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let manageCompanySlug: string | null = null;
    if (manageToken && isValidManageTokenFormat(manageToken)) {
      const company = await getCompanyByManageToken(db, manageToken);
      manageCompanySlug = company?.slug ?? null;
      if (!company) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const adminCandidate = bearer || adminQuery || "";
    const adminAuthorized =
      isValidAdminToken(adminCandidate, env.ADMIN_TOKEN) ||
      (await requireAdmin(env));

    const auth = await authorizeLeadPhotoAccess(db, photo, {
      accessToken,
      adminAuthorized,
      manageToken,
      manageCompanySlug,
      trackerToken,
    });

    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status },
      );
    }

    const bucket = await getMediaBucket();
    const object = await bucket.get(photo.object_key);
    if (!object) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const headers = new Headers();
    headers.set(
      "Content-Type",
      object.httpMetadata?.contentType || photo.content_type || "image/jpeg",
    );
    headers.set("Cache-Control", "private, max-age=3600");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Disposition", "inline");
    if (object.httpEtag) headers.set("ETag", object.httpEtag);

    return new NextResponse(object.body, { status: 200, headers });
  } catch (err) {
    console.error("lead photo GET failed", err);
    return NextResponse.json(
      { error: "Unable to load photo" },
      { status: 500 },
    );
  }
}
