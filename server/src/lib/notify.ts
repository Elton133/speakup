import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import * as webpush from "web-push";
import { Types, trusted } from "mongoose";
import { env } from "../config/env.ts";
import { NotificationModel, PushTokenModel, WebPushModel, type NotificationType } from "../models/notification.ts";
import { UserModel, isMinor } from "../models/user.ts";
import { isBlockedEitherWay } from "../models/block.ts";
import { RoomModel } from "../models/room.ts";
import { CircleMemberModel } from "../models/circle.ts";
import { ForumMemberModel } from "../models/forum.ts";
import { emitTo } from "./realtime.ts";
import { enqueue, registerJob } from "./jobs.ts";
import { logger } from "./logger.ts";
import { bump } from "./activity.ts";
import { inQuietHours } from "./quiet-hours.ts";

/**
 * The one way anything tells a person something. Decides, in order:
 *
 *   1. Should it exist at all? Not for your own actions, not from someone
 *      blocked either way. (A kind you switched off still lands in the
 *      activity list and the bell; the switches only stop the push.)
 *   2. Group or add? Likes, reactions and follows on the same thing fold into
 *      one unread row instead of piling up.
 *   3. Push or not? Never for a kind you switched off, never for a DM, circle
 *      or foroom you muted (no chime either), never during your quiet hours. Only for kinds that merit interrupting someone, only the
 *      first of a group (then at 5, 25, 100), and for under-18s only direct
 *      replies, mentions and invites — never likes. No streak nagging, no
 *      "you're missing out". The app should be worth opening, not hard to put
 *      down.
 *
 * Never throws: a failed notification must not fail the action behind it.
 */

const GROUPED = new Set<NotificationType>(["like", "reaction", "follow", "circle_message", "room_message", "forum_join"]);
/** Which of the person's switches decides whether a kind may push. */
const PREF: Partial<Record<NotificationType, "likes" | "replies" | "follows" | "community" | "messages" | "daily">> = {
  like: "likes",
  reaction: "likes",
  reply: "replies",
  mention: "replies",
  follow: "follows",
  forum_invite: "community",
  circle_invite: "community",
  circle_message: "messages",
  room_message: "messages",
  forum_role: "community",
  channel_update: "community",
  forum_join: "community",
  live_started: "community",
  live_seat: "community",
  daily: "daily",
};
/** Kinds that may push at all. */
const PUSHABLE = new Set<NotificationType>(["like", "reply", "mention", "follow", "forum_invite", "circle_invite", "circle_message", "room_message", "forum_role", "channel_update", "daily", "moderation", "forum_join", "live_started", "live_seat"]);
/** For under-18s, only these. */
const MINOR_PUSHABLE = new Set<NotificationType>(["reply", "mention", "forum_invite", "circle_invite", "room_message", "moderation", "daily"]);
const MILESTONES = new Set([1, 5, 25, 100, 500]);

/** Kinds aimed at you personally: they get through a muted foroom. */
const PERSONAL = new Set<NotificationType>(["reply", "mention", "moderation", "forum_role"]);

/** Did this person mute the DM, circle or foroom this is about? */
async function mutedFor(userId: string, type: NotificationType, conversationId: string | null, forumId: string | null) {
  if (forumId && Types.ObjectId.isValid(forumId) && !PERSONAL.has(type)) {
    if (await ForumMemberModel.exists({ forumId, userId, muted: true })) return true;
  }
  if (!conversationId || !Types.ObjectId.isValid(conversationId)) return false;
  if (type === "room_message") return Boolean(await RoomModel.exists({ _id: conversationId, mutedBy: new Types.ObjectId(userId) }));
  if (type === "circle_message") return Boolean(await CircleMemberModel.exists({ circleId: conversationId, userId, muted: true }));
  return false;
}

export type NotifyInput = {
  userId: string | Types.ObjectId;
  type: NotificationType;
  actorId?: string | Types.ObjectId | null;
  postId?: string | Types.ObjectId | null;
  forumId?: string | Types.ObjectId | null;
  channelId?: string | Types.ObjectId | null;
  liveId?: string | Types.ObjectId | null;
  /** Required for system/moderation; optional context otherwise (e.g. a reply's first line). */
  text?: string;
};

