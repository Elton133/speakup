import { Notification01Icon,
  Add01Icon,
  ArrowRight01Icon,
  Bookmark02Icon,
  GridViewIcon,
  PencilEdit02Icon,
  Settings01Icon,
  Share03Icon,
} from "@hugeicons/core-free-icons";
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
import { PressableScale } from "@/components/pressable-scale";
import { Chip, HeaderIcon, PinAvatar, SearchField } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useAuth } from "@/auth/auth-context";
import { shareProfile } from "@/lib/share-profile";
import { flattenPages, useAuthorPosts, useSavedPosts } from "@/api/posts";
import type { PostKind } from "@/api/types";
import { EASE_OUT, motionDuration } from "@/theme/motion";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";
import { SpacesStrip } from "@/components/spaces-strip";
import { useMyProfile } from "@/api/users";

type IconType = ComponentProps<typeof Icon>["icon"];

const TABS = ["Saved", "Posts"] as const;
type Tab = (typeof TABS)[number];

const FILTERS: { label: string; kind: PostKind }[] = [
  { label: "Questions", kind: "question" },
  { label: "Polls", kind: "poll" },
  { label: "Voice notes", kind: "voice" },
];

export default function SavedScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("Saved");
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

  const header = (
    <View style={{ paddingTop: insets.top + 12 }}>
      {/* Identity row */}
      <View style={styles.identity}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View profile"
          onPress={() => user && router.push({ pathname: "/member/[id]", params: { id: user.id } })}
          style={styles.identityMain}
        >
          <PinAvatar
            name={user?.displayName ?? ""}
            color={user?.avatarColor ?? "#2F7A1F"}
            url={user?.avatarUrl}
            size={46}
          />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.name}>
              {user?.displayName}
            </Text>
            <Text style={styles.viewProfile}>View profile</Text>
          </View>
        </Pressable>
        <View style={styles.identityActions}>
          <HeaderIcon
            icon={Share03Icon}
            label="Share profile"
            onPress={() => user && shareProfile(user.handle)}
          />
          <HeaderIcon icon={Notification01Icon} label="Activity" onPress={() => router.push("/notifications")} />
          <HeaderIcon
            icon={Settings01Icon}
            label="Settings"
            onPress={() => router.push("/settings")}
          />
        </View>
      </View>

      {/* Your forooms and circles */}
      <View style={{ paddingTop: 4, paddingBottom: 14 }}>
        <SpacesStrip profile={myProfile.data} isMe title="your forooms & circles" />
      </View>

      {/* Tabs */}
      <Tabs tab={tab} onChange={setTab} />

      {/* Search + create */}
      <View style={styles.searchRow}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={tab === "Saved" ? "Search your saved posts" : "Search your posts"}
          style={{ flex: 1 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create"
          hitSlop={8}
          onPress={() => setCreating(true)}
          style={{ paddingHorizontal: 8 }}
        >
          <Icon icon={Add01Icon} size={28} color={pin.text} strokeWidth={1.5} />
        </Pressable>
      </View>

      {/* Filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <SpringChip icon={GridViewIcon} active={filter === null} onPress={() => setFilter(null)} />
        {FILTERS.map((f) => (
          <SpringChip
            key={f.kind}
            label={f.label}
            active={filter === f.kind}
            onPress={() => setFilter(filter === f.kind ? null : f.kind)}
          />
        ))}
      </ScrollView>

      {/* Today on forooms: the day's prompt, one tap from your profile */}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Today on forooms"
        onPress={() => router.push("/today-light")}
        style={styles.lightCard}
      >
        <View style={styles.lightThumb}>
          <View style={styles.lightDot} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.lightTitle}>Today on forooms</Text>
          <Text style={styles.lightSub}>One question to think about today</Text>
        </View>
        <Icon icon={ArrowRight01Icon} size={22} color={pin.text} strokeWidth={1.6} />
      </PressableScale>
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

/** Saved | Posts, with an underline that slides to the chosen tab. */
function Tabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const reduced = useReducedMotion();
  const [frames, setFrames] = useState<Partial<Record<Tab, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    const frame = frames[tab];
    if (!frame) return;
    if (!placed.current || reduced) {
      placed.current = true;
      x.set(frame.x);
      width.set(frame.width);
      return;
    }
    const config = { duration: motionDuration.travel, easing: EASE_OUT };
    x.set(withTiming(frame.x, config));
    width.set(withTiming(frame.width, config));
  }, [tab, frames, reduced, x, width]);

  const underline = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }));

  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {TABS.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="tab"
          accessibilityState={{ selected: item === tab }}
          onPress={() => onChange(item)}
          onLayout={(event) => {
            const { x: left, width: w } = event.nativeEvent.layout;
            setFrames((current) =>
              current[item]?.x === left && current[item]?.width === w
                ? current
                : { ...current, [item]: { x: left, width: w } },
            );
          }}
          style={styles.tab}
        >
          <Text style={styles.tabLabel}>{item}</Text>
        </Pressable>
      ))}
      <Animated.View pointerEvents="none" style={[styles.underline, underline]} />
    </View>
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
  identity: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 22,
  },
  identityMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  identityActions: { flexDirection: "row", alignItems: "center", gap: 26, paddingLeft: 12 },
  name: { color: pin.text, fontSize: 22, fontWeight: "500", letterSpacing: -0.4 },
  viewProfile: { color: pin.text, fontSize: 15, fontWeight: "600", marginTop: 2 },
  tabs: { flexDirection: "row", justifyContent: "center", gap: 28, marginBottom: 16 },
  tab: { alignItems: "center", paddingBottom: 9 },
  tabLabel: { color: pin.text, fontSize: 17, fontWeight: "500" },
  underline: {
    position: "absolute",
    left: 0,
    bottom: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: pin.text,
  },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8 },
  chips: { gap: 6, paddingHorizontal: 8, paddingVertical: 12 },
  lightCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 16,
    padding: 12,
    paddingRight: 16,
    borderRadius: 26,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  lightThumb: {
    width: 60,
    height: 60,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#17120E",
  },
  lightDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#FF8A4C",
    boxShadow: "0 0 14px #EC5800",
  },
  lightTitle: { color: pin.text, fontSize: 17, fontWeight: "500" },
  lightSub: { color: pin.muted, fontSize: 14 },
});
