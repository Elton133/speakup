import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  Clock01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import { searchCommunityFeed, searchPeople, type CommunityPost } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { isScriptureReady, searchScripture, warmScripture, type ScriptureMatch } from "@/lib/bible";
import { radius, spacing, type, useColors, useTheme } from "@/theme";

const RECENT_SEARCHES_KEY = "speakup.recent-searches";
const SUGGESTED_SEARCHES = ["Light", "Purpose", "Faith and culture", "Prayer"];
type SearchScope = "All" | "Thoughts" | "Scripture" | "Topics" | "People";
type ThoughtOrder = "Relevant" | "Recent" | "Most lit";

function truncate(text: string, max: number) {
  const normalized = text.trim().replace(/\s+/g, " ");
  return normalized.length <= max ? normalized : `${normalized.slice(0, max).trim()}…`;
}

function ResultSection({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 10 }}>
      <Text style={[type.caption, { color: c.grey, fontWeight: "700", letterSpacing: 1 }]}>
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function PostResult({ post }: { post: CommunityPost }) {
  const c = useColors();
  const { shadows } = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
      style={({ pressed }) => ({
        padding: 20,
        gap: spacing.md,
        marginBottom: spacing.md,
        opacity: pressed ? 0.78 : 1,
        backgroundColor: pressed ? c.surfaceMuted : c.white,
        borderRadius: radius.lg,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: c.line,
        boxShadow: shadows.card,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: radius.full,
            backgroundColor: c.cardWarm,
          }}
        >
          <Text style={{ color: c.charcoal, fontSize: 11, fontWeight: "700" }}>{post.topic}</Text>
        </View>
        <Text numberOfLines={1} style={[type.caption, { flex: 1, color: c.grey }]}>
          {post.anonymous ? "Anonymous" : post.author}
        </Text>
        <Icon icon={ArrowRight01Icon} size={16} color={c.grey} />
      </View>
      <Text
        selectable
        numberOfLines={3}
        style={{
          fontFamily: "GoogleSansFlex",
          color: c.ink,
          fontSize: 18,
          lineHeight: 27,
          fontWeight: "600",
        }}
      >
        {truncate(post.quote || post.body, 240)}
      </Text>
      {post.quote ? (
        <Text
          selectable
          numberOfLines={2}
          style={[type.body, { color: c.charcoal, fontSize: 15, lineHeight: 23 }]}
        >
          {truncate(post.body, 190)}
        </Text>
      ) : null}
      <Text style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}>
        {post.likes} {post.likes === 1 ? "light" : "lights"} · {post.comments}{" "}
        {post.comments === 1 ? "response" : "responses"}
      </Text>
    </Pressable>
  );
}

function ScriptureResult({ match }: { match: ScriptureMatch }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: "/scripture/[book]/[chapter]",
          params: {
            book: encodeURIComponent(match.book),
            chapter: String(match.chapter),
            ...(match.verse ? { verse: String(match.verse) } : {}),
          },
        })
      }
      style={({ pressed }) => ({
        minHeight: 112,
        padding: spacing.lg,
        gap: spacing.sm,
        marginBottom: 12,
        opacity: pressed ? 0.78 : 1,
        backgroundColor: pressed ? c.surfaceMuted : c.cardWarm,
        borderRadius: radius.lg,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: c.line,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ flex: 1, color: c.signal, fontSize: 13, fontWeight: "700" }}>
          {match.reference}
        </Text>
        <Text style={[type.caption, { color: c.grey }]}>KJV</Text>
        <Icon icon={ArrowRight01Icon} size={16} color={c.grey} />
      </View>
      <Text
        selectable
        numberOfLines={3}
        style={[type.body, { color: c.ink, fontSize: 16, lineHeight: 24 }]}
      >
        {match.snippet}
      </Text>
    </Pressable>
  );
}

