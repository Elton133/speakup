import { ArrowLeft01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

const PATHS = [
  {
    number: "01",
    title: "Read with depth",
    detail: "Scripture, context, and the questions a quick quote cannot answer.",
    query: "Scripture",
  },
  {
    number: "02",
    title: "Faith in public",
    detail: "Work, culture, justice, technology, and living beyond church walls.",
    query: "Culture",
  },
  {
    number: "03",
    title: "Hard questions",
    detail: "Honest conversations where certainty is not performed and truth is not diluted.",
    query: "Question",
  },
  {
    number: "04",
    title: "Practise the light",
    detail: "Small, concrete ways to turn conviction into service this week.",
    query: "Beyond the walls",
  },
] as const;

export default function DiscoveryScreen() {
  const c = useColors();
  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 90, gap: spacing.xl }}
      >
        <Pressable
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={{
            width: 44,
            height: 44,
            borderRadius: radius.full,
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon icon={ArrowLeft01Icon} />
        </Pressable>
        <View style={{ gap: spacing.sm }}>
          <Text style={[type.caption, { color: c.signal, fontWeight: "800", letterSpacing: 1.3 }]}>
            DISCOVER
          </Text>
          <Text selectable style={[type.display, { color: c.ink }]}>
            Go deeper than the scroll.
          </Text>
          <Text selectable style={[type.body, { color: c.grey }]}>
            Choose a path for the few minutes you have. Leave with something to consider, read, or
            practise.
          </Text>
        </View>
        <View style={{ borderTopWidth: 1, borderColor: c.line }}>
          {PATHS.map((path) => (
            <Pressable
              key={path.number}
              onPress={() => router.push({ pathname: "/search", params: { q: path.query } })}
              style={({ pressed }) => ({
                minHeight: 142,
                paddingVertical: spacing.lg,
                flexDirection: "row",
                gap: spacing.md,
                borderBottomWidth: 1,
                borderBottomColor: c.line,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <Text style={{ width: 28, color: c.signal, fontSize: 12, fontWeight: "800" }}>
                {path.number}
              </Text>
              <View style={{ flex: 1, gap: spacing.sm }}>
                <Text
                  selectable
                  style={{ color: c.ink, fontFamily: "Flexing", fontSize: 26, lineHeight: 29 }}
                >
                  {path.title}
                </Text>
                <Text selectable style={[type.body, { color: c.grey }]}>
                  {path.detail}
                </Text>
              </View>
              <Icon icon={ArrowUpRight01Icon} size={18} color={c.grey} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}
