import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { people } from "@/data/mock-social";
import { pin } from "@/theme/pin";

const TABS = ["Followers", "Following"] as const;

export default function ConnectionsScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Followers");
  const [following, setFollowing] = useState(new Set([people[0].id]));
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Connections" />
      <FlatList
        data={people}
        keyExtractor={(person) => person.id}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        ListHeaderComponent={
          <View style={styles.top}>
            <View accessibilityRole="tablist" style={styles.tabs}>
              {TABS.map((item) => {
                const active = tab === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={item}
                    onPress={() => setTab(item)}
                    style={[styles.tab, active && { backgroundColor: pin.text }]}
                  >
                    <Text style={[styles.tabLabel, { color: active ? "#111" : pin.text }]}>{item}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.count}>
              {tab === "Followers" ? "2,428 people listen to your thoughts" : "128 voices in your feed"}
            </Text>
          </View>
        }
        renderItem={({ item: person }) => {
          const active = following.has(person.id);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${person.name}'s profile`}
              onPress={() => router.push({ pathname: "/member/[id]", params: { id: person.id } })}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <PinAvatar name={person.name} color={person.color} size={48} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.name}>
                  {person.name}
                </Text>
                <Text numberOfLines={1} style={styles.meta}>
                  @{person.handle} · {person.bio}
                </Text>
              </View>
              {/* FillButton's look, kept local so the label can name the person. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${active ? "Unfollow" : "Follow"} ${person.name}`}
                hitSlop={8}
                onPress={(event) => {
                  event.stopPropagation();
                  setFollowing((current) => {
                    const next = new Set(current);
                    if (next.has(person.id)) next.delete(person.id);
                    else next.add(person.id);
                    return next;
                  });
                  Haptics.selectionAsync();
                }}
                style={({ pressed }) => [
                  styles.follow,
                  active ? styles.followingButton : { backgroundColor: pin.fill },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Text style={styles.followLabel}>{active ? "Following" : "Follow"}</Text>
              </Pressable>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingBottom: 12, gap: 14 },
  tabs: { flexDirection: "row", gap: 8 },
  tab: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  tabLabel: { fontSize: 15, fontWeight: "500" },
  count: { color: pin.muted, fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  name: { color: pin.text, fontSize: 16, fontWeight: "500" },
  meta: { color: pin.muted, fontSize: 13, marginTop: 2 },
  follow: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  followingButton: { borderWidth: 1.5, borderColor: pin.hairline },
  followLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
});