export default function SearchScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [scope, setScope] = useState<SearchScope>("All");
  const [thoughtOrder, setThoughtOrder] = useState<ThoughtOrder>("Relevant");
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then((value) => setRecent(value ? (JSON.parse(value) as string[]) : []))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const active = debounced.length >= 2;
  const posts = useInfiniteQuery({
    queryKey: ["community-search", debounced],
    queryFn: ({ pageParam }) => searchCommunityFeed(debounced, pageParam, 20),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => (lastPage.length === 20 ? pages.length * 20 : undefined),
    enabled: active && scope !== "Scripture" && scope !== "People",
  });
  const postResults = useMemo(() => posts.data?.pages.flat() || [], [posts.data]);
  const people = useQuery({
    queryKey: ["people-search", debounced],
    queryFn: () => searchPeople(debounced),
    enabled: active && (scope === "All" || scope === "People"),
  });
  // Same reason as the reader: never run the 7MB parse straight from render.
  const wantsScripture = active && scope !== "Thoughts" && scope !== "Topics";
  const [scriptureReady, setScriptureReady] = useState(isScriptureReady);
  useEffect(() => {
    if (!wantsScripture || scriptureReady) return;
    let cancelled = false;
    warmScripture().then(() => {
      if (!cancelled) setScriptureReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [wantsScripture, scriptureReady]);

  const scripture = useMemo(
    () => (wantsScripture && scriptureReady ? searchScripture(debounced, 8) : []),
    [wantsScripture, scriptureReady, debounced],
  );
  const scriptureLoading = wantsScripture && !scriptureReady;
  const topics = useMemo(
    () =>
      [...new Set(postResults.map((post) => post.topic))].filter((topic) =>
        topic.toLowerCase().includes(debounced.toLowerCase()),
      ),
    [debounced, postResults],
  );
  const orderedPosts = useMemo(() => {
    const values = [...postResults];
    if (thoughtOrder === "Recent")
      return values.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (thoughtOrder === "Most lit")
      return values.sort((a, b) => b.likes + b.comments * 2 - (a.likes + a.comments * 2));
    const words = debounced.toLowerCase().split(/\s+/).filter(Boolean);
    const score = (post: CommunityPost) => {
      const topic = post.topic.toLowerCase();
      const quote = (post.quote || "").toLowerCase();
      const body = post.body.toLowerCase();
      return words.reduce(
        (total, word) =>
          total +
          (topic.includes(word) ? 5 : 0) +
          (quote.includes(word) ? 3 : 0) +
          (body.includes(word) ? 1 : 0),
        0,
      );
    };
    return values.sort((a, b) => score(b) - score(a));
  }, [debounced, postResults, thoughtOrder]);

  function commitSearch(value = query) {
    const normalized = value.trim();
    if (normalized.length < 2) return;
    setQuery(normalized);
    const next = [
      normalized,
      ...recent.filter((item) => item.toLowerCase() !== normalized.toLowerCase()),
    ].slice(0, 6);
    setRecent(next);
    AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => undefined);
  }

  const showPosts = scope === "All" || scope === "Thoughts";
  const showScripture = scope === "All" || scope === "Scripture";
  const showTopics = scope === "All" || scope === "Topics";
  const showPeople = scope === "All" || scope === "People";
  const noResults =
    active &&
    !posts.isLoading &&
    !scriptureLoading &&
    (!showPosts || !postResults.length) &&
    (!showScripture || !scripture.length) &&
    (!showTopics || !topics.length) &&
    (!showPeople || !people.data?.length);

  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 80, gap: spacing.lg }}
      >
        <View
          style={{
            minHeight: 58,
            paddingLeft: spacing.md,
            paddingRight: spacing.sm,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            borderRadius: radius.full,
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
            boxShadow: "0 2px 10px rgba(32,27,20,.045)",
          }}
        >
          <TextInput
            autoFocus
            returnKeyType="search"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => commitSearch()}
            placeholder="Search SpeakUp"
            placeholderTextColor={c.grey}
            style={[type.input, { flex: 1, color: c.ink }]}
          />
          {query ? (
            <Pressable accessibilityLabel="Clear search" onPress={() => setQuery("")} hitSlop={8}>
              <Icon icon={Cancel01Icon} size={18} color={c.grey} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Search"
            onPress={() => commitSearch()}
            style={({ pressed }) => ({
              minHeight: 42,
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              backgroundColor: c.fill,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <Text style={{ color: c.onFill, fontSize: 13, fontWeight: "700" }}>Search</Text>
            <Icon icon={Search01Icon} size={16} color={c.onFill} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {(["All", "Thoughts", "Scripture", "Topics", "People"] as SearchScope[]).map((item) => {
            const selected = scope === item;
            return (
              <Pressable
                key={item}
                onPress={() => setScope(item)}
                style={({ pressed }) => ({
                  minHeight: 36,
                  paddingHorizontal: 15,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.full,
                  backgroundColor: selected ? c.ink : pressed ? c.line : c.white,
                  borderWidth: selected ? 0 : 1,
                  borderColor: c.line,
                })}
              >
                <Text
                  style={{
                    color: selected ? c.white : c.ink,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!active ? (
          <View style={{ gap: spacing.xl }}>
            {recent.length ? (
              <ResultSection title="Recent">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setRecent([]);
                    AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => undefined);
                  }}
                  style={{ alignSelf: "flex-end", minHeight: 36, justifyContent: "center" }}
                >
                  <Text style={{ color: c.signal, fontSize: 13, fontWeight: "700" }}>
                    Clear history
                  </Text>
                </Pressable>
                {recent.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => commitSearch(item)}
                    style={{ minHeight: 42, flexDirection: "row", alignItems: "center", gap: 12 }}
                  >
                    <Icon icon={Clock01Icon} size={18} color={c.grey} />
                    <Text style={{ flex: 1, color: c.ink }}>{item}</Text>
                  </Pressable>
                ))}
              </ResultSection>
            ) : null}
            <ResultSection title="Try searching">
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {SUGGESTED_SEARCHES.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => commitSearch(item)}
                    style={({ pressed }) => ({
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: radius.full,
                      backgroundColor: pressed ? c.line : c.white,
                      borderWidth: 1,
                      borderColor: c.line,
                    })}
                  >
                    <Text style={{ color: c.ink }}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            </ResultSection>
          </View>
        ) : (
          <View style={{ gap: spacing.xl }}>
            {posts.isLoading ? <ActivityIndicator color={c.ink} /> : null}
            {showTopics && topics.length ? (
              <ResultSection title="Topics">
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderCurve: "continuous",
                    overflow: "hidden",
                    borderWidth: 1,
                    borderColor: c.line,
                  }}
                >
                  {topics.map((topic) => (
                    <Pressable
                      key={topic}
                      onPress={() => commitSearch(topic)}
                      style={({ pressed }) => ({
                        minHeight: 54,
                        paddingHorizontal: spacing.md,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: spacing.sm,
                        backgroundColor: pressed ? c.surfaceMuted : c.white,
                        borderBottomWidth: topic === topics.at(-1) ? 0 : 1,
                        borderBottomColor: c.line,
                      })}
                    >
                      <View
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: radius.full,
                          backgroundColor: c.signal,
                        }}
                      />
                      <Text style={{ flex: 1, color: c.ink, fontWeight: "600" }}>{topic}</Text>
                      <Icon icon={ArrowRight01Icon} size={17} color={c.grey} />
                    </Pressable>
                  ))}
                </View>
              </ResultSection>
            ) : null}
            {showPeople && people.data?.length ? (
              <ResultSection title="People">
                <View
                  style={{
                    borderRadius: radius.lg,
                    overflow: "hidden",
                    borderWidth: 1,
                    borderColor: c.line,
                  }}
                >
                  {people.data.map((person, index) => (
                    <Pressable
                      key={person.id}
                      onPress={() =>
                        router.push({ pathname: "/member/[id]", params: { id: person.id } })
                      }
                      style={{
                        minHeight: 68,
                        padding: spacing.md,
                        gap: 3,
                        backgroundColor: c.white,
                        borderBottomWidth: index === people.data.length - 1 ? 0 : 1,
                        borderBottomColor: c.line,
                      }}
                    >
                      <Text selectable style={{ color: c.ink, fontWeight: "800" }}>
                        {person.displayName}
                      </Text>
                      <Text selectable numberOfLines={2} style={[type.caption, { color: c.grey }]}>
                        {person.bio || "SpeakUp community member"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ResultSection>
            ) : null}
            {showPosts && postResults.length ? (
              <ResultSection title="Thoughts">
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingBottom: spacing.md }}
                >
                  {(["Relevant", "Recent", "Most lit"] as ThoughtOrder[]).map((order) => {
                    const selected = thoughtOrder === order;
                    return (
                      <Pressable
                        key={order}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => setThoughtOrder(order)}
                        style={({ pressed }) => ({
                          minHeight: 34,
                          paddingHorizontal: 13,
                          justifyContent: "center",
                          borderRadius: radius.full,
                          backgroundColor: selected
                            ? c.cardWarm
                            : pressed
                              ? c.surfaceMuted
                              : "transparent",
                          borderWidth: 1,
                          borderColor: selected ? c.ember : c.line,
                        })}
                      >
                        <Text
                          style={{
                            color: selected ? c.ink : c.grey,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {order}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <View>
                  {orderedPosts.map((post) => (
                    <PostResult post={post} key={post.id} />
                  ))}
                </View>
                {posts.hasNextPage ? (
                  <Pressable
                    disabled={posts.isFetchingNextPage}
                    onPress={() => posts.fetchNextPage()}
                    style={{
                      minHeight: 48,
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: c.line,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ color: c.ink, fontWeight: "700" }}>
                      {posts.isFetchingNextPage ? "Finding more…" : "Load more thoughts"}
                    </Text>
                  </Pressable>
                ) : null}
              </ResultSection>
            ) : null}
            {showScripture && scripture.length ? (
              <ResultSection title="Scripture">
                {scripture.map((match) => (
                  <ScriptureResult match={match} key={match.id} />
                ))}
              </ResultSection>
            ) : null}
            {noResults ? (
              <View style={{ paddingVertical: spacing.xxl, alignItems: "center", gap: spacing.sm }}>
                <Text selectable style={{ color: c.ink, fontSize: 18, fontWeight: "600" }}>
                  Nothing came to light.
                </Text>
                <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
                  Try another phrase, topic, or Scripture reference.
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}
