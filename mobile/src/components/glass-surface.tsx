import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { pin } from "@/theme/pin";

/**
 * A floating surface for chrome that sits over content: the tab pills.
 *
 * Three tiers, picked once at load:
 * - iOS 26+: real Liquid Glass (`GlassView`), interactive so it reacts to touch.
 * - Older iOS: a system blur with a warm dark wash, the closest pre-26 match.
 * - Android: a solid pill. Android's blur is costly and inconsistent across
 *   devices, and a flat surface in the same colour reads the same at a glance.
 */
const LIQUID_GLASS = Platform.OS === "ios" && isLiquidGlassAvailable();

export function GlassSurface({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  if (LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme="dark"
        // A dark tint keeps the glass in step with the app's darker greys.
        tintColor="rgba(0,0,0,0.35)"
        isInteractive
        style={[styles.base, style]}
      >
        {children}
      </GlassView>
    );
  }

  if (Platform.OS === "ios") {
    return (
      <View style={[styles.base, style]}>
        <BlurView
          tint="systemChromeMaterialDark"
          intensity={90}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(40,40,37,0.55)" }]} />
        {children}
      </View>
    );
  }

  return <View style={[styles.base, { backgroundColor: pin.tab }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    overflow: "hidden",
    borderCurve: "continuous",
  },
});
