import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeInLeft, FadeInRight, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { KidsStory } from "@/api/ages";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { FinishCard } from "./finish";
import { Glim } from "./glim";
import { KidButton, KidsBackground, KidsClose, SegmentBars } from "./kids-ui";
import { buzz, kids, kidsColors } from "./kids-theme";
import { StoryIllustration } from "./story-scene";

function NavButton({ dir, onPress, disabled }: { dir: "back" | "next"; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dir === "back" ? "Previous page" : "Next page"}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: dir === "next" ? "#FFFFFF" : "rgba(255,255,255,0.16)",
        opacity: disabled ? 0.3 : 1,
        transform: [{ scale: pressed ? 0.9 : 1 }],
      })}
    >
      <Icon
        icon={dir === "back" ? ArrowLeft01Icon : ArrowRight01Icon}
        size={36}
        color={dir === "next" ? kids.ink : "#FFFFFF"}
        strokeWidth={2.6}
      />
    </Pressable>
  );
}

/**
 * A picture-book story, Stories-style: segmented progress along the top, tap
 * the right side (or swipe left) to turn the page, the left side to go back.
 * Big Back / Next buttons do the same for anyone who prefers buttons, and for
 * screen readers. After the last page comes a "wonder" question, then stars.
 */
export function StoryViewer({ story, alreadyDone }: { story: KidsStory; alreadyDone: boolean }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const last = story.pages.length; // the wonder page
  const accent = kidsColors[story.color];

  function go(delta: 1 | -1) {
    const next = Math.max(0, Math.min(last + 1, index + delta));
    if (next === index) return;
    buzz.tap();
    setDir(delta);
    setIndex(next);
  }

  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e) => go(e.x < width / 3 ? -1 : 1));
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .onEnd((e) => {
      if (e.translationX < -50) go(1);
      else if (e.translationX > 50) go(-1);
    });

  if (index > last) {
    return (
      <View style={{ flex: 1, backgroundColor: kids.bg }}>
        <KidsBackground />
        <FinishCard
          itemId={story.id}
          stars={story.stars}
          title="The end!"
          message={alreadyDone ? "You already read this one today. Read it as often as you like!" : `A story about ${story.value.toLowerCase()}.`}
          alreadyDone={alreadyDone}
        />
      </View>
    );
  }

  const page = index < last ? story.pages[index] : null;
  const Enter = dir === 1 ? FadeInRight : FadeInLeft;

  return (
    <View style={{ flex: 1, backgroundColor: kids.bg }}>
      <KidsBackground />
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <SegmentBars count={last + 1} index={index} color={accent.bg} />
          <KidsClose />
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View style={{ paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: accent.bg }}>
            <Text style={{ color: accent.fg, fontSize: 14, fontWeight: "700" }}>{story.value}</Text>
          </View>
          <Text numberOfLines={1} style={{ flex: 1, color: kids.muted, fontSize: 16, fontWeight: "600" }}>
            {story.title}
          </Text>
        </View>
      </View>

      <GestureDetector gesture={Gesture.Race(swipe, tap)}>
        <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
          {page ? (
            <Animated.View key={index} entering={Enter.springify().damping(16)} style={{ gap: 20 }}>
              <StoryIllustration scene={page.scene} />
              <Text
                maxFontSizeMultiplier={2}
                style={{ color: kids.text, fontSize: 26, lineHeight: 35, fontWeight: "600" }}
              >
                {page.text}
              </Text>
            </Animated.View>
          ) : (
            <Animated.View
              key="wonder"
              entering={ZoomIn.springify().damping(10)}
              style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20 }}
            >
              <Glim size={150} mood="wow" />
              <Text style={{ color: accent.soft, fontSize: 18, fontWeight: "700", letterSpacing: 1 }}>I WONDER…</Text>
              <Text
                maxFontSizeMultiplier={2}
                style={{ color: kids.text, fontSize: 30, lineHeight: 38, fontWeight: "700", textAlign: "center" }}
              >
                {story.wonder}
              </Text>
            </Animated.View>
          )}
        </View>
      </GestureDetector>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 24,
          paddingBottom: insets.bottom + 16,
          paddingTop: 8,
        }}
      >
        <NavButton dir="back" onPress={() => go(-1)} disabled={index === 0} />
        {index === last ? (
          <KidButton label="I thought about it!" color={story.color} onPress={() => go(1)} style={{ flex: 1, marginLeft: 16 }} />
        ) : (
          <NavButton dir="next" onPress={() => go(1)} />
        )}
      </View>
    </View>
  );
}
