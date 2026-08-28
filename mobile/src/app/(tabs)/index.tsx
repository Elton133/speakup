/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import {
  ArrowRight01Icon,
  BookOpen01Icon,
  Comment01Icon,
  FavouriteIcon,
  Fire02Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { loadFeed, type CommunityPost } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { getTodaysLight } from "@/data/daily-lights";
import { useLightProgress } from "@/hooks/use-light-progress";
import { useTodayLightStatus } from "@/hooks/use-todays-light";
import { radius, spacing, type, useColors, useTheme } from "@/theme";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function HomeHeader({ streak, lightReceived }: { streak: number; lightReceived: boolean }) {
  const c = useColors();
  const { shadows } = useTheme();
  const today = getTodaysLight();
  return (
    <View style={{ gap: spacing.xl, paddingBottom: spacing.sm }}>
      <View style={{ gap: spacing.sm }}>
        <Text
          selectable
          style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1 }]}
        >
          {new Intl.DateTimeFormat(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          }).format(new Date())}
        </Text>
        <Text
          selectable
          style={{
            color: c.ink,
            fontSize: 30,
            lineHeight: 36,
            letterSpacing: -0.8,
          }}
        >
          {getGreeting()}.
        </Text>
        <Text selectable style={[type.body, { color: c.grey }]}>
          Begin with something worth carrying.
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open today’s light"
        onPress={() => router.push("/today-light")}
        style={({ pressed }) => ({
          minHeight: 340,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          backgroundColor: lightReceived ? c.noticeHighlight : c.cardWarm,
          overflow: "hidden",
          padding: spacing.lg,
          borderWidth: 1,
          borderColor: c.line,
          boxShadow: shadows.raised,
          opacity: pressed ? 0.94 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        })}
      >
        <View
          style={{
            zIndex: 2,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon icon={BookOpen01Icon} size={16} color={c.signal} strokeWidth={2} />
            <Text style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1 }]}>
              TODAY’S LIGHT
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: radius.full,
              backgroundColor: c.glassLight,
              paddingHorizontal: 10,
              paddingVertical: 7,
            }}
          >
            <Icon icon={Fire02Icon} size={14} color={c.ember} strokeWidth={2} />
            <Text style={[type.caption, { color: c.charcoal, fontWeight: "700" }]}>
              {streak} {streak === 1 ? "day" : "days"}
            </Text>
          </View>
        </View>

        <View style={{ width: "61%", gap: spacing.md, zIndex: 2, paddingTop: spacing.xl }}>
          <Text
            selectable
            style={{
              fontFamily: "Flexing",
              color: c.ink,
              fontSize: 36,
              lineHeight: 39,
              letterSpacing: -0.7,
            }}
          >
            {lightReceived ? "Your light is burning." : "Light for today."}
          </Text>
          <Text
            selectable
            style={[type.caption, { color: c.ink, fontWeight: "700", letterSpacing: 0.4 }]}
          >
            {today.reference.toUpperCase()}
          </Text>
          <Text selectable numberOfLines={4} style={[type.body, { color: c.charcoal }]}>
            “{today.scripture}”
          </Text>
        </View>

        <View
          style={{
            zIndex: 3,
            minHeight: 54,
            marginTop: spacing.xl,
            paddingHorizontal: spacing.md,
            borderRadius: radius.full,
            backgroundColor: c.fill,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ color: c.onFill, fontSize: 15, fontWeight: "700" }}>
            {lightReceived ? "Return to today’s light" : "Light today’s lamp"}
          </Text>
          <Icon icon={ArrowRight01Icon} size={19} color={c.onFill} strokeWidth={2} />
        </View>

        {lightReceived ? (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 190,
              height: 190,
              right: -4,
              top: 42,
              borderRadius: 95,
              backgroundColor: "rgba(255, 168, 55, 0.18)",
              boxShadow: "0 0 60px rgba(255, 145, 34, 0.38)",
            }}
          />
        ) : null}
        <Image
          alt={lightReceived ? "A lit lantern held high" : "A lantern waiting to be lit"}
          source={require("@/assets/illustrations/light-streak-3d.png")}
          contentFit="contain"
          transition={250}
          style={{
            position: "absolute",
            width: 188,
            height: 292,
            right: -13,
            top: 34,
            opacity: lightReceived ? 1 : 0.28,
          }}
        />
      </Pressable>

      <View style={{ gap: spacing.sm }}>
        <Text style={[type.caption, { color: c.grey, fontWeight: "700", letterSpacing: 1 }]}>
          BRING SOMETHING TO LIGHT
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create a new thought"
          onPress={() => router.push("/create")}
          style={({ pressed }) => ({
            minHeight: 64,
            paddingHorizontal: spacing.md,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            backgroundColor: pressed ? c.stoneSoft : c.white,
            borderWidth: 1,
            borderColor: c.line,
            boxShadow: shadows.card,
            transform: [{ scale: pressed ? 0.99 : 1 }],
          })}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.full,
              backgroundColor: c.highlight,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon icon={SparklesIcon} size={18} color={c.ember} strokeWidth={2} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.ink, fontSize: 15, fontWeight: "600" }}>Share a thought</Text>
            <Text style={[type.caption, { color: c.grey }]}>
              A question, reflection, voice or video
            </Text>
          </View>
          <Icon icon={ArrowRight01Icon} size={18} color={c.grey} />
        </Pressable>
      </View>

      <View
        style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}
      >
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.ink, fontSize: 20, lineHeight: 25, fontWeight: "600" }}>
            From the community
          </Text>
          <Text style={[type.caption, { color: c.grey }]}>Thoughts worth slowing down for</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/explore")}
          hitSlop={12}
          style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1, paddingVertical: spacing.xs })}
        >
          <Text style={[type.caption, { color: c.signal, fontWeight: "700" }]}>EXPLORE</Text>
        </Pressable>
      </View>
    </View>
  );
}

