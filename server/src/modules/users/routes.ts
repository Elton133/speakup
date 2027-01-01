import { Router } from "express";
import { screen } from "../../lib/safety.ts";
import { deleteReplacedImage, isOwnImageUpload } from "../media/routes.ts";
import { notify } from "../../lib/notify.ts";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { cardInput } from "../../models/post.ts";
import { teamAccount } from "../../lib/welcome.ts";
import { HANDLE_CHANGE_DAYS, PLACEHOLDER_NAME, UserModel, ageGroupOf, handleChangeAvailableAt, isMinor, privateUser, publicUser } from "../../models/user.ts";
import { PassModel } from "../../models/pass.ts";
import { ForumMemberModel } from "../../models/forum.ts";
import { CircleMemberModel } from "../../models/circle.ts";
import { RESERVED_HANDLES } from "../../lib/handles.ts";
import { PostModel } from "../../models/post.ts";
import { FollowModel } from "../../models/follow.ts";
import { BlockModel, isBlockedEitherWay } from "../../models/block.ts";
import { HttpError, badRequest, conflict, forbidden, notFound } from "../../lib/errors.ts";
import { buildProfile, findByHandle } from "./profile.ts";

export const usersRouter = Router();

// The sign-up rules (auth/schemas.ts): letters, numbers, underscore; no
// leading/trailing or double underscores.
const handleSchema = z
  .string()
  .trim()
  .min(3, "At least 3 characters.")
  .max(24, "At most 24 characters.")
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/, "Letters, numbers and underscores only.")
  .refine((v) => !v.includes("__"), "No double underscores.");

