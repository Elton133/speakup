import { SentIcon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { ReportSheet } from "@/components/report-sheet";
import { useLive } from "@/live/session";
import { field } from "@/theme/field";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * The live room's chat, as a sheet over the room. Lines are screened by the
 * server before anyone sees them; long-press one to report it.
 */
export default function LiveChatScreen() {
  const live = useLive();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  // KeyboardAvoidingView measures the sheet before iOS expands it for the
  // keyboard, so it leaves the field half hidden. The keyboard's live height
  // (the sheet's bottom is the screen's bottom) lifts it exactly.
  const keyboard = useAnimatedKeyboard();
  const bottomInset = insets.bottom;
  const lift = useAnimatedStyle(() => ({ paddingBottom: Math.max(0, keyboard.height.value - bottomInset) }));

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    const ok = await live.say(body);
    setSending(false);
    if (ok) setDraft("");
  }

  function lineMenu(id: string, mine: boolean) {
    if (mine) return;
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options: ["Report message", "Cancel"], destructiveButtonIndex: 0, cancelButtonIndex: 1, userInterfaceStyle: "dark" }, (i) => {
        if (i === 0) setReportId(id);
      });
    } else {
      Alert.alert("Message", undefined, [
        { text: "Report message", style: "destructive", onPress: () => setReportId(id) },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  }

  const myId = live.people.find((p) => p.me)?.id;
  const open = live.status === "live" && Boolean(live.room);

  return (
    // One wrapping view: a native sheet with a scroll view expects at most two
    // children, and with more it lays the list out wrong (an empty sheet).
    <View collapsable={false} style={styles.screen}>
    <Animated.View style={[{ flex: 1 }, lift]}>
      <ScrollView
        ref={scroll}
        // A sheet: iOS would otherwise inset the list as if it ran under a bar.
        contentInsetAdjustmentBehavior="never"
        style={{ flex: 1 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        onLayout={() => scroll.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 8, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Inside the list: a native sheet lays its scroll view over anything above it. */}
        <Text accessibilityRole="header" style={styles.title}>
          room chat
        </Text>
        {live.chat.length ? (
          live.chat.map((m) => (
            <Pressable
              key={m.id}
              accessibilityRole="text"
              accessibilityHint={m.author.id === myId ? undefined : "Long press to report"}
              onLongPress={() => lineMenu(m.id, m.author.id === myId)}
              delayLongPress={300}
              style={styles.line}
            >
              <PinAvatar name={m.author.displayName} color={m.author.avatarColor} url={m.author.avatarUrl} size={30} radius={10} />
              <Text style={styles.lineText}>
                <Text style={styles.lineName}>{m.author.id === myId ? "you" : m.author.displayName} </Text>
                {m.body}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={styles.empty}>no messages yet. say hi to the room 👋</Text>
        )}
      </ScrollView>

      <View style={[styles.inputRow, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={open ? "send chat" : "the room has ended"}
          editable={open}
          placeholderTextColor={pin.muted}
          maxLength={300}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          returnKeyType="send"
          onSubmitEditing={send}
          accessibilityLabel="Chat message"
          style={[styles.input]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !draft.trim() || sending }}
          disabled={!draft.trim() || sending}
          onPress={send}
          style={[styles.send, { backgroundColor: draft.trim() ? "#FFFFFF" : "#121212" }]}
        >
          <Icon icon={SentIcon} size={20} color={draft.trim() ? "#000000" : pin.muted} strokeWidth={1.9} />
        </Pressable>
      </View>
    </Animated.View>
      <ReportSheet post={null} target={reportId ? { type: "live_message", id: reportId, noun: "message" } : null} visible={Boolean(reportId)} onClose={() => setReportId(null)} />
      {!open ? (
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.closed}>
          <Text style={styles.closedText}>close</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0B0B0B" },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 20, lineHeight: 26, textAlign: "center", paddingTop: 14 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  lineText: { flex: 1, color: "#E5E5E5", fontSize: 15, lineHeight: 20, paddingTop: 4 },
  lineName: { color: pin.text, fontWeight: "800" },
  empty: { color: pin.muted, fontSize: 15, textAlign: "center", marginTop: 24 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#262626" },
  input: { ...field, flex: 1 },
  send: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#262626" },
  closed: { position: "absolute", top: 18, right: 18 },
  closedText: { color: pin.muted, fontFamily: "TitanOne", fontSize: 15 },
});
