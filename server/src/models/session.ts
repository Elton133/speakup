import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * One row per refresh token, so a session can be revoked server-side — the
 * entire reason for not using a long-lived stateless JWT.
 *
 * The token itself is never stored, only its SHA-256. A leaked database dump
 * then cannot be replayed as a login.
 */
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true },
    // Set when the token is rotated. A second use of a rotated token means the
    // token was stolen, and the whole family gets revoked.
    rotatedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });
// Mongo drops expired sessions on its own; no cleanup job to forget about.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type Session = InferSchemaType<typeof sessionSchema>;
export const SessionModel = model("Session", sessionSchema);
