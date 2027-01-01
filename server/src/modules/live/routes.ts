import { Router, type Request } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import rateLimit from "../../lib/rate-limit.ts";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { HttpError, badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { screen } from "../../lib/safety.ts";
import { logger } from "../../lib/logger.ts";
import { joinToken, liveConfigured, liveUrl, permissionFor, rooms, type LiveRole } from "../../lib/livekit.ts";
import { BlockModel, isBlockedEitherWay } from "../../models/block.ts";
import { LiveMessageModel, LiveRoomModel, type LiveRoomDoc } from "../../models/live.ts";
import { registerTarget } from "../reports/targets.ts";
import { DataPacket_Kind, TrackSource } from "livekit-server-sdk";
import { UserModel, isMinor, publicUser, type UserDoc } from "../../models/user.ts";
import { ForumChannelModel, ForumMemberModel, ForumModel } from "../../models/forum.ts";
import { CIRCLE_MAX, CircleMemberModel, CircleModel } from "../../models/circle.ts";
import { FollowModel } from "../../models/follow.ts";
import { notify } from "../../lib/notify.ts";

/**
 * Live audio rooms. One person hosts, invites others up to speak, and anyone
 * can listen. Audio runs through LiveKit; this router decides who may do what
 * and hands out tokens that carry exactly those permissions.
 *
 *   GET  /live?forumId=|circleId=   → { rooms }   live now, newest first (one foroom's or circle's)
 *   POST /live { title, topic?, forumId?, channelId?, circleId?, capacity? } → { room, join }   start one (you host)
 *   GET  /live/:id                  → { room }
 *   POST /live/:id/join             → { room, join }   { url, token, role }; 409 live_full when it's full
 *   POST /live/:id/seat             → 204   ask the host for a seat in a full room
 *   POST /live/:id/capacity { capacity } → { capacity }   host or mods change how many fit
 *   POST /live/:id/hand { up }      → 204   raise or lower your hand
 *   POST /live/:id/speakers { userId, speaker } → 204   host invites up / moves down (anyone can step down)
 *   POST /live/:id/remove { userId } → 204  host removes someone for good
 *   POST /live/:id/mute { userId }  → 204   host or mods mute someone's mic (they can unmute it again)
 *   POST /live/:id/end              → 204   host ends it for everyone
 *   GET  /live/:id/chat             → { messages }   the last 50, oldest first
 *   POST /live/:id/chat { body }    → { message }    screened, then sent to the room
 *   POST /live/:id/react { emoji }  → 204   a reaction that floats up for everyone
 *
 * Chat and reactions reach the room as LiveKit data messages sent by this
 * server (topics "chat" and "react"), never by the app itself: nobody can
 * send one in someone else's name or skip the screening.
 *
 * A live can belong to a room in a foroom: only its members can start one
 * there, a members-only room's live is for members too, there's one live per
 * room at a time, and the foroom's moderators can end it or remove people.
 * Anyone else can listen in an open room's live without joining the foroom
 * (the card says whether you're a member, so the app can offer to join).
 *
 * A live can also be a circle's private one: only the circle's members see
 * it, get in, or hear that it started; its owner and admins run it.
 *
 * Every live has a capacity (default 50). When it's full, newcomers can ask
 * for a seat: the host and moderators hear about it, and raising the
 * capacity tells everyone who asked that there's room now. The host,
 * speakers and moderators always get in.
 *
 * Adults only for now: an open voice room is a place under-18s could be
 * reached by strangers in real time, and voice can't be screened the way text
 * is. Roles and raised hands are set here, on the server, and LiveKit forwards
 * them to everyone in the room as participant attributes.
 */
export const liveRouter = Router();

const chatLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false });
const reactLimit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false });
/** The reactions anyone can send. The app draws them; the server only checks the list. */
export const LIVE_REACTIONS = ["❤️", "😂", "👏", "🔥", "💯", "🙌", "👀", "🙏"] as const;

const seatLimit = rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false });
/** The most a host can let in; LiveKit's own cap sits a little above it for the host, speakers and moderators. */
export const MAX_CAPACITY = 500;
const DEFAULT_CAPACITY = 50;
/** At most this many followers hear about one live. */
const FOLLOWER_NOTIFY_CAP = 2000;

