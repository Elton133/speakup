import { PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { HeaderIcon, PinAvatar, PinHeader, SectionTitle } from "@/components/pin-ui";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { useOpenRoom, useRoomEligible, useRooms } from "@/api/social";
import { errorText, useToast } from "@/components/toast";
import { relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";

/** Rooms: your one-on-one conversations. */
export default function RoomsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const rooms = useRooms();
  const [picking, setPicking] = useState(false);
  const eligible = useRoomEligible(picking);
  const open = useOpenRoom();

  function start(userId: string) {
    open.mutate(userId, {
      onSuccess: ({ room }) => {
        setPicking(false);
        router.push({ pathname: "/rooms/[id]", params: { id: room.id, name: room.with.displayName } } as unknown as Href);
      },
      onError: (err) => toast({ title: "Can't start that conversation", detail: errorText(err), tone: "error" }),
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Rooms" right={<HeaderIcon icon={PencilEdit02Icon} label="New message" onPress={() => setPicking(!picking)} />} />
      {picking ? (
        <FlatList
          data={eligible.data ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={<Text style={styles.intro}>You can message people who follow you.</Text>}
          ListEmptyComponent={
            eligible.isLoading ? <SkeletonList rows={4} /> : <EmptyState title="Nobody to message yet." detail="When people follow you, you can start a conversation with them here." />
          }
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]} onPress={() => start(item.id)}>
              <PinAvatar name={item.displayName} color={item.avatarColor} url={item.avatarUrl} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.displayName}</Text>
                <Text style={styles.muted}>@{item.handle}</Text>
              </View>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={rooms.data ?? []}
          keyExtractor={(r) => r.id}
          refreshing={rooms.isRefetching}
          onRefresh={rooms.refetch}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24, flexGrow: 1 }}
          ListHeaderComponent={rooms.data?.length ? <SectionTitle>Conversations</SectionTitle> : null}
          ListEmptyComponent={
            <ListState
              isLoading={rooms.isLoading}
              error={rooms.error}
              onRetry={rooms.refetch}
              skeleton={<SkeletonList rows={5} />}
              empty={<EmptyState title="No conversations yet." detail="Start one with someone who follows you." actionLabel="New message" onAction={() => setPicking(true)} />}
            />
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.duration(260).delay(Math.min(index, 8) * 30)}>
              <Pressable
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                onPress={() => router.push({ pathname: "/rooms/[id]", params: { id: item.id, name: item.with.displayName } } as unknown as Href)}
              >
                <PinAvatar name={item.with.displayName} color={item.with.avatarColor} url={item.with.avatarUrl} size={52} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text numberOfLines={1} style={[styles.name, item.unread && { fontWeight: "700" }]}>{item.with.displayName}</Text>
                  <Text numberOfLines={1} style={[styles.muted, item.unread && { color: pin.text }]}>
                    {item.lastFromMe ? "You: " : ""}
                    {item.lastMessagePreview}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  {item.lastMessageAt ? <Text style={styles.time}>{relativeTime(item.lastMessageAt)}</Text> : null}
                  {item.unread ? <View style={styles.dot} /> : null}
                </View>
              </Pressable>
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: pin.muted, fontSize: 15, paddingHorizontal: 16, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  name: { color: pin.text, fontSize: 16, fontWeight: "600" },
  muted: { color: pin.muted, fontSize: 14 },
  time: { color: pin.muted, fontSize: 12 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#EC5800" },
});
