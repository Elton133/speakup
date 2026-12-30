import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { pin } from "@/theme/pin";

/**
 * The filter pill used across the app (Activity, Home, Forooms, Search): a
 * dark pill with a thin edge, Titan One lowercase label, white when chosen.
 */
export function PillTab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={() => {
        if (!active) Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={[styles.pill, active && styles.on]}
    >
      <Text style={[styles.text, active && { color: "#000000" }]}>{label.toLowerCase()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { height: 36, paddingHorizontal: 15, borderRadius: 18, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  on: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  text: { color: pin.text, fontSize: 14, fontFamily: "TitanOne", lineHeight: 19 },
});
