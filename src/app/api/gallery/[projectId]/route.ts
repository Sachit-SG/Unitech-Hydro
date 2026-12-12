import { NextResponse } from "next/server";
import { getMergedGalleryForProject } from "@/lib/gallery-public";
import { apiErrorResponse } from "@/lib/api-error";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  try {
    return NextResponse.json({ images: await getMergedGalleryForProject((await params).projectId) });
  } catch (err) { return apiErrorResponse(err, "public-gallery", 503); }
}
