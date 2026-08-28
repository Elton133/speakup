import { View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { StreakLantern } from "@/components/streak-lantern";
import { spacing, type, useColors } from "@/theme";
export function ScreenHeading({
  eyebrow,
  title,
  streak,
  streakVisual = "lantern",
  variant = "default",
}: {
  eyebrow: string;
  title: string;
  streak?: number;
  streakVisual?: "lantern" | "fire";
  variant?: "default" | "feed";
}) {
  const c = useColors();
  const feed = variant === "feed";
  return (
    <View style={{ gap: feed ? 12 : spacing.md }}>
      <View
        style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}
      >
        <Text
          selectable
          style={[
            type.caption,
            {
              color: feed ? c.charcoal : c.grey,
              fontWeight: "700",
              letterSpacing: 1.5,
            },
          ]}
        >
          {eyebrow.toUpperCase()}
        </Text>
        {streak !== undefined && <StreakLantern days={streak} visual={streakVisual} />}
      </View>
      <Text
        selectable
        style={[
          type.display,
          { color: c.ink },
          feed ? { fontSize: 38, lineHeight: 40, letterSpacing: -0.7 } : null,
        ]}
      >
        {title}
      </Text>
    </View>
  );
}
