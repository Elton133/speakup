import { ArrowLeft01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

const PRINCIPLES = [
  ["Listen first", "The people serving alongside us define what is genuinely useful."],
  ["Protect dignity", "No child or beneficiary becomes content, proof, or a fundraising device."],
  ["Finish the work", "We measure what was completed and what needs responsible follow-through."],
] as const;

export default function BeyondWallsScreen() {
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
            BEYOND THE WALLS
          </Text>
          <Text selectable style={[type.display, { color: c.ink }]}>
            Light must become useful.
          </Text>
          <Text selectable style={[type.body, { color: c.grey }]}>
            SpeakUp is preparing its first service outreach with an orphanage home. We begin
            quietly, serve responsibly, and let trust grow from the work.
          </Text>
        </View>
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.lg,
            borderRadius: radius.lg,
            backgroundColor: c.fill,
          }}
        >
          <Text style={[type.caption, { color: c.emberSoft, fontWeight: "800", letterSpacing: 1 }]}>
            FIRST STEP
          </Text>
          <Text
            selectable
            style={{ color: c.onFill, fontFamily: "Flexing", fontSize: 28, lineHeight: 32 }}
          >
            An orphanage outreach built around dignity—not publicity.
          </Text>
          <Text selectable style={[type.body, { color: c.onFill, opacity: 0.72 }]}>
            The home’s needs, safeguarding rules, and consent come before our programme or cameras.
          </Text>
        </View>
        <View style={{ gap: spacing.md }}>
          <Text selectable style={{ color: c.ink, fontSize: 20, fontWeight: "700" }}>
            How we will operate
          </Text>
          {PRINCIPLES.map(([title, detail], index) => (
            <View
              key={title}
              style={{
                paddingVertical: spacing.md,
                flexDirection: "row",
                gap: spacing.md,
                borderBottomWidth: 1,
                borderBottomColor: c.line,
              }}
            >
              <Text style={{ width: 24, color: c.signal, fontSize: 12, fontWeight: "800" }}>
                0{index + 1}
              </Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text selectable style={{ color: c.ink, fontWeight: "800" }}>
                  {title}
                </Text>
                <Text selectable style={[type.body, { color: c.grey }]}>
                  {detail}
                </Text>
              </View>
            </View>
          ))}
        </View>
        <Pressable
          onPress={() => router.push("/outreach")}
          style={({ pressed }) => ({
            minHeight: 54,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.full,
            backgroundColor: c.fill,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Text style={{ color: c.onFill, fontWeight: "800" }}>View outreach opportunities</Text>
          <Icon icon={ArrowUpRight01Icon} size={18} color={c.onFill} />
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: "/search", params: { q: "Beyond the walls" } })}
          style={({ pressed }) => ({
            minHeight: 52,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.full,
            backgroundColor: c.cardWarm,
            borderWidth: 1,
            borderColor: c.line,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ color: c.ink, fontWeight: "800" }}>Community reflections</Text>
          <Icon icon={ArrowUpRight01Icon} size={18} color={c.ink} />
        </Pressable>
      </ScrollView>
    </ScreenBackground>
  );
}
