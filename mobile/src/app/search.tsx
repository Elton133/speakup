import { ArrowRight01Icon, Cancel01Icon, Clock01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { ForumMark } from "@/components/forum-art";
import { UnionCircleIcon } from "@/components/custom-icons";
import { PostActionsSheet } from "@/components/home-sheets";
import { Icon } from "@/components/icon";
import { OfficialBadge } from "@/components/official-badge";
import { PinGrid } from "@/components/pin-grid";
import { PinAvatar } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { flattenForums, useForums } from "@/api/forums";
import { useHiddenPosts } from "@/api/feedback";
import { useSearch, type SearchCircle, type SearchForoom, type SearchPerson } from "@/api/search";
import { useSuggestedPeople, useToggleFollow } from "@/api/users";
import type { ApiAuthor } from "@/api/types";
import { goBack } from "@/lib/navigation";
import { fieldBox, fieldInput } from "@/theme/field";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const RECENT_KEY = "forooms.recentSearches";
/** Starting points for people who don't know what to type yet. */
const IDEAS = ["money", "relationships", "faith", "family", "politics", "career", "culture", "technology"];
const FILTERS = ["all", "forooms", "circles", "people", "posts"] as const;
type Filter = (typeof FILTERS)[number];

/** The last few things searched, kept on this phone. */
function useRecentSearches() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(RECENT_KEY)
      .then((v) => setItems(v ? (JSON.parse(v) as string[]) : []))
      .catch(() => undefined);
  }, []);
  const write = (next: string[]) => {
    setItems(next);
    void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => undefined);
  };
  return {
    items,
    add: (q: string) => {
      const v = q.trim();
      if (v) write([v, ...items.filter((i) => i.toLowerCase() !== v.toLowerCase())].slice(0, 8));
    },
    remove: (q: string) => write(items.filter((i) => i !== q)),
    clear: () => write([]),
  };
}

/**
 * Search: forooms, people and posts. Opens ready to type. Before you type it
 * offers your recent searches, ideas, forooms to explore and people you might
 * know; as you type, results come in live, filterable by kind.
 */
