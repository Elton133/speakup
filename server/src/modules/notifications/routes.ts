import { Router } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { describe, webPushOn } from "../../lib/notify.ts";
import { NotificationModel, PushTokenModel, WebPushModel } from "../../models/notification.ts";
import { env } from "../../config/env.ts";
import { UserModel, publicUser } from "../../models/user.ts";

/**
 *   GET    /notifications?cursor=            → { notifications, nextCursor, unread }
 *   POST   /notifications/read { ids? }      → 204   (no ids: mark all read)
 *   DELETE /notifications/:id                → 204   (one of yours)
 *   DELETE /notifications                    → 204   (clear all of yours)
 *   GET    /notifications/preferences        → { push, likes, replies, follows, community, messages, daily,
 *                                                 quietHours: { on, start, end, tz } }
 *     Each switch only decides whether that kind may push; every kind still
 *     lands in the list and the bell. `messages` covers DMs and circle chats.
 *   PATCH  /notifications/preferences {...}  → { ...preferences }
 *   POST   /notifications/push-token { token, platform } → 204
 *   DELETE /notifications/push-token { token }           → 204   (sign-out on this device)
 *   GET    /notifications/web-push/key                   → { publicKey }  (null: web push off)
 *   POST   /notifications/web-push { endpoint, keys }    → 204   (this browser)
 *   DELETE /notifications/web-push { endpoint }          → 204
 *
 * Each notification: { id, type, text, actors: ApiAuthor[], actorCount,
 *   postId, forumId, channelId, liveId, read, createdAt }. `text` is the ready-made
 *   line ("Ada and 3 others liked your post") so app and web agree on wording.
 */
export const notificationsRouter = Router();

notificationsRouter.get(
  "/",
  requireAuth,
  handler(async (req, res) => {
    const { cursor, limit } = z
      .object({
        cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional(),
        limit: z.coerce.number().int().min(1).max(50).default(30),
      })
      .parse(req.query);
    const rows = await NotificationModel.find({
      userId: req.userId,
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    const actorIds = [...new Set(page.flatMap((n) => n.actorIds.map(String)))];
    const actors = await UserModel.find({ _id: trusted({ $in: actorIds.map((id) => new Types.ObjectId(id)) }) });
    const byId = new Map(actors.map((u) => [String(u._id), publicUser(u)]));
    const unread = await NotificationModel.countDocuments({ userId: req.userId, readAt: null });

    res.json({
      notifications: await Promise.all(
        page.map(async (n) => ({
          id: String(n._id),
          type: n.type,
          text: await describe(n),
          actors: n.actorIds.map((id) => byId.get(String(id))).filter(Boolean),
          actorCount: n.actorCount,
          postId: n.postId ? String(n.postId) : null,
          forumId: n.forumId ? String(n.forumId) : null,
          channelId: n.channelId ? String(n.channelId) : null,
          liveId: n.liveId ? String(n.liveId) : null,
          read: Boolean(n.readAt),
          createdAt: (n.updatedAt ?? n.createdAt).toISOString(),
        })),
      ),
      nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null,
      unread,
    });
  }),
);

notificationsRouter.post(
  "/read",
  requireAuth,
  handler(async (req, res) => {
    const { ids } = z
      .object({ ids: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).max(200).optional() })
      .parse(req.body ?? {});
    await NotificationModel.updateMany(
      {
        userId: req.userId,
        readAt: null,
        ...(ids ? { _id: trusted({ $in: ids.map((id) => new Types.ObjectId(id)) }) } : {}),
      },
      { $set: { readAt: new Date() } },
      // updatedAt is when it last happened (shown as its time); reading it
      // isn't a new event.
      { timestamps: false },
    );
    res.status(204).end();
  }),
);

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "A time like 22:00.");
const timeZone = z
  .string()
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone.");

const prefsSchema = z
  .object({
    push: z.boolean(),
    likes: z.boolean(),
    replies: z.boolean(),
    follows: z.boolean(),
    community: z.boolean(),
    messages: z.boolean(),
    daily: z.boolean(),
    quietHours: z.object({ on: z.boolean(), start: hhmm, end: hhmm, tz: timeZone }).partial(),
  })
  .partial();

