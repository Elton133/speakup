import { Router } from "express";
import { screen } from "../../lib/safety.ts";
import { isOwnMediaUrl } from "../media/routes.ts";
import { notify } from "../../lib/notify.ts";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { UserModel, privateUser, publicUser } from "../../models/user.ts";
import { FollowModel } from "../../models/follow.ts";
import { isBlockedEitherWay } from "../../models/block.ts";
import { badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { buildProfile, findByHandle } from "./profile.ts";

export const usersRouter = Router();

const patchSchema = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  bio: z.string().trim().max(160).optional(),
  avatarColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  isDiscoverable: z.boolean().optional(),
  // A photo uploaded through /media/uploads (purpose "avatar"), or null to remove it.
  avatarUrl: z.url({ protocol: /^https$/ }).max(2048).nullable().optional(),
});

const pageSchema = z.object({
  // Cursor pagination, never skip: `skip(20000)` walks 20,000 documents to
  // throw them away, and offsets shift when new rows arrive mid-scroll.
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

function objectId(value: unknown, label: string) {
  const id = typeof value === "string" ? value : undefined;
  if (!id || !Types.ObjectId.isValid(id)) throw badRequest(`Invalid ${label}.`);
  return id;
}

/* ---------------------------------------------------------------- me ---- */

usersRouter.get(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    const user = await UserModel.findOne({ _id: req.userId, deletedAt: null });
    if (!user) throw notFound("Account not found.");
    res.json({ user: privateUser(user) });
  }),
);

usersRouter.patch(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    const patch = patchSchema.parse(req.body);
    if (patch.avatarUrl && !isOwnMediaUrl(patch.avatarUrl)) throw badRequest("Upload the photo through Forooms.");
    // Names and bios are public: screened like posts. A hold here just refuses.
    if (patch.displayName !== undefined || patch.bio !== undefined) {
      const check = await screen([patch.displayName, patch.bio].filter(Boolean).join("\n"), {
        kind: "profile",
        authorId: req.userId!,
        youthAudience: true,
        imageUrls: patch.avatarUrl ? [patch.avatarUrl] : [],
      });
      if (check.status === "held") throw badRequest("Please choose a different name or bio.");
    }
    const user = await UserModel.findOneAndUpdate(
      { _id: req.userId, deletedAt: null },
      { $set: patch },
      { returnDocument: "after", runValidators: true },
    );
    if (!user) throw notFound("Account not found.");
    res.json({ user: privateUser(user) });
  }),
);

/** The signed-in user's own profile, in the same shape as anyone else's. */
usersRouter.get(
  "/me/profile",
  requireAuth,
  handler(async (req, res) => {
    const user = await UserModel.findOne({ _id: req.userId, deletedAt: null });
    if (!user) throw notFound("Account not found.");
    res.json({ profile: await buildProfile(user, req.userId) });
  }),
);

/* ----------------------------------------------------------- profile ---- */

/**
 * By id, for navigation that carries an id rather than a handle — which is
 * most of it, because a handle can be changed and an id cannot. Registered
 * before `/:handle` but distinguished by the literal segment, so a handle
 * called "by-id" is the only thing it could ever shadow.
 */
usersRouter.get(
  "/by-id/:id",
  optionalAuth,
  handler(async (req, res) => {
    const id = objectId(req.params.id, "user id");
    const user = await UserModel.findOne({ _id: id, deletedAt: null });
    if (!user) throw notFound("That profile does not exist.");
    if (req.userId && (await isBlockedEitherWay(req.userId, id))) {
      throw notFound("That profile does not exist.");
    }
    res.json({ profile: await buildProfile(user, req.userId) });
  }),
);

usersRouter.get(
  "/:handle",
  optionalAuth,
  handler(async (req, res) => {
    const user = await findByHandle(String(req.params.handle));

    // A blocked viewer gets the same answer as a stranger looking for an
    // account that does not exist — confirming it exists leaks the block.
    if (req.userId && (await isBlockedEitherWay(req.userId, user.id as string))) {
      throw notFound("That profile does not exist.");
    }
    res.json({ profile: await buildProfile(user, req.userId) });
  }),
);

/* ------------------------------------------------------------ follow ---- */

usersRouter.post(
  "/:id/follow",
  requireAuth,
  handler(async (req, res) => {
    const targetId = objectId(req.params.id, "user id");
    if (targetId === req.userId) throw badRequest("You cannot follow yourself.");

    const target = await UserModel.exists({ _id: targetId, deletedAt: null });
    if (!target) throw notFound("That profile does not exist.");
    if (await isBlockedEitherWay(req.userId!, targetId)) throw forbidden("You cannot follow them.");

    // Idempotent: following twice is a no-op, not a 409. The client may retry
    // on a flaky network and should not be punished for it.
    const followed = await FollowModel.updateOne(
      { followerId: req.userId, followeeId: targetId },
      { $setOnInsert: { followerId: req.userId, followeeId: targetId } },
      { upsert: true },
    );
    if (followed.upsertedCount) void notify({ userId: targetId, type: "follow", actorId: req.userId });
    res.status(204).end();
  }),
);

usersRouter.delete(
  "/:id/follow",
  requireAuth,
  handler(async (req, res) => {
    const targetId = objectId(req.params.id, "user id");
    await FollowModel.deleteOne({ followerId: req.userId, followeeId: targetId });
    res.status(204).end();
  }),
);

/* ------------------------------------------------------- follow lists ---- */

/** Shared by followers and following; `key` picks which side of the edge. */
function listRoute(path: string, key: "followeeId" | "followerId", other: "followerId" | "followeeId") {
  usersRouter.get(
    path,
    optionalAuth,
    handler(async (req, res) => {
      const { cursor, limit } = pageSchema.parse(req.query);
      const user = await findByHandle(String(req.params.handle));

      // `trusted()` on both operators: `sanitizeFilter` is on globally and
      // would otherwise rewrite them to `{ $eq: { $lt: ... } }` and throw.
      const edges = await FollowModel.find({
        [key]: user.id,
        ...(cursor ? { createdAt: trusted({ $lt: new Date(cursor) }) } : {}),
      })
        .sort({ createdAt: -1 })
        // One extra row tells us whether another page exists without a count.
        .limit(limit + 1)
        .lean();

      const page = edges.slice(0, limit);
      const users = await UserModel.find({
        _id: trusted({ $in: page.map((e) => e[other]) }),
        deletedAt: null,
      });
      const byId = new Map(users.map((u) => [String(u._id), u]));

      // Whether the viewer follows each listed person, for Follow buttons.
      const followed = req.userId
        ? new Set(
            (await FollowModel.find({ followerId: req.userId, followeeId: trusted({ $in: users.map((u) => u._id) }) }).select("followeeId").lean()).map((f) => String(f.followeeId)),
          )
        : new Set<string>();
      res.json({
        users: page
          .map((e) => byId.get(String(e[other])))
          .filter(Boolean)
          .map((u) => ({ ...publicUser(u!), viewerFollowing: followed.has(String(u!._id)) })),
        nextCursor: edges.length > limit ? page.at(-1)?.createdAt.toISOString() : null,
      });
    }),
  );
}

listRoute("/:handle/followers", "followeeId", "followerId");
listRoute("/:handle/following", "followerId", "followeeId");
