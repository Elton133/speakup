import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ListRow, PinHeader, SectionTitle } from "@/components/pin-ui";
import { useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export default function SafetyScreen() {
  const toast = useToast();
  const { signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [privateActivity, setPrivateActivity] = useState(true);
  const [quietHours, setQuietHours] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Privacy and safety" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Text style={styles.intro}>
          Control privacy, safety and how SpeakUp gets your attention.
        </Text>

        <SectionTitle>Privacy</SectionTitle>
        <ToggleRow
          title="Private activity"
          detail="Hide your saves and joined rooms"
          value={privateActivity}
          onChange={setPrivateActivity}
        />
        <LinkRow
          title="Blocked people"
          detail="3 accounts"
          onPress={() => router.push("/blocked-members")}
        />
        <LinkRow
          title="Account standing"
          detail="All good"
          onPress={() => router.push("/account-standing")}
        />

        <SectionTitle>Attention</SectionTitle>
        <ToggleRow
          title="Quiet hours"
          detail="Pause social notifications tonight"
          value={quietHours}
          onChange={setQuietHours}
        />
        <LinkRow
          title="Notification choices"
          detail="Replies, follows and Circles"
          onPress={() => router.push("/notification-settings")}
        />

        <SectionTitle>Experience</SectionTitle>
        <LinkRow
          title="Content preferences"
          detail="Topics, muted words and recommendations"
          onPress={() =>
            Alert.alert(
              "Content preferences",
              "This UI will connect to the recommendation service later.",
            )
          }
        />
        <LinkRow
          title="Accessibility"
          detail="Motion, contrast and text size"
          onPress={() =>
            Alert.alert("Accessibility", "Accessibility controls are ready for the next UI pass.")
          }
        />
        <LinkRow
          title="Language"
          detail="English"
          onPress={() => toast({ title: "Language", detail: "English is currently selected." })}
        />

        <SectionTitle>About</SectionTitle>
        <LinkRow
          title="Community guidelines"
          detail="How we keep conversation human"
          onPress={() =>
            Alert.alert(
              "Community guidelines",
              "Be honest, be useful, protect people. Full policy will connect to the new backend later.",
            )
          }
        />
        <LinkRow
          title="Privacy and terms"
          detail="Plain-language policies"
          onPress={() => toast({ title: "Privacy and terms", detail: "These links are not ready yet." })}
        />

        <SectionTitle>Login</SectionTitle>
        <ListRow
          label="Log out"
          plain
          onPress={() =>
            Alert.alert("Log out of SpeakUp?", undefined, [
              { text: "Cancel", style: "cancel" },
              { text: "Log out", style: "destructive", onPress: () => signOut() },
            ])
          }
        />
      </ScrollView>
    </View>
  );
}

function ToggleRow({
  title,
  detail,
  value,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: pin.fill, true: ORANGE }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={pin.fill}
      />
    </View>
  );
}

/** A settings row with a muted second line — `ListRow` has no room for one. */
function LinkRow({
  title,
  detail,
  onPress,
}: {
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.55 }]}
    >
      <View style={styles.rowText}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={2} />
    </Pressable>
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
  rowText: { flex: 1, gap: 2 },
  title: { color: pin.text, fontSize: 17, fontWeight: "500" },
  detail: { color: pin.muted, fontSize: 13 },
});
