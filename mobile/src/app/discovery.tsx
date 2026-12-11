import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinHeader, SectionTitle } from "@/components/pin-ui";
import { pin, tileColors } from "@/theme/pin";

const PATHS = [
  {
    number: "01",
    title: "Read with depth",
    detail: "Scripture, context, and the questions a quick quote cannot answer.",
    query: "Scripture",
    tile: tileColors[0],
  },
  {
    number: "02",
    title: "Faith in public",
    detail: "Work, culture, justice, technology, and living beyond church walls.",
    query: "Culture",
    tile: tileColors[2],
  },
  {
    number: "03",
    title: "Hard questions",
    detail: "Honest conversations where certainty is not performed and truth is not diluted.",
    query: "Question",
    tile: tileColors[3],
  },
  {
    number: "04",
    title: "Practise the light",
    detail: "Small, concrete ways to turn conviction into service this week.",
    query: "Beyond the walls",
    tile: tileColors[4],
  },
] as const;

export default function DiscoveryScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Discover" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Text style={styles.intro}>
          Choose a path for the few minutes you have. Leave with something to consider, read, or
          practise.
        </Text>

        <SectionTitle>Go deeper</SectionTitle>
        {PATHS.map((path) => (
          <Pressable
            key={path.number}
            accessibilityRole="button"
            accessibilityLabel={path.title}
            onPress={() => router.push({ pathname: "/search", params: { q: path.query } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.tile, { backgroundColor: path.tile.bg }]}>
              <Text maxFontSizeMultiplier={1} style={[styles.tileNumber, { color: path.tile.fg }]}>
                {path.number}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{path.title}</Text>
              <Text style={styles.detail}>{path.detail}</Text>
            </View>
            <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={2} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: pin.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 16, paddingTop: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  tileNumber: { fontSize: 15, fontWeight: "600" },
  title: { color: pin.text, fontSize: 17, fontWeight: "500" },
  detail: { color: pin.muted, fontSize: 13, lineHeight: 18 },
});
