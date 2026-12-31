import { Radio01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { GoLiveSheet } from "@/components/go-live-sheet";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { useLiveRooms, type LiveRoom } from "@/api/live";
import { canModerate, useForum } from "@/api/forums";
import { useAuth } from "@/auth/auth-context";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** A live happening now: its title, who's hosting, how many are in, and a way in. */
export function LiveNowCard({ room }: { room: LiveRoom }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Live now: ${room.title}, hosted by ${room.host?.displayName ?? "someone"}, ${room.listening} in the room. Join`}
      onPress={() => router.push({ pathname: "/live/[id]", params: { id: room.id } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.tagRow}>
          <View style={styles.dot} />
          <Text maxFontSizeMultiplier={1.2} style={styles.tag}>
            live now{room.channel ? ` · #${room.channel.name}` : ""}
          </Text>
        </View>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={styles.title}>
          {room.title}
        </Text>
        <View style={styles.hostRow}>
          {room.host ? <PinAvatar name={room.host.displayName} color={room.host.avatarColor} url={room.host.avatarUrl} size={20} radius={7} /> : null}
          <Text numberOfLines={1} style={styles.meta}>
            {room.host ? `${room.host.displayName.split(" ")[0]} · ` : ""}
            {room.listening} in the room
          </Text>
        </View>
      </View>
      <View style={styles.join}>
        <Text style={styles.joinText}>join</Text>
      </View>
    </Pressable>
  );
}

/**
 * The live part of a foroom room: the live that's on in it, or (for members
 * who are adults) a way to start one.
 */
export function RoomLive({ forumId, forumName, channelId, roomName, member }: { forumId: string; forumName: string; channelId: string; roomName: string; member: boolean }) {
  const { user } = useAuth();
  const lives = useLiveRooms(forumId);
  const [starting, setStarting] = useState(false);
  const forum = useForum(forumId);
  const adult = user?.ageGroup === "adults" || user?.ageGroup === "young_adults";
  if (!adult) return null;
  const here = lives.data?.find((l) => l.channel?.id === channelId);
  if (here) return <View style={styles.wrap}><LiveNowCard room={here} /></View>;
  if (!member) return null;
  // The foroom can keep going live to its moderators.
  if (forum.data?.settings?.goLive === "moderators" && !canModerate(forum.data)) return null;
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Go live in ${roomName}`}
        onPress={() => setStarting(true)}
        style={({ pressed }) => [styles.start, pressed && { opacity: 0.85 }]}
      >
        <Icon icon={Radio01Icon} size={20} color={ORANGE} strokeWidth={1.9} />
        <Text style={styles.startText}>go live in this room</Text>
      </Pressable>
      <GoLiveSheet visible={starting} onClose={() => setStarting(false)} place={{ forumId, channelId, forumName, roomName }} />
    </View>
  );
}

/**
 * A circle's private live: the one that's on (members see it and get in), or
 * a way for an adult member to start one just for the circle.
 */
export function CircleLive({ circleId, circleName }: { circleId: string; circleName: string }) {
  const { user } = useAuth();
  const lives = useLiveRooms(undefined, circleId);
  const [starting, setStarting] = useState(false);
  const adult = user?.ageGroup === "adults" || user?.ageGroup === "young_adults";
  const here = lives.data?.[0];
  if (here) return <View style={styles.circleWrap}><LiveNowCard room={here} /></View>;
  if (!adult) return null;
  return (
    <View style={styles.circleWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Go live just for ${circleName}`}
        onPress={() => setStarting(true)}
        style={({ pressed }) => [styles.start, pressed && { opacity: 0.85 }]}
      >
        <Icon icon={Radio01Icon} size={20} color={ORANGE} strokeWidth={1.9} />
        <Text style={styles.startText}>go live with the circle</Text>
      </Pressable>
      <GoLiveSheet visible={starting} onClose={() => setStarting(false)} place={{ circleId, circleName }} />
    </View>
  );
}

const styles = StyleSheet.create({
  circleWrap: { alignSelf: "stretch", marginHorizontal: 24, marginBottom: 16 },
  wrap: { paddingHorizontal: 16, paddingBottom: 18 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 24, borderCurve: "continuous", backgroundColor: "#160A03", borderWidth: 1, borderColor: "rgba(236,88,0,0.55)" },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  tag: { color: ORANGE, fontFamily: "TitanOne", fontSize: 13, lineHeight: 17 },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 18, lineHeight: 23 },
  hostRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  meta: { color: pin.muted, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  join: { height: 40, paddingHorizontal: 18, borderRadius: 20, justifyContent: "center", backgroundColor: "#FFFFFF" },
  joinText: { color: "#000000", fontFamily: "TitanOne", fontSize: 15, lineHeight: 19 },
  start: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 26, backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  startText: { color: pin.text, fontFamily: "TitanOne", fontSize: 16, lineHeight: 20 },
});
