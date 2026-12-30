import { Image } from "expo-image";
import { cardFor } from "@/theme/cards";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { AppText as Text } from "@/components/app-text";

// The Forooms gradient: what a forum shows until it has its own photo.
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const FORUM_BG = require("@/assets/images/forum-bg.jpg");

/**
 * A forum's square mark: its photo when it has one, otherwise the Forooms
 * gradient with the forum's initial in the wordmark font.
 */
export function ForumMark({
  name,
  avatarUrl,
  size,
  style,
}: {
  name: string;
  avatarUrl?: string | null;
  size: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3 }, style]}>
      <Image source={avatarUrl ? { uri: avatarUrl } : cardFor({ id: name }).image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      {avatarUrl ? null : (
        <Text maxFontSizeMultiplier={1} style={[styles.initial, { fontSize: size * 0.5, lineHeight: size * 0.62 }]}>
          {name.trim().charAt(0).toLowerCase()}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { overflow: "hidden", alignItems: "center", justifyContent: "center", borderCurve: "continuous", backgroundColor: "#111" },
  initial: {
    color: "#FFFFFF",
    fontFamily: "TitanOne",
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowRadius: 6,
  },
});
