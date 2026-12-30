import type { GlobeIcon } from "@hugeicons/core-free-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { pin } from "@/theme/pin";

const FILL = "#141414";

/**
 * One option in a "select type" step, as in a Clubhouse sheet: the icon sits
 * in a small rounded tile, and the chosen option is raised into a bordered
 * card (its tile melts into the card).
 */
export function ChoiceRow({
  icon,
  title,
  detail,
  selected,
  onPress,
}: {
  icon: typeof GlobeIcon;
  title: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.rowOn, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.tile}>
        <Icon icon={icon} size={21} color={pin.text} strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 69,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  rowOn: { backgroundColor: FILL, borderColor: "#333333" },
  tile: { width: 34, height: 34, borderRadius: 9, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: FILL },
  title: { color: pin.text, fontSize: 20, fontWeight: "500" },
  detail: { color: pin.muted, fontSize: 17, marginTop: 1 },
});
