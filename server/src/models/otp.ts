import { Schema, model } from "mongoose";

/**
 * One-time codes sent by text or email, for logging in and signing up.
 * Only a hash of the code is kept. A verified code can mint a short-lived
 * sign-up ticket (also hashed) that lets the person finish creating their
 * account without proving the number or address twice.
 */
const otpSchema = new Schema(
  {
    channel: { type: String, enum: ["sms", "email"], required: true },
    /** "+233241234567" or a lowercase email address. */
    target: { type: String, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    verifiedAt: { type: Date, default: null },
    ticketHash: { type: String, default: null },
    ticketExpiresAt: { type: Date, default: null },
    usedAt: { type: Date, default: null },
    ip: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);
otpSchema.index({ channel: 1, target: 1, createdAt: -1 });
otpSchema.index({ ticketHash: 1 }, { sparse: true });
// Gone a day after it was made, whatever happened to it.
otpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 3600 });
export const OtpModel = model("OtpCode", otpSchema);
