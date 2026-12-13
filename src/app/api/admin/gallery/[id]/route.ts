import { galleryImageCategories, type GalleryImageCategory } from "@/lib/gallery-data";
import { objectInput, textInput, integerInput, readJsonObject } from "@/lib/request-validation";
import { uuidInput } from "@/lib/request-validation";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { deleteGalleryImage, updateGalleryImage, type GalleryUpdateInput } from "@/lib/repos";
import { ValidationError } from "@/lib/validation-error";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function sanitizeGalleryUpdate(raw: unknown): GalleryUpdateInput {
  const body = objectInput(raw);
  if (body.category !== undefined && !galleryImageCategories.includes(body.category as GalleryImageCategory)) throw new ValidationError("Invalid image category.");
  return {
    alt: body.alt === undefined ? undefined : textInput(body.alt, "Alt text", 500, true),
    category: body.category as GalleryImageCategory | undefined,
    sort_order: body.sort_order === undefined ? undefined : integerInput(body.sort_order, "Sort order", 0, 1_000_000),
  };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const { id: rawId } = await params;
    const id = uuidInput(rawId);
    const body = await readJsonObject(request, 2_000_000);
    const image = await updateGalleryImage(id, sanitizeGalleryUpdate(body));
    if (!image) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ image });
  } catch (err) {
    return apiErrorResponse(err, "admin-gallery-update");
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;

    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const { id: rawId } = await params;
    const id = uuidInput(rawId);
    await deleteGalleryImage(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, "admin-gallery-delete");
  }
}