const createLimit = rateLimit({ windowMs: 60 * 60_000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false });

function oid(value: unknown, label = "id") {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(value);
}

function assertConfigured() {
  if (!liveConfigured()) throw new HttpError(503, "Live rooms aren't set up on this server yet.", "live_unavailable");
}

async function adult(userId: string) {
  const user = await UserModel.findOne({ _id: userId, deletedAt: null });
  if (!user) throw notFound("Account not found.");
  if (!user.birthYear || isMinor(user)) throw forbidden("Live rooms are for adults for now.");
  return user;
}

async function loadLive(id: unknown) {
  const room = await LiveRoomModel.findById(oid(id));
  if (!room || room.status !== "live") throw notFound("That room has ended.");
  return room;
}

/**
 * Checks a foroom room for a live: it exists, you're not banned, and you're a
 * member if you're starting one or the room is members-only.
 */
async function placeFor(forumId: string, channelId: string, userId: string, starting: boolean) {
  const [forum, channel, membership] = await Promise.all([
    ForumModel.findOne({ _id: forumId, deletedAt: null, status: "live" }).select("name avatarUrl coverUrl settings").lean(),
    ForumChannelModel.findOne({ _id: channelId, forumId }).select("name access").lean(),
    ForumMemberModel.findOne({ forumId, userId }).select("role bannedAt").lean(),
  ]);
  if (!forum || !channel) throw notFound("That room isn't there any more.");
  if (membership?.bannedAt) throw forbidden("You can't join this foroom.");
  if (starting && !membership) throw forbidden("Join the foroom to go live in its rooms.");
  if (starting && forum.settings?.goLive === "moderators" && membership?.role !== "owner" && membership?.role !== "moderator") {
    throw forbidden("Only this foroom's moderators can go live here.");
  }
  if (channel.access === "members" && !membership) throw forbidden("This room is for the foroom's members.");
  return { forum, channel, membership };
}

/** A circle's live: the circle exists and you're one of its members. */
async function circleFor(circleId: string, userId: string, starting: boolean) {
  const [circle, member] = await Promise.all([
    CircleModel.findOne({ _id: circleId, deletedAt: null }).select("name").lean(),
    CircleMemberModel.findOne({ circleId, userId, status: "active" }).select("role").lean(),
  ]);
  if (!circle || !member) throw starting ? forbidden("Only the circle's members can go live in it.") : notFound("That room has ended.");
  return { circle, member };
}

/** The host, a moderator of the foroom the live is in, or an owner/admin of its circle. */
async function runs(room: LiveRoomDoc, userId: string) {
  if (String(room.hostId) === userId) return true;
  if (room.circleId) {
    const c = await CircleMemberModel.findOne({ circleId: room.circleId, userId, status: "active" }).select("role").lean();
    return c?.role === "owner" || c?.role === "admin";
  }
  if (!room.forumId) return false;
  const m = await ForumMemberModel.findOne({ forumId: room.forumId, userId, bannedAt: null }).select("role").lean();
  return m?.role === "owner" || m?.role === "moderator";
}

/** Everyone who runs a live: the host, plus the foroom's moderators or the circle's admins. */
async function managersOf(room: LiveRoomDoc) {
  const ids = new Set([String(room.hostId)]);
  if (room.circleId) {
    const staff = await CircleMemberModel.find({ circleId: room.circleId, status: "active", role: trusted({ $in: ["owner", "admin"] }) }).select("userId").lean();
    for (const m of staff) ids.add(String(m.userId));
  } else if (room.forumId) {
    const staff = await ForumMemberModel.find({ forumId: room.forumId, bannedAt: null, role: trusted({ $in: ["owner", "moderator"] }) }).select("userId").lean();
    for (const m of staff) ids.add(String(m.userId));
  }
  return [...ids];
}

function roleOf(room: LiveRoomDoc, userId: string): LiveRole {
  if (String(room.hostId) === userId) return "host";
  return room.speakerIds.some((s) => String(s) === userId) ? "speaker" : "listener";
}

