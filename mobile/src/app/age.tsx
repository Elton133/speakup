import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ageGroupFromBirthYear } from "@/api/ages";
import { useAuth } from "@/auth/auth-context";
import { AppText as Text } from "@/components/app-text";
import { AuthField } from "@/components/auth-field";
import { YearWheel } from "@/components/year-wheel";
import { BrandMark } from "@/components/brand-mark";
import { api } from "@/lib/api-client";
import { errorText } from "@/components/toast";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * Shown once, to accounts made with Google or Apple, which arrive without an
 * age. The server needs it before anything social: it decides the kids,
 * teens or full experience. The year can only be set once.
 */
export default function AgeScreen() {
  const insets = useSafeAreaInsets();
  const { refreshUser, signOut } = useAuth();
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [parentEmail, setParentEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isKid = birthYear !== null && ageGroupFromBirthYear(birthYear) === "kids";

  async function save() {
    if (birthYear === null) {
      setError("Scroll or tap to choose your year.");
      return;
    }
    if (isKid && !parentEmail.trim()) {
      setError("A parent or guardian's email is needed.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api("/users/me/age", {
        method: "PUT",
        data: { birthYear, ...(isKid ? { parentEmail: parentEmail.trim() } : {}) },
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
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32, gap: 22 }}
      >
        <BrandMark size={36} />
        <View style={{ gap: 8 }}>
          <Text style={{ color: pin.text, fontSize: 28, lineHeight: 33, fontWeight: "600", letterSpacing: -0.6 }}>
            When were you born?
          </Text>
          <Text style={{ color: pin.muted, fontSize: 15, lineHeight: 22 }}>
            Just the year. It sets up the right space for you, and you can only set it once.
          </Text>
        </View>

        <YearWheel value={birthYear} onChange={setBirthYear} />

        {isKid ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: pin.muted, fontSize: 15, lineHeight: 22 }}>
              You&apos;ll need a grown-up to say yes. We&apos;ll email them a link.
            </Text>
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
          style={({ pressed }) => ({
            height: 52,
            borderRadius: 26,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: ORANGE,
            opacity: pressed || saving ? 0.8 : 1,
          })}
        >
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>Continue</Text>}
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => signOut()} style={{ alignItems: "center", padding: 8 }}>
          <Text style={{ color: pin.muted, fontSize: 15 }}>Use a different account</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
