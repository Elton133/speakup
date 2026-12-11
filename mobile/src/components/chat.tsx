import { CircleArrowUp01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInUp } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { relativeTime } from "@/lib/format";
import type { ApiAuthor } from "@/api/types";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export type ChatLine = { id: string; body: string; createdAt: string; mine: boolean; author?: ApiAuthor | null; held?: boolean };

/**
 * A chat: newest at the bottom, bubbles on the right for you, a composer
 * that rides the keyboard. Shared by Rooms (1:1) and Circles (groups).
 * `showNames` labels other people's bubbles, for groups.
 */
export function Chat({
  lines,
  onSend,
  sending,
  placeholder,
  showNames = false,
  onEndReached,
  note,
  header,
}: {
  lines: ChatLine[];
  onSend: (body: string) => void;
  sending: boolean;
  placeholder: string;
  showNames?: boolean;
  onEndReached?: () => void;
  note?: string | null;
  header?: React.ReactElement;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const send = () => {
    const body = draft.trim();
    if (!body || sending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onSend(body);
    setDraft("");
  };
  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <FlatList
        data={lines}
        inverted
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}
        onEndReached={onEndReached}
        ListFooterComponent={header}
        renderItem={({ item }) => (
          <Animated.View entering={FadeInUp.duration(220)} style={[styles.row, item.mine && { justifyContent: "flex-end" }]}>
            {!item.mine && showNames && item.author ? (
              <PinAvatar name={item.author.displayName} color={item.author.avatarColor} url={item.author.avatarUrl} size={28} />
            ) : null}
            <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs, item.held && { opacity: 0.55 }]}>
              {!item.mine && showNames && item.author ? <Text style={styles.name}>{item.author.displayName}</Text> : null}
              <Text style={[styles.body, item.mine && { color: "#fff" }]}>{item.body}</Text>
              <Text style={[styles.time, item.mine && { color: "rgba(255,255,255,0.75)" }]}>
                {item.held ? "Being checked" : relativeTime(item.createdAt)}
              </Text>
            </View>
          </Animated.View>
        )}
      />
      {note ? <Text style={styles.note}>{note}</Text> : null}
      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={pin.muted}
          multiline
          maxLength={2000}
          style={styles.input}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!draft.trim() || sending} onPress={send} hitSlop={8}>
          <Icon icon={CircleArrowUp01Icon} size={34} color={draft.trim() ? ORANGE : pin.hairline} strokeWidth={1.6} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  bubble: { maxWidth: "78%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderCurve: "continuous", gap: 2 },
  mine: { backgroundColor: ORANGE, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: pin.fill, borderBottomLeftRadius: 6 },
  name: { color: pin.muted, fontSize: 12, fontWeight: "600" },
  body: { color: pin.text, fontSize: 16, lineHeight: 21 },
  time: { color: pin.muted, fontSize: 11, alignSelf: "flex-end" },
  note: { color: pin.muted, fontSize: 13, textAlign: "center", paddingHorizontal: 16, paddingBottom: 6 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 14, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: pin.hairline, backgroundColor: pin.bg },
  input: { flex: 1, minHeight: 42, maxHeight: 120, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, borderRadius: 21, backgroundColor: pin.fill, color: pin.text, fontSize: 16 },
});
