import { router, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { ForumMark } from "@/components/forum-art";
import type { ApiProfile } from "@/api/types";
import { pin } from "@/theme/pin";

/**
 * Someone's forooms (the ones they created first, marked) and circles, in one
 * swipeable row. On your own profile, circles open; on someone else's, only
 * their public circles show.
 */
export function SpacesStrip({ profile, isMe, title }: { profile: ApiProfile | undefined; isMe: boolean; title?: string }) {
  const forums = profile?.forums ?? [];
  const circles = profile?.circles ?? [];
  if (!forums.length && !circles.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {forums.map((f) => (
          <Pressable
            key={`f:${f.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${f.name}${f.role === "owner" ? ", super moderator" : f.role === "moderator" ? ", moderator" : ""}`}
            onPress={() => router.push({ pathname: "/forum/[id]", params: { id: f.id } })}
            style={styles.item}
          >
            <ForumMark name={f.name} avatarUrl={f.avatarUrl ?? f.coverUrl} size={76} />
            <Text numberOfLines={1} style={styles.name}>
              {f.name}
            </Text>
            <Text numberOfLines={1} style={[styles.tag, f.role !== "member" && { color: "#FFB48A" }]}>
              {f.role === "owner" ? "★ super mod" : f.role === "moderator" ? "mod" : "foroom"}
            </Text>
          </Pressable>
        ))}
        {circles.map((c) => (
          <Pressable
            key={`c:${c.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Circle ${c.name}`}
            disabled={!isMe}
            onPress={() => router.push({ pathname: "/circles/[id]", params: { id: c.id, name: c.name } } as unknown as Href)}
            style={styles.item}
          >
            <View style={[styles.circle, { backgroundColor: c.color }]}>
              <Text style={styles.circleLetter}>{c.name.trim().charAt(0).toUpperCase()}</Text>
            </View>
            <Text numberOfLines={1} style={styles.name}>
              {c.name}
            </Text>
            <Text numberOfLines={1} style={styles.tag}>
              {c.visibility === "public" ? "public circle" : "circle"}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: pin.muted, fontSize: 14, fontWeight: "700", paddingHorizontal: 16 },
  row: { gap: 12, paddingHorizontal: 16 },
  item: { width: 80, gap: 4 },
  name: { color: pin.text, fontSize: 13, fontWeight: "700" },
  tag: { color: pin.muted, fontSize: 11, fontWeight: "600" },
  circle: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center" },
  circleLetter: { color: "#FFFFFF", fontSize: 30, fontWeight: "800" },
});
