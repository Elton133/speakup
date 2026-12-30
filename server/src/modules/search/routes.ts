import { Router } from "express";
import { trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth } from "../../middleware/auth.ts";
import { BlockModel } from "../../models/block.ts";
import { FollowModel } from "../../models/follow.ts";
import { MutedTopicModel } from "../../models/safety.ts";
import { PostModel, type PostDoc } from "../../models/post.ts";
import { ForumMemberModel, ForumModel } from "../../models/forum.ts";
import { CircleMemberModel, CircleModel } from "../../models/circle.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import { serializePosts } from "../posts/serialize.ts";

/**
 *   GET /search?q=&type=all|people|forums|circles|topics|posts → { people, forums, circles, topics, posts }
 *
 * People: handle or name starts with q (discoverable accounts only — teens
 * are not discoverable by default). Topics: topics in use that start with q.
 * Forooms: live ones whose name has a word starting with q, biggest first.
 * Posts: Mongo text search over body and topic, live and visible only.
 */
export const searchRouter = Router();

const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

searchRouter.get(
  "/",
  optionalAuth,
  handler(async (req, res) => {
    const { q, type } = z
      .object({ q: z.string().trim().min(1).max(60), type: z.enum(["all", "people", "forums", "circles", "topics", "posts"]).default("all") })
      .parse(req.query);
    const prefix = `^${escape(q.toLowerCase())}`;
    const hidden = req.userId
      ? (await BlockModel.find({ $or: [{ blockerId: req.userId }, { blockedId: req.userId }] }).lean()).map((b) =>
          String(b.blockerId) === req.userId ? b.blockedId : b.blockerId,
        )
      : [];
    const muted = req.userId ? (await MutedTopicModel.find({ userId: req.userId }).lean()).map((m) => m.topicKey) : [];

    const [people, forums, circles, topics, posts] = await Promise.all([
      type === "all" || type === "people"
        ? UserModel.find({
            deletedAt: null,
            isDiscoverable: true,
            ...(hidden.length ? { _id: trusted({ $nin: hidden }) } : {}),
            // A handle from its start; a name from the start of any word in it,
            // so "mensah" finds Kwame Mensah.
            $or: [
              { handle: trusted({ $regex: prefix }) },
              { displayName: trusted({ $regex: `(^|\\s)${escape(q.toLowerCase())}`, $options: "i" }) },
            ],
          }).limit(type === "people" ? 30 : 6)
        : [],
      type === "all" || type === "forums"
        ? ForumModel.find({
            deletedAt: null,
            status: "live",
            name: trusted({ $regex: `(^|\\s)${escape(q.toLowerCase())}`, $options: "i" }),
          })
            .sort({ memberCount: -1 })
            .limit(type === "forums" ? 30 : 6)
            .lean()
        : [],
      // Public circles only: private ones are invite or link only.
      type === "all" || type === "circles"
        ? CircleModel.find({
            deletedAt: null,
            visibility: "public",
            name: trusted({ $regex: `(^|\\s)${escape(q.toLowerCase())}`, $options: "i" }),
            ...(hidden.length ? { ownerId: trusted({ $nin: hidden }) } : {}),
          })
            .sort({ memberCount: -1 })
            .limit(type === "circles" ? 30 : 6)
            .lean()
        : [],
      type === "all" || type === "topics"
        ? PostModel.aggregate<{ _id: string; topic: string; count: number }>([
            { $match: { topicKey: { $regex: prefix, ...(muted.length ? { $nin: muted } : {}) }, parentId: null, deletedAt: null, status: "live" } },
            { $group: { _id: "$topicKey", topic: { $first: "$topic" }, count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: type === "topics" ? 30 : 6 },
          ])
        : [],
      type === "all" || type === "posts"
        ? // An aggregation, because query filters refuse $text under
          // sanitizeFilter. `q` is a zod-validated plain string.
          PostModel.aggregate([
            {
              $match: {
                $text: { $search: q },
                parentId: null,
                deletedAt: null,
                status: "live",
                "media.status": { $nin: ["processing", "failed"] },
                ...(hidden.length ? { authorId: { $nin: hidden } } : {}),
                ...(muted.length ? { topicKey: { $nin: muted } } : {}),
              },
            },
            { $sort: { score: { $meta: "textScore" } } },
            { $limit: type === "posts" ? 40 : 12 },
          ]).then((rows) => rows.map((r) => PostModel.hydrate(r)))
        : [],
    ]);

    // Whether the viewer already follows each person, for the Follow buttons.
    const followed = req.userId && people.length
      ? new Set(
          (await FollowModel.find({ followerId: req.userId, followeeId: trusted({ $in: people.map((p) => p._id) }) }).select("followeeId").lean()).map((f) => String(f.followeeId)),
        )
      : new Set<string>();
    const joined = req.userId && forums.length
      ? new Set(
          (await ForumMemberModel.find({ userId: req.userId, forumId: trusted({ $in: forums.map((f) => f._id) }), bannedAt: null }).select("forumId").lean()).map((m) => String(m.forumId)),
        )
      : new Set<string>();
    const inCircles = req.userId && circles.length
      ? new Set(
          (await CircleMemberModel.find({ userId: req.userId, circleId: trusted({ $in: circles.map((c) => c._id) }), status: "active" }).select("circleId").lean()).map((m) => String(m.circleId)),
        )
      : new Set<string>();
    res.json({
      circles: circles.map((c) => ({
        id: String(c._id),
        name: c.name,
        description: c.description ?? "",
        color: c.color,
        memberCount: c.memberCount ?? 0,
        joined: inCircles.has(String(c._id)),
      })),
      forums: forums.map((f) => ({
        id: String(f._id),
        name: f.name,
        description: f.description ?? "",
        avatarUrl: f.avatarUrl ?? null,
        coverUrl: f.coverUrl ?? null,
        memberCount: f.memberCount ?? 0,
        joined: joined.has(String(f._id)),
      })),
      people: people
        .filter((p) => String(p._id) !== req.userId)
        .map((p) => ({ ...publicUser(p), viewerFollowing: followed.has(String(p._id)) })),
      topics: topics.map((t) => ({ topic: t.topic, count: t.count })),
      posts: await serializePosts(posts as PostDoc[], req.userId),
    });
  }),
);
