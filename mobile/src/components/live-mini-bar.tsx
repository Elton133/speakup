import { Mic01Icon, MicOff01Icon } from "@hugeicons/core-free-icons";
import { router, usePathname } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useLive } from "@/live/session";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * While you're in a live room and looking at something else: who's talking,
 * your mic, and a tap back into the room.
 */
export function LiveMiniBar() {
  const live = useLive();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  if (live.status !== "live" || !live.room || pathname.startsWith("/live/") || pathname === "/create") return null;

  const speaking = live.people.find((p) => p.speaking);
  const onStage = live.role !== "listener";
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(240)}
      exiting={reduced ? undefined : FadeOutDown.duration(180)}
      style={[styles.wrap, { bottom: insets.bottom + TAB_BAR_SPACE + 6 }]}
      pointerEvents="box-none"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Back to the live room: ${live.room.title}`}
        onPress={() => router.push({ pathname: "/live/[id]", params: { id: live.room!.id } })}
        style={({ pressed }) => [styles.bar, pressed && { opacity: 0.9 }]}
      >
        <View style={styles.dot} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.title}>
            {live.room.title}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.sub}>
            {speaking ? `${speaking.me ? "you're" : `${speaking.name.split(" ")[0]} is`} talking` : `${live.people.length} in the room`}
          </Text>
        </View>
        {onStage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={live.micOn ? "Mute" : "Unmute"}
            hitSlop={8}
            onPress={() => void live.toggleMic()}
            style={[styles.mic, live.micOn && { backgroundColor: "#FFFFFF" }]}
          >
            <Icon icon={live.micOn ? Mic01Icon : MicOff01Icon} size={18} color={live.micOn ? "#000000" : pin.text} strokeWidth={2} />
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12 },
  bar: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 29,
    backgroundColor: "#121212",
    borderWidth: 1,
    borderColor: "#262626",
    boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: ORANGE },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  sub: { color: pin.muted, fontSize: 12, fontWeight: "600" },
  mic: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#1C1C1C" },
});
