import {
  Notification01Icon,
  Bookmark02Icon,
  Cancel01Icon,
  Search01Icon,
  GridViewIcon,
  PencilEdit02Icon,
  Settings01Icon,
  Share03Icon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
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
import { EmptyState, ListState } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useAuth } from "@/auth/auth-context";
import { shareProfile } from "@/lib/share-profile";
import { flattenPages, useAuthorPosts, useSavedPosts } from "@/api/posts";
import type { PostKind } from "@/api/types";
import { pin } from "@/theme/pin";
import { cardById, cardFor } from "@/theme/cards";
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

  const card = cardById(user?.profileCard) ?? cardFor({ id: user?.id ?? "me" });
  const counts = myProfile.data?.counts;
  // Filter chips only for the kinds of post that are actually here.
  const present = new Set((tab === "Saved" ? (saved.data ?? []) : flattenPages(mine.data)).map((p) => p.kind));
  const filters = FILTERS.filter((f) => present.has(f.kind));
  const openProfile = () => user && router.push({ pathname: "/member/[id]", params: { id: user.id } });

  const header = (
    <View style={{ paddingTop: insets.top + 8 }}>
      {/* Your card, with activity and settings on it */}
      <View style={styles.banner}>
        <Image source={card.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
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
            onPress={() => user && shareProfile(user.handle)}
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
        tab={tab}
        onTab={setTab}
        searching={searching}
        onSearching={(on) => {
          if (!on) setQuery("");
          setSearching(on);
        }}
        query={query}
        onQuery={setQuery}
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

/** Posts | Saved as a pill switch; the white pill slides to the chosen side. */
function Segment({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const reduced = useReducedMotion();
  const [frames, setFrames] = useState<Partial<Record<Tab, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    const f = frames[tab];
    if (!f) return;
    if (!placed.current || reduced) {
      placed.current = true;
      x.set(f.x);
      width.set(f.width);
      return;
    }
    x.set(withSpring(f.x, { damping: 26, stiffness: 300, mass: 0.8 }));
    width.set(withSpring(f.width, { damping: 26, stiffness: 300, mass: 0.8 }));
  }, [tab, frames, reduced, x, width]);
  const pill = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: x.get() }] }));

  return (
    <View style={styles.segment} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[styles.segmentPill, pill]} />
      {TABS.map((item) => {
        const on = item === tab;
        return (
          <Pressable
            key={item}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) Haptics.selectionAsync().catch(() => undefined);
              onChange(item);
            }}
            onLayout={(e) => {
              const { x: left, width: w } = e.nativeEvent.layout;
              setFrames((cur) => (cur[item]?.x === left && cur[item]?.width === w ? cur : { ...cur, [item]: { x: left, width: w } }));
            }}
            style={styles.segmentItem}
          >
            <Text style={[styles.segmentText, on && { color: "#000000" }]}>{item.toLowerCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const BOX = 44;

/** The switch and the search button share a row; opening search stretches the button into the field. */
function SegmentSearch({
  tab,
  onTab,
  searching,
  onSearching,
  query,
  onQuery,
}: {
  tab: Tab;
  onTab: (tab: Tab) => void;
  searching: boolean;
  onSearching: (on: boolean) => void;
  query: string;
  onQuery: (q: string) => void;
}) {
  const reduced = useReducedMotion();
  const [row, setRow] = useState(0);
  const p = useSharedValue(searching ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? (searching ? 1 : 0) : withTiming(searching ? 1 : 0, { duration: 300, easing: Easing.out(Easing.cubic) }));
  }, [searching, reduced, p]);
  const segment = useAnimatedStyle(() => ({ opacity: 1 - p.get(), transform: [{ scale: 0.96 + 0.04 * (1 - p.get()) }] }));
  const box = useAnimatedStyle(() => ({ width: BOX + Math.max(0, row - BOX) * p.get() }));

  return (
    <View style={styles.segmentRow} onLayout={(e) => setRow(e.nativeEvent.layout.width - 32)}>
      <Animated.View style={segment} pointerEvents={searching ? "none" : "auto"}>
        <Segment tab={tab} onChange={onTab} />
      </Animated.View>
      <Animated.View style={[styles.morph, box]}>
        {searching ? (
          <TextInput
            value={query}
            onChangeText={onQuery}
            autoFocus
            placeholder={tab === "Saved" ? "search your saved posts" : "search your posts"}
            placeholderTextColor={pin.muted}
            keyboardAppearance="dark"
            selectionColor="#EC5800"
            returnKeyType="search"
            style={styles.morphInput}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={searching ? "Close search" : "Search your posts"}
          hitSlop={6}
          onPress={() => {
            Haptics.selectionAsync().catch(() => undefined);
            onSearching(!searching);
          }}
          style={styles.morphButton}
        >
          <Icon icon={searching ? Cancel01Icon : Search01Icon} size={19} color={pin.text} strokeWidth={1.9} />
        </Pressable>
      </Animated.View>
    </View>
  );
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
  primaryText: { color: "#000000", fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  secondaryText: { color: pin.text, fontSize: 15, fontWeight: "700" },
  segmentRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 6, minHeight: BOX + 6 },
  segment: { flexDirection: "row", padding: 3, borderRadius: 22, backgroundColor: "#121212", borderWidth: 1, borderColor: "#1F1F1F" },
  segmentItem: { height: 36, paddingHorizontal: 22, borderRadius: 18, justifyContent: "center" },
  segmentPill: { position: "absolute", top: 3, left: 0, height: 36, borderRadius: 18, backgroundColor: "#FFFFFF" },
  morph: {
    position: "absolute",
    right: 16,
    top: 6,
    height: BOX,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    borderRadius: BOX / 2,
    backgroundColor: "#121212",
    borderWidth: 1,
    borderColor: "#262626",
    overflow: "hidden",
  },
  morphInput: { flex: 1, paddingLeft: 16, padding: 0, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  morphButton: { width: BOX - 2, height: BOX - 2, alignItems: "center", justifyContent: "center" },
  segmentText: { color: pin.text, fontSize: 15, fontFamily: "TitanOne", lineHeight: 20 },
  chips: { gap: 6, paddingHorizontal: 8, paddingVertical: 12 },
});
