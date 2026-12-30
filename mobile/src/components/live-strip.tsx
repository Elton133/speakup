import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { useLiveRooms } from "@/api/live";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** Rooms live right now, on Home. Nothing at all when none are. */
export function LiveStrip() {
  const rooms = useLiveRooms();
  const list = rooms.data ?? [];
  if (!list.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {list.map((room) => {
        const faces = [room.host, ...room.speakers].filter(Boolean).slice(0, 4);
        return (
          <Pressable
            key={room.id}
            accessibilityRole="button"
            accessibilityLabel={`Live: ${room.title}, hosted by ${room.host?.displayName ?? "someone"}, ${room.listening} in the room`}
            onPress={() => router.push({ pathname: "/live/[id]", params: { id: room.id } })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
          >
            <View style={styles.top}>
              <View style={styles.dot} />
              <Text maxFontSizeMultiplier={1.2} style={styles.live}>
                live{room.topic ? ` · ${room.topic.toLowerCase()}` : ""}
              </Text>
            </View>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={styles.title}>
              {room.title}
            </Text>
            {room.forum && room.channel ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.place}>
                {room.forum.name} · #{room.channel.name}
              </Text>
            ) : null}
            <View style={styles.bottom}>
              <View style={styles.faces}>
                {faces.map((f, i) => (
                  <View key={f!.id} style={[styles.face, { marginLeft: i ? -10 : 0 }]}>
                    <PinAvatar name={f!.displayName} color={f!.avatarColor} url={f!.avatarUrl} size={26} radius={9} />
                  </View>
                ))}
              </View>
              <Text maxFontSizeMultiplier={1.2} style={styles.count}>
                {room.listening} in the room
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  card: { width: 230, padding: 14, gap: 8, borderRadius: 24, borderCurve: "continuous", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  top: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  live: { color: ORANGE, fontFamily: "TitanOne", fontSize: 13, lineHeight: 17 },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 17, lineHeight: 21, minHeight: 42 },
  bottom: { flexDirection: "row", alignItems: "center", gap: 8 },
  faces: { flexDirection: "row" },
  face: { borderRadius: 11, borderWidth: 2, borderColor: "#121212" },
  count: { color: pin.muted, fontSize: 13, fontWeight: "600" },
  place: { color: "#D4D4D4", fontSize: 12, fontWeight: "700", marginTop: -4 },
});
