import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ListRow, PinHeader, SectionTitle } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useBlockedMembers, useMutedTopics, useStanding, type Standing } from "@/api/account";
import { api } from "@/lib/api-client";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

const STANDING: Record<Standing["state"], string> = {
  good: "All good",
  warned: "Warning on your account",
  limited: "Reach limited for now",
  suspended: "Suspended",
};

function openWeb(path: string) {
  WebBrowser.openBrowserAsync(`${WEB}${path}`, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  }).catch(() => undefined);
}

function count(n: number | undefined, one: string, many: string) {
  if (n === undefined) return "…";
  if (n === 0) return `No ${many}`;
  return `${n} ${n === 1 ? one : many}`;
}

export default function SafetyScreen() {
  const toast = useToast();
  const { user, signOut, refreshUser } = useAuth();
  const insets = useSafeAreaInsets();
  const blocked = useBlockedMembers();
  const muted = useMutedTopics();
  const standing = useStanding();
  // Shown at once; put back if the server says no.
  const [discoverable, setDiscoverable] = useState<boolean | null>(null);
  const shown = discoverable ?? user?.isDiscoverable ?? true;

  async function changeDiscoverable(on: boolean) {
    setDiscoverable(on);
    try {
      await api("/users/me", { method: "PATCH", data: { isDiscoverable: on } });
      await refreshUser();
    } catch (e) {
      setDiscoverable(!on);
      toast({ title: "Couldn't change that", detail: errorText(e), tone: "error" });
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="privacy and safety" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Text style={styles.intro}>
          Who can find you, who you&apos;ve blocked, and how your account is doing.
        </Text>

        <SectionTitle>Privacy</SectionTitle>
        <ToggleRow
          title="Show me in search and suggestions"
          detail={
            shown
              ? "People can find you by name or @username, and you may be suggested to follow"
              : "You're hidden from search and suggestions. People with your link can still see your profile"
          }
          value={shown}
          onChange={(on) => void changeDiscoverable(on)}
        />
        <LinkRow
          title="Blocked people"
          detail={blocked.isError ? "See who you've blocked" : count(blocked.data?.length, "account", "accounts")}
          onPress={() => router.push("/blocked-members")}
        />
        <LinkRow
          title="Muted topics"
          detail={muted.isError ? "Topics you don't want to see" : count(muted.data?.length, "topic", "topics")}
          onPress={() => router.push("/muted-topics")}
        />
        <LinkRow
          title="Account standing"
          detail={standing.data ? STANDING[standing.data.state] : standing.isError ? "See your standing" : "Checking…"}
          onPress={() => router.push("/account-standing")}
        />

        <SectionTitle>Attention</SectionTitle>
        <LinkRow
          title="Notifications and quiet hours"
          detail="What you hear about, and when to pause"
          onPress={() => router.push("/notification-settings")}
        />

        <SectionTitle>About</SectionTitle>
        <LinkRow
          title="Community guidelines"
          detail="How we keep conversation human"
          onPress={() => openWeb("/community-guidelines")}
        />
        <LinkRow title="Privacy policy" detail="What we keep and why" onPress={() => openWeb("/privacy")} />
        <LinkRow title="Terms of service" detail="The plain-language rules" onPress={() => openWeb("/terms")} />

        <SectionTitle>Login</SectionTitle>
        <ListRow
          label="Log out"
          plain
          onPress={() =>
            Alert.alert("Log out of forooms?", undefined, [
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
