import { randomBytes } from "node:crypto";
import { Router } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import rateLimit from "../../lib/rate-limit.ts";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { screen, screenAfterPublish } from "../../lib/safety.ts";
import { notify } from "../../lib/notify.ts";
import { emitTo, registerRoomCheck } from "../../lib/realtime.ts";
import { FollowModel } from "../../models/follow.ts";
import { isBlockedEitherWay } from "../../models/block.ts";
import { UserModel, isMinor, publicUser } from "../../models/user.ts";
import { CIRCLE_MAX, CircleMemberModel, CircleMessageModel, CircleModel, type CircleDoc } from "../../models/circle.ts";
import { registerTarget } from "../reports/targets.ts";
import { isOwnMediaUrl } from "../media/routes.ts";
import { mediaPreview, mediaUrl, messageInput, reactionInput, reactionSummary, savedMedia, setReaction, imagesToScreen } from "../../lib/message-media.ts";

/**
 * Circles: small private groups with a chat.
 *
 *   GET    /circles                         → { circles, invites }
 *   POST   /circles { name, description?, memberIds }  → { circle }   (invites go out)
 *   GET    /circles/:id                     → { circle }      (members, invitees; anyone if public)
 *   POST   /circles/:id/join                → { circle }      (public circles: join straight in)
 *   PATCH  /circles/:id { name?, description?, visibility? } → { circle }   (owner or admin)
 *   DELETE /circles/:id                     → 204             (owner)
 *   POST   /circles/:id/invites { userIds } → { invited }     (owner/admins; any member if public)
 *   POST   /circles/:id/accept              → { circle }
 *   POST   /circles/:id/decline             → 204
 *   DELETE /circles/:id/membership          → 204             (leave)
 *   DELETE /circles/:id/members/:userId     → 204             (owner removes anyone; admins remove members)
 *   POST   /circles/:id/members/:userId/role { role } → 204  (owner: admin | member)
 *   POST   /circles/:id/owner { userId }    → 204             (owner hands the circle over; they become an admin)
 *   POST   /circles/:id/mute { muted }      → { muted }       (yours only: no push or chime; unread still shows)
 *   GET    /circles/:id/link                → { code }        (members: the invite link)
 *   POST   /circles/:id/link/reset          → { code }        (owner or admin: old links stop working)
 *   GET    /circles/join/:code              → { circle, member }   (preview an invite link; signed out: name and size only)
 *   POST   /circles/join/:code              → { circle }           (join through it)
 *   GET    /circles/:id/messages?cursor=    → { messages, nextCursor }
 *   POST   /circles/:id/messages { body }   → { message }
 *
 * Who can be invited (checked for every invite):
 *   - a mutual follow — you follow each other;
 *   - neither has blocked the other;
 *   - an adult can never add an under-18. Teens can circle with teens they
 *     mutually follow. (Kids accounts never reach this router: kids guard.)
 * Live updates go to the `circle:<id>` room, members only. Anything that
 * changes the circle itself (name, privacy, people, roles) sends
 * "circle_updated" so open screens refetch it.
 */
export const circlesRouter = Router();

function oid(value: unknown, label = "id") {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(value);
}

/** Tells open circle screens to refetch the circle (its name, people or roles changed). */
function changed(circleId: Types.ObjectId | string) {
  emitTo(`circle:${circleId}`, "circle_updated", { id: String(circleId) });
}

async function liveCircle(id: Types.ObjectId) {
  const circle = await CircleModel.findOne({ _id: id, deletedAt: null });
  if (!circle) throw notFound("That circle doesn't exist.");
  return circle;
}

async function membership(circleId: Types.ObjectId, userId: string) {
  return CircleMemberModel.findOne({ circleId, userId }).lean();
}

/** The owner and admins run the circle. */
async function requireStaff(circleId: Types.ObjectId, userId: string) {
  const m = await membership(circleId, userId);
  if (!m || m.status !== "active" || (m.role !== "owner" && m.role !== "admin")) {
    throw forbidden("Only the circle's owner and admins can do that.");
  }
  return m;
}

const newCode = () => randomBytes(6).toString("base64url");

