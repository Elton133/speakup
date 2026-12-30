import { Router, type Request } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { forbidden, notFound } from "../../lib/errors.ts";
import { notify } from "../../lib/notify.ts";
import { emitTo } from "../../lib/realtime.ts";
import { teamAccount } from "../../lib/welcome.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { RoomMessageModel, RoomModel } from "../../models/room.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import { FollowModel } from "../../models/follow.ts";
import { POST_CARDS, PostModel } from "../../models/post.ts";

/**
 * The team inbox: conversations with the official @forooms account (the
 * welcome message and anything members write back). Staff read and answer
 * here, as Forooms. Nobody signs in as the team account itself.
 *
 *   GET  /team-inbox               → { conversations }
 *   GET  /team-inbox/:roomId       → { member, messages }   (marks it read)
 *   POST /team-inbox/:roomId { body } → { message }
 */
export const teamInboxRouter = Router();

async function requireStaff(req: Request) {
  const user = await UserModel.findById(req.userId).select("role").lean();
  if (!user || (user.role !== "moderator" && user.role !== "admin")) throw forbidden();
}

function oid(value: unknown) {
  const v = String(value ?? "");
  if (!Types.ObjectId.isValid(v)) throw notFound("That conversation does not exist.");
  return new Types.ObjectId(v);
}

teamInboxRouter.get(
  "/",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const team = await teamAccount();
    const teamId = String(team._id);
    const rooms = await RoomModel.find({ participants: team._id, lastMessageAt: trusted({ $ne: null }) })
      .sort({ lastMessageAt: -1 })
      .limit(200)
      .lean();
    const memberIds = rooms.map((r) => r.participants.find((p) => String(p) !== teamId)).filter(Boolean) as Types.ObjectId[];
    const members = new Map((await UserModel.find({ _id: trusted({ $in: memberIds }) })).map((u) => [String(u._id), u]));
    // A member wrote back if anything in the room is theirs.
    const replied = new Set(
      (await RoomMessageModel.distinct("roomId", { roomId: trusted({ $in: rooms.map((r) => r._id) }), authorId: trusted({ $ne: team._id }) })).map(String),
    );
    const conversations = rooms
      .map((r) => {
        const memberId = String(r.participants.find((p) => String(p) !== teamId));
        const member = members.get(memberId);
        if (!member) return null;
        const read = (r.readAt as unknown as Record<string, Date> | undefined)?.[teamId];
        const lastFromTeam = String(r.lastAuthorId) === teamId;
        return {
          roomId: String(r._id),
          member: publicUser(member),
          lastMessageAt: r.lastMessageAt?.toISOString() ?? null,
          lastPreview: r.lastMessagePreview,
          lastFromTeam,
          replied: replied.has(String(r._id)),
          unread: !lastFromTeam && (!read || (r.lastMessageAt ?? new Date(0)) > new Date(read)),
        };
      })
      .filter(Boolean);
    res.json({ conversations });
  }),
);

teamInboxRouter.get(
  "/:roomId",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const team = await teamAccount();
    const room = await RoomModel.findOne({ _id: oid(req.params.roomId), participants: team._id });
    if (!room) throw notFound("That conversation does not exist.");
    const memberId = room.participants.find((p) => String(p) !== String(team._id));
    const member = await UserModel.findById(memberId);
    const rows = await RoomMessageModel.find({ roomId: room._id, deletedAt: null }).sort({ _id: -1 }).limit(100).lean();
    await RoomModel.updateOne({ _id: room._id }, { $set: { [`readAt.${String(team._id)}`]: new Date() } });
    res.json({
      member: member ? publicUser(member) : null,
      messages: rows.reverse().map((m) => ({
        id: String(m._id),
        body: m.body,
        fromTeam: String(m.authorId) === String(team._id),
        held: m.status !== "live",
        createdAt: m.createdAt.toISOString(),
      })),
    });
  }),
);

teamInboxRouter.post(
  "/:roomId",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const team = await teamAccount();
    const room = await RoomModel.findOne({ _id: oid(req.params.roomId), participants: team._id });
    if (!room) throw notFound("That conversation does not exist.");
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const memberId = String(room.participants.find((p) => String(p) !== String(team._id)));
    const message = await RoomMessageModel.create({ roomId: room._id, authorId: team._id, body });
    const now = message.createdAt;
    await RoomModel.updateOne(
      { _id: room._id },
      {
        $set: {
          lastMessageAt: now,
          lastMessagePreview: body.slice(0, 120),
          lastAuthorId: team._id,
          [`readAt.${String(team._id)}`]: now,
          hiddenFor: [],
        },
      },
    );
    emitTo(`dm:${room._id}`, "dm_message", { id: String(message._id), roomId: String(room._id), authorId: String(team._id), body, createdAt: now.toISOString(), held: false });
    void notify({ userId: memberId, type: "room_message", actorId: String(team._id), channelId: room._id });
    res.status(201).json({ message: { id: String(message._id), body, fromTeam: true, held: false, createdAt: now.toISOString() } });
  }),
);

/* ------------------------------------------------------------ official ---- */

/**
 * The official @forooms account, run by staff:
 *
 *   GET  /official                 → { account, followers, posts }
 *   POST /official/posts { body, topic?, card?, kind?, pollOptions? } → { post }
 */
export const officialRouter = Router();

officialRouter.get(
  "/",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const team = await teamAccount();
    const [followers, posts] = await Promise.all([
      FollowModel.countDocuments({ followeeId: team._id }),
      PostModel.find({ authorId: team._id, parentId: null, deletedAt: null }).sort({ _id: -1 }).limit(20).select("body topic createdAt likeCount replyCount").lean(),
    ]);
    res.json({
      account: publicUser(team),
      followers,
      posts: posts.map((p) => ({ id: String(p._id), body: p.body, topic: p.topic ?? null, createdAt: p.createdAt.toISOString(), likes: p.likeCount ?? 0, replies: p.replyCount ?? 0 })),
    });
  }),
);

officialRouter.post(
  "/posts",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const input = z
      .object({
        body: z.string().trim().min(1).max(600),
        topic: z.string().trim().max(40).nullish(),
        card: z.enum(POST_CARDS).nullish(),
        kind: z.enum(["thought", "question", "poll"]).default("thought"),
        pollOptions: z.array(z.string().trim().min(1).max(80)).min(2).max(4).optional(),
      })
      .refine((v) => v.kind !== "poll" || (v.pollOptions?.length ?? 0) >= 2, { message: "A poll needs at least two options.", path: ["pollOptions"] })
      .parse(req.body);
    const team = await teamAccount();
    const post = await PostModel.create({
      status: "live",
      authorId: team._id,
      isAnonymous: false,
      kind: input.kind,
      body: input.body,
      topic: input.topic ?? null,
      card: input.card ?? null,
      media: [],
      poll: input.kind === "poll" && input.pollOptions ? { options: input.pollOptions.map((text) => ({ text, votes: 0 })), endsAt: null } : undefined,
    });
    res.status(201).json({ post: { id: String(post._id), body: post.body } });
  }),
);
