import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, View, type LayoutRectangle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { EASE_IN_OUT, motionDuration } from "@/theme/motion";
import { useSocial } from "@/theme/social";

export type FeedTabOption<T extends string> = { value: T; label: string };

/** Width of the underline, centred under the label rather than filling it. */
const INDICATOR_WIDTH = 36;

/**
 * The feed filter strip.
 *
 * The indicator is absolutely positioned with no children, which is the one
 * case where animating position and width is correct: nothing else
 * re-lays-out, and the bar keeps its corner radius where `scaleX` would smear
 * it. `ease-in-out` because the bar travels across the strip rather than
 * entering or leaving it.
 */
export function FeedTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: FeedTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const s = useSocial();
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<Record<string, LayoutRectangle>>({});
  const x = useSharedValue(0);
  const ready = useSharedValue(0);

  useEffect(() => {
    const layout = layouts[value];
    if (!layout) return;
    // Centre the fixed-width bar under whatever the label's width happens to be.
    const target = layout.x + layout.width / 2 - INDICATOR_WIDTH / 2;
    // The first measurement drops into place; every change after it travels.
    const settle = ready.get() === 1 && !reduced;
    x.set(
      settle
        ? withTiming(target, { duration: motionDuration.travel, easing: EASE_IN_OUT })
        : target,
    );
    ready.set(1);
  }, [value, layouts, reduced, x, ready]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    opacity: ready.get(),
  }));

  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        position: "relative",
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: s.line,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            bottom: -1,
            left: 0,
            width: INDICATOR_WIDTH,
            height: 3,
            borderRadius: 2,
            backgroundColor: s.black,
          },
          indicatorStyle,
        ]}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onLayout={(event) => {
              // Read synchronously: React Native recycles the event object, so
              // reaching into `nativeEvent` inside the updater below would run
              // after it has already been released.
              const { layout } = event.nativeEvent;
              setLayouts((previous) =>
                previous[option.value]?.x === layout.x &&
                previous[option.value]?.width === layout.width
                  ? previous
                  : { ...previous, [option.value]: layout },
              );
            }}
            onPress={() => {
              if (selected) return;
              // On the press, not when the bar lands — a haptic that trails its
              // animation reads as a glitch rather than as feedback.
              Haptics.selectionAsync();
              onChange(option.value);
            }}
            style={{ flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center" }}
          >
            {/* Plain Text, so the colour snaps. The travelling indicator is
                the primary signal; a crossfade here would need this to become a
                Reanimated component for no real gain. */}
            <Text
              style={{
                color: selected ? s.ink : s.muted,
                fontWeight: "800",
                fontSize: 14,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
