import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";
import { useHandleSuggestions } from "@/components/handle-suggestions";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { api } from "@/lib/api-client";
import { field, fieldBox, fieldInput } from "@/theme/field";
import { pin } from "@/theme/pin";
import { BUTTON_HEIGHT, buttonLabel, hint } from "@/theme/type";

const ORANGE = "#EC5800";
const HANDLE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/;
const laterKey = (userId: string) => `forooms.namePrompt.later.${userId}`;

/**
 * Once, for accounts still called "Friend": Apple or Google shared no name at
 * sign-up and, before the setup step asked, we never did. Pick a name (and,
 * if you like, a username other than the one we made up — that first pick
 * doesn't start the username cooldown). "Later" hides it on this phone for
 * good; Edit profile still works any time.
 */
export function NamePrompt() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const needsName = Boolean(user?.needsName);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [typedHandle, setTypedHandle] = useState("");
  const [handleEdited, setHandleEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const names = useHandleSuggestions(name, handleEdited ? typedHandle : "");
  const current = user?.handle ?? "";
  const handle = handleEdited ? typedHandle : current;
  const changed = handle.toLowerCase() !== current.toLowerCase();

  // Shown a moment after the app opens, unless they said "later" on this phone.
  useEffect(() => {
    if (!needsName || !user) return;
    let live = true;
    AsyncStorage.getItem(laterKey(user.id))
      .then((later) => {
        if (live && !later) setTimeout(() => live && setOpen(true), 1200);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [needsName, user]);

  if (!needsName || !user) return null;

  function later() {
    setOpen(false);
    void AsyncStorage.setItem(laterKey(user!.id), "1").catch(() => undefined);
  }

  async function save() {
    const n = name.trim();
    if (!n || n === "Friend") return setProblem("Add your name.");
    if (changed && (handle.length < 3 || !HANDLE_RE.test(handle) || handle.includes("__"))) {
      return setProblem("Usernames are at least 3 letters, numbers or underscores.");
    }
    if (changed && names.available === false) return setProblem("That username is taken. Try another.");
    setSaving(true);
    setProblem(null);
    try {
      await api("/users/me", { method: "PATCH", data: { displayName: n, ...(changed ? { handle } : {}) } });
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      toast({ title: `Nice to meet you, ${n.split(" ")[0]}`, tone: "success" });
      setOpen(false);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PinSheet visible={open} onClose={later} grabber round title="what should we call you?">
      <View style={styles.body}>
        <Text style={hint}>You signed up without a name, so people see you as &quot;Friend&quot;. Add yours so they know who you are.</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="your name"
          placeholderTextColor={pin.muted}
          maxLength={40}
          autoFocus
          textContentType="name"
          autoComplete="name"
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          accessibilityLabel="Your name"
          style={field}
        />
        <View style={fieldBox}>
          <Text style={{ color: pin.muted, fontSize: 17 }}>@</Text>
          <TextInput
            value={handle}
            onChangeText={(v) => {
              setHandleEdited(true);
              setTypedHandle(v.replace(/^@/, "").replace(/\s/g, ""));
            }}
            placeholder="username"
            placeholderTextColor={pin.muted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={24}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            accessibilityLabel="Username"
            style={fieldInput}
          />
        </View>
        {changed && handle.length >= 3 && !names.checking && names.available === false ? (
          <Text style={[hint, { color: "#FF8A9A" }]}>That one&apos;s taken. Try one of these:</Text>
        ) : (
          <Text style={hint}>Keep @{current} or pick your own — this first change is free.</Text>
        )}
        {names.suggestions.length ? (
          <View style={styles.suggestions}>
            {names.suggestions.slice(0, 4).map((s) => (
              <Pressable
                key={s}
                accessibilityRole="button"
                accessibilityLabel={`Use @${s}`}
                onPress={() => {
                  setHandleEdited(true);
                  setTypedHandle(s);
                }}
                style={({ pressed }) => [styles.suggestion, s === handle && styles.suggestionOn, pressed && { opacity: 0.7 }]}
              >
                <Text style={[styles.suggestionLabel, s === handle && { color: "#000000" }]}>@{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {problem ? <Text style={[hint, { color: "#FF6B5B" }]}>{problem}</Text> : null}
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={save}
          style={({ pressed }) => [styles.save, (pressed || saving) && { opacity: 0.8 }]}
        >
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={buttonLabel}>save</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={later} style={{ alignItems: "center", padding: 6 }}>
          <Text style={{ color: pin.muted, fontSize: 15 }}>Later</Text>
        </Pressable>
      </View>
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 23, paddingTop: 8, gap: 12 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  suggestion: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  suggestionOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  suggestionLabel: { color: "#D8D8D8", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  save: { height: BUTTON_HEIGHT, borderRadius: BUTTON_HEIGHT / 2, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, marginTop: 4 },
});
