import { Image } from "expo-image";
/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image requires. */
import { View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { radius, spacing, type, useColors } from "@/theme";

export function StreakLantern({
  days = 0,
  visual = "lantern",
}: {
  days?: number;
  visual?: "lantern" | "fire";
}) {
  const c = useColors();
  const active = days > 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: radius.full,
          backgroundColor: active ? c.emberSoft : c.stone,
          alignItems: "center",
          justifyContent: "center",
          boxShadow: active ? "0 0 20px rgba(240,164,58,.55)" : "none",
        }}
      >
        {/* Metro requires a static asset require for bundled images. */}
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image
          source={
            visual === "fire"
              ? require("@/assets/illustrations/living-flame-3d.png")
              : require("@/assets/brand/hand-lantern-mark.png")
          }
          style={{
            width: visual === "fire" ? 34 : 38,
            height: visual === "fire" ? 34 : 38,
            opacity: active ? 1 : 0.32,
          }}
          contentFit="contain"
        />
      </View>
      <View>
        <Text
          selectable
          style={[type.caption, { color: c.grey, fontWeight: "700", letterSpacing: 1 }]}
        >
          LIGHT STREAK
        </Text>
        <Text selectable style={{ color: c.ink, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
          {days} {days === 1 ? "day" : "days"}
        </Text>
      </View>
    </View>
  );
}
