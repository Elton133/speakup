import * as Notifications from "expo-notifications";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useNotificationPrefs, useUpdateNotificationPrefs, type NotificationPrefs } from "@/api/account";
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useQuietHours, useSetQuietHours } from "@/api/controls";
import { errorText, useToast } from "@/components/toast";
import { registerForPushNotificationsAsync } from "@/services/notifications";
import { setInAppSounds, useInAppSounds } from "@/services/in-app-sounds";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinHeader, SectionTitle } from "@/components/pin-ui";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

const options: { key: keyof NotificationPrefs; title: string; detail: string }[] = [
  { key: "push", title: "Allow push notifications", detail: "Turn off to keep everything inside the app" },
  { key: "messages", title: "New messages", detail: "DMs and circle chats" },
  { key: "replies", title: "Replies and mentions", detail: "When someone joins your conversation" },
  { key: "likes", title: "Likes and reactions", detail: "Grouped, never one buzz per like" },
  { key: "follows", title: "New followers", detail: "When someone starts listening" },
  { key: "community", title: "Forooms and rooms", detail: "Invites, roles and room updates" },
  { key: "daily", title: "Today's question", detail: "One gentle nudge a day" },
];

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

/** "22:00" → "10 pm". */
function hourLabel(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return m ? `${twelve}:${String(m).padStart(2, "0")} ${suffix}` : `${twelve} ${suffix}`;
}

/** Picks an hour from a list (an action sheet on iOS). */
function pickHour(title: string, onPick: (hhmm: string) => void) {
  const labels = HOURS.map(hourLabel);
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions({ title, options: [...labels, "Cancel"], cancelButtonIndex: labels.length, userInterfaceStyle: "dark" }, (i) => {
      const h = HOURS[i];
      if (h) onPick(h);
    });
  } else {
    // Android alerts hold three buttons, so offer the usual ones.
    const common = ["20:00", "21:00", "22:00", "23:00", "00:00", "06:00", "07:00", "08:00", "09:00"];
    Alert.alert(title, undefined, [...common.map((h) => ({ text: hourLabel(h), onPress: () => onPick(h) })), { text: "Cancel", style: "cancel" as const }]);
  }
}

export default function NotificationSettingsScreen() {
  const insets = useSafeAreaInsets();
  const prefs = useNotificationPrefs();
  const update = useUpdateNotificationPrefs();
  const toast = useToast();
  const sounds = useInAppSounds();
  const quiet = useQuietHours();
  const setQuiet = useSetQuietHours();
  const saveQuiet = (patch: Parameters<typeof setQuiet.mutate>[0]) =>
    setQuiet.mutate(patch, { onError: (e) => toast({ title: "Couldn't save quiet hours", detail: errorText(e), tone: "error" }) });
  // Whether this iPhone lets Forooms show notifications at all, separate from
  // the account's choices below. Checked each time the screen comes back,
  // since people flip it in iOS Settings.
  const [device, setDevice] = useState<{ granted: boolean; canAskAgain: boolean } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      Notifications.getPermissionsAsync()
        .then((p) => live && setDevice({ granted: p.granted, canAskAgain: p.canAskAgain }))
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }, []),
  );

  /** Asks iOS (or opens its Settings, if it was refused before), then registers this phone. */
  async function turnOnDevice() {
    if (device && !device.granted && !device.canAskAgain) {
      await Linking.openSettings();
      return;
    }
    try {
      await registerForPushNotificationsAsync();
      setDevice({ granted: true, canAskAgain: true });
      toast({ title: "Notifications are on", tone: "success" });
    } catch (e) {
      const p = await Notifications.getPermissionsAsync().catch(() => null);
      if (p) setDevice({ granted: p.granted, canAskAgain: p.canAskAgain });
      if (!p?.granted) toast({ title: "Notifications are still off", detail: "You can turn them on in iPhone Settings.", tone: "error" });
      else toast({ title: "Couldn't turn on notifications", detail: errorText(e), tone: "error" });
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="notifications" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Text style={styles.intro}>Choose which moments can reach you.</Text>

        {device && !device.granted ? (
          <View style={styles.deviceCard}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>Notifications are off on this phone</Text>
              <Text style={styles.detail}>
                {device.canAskAgain ? "Turn them on to hear about replies and invites." : "Turn them on in Settings, then come back."}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={turnOnDevice}
              style={({ pressed }) => [styles.deviceButton, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.deviceButtonLabel}>{device.canAskAgain ? "Turn on" : "Settings"}</Text>
            </Pressable>
          </View>
        ) : null}

        <SectionTitle>While you&apos;re in the app</SectionTitle>
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.title}>In-app sounds</Text>
            <Text style={styles.detail}>A soft chime for new messages, lives and replies</Text>
          </View>
          <Switch
            accessibilityLabel="In-app sounds"
            value={sounds}
            onValueChange={setInAppSounds}
            trackColor={{ false: pin.fill, true: ORANGE }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={pin.fill}
          />
        </View>

        <SectionTitle>Push notifications</SectionTitle>
        <Text style={styles.sectionNote}>These only decide what buzzes your phone. Everything still shows in your activity.</Text>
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
              onValueChange={(value) => {
                update.mutate({ [option.key]: value });
                // Turning push on also asks this phone, if it hasn't said yes yet.
                if (option.key === "push" && value && device && !device.granted) void turnOnDevice();
              }}
              trackColor={{ false: pin.fill, true: ORANGE }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={pin.fill}
            />
          </View>
        ))}

        <SectionTitle>Quiet hours</SectionTitle>
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.title}>Quiet hours</Text>
            <Text style={styles.detail}>No push alerts overnight. Everything waits here in your activity.</Text>
          </View>
          <Switch
            accessibilityLabel="Quiet hours"
            value={quiet.data?.on ?? false}
            disabled={!quiet.data}
            onValueChange={(on) => saveQuiet({ on })}
            trackColor={{ false: pin.fill, true: ORANGE }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={pin.fill}
          />
        </View>
        {quiet.data?.on ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Quiet from ${hourLabel(quiet.data.start)}`}
              onPress={() => pickHour("Quiet from", (start) => saveQuiet({ start }))}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.title, { flex: 1 }]}>From</Text>
              <Text style={styles.value}>{hourLabel(quiet.data.start)}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Quiet until ${hourLabel(quiet.data.end)}`}
              onPress={() => pickHour("Quiet until", (end) => saveQuiet({ end }))}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.title, { flex: 1 }]}>Until</Text>
              <Text style={styles.value}>{hourLabel(quiet.data.end)}</Text>
            </Pressable>
          </>
        ) : null}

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
  value: { color: ORANGE, fontSize: 17, fontWeight: "600" },
  deviceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    margin: 16,
    marginBottom: 0,
    padding: 16,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: "rgba(236,88,0,0.12)",
    borderWidth: 1,
    borderColor: "rgba(236,88,0,0.4)",
  },
  deviceButton: { height: 38, paddingHorizontal: 16, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  deviceButtonLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  sectionNote: { color: pin.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingBottom: 4 },
  footnote: { color: pin.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingTop: 24 },
});
