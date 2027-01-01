import * as Haptics from "expo-haptics";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import {
  useForumMembers,
  useHandOverForum,
  useRemoveMember,
  useSetModerator,
  type ForumMember,
} from "@/api/forums";
import { confirmAction, showMenu } from "@/components/forum-manage";
import { pin } from "@/theme/pin";
import { field } from "@/theme/field";

const ORANGE = "#EC5800";
const ROLE_LABEL = { owner: "super moderator", moderator: "moderator", member: "member" } as const;

/**
 * The super moderator's tool: pick who helps run the foroom. Moderators can
 * host rooms, pin banners and keep conversations kind.
 */
export function ModeratorsSheet({
  forumId,
  visible,
  onClose,
}: {
  forumId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const members = useForumMembers(forumId, q, visible);
  const setMod = useSetModerator(forumId);
  const handOver = useHandOverForum(forumId);
  const remove = useRemoveMember(forumId);
  const fail = (title: string) => (e: unknown) =>
    toast({ title, detail: errorText(e), tone: "error" });

  // The owner's menu for someone: hand the foroom over, remove or ban them.
  function menu(m: ForumMember) {
    if (m.role === "owner") return;
    showMenu(m.displayName, [
      {
        label: "Hand over foroom",
        run: () =>
          confirmAction(
            `Hand the foroom to ${m.displayName}?`,
            "They become the owner. You stay on as a moderator.",
            "Hand over",
            () =>
              handOver.mutate(m.id, { onSuccess: onClose, onError: fail("Couldn't hand it over") }),
          ),
      },
      {
        label: "Remove from foroom",
        destructive: true,
        run: () =>
          confirmAction(
            `Remove ${m.displayName}?`,
            "They leave the foroom. They can join again.",
            "Remove",
            () =>
              remove.mutate(
                { userId: m.id, ban: false },
                { onError: fail("Couldn't remove them") },
              ),
          ),
      },
      {
        label: "Ban from foroom",
        destructive: true,
        run: () =>
          confirmAction(
            `Ban ${m.displayName}?`,
            "They leave the foroom and can't join again until the ban is lifted.",
            "Ban",
            () =>
              remove.mutate({ userId: m.id, ban: true }, { onError: fail("Couldn't ban them") }),
          ),
      },
    ]);
  }

  return (
    <PinSheet visible={visible} onClose={onClose} heightRatio={0.85} grabber title="moderators">
      <Text style={styles.lede}>
        Moderators host rooms, pin banners and keep conversations kind. Tap someone to hand the
        foroom over, remove or ban them.
      </Text>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="search members"
        placeholderTextColor={pin.muted}
        autoCapitalize="none"
        keyboardAppearance="dark"
        selectionColor={ORANGE}
        style={styles.search}
      />
      <FlatList
        data={members.data ?? []}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !members.isPending ? <Text style={styles.empty}>No members match.</Text> : null
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.displayName}, ${ROLE_LABEL[item.role]}`}
              accessibilityHint={item.role === "owner" ? undefined : "Hand over, remove or ban"}
              disabled={item.role === "owner"}
              onPress={() => menu(item)}
              style={({ pressed }) => [styles.person, pressed && { opacity: 0.7 }]}
            >
              <PinAvatar
                name={item.displayName}
                color={item.avatarColor}
                url={item.avatarUrl}
                size={42}
              />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.name}>
                  {item.displayName}
                </Text>
                <Text style={[styles.role, item.role !== "member" && { color: "#FFB48A" }]}>
                  {ROLE_LABEL[item.role]}
                </Text>
              </View>
            </Pressable>
            {item.role === "owner" ? null : (
              <Pressable
                accessibilityRole="button"
                disabled={setMod.isPending}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setMod.mutate(
                    { userId: item.id, on: item.role === "member" },
                    {
                      onError: (e) =>
                        toast({
                          title: "Couldn't change that",
                          detail: errorText(e),
                          tone: "error",
                        }),
                    },
                  );
                }}
                style={({ pressed }) => [
                  styles.button,
                  item.role === "moderator" && styles.buttonQuiet,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.buttonText}>
                  {item.role === "moderator" ? "remove" : "make moderator"}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      />
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  lede: { color: pin.muted, fontSize: 14, paddingHorizontal: 16, paddingBottom: 10 },
  search: { ...field, marginHorizontal: 16, marginBottom: 8 },
  person: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  name: { color: pin.text, fontSize: 16, fontWeight: "700" },
  role: { color: pin.muted, fontSize: 13 },
  button: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  buttonQuiet: { backgroundColor: "#1A1A1A" },
  buttonText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  empty: { color: pin.muted, textAlign: "center", paddingTop: 24 },
});
