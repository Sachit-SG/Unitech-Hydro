import { NextResponse } from "next/server";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { apiErrorResponse } from "@/lib/api-error";
import { isDbConfigured } from "@/lib/db";
import { textInput } from "@/lib/request-validation";
import { searchRegisterEntries } from "@/lib/shareholders";
import { ValidationError } from "@/lib/validation-error";
export const dynamic = "force-dynamic";
/** Admin lookup of register names (shown and hidden). Works while the submission form is off. */
export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    if (!isDbConfigured()) throw new ValidationError("Register is unavailable.", 503);
    const q = textInput(new URL(request.url).searchParams.get("q") ?? "", "Name", 120, true);
    if (q.length < 2) throw new ValidationError("Type at least 2 letters of the name.");
    return NextResponse.json({ entries: await searchRegisterEntries(q) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) { return apiErrorResponse(err, "admin-register-search"); }
}
