import { Router } from "express";
import { revokeAppleToken } from "../../lib/apple.ts";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { badRequest, conflict } from "../../lib/errors.ts";
import { RESERVED_HANDLES } from "../../lib/handles.ts";
import { screen } from "../../lib/safety.ts";
import { BlockModel } from "../../models/block.ts";
import { FollowModel } from "../../models/follow.ts";
import { UserModel, ageGroupOf, isMinor, privateUser, publicUser } from "../../models/user.ts";
import { setAgeSchema } from "../auth/schemas.ts";
import { forgetAgeCache } from "../../middleware/kids-guard.ts";
import { forgetLearnCache } from "../feed/signals.ts";
import { assertKidsSignupOpen, requestParentConsent } from "../kids/consent.ts";
import { SessionModel } from "../../models/session.ts";
import { PostModel, topicKeyOf } from "../../models/post.ts";
import { MutedTopicModel } from "../../models/safety.ts";
import { IdentityModel } from "../../models/identity.ts";
import { PushTokenModel, WebPushModel } from "../../models/notification.ts";
import { TasteModel } from "../../models/taste.ts";
import { InteractionModel } from "../../models/interaction.ts";
import { FeedSessionModel } from "../../models/feed-session.ts";
import { SaveModel } from "../../models/like.ts";
import { PasswordResetModel } from "../../models/password-reset.ts";

/**
 * A person's own safety controls. Mounted under /users.
 *
 *   GET    /users/me/blocked                 → { members: { id, displayName, handle, blockedAt }[] }
 *   POST   /users/:id/block                  → 204   (also removes follows both ways)
 *   DELETE /users/:id/block                  → 204
 *   GET    /users/me/muted-topics            → { topics: string[] }
 *   POST   /users/me/muted-topics { topic }  → 204
 *   DELETE /users/me/muted-topics/:topic     → 204
 *   GET    /users/me/standing                → { state, strikes, explanation }
 *   DELETE /users/me                         → 204   (deletes the account)
 */
export const safetyRouter = Router();

function oid(value: unknown) {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest("Invalid id.");
  return new Types.ObjectId(value);
}

safetyRouter.get(
  "/me/blocked",
  requireAuth,
  handler(async (req, res) => {
    const rows = await BlockModel.find({ blockerId: req.userId }).sort({ createdAt: -1 }).lean();
    const users = await UserModel.find({ _id: trusted({ $in: rows.map((r) => r.blockedId) }) });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    res.json({
      members: rows
        .map((r) => {
          const u = byId.get(String(r.blockedId));
          return u ? { ...publicUser(u), blockedAt: r.createdAt.toISOString() } : null;
        })
        .filter(Boolean),
    });
  }),
);

safetyRouter.post(
  "/:id/block",
  requireAuth,
  handler(async (req, res) => {
    const target = oid(req.params.id);
    if (String(target) === req.userId) throw badRequest("You can't block yourself.");
    await BlockModel.updateOne(
      { blockerId: req.userId, blockedId: target },
      { $setOnInsert: { blockerId: req.userId, blockedId: target } },
      { upsert: true },
    );
    // A block ends the relationship in both directions.
    await FollowModel.deleteMany({
      $or: [
        { followerId: req.userId, followeeId: target },
        { followerId: target, followeeId: req.userId },
      ],
    });
    res.status(204).end();
  }),
);

safetyRouter.delete(
  "/:id/block",
  requireAuth,
  handler(async (req, res) => {
    await BlockModel.deleteOne({ blockerId: req.userId, blockedId: oid(req.params.id) });
    res.status(204).end();
  }),
);

/* -------------------------------------------------------- muted topics ---- */

safetyRouter.get(
  "/me/muted-topics",
  requireAuth,
  handler(async (req, res) => {
    const rows = await MutedTopicModel.find({ userId: req.userId }).sort({ createdAt: -1 }).lean();
    res.json({ topics: rows.map((r) => r.topic) });
  }),
);

safetyRouter.post(
  "/me/muted-topics",
  requireAuth,
  handler(async (req, res) => {
    const { topic } = z.object({ topic: z.string().trim().min(1).max(40) }).parse(req.body);
    const topicKey = topicKeyOf(topic)!;
    await MutedTopicModel.updateOne(
      { userId: req.userId, topicKey },
      { $setOnInsert: { topic } },
      { upsert: true },
    );
    res.status(204).end();
  }),
);

safetyRouter.delete(
  "/me/muted-topics/:topic",
  requireAuth,
  handler(async (req, res) => {
    const topicKey = topicKeyOf(String(req.params.topic));
    if (topicKey) await MutedTopicModel.deleteOne({ userId: req.userId, topicKey });
    res.status(204).end();
  }),
);

/* ----------------------------------------------------------------- age ---- */

/**
 * Sets the birth year on an account that has none (social sign-in). Once only:
 * letting people change it would let a child edit their way out of the kids
 * space. A mistaken year is corrected through support.
 */
