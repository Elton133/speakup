import * as Haptics from "expo-haptics";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useForumMembers, useSetModerator } from "@/api/forums";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const ROLE_LABEL = { owner: "super moderator", moderator: "moderator", member: "member" } as const;

/**
 * The super moderator's tool: pick who helps run the foroom. Moderators can
 * host rooms, pin banners and keep conversations kind.
 */
export function ModeratorsSheet({ forumId, visible, onClose }: { forumId: string; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const members = useForumMembers(forumId, q, visible);
  const setMod = useSetModerator(forumId);

  return (
    <PinSheet visible={visible} onClose={onClose} heightRatio={0.85} grabber title="moderators">
      <Text style={styles.lede}>Moderators host rooms, pin banners and keep conversations kind.</Text>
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
        ListEmptyComponent={!members.isPending ? <Text style={styles.empty}>No members match.</Text> : null}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <PinAvatar name={item.displayName} color={item.avatarColor} url={item.avatarUrl} size={42} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.name}>
                {item.displayName}
              </Text>
              <Text style={[styles.role, item.role !== "member" && { color: "#FFB48A" }]}>{ROLE_LABEL[item.role]}</Text>
            </View>
            {item.role === "owner" ? null : (
              <Pressable
                accessibilityRole="button"
                disabled={setMod.isPending}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setMod.mutate(
                    { userId: item.id, on: item.role === "member" },
                    { onError: (e) => toast({ title: "Couldn't change that", detail: errorText(e), tone: "error" }) },
                  );
                }}
                style={({ pressed }) => [styles.button, item.role === "moderator" && styles.buttonQuiet, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.buttonText}>{item.role === "moderator" ? "remove" : "make moderator"}</Text>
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
  search: { marginHorizontal: 16, marginBottom: 8, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: "#141414", color: pin.text, fontSize: 15, fontFamily: "GoogleSansFlex" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  name: { color: pin.text, fontSize: 16, fontWeight: "700" },
  role: { color: pin.muted, fontSize: 13 },
  button: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  buttonQuiet: { backgroundColor: "#1A1A1A" },
  buttonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  empty: { color: pin.muted, textAlign: "center", paddingTop: 24 },
});
