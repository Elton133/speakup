import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * A provider login linked to a user. Separate from `users` so one account can
 * hold several: sign up with Apple, add Google later, keep one identity.
 *
 * `subject` is the provider's stable user id — Google's `sub`, Apple's `sub`.
 * Never key off email: both providers let a user change theirs, and Apple's
 * private relay address is per-app and not a real inbox.
 */
const identitySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, enum: ["google", "apple"], required: true },
    subject: { type: String, required: true },
    email: { type: String, default: null, lowercase: true },
  },
  { timestamps: true },
);

// One provider account links to exactly one user.
identitySchema.index({ provider: 1, subject: 1 }, { unique: true });

export type Identity = InferSchemaType<typeof identitySchema>;
export const IdentityModel = model("Identity", identitySchema);