/** How many are in each LiveKit room right now. Missing rooms (nobody joined yet, or all left) read 0. */
async function counts(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  try {
    const list = await rooms().listRooms(ids);
    return new Map(list.map((r) => [r.name, Number(r.numParticipants ?? 0)]));
  } catch (e) {
    logger.warn({ err: e }, "livekit listRooms failed");
    return null;
  }
}

/** Ends every live in a foroom (when the foroom is deleted). */
export async function endForumLives(forumId: Types.ObjectId) {
  for (const room of await LiveRoomModel.find({ forumId, status: "live" })) await endRoom(room);
}

/** Ends a room here and in LiveKit (which disconnects everyone). */
async function endRoom(room: LiveRoomDoc) {
  room.status = "ended";
  room.endedAt = new Date();
  await room.save();
  await rooms()
    .deleteRoom(String(room._id))
    .catch(() => undefined);
}

/** The people shown on a room's card: the host, then speakers. */
async function serialize(rooms: LiveRoomDoc[], live: Map<string, number> | null, viewerId: string) {
  const ids = [...new Set(rooms.flatMap((r) => [String(r.hostId), ...r.speakerIds.map(String)]))];
  const users = await UserModel.find({ _id: trusted({ $in: ids.map((id) => new Types.ObjectId(id)) }), deletedAt: null });
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const forumIds = [...new Set(rooms.filter((r) => r.forumId).map((r) => String(r.forumId)))].map((id) => new Types.ObjectId(id));
  const channelIds = [...new Set(rooms.filter((r) => r.channelId).map((r) => String(r.channelId)))].map((id) => new Types.ObjectId(id));
  const circleIds = [...new Set(rooms.filter((r) => r.circleId).map((r) => String(r.circleId)))].map((id) => new Types.ObjectId(id));
  const [forums, channels, circles, memberships] = await Promise.all([
    forumIds.length ? ForumModel.find({ _id: trusted({ $in: forumIds }) }).select("name avatarUrl coverUrl").lean() : [],
    channelIds.length ? ForumChannelModel.find({ _id: trusted({ $in: channelIds }) }).select("name").lean() : [],
    circleIds.length ? CircleModel.find({ _id: trusted({ $in: circleIds }) }).select("name").lean() : [],
    forumIds.length ? ForumMemberModel.find({ forumId: trusted({ $in: forumIds }), userId: viewerId, bannedAt: null }).select("forumId").lean() : [],
  ]);
  const forumById = new Map(forums.map((f) => [String(f._id), f]));
  const circleById = new Map(circles.map((c) => [String(c._id), c]));
  const memberOf = new Set(memberships.map((m) => String(m.forumId)));
  const channelById = new Map(channels.map((c) => [String(c._id), c]));
  return rooms.map((r) => {
    const host = byId.get(String(r.hostId));
    const speakers = r.speakerIds.map((s) => byId.get(String(s))).filter((u): u is UserDoc => Boolean(u));
    return {
      id: String(r._id),
      title: r.title,
      topic: r.topic ?? null,
      host: host ? publicUser(host) : null,
      speakers: speakers.map(publicUser),
      listening: live?.get(String(r._id)) ?? 0,
      startedAt: r.createdAt.toISOString(),
      role: roleOf(r, viewerId),
      capacity: r.capacity ?? DEFAULT_CAPACITY,
      // How many asked for a seat while it was full (the host's banner).
      waiting: r.seatRequests?.length ?? 0,
      // Where it's happening, when it's in a foroom's room.
      forum: (() => {
        const f = r.forumId ? forumById.get(String(r.forumId)) : null;
        // `member`: whether the viewer is in the foroom, so a listener can be offered to join it.
        return f ? { id: String(f._id), name: f.name, avatarUrl: f.avatarUrl ?? null, coverUrl: f.coverUrl ?? null, member: memberOf.has(String(f._id)) } : null;
      })(),
      circle: (() => {
        const c = r.circleId ? circleById.get(String(r.circleId)) : null;
        return c ? { id: String(c._id), name: c.name } : null;
      })(),
      channel: (() => {
        const c = r.channelId ? channelById.get(String(r.channelId)) : null;
        return c ? { id: String(c._id), name: c.name } : null;
      })(),
    };
  });
}

