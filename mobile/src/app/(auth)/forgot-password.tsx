import { MailAtSign01Icon } from "@hugeicons/core-free-icons";
import { Link, router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { AuthField } from "@/components/auth-field";
import { Icon } from "@/components/icon";
import { PressableScale } from "@/components/pressable-scale";
import { PinHeader } from "@/components/pin-ui";
import { useAuth } from "@/auth/auth-context";
import { ApiError } from "@/lib/api-client";
import { useSocial } from "@/theme/social";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export default function ForgotPasswordScreen() {
  const s = useSocial();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    if (busy) return;
    setError(null);
    if (!email.trim()) {
      setError("Enter the email you signed up with.");
      return;
    }
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (e) {
      // Only a network or rate-limit failure can land here; the server answers
      // the same way whether or not the address has an account.
      setError(e instanceof ApiError ? e.message : "Could not send that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader />
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ padding: 24, paddingTop: 8, gap: 26 }}
        >
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: s.mint,
            }}
          >
            <Icon icon={MailAtSign01Icon} size={26} color={s.onAccent} />
          </View>
          <View style={{ gap: 8 }}>
            <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
              Check your email.
            </Text>
            {/* Carefully worded: the server will not confirm whether this
                address has an account, so the screen must not either. "We sent
                you a link" would be a lie half the time and would turn this
                screen into a way to test which emails are registered. */}
            <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22 }}>
              If {email.trim()} has a SpeakUp account, a reset link is on its way. It expires in 30
              minutes.
            </Text>
            <Text style={{ marginTop: 6, color: s.muted, fontSize: 14, lineHeight: 21 }}>
              Nothing after a few minutes? Check spam, or try again with a different address.
            </Text>
          </View>

          <PressableScale
            accessibilityLabel="Back to sign in"
            onPress={() => router.replace("/sign-in")}
            style={{
              minHeight: 50,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 16,
              borderCurve: "continuous",
              backgroundColor: ORANGE,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>Back to sign in</Text>
          </PressableScale>

          <PressableScale
            accessibilityLabel="Send to a different address"
            onPress={() => {
              setSent(false);
              setEmail("");
            }}
            style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: pin.text, fontSize: 14, fontWeight: "600" }}>
              Use a different email
            </Text>
          </PressableScale>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 24, paddingTop: 8, paddingBottom: 48, gap: 26 }}
      >
        <View style={{ gap: 8 }}>
          <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
            Forgot your password?
          </Text>
          <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22 }}>
            Give us the email you signed up with and we will send a link to choose a new one.
          </Text>
        </View>

        <AuthField
          label="Email"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (error) setError(null);
          }}
          placeholder="you@example.com"
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={submit}
          error={error ?? undefined}
        />

        <PressableScale
          accessibilityLabel="Send reset link"
          onPress={submit}
          style={{
            minHeight: 50,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 16,
            borderCurve: "continuous",
            backgroundColor: ORANGE,
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>Send reset link</Text>
          )}
        </PressableScale>

        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          <Text style={{ color: s.muted, fontSize: 14 }}>Remembered it?</Text>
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
