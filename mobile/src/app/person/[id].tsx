import { BubbleChatIcon, UserAdd01Icon, UserCheck01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { SpacesStrip } from "@/components/spaces-strip";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { SayHiSheet } from "@/components/say-hi-sheet";
import { errorText, useToast } from "@/components/toast";
import { useOpenRoom } from "@/api/social";
import { useProfileById, useToggleFollow } from "@/api/users";
import type { ApiAuthor } from "@/api/types";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

/**
 * A person at a glance, as a sheet you can pull up: who they are, follow (or
 * follow back), message, and the forums they're in. Following back someone
 * who follows you makes you friends, and we suggest saying hi.
 */
export default function PersonSheet() {
  // `layers`: how many sheets are stacked over the circle or room this was
  // opened from (this one, plus circle settings if it's open). A page opened
  // from here goes on top of the circle or room itself, so those sheets are
  // put away first, or it would sit underneath them. Back then returns to the
  // circle or room.
  const { id, layers } = useLocalSearchParams<{ id: string; layers?: string }>();
  const go = (href: Href) => {
    const n = Number(layers) || 0;
    if (n > 0) router.dismiss(n);
    router.push(href);
  };
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const profile = useProfileById(id);
  const follow = useToggleFollow();
  const open = useOpenRoom();
  const [sayHi, setSayHi] = useState<ApiAuthor | null>(null);
  const p = profile.data;

  if (!p) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={pin.muted} />
      </View>
    );
  }

  const following = Boolean(p.viewer?.isFollowing);
  const followsYou = Boolean(p.viewer?.followsYou);
  const isMe = Boolean(p.viewer?.isMe);
  const followLabel = following ? "following" : followsYou ? "follow back" : "follow";

  function toggleFollow() {
    if (!p) return;
    Haptics.selectionAsync().catch(() => undefined);
    const becomingFriends = !following && followsYou;
    follow.mutate(
      { userId: p.id, handle: p.handle, on: !following },
      {
        onSuccess: () => {
          void profile.refetch();
          if (becomingFriends) setSayHi(p);
        },
        onError: (e) => toast({ title: "Couldn't update", detail: errorText(e), tone: "error" }),
      },
    );
  }

  function message() {
    if (!p) return;
    open.mutate(p.id, {
      onSuccess: ({ room }) => go({ pathname: "/rooms/[id]", params: { id: room.id, name: p.displayName } } as unknown as Href),
      onError: (e) => toast({ title: "Can't message them", detail: errorText(e), tone: "error" }),
    });
  }

  return (
    <ScrollView style={{ backgroundColor: pin.card }} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.head}>
        <PinAvatar name={p.displayName} color={p.avatarColor} url={p.avatarUrl} size={96} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={2} style={styles.name}>
            {p.displayName}
          </Text>
          <Text numberOfLines={1} style={styles.handle}>
            @{p.handle}
          </Text>
          <Text style={styles.counts}>
            <Text style={styles.strong}>{formatCount(p.counts.followers)}</Text> followers
            {typeof p.counts.friends === "number" ? (
              <>
                {"  •  "}
                <Text style={styles.strong}>{formatCount(p.counts.friends)}</Text> friends
              </>
            ) : null}
          </Text>
          {followsYou && !following && !isMe ? <Text style={styles.followsYou}>follows you</Text> : null}
        </View>
      </View>

      {p.bio ? <Text style={styles.bio}>{p.bio}</Text> : null}

      {isMe ? null : (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={followLabel}
            disabled={follow.isPending}
            onPress={toggleFollow}
            style={({ pressed }) => [styles.action, following ? styles.actionQuiet : styles.actionMain, pressed && { opacity: 0.85 }]}
          >
            <Icon icon={following ? UserCheck01Icon : UserAdd01Icon} size={18} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.actionText}>{followLabel}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Message ${p.displayName}`}
            disabled={open.isPending}
            onPress={message}
            style={({ pressed }) => [styles.action, styles.actionQuiet, pressed && { opacity: 0.85 }]}
          >
            <Icon icon={BubbleChatIcon} size={18} color="#FFFFFF" strokeWidth={1.9} />
            <Text style={styles.actionText}>message</Text>
          </Pressable>
        </View>
      )}

      <View style={{ marginHorizontal: -20 }}>
        <SpacesStrip profile={p} isMe={isMe} title="forooms & circles" />
      </View>

      <View style={styles.links}>
        <Pressable accessibilityRole="link" onPress={() => go({ pathname: "/member/[id]", params: { id: p.id } })} hitSlop={6}>
          <Text style={styles.link}>see their posts</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => Share.share({ message: `${p.displayName} on forooms: ${WEB}/@${p.handle}` }).catch(() => undefined)}
          hitSlop={6}
        >
          <Text style={styles.link}>share profile</Text>
        </Pressable>
      </View>

      <SayHiSheet person={sayHi} onClose={() => setSayHi(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: pin.card, minHeight: 280 },
  body: { padding: 20, gap: 16 },
  head: { flexDirection: "row", gap: 16, alignItems: "center" },
  name: { color: pin.text, fontSize: 22, fontWeight: "800" },
  handle: { color: pin.text, fontSize: 15 },
  counts: { color: pin.muted, fontSize: 14 },
  strong: { color: pin.text, fontWeight: "800" },
  followsYou: { alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: "hidden", color: "#2A1406", backgroundColor: "#FFB48A", fontSize: 12, fontWeight: "800" },
  bio: { color: "#D8D8D2", fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1, flexDirection: "row", gap: 8, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  actionMain: { backgroundColor: ORANGE },
  actionQuiet: { backgroundColor: "#1C1C1C" },
  actionText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", lineHeight: 20 },
  section: { color: pin.muted, fontSize: 14, fontWeight: "700", marginTop: 4 },
  forumName: { color: pin.text, fontSize: 13, fontWeight: "700" },
  links: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  link: { color: pin.text, fontSize: 15, fontWeight: "600", textDecorationLine: "underline" },
});