/** The circle's invite code, made the first time someone asks for it. */
async function inviteCodeOf(circle: CircleDoc) {
  if (circle.inviteCode) return circle.inviteCode;
  circle.inviteCode = newCode();
  await circle.save();
  return circle.inviteCode;
}

/** Members only, everywhere: a circle you're not in doesn't exist for you. */
/**
 * Puts someone in a circle (through its link, or straight in when it's
 * public): the circle's size cap, blocks with its owner, and no mixing of
 * adults with under-18s all apply. Being in already is fine.
 */
async function joinCircle(circle: CircleDoc, userId: string) {
  const existing = await membership(circle._id, userId);
  if (existing?.status === "active") return;
  if (circle.memberCount >= CIRCLE_MAX) throw badRequest(`This circle is full (${CIRCLE_MAX} people).`);
  const ownerId = String(circle.ownerId);
  if (await isBlockedEitherWay(userId, ownerId)) throw forbidden("You can't join this circle.");
  const [me, owner] = await Promise.all([
    UserModel.findById(userId).select("birthYear").lean(),
    UserModel.findById(ownerId).select("birthYear").lean(),
  ]);
  if (me && owner && isMinor(me) !== isMinor(owner)) throw forbidden("Circles can't mix adults with under-18s.");
  await CircleMemberModel.updateOne(
    { circleId: circle._id, userId },
    { $set: { status: "active", lastReadAt: new Date() }, $setOnInsert: { role: "member" } },
    { upsert: true },
  );
  await CircleModel.updateOne({ _id: circle._id }, { $inc: { memberCount: 1 } });
}

async function requireMember(circleId: Types.ObjectId, userId: string) {
  const m = await membership(circleId, userId);
  if (!m || m.status !== "active") throw notFound("That circle doesn't exist.");
  return m;
}

/** Throws with a plain reason when `inviter` may not add `inviteeId`. */
async function assertCanInvite(inviterId: string, inviteeId: string) {
  if (inviterId === inviteeId) throw badRequest("You're already in your circle.");
  const [inviter, invitee] = await Promise.all([
    UserModel.findById(inviterId).select("birthYear").lean(),
    UserModel.findOne({ _id: inviteeId, deletedAt: null }).select("birthYear").lean(),
  ]);
  if (!invitee) throw badRequest("Someone you picked isn't on Forooms any more.");
  if (await isBlockedEitherWay(inviterId, inviteeId)) throw badRequest("You can't add someone you've blocked or who blocked you.");
  if (isMinor(invitee) && inviter && !isMinor(inviter)) {
    throw badRequest("Circles can't mix adults with under-18s.");
  }
  const [a, b] = await Promise.all([
    FollowModel.exists({ followerId: inviterId, followeeId: inviteeId }),
    FollowModel.exists({ followerId: inviteeId, followeeId: inviterId }),
  ]);
  if (!a || !b) throw badRequest("You can only add people who follow you and whom you follow.");
}

async function serializeCircles(circles: CircleDoc[], viewerId: string, withMembers = false) {
  if (!circles.length) return [];
  const ids = circles.map((c) => c._id);
  const [members, mine] = await Promise.all([
    withMembers ? CircleMemberModel.find({ circleId: trusted({ $in: ids }) }).lean() : Promise.resolve([]),
    CircleMemberModel.find({ circleId: trusted({ $in: ids }), userId: viewerId }).lean(),
  ]);
  const users = withMembers
    ? await UserModel.find({ _id: trusted({ $in: members.map((m) => m.userId) }), deletedAt: null })
    : [];
  const userById = new Map(users.map((u) => [String(u._id), publicUser(u)]));
  const myRow = new Map(mine.map((m) => [String(m.circleId), m]));
  return circles.map((c) => {
    const me = myRow.get(String(c._id));
    return {
      id: String(c._id),
      name: c.name,
      description: c.description,
      color: c.color,
      visibility: c.visibility ?? "private",
      memberCount: c.memberCount,
      lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
      viewerRole: me?.status === "active" ? me.role : null,
      muted: Boolean(me?.muted),
      unread: Boolean(c.lastMessageAt && me?.status === "active" && (!me.lastReadAt || c.lastMessageAt > me.lastReadAt)),
      ...(withMembers
        ? {
            members: members
              .filter((m) => String(m.circleId) === String(c._id))
              .map((m) => ({ ...userById.get(String(m.userId)), role: m.role, status: m.status }))
              .filter((m) => m.id),
          }
        : {}),
    };
  });
}

