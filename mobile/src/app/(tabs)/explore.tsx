/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { ArrowUpRight01Icon, ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Image } from "expo-image";
import { Link, router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { loadFeed } from "@/api/community";
import { verseForToday } from "@/data/daily-light";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

const FALLBACK_TOPICS = ["Scripture", "Faith & culture", "Questions", "Beyond the walls"];

const SCRIPTURE_SHORTCUTS = [
  { book: "Psalms", chapter: 23, description: "Comfort and guidance" },
  { book: "John", chapter: 3, description: "The love of God" },
  { book: "Romans", chapter: 8, description: "Life in the Spirit" },
  { book: "Proverbs", chapter: 3, description: "Trust over understanding" },
  { book: "Isaiah", chapter: 40, description: "Strength renewed" },
] as const;

function SectionHeader({ title, detail }: { title: string; detail?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text selectable style={{ color: c.ink, fontSize: 21, lineHeight: 26, fontWeight: "600" }}>
        {title}
      </Text>
      {detail ? (
        <Text selectable style={[type.caption, { color: c.grey, fontSize: 13, lineHeight: 18 }]}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

export default function ExploreScreen() {
  const c = useColors();
  const verse = useMemo(() => verseForToday(), []);
  const feed = useQuery({ queryKey: ["community-feed"], queryFn: () => loadFeed() });
  const topics = Object.entries(
    (feed.data || []).reduce<Record<string, number>>((counts, post) => {
      counts[post.topic] = (counts[post.topic] || 0) + 1;
      return counts;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const topicRows = topics.length ? topics : FALLBACK_TOPICS.map((topic) => [topic, 0] as const);

  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.lg,
          paddingBottom: 130,
          gap: 36,
        }}
      >
        <View style={{ gap: 2 }}>
          <Text
            selectable
            style={{ color: c.ink, fontSize: 34, lineHeight: 40, fontWeight: "600" }}
          >
            Explore
          </Text>
          <Text selectable style={[type.body, { color: c.grey }]}>
            Scripture, questions, and ideas worth sitting with.
          </Text>
        </View>

        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Open search"
          onPress={() => router.push("/search")}
          style={({ pressed }) => ({
            minHeight: 58,
            paddingLeft: spacing.md,
            paddingRight: spacing.sm,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            borderRadius: radius.full,
            backgroundColor: pressed ? c.stoneSoft : c.white,
            borderWidth: 1,
            borderColor: c.line,
            boxShadow: "0 2px 10px rgba(32,27,20,.045)",
          })}
        >
          <Text style={{ flex: 1, color: c.grey, fontSize: 15 }}>
            Search thoughts, topics, Scripture
          </Text>
          <View
            style={{
              minHeight: 42,
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              backgroundColor: c.fill,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
            }}
          >
            <Text style={{ color: c.onFill, fontSize: 13, fontWeight: "700" }}>Search</Text>
            <Icon icon={Search01Icon} size={16} color={c.onFill} />
          </View>
        </Pressable>

        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Choose your next step" detail="Formation for the mind, faith made useful in the world" />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Pressable onPress={() => router.push("/discovery")} style={({ pressed }) => ({ flex: 1, minHeight: 150, padding: spacing.md, justifyContent: "space-between", borderRadius: radius.lg, backgroundColor: c.cardWarm, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.72 : 1 })}>
              <Text style={[type.caption, { color: c.signal, fontWeight: "800" }]}>DISCOVER</Text>
              <View style={{ gap: 6 }}>
                <Text selectable style={{ color: c.ink, fontFamily: "Flexing", fontSize: 23, lineHeight: 25 }}>Go deeper.</Text>
                <Text style={[type.caption, { color: c.grey }]}>Read, question, practise.</Text>
              </View>
            </Pressable>
            <Pressable onPress={() => router.push("/beyond-walls")} style={({ pressed }) => ({ flex: 1, minHeight: 150, padding: spacing.md, justifyContent: "space-between", borderRadius: radius.lg, backgroundColor: c.white, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.72 : 1 })}>
              <Text style={[type.caption, { color: c.signal, fontWeight: "800" }]}>SERVE</Text>
              <View style={{ gap: 6 }}>
                <Text selectable style={{ color: c.ink, fontFamily: "Flexing", fontSize: 23, lineHeight: 25 }}>Beyond walls.</Text>
                <Text style={[type.caption, { color: c.grey }]}>Turn conviction into action.</Text>
              </View>
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/search", params: { q: "light" } })}
          style={({ pressed }) => ({
            minHeight: 192,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            padding: spacing.lg,
            overflow: "hidden",
            backgroundColor: c.fill,
            opacity: pressed ? 0.88 : 1,
          })}
        >
          <View style={{ width: "62%", flex: 1, justifyContent: "space-between", zIndex: 1 }}>
            <View
              style={{
                alignSelf: "flex-start",
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: radius.full,
                backgroundColor: "rgba(255,255,255,.12)",
              }}
            >
              <Text style={[type.caption, { color: c.emberSoft, fontWeight: "700" }]}>
                FEATURED
              </Text>
            </View>
            <View style={{ gap: spacing.sm }}>
              <Text
                selectable
                style={{
                  fontFamily: "Flexing",
                  color: c.onFill,
                  fontSize: 28,
                  lineHeight: 30,
                }}
              >
                Follow the light.
              </Text>
              <Text selectable style={[type.caption, { color: c.onFill, opacity: 0.72 }]}>
                Discover conversations about courage, calling, and truth.
              </Text>
              <Icon icon={ArrowUpRight01Icon} color={c.onFill} size={18} />
            </View>
          </View>
          <Image
            alt=""
            source={require("@/assets/illustrations/explore-truth-3d.png")}
            contentFit="contain"
            style={{ position: "absolute", width: 190, height: 170, right: -30, bottom: -8 }}
          />
        </Pressable>

        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Conversations" detail="What the community is thinking through" />
          <View
            style={{
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: c.line,
            }}
          >
            {topicRows.map(([topic, count], index) => (
              <Pressable
                key={topic}
                onPress={() => router.push({ pathname: "/search", params: { q: topic } })}
                style={({ pressed }) => ({
                  minHeight: 68,
                  paddingVertical: spacing.md,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.md,
                  backgroundColor: pressed ? c.surfaceMuted : "transparent",
                  borderBottomWidth: index === topicRows.length - 1 ? 0 : 1,
                  borderBottomColor: c.line,
                })}
              >
                <Text
                  style={{
                    width: 24,
                    color: c.signal,
                    fontSize: 12,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {String(index + 1).padStart(2, "0")}
                </Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    selectable
                    style={{ color: c.ink, fontSize: 17, lineHeight: 22, fontWeight: "600" }}
                  >
                    {topic}
                  </Text>
                  <Text style={[type.caption, { color: c.grey }]}>
                    {count
                      ? `${count} ${count === 1 ? "thought" : "thoughts"}`
                      : "Explore the topic"}
                  </Text>
                </View>
                <Icon icon={ArrowUpRight01Icon} size={17} color={c.grey} />
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Open Scripture" detail="King James Version" />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Read ${verse.book} chapter ${verse.chapter}`}
            onPress={() =>
              router.push({
                pathname: "/scripture/[book]/[chapter]",
                params: { book: verse.book, chapter: String(verse.chapter) },
              })
            }
            style={({ pressed }) => ({
              padding: spacing.lg,
              gap: spacing.md,
              borderRadius: radius.lg,
              borderCurve: "continuous",
              overflow: "hidden",
              backgroundColor: c.cardWarm,
              borderWidth: 1,
              borderColor: c.line,
              opacity: pressed ? 0.9 : 1,
            })}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.ember }} />
              <Text
                style={[type.caption, { color: c.grey, fontWeight: "700", letterSpacing: 1.2 }]}
              >
                TODAY&apos;S LIGHT
              </Text>
            </View>
            <Text
              selectable
              style={{
                fontFamily: "Flexing",
                color: c.ink,
                fontSize: 25,
                lineHeight: 33,
                letterSpacing: -0.2,
              }}
            >
              {verse.text}
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing.sm,
              }}
            >
              <Text style={[type.caption, { color: c.charcoal, fontWeight: "700" }]}>
                {verse.book} {verse.chapter}:{verse.verse}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[type.caption, { color: c.grey }]}>Read the chapter</Text>
                <Icon icon={ArrowRight01Icon} size={15} color={c.grey} />
              </View>
            </View>
          </Pressable>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.md }}
          >
            {SCRIPTURE_SHORTCUTS.map(({ book, chapter, description }) => (
              <Link
                key={`${book} ${chapter}`}
                href={{
                  pathname: "/scripture/[book]/[chapter]",
                  params: { book, chapter: String(chapter) },
                }}
                asChild
              >
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    minWidth: 150,
                    minHeight: 84,
                    padding: spacing.md,
                    justifyContent: "space-between",
                    gap: spacing.md,
                    borderRadius: radius.md,
                    borderCurve: "continuous",
                    backgroundColor: pressed ? c.surfaceMuted : c.white,
                    borderWidth: 1,
                    borderColor: c.line,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: "Flexing",
                      color: c.ink,
                      fontSize: 19,
                      lineHeight: 22,
                    }}
                  >
                    {book} {chapter}
                  </Text>
                  <Text style={[type.caption, { color: c.grey }]}>{description}</Text>
                </Pressable>
              </Link>
            ))}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/search")}
            style={({ pressed }) => ({
              minHeight: 46,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.sm,
              borderRadius: radius.full,
              opacity: pressed ? 0.55 : 1,
            })}
          >
            <Text style={{ color: c.ink, fontSize: 13, fontWeight: "600" }}>
              Search all Scripture
            </Text>
            <Icon icon={ArrowUpRight01Icon} size={15} color={c.ink} />
          </Pressable>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}
