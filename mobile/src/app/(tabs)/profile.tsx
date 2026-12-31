import {
  Notification01Icon,
  Bookmark02Icon,
  GridViewIcon,
  PencilEdit02Icon,
  Settings01Icon,
  Share03Icon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { CreateSheet } from "@/components/home-sheets";
import { Icon } from "@/components/icon";
import { PinGrid } from "@/components/pin-grid";
import { Chip, PinAvatar } from "@/components/pin-ui";
import { SegmentSearch } from "@/components/segment-search";
import { EmptyState, ListState } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useAuth } from "@/auth/auth-context";
import { ArtShareSheet, ProfileArtCard, profileLink } from "@/components/art-share";
import { flattenPages, useAuthorPosts, useSavedPosts } from "@/api/posts";
import type { PostKind } from "@/api/types";
import { pin } from "@/theme/pin";
import { buttonLabel } from "@/theme/type";
import { coverOf } from "@/theme/cards";
import { usePullRefresh } from "@/hooks/use-pull-refresh";
import { SpacesStrip } from "@/components/spaces-strip";
import { useMyProfile } from "@/api/users";

type IconType = ComponentProps<typeof Icon>["icon"];

const TABS = ["Posts", "Saved"] as const;
type Tab = (typeof TABS)[number];

const FILTERS: { label: string; kind: PostKind }[] = [
  { label: "Questions", kind: "question" },
  { label: "Polls", kind: "poll" },
  { label: "Voice notes", kind: "voice" },
];

export default function SavedScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("Posts");
  const [searching, setSearching] = useState(false);
  const [sharingProfile, setSharingProfile] = useState(false);
  const [filter, setFilter] = useState<PostKind | null>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const saved = useSavedPosts();
  const mine = useAuthorPosts(user?.handle);
  const active = tab === "Saved" ? saved : mine;
  const pull = usePullRefresh(active.refetch);
  const myProfile = useMyProfile();
  // Changing tab or filter replays the cards' staggered entrance.
  const replaying = useReplay(`${tab}:${filter ?? "all"}`);

  const posts = useMemo(() => {
    const source = tab === "Saved" ? (saved.data ?? []) : flattenPages(mine.data);
    const needle = query.trim().toLowerCase();
    return source.filter(
      (p) =>
        (!filter || p.kind === filter) &&
        (!needle || `${p.body} ${p.topic ?? ""}`.toLowerCase().includes(needle)),
    );
  }, [tab, saved.data, mine.data, filter, query]);

  const counts = myProfile.data?.counts;
  // Filter chips only for the kinds of post that are actually here.
  const present = new Set((tab === "Saved" ? (saved.data ?? []) : flattenPages(mine.data)).map((p) => p.kind));
  const filters = FILTERS.filter((f) => present.has(f.kind));
  const openProfile = () => user && router.push({ pathname: "/member/[id]", params: { id: user.id } });

  const header = (
    <View style={{ paddingTop: insets.top + 8 }}>
      {/* Your card, with activity and settings on it */}
      <View style={styles.banner}>
        <Image source={coverOf({ id: user?.id ?? "me", profileCard: user?.profileCard, coverUrl: user?.coverUrl })} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
        <View style={styles.bannerActions}>
          <GlassIcon icon={Notification01Icon} label="Activity" onPress={() => router.push("/notifications")} />
          <GlassIcon icon={Settings01Icon} label="Settings" onPress={() => router.push("/settings")} />
        </View>
      </View>

      {/* Who you are */}
      <View style={styles.hero}>
        <Pressable accessibilityRole="button" accessibilityLabel="View your profile" onPress={openProfile} style={styles.avatarRing}>
          <PinAvatar name={user?.displayName ?? ""} color={user?.avatarColor ?? "#2F7A1F"} url={user?.avatarUrl} size={84} />
          {user?.vibe ? (
            <View style={styles.vibe}>
              <Text maxFontSizeMultiplier={1} style={{ fontSize: 16 }}>
                {user.vibe}
              </Text>
            </View>
          ) : null}
        </Pressable>
        <Text numberOfLines={1} style={styles.name}>
          {user?.displayName}
        </Text>
        <Text numberOfLines={1} style={styles.handle}>
          @{user?.handle}
          {user?.pronouns ? `  ·  ${user.pronouns}` : ""}
        </Text>

        <View style={styles.stats}>
          <Stat value={counts?.posts} label="posts" onPress={openProfile} />
          <View style={styles.statRule} />
          <Stat value={counts?.followers} label="followers" onPress={() => router.push({ pathname: "/connections", params: { tab: "followers" } } as never)} />
          <View style={styles.statRule} />
          <Stat value={counts?.following} label="following" onPress={() => router.push({ pathname: "/connections", params: { tab: "following" } } as never)} />
        </View>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/edit-profile")} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}>
            <Text style={styles.primaryText}>edit profile</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share profile"
            onPress={() => setSharingProfile(true)}
            style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.8 }]}
          >
            <Icon icon={Share03Icon} size={18} color={pin.text} strokeWidth={1.9} />
            <Text style={styles.secondaryText}>share</Text>
          </Pressable>
        </View>
      </View>

      {/* Your forooms and circles */}
      <View style={{ paddingTop: 6, paddingBottom: 10 }}>
        <SpacesStrip profile={myProfile.data} isMe title="your forooms & circles" />
      </View>

      {/* Posts | Saved, with search one tap away: the magnifier stretches into the field. */}
      <SegmentSearch
        options={TABS.map((t) => ({ key: t, label: t.toLowerCase() }))}
        value={tab}
        onChange={setTab}
        searching={searching}
        onSearching={setSearching}
        query={query}
        onQuery={setQuery}
        placeholder={tab === "Saved" ? "search your saved posts" : "search your posts"}
      />

      {filters.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <SpringChip icon={GridViewIcon} active={filter === null} onPress={() => setFilter(null)} />
          {filters.map((f) => (
            <SpringChip key={f.kind} label={f.label} active={filter === f.kind} onPress={() => setFilter(filter === f.kind ? null : f.kind)} />
          ))}
        </ScrollView>
      ) : (
        <View style={{ height: 12 }} />
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        columns={3}
        posts={replaying ? NO_POSTS : posts}
        header={header}
        bottomInset={TAB_BAR_SPACE + insets.bottom}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        empty={
          <ListState
            isLoading={active.isPending}
            error={active.error}
            onRetry={active.refetch}
            empty={
              replaying ? (
                <View style={{ height: 240 }} />
              ) : tab === "Saved" ? (
                <View style={{ flex: 1 }}>
                  <FloatingIcon icon={Bookmark02Icon} />
                  <EmptyState
                    title={query || filter ? "No saved posts match" : "Nothing saved yet"}
                    detail="Tap ••• on any post and choose Save to keep it here."
                  />
                </View>
              ) : (
                <View style={{ flex: 1 }}>
                  <FloatingIcon icon={PencilEdit02Icon} />
                  <EmptyState
                    title={query || filter ? "None of your posts match" : "You haven't posted yet"}
                    detail="Your posts show up here, except anonymous ones."
                    actionLabel="Create a post"
                    onAction={() => setCreating(true)}
                  />
                </View>
              )
            }
          />
        }
      />
      <CreateSheet visible={creating} onClose={() => setCreating(false)} />
      {user ? (
        <ArtShareSheet
          visible={sharingProfile}
          onClose={() => setSharingProfile(false)}
          title="share your profile"
          card={<ProfileArtCard person={user} />}
          link={profileLink(user.handle)}
          message="Find me on forooms"
        />
      ) : null}
    </View>
  );
}

