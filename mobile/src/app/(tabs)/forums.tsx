import { Add01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { ForumMark } from "@/components/forum-art";
import { StartForoomSheet } from "@/components/start-foroom-sheet";
import { LiveCount, LiveDot } from "@/components/live-dot";
import { HeaderIcon, PinAvatar } from "@/components/pin-ui";
import { PillTab } from "@/components/pill-tab";
import { EmptyState, ListState, Skeleton } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useTabBarScroll } from "@/components/tab-bar-scroll";
import {
  flattenForums,
  useForumCategories,
  useForums,
  useLiveForums,
  useMyForums,
  type Forum,
} from "@/api/forums";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";
import { field } from "@/theme/field";

/* --------------------------------------------------------------- parts ---- */

function membersLabel(count: number) {
  return `${formatCount(count)} ${count === 1 ? "member" : "members"}`;
}


function talkingLabel(count: number) {
  return count > 0 ? `, ${formatCount(count)} talking now` : "";
}

/** Straight into the busiest channel when there is one. */
function openLive(forum: Forum) {
  if (forum.liveChannelId) {
    router.push({
      pathname: "/forum/[id]/channel/[channelId]",
      params: { id: forum.id, channelId: forum.liveChannelId },
    });
  } else {
    router.push({ pathname: "/forum/[id]", params: { id: forum.id } });
  }
}

