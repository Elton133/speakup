import { RoomMessageModel, RoomModel } from "../models/room.ts";
import { UserModel, ageGroupOf, type UserDoc } from "../models/user.ts";
import { logger } from "./logger.ts";

export const TEAM_EMAIL = "team@forooms.invalid";

/**
 * The Forooms team account that says hello. Made the first time it's needed.
 * It has no password and an address that can't receive mail, so nobody can
 * sign in as it; its handle is reserved so nobody can pose as it.
 */
export async function teamAccount() {
  const existing = await UserModel.findOne({ email: TEAM_EMAIL });
  if (existing) return existing;
  return UserModel.create({
    handle: "forooms",
    handleDisplay: "forooms",
    displayName: "Forooms",
    email: TEAM_EMAIL,
    bio: "The team behind Forooms. Reply any time.",
    avatarColor: "#EC5800",
    isDiscoverable: false,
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
