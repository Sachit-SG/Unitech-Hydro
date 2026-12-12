import { getGalleryAlbumIds, galleryImageCategories } from "@/lib/gallery-data";
import { objectInput, textInput, integerInput, readJsonObject } from "@/lib/request-validation";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { assertSafeImageSrc } from "@/lib/safe-image-src";
import { ValidationError } from "@/lib/validation-error";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";
import {
  createGalleryImage,
  listGallery,
  listGalleryCounts,
  type GalleryInput,
} from "@/lib/repos";

export const dynamic = "force-dynamic";

const PROJECT_ID_RE = /^[a-z0-9-]+$/;

function sanitizeGalleryInput(raw: unknown): GalleryInput {
  const body = objectInput(raw);
  const project_id = textInput(body.project_id, "Project album", 80);
  if (!PROJECT_ID_RE.test(project_id) || !getGalleryAlbumIds(project_id)) throw new ValidationError("Invalid project album.");
  const src = assertSafeImageSrc(textInput(body.src, "Image", 1_500_000));
  if (!src) throw new ValidationError("Image is required.");
  const category = body.category ?? "Other";
  if (!galleryImageCategories.includes(category as GalleryInput["category"] & string)) throw new ValidationError("Invalid image category.");
  return { project_id, src, alt: textInput(body.alt, "Alt text", 500, true), category: category as GalleryInput["category"],
    w: body.w == null ? null : integerInput(body.w, "Width", 1, 20_000),
    h: body.h == null ? null : integerInput(body.h, "Height", 1, 20_000),
    sort_order: body.sort_order == null ? 0 : integerInput(body.sort_order, "Sort order", 0, 1_000_000) };
}

export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    const { searchParams } = new URL(request.url);
    if (searchParams.get("countsOnly") === "true") {
      return NextResponse.json({ counts: await listGalleryCounts() });
    }
    const projectId = searchParams.get("projectId") ?? undefined;
    if (projectId && (!PROJECT_ID_RE.test(projectId) || projectId.length > 80)) {
      return NextResponse.json({ error: "Invalid project id." }, { status: 400 });
    }
    return NextResponse.json({ images: await listGallery(projectId) });
  } catch (err) {
    return apiErrorResponse(err, "admin-gallery-get");
  }
}

export async function POST(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;

    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const body = await readJsonObject(request, 2_000_000);
    const image = await createGalleryImage(sanitizeGalleryInput(body));
    return NextResponse.json({ image }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "admin-gallery-create");
  }
}
