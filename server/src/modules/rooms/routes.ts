import { Router } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import rateLimit from "../../lib/rate-limit.ts";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { screenAfterPublish } from "../../lib/safety.ts";
import { notify } from "../../lib/notify.ts";
import { emitTo, registerRoomCheck } from "../../lib/realtime.ts";
import { FollowModel } from "../../models/follow.ts";
import { isBlockedEitherWay } from "../../models/block.ts";
import { UserModel, isMinor, publicUser } from "../../models/user.ts";
import { TEAM_EMAIL } from "../../lib/welcome.ts";
import { RoomMessageModel, RoomModel, type RoomDoc } from "../../models/room.ts";
import { NotificationModel } from "../../models/notification.ts";
import { registerTarget } from "../reports/targets.ts";
import { isOwnMediaUrl } from "../media/routes.ts";
import { mediaPreview, mediaUrl, messageInput, reactionInput, reactionSummary, savedMedia, setReaction, imagesToScreen } from "../../lib/message-media.ts";

/**
 * Rooms: one-on-one conversations.
 *
 *   GET    /rooms                      → { rooms }   newest first, with the other person and unread state
 *   GET    /rooms/eligible             → { people }  who you can message
 *   POST   /rooms { userId }           → { room }    opens (or returns) the room with someone
 *   GET    /rooms/:id/messages?cursor= → { messages, nextCursor }  (marks the room read)
 *   POST   /rooms/:id/messages { body, media? } → { message }
 *   POST   /rooms/:id/messages/:messageId/reaction { emoji | null } → { reactions }
 *   DELETE /rooms/:id/messages/:messageId → 204   unsend your own message
 *   DELETE /rooms/:id                  → 204          hides it from your list until a new message
 *   POST   /rooms/:id/decline { block? } → 204        decline a message request: gone for good (and no
 *                                                     notifications) until you open a chat with them yourself
 *   POST   /rooms/:id/mute { muted }    → { muted }  no push or chime for it; unread still shows
 *
 * Who can message whom (checked when a room opens AND on every message, so a
 * block or unfollow takes effect at once):
 *   - anyone can start a chat; if the recipient doesn't follow the sender it
 *     waits in their message requests, and they can only reply once they
 *     follow back;
 *   - an adult and an under-18 must follow each other;
 *   - nobody blocked anybody. Kids accounts never reach this router.
 * Live updates go to the `dm:<roomId>` socket room, participants only.
 */
export const roomsRouter = Router();

function oid(value: unknown, label = "id") {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(value);
}

const keyFor = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

/** Throws with a plain reason when `from` may not message `to` (in `room`, if it exists yet). */
async function assertCanMessage(from: string, to: string, room?: RoomDoc | null) {
  if (from === to) throw badRequest("That's you.");
  const [sender, recipient] = await Promise.all([
    UserModel.findById(from).select("birthYear").lean(),
    UserModel.findOne({ _id: to, deletedAt: null }).select("birthYear email").lean(),
  ]);
  if (!recipient) throw notFound("That account isn't on Forooms any more.");
  if (await isBlockedEitherWay(from, to)) throw forbidden("You can't message this person.");
  // Anyone can always write back to the Forooms team.
  if (recipient.email === TEAM_EMAIL) return;
  const [theyFollowMe, iFollowThem] = await Promise.all([
    FollowModel.exists({ followerId: to, followeeId: from }),
    FollowModel.exists({ followerId: from, followeeId: to }),
  ]);
  const mixed = Boolean(sender) && isMinor(sender!) !== isMinor(recipient);
  if (mixed && !(iFollowThem && theyFollowMe)) throw forbidden("You need to follow each other to message.");
  // A request you received: reply once you've followed them back.
  if (room && room.startedBy && String(room.startedBy) === to && !iFollowThem) {
    throw forbidden("Follow them back to reply.");
  }
}

async function loadRoom(id: Types.ObjectId, userId: string) {
  const room = await RoomModel.findOne({ _id: id, participants: new Types.ObjectId(userId) });
  if (!room) throw notFound("That conversation doesn't exist.");
  return room;
}

