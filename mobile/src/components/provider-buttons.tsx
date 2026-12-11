import { useEffect, useState } from "react";
import { View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { PressableScale } from "@/components/pressable-scale";
import { useToast, errorText } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { pin } from "@/theme/pin";
import { appleSignIn, googleSignIn, isAppleAvailable, isGoogleConfigured } from "@/auth/providers";

/**
 * Google and Apple sign-in.
 *
 * Each button renders only when its provider is actually usable — Apple only
 * on iOS 13+, Google only once a client id is configured. A button that always
 * shows and then fails is worse than no button.
 */
export function ProviderButtons() {
  const toast = useToast();
  const { signInWithProvider } = useAuth();
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const google = isGoogleConfigured();

  useEffect(() => {
    isAppleAvailable().then(setApple);
  }, []);

  if (!google && !apple) return null;

  async function run(provider: "google" | "apple") {
    if (busy) return;
    setBusy(provider);
    try {
      const result = provider === "google" ? await googleSignIn() : await appleSignIn();
      if (!result) return; // cancelled — not an error, say nothing
      await signInWithProvider(provider, result.idToken, result.displayName);
    } catch (e) {
      toast({ title: "Could not sign in", detail: errorText(e), tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: "#2A2A27" }} />
        <Text style={{ color: pin.muted, fontSize: 13 }}>or</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: "#2A2A27" }} />
      </View>

      {google ? (
        <PressableScale
          accessibilityLabel="Continue with Google"
          onPress={() => run("google")}
          style={{
            minHeight: 50,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 16,
            borderCurve: "continuous",
            backgroundColor: pin.fill,
            opacity: busy === "google" ? 0.6 : 1,
          }}
        >
          <Text style={{ color: pin.text, fontSize: 16, fontWeight: "600" }}>
            Continue with Google
          </Text>
        </PressableScale>
      ) : null}

      {apple ? (
        <PressableScale
          accessibilityLabel="Continue with Apple"
          onPress={() => run("apple")}
          style={{
            minHeight: 50,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 16,
            borderCurve: "continuous",
            backgroundColor: pin.fill,
            opacity: busy === "apple" ? 0.6 : 1,
          }}
        >
          <Text style={{ color: pin.text, fontSize: 16, fontWeight: "600" }}>Continue with Apple</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
