import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { isPlaceholderEmail } from "../lib/phone.ts";

const userSchema = new Schema(
  {
    // Stored lowercase; `handleDisplay` keeps whatever casing they typed.
    handle: { type: String, required: true, lowercase: true, trim: true },
    handleDisplay: { type: String, required: true, trim: true },
    /** Last time they picked a new username (Edit profile); changes are rate-limited. */
    handleChangedAt: { type: Date, default: null },
    displayName: { type: String, required: true, trim: true, maxlength: 40 },
    email: { type: String, required: true, lowercase: true, trim: true },
    // A verified phone number, E.164 ("+233241234567"). Accounts made with a
    // phone alone have a stand-in email (lib/phone.ts) that is never shown.
    phone: { type: String, default: null },
    phoneVerifiedAt: { type: Date, default: null },
    // Absent for accounts created purely through an OAuth provider, or with a
    // phone or email code and no password.
    passwordHash: { type: String, default: null },
    // Sign in with Apple's refresh token, sealed (lib/apple.ts), kept only so
    // deleting the account can revoke it. Never selected or serialized.
    appleRefreshToken: { type: String, default: null, select: false },
    bio: { type: String, default: "", maxlength: 160 },
    avatarUrl: { type: String, default: null },
    avatarColor: { type: String, default: "#BCE7E1" },
    // Optional profile extras (Edit profile). All public on the profile page.
    pronouns: { type: String, default: "", maxlength: 24 },
    location: { type: String, default: "", maxlength: 40 },
    link: { type: String, default: "", maxlength: 120 },
    /** One emoji shown on the profile photo. */
    vibe: { type: String, default: "", maxlength: 16 },
    /** The card (theme/cards.ts id) behind the profile header; null picks one from the id. */
    profileCard: { type: String, default: null },
    /** Your own photo behind the profile header (uploaded, purpose "cover"); wins over profileCard. */
    coverUrl: { type: String, default: null },
    isDiscoverable: { type: Boolean, default: true },
    // Staff role. "moderator" and "admin" can work the review queue; only
    // "admin" can suspend accounts. Never settable through the API.
    role: { type: String, enum: ["member", "moderator", "admin"], default: "member" },
    // Set at sign-up. Under-18s get explicit-only personalisation (no
    // behavioural profile) and the youth safety rules; under-13s get the kids
    // experience. Null for accounts made before ages were collected.
    birthYear: { type: Number, default: null },
    // The full date when it was asked for (sign-ups from Dec 2026). The age
    // rules still use birthYear, conservatively, so every account is judged
    // the same way.
    birthDate: { type: Date, default: null },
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
      // DMs and circle chats.
      messages: { type: Boolean, default: true },
      daily: { type: Boolean, default: true },
      // No pushes between start and end (local "HH:MM" in tz); rows and the
      // in-app bell still update.
      quietHours: {
        on: { type: Boolean, default: false },
        start: { type: String, default: "22:00" },
        end: { type: String, default: "07:00" },
        tz: { type: String, default: "UTC" },
      },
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
    // When they finished the first-run steps (topics, photo, people, alerts).
    onboardedAt: { type: Date, default: null },
    // Who invited them (their invite link), for "bring 3 friends".
    referredBy: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Uniqueness is enforced by the database, never by a read-then-write in app
// code — that race is how duplicate handles get created under concurrency.
userSchema.index({ handle: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: "string" } } });

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model("User", userSchema);

/** The only shape a user is ever serialised as. Never spread a raw document. */
/** The official @forooms account's address (it can't receive mail; nobody signs in as it). */
export const TEAM_EMAIL = "team@forooms.invalid";

export function publicUser(u: UserDoc) {
  return {
    id: u.id as string,
    /** The official Forooms account: gets the official badge everywhere. */
    official: u.email === TEAM_EMAIL,
    handle: u.handleDisplay,
    displayName: u.displayName,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    avatarColor: u.avatarColor,
  };
}

/** Accounts made before onboarding existed are never sent through it. */
const ONBOARDING_SINCE = new Date("2026-12-29T00:00:00Z");

/** The profile extras, for the profile page and your own account. */
export function profileExtras(u: UserDoc) {
  return {
    pronouns: u.pronouns ?? "",
    location: u.location ?? "",
    link: u.link ?? "",
    vibe: u.vibe ?? "",
    profileCard: u.profileCard ?? null,
    coverUrl: u.coverUrl ?? null,
  };
}

/** The stand-in name for an Apple or Google sign-up that shared none. */
export const PLACEHOLDER_NAME = "Friend";

export function privateUser(u: UserDoc) {
  const ageGroup = ageGroupOf(u);
  return {
    ...publicUser(u),
    ...profileExtras(u),
    // A stand-in address (phone-only and some social accounts) is not shown.
    email: isPlaceholderEmail(u.email) ? null : u.email,
    phone: u.phone ?? null,
    hasPassword: Boolean(u.passwordHash),
    isDiscoverable: u.isDiscoverable,
    /** When they may next pick a new username; null means now. */
    handleChangeAvailableAt: handleChangeAvailableAt(u)?.toISOString() ?? null,
    standing: u.standing,
    // Your own role only; never on publicUser.
    role: u.role,
    ageGroup,
    // Social sign-in makes accounts without an age; the app asks before
    // anything else (PUT /users/me/age).
    needsAge: !u.birthYear,
    // Apple/Google sign-ups that shared no name got the stand-in "Friend";
    // the app asks them once to pick their own.
    needsName: u.displayName === PLACEHOLDER_NAME,
    // New members see the first-run steps once, on whichever device.
    needsOnboarding: !u.onboardedAt && (u.createdAt ?? new Date()) >= ONBOARDING_SINCE,
    ...(ageGroup === "kids" ? { parentApproved: u.parentConsent?.status === "approved" } : {}),
  };
}

/** A username can be changed once per this many days (changing only its capitals is free). */
export const HANDLE_CHANGE_DAYS = 14;

/** When the next username change is allowed, or null if it is allowed now. */
export function handleChangeAvailableAt(u: { handleChangedAt?: Date | null }) {
  if (!u.handleChangedAt) return null;
  const next = new Date(u.handleChangedAt.getTime() + HANDLE_CHANGE_DAYS * 86_400_000);
  return next > new Date() ? next : null;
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
