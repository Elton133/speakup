import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { SERIF } from "@/components/pin-grid";
import { getTodaysPrompt } from "@/data/daily-prompts";
import { useLightStreak } from "@/hooks/use-light-streak";
import { pinRadius } from "@/theme/pin";

/**
 * Today on forooms as the first card on Home: the same warm gold as the
 * invite-friends card, dark ink, the day's prompt in serif. Nothing in the
 * feed looks like it.
 */
/** `wide`: full width at the top of Home, shorter, with the prompt a size up. */
export function TodayLightCard({ width, wide = false }: { width: number; wide?: boolean }) {
  const today = getTodaysPrompt();
  const streak = useLightStreak();
  const streakLabel =
    streak.days > 0 ? `${streak.days}-day streak` : "Start your streak";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Today on forooms: ${today.prompt} ${streakLabel}`}
      onPress={() => router.push("/today-light")}
      style={({ pressed }) => [styles.card, wide && styles.cardWide, { width, opacity: pressed ? 0.85 : 1 }]}
    >
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="todayGold" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFE58A" />
            <Stop offset="0.55" stopColor="#FFC94A" />
            <Stop offset="1" stopColor="#F59E1B" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#todayGold)" />
      </Svg>
      <Text style={styles.sun} accessibilityElementsHidden importantForAccessibility="no">
        ☀️
      </Text>
      <View style={styles.label}>
        <View style={styles.dot} />
        <Text style={styles.labelText}>today on forooms</Text>
      </View>
      <Text numberOfLines={wide ? 4 : 7} style={[styles.verse, wide && styles.verseWide]}>
        {today.prompt}
      </Text>
      <View style={styles.footer}>
        <Text numberOfLines={1} style={styles.reference}>{today.topic}</Text>
        <View style={styles.streak}>
          <View style={[styles.streakDot, streak.days === 0 && styles.streakDotIdle]} />
          <Text style={styles.streakText}>{streakLabel}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const INK = "#1A1205";

const styles = StyleSheet.create({
  card: {
    minHeight: 220,
    padding: 16,
    gap: 12,
    justifyContent: "space-between",
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "#FFC94A",
  },
  cardWide: { minHeight: 150, padding: 18, borderRadius: 24 },
  verseWide: { fontSize: 22, lineHeight: 29 },
  sun: { position: "absolute", right: -14, top: -16, fontSize: 92, opacity: 0.35 },
  label: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#EC5800" },
  labelText: { color: INK, fontSize: 13, fontFamily: "TitanOne", lineHeight: 17 },
  verse: { color: INK, fontFamily: SERIF, fontSize: 18, lineHeight: 24 },
  reference: { flexShrink: 1, color: "#5A4210", fontSize: 12, fontWeight: "600" },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 11,
    borderCurve: "continuous",
    backgroundColor: "rgba(26,18,5,0.12)",
  },
  streakDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#EC5800" },
  streakDotIdle: { backgroundColor: "#8A6A30" },
  streakText: { color: INK, fontSize: 12, fontWeight: "700" },
});
