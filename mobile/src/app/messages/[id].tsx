import { AudioWaveformIcon, Image01Icon, CircleArrowUp01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { people } from "@/data/mock-social";
import { useToast } from "@/components/toast";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

const initialMessages = [
  {
    id: "1",
    mine: false,
    text: "That question stayed with me. Thank you for putting it into words.",
  },
  {
    id: "2",
    mine: true,
    text: "I’m glad it met you at the right time. I’m still sitting with it too.",
  },
];

export default function ConversationScreen() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = people.find((item) => item.id === id) ?? people[0];
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const hasDraft = Boolean(draft.trim());

  function send() {
    const text = draft.trim();
    if (!text) return;
    setMessages((items) => [...items, { id: String(Date.now()), mine: true, text }]);
    setDraft("");
    Haptics.selectionAsync();
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: pin.bg }}
      behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined}
    >
      <PinHeader title={person.name} />
      <ScrollView keyboardDismissMode="interactive" contentContainerStyle={styles.thread}>
        <View style={styles.intro}>
          <PinAvatar name={person.name} color={person.color} size={64} />
          <Text style={styles.introName}>{person.name}</Text>
          <Text style={styles.introHandle}>@{person.handle}</Text>
        </View>
        {messages.map((message) => (
          <Pressable
            key={message.id}
            onLongPress={() =>
              Alert.alert("Message", "React or reply to this message.", [
                { text: "React" },
                { text: "Reply" },
                { text: "Cancel", style: "cancel" },
              ])
            }
            style={[
              styles.bubble,
              message.mine
                ? { alignSelf: "flex-end", backgroundColor: ORANGE, borderBottomRightRadius: 6 }
                : { alignSelf: "flex-start", backgroundColor: pin.fill, borderBottomLeftRadius: 6 },
            ]}
          >
            <Text style={styles.bubbleText}>{message.text}</Text>
          </Pressable>
        ))}
        <Text style={styles.receipt}>Read · just now</Text>
      </ScrollView>

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          onPress={() => toast({ title: "Photo sharing is not ready yet." })}
          style={styles.square}
        >
          <Icon icon={Image01Icon} size={22} color={pin.text} strokeWidth={1.6} />
        </Pressable>
        <View style={styles.input}>
          <TextInput
            multiline
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message…"
            placeholderTextColor={pin.muted}
            autoCapitalize="sentences"
            accessibilityLabel="Write a message"
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={styles.inputText}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hasDraft ? "Send" : "Record a voice note"}
            hitSlop={8}
            onPress={
              hasDraft
                ? send
                : () =>
                    Alert.alert(
                      "Voice note",
                      "Hold-to-record will connect to the new messaging backend later.",
                    )
            }
            style={styles.send}
          >
            <Icon
              icon={hasDraft ? CircleArrowUp01Icon : AudioWaveformIcon}
              size={22}
              color={hasDraft ? ORANGE : pin.text}
              strokeWidth={1.8}
            />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  thread: {
    flexGrow: 1,
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  intro: { alignItems: "center", gap: 2, paddingBottom: 24 },
  introName: { color: pin.text, fontSize: 17, fontWeight: "600", marginTop: 10 },
  introHandle: { color: pin.muted, fontSize: 13 },
  bubble: {
    maxWidth: "80%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderCurve: "continuous",
  },
  bubbleText: { color: pin.text, fontSize: 16, lineHeight: 21 },
  receipt: { alignSelf: "flex-end", color: pin.muted, fontSize: 12 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#3A3A36",
  },
  square: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  input: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 12,
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  inputText: {
    flex: 1,
    maxHeight: 110,
    paddingTop: 11,
    paddingBottom: 11,
    paddingHorizontal: 0,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
  },
  send: { height: 41, justifyContent: "center" },
});
