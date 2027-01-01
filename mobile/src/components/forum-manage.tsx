import { ArrowDown01Icon, ArrowUp01Icon, Delete02Icon, HashtagIcon, LockIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import {
  useDeleteRoom,
  useForumBans,
  useForumMembers,
  useHandOverForum,
  useRemoveMember,
  useReorderRooms,
  useResetInvites,
  useSetModerator,
  useUnban,
  type Forum,
  type ForumMember,
} from "@/api/forums";
import { field } from "@/theme/field";
import { pin } from "@/theme/pin";
import { BUTTON_HEIGHT, hint, rowDetail, rowTitle, smallLabel } from "@/theme/type";

const ORANGE = "#EC5800";
const ROLE_LABEL = { owner: "owner", moderator: "moderator", member: "member" } as const;

export type Option = { label: string; run: () => void; destructive?: boolean };

/** A person menu: an action sheet on iOS, an alert elsewhere. */
export function showMenu(title: string, options: Option[]) {
  if (!options.length) return;
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...options.map((o) => o.label), "Cancel"],
        cancelButtonIndex: options.length,
        destructiveButtonIndex: options.flatMap((o, i) => (o.destructive ? [i] : [])),
        userInterfaceStyle: "dark",
      },
      (i) => options[i]?.run(),
    );
  } else {
    Alert.alert(title, undefined, [
      ...options.map((o) => ({ text: o.label, style: o.destructive ? ("destructive" as const) : undefined, onPress: o.run })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }
}

export function confirmAction(title: string, detail: string, action: string, run: () => void) {
  Alert.alert(title, detail, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: "destructive", onPress: run },
  ]);
}

