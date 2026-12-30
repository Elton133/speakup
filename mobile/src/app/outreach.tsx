import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOutreachEvents, type OutreachEvent } from "@/api/account";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinHeader } from "@/components/pin-ui";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

const ORANGE = "#EC5800";

export default function OutreachScreen() {
  const insets = useSafeAreaInsets();
  const events = useOutreachEvents();
  const pull = usePullRefresh(events.refetch);
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="outreach" />
      <FlatList<OutreachEvent>
        data={events.data || []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="never"
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={pin.muted}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 32,
          gap: 12,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ gap: 8, paddingTop: 8, paddingBottom: 12 }}>
            <Text selectable accessibilityRole="header" style={styles.display}>
              Show up where light is needed.
            </Text>
            <Text selectable style={styles.body}>
              Places are limited because service must stay safe, prepared, and useful.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <ListState
            isLoading={events.isLoading}
            error={events.error}
            onRetry={events.refetch}
            skeleton={<SkeletonList rows={4} />}
            empty={
              <EmptyState
                title="Preparation is happening quietly."
                detail="Confirmed opportunities appear after the partner and safeguarding plan are ready."
              />
            }
          />
        }
        renderItem={({ item }) => {
          const date = item.startsAt
            ? new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(item.startsAt))
            : "Date being confirmed";
          const done = item.status === "completed";
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push({ pathname: "/outreach/[id]", params: { id: item.id } })}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
            >
              <View style={styles.top}>
                <Text style={[styles.status, { color: done ? pin.muted : ORANGE }]}>
                  {done ? "Completed" : "Confirmed"}
                </Text>
                <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
              </View>
              <Text selectable style={styles.title}>
                {item.title}
              </Text>
              <Text selectable numberOfLines={3} style={styles.body}>
                {item.summary}
              </Text>
              <View style={styles.rule} />
              <Text selectable style={styles.meta}>
                {date} · {item.publicLocation}
              </Text>
              <Text style={styles.caption}>
                {item.volunteerCount} of {item.capacity} places requested
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  display: {
    color: pin.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  card: {
    padding: 20,
    gap: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  status: { fontSize: 13, fontWeight: "600" },
  title: { color: pin.text, fontSize: 20, lineHeight: 26, fontWeight: "600" },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: "#1A1A1A", marginVertical: 2 },
  meta: { color: pin.text, fontSize: 13, fontWeight: "500" },
  caption: { color: pin.muted, fontSize: 13 },
});
