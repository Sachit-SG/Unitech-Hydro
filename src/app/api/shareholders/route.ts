import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { readJsonObject, textInput, integerInput } from "@/lib/request-validation";
import { sanitizeShareholderInput } from "@/lib/shareholder-input";
import { requireShareholderService, requireShareholderDirectory, submitShareholder, searchShareholders } from "@/lib/shareholders";
import { enforceRateLimit } from "@/lib/rate-limit";
import { ValidationError } from "@/lib/validation-error";
import { rejectCrossOriginWrite } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

async function throttle(request: Request, namespace: string, limit: number, seconds: number) {
  const result = await enforceRateLimit(request, namespace, limit, seconds);
  return result.allowed ? null : NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds ?? seconds) } });
}

export async function POST(request: Request) {
  try {
    requireShareholderService();
    const forbidden = rejectCrossOriginWrite(request);
    if (forbidden) return forbidden;
    const limited = await throttle(request, "shareholder-submit", 5, 3600);
    if (limited) return limited;
    const body = await readJsonObject(request, 8192);
    const input = sanitizeShareholderInput(body);
    const reference = await submitShareholder(input);
    return NextResponse.json({ reference, status: "pending" }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (err) { return apiErrorResponse(err, "shareholder-submit"); }
}

export async function GET(request: Request) {
  try {
    requireShareholderDirectory();
    const params = new URL(request.url).searchParams;
    const query = textInput(params.get("q"), "Search name", 100);
    if (query.length < 3) throw new ValidationError("Enter at least 3 characters of the name.");
    const page = integerInput(Number(params.get("page") ?? "0"), "Page", 0, 100);
    const limited = await throttle(request, "shareholder-search", 30, 60);
    if (limited) return limited;
    return NextResponse.json(await searchShareholders(query, page), { headers: { "Cache-Control": "no-store" } });
  } catch (err) { return apiErrorResponse(err, "shareholder-search"); }
}
