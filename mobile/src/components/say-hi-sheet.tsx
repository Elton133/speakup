import { BubbleChatIcon } from "@hugeicons/core-free-icons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useOpenRoom } from "@/api/social";
import type { ApiAuthor } from "@/api/types";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * "say hi 👋": shown the moment two people become friends (each follows the
 * other). One tap opens a chat; "maybe later" just closes it.
 */
export function SayHiSheet({ person, onClose }: { person: ApiAuthor | null; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const open = useOpenRoom();
  const first = person?.displayName.split(" ")[0] ?? "";

  return (
    <PinSheet visible={Boolean(person)} onClose={onClose} grabber>
      {person ? (
        <View style={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>
            say hi 👋
          </Text>
          <View style={styles.pair}>
            <View style={[styles.face, { transform: [{ rotate: "-6deg" }] }]}>
              <PinAvatar name={user?.displayName ?? ""} color={user?.avatarColor ?? ORANGE} url={user?.avatarUrl} size={88} />
            </View>
            <View style={[styles.face, { marginLeft: -18, transform: [{ rotate: "6deg" }] }]}>
              <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={88} />
            </View>
          </View>
          <Text style={styles.line}>
            <Text style={{ fontWeight: "800" }}>You</Text> and <Text style={{ fontWeight: "800" }}>{first}</Text> are friends now.
            {"\n"}Around here we say hi, send a message!
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={open.isPending}
            onPress={() =>
              open.mutate(person.id, {
                onSuccess: ({ room }) => {
                  onClose();
                  router.push({ pathname: "/rooms/[id]", params: { id: room.id, name: person.displayName } } as unknown as Href);
                },
                onError: (e) => toast({ title: "Can't open the chat", detail: errorText(e), tone: "error" }),
              })
            }
            style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
          >
            <Icon icon={BubbleChatIcon} size={20} color="#FFFFFF" strokeWidth={1.9} />
            <Text style={styles.primaryText}>message them</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.8 }]}>
            <Text style={styles.secondaryText}>maybe later</Text>
          </Pressable>
        </View>
      ) : null}
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: 18, paddingHorizontal: 20, paddingTop: 4 },
  title: { color: pin.text, fontSize: 18, fontWeight: "800" },
  pair: { flexDirection: "row", alignItems: "center", marginVertical: 6 },
  face: { padding: 4, borderRadius: 30, backgroundColor: "#2A2A28", borderCurve: "continuous" },
  line: { color: pin.text, fontSize: 17, lineHeight: 24, textAlign: "center", fontWeight: "600" },
  primary: { alignSelf: "stretch", flexDirection: "row", gap: 8, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  primaryText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700", lineHeight: 21 },
  secondary: { alignSelf: "stretch", height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A28" },
  secondaryText: { color: pin.text, fontSize: 16, fontWeight: "700", lineHeight: 20 },
});
