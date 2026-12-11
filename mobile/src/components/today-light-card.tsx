import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { SERIF } from "@/components/pin-grid";
import { getTodaysLight } from "@/data/daily-lights";
import { useLightStreak } from "@/hooks/use-light-streak";
import { pin, pinRadius } from "@/theme/pin";

/**
 * The day's verse as the first card on Home: dark, with a warm glow and the
 * verse in serif. SpeakUp's own card — nothing in the feed looks like it.
 */
export function TodayLightCard({ width }: { width: number }) {
  const light = getTodaysLight();
  const streak = useLightStreak();
  const streakLabel =
    streak.days > 0 ? `${streak.days}-day streak` : "Start your streak";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Today's light, ${light.reference}. ${streakLabel}`}
      onPress={() => router.push("/today-light")}
      style={({ pressed }) => [styles.card, { width, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={styles.glow} />
      <View style={styles.label}>
        <View style={styles.dot} />
        <Text style={styles.labelText}>Today&apos;s light</Text>
      </View>
      <Text numberOfLines={7} style={styles.verse}>
        {light.scripture}
      </Text>
      <View style={styles.footer}>
        <Text style={styles.reference}>{light.reference}</Text>
        <View style={styles.streak}>
          <View style={[styles.streakDot, streak.days === 0 && styles.streakDotIdle]} />
          <Text style={styles.streakText}>{streakLabel}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 220,
    padding: 16,
    gap: 12,
    justifyContent: "space-between",
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "#17120E",
  },
  glow: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    top: -110,
    right: -90,
    backgroundColor: "#EC5800",
    opacity: 0.28,
  },
  label: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#EC5800",
    shadowColor: "#EC5800",
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  labelText: { color: "#FFB48A", fontSize: 12, fontWeight: "600" },
  verse: { color: pin.text, fontFamily: SERIF, fontSize: 18, lineHeight: 24 },
  reference: { flexShrink: 1, color: pin.muted, fontSize: 12, fontWeight: "500" },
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
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderCurve: "continuous",
    backgroundColor: "rgba(236, 88, 0, 0.14)",
  },
  streakDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FF8A4C",
    boxShadow: "0 0 6px #EC5800",
  },
  streakDotIdle: { backgroundColor: "#8A5A40", boxShadow: "none" },
  streakText: { color: "#FFB48A", fontSize: 12, fontWeight: "600" },
});
