import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { loadAccountStanding } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { ScreenBackground } from "@/components/screen-background";
import { relativeTime } from "@/lib/relative-time";
import { radius, spacing, type, useColors } from "@/theme";

export default function AccountStandingScreen() {
  const c = useColors();
  const standing = useQuery({ queryKey: ["account-standing"], queryFn: loadAccountStanding });
  return (
    <ScreenBackground>
      <FlatList
        data={standing.data?.actions || []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: 80,
          gap: spacing.md,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <Pressable onPress={() => router.back()}>
              <Text style={{ color: c.ink, fontWeight: "800" }}>Back</Text>
            </Pressable>
            <Text selectable style={[type.display, { color: c.ink }]}>
              Account standing.
            </Text>
            <View
              style={{
                padding: spacing.lg,
                borderRadius: radius.lg,
                backgroundColor: standing.data?.status === "active" ? c.cardWarm : c.white,
                borderWidth: 1,
                borderColor: c.line,
                gap: spacing.sm,
              }}
            >
              <Text style={[type.caption, { color: c.grey, fontWeight: "800" }]}>
                CURRENT STATUS
              </Text>
              <Text
                selectable
                style={{
                  color: c.ink,
                  fontSize: 24,
                  fontWeight: "800",
                  textTransform: "capitalize",
                }}
              >
                {standing.data?.status || "Loading…"}
              </Text>
              <Text selectable style={[type.body, { color: c.grey }]}>
                Moderation actions are recorded for accountability. Contact SpeakUp through the
                website if you believe a decision needs review.
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <Text selectable style={[type.body, { color: c.grey }]}>
            No moderation actions on this account.
          </Text>
        }
        renderItem={({ item }) => (
          <View
            style={{
              padding: spacing.md,
              borderRadius: radius.md,
              backgroundColor: c.white,
              borderWidth: 1,
              borderColor: c.line,
              gap: 4,
            }}
          >
            <Text
              selectable
              style={{ color: c.ink, fontWeight: "800", textTransform: "capitalize" }}
            >
              {item.action}
            </Text>
            <Text style={[type.caption, { color: c.grey }]}>{relativeTime(item.created_at)}</Text>
          </View>
        )}
      />
    </ScreenBackground>
  );
}
