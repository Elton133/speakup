import { StarIcon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useKidsProgress } from "@/api/ages";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { goBack } from "@/lib/navigation";
import { Glim } from "./glim";
import { Confetti, KidButton, kidsText } from "./kids-ui";
import { buzz } from "./kids-theme";

/**
 * The end of every adventure: Glim cheers, confetti flies, and the stars are
 * collected with one big tap. Already-finished items still celebrate, but say
 * so honestly instead of pretending to award stars twice.
 */
export function FinishCard({
  itemId,
  stars,
  title = "You did it!",
  message,
  alreadyDone,
}: {
  itemId: string;
  stars: number;
  title?: string;
  message?: string;
  alreadyDone?: boolean;
}) {
  const progress = useKidsProgress();
  // Starts at 1 so the confetti bursts as soon as the card appears.
  const [fire, setFire] = useState(1);
  useEffect(() => {
    buzz.win();
  }, []);

  function collect() {
    if (alreadyDone) {
      goBack();
      return;
    }
    setFire((n) => n + 1);
    buzz.win();
    progress.mutate({ itemId, stars }, { onSettled: () => setTimeout(goBack, 650) });
  }

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 18 }}>
      <Confetti fire={fire} count={48} />
      <Animated.View entering={ZoomIn.springify().damping(7)}>
        <Glim size={170} mood="cheer" />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(250)} style={{ alignItems: "center", gap: 8 }}>
        <Text accessibilityRole="header" style={[kidsText.h1, { textAlign: "center" }]}>
          {title}
        </Text>
        {message ? <Text style={[kidsText.body, { textAlign: "center" }]}>{message}</Text> : null}
      </Animated.View>
      <Animated.View
        entering={ZoomIn.delay(500).springify().damping(8)}
        accessible
        accessibilityLabel={alreadyDone ? "Stars already collected" : `${stars} stars to collect`}
        style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
      >
        {Array.from({ length: Math.min(stars, 8) }, (_, i) => (
          <Animated.View key={i} entering={ZoomIn.delay(600 + i * 120).springify().damping(6)}>
            <Icon icon={StarIcon} size={40} color="#FFC93C" filled strokeWidth={1.4} />
          </Animated.View>
        ))}
      </Animated.View>
      <KidButton
        label={alreadyDone ? "Back home" : progress.isPending ? "Collecting…" : `Collect ${stars} stars`}
        disabled={progress.isPending}
        onPress={collect}
        style={{ alignSelf: "stretch", marginTop: 8 }}
      />
    </View>
  );
}
