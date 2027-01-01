import { RoomMessageModel, RoomModel } from "../models/room.ts";
import { TEAM_EMAIL, UserModel, ageGroupOf, type UserDoc } from "../models/user.ts";
import { FollowModel } from "../models/follow.ts";
import { POST_CARDS } from "../models/post.ts";
import { logger } from "./logger.ts";
import { env } from "../config/env.ts";

export { TEAM_EMAIL };

const OFFICIAL_BIO = "the official forooms account ✨ news, today's questions and the best conversations on forooms. a speakup product. say hi any time.";
const SITE = env.WEB_URL.includes("localhost") ? "https://www.forooms.co" : env.WEB_URL.replace(/\/$/, "");

/** Forooms is a grown-up account: an adult year keeps it out of the age question and the youth rules. */
const OFFICIAL_BIRTH_YEAR = 1990;

/** How the official account presents itself. Filled in when empty; edits made in the app are kept. */
const OFFICIAL_PROFILE = {
  displayName: "Forooms",
  bio: OFFICIAL_BIO,
  pronouns: "we/us",
  location: "Accra, Ghana",
  link: "https://www.forooms.co",
  vibe: "✨",
  profileCard: "lagoon",
  avatarColor: "#EC5800",
  avatarUrl: `${SITE}/icon.png`,
} as const;

/**
 * The Forooms team account that says hello. Made the first time it's needed.
 * It has no password and an address that can't receive mail, so nobody can
 * sign in as it; its handle is reserved so nobody can pose as it.
 */
export async function teamAccount() {
  const existing = await UserModel.findOne({ email: TEAM_EMAIL });
  if (existing) {
    // It's a public account now: findable in search, with its profile filled in.
    let changed = false;
    if (!existing.isDiscoverable) {
      existing.isDiscoverable = true;
      changed = true;
    }
    // An adult account that has done the first-run steps, so signing in as it
    // goes straight to Home (no age question, no onboarding).
    if (!existing.birthYear) {
      existing.birthYear = OFFICIAL_BIRTH_YEAR;
      changed = true;
    }
    if (!existing.onboardedAt) {
      existing.onboardedAt = new Date();
      changed = true;
    }
    if (!existing.bio || existing.bio === "The team behind Forooms. Reply any time.") {
      existing.bio = OFFICIAL_BIO;
      changed = true;
    }
    for (const key of ["pronouns", "location", "link", "vibe", "profileCard", "avatarUrl"] as const) {
      // A card that's been retired counts as none, so the account moves on to the current one.
      const retiredCard = key === "profileCard" && existing.profileCard && !(POST_CARDS as readonly string[]).includes(existing.profileCard);
      if (!existing[key] || retiredCard) {
        existing.set(key, OFFICIAL_PROFILE[key]);
        changed = true;
      }
    }
    if (changed) await existing.save();
    return existing;
  }
  return UserModel.create({
    handle: "forooms",
    handleDisplay: "forooms",
    ...OFFICIAL_PROFILE,
    birthYear: OFFICIAL_BIRTH_YEAR,
    email: TEAM_EMAIL,
    isDiscoverable: true,
    onboardedAt: new Date(),
  });
}

function welcomeText(user: UserDoc) {
  const first = user.displayName.split(" ")[0] || "there";
  return [
    `Hey ${first}, welcome to Forooms! 👋`,
    "This is a place for real conversations, not endless scrolling.",
    "A few ways to start: follow the topics you care about, join a forum, and reply to anything that makes you think.",
    "If you ever need help or have an idea, just reply here. A real person reads these.",
  ].join("\n\n");
}

/**
 * A personal hello in a new member's messages. Best effort: a failure here
 * must never fail the sign-up. Not sent to children's accounts.
 */
export async function welcomeNewMember(user: UserDoc) {
  // Everyone follows the official account from day one (they can unfollow).
  void teamAccount()
    .then((team) =>
      FollowModel.updateOne(
        { followerId: user._id, followeeId: team._id },
        { $setOnInsert: { followerId: user._id, followeeId: team._id } },
        { upsert: true },
      ),
    )
    .catch(() => undefined);
  try {
    if (ageGroupOf(user) === "kids") return;
    const team = await teamAccount();
    const ids = [String(team._id), String(user._id)].sort();
    const body = welcomeText(user);
    const now = new Date();
    const room = await RoomModel.findOneAndUpdate(
      { key: ids.join(":") },
      {
        $setOnInsert: { key: ids.join(":"), participants: [team._id, user._id] },
        $set: { lastMessageAt: now, lastMessagePreview: body.slice(0, 140), lastAuthorId: team._id },
      },
      { upsert: true, returnDocument: "after" },
    );
    await RoomMessageModel.create({ roomId: room._id, authorId: team._id, body });
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "welcome message not sent");
  }
}