function HomePostTile({ post, index }: { post: CommunityPost; index: number }) {
  const c = useColors();
  const { shadows } = useTheme();
  const primary = post.quote || post.body;
  const surface = index % 5 === 1 ? c.cardWarm : index % 5 === 3 ? c.noticeHighlight : c.white;

  return (
    <View
      style={{
        borderRadius: radius.lg,
        borderCurve: "continuous",
        backgroundColor: surface,
        borderWidth: 1,
        borderColor: c.line,
        boxShadow: shadows.card,
        overflow: "hidden",
      }}
    >
      <Pressable
        onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Open ${post.topic} thought by ${post.anonymous ? "Anonymous" : post.author}`}
        style={({ pressed }) => ({
          borderRadius: radius.lg,
          borderCurve: "continuous",
          backgroundColor: pressed ? c.surfaceMuted : "transparent",
          opacity: pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          transitionProperty: "transform, opacity, background-color",
          transitionDuration: "120ms",
          transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
        })}
      >
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <View
            style={{
              alignSelf: "flex-start",
              maxWidth: "100%",
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xs,
              borderRadius: radius.full,
              backgroundColor: c.highlight,
            }}
          >
            <Text
              numberOfLines={1}
              style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 0.7 }]}
            >
              {post.topic.toUpperCase()}
            </Text>
          </View>

          <Text
            selectable
            numberOfLines={post.quote ? 7 : 9}
            style={{
              color: c.ink,
              fontFamily: "GoogleSansFlex",
              fontSize: post.quote ? 19 : 16,
              lineHeight: post.quote ? 27 : 24,
              fontWeight: post.quote ? "600" : "400",
            }}
          >
            {primary}
          </Text>
          {post.quote ? (
            <Text selectable numberOfLines={3} style={[type.caption, { color: c.grey }]}>
              {post.body}
            </Text>
          ) : null}

          <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
            <View style={{ height: 1, backgroundColor: c.line }} />
            <Text selectable numberOfLines={1} style={[type.caption, { color: c.charcoal }]}>
              {post.anonymous ? "Anonymous" : post.author}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon icon={FavouriteIcon} size={15} color={post.liked ? c.signal : c.grey} />
                <Text style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}>
                  {post.likes}
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon icon={Comment01Icon} size={15} color={c.grey} />
                <Text style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}>
                  {post.comments}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function MasonryFeed({ posts }: { posts: CommunityPost[] }) {
  const columns = posts.reduce<[CommunityPost[], CommunityPost[]]>(
    (result, post, index) => {
      result[index % 2].push(post);
      return result;
    },
    [[], []],
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
      {columns.map((column, columnIndex) => (
        <View key={columnIndex} style={{ flex: 1, gap: spacing.sm }}>
          {column.map((post, rowIndex) => (
            <HomePostTile post={post} index={rowIndex * 2 + columnIndex} key={post.id} />
          ))}
        </View>
      ))}
    </View>
  );
}

export default function FeedScreen() {
  const c = useColors();
  const progress = useLightProgress();
  const lightReceived = useTodayLightStatus();
  const feed = useQuery({ queryKey: ["community-feed"], queryFn: () => loadFeed() });
  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: 140,
          gap: spacing.md,
        }}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching}
            onRefresh={feed.refetch}
            tintColor={c.ink}
            colors={[c.signal]}
          />
        }
      >
        <HomeHeader streak={progress.currentStreak} lightReceived={lightReceived} />
        {feed.data?.length ? (
          <MasonryFeed posts={feed.data} />
        ) : feed.isLoading ? (
          <ActivityIndicator color={c.ink} />
        ) : (
          <View style={{ padding: spacing.xl, gap: spacing.sm, alignItems: "center" }}>
            {feed.error ? (
              <Image
                alt=""
                source={require("@/assets/illustrations/offline-light-3d.png")}
                contentFit="contain"
                style={{ width: 170, height: 170 }}
              />
            ) : null}
            <Text selectable style={{ color: c.ink, fontWeight: "700" }}>
              {feed.error ? "The live feed could not be reached." : "The feed is quiet."}
            </Text>
            {feed.error instanceof Error ? (
              <Text selectable style={[type.caption, { color: c.grey, textAlign: "center" }]}>
                {feed.error.message}
              </Text>
            ) : null}
            <Pressable onPress={() => feed.refetch()}>
              <Text style={{ color: c.grey }}>Try again</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}
