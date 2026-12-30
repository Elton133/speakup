import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";

/** Space left above an open drawer, so the room's top bar stays in reach. */
const TOP_GAP = 96;
export const DRAWER_FILL = "#000000";

/**
 * The chat drawer at the bottom of a circle or room, as in a Clubhouse room:
 * collapsed it shows a grabber, one line (a nudge or the latest message) and
 * the message box; drag it up (or tap the line, or start typing) and it opens
 * into the full chat. Drag down to fold it away again. It rides above the
 * keyboard.
 *
 * Render it as the last child of a full-screen container; it lays itself out
 * over that container.
 */
export function StageDrawer({
  expanded,
  onExpandedChange,
  head,
  composer,
  children,
}: {
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
  /** The grabber row and the one-line peek. Dragging works from here. */
  head: ReactNode;
  composer: ReactNode;
  /** The messages, shown while open. */
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const keyboard = useKeyboardHeight();
  const [area, setArea] = useState(0);
  const [headH, setHeadH] = useState(64);
  const [composerH, setComposerH] = useState(80);
  const collapsed = headH + composerH;
  const full = Math.max(collapsed, area - TOP_GAP - keyboard);
  const target = expanded ? full : collapsed;

  const height = useSharedValue(target);
  const drag = useSharedValue(0);
  useEffect(() => {
    height.set(reduced ? withTiming(target, { duration: 0 }) : withSpring(target, { damping: 28, stiffness: 260, mass: 0.9, overshootClamping: true }));
  }, [target, reduced, height]);

  const toggle = () => onExpandedChange(!expanded);
  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onUpdate((e) => {
      drag.set(-e.translationY);
    })
    .onEnd((e) => {
      const up = -e.translationY > 50 || e.velocityY < -500;
      const down = e.translationY > 50 || e.velocityY > 500;
      if (up) scheduleOnRN(onExpandedChange, true);
      else if (down) scheduleOnRN(onExpandedChange, false);
      drag.set(withTiming(0, { duration: 180 }));
    });

  const style = useAnimatedStyle(() => ({
    height: Math.min(full, Math.max(collapsed, height.get() + drag.get())),
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
      <Animated.View style={[styles.drawer, { bottom: keyboard }, style]}>
        <GestureDetector gesture={pan}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Fold the chat away" : "Open the chat"}
            onPress={toggle}
            onLayout={(e) => setHeadH(e.nativeEvent.layout.height)}
          >
            <View style={styles.grabber} />
            {head}
          </Pressable>
        </GestureDetector>
        <View style={{ flex: 1 }}>{expanded ? children : null}</View>
        <View onLayout={(e) => setComposerH(e.nativeEvent.layout.height)}>{composer}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: {
    position: "absolute",
    left: 0,
    right: 0,
    backgroundColor: DRAWER_FILL,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderCurve: "continuous",
    overflow: "hidden",
    // Black like the room behind it; a thin edge marks where it starts.
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "#262626",
  },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: "#3A3A3A", marginTop: 8, marginBottom: 10 },
});
