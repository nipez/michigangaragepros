import { NextResponse } from "next/server";
import { getDb, getMediaBucket } from "@/lib/db";
import {
  buildLeadPhotoKey,
  consumeLeadPhotoRateLimit,
  insertStagingLeadPhoto,
  LEAD_PHOTO_MAX_BYTES,
  leadPhotoViewFromRow,
  validateLeadPhotoUpload,
} from "@/lib/lead-photos";
import { clientIpFromRequest } from "@/lib/request-tracker";

export const runtime = "nodejs";

/**
 * POST multipart: field `file` — stages one lead photo in R2 (leads/ prefix).
 * Returns { uploadToken, photo } for the client to pass on lead submit.
 * Photos are optional; this route is only hit when JS is available.
 */
export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (consumeLeadPhotoRateLimit(`ip:${ip}`)) {
    return NextResponse.json(
      { error: "Too many photo uploads — try again later" },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart form data" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  // Hard cap before buffering into memory.
  if (file.size > LEAD_PHOTO_MAX_BYTES * 2) {
    return NextResponse.json(
      { error: "Photo must be 2MB or smaller" },
      { status: 400 },
    );
  }

  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    const result = validateLeadPhotoUpload({
      declaredMime: file.type || "",
      bytes: raw,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    const key = buildLeadPhotoKey(result.meta.ext);
    const bucket = await getMediaBucket();
    await bucket.put(key, result.bytes, {
      httpMetadata: {
        contentType: result.meta.mime,
        cacheControl: "private, max-age=3600",
      },
      customMetadata: {
        kind: "lead-photo",
      },
    });

    const db = await getDb();
    const row = await insertStagingLeadPhoto(db, {
      objectKey: key,
      contentType: result.meta.mime,
      byteSize: result.bytes.byteLength,
      width: result.meta.width,
      height: result.meta.height,
    });

    const view = leadPhotoViewFromRow(row);
    return NextResponse.json({
      ok: true,
      uploadToken: row.upload_token,
      photo: {
        id: view.id,
        contentType: view.contentType,
        byteSize: view.byteSize,
        width: view.width,
        height: view.height,
      },
    });
  } catch (err) {
    console.error("lead photo upload failed", err);
    return NextResponse.json(
      { error: "Unable to upload photo" },
      { status: 500 },
    );
  }
}
