import { Alert02Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { useStanding } from "@/api/account";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinHeader, SectionTitle } from "@/components/pin-ui";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

const LABEL = { good: "All good", warned: "Warning", limited: "Limited", suspended: "Suspended" } as const;

export default function AccountStandingScreen() {
  const insets = useSafeAreaInsets();
  const standing = useStanding();
  const state = standing.data?.state ?? "good";
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Account standing" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <Icon icon={state === "good" ? CheckmarkCircle02Icon : Alert02Icon} size={28} color={pin.text} strokeWidth={1.7} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.eyebrow}>Current status</Text>
            <Text style={styles.status}>{standing.isLoading ? "Checking…" : LABEL[state]}</Text>
            <Text style={styles.detail}>{standing.data?.explanation ?? "Your account is in good standing."}</Text>
          </View>
        </View>

        <SectionTitle>Moderation history</SectionTitle>
        <View style={styles.history}>
          <Text style={styles.historyTitle}>
            {standing.data?.strikes ? `${standing.data.strikes} guideline issue${standing.data.strikes === 1 ? "" : "s"}` : "No actions on this account"}
          </Text>
          <Text style={styles.detail}>
            Warnings and restrictions would appear here with a clear explanation and appeal path.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 16,
    flexDirection: "row",
    gap: 14,
    borderRadius: 28,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  eyebrow: { color: pin.muted, fontSize: 13 },
  status: { color: pin.text, fontSize: 22, fontWeight: "500", letterSpacing: -0.4 },
  detail: { color: pin.muted, fontSize: 15, lineHeight: 21 },
  history: { paddingHorizontal: 16, gap: 4 },
  historyTitle: { color: pin.text, fontSize: 17, fontWeight: "500" },
});