safetyRouter.put(
  "/me/age",
  requireAuth,
  handler(async (req, res) => {
    const input = setAgeSchema.parse({ ...req.body, email: undefined });
    const user = await UserModel.findOne({ _id: req.userId, birthYear: null });
    if (!user) throw badRequest("Your age is already set. Contact support to correct it.");
    if (input.parentEmail && input.parentEmail.toLowerCase() === user.email) {
      throw badRequest("Use a grown-up's email, not your own.");
    }
    if (ageGroupOf({ birthYear: input.birthYear }) === "kids") assertKidsSignupOpen();
    // Their own name and username, chosen here (the first pick isn't a
    // "change", so it doesn't start the username cooldown).
    const lower = input.handle?.toLowerCase();
    if (lower && lower !== user.handle) {
      if (RESERVED_HANDLES.has(lower) || (await UserModel.exists({ handle: lower }))) throw conflict("That username is taken. Try another.");
    }
    if (input.displayName !== undefined || input.handle !== undefined) {
      const check = await screen([input.displayName, input.handle].filter(Boolean).join("\n"), {
        kind: "profile",
        authorId: String(user._id),
        youthAudience: true,
        imageUrls: [],
      });
      if (check.status === "held") throw badRequest("Please choose a different name or username.");
    }
    if (input.displayName !== undefined) user.displayName = input.displayName;
    if (input.handle !== undefined) {
      user.handle = lower!;
      user.handleDisplay = input.handle;
    }
    user.birthYear = input.birthYear;
    user.parentEmail = input.parentEmail?.toLowerCase() ?? null;
    if (isMinor(user)) user.isDiscoverable = false;
    try {
      await user.save();
    } catch (err) {
      // The unique index settles two people racing for the same username.
      if ((err as { code?: number }).code === 11000) throw conflict("That username is taken. Try another.");
      throw err;
    }
    forgetAgeCache(String(user._id));
    forgetLearnCache(`u:${user._id}`);
    if (ageGroupOf(user) === "kids") await requestParentConsent(user);
    res.json({ user: privateUser(user) });
  }),
);

/* ------------------------------------------------------------ standing ---- */

const EXPLAIN: Record<string, string> = {
  good: "Your account is in good standing.",
  warned: "Something you shared broke the community guidelines. Your account works as normal; repeated issues can limit it.",
  limited: "Your posts are reaching fewer people for now after repeated guideline issues.",
  suspended: "Your account is suspended. You can contact support if you think this is a mistake.",
};

safetyRouter.get(
  "/me/standing",
  requireAuth,
  handler(async (req, res) => {
    const user = await UserModel.findById(req.userId).select("standing").lean();
    const state = user?.standing?.state ?? "good";
    res.json({ state, strikes: user?.standing?.strikes ?? 0, explanation: EXPLAIN[state] });
  }),
);

/* ------------------------------------------------------- delete account ---- */

/**
 * Deletes the account. Personal details (name, contact, birthday, parent
 * details, interests) are erased, linked Google/Apple sign-ins removed, push
 * devices forgotten and every session revoked at once. Posts are soft-deleted
 * so threads keep their shape ("deleted post"). Reports and moderation records
 * stay, as the law (and Apple's rules) allow for safety records.
 */
safetyRouter.delete(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    const id = new Types.ObjectId(req.userId);
    const now = new Date();
    // Revoke a Sign in with Apple first, while the token is still on record
    // (App Store rule). It never blocks the deletion itself.
    const apple = await UserModel.findById(id).select("+appleRefreshToken").lean();
    if (apple?.appleRefreshToken) await revokeAppleToken(apple.appleRefreshToken);
    await Promise.all([
      UserModel.updateOne(
        { _id: id },
        {
          $set: {
            deletedAt: now,
            displayName: "Deleted account",
            bio: "",
            avatarUrl: null,
            passwordHash: null,
            isDiscoverable: false,
            // Frees the handle and email for reuse while keeping uniqueness.
            handle: `deleted-${id}`,
            handleDisplay: `deleted-${id}`,
            email: `deleted-${id}@deleted.invalid`,
            phone: null,
            phoneVerifiedAt: null,
            emailVerifiedAt: null,
            birthDate: null,
            birthYear: null,
            parentEmail: null,
            "parentConsent.tokenHash": null,
            interests: [],
            appleRefreshToken: null,
          },
        },
      ),
      IdentityModel.deleteMany({ userId: id }),
      PushTokenModel.deleteMany({ userId: id }),
      WebPushModel.deleteMany({ userId: id }),
      SaveModel.deleteMany({ userId: id }),
      PasswordResetModel.deleteMany({ userId: id }),
      TasteModel.deleteOne({ subject: `u:${req.userId}` }),
      InteractionModel.deleteMany({ subject: `u:${req.userId}`, type: trusted({ $ne: "report" }) }),
      FeedSessionModel.deleteMany({ subject: `u:${req.userId}` }),
      SessionModel.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: now } }),
      PostModel.updateMany({ authorId: id, deletedAt: null }, { $set: { deletedAt: now } }),
      FollowModel.deleteMany({ $or: [{ followerId: id }, { followeeId: id }] }),
    ]);
    res.status(204).end();
  }),
);
