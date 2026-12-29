import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PostActionsSheet } from "@/components/home-sheets";
import { CreatorBadge } from "@/components/creator-badge";
import { CRAFT_COLOR, CreatorsRail, SpotlightCard } from "@/components/creators-rail";
import { PinGrid } from "@/components/pin-grid";
import { Chip, PinAvatar, SearchField } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useTabBarScroll } from "@/components/tab-bar-scroll";
import { flattenPages, useExplore, useTopicPosts } from "@/api/posts";
import { useToggleFollow } from "@/api/users";
import { useSearch, type SearchPerson } from "@/api/search";
import { useHiddenPosts } from "@/api/feedback";
import {
  CRAFTS,
  CRAFT_LABEL,
  flattenCreators,
  interleaveNewCreators,
  useCreators,
  useShowcase,
  type Craft,
} from "@/api/creators";
import { topicImage } from "@/data/topic-images";
import { pin, pinRadius } from "@/theme/pin";

/** Hand-picked starting points. "Popular" is computed from what people post. */
const IDEAS = [
  "Money",
  "Relationships",
  "Politics",
  "Technology",
  "Family",
  "Culture",
  "Career",
  "Faith",
];

const GAP = 8;

function TopicCard({
  topic,
  width,
  onPress,
}: {
  topic: string;
  width: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Search ${topic}`}
      onPress={onPress}
      style={({ pressed }) => [styles.topic, { width, opacity: pressed ? 0.8 : 1 }]}
    >
      <Image
        source={{ uri: topicImage(topic) }}
        alt=""
        contentFit="cover"
        transition={200}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.topicShade} />
      <Text numberOfLines={2} style={styles.topicLabel}>
        {topic}
      </Text>
    </Pressable>
  );
}

function TopicGrid({
  title,
  topics,
  onPick,
}: {
  title: string;
  topics: string[];
  onPick: (topic: string) => void;
}) {
  const { width } = useWindowDimensions();
  const card = (width - 16 - GAP) / 2;
  return (
    <View>
      <Text accessibilityRole="header" style={styles.gridTitle}>
        {title}
      </Text>
      <View style={styles.grid}>
        {topics.map((topic) => (
          <TopicCard key={topic} topic={topic} width={card} onPress={() => onPick(topic)} />
        ))}
      </View>
    </View>
  );
}

function CraftChips({ value, onChange }: { value: Craft | null; onChange: (next: Craft | null) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crafts}>
      <Chip label="All crafts" active={value === null} onPress={() => onChange(null)} />
      {CRAFTS.map((craft) => (
        <Chip
          key={craft}
          label={CRAFT_LABEL[craft]}
          active={value === craft}
          onPress={() => onChange(value === craft ? null : craft)}
        />
      ))}
    </ScrollView>
  );
}

/** The creators of one craft, as a compact row of faces. */
function CraftCreators({ craft }: { craft: Craft }) {
  const creators = useCreators(craft);
  const list = interleaveNewCreators(flattenCreators(creators.data));
  if (!list.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.faces}>
      {list.map((c) => (
        <Pressable
          key={c.userId}
          accessibilityRole="button"
          accessibilityLabel={`${c.user.displayName}${c.verified ? ", verified creator" : ""}`}
          onPress={() => router.push({ pathname: "/member/[id]", params: { id: c.userId } })}
          style={styles.face}
        >
          <View style={[styles.faceRing, { borderColor: CRAFT_COLOR[craft] }]}>
            <PinAvatar name={c.user.displayName} color={c.user.avatarColor} url={c.user.avatarUrl} size={56} />
          </View>
          <View style={styles.faceName}>
            <Text numberOfLines={1} style={styles.faceText}>
              {c.user.displayName.split(" ")[0]}
            </Text>
            {c.verified ? <CreatorBadge size={12} shimmer={false} /> : null}
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** People in search results: photo, name, @handle, and a Follow button. */
function PeopleRows({ people }: { people: SearchPerson[] }) {
  const toggle = useToggleFollow();
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  return (
    <View style={{ paddingHorizontal: 8 }}>
      {people.map((person) => {
        const on = changed[person.id] ?? person.viewerFollowing;
        return (
          <Pressable
            key={person.id}
            accessibilityRole="button"
            accessibilityLabel={`${person.displayName}, @${person.handle}`}
            onPress={() => router.push({ pathname: "/member/[id]", params: { id: person.id } })}
            style={({ pressed }) => [styles.person, pressed && { opacity: 0.7 }]}
          >
            <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.personName}>{person.displayName}</Text>
              <Text numberOfLines={1} style={styles.personMeta}>
                @{person.handle}
                {person.bio ? ` · ${person.bio}` : ""}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${on ? "Unfollow" : "Follow"} ${person.displayName}`}
              hitSlop={6}
              onPress={() => {
                Haptics.selectionAsync();
                setChanged((c) => ({ ...c, [person.id]: !on }));
                toggle.mutate(
                  { userId: person.id, handle: person.handle, on: !on },
                  { onError: () => setChanged((c) => ({ ...c, [person.id]: on })) },
                );
              }}
              style={({ pressed }) => [styles.followBtn, on ? styles.followingBtn : null, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.followLabel}>{on ? "Following" : "Follow"}</Text>
            </Pressable>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function SearchScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [draft, setDraft] = useState(typeof params.q === "string" ? params.q : "");
  const [query, setQuery] = useState(typeof params.q === "string" ? params.q.trim() : "");
  // What's typed, a moment after typing stops: drives live people suggestions.
  const [typed, setTyped] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTyped(draft.trim()), 280);
    return () => clearTimeout(timer);
  }, [draft]);
  const suggesting = draft.trim().length > 0 && draft.trim() !== query;
  const suggestions = useSearch(suggesting ? typed : "", "people");
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [craft, setCraft] = useState<Craft | null>(null);

  const reportScroll = useTabBarScroll();
  const hidden = useHiddenPosts();
  const showcase = useShowcase(craft, Boolean(craft) && !query);
  const craftPosts = useMemo(
    () => flattenPages(showcase.data).filter((p) => !hidden.has(p.id)),
    [showcase.data, hidden],
  );
  const explore = useExplore();
  const loaded = flattenPages(explore.data);

  const popular = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of loaded) {
      if (post.topic) counts.set(post.topic, (counts.get(post.topic) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([topic]) => topic)
      .filter((topic) => !IDEAS.slice(0, 6).some((t) => t.toLowerCase() === topic.toLowerCase()))
      .slice(0, 6);
  }, [loaded]);

  // Results: people by name or @handle, posts in the topic, and the server's
  // full-text search over every post.
  const search = useSearch(query);
  const topic = useTopicPosts(query || undefined);
  const results = useMemo(() => {
    if (!query) return [];
    const seen = new Set<string>();
    return [...flattenPages(topic.data), ...(search.data?.posts ?? [])].filter(
      (p) => !hidden.has(p.id) && (seen.has(p.id) ? false : (seen.add(p.id), true)),
    );
  }, [query, topic.data, search.data, hidden]);
  const foundPeople = search.data?.people ?? [];

  const actionsPost =
    [...results, ...craftPosts, ...loaded].find((p) => p.id === actionsFor) ?? null;

  function submit(value: string) {
    const next = value.trim();
    setDraft(next);
    setQuery(next);
    Keyboard.dismiss();
  }

  const field = (
    <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 8, paddingBottom: 12 }}>
      <SearchField
        value={draft}
        onChangeText={(value) => {
          setDraft(value);
          if (!value) setQuery("");
        }}
        placeholder="Search forooms"
        onSubmit={() => submit(draft)}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      {suggesting ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom }}>
          {field}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Search for ${draft.trim()}`}
            onPress={() => submit(draft)}
            style={({ pressed }) => [styles.searchFor, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.searchForText}>
              Search for <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>&ldquo;{draft.trim()}&rdquo;</Text>
            </Text>
          </Pressable>
          {suggestions.data?.people.length ? (
            <>
              <Text accessibilityRole="header" style={styles.gridTitle}>People</Text>
              <PeopleRows people={suggestions.data.people} />
            </>
          ) : typed && !suggestions.isFetching ? (
            <Text style={[styles.personMeta, { paddingHorizontal: 16, paddingTop: 12 }]}>No people match &ldquo;{typed}&rdquo;.</Text>
          ) : null}
        </ScrollView>
      ) : query ? (
        <PinGrid
          posts={results}
          onMore={(post) => {
            setActionsFor(post.id);
            setActionsOpen(true);
          }}
          bottomInset={TAB_BAR_SPACE + insets.bottom}
          header={
            <View>
              {field}
              {foundPeople.length ? (
                <>
                  <Text accessibilityRole="header" style={styles.gridTitle}>People</Text>
                  <PeopleRows people={foundPeople.slice(0, 5)} />
                  {results.length ? <Text accessibilityRole="header" style={styles.gridTitle}>Posts</Text> : null}
                </>
              ) : null}
            </View>
          }
          empty={
            <ListState
              isLoading={topic.isPending || search.isPending}
              error={null}
              onRetry={topic.refetch}
              empty={
                foundPeople.length ? (
                  <View />
                ) : (
                  <EmptyState
                    title={`Nothing for “${query}” yet`}
                    detail="Try another word, a topic, or someone's name."
                  />
                )
              }
            />
          }
        />
      ) : craft ? (
        <PinGrid
          posts={craftPosts}
          onMore={(post) => {
            setActionsFor(post.id);
            setActionsOpen(true);
          }}
          bottomInset={TAB_BAR_SPACE + insets.bottom}
          header={
            <View>
              {field}
              <CraftChips value={craft} onChange={setCraft} />
              <CraftCreators craft={craft} />
              <Text accessibilityRole="header" style={styles.gridTitle}>
                New {CRAFT_LABEL[craft].toLowerCase()} from creators
              </Text>
            </View>
          }
          empty={
            <ListState
              isLoading={showcase.isPending}
              error={showcase.error}
              onRetry={showcase.refetch}
              empty={
                <EmptyState
                  title={`No ${CRAFT_LABEL[craft].toLowerCase()} yet`}
                  detail="Creators post new work every week. Check back soon."
                />
              }
            />
          }
        />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          onScroll={(e) => reportScroll(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={32}
          contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom }}
        >
          {field}
          <CraftChips value={craft} onChange={setCraft} />
          {/* This week's featured creator leads Search. */}
          <View style={{ paddingHorizontal: 8, paddingTop: 8 }}>
            <SpotlightCard width={width - 16} />
          </View>
          <CreatorsRail />
          <TopicGrid title="Ideas for you" topics={IDEAS} onPick={submit} />
          {popular.length ? (
<TopicGrid title="Popular on forooms" topics={popular} onPick={submit} />
          ) : null}
        </ScrollView>
      )}

      <PostActionsSheet post={actionsPost} visible={actionsOpen} onClose={() => setActionsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  gridTitle: {
    color: pin.text,
    fontSize: 17,
    fontWeight: "500",
    textAlign: "center",
    paddingTop: 30,
    paddingBottom: 16,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: 8 },
  topic: {
    height: 92,
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    backgroundColor: pin.fill,
  },
  topicShade: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.45)" },
  topicLabel: { color: pin.text, fontSize: 17, fontWeight: "600", textAlign: "center" },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  crafts: { gap: 8, paddingHorizontal: 8 },
  faces: { gap: 14, paddingHorizontal: 16, paddingTop: 20 },
  face: { width: 68, alignItems: "center", gap: 6 },
  faceRing: { padding: 2, borderRadius: 32, borderWidth: 2 },
  faceName: { flexDirection: "row", alignItems: "center", gap: 3, maxWidth: 68 },
  faceText: { flexShrink: 1, color: pin.text, fontSize: 12 },
  personName: { color: pin.text, fontSize: 16, fontWeight: "600" },
  followBtn: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#EC5800" },
  followingBtn: { backgroundColor: pin.fill },
  followLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", lineHeight: 18 },
  searchFor: { paddingHorizontal: 16, paddingVertical: 12 },
  searchForText: { color: pin.muted, fontSize: 16 },
  personMeta: { color: pin.muted, fontSize: 13, marginTop: 2 },
});

