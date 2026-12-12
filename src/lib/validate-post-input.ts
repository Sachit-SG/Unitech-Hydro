import type { PostInput } from "@/lib/repos";
import { assertSafeImageSrc } from "@/lib/safe-image-src";
import { parsePublicHttpUrl } from "@/lib/safe-url";
import { objectInput, textInput } from "@/lib/request-validation";
import { ValidationError } from "@/lib/validation-error";

export function sanitizePostInput(raw: unknown): PostInput {
  const input = objectInput(raw);
  const title = textInput(input.title, "Title", 200);
  const category = input.category ?? "Blog";
  const status = input.status ?? "draft";
  if (category !== "Blog" && category !== "News") throw new ValidationError("Invalid post category.");
  if (status !== "draft" && status !== "published") throw new ValidationError("Invalid post status.");
  const cover_url = assertSafeImageSrc(textInput(input.cover_url, "Cover", 1_500_000, true), { optional: true });
  const url = textInput(input.external_url, "External URL", 2048, true);
  const external_url = category === "News" && url ? parsePublicHttpUrl(url) : null;
  const body = textInput(input.body, "Article content", 100_000, true) || null;
  const excerpt = textInput(input.excerpt, "Excerpt", 2000, true) || body?.slice(0, 280) || null;
  const published_at = textInput(input.published_at, "Publish date", 40, true) || null;
  if (published_at && !Number.isFinite(Date.parse(published_at))) throw new ValidationError("Invalid publish date.");
  if (status === "published" && category === "News" && !external_url) throw new ValidationError("Published news requires an external link.");
  if (status === "published" && category === "Blog" && (!body || body.length < 10)) throw new ValidationError("Published articles require content.");
  return { title, category, status, cover_url, external_url, body: category === "Blog" ? body : null,
    excerpt: category === "Blog" ? excerpt : null, published_at };
}
