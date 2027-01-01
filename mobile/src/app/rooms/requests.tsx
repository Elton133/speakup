import { Cancel01Icon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { ActionSheetIOS, Alert, FlatList, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { ListState, SkeletonList } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useDeclineRoom, useRooms, type Room } from "@/api/social";
import { useSetBlocked } from "@/api/account";
import { useToggleFollow } from "@/api/users";
import { relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";

/**
 * Message requests: chats started by people you don't follow. You can read
 * them; follow back to reply (and the chat moves into your messages), or
 * decline (optionally blocking them too). Declining is quiet: they aren't told.
 */
export default function MessageRequestsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const client = useQueryClient();
  const rooms = useRooms();
  const follow = useToggleFollow();
  const decline = useDeclineRoom();
  const block = useSetBlocked();
  const requests = (rooms.data ?? []).filter((r) => r.request);

  function declineMenu(item: Room) {
    const first = item.with.displayName.split(" ")[0];
    const drop = (andBlock: boolean) => {
      Haptics.selectionAsync().catch(() => undefined);
      decline.mutate(item.id, {
        onSuccess: () => {
          if (andBlock) {
            block.mutate(
              { userId: item.with.id, blocked: true },
              { onError: (e) => toast({ title: `Couldn't block ${first}`, detail: errorText(e), tone: "error" }) },
            );
          }
          toast({ title: andBlock ? `Declined and blocked ${first}` : "Request declined" });
        },
        onError: (e) => toast({ title: "Couldn't decline that", detail: errorText(e), tone: "error" }),
      });
    };
    const message = `${first} won't be told. More messages from them won't show up here.`;
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: `Decline ${first}'s request?`, message, options: ["Decline", `Decline and block ${first}`, "Cancel"], destructiveButtonIndex: [0, 1], cancelButtonIndex: 2, userInterfaceStyle: "dark" },
        (i) => {
          if (i === 0) drop(false);
          if (i === 1) drop(true);
        },
      );
    } else {
      Alert.alert(`Decline ${first}'s request?`, message, [
        { text: "Decline", style: "destructive", onPress: () => drop(false) },
        { text: "Decline and block", style: "destructive", onPress: () => drop(true) },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="chat requests" />
      <Text style={styles.intro}>From people you don&apos;t follow. Follow them back to reply, or decline.</Text>
      <FlatList
        data={requests}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, flexGrow: 1 }}
        ListEmptyComponent={
          <ListState
            isLoading={rooms.isLoading}
            error={rooms.error}
            onRetry={rooms.refetch}
            skeleton={<SkeletonList rows={3} />}
            empty={
              <View style={styles.empty}>
                <Text style={styles.emptyText}>no chat requests</Text>
                <Text style={styles.emptyText}>...yet 🌵</Text>
              </View>
            }
          />
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.with.displayName}: ${item.lastMessagePreview}`}
            onPress={() => router.push({ pathname: "/rooms/[id]", params: { id: item.id, name: item.with.displayName } } as unknown as Href)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <PinAvatar name={item.with.displayName} color={item.with.avatarColor} url={item.with.avatarUrl} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={styles.name}>
                {item.with.displayName}
              </Text>
              <Text numberOfLines={1} style={styles.preview}>
                {item.lastMessagePreview}
              </Text>
              {item.lastMessageAt ? <Text style={styles.time}>{relativeTime(item.lastMessageAt)}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Follow ${item.with.displayName} back`}
              disabled={follow.isPending}
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                follow.mutate(
                  { userId: item.with.id, handle: item.with.handle, on: true },
                  {
                    onSuccess: () => {
                      void client.invalidateQueries({ queryKey: ["rooms"] });
                      void rooms.refetch();
                      router.push({ pathname: "/rooms/[id]", params: { id: item.id, name: item.with.displayName } } as unknown as Href);
                    },
                    onError: (e) => toast({ title: "Couldn't follow back", detail: errorText(e), tone: "error" }),
                  },
                );
              }}
              style={({ pressed }) => [styles.followBack, pressed && { opacity: 0.85 }]}
            >
              <Icon icon={UserAdd01Icon} size={16} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.followBackText}>follow back</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Decline ${item.with.displayName}'s request`}
              hitSlop={6}
              disabled={decline.isPending}
              onPress={() => declineMenu(item)}
              style={({ pressed }) => [styles.decline, pressed && { opacity: 0.7 }]}
            >
              <Icon icon={Cancel01Icon} size={16} color={pin.text} strokeWidth={2} />
            </Pressable>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: pin.muted, fontSize: 14, textAlign: "center", paddingHorizontal: 24, paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  name: { color: pin.text, fontSize: 16, fontWeight: "700" },
  preview: { color: pin.text, fontSize: 14 },
  time: { color: pin.muted, fontSize: 12 },
  followBack: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: "#EC5800" },
  decline: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  followBackText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 140 },
  emptyText: { color: pin.muted, fontSize: 17, fontWeight: "600" },
});
