import { readJsonObject, uuidInput } from "@/lib/request-validation";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { deletePopupImage, setPopupImageActive } from "@/lib/repos";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";
import { ValidationError } from "@/lib/validation-error";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Archive or restore: { active: boolean }. */
export async function PATCH(request: Request, { params }: Context) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const id = uuidInput((await params).id);
    const body = await readJsonObject(request, 1024);
    if (typeof body.active !== "boolean") throw new ValidationError("Choose show or archive.");
    const image = await setPopupImageActive(id, body.active);
    if (!image) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ image });
  } catch (err) {
    return apiErrorResponse(err, "admin-popup-update");
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const id = uuidInput((await params).id);
    await deletePopupImage(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, "admin-popup-delete");
  }
}
