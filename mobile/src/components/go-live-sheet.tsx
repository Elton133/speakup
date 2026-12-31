import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { PinSheet } from "@/components/pin-sheet";
import { TOPICS } from "@/data/topics";
import { useLive } from "@/live/session";
import { LIVE_CAPACITIES, type LivePlace } from "@/api/live";
import { useForum } from "@/api/forums";
import { field } from "@/theme/field";
import { pin } from "@/theme/pin";
import { buttonLabel, hint, smallLabel } from "@/theme/type";

const ORANGE = "#EC5800";

/**
 * Go live: a title, an optional topic, how many people fit, and you're on
 * stage. You land in the room as its host, muted until you tap the mic. A
 * circle's live is private to the circle and always fits all of it.
 */
export function GoLiveSheet({ visible, onClose, place }: { visible: boolean; onClose: () => void; place?: LivePlace }) {
  const live = useLive();
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  // Null until the host picks: a foroom's lives start at the size its
  // moderators set.
  const [picked, setCapacity] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const inCircle = place && "circleId" in place ? place : null;
  const inForum = place && "forumId" in place ? place : null;
  const forum = useForum(inForum?.forumId);
  const capacity = picked ?? forum.data?.settings?.roomSize ?? 50;
  const ready = title.trim().length >= 3 && !busy;

  async function go() {
    if (!ready) return;
    setBusy(true);
    const id = await live.start({
      title: title.trim(),
      topic,
      ...(inForum ? { forumId: inForum.forumId, channelId: inForum.channelId } : {}),
      ...(inCircle ? { circleId: inCircle.circleId } : { capacity }),
    });
    setBusy(false);
    if (!id) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    onClose();
    setTitle("");
    setTopic(null);
    setCapacity(null);
    router.push({ pathname: "/live/[id]", params: { id } });
  }

  return (
    <PinSheet visible={visible} onClose={onClose} grabber round title="go live">
      {live.supported ? (
        <View style={styles.body}>
          <Text style={styles.lead}>
            {inCircle ? (
              <>
                Go live just for <Text style={styles.place}>{inCircle.circleName}</Text>. Only the circle can see it and listen in, and everyone in it hears you&apos;re on.
              </>
            ) : inForum ? (
              <>
                Go live in <Text style={styles.place}>#{inForum.roomName}</Text> · {inForum.forumName}. Anyone can listen in, and you invite them up to talk.
              </>
            ) : (
              "Start a live audio room. People can listen in, and you invite them up to talk."
            )}
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="what are we talking about?"
            placeholderTextColor={pin.muted}
            maxLength={80}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            returnKeyType="go"
            onSubmitEditing={go}
            accessibilityLabel="Room title"
            style={styles.input}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.topics}>
            {TOPICS.map((t) => {
              const on = topic === t;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => undefined);
                    setTopic(on ? null : t);
                  }}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipText, on && { color: "#000000" }]}>{t.toLowerCase()}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {inCircle ? null : (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>how many can join</Text>
              <View accessibilityRole="radiogroup" style={styles.sizes}>
                {LIVE_CAPACITIES.map((n) => {
                  const on = capacity === n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="radio"
                      accessibilityLabel={`${n} people`}
                      accessibilityState={{ checked: on }}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => undefined);
                        setCapacity(n);
                      }}
                      style={[styles.chip, styles.size, on && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, on && { color: "#000000" }]}>{n}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.hint}>when it fills up, people can ask for a seat and you can make the room bigger.</Text>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready, busy }}
            disabled={!ready}
            onPress={go}
            style={({ pressed }) => [styles.go, ready ? styles.goOn : styles.goOff, pressed && { opacity: 0.85 }]}
          >
            {busy ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <View style={styles.goRow}>
                <View style={[styles.dot, !ready && { backgroundColor: pin.muted }]} />
                <Text style={[styles.goText, !ready && { color: pin.muted }]}>go live</Text>
              </View>
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.body}>
          <Text style={styles.lead}>Live rooms need the newest version of Forooms. Update the app from the App Store or Play Store to go live.</Text>
        </View>
      )}
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 23, paddingTop: 8, paddingBottom: 24, gap: 14 },
  lead: { color: pin.muted, fontSize: 15, lineHeight: 21 },
  place: { color: pin.text, fontFamily: "TitanOne" },
  input: { ...field },
  topics: { gap: 8 },
  label: smallLabel,
  sizes: { flexDirection: "row", gap: 8 },
  size: { flex: 1, paddingHorizontal: 0, alignItems: "center" },
  hint,
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  chipOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  chipText: smallLabel,
  go: { height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", marginTop: 4 },
  goOn: { backgroundColor: "#FFFFFF" },
  goOff: { backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  goRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: ORANGE },
  goText: { ...buttonLabel, color: "#000000" },
});
