import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { loadPublicProfile, type CommunityPost } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { PostCard } from "@/components/post-card";
import { ScreenBackground } from "@/components/screen-background";
import { spacing, type, useColors } from "@/theme";

export default function MemberScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useQuery({
    queryKey: ["public-profile", id],
    queryFn: () => loadPublicProfile(id),
  });
  return (
    <ScreenBackground>
      <FlatList<CommunityPost>
        data={profile.data?.posts || []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: 90,
          gap: spacing.md,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <Pressable onPress={() => router.back()}>
              <Text style={{ color: c.ink, fontWeight: "800" }}>Back</Text>
            </Pressable>
            <Text selectable style={[type.display, { color: c.ink }]}>
              {profile.data?.displayName || (profile.isLoading ? "Loading…" : "Private profile")}
            </Text>
            <Text selectable style={[type.body, { color: c.grey }]}>
              {profile.error instanceof Error
                ? profile.error.message
                : profile.data?.bio || "SpeakUp community member"}
            </Text>
            {profile.data ? (
              <Text style={[type.caption, { color: c.signal, fontWeight: "800" }]}>
                {profile.data.posts.length} PUBLIC{" "}
                {profile.data.posts.length === 1 ? "THOUGHT" : "THOUGHTS"}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !profile.isLoading && profile.data ? (
            <Text selectable style={[type.body, { color: c.grey }]}>
              No public thoughts yet.
            </Text>
          ) : null
        }
        renderItem={({ item }) => <PostCard post={item} />}
      />
    </ScreenBackground>
  );
}
