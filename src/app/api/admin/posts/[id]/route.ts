import { readJsonObject } from "@/lib/request-validation";
import { uuidInput } from "@/lib/request-validation";
import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { deletePost, updatePost } from "@/lib/repos";
import { sanitizePostInput } from "@/lib/validate-post-input";
import { rejectIfAdminWriteRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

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
    const sanitized = sanitizePostInput(body);
    const post = await updatePost(id, sanitized);
    if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ post });
  } catch (err) {
    return apiErrorResponse(err, "admin-posts-update");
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
    await deletePost(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, "admin-posts-delete");
  }
}
