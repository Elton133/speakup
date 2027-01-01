import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinHeader } from "@/components/pin-ui";
import { pin } from "@/theme/pin";
import { buttonLabel as BUTTON_LABEL } from "@/theme/type";

const ORANGE = "#EC5800";

const PRINCIPLES = [
  ["Listen first", "The people serving alongside us define what is genuinely useful."],
  ["Protect dignity", "No child or beneficiary becomes content, proof, or a fundraising device."],
  ["Finish the work", "We measure what was completed and what needs responsible follow-through."],
] as const;

export default function BeyondWallsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="beyond the walls" />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 32,
          gap: 24,
        }}
      >
        <View style={{ gap: 8, paddingTop: 8 }}>
          <Text accessibilityRole="header" style={styles.display}>
            Light must become useful.
          </Text>
          <Text style={styles.body}>
            Forooms is preparing its first service outreach with an orphanage home. We begin
            quietly, serve responsibly, and let trust grow from the work.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.eyebrow}>First step</Text>
          <Text style={styles.cardTitle}>
            An orphanage outreach built around dignity, not publicity.
          </Text>
          <Text style={styles.body}>
            The home’s needs, safeguarding rules, and consent come before our programme or cameras.
          </Text>
        </View>

        <View>
          <Text accessibilityRole="header" style={styles.section}>
            How we will operate
          </Text>
          <View style={styles.group}>
            {PRINCIPLES.map(([title, detail], index) => (
              <View key={title} style={[styles.principle, index > 0 && styles.rule]}>
                <Text style={styles.rank}>{index + 1}</Text>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.rowTitle}>{title}</Text>
                  <Text style={styles.body}>{detail}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View outreach opportunities"
            onPress={() => router.push("/outreach")}
            style={({ pressed }) => [styles.button, styles.primary, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.buttonLabel}>View outreach opportunities</Text>
            <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={2} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Community reflections"
            onPress={() => router.push({ pathname: "/search", params: { q: "Beyond the walls" } })}
            style={({ pressed }) => [styles.button, styles.outlined, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.buttonLabel}>Community reflections</Text>
            <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={2} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  display: {
    color: pin.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  card: {
    padding: 20,
    gap: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  eyebrow: { color: ORANGE, fontSize: 13, fontWeight: "600" },
  cardTitle: { color: pin.text, fontSize: 20, lineHeight: 26, fontWeight: "600" },
  section: { color: pin.text, fontSize: 18, fontWeight: "600", paddingBottom: 12 },
  group: { borderRadius: 24, borderCurve: "continuous", backgroundColor: pin.card },
  principle: { flexDirection: "row", gap: 14, padding: 18 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#1A1A1A" },
  rank: {
    width: 18,
    color: pin.muted,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  rowTitle: { color: pin.text, fontSize: 16, fontWeight: "600" },
  button: {
    height: 52,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 999,
    borderCurve: "continuous",
  },
  primary: { backgroundColor: ORANGE },
  outlined: { borderWidth: 1.5, borderColor: pin.hairline },
  buttonLabel: { ...BUTTON_LABEL, color: pin.text },
});