async function joinFor(room: LiveRoomDoc, user: UserDoc) {
  const role = roleOf(room, String(user._id));
  const token = await joinToken({
    room: String(room._id),
    identity: String(user._id),
    name: user.displayName,
    role,
    profile: { avatarUrl: user.avatarUrl ?? null, avatarColor: user.avatarColor, handle: user.handleDisplay },
  });
  return { url: liveUrl(), token, role };
}

/** Sets someone's role in the LiveKit room, if they're in it. Their speaking rights change at once. */
async function applyRole(room: LiveRoomDoc, userId: string, role: LiveRole) {
  await rooms()
    .updateParticipant(String(room._id), userId, { permission: permissionFor(role), attributes: { role, hand: "" } })
    .catch(() => undefined); // not connected right now: the role applies when they join
}

/* ---------------------------------------------------------------- list ---- */

liveRouter.get(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const viewer = await UserModel.findById(req.userId).select("birthYear").lean();
    if (!liveConfigured() || !viewer?.birthYear || isMinor(viewer)) return res.json({ rooms: [] });

    const blocks = await BlockModel.find({ $or: [{ blockerId: req.userId }, { blockedId: req.userId }] }).lean();
    const hidden = blocks.map((b) => (String(b.blockerId) === req.userId ? b.blockedId : b.blockerId));
    const forumId = typeof req.query.forumId === "string" && Types.ObjectId.isValid(req.query.forumId) ? req.query.forumId : null;
    const circleId = typeof req.query.circleId === "string" && Types.ObjectId.isValid(req.query.circleId) ? req.query.circleId : null;
    const found = await LiveRoomModel.find({
      status: "live",
      ...(forumId ? { forumId: new Types.ObjectId(forumId) } : {}),
      ...(circleId ? { circleId: new Types.ObjectId(circleId) } : {}),
      ...(hidden.length ? { hostId: trusted({ $nin: hidden }) } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(30);
    // Lives in members-only rooms show only to members; banned members see none of that foroom's.
    const inForums = [...new Set(found.filter((r) => r.forumId).map((r) => String(r.forumId)))];
    const inCircles = [...new Set(found.filter((r) => r.circleId).map((r) => String(r.circleId)))];
    const [memberships, privateRooms, circleMemberships] = await Promise.all([
      inForums.length ? ForumMemberModel.find({ userId: req.userId, forumId: trusted({ $in: inForums.map((id) => new Types.ObjectId(id)) }) }).select("forumId bannedAt").lean() : [],
      ForumChannelModel.find({ _id: trusted({ $in: found.filter((r) => r.channelId).map((r) => r.channelId) }), access: "members" }).select("_id").lean(),
      inCircles.length ? CircleMemberModel.find({ userId: req.userId, status: "active", circleId: trusted({ $in: inCircles.map((id) => new Types.ObjectId(id)) }) }).select("circleId").lean() : [],
    ]);
    const inCircle = new Set(circleMemberships.map((m) => String(m.circleId)));
    const memberOf = new Set(memberships.filter((m) => !m.bannedAt).map((m) => String(m.forumId)));
    const bannedFrom = new Set(memberships.filter((m) => m.bannedAt).map((m) => String(m.forumId)));
    const membersOnly = new Set(privateRooms.map((c) => String(c._id)));
    const live = found.filter((r) => {
      // A circle's live is for its members only.
      if (r.circleId) return inCircle.has(String(r.circleId));
      if (!r.forumId) return true;
      if (bannedFrom.has(String(r.forumId))) return false;
      return !membersOnly.has(String(r.channelId)) || memberOf.has(String(r.forumId));
    });

    const now = await counts(live.map((r) => String(r._id)));
    // A room nobody is in, a couple of minutes after it started, has been
    // left without being ended (an app closed mid-room). Tidy it away.
    const open: LiveRoomDoc[] = [];
    for (const room of live) {
      const n = now?.get(String(room._id)) ?? null;
      if (now && !n && Date.now() - room.createdAt.getTime() > 2 * 60_000) {
        await endRoom(room);
        continue;
      }
      if (n && n > room.peak) await LiveRoomModel.updateOne({ _id: room._id }, { $max: { peak: n } });
      open.push(room);
    }
    res.json({ rooms: await serialize(open, now, req.userId!) });
  }),
);

/* -------------------------------------------------------------- create ---- */

const createSchema = z
  .object({
    title: z.string().trim().min(3, "Give the room a title.").max(80),
    topic: z.string().trim().max(40).nullish(),
    forumId: z.string().refine((v) => Types.ObjectId.isValid(v)).nullish(),
    channelId: z.string().refine((v) => Types.ObjectId.isValid(v)).nullish(),
    circleId: z.string().refine((v) => Types.ObjectId.isValid(v)).nullish(),
    capacity: z.number().int().min(10).max(MAX_CAPACITY).nullish(),
  })
  .refine((v) => Boolean(v.forumId) === Boolean(v.channelId), "A foroom live needs both the foroom and the room.")
  .refine((v) => !(v.forumId && v.circleId), "A live is in a foroom or a circle, not both.");

liveRouter.post(
  "/",
  createLimit,
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const input = createSchema.parse(req.body);
    const user = await adult(req.userId!);
    const check = await screen([input.title, input.topic].filter(Boolean).join("\n"), {
      kind: "post",
      authorId: req.userId!,
      youthAudience: false,
    });
    if (check.status === "held") throw badRequest("Please choose a different title.");

    let forumRoomSize: number | null = null;
    let membersOnly = false;
    if (input.forumId && input.channelId) {
      const place = await placeFor(input.forumId, input.channelId, req.userId!, true);
      forumRoomSize = place.forum.settings?.roomSize ?? null;
      membersOnly = place.channel.access === "members";
      // One live per room: join the one that's on instead.
      const running = await LiveRoomModel.findOne({ channelId: input.channelId, status: "live" }).select("_id").lean();
      if (running) throw new HttpError(409, "There's already a live in this room. Join it instead.", "live_exists", { id: String(running._id) });
    }
    const inCircle = input.circleId ? await circleFor(input.circleId, req.userId!, true) : null;
    if (input.circleId) {
      const running = await LiveRoomModel.findOne({ circleId: input.circleId, status: "live" }).select("_id").lean();
      if (running) throw new HttpError(409, "Your circle is already live. Join it instead.", "live_exists", { id: String(running._id) });
    }

    // One room at a time: starting a new one ends the last.
    for (const old of await LiveRoomModel.find({ hostId: user._id, status: "live" })) await endRoom(old);

    const room = await LiveRoomModel.create({
      title: input.title,
      topic: input.topic ?? null,
      hostId: user._id,
      forumId: input.forumId ? new Types.ObjectId(input.forumId) : null,
      channelId: input.channelId ? new Types.ObjectId(input.channelId) : null,
      circleId: input.circleId ? new Types.ObjectId(input.circleId) : null,
      // A circle's live always fits the whole circle; a foroom's starts at
      // the size its moderators set, unless the host picks one.
      capacity: input.circleId ? CIRCLE_MAX : (input.capacity ?? forumRoomSize ?? DEFAULT_CAPACITY),
    });
    // Created up front so the host's empty room isn't tidied away before they connect.
    await rooms()
      .createRoom({ name: String(room._id), emptyTimeout: 5 * 60, maxParticipants: MAX_CAPACITY + 20 })
      .catch((e) => logger.warn({ err: e }, "livekit createRoom failed"));
    // Everyone else in the circle hears that it's on.
    if (inCircle) {
      const members = await CircleMemberModel.find({ circleId: input.circleId, status: "active", userId: trusted({ $ne: user._id }) }).select("userId").lean();
      for (const m of members) {
        void notify({ userId: m.userId, type: "live_started", actorId: user._id, liveId: room._id, text: `${user.displayName} is live in ${inCircle.circle.name}: ${room.title}` });
      }
    }
    // The host's followers hear it's on, when they could listen in: not for
    // a circle's private live or a members-only room. Capped, newest first.
    if (!inCircle && !membersOnly) void tellFollowers(user._id, user.displayName, room);
    const [card] = await serialize([room], new Map(), req.userId!);
    res.status(201).json({ room: { ...card, manages: true }, join: await joinFor(room, user) });
  }),
);

