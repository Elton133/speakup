import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { loadOutreachEvents, type OutreachEvent } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

export default function OutreachScreen() {
  const c = useColors();
  const events = useQuery({ queryKey: ["outreach-events"], queryFn: loadOutreachEvents });
  return (
    <ScreenBackground>
      <FlatList<OutreachEvent>
        data={events.data || []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        refreshing={events.isRefetching}
        onRefresh={events.refetch}
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: 90,
          gap: spacing.md,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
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
            <Text
              style={[type.caption, { color: c.signal, fontWeight: "800", letterSpacing: 1.2 }]}
            >
              OUTREACH
            </Text>
            <Text selectable style={[type.display, { color: c.ink }]}>
              Show up where light is needed.
            </Text>
            <Text selectable style={[type.body, { color: c.grey }]}>
              Places are limited because service must stay safe, prepared, and useful.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.sm,
              padding: spacing.xl,
            }}
          >
            {events.isLoading ? (
              <ActivityIndicator color={c.ink} />
            ) : (
              <>
                <Text
                  selectable
                  style={{ color: c.ink, fontSize: 20, fontWeight: "800", textAlign: "center" }}
                >
                  Preparation is happening quietly.
                </Text>
                <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
                  Confirmed opportunities appear after the partner and safeguarding plan are ready.
                </Text>
              </>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const date = item.startsAt
            ? new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(item.startsAt))
            : "Date being confirmed";
          return (
            <Pressable
              onPress={() => router.push({ pathname: "/outreach/[id]", params: { id: item.id } })}
              style={({ pressed }) => ({
                padding: spacing.lg,
                gap: spacing.md,
                borderRadius: radius.lg,
                borderCurve: "continuous",
                backgroundColor: c.white,
                borderWidth: 1,
                borderColor: c.line,
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Text
                  style={[
                    type.caption,
                    {
                      flex: 1,
                      color: item.status === "completed" ? c.grey : c.signal,
                      fontWeight: "800",
                    },
                  ]}
                >
                  {item.status.toUpperCase()}
                </Text>
                <Icon icon={ArrowRight01Icon} size={17} color={c.grey} />
              </View>
              <Text
                selectable
                style={{ color: c.ink, fontFamily: "Flexing", fontSize: 27, lineHeight: 30 }}
              >
                {item.title}
              </Text>
              <Text selectable numberOfLines={3} style={[type.body, { color: c.grey }]}>
                {item.summary}
              </Text>
              <View style={{ height: 1, backgroundColor: c.line }} />
              <Text selectable style={[type.caption, { color: c.charcoal, fontWeight: "700" }]}>
                {date} · {item.publicLocation}
              </Text>
              <Text style={[type.caption, { color: c.grey }]}>
                {item.volunteerCount} of {item.capacity} places requested
              </Text>
            </Pressable>
          );
        }}
      />
    </ScreenBackground>
  );
}