/* --------------------------------------------------------------- lists ---- */

circlesRouter.get(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const rows = await CircleMemberModel.find({ userId: req.userId }).sort({ updatedAt: -1 }).limit(100).lean();
    const circles = await CircleModel.find({ _id: trusted({ $in: rows.map((r) => r.circleId) }), deletedAt: null });
    const active = new Set(rows.filter((r) => r.status === "active").map((r) => String(r.circleId)));
    const sorted = circles.sort((a, b) => (b.lastMessageAt?.getTime() ?? b.createdAt.getTime()) - (a.lastMessageAt?.getTime() ?? a.createdAt.getTime()));
    const base = await serializeCircles(sorted, req.userId!);
    // For the list: a few faces per circle and the latest message, so it
    // shows who's in and what's being said.
    const ids = sorted.map((c) => c._id);
    const [memberRows, latest] = await Promise.all([
      CircleMemberModel.find({ circleId: trusted({ $in: ids }), status: "active" }).sort({ updatedAt: -1 }).select("circleId userId").lean(),
      CircleMessageModel.aggregate<{ _id: Types.ObjectId; authorId: Types.ObjectId; body: string; media: { kind: string } | null; createdAt: Date }>([
        { $match: { circleId: { $in: ids }, deletedAt: null, status: "live" } },
        { $sort: { _id: -1 } },
        { $group: { _id: "$circleId", authorId: { $first: "$authorId" }, body: { $first: "$body" }, media: { $first: "$media" }, createdAt: { $first: "$createdAt" } } },
      ]),
    ]);
    const faceIds = new Map<string, string[]>();
    for (const m of memberRows) {
      const list = faceIds.get(String(m.circleId)) ?? [];
      if (list.length < 4) list.push(String(m.userId));
      faceIds.set(String(m.circleId), list);
    }
    const people = await UserModel.find({
      _id: trusted({ $in: [...new Set([...[...faceIds.values()].flat(), ...latest.map((l) => String(l.authorId))])].map((i) => new Types.ObjectId(i)) }),
      deletedAt: null,
    });
    const personById = new Map(people.map((u) => [String(u._id), publicUser(u)]));
    const latestBy = new Map(latest.map((l) => [String(l._id), l]));
    const serialized = base.map((c) => {
      const l = latestBy.get(c.id);
      const author = l ? personById.get(String(l.authorId)) : undefined;
      return {
        ...c,
        faces: (faceIds.get(c.id) ?? []).map((id) => personById.get(id)).filter(Boolean),
        last: l
          ? { authorId: String(l.authorId), authorName: author?.displayName ?? "Someone", preview: mediaPreview(l.body, l.media).slice(0, 120), at: l.createdAt.toISOString() }
          : null,
      };
    });
    const inviters = rows.filter((r) => r.status === "invited");
    const inviterUsers = await UserModel.find({ _id: trusted({ $in: inviters.map((r) => r.invitedBy).filter(Boolean) }) });
    const inviterById = new Map(inviterUsers.map((u) => [String(u._id), publicUser(u)]));
    res.json({
      circles: serialized.filter((c) => active.has(c.id)),
      invites: serialized
        .filter((c) => !active.has(c.id))
        .map((c) => {
          const row = inviters.find((r) => String(r.circleId) === c.id);
          return { ...c, invitedBy: row?.invitedBy ? (inviterById.get(String(row.invitedBy)) ?? null) : null };
        }),
    });
  }),
);

/* -------------------------------------------------------------- create ---- */

const createLimit = rateLimit({ windowMs: 24 * 3600_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });

