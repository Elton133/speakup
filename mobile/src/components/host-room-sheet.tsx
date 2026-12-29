import { ArrowLeft01Icon, ArrowRight01Icon, CheckmarkCircle02Icon, GlobeIcon, LockIcon, PinIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useCreateChannel, type RoomPin } from "@/api/forums";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
type Access = "everyone" | "members";
const ACCESS: { key: Access; title: string; detail: string; icon: typeof GlobeIcon }[] = [
  { key: "everyone", title: "everyone", detail: "anyone can read along", icon: GlobeIcon },
  { key: "members", title: "members only", detail: "just this foroom's members", icon: LockIcon },
];

/**
 * Host a room (moderators): who it's for, a title, and an optional pinned
 * item (a host banner or a link). Opens the room when it's ready.
 */
export function HostRoomSheet({ forumId, visible, onClose }: { forumId: string; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const create = useCreateChannel(forumId);
  const [step, setStep] = useState<"main" | "type" | "pin">("main");
  const [access, setAccess] = useState<Access>("everyone");
  const [title, setTitle] = useState("");
  const [pinKind, setPinKind] = useState<"banner" | "link">("banner");
  const [pinText, setPinText] = useState("");
  const [pinUrl, setPinUrl] = useState("");
  const pinned: RoomPin | null =
    pinKind === "banner" ? (pinText.trim() ? { kind: "banner", text: pinText.trim(), url: null } : null) : pinUrl.trim() ? { kind: "link", text: pinText.trim(), url: normalizeUrl(pinUrl) } : null;
  const type = ACCESS.find((a) => a.key === access)!;
  const ready = title.trim().length > 0 && !create.isPending;

  function close() {
    onClose();
    setStep("main");
  }

  function open() {
    if (!ready) return;
    create.mutate(
      { name: title.trim(), access, pinned },
      {
        onSuccess: ({ channel }) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          close();
          setTitle("");
          setPinText("");
          setPinUrl("");
          router.push({ pathname: "/forum/[id]/channel/[channelId]", params: { id: forumId, channelId: channel.id } });
        },
        onError: (e) => toast({ title: "Couldn't open the room", detail: errorText(e), tone: "error" }),
      },
    );
  }

  const fade = reduced ? undefined : FadeIn.duration(180);
  const out = reduced ? undefined : FadeOut.duration(120);

  return (
    <PinSheet visible={visible} onClose={close} grabber>
      {step === "main" ? (
        <Animated.View key="main" entering={fade} exiting={out} style={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>
            host a room
          </Text>
          <Row icon={type.icon} title={type.title} detail={type.detail} onPress={() => setStep("type")} />
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="add a title"
            placeholderTextColor={pin.muted}
            maxLength={60}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            accessibilityLabel="Room title"
            style={styles.input}
          />
          <Row
            icon={PinIcon}
            title="pinned item"
            detail={pinned ? (pinned.kind === "banner" ? pinned.text : (pinned.url ?? "")) : "a host banner or a link (optional)"}
            onPress={() => setStep("pin")}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready, busy: create.isPending }}
            disabled={!ready}
            onPress={open}
            style={({ pressed }) => [styles.go, !ready && { backgroundColor: "#2A2A28" }, pressed && { opacity: 0.85 }]}
          >
            {create.isPending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.goText, !ready && { color: pin.muted }]}>open room</Text>}
          </Pressable>
        </Animated.View>
      ) : step === "type" ? (
        <Animated.View key="type" entering={fade} exiting={out} style={styles.body}>
          <Head title="who's it for?" onBack={() => setStep("main")} />
          {ACCESS.map((a) => {
            const on = a.key === access;
            return (
              <Pressable
                key={a.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setAccess(a.key);
                  setStep("main");
                }}
                style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.8 }]}
              >
                <Icon icon={a.icon} size={22} color={pin.text} strokeWidth={1.8} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{a.title}</Text>
                  <Text style={styles.rowDetail}>{a.detail}</Text>
                </View>
                {on ? <Icon icon={CheckmarkCircle02Icon} size={22} color={ORANGE} strokeWidth={1.8} /> : null}
              </Pressable>
            );
          })}
        </Animated.View>
      ) : (
        <Animated.View key="pin" entering={fade} exiting={out} style={styles.body}>
          <Head title="pinned item" onBack={() => setStep("main")} />
          <View style={styles.tabs}>
            {(["banner", "link"] as const).map((k) => (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: pinKind === k }} onPress={() => setPinKind(k)} style={[styles.tab, pinKind === k && styles.tabOn]}>
                <Text style={[styles.tabText, pinKind === k && { color: pin.text }]}>{k === "banner" ? "host banner" : "link"}</Text>
              </Pressable>
            ))}
          </View>
          {pinKind === "banner" ? (
            <TextInput
              value={pinText}
              onChangeText={setPinText}
              multiline
              maxLength={500}
              placeholder={"add a message, e.g.,\n\nRoom rules:\nbe kind to each other!"}
              placeholderTextColor={pin.muted}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              style={[styles.input, styles.banner]}
            />
          ) : (
            <>
              <TextInput
                value={pinUrl}
                onChangeText={setPinUrl}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="enter link URL"
                placeholderTextColor={pin.muted}
                keyboardAppearance="dark"
                selectionColor={ORANGE}
                style={styles.input}
              />
              <Text style={styles.hint}>You can pin a host banner or a link. Pinned links let people tap through to other sites.</Text>
            </>
          )}
          <Pressable accessibilityRole="button" onPress={() => setStep("main")} style={({ pressed }) => [styles.go, pressed && { opacity: 0.85 }]}>
            <Text style={styles.goText}>done</Text>
          </Pressable>
        </Animated.View>
      )}
    </PinSheet>
  );
}

function normalizeUrl(v: string) {
  const t = v.trim();
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

function Row({ icon, title, detail, onPress }: { icon: typeof GlobeIcon; title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${detail}`} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
      <Icon icon={icon} size={22} color={pin.text} strokeWidth={1.8} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text numberOfLines={1} style={styles.rowDetail}>
          {detail}
        </Text>
      </View>
      <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
    </Pressable>
  );
}

function Head({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.head}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={onBack} style={styles.back}>
        <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={1.8} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <View style={{ width: 40 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
  title: { color: pin.text, fontSize: 18, fontWeight: "800", textAlign: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A28" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, backgroundColor: "#262624", borderWidth: 1, borderColor: "#34342F" },
  rowOn: { borderColor: ORANGE },
  rowTitle: { color: pin.text, fontSize: 16, fontWeight: "700" },
  rowDetail: { color: pin.muted, fontSize: 13, marginTop: 2 },
  input: { minHeight: 56, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 18, backgroundColor: "#262624", color: pin.text, fontSize: 17, fontFamily: "GoogleSansFlex" },
  banner: { minHeight: 150, textAlignVertical: "top", fontSize: 15, lineHeight: 21 },
  tabs: { flexDirection: "row", gap: 8 },
  tab: { paddingHorizontal: 16, height: 38, borderRadius: 19, justifyContent: "center", borderWidth: 1, borderColor: "#3A3A36" },
  tabOn: { backgroundColor: "#3A3A36" },
  tabText: { color: pin.muted, fontSize: 15, fontWeight: "700" },
  hint: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  go: { height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, marginTop: 4 },
  goText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", lineHeight: 21 },
});
