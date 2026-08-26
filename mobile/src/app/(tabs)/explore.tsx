import { Search01Icon } from "@hugeicons/core-free-icons";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "expo-router";
import { loadFeed, type CommunityPost } from "@/api/community";
import { searchScripture, type ScriptureMatch } from "@/lib/bible";
import { AdaptiveGlass } from "@/components/adaptive-glass";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenHeading } from "@/components/screen-heading";
import { palette, radius, spacing, type } from "@/theme";

function truncate(text: string, max: number) {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max).trim()}…`;
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text style={[type.caption, { color: palette.grey, fontWeight: "800", letterSpacing: 1.3 }]}>
      {children}
    </Text>
  );
}

function SearchPostRow({ post }: { post: CommunityPost }) {
  return (
    <Link href={{ pathname: "/post/[id]", params: { id: post.id } }} asChild>
      <Pressable
        style={({ pressed }) => ({
          backgroundColor: palette.white,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          padding: spacing.md,
          gap: spacing.xs,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <View
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
        >
          <Text style={{ fontWeight: "800", color: palette.ink }}>{post.author}</Text>
          <Text style={[type.caption, { color: palette.grey }]}>{post.topic}</Text>
        </View>
        <Text selectable style={[type.body, { color: palette.charcoal }]}>
          {truncate(post.quote || post.body, 140)}
        </Text>
      </Pressable>
    </Link>
  );
}

function ScriptureResultRow({ match }: { match: ScriptureMatch }) {
  return (
    <Link
      href={{
        pathname: "/scripture/[book]/[chapter]",
        params: {
          book: encodeURIComponent(match.book),
          chapter: String(match.chapter),
          ...(match.verse ? { verse: String(match.verse) } : {}),
        },
      }}
      asChild
    >
      <Pressable
        style={({ pressed }) => ({
          borderWidth: 1,
          borderColor: "#D7D4CC",
          borderRadius: radius.lg,
          borderCurve: "continuous",
          padding: spacing.sm,
          gap: 2,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Text style={[type.caption, { fontWeight: "800", color: palette.charcoal }]}>
          {match.reference}
        </Text>
        <Text selectable numberOfLines={2} style={[type.caption, { color: palette.grey }]}>
          {match.snippet}
        </Text>
      </Pressable>
    </Link>
  );
}

export default function ExploreScreen() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const isSearching = debounced.trim().length >= 2;
  const results = useQuery({
    queryKey: ["community-search", debounced],
    queryFn: () => loadFeed(debounced),
    enabled: isSearching,
  });
  const scriptureMatches = useMemo(
    () => (isSearching ? searchScripture(debounced, 3) : []),
    [debounced, isSearching],
  );
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.paper }}
      contentContainerStyle={{
        padding: spacing.md,
        paddingTop: spacing.xl,
        paddingBottom: 120,
        gap: spacing.lg,
      }}
    >
      <ScreenHeading eyebrow="Explore" title="Dig deeper." />
      <AdaptiveGlass
        style={{
          borderRadius: radius.full,
          overflow: "hidden",
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: spacing.md,
          gap: spacing.sm,
        }}
      >
        <Icon icon={Search01Icon} color={palette.grey} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search thoughts, scripture, topics"
          placeholderTextColor={palette.grey}
          style={[type.input, { flex: 1, minHeight: 52, color: palette.ink }]}
        />
      </AdaptiveGlass>
      {isSearching && results.data && results.data.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <SectionLabel>POSTS</SectionLabel>
          {results.data.map((post) => (
            <SearchPostRow post={post} key={post.id} />
          ))}
        </View>
      )}
      {isSearching && !results.isLoading && results.data?.length === 0 && scriptureMatches.length === 0 && (
        <Text style={[type.body, { color: palette.grey }]}>Nothing found for “{debounced}”.</Text>
      )}
      {isSearching && scriptureMatches.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <SectionLabel>SUGGESTED SCRIPTURE</SectionLabel>
          {scriptureMatches.map((match) => (
            <ScriptureResultRow match={match} key={match.id} />
          ))}
        </View>
      )}
      <SectionLabel>TRENDING IN THE LIGHT</SectionLabel>
      {["Beyond the walls", "Scripture", "Faith & culture", "Questions"].map((topic, index) => (
        <View
          key={topic}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            paddingVertical: spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: "#D7D4CC",
          }}
        >
          <Text style={[type.title, { color: "#B9B5AC" }]}>0{index + 1}</Text>
          <View>
            <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: "800" }}>
              {topic}
            </Text>
            <Text selectable style={[type.caption, { color: palette.grey }]}>
              Explore live conversations
            </Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
