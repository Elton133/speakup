import { useNotificationPrefs, useUpdateNotificationPrefs, type NotificationPrefs } from "@/api/account";
import { ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinHeader, SectionTitle } from "@/components/pin-ui";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

const options: { key: keyof NotificationPrefs; title: string; detail: string }[] = [
  { key: "push", title: "Allow push notifications", detail: "Turn off to keep everything inside the app" },
  { key: "replies", title: "Replies and mentions", detail: "When someone joins your conversation" },
  { key: "likes", title: "Likes and reactions", detail: "Grouped, never one buzz per like" },
  { key: "follows", title: "New followers", detail: "When someone starts listening" },
  { key: "community", title: "Forums and channels", detail: "Invites, roles and channel updates" },
  { key: "daily", title: "Today's question", detail: "One gentle nudge a day" },
];

export default function NotificationSettingsScreen() {
  const insets = useSafeAreaInsets();
  const prefs = useNotificationPrefs();
  const update = useUpdateNotificationPrefs();
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Notifications" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Text style={styles.intro}>Choose which moments can reach you.</Text>

        <SectionTitle>Push notifications</SectionTitle>
        {options.map((option) => (
          <View key={option.key} style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{option.title}</Text>
              <Text style={styles.detail}>{option.detail}</Text>
            </View>
            <Switch
              accessibilityLabel={option.title}
              value={prefs.data?.[option.key] ?? true}
              disabled={!prefs.data}
              onValueChange={(value) => update.mutate({ [option.key]: value })}
              trackColor={{ false: pin.fill, true: ORANGE }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={pin.fill}
            />
          </View>
        ))}

        <Text style={styles.footnote}>
          Under 18? You only get push alerts for replies, mentions and invites, never likes.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: pin.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 16, paddingTop: 4 },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: { color: pin.text, fontSize: 17, fontWeight: "500" },
  detail: { color: pin.muted, fontSize: 13 },
  footnote: { color: pin.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingTop: 24 },
});
