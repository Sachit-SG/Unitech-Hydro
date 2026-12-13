import "server-only";
import { ValidationError } from "@/lib/validation-error";
import { NextResponse } from "next/server";
import { getSql, isDbConfigured } from "@/lib/db";

type Bucket = { hits: number; resetAt: number };

const memoryBuckets = new Map<string, Bucket>();

export function getClientIp(request: Request): string {
  const cfConnectingIp = request.headers.get("cf-connecting-ip");
  if (cfConnectingIp) return cfConnectingIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";

  return "unknown";
}

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds?: number;
};

/**
 * Bucket keys contain client IP addresses. The privacy notice promises they are
 * deleted within 2 days, so expired rows are removed a day after their window
 * ends. Best effort: needs DELETE on rate_limit_buckets (db/app-role-grants.sql),
 * and a failure here must never block the limiter itself.
 */
async function purgeExpiredBuckets(sql: ReturnType<typeof getSql>): Promise<void> {
  try {
    await sql`delete from rate_limit_buckets where reset_at < now() - interval '1 day'`;
  } catch {
    console.error("[rate-limit] expired bucket purge failed");
  }
}

async function checkRateLimitDb(
  bucketKey: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult | null> {
  if (!isDbConfigured()) return null;

  try {
    const sql = getSql();
    await purgeExpiredBuckets(sql);
    const rows = (await sql`
      insert into rate_limit_buckets as b (bucket_key, hits, reset_at)
      values (
        ${bucketKey},
        1,
        now() + (${windowSeconds} * interval '1 second')
      )
      on conflict (bucket_key) do update set
        hits = case
          when b.reset_at <= now() then 1
          else b.hits + 1
        end,
        reset_at = case
          when b.reset_at <= now() then now() + (${windowSeconds} * interval '1 second')
          else b.reset_at
        end
      returning hits, extract(epoch from (reset_at - now()))::int as retry_after
    `) as { hits: number; retry_after: number }[];

    const row = rows[0];
    if (!row) throw new Error("Missing rate limit result");

    if (row.hits > limit) {
      return { allowed: false, retryAfterSeconds: Math.max(1, row.retry_after) };
    }
    return { allowed: true };
  } catch {
    console.error("[rate-limit] shared limiter unavailable");
    return null;
  }
}

function checkRateLimitMemory(
  bucketKey: string,
  limit: number,
  windowSeconds: number,
): RateLimitResult {
  const now = Date.now();
  if (memoryBuckets.size >= 10_000) {
    for (const [key, bucket] of memoryBuckets) {
      if (bucket.resetAt <= now) memoryBuckets.delete(key);
    }
    if (memoryBuckets.size >= 10_000 && !memoryBuckets.has(bucketKey)) {
      return { allowed: false, retryAfterSeconds: windowSeconds };
    }
  }
  const existing = memoryBuckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(bucketKey, { hits: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true };
  }

  existing.hits += 1;
  if (existing.hits > limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
    };
  }
  return { allowed: true };
}

export async function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const dbResult = await checkRateLimitDb(bucketKey, limit, windowSeconds);
  if (dbResult) return dbResult;
  if (process.env.NODE_ENV === "production") {
    throw new ValidationError("Service temporarily unavailable. Please try again later.", 503);
  }
  return checkRateLimitMemory(bucketKey, limit, windowSeconds);
}

export async function enforceRateLimit(
  request: Request,
  namespace: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const ip = getClientIp(request);
  return checkRateLimit(`${namespace}:${ip}`, limit, windowSeconds);
}

/** Shared limit for authenticated admin write endpoints (posts/gallery/popup CRUD). */
export async function rejectIfAdminWriteRateLimited(
  request: Request,
): Promise<NextResponse | null> {
  const limit = await enforceRateLimit(request, "admin-write", 60, 300);
  if (limit.allowed) return null;
  return NextResponse.json(
    { error: "Too many requests. Please slow down." },
    { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds ?? 60) } },
  );
}
