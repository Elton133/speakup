import { randomBytes } from "node:crypto";
import { IdentityModel } from "../../models/identity.ts";
import { PLACEHOLDER_NAME, UserModel, type UserDoc } from "../../models/user.ts";
import { welcomeNewMember } from "../../lib/welcome.ts";
import type { ProviderProfile } from "./oauth.ts";

/** `Ama Owusu` -> `amaowusu`. Falls back when a name is absent or all symbols. */
function seedHandle(name: string | null, email: string | null) {
  const base = (name ?? email?.split("@")[0] ?? "friend")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 18);
  return base.length >= 3 ? base : "friend";
}

/**
 * Handles collide constantly on a shared seed, so retry against the unique
 * index rather than pre-checking — a read-then-write would race two
 * simultaneous signups into the same handle.
 */
async function createWithUniqueHandle(fields: {
  email: string;
  displayName: string;
  seed: string;
}): Promise<UserDoc> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const suffix = attempt === 0 ? "" : randomBytes(3).toString("hex");
    const handle = `${fields.seed}${suffix}`.slice(0, 24);
    try {
      const user = await UserModel.create({
        email: fields.email,
        handle,
        handleDisplay: handle,
        displayName: fields.displayName,
        passwordHash: null,
      });
      void welcomeNewMember(user);
      return user;
    } catch (err) {
      const dup = (err as { code?: number }).code === 11000;
      const emailClash = dup && String(err).includes("email");
      if (!dup || emailClash) throw err;
    }
  }
  throw new Error("Could not allocate a handle");
}

/**
 * Resolves a provider login to a user, creating one if this is a first sign-in.
 *
 * The lookup is by `(provider, subject)` — never by email. Emails change, and
 * matching on them would let anyone who registers an address a provider later
 * hands out take over the existing account.
 *
 * `displayNameHint` exists because Apple sends the user's name exactly once, in
 * the client-side authorization payload rather than in the token.
 */
export async function resolveProviderUser(
  profile: ProviderProfile,
  displayNameHint?: string | null,
): Promise<{ user: UserDoc; created: boolean }> {
  const existing = await IdentityModel.findOne({
    provider: profile.provider,
    subject: profile.subject,
  });
  if (existing) {
    const user = await UserModel.findOne({ _id: existing.userId, deletedAt: null });
    if (user) return { user, created: false };
  }

  // Link to an existing account only when the provider VERIFIED the email.
  // An unverified provider email is an account-takeover vector.
  if (profile.email && profile.emailVerified) {
    const byEmail = await UserModel.findOne({ email: profile.email, deletedAt: null });
    if (byEmail) {
      await IdentityModel.updateOne(
        { provider: profile.provider, subject: profile.subject },
        { $setOnInsert: { userId: byEmail._id, email: profile.email } },
        { upsert: true },
      );
      return { user: byEmail, created: false };
    }
  }

  const displayName = (displayNameHint || profile.name || "").trim() || PLACEHOLDER_NAME;
  // Apple relay addresses are real and deliverable, so a placeholder is only
  // needed when the provider sent nothing at all.
  const email = profile.email ?? `${profile.provider}_${profile.subject}@users.speakup.local`;

  const user = await createWithUniqueHandle({
    email,
    displayName: displayName.slice(0, 40),
    seed: seedHandle(displayName === PLACEHOLDER_NAME ? null : displayName, profile.email),
  });
  if (profile.emailVerified) {
    user.emailVerifiedAt = new Date();
    await user.save();
  }
  await IdentityModel.create({
    userId: user._id,
    provider: profile.provider,
    subject: profile.subject,
    email: profile.email,
  });
  return { user, created: true };
}