function LiveForumCard({ forum }: { forum: Forum }) {
  const channel = forum.channels.find((c) => c.id === forum.liveChannelId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}${talkingLabel(forum.activeNow)}${channel ? `, in #${channel.name}` : ""}`}
      accessibilityHint="Opens the conversation"
      onPress={() => openLive(forum)}
      style={({ pressed }) => [styles.live, pressed && { opacity: 0.8 }]}
    >
      <ForumMark name={forum.name} avatarUrl={forum.avatarUrl} coverUrl={forum.coverUrl} size={44} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={styles.liveName}>
          {forum.name}
        </Text>
        <LiveCount count={forum.activeNow} />
        {channel ? (
          <Text numberOfLines={1} style={styles.meta}>
            in #{channel.name}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function MyForumCard({ forum, pinned, onTogglePin }: { forum: Forum; pinned: boolean; onTogglePin: () => void }) {
  const waiting = forum.status === "pending";
  const declined = forum.status === "declined";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}${waiting ? ", waiting for approval" : declined ? ", not approved" : `, ${membersLabel(forum.memberCount)}${talkingLabel(forum.activeNow)}`}`}
      accessibilityHint="Long press to pin it to the front"
      onPress={() => {
        if (waiting) {
          Alert.alert("Waiting for approval", `The Forooms team is taking a quick look at “${forum.name}”. We'll let you know as soon as it's live.`);
          return;
        }
        if (declined) {
          Alert.alert("Not approved", forum.reviewNote || `“${forum.name}” wasn't approved. You're welcome to try again with changes.`);
          return;
        }
        router.push({ pathname: "/forum/[id]", params: { id: forum.id } });
      }}
      onLongPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onTogglePin();
      }}
      style={({ pressed }) => [styles.mine, (waiting || declined) && { opacity: 0.7 }, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.mineBody}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <ForumMark name={forum.name} avatarUrl={forum.avatarUrl} coverUrl={forum.coverUrl} size={34} />
          {pinned ? <Text style={styles.pin}>📌</Text> : null}
        </View>
        <Text numberOfLines={2} style={styles.mineName}>
          {forum.name}
        </Text>
        {waiting || declined ? (
          <Text numberOfLines={1} style={[styles.meta, { color: waiting ? "#FFB48A" : "#FF8A7A" }]}>
            {waiting ? "waiting for approval" : "not approved"}
          </Text>
        ) : forum.activeNow > 0 ? (
          <View style={styles.mineLive}>
            <LiveDot size={6} />
            <Text numberOfLines={1} style={styles.meta}>
              {formatCount(forum.activeNow)} here
            </Text>
          </View>
        ) : (
          <Text numberOfLines={1} style={styles.meta}>
            {forum.channels.length} {forum.channels.length === 1 ? "room" : "rooms"}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function ForumCard({ forum, categoryName }: { forum: Forum; categoryName?: string }) {
  const leaders = forum.moderators.slice(0, 3);
  const role =
    forum.viewerRole === "owner" ? "You lead this" : forum.viewerRole === "moderator" ? "Moderator" : forum.viewerRole ? "Joined" : null;
  const owner = forum.moderators.find((m) => m.role === "owner") ?? forum.moderators[0];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}. ${forum.description}. ${membersLabel(forum.memberCount)}${talkingLabel(forum.activeNow)}`}
      onPress={() => router.push({ pathname: "/forum/[id]", params: { id: forum.id } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.cardBody}>
        <View style={styles.cardHead}>
          <ForumMark name={forum.name} avatarUrl={forum.avatarUrl} coverUrl={forum.coverUrl} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={2} style={styles.cardName}>
              {forum.name}
            </Text>
            <Text numberOfLines={1} style={styles.meta}>
              {[categoryName, owner ? `led by ${owner.displayName}` : null].filter(Boolean).join(" · ")}
            </Text>
          </View>
          {role ? (
            <View style={styles.rolePill}>
              <Text maxFontSizeMultiplier={1.3} style={styles.rolePillText}>
                {role}
              </Text>
            </View>
          ) : null}
        </View>
        {forum.description ? (
          <Text numberOfLines={2} style={styles.cardDescription}>
            {forum.description}
          </Text>
        ) : null}
        <LiveCount count={forum.activeNow} style={{ marginTop: 2 }} />
        <View style={styles.cardFoot}>
          {leaders.length ? (
            <View style={styles.leaders}>
              <View style={{ flexDirection: "row" }}>
                {leaders.map((person, i) => (
                  <View key={person.id} style={[styles.stacked, i > 0 && { marginLeft: -8 }]}>
                    <PinAvatar
                      name={person.displayName}
                      color={person.avatarColor}
                      url={person.avatarUrl}
                      size={24}
                    />
                  </View>
                ))}
              </View>
              <Text style={styles.meta}>{membersLabel(forum.memberCount)}</Text>
            </View>
          ) : (
            <Text style={styles.meta}>{membersLabel(forum.memberCount)}</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

function CardSkeleton() {
  return (
    <View style={{ gap: 12, paddingHorizontal: 16 }}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} height={190} radius={24} />
      ))}
    </View>
  );
}

/* -------------------------------------------------------------- screen ---- */

function ForumsView() {
  const insets = useSafeAreaInsets();
  const reportScroll = useTabBarScroll();
  const [category, setCategory] = useState<string | null>(null);

  const categories = useForumCategories();
  const mine = useMyForums();
  const [starting, setStarting] = useState(false);
  const [needle, setNeedle] = useState("");
  const [sort, setSort] = useState<"active" | "az">("active");
  // Forooms pinned to the front, kept on this phone.
  const [pins, setPins] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem("forooms.pinned")
      .then((v) => v && setPins(JSON.parse(v) as string[]))
      .catch(() => undefined);
  }, []);
  function togglePin(id: string) {
    setPins((current) => {
      const next = current.includes(id) ? current.filter((p) => p !== id) : [id, ...current];
      AsyncStorage.setItem("forooms.pinned", JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }
  const myForooms = useMemo(() => {
    const q = needle.trim().toLowerCase();
    const list = (mine.data ?? []).filter((f) => !q || f.name.toLowerCase().includes(q));
    const sorted = sort === "az" ? [...list].sort((a, b) => a.name.localeCompare(b.name)) : list;
    return [...sorted.filter((f) => pins.includes(f.id)), ...sorted.filter((f) => !pins.includes(f.id))];
  }, [mine.data, needle, sort, pins]);

  // The "start a foroom" button slides away while scrolling down, and back on the way up.
  const fab = useSharedValue(0);
  const [lastY, setLastY] = useState(0);
  const fabStyle = useAnimatedStyle(() => ({ transform: [{ translateY: fab.get() * 140 }], opacity: 1 - fab.get() }));
  const live = useLiveForums();
  const forums = useForums(category);
  const list = flattenForums(forums.data);

  const categoryNames = useMemo(
    () => new Map((categories.data ?? []).map((c) => [c.id, c.name])),
    [categories.data],
  );

  const top = (
    <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
      <Text accessibilityRole="header" style={styles.title}>
        forooms
      </Text>
      <HeaderIcon icon={Add01Icon} label="Start a foroom" onPress={() => setStarting(true)} />
    </View>
  );

  const header = (
    <View>
      {top}

      {live.data?.length ? (
        <View style={{ paddingBottom: 20 }}>
          <View style={styles.liveHeading}>
            <LiveDot />
            <Text accessibilityRole="header" style={styles.liveTitle}>
              Live now
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.mineRow}
          >
            {live.data.slice(0, 8).map((forum) => (
              <LiveForumCard key={forum.id} forum={forum} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <PillTab label="all" active={category === null} onPress={() => setCategory(null)} />
        {(categories.data ?? []).map((c) => (
          <PillTab key={c.id} label={c.name} active={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </ScrollView>

      {mine.data?.length ? (
        <View>
          <View style={styles.mineHead}>
            <Text accessibilityRole="header" style={[styles.section, { paddingHorizontal: 0 }]}>
              Your forooms
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${sort === "active" ? "most active" : "A to Z"}`}
              hitSlop={8}
              onPress={() => setSort((v) => (v === "active" ? "az" : "active"))}
            >
              <Text style={styles.sortText}>{sort === "active" ? "most active ⇅" : "A–Z ⇅"}</Text>
            </Pressable>
          </View>
          {mine.data.length > 4 ? (
            <TextInput
              value={needle}
              onChangeText={setNeedle}
              placeholder="search your forooms"
              placeholderTextColor={pin.muted}
              keyboardAppearance="dark"
              selectionColor="#EC5800"
              style={styles.mineSearch}
            />
          ) : null}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.mineRow}
          >
            {myForooms.map((forum) => (
              <MyForumCard key={forum.id} forum={forum} pinned={pins.includes(forum.id)} onTogglePin={() => togglePin(forum.id)} />
            ))}
          </ScrollView>
          {pins.length ? null : <Text style={styles.pinHint}>Long-press a foroom to pin it to the front.</Text>}
        </View>
      ) : null}

      <Text accessibilityRole="header" style={styles.section}>
        {category ? (categoryNames.get(category) ?? "Forooms") : "All forooms"}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <FlatList
        data={list}
        keyExtractor={(forum) => forum.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 16 }}>
            <ForumCard forum={item} categoryName={category ? undefined : categoryNames.get(item.categoryId)} />
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          <ListState
            isLoading={forums.isPending}
            error={forums.error}
            onRetry={forums.refetch}
            skeleton={<CardSkeleton />}
            empty={
              <EmptyState
                title="No forooms here yet"
                detail="Start one and invite people who care about the same things."
                actionLabel="Start a foroom"
                onAction={() => setStarting(true)}
              />
            }
          />
        }
        onEndReached={() => {
          if (forums.hasNextPage && !forums.isFetchingNextPage) forums.fetchNextPage();
        }}
        onScroll={(event) => {
          const y = event.nativeEvent.contentOffset.y;
          reportScroll(y);
          // Hide when scrolling down past the top, show when scrolling back up.
          if (Math.abs(y - lastY) > 12) {
            fab.set(withTiming(y > lastY && y > 80 ? 1 : 0, { duration: 220 }));
            setLastY(y);
          }
        }}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom + 90 }}
      />
      <Animated.View pointerEvents="box-none" style={[styles.fabWrap, { bottom: TAB_BAR_SPACE + insets.bottom + 10 }, fabStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a foroom"
          onPress={() => setStarting(true)}
          style={({ pressed }) => [styles.fab, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
        >
          <Text style={styles.fabText}>start a foroom</Text>
        </Pressable>
      </Animated.View>
      <StartForoomSheet visible={starting} onClose={() => setStarting(false)} />
    </View>
  );
}

/* -------------------------------------------------------------- screen ---- */

/**
 * The Forums tab. (Broadcast channels are hidden for now: no entry points,
 * but their screens and data are kept so they can come back.)
 */
export default function ForumsScreen() {
  return <ForumsView />;
}

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  title: { color: pin.text, fontSize: 30, fontFamily: "TitanOne", lineHeight: 38 },
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  section: {
    color: pin.text,
    fontSize: 18,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 12,
  },
  mineRow: { gap: 10, paddingHorizontal: 16 },
  mineLive: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  liveTitle: { color: pin.text, fontSize: 18, fontWeight: "600" },
  live: {
    width: 236,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: pin.card,
    borderWidth: 1,
    borderColor: "rgba(236,88,0,0.28)",
  },
  liveName: { color: pin.text, fontSize: 15, fontWeight: "600" },
  mine: {
    width: 150,
    borderRadius: 16,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  mineBody: { padding: 12, gap: 6, minHeight: 112 },
  mineHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  sortText: { color: pin.muted, fontSize: 14, fontWeight: "600" },
  mineSearch: { ...field, marginHorizontal: 16, marginBottom: 10 },
  pin: { fontSize: 14 },
  pinHint: { color: pin.muted, fontSize: 12, paddingHorizontal: 16, paddingTop: 8 },
  fabWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  fab: { height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#EC5800" },
  fabText: { color: "#FFFFFF", fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  mineName: { color: pin.text, fontSize: 15, fontWeight: "600", lineHeight: 20 },
  meta: { color: pin.muted, fontSize: 13 },
  glow: {
    position: "absolute",
    top: -40,
    right: -30,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  card: {
    borderRadius: 22,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 2 },
  rolePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,88,0,0.14)",
  },
  rolePillText: { color: "#EC5800", fontSize: 12, fontWeight: "700" },
  cardBody: { padding: 16, gap: 8 },
  cardName: { color: pin.text, fontSize: 18, fontWeight: "600", lineHeight: 23 },
  cardDescription: { color: pin.text, opacity: 0.85, fontSize: 15, lineHeight: 21 },
  cardFoot: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  leaders: { flexDirection: "row", alignItems: "center", gap: 8 },
  stacked: { borderRadius: 14, borderWidth: 2, borderColor: pin.card },
});