const patchSchema = z.object({
  handle: handleSchema.optional(),
  displayName: z.string().trim().min(1).max(40).optional(),
  bio: z.string().trim().max(160).optional(),
  avatarColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  isDiscoverable: z.boolean().optional(),
  // A photo uploaded through /media/uploads (purpose "avatar"), or null to remove it.
  avatarUrl: z.url({ protocol: /^https$/ }).max(2048).nullable().optional(),
  // Sent once, when the first-run steps are finished or skipped.
  onboarded: z.literal(true).optional(),
  pronouns: z.string().trim().max(24).optional(),
  location: z.string().trim().max(40).optional(),
  // Empty clears it; otherwise a web address (https added if left off).
  link: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
    .refine((v) => !v || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v), "That doesn't look like a web address.")
    .optional(),
  vibe: z.string().trim().max(16).optional(),
  profileCard: cardInput.nullable().optional(),
  // A photo uploaded through /media/uploads (purpose "cover"), or null to go back to the card.
  coverUrl: z.url({ protocol: /^https$/ }).max(2048).nullable().optional(),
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
    if (patch.avatarUrl && !isOwnImageUpload(patch.avatarUrl, req.userId!, "avatar")) {
      throw badRequest("Upload the photo through Forooms.");
    }
    if (patch.coverUrl && !isOwnImageUpload(patch.coverUrl, req.userId!, "cover")) {
      throw badRequest("Upload the cover through Forooms.");
    }
    // A new username: free, not reserved, and at most once per HANDLE_CHANGE_DAYS.
    // Changing only its capitals is always allowed and doesn't count.
    let handleFields: { handle: string; handleDisplay: string; handleChangedAt?: Date } | null = null;
    // When the username really changes, the write only lands if nobody changed
    // it in between (two quick saves can't both skip the cooldown).
    let handleGuard: { handleChangedAt: Date | null; displayName?: string } | null = null;
    if (patch.handle !== undefined) {
      const me = await UserModel.findOne({ _id: req.userId, deletedAt: null }).select("handle handleDisplay handleChangedAt displayName").lean();
      if (!me) throw notFound("Account not found.");
      const lower = patch.handle.toLowerCase();
      if (lower !== me.handle) {
        // Someone still called "Friend" never chose the username we made up
        // for them: their first pick is free and doesn't start the cooldown.
        // Only together with a real name, so it can't be repeated.
        const firstPick =
          me.displayName === PLACEHOLDER_NAME && !me.handleChangedAt && Boolean(patch.displayName?.trim()) && patch.displayName?.trim() !== PLACEHOLDER_NAME;
        const next = firstPick ? null : handleChangeAvailableAt(me);
        if (next) {
          throw new HttpError(
            429,
            `You can change your username once every ${HANDLE_CHANGE_DAYS} days. Try again on ${next.toDateString().slice(4)}.`,
            "handle_cooldown",
            { availableAt: next.toISOString() },
          );
        }
        if (RESERVED_HANDLES.has(lower) || (await UserModel.exists({ handle: lower }))) {
          throw conflict("That username is taken. Try another.");
        }
        handleFields = { handle: lower, handleDisplay: patch.handle, ...(firstPick ? {} : { handleChangedAt: new Date() }) };
        handleGuard = firstPick ? { handleChangedAt: null, displayName: PLACEHOLDER_NAME } : { handleChangedAt: me.handleChangedAt ?? null };
      } else if (patch.handle !== me.handleDisplay) {
        handleFields = { handle: lower, handleDisplay: patch.handle };
      }
    }
    // Names, bios and photos are public: screened like posts. A hold here just refuses.
    if (handleFields || patch.displayName !== undefined || patch.bio !== undefined || patch.avatarUrl || patch.coverUrl || patch.pronouns || patch.location || patch.link) {
      const check = await screen([handleFields?.handleDisplay, patch.displayName, patch.bio, patch.pronouns, patch.location, patch.link].filter(Boolean).join("\n"), {
        kind: "profile",
        authorId: req.userId!,
        youthAudience: true,
        imageUrls: [patch.avatarUrl, patch.coverUrl].filter((u): u is string => Boolean(u)),
      });
      if (check.status === "held") throw badRequest("Please choose a different name, bio or photo.");
    }
    const { onboarded, handle: _handle, ...fields } = patch;
    let before;
    try {
      before = await UserModel.findOneAndUpdate(
        { _id: req.userId, deletedAt: null, ...(handleGuard ?? {}) },
        { $set: { ...fields, ...(handleFields ?? {}), ...(onboarded ? { onboardedAt: new Date() } : {}) } },
        { returnDocument: "before", runValidators: true },
      );
    } catch (err) {
      // The unique index settles two people racing for the same username.
      if ((err as { code?: number }).code === 11000) throw conflict("That username is taken. Try another.");
      throw err;
    }
    if (!before && handleGuard) throw conflict("Your username just changed. Refresh and try again.");
    if (!before) throw notFound("Account not found.");
    // A replaced profile photo is removed from storage.
    if (patch.avatarUrl !== undefined && before.avatarUrl && before.avatarUrl !== patch.avatarUrl) {
      void deleteReplacedImage(before.avatarUrl);
    }
    if (patch.coverUrl !== undefined && before.coverUrl && before.coverUrl !== patch.coverUrl) {
      void deleteReplacedImage(before.coverUrl);
    }
    const user = await UserModel.findById(req.userId);
    if (!user) throw notFound("Account not found.");
    res.json({ user: privateUser(user) });
  }),
);

/**
 * GET /users/me/following/recent → { people }: people you follow who posted in
 * the last two days, most recent first. For the status row on Home.
 */
usersRouter.get(
  "/me/following/recent",
  requireAuth,
  handler(async (req, res) => {
    const follows = await FollowModel.find({ followerId: req.userId }).select("followeeId").limit(2000).lean();
    if (!follows.length) {
      res.json({ people: [] });
      return;
    }
    const since = new Date(Date.now() - 2 * 86_400_000);
    const latest = await PostModel.aggregate<{ _id: Types.ObjectId; at: Date }>([
      {
        $match: {
          authorId: { $in: follows.map((f) => f.followeeId) },
          parentId: null,
          deletedAt: null,
          status: "live",
          isAnonymous: false,
          createdAt: { $gte: since },
        },
      },
      { $group: { _id: "$authorId", at: { $max: "$createdAt" } } },
      { $sort: { at: -1 } },
      { $limit: 30 },
    ]);
    const users = await UserModel.find({ _id: trusted({ $in: latest.map((l) => l._id) }), deletedAt: null });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    res.json({
      people: latest
        .map((l) => {
          const u = byId.get(String(l._id));
          // Their profile card shows behind them in the status row on Home.
          return u ? { ...publicUser(u), profileCard: u.profileCard ?? null, coverUrl: u.coverUrl ?? null, postedAt: l.at.toISOString() } : null;
        })
        .filter(Boolean),
    });
  }),
);

