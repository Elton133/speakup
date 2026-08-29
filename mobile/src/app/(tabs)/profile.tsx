/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import {
  Bookmark02Icon,
  Moon02Icon,
  Sun03Icon,
  ComputerIcon,
  LoginCircle01Icon,
  Notification01Icon,
  Settings02Icon,
  ShieldUserIcon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { Image } from "expo-image";
import {
  loadLightJourney,
  loadProfile,
  updateDiscoverability,
  updateDisplayName,
} from "@/api/community";
import { Icon } from "@/components/icon";
import { AppText as Text } from "@/components/app-text";
import { LightHistory } from "@/components/light-history";
import { ScreenBackground } from "@/components/screen-background";
import { ScreenHeading } from "@/components/screen-heading";
import { signInWithGoogle } from "@/services/auth";
import { useLightProgress } from "@/hooks/use-light-progress";
import { radius, spacing, type, useColors, useThemeMode, type ThemeMode } from "@/theme";

export default function ProfileScreen() {
  const c = useColors();
  const [loggingIn, setLoggingIn] = useState(false);
  const progress = useLightProgress();
  const profile = useQuery({ queryKey: ["profile"], queryFn: loadProfile });
  const journey = useQuery({ queryKey: ["light-journey"], queryFn: loadLightJourney });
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
  const discoverability = useMutation({
    mutationFn: updateDiscoverability,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["profile"] }),
    onError: (error) =>
      Alert.alert(
        "Could not update profile",
        error instanceof Error ? error.message : "Please try again.",
      ),
  });
  const milestone = [7, 30, 100, 365].find((days) => days > progress.longestStreak) || 365;
  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: "transparent" }}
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
          streakVisual="fire"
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
              backgroundColor: c.fill,
              opacity: pressed || loggingIn ? 0.75 : 1,
            })}
          >
            <Icon icon={LoginCircle01Icon} color={c.onFill} />
            <Text style={{ color: c.onFill, fontWeight: "800" }}>
              {loggingIn ? "Connecting…" : "Log in with Google"}
            </Text>
          </Pressable>
        )}
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {[
            [String(profile.data?.thoughts || 0), "Reflections"],
            [String(profile.data?.saved || 0), "Carried"],
            [String(journey.data?.peopleHelped ?? 0), "People reached"],
          ].map(([value, label]) => (
            <View
              key={label}
              style={{
                flex: 1,
                backgroundColor: c.white,
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: radius.md,
                borderCurve: "continuous",
                padding: spacing.md,
                gap: spacing.xs,
              }}
            >
              <Text style={[type.title, { color: c.ink, fontVariant: ["tabular-nums"] }]}>
                {value}
              </Text>
              <Text style={[type.caption, { color: c.grey }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View
          style={{
            minHeight: 150,
            padding: spacing.lg,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            overflow: "hidden",
            backgroundColor: c.fill,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <View style={{ flex: 1, gap: spacing.sm, zIndex: 1 }}>
            <Text
              style={[type.caption, { color: c.emberSoft, fontWeight: "800", letterSpacing: 1 }]}
            >
              NEXT MILESTONE
            </Text>
            <Text
              selectable
              style={{
                color: c.onFill,
                fontFamily: "Flexing-Bold",
                fontSize: 27,
                lineHeight: 30,
              }}
            >
              {milestone} days of light.
            </Text>
            <Text style={[type.caption, { color: c.onFill, opacity: 0.7 }]}>
              Best streak: {progress.longestStreak} days
            </Text>
          </View>
          <Image
            alt=""
            source={require("@/assets/illustrations/milestone-light-3d.png")}
            contentFit="contain"
            style={{ width: 138, height: 138, marginRight: -12 }}
          />
        </View>
        {journey.data ? <MonthlyRecap month={journey.data.month} /> : null}
        {journey.data ? <LightHistory days={journey.data.days} /> : null}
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
                backgroundColor: c.white,
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: radius.full,
                paddingHorizontal: spacing.md,
                minHeight: 48,
              }}
            />
            <Pressable
              onPress={() => saveName.mutate()}
              style={{
                backgroundColor: c.fill,
                borderRadius: radius.full,
                justifyContent: "center",
                paddingHorizontal: spacing.md,
              }}
            >
              <Text style={{ color: c.onFill, fontWeight: "800" }}>Save</Text>
            </Pressable>
          </View>
        ) : null}
        <ProfileAction
          icon={Bookmark02Icon}
          title="Saved thoughts"
          subtitle={`${profile.data?.saved || 0} lights kept for later`}
          onPress={() => router.push("/saved" as Href)}
        />
        <ProfileAction
          icon={Notification01Icon}
          title="Notification preferences"
          subtitle="Responses, lights, community calls"
          onPress={() => router.push("/notification-settings" as Href)}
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
          icon={ShieldUserIcon}
          title={
            profile.data?.isDiscoverable
              ? "Discoverable profile is on"
              : "Discoverable profile is off"
          }
          subtitle={
            profile.data?.isDiscoverable
              ? "People can find your public name and bio"
              : "You stay out of people search"
          }
          onPress={() => {
            const next = !profile.data?.isDiscoverable;
            Alert.alert(
              next ? "Become discoverable?" : "Leave people search?",
              next
                ? "Your public display name and bio will appear in SpeakUp people search. Anonymous posts remain anonymous."
                : "Your profile will no longer appear in new people searches.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: next ? "Allow discovery" : "Turn off",
                  onPress: () => discoverability.mutate(next),
                },
              ],
            );
          }}
        />
        <AppearanceControl />
        <ProfileAction
          icon={Settings02Icon}
          title="Safety & privacy"
          subtitle="Guidelines, legal information and account deletion"
          onPress={() => router.push("/safety" as Href)}
        />
      </ScrollView>
    </ScreenBackground>
  );
}
function MonthlyRecap({
  month,
}: {
  month: NonNullable<Awaited<ReturnType<typeof loadLightJourney>>>["month"];
}) {
  const c = useColors();
  // Four measures in different units: stat tiles, not a chart.
  const tiles = [
    [String(month.thoughts), "Thoughts shared"],
    [String(month.responses), "Responses received"],
    [String(month.peopleReached), "People reached"],
    [String(month.daysLit), "Days lit"],
  ];
  return (
    <View
      style={{
        backgroundColor: c.white,
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: radius.md,
        borderCurve: "continuous",
        padding: spacing.md,
        gap: spacing.md,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.ember }} />
        <Text style={[type.caption, { color: c.grey, fontWeight: "700", letterSpacing: 1.2 }]}>
          {month.label.toUpperCase()} SO FAR
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {tiles.map(([value, label]) => (
          <View key={label} style={{ width: "47%", gap: 2 }}>
            <Text
              selectable
              style={{
                fontFamily: "Flexing-Bold",
                color: c.ink,
                fontSize: 26,
                fontVariant: ["tabular-nums"],
              }}
            >
              {value}
            </Text>
            <Text style={[type.caption, { color: c.grey }]}>{label}</Text>
          </View>
        ))}
      </View>
      {month.topTopic ? (
        <Text selectable style={[type.caption, { color: c.charcoal }]}>
          Most of your light went to{" "}
          <Text style={{ color: c.ink, fontWeight: "800" }}>{month.topTopic}</Text>.
        </Text>
      ) : null}
    </View>
  );
}