async function serializeRooms(rooms: RoomDoc[], viewerId: string) {
  const others = rooms.map((r) => r.participants.find((p) => String(p) !== viewerId)).filter(Boolean) as Types.ObjectId[];
  const [users, iFollowRows, followMeRows] = await Promise.all([
    UserModel.find({ _id: trusted({ $in: others }) }),
    FollowModel.find({ followerId: viewerId, followeeId: trusted({ $in: others }) }).select("followeeId").lean(),
    FollowModel.find({ followeeId: viewerId, followerId: trusted({ $in: others }) }).select("followerId").lean(),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const iFollow = new Set(iFollowRows.map((f) => String(f.followeeId)));
  const followsMe = new Set(followMeRows.map((f) => String(f.followerId)));
  return rooms
    .map((r) => {
      const otherId = r.participants.find((p) => String(p) !== viewerId);
      const other = otherId ? byId.get(String(otherId)) : undefined;
      if (!other) return null;
      const read = (r.readAt as Map<string, Date>).get(viewerId);
      const team = other.email === TEAM_EMAIL;
      const startedByThem = Boolean(r.startedBy) && String(r.startedBy) === String(otherId);
      const startedByMe = Boolean(r.startedBy) && String(r.startedBy) === viewerId;
      return {
        id: String(r._id),
        with: other.deletedAt ? { ...publicUser(other), displayName: "Deleted account" } : publicUser(other),
        lastMessageAt: r.lastMessageAt ? r.lastMessageAt.toISOString() : null,
        lastMessagePreview: r.lastMessagePreview,
        lastFromMe: r.lastAuthorId ? String(r.lastAuthorId) === viewerId : false,
        unread: Boolean(r.lastMessageAt && r.lastAuthorId && String(r.lastAuthorId) !== viewerId && (!read || r.lastMessageAt > read)),
        // They wrote first and you don't follow them: it's in your requests,
        // and you can reply once you follow back.
        request: !team && startedByThem && !iFollow.has(String(otherId)),
        // You wrote first and they don't follow you: it's in their requests.
        pending: !team && startedByMe && !followsMe.has(String(otherId)),
        youFollow: iFollow.has(String(otherId)),
        followsYou: followsMe.has(String(otherId)),
        muted: (r.mutedBy ?? []).some((p) => String(p) === viewerId),
      };
    })
    .filter(Boolean);
}

roomsRouter.get(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const me = new Types.ObjectId(req.userId);
    const rooms = await RoomModel.find({ participants: me, hiddenFor: trusted({ $ne: me }), declinedBy: trusted({ $ne: me }), lastMessageAt: trusted({ $ne: null }) })
      .sort({ lastMessageAt: -1 })
      .limit(100);
    res.json({ rooms: await serializeRooms(rooms, req.userId!) });
  }),
);

roomsRouter.get(
  "/eligible",
  requireAuth,
  handler(async (req, res) => {
    const me = await UserModel.findById(req.userId).select("birthYear").lean();
    const followers = await FollowModel.find({ followeeId: req.userId }).select("followerId").limit(500).lean();
    const iFollow = new Set((await FollowModel.find({ followerId: req.userId }).select("followeeId").lean()).map((f) => String(f.followeeId)));
    const users = await UserModel.find({ _id: trusted({ $in: followers.map((f) => f.followerId) }), deletedAt: null }).limit(300);
    const people = [];
    for (const u of users) {
      if (me && isMinor(me) !== isMinor(u) && !iFollow.has(String(u._id))) continue;
      if (await isBlockedEitherWay(req.userId!, String(u._id))) continue;
      people.push(publicUser(u));
    }
    res.json({ people });
  }),
);