/* ----------------------------------------------------------- invites ---- */

/** Friends who joined through your link before you get early access. */
const INVITE_GOAL = 3;

/**
 * GET /users/me/invites → { handle, joined, goal, earlyAccess }
 * How many people signed up through your invite link.
 */
usersRouter.get(
  "/me/invites",
  requireAuth,
  handler(async (req, res) => {
    const me = await UserModel.findOne({ _id: req.userId, deletedAt: null }).select("handleDisplay handle").lean();
    if (!me) throw notFound("Account not found.");
    const joined = await UserModel.countDocuments({ referredBy: req.userId, deletedAt: null });
    res.json({ handle: me.handleDisplay ?? me.handle, joined, goal: INVITE_GOAL, earlyAccess: joined >= INVITE_GOAL });
  }),
);

/**
 * POST /users/me/referral { ref } → 204
 * Right after sign-up, the app says whose invite link brought them. Only for
 * new accounts (first week), only once, never yourself.
 */
usersRouter.post(
  "/me/referral",
  requireAuth,
  handler(async (req, res) => {
    const { ref } = z.object({ ref: z.string().trim().min(1).max(40) }).parse(req.body);
    const me = await UserModel.findOne({ _id: req.userId, deletedAt: null }).select("referredBy createdAt").lean();
    if (!me) throw notFound("Account not found.");
    const fresh = Date.now() - (me.createdAt?.getTime() ?? 0) < 7 * 86_400_000;
    if (me.referredBy || !fresh) {
      res.status(204).end();
      return;
    }
    const inviter = await UserModel.findOne({ handle: ref.replace(/^@/, "").toLowerCase(), deletedAt: null }).select("_id").lean();
    if (inviter && String(inviter._id) !== req.userId) {
      await UserModel.updateOne({ _id: req.userId, referredBy: null }, { $set: { referredBy: inviter._id } });
    }
    res.status(204).end();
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

/**
 * GET /users/suggested?limit= → { people }: who to meet (Make friends, and
 * the "people to follow" rails). Real members first, in this order:
 *   1. people who follow you (follow back)
 *   2. friends of friends (followed by people you follow)
 *   3. people in your forooms and circles
 *   4. active voices (posted in the last 30 days)
 *   5. new members
 * Never you, people you follow, people you've blocked or who blocked you,
 * people you passed on ("not now", for 30 days), suspended or undiscoverable
 * accounts, or kids. Under-18s only meet under-18s, and adults adults. The
 * official account leads until you follow it (or pass on it).
 */
/** Demo accounts (made for screenshots and testing) are never suggested to real people. */
const DEMO_EMAIL = /@demo\.forooms\.local$/i;

const SUGGEST_REASON = {
  followsYou: "follows you",
  mutual: (n: number) => (n === 1 ? "1 friend in common" : `${n} friends in common`),
  shared: "in your forooms and circles",
  active: "active lately",
  new: "new to forooms",
} as const;

usersRouter.get(
  "/suggested",
  requireAuth,
  handler(async (req, res) => {
    const limit = z.coerce.number().int().min(1).max(30).default(8).parse(req.query.limit);
    const me = await UserModel.findById(req.userId).select("birthYear").lean();
    const meId = new Types.ObjectId(req.userId);
    const [iFollowRows, blocks, passes, followers] = await Promise.all([
      FollowModel.find({ followerId: meId }).select("followeeId").lean(),
      BlockModel.find({ $or: [{ blockerId: meId }, { blockedId: meId }] }).lean(),
      PassModel.find({ userId: meId }).select("passedId").lean(),
      FollowModel.find({ followeeId: meId }).sort({ createdAt: -1 }).limit(60).select("followerId").lean(),
    ]);
    const iFollow = iFollowRows.map((f) => f.followeeId);
    const exclude = [
      meId,
      ...iFollow,
      ...blocks.map((b) => (String(b.blockerId) === req.userId ? b.blockedId : b.blockerId)),
      ...passes.map((p) => p.passedId),
    ];
    const excluded = new Set(exclude.map(String));

    // Who we'd suggest, best reason first; a person keeps their first reason.
    const reasons = new Map<string, string>();
    const add = (ids: Types.ObjectId[], reason: string) => {
      for (const id of ids) {
        const key = String(id);
        if (!excluded.has(key) && !reasons.has(key)) reasons.set(key, reason);
      }
    };

    add(followers.map((f) => f.followerId), SUGGEST_REASON.followsYou);

    const mutualCount = new Map<string, number>();
    if (iFollow.length) {
      const fof = await FollowModel.aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { followerId: { $in: iFollow }, followeeId: { $nin: exclude } } },
        { $group: { _id: "$followeeId", n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: 40 },
      ]);
      for (const r of fof) mutualCount.set(String(r._id), r.n);
      for (const r of fof) add([r._id], SUGGEST_REASON.mutual(r.n));
    }

    // People you share a foroom or circle with.
    const [myForums, myCircles] = await Promise.all([
      ForumMemberModel.find({ userId: meId, bannedAt: null }).select("forumId").limit(50).lean(),
      CircleMemberModel.find({ userId: meId, status: "active" }).select("circleId").limit(50).lean(),
    ]);
    const [forumPeers, circlePeers] = await Promise.all([
      myForums.length
        ? ForumMemberModel.find({ forumId: trusted({ $in: myForums.map((m) => m.forumId) }), bannedAt: null, userId: trusted({ $nin: exclude }) })
            .sort({ updatedAt: -1 })
            .limit(60)
            .select("userId")
            .lean()
        : [],
      myCircles.length
        ? CircleMemberModel.find({ circleId: trusted({ $in: myCircles.map((m) => m.circleId) }), status: "active", userId: trusted({ $nin: exclude }) })
            .limit(60)
            .select("userId")
            .lean()
        : [],
    ]);
    add([...circlePeers, ...forumPeers].map((m) => m.userId), SUGGEST_REASON.shared);

    const active = await PostModel.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { parentId: null, deletedAt: null, status: "live", isAnonymous: false, authorId: { $nin: exclude }, createdAt: { $gte: new Date(Date.now() - 30 * 86_400_000) } } },
      { $group: { _id: "$authorId", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 40 },
    ]);
    add(active.map((r) => r._id), SUGGEST_REASON.active);

    // Everyone else who has joined, newest first, so new members are found
    // even before they post.
    if (reasons.size < limit * 3) {
      // Not "onboarded" only: people who joined before onboarding existed never got that mark.
      const newest = await UserModel.find({ _id: trusted({ $nin: exclude }), deletedAt: null, isDiscoverable: true, email: trusted({ $not: DEMO_EMAIL }) })
        .sort({ createdAt: -1 })
        .limit(80)
        .select("_id")
        .lean();
      add(newest.map((u) => u._id), SUGGEST_REASON.new);
    }

    const order = [...reasons.keys()];
    const users = await UserModel.find({
      _id: trusted({ $in: order.map((id) => new Types.ObjectId(id)) }),
      deletedAt: null,
      isDiscoverable: true,
      "standing.state": trusted({ $ne: "suspended" }),
      email: trusted({ $not: DEMO_EMAIL }),
    });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const people = order
      .map((id) => byId.get(id))
      .filter((u): u is NonNullable<typeof u> => Boolean(u) && ageGroupOf(u!) !== "kids" && (!me || isMinor(me) === isMinor(u!)))
      .slice(0, limit)
      .map((u) => ({ ...publicUser(u), followedByYourFollows: mutualCount.get(String(u._id)) ?? 0, reason: reasons.get(String(u._id)) ?? null }));
    // The official account leads the list until you follow it or pass on it.
    const team = await teamAccount();
    if (!excluded.has(String(team._id))) {
      const at = people.findIndex((p) => p.id === String(team._id));
      if (at >= 0) people.splice(at, 1);
      people.unshift({ ...publicUser(team), followedByYourFollows: 0, reason: null });
      people.splice(limit);
    }
    // Followers and friends (mutual follows) for each card in Make friends.
    const ids = people.map((p) => new Types.ObjectId(p.id));
    const [followerRows, followRows] = await Promise.all([
      FollowModel.aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { followeeId: { $in: ids } } },
        { $group: { _id: "$followeeId", n: { $sum: 1 } } },
      ]),
      FollowModel.find({ $or: [{ followerId: trusted({ $in: ids }) }, { followeeId: trusted({ $in: ids }) }] }).select("followerId followeeId").lean(),
    ]);
    const followerCount = new Map(followerRows.map((r) => [String(r._id), r.n]));
    const edges = new Set(followRows.map((f) => `${f.followerId}>${f.followeeId}`));
    const friendsOf = (id: string) =>
      followRows.filter((f) => String(f.followerId) === id && edges.has(`${f.followeeId}>${id}`)).length;
    res.json({ people: people.map((p) => ({ ...p, followers: followerCount.get(p.id) ?? 0, friends: friendsOf(p.id) })) });
  }),
);

