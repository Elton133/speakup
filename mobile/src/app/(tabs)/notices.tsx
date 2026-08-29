/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { Comment01Icon, FavouriteIcon, Notification01Icon } from "@hugeicons/core-free-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useMemo } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { loadNotices, markNoticesRead, type Notice } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { relativeTime } from "@/lib/relative-time";
import { radius, spacing, type, useColors, useTheme } from "@/theme";

const ICONS = {
  comment: Comment01Icon,
  like: FavouriteIcon,
  community: Notification01Icon,
} as const;

const TITLES = {
  comment: "New response",
  like: "Your thought is travelling",
  community: "SpeakUp",
} as const;

/**
 * Community announcements arrive from the admin route as a single string,
 * `"${title}: ${message}"` (see app/api/admin/notifications/route.ts), because
 * `notifications` has no title column. Split it back apart so an announcement
 * reads as one, and fall back to the whole string if the shape ever changes.
 */
function splitAnnouncement(notice: Notice) {
  if (notice.kind !== "community") return { heading: TITLES[notice.kind], body: notice.message };
  const at = notice.message.indexOf(": ");
  if (at <= 0 || at > 80) return { heading: TITLES.community, body: notice.message };
  return {
    heading: notice.message.slice(0, at),
    body: notice.message.slice(at + 2),
  };
}

export default function NoticesScreen() {
  const c = useColors();
  const { shadows } = useTheme();
  const queryClient = useQueryClient();
  const notices = useQuery({ queryKey: ["notices"], queryFn: loadNotices });

  const unread = useMemo(
    () => (notices.data || []).filter((n) => !n.is_read).map((n) => n.id),
    [notices.data],
  );

  const markRead = useMutation({
    mutationFn: markNoticesRead,
    // Paint the change immediately; the refetch below reconciles it.
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: ["notices"] });
      const previous = queryClient.getQueryData<Notice[]>(["notices"]);
      queryClient.setQueryData<Notice[]>(["notices"], (old) =>
        (old || []).map((n) => (ids.includes(n.id) ? { ...n, is_read: true } : n)),
      );
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(["notices"], context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notices"] }),
  });

  function openNotice(notice: Notice) {
    if (!notice.is_read) markRead.mutate([notice.id]);
    if (notice.post_id) router.push(`/post/${notice.post_id}` as Href);
  }

  return (
    <ScreenBackground>
      <FlatList<Notice>
        data={notices.data || []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          padding: spacing.md,
          paddingTop: spacing.xl,
          paddingBottom: 120,
          gap: spacing.md,
          flexGrow: notices.data?.length ? 0 : 1,
        }}
        refreshing={notices.isRefetching}
        onRefresh={notices.refetch}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: spacing.md,
              }}
            >
              <Text
                selectable
                style={[type.caption, { color: c.grey, fontWeight: "700", letterSpacing: 1.5 }]}
              >
                NOTICES
              </Text>
              {unread.length ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Mark all ${unread.length} notices as read`}
                  onPress={() => markRead.mutate(unread)}
                  hitSlop={8}
                  style={({ pressed }) => ({
                    minHeight: 32,
                    justifyContent: "center",
                    paddingHorizontal: 12,
                    borderRadius: radius.full,
                    backgroundColor: c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.line,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text style={[type.caption, { color: c.ink, fontWeight: "700" }]}>
                    Mark all read
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text selectable style={[type.display, { color: c.ink }]}>
              {unread.length ? `${unread.length} waiting.` : "Stay in the conversation."}
            </Text>
          </View>
        }
        ListEmptyComponent={
          notices.isLoading ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator color={c.ink} />
            </View>
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: spacing.md,
                padding: spacing.xl,
              }}
            >
              <Image
                alt=""
                source={require("@/assets/illustrations/notices-light-3d.png")}
                contentFit="contain"
                style={{ width: 190, height: 190 }}
              />
              <Text
                selectable
                style={{ color: c.ink, fontSize: 23, fontWeight: "700", textAlign: "center" }}
              >
                {notices.error ? "Notices could not be reached." : "Nothing stirring yet."}
              </Text>
              <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
                {notices.error instanceof Error
                  ? notices.error.message
                  : "When someone responds to your thoughts, you will hear about it here."}
              </Text>
              {notices.error ? (
                <Pressable onPress={() => notices.refetch()} hitSlop={8}>
                  <Text style={{ color: c.signal, fontWeight: "700" }}>Try again</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          const unreadRow = !item.is_read;
          const openable = Boolean(item.post_id);
          return (
            <Pressable
              accessibilityRole={openable ? "button" : "text"}
              accessibilityLabel={`${TITLES[item.kind]}. ${item.message}`}
              accessibilityHint={openable ? "Opens the conversation" : undefined}
              onPress={() => openNotice(item)}
              style={({ pressed }) => ({
                backgroundColor: unreadRow ? c.noticeHighlight : c.white,
                borderRadius: radius.lg,
                borderCurve: "continuous",
                padding: spacing.lg,
                flexDirection: "row",
                gap: spacing.md,
                borderWidth: 1,
                borderColor: c.line,
                boxShadow: shadows.card,
                opacity: pressed && openable ? 0.75 : 1,
              })}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: radius.full,
                  backgroundColor: c.fill,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon icon={ICONS[item.kind]} color={c.onFill} />
              </View>
              <View style={{ flex: 1, gap: spacing.xs }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: spacing.sm,
                  }}
                >
                  <View
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}
                  >
                    <Text
                      selectable
                      numberOfLines={1}
                      style={{ color: c.ink, fontWeight: unreadRow ? "800" : "600" }}
                    >
                      {splitAnnouncement(item).heading}
                    </Text>
                    {item.kind === "community" ? (
                      <Text
                        style={{
                          color: c.grey,
                          fontSize: 10,
                          fontWeight: "700",
                          letterSpacing: 0.5,
                        }}
                      >
                        SPEAKUP
                      </Text>
                    ) : null}
                    {unreadRow ? (
                      <View
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: radius.full,
                          backgroundColor: c.signal,
                        }}
                      />
                    ) : null}
                  </View>
                  <Text style={[type.caption, { color: c.grey }]}>
                    {relativeTime(item.created_at)}
                  </Text>
                </View>
                <Text selectable style={[type.body, { color: c.charcoal }]}>
                  {splitAnnouncement(item).body}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </ScreenBackground>
  );
}
