import { ArrowRight01Icon, LockIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { ForumMark } from "@/components/forum-art";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { useLiveRooms, useToggleMembership, type LiveRoom } from "@/api/forums";
import { useAuth } from "@/auth/auth-context";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const FACE = 30;

function openRoom(room: LiveRoom) {
  router.push({ pathname: "/forum/[id]/channel/[channelId]", params: { id: room.forum.id, channelId: room.id } });
}

function Faces({ room }: { room: LiveRoom }) {
  const extra = Math.max(0, room.here - room.people.length);
  return (
    <View style={styles.faces}>
      {room.people.map((p, i) => (
        <View key={p.id} style={[styles.face, i > 0 && { marginLeft: -9 }]}>
          <PinAvatar name={p.displayName} color={p.avatarColor} url={p.avatarUrl} size={FACE} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.face, styles.more, { marginLeft: -9 }]}>
          <Text maxFontSizeMultiplier={1} style={styles.moreText}>
            +{extra}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function RoomCard({ room, width }: { room: LiveRoom; width: number }) {
  const join = useToggleMembership();
  const [joining, setJoining] = useState(false);
  const status = room.here > 0 ? `${room.here} here now` : "talking now";
  const line = room.pinned?.text ?? null;

  const onJoin = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    if (!room.forum.joined) {
      setJoining(true);
      try {
        await join.mutateAsync({ forumId: room.forum.id, join: true });
      } catch {
        // Still let them look; the room itself says if they can't talk.
      } finally {
        setJoining(false);
      }
    }
    openRoom(room);
  };

  return (
    <View style={[styles.card, { width }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${room.forum.name}, open foroom`}
        onPress={() => router.push({ pathname: "/forum/[id]", params: { id: room.forum.id } })}
        style={styles.forumRow}
      >
        <ForumMark name={room.forum.name} avatarUrl={room.forum.avatarUrl} coverUrl={room.forum.coverUrl} size={22} />
        <Text numberOfLines={1} style={styles.forumName}>
          {room.forum.name}
        </Text>
        {room.access === "members" ? <Icon icon={LockIcon} size={13} color={pin.muted} strokeWidth={1.8} /> : null}
      </Pressable>

      <Text numberOfLines={2} style={styles.title}>
        {room.name}
      </Text>
      {line ? (
        <Text numberOfLines={1} style={styles.pinned}>
          📌 {line}
        </Text>
      ) : null}

      <View style={styles.meta}>
        <Faces room={room} />
        <View style={styles.liveDot} />
        <Text style={styles.status}>{status}</Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Preview ${room.name}`}
          onPress={() => openRoom(room)}
          style={({ pressed }) => [styles.btn, styles.preview, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.previewText}>preview</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Join ${room.name}`}
          disabled={joining}
          onPress={onJoin}
          style={({ pressed }) => [styles.btn, styles.join, pressed && { opacity: 0.8 }]}
        >
          {joining ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Text style={styles.joinText}>join</Text>
              <Icon icon={ArrowRight01Icon} size={16} color="#fff" strokeWidth={2} />
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Rooms people are talking in right now, as swipeable cards at the top of
 * Home: preview opens the room, join joins the foroom first. Hidden when
 * nothing is live.
 */
export function LiveRooms() {
  const { user } = useAuth();
  const rooms = useLiveRooms(Boolean(user));
  const { width } = useWindowDimensions();
  const list = (rooms.data ?? []).slice(0, 5);
  if (list.length === 0) return null;
  const cardWidth = list.length === 1 ? width - 32 : Math.min(width - 64, 340);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <View style={styles.liveDot} />
          <Text style={styles.heading}>live rooms</Text>
        </View>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push("/forums" as never)}>
          <Text style={styles.seeAll}>see all</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + 10}
        decelerationRate="fast"
        contentContainerStyle={styles.row}
      >
        {list.map((room) => (
          <RoomCard key={room.id} room={room} width={cardWidth} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 10 },
  headLeft: { flexDirection: "row", alignItems: "center", gap: 7 },
  heading: { color: pin.text, fontSize: 16, fontWeight: "600" },
  seeAll: { color: pin.muted, fontSize: 14, fontWeight: "500" },
  row: { gap: 10, paddingHorizontal: 16 },
  card: {
    backgroundColor: "#121212",
    borderRadius: 22,
    borderCurve: "continuous",
    padding: 16,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  forumRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  forumName: { color: pin.muted, fontSize: 13, fontWeight: "500", flexShrink: 1 },
  title: { color: pin.text, fontSize: 19, fontWeight: "600", lineHeight: 24 },
  pinned: { color: pin.muted, fontSize: 13 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  faces: { flexDirection: "row", alignItems: "center", marginRight: 2 },
  face: { borderRadius: FACE / 2, borderWidth: 2, borderColor: "#121212", overflow: "hidden" },
  more: { width: FACE + 4, height: FACE + 4, backgroundColor: "#161616", alignItems: "center", justifyContent: "center" },
  moreText: { color: pin.text, fontSize: 11, fontWeight: "600" },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#3DDC84" },
  status: { color: pin.text, fontSize: 13, fontWeight: "500" },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
  btn: { flex: 1, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 4 },
  preview: { backgroundColor: "rgba(255,255,255,0.08)" },
  previewText: { color: pin.text, fontSize: 15, fontWeight: "600" },
  join: { backgroundColor: ORANGE },
  joinText: { color: "#fff", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
});
