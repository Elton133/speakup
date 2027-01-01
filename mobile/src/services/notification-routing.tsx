import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { useEffect } from "react";
import { api } from "@/lib/api-client";
import { registerForPushNotificationsAsync } from "@/services/notifications";
import { syncTodayWidget } from "@/widgets/sync-today";

// A push that arrives while the app is open still shows as a banner, like
// any other app. (Without this, iOS keeps it silent while Forooms is in front.)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    // Android only shows the drop-down banner when it may play a sound.
    shouldPlaySound: process.env.EXPO_OS === "android",
    shouldSetBadge: false,
  }),
});

/**
 * Tapping a push notification opens what it is about, and the open is counted
 * for the team's growth numbers ("push_phone"). Covers both a tap while the
 * app is running and a tap that launched it (the documented expo-router
 * pattern for SDK 57). The launching tap is cleared once handled, so it is
 * not acted on again at the next launch.
 *
 * The server sends `{ type, postId, forumId, channelId, liveId, actorId }` in
 * the data. Older rows may lack channelId or actorId; those fall back to the list.
 */
type PushData = {
  type?: string;
  postId?: string | null;
  forumId?: string | null;
  channelId?: string | null;
  liveId?: string | null;
  actorId?: string | null;
};

/**
 * Where a notification leads in the app. The activity list uses the same
 * rules (app/notifications.tsx); the website's are linkFor() on the server.
 */
export function notificationDestination(data: PushData): Href | null {
  const { type, postId, forumId, channelId, liveId, actorId } = data;
  // Strikes and takedowns: your account standing explains them.
  if (type === "moderation") return "/account-standing";
  // The morning nudge opens today's question.
  if (type === "daily") return "/today-light";
  // A circle going live, or a seat opening up in a full room.
  if (liveId) return { pathname: "/live/[id]", params: { id: liveId } };
  if (postId) return { pathname: "/post/[id]", params: { id: postId } };
  // DMs and circles carry their own id in channelId.
  if (type === "room_message") return channelId ? { pathname: "/rooms/[id]", params: { id: channelId } } : "/rooms";
  if (type === "circle_message" || type === "circle_invite") {
    return channelId ? { pathname: "/circles/[id]", params: { id: channelId } } : "/circles";
  }
  if (forumId && channelId) return { pathname: "/forum/[id]/channel/[channelId]", params: { id: forumId, channelId } };
  if (forumId) return { pathname: "/forum/[id]", params: { id: forumId } };
  // A broadcast channel's update, or a comment on one of yours.
  if (channelId && (type === "channel_update" || type === "reply")) return { pathname: "/channel/[id]", params: { id: channelId } };
  if (type === "follow" && actorId) return { pathname: "/member/[id]", params: { id: actorId } };
  return null;
}

function open(notification: Notifications.Notification) {
  const data = (notification.request.content.data ?? {}) as PushData;
  void api("/metrics/arrival", { method: "POST", data: { via: "push_phone" } }).catch(() => undefined);
  router.push(notificationDestination(data) ?? "/notifications");
}

/** Mounted only for signed-in accounts that can reach the main app. */
export function NotificationRouting() {
  // Keeps this phone registered for push. Only when permission was already
  // given (onboarding or Settings asks for it); it never pops the prompt here.
  useEffect(() => {
    // The home-screen widget gets today's question and the next fortnight's.
    void syncTodayWidget();
    Notifications.getPermissionsAsync()
      .then((p) => (p.granted ? registerForPushNotificationsAsync() : null))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (cancelled || !response?.notification) return;
        if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
        open(response.notification);
        void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      })
      .catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      open(response.notification);
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);
  return null;
}