export async function notify(input: NotifyInput): Promise<void> {
  try {
    const userId = String(input.userId);
    const actorId = input.actorId ? String(input.actorId) : null;
    if (actorId && actorId === userId) return;
    if (actorId && (await isBlockedEitherWay(userId, actorId))) return;

    const user = await UserModel.findOne({ _id: userId, deletedAt: null }).select("notify birthYear").lean();
    if (!user) return;
    const pref = PREF[input.type];
    const switchedOff = Boolean(pref && (user.notify as Record<string, unknown> | undefined)?.[pref] === false);
    // Lives are for adults: under-18s never hear about one.
    const minor = isMinor(user);
    if (minor && (input.type === "live_started" || input.type === "live_seat")) return;

    const subjectKey = input.postId
      ? `post:${input.postId}`
      : input.channelId
        ? `channel:${input.channelId}`
        : input.forumId
          ? `forum:${input.forumId}`
          : null;

    let row;
    if (GROUPED.has(input.type)) {
      row = await NotificationModel.findOneAndUpdate(
        { userId, type: input.type, subjectKey, readAt: null },
        {
          // Everything that says where it leads: a DM or circle row without
          // its channelId can't open the conversation. channelId and liveId
          // are $set, not only set on insert, so an unread row made before
          // they were stored picks them up with its next message.
          $setOnInsert: { postId: input.postId ?? null, forumId: input.forumId ?? null, text: input.text ?? "" },
          $set: { channelId: input.channelId ?? null, liveId: input.liveId ?? null },
          ...(actorId ? { $push: { actorIds: { $each: [new Types.ObjectId(actorId)], $position: 0, $slice: 3 } } } : {}),
          $inc: { actorCount: 1 },
          $currentDate: { updatedAt: true },
        },
        { upsert: true, returnDocument: "after" },
      );
    } else {
      row = await NotificationModel.create({
        userId,
        type: input.type,
        subjectKey,
        postId: input.postId ?? null,
        forumId: input.forumId ?? null,
        channelId: input.channelId ?? null,
        liveId: input.liveId ?? null,
        actorIds: actorId ? [actorId] : [],
        actorCount: actorId ? 1 : 0,
        text: input.text ?? "",
      });
    }

    // A muted DM, circle or foroom still counts as unread, but never buzzes or chimes.
    const muted = await mutedFor(userId, input.type, input.channelId ? String(input.channelId) : null, input.forumId ? String(input.forumId) : null);

    // The app plays its in-app chime from this, and stays quiet for the chat
    // you already have open (channelId), the live you're in (liveId), or a
    // conversation you muted (quiet).
    emitTo(`user:${userId}`, "notification", {
      id: String(row._id),
      type: input.type,
      channelId: input.channelId ? String(input.channelId) : null,
      liveId: input.liveId ? String(input.liveId) : null,
      quiet: muted,
    });

    const mayPush =
      !switchedOff &&
      !muted &&
      !inQuietHours(user.notify?.quietHours) &&
      user.notify?.push !== false &&
      PUSHABLE.has(input.type) &&
      (!minor || MINOR_PUSHABLE.has(input.type)) &&
      (!GROUPED.has(input.type) || MILESTONES.has(row.actorCount));
    if (mayPush) await enqueue("push", { userId, notificationId: String(row._id) });
  } catch (err) {
    logger.warn({ err, type: input.type }, "notification not created");
  }
}

/* ------------------------------------------------------------------ push ---- */

const expo = new Expo(env.EXPO_ACCESS_TOKEN ? { accessToken: env.EXPO_ACCESS_TOKEN } : {});

/**
 * Web push is on when a valid VAPID pair is configured. A bad pair switches
 * it off with a log line instead of stopping the server.
 */
export const webPushOn = (() => {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return false;
  try {
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    return true;
  } catch (err) {
    logger.error({ err: (err as Error).message }, "web push is off: the VAPID keys are not valid");
    return false;
  }
})();

type Target = {
  type: string;
  postId?: Types.ObjectId | null;
  forumId?: Types.ObjectId | null;
  channelId?: Types.ObjectId | null;
  liveId?: Types.ObjectId | null;
};

/**
 * A broadcast channel's update or a comment on one. Those rows carry the
 * channel in channelId and neither a post nor a foroom (a foroom room's reply
 * carries its forumId too).
 */
export function isBroadcast(n: Target) {
  return Boolean(n.channelId) && !n.postId && !n.forumId && (n.type === "channel_update" || n.type === "reply");
}

/**
 * Where tapping a notification takes you on the website. The app has its own
 * copy of these rules (services/notification-routing.tsx).
 */
export function linkFor(n: Target, actorHandle?: string | null) {
  if (n.type === "moderation") return "/settings/standing";
  if (n.liveId) return `/live/${n.liveId}`;
  if (n.postId) return `/post/${n.postId}`;
  if (n.type === "room_message") return n.channelId ? `/rooms/${n.channelId}` : "/rooms";
  if (n.type === "circle_message" || n.type === "circle_invite") return n.channelId ? `/circles/${n.channelId}` : "/circles";
  // No channel page on the website yet.
  if (isBroadcast(n)) return n.channelId ? `/channels/${n.channelId}` : "/activity";
  if (n.forumId) return `/forums/${n.forumId}`;
  if (n.type === "follow" && actorHandle) return `/@${actorHandle}`;
  if (n.type === "daily") return "/today";
  return "/activity";
}

