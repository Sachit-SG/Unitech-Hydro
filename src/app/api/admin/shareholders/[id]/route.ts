import { NextResponse } from "next/server";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { apiErrorResponse } from "@/lib/api-error";
import { readJsonObject, uuidInput } from "@/lib/request-validation";
import { getShareholderSubmission, reviewShareholderSubmission, requireShareholderService } from "@/lib/shareholders";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";
import { ValidationError } from "@/lib/validation-error";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    requireShareholderService();
    const record = await getShareholderSubmission(uuidInput((await context.params).id));
    return record ? NextResponse.json({ submission: record }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (err) { return apiErrorResponse(err, "admin-shareholder-detail"); }
}
export async function PATCH(request: Request, context: Context) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    requireShareholderService();
    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;
    const id = uuidInput((await context.params).id);
    const body = await readJsonObject(request, 1024);
    if (!["pending", "approved", "rejected"].includes(String(body.from)) || (body.status !== "approved" && body.status !== "rejected")) throw new ValidationError("Invalid review decision.");
    return NextResponse.json({ submission: await reviewShareholderSubmission(id, String(body.from), body.status, body.registerId == null ? null : uuidInput(String(body.registerId))) });
  } catch (err) { return apiErrorResponse(err, "admin-shareholder-review"); }
}
