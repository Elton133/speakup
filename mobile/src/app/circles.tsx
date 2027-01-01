import { Add01Icon, ArrowLeft01Icon, GlobeIcon, LockIcon, NotificationOff01Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { UnionCircleIcon } from "@/components/custom-icons";
import { PinAvatar } from "@/components/pin-ui";
import { ErrorState, SkeletonList } from "@/components/screen-state";
import { StartCircleSheet } from "@/components/start-circle-sheet";
import { useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useCircles, useRespondToCircle, type Circle } from "@/api/social";
import type { ApiAuthor } from "@/api/types";
import { cardFor } from "@/theme/cards";
import { relativeTime } from "@/lib/relative-time";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const GAP = 12;
const EDGE = 16;
/** Darkens the bottom of a tile so the name and faces read on any card. */
const TILE_SHADE = "linear-gradient(to bottom, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.05) 35%, rgba(0,0,0,0.75) 100%)";

const open = (c: Circle) => router.push({ pathname: "/circles/[id]", params: { id: c.id, name: c.name } } as unknown as Href);

/**
 * Circles: small groups of your people. Each circle is a tile wearing one of
 * the Forooms cards, with who's in it and the latest message, so the screen
 * feels like your people rather than a list of names.
 */
export default function CirclesScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const circles = useCircles();
  const [creating, setCreating] = useState(false);
  const mine = circles.data?.circles ?? [];
  const invites = circles.data?.invites ?? [];
  const tileWidth = (width - EDGE * 2 - GAP) / 2;
  const start = () => {
    Haptics.selectionAsync().catch(() => undefined);
    setCreating(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }}>
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
            <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Start a circle" hitSlop={8} onPress={start} style={[styles.round, styles.plus]}>
            <Icon icon={Add01Icon} size={22} color="#FFFFFF" strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={styles.hero}>
          <Text accessibilityRole="header" style={styles.title}>
            circles
          </Text>
          <Text style={styles.lede}>your people, up close. small groups, up to 25.</Text>
        </View>

        {invites.length ? (
          <>
            <Text style={styles.section}>invitations</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={width - 48 + GAP} decelerationRate="fast" contentContainerStyle={styles.invites}>
              {invites.map((c) => (
                <InviteCard key={c.id} circle={c} width={invites.length === 1 ? width - EDGE * 2 : width - 48} />
              ))}
            </ScrollView>
          </>
        ) : null}

        {circles.isLoading ? (
          <SkeletonList rows={3} />
        ) : circles.isError && !circles.data ? (
          <ErrorState error={circles.error} onRetry={() => void circles.refetch()} title="Your circles didn't load." />
        ) : mine.length === 0 ? (
          <Empty onStart={start} />
        ) : (
          <>
            <Text style={styles.section}>your circles</Text>
            <View style={styles.grid}>
              {mine.map((c, i) => (
                <CircleTile key={c.id} circle={c} index={i} width={tileWidth} />
              ))}
              <Pressable accessibilityRole="button" accessibilityLabel="Start a circle" onPress={start} style={({ pressed }) => [styles.startTile, { width: tileWidth }, pressed && { opacity: 0.7 }]}>
                <View style={styles.startIcon}>
                  <Icon icon={UnionCircleIcon} size={34} color={ORANGE} strokeWidth={1.8} />
                </View>
                <Text style={styles.startText}>start a{"\n"}circle</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
      <StartCircleSheet visible={creating} onClose={() => setCreating(false)} />
    </View>
  );
}

/* --------------------------------------------------------------- tile ---- */

function Faces({ people, total, size = 26 }: { people: ApiAuthor[]; total: number; size?: number }) {
  const extra = Math.max(0, total - people.length);
  return (
    <View style={styles.faces}>
      {people.map((p, i) => (
        <View key={p.id} style={[styles.face, { marginLeft: i ? -size * 0.32 : 0, borderRadius: size / 2 + 2 }]}>
          <PinAvatar name={p.displayName} color={p.avatarColor} url={p.avatarUrl} size={size} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.face, styles.more, { marginLeft: -size * 0.32, height: size + 4, minWidth: size + 4, borderRadius: (size + 4) / 2 }]}>
          <Text maxFontSizeMultiplier={1} style={styles.moreText}>
            +{extra}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function CircleTile({ circle, index, width }: { circle: Circle; index: number; width: number }) {
  const { user } = useAuth();
  const reduced = useReducedMotion();
  const press = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const card = cardFor({ id: circle.id });
  const last = circle.last;
  const who = last ? (last.authorId === user?.id ? "you" : last.authorName.split(" ")[0]) : null;
  const isPublic = circle.visibility === "public";

  return (
    <Animated.View entering={reduced ? undefined : FadeInDown.duration(320).delay(Math.min(index, 8) * 50)} style={[{ width }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${circle.name}, ${circle.memberCount} members${circle.muted ? ", muted" : ""}${circle.unread ? ", new messages" : ""}`}
        onPress={() => open(circle)}
        onPressIn={() => press.set(withSpring(0.96, { damping: 26, stiffness: 400 }))}
        onPressOut={() => press.set(withSpring(1, { damping: 26, stiffness: 300 }))}
        style={[styles.tile, { height: width * 1.28 }]}
      >
        <Image source={card.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { experimental_backgroundImage: TILE_SHADE }]} />

        <View style={styles.tileTop}>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <View style={styles.chip}>
              <Icon icon={isPublic ? GlobeIcon : LockIcon} size={12} color="#FFFFFF" strokeWidth={2} />
            </View>
            {circle.muted ? (
              <View style={styles.chip}>
                <Icon icon={NotificationOff01Icon} size={12} color="#FFFFFF" strokeWidth={2} />
              </View>
            ) : null}
          </View>
          {circle.unread ? (
            <View style={styles.newPill}>
              <Text maxFontSizeMultiplier={1} style={styles.newText}>
                new
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.tileBottom}>
          <Text numberOfLines={2} style={styles.tileName}>
            {circle.name}
          </Text>
          {last ? (
            <Text numberOfLines={1} style={[styles.tileLast, circle.unread && { color: "#FFFFFF" }]}>
              {who}: {last.preview}
            </Text>
          ) : (
            <Text numberOfLines={1} style={styles.tileLast}>
              say the first hello 👋
            </Text>
          )}
          <View style={styles.tileFoot}>
            <Faces people={circle.faces ?? []} total={circle.memberCount} />
            {last ? <Text style={styles.tileTime}>{relativeTime(last.at)}</Text> : null}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/* ------------------------------------------------------------- invite ---- */

function InviteCard({ circle, width }: { circle: Circle; width: number }) {
  const toast = useToast();
  const respond = useRespondToCircle();
  const card = cardFor({ id: circle.id });
  const by = circle.invitedBy;
  return (
    <View style={[styles.invite, { width }]}>
      <Image source={card.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />
      <View style={styles.inviteBy}>
        {by ? <PinAvatar name={by.displayName} color={by.avatarColor} url={by.avatarUrl} size={26} /> : null}
        <Text numberOfLines={1} style={styles.inviteByText}>
          {by ? `${by.displayName.split(" ")[0]} invited you to` : "you're invited to"}
        </Text>
      </View>
      <Text numberOfLines={2} style={styles.inviteName}>
        {circle.name}
      </Text>
      <View style={styles.inviteFoot}>
        <Faces people={circle.faces ?? []} total={circle.memberCount} size={24} />
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          disabled={respond.isPending}
          onPress={() => respond.mutate({ id: circle.id, accept: false })}
          style={({ pressed }) => [styles.notNow, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.notNowText}>not now</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={respond.isPending}
          onPress={() =>
            respond.mutate(
              { id: circle.id, accept: true },
              {
                onSuccess: () => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                  toast({ title: "You're in 🎉", tone: "success" });
                  open(circle);
                },
              },
            )
          }
          style={({ pressed }) => [styles.joinBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.joinText}>join</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* -------------------------------------------------------------- empty ---- */

function Empty({ onStart }: { onStart: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon icon={UnionCircleIcon} size={72} color={ORANGE} strokeWidth={1.6} />
      </View>
      <Text style={styles.emptyTitle}>no circles yet</Text>
      <Text style={styles.emptyText}>start one for your family, your squad, your study group, anyone you talk to every day.</Text>
      <Pressable accessibilityRole="button" onPress={onStart} style={({ pressed }) => [styles.emptyBtn, pressed && { opacity: 0.85 }]}>
        <Text style={styles.emptyBtnText}>start a circle</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: EDGE },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  plus: { backgroundColor: ORANGE, borderColor: ORANGE },
  hero: { paddingHorizontal: EDGE, paddingTop: 14, paddingBottom: 6, gap: 4 },
  title: { color: pin.text, fontSize: 34, fontFamily: "TitanOne", lineHeight: 42 },
  lede: { color: pin.muted, fontSize: 15 },
  section: { color: pin.muted, fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: EDGE, marginTop: 22, marginBottom: 10 },

  invites: { gap: GAP, paddingHorizontal: EDGE },
  invite: { height: 176, borderRadius: 26, borderCurve: "continuous", overflow: "hidden", padding: 16, justifyContent: "space-between" },
  inviteBy: { flexDirection: "row", alignItems: "center", gap: 8 },
  inviteByText: { color: "#FFFFFF", flexShrink: 1, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  inviteName: { color: "#FFFFFF", fontSize: 26, fontFamily: "TitanOne", lineHeight: 32 },
  inviteFoot: { flexDirection: "row", alignItems: "center", gap: 8 },
  notNow: { height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: "center", backgroundColor: "rgba(0,0,0,0.4)" },
  notNowText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  joinBtn: { height: 38, paddingHorizontal: 20, borderRadius: 19, justifyContent: "center", backgroundColor: "#FFFFFF" },
  joinText: { color: "#000000", fontSize: 16, fontFamily: "TitanOne", lineHeight: 20 },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: EDGE },
  tile: { borderRadius: 26, borderCurve: "continuous", overflow: "hidden", padding: 12, justifyContent: "space-between", backgroundColor: "#121212" },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.35)" },
  newPill: { paddingHorizontal: 9, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: ORANGE },
  newText: { color: "#FFFFFF", fontSize: 12, fontFamily: "TitanOne", lineHeight: 15 },
  tileBottom: { gap: 4 },
  tileName: { color: "#FFFFFF", fontSize: 20, fontFamily: "TitanOne", lineHeight: 25 },
  tileLast: { color: "rgba(255,255,255,0.78)", fontSize: 13 },
  tileFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  tileTime: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600" },
  faces: { flexDirection: "row", alignItems: "center" },
  face: { borderWidth: 2, borderColor: "#000000", overflow: "hidden" },
  more: { alignItems: "center", justifyContent: "center", paddingHorizontal: 5, backgroundColor: "#141414" },
  moreText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },

  startTile: {
    aspectRatio: 1 / 1.28,
    borderRadius: 26,
    borderCurve: "continuous",
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#333333",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  startIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,88,0,0.12)" },
  startText: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 23, textAlign: "center" },

  empty: { alignItems: "center", paddingHorizontal: 32, paddingTop: 48, gap: 12 },
  emptyIcon: { width: 132, height: 132, borderRadius: 66, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,88,0,0.1)", marginBottom: 8 },
  emptyTitle: { color: pin.text, fontSize: 26, fontFamily: "TitanOne", lineHeight: 32 },
  emptyText: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
  emptyBtn: { marginTop: 10, height: 50, paddingHorizontal: 28, borderRadius: 25, justifyContent: "center", backgroundColor: ORANGE },
  emptyBtnText: { color: "#FFFFFF", fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },
});