async function tellFollowers(hostId: Types.ObjectId, hostName: string, room: LiveRoomDoc) {
  try {
    const follows = await FollowModel.find({ followeeId: hostId }).sort({ createdAt: -1 }).limit(FOLLOWER_NOTIFY_CAP).select("followerId").lean();
    for (const f of follows) {
      void notify({ userId: f.followerId, type: "live_started", actorId: hostId, liveId: room._id, text: `${hostName} is live: ${room.title}` });
    }
  } catch (err) {
    logger.warn({ err }, "couldn't tell followers about a live");
  }
}

/* ---------------------------------------------------------------- one ---- */

async function visibleRoom(req: Request) {
  const room = await loadLive(req.params.id);
  if (await isBlockedEitherWay(req.userId!, String(room.hostId))) throw notFound("That room has ended.");
  if (room.forumId && room.channelId) await placeFor(String(room.forumId), String(room.channelId), req.userId!, false);
  if (room.circleId) await circleFor(String(room.circleId), req.userId!, false);
  return room;
}

liveRouter.get(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    await adult(req.userId!);
    const room = await visibleRoom(req);
    const [card] = await serialize([room], await counts([String(room._id)]), req.userId!);
    res.json({ room: card });
  }),
);

liveRouter.post(
  "/:id/join",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const user = await adult(req.userId!);
    const room = await visibleRoom(req);
    if (room.removedIds.some((r) => String(r) === req.userId)) throw forbidden("The host removed you from this room.");
    const now = await counts([String(room._id)]);
    const manages = await runs(room, req.userId!);
    // Full: only the host, speakers, moderators and anyone already inside (reconnecting) get in.
    const listening = now?.get(String(room._id)) ?? 0;
    if (!manages && roleOf(room, req.userId!) === "listener" && listening >= (room.capacity ?? DEFAULT_CAPACITY)) {
      const inside = await rooms()
        .getParticipant(String(room._id), req.userId!)
        .then(() => true, () => false);
      if (!inside) {
        throw new HttpError(409, "This room is full.", "live_full", {
          capacity: room.capacity ?? DEFAULT_CAPACITY,
          asked: room.seatRequests.some((r) => String(r.userId) === req.userId),
        });
      }
    }
    const [card] = await serialize([room], now, req.userId!);
    // Foroom moderators and circle admins get the host's controls too.
    res.json({ room: { ...card, manages }, join: await joinFor(room, user) });
  }),
);

