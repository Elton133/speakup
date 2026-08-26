import {
  LoginCircle01Icon,
  Notification01Icon,
  Settings02Icon,
  ShieldUserIcon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { loadProfile, updateDisplayName } from "@/api/community";
import { Icon } from "@/components/icon";
import { AppText as Text } from "@/components/app-text";
import { ScreenHeading } from "@/components/screen-heading";
import { registerForPushNotificationsAsync } from "@/services/notifications";
import { signInWithGoogle } from "@/services/auth";
import { useLightProgress } from "@/hooks/use-light-progress";
import { palette, radius, spacing, type } from "@/theme";

export default function ProfileScreen() {
  const [enabling, setEnabling] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const progress = useLightProgress();
  const profile = useQuery({ queryKey: ["profile"], queryFn: loadProfile });
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState("");
  const queryClient = useQueryClient();
  const saveName = useMutation({
    mutationFn: () => updateDisplayName(name),
    onSuccess: async () => {
      setEditingName(false);
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });
  async function enableNotifications() {
    setEnabling(true);
    try {
      await registerForPushNotificationsAsync();
      Alert.alert("Notices are on", "SpeakUp can now notify this device when conversations move.");
    } catch (error) {
      Alert.alert(
        "Notifications not ready",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setEnabling(false);
    }
  }
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.paper }}
      contentContainerStyle={{
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xxl,
        paddingBottom: 140,
        gap: spacing.lg,
      }}
    >
      <ScreenHeading
        eyebrow="Your light"
        title={`${profile.data?.displayName || "Guest seeker"}.`}
        streak={progress.currentStreak}
      />
      {profile.data?.user.is_anonymous && (
        <Pressable
          disabled={loggingIn}
          onPress={async () => {
            setLoggingIn(true);
            try {
              await signInWithGoogle();
              await queryClient.invalidateQueries();
            } catch (error) {
              Alert.alert(
                "Google sign-in",
                error instanceof Error ? error.message : "Could not sign in.",
              );
            } finally {
              setLoggingIn(false);
            }
          }}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.sm,
            minHeight: 56,
            borderRadius: radius.full,
            backgroundColor: palette.ink,
            opacity: pressed || loggingIn ? 0.75 : 1,
          })}
        >
          <Icon icon={LoginCircle01Icon} color={palette.white} />
          <Text style={{ color: palette.white, fontWeight: "800" }}>
            {loggingIn ? "Connecting…" : "Log in with Google"}
          </Text>
        </Pressable>
      )}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {[
          [String(profile.data?.thoughts || 0), "Thoughts"],
          [String(progress.points), "Light points"],
          [String(progress.currentStreak), "Day streak"],
        ].map(([value, label]) => (
          <View
            key={label}
            style={{
              flex: 1,
              backgroundColor: palette.white,
              borderRadius: radius.md,
              borderCurve: "continuous",
              padding: spacing.md,
              gap: spacing.xs,
            }}
          >
            <Text style={[type.title, { color: palette.ink, fontVariant: ["tabular-nums"] }]}>
              {value}
            </Text>
            <Text style={[type.caption, { color: palette.grey }]}>{label}</Text>
          </View>
        ))}
      </View>
      {editingName ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <TextInput
            value={name}
            onChangeText={setName}
            autoFocus
            placeholder="Display name"
            style={{
              fontFamily: "GoogleSansFlex",
              flex: 1,
              backgroundColor: palette.white,
              borderRadius: radius.full,
              paddingHorizontal: spacing.md,
              minHeight: 48,
            }}
          />
          <Pressable
            onPress={() => saveName.mutate()}
            style={{
              backgroundColor: palette.ink,
              borderRadius: radius.full,
              justifyContent: "center",
              paddingHorizontal: spacing.md,
            }}
          >
            <Text style={{ color: palette.white, fontWeight: "800" }}>Save</Text>
          </Pressable>
        </View>
      ) : null}
      <ProfileAction
        icon={Notification01Icon}
        title={enabling ? "Setting up notices…" : "Enable notifications"}
        subtitle="Responses, likes, community calls"
        onPress={enableNotifications}
      />
      <ProfileAction
        icon={ShieldUserIcon}
        title="Private identity"
        subtitle="Your anonymous account and display name"
        onPress={() => {
          setName(profile.data?.displayName || "");
          setEditingName(true);
        }}
      />
      <ProfileAction
        icon={Settings02Icon}
        title="Safety & privacy"
        subtitle="Guidelines, legal information and account deletion"
        onPress={() => router.push("/safety" as Href)}
      />
    </ScrollView>
  );
}
function ProfileAction({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: typeof Notification01Icon;
  title: string;
  subtitle: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: palette.white,
        borderRadius: radius.md,
        borderCurve: "continuous",
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon icon={icon} />
      <View>
        <Text selectable style={{ color: palette.ink, fontWeight: "800" }}>
          {title}
        </Text>
        <Text selectable style={[type.caption, { color: palette.grey }]}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
