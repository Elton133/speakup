import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { loadMutedTopics, unmuteTopic } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

export default function MutedTopicsScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const topics = useQuery({ queryKey: ["muted-topics"], queryFn: loadMutedTopics });
  const unmute = useMutation({
    mutationFn: unmuteTopic,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["muted-topics"] }),
        queryClient.invalidateQueries({ queryKey: ["community-feed"] }),
      ]);
    },
  });
  return (
    <ScreenBackground>
      <FlatList
        data={topics.data || []}
        keyExtractor={(item) => item}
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
              Muted topics.
            </Text>
            <Text selectable style={[type.body, { color: c.grey }]}>
              Muted conversations stay out of Home and search until you restore them.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Text selectable style={[type.body, { color: c.grey }]}>
              No muted topics.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={{
              minHeight: 62,
              padding: spacing.md,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: c.line,
              backgroundColor: c.white,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
            }}
          >
            <Text selectable style={{ flex: 1, color: c.ink, fontWeight: "800" }}>
              {item}
            </Text>
            <Pressable
              disabled={unmute.isPending}
              onPress={() => unmute.mutate(item)}
              style={{
                paddingHorizontal: spacing.md,
                minHeight: 38,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: c.line,
                justifyContent: "center",
              }}
            >
              <Text style={{ color: c.ink, fontSize: 13, fontWeight: "700" }}>Restore</Text>
            </Pressable>
          </View>
        )}
      />
    </ScreenBackground>
  );
}