circlesRouter.post(
  "/",
  createLimit,
  requireAuth,
  handler(async (req, res) => {
    const input = z
      .object({
        name: z.string().trim().min(1).max(40),
        description: z.string().trim().max(160).default(""),
        memberIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).max(CIRCLE_MAX - 1).default([]),
        visibility: z.enum(["private", "public"]).default("private"),
      })
      .parse(req.body);
    const check = await screen(`${input.name}\n${input.description}`, { kind: "forum", authorId: req.userId!, youthAudience: true });
    if (check.status === "held") throw badRequest("Try a different name or description.");
    const memberIds = [...new Set(input.memberIds)];
    for (const id of memberIds) await assertCanInvite(req.userId!, id);

    const circle = await CircleModel.create({
      name: input.name,
      description: input.description,
      visibility: input.visibility,
      ownerId: req.userId,
      inviteCode: newCode(),
    });
    await CircleMemberModel.create({ circleId: circle._id, userId: req.userId, role: "owner", status: "active" });
    await invite(circle, req.userId!, memberIds);
    const [out] = await serializeCircles([circle], req.userId!, true);
    res.status(201).json({ circle: out });
  }),
);

async function invite(circle: CircleDoc, inviterId: string, userIds: string[]) {
  const invited: string[] = [];
  for (const userId of userIds) {
    const existing = await CircleMemberModel.findOne({ circleId: circle._id, userId }).lean();
    if (existing) continue;
    await CircleMemberModel.create({ circleId: circle._id, userId, invitedBy: inviterId, status: "invited" });
    void notify({ userId, type: "circle_invite", actorId: inviterId, channelId: circle._id, text: `You're invited to the circle “${circle.name}”` });
    invited.push(userId);
  }
  return invited;
}

/**
 * GET /circles/eligible → { people }: who you could add — mutual follows,
 * minus blocks, minus under-18s when you're an adult. Same rules as invites.
 */
circlesRouter.get(
  "/eligible",
  requireAuth,
  handler(async (req, res) => {
    const me = await UserModel.findById(req.userId).select("birthYear").lean();
    const iFollow = await FollowModel.find({ followerId: req.userId }).select("followeeId").lean();
    const mutualRows = await FollowModel.find({
      followerId: trusted({ $in: iFollow.map((f) => f.followeeId) }),
      followeeId: new Types.ObjectId(req.userId),
    })
      .select("followerId")
      .lean();
    const users = await UserModel.find({ _id: trusted({ $in: mutualRows.map((m) => m.followerId) }), deletedAt: null }).limit(200);
    const out = [];
    for (const u of users) {
      if (me && !isMinor(me) && isMinor(u)) continue;
      if (await isBlockedEitherWay(req.userId!, String(u._id))) continue;
      out.push(publicUser(u));
    }
    res.json({ people: out });
  }),
);

/* ------------------------------------------------------------ one circle ---- */

circlesRouter.get(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    const m = await membership(id, req.userId!);
    const circle = await liveCircle(id);
    // Invitees may look at who's inside before accepting; anyone may look
    // into a public circle (who's in it, not the chat) and join.
    const isPublic = circle.visibility === "public";
    if (!m && !(isPublic && !(await isBlockedEitherWay(req.userId!, String(circle.ownerId))))) throw notFound("That circle doesn't exist.");
    const [out] = await serializeCircles([circle], req.userId!, true);
    res.json({ circle: m ? out : { ...out, members: (out?.members ?? []).filter((x) => x.status === "active") } });
  }),
);

circlesRouter.patch(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    await requireStaff(circle._id, req.userId!);
    const input = z
      .object({
        name: z.string().trim().min(1).max(40).optional(),
        description: z.string().trim().max(160).optional(),
        visibility: z.enum(["private", "public"]).optional(),
      })
      .parse(req.body);
    const check = await screen(`${input.name ?? ""}\n${input.description ?? ""}`, { kind: "forum", authorId: req.userId!, youthAudience: true });
    if (check.status === "held") throw badRequest("Try a different name or description.");
    Object.assign(circle, input);
    await circle.save();
    changed(circle._id);
    const [out] = await serializeCircles([circle], req.userId!, true);
    res.json({ circle: out });
  }),
);

circlesRouter.delete(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    if (String(circle.ownerId) !== req.userId) throw forbidden("Only the person who started the circle can delete it.");
    circle.deletedAt = new Date();
    await circle.save();
    await CircleMemberModel.deleteMany({ circleId: circle._id });
    emitTo(`circle:${circle._id}`, "circle_deleted", { id: String(circle._id) });
    res.status(204).end();
  }),
);