function prefsOf(u: { notify?: Record<string, unknown> | null } | null) {
  const n = (u?.notify ?? {}) as Record<string, boolean | undefined>;
  const q = ((u?.notify ?? {}) as { quietHours?: { on?: boolean; start?: string; end?: string; tz?: string } }).quietHours ?? {};
  return {
    quietHours: { on: Boolean(q.on), start: q.start ?? "22:00", end: q.end ?? "07:00", tz: q.tz ?? "UTC" },
    push: n.push !== false,
    likes: n.likes !== false,
    replies: n.replies !== false,
    follows: n.follows !== false,
    community: n.community !== false,
    messages: n.messages !== false,
    daily: n.daily !== false,
  };
}

notificationsRouter.get(
  "/preferences",
  requireAuth,
  handler(async (req, res) => {
    res.json(prefsOf(await UserModel.findById(req.userId).select("notify").lean()));
  }),
);

notificationsRouter.patch(
  "/preferences",
  requireAuth,
  handler(async (req, res) => {
    const { quietHours, ...input } = prefsSchema.parse(req.body);
    const set: Record<string, unknown> = Object.fromEntries(Object.entries(input).map(([k, v]) => [`notify.${k}`, v]));
    for (const [k, v] of Object.entries(quietHours ?? {})) if (v !== undefined) set[`notify.quietHours.${k}`] = v;
    const user = await UserModel.findByIdAndUpdate(req.userId, { $set: set }, { returnDocument: "after" })
      .select("notify")
      .lean();
    res.json(prefsOf(user));
  }),
);

notificationsRouter.post(
  "/push-token",
  requireAuth,
  handler(async (req, res) => {
    const { token, platform } = z
      .object({ token: z.string().min(10).max(200), platform: z.enum(["ios", "android", "web"]).default("ios") })
      .parse(req.body);
    // A token moves with the device: if someone else signed in here before,
    // it now belongs to this account.
    await PushTokenModel.updateOne(
      { token },
      { $set: { userId: req.userId, platform, lastSeenAt: new Date() } },
      { upsert: true },
    );
    res.status(204).end();
  }),
);

/* ----------------------------------------------------------- web push ---- */

const webPushSchema = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "Push endpoints are https."),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

/** The public half of the VAPID pair, so the website can subscribe. Null when web push is off. */
notificationsRouter.get("/web-push/key", (_req, res) => {
  res.json({ publicKey: webPushOn ? env.VAPID_PUBLIC_KEY : null });
});

notificationsRouter.post(
  "/web-push",
  requireAuth,
  handler(async (req, res) => {
    const sub = webPushSchema.parse(req.body);
    // A browser moves with whoever signs in on it.
    await WebPushModel.updateOne(
      { endpoint: sub.endpoint },
      { $set: { userId: req.userId, keys: sub.keys, userAgent: (req.get("user-agent") ?? "").slice(0, 200), lastSeenAt: new Date() } },
      { upsert: true },
    );
    res.status(204).end();
  }),
);

notificationsRouter.delete(
  "/web-push",
  requireAuth,
  handler(async (req, res) => {
    const { endpoint } = z.object({ endpoint: z.string().max(1000) }).parse(req.body);
    await WebPushModel.deleteOne({ endpoint, userId: req.userId });
    res.status(204).end();
  }),
);

notificationsRouter.delete(
  "/push-token",
  requireAuth,
  handler(async (req, res) => {
    const { token } = z.object({ token: z.string().min(10).max(200) }).parse(req.body);
    await PushTokenModel.deleteOne({ token, userId: req.userId });
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------ clearing ---- */

/** DELETE /notifications → 204: clears all of yours. */
notificationsRouter.delete(
  "/",
  requireAuth,
  handler(async (req, res) => {
    await NotificationModel.deleteMany({ userId: req.userId });
    res.status(204).end();
  }),
);

/** DELETE /notifications/:id → 204: one of yours (gone already is fine). */
notificationsRouter.delete(
  "/:id",
  requireAuth,
  handler(async (req, res, next) => {
    const id = req.params.id;
    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) return next();
    await NotificationModel.deleteOne({ _id: new Types.ObjectId(id), userId: req.userId });
    res.status(204).end();
  }),
);
