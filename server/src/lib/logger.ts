import pino from "pino";
import { isProd } from "../config/env.ts";

/**
 * One logger for the process, shared by request logging and everything else,
 * so redaction is configured in exactly one place.
 *
 * Every entry here is a bearer credential: anything that grants access to an
 * account must never be written to a log, because logs get shipped, indexed and
 * retained far longer than the credential's lifetime.
 */
export const redactPaths = [
  "req.headers.authorization",
  "req.body.password",
  "req.body.newPassword",
  "req.body.refreshToken",
  // A password-reset token IS account access until it is spent.
  "req.body.token",
  "req.body.idToken",
];

export const logger = pino({
  level: isProd ? "info" : "debug",
  redact: redactPaths,
});