roomsRouter.post(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const { userId } = z.object({ userId: z.string().refine((v) => Types.ObjectId.isValid(v)) }).parse(req.body);
    await assertCanMessage(req.userId!, userId);
    const key = keyFor(req.userId!, userId);
    const room = await RoomModel.findOneAndUpdate(
      { key },
      {
        $setOnInsert: { key, participants: [new Types.ObjectId(req.userId), new Types.ObjectId(userId)], startedBy: new Types.ObjectId(req.userId) },
        // Opening a chat yourself undoes hiding it, or declining their request.
        $pull: { hiddenFor: new Types.ObjectId(req.userId), declinedBy: new Types.ObjectId(req.userId) },
      },
      { upsert: true, returnDocument: "after" },
    );
    const [out] = await serializeRooms([room], req.userId!);
    res.status(201).json({ room: out });
  }),
);

roomsRouter.delete(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    await RoomModel.updateOne({ _id: room._id }, { $addToSet: { hiddenFor: new Types.ObjectId(req.userId) } });
    res.status(204).end();
  }),
);

/**
 * POST /rooms/:id/decline { block? } → 204. Only for a request (they wrote
 * first and you don't follow them). It leaves your list and requests, and
 * more messages from them in it don't bring it back or notify you. They
 * aren't told. With `block`, the app blocks them too (through /safety).
 */
roomsRouter.post(
  "/:id/decline",
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    const otherId = room.participants.find((p) => String(p) !== req.userId);
    const startedByThem = Boolean(room.startedBy) && String(room.startedBy) === String(otherId);
    const iFollow = otherId ? await FollowModel.exists({ followerId: req.userId, followeeId: otherId }) : null;
    if (!startedByThem || iFollow) throw badRequest("That's not a message request.");
    const me = new Types.ObjectId(req.userId);
    await RoomModel.updateOne({ _id: room._id }, { $addToSet: { declinedBy: me, hiddenFor: me } });
    // And the "sent you a message" row it left in your notifications.
    await NotificationModel.deleteMany({ userId: me, type: "room_message", subjectKey: `channel:${room._id}` });
    res.status(204).end();
  }),
);

/** POST /rooms/:id/mute { muted } → { muted }: yours only; the other person isn't told. */
roomsRouter.post(
  "/:id/mute",
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    const { muted } = z.object({ muted: z.boolean() }).parse(req.body);
    const me = new Types.ObjectId(req.userId);
    await RoomModel.updateOne({ _id: room._id }, muted ? { $addToSet: { mutedBy: me } } : { $pull: { mutedBy: me } });
    res.json({ muted });
  }),
);

