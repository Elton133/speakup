import { Text } from "react-native";
import { pin } from "@/theme/pin";

/** The platform's name. Forooms is a SpeakUp product. */
export const PRODUCT_NAME = "forooms";

/**
 * The Forooms brand: the name set in Titan One. There is no separate logo
 * image. `size` is the visual height in points, so callers sized for the old
 * image logo keep roughly the same footprint.
 */
export function BrandMark({ size = 32, color = pin.text }: { size?: number; color?: string }) {
  const fontSize = Math.round(size * 0.9);
  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel="Forooms"
      allowFontScaling={false}
      style={{
        fontFamily: "TitanOne",
        fontSize,
        // No fixed lineHeight: a tight line box clips display fonts on iOS.
        // The font's own metrics plus a little top padding keep it whole.
        paddingTop: Math.round(fontSize * 0.12),
        color,
      }}
    >
      {PRODUCT_NAME}
    </Text>
  );
}