const APPEARANCE: { mode: ThemeMode; label: string; icon: typeof Sun03Icon }[] = [
  { mode: "light", label: "Light", icon: Sun03Icon },
  { mode: "dark", label: "Dark", icon: Moon02Icon },
  { mode: "system", label: "System", icon: ComputerIcon },
];

function AppearanceControl() {
  const c = useColors();
  const { mode, setMode } = useThemeMode();
  return (
    <View
      style={{
        backgroundColor: c.white,
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: radius.md,
        borderCurve: "continuous",
        padding: spacing.md,
        gap: spacing.md,
      }}
    >
      <View>
        <Text selectable style={{ color: c.ink, fontWeight: "800" }}>
          Appearance
        </Text>
        <Text selectable style={[type.caption, { color: c.grey }]}>
          System follows your device setting
        </Text>
      </View>
      <View
        accessibilityRole="radiogroup"
        style={{
          flexDirection: "row",
          gap: 4,
          padding: 4,
          borderRadius: radius.full,
          backgroundColor: c.surfaceMuted,
          borderWidth: 1,
          borderColor: c.line,
        }}
      >
        {APPEARANCE.map((option) => {
          const selected = mode === option.mode;
          return (
            <Pressable
              key={option.mode}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              onPress={() => setMode(option.mode)}
              style={{
                flex: 1,
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                borderRadius: radius.full,
                backgroundColor: selected ? c.ink : "transparent",
              }}
            >
              <Icon
                icon={option.icon}
                size={16}
                color={selected ? c.white : c.grey}
                strokeWidth={selected ? 2 : 1.7}
              />
              <Text
                style={[
                  type.caption,
                  { color: selected ? c.white : c.grey, fontWeight: selected ? "800" : "600" },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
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
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: c.white,
        borderWidth: 1,
        borderColor: c.line,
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
        <Text selectable style={{ color: c.ink, fontWeight: "800" }}>
          {title}
        </Text>
        <Text selectable style={[type.caption, { color: c.grey }]}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
