import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { KidsInfographic } from "@/api/ages";
import { Icon } from "@/components/icon";
import { FinishCard } from "./finish";
import { InfographicStepView } from "./infographic";
import { KidButton, KidsBackground, KidsClose, SegmentBars } from "./kids-ui";
import { buzz, kids, kidsColors } from "./kids-theme";

/** Tap-through player for an infographic: one step per screen, then stars. */
export function InfographicPlayer({ info, alreadyDone }: { info: KidsInfographic; alreadyDone: boolean }) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const total = info.steps.length;

  if (index >= total) {
    return (
      <View style={{ flex: 1, backgroundColor: kids.bg }}>
        <KidsBackground />
        <FinishCard
          itemId={info.id}
          stars={info.stars}
          title="You figured it out!"
          message={alreadyDone ? "You already finished this one today. Nice to see it again!" : info.subtitle}
          alreadyDone={alreadyDone}
        />
      </View>
    );
  }

  const step = info.steps[index];
  return (
    <View style={{ flex: 1, backgroundColor: kids.bg }}>
      <KidsBackground />
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <SegmentBars count={total} index={index} color={kidsColors[info.color].bg} />
        <KidsClose />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 }}>
        <Animated.View key={index} entering={FadeIn.duration(200)}>
          <InfographicStepView step={step} color={info.color} />
        </Animated.View>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 8 }}>
        {index > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous step"
            onPress={() => {
              buzz.tap();
              setIndex(index - 1);
            }}
            style={({ pressed }) => ({
              width: 64,
              height: 64,
              borderRadius: 32,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(255,255,255,0.16)",
              transform: [{ scale: pressed ? 0.9 : 1 }],
            })}
          >
            <Icon icon={ArrowLeft01Icon} size={32} color="#FFFFFF" strokeWidth={2.6} />
          </Pressable>
        ) : null}
        <KidButton
          label={index + 1 === total ? "Finish!" : "Next"}
          color={info.color}
          onPress={() => setIndex(index + 1)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}
