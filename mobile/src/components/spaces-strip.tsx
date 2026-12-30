import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { ForumMark } from "@/components/forum-art";
import { UnionCircleIcon } from "@/components/custom-icons";
import { Icon } from "@/components/icon";
import { cardFor } from "@/theme/cards";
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
            {/* Circles are round on their card art (forooms are rounded squares), with the circles mark. */}
            <View style={styles.circle}>
              <Image source={cardFor({ id: c.id }).image} alt="" contentFit="cover" style={[StyleSheet.absoluteFill, { borderRadius: 38 }]} />
              <View style={[StyleSheet.absoluteFill, styles.circleWash]} />
              <Text maxFontSizeMultiplier={1} style={styles.circleLetter}>
                {c.name.trim().charAt(0).toLowerCase()}
              </Text>
              <View style={styles.circleBadge}>
                <Icon icon={UnionCircleIcon} size={13} color="#FFFFFF" strokeWidth={2} />
              </View>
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
  name: { color: pin.text, fontSize: 13, fontFamily: "TitanOne", lineHeight: 17 },
  tag: { color: pin.muted, fontSize: 11, fontWeight: "600" },
  circle: { width: 76, height: 76, borderRadius: 38, overflow: "visible", alignItems: "center", justifyContent: "center" },
  circleWash: { borderRadius: 38, backgroundColor: "rgba(0,0,0,0.25)" },
  circleLetter: { color: "#FFFFFF", fontSize: 32, fontFamily: "TitanOne", lineHeight: 38 },
  circleBadge: { position: "absolute", right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#EC5800", borderWidth: 2, borderColor: pin.bg },
});