liveRouter.post(
  "/:id/hand",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const { up } = z.object({ up: z.boolean() }).parse(req.body);
    const room = await visibleRoom(req);
    if (roleOf(room, req.userId!) !== "listener") throw badRequest("You're already on stage.");
    await rooms()
      .updateParticipant(String(room._id), req.userId!, { attributes: { hand: up ? String(Date.now()) : "" } })
      .catch(() => {
        throw badRequest("Join the room first.");
      });
    res.status(204).end();
  }),
);

liveRouter.post(
  "/:id/speakers",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const input = z.object({ userId: z.string(), speaker: z.boolean() }).parse(req.body);
    const target = String(oid(input.userId, "user"));
    const room = await visibleRoom(req);
    const isHost = String(room.hostId) === req.userId;
    // Anyone can step down themselves; only the host moves other people.
    if (!isHost && !(target === req.userId && !input.speaker)) throw forbidden("Only the host can do that.");
    if (target === String(room.hostId)) throw badRequest("The host is always on stage.");
    if (input.speaker) {
      const user = await UserModel.findById(target).select("birthYear").lean();
      if (!user?.birthYear || isMinor(user)) throw badRequest("They can't speak in live rooms.");
      if (room.speakerIds.length >= 12) throw badRequest("The stage is full (12 speakers).");
    }
    await LiveRoomModel.updateOne(
      { _id: room._id },
      input.speaker ? { $addToSet: { speakerIds: new Types.ObjectId(target) } } : { $pull: { speakerIds: new Types.ObjectId(target) } },
    );
    await applyRole(room, target, input.speaker ? "speaker" : "listener");
    res.status(204).end();
  }),
);

