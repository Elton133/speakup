import {
  ArrowRight01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PostActionsSheet } from "@/components/home-sheets";
import { Icon } from "@/components/icon";
import { FillButton, HeaderIcon, PinAvatar, PinHeader, SectionTitle } from "@/components/pin-ui";
import { useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { flattenPages, useExplore } from "@/api/posts";
import { useProfile, useToggleFollow } from "@/api/users";
import type { ApiAuthor, ApiPost } from "@/api/types";
import { people } from "@/data/mock-social";
import { relativeTime } from "@/lib/format";
import { pin, tileColorFor } from "@/theme/pin";

/**
 * Direct messages have no backend yet, so the Messages section still reads
 * the same mock conversations as the thread screen (`messages/[id]`). Activity
 * and Updates are real: they come from the explore feed and the follow API.
 */
const MOCK_PREVIEWS = [
  { text: "That question stayed with me. Thank you.", time: "2h" },
  { text: "We're meeting at 7:30, come through.", time: "1d" },
  { text: "I saved the verse you shared.", time: "3d" },
  { text: "This is the kind of honesty we need.", time: "1w" },
];

function Suggestion({ author, since }: { author: ApiAuthor; since: string }) {
  const profile = useProfile(author.handle);
  const follow = useToggleFollow();
  const following = Boolean(profile.data?.viewer?.isFollowing);

  return (
    <View style={styles.activity}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={author.displayName}
        onPress={() => router.push({ pathname: "/member/[id]", params: { id: author.id } })}
      >
        <PinAvatar name={author.displayName} color={author.avatarColor} url={author.avatarUrl} size={48} />
      </Pressable>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={styles.activityTop}>
          <Text style={styles.activityText}>
            You may know <Text style={{ fontWeight: "600" }}>{author.displayName}</Text>
          </Text>
          <Text style={styles.time}>{since}</Text>
        </View>
        <FillButton
          label={following ? "Following" : "Follow"}
          style={{ alignSelf: "flex-start", height: 36 }}
          onPress={() =>
            follow.mutate({ userId: author.id, handle: author.handle, on: !following })
          }
        />
      </View>
    </View>
  );
}

function UpdateRow({ post, onMore }: { post: ApiPost; onMore: () => void }) {
  const photo = post.media.find((m) => m.kind === "photo");
  const color = tileColorFor(post.id);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
      style={({ pressed }) => [styles.update, pressed && { opacity: 0.7 }]}
    >
      {photo ? (
        <Image source={{ uri: photo.url }} alt="" contentFit="cover" style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: color.bg, padding: 5 }]}>
          <Text numberOfLines={4} maxFontSizeMultiplier={1} style={{ color: color.fg, fontSize: 7, fontWeight: "700" }}>
            {post.body}
          </Text>
        </View>
      )}
      <Text numberOfLines={1} style={styles.updateTitle}>
        {post.body}
      </Text>
      <View style={styles.updateSide}>
        <Text style={styles.time}>{relativeTime(post.createdAt)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={10} onPress={onMore}>
          <Icon icon={MoreHorizontalIcon} size={20} color={pin.text} strokeWidth={2.6} />
        </Pressable>
      </View>
    </Pressable>
  );
}

export default function InboxScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const explore = useExplore();
  const posts = flattenPages(explore.data);
  const [allMessages, setAllMessages] = useState(false);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);

  const others = useMemo(() => posts.filter((p) => p.author && p.author.id !== user?.id), [posts, user?.id]);
  const suggestion = others[0]?.author ?? null;
  const updates = others.slice(0, 6);
  const conversations = allMessages ? people : people.slice(0, 2);

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader
        title="Inbox"
        right={
          <HeaderIcon
            icon={PencilEdit02Icon}
            label="New message"
            onPress={() => toast({ title: "New messages are coming soon." })}
          />
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {suggestion ? (
          <>
            <SectionTitle>Activity</SectionTitle>
            <Suggestion author={suggestion} since={relativeTime(others[0].createdAt)} />
          </>
        ) : null}

        <SectionTitle
          right={
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => setAllMessages((v) => !v)}
              style={styles.seeAll}
            >
              <Text style={styles.seeAllLabel}>{allMessages ? "Show less" : "See all"}</Text>
              <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={1.8} />
            </Pressable>
          }
        >
          Messages
        </SectionTitle>
        {conversations.map((person, i) => (
          <Pressable
            key={person.id}
            accessibilityRole="button"
            accessibilityLabel={`Conversation with ${person.name}`}
            onPress={() => router.push({ pathname: "/messages/[id]", params: { id: person.id } })}
            style={({ pressed }) => [styles.conversation, pressed && { opacity: 0.7 }]}
          >
            <PinAvatar name={person.name} color={person.color} size={48} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.convName}>
                {person.name}
              </Text>
              <Text numberOfLines={1} style={styles.convPreview}>
                {MOCK_PREVIEWS[i % MOCK_PREVIEWS.length].text}
              </Text>
            </View>
            <Text style={[styles.time, { alignSelf: "flex-start", marginTop: 4 }]}>
              {MOCK_PREVIEWS[i % MOCK_PREVIEWS.length].time}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Invite your friends"
          onPress={() =>
            Share.share({
              message: "Join me on SpeakUp, a place for honest faith and real questions.",
            }).catch(() => undefined)
          }
          style={({ pressed }) => [styles.conversation, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.inviteTile}>
            <Icon icon={UserAdd01Icon} size={24} color={pin.text} strokeWidth={1.6} />
          </View>
          <Text style={styles.convName}>Invite your friends</Text>
        </Pressable>

        {updates.length ? (
          <>
            <SectionTitle>Updates</SectionTitle>
            {updates.map((post) => (
              <UpdateRow
                key={post.id}
                post={post}
                onMore={() => {
                  setActionsFor(post.id);
                  setActionsOpen(true);
                }}
              />
            ))}
          </>
        ) : null}
      </ScrollView>

      <PostActionsSheet
        post={posts.find((p) => p.id === actionsFor) ?? null}
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  activity: { flexDirection: "row", gap: 14, paddingHorizontal: 16 },
  activityTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  activityText: { flex: 1, color: pin.text, fontSize: 16, lineHeight: 21 },
  time: { color: pin.muted, fontSize: 13 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 6 },
  seeAllLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
  conversation: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  convName: { color: pin.text, fontSize: 16, fontWeight: "500" },
  convPreview: { color: pin.muted, fontSize: 15, marginTop: 2 },
  inviteTile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  update: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  thumb: { width: 48, height: 64, borderRadius: 10, borderCurve: "continuous", overflow: "hidden" },
  updateTitle: { flex: 1, color: pin.text, fontSize: 16, fontWeight: "500" },
  updateSide: { alignItems: "flex-end", justifyContent: "space-between", height: 56 },
});
