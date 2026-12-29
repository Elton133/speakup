import { Add01Icon, ArrowDown01Icon, Cancel01Icon, GlobeIcon, Link01Icon, LockIcon, PinIcon, Share03Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useRoomPeople, useUpdateRoom, type Forum, type ForumChannel } from "@/api/forums";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * The top of a foroom room, Clubhouse style: back, share, leave; who it's
 * for; the room's title; what's pinned (or, for the host, a nudge to pin a
 * banner); and the people here right now, with an invite tile.
 */
export function RoomTop({
  forum,
  room,
  canManage,
  onInvite,
}: {
  forum: Forum | undefined;
  room: ForumChannel | undefined;
  canManage: boolean;
  onInvite: () => void;
}) {
  const insets = useSafeAreaInsets();
  const people = useRoomPeople(forum?.id, room?.id);
  const [dismissed, setDismissed] = useState(false);
  const [editing, setEditing] = useState(false);
  const members = room?.access === "members";
  const pinned = room?.pinned ?? null;

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 6 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowDown01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Invite people" hitSlop={8} onPress={onInvite} style={styles.round}>
          <Icon icon={Share03Icon} size={19} color={pin.text} strokeWidth={1.9} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave the room" onPress={() => goBack()} style={styles.leave}>
          <Text style={styles.leaveText}>✌️ leave</Text>
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="link"
        accessibilityLabel={forum ? `In ${forum.name}` : undefined}
        disabled={!forum}
        onPress={() => forum && router.push({ pathname: "/forum/[id]", params: { id: forum.id } })}
        style={styles.where}
      >
        <Icon icon={members ? LockIcon : GlobeIcon} size={15} color={pin.text} strokeWidth={1.9} />
        <Text numberOfLines={1} style={styles.whereText}>
          {members ? "members only" : "everyone"}
          {forum ? <Text style={{ color: pin.muted }}> · {forum.name}</Text> : null}
        </Text>
      </Pressable>
      <Text numberOfLines={2} style={styles.title}>
        {room?.name ?? "room"}
      </Text>

      {pinned ? (
        <Pressable
          accessibilityRole={pinned.kind === "link" ? "link" : "text"}
          disabled={pinned.kind !== "link" && !canManage}
          onPress={() => (pinned.kind === "link" && pinned.url ? WebBrowser.openBrowserAsync(pinned.url).catch(() => undefined) : setEditing(true))}
          style={styles.pinCard}
        >
          <Icon icon={pinned.kind === "link" ? Link01Icon : PinIcon} size={18} color={ORANGE} strokeWidth={1.9} />
          <Text numberOfLines={4} style={styles.pinText}>
            {pinned.kind === "link" ? pinned.text || pinned.url : pinned.text}
          </Text>
        </Pressable>
      ) : canManage && !dismissed ? (
        <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.pinPrompt}>
          <Icon icon={PinIcon} size={20} color={ORANGE} strokeWidth={1.9} />
          <View style={{ flex: 1 }}>
            <Text style={styles.promptTitle}>pin a host banner?</Text>
            <Text style={styles.promptText}>room rules, the topic, a welcome</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={10} onPress={() => setDismissed(true)}>
            <Icon icon={Cancel01Icon} size={18} color={pin.muted} strokeWidth={2} />
          </Pressable>
        </Pressable>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
        {(people.data ?? []).map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${p.displayName}${p.host ? ", host" : p.role ? `, ${p.role === "owner" ? "super moderator" : "moderator"}` : ""}`}
            onPress={() => router.push({ pathname: "/person/[id]", params: { id: p.id } })}
            style={styles.person}
          >
            <View style={[styles.face, p.host && styles.hostRing, !p.here && { opacity: 0.55 }]}>
              <PinAvatar name={p.displayName} color={p.avatarColor} url={p.avatarUrl} size={58} />
            </View>
            <Text numberOfLines={1} style={styles.personName}>
              {p.host ? "★ " : ""}
              {p.displayName.split(" ")[0]}
            </Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Invite people" onPress={onInvite} style={styles.person}>
          <View style={styles.invite}>
            <Icon icon={Add01Icon} size={24} color={pin.muted} strokeWidth={1.6} />
          </View>
          <Text style={[styles.personName, { color: pin.muted }]}>invite</Text>
        </Pressable>
      </ScrollView>

      {forum && room ? <EditPinSheet forumId={forum.id} room={room} visible={editing} onClose={() => setEditing(false)} /> : null}
    </View>
  );
}

/** The host or a moderator sets (or clears) the pinned host banner. */
function EditPinSheet({ forumId, room, visible, onClose }: { forumId: string; room: ForumChannel; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const update = useUpdateRoom(forumId, room.id);
  const [text, setText] = useState(room.pinned?.kind === "banner" ? room.pinned.text : "");

  function save(pinned: { kind: "banner"; text: string; url: null } | null) {
    update.mutate(
      { pinned },
      {
        onSuccess: onClose,
        onError: (e) => toast({ title: "Couldn't pin that", detail: errorText(e), tone: "error" }),
      },
    );
  }

  return (
    <PinSheet visible={visible} onClose={onClose} grabber title="host banner">
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          maxLength={500}
          autoFocus
          placeholder={"Room rules:\nbe kind to each other!"}
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          style={styles.pinInput}
        />
        <Pressable
          accessibilityRole="button"
          disabled={!text.trim() || update.isPending}
          onPress={() => save({ kind: "banner", text: text.trim(), url: null })}
          style={({ pressed }) => [styles.publish, !text.trim() && { backgroundColor: "#2A2A28" }, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.publishText}>publish</Text>
        </Pressable>
        {room.pinned ? (
          <Pressable accessibilityRole="button" onPress={() => save(null)} style={{ alignSelf: "center", padding: 8 }}>
            <Text style={{ color: "#FF6B5B", fontSize: 15, fontWeight: "700" }}>remove pinned item</Text>
          </Pressable>
        ) : null}
      </View>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: pin.bg, paddingHorizontal: 14, paddingBottom: 10, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2A2A27" },
  bar: { flexDirection: "row", alignItems: "center", gap: 10 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#1F1F1D", borderWidth: StyleSheet.hairlineWidth, borderColor: "#3A3A36" },
  leave: { height: 42, paddingHorizontal: 16, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#1F1F1D", borderWidth: StyleSheet.hairlineWidth, borderColor: "#3A3A36" },
  leaveText: { color: "#FF7A5C", fontSize: 15, fontWeight: "800" },
  where: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  whereText: { flexShrink: 1, color: pin.text, fontSize: 14, fontWeight: "700" },
  title: { color: pin.text, fontSize: 22, fontWeight: "800", lineHeight: 28 },
  pinCard: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 18, backgroundColor: "#1F1F1D", borderWidth: 1, borderColor: "#3A2A1E" },
  pinText: { flex: 1, color: pin.text, fontSize: 15, lineHeight: 21 },
  pinPrompt: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: "#1F1F1D" },
  promptTitle: { color: pin.text, fontSize: 15, fontWeight: "800" },
  promptText: { color: pin.muted, fontSize: 13 },
  people: { gap: 14, paddingVertical: 4 },
  person: { width: 66, alignItems: "center", gap: 5 },
  face: { padding: 2, borderRadius: 33, borderWidth: 2, borderColor: "transparent" },
  hostRing: { borderColor: ORANGE },
  personName: { color: pin.text, fontSize: 12, fontWeight: "700", maxWidth: 66 },
  invite: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderStyle: "dashed", borderColor: "#5A5A55", alignItems: "center", justifyContent: "center" },
  pinInput: { minHeight: 140, padding: 16, borderRadius: 18, backgroundColor: "#262624", color: pin.text, fontSize: 16, lineHeight: 22, textAlignVertical: "top", fontFamily: "GoogleSansFlex" },
  publish: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  publishText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", lineHeight: 21 },
});