/**
 * POST /users/:id/pass → 204. "Not now" in Make friends: they're left out of
 * your suggestions for PASS_DAYS. Passing twice is fine.
 */
usersRouter.post(
  "/:id/pass",
  requireAuth,
  handler(async (req, res) => {
    const targetId = objectId(req.params.id, "user id");
    if (targetId === req.userId) throw badRequest("That's you.");
    await PassModel.updateOne(
      { userId: req.userId, passedId: targetId },
      { $set: { createdAt: new Date() } },
      { upsert: true },
    );
    res.status(204).end();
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

/**
 * Whether the viewer follows each listed person, and whether each follows the
 * viewer: Follow, "follow back" and "friends" buttons all need both.
 */
async function viewerEdges(viewerId: string | undefined, ids: Types.ObjectId[]) {
  if (!viewerId || !ids.length) return { followed: new Set<string>(), followsViewer: new Set<string>() };
  const [out, inbound] = await Promise.all([
    FollowModel.find({ followerId: viewerId, followeeId: trusted({ $in: ids }) }).select("followeeId").lean(),
    FollowModel.find({ followeeId: viewerId, followerId: trusted({ $in: ids }) }).select("followerId").lean(),
  ]);
  return { followed: new Set(out.map((f) => String(f.followeeId))), followsViewer: new Set(inbound.map((f) => String(f.followerId))) };
}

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

      const { followed, followsViewer } = await viewerEdges(req.userId, users.map((u) => u._id));
      res.json({
        users: page
          .map((e) => byId.get(String(e[other])))
          .filter(Boolean)
          .map((u) => ({ ...publicUser(u!), viewerFollowing: followed.has(String(u!._id)), followsViewer: followsViewer.has(String(u!._id)) })),
        nextCursor: edges.length > limit ? page.at(-1)?.createdAt.toISOString() : null,
      });
    }),
  );
}