liveRouter.post(
  "/:id/remove",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const target = oid(userId, "user");
    const room = await visibleRoom(req);
    if (!(await runs(room, req.userId!))) throw forbidden("Only the host can do that.");
    if (String(target) === req.userId) throw badRequest("End the room instead.");
    if (String(target) === String(room.hostId)) throw badRequest("End the room instead.");
    await LiveRoomModel.updateOne({ _id: room._id }, { $addToSet: { removedIds: target }, $pull: { speakerIds: target } });
    await rooms()
      .removeParticipant(String(room._id), String(target))
      .catch(() => undefined);
    res.status(204).end();
  }),
);

/**
 * POST /live/:id/mute { userId } → 204: the people running the room turn
 * someone's mic off (a cough, a dog, a noisy street). Like muting on a call:
 * they can turn it back on themselves; to stop them speaking, move them to
 * listeners. They get a "muted" data message so the app can say who did it.
 */
liveRouter.post(
  "/:id/mute",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const target = String(oid(userId, "user"));
    const room = await visibleRoom(req);
    if (!(await runs(room, req.userId!))) throw forbidden("Only the host can do that.");
    if (target === req.userId) throw badRequest("Use your own mic button.");
    const participant = await rooms()
      .getParticipant(String(room._id), target)
      .catch(() => null);
    if (!participant) throw notFound("They're not in the room right now.");
    const mics = participant.tracks.filter((t) => t.source === TrackSource.MICROPHONE && !t.muted);
    await Promise.all(mics.map((t) => rooms().mutePublishedTrack(String(room._id), target, t.sid, true)));
    if (mics.length) await broadcast(room, "muted", { by: req.userId }, [target]);
    res.status(204).end();
  }),
);

liveRouter.post(
  "/:id/end",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const room = await loadLive(req.params.id);
    if (!(await runs(room, req.userId!))) throw forbidden("Only the host can end the room.");
    await endRoom(room);
    res.status(204).end();
  }),
);

/* --------------------------------------------------------- capacity ---- */

/** POST /live/:id/seat: the room is full; ask the people running it to make room. */
liveRouter.post(
  "/:id/seat",
  seatLimit,
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const user = await adult(req.userId!);
    const room = await visibleRoom(req);
    if (room.removedIds.some((r) => String(r) === req.userId)) throw forbidden("The host removed you from this room.");
    if (room.seatRequests.some((r) => String(r.userId) === req.userId)) return res.status(204).end();
    if (room.seatRequests.length >= 500) throw badRequest("Lots of people are waiting already. Try again in a bit.");
    const added = await LiveRoomModel.updateOne(
      { _id: room._id, "seatRequests.userId": trusted({ $ne: user._id }) },
      { $push: { seatRequests: { userId: user._id, at: new Date() } } },
    );
    if (added.modifiedCount) {
      const managers = await managersOf(room);
      const text = `${user.displayName} wants a seat in “${room.title}”. It's full at ${room.capacity ?? DEFAULT_CAPACITY}.`;
      for (const id of managers) void notify({ userId: id, type: "live_seat", actorId: user._id, liveId: room._id, text });
      await broadcast(room, "seat", { name: user.displayName, waiting: room.seatRequests.length + 1 }, managers);
    }
    res.status(204).end();
  }),
);

/** POST /live/:id/capacity { capacity }: the host or a moderator changes how many fit. Raising it lets everyone who asked know. */
liveRouter.post(
  "/:id/capacity",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const { capacity } = z.object({ capacity: z.number().int().min(10).max(MAX_CAPACITY) }).parse(req.body);
    const room = await loadLive(req.params.id);
    if (!(await runs(room, req.userId!))) throw forbidden("Only the host and moderators can change that.");
    if (room.circleId) throw badRequest("A circle's live already fits everyone in the circle.");
    const raised = capacity > (room.capacity ?? DEFAULT_CAPACITY);
    const waiting = raised ? room.seatRequests.map((r) => r.userId) : [];
    await LiveRoomModel.updateOne({ _id: room._id }, { $set: raised ? { capacity, seatRequests: [] } : { capacity } });
    for (const id of waiting) {
      void notify({ userId: id, type: "live_seat", actorId: req.userId!, liveId: room._id, text: `There's room now in “${room.title}”. Tap to join.` });
    }
    await broadcast(room, "capacity", { capacity, waiting: raised ? 0 : room.seatRequests.length });
    res.json({ capacity });
  }),
);

