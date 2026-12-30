import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { initialsOf } from "@/lib/format";
import { isDarkColor } from "@/theme/social";
import { pin } from "@/theme/pin";
import { goBack } from "@/lib/navigation";
import { fieldBox, fieldInput } from "@/theme/field";

type IconType = ComponentProps<typeof Icon>["icon"];

/** Back chevron, centred title, optional trailing action. */
export function PinHeader({ title, right }: { title?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={12}
        onPress={() => goBack()}
        style={styles.headerSide}
      >
        <Icon icon={ArrowLeft01Icon} size={28} color={pin.text} strokeWidth={1.5} />
      </Pressable>
      {title ? (
        <Text accessibilityRole="header" numberOfLines={1} style={styles.headerTitle}>
          {title}
        </Text>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={[styles.headerSide, { alignItems: "flex-end" }]}>{right}</View>
    </View>
  );
}

export function HeaderIcon({
  icon,
  label,
  onPress,
}: {
  icon: IconType;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={onPress}>
      <Icon icon={icon} size={24} color={pin.text} strokeWidth={1.6} />
    </Pressable>
  );
}

/** The outlined search field from Search and Saved. */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  onSubmit,
  onFocus,
  style,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onSubmit?: () => void;
  onFocus?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.search, style]}>
      <Icon icon={Search01Icon} size={20} color={pin.text} strokeWidth={1.7} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={pin.muted}
        onSubmitEditing={onSubmit}
        onFocus={onFocus}
        returnKeyType="search"
        autoCorrect={false}
        selectionColor="#EC5800"
        keyboardAppearance="dark"
        style={styles.searchInput}
      />
      {value ? (
        <Pressable accessibilityLabel="Clear" hitSlop={10} onPress={() => onChangeText("")}>
          <Icon icon={Cancel01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  icon,
  active,
  onPress,
}: {
  label?: string;
  icon?: IconType;
  active?: boolean;
  onPress: () => void;
}) {
  const fg = active ? "#000000" : pin.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? "All"}
      accessibilityState={{ selected: Boolean(active) }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipOn, !label && { paddingHorizontal: 11 }]}
    >
      {icon ? <Icon icon={icon} size={18} color={fg} strokeWidth={2} filled={Boolean(label)} /> : null}
      {label ? <Text style={[styles.chipLabel, { color: fg }]}>{label.toLowerCase()}</Text> : null}
    </Pressable>
  );
}

export function PinAvatar({
  name,
  color,
  url,
  size = 46,
  radius,
}: {
  name: string;
  color: string;
  url?: string | null;
  size?: number;
  /** Corner radius; a circle when left out. */
  radius?: number;
}) {
  const box = { width: size, height: size, borderRadius: radius ?? size / 2, borderCurve: "continuous" as const };
  if (url) return <Image source={{ uri: url }} alt="" style={box} contentFit="cover" />;
  return (
    <View style={[box, { backgroundColor: color, alignItems: "center", justifyContent: "center" }]}>
      <Text
        maxFontSizeMultiplier={1}
        style={{ color: isDarkColor(color) ? "#fff" : "#111", fontSize: size * 0.48, fontWeight: "400" }}
      >
        {initialsOf(name)[0] ?? ""}
      </Text>
    </View>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {children}
      </Text>
      {right}
    </View>
  );
}

/** A settings-style row: label, then a chevron, or an outward arrow for links that leave the app. */
export function ListRow({
  label,
  onPress,
  external,
  plain,
}: {
  label: string;
  onPress: () => void;
  external?: boolean;
  /** No trailing glyph — for actions like Log out. */
  plain?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={external ? "link" : "button"}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.55 }]}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      {plain ? null : (
        <Icon
          icon={external ? ArrowUpRight01Icon : ArrowRight01Icon}
          size={20}
          color={pin.text}
          strokeWidth={2}
        />
      )}
    </Pressable>
  );
}

export function FillButton({
  label,
  onPress,
  dark,
  style,
}: {
  label: string;
  onPress: () => void;
  /** Black on a grey card, as on the account screen. */
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fill,
        { backgroundColor: dark ? pin.bg : pin.fill },
        pressed && { opacity: 0.75 },
        style,
      ]}
    >
      <Text style={styles.fillLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: pin.bg,
  },
  headerSide: { width: 56, justifyContent: "center" },
  headerTitle: { flex: 1, textAlign: "center", color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 25 },
  search: { ...fieldBox },
  searchInput: { ...fieldInput },
  // The app's one filter pill (same as PillTab): dark, thin edge, Titan One, white when chosen.
  chip: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 15,
    borderRadius: 18,
    backgroundColor: "#121212",
    borderWidth: 1,
    borderColor: "#262626",
  },
  chipOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  chipLabel: { fontSize: 14, fontFamily: "TitanOne", lineHeight: 19 },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 12,
  },
  sectionTitle: { color: pin.text, fontSize: 17, fontWeight: "500" },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowLabel: { flex: 1, color: pin.text, fontSize: 17, fontWeight: "500" },
  fill: {
    height: 40,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  fillLabel: { color: pin.text, fontSize: 16, fontWeight: "500" },
});
