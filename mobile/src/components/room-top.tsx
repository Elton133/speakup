import { ArrowDown01Icon, Cancel01Icon, GlobeIcon, Link01Icon, LockIcon, MoreHorizontalIcon, PinIcon, Share03Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { SheetGrabber } from "@/components/chat";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useDeleteRoom, useUpdateRoom, type Forum, type ForumChannel } from "@/api/forums";
import { confirmAction, showMenu } from "@/components/forum-manage";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";
import { field, fieldMultiline } from "@/theme/field";

const ORANGE = "#EC5800";

/**
 * The top of a foroom room, Clubhouse style: back, share, leave; who it's
 * for; the room's title; what's pinned (or, for the host, a nudge to pin a
 * banner). The people are on the room's main screen, below.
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
  const [dismissed, setDismissed] = useState(false);
  const [editing, setEditing] = useState(false);
  const toast = useToast();
  const remove = useDeleteRoom(forum?.id ?? "");
  const members = room?.access === "members";
  const pinned = room?.pinned ?? null;

  // The host's and moderators' menu: the pinned banner, deleting the room.
  function manage() {
    if (!forum || !room) return;
    showMenu(room.name, [
      { label: pinned ? "Edit pinned banner" : "Pin a host banner", run: () => setEditing(true) },
      {
        label: "Delete room",
        destructive: true,
        run: () =>
          confirmAction(`Delete “${room.name}”?`, "Its chat goes for everyone, and a live in it ends. This can't be undone.", "Delete room", () =>
            remove.mutate(room.id, {
              onSuccess: () => {
                toast({ title: "Room deleted", tone: "success" });
                goBack();
              },
              onError: (e) => toast({ title: "Couldn't delete it", detail: errorText(e), tone: "error" }),
            }),
          ),
      },
    ]);
  }

  return (
    <View style={[styles.wrap, { paddingTop: 8 }]}>
      <SheetGrabber />
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowDown01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {canManage && forum && room ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Manage this room" hitSlop={8} onPress={manage} style={styles.round}>
            <Icon icon={MoreHorizontalIcon} size={20} color={pin.text} strokeWidth={2} />
          </Pressable>
        ) : null}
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
          style={({ pressed }) => [styles.publish, !text.trim() && { backgroundColor: "#1A1A1A" }, pressed && { opacity: 0.85 }]}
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
  wrap: { backgroundColor: pin.bg, paddingHorizontal: 14, paddingBottom: 10, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#1A1A1A" },
  bar: { flexDirection: "row", alignItems: "center", gap: 10 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: StyleSheet.hairlineWidth, borderColor: "#262626" },
  leave: { height: 42, paddingHorizontal: 16, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: StyleSheet.hairlineWidth, borderColor: "#262626" },
  leaveText: { color: "#FF7A5C", fontSize: 15, fontWeight: "800" },
  where: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  whereText: { flexShrink: 1, color: pin.text, fontSize: 14, fontWeight: "700" },
  title: { color: pin.text, fontSize: 26, fontFamily: "TitanOne", lineHeight: 32 },
  pinCard: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 18, backgroundColor: "#121212", borderWidth: 1, borderColor: "#3A2A1E" },
  pinText: { flex: 1, color: pin.text, fontSize: 15, lineHeight: 21 },
  pinPrompt: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: "#121212" },
  promptTitle: { color: pin.text, fontSize: 15, fontWeight: "800" },
  promptText: { color: pin.muted, fontSize: 13 },
  pinInput: { ...field, ...fieldMultiline, minHeight: 140 },
  publish: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  publishText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", lineHeight: 21 },
});
