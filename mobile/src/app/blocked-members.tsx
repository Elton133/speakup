import { ArrowLeft01Icon, UserBlock01Icon } from "@hugeicons/core-free-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { loadBlockedMembers, unblockMember, type BlockedMember } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { radius, spacing, type, useColors } from "@/theme";

export default function BlockedMembersScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const members = useQuery({ queryKey: ["blocked-members"], queryFn: loadBlockedMembers });
  const unblock = useMutation({
    mutationFn: unblockMember,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blocked-members"] }),
        queryClient.invalidateQueries({ queryKey: ["community-feed"] }),
      ]);
    },
  });
  return (
    <ScreenBackground>
      <FlatList<BlockedMember>
        data={members.data || []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: 80,
          gap: spacing.md,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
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
            <Text selectable style={[type.display, { color: c.ink }]}>
              Blocked members.
            </Text>
            <Text selectable style={[type.body, { color: c.grey }]}>
              Their thoughts and activity stay out of your experience until you unblock them.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.md,
              padding: spacing.xl,
            }}
          >
            {members.isLoading ? (
              <ActivityIndicator color={c.ink} />
            ) : (
              <Icon icon={UserBlock01Icon} size={34} color={c.grey} />
            )}
            {!members.isLoading ? (
              <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
                You have not blocked anyone.
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={{
              minHeight: 68,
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
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.ink, fontWeight: "800" }}>{item.displayName}</Text>
              <Text style={[type.caption, { color: c.grey }]}>Blocked</Text>
            </View>
            <Pressable
              disabled={unblock.isPending}
              onPress={() => unblock.mutate(item.id)}
              style={({ pressed }) => ({
                minHeight: 38,
                paddingHorizontal: spacing.md,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: c.line,
                justifyContent: "center",
                opacity: pressed || unblock.isPending ? 0.6 : 1,
              })}
            >
              <Text style={{ color: c.ink, fontSize: 13, fontWeight: "700" }}>Unblock</Text>
            </Pressable>
          </View>
        )}
      />
    </ScreenBackground>
  );
}
