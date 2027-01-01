import { NextResponse } from "next/server";
import {
  buildMediaKey,
  validateMediaUpload,
} from "@/lib/company-media";
import {
  MAX_DESCRIPTION_LEN,
  MAX_PROJECTS,
  MAX_TITLE_LEN,
  PROJECT_MEDIA_KIND,
  PROJECT_SERVICE_OPTIONS,
  clientIpFromRequest,
  createCompanyProject,
  deleteCompanyProject,
  hashProjectWriteIp,
  isProjectWriteRateLimited,
  listCompanyProjects,
  normalizeProjectFields,
  projectCityOptions,
  recordProjectWriteAttempt,
  reorderCompanyProjects,
  updateCompanyProject,
  type ProjectUpdateInput,
} from "@/lib/company-projects";
import { getDb, getMediaBucket } from "@/lib/db";
import { getCompanyByManageToken } from "@/lib/listing-manage";
import { notifyOperator } from "@/lib/notify";
import { formatProjectNotify } from "@/lib/notify-project";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ token: string }> };

async function uploadProjectFile(
  companySlug: string,
  file: File,
): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = validateMediaUpload({
    kind: PROJECT_MEDIA_KIND,
    declaredMime: file.type || "",
    bytes,
  });
  if ("error" in result) return { ok: false, error: result.error };

  const key = buildMediaKey(companySlug, PROJECT_MEDIA_KIND, result.meta.ext);
  const bucket = await getMediaBucket();
  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: result.meta.mime,
      cacheControl: "public, max-age=31536000, immutable",
    },
    customMetadata: {
      companySlug,
      kind: PROJECT_MEDIA_KIND,
    },
  });
  return { ok: true, key };
}

async function deleteKeys(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    const bucket = await getMediaBucket();
    await Promise.all(
      keys.map(async (key) => {
        try {
          await bucket.delete(key);
        } catch (err) {
          console.error("project media cleanup failed", key, err);
        }
      }),
    );
  } catch (err) {
    console.error("project media bucket cleanup failed", err);
  }
}

function formString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const projects = await listCompanyProjects(db, company.slug);
    return NextResponse.json(
      {
        slug: company.slug,
        name: company.name,
        maxProjects: MAX_PROJECTS,
        limits: {
          title: MAX_TITLE_LEN,
          description: MAX_DESCRIPTION_LEN,
        },
        services: PROJECT_SERVICE_OPTIONS,
        cities: projectCityOptions(),
        projects,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("manage projects GET failed", err);
    return NextResponse.json(
      { error: "Unable to load projects" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { token } = await context.params;
  const contentType = request.headers.get("content-type") || "";
  const isMultipart = contentType.includes("multipart/form-data");

  try {
    const db = await getDb();
    const company = await getCompanyByManageToken(db, token);
    if (!company) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const ip = clientIpFromRequest(request);
    const ipHash = await hashProjectWriteIp(ip);
    if (await isProjectWriteRateLimited(db, company.slug, ipHash)) {
      return NextResponse.json(
        { error: "Too many project updates — try again in an hour." },
        { status: 429 },
      );
    }
    await recordProjectWriteAttempt(db, company.slug, ipHash);

    if (isMultipart) {
      const form = await request.formData();
      const action = formString(form, "action").toLowerCase() || "create";
      const uploadedKeys: string[] = [];

      const beforeFile = form.get("before");
      const afterFile = form.get("after");
      let beforeKey: string | null | undefined;
      let afterKey: string | null | undefined;

      if (beforeFile instanceof File && beforeFile.size > 0) {
        const uploaded = await uploadProjectFile(company.slug, beforeFile);
        if (!uploaded.ok) {
          return NextResponse.json({ error: uploaded.error }, { status: 400 });
        }
        beforeKey = uploaded.key;
        uploadedKeys.push(uploaded.key);
      } else if (formString(form, "clearBefore") === "1") {
        beforeKey = null;
      } else if (formString(form, "keepBeforeKey")) {
        beforeKey = formString(form, "keepBeforeKey");
      }

      if (afterFile instanceof File && afterFile.size > 0) {
        const uploaded = await uploadProjectFile(company.slug, afterFile);
        if (!uploaded.ok) {
          await deleteKeys(uploadedKeys);
          return NextResponse.json({ error: uploaded.error }, { status: 400 });
        }
        afterKey = uploaded.key;
        uploadedKeys.push(uploaded.key);
      } else if (formString(form, "clearAfter") === "1") {
        afterKey = null;
      } else if (formString(form, "keepAfterKey")) {
        afterKey = formString(form, "keepAfterKey");
      }

      const base = normalizeProjectFields({
        title: formString(form, "title"),
        service: formString(form, "service"),
        city_slug: formString(form, "citySlug"),
        description: formString(form, "description"),
        completed_on: formString(form, "completedOn"),
      });

      if (action === "update") {
        const id = Number(formString(form, "id"));
        if (!id) {
          await deleteKeys(uploadedKeys);
          return NextResponse.json(
            { error: "Project id is required" },
            { status: 400 },
          );
        }

        const updateFields: ProjectUpdateInput = {
          ...base,
          beforeKey,
          afterKey,
        };
        const updated = await updateCompanyProject(
          db,
          company.slug,
          id,
          updateFields,
        );
        if (!updated.ok) {
          await deleteKeys(uploadedKeys);
          return NextResponse.json({ error: updated.error }, { status: 400 });
        }
        await deleteKeys(updated.previousKeys);

        await notifyOperator(
          formatProjectNotify({
            id,
            companyName: company.name,
            companySlug: company.slug,
            title: base.title,
            service: base.service,
            cityName: base.cityName || updateFields.cityName,
          }),
        );

        return NextResponse.json({
          ok: true,
          id,
          message:
            "Project update submitted for review. It stays off your public page until approved again.",
        });
      }

      const created = await createCompanyProject(db, company.slug, {
        ...base,
        beforeKey: beforeKey ?? null,
        afterKey: afterKey ?? null,
      });
      if (!created.ok) {
        await deleteKeys(uploadedKeys);
        return NextResponse.json({ error: created.error }, { status: 400 });
      }

      await notifyOperator(
        formatProjectNotify({
          id: created.id,
          companyName: company.name,
          companySlug: company.slug,
          title: base.title,
          service: base.service,
          cityName: base.cityName,
        }),
      );

      return NextResponse.json({
        ok: true,
        id: created.id,
        message:
          "Project submitted for review. It appears on your public page after approval.",
      });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const action =
      typeof body.action === "string" ? body.action.trim().toLowerCase() : "";

    if (action === "delete") {
      const id = Number(body.id);
      if (!id) {
        return NextResponse.json(
          { error: "Project id is required" },
          { status: 400 },
        );
      }
      const deleted = await deleteCompanyProject(db, company.slug, id);
      if (!deleted.ok) {
        return NextResponse.json({ error: deleted.error }, { status: 400 });
      }
      await deleteKeys(deleted.deletedKeys);
      return NextResponse.json({
        ok: true,
        id,
        message: "Project deleted.",
      });
    }

    if (action === "reorder") {
      const ids = Array.isArray(body.ids)
        ? body.ids.map((n) => Number(n))
        : [];
      const reordered = await reorderCompanyProjects(db, company.slug, ids);
      if (!reordered.ok) {
        return NextResponse.json({ error: reordered.error }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        message: "Project order updated.",
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("manage projects POST failed", err);
    return NextResponse.json(
      { error: "Unable to save project" },
      { status: 500 },
    );
  }
}
