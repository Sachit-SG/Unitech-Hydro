import { ValidationError } from "@/lib/validation-error";

export function objectInput(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError("Expected a JSON object.");
  }
  return value as Record<string, unknown>;
}

export function textInput(value: unknown, label: string, max: number, optional = false): string {
  if (optional && (value === undefined || value === null)) return "";
  if (typeof value !== "string") throw new ValidationError(`${label} must be text.`);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) throw new ValidationError(`${label} contains invalid control characters.`);
  const result = value.trim();
  if ((!optional && !result) || result.length > max) {
    throw new ValidationError(`${label} is required (maximum ${max} characters).`);
  }
  return result;
}

export function integerInput(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new ValidationError(`${label} must be a whole number between ${min} and ${max}.`);
  }
  return value;
}

export function uuidInput(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new ValidationError("Invalid record identifier.");
  }
  return value;
}

/** Bound actual streamed bytes; Content-Length alone is not a trustworthy limit. */
export async function readJsonObject(request: Request, maxBytes = 32_768): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ValidationError("Content-Type must be application/json.", 415);
  }
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new ValidationError("Request is too large.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ValidationError("Request body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ValidationError("Request is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new ValidationError("Invalid JSON body."); }
  return objectInput(body);
}
