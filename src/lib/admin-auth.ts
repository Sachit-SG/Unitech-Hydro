import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from "@/lib/admin-session";
import { getRequestHost, isWorkersDevHost } from "@/lib/canonical-host";

/** Admin handlers refuse workers.dev hosts, independent of middleware matching. */
export function rejectAdminOnWorkersDev(request: Request): NextResponse | null {
  return isWorkersDevHost(getRequestHost(request)) ? NextResponse.json({ error: "Not found" }, { status: 404 }) : null;
}

/** Session validation at the data boundary, independent of middleware matching. */
export async function rejectIfNotAdmin(request: Request): Promise<NextResponse | null> {
  const blockedHost = rejectAdminOnWorkersDev(request);
  if (blockedHost) return blockedHost;
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!(await verifyAdminSessionToken(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  }
  return rejectCrossOriginWrite(request);
}

export function rejectCrossOriginWrite(request: Request): NextResponse | null {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return null;
  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  // Next may normalize Request.url to an internal localhost origin. The incoming
  // Host preserves the public browser host (and cannot be set by browser JS).
  const expectedOrigin = `${requestUrl.protocol}//${request.headers.get("host") ?? requestUrl.host}`;
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
