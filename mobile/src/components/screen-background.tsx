import type { PropsWithChildren } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { useColors } from "@/theme";

/**
 * Quiet foundation for standard app screens.
 * Decorative patterns and illustrations belong to deliberate moments such as
 * empty states, celebrations, and share cards rather than the global canvas.
 */
export function ScreenBackground({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const colors = useColors();

  return <View style={[{ flex: 1, backgroundColor: colors.canvas }, style]}>{children}</View>;
}