/** The words on the lock screen. Short, plain, never guilt. */
export async function describe(n: { type: string; actorIds: Types.ObjectId[]; actorCount: number; text: string }) {
  const actors = await UserModel.find({ _id: trusted({ $in: n.actorIds.slice(0, 1) }) })
    .select("displayName")
    .lean();
  const who = actors[0]?.displayName ?? "Someone";
  const others = n.actorCount > 1 ? ` and ${n.actorCount - 1} other${n.actorCount === 2 ? "" : "s"}` : "";
  switch (n.type) {
    case "like":
      return `${who}${others} liked your post`;
    case "reaction":
      return `${who}${others} reacted to your post`;
    case "follow":
      return `${who}${others} followed you`;
    case "reply":
      return n.text ? `${who} replied: ${n.text}` : `${who} replied to you`;
    case "mention":
      return n.text ? `${who} mentioned you: ${n.text}` : `${who} mentioned you`;
    case "forum_invite":
      return n.text || `${who} invited you to a forum`;
    case "circle_invite":
      return n.text || `${who} invited you to a circle`;
    case "circle_message":
      return n.text || `New messages in a circle`;
    case "room_message":
      return `${who} sent you a message`;
    case "forum_role":
      return n.text || "Your role in a forum changed";
    case "channel_update":
      return n.text || "A channel you follow posted an update";
    case "forum_join":
      return `${who}${others} joined ${n.text || "your foroom"}`;
    case "live_started":
      return n.text || `${who} is live`;
    case "daily":
      return n.text ? `Today's question: ${n.text}` : "Today's question is up";
    default:
      return n.text || "You have a new notification";
  }
}

registerJob<{ userId: string; notificationId: string }>("push", async ({ userId, notificationId }) => {
  const [tokens, browsers, n] = await Promise.all([
    PushTokenModel.find({ userId }).lean(),
    webPushOn ? WebPushModel.find({ userId }).lean() : Promise.resolve([]),
    NotificationModel.findById(notificationId).lean(),
  ]);
  if (!n || (tokens.length === 0 && browsers.length === 0)) return;
  const body = await describe(n);
  // The first actor: a follow opens their profile.
  const actorId = n.actorIds[0] ? String(n.actorIds[0]) : null;
  const actorHandle =
    n.type === "follow" && actorId ? ((await UserModel.findById(actorId).select("handleDisplay").lean())?.handleDisplay ?? null) : null;
  const unread = await NotificationModel.countDocuments({ userId, readAt: null });

  // Browsers. The tag makes a grouped notification ("Ada and 3 others liked
  // your post") replace the earlier one instead of stacking up.
  if (browsers.length) {
    const payload = JSON.stringify({
      title: "Forooms",
      body: body.slice(0, 180),
      // Tagged so the website can count opens (see modules/metrics).
      url: `${linkFor(n, actorHandle)}?via=push`,
      tag: n.subjectKey ? `${n.type}:${n.subjectKey}` : `n:${notificationId}`,
      unread,
    });
    bump("push_sent_web", browsers.length);
    const urgent = n.type === "room_message" || n.type === "reply" || n.type === "mention";
    await Promise.all(
      browsers.map((b) =>
        webpush
          .sendNotification({ endpoint: b.endpoint, keys: { p256dh: b.keys?.p256dh ?? "", auth: b.keys?.auth ?? "" } }, payload, { TTL: 24 * 3600, urgency: urgent ? "high" : "normal" })
          .catch(async (err: { statusCode?: number }) => {
            // 404/410: the browser unsubscribed or the subscription expired.
            if (err.statusCode === 404 || err.statusCode === 410) await WebPushModel.deleteOne({ endpoint: b.endpoint });
            else logger.warn({ status: err.statusCode }, "web push not delivered");
          }),
      ),
    );
  }
  if (tokens.length === 0) return;

  const messages: ExpoPushMessage[] = tokens
    .filter((t) => Expo.isExpoPushToken(t.token))
    .map((t) => ({
      to: t.token,
      body: body.slice(0, 180),
      sound: "default",
      badge: unread,
      data: {
        notificationId,
        type: n.type,
        postId: n.postId ? String(n.postId) : null,
        forumId: n.forumId ? String(n.forumId) : null,
        channelId: n.channelId ? String(n.channelId) : null,
        liveId: n.liveId ? String(n.liveId) : null,
        actorId,
      },
    }));

  bump("push_sent_phone", messages.length);
  for (const chunk of expo.chunkPushNotifications(messages)) {
    const tickets = await expo.sendPushNotificationsAsync(chunk);
    // A device that uninstalled the app: stop sending to it.
    await Promise.all(
      tickets.map((ticket, i) =>
        ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered"
          ? PushTokenModel.deleteOne({ token: (chunk[i]!.to as string) })
          : null,
      ),
    );
  }
});
