import {
  BookOpen01Icon,
  ChartHistogramIcon,
  PuzzleIcon,
  StarIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { router, type Href } from "expo-router";
import { useEffect, type ComponentProps } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKidsToday, type KidsColor } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { BadgeShelf } from "./badges";
import { Glim } from "./glim";
import { HoldToConfirm, KidButton, KidsBackground, StarCounter, kidsText } from "./kids-ui";
import { buzz, kids, kidsColors } from "./kids-theme";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

type IconType = ComponentProps<typeof Icon>["icon"];

function AdventureCard({
  kind,
  title,
  color,
  icon,
  stars,
  done,
  next,
  index,
  href,
}: {
  kind: string;
  title: string;
  color: KidsColor;
  icon: IconType;
  stars: number;
  done: boolean;
  /** The first unfinished card nudges with a little wiggle. */
  next: boolean;
  index: number;
  href: Href;
}) {
  const reduced = useReducedMotion();
  const nudge = useSharedValue(0);
  useEffect(() => {
    if (!next || reduced) return;
    nudge.set(
      withRepeat(
        withSequence(
          withTiming(0, { duration: 1800 }),
          withTiming(1, { duration: 120 }),
          withTiming(-1, { duration: 120 }),
          withTiming(1, { duration: 120 }),
          withTiming(0, { duration: 120, easing: Easing.out(Easing.quad) }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(nudge);
  }, [next, reduced, nudge]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${nudge.get() * 10}deg` }, { scale: 1 + Math.abs(nudge.get()) * 0.08 }] }));
  const c = kidsColors[color];
  return (
    <Animated.View entering={FadeInDown.delay(200 + index * 140).springify().damping(13)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${kind}: ${title}. ${done ? "Done!" : `${stars} stars`}`}
        onPress={() => {
          buzz.pop();
          router.push(href);
        }}
        style={({ pressed }) => ({
          minHeight: 132,
          borderRadius: kids.radius,
          padding: 18,
          backgroundColor: c.bg,
          flexDirection: "row",
          alignItems: "center",
          gap: 16,
          borderBottomWidth: 6,
          borderBottomColor: "rgba(0,0,0,0.25)",
          transform: [{ scale: pressed ? 0.96 : 1 }],
        })}
      >
        <Animated.View
          style={[
            {
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: "rgba(255,255,255,0.38)",
              alignItems: "center",
              justifyContent: "center",
            },
            iconStyle,
          ]}
        >
          <Icon icon={icon} size={40} color={c.fg} strokeWidth={2} />
        </Animated.View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ color: c.fg, fontSize: 14, fontWeight: "700", letterSpacing: 1, opacity: 0.8 }}>
            {kind.toUpperCase()}
          </Text>
          <Text style={{ color: c.fg, fontSize: 21, lineHeight: 26, fontWeight: "700" }}>{title}</Text>
          <View
            style={{
              alignSelf: "flex-start",
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: done ? kids.good : "rgba(0,0,0,0.18)",
            }}
          >
            <Icon icon={done ? Tick02Icon : StarIcon} size={16} color={done ? kids.ink : "#FFE7A3"} filled={!done} strokeWidth={2.4} />
            <Text style={{ color: done ? kids.ink : "#FFFFFF", fontSize: 14, fontWeight: "700" }}>
              {done ? "Done!" : `+${stars}`}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Kids home: hello from Glim, the stars, today's three adventures, badges. */
export function KidsHome() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const today = useKidsToday();
  const pull = usePullRefresh(today.refetch);
  const first = user?.displayName.split(" ")[0] ?? "friend";

  if (!today.data) {
    return (
      <View style={{ flex: 1, backgroundColor: kids.bg, alignItems: "center", justifyContent: "center", padding: 24, gap: 18 }}>
        <KidsBackground />
        <Glim size={150} mood={today.isError ? "sleepy" : "happy"} />
        <Text accessibilityLiveRegion="polite" style={[kidsText.h2, { textAlign: "center" }]}>
          {today.isError ? "Oops, Glim can't find today's adventure." : "Getting today's adventure ready…"}
        </Text>
        {today.isError ? <KidButton label="Try again" onPress={() => today.refetch()} /> : null}
      </View>
    );
  }

  const d = today.data;
  const items = [
    { id: d.infographic.id, kind: "Explainer", title: d.infographic.title, color: d.infographic.color, icon: ChartHistogramIcon, stars: d.infographic.stars, href: { pathname: "/infographic/[id]", params: { id: d.infographic.id } } },
    { id: d.story.id, kind: "Story", title: d.story.title, color: d.story.color, icon: BookOpen01Icon, stars: d.story.stars, href: { pathname: "/story/[id]", params: { id: d.story.id } } },
    { id: d.quiz.id, kind: "Quiz", title: d.quiz.title, color: d.quiz.color, icon: PuzzleIcon, stars: d.quiz.starsPerQuestion * d.quiz.questions.length, href: { pathname: "/quiz/[id]", params: { id: d.quiz.id } } },
  ] as const;
  const nextId = items.find((i) => !d.completed.includes(i.id))?.id;
  const allDone = !nextId;

  return (
    <View style={{ flex: 1, backgroundColor: kids.bg }}>
      <KidsBackground />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 18 }}
        refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor="#FFC93C" />}
      >
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, gap: 8 }}>
          <Glim size={96} mood={allDone ? "cheer" : "happy"} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: kids.muted, fontSize: 17, fontWeight: "600" }}>Hi {first}!</Text>
            <Text accessibilityRole="header" style={{ color: kids.text, fontSize: 26, lineHeight: 31, fontWeight: "700" }}>
              {allDone ? "You did everything!" : "Ready to explore?"}
            </Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <StarCounter stars={d.stars} big />
          <Text style={{ flex: 1, color: kids.muted, fontSize: 15, lineHeight: 20 }}>
            {allDone ? "Come back tomorrow for a new adventure." : "Finish adventures to fill your sky with stars."}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, gap: 14 }}>
          <Text accessibilityRole="header" style={kidsText.h2}>
            Today&apos;s adventure
          </Text>
          {items.map((it, i) => (
            <AdventureCard
              key={it.id}
              kind={it.kind}
              title={it.title}
              color={it.color}
              icon={it.icon}
              stars={it.stars}
              done={d.completed.includes(it.id)}
              next={it.id === nextId}
              index={i}
              href={it.href}
            />
          ))}
          {allDone ? (
            <Animated.View
              entering={ZoomIn.springify().damping(9)}
              style={{ borderRadius: kids.radius, padding: 18, backgroundColor: "rgba(255,201,60,0.16)", borderWidth: 2, borderColor: "#FFC93C" }}
            >
              <Text style={{ color: "#FFE7A3", fontSize: 19, lineHeight: 26, fontWeight: "700", textAlign: "center" }}>
                All done for today. Now go play, read, or tell someone what you learned!
              </Text>
            </Animated.View>
          ) : null}
        </View>

        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[kidsText.h2, { paddingHorizontal: 20 }]}>
            Your badges
          </Text>
          <BadgeShelf badges={d.badges} />
        </View>

        <View style={{ alignItems: "center", paddingTop: 24 }}>
          <HoldToConfirm label="Grown-ups" onConfirm={() => router.push("/grown-ups")} />
        </View>
      </ScrollView>
    </View>
  );
}
