import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ageGroupFromBirthYear } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { AuthField } from "@/components/auth-field";
import { YearWheel } from "@/components/year-wheel";
import { BrandMark } from "@/components/brand-mark";
import { useHandleSuggestions } from "@/components/handle-suggestions";
import { api } from "@/lib/api-client";
import { errorText } from "@/components/toast";
import { pin } from "@/theme/pin";
import { BUTTON_HEIGHT, buttonLabel } from "@/theme/type";

const ORANGE = "#EC5800";
/** The stand-in the server uses when Apple or Google shares no name. */
const NO_NAME = "Friend";
const HANDLE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/;

/**
 * Shown once, to accounts made with Apple or Google: they arrive without an
 * age, and often without a name (Apple only shares it the first time, if at
 * all). Like email sign-up's profile step, they pick their name and
 * username here, then the year, which decides the kids, teens or full
 * experience and can only be set once.
 */
export default function AgeScreen() {
  const insets = useSafeAreaInsets();
  const { user, refreshUser, signOut } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName && user.displayName !== NO_NAME ? user.displayName : "");
  // The username the server made up stays until they type or pick their own.
  const [typedHandle, setTypedHandle] = useState("");
  const [handleEdited, setHandleEdited] = useState(false);
  const names = useHandleSuggestions(displayName, handleEdited ? typedHandle : "");
  const current = user?.handle ?? "";
  const handle = handleEdited ? typedHandle : (names.suggestions[0] ?? current);
  // Their own (made-up) username is "taken" by them, so it counts as free.
  const mine = handle.toLowerCase() === current.toLowerCase();
  const available = mine ? true : handleEdited ? names.available : names.suggestions.length ? true : undefined;
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [parentEmail, setParentEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isKid = birthYear !== null && ageGroupFromBirthYear(birthYear) === "kids";

  async function save() {
    if (!displayName.trim()) return setError("Add your name.");
    if (handle.length < 3 || !HANDLE_RE.test(handle) || handle.includes("__")) {
      return setError("Pick a username: at least 3 letters, numbers or underscores.");
    }
    if (available === false) return setError("That username is taken. Try another.");
    if (birthYear === null) return setError("Scroll or tap to choose your year.");
    if (isKid && !parentEmail.trim()) return setError("A parent or guardian's email is needed.");
    setSaving(true);
    setError(null);
    try {
      await api("/users/me/age", {
        method: "PUT",
        data: {
          birthYear,
          displayName: displayName.trim(),
          handle,
          ...(isKid ? { parentEmail: parentEmail.trim() } : {}),
        },
      });
      await refreshUser();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32, gap: 20 }}
      >
        <BrandMark size={36} />
        <View style={{ gap: 8 }}>
          <Text style={styles.title}>set up your profile</Text>
          <Text style={styles.lead}>Your name and username are how people find you. You can change them later in your profile.</Text>
        </View>

        <AuthField
          label="What's your name?"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Your name"
          maxLength={40}
          textContentType="name"
          autoComplete="name"
        />

        <View style={{ gap: 7 }}>
          <Text style={styles.label}>Username</Text>
          <View style={styles.handleRow}>
            <Text style={{ color: pin.muted, fontSize: 17 }}>@</Text>
            <AppTextInput
              value={handle}
              onChangeText={(v) => {
                setHandleEdited(true);
                setTypedHandle(v.replace(/^@/, "").replace(/\s/g, ""));
              }}
              placeholder="username"
              placeholderTextColor="#8B8B8B"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              accessibilityLabel="Username"
              style={styles.handleInput}
            />
          </View>
          {handle.length >= 3 && !names.checking && available === true ? (
            <Text style={[styles.hint, { color: "#5BD38A" }]}>@{handle} is yours if you want it.</Text>
          ) : handle.length >= 3 && !names.checking && available === false ? (
            <Text style={[styles.hint, { color: "#FF8A9A" }]}>That one&apos;s taken. Try one of these:</Text>
          ) : (
            <Text style={styles.hint}>Letters, numbers and underscores.</Text>
          )}
          {names.suggestions.length ? (
            <View style={styles.suggestions}>
              {names.suggestions.map((s) => (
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
        </View>

        <View style={{ gap: 8 }}>
          <Text style={styles.label}>When were you born?</Text>
          <Text style={styles.hint}>Just the year. It sets up the right space for you, isn&apos;t shown publicly, and can only be set once.</Text>
        </View>
        <YearWheel value={birthYear} onChange={setBirthYear} />

        {isKid ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.lead}>You&apos;ll need a grown-up to say yes. We&apos;ll email them a link.</Text>
            <AuthField
              label="Parent or guardian's email"
              value={parentEmail}
              onChangeText={setParentEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="off"
            />
          </View>
        ) : null}

        {error ? <Text style={{ color: "#FF6B6B", fontSize: 15 }}>{error}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={save}
          style={({ pressed }) => [styles.go, (pressed || saving) && { opacity: 0.8 }]}
        >
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={buttonLabel}>continue</Text>}
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => signOut()} style={{ alignItems: "center", padding: 8 }}>
          <Text style={{ color: pin.muted, fontSize: 15 }}>Use a different account</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 28, lineHeight: 34 },
  lead: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  label: { color: pin.text, fontSize: 13, fontWeight: "500", marginLeft: 6 },
  hint: { color: "#A8A8A8", fontSize: 14, lineHeight: 19, marginLeft: 6 },
  handleRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  handleInput: { flex: 1, color: pin.text, fontSize: 17, paddingVertical: 12, marginLeft: 2 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginLeft: 4 },
  suggestion: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  suggestionOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  suggestionLabel: { color: "#D8D8D8", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  go: { height: BUTTON_HEIGHT, borderRadius: BUTTON_HEIGHT / 2, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, marginTop: 4 },
});
