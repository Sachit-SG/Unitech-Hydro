import { NextResponse } from "next/server";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { apiErrorResponse } from "@/lib/api-error";
import { integerInput } from "@/lib/request-validation";
import { SUBMISSION_VIEWS, countShareholderSubmissions, listShareholderSubmissions, purgeExpiredRejectedSubmissions, requireShareholderService } from "@/lib/shareholders";
import { ValidationError } from "@/lib/validation-error";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    requireShareholderService();
    const params = new URL(request.url).searchParams;
    const view = params.get("status") ?? "pending";
    if (!(SUBMISSION_VIEWS as readonly string[]).includes(view)) throw new ValidationError("Invalid status.");
    const page = integerInput(Number(params.get("page") ?? "0"), "Page", 0, 1000);
    // Retention runs whenever the reviewer opens the queue, so it needs no scheduler.
    await purgeExpiredRejectedSubmissions();
    const [submissions, counts] = await Promise.all([listShareholderSubmissions(view, page), countShareholderSubmissions()]);
    return NextResponse.json({ submissions, counts }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) { return apiErrorResponse(err, "admin-shareholders-list"); }
}
