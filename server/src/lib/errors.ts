/**
 * Errors the client is allowed to see. Anything else becomes a generic 500 in
 * the handler — an unexpected throw must never leak a stack trace or a driver
 * message to a user.
 *
 * Fields are assigned explicitly rather than declared as constructor parameter
 * properties: those emit runtime code, which Node's type stripping rejects.
 * `erasableSyntaxOnly` in tsconfig keeps that a compile error, not a crash.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, message: string, code: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (m: string, details?: unknown) =>
  new HttpError(400, m, "bad_request", details);
export const unauthorized = (m = "Sign in to continue.") => new HttpError(401, m, "unauthorized");
export const forbidden = (m = "You do not have access to that.") =>
  new HttpError(403, m, "forbidden");
export const notFound = (m = "Not found.") => new HttpError(404, m, "not_found");
export const conflict = (m: string) => new HttpError(409, m, "conflict");
export const tooMany = (m = "Too many requests. Try again shortly.") =>
  new HttpError(429, m, "rate_limited");
