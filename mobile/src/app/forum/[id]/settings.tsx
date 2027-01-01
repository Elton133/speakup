import { Cancel01Icon, CrownIcon, Radio01Icon, UserGroupIcon, Add01Icon } from "@hugeicons/core-free-icons";
import { BannedList, InviteReset, MembersSection, RoomsOrder } from "@/components/forum-manage";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { ChoiceRow } from "@/components/choice-row";
import { Icon } from "@/components/icon";
import { errorText, useToast } from "@/components/toast";
import { ROOM_SIZES, canModerate, useDeleteForum, useForum, useUpdateForum, type ForumSettings } from "@/api/forums";
import { FIELD_FILL, fieldInput } from "@/theme/field";
import { pin } from "@/theme/pin";
import { BUTTON_HEIGHT, buttonLabel, hint, sheetTitle, smallLabel } from "@/theme/type";

const ORANGE = "#EC5800";
const DEFAULTS: ForumSettings = { roomSize: 50, goLive: "members", openRooms: "moderators" };

/**
 * Foroom settings (owner and moderators): its name and description, how
 * many fit in a live, who can go live and who can open rooms. Each choice
 * saves as soon as it's tapped; the name and description save together.
 * Below: the rooms in order, the people (moderators, remove, ban, hand
 * over), who's banned, the invite link, and (owner) deleting the foroom.
 */