listRoute("/:handle/followers", "followeeId", "followerId");
listRoute("/:handle/following", "followerId", "followeeId");

/**
 * GET /users/:handle/friends?cursor= → { users, nextCursor }: people who
 * follow them and whom they follow back, most recent first (by when that
 * person followed them). Same shape as the follower lists.
 */
usersRouter.get(
  "/:handle/friends",
  optionalAuth,
  handler(async (req, res) => {
    const { cursor, limit } = pageSchema.parse(req.query);
    const user = await findByHandle(String(req.params.handle));
    const theyFollow = await FollowModel.find({ followerId: user.id }).select("followeeId").lean();
    const edges = await FollowModel.find({
      followeeId: user.id,
      followerId: trusted({ $in: theyFollow.map((f) => f.followeeId) }),
      ...(cursor ? { createdAt: trusted({ $lt: new Date(cursor) }) } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(limit + 1)
      .lean();
    const page = edges.slice(0, limit);
    const users = await UserModel.find({ _id: trusted({ $in: page.map((e) => e.followerId) }), deletedAt: null });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const { followed, followsViewer } = await viewerEdges(req.userId, users.map((u) => u._id));
    res.json({
      users: page
        .map((e) => byId.get(String(e.followerId)))
        .filter(Boolean)
        .map((u) => ({ ...publicUser(u!), viewerFollowing: followed.has(String(u!._id)), followsViewer: followsViewer.has(String(u!._id)) })),
      nextCursor: edges.length > limit ? page.at(-1)?.createdAt.toISOString() : null,
    });
  }),
);
