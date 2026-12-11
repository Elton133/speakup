import { Link, router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { AuthField } from "@/components/auth-field";
import { PressableScale } from "@/components/pressable-scale";
import { ProviderButtons } from "@/components/provider-buttons";
import { PinHeader } from "@/components/pin-ui";
import { useAuth } from "@/auth/auth-context";
import { ApiError } from "@/lib/api-client";
import { useSocial } from "@/theme/social";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export default function SignInScreen() {
  const s = useSocial();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      router.replace("/");
    } catch (e) {
      // The server returns one message for wrong-password and unknown-email on
      // purpose, so it cannot be used to discover who has an account.
      setError(e instanceof ApiError ? e.message : "Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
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
        <View style={{ gap: 14 }}>
          <BrandMark size={44} />
          <View style={{ gap: 6 }}>
            <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
              Welcome back.
            </Text>
            <Text style={{ color: s.muted, fontSize: 15, lineHeight: 22 }}>
              Honest faith, lived and shared together.
            </Text>
          </View>
        </View>

        <View style={{ gap: 16 }}>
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
            returnKeyType="next"
          />
          <AuthField
            label="Password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (error) setError(null);
            }}
            placeholder="Your password"
            secureTextEntry
            textContentType="password"
            autoComplete="current-password"
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={error ?? undefined}
          />
        </View>

        <PressableScale
          accessibilityLabel="Sign in"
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
            <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>Sign in</Text>
          )}
        </PressableScale>

        <View style={{ alignItems: "center", marginTop: -10 }}>
          <Link href="/forgot-password" asChild>
            <Text
              accessibilityRole="link"
              style={{ color: s.muted, fontSize: 14, fontWeight: "700", paddingVertical: 8 }}
            >
              Forgot your password?
            </Text>
          </Link>
        </View>

        <ProviderButtons />

        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          <Text style={{ color: s.muted, fontSize: 14 }}>New here?</Text>
          <Link href="/sign-up" replace asChild>
            <Text
              accessibilityRole="link"
              style={{ color: pin.text, fontSize: 14, fontWeight: "600" }}
            >
              Create an account
            </Text>
          </Link>
        </View>
      </ScrollView>
    </View>
  );
}