/** The rooms, top first: move one up or down, or delete it. */
export function RoomsOrder({ forum }: { forum: Forum }) {
  const toast = useToast();
  const reorder = useReorderRooms(forum.id);
  const remove = useDeleteRoom(forum.id);
  const rooms = forum.channels;

  function move(index: number, by: -1 | 1) {
    const to = index + by;
    if (to < 0 || to >= rooms.length) return;
    Haptics.selectionAsync().catch(() => undefined);
    const ids = rooms.map((r) => r.id);
    [ids[index], ids[to]] = [ids[to]!, ids[index]!];
    reorder.mutate(ids, { onError: (e) => toast({ title: "Couldn't move it", detail: errorText(e), tone: "error" }) });
  }

  return (
    <>
      <Text style={styles.section}>rooms</Text>
      <Text style={styles.hint}>The order people see them in. Rooms with people talking still come first.</Text>
      <View style={styles.card}>
        {rooms.map((room, i) => (
          <View key={room.id} style={[styles.row, i > 0 && styles.rule]}>
            <Icon icon={room.access === "members" ? LockIcon : HashtagIcon} size={18} color={pin.muted} strokeWidth={1.8} />
            <Text numberOfLines={1} style={[styles.rowTitle, { flex: 1 }]}>
              {room.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Move ${room.name} up`}
              accessibilityState={{ disabled: i === 0 }}
              disabled={i === 0 || reorder.isPending}
              hitSlop={4}
              onPress={() => move(i, -1)}
              style={[styles.iconButton, i === 0 && { opacity: 0.3 }]}
            >
              <Icon icon={ArrowUp01Icon} size={18} color={pin.text} strokeWidth={2} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Move ${room.name} down`}
              accessibilityState={{ disabled: i === rooms.length - 1 }}
              disabled={i === rooms.length - 1 || reorder.isPending}
              hitSlop={4}
              onPress={() => move(i, 1)}
              style={[styles.iconButton, i === rooms.length - 1 && { opacity: 0.3 }]}
            >
              <Icon icon={ArrowDown01Icon} size={18} color={pin.text} strokeWidth={2} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${room.name}`}
              disabled={remove.isPending || rooms.length <= 1}
              hitSlop={4}
              onPress={() =>
                confirmAction(`Delete “${room.name}”?`, "Its chat goes for everyone, and a live in it ends. This can't be undone.", "Delete room", () =>
                  remove.mutate(room.id, {
                    onSuccess: () => toast({ title: "Room deleted", tone: "success" }),
                    onError: (e) => toast({ title: "Couldn't delete it", detail: errorText(e), tone: "error" }),
                  }),
                )
              }
              style={[styles.iconButton, rooms.length <= 1 && { opacity: 0.3 }]}
            >
              <Icon icon={Delete02Icon} size={18} color="#FF6B5B" strokeWidth={1.9} />
            </Pressable>
          </View>
        ))}
      </View>
    </>
  );
}

/** Everyone in the foroom, with a menu per person. */
export function MembersSection({ forum }: { forum: Forum }) {
  const toast = useToast();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const members = useForumMembers(forum.id, q, true);
  const setMod = useSetModerator(forum.id);
  const remove = useRemoveMember(forum.id);
  const handOver = useHandOverForum(forum.id);
  const owner = forum.viewerRole === "owner";
  const list = members.data ?? [];

  const fail = (title: string) => (e: unknown) => toast({ title, detail: errorText(e), tone: "error" });

  function giveTo(m: ForumMember) {
    confirmAction(
      `Hand “${forum.name}” to ${m.displayName}?`,
      "They become the owner. You stay on as a moderator, and only they can undo it.",
      "Hand over",
      () =>
        handOver.mutate(m.id, {
          onSuccess: () => toast({ title: `${m.displayName} owns it now`, tone: "success" }),
          onError: fail("Couldn't hand it over"),
        }),
    );
  }

  function menu(m: ForumMember) {
    const options: Option[] = [{ label: "View profile", run: () => router.push({ pathname: "/person/[id]", params: { id: m.id, layers: "2" } }) }];
    const self = m.id === user?.id;
    // Moderators act on members; only the owner acts on moderators.
    const over = !self && m.role !== "owner" && (owner || m.role === "member");
    if (owner && !self && m.role !== "owner") {
      options.push(
        m.role === "moderator"
          ? { label: "Remove as moderator", run: () => setMod.mutate({ userId: m.id, on: false }, { onError: fail("Couldn't change that") }) }
          : { label: "Make moderator", run: () => setMod.mutate({ userId: m.id, on: true }, { onError: fail("Couldn't change that") }) },
        { label: "Hand over foroom", run: () => giveTo(m) },
      );
    }
    if (over) {
      options.push(
        {
          label: "Remove from foroom",
          destructive: true,
          run: () =>
            confirmAction(`Remove ${m.displayName}?`, "They leave the foroom. They can join again.", "Remove", () =>
              remove.mutate({ userId: m.id, ban: false }, { onError: fail("Couldn't remove them") }),
            ),
        },
        {
          label: "Ban from foroom",
          destructive: true,
          run: () =>
            confirmAction(`Ban ${m.displayName}?`, "They leave the foroom and can't join again until you lift the ban.", "Ban", () =>
              remove.mutate({ userId: m.id, ban: true }, { onError: fail("Couldn't ban them") }),
            ),
        },
      );
    }
    showMenu(m.displayName, options);
  }

  function pickOwner() {
    const mods = list.filter((m) => m.role === "moderator");
    if (!mods.length) {
      Alert.alert("Pick someone below", "Tap a member and choose “Hand over foroom”, or make someone a moderator first.");
      return;
    }
    showMenu("Hand the foroom to", mods.map((m) => ({ label: m.displayName, run: () => giveTo(m) })));
  }

  return (
    <>
      <Text style={styles.section}>members</Text>
      <Text style={styles.hint}>
        Tap someone to {owner ? "make them a moderator, hand the foroom over, " : ""}remove or ban them.
      </Text>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="search members"
        placeholderTextColor={pin.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardAppearance="dark"
        selectionColor={ORANGE}
        accessibilityLabel="Search members"
        style={styles.search}
      />
      <View style={styles.card}>
        {members.isPending ? (
          <ActivityIndicator color={pin.muted} style={{ padding: 18 }} />
        ) : list.length === 0 ? (
          <Text style={[styles.hint, { padding: 16 }]}>No members match.</Text>
        ) : (
          list.map((m, i) => (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${m.displayName}, ${ROLE_LABEL[m.role]}`}
              onPress={() => menu(m)}
              style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && { opacity: 0.7 }]}
            >
              <PinAvatar name={m.displayName} color={m.avatarColor} url={m.avatarUrl} size={38} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {m.displayName}
                  {m.id === user?.id ? " (you)" : ""}
                </Text>
                <Text numberOfLines={1} style={styles.rowDetail}>
                  @{m.handle}
                </Text>
              </View>
              {m.role !== "member" ? (
                <View style={[styles.rolePill, m.role === "owner" && { backgroundColor: ORANGE }]}>
                  <Text style={styles.roleText}>{ROLE_LABEL[m.role]}</Text>
                </View>
              ) : null}
            </Pressable>
          ))
        )}
      </View>
      {owner ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: handOver.isPending }}
          disabled={handOver.isPending}
          onPress={pickOwner}
          style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.8 }]}
        >
          {handOver.isPending ? <ActivityIndicator color={pin.text} /> : <Text style={styles.quietText}>hand over foroom</Text>}
        </Pressable>
      ) : null}
    </>
  );
}