circlesRouter.post(
  "/:id/invites",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    // Anyone in a public circle can bring friends in; a private one is up to its owner and admins.
    if (circle.visibility === "public") await requireMember(circle._id, req.userId!);
    else await requireStaff(circle._id, req.userId!);
    const { userIds } = z.object({ userIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).min(1).max(CIRCLE_MAX) }).parse(req.body);
    const current = await CircleMemberModel.countDocuments({ circleId: circle._id });
    if (current + userIds.length > CIRCLE_MAX) throw badRequest(`A circle can have up to ${CIRCLE_MAX} people.`);
    for (const id of userIds) await assertCanInvite(req.userId!, id);
    const invited = await invite(circle, req.userId!, userIds);
    changed(circle._id);
    res.json({ invited });
  }),
);

/** POST /circles/:id/join → { circle }: join a public circle straight from search or its page. */
circlesRouter.post(
  "/:id/join",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    if (circle.visibility !== "public") throw notFound("That circle doesn't exist.");
    await joinCircle(circle, req.userId!);
    changed(circle._id);
    const [out] = await serializeCircles([await liveCircle(circle._id)], req.userId!, true);
    res.json({ circle: out });
  }),
);

circlesRouter.post(
  "/:id/accept",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    const updated = await CircleMemberModel.updateOne(
      { circleId: circle._id, userId: req.userId, status: "invited" },
      { $set: { status: "active", lastReadAt: new Date() } },
    );
    if (!updated.matchedCount) throw notFound("That invitation isn't open any more.");
    await CircleModel.updateOne({ _id: circle._id }, { $inc: { memberCount: 1 } });
    changed(circle._id);
    const [out] = await serializeCircles([await liveCircle(circle._id)], req.userId!, true);
    res.json({ circle: out });
  }),
);

circlesRouter.post(
  "/:id/decline",
  requireAuth,
  handler(async (req, res) => {
    await CircleMemberModel.deleteOne({ circleId: oid(req.params.id), userId: req.userId, status: "invited" });
    res.status(204).end();
  }),
);

circlesRouter.delete(
  "/:id/membership",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    if (String(circle.ownerId) === req.userId) throw badRequest("You own this circle. Hand it over to someone first, or delete it.");
    const removed = await CircleMemberModel.deleteOne({ circleId: circle._id, userId: req.userId, status: "active" });
    if (removed.deletedCount) await CircleModel.updateOne({ _id: circle._id }, { $inc: { memberCount: -1 } });
    changed(circle._id);
    res.status(204).end();
  }),
);

circlesRouter.delete(
  "/:id/members/:userId",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    const me = await requireStaff(circle._id, req.userId!);
    const userId = oid(req.params.userId, "user id");
    if (String(userId) === req.userId) throw badRequest("You can't remove yourself.");
    // Admins can remove members, not the owner or other admins.
    const target = await membership(circle._id, String(userId));
    if (target && target.role !== "member" && me.role !== "owner") throw forbidden("Only the owner can remove an admin.");
    const removed = await CircleMemberModel.findOneAndDelete({ circleId: circle._id, userId }).lean();
    if (removed?.status === "active") await CircleModel.updateOne({ _id: circle._id }, { $inc: { memberCount: -1 } });
    changed(circle._id);
    res.status(204).end();
  }),
);

/** POST /circles/:id/members/:userId/role { role }: the owner makes someone an admin, or not. */
circlesRouter.post(
  "/:id/members/:userId/role",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    if (String(circle.ownerId) !== req.userId) throw forbidden("Only the circle's owner can choose admins.");
    const userId = oid(req.params.userId, "user id");
    const { role } = z.object({ role: z.enum(["admin", "member"]) }).parse(req.body);
    const updated = await CircleMemberModel.updateOne({ circleId: circle._id, userId, status: "active", role: trusted({ $ne: "owner" }) }, { $set: { role } });
    if (!updated.matchedCount) throw notFound("They're not in this circle.");
    changed(circle._id);
    res.status(204).end();
  }),
);

/**
 * POST /circles/:id/owner { userId } → 204: the owner hands the circle to
 * someone in it. They become the owner; the old owner stays on as an admin
 * (and can leave now).
 */
