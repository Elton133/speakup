import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

const userSchema = new Schema(
  {
    // Stored lowercase; `handleDisplay` keeps whatever casing they typed.
    handle: { type: String, required: true, lowercase: true, trim: true },
    handleDisplay: { type: String, required: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 40 },
    email: { type: String, required: true, lowercase: true, trim: true },
    // Absent for accounts created purely through an OAuth provider.
    passwordHash: { type: String, default: null },
    bio: { type: String, default: "", maxlength: 160 },
    avatarUrl: { type: String, default: null },
    avatarColor: { type: String, default: "#BCE7E1" },
    isDiscoverable: { type: Boolean, default: true },
    // Staff role. "moderator" and "admin" can work the review queue; only
    // "admin" can suspend accounts. Never settable through the API.
    role: { type: String, enum: ["member", "moderator", "admin"], default: "member" },
    // Set at sign-up. Under-18s get explicit-only personalisation (no
    // behavioural profile) and the youth safety rules; under-13s get the kids
    // experience. Null for accounts made before ages were collected.
    birthYear: { type: Number, default: null },
    // Kids (under 13) only. Consent is recorded here; the MECHANISM is a
    // placeholder (an emailed link) and must be replaced by a verifiable
    // parental consent provider (e.g. k-ID, PRIVO) before launch — an email
    // click is not verifiable consent under COPPA.
    parentEmail: { type: String, default: null, lowercase: true, trim: true },
    parentConsent: {
      status: { type: String, enum: ["none", "pending", "approved", "denied"], default: "none" },
      tokenHash: { type: String, default: null },
      requestedAt: { type: Date, default: null },
      decidedAt: { type: Date, default: null },
    },
    // Topic keys the person chose (onboarding or settings). The strongest
    // statement of interest there is, and the only one used for minors.
    interests: { type: [String], default: [] },
    // What a person wants to hear about. `push` gates every push; the rest
    // gate both the in-app list and push for that kind.
    notify: {
      push: { type: Boolean, default: true },
      likes: { type: Boolean, default: true },
      replies: { type: Boolean, default: true },
      follows: { type: Boolean, default: true },
      community: { type: Boolean, default: true },
      daily: { type: Boolean, default: true },
    },
    feed: {
      // Off: the For you feed stops using anything learned from behaviour and
      // ranks by follows, chosen interests, quality and recency only.
      personalized: { type: Boolean, default: true },
    },
    emailVerifiedAt: { type: Date, default: null },
    standing: {
      state: { type: String, enum: ["good", "warned", "limited", "suspended"], default: "good" },
      strikes: { type: Number, default: 0 },
    },
    // Soft delete. Content stays referenceable so threads do not lose their parent.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Uniqueness is enforced by the database, never by a read-then-write in app
// code — that race is how duplicate handles get created under concurrency.
userSchema.index({ handle: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model("User", userSchema);

/** The only shape a user is ever serialised as. Never spread a raw document. */
export function publicUser(u: UserDoc) {
  return {
    id: u.id as string,
    handle: u.handleDisplay,
    displayName: u.displayName,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    avatarColor: u.avatarColor,
  };
}

export function privateUser(u: UserDoc) {
  const ageGroup = ageGroupOf(u);
  return {
    ...publicUser(u),
    email: u.email,
    isDiscoverable: u.isDiscoverable,
    standing: u.standing,
    // Your own role only; never on publicUser.
    role: u.role,
    ageGroup,
    // Social sign-in makes accounts without an age; the app asks before
    // anything else (PUT /users/me/age).
    needsAge: !u.birthYear,
    ...(ageGroup === "kids" ? { parentApproved: u.parentConsent?.status === "approved" } : {}),
  };
}

/**
 * The YOUNGEST this person could be. With only a birth year, someone born in
 * 2013 is 12 or 13 during 2026; the safety rules must assume 12. (The app's
 * own estimate errs older for display; the server's decision is this one.)
 */
export function ageOf(u: { birthYear?: number | null }) {
  return u.birthYear ? new Date().getFullYear() - u.birthYear - 1 : null;
}

export type AgeGroup = "kids" | "teens" | "young_adults" | "adults";

/** Unknown age (accounts from before ages were collected) is treated as adult. */
export function ageGroupOf(u: { birthYear?: number | null }): AgeGroup {
  const age = ageOf(u);
  if (age === null) return "adults";
  if (age < 13) return "kids";
  if (age < 18) return "teens";
  if (age < 26) return "young_adults";
  return "adults";
}

export function isMinor(u: { birthYear?: number | null }) {
  const group = ageGroupOf(u);
  return group === "kids" || group === "teens";
}