const NO_POSTS: never[] = [];

/**
 * True for one frame after `key` changes. Emptying the grid for that frame
 * remounts its cards, so their staggered entrance plays again for the new
 * list, without remounting the header (and the search field's focus with it).
 */
function useReplay(key: string) {
  const reduced = useReducedMotion();
  const [seen, setSeen] = useState(key);
  const [hold, setHold] = useState(false);
  if (seen !== key) {
    setSeen(key);
    if (!reduced) setHold(true);
  }
  useEffect(() => {
    if (!hold) return;
    const frame = requestAnimationFrame(() => setHold(false));
    return () => cancelAnimationFrame(frame);
  }, [hold]);
  return hold;
}

/** A count under your name; tap for the list behind it. */
function Stat({ value, label, onPress }: { value: number | undefined; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${value ?? 0} ${label}`} onPress={onPress} style={styles.stat}>
      <Text style={styles.statValue}>{value ?? "–"}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}

/** A round see-through button sitting on the banner. */
function GlassIcon({ icon, label, onPress }: { icon: IconType; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.glass, pressed && { opacity: 0.75 }]}>
      <Icon icon={icon} size={20} color="#FFFFFF" strokeWidth={1.8} />
    </Pressable>
  );
}

/** A filter chip that springs when it becomes the selected one. */
function SpringChip(props: ComponentProps<typeof Chip>) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const was = useRef(props.active);
  useEffect(() => {
    if (props.active && !was.current && !reduced) {
      scale.set(
        withSequence(
          withTiming(0.95, { duration: 80 }),
          withSpring(1, { damping: 26, stiffness: 320, mass: 0.6 }),
        ),
      );
    }
    was.current = props.active;
  }, [props.active, reduced, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={style}>
      <Chip {...props} />
    </Animated.View>
  );
}

/** The empty state's icon, drifting gently up and down. */
function FloatingIcon({ icon }: { icon: IconType }) {
  // Still, on purpose: an empty state shouldn't keep moving.
  return (
    <View style={styles.floating}>
      <Icon icon={icon} size={30} color={pin.text} strokeWidth={1.5} />
    </View>
  );
}

const styles = StyleSheet.create({
  floating: {
    alignSelf: "center",
    width: 68,
    height: 68,
    marginTop: 28,
    marginBottom: -24,
    borderRadius: 24,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  banner: { height: 120, marginHorizontal: 16, borderRadius: 26, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#121212" },
  bannerActions: { position: "absolute", top: 10, right: 10, flexDirection: "row", gap: 8 },
  glass: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.4)" },
  hero: { alignItems: "center", marginTop: -46, paddingHorizontal: 16, gap: 2 },
  avatarRing: { padding: 4, borderRadius: 46, backgroundColor: pin.bg },
  vibe: {
    position: "absolute",
    right: -2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#121212",
    borderWidth: 3,
    borderColor: pin.bg,
  },
  name: { color: pin.text, fontSize: 24, fontFamily: "TitanOne", lineHeight: 30, marginTop: 6 },
  handle: { color: pin.muted, fontSize: 14 },
  stats: { flexDirection: "row", alignItems: "center", marginTop: 14 },
  stat: { alignItems: "center", paddingHorizontal: 18 },
  statValue: { color: pin.text, fontSize: 18, fontWeight: "800" },
  statLabel: { color: pin.muted, fontSize: 12, marginTop: 1 },
  statRule: { width: 1, height: 26, backgroundColor: "#262626" },
  actions: { flexDirection: "row", gap: 10, marginTop: 16, alignSelf: "stretch" },
  primary: { flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  primaryText: { ...buttonLabel, color: "#000000" },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  secondaryText: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  chips: { gap: 6, paddingHorizontal: 8, paddingVertical: 12 },
});
