import { NextResponse } from "next/server";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { apiErrorResponse } from "@/lib/api-error";
import { isDbConfigured } from "@/lib/db";
import { readJsonObject, uuidInput } from "@/lib/request-validation";
import { setRegisterNameVisibility } from "@/lib/shareholders";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";
import { ValidationError } from "@/lib/validation-error";
export const dynamic = "force-dynamic";
/** Hide or show one register name in public search: { visible: boolean }. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    if (!isDbConfigured()) throw new ValidationError("Register is unavailable.", 503);
    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;
    const id = uuidInput((await context.params).id);
    const body = await readJsonObject(request, 1024);
    if (typeof body.visible !== "boolean") throw new ValidationError("Choose hide or show.");
    return NextResponse.json({ entry: await setRegisterNameVisibility(id, body.visible) });
  } catch (err) { return apiErrorResponse(err, "admin-register-visibility"); }
}
