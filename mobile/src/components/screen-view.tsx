import type { PropsWithChildren } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSocial } from "@/theme/social";

/**
 * Keeps custom-header screens below the status bar.
 *
 * The top edge applies on BOTH platforms. It used to be Android-only, on the
 * assumption that iOS screens were covered by `contentInsetAdjustmentBehavior`
 * — but that only insets against a native navigation bar, and this app sets
 * `headerShown: false` for the whole stack. With no nav bar to measure, iOS
 * added nothing and every screen here drew its title under the clock.
 *
 * Screens that render `PageHeader` or `SocialHeader` must NOT use this: those
 * components add `insets.top` themselves and would double-pad.
 */
export function ScreenView({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const s = useSocial();
  return (
    <SafeAreaView edges={["top"]} style={[{ flex: 1, backgroundColor: s.surface }, style]}>
      {children}
    </SafeAreaView>
  );
}
