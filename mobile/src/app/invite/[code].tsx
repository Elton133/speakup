import { Cancel01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAcceptInvite, useInvite } from "@/api/invites";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { ApiError } from "@/lib/api-client";
import { formatCount } from "@/lib/format";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** The forum's colour as a soft glow behind the top of the screen. */
function Glow({ color }: { color: string }) {
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          experimental_backgroundImage: `radial-gradient(circle at 50% 0%, ${color} 0%, rgba(0,0,0,0) 65%)`,
          opacity: 0.55,
        },
      ]}
    />
  );
}

function CloseButton({ top }: { top: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close"
      onPress={() => goBack()}
      hitSlop={8}
      style={({ pressed }) => [styles.close, { top }, pressed && { opacity: 0.6 }]}
    >
      <Icon icon={Cancel01Icon} size={20} color={pin.text} strokeWidth={2} />
    </Pressable>
  );
}

/** Where an invite link lands: who invited you, to what, and one button to join. */
export default function InviteScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { code } = useLocalSearchParams<{ code: string }>();
  const invite = useInvite(code);
  const accept = useAcceptInvite();

  if (invite.isPending) {
    return (
      <View style={[styles.screen, styles.center]}>
        <CloseButton top={insets.top + 12} />
        <ActivityIndicator color={pin.muted} accessibilityLabel="Loading invite" />
      </View>
    );
  }

  if (invite.error || !invite.data) {
    const status = invite.error instanceof ApiError ? invite.error.status : 0;
    const dead = status === 404 || status === 410;
    return (
      <View style={[styles.screen, styles.center, { paddingHorizontal: 32 }]}>
        <Glow color={ORANGE} />
        <CloseButton top={insets.top + 12} />
        <BrandMark size={34} />
        <Text accessibilityRole="header" style={[styles.title, { marginTop: 24 }]}>
          {status === 410 ? "This invite has expired" : dead ? "This invite isn't working" : "That didn't load"}
        </Text>
        <Text style={[styles.description, { textAlign: "center" }]}>
          {dead
            ? "Invite links stop working after a while. Ask whoever sent it for a fresh one."
            : "Check your connection and try again."}
        </Text>
        <View style={{ marginTop: 28, gap: 10, alignSelf: "stretch" }}>
          {dead ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Try again"
              onPress={() => invite.refetch()}
              style={({ pressed }) => [styles.primary, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.primaryLabel}>Try again</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to home"
            onPress={() => router.replace("/")}
            style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.secondaryLabel}>Go to home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const { forum, invitedBy } = invite.data;
  const joined = Boolean(forum.viewerRole);

  function openForum(id: string) {
    router.replace({ pathname: "/forum/[id]", params: { id } });
  }

  function join() {
    if (joined) return openForum(forum.id);
    if (accept.isPending || !code) return;
    accept.mutate(code, {
      onSuccess: ({ forumId }) => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        toast({ title: `Welcome to ${forum.name}.`, tone: "success" });
        openForum(forumId);
      },
      onError: (error) => toast({ title: "Could not join", detail: errorText(error), tone: "error" }),
    });
  }

  const label = joined ? "Open foroom" : accept.isPending ? "Joining…" : "Join foroom";

  return (
    <View style={styles.screen}>
      <Glow color={forum.color} />
      <CloseButton top={insets.top + 12} />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 72,
          paddingHorizontal: 24,
          paddingBottom: 32,
          alignItems: "center",
        }}
      >
        <View style={styles.inviter}>
          <PinAvatar
            name={invitedBy.displayName}
            color={invitedBy.avatarColor}
            url={invitedBy.avatarUrl}
            size={72}
          />
          <View style={[styles.forumDot, { backgroundColor: forum.color }]} />
        </View>
        <Text style={styles.invitedBy}>
          <Text style={{ color: pin.text, fontWeight: "600" }}>{invitedBy.displayName}</Text> invited
          you to
        </Text>
        <Text accessibilityRole="header" style={styles.title}>
          {forum.name}
        </Text>
        {forum.description ? <Text style={styles.description}>{forum.description}</Text> : null}
        <Text style={styles.meta}>
          {formatCount(forum.memberCount)} {forum.memberCount === 1 ? "member" : "members"}
          {forum.channels.length
            ? ` · ${forum.channels.length} ${forum.channels.length === 1 ? "room" : "rooms"}`
            : ""}
        </Text>

        {forum.moderators.length ? (
          <View style={styles.charge}>
            <Text style={styles.chargeTitle}>People in charge</Text>
            <View
              accessible
              accessibilityLabel={`People in charge: ${forum.moderators.map((p) => p.displayName).join(", ")}`}
              style={{ flexDirection: "row", alignItems: "center" }}
            >
              {forum.moderators.slice(0, 5).map((person, index) => (
                <View
                  key={person.id}
                  style={[styles.stacked, { marginLeft: index ? -10 : 0, zIndex: 10 - index }]}
                >
                  <PinAvatar
                    name={person.displayName}
                    color={person.avatarColor}
                    url={person.avatarUrl}
                    size={36}
                  />
                </View>
              ))}
              <Text numberOfLines={1} style={[styles.meta, { marginTop: 0, marginLeft: 10, flexShrink: 1 }]}>
                {forum.moderators[0].displayName}
                {forum.moderators.length > 1 ? ` and ${forum.moderators.length - 1} more` : ""}
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 16, gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ busy: accept.isPending }}
          onPress={join}
          style={({ pressed }) => [styles.primary, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.primaryLabel}>{label}</Text>
        </Pressable>
        <Text style={styles.footnote}>Honest conversations about what culture is teaching us.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: pin.bg },
  center: { alignItems: "center", justifyContent: "center" },
  close: {
    position: "absolute",
    right: 16,
    zIndex: 2,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,.12)",
  },
  inviter: { marginBottom: 18 },
  forumDot: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: pin.bg,
  },
  invitedBy: { color: pin.muted, fontSize: 16, textAlign: "center" },
  title: {
    marginTop: 6,
    color: pin.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "600",
    textAlign: "center",
  },
  description: {
    marginTop: 12,
    color: "#D6D6D1",
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
  },
  meta: { marginTop: 12, color: pin.muted, fontSize: 14 },
  charge: {
    marginTop: 28,
    alignSelf: "stretch",
    padding: 16,
    gap: 12,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  chargeTitle: { color: pin.text, fontSize: 15, fontWeight: "600" },
  stacked: { borderRadius: 20, borderWidth: 2, borderColor: pin.card },
  primary: {
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  primaryLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
  secondary: {
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  secondaryLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
  footnote: { color: pin.muted, fontSize: 13, textAlign: "center" },
});