/* ---------------------------------------------------- chat and reacts ---- */

/** Sends a data message to everyone in the room. Best effort: a dropped reaction is fine. */
async function broadcast(room: LiveRoomDoc, topic: "chat" | "react" | "chat_removed" | "seat" | "capacity" | "muted", payload: unknown, to?: string[]) {
  await rooms()
    .sendData(String(room._id), new TextEncoder().encode(JSON.stringify(payload)), DataPacket_Kind.RELIABLE, { topic, ...(to ? { destinationIdentities: to } : {}) })
    .catch((e) => logger.warn({ err: e }, "livekit sendData failed"));
}

function chatLine(m: { _id: unknown; body: string; createdAt: Date }, author: UserDoc) {
  return { id: String(m._id), body: m.body, at: m.createdAt.toISOString(), author: publicUser(author) };
}

liveRouter.get(
  "/:id/chat",
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    await adult(req.userId!);
    const room = await visibleRoom(req);
    const blocks = await BlockModel.find({ $or: [{ blockerId: req.userId }, { blockedId: req.userId }] }).lean();
    const hidden = blocks.map((b) => (String(b.blockerId) === req.userId ? b.blockedId : b.blockerId));
    const rows = await LiveMessageModel.find({
      roomId: room._id,
      status: "live",
      ...(hidden.length ? { authorId: trusted({ $nin: hidden }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(50)
      .lean();
    const authors = await UserModel.find({ _id: trusted({ $in: [...new Set(rows.map((r) => String(r.authorId)))].map((id) => new Types.ObjectId(id)) }) });
    const byId = new Map(authors.map((a) => [String(a._id), a]));
    res.json({
      messages: rows
        .reverse()
        .flatMap((r) => {
          const a = byId.get(String(r.authorId));
          return a ? [chatLine(r, a)] : [];
        }),
    });
  }),
);

liveRouter.post(
  "/:id/chat",
  chatLimit,
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const { body } = z.object({ body: z.string().trim().min(1).max(300) }).parse(req.body);
    const user = await adult(req.userId!);
    const room = await visibleRoom(req);
    if (room.removedIds.some((r) => String(r) === req.userId)) throw forbidden("The host removed you from this room.");
    const check = await screen(body, { kind: "comment", authorId: req.userId!, youthAudience: false });
    const message = await LiveMessageModel.create({ roomId: room._id, authorId: user._id, body, status: check.status });
    const line = chatLine(message, user);
    // A held line is only refused to the room; the author is told it didn't go out.
    if (check.status === "held") throw badRequest("That message can't be sent here.");
    await broadcast(room, "chat", line);
    res.status(201).json({ message: line });
  }),
);

liveRouter.post(
  "/:id/react",
  reactLimit,
  requireAuth,
  handler(async (req, res) => {
    assertConfigured();
    const { emoji } = z.object({ emoji: z.enum(LIVE_REACTIONS) }).parse(req.body);
    const room = await visibleRoom(req);
    if (room.removedIds.some((r) => String(r) === req.userId)) throw forbidden("The host removed you from this room.");
    await broadcast(room, "react", { userId: req.userId, emoji });
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------ reports ---- */

registerTarget("live_room", {
  snapshot: async (id) => {
    const r = await LiveRoomModel.findById(id).select("hostId title topic").lean();
    return r ? { authorId: r.hostId, text: [r.topic, r.title].filter(Boolean).join("\n") } : null;
  },
  // Taking a room down ends it for everyone.
  setStatus: async (id, status) => {
    if (status === "live") return;
    const room = await LiveRoomModel.findById(id);
    if (room && room.status === "live") await endRoom(room);
  },
});

registerTarget("live_message", {
  snapshot: async (id) => {
    const m = await LiveMessageModel.findById(id).select("authorId body").lean();
    return m ? { authorId: m.authorId, text: m.body } : null;
  },
  setStatus: async (id, status) => {
    const m = await LiveMessageModel.findOneAndUpdate({ _id: id }, { $set: { status } }).lean();
    if (!m || status === "live") return;
    const room = await LiveRoomModel.findById(m.roomId);
    if (room?.status === "live") await broadcast(room, "chat_removed", { id: String(id) });
  },
});
