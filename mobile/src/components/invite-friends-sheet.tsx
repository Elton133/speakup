import { Search01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useCircleEligible, useInviteToCircle, type Circle } from "@/api/social";
import { api } from "@/lib/api-client";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** Bring friends into a circle in the app. */
export function CircleInviteSheet({ circle, visible, onClose }: { circle: Circle | undefined; visible: boolean; onClose: () => void }) {
  const invite = useInviteToCircle(circle?.id ?? "");
  return (
    <FriendsInviteSheet
      visible={visible}
      onClose={onClose}
      statusOf={(id) => {
        const m = circle?.members?.find((x) => x.id === id);
        return m?.status === "active" ? "in the circle" : m ? "invited ✓" : null;
      }}
      invite={(id) => invite.mutateAsync([id]).then(() => undefined)}
    />
  );
}

/** Bring friends into a foroom room in the app: they get a notification that opens it. */
export function RoomInviteSheet({ forumId, roomId, visible, onClose }: { forumId: string; roomId: string; visible: boolean; onClose: () => void }) {
  return (
    <FriendsInviteSheet
      visible={visible}
      onClose={onClose}
      statusOf={() => null}
      invite={(id) =>
        api<{ invited: number }>(`/forums/${forumId}/channels/${roomId}/invite`, { method: "POST", data: { userIds: [id] } }).then(() => undefined)
      }
    />
  );
}

/**
 * Invite without leaving the app: your friends (people who follow you back),
 * searchable, each with an "invite" button. Sharing a link lives on the share
 * button up top.
 */
function FriendsInviteSheet({
  visible,
  onClose,
  statusOf,
  invite,
}: {
  visible: boolean;
  onClose: () => void;
  statusOf: (id: string) => string | null;
  invite: (id: string) => Promise<void>;
}) {
  const toast = useToast();
  const people = useCircleEligible(visible);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const needle = q.trim().toLowerCase();
  const list = (people.data ?? []).filter(
    (p) => !needle || p.displayName.toLowerCase().includes(needle) || p.handle.toLowerCase().includes(needle.replace(/^@/, "")),
  );

  function send(id: string) {
    setBusy(id);
    invite(id)
      .then(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        setSent((s) => new Set(s).add(id));
      })
      .catch((e) => toast({ title: "Couldn't invite them", detail: errorText(e), tone: "error" }))
      .finally(() => setBusy(null));
  }

  return (
    <PinSheet visible={visible} onClose={onClose} grabber round heightRatio={0.88} title="invite friends">
      <View style={styles.search}>
        <Icon icon={Search01Icon} size={18} color={pin.muted} strokeWidth={1.8} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="search your friends"
          placeholderTextColor={pin.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          style={styles.searchInput}
        />
      </View>
      {people.isPending ? (
        <ActivityIndicator color={pin.muted} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {needle ? "No friends match that." : "When people you follow follow you back, you can invite them here."}
            </Text>
          }
          renderItem={({ item }) => {
            const state = statusOf(item.id) ?? (sent.has(item.id) ? "invited ✓" : null);
            return (
              <View style={styles.row}>
                <PinAvatar name={item.displayName} color={item.avatarColor} url={item.avatarUrl} size={46} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.name}>
                    {item.displayName}
                  </Text>
                  <Text numberOfLines={1} style={styles.handle}>
                    @{item.handle}
                  </Text>
                </View>
                {state ? (
                  <Text style={styles.done}>{state}</Text>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Invite ${item.displayName}`}
                    disabled={busy !== null}
                    onPress={() => send(item.id)}
                    style={({ pressed }) => [styles.invite, pressed && { opacity: 0.85 }]}
                  >
                    <Text style={styles.inviteText}>invite</Text>
                  </Pressable>
                )}
              </View>
            );
          }}
        />
      )}
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, height: 46, marginHorizontal: 20, marginBottom: 10, paddingHorizontal: 14, borderRadius: 23, backgroundColor: "#141414" },
  searchInput: { flex: 1, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  name: { color: pin.text, fontSize: 16, fontWeight: "700" },
  handle: { color: pin.muted, fontSize: 14 },
  invite: { height: 36, paddingHorizontal: 18, borderRadius: 18, justifyContent: "center", backgroundColor: ORANGE },
  inviteText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  done: { color: pin.muted, fontSize: 14, fontWeight: "600" },
  empty: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center", marginTop: 30, paddingHorizontal: 20 },
});