export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const params = useLocalSearchParams<{ q?: string }>();
  const [draft, setDraft] = useState(typeof params.q === "string" ? params.q : "");
  const [typed, setTyped] = useState(draft.trim());
  const [filter, setFilter] = useState<Filter>("all");
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const recents = useRecentSearches();
  const hidden = useHiddenPosts();

  useEffect(() => {
    const timer = setTimeout(() => setTyped(draft.trim()), 250);
    return () => clearTimeout(timer);
  }, [draft]);

  const results = useSearch(typed);
  const forums = useForums(null);
  const suggested = useSuggestedPeople(!typed);
  const explore = flattenForums(forums.data).slice(0, 5);

  const found = results.data;
  const foundForums = found?.forums ?? [];
  const foundCircles = found?.circles ?? [];
  const foundPeople = found?.people ?? [];
  const posts = useMemo(() => (found?.posts ?? []).filter((p) => !hidden.has(p.id)), [found?.posts, hidden]);
  const showForums = (filter === "all" || filter === "forooms") && foundForums.length > 0;
  const showCircles = (filter === "all" || filter === "circles") && foundCircles.length > 0;
  const showPeople = (filter === "all" || filter === "people") && foundPeople.length > 0;
  const showPosts = filter === "all" || filter === "posts";
  const nothing = Boolean(found) && !foundForums.length && !foundCircles.length && !foundPeople.length && !posts.length;
  const actionsPost = posts.find((p) => p.id === actionsFor) ?? null;

  const remember = () => recents.add(draft);
  const runIdea = (q: string) => {
    Haptics.selectionAsync().catch(() => undefined);
    setDraft(q);
    setTyped(q);
    recents.add(q);
  };

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      {/* The field stays put above everything, so typing never loses focus. */}
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <View style={[fieldBox, { flex: 1 }]}>
          <Icon icon={Search01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            autoFocus={!draft}
            placeholder="forooms, people, and more"
            placeholderTextColor={pin.muted}
            returnKeyType="search"
            onSubmitEditing={() => {
              remember();
              Keyboard.dismiss();
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            accessibilityLabel="Search forooms, people, and more"
            style={fieldInput}
          />
          {draft ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear" hitSlop={10} onPress={() => setDraft("")} style={styles.clear}>
              <Icon icon={Cancel01Icon} size={14} color="#000000" strokeWidth={2.4} />
            </Pressable>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => goBack()}>
          <Text style={styles.cancel}>cancel</Text>
        </Pressable>
      </View>

      {typed ? (
        <PinGrid
          posts={showPosts ? posts : []}
          onMore={(post) => {
            setActionsFor(post.id);
            setActionsOpen(true);
          }}
          bottomInset={insets.bottom + 24}
          header={
            <View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.filters}>
                {FILTERS.map((f) => (
                  <Pressable
                    key={f}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: filter === f }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => undefined);
                      setFilter(f);
                    }}
                    style={[styles.filter, filter === f && styles.filterOn]}
                  >
                    <Text style={[styles.filterText, filter === f && { color: "#000000" }]}>{f}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {showForums ? (
                <Animated.View entering={reduced ? undefined : FadeIn.duration(180)}>
                  <Text style={styles.section}>forooms</Text>
                  {foundForums.map((f) => (
                    <ForoomRow key={f.id} foroom={f} onOpen={remember} />
                  ))}
                </Animated.View>
              ) : null}

              {showCircles ? (
                <Animated.View entering={reduced ? undefined : FadeIn.duration(180)}>
                  <Text style={styles.section}>circles</Text>
                  {foundCircles.map((c) => (
                    <CircleRow key={c.id} circle={c} onOpen={remember} />
                  ))}
                </Animated.View>
              ) : null}

              {showPeople ? (
                <Animated.View entering={reduced ? undefined : FadeIn.duration(180)}>
                  <Text style={styles.section}>people</Text>
                  <PeopleRows people={filter === "people" ? foundPeople : foundPeople.slice(0, 5)} onOpen={remember} />
                </Animated.View>
              ) : null}

              {showPosts && posts.length ? <Text style={styles.section}>posts</Text> : null}
            </View>
          }
          empty={
            <ListState
              isLoading={results.isPending}
              error={null}
              onRetry={results.refetch}
              empty={
                nothing || (filter !== "all" && filter !== "posts" && !showForums && !showCircles && !showPeople) || (filter === "posts" && !posts.length) ? (
                  <EmptyState title={`nothing for “${typed}” yet`} detail="Try another word, a topic, or someone's name." />
                ) : (
                  <View />
                )
              }
            />
          }
        />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
          {recents.items.length ? (
            <>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionInline}>recent</Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={recents.clear}>
                  <Text style={styles.clearAll}>clear</Text>
                </Pressable>
              </View>
              {recents.items.map((q) => (
                <Pressable key={q} accessibilityRole="button" accessibilityLabel={`Search ${q}`} onPress={() => runIdea(q)} style={({ pressed }) => [styles.recent, pressed && { opacity: 0.7 }]}>
                  <Icon icon={Clock01Icon} size={18} color={pin.muted} strokeWidth={1.8} />
                  <Text numberOfLines={1} style={styles.recentText}>
                    {q}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${q}`} hitSlop={10} onPress={() => recents.remove(q)}>
                    <Icon icon={Cancel01Icon} size={16} color={pin.muted} strokeWidth={2} />
                  </Pressable>
                </Pressable>
              ))}
            </>
          ) : null}

          <Text style={styles.section}>try searching</Text>
          <View style={styles.ideas}>
            {IDEAS.map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => runIdea(q)} style={({ pressed }) => [styles.idea, pressed && { opacity: 0.75 }]}>
                <Text style={styles.ideaText}>{q}</Text>
              </Pressable>
            ))}
          </View>

          {explore.length ? (
            <>
              <Text style={styles.section}>forooms to explore</Text>
              {explore.map((f) => (
                <ForoomRow
                  key={f.id}
                  foroom={{ id: f.id, name: f.name, description: f.description ?? "", avatarUrl: f.avatarUrl ?? null, memberCount: f.memberCount, joined: Boolean(f.viewerRole) }}
                />
              ))}
            </>
          ) : null}

          {suggested.data?.length ? (
            <>
              <Text style={styles.section}>people you might know</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peopleRail}>
                {suggested.data.slice(0, 12).map((p) => (
                  <PersonCard key={p.id} person={p} />
                ))}
              </ScrollView>
            </>
          ) : null}
        </ScrollView>
      )}

      <PostActionsSheet post={actionsPost} visible={actionsOpen} onClose={() => setActionsOpen(false)} />
    </View>
  );
}

/* -------------------------------------------------------------- rows ---- */

function ForoomRow({ foroom, onOpen }: { foroom: SearchForoom; onOpen?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${foroom.name}, ${foroom.memberCount} members`}
      onPress={() => {
        onOpen?.();
        router.push({ pathname: "/forum/[id]", params: { id: foroom.id } });
      }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <ForumMark name={foroom.name} avatarUrl={foroom.avatarUrl} coverUrl={foroom.coverUrl} size={46} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={styles.rowName}>
          {foroom.name}
        </Text>
        <Text numberOfLines={1} style={styles.rowMeta}>
          {foroom.memberCount} {foroom.memberCount === 1 ? "member" : "members"}
          {foroom.description ? ` · ${foroom.description}` : ""}
        </Text>
      </View>
      {foroom.joined ? (
        <Text style={styles.joined}>joined</Text>
      ) : (
        <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
      )}
    </Pressable>
  );
}

/** A public circle in search: its colour with the circles mark, name, members. */
function CircleRow({ circle, onOpen }: { circle: SearchCircle; onOpen?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${circle.name}, public circle, ${circle.memberCount} members`}
      onPress={() => {
        onOpen?.();
        router.push({ pathname: "/circles/[id]", params: { id: circle.id, name: circle.name } } as never);
      }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.circleMark, { backgroundColor: circle.color }]}>
        <Icon icon={UnionCircleIcon} size={24} color="#FFFFFF" strokeWidth={1.8} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={styles.rowName}>
          {circle.name}
        </Text>
        <Text numberOfLines={1} style={styles.rowMeta}>
          public circle · {circle.memberCount} {circle.memberCount === 1 ? "member" : "members"}
          {circle.description ? ` · ${circle.description}` : ""}
        </Text>
      </View>
      {circle.joined ? <Text style={styles.joined}>joined</Text> : <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />}
    </Pressable>
  );
}

function FollowButton({ person, initial }: { person: ApiAuthor; initial: boolean }) {
  const toggle = useToggleFollow();
  const [on, setOn] = useState(initial);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${on ? "Unfollow" : "Follow"} ${person.displayName}`}
      hitSlop={6}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        setOn(!on);
        toggle.mutate({ userId: person.id, handle: person.handle, on: !on }, { onError: () => setOn(on) });
      }}
      style={({ pressed }) => [styles.follow, on && styles.following, pressed && { opacity: 0.8 }]}
    >
      <Text style={[styles.followText, on && { color: pin.text }]}>{on ? "following" : "follow"}</Text>
    </Pressable>
  );
}

function PeopleRows({ people, onOpen }: { people: SearchPerson[]; onOpen?: () => void }) {
  return (
    <View>
      {people.map((person) => (
        <Pressable
          key={person.id}
          accessibilityRole="button"
          accessibilityLabel={`${person.displayName}, @${person.handle}`}
          onPress={() => {
            onOpen?.();
            router.push({ pathname: "/member/[id]", params: { id: person.id } });
          }}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        >
          <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={46} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Text numberOfLines={1} style={[styles.rowName, { flexShrink: 1 }]}>
                {person.displayName}
              </Text>
              {person.official ? <OfficialBadge size={15} /> : null}
            </View>
            <Text numberOfLines={1} style={styles.rowMeta}>
              @{person.handle}
              {person.bio ? ` · ${person.bio}` : ""}
            </Text>
          </View>
          <FollowButton person={person} initial={person.viewerFollowing} />
        </Pressable>
      ))}
    </View>
  );
}

function PersonCard({ person }: { person: ApiAuthor }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={person.displayName}
      onPress={() => router.push({ pathname: "/member/[id]", params: { id: person.id } })}
      style={({ pressed }) => [styles.personCard, pressed && { opacity: 0.8 }]}
    >
      <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={60} />
      <Text numberOfLines={1} style={styles.personCardName}>
        {person.displayName.split(" ")[0]}
      </Text>
      <Text numberOfLines={1} style={styles.rowMeta}>
        @{person.handle}
      </Text>
      <FollowButton person={person} initial={false} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  clear: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: pin.muted },
  cancel: { color: pin.text, fontSize: 16, fontWeight: "600" },

  filters: { gap: 8, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 6 },
  filter: { height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  filterOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  filterText: { color: pin.text, fontSize: 15, fontFamily: "TitanOne", lineHeight: 20 },

  section: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 23, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 10 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6 },
  sectionInline: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },
  clearAll: { color: pin.muted, fontSize: 14, fontWeight: "600" },

  recent: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  recentText: { flex: 1, color: pin.text, fontSize: 16 },

  ideas: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 },
  idea: { height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: "center", backgroundColor: "#121212" },
  ideaText: { color: pin.text, fontSize: 15, fontWeight: "600" },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  rowName: { color: pin.text, fontSize: 16, fontWeight: "700" },
  rowMeta: { color: pin.muted, fontSize: 13, marginTop: 2 },
  joined: { color: pin.muted, fontSize: 13, fontWeight: "700" },
  circleMark: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },

  follow: { height: 34, paddingHorizontal: 16, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  following: { backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  followText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },

  peopleRail: { gap: 10, paddingHorizontal: 16 },
  personCard: { width: 132, alignItems: "center", gap: 4, padding: 14, borderRadius: 22, borderCurve: "continuous", backgroundColor: "#121212" },
  personCardName: { color: pin.text, fontSize: 15, fontWeight: "700", marginTop: 6 },
});
