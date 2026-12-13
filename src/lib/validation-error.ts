/** User-facing validation failure (safe to return message to client). */
export class ValidationError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
    this.name = "ValidationError";
  }
}
