import { BinocularsIcon, HutIcon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { forwardRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { TabTriggerSlotProps } from "expo-router/ui";
import { AppText as Text } from "@/components/app-text";
import { GlassSurface } from "@/components/glass-surface";
import { useSetTabBarCollapsed, useTabBarCollapse } from "@/components/tab-bar-scroll";
import { Icon } from "@/components/icon";
import { useAuth } from "@/auth/auth-context";
import { initialsOf } from "@/lib/format";
import { isDarkColor } from "@/theme/social";
import { pin, pinRadius } from "@/theme/pin";

/** Pill size and spacing, measured off the designs (178px at 3x). */
export const TAB_PILL = 59;
const TAB_GAP = 9;
/** Space a scrolling screen leaves at the bottom so content clears the bar. */
export const TAB_BAR_SPACE = TAB_PILL + 24;

export type TabKind = "home" | "search" | "forums" | "saved";

function SavedAvatar({ focused }: { focused: boolean }) {
  const { user } = useAuth();
  const color = user?.avatarColor ?? "#2F7A1F";
  const face = user?.avatarUrl ? (
    <Image source={{ uri: user.avatarUrl }} alt="" style={styles.avatarFace} contentFit="cover" />
  ) : (
    <View style={[styles.avatarFace, { backgroundColor: color }]}>
      <Text
        maxFontSizeMultiplier={1}
        style={{ color: isDarkColor(color) ? "#fff" : "#111", fontSize: 11, fontWeight: "500" }}
      >
        {initialsOf(user?.displayName ?? "")[0] ?? ""}
      </Text>
    </View>
  );
  // Selected: a white ring with a hairline gap, as in the design.
  return <View style={[styles.avatarRing, focused && { borderColor: pin.text }]}>{face}</View>;
}

/** Collapsed (icons-only) pill size, from the reference while scrolling. */
const TAB_PILL_COLLAPSED = 52;

export const TabPill = forwardRef<View, TabTriggerSlotProps & { kind: TabKind; label: string }>(
  function TabPill({ isFocused, kind, label, onPress, ...props }, ref) {
    const focused = Boolean(isFocused);
    const collapse = useTabBarCollapse();
    const setCollapsed = useSetTabBarCollapsed();

    const sizeStyle = useAnimatedStyle(() => {
      const c = collapse?.get() ?? 0;
      const size = TAB_PILL + (TAB_PILL_COLLAPSED - TAB_PILL) * c;
      return { width: size, height: size };
    });
    const labelStyle = useAnimatedStyle(() => {
      const c = collapse?.get() ?? 0;
      return { opacity: 1 - c, height: 15 * (1 - c), transform: [{ scale: 1 - 0.2 * c }] };
    });
    const iconStyle = useAnimatedStyle(() => {
      const c = collapse?.get() ?? 0;
      return { transform: [{ scale: 1 + 0.12 * c }] };
    });
    return (
      <Pressable
        {...props}
        ref={ref}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        onPress={(event) => {
          if (!focused) Haptics.selectionAsync();
          // A new tab starts at its top, so the labels come back.
          setCollapsed(0);
          onPress?.(event);
        }}
      >
        <Animated.View style={sizeStyle}>
          <GlassSurface style={styles.pill}>
            <View style={styles.content}>
              <Animated.View style={iconStyle}>
                {kind === "home" ? (
                  <Icon
                    icon={HutIcon}
                    size={23}
                    color={pin.text}
                    // Filling the hut hides its door, so the active tab is a bolder line.
                    strokeWidth={focused ? 2.4 : 1.6}
                  />
                ) : kind === "search" ? (
                  <Icon
                    icon={BinocularsIcon}
                    size={23}
                    color={pin.text}
                    strokeWidth={focused ? 2.8 : 1.6}
                  />
                ) : kind === "forums" ? (
                  <Icon
                    icon={UserGroupIcon}
                    size={23}
                    color={pin.text}
                    strokeWidth={focused ? 1.8 : 1.6}
                    filled={focused}
                  />
                ) : (
                  <SavedAvatar focused={focused} />
                )}
              </Animated.View>
              <Animated.View style={[styles.labelWrap, labelStyle]}>
                <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={styles.label}>
                  {label}
                </Text>
              </Animated.View>
            </View>
            {/* An orange point of light marks the selected tab. */}
            {focused ? <View style={styles.light} /> : null}
          </GlassSurface>
        </Animated.View>
      </Pressable>
    );
  },
);

export const tabListStyle = {
  position: "absolute",
  left: 0,
  right: 0,
  flexDirection: "row",
  justifyContent: "center",
  gap: TAB_GAP,
} as const;

const styles = StyleSheet.create({
  pill: {
    flex: 1,
    borderRadius: pinRadius.pill,
  },
  labelWrap: { overflow: "hidden", alignItems: "center" },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  label: { color: pin.text, fontSize: 12, fontWeight: "500" },
  light: {
    position: "absolute",
    top: 6,
    right: 8,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#EC5800",
    shadowColor: "#EC5800",
    shadowOpacity: 1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
  },
  avatarRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFace: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
