import { ArrowRight01Icon, BubbleChatIcon, CheckmarkCircle02Icon, MoreHorizontalIcon, Share03Icon, UserAdd01Icon, UserCheck01Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { SpacesStrip } from "@/components/spaces-strip";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { OfficialBadge } from "@/components/official-badge";
import { ArtShareSheet, ProfileArtCard, profileLink } from "@/components/art-share";
import { coverOf } from "@/theme/cards";
import { SayHiSheet } from "@/components/say-hi-sheet";
import { useProfileActions } from "@/components/profile-actions";
import { errorText, useToast } from "@/components/toast";
import { useOpenRoom } from "@/api/social";
import { useProfileById, useToggleFollow } from "@/api/users";
import type { ApiAuthor } from "@/api/types";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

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
  const [sharing, setSharing] = useState(false);
  const p = profile.data;
  // Report or block. A block closes this sheet: they're gone for you now.
  const actions = useProfileActions(p?.viewer?.isMe ? null : p, () => router.back());

  if (!p) {
    // Never a spinner forever: a deleted account, or one that blocked you,
    // says so and offers a way out.
    return (
      <View style={styles.loading}>
        {profile.isError ? (
          <>
            <Text style={styles.gone}>this profile isn&apos;t available</Text>
            <Pressable accessibilityRole="button" onPress={() => router.back()} style={({ pressed }) => [styles.goneBack, pressed && { opacity: 0.8 }]}>
              <Text style={styles.goneBackText}>close</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color={pin.muted} />
        )}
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

  const friendsNow = following && followsYou;

  return (
    <ScrollView style={{ backgroundColor: pin.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      {/* Their card, their photo on its edge, like their profile. */}
      <View style={styles.banner}>
        <Image source={coverOf(p)} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.bannerShade]} />
      </View>
      <View style={styles.body}>
        <View style={styles.head}>
          <View style={styles.avatarRing}>
            <PinAvatar name={p.displayName} color={p.avatarColor} url={p.avatarUrl} size={84} />
            {p.vibe ? (
              <View style={styles.vibe}>
                <Text maxFontSizeMultiplier={1} style={{ fontSize: 15 }}>
                  {p.vibe}
                </Text>
              </View>
            ) : null}
          </View>
          {!isMe ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Share profile" hitSlop={6} onPress={() => setSharing(true)} style={styles.round}>
                <Icon icon={Share03Icon} size={19} color={pin.text} strokeWidth={1.9} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={6} onPress={actions.open} style={styles.round}>
                <Icon icon={MoreHorizontalIcon} size={19} color={pin.text} strokeWidth={1.9} />
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={{ gap: 3 }}>
          <View style={styles.nameRow}>
            <Text numberOfLines={2} style={styles.name}>
              {p.displayName}
            </Text>
            {p.official ? <OfficialBadge size={20} /> : null}
          </View>
          <Text numberOfLines={1} style={styles.handle}>
            @{p.handle}
            {p.pronouns ? `  ·  ${p.pronouns}` : ""}
          </Text>
          {followsYou && !following && !isMe ? (
            <View style={styles.followsYou}>
              <Text style={styles.followsYouText}>follows you</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.stats}>
          <Stat value={p.counts.followers} label="followers" />
          {typeof p.counts.friends === "number" ? <Stat value={p.counts.friends} label="friends" /> : null}
          <Stat value={p.counts.posts} label="posts" />
        </View>

        {p.bio ? <Text style={styles.bio}>{p.bio}</Text> : null}
        {p.location || p.link ? (
          <View style={styles.extras}>
            {p.location ? <Text style={styles.extra}>📍 {p.location}</Text> : null}
            {p.link ? (
              <Pressable accessibilityRole="link" hitSlop={6} onPress={() => WebBrowser.openBrowserAsync(p.link!).catch(() => undefined)}>
                <Text numberOfLines={1} style={[styles.extra, { color: "#FF9A5C", fontWeight: "700" }]}>
                  🔗 {p.link.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {isMe ? null : (
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={followLabel}
              disabled={follow.isPending}
              onPress={toggleFollow}
              style={({ pressed }) => [styles.action, following ? styles.actionQuiet : styles.actionMain, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
            >
              <Icon icon={friendsNow ? CheckmarkCircle02Icon : following ? UserCheck01Icon : UserAdd01Icon} size={18} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.actionText}>{friendsNow ? "friends" : followLabel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Message ${p.displayName}`}
              disabled={open.isPending}
              onPress={message}
              style={({ pressed }) => [styles.action, styles.actionWhite, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
            >
              <Icon icon={BubbleChatIcon} size={18} color="#000000" strokeWidth={1.9} />
              <Text style={[styles.actionText, { color: "#000000" }]}>message</Text>
            </Pressable>
          </View>
        )}

        <View style={{ marginHorizontal: -20 }}>
          <SpacesStrip profile={p} isMe={isMe} title="forooms & circles" />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => go({ pathname: "/member/[id]", params: { id: p.id } })}
          style={({ pressed }) => [styles.full, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.fullText}>see full profile</Text>
          <Icon icon={ArrowRight01Icon} size={18} color={pin.text} strokeWidth={2} />
        </Pressable>
      </View>

      <SayHiSheet person={sayHi} onClose={() => setSayHi(null)} />
      {actions.sheets}
      <ArtShareSheet
        visible={sharing}
        onClose={() => setSharing(false)}
        title={`share ${p.displayName.split(" ")[0]}`}
        card={<ProfileArtCard person={p} />}
        link={profileLink(p.handle)}
        message={`${p.displayName} on forooms`}
      />
    </ScrollView>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{formatCount(value)}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: pin.bg, minHeight: 280 },
  gone: { color: pin.text, fontFamily: "TitanOne", fontSize: 18, lineHeight: 23 },
  goneBack: { height: 44, paddingHorizontal: 22, borderRadius: 22, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  goneBackText: { color: pin.text, fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  banner: { height: 110, overflow: "hidden", backgroundColor: "#121212" },
  bannerShade: { experimental_backgroundImage: "linear-gradient(to bottom, rgba(0,0,0,0) 40%, rgba(0,0,0,0.6) 100%)" },
  body: { paddingHorizontal: 20, gap: 14 },
  head: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: -46 },
  avatarRing: { padding: 4, borderRadius: 46, backgroundColor: pin.bg },
  vibe: { position: "absolute", right: -2, bottom: 2, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 2, borderColor: pin.bg },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1, color: pin.text, fontSize: 24, fontFamily: "TitanOne", lineHeight: 30 },
  handle: { color: pin.muted, fontSize: 14 },
  followsYou: { alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 10, height: 22, justifyContent: "center", borderRadius: 11, backgroundColor: "rgba(236,88,0,0.15)" },
  followsYouText: { color: "#FFB48A", fontSize: 12, fontWeight: "800" },
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 16, backgroundColor: "#121212" },
  statValue: { color: pin.text, fontSize: 18, fontWeight: "800" },
  statLabel: { color: pin.muted, fontSize: 12, marginTop: 1 },
  bio: { color: "#D8D8D2", fontSize: 15, lineHeight: 21 },
  extras: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  extra: { color: pin.text, fontSize: 14 },
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1, flexDirection: "row", gap: 8, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  actionMain: { backgroundColor: ORANGE },
  actionQuiet: { backgroundColor: "#1C1C1C", borderWidth: 1, borderColor: "#262626" },
  actionWhite: { backgroundColor: "#FFFFFF" },
  actionText: { color: "#FFFFFF", fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  full: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 46, borderRadius: 23, backgroundColor: "#121212", marginTop: 4 },
  fullText: { color: pin.text, fontSize: 15, fontWeight: "700" },
});
