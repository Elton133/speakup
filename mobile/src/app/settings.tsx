import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { deleteAccount } from "@/api/account";
import { errorText } from "@/components/toast";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { FillButton, ListRow, PinAvatar, PinHeader, SectionTitle } from "@/components/pin-ui";
import { useAuth } from "@/auth/auth-context";
import { ageGroupLabel, ageGroupProtections, ageGroupRange, DEV_AGE_PREVIEW } from "@/api/ages";
import { DevAgePreview } from "@/components/kids/dev-age-preview";
import { shareProfile } from "@/lib/share-profile";
import { pin } from "@/theme/pin";

const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

function open(path: string) {
  WebBrowser.openBrowserAsync(`${WEB}${path}`, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  }).catch(() => undefined);
}

/** "Your account": identity card, then settings, login and support groups. */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();

  function confirmDelete() {
    Alert.alert(
      "Delete your account?",
      "Your profile and posts are removed and you'll be signed out everywhere. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            deleteAccount()
              .then(() => signOut())
              .catch((err) => Alert.alert("Couldn't delete your account", errorText(err))),
        },
      ],
    );
  }

  function confirmLogOut() {
    Alert.alert("Log out of Forooms?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => signOut() },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Your account" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {user ? (
          <View style={styles.card}>
            <View style={styles.cardIdentity}>
              <PinAvatar name={user.displayName} color={user.avatarColor} url={user.avatarUrl} size={64} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.name}>
                  {user.displayName}
                </Text>
                <Text numberOfLines={1} style={styles.handle}>
                  @{user.handle}
                </Text>
              </View>
            </View>
            <View style={styles.cardButtons}>
              <FillButton
                dark
                label="View profile"
                style={styles.cardButton}
                onPress={() => router.push({ pathname: "/member/[id]", params: { id: user.id } })}
              />
              <FillButton
                dark
                label="Share profile"
                style={styles.cardButton}
                onPress={() => shareProfile(user.handle)}
              />
            </View>
          </View>
        ) : null}

        {user?.ageGroup ? (
          <>
            <SectionTitle>Your space</SectionTitle>
            <View style={styles.space}>
              <View style={styles.spaceTop}>
                <View style={[styles.badge, user.ageGroup === "teens" && styles.badgeTeen]}>
                  <Text style={[styles.badgeLabel, user.ageGroup === "teens" && { color: "#FFFFFF" }]}>
                    {ageGroupLabel[user.ageGroup]}
                  </Text>
                </View>
                <Text style={styles.spaceRange}>{ageGroupRange[user.ageGroup]}</Text>
              </View>
              {user.ageGroup === "teens" ? (
                <Text style={styles.spaceNote}>
                  These are on by default to keep your space safe while you are under 18.
                </Text>
              ) : null}
              <View style={{ gap: 10 }}>
                {ageGroupProtections[user.ageGroup].map((line) => (
                  <View key={line} style={styles.spaceRow}>
                    <View style={styles.dot} />
                    <Text style={styles.spaceText}>{line}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}
        {DEV_AGE_PREVIEW ? (
          <>
            <SectionTitle>Preview as</SectionTitle>
            <DevAgePreview />
          </>
        ) : null}

        <SectionTitle>Settings</SectionTitle>
        <ListRow label="Edit profile" onPress={() => router.push("/edit-profile")} />
        <ListRow label="Notifications" onPress={() => router.push("/notification-settings")} />
        <ListRow label="Privacy and safety" onPress={() => router.push("/safety")} />
        <ListRow label="Blocked members" onPress={() => router.push("/blocked-members")} />
        <ListRow label="Muted topics" onPress={() => router.push("/muted-topics")} />
        <ListRow label="Account standing" onPress={() => router.push("/account-standing")} />

        <SectionTitle>Login</SectionTitle>
        <ListRow label="Log out" plain onPress={confirmLogOut} />
        <ListRow label="Delete account" plain onPress={confirmDelete} />

        <SectionTitle>Support</SectionTitle>
        <ListRow label="Community guidelines" external onPress={() => open("/community-guidelines")} />
        <ListRow label="Terms of Service" external onPress={() => open("/terms")} />
        <ListRow label="Privacy Policy" external onPress={() => open("/privacy")} />

        {/* Features from the SpeakUp days, kept for the people who still use them. */}
        <SectionTitle>Extras</SectionTitle>
        <ListRow
          label="Bible reader"
          onPress={() =>
            router.push({ pathname: "/scripture/[book]/[chapter]", params: { book: "John", chapter: "1" } })
          }
        />
        <ListRow label="Beyond the walls" onPress={() => router.push("/beyond-walls")} />
        <ListRow label="Outreach" onPress={() => router.push("/outreach")} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 24,
    padding: 12,
    paddingTop: 12,
    gap: 12,
    borderRadius: 28,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  cardIdentity: { flexDirection: "row", alignItems: "center", gap: 14 },
  name: { color: pin.text, fontSize: 22, fontWeight: "500", letterSpacing: -0.4 },
  handle: { color: pin.muted, fontSize: 15, marginTop: 2 },
  cardButtons: { flexDirection: "row", gap: 6 },
  cardButton: { flex: 1, height: 48 },
  space: {
    marginHorizontal: 16,
    padding: 16,
    gap: 14,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  spaceTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: pin.fill,
  },
  badgeTeen: { backgroundColor: "#EC5800" },
  badgeLabel: { color: pin.text, fontSize: 14, fontWeight: "600" },
  spaceRange: { color: pin.muted, fontSize: 15 },
  spaceNote: { color: pin.muted, fontSize: 14, lineHeight: 20 },
  spaceRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: "#EC5800" },
  spaceText: { flex: 1, color: pin.text, fontSize: 15, lineHeight: 21 },
});
