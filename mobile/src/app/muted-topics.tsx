import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutedTopics, useSetTopicMuted } from "@/api/account";
import { AppText as Text } from "@/components/app-text";
import { PinHeader } from "@/components/pin-ui";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

export default function MutedTopicsScreen() {
  const insets = useSafeAreaInsets();
  const topics = useMutedTopics();
  const pull = usePullRefresh(topics.refetch);
  const setMuted = useSetTopicMuted();
  const unmute = {
    isPending: setMuted.isPending,
    mutate: (topic: string) => setMuted.mutate({ topic, muted: false }),
  };
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Muted topics" />
      <FlatList
        data={topics.data || []}
        keyExtractor={(item) => item}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32, flexGrow: 1 }}
        ListHeaderComponent={
          <Text selectable style={styles.intro}>
            Muted conversations stay out of Home and search until you restore them.
          </Text>
        }
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        ListEmptyComponent={
          <ListState
            isLoading={topics.isLoading}
            error={topics.error}
            onRetry={topics.refetch}
            skeleton={<SkeletonList rows={3} />}
            empty={
              <EmptyState
                title="No muted topics."
                detail="Topics you mute stay out of Home and search until you restore them."
              />
            }
          />
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text selectable numberOfLines={1} style={styles.topic}>
              {item}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Unmute ${item}`}
              disabled={unmute.isPending}
              onPress={() => unmute.mutate(item)}
              style={({ pressed }) => [
                styles.restore,
                (pressed || unmute.isPending) && { opacity: 0.6 },
              ]}
            >
              <Text style={styles.restoreLabel}>Restore</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: {
    color: pin.muted,
    fontSize: 15,
    lineHeight: 21,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
  },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  topic: { flex: 1, color: pin.text, fontSize: 17, fontWeight: "500" },
  restore: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  restoreLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
});