export default function ForumSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const forum = useForum(id);
  const update = useUpdateForum(id ?? "");
  const remove = useDeleteForum(id ?? "");
  const [name, setName] = useState<string | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  const f = forum.data;

  if (!f) return <View style={{ flex: 1, backgroundColor: pin.sheet }} />;

  const settings = { ...DEFAULTS, ...f.settings };
  const nameValue = name ?? f.name;
  const aboutValue = about ?? f.description;
  const dirty = nameValue.trim() !== f.name || aboutValue.trim() !== f.description;
  const nameOk = nameValue.trim().length >= 3;
  const allowed = canModerate(f);

  function set(change: Partial<ForumSettings>) {
    Haptics.selectionAsync().catch(() => undefined);
    update.mutate(
      { settings: change },
      { onError: (e) => toast({ title: "Couldn't change that", detail: errorText(e), tone: "error" }) },
    );
  }

  function save() {
    if (!dirty || !nameOk) return;
    update.mutate(
      { name: nameValue.trim(), description: aboutValue.trim() },
      {
        onSuccess: () => {
          setName(null);
          setAbout(null);
          toast({ title: "Saved", tone: "success" });
        },
        onError: (e) => toast({ title: "Couldn't save", detail: errorText(e), tone: "error" }),
      },
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: pin.sheet }}
      stickyHeaderIndices={[0]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
    >
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => router.back()} style={styles.close}>
          <Icon icon={Cancel01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View pointerEvents="none" style={styles.titleBox}>
          <Text accessibilityRole="header" style={styles.title}>
            foroom settings
          </Text>
        </View>
      </View>

      {!allowed ? (
        <Text style={[styles.hint, { textAlign: "center", marginTop: 20 }]}>Only the foroom&apos;s owner and moderators can change its settings.</Text>
      ) : (
        <View style={styles.body}>
          <Text style={styles.section}>about</Text>
          <View style={styles.card}>
            <TextInput
              value={nameValue}
              onChangeText={setName}
              placeholder="name"
              placeholderTextColor={pin.muted}
              maxLength={40}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              accessibilityLabel="Foroom name"
              style={styles.nameInput}
            />
            <View style={styles.rule} />
            <TextInput
              value={aboutValue}
              onChangeText={setAbout}
              placeholder="what it's about"
              placeholderTextColor={pin.muted}
              maxLength={160}
              multiline
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              accessibilityLabel="Foroom description"
              style={styles.aboutInput}
            />
          </View>
          {dirty ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !nameOk, busy: update.isPending }}
              disabled={!nameOk || update.isPending}
              onPress={save}
              style={({ pressed }) => [styles.save, !nameOk && { backgroundColor: "#1A1A1A" }, pressed && { opacity: 0.85 }]}
            >
              {update.isPending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.saveText, !nameOk && { color: pin.muted }]}>save</Text>}
            </Pressable>
          ) : null}

          <Text style={styles.section}>room size</Text>
          <Text style={styles.hint}>
            How many people can listen in a live here. When it fills up, people can ask for a seat and the host can make room.
          </Text>
          <View accessibilityRole="radiogroup" style={styles.sizes}>
            {ROOM_SIZES.map((n) => {
              const on = settings.roomSize === n;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityLabel={`${n} people`}
                  accessibilityState={{ checked: on }}
                  onPress={() => !on && set({ roomSize: n })}
                  style={[styles.size, on && styles.sizeOn]}
                >
                  <Text style={[styles.sizeText, on && { color: "#000000" }]}>{n}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.section}>who can go live</Text>
          <View style={styles.choices}>
            <ChoiceRow
              icon={UserGroupIcon}
              title="any member"
              detail="members can start a live in any room"
              selected={settings.goLive === "members"}
              onPress={() => settings.goLive !== "members" && set({ goLive: "members" })}
            />
            <ChoiceRow
              icon={CrownIcon}
              title="moderators only"
              detail="only you and your moderators go live"
              selected={settings.goLive === "moderators"}
              onPress={() => settings.goLive !== "moderators" && set({ goLive: "moderators" })}
            />
          </View>

          <Text style={styles.section}>who can open rooms</Text>
          <View style={styles.choices}>
            <ChoiceRow
              icon={CrownIcon}
              title="moderators only"
              detail="you and your moderators open rooms"
              selected={settings.openRooms === "moderators"}
              onPress={() => settings.openRooms !== "moderators" && set({ openRooms: "moderators" })}
            />
            <ChoiceRow
              icon={Add01Icon}
              title="any member"
              detail="members can open a room too"
              selected={settings.openRooms === "members"}
              onPress={() => settings.openRooms !== "members" && set({ openRooms: "members" })}
            />
          </View>
          <View style={styles.note}>
            <Icon icon={Radio01Icon} size={16} color={pin.muted} strokeWidth={1.8} />
            <Text style={[styles.hint, { flex: 1 }]}>A foroom can have up to 20 rooms. Changes apply to new lives; one that&apos;s on keeps its size until its host changes it.</Text>
          </View>

          <RoomsOrder forum={f} />
          <MembersSection forum={f} />
          <BannedList forumId={f.id} />
          <InviteReset forumId={f.id} />

          {f.viewerRole === "owner" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: remove.isPending }}
              disabled={remove.isPending}
              onPress={() =>
                Alert.alert(`Delete “${f.name}” for everyone?`, "Its rooms, chats and photos go for every member, and any live in it ends. This can't be undone.", [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete foroom",
                    style: "destructive",
                    onPress: () =>
                      remove.mutate(undefined, {
                        onSuccess: () => {
                          toast({ title: "Foroom deleted", tone: "success" });
                          router.dismissTo("/forums");
                        },
                        onError: (e) => toast({ title: "Couldn't delete it", detail: errorText(e), tone: "error" }),
                      }),
                  },
                ])
              }
              style={({ pressed }) => [styles.danger, pressed && { opacity: 0.7 }]}
            >
              {remove.isPending ? <ActivityIndicator color="#FF6B5B" /> : <Text style={styles.dangerText}>delete foroom</Text>}
            </Pressable>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // The title shares the close button's 42pt line, so the two sit level.
  head: { flexDirection: "row", alignItems: "center", height: 42, marginTop: 24, marginBottom: 10, paddingHorizontal: 20, backgroundColor: pin.sheet },
  close: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#262626", zIndex: 2 },
  titleBox: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, justifyContent: "center" },
  title: { ...sheetTitle, textAlign: "center" },
  body: { paddingHorizontal: 16, gap: 10 },
  section: { ...smallLabel, fontSize: 16, lineHeight: 21, marginTop: 18, marginLeft: 2 },
  hint: { ...hint, marginLeft: 2 },
  card: { borderRadius: 18, borderCurve: "continuous", backgroundColor: FIELD_FILL, overflow: "hidden" },
  nameInput: { ...fieldInput, minHeight: 50, paddingHorizontal: 16 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: "#262626", marginLeft: 16 },
  aboutInput: { ...fieldInput, minHeight: 90, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, textAlignVertical: "top" },
  save: { height: BUTTON_HEIGHT, borderRadius: BUTTON_HEIGHT / 2, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  saveText: buttonLabel,
  sizes: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 2 },
  size: { height: 38, minWidth: 58, paddingHorizontal: 14, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  sizeOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  sizeText: smallLabel,
  choices: { gap: 4 },
  note: { flexDirection: "row", gap: 8, marginTop: 14, paddingHorizontal: 2 },
  danger: { marginTop: 30, height: BUTTON_HEIGHT, borderRadius: BUTTON_HEIGHT / 2, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#5A2A22" },
  dangerText: { ...buttonLabel, color: "#FF6B5B" },
});