roomsRouter.get(
  "/:id/messages",
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const limit = 40;
    const rows = await RoomMessageModel.find({
      roomId: room._id,
      deletedAt: null,
      $or: [{ status: "live" }, { authorId: new Types.ObjectId(req.userId), status: "held" }],
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    await RoomModel.updateOne({ _id: room._id }, { $set: { [`readAt.${req.userId}`]: new Date() } });
    const [out] = await serializeRooms([room], req.userId!);
    // When the other person last opened the chat, for "Seen" under your latest message.
    const otherId = String(room.participants.find((p) => String(p) !== req.userId));
    const seenAt = (room.readAt as Map<string, Date> | undefined)?.get(otherId) ?? null;
    res.json({
      room: out,
      seenAt: seenAt ? seenAt.toISOString() : null,
      messages: page.map((m) => ({
        id: String(m._id),
        roomId: String(room._id),
        fromMe: String(m.authorId) === req.userId,
        authorId: String(m.authorId),
        body: m.body,
        media: m.media ?? null,
        reactions: reactionSummary(m.reactions, req.userId!),
        createdAt: m.createdAt.toISOString(),
        held: m.status === "held",
      })),
      nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

const messageLimit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

roomsRouter.post(
  "/:id/messages",
  messageLimit,
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    const otherId = String(room.participants.find((p) => String(p) !== req.userId));
    await assertCanMessage(req.userId!, otherId, room);
    const { body, media } = messageInput.parse(req.body);
    const url = mediaUrl(media);
    if (url && !isOwnMediaUrl(url)) throw badRequest("Upload it through Forooms first.");
    const check = await screenAfterPublish(body, {
      kind: "message",
      authorId: req.userId!,
      youthAudience: true,
      imageUrls: imagesToScreen(media),
    });
    const saved = savedMedia(media);
    const message = await RoomMessageModel.create({ roomId: room._id, authorId: req.userId, body, media: saved, status: check.status });
    await check.afterSave("room_message", message._id);
    const preview = mediaPreview(body, saved);
    const base = { id: String(message._id), roomId: String(room._id), authorId: req.userId!, body, media: saved, reactions: [], createdAt: message.createdAt.toISOString(), held: check.status === "held" };
    if (check.status === "live") {
      // A new message brings the room back for anyone who had hidden it, but
      // not for someone who declined the request (writing in it yourself
      // takes back your own decline).
      const stillDeclined = (room.declinedBy ?? []).filter((p) => String(p) !== req.userId);
      await RoomModel.updateOne(
        { _id: room._id },
        {
          $set: {
            lastMessageAt: message.createdAt,
            lastMessagePreview: preview.slice(0, 120),
            lastAuthorId: new Types.ObjectId(req.userId),
            [`readAt.${req.userId}`]: new Date(),
            hiddenFor: stillDeclined,
            declinedBy: stillDeclined,
          },
        },
      );
      emitTo(`dm:${room._id}`, "dm_message", base);
      const declined = stillDeclined.some((p) => String(p) === otherId);
      if (!declined) void notify({ userId: otherId, type: "room_message", actorId: req.userId, channelId: room._id });
    }
    res.status(201).json({ message: { ...base, fromMe: true }, moderation: { status: check.status, crisis: check.crisis } });
  }),
);

/** A tapback on a message in this room. Sending the same one again is fine; null removes yours. */
/** DELETE /rooms/:id/messages/:messageId → 204: unsend one of your own messages, for both of you. */
roomsRouter.delete(
  "/:id/messages/:messageId",
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    const message = await RoomMessageModel.findOne({ _id: oid(req.params.messageId, "message id"), roomId: room._id, deletedAt: null });
    if (!message) throw notFound("That message is already gone.");
    if (String(message.authorId) !== req.userId) throw forbidden("You can only unsend your own messages.");
    message.deletedAt = new Date();
    await message.save();
    emitTo(`dm:${room._id}`, "dm_message_deleted", { id: String(message._id) });
    res.status(204).end();
  }),
);

roomsRouter.post(
  "/:id/messages/:messageId/reaction",
  requireAuth,
  handler(async (req, res) => {
    const room = await loadRoom(oid(req.params.id), req.userId!);
    const messageId = oid(req.params.messageId);
    const { emoji } = reactionInput.parse(req.body);
    const exists = await RoomMessageModel.exists({ _id: messageId, roomId: room._id, deletedAt: null, status: "live" });
    if (!exists) throw notFound("Message not found");
    await setReaction(RoomMessageModel, messageId, req.userId!, emoji);
    const m = await RoomMessageModel.findById(messageId).select("reactions").lean();
    emitTo(`dm:${room._id}`, "dm_reaction", { id: String(messageId) });
    res.json({ reactions: reactionSummary(m?.reactions, req.userId!) });
  }),
);

registerRoomCheck("dm:", async (userId, socketRoom) => {
  const id = socketRoom.slice("dm:".length);
  if (!Types.ObjectId.isValid(id)) return false;
  return Boolean(await RoomModel.exists({ _id: id, participants: new Types.ObjectId(userId) }));
});

registerTarget("room_message", {
  snapshot: async (id) => {
    const m = await RoomMessageModel.findOne({ _id: id }).select("authorId body").lean();
    return m ? { authorId: m.authorId, text: m.body } : null;
  },
  setStatus: async (id, status) => {
    const m = await RoomMessageModel.findOneAndUpdate({ _id: id }, { $set: { status } }).lean();
    if (m && status !== "live") emitTo(`dm:${m.roomId}`, "dm_message_deleted", { id: String(id) });
  },
});
