import { useEffect } from "react";
import { AccessibilityInfo, Pressable, StyleSheet } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { dismissFeedback, undoFeedback, useLastFeedback } from "@/api/feedback";

const VISIBLE_MS = 4500;

/**
 * The light pill from the reference: a confirmation with an Undo button,
 * floating above the tab bar after "See more / less like this".
 */
export function UndoToast() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const last = useLastFeedback();

  const message =
    last?.signal === "more"
      ? "OK! We'll show you more posts like this."
      : "Got it. You'll see fewer posts like this.";

  useEffect(() => {
    if (!last) return;
    AccessibilityInfo.announceForAccessibility(message);
    const id = setTimeout(dismissFeedback, VISIBLE_MS);
    return () => clearTimeout(id);
  }, [last, message]);

  if (!last) return null;

  return (
    <Animated.View
      key={last.at}
      entering={reduced ? undefined : FadeInDown.duration(260)}
      exiting={reduced ? undefined : FadeOutDown.duration(200)}
      style={[styles.toast, { bottom: Math.max(insets.bottom, 12) + TAB_BAR_SPACE - 8 }]}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Undo"
        onPress={undoFeedback}
        style={({ pressed }) => [styles.undo, pressed && { opacity: 0.8 }]}
      >
        <Text style={styles.undoLabel}>Undo</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 18,
    paddingRight: 10,
    paddingVertical: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: "#E7E6E1",
    boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
  },
  text: { flex: 1, color: "#111111", fontSize: 15, fontWeight: "500" },
  undo: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderCurve: "continuous",
    justifyContent: "center",
    backgroundColor: "#111111",
  },
  undoLabel: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
});