circlesRouter.post(
  "/:id/owner",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    if (String(circle.ownerId) !== req.userId) throw forbidden("Only the circle's owner can hand it over.");
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const target = oid(userId, "user id");
    if (String(target) === req.userId) throw badRequest("It's already yours.");
    const them = await membership(circle._id, String(target));
    if (!them || them.status !== "active") throw notFound("They're not in this circle.");
    if (await isBlockedEitherWay(req.userId!, String(target))) throw forbidden("You can't hand it to them.");
    // Ownership moves only if it's still yours (two taps, two phones).
    const moved = await CircleModel.updateOne({ _id: circle._id, ownerId: new Types.ObjectId(req.userId) }, { $set: { ownerId: target } });
    if (!moved.modifiedCount) throw badRequest("This circle has already been handed over.");
    await CircleMemberModel.updateOne({ circleId: circle._id, userId: target }, { $set: { role: "owner" } });
    await CircleMemberModel.updateOne({ circleId: circle._id, userId: req.userId }, { $set: { role: "admin" } });
    void notify({ userId: target, type: "circle_invite", actorId: req.userId, channelId: circle._id, text: `You're now the owner of “${circle.name}”` });
    changed(circle._id);
    res.status(204).end();
  }),
);

/** POST /circles/:id/mute { muted } → { muted }: only for you; nobody else is told. */
circlesRouter.post(
  "/:id/mute",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    await requireMember(circle._id, req.userId!);
    const { muted } = z.object({ muted: z.boolean() }).parse(req.body);
    await CircleMemberModel.updateOne({ circleId: circle._id, userId: req.userId }, { $set: { muted } });
    res.json({ muted });
  }),
);

/* -------------------------------------------------------- invite links ---- */

circlesRouter.get(
  "/:id/link",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    await requireMember(circle._id, req.userId!);
    res.json({ code: await inviteCodeOf(circle) });
  }),
);

circlesRouter.post(
  "/:id/link/reset",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    await requireStaff(circle._id, req.userId!);
    circle.inviteCode = newCode();
    await circle.save();
    res.json({ code: circle.inviteCode });
  }),
);

async function circleByCode(code: string) {
  const clean = String(code ?? "").trim();
  if (!/^[A-Za-z0-9_-]{4,32}$/.test(clean)) throw notFound("That invite link doesn't work.");
  const circle = await CircleModel.findOne({ inviteCode: clean, deletedAt: null });
  if (!circle) throw notFound("That invite link doesn't work any more.");
  return circle;
}

circlesRouter.get(
  "/join/:code",
  optionalAuth,
  handler(async (req, res) => {
    const circle = await circleByCode(String(req.params.code));
    // Signed out (a link opened in a browser): just enough to say what you'd be joining.
    if (!req.userId) {
      return res.json({
        circle: { id: String(circle._id), name: circle.name, description: circle.description ?? "", visibility: circle.visibility, memberCount: circle.memberCount },
        member: false,
      });
    }
    const m = await membership(circle._id, req.userId!);
    const [out] = await serializeCircles([circle], req.userId!, false);
    res.json({ circle: out, member: m?.status === "active" });
  }),
);

circlesRouter.post(
  "/join/:code",
  requireAuth,
  handler(async (req, res) => {
    const circle = await circleByCode(String(req.params.code));
    await joinCircle(circle, req.userId!);
    changed(circle._id);
    const [out] = await serializeCircles([await liveCircle(circle._id)], req.userId!, true);
    res.json({ circle: out });
  }),
);

/* ------------------------------------------------------------ messages ---- */

