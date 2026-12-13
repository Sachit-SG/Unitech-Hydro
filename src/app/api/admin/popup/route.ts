import { readJsonObject, textInput } from "@/lib/request-validation";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { assertSafeImageSrc } from "@/lib/safe-image-src";
import { createPopupImage, listPopupImages } from "@/lib/repos";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    return NextResponse.json({ images: await listPopupImages() });
  } catch (err) {
    return apiErrorResponse(err, "admin-popup-get");
  }
}

export async function POST(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;

    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const body = await readJsonObject(request, 2_000_000);
    const src = assertSafeImageSrc(textInput(body.src, "Image", 1_500_000));
    if (!src) {
      return NextResponse.json({ error: "Image is required." }, { status: 400 });
    }
    const image = await createPopupImage(src);
    return NextResponse.json({ image }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "admin-popup-create");
  }
}
