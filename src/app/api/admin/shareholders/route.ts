import { NextResponse } from "next/server";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { apiErrorResponse } from "@/lib/api-error";
import { integerInput } from "@/lib/request-validation";
import { listShareholderSubmissions, requireShareholderService } from "@/lib/shareholders";
import { ValidationError } from "@/lib/validation-error";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    requireShareholderService();
    const params = new URL(request.url).searchParams;
    const status = params.get("status") ?? "pending";
    if (!["pending", "approved", "rejected"].includes(status)) throw new ValidationError("Invalid status.");
    const page = integerInput(Number(params.get("page") ?? "0"), "Page", 0, 1000);
    return NextResponse.json({ submissions: await listShareholderSubmissions(status, page) });
  } catch (err) { return apiErrorResponse(err, "admin-shareholders-list"); }
}
