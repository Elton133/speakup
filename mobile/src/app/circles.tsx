import { Add01Icon } from "@hugeicons/core-free-icons";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { HeaderIcon, PinHeader, SectionTitle } from "@/components/pin-ui";
import { EmptyState, SkeletonList } from "@/components/screen-state";
import { useCircles, useRespondToCircle, type Circle } from "@/api/social";
import { useToast } from "@/components/toast";
import { StartCircleSheet } from "@/components/start-circle-sheet";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const open = (c: Circle) => router.push({ pathname: "/circles/[id]", params: { id: c.id, name: c.name } } as unknown as Href);

/** Circles: small private groups you gather yourself. */
export default function CirclesScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const circles = useCircles();
  const respond = useRespondToCircle();
  const [creating, setCreating] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Circles" right={<HeaderIcon icon={Add01Icon} label="New circle" onPress={() => setCreating(true)} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Text style={styles.intro}>Small groups of your people, up to 25. Start one, then invite friends with a link.</Text>

        {circles.data?.invites.length ? (
          <>
            <SectionTitle>Invitations</SectionTitle>
            {circles.data.invites.map((c) => (
              <View key={c.id} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: c.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{c.name}</Text>
                  <Text style={styles.muted}>{c.invitedBy ? `${c.invitedBy.displayName} invited you` : "You're invited"}</Text>
                </View>
                <Pressable
                  style={styles.join}
                  onPress={() => respond.mutate({ id: c.id, accept: true }, { onSuccess: () => toast({ title: "You're in.", tone: "success" }) })}
                >
                  <Text style={styles.joinLabel}>Join</Text>
                </Pressable>
                <Pressable hitSlop={8} onPress={() => respond.mutate({ id: c.id, accept: false })}>
                  <Text style={styles.muted}>Decline</Text>
                </Pressable>
              </View>
            ))}
          </>
        ) : null}

        <SectionTitle>Your circles</SectionTitle>
        {circles.isLoading ? <SkeletonList rows={3} /> : null}
        {circles.data && !circles.data.circles.length ? (
          <EmptyState title="No circles yet." detail="Start one and invite your people with a link." actionLabel="New circle" onAction={() => setCreating(true)} />
        ) : null}
        {circles.data?.circles.map((c, i) => (
          <Animated.View key={c.id} entering={FadeInDown.duration(260).delay(Math.min(i, 8) * 30)}>
            <Pressable style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]} onPress={() => open(c)}>
              <View style={[styles.dot, { backgroundColor: c.color }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, c.unread && { fontWeight: "700" }]}>{c.name}</Text>
                <Text numberOfLines={1} style={styles.muted}>{c.description || `${c.memberCount} member${c.memberCount === 1 ? "" : "s"}`}</Text>
              </View>
              {c.unread ? <View style={styles.unread} /> : null}
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
      <StartCircleSheet visible={creating} onClose={() => setCreating(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: pin.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  dot: { width: 16, height: 16, borderRadius: 8 },
  unread: { width: 9, height: 9, borderRadius: 5, backgroundColor: ORANGE },
  name: { color: pin.text, fontSize: 16, fontWeight: "600" },
  muted: { color: pin.muted, fontSize: 14 },
  join: { backgroundColor: ORANGE, paddingHorizontal: 16, height: 34, borderRadius: 17, justifyContent: "center" },
  joinLabel: { color: "#fff", fontWeight: "600", fontSize: 14 },
  form: { marginHorizontal: 16, marginBottom: 12, padding: 14, gap: 10, borderRadius: 20, borderCurve: "continuous", backgroundColor: pin.card },
  input: { height: 46, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pin.fill, color: pin.text, fontSize: 16 },
  pick: { flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: 14 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: pin.hairline, alignItems: "center", justifyContent: "center" },
});
