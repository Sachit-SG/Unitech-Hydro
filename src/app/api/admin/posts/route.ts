import { readJsonObject } from "@/lib/request-validation";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { createPost, listPosts } from "@/lib/repos";
import { sanitizePostInput } from "@/lib/validate-post-input";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    return NextResponse.json({ posts: await listPosts() });
  } catch (err) {
    return apiErrorResponse(err, "admin-posts-get");
  }
}

export async function POST(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;

    const limited = await rejectIfAdminWriteRateLimited(request);
    if (limited) return limited;

    const body = await readJsonObject(request, 2_000_000);
    const sanitized = sanitizePostInput(body);
    const post = await createPost(sanitized);
    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "admin-posts-create");
  }
}
