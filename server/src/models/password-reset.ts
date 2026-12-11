import { Schema, model, type InferSchemaType } from "mongoose";
import { createHash, randomBytes } from "node:crypto";

/**
 * One row per reset request.
 *
 * Like sessions, the token itself is never stored — only its SHA-256. A stolen
 * database dump therefore cannot be turned into account takeovers, which is the
 * whole point: a reset token is a bearer credential for the account.
 */
const passwordResetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true },
    // Single use. Set the moment the token is spent, so a link forwarded to
    // someone else (or replayed from a mail provider's link scanner) is dead.
    usedAt: { type: Date, default: null },
    // Kept for abuse review: a burst of requests for one account from one
    // address is the signal that someone is being targeted.
    requestIp: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

passwordResetSchema.index({ tokenHash: 1 }, { unique: true });
// Mongo removes them on expiry; no cleanup job to forget about.
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// "how many has this account asked for recently" — the per-account throttle.
passwordResetSchema.index({ userId: 1, createdAt: -1 });

export type PasswordReset = InferSchemaType<typeof passwordResetSchema>;
export const PasswordResetModel = model("PasswordReset", passwordResetSchema);

/** 256 bits of entropy: not guessable, and short enough to sit in a URL. */
export function createResetToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashResetToken(token) };
}

export function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
