import {
  FavouriteIcon,
  LockIcon,
  Shield01Icon,
  SparklesIcon,
  StarIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { ScrollView, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import type { KidsBadge } from "@/api/ages";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { kids, kidsColors } from "./kids-theme";

const SHAPES = {
  star: StarIcon,
  heart: FavouriteIcon,
  eye: ViewIcon,
  shield: Shield01Icon,
  spark: SparklesIcon,
} as const;

function Badge({ badge, index }: { badge: KidsBadge; index: number }) {
  const c = kidsColors[badge.color];
  return (
    <Animated.View
      entering={ZoomIn.delay(150 + index * 90).springify().damping(9)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${badge.label} badge, ${badge.earned ? "earned" : "not earned yet"}`}
      style={{ width: 84, alignItems: "center", gap: 8 }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: badge.earned ? c.bg : "rgba(255,255,255,0.06)",
          borderWidth: badge.earned ? 4 : 2,
          borderColor: badge.earned ? c.soft : "rgba(255,255,255,0.18)",
          borderStyle: badge.earned ? "solid" : "dashed",
        }}
      >
        <Icon
          icon={badge.earned ? SHAPES[badge.shape] : LockIcon}
          size={badge.earned ? 34 : 24}
          color={badge.earned ? c.fg : "rgba(255,255,255,0.4)"}
          filled={badge.earned && badge.shape !== "eye"}
          strokeWidth={2}
        />
      </View>
      <Text
        numberOfLines={2}
        style={{ color: badge.earned ? kids.text : kids.muted, fontSize: 13, fontWeight: "600", textAlign: "center" }}
      >
        {badge.label}
      </Text>
    </Animated.View>
  );
}

/** A sideways shelf of badges: earned ones glow, the rest wait behind a lock. */
export function BadgeShelf({ badges }: { badges: KidsBadge[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}
    >
      {badges.map((b, i) => (
        <Badge key={b.id} badge={b} index={i} />
      ))}
    </ScrollView>
  );
}
