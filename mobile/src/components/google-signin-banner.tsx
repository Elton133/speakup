import { ShieldUserIcon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { loadProfile } from "@/api/community";
import { signInWithGoogle } from "@/services/auth";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { radius, spacing, useColors } from "@/theme";

export function GoogleSignInBanner() {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const profile = useQuery({ queryKey: ["profile"], queryFn: loadProfile });
  const queryClient = useQueryClient();
  if (!profile.data?.user.is_anonymous) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 96,
        alignItems: "center",
      }}
    >
      <Pressable
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          try {
            await signInWithGoogle();
            await queryClient.invalidateQueries();
          } catch (error) {
            Alert.alert(
              "Google sign-in",
              error instanceof Error ? error.message : "Could not sign in.",
            );
          } finally {
            setBusy(false);
          }
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          backgroundColor: c.fill,
          borderRadius: radius.full,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.lg,
          opacity: pressed || busy ? 0.75 : 1,
          boxShadow: "0 8px 20px rgba(11,11,11,.25)",
        })}
      >
        <Icon icon={ShieldUserIcon} color={c.onFill} />
        <Text style={{ color: c.onFill, fontWeight: "800" }}>
          {busy ? "Connecting…" : "Continue with Google"}
        </Text>
      </Pressable>
    </View>
  );
}
