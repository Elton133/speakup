import { ArrowLeft01Icon, ArrowUp02Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useState, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn, ZoomOut, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import type { ApiAuthor } from "@/api/types";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const BUBBLE_THEIRS = "#1F1F1D";
/** Messages from one person closer together than this read as one burst. */
const GROUP_GAP_MS = 4 * 60_000;

export type ChatLine = { id: string; body: string; createdAt: string; mine: boolean; author?: ApiAuthor | null; held?: boolean };

/* ------------------------------------------------------------ header ---- */

/**
 * The bar above a chat: back, who it's with (photo, name, a quiet second
 * line), and an optional action. Tapping the person opens their profile.
 */
export function ChatHeader({
  title,
  subtitle,
  avatar,
  onPressTitle,
  right,
}: {
  title: string;
  subtitle?: string;
  avatar?: ReactNode;
  onPressTitle?: () => void;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12} onPress={() => goBack()} style={styles.headerBack}>
        <Icon icon={ArrowLeft01Icon} size={26} color={pin.text} strokeWidth={1.6} />
      </Pressable>
      <Pressable
        accessibilityRole={onPressTitle ? "button" : "header"}
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        disabled={!onPressTitle}
        onPress={onPressTitle}
        style={({ pressed }) => [styles.headerWho, pressed && { opacity: 0.7 }]}
      >
        {avatar}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={styles.headerSub}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

/* -------------------------------------------------------------- time ---- */

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today", "Yesterday", "Monday", or "Mon, 23 Dec" (with the year if it isn't this one). */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 6) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function senderOf(line: ChatLine) {
  return line.mine ? "me" : (line.author?.id ?? "them");
}

/* -------------------------------------------------------------- chat ---- */

/**
 * A chat: newest at the bottom, your bubbles on the right. Messages from one
 * person in a burst sit close together with one tail, one time and (in
 * groups) one name and photo. Days are labelled. Only messages that arrive
 * while you're looking animate in. Shared by Rooms (1:1) and Circles.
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
  loading = false,
  empty,
  starters,
}: {
  lines: ChatLine[];
  onSend: (body: string) => void;
  sending: boolean;
  placeholder: string;
  showNames?: boolean;
  onEndReached?: () => void;
  note?: string | null;
  header?: ReactElement;
  loading?: boolean;
  /** Shown instead of the list while the chat has no messages. */
  empty?: ReactNode;
  /** One-tap openers, offered while the chat is empty. */
  starters?: string[];
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [draft, setDraft] = useState("");
  // Everything sent before the chat opened is history: only messages that
  // arrive while you're here get the entrance animation. (A little slack for
  // the gap between this phone's clock and the server's.)
  const [openedAt] = useState(() => Date.now() - 5000);

  const send = (text = draft) => {
    const body = text.trim();
    if (!body || sending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onSend(body);
    setDraft("");
  };
  const ready = draft.trim().length > 0 && !sending;

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={pin.muted} />
        </View>
      ) : lines.length === 0 ? (
        <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {empty}
        </ScrollView>
      ) : (
        <FlatList
          data={lines}
          inverted
          keyExtractor={(l) => l.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 14 }}
          onEndReached={onEndReached}
          ListFooterComponent={header}
          renderItem={({ item, index }) => {
            // The list is newest-first: index - 1 is newer, index + 1 older.
            const newer = lines[index - 1];
            const older = lines[index + 1];
            const t = new Date(item.createdAt).getTime();
            const newDay = !older || !sameDay(new Date(older.createdAt), new Date(item.createdAt));
            const joinsOlder = !!older && !newDay && senderOf(older) === senderOf(item) && t - new Date(older.createdAt).getTime() < GROUP_GAP_MS;
            const joinsNewer =
              !!newer && senderOf(newer) === senderOf(item) && sameDay(new Date(newer.createdAt), new Date(item.createdAt)) && new Date(newer.createdAt).getTime() - t < GROUP_GAP_MS;
            const fresh = !reduced && t > openedAt;
            const theirs = !item.mine;
            return (
              <Animated.View entering={fresh ? FadeInDown.springify().damping(18).stiffness(220) : undefined}>
                {newDay ? (
                  <View style={styles.day}>
                    <Text style={styles.dayLabel}>{dayLabel(item.createdAt)}</Text>
                  </View>
                ) : null}
                <View style={[styles.row, item.mine && { justifyContent: "flex-end" }, { marginTop: joinsOlder ? 2 : 10 }]}>
                  {theirs && showNames ? (
                    <View style={styles.avatarSlot}>
                      {!joinsNewer && item.author ? (
                        <PinAvatar name={item.author.displayName} color={item.author.avatarColor} url={item.author.avatarUrl} size={28} />
                      ) : null}
                    </View>
                  ) : null}
                  <View
                    style={[
                      styles.bubble,
                      item.mine ? styles.mine : styles.theirs,
                      // Corners that touch a neighbour in the same burst stay tight.
                      item.mine
                        ? { borderTopRightRadius: joinsOlder ? 6 : 20, borderBottomRightRadius: joinsNewer ? 6 : 20 }
                        : { borderTopLeftRadius: joinsOlder ? 6 : 20, borderBottomLeftRadius: joinsNewer ? 6 : 20 },
                      item.held && { opacity: 0.6 },
                    ]}
                  >
                    {theirs && showNames && !joinsOlder && item.author ? (
                      <Text numberOfLines={1} style={styles.name}>
                        {item.author.displayName}
                      </Text>
                    ) : null}
                    <Text selectable style={[styles.body, item.mine && { color: "#FFFFFF" }]}>
                      {item.body}
                    </Text>
                  </View>
                </View>
                {item.held || !joinsNewer ? (
                  <View style={[styles.meta, item.mine ? { alignSelf: "flex-end" } : { marginLeft: showNames ? 44 : 6 }]}>
                    {item.held ? <Icon icon={Clock01Icon} size={12} color={pin.muted} strokeWidth={1.8} /> : null}
                    <Text style={styles.time}>{item.held ? "Being checked" : clock(item.createdAt)}</Text>
                  </View>
                ) : null}
              </Animated.View>
            );
          }}
        />
      )}

      {note ? <Text style={styles.note}>{note}</Text> : null}

      {!loading && lines.length === 0 && starters?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.starters}>
          {starters.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={`Send: ${s}`}
              onPress={() => send(s)}
              style={({ pressed }) => [styles.starter, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.starterLabel}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.inputWrap}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={placeholder}
            placeholderTextColor={pin.muted}
            multiline
            maxLength={2000}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            accessibilityLabel={placeholder}
            style={styles.input}
          />
          {ready ? (
            <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(14)} exiting={reduced ? undefined : ZoomOut.duration(120)}>
              <Pressable accessibilityRole="button" accessibilityLabel="Send" hitSlop={8} onPress={() => send()} style={styles.send}>
                <Icon icon={ArrowUp02Icon} size={20} color="#FFFFFF" strokeWidth={2.2} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** The start of a chat: a big photo, a line of welcome and a nudge. */
export function ChatIntro({ avatar, title, detail }: { avatar: ReactNode; title: string; detail: string }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(400)} style={styles.intro}>
      {avatar}
      <Text style={styles.introTitle}>{title}</Text>
      <Text style={styles.introDetail}>{detail}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2A2A27",
    backgroundColor: pin.bg,
  },
  headerBack: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  headerWho: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  headerTitle: { color: pin.text, fontSize: 17, fontWeight: "700" },
  headerSub: { color: pin.muted, fontSize: 13, marginTop: 1 },
  headerRight: { minWidth: 40, alignItems: "flex-end", paddingRight: 8 },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  day: { alignItems: "center", marginTop: 18, marginBottom: 6 },
  dayLabel: { color: pin.muted, fontSize: 12, fontWeight: "600", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, backgroundColor: "#1A1A18", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  avatarSlot: { width: 28 },
  bubble: { maxWidth: "78%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderCurve: "continuous", gap: 2 },
  mine: { backgroundColor: ORANGE },
  theirs: { backgroundColor: BUBBLE_THEIRS },
  name: { color: "#FFB48A", fontSize: 12, fontWeight: "700" },
  body: { color: pin.text, fontSize: 16, lineHeight: 22 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, marginHorizontal: 6 },
  time: { color: pin.muted, fontSize: 11 },
  note: { color: pin.muted, fontSize: 13, textAlign: "center", paddingHorizontal: 16, paddingBottom: 6 },
  starters: { gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  starter: { height: 38, paddingHorizontal: 16, justifyContent: "center", borderRadius: 19, borderWidth: 1.5, borderColor: "rgba(236,88,0,0.5)", backgroundColor: "rgba(236,88,0,0.1)" },
  starterLabel: { color: "#FFB48A", fontSize: 15, fontWeight: "600" },
  composer: { paddingHorizontal: 12, paddingTop: 8, backgroundColor: pin.bg },
  inputWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    minHeight: 46,
    paddingLeft: 16,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 23,
    borderCurve: "continuous",
    backgroundColor: "#1C1C1A",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#34342F",
  },
  input: { flex: 1, maxHeight: 120, paddingTop: 7, paddingBottom: 7, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  intro: { alignItems: "center", gap: 10, maxWidth: 300 },
  introTitle: { color: pin.text, fontSize: 20, fontWeight: "700", textAlign: "center", marginTop: 8 },
  introDetail: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
});
