/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { loadSavedFeed } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { PostCard } from "@/components/post-card";
import { ScreenBackground } from "@/components/screen-background";
import { spacing, type, useColors } from "@/theme";

export default function SavedScreen() {
  const c = useColors();
  const saved = useQuery({ queryKey: ["saved-posts"], queryFn: loadSavedFeed });
  return (
    <ScreenBackground>
      <FlatList
        data={saved.data || []}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          padding: spacing.md,
          paddingBottom: 80,
          gap: 12,
          flexGrow: saved.data?.length ? 0 : 1,
        }}
        ListEmptyComponent={
          saved.isLoading ? (
            <ActivityIndicator style={{ flex: 1 }} color={c.ink} />
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: spacing.md,
                padding: spacing.xl,
              }}
            >
              <Image
                alt=""
                source={require("@/assets/illustrations/saved-light-3d.png")}
                contentFit="contain"
                style={{ width: 190, height: 190 }}
              />
              <Text
                selectable
                style={{ color: c.ink, fontSize: 23, fontWeight: "700", textAlign: "center" }}
              >
                {saved.error ? "Saved thoughts could not be reached." : "Keep a light for later."}
              </Text>
              <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
                {saved.error instanceof Error
                  ? saved.error.message
                  : "Thoughts you save will wait here whenever you want to return to them."}
              </Text>
              {saved.error ? (
                <Pressable onPress={() => saved.refetch()}>
                  <Text style={{ color: c.signal, fontWeight: "700" }}>Try again</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        refreshing={saved.isRefetching}
        onRefresh={saved.refetch}
        renderItem={({ item }) => <PostCard post={item} />}
      />
    </ScreenBackground>
  );
}