/** People banned from the foroom, with a way to lift it. */
export function BannedList({ forumId }: { forumId: string }) {
  const toast = useToast();
  const bans = useForumBans(forumId, true);
  const unban = useUnban(forumId);
  const list = bans.data ?? [];
  if (!list.length) return null;
  return (
    <>
      <Text style={styles.section}>banned</Text>
      <View style={styles.card}>
        {list.map((b, i) => (
          <View key={b.id} style={[styles.row, i > 0 && styles.rule]}>
            <PinAvatar name={b.displayName} color={b.avatarColor} url={b.avatarUrl} size={38} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.rowTitle}>
                {b.displayName}
              </Text>
              <Text numberOfLines={1} style={styles.rowDetail}>
                @{b.handle}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Lift the ban on ${b.displayName}`}
              disabled={unban.isPending}
              onPress={() =>
                unban.mutate(b.id, {
                  onSuccess: () => toast({ title: `${b.displayName} can join again`, tone: "success" }),
                  onError: (e) => toast({ title: "Couldn't lift it", detail: errorText(e), tone: "error" }),
                })
              }
              style={({ pressed }) => [styles.pill, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.pillText}>unban</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </>
  );
}

/** Moderators reset the invite links: every link already shared stops working. */
export function InviteReset({ forumId }: { forumId: string }) {
  const toast = useToast();
  const reset = useResetInvites(forumId);
  return (
    <>
      <Text style={styles.section}>invite link</Text>
      <Text style={styles.hint}>If a link got somewhere it shouldn&apos;t, reset it. Every link shared so far stops working; sharing again makes a new one.</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: reset.isPending }}
        disabled={reset.isPending}
        onPress={() =>
          confirmAction("Reset the invite links?", "Every invite link to this foroom stops working.", "Reset", () =>
            reset.mutate(undefined, {
              onSuccess: () => toast({ title: "Invite links reset", tone: "success" }),
              onError: (e) => toast({ title: "Couldn't reset them", detail: errorText(e), tone: "error" }),
            }),
          )
        }
        style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.8 }]}
      >
        {reset.isPending ? <ActivityIndicator color={pin.text} /> : <Text style={styles.quietText}>reset invite link</Text>}
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  section: { ...smallLabel, fontSize: 16, lineHeight: 21, marginTop: 18, marginLeft: 2 },
  hint: { ...hint, marginLeft: 2 },
  card: { borderRadius: 18, borderCurve: "continuous", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#262626" },
  rowTitle,
  rowDetail,
  iconButton: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#1A1A1A" },
  search: { ...field },
  rolePill: { height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: "center", backgroundColor: "#262626" },
  roleText: { ...smallLabel, fontSize: 12, lineHeight: 15 },
  pill: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#1A1A1A", borderWidth: 1, borderColor: "#262626" },
  pillText: smallLabel,
  quiet: { height: BUTTON_HEIGHT, borderRadius: BUTTON_HEIGHT / 2, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#262626" },
  quietText: { ...smallLabel, fontSize: 16, lineHeight: 21 },
});
