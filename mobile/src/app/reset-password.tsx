import { Link, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { AuthField } from "@/components/auth-field";
import { PressableScale } from "@/components/pressable-scale";
import { useAuth } from "@/auth/auth-context";
import { ApiError } from "@/lib/api-client";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** Mirrors the server rule. Both must agree or the field lies about what passes. */
const MIN_LENGTH = 12;

export default function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const { resetPassword } = useAuth();
  // Arrives on the deep link: speakup://reset-password?token=…
  const { token } = useLocalSearchParams<{ token?: string }>();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setError(null);
    if (!token) {
      setError("That link is incomplete. Ask for a new one.");
      return;
    }
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    // Checked here rather than server-side: the server has no reason to know
    // the field was typed twice, and a mismatch is a typo, not a rejection.
    if (password !== confirm) {
      setError("Those two do not match.");
      return;
    }
    setBusy(true);
    try {
      await resetPassword(token, password);
      // The reset signs them in, so there is nowhere to go but the app.
      router.replace("/");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reset your password. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // Opened without a token — usually a link that was truncated by a mail
  // client. Saying so beats a form that fails only after they type a password.
  if (!token) {
    return (
      <View style={styles.screen}>
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ padding: 24, paddingTop: insets.top + 48, gap: 22 }}
        >
          <Text accessibilityRole="header" style={styles.title}>
            That link is incomplete.
          </Text>
          <Text style={styles.body}>
            Some mail apps cut long links in half. Ask for a new one and open it straight from the
            email.
          </Text>
          <PressableScale
            accessibilityLabel="Ask for a new link"
            onPress={() => router.replace("/forgot-password")}
            style={styles.primary}
          >
            <Text style={styles.primaryLabel}>Ask for a new link</Text>
          </PressableScale>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 24,
          paddingTop: insets.top + 48,
          paddingBottom: insets.bottom + 48,
          gap: 26,
        }}
      >
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={styles.title}>
            Choose a new password.
          </Text>
          <Text style={styles.body}>
            At least {MIN_LENGTH} characters. A short sentence you will remember beats a clever one
            you will not.
          </Text>
        </View>

        <View style={{ gap: 16 }}>
          <AuthField
            label="New password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (error) setError(null);
            }}
            placeholder={`At least ${MIN_LENGTH} characters`}
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            returnKeyType="next"
          />
          <AuthField
            label="Confirm password"
            value={confirm}
            onChangeText={(v) => {
              setConfirm(v);
              if (error) setError(null);
            }}
            placeholder="Type it again"
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={error ?? undefined}
          />
        </View>

        <Text style={styles.caption}>
          Setting a new password signs you out everywhere else.
        </Text>

        <PressableScale
          accessibilityLabel="Set new password"
          onPress={submit}
          style={[styles.primary, busy && { opacity: 0.7 }]}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryLabel}>Set new password</Text>
          )}
        </PressableScale>

        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          <Text style={{ color: pin.muted, fontSize: 14 }}>Changed your mind?</Text>
          <Link href="/sign-in" replace asChild>
            <Text accessibilityRole="link" style={{ color: pin.text, fontSize: 14, fontWeight: "600" }}>
              Sign in
            </Text>
          </Link>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: pin.bg },
  title: { color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  caption: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  primary: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  primaryLabel: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
});