circlesRouter.get(
  "/:id/messages",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    await requireMember(id, req.userId!);
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const limit = 40;
    const rows = await CircleMessageModel.find({
      circleId: id,
      deletedAt: null,
      $or: [{ status: "live" }, { authorId: new Types.ObjectId(req.userId), status: "held" }],
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    const users = await UserModel.find({ _id: trusted({ $in: page.map((m) => m.authorId) }) });
    const byId = new Map(users.map((u) => [String(u._id), publicUser(u)]));
    await CircleMemberModel.updateOne({ circleId: id, userId: req.userId }, { $set: { lastReadAt: new Date() } });
    res.json({
      messages: page
        .map((m) => ({ id: String(m._id), circleId: String(id), author: byId.get(String(m.authorId)), body: m.body, media: m.media ?? null, reactions: reactionSummary(m.reactions, req.userId!), createdAt: m.createdAt.toISOString(), held: m.status === "held" }))
        .filter((m) => m.author),
      nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

const messageLimit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

circlesRouter.post(
  "/:id/messages",
  messageLimit,
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    const circle = await liveCircle(id);
    await requireMember(id, req.userId!);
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
    const message = await CircleMessageModel.create({ circleId: id, authorId: req.userId, body, media: saved, status: check.status });
    await check.afterSave("circle_message", message._id);
    const me = await UserModel.findById(req.userId);
    const out = { id: String(message._id), circleId: String(id), author: publicUser(me!), body, media: saved, reactions: [], preview: mediaPreview(body, saved), createdAt: message.createdAt.toISOString(), held: check.status === "held" };
    if (check.status === "live") {
      await CircleModel.updateOne({ _id: id }, { $set: { lastMessageAt: new Date() } });
      emitTo(`circle:${id}`, "circle_message", out);
      // One grouped notification per circle for everyone else.
      const others = await CircleMemberModel.find({ circleId: id, status: "active", userId: trusted({ $ne: new Types.ObjectId(req.userId) }) }).select("userId").lean();
      for (const o of others) void notify({ userId: o.userId, type: "circle_message", actorId: req.userId, channelId: id, text: `New messages in “${circle.name}”` });
    }
    res.status(201).json({ message: out, moderation: { status: check.status, crisis: check.crisis } });
  }),
);

/** A tapback on a circle message. One per person; null removes yours. */
/**
 * DELETE /circles/:id/messages/:messageId → 204: your own message, or any
 * message if you run the circle. Everyone in it sees it go.
 */
circlesRouter.delete(
  "/:id/messages/:messageId",
  requireAuth,
  handler(async (req, res) => {
    const circle = await liveCircle(oid(req.params.id));
    const me = await membership(circle._id, req.userId!);
    if (!me || me.status !== "active") throw forbidden("You're not in this circle.");
    const message = await CircleMessageModel.findOne({ _id: oid(req.params.messageId, "message id"), circleId: circle._id, deletedAt: null });
    if (!message) throw notFound("That message is already gone.");
    const staff = me.role === "owner" || me.role === "admin";
    if (String(message.authorId) !== req.userId && !staff) throw forbidden("You can only delete your own messages.");
    message.deletedAt = new Date();
    await message.save();
    emitTo(`circle:${circle._id}`, "circle_message_deleted", { id: String(message._id) });
    res.status(204).end();
  }),
);

circlesRouter.post(
  "/:id/messages/:messageId/reaction",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    await requireMember(id, req.userId!);
    const messageId = oid(req.params.messageId);
    const { emoji } = reactionInput.parse(req.body);
    const exists = await CircleMessageModel.exists({ _id: messageId, circleId: id, deletedAt: null, status: "live" });
    if (!exists) throw notFound("Message not found");
    await setReaction(CircleMessageModel, messageId, req.userId!, emoji);
    const m = await CircleMessageModel.findById(messageId).select("reactions").lean();
    emitTo(`circle:${id}`, "circle_reaction", { id: String(messageId) });
    res.json({ reactions: reactionSummary(m?.reactions, req.userId!) });
  }),
);

/* -------------------------------------------- live room and moderation ---- */

registerRoomCheck("circle:", async (userId, room) => {
  const id = room.slice("circle:".length);
  if (!Types.ObjectId.isValid(id)) return false;
  return Boolean(await CircleMemberModel.exists({ circleId: id, userId, status: "active" }));
});

registerTarget("circle_message", {
  snapshot: async (id) => {
    const m = await CircleMessageModel.findOne({ _id: id }).select("authorId body").lean();
    return m ? { authorId: m.authorId, text: m.body } : null;
  },
  setStatus: async (id, status) => {
    const m = await CircleMessageModel.findOneAndUpdate({ _id: id }, { $set: { status } }).lean();
    if (m && status !== "live") emitTo(`circle:${m.circleId}`, "circle_message_deleted", { id: String(id) });
  },
});
